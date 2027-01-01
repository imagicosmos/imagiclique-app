// Baustein „design“ – gemeinsame Bedienteile: Meldung unten, Rückfrage und Ladeanzeige, gleich in allen Apps von Imagicosmos.
// Quelle: Repo imagicosmos/bausteine, design/design.js. In den Apps eine Kopie: NICHT VON HAND ÄNDERN.
// Das Aussehen steht in design.css (Klassen ds-meldung, ds-frage, ds-arbeit, ds-knopf). Im Browser: window.ImagicosmosDesign.
//
//   ImagicosmosDesign.melden("Gespeichert");                     // kurze Meldung unten
//   ImagicosmosDesign.melden("Das hat nicht geklappt.", "fehler"); // rot, bleibt länger; "ok" = grün
//   const ja = await ImagicosmosDesign.fragen("Die 3 Fotos löschen?", { ja: "Löschen", gefahr: true });
//   const name = await ImagicosmosDesign.fragen("Name der Reise?", { ja: "Anlegen", eingabe: "z. B. Rom", wert: "" }); // Text oder null
//   ImagicosmosDesign.arbeit("Fotos werden vorbereitet …", 3, 20);   // Ladeanzeige (ohne Zahlen nur der Kreisel)
//   ImagicosmosDesign.arbeitEnde();
//   // ab 1.3.0 (Karte #124): Wischleiste (Kacheln oder Chips), Einzelregler (ein Schieber für viele Werte), langes Drücken
//   ImagicosmosDesign.wischleiste(ort, { eintraege: [{ id, name, bild }], gewaehlt, wahl: id => …, umbruchAmPc, label });
//   ImagicosmosDesign.einzelregler(ort, { regler: [{ id, name, min, max, schritt, wert, schalter, format }], gewaehlt, aendern: (id, wert) => …, nullText });
//   ImagicosmosDesign.halten(element, { an: () => …, aus: () => …, ms: 300 });
//   // ab 1.4.0 (Karte #125): Kacheln in anderer Größe, z. B. hochkant oder breit
//   ImagicosmosDesign.wischleiste(ort, { eintraege, kachel: { breite: 58, hoehe: 103 } });   // oder kachel: { verhaeltnis: 9 / 16 }
//   // ab 1.6.0 (Karte #212): Schieberegler, der sich beim Scrollen nicht verstellt, mit „−“ und „+“
//   ImagicosmosDesign.regler(feld);   // feld: ein <input type="range">; { stelle: true } = auf die Linie tippen springt dorthin
//   // ab 1.8.0 (Karte #250): Hineinzoomen mit zwei Fingern, Doppeltippen, Mausrad, + und −
//   ImagicosmosDesign.zoomen(flaeche, { inhalt: bild });
//
// Die Rechenteile (Dauer, Fortschritt, Knopf-Klassen) laufen auch unter Node.js (Tests). Ohne fremden Code.
(function (wurzel) {
  "use strict";

  var VERSION = "1.8.0";
  var HOECHSTENS = 3;   // Meldungen übereinander

  // --- Rechenteile (auch unter Node.js) ----------------------------------------------------------------

  // Wie lange eine Meldung stehen bleibt (ms): Fehler länger, lange Texte etwas länger. dauer: eigene Angabe der App.
  function meldungDauer(text, art, dauer) {
    if (dauer > 0) return dauer;
    var grund = art === "fehler" ? 8000 : 3500;
    return Math.min(grund + Math.max(0, String(text || "").length - 60) * 40, 12000);
  }

  // Balken der Ladeanzeige: null (nur Kreisel) oder { wert, max } – nie mehr als max, nie weniger als 0
  function fortschritt(erledigt, gesamt) {
    gesamt = Number(gesamt);
    if (!(gesamt > 0)) return null;
    var w = Math.max(0, Math.min(Number(erledigt) || 0, gesamt));
    return { wert: w, max: gesamt };
  }

  // Klassen eines Knopfs: knopfKlasse({ zweit, gefahr, klein, voll }) → "ds-knopf ds-zweit …"
  function knopfKlasse(o) {
    o = o || {};
    return ["ds-knopf"].concat(["zweit", "gefahr", "klein", "voll"].filter(function (k) { return o[k]; }).map(function (k) { return "ds-" + k; })).join(" ");
  }

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  // HTML der Rückfrage (auch für die Tests unter Node)
  function frageHtml(text, o) {
    o = o || {};
    return '<form method="dialog">' +
      (o.titel ? '<h2 id="ds-frage-titel">' + esc(o.titel) + "</h2>" : "") +
      '<p id="ds-frage-text">' + esc(text) + "</p>" +
      (o.eingabe != null ? '<input type="text" id="ds-frage-eingabe" autocomplete="off" placeholder="' + esc(o.eingabe) + '" value="' + esc(o.wert || "") + '">' : "") +
      '<div class="ds-knoepfe">' +
      (o.nein === false ? "" : '<button type="button" class="ds-knopf ds-zweit" id="ds-frage-nein" value="nein">' + esc(o.nein || "Abbrechen") + "</button>") +
      '<button type="submit" class="' + knopfKlasse({ gefahr: o.gefahr }) + '" id="ds-frage-ja" value="ja">' + esc(o.ja || "OK") + "</button>" +
      "</div></form>";
  }

  // --- Im Browser --------------------------------------------------------------------------------------

  var d = wurzel.document;

  // in die oberste Ebene des Browsers holen (über offene Fenster); ältere Browser: bleibt ein normales Element mit z-index
  function nachOben(el) {
    if (!el.showPopover) return;
    try { if (el.matches(":popover-open")) el.hidePopover(); el.showPopover(); } catch (e) { /* dann eben ohne */ }
  }
  function nachUnten(el) { if (el.hidePopover) { try { el.hidePopover(); } catch (e) { /* war schon zu */ } } }

  function element(id, tag, klasse, html) {
    var el = d.getElementById(id);
    if (el) return el;
    el = d.createElement(tag); el.id = id; el.className = klasse;
    if (html) el.innerHTML = html;
    d.body.appendChild(el);
    return el;
  }

  // Meldung unten. art: "fehler" (rot), "ok" (grün) oder leer. Gibt das Element der Meldung zurück.
  function melden(text, art, dauer) {
    var feld = element("ds-meldungen", "div", "ds-meldungen");
    if (!feld.hasAttribute("popover")) { feld.setAttribute("popover", "manual"); feld.setAttribute("aria-live", "polite"); }
    var m = d.createElement("div");
    m.className = "ds-meldung" + (art === "fehler" ? " ds-fehler" : art === "ok" ? " ds-ok" : "");
    m.setAttribute("role", art === "fehler" ? "alert" : "status");
    m.textContent = text;
    feld.appendChild(m);
    while (feld.children.length > HOECHSTENS) feld.removeChild(feld.firstChild);
    nachOben(feld);
    setTimeout(function () {
      if (m.parentNode) m.parentNode.removeChild(m);
      if (!feld.children.length) nachUnten(feld);
    }, meldungDauer(text, art, dauer));
    return m;
  }

  // Rückfrage als Fenster. o: { ja: "Löschen", nein: "Abbrechen" (false = kein zweiter Knopf), gefahr, titel, eingabe: Platzhalter,
  // wert }. Ergebnis (Promise): true/false; mit eingabe der Text (getrimmt nicht, wie eingegeben) oder null.
  // Eine neue Rückfrage beendet eine noch offene mit „nein“.
  var offeneFrage = null;
  function fragen(text, o) {
    o = o || {};
    var dlg = element("ds-frage", "dialog", "ds-frage");
    if (offeneFrage) offeneFrage(false);
    dlg.innerHTML = frageHtml(text, o);
    dlg.setAttribute("aria-labelledby", o.titel ? "ds-frage-titel" : "ds-frage-text");
    if (!dlg.showModal) {   // sehr alte Browser: einfache Fenster
      var a = o.eingabe != null ? wurzel.prompt(text, o.wert || "") : wurzel.confirm(text);
      return Promise.resolve(o.eingabe != null ? a : !!a);
    }
    return new Promise(function (ok) {
      var fertig = false;
      function ende(ja) {
        if (fertig) return; fertig = true; offeneFrage = null;
        var feld = d.getElementById("ds-frage-eingabe");
        var wert = feld ? feld.value : null;
        dlg.onclose = null;
        if (dlg.open) dlg.close();
        ok(o.eingabe != null ? (ja ? wert : null) : ja);
      }
      offeneFrage = ende;
      dlg.returnValue = "nein";
      var nein = d.getElementById("ds-frage-nein");
      if (nein) nein.onclick = function () { ende(false); };
      dlg.querySelector("form").onsubmit = function (e) { e.preventDefault(); ende(true); };
      // Zurück-Taste / Esc. Das Ereignis „close“ kommt verspätet an: Ist das Fenster schon wieder offen (nächste Rückfrage),
      // gehört es zur vorigen und wird übergangen.
      dlg.onclose = function () { if (!dlg.open) ende(dlg.returnValue === "ja"); };
      if (dlg.open) dlg.close();
      dlg.showModal();
      var feld = d.getElementById("ds-frage-eingabe");
      // Fokus: ins Eingabefeld; bei Gefahr (Löschen) auf „Abbrechen“, damit Enter nichts löscht; sonst auf den Knopf „ja“
      if (feld) { feld.focus(); feld.select(); } else ((o.gefahr && nein) || d.getElementById("ds-frage-ja")).focus();
    });
  }

  // Ladeanzeige: arbeit(text) nur mit Kreisel, arbeit(text, erledigt, gesamt) mit Balken. Mehrmals aufrufen = Text erneuern.
  // Ist ein modales Fenster der App offen (dialog.showModal), sperrt der Browser alles daneben für den Vorleser. Dann öffnet die
  // Anzeige selbst als modales Fenster darüber (ab 1.2.2, Karte #119): sie wird vorgelesen, Esc schließt sie nicht, danach kehrt der
  // Fokus zurück. Sonst wie bisher als Popover (role=status).
  var ARBEIT_HTML = '<div><div class="ds-kreisel" aria-hidden="true"></div><p id="ds-arbeit-text"></p><progress id="ds-arbeit-balken" max="1" value="0"></progress></div>';
  var arbeitVorher = null;   // Fokus vor der modalen Anzeige
  function modalOffen(ausser) {
    try {
      var l = d.querySelectorAll("dialog:modal");
      for (var i = 0; i < l.length; i++) if (l[i] !== ausser) return true;
    } catch (e) { /* Browser ohne :modal: wie bisher */ }
    return false;
  }
  function arbeitElement() {
    var el = d.getElementById("ds-arbeit"), alsFenster = !!d.createElement("dialog").showModal && modalOffen(el);
    if (el && el.tagName === "DIALOG" && el.open) alsFenster = true;   // läuft schon als Fenster: bleibt eines
    if (el && (el.tagName === "DIALOG") !== alsFenster) { arbeitWeg(el); el.parentNode.removeChild(el); el = null; }
    if (el) return el;
    el = d.createElement(alsFenster ? "dialog" : "div"); el.id = "ds-arbeit"; el.className = "ds-arbeit"; el.innerHTML = ARBEIT_HTML;
    if (alsFenster) {
      // ein Fenster hat die Rolle dialog; vorgelesen wird der Text darin (role=status)
      el.setAttribute("aria-labelledby", "ds-arbeit-text"); el.firstChild.setAttribute("role", "status"); el.firstChild.setAttribute("aria-live", "polite");
      el.setAttribute("closedby", "none");   // Esc und Zurück schließen nicht (neuere Browser)
      el.addEventListener("cancel", function (e) { e.preventDefault(); });   // Esc (und Zurück am Handy) schließt die Anzeige nicht
      // Der Browser darf ein zweites Esc ohne Tipp dazwischen nicht mehr ablehnen (Schutzregel): solange die Arbeit läuft, gleich wieder öffnen
      el.addEventListener("close", function () {
        if (!el.hasAttribute("data-an") || !el.isConnected) return;
        try { if (!el.open) el.showModal(); } catch (x) { el.setAttribute("open", ""); }
      });
    } else { el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); }
    d.body.appendChild(el);
    return el;
  }
  function arbeitWeg(el) {
    if (el.tagName === "DIALOG") {
      if (el.open) { try { el.close(); } catch (e) { /* war schon zu */ } }
      var v = arbeitVorher; arbeitVorher = null;
      if (v && v.isConnected && v.focus) { try { v.focus({ preventScroll: true }); } catch (e) { /* ohne */ } }
    } else nachUnten(el);
  }
  function arbeit(text, erledigt, gesamt) {
    var el = arbeitElement();
    d.getElementById("ds-arbeit-text").textContent = text || "Bitte warten …";
    var b = d.getElementById("ds-arbeit-balken"), f = fortschritt(erledigt, gesamt);
    if (f) { b.hidden = false; b.max = f.max; b.value = f.wert; } else b.hidden = true;
    var neu = el.hidden || !el.hasAttribute("data-an");
    el.hidden = false; el.setAttribute("data-an", "");
    if (el.tagName === "DIALOG") {
      if (!el.open) {
        arbeitVorher = d.activeElement;
        try { el.showModal(); } catch (e) { el.setAttribute("open", ""); }
      }
    } else if (el.showPopover) {
      if (!el.hasAttribute("popover")) el.setAttribute("popover", "manual");
      if (neu || !el.matches(":popover-open")) nachOben(el);
    }
  }
  function arbeitEnde() {
    var el = d && d.getElementById("ds-arbeit");
    if (!el) return;
    el.removeAttribute("data-an"); el.hidden = true; arbeitWeg(el);
  }
  function arbeitLaeuft() { var el = d && d.getElementById("ds-arbeit"); return !!(el && el.hasAttribute("data-an")); }

  // --- Wischleiste, Einzelregler, Halten (ab 1.3.0, Karte #124) ------------------------------------------
  // Allgemeine Bedienteile nach dem Entwurf „Foto bearbeiten“ (bildbearbeitung/entwurf.html). Aussehen in design.css
  // (ds-wisch, ds-kachel, ds-chip, ds-regler, ds-einzel). Sie bauen nur in den Ort der App, der Rest der Seite bleibt.

  var teilNr = 0;
  function neuEl(tag, klasse, text) {
    var e = d.createElement(tag);
    if (klasse) e.className = klasse;
    if (text != null) e.textContent = text;
    return e;
  }

  // Wie weit eine Leiste rollen muss, damit ein Eintrag in der Mitte steht (auch für die Tests unter Node).
  // leiste/eintrag: { links, breite } in Bildschirmpunkten, stand = bisheriges scrollLeft, ganz = scrollWidth.
  function mitteRollen(leiste, eintrag, stand, ganz) {
    var ziel = stand + (eintrag.links - leiste.links) - (leiste.breite - eintrag.breite) / 2;
    return Math.max(0, Math.min(Math.round(ziel), Math.max(0, ganz - leiste.breite)));
  }
  // Pfeiltasten in einer Leiste: neuer Platz oder -1
  function leistePfeil(taste, i, n) {
    if (!n) return -1;
    if (taste === "ArrowRight") return Math.min(n - 1, i + 1);
    if (taste === "ArrowLeft") return Math.max(0, i - 1);
    return taste === "Home" ? 0 : taste === "End" ? n - 1 : -1;
  }

  // gemeinsames Verhalten einer Leiste: Pfeiltasten wechseln den Fokus (nur ein Eintrag ist mit Tab erreichbar), Eintrag in die Mitte
  function leisteVerhalten(el) {
    function knoepfe() { return Array.prototype.filter.call(el.children, function (b) { return b.tagName === "BUTTON" && !b.hidden; }); }
    el.addEventListener("keydown", function (ev) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      var reihe = knoepfe(), i = reihe.indexOf(d.activeElement), j = leistePfeil(ev.key, i < 0 ? 0 : i, reihe.length);
      if (j < 0) return;
      ev.preventDefault();
      reihe.forEach(function (b, k) { b.tabIndex = k === j ? 0 : -1; });
      reihe[j].focus({ preventScroll: true });
      zeigen(reihe[j]);
    });
    function zeigen(b) {
      if (!b || el.scrollWidth <= el.clientWidth + 1) return;
      var l = el.getBoundingClientRect(), r = b.getBoundingClientRect();
      el.scrollLeft = mitteRollen({ links: l.left, breite: el.clientWidth }, { links: r.left, breite: r.width }, el.scrollLeft, el.scrollWidth);
    }
    // nur ein Eintrag mit Tab erreichbar: der gewählte, sonst der erste
    function tabStelle(an) {
      var reihe = knoepfe(), ziel = an && reihe.indexOf(an) >= 0 ? an : reihe[0];
      reihe.forEach(function (b) { b.tabIndex = b === ziel ? 0 : -1; });
    }
    return { zeigen: zeigen, tabStelle: tabStelle };
  }

  // ab 1.4.0: Größe der Kacheln einer Wischleiste. k: { breite, hoehe } in Punkten oder { verhaeltnis } (Breite / Höhe, dazu auf Wunsch
  // breite oder hoehe). Nur verhaeltnis: hochkant 58 breit, quer 66 hoch. Ergebnis { breite, hoehe, knopf, canvasBreite, canvasHoehe } oder
  // null (dann wie 1.3.0: 72 × 72). knopf = Breite des Knopfs (mindestens 62, damit der Name Platz hat); Zeichenfläche doppelt so groß (scharf).
  var KACHEL_MIN = 24, KACHEL_MAX = 240, KNOPF_MIN = 62;
  function kachelMasse(k) {
    if (!k || typeof k !== "object") return null;
    var b = Math.round(+k.breite) || 0, h = Math.round(+k.hoehe) || 0, v = +k.verhaeltnis;
    if (v > 0 && isFinite(v)) {
      if (b > 0 && !(h > 0)) h = Math.round(b / v);
      else if (h > 0 && !(b > 0)) b = Math.round(h * v);
      else if (!(b > 0) && !(h > 0)) { if (v < 1) { b = 58; h = Math.round(58 / v); } else { h = 66; b = Math.round(66 * v); } }
    }
    if (!(b > 0) || !(h > 0)) return null;
    b = Math.max(KACHEL_MIN, Math.min(KACHEL_MAX, b)); h = Math.max(KACHEL_MIN, Math.min(KACHEL_MAX, h));
    return { breite: b, hoehe: h, knopf: Math.max(b, KNOPF_MIN), canvasBreite: b * 2, canvasHoehe: h * 2 };
  }

  // Breite Orte: Eine Leiste mit umbruchAmPc bricht um, wenn ein Vorfahr die Klasse ds-breit hat (setzt die App, z. B. am PC)
  // oder wenn die Leiste selbst mindestens UMBRUCH_AB breit ist.
  var UMBRUCH_AB = 600;

  // Wischleiste: eine Reihe zum seitlichen Wischen, rastet ein. Mit bild als Kachel (72 × 72, Name darunter), sonst als Chip.
  //   const w = ImagicosmosDesign.wischleiste(ort, { eintraege: [{ id, name, bild: canvas => … }], gewaehlt, wahl: id => …,
  //     umbruchAmPc: true, label: "Filter", kachel: { breite, hoehe } });   w.setzen(id); w.neu(eintraege); w.gewaehlt(); w.element
  //   ab 1.4.0 kachel: andere Größe der Kacheln (siehe kachelMasse); die Zeichenfläche ist doppelt so groß wie die Kachel.
  function wischleiste(ort, o) {
    o = o || {};
    var el = neuEl("div", "ds-wisch" + (o.umbruchAmPc ? " ds-wisch-umbruch" : ""));
    el.setAttribute("role", "group");
    if (o.label) el.setAttribute("aria-label", o.label);
    var gewaehlt = o.gewaehlt, v = leisteVerhalten(el), knoepfe = {}, masse = kachelMasse(o.kachel);
    if (masse) {   // ab 1.4.0: eigene Größe der Kacheln (sonst bleibt alles wie 1.3.0)
      el.classList.add("ds-wisch-masse");
      el.style.setProperty("--ds-kachel-breite", masse.breite + "px"); el.style.setProperty("--ds-kachel-hoehe", masse.hoehe + "px");
      el.style.setProperty("--ds-kachel-knopf", masse.knopf + "px");
    }
    function bauen(eintraege) {
      el.textContent = ""; knoepfe = {};
      (eintraege || []).forEach(function (e) {
        var b;
        if (typeof e.bild === "function") {
          b = neuEl("button", "ds-kachel");
          var c = d.createElement("canvas"); c.width = masse ? masse.canvasBreite : 144; c.height = masse ? masse.canvasHoehe : 144; c.setAttribute("aria-hidden", "true");
          try { e.bild(c); } catch (x) { /* ohne Vorschaubild */ }
          b.appendChild(c); b.appendChild(neuEl("span", null, e.name));
        } else b = neuEl("button", "ds-chip", e.name);
        b.type = "button"; b.setAttribute("data-id", e.id);
        b.setAttribute("aria-pressed", e.id === gewaehlt ? "true" : "false");
        b.addEventListener("click", function () {
          setzen(e.id);
          if (o.wahl) o.wahl(e.id);
        });
        knoepfe[e.id] = b; el.appendChild(b);
      });
      v.tabStelle(knoepfe[gewaehlt]);
    }
    function setzen(id) {
      gewaehlt = id;
      Object.keys(knoepfe).forEach(function (k) { knoepfe[k].setAttribute("aria-pressed", k === String(id) ? "true" : "false"); });
      v.tabStelle(knoepfe[id]);
      v.zeigen(knoepfe[id]);
    }
    bauen(o.eintraege);
    if (ort) ort.appendChild(el);
    if (o.umbruchAmPc && wurzel.ResizeObserver) {
      new wurzel.ResizeObserver(function () { el.classList.toggle("ds-wisch-breit", el.clientWidth >= UMBRUCH_AB); }).observe(el);
    }
    v.zeigen(knoepfe[gewaehlt]);
    return {
      element: el, setzen: setzen, gewaehlt: function () { return gewaehlt; },
      neu: function (eintraege) { var l = el.scrollLeft; bauen(eintraege); el.scrollLeft = l; },
      zeigen: function () { v.zeigen(knoepfe[gewaehlt]); }
    };
  }

  function standardFormat(r, w) {
    if (r.schalter) return w ? "an" : "aus";
    var z = String(w).replace("-", "−");
    return (w > 0 && r.min < 0 ? "+" : "") + z;
  }

  // Regler (ab 1.6.0, Karte #212): macht aus einem fertigen <input type="range"> einen Schieberegler, der sich beim Scrollen nicht verstellt.
  // Ziehen geht nur am runden Knopf und nur seitwärts; senkrecht rollt die Seite, auch wenn der Finger auf dem Knopf beginnt. Ein Tipp auf die
  // Linie ändert nichts (mit stelle: true springt der Knopf dorthin, z. B. für eine Stelle im Lied). „−“ und „+“ ändern um einen Schritt,
  // gedrückt halten läuft weiter. Das Feld bleibt dasselbe: value, min, max, step, disabled und die Ereignisse input und change wie gewohnt.
  // o: { stelle, knoepfe: true, flaeche: Element (nur mit knoepfe: false: hört dort, ohne das Feld zu umschließen), rand: halbe Breite des Knopfs, Zahl oder Funktion }
  //   ImagicosmosDesign.regler(feld);   ImagicosmosDesign.regler(musik, { stelle: true });
  var LOS = 6, TREFFER = 22, HALTEN_AB = 450, HALTEN_TAKT = 90;
  // Rechenteile (auch unter Node.js): Mitte des Knopfs und Wert an einer Stelle, x und breite in Bildschirmpunkten
  function reglerMitte(wert, min, max, breite, rand) { return rand + (max > min ? (wert - min) / (max - min) : 0) * Math.max(0, breite - 2 * rand); }
  function reglerWertBei(x, min, max, breite, rand) { return min + Math.max(0, Math.min(1, (x - rand) / Math.max(1, breite - 2 * rand))) * (max - min); }

  function regler(ein, o) {
    o = o || {};
    if (ein.dsRegler) return ein.dsRegler;
    var knoepfe = o.knoepfe !== false, flaeche = knoepfe ? null : o.flaeche, rand = function () { return typeof o.rand === "function" ? o.rand() : o.rand || 13; }, huelle = null, pm = [];
    var klasse = "ds-schiebe-feld" + (knoepfe || !o.flaeche ? " ds-schiebe-rund" : "");
    if (!flaeche) {
      huelle = neuEl("span", "ds-schieber" + (knoepfe ? "" : " ds-ohne-knoepfe")); flaeche = neuEl("span", "ds-bahn");
      ein.parentNode.insertBefore(huelle, ein);
      // für Vorleser und Tastatur gibt es weiter nur das Feld selbst (Pfeiltasten)
      if (knoepfe) pm = ["−", "+"].map(function (z) { var b = neuEl("button", "ds-schritt"); b.appendChild(neuEl("span", null, z)); b.type = "button"; b.tabIndex = -1; b.setAttribute("aria-hidden", "true"); return b; });
      if (pm[0]) huelle.appendChild(pm[0]);
      huelle.appendChild(flaeche); flaeche.appendChild(ein);
      if (pm[1]) huelle.appendChild(pm[1]);
    }
    klasse.split(" ").forEach(function (k) { ein.classList.add(k); });
    flaeche.classList.add("ds-schiebe-flaeche"); flaeche.style.touchAction = "pan-y";   // auch direkt, falls die App die Klassen neu setzt
    if (o.stelle) flaeche.classList.add("ds-stelle");

    function zahl(name, sonst) { var z = parseFloat(ein[name]); return isNaN(z) ? sonst : z; }
    function min() { return zahl("min", 0); }
    function max() { return zahl("max", 100); }
    function melde(t) { ein.dispatchEvent(new wurzel.Event(t, { bubbles: true })); }
    function fuellen() {
      var a = min(), b = max(), q = function (w) { return b > a ? (w - a) / (b - a) : 0; }, w = +ein.value, von = q(a < 0 && b > 0 ? 0 : a), bis = q(w);
      var links = Math.min(von, bis);   // ganz links beginnt die Linie am Rand, nicht erst unter dem Knopf
      ein.style.setProperty("--ds-von", links > 0 ? "calc(13px + (100% - 26px) * " + links + ")" : "0%"); ein.style.setProperty("--ds-bis", Math.max(von, bis));
      if (pm[0]) { pm[0].disabled = ein.disabled; pm[1].disabled = ein.disabled; pm[0].classList.toggle("ds-ende", w <= a); pm[1].classList.toggle("ds-ende", w >= b); }
    }
    // Setzt die App feld.value, zieht die gefüllte Linie von selbst mit; min, max und disabled ebenso
    var art = Object.getOwnPropertyDescriptor(wurzel.HTMLInputElement.prototype, "value");
    Object.defineProperty(ein, "value", { configurable: true, enumerable: true,
      get: function () { return art.get.call(ein); }, set: function (w) { art.set.call(ein, w); fuellen(); } });
    if (wurzel.MutationObserver) new wurzel.MutationObserver(fuellen).observe(ein, { attributes: true, attributeFilter: ["min", "max", "step", "disabled", "value"] });
    ein.addEventListener("input", fuellen);
    // Wert setzen wie der Nutzer: der Browser rundet auf den Schritt; gemeldet wird nur eine echte Änderung
    function stellen(w) { var vor = ein.value; ein.value = String(w); if (ein.value === vor) return false; melde("input"); return true; }

    var zug = null, gezogen = false;
    function amKnopf(ev) {
      var r = ein.getBoundingClientRect();
      return Math.abs(ev.clientX - r.left - reglerMitte(+ein.value, min(), max(), r.width, rand())) <= Math.max(TREFFER, rand()) && Math.abs(ev.clientY - r.top - r.height / 2) <= Math.max(TREFFER, r.height / 2);
    }
    flaeche.addEventListener("pointerdown", function (ev) {
      gezogen = false;
      if (ev.button > 0 || ein.disabled || zug || !amKnopf(ev)) return;
      zug = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, wert: +ein.value, los: false };
      try { flaeche.setPointerCapture(ev.pointerId); } catch (x) { /* ohne geht es auch */ }
    });
    flaeche.addEventListener("pointermove", function (ev) {
      if (!zug || ev.pointerId !== zug.id) return;
      var dx = ev.clientX - zug.x, dy = ev.clientY - zug.y;
      if (!zug.los) {
        if (Math.abs(dx) < LOS || Math.abs(dx) < Math.abs(dy)) return;   // noch kein Ziehen, vielleicht Scrollen
        zug.los = gezogen = true; zug.x += dx < 0 ? -LOS : LOS; ein.classList.add("ds-zieht"); dx = ev.clientX - zug.x;
      }
      stellen(zug.wert + dx / Math.max(1, ein.getBoundingClientRect().width - 2 * rand()) * (max() - min()));
      ev.preventDefault();
    });
    function ende(ev) {
      if (!zug || ev.pointerId !== zug.id) return;
      var z = zug; zug = null; ein.classList.remove("ds-zieht");
      if (!z.los) return;
      if (ev.type === "pointercancel") stellen(z.wert);   // abgebrochen: wieder der Wert von vorher
      melde("change");
    }
    flaeche.addEventListener("pointerup", ende); flaeche.addEventListener("pointercancel", ende);
    // click kommt nur bei einem echten Tipp, nie nach dem Scrollen (und nicht von einer Beschriftung, die auf das Feld zeigt)
    flaeche.addEventListener("click", function (ev) {
      if (gezogen) { gezogen = false; ev.preventDefault(); return; }
      if (ein.disabled || !ev.detail) return;
      if (o.stelle && !amKnopf(ev)) { var r = ein.getBoundingClientRect(); if (stellen(reglerWertBei(ev.clientX - r.left, min(), max(), r.width, rand()))) melde("change"); }
      ein.classList.add("ds-hier"); wurzel.setTimeout(function () { ein.classList.remove("ds-hier"); }, 350);
      if (ev.pointerType === "mouse") ein.focus({ preventScroll: true });   // am PC danach mit den Pfeiltasten weiter
    });

    pm.forEach(function (b, i) {
      var uhr = 0, lief = 0, geaendert = false, y = 0;
      function schritt(mal) { return stellen(+ein.value + (i ? 1 : -1) * zahl("step", 1) * mal); }
      function weiter() { lief++; if (ein.disabled) { halt(); return; } if (schritt(lief > 15 ? 3 : 1)) geaendert = true; uhr = wurzel.setTimeout(weiter, HALTEN_TAKT); }
      function halt() { wurzel.clearTimeout(uhr); uhr = 0; if (geaendert) { geaendert = false; melde("change"); } }
      b.addEventListener("pointerdown", function (ev) { if (ev.button > 0) return; halt(); lief = 0; y = ev.clientY; uhr = wurzel.setTimeout(weiter, HALTEN_AB); });
      b.addEventListener("pointermove", function (ev) { if (uhr && Math.abs(ev.clientY - y) > 10) halt(); });
      ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { b.addEventListener(t, halt); });
      b.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
      b.addEventListener("click", function () { if (!lief && schritt(1)) melde("change"); lief = 0; });
    });
    fuellen();
    ein.dsRegler = { feld: ein, element: huelle || flaeche, neu: fuellen };
    return ein.dsRegler;
  }

  // Einzelregler: oben die Regler als Chips (Punkt bei verändertem Wert), darunter genau EIN Schieber für den gewählten,
  // darunter „Auf 0 stellen“. Schalter-Regler (schalter: true, Wert true/false) schalten beim Antippen um.
  //   const r = ImagicosmosDesign.einzelregler(ort, { regler: [{ id, name, min, max, schritt, wert, schalter, format }], gewaehlt,
  //     aendern: (id, wert) => …, nullText: "Auf 0 stellen", label: "Regler" });   r.setzen(id, wert); r.wert(id); r.waehlen(id)
  var regler_ = regler;   // im Einzelregler heißt die Suche nach der Kennung ebenfalls regler
  function einzelregler(ort, o) {
    o = o || {};
    var nr = ++teilNr, liste = (o.regler || []).map(function (r) {
      return { id: r.id, name: r.name, min: r.min == null ? -100 : +r.min, max: r.max == null ? 100 : +r.max, schritt: r.schritt || 1,
        wert: r.schalter ? !!r.wert : +(r.wert || 0), schalter: !!r.schalter, format: r.format };
    });
    function regler(id) { return liste.filter(function (r) { return r.id === id; })[0]; }
    var schieberArt = liste.filter(function (r) { return !r.schalter; });
    var gewaehlt = regler(o.gewaehlt) && !regler(o.gewaehlt).schalter ? o.gewaehlt : (schieberArt[0] || {}).id;
    var el = neuEl("div", "ds-einzel");
    var chips = neuEl("div", "ds-wisch ds-wisch-umbruch");
    chips.setAttribute("role", "group"); chips.setAttribute("aria-label", o.label || "Regler");
    var v = leisteVerhalten(chips), knoepfe = {};
    var feld = neuEl("div", "ds-regler"), lab = neuEl("label"), aus = neuEl("output"), ein = d.createElement("input");
    ein.type = "range"; ein.id = "ds-regler-" + nr; lab.htmlFor = ein.id; aus.htmlFor = ein.id;
    feld.appendChild(lab); feld.appendChild(aus); feld.appendChild(ein);
    regler_(ein);
    var reihe = neuEl("div", "ds-knoepfe ds-einzel-knoepfe"), null0 = neuEl("button", "ds-knopf ds-zweit ds-null", o.nullText || "Auf 0 stellen");
    null0.type = "button"; reihe.appendChild(null0);
    liste.forEach(function (r) {
      var b = neuEl("button", "ds-chip"); b.type = "button"; b.setAttribute("data-id", r.id);
      b.appendChild(neuEl("span", null, r.name));
      var p = neuEl("span", "ds-punkt"); p.appendChild(neuEl("span", "ds-nur-vorleser", " (verändert)")); b.appendChild(p);
      b.addEventListener("click", function () {
        if (r.schalter) { r.wert = !r.wert; zeigen(); if (o.aendern) o.aendern(r.id, r.wert); }
        else { gewaehlt = r.id; zeigen(); v.zeigen(b); }
      });
      knoepfe[r.id] = b; chips.appendChild(b);
    });
    el.appendChild(chips); el.appendChild(feld); el.appendChild(reihe);
    function text(r) { return r.format ? r.format(r.wert) : standardFormat(r, r.wert); }
    function zeigen() {
      liste.forEach(function (r) {
        var b = knoepfe[r.id];
        b.setAttribute("aria-pressed", (r.schalter ? r.wert : r.id === gewaehlt) ? "true" : "false");
        b.lastChild.hidden = r.schalter || !r.wert;
      });
      var r = regler(gewaehlt);
      feld.hidden = reihe.hidden = !r;
      if (!r) return;
      lab.textContent = r.name; ein.min = r.min; ein.max = r.max; ein.step = r.schritt; ein.value = r.wert;
      ein.setAttribute("data-id", r.id);
      aus.textContent = text(r);
      null0.disabled = !r.wert;
      v.tabStelle(knoepfe[gewaehlt]);
    }
    ein.addEventListener("input", function () {
      var r = regler(gewaehlt); if (!r) return;
      r.wert = +ein.value; aus.textContent = text(r); null0.disabled = !r.wert; knoepfe[r.id].lastChild.hidden = !r.wert;
      if (o.aendern) o.aendern(r.id, r.wert);
    });
    null0.addEventListener("click", function () {
      var r = regler(gewaehlt); if (!r || !r.wert) return;
      r.wert = 0; zeigen(); if (o.aendern) o.aendern(r.id, 0);
      ein.focus({ preventScroll: true });   // der Knopf ist jetzt aus: der Fokus geht nicht verloren
    });
    zeigen();
    if (ort) ort.appendChild(el);
    v.zeigen(knoepfe[gewaehlt]);
    return {
      element: el, schieber: ein,
      setzen: function (id, w) { var r = regler(id); if (!r) return; r.wert = r.schalter ? !!w : +(w || 0); zeigen(); },
      wert: function (id) { var r = regler(id); return r ? r.wert : undefined; },
      waehlen: function (id) { var r = regler(id); if (r && !r.schalter) { gewaehlt = id; zeigen(); v.zeigen(knoepfe[id]); } },
      gewaehlt: function () { return gewaehlt; }
    };
  }

  // Halten: langes Drücken (Finger, Maus, Stift) ruft nach ms an() auf, Loslassen aus(). Kurzes Tippen löst nichts aus.
  // Tastatur: Leertaste halten (nur, wenn das Element selbst den Fokus hat). Kein Kontextmenü auf dem Element.
  // Die App setzt am Element selbst touch-action:none (sonst rollt oder zoomt der Browser beim langen Drücken) und
  // user-select:none. o: { an, aus, ms: 300, bewegung: 10 (so weit darf der Finger vorher wandern), pruefen: ev => true/false }
  //   const h = ImagicosmosDesign.halten(foto, { an: () => …, aus: () => … });   h.ende(); h.aktiv()
  function halten(element, o) {
    o = o || {};
    var ms = o.ms == null ? 300 : o.ms, weit = o.bewegung == null ? 10 : o.bewegung, uhr = 0, aktiv = false, start = null;
    if (element.tabIndex < 0) element.tabIndex = 0;
    function an() { if (aktiv) return; aktiv = true; if (o.an) o.an(); }
    function aus() { wurzel.clearTimeout(uhr); uhr = 0; start = null; if (!aktiv) return; aktiv = false; if (o.aus) o.aus(); }
    function runter(ev) {
      if (ev.button > 0 || (o.pruefen && !o.pruefen(ev))) return;
      wurzel.clearTimeout(uhr); start = { x: ev.clientX, y: ev.clientY };
      uhr = wurzel.setTimeout(function () { uhr = 0; an(); }, ms);
    }
    function bewegt(ev) {
      if (!uhr || !start) return;
      if (Math.abs(ev.clientX - start.x) > weit || Math.abs(ev.clientY - start.y) > weit) { wurzel.clearTimeout(uhr); uhr = 0; start = null; }
    }
    function menue(ev) { ev.preventDefault(); }
    function taste(ev) {
      if (ev.target !== element || (ev.key !== " " && ev.key !== "Spacebar")) return;
      ev.preventDefault();
      if (!ev.repeat) an();
    }
    function tasteLos(ev) { if (ev.target === element && (ev.key === " " || ev.key === "Spacebar")) aus(); }
    element.addEventListener("pointerdown", runter);
    element.addEventListener("pointermove", bewegt);
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { element.addEventListener(t, aus); });
    element.addEventListener("contextmenu", menue);
    element.addEventListener("keydown", taste);
    element.addEventListener("keyup", tasteLos);
    element.addEventListener("blur", aus);
    return {
      aktiv: function () { return aktiv; },
      abbrechen: aus,   // ab 1.8.0: z. B. wenn ein zweiter Finger dazukommt
      ende: function () {
        aus();
        element.removeEventListener("pointerdown", runter); element.removeEventListener("pointermove", bewegt);
        ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { element.removeEventListener(t, aus); });
        element.removeEventListener("contextmenu", menue); element.removeEventListener("keydown", taste);
        element.removeEventListener("keyup", tasteLos); element.removeEventListener("blur", aus);
      }
    };
  }

  // --- Zoomen (ab 1.8.0, Karte #250) ----------------------------------------------------------------------
  // Rechenteile: Der Inhalt liegt mit seiner Mitte bei (cx, cy) in der Fläche, ist um s vergrößert und um (x, y) verschoben.
  // So vergrößern, dass der Punkt (px, py) der Fläche stehen bleibt → { s, x, y }
  function zoomUm(st, neu, px, py, cx, cy) {
    var k = neu / st.s;
    return { s: neu, x: px - cx - (px - cx - st.x) * k, y: py - cy - (py - cy - st.y) * k };
  }
  // Verschiebung einer Achse begrenzen: c Mitte und g Größe des Inhalts (ohne Vergrößerung), w Größe der Fläche.
  // Größer als die Fläche: kein leerer Rand. Kleiner: in der Mitte.
  function zoomGrenze(t, c, g, s, w) {
    if (g * s <= w) return w / 2 - c;
    return Math.min(g * s / 2 - c, Math.max(w - c - g * s / 2, t));
  }

  // Zoomen: zwei Finger vergrößern, ein Finger verschiebt (nur wenn vergrößert), Doppeltippen vergrößert und zurück; Mausrad, Tastatur.
  // flaeche: feststehender Ausschnitt (position: relative); o.inhalt: Element darin, das vergrößert wird.
  // o: { inhalt, max: 5, doppel: 2.5, pruefen: ev => darf dieser Finger verschieben?, griff: art => … ("zwei", "schieben", "doppel": jetzt
  //      gehört die Bewegung dem Zoom, eigene Tipps und Züge abbrechen), aendern: stufe => … }
  // → { stufe(), griffe(), ganz(weich), zoomen(stufe), taste(ev, ohnePfeile), breiteWar(breite), ende() }
  function zoomen(flaeche, o) {
    var inhalt = o.inhalt, max = o.max || 5, doppel = o.doppel || 2.5, st = { s: 1, x: 0, y: 0 }, gemeldet = 1;
    var finger = [], darf = false, schiebt = false, tipp = null, letzter = null, schlucken = false, radUhr = 0;
    var dok = flaeche.ownerDocument;
    flaeche.classList.add("ds-zoom");
    function lage() { return { x: inhalt.offsetLeft + inhalt.offsetWidth / 2, y: inhalt.offsetTop + inhalt.offsetHeight / 2, b: inhalt.offsetWidth, h: inhalt.offsetHeight }; }
    function punkt(ev) { var r = flaeche.getBoundingClientRect(); return { x: ev.clientX - r.left - flaeche.clientLeft, y: ev.clientY - r.top - flaeche.clientTop }; }
    function griff(art) { if (o.griff) o.griff(art); }
    function anwenden(weich) {
      if (st.s <= 1.001) st = { s: 1, x: 0, y: 0 };
      else {
        var l = lage();
        st.x = zoomGrenze(st.x, l.x, l.b, st.s, flaeche.clientWidth); st.y = zoomGrenze(st.y, l.y, l.h, st.s, flaeche.clientHeight);
      }
      inhalt.classList.toggle("ds-zoom-weich", !!weich);
      inhalt.style.transform = st.s === 1 ? "" : "translate(" + st.x + "px, " + st.y + "px) scale(" + st.s + ")";
      flaeche.style.setProperty("--ds-zoom", String(st.s));
      flaeche.classList.toggle("ds-gezoomt", st.s > 1);
      if (st.s !== gemeldet) { gemeldet = st.s; if (o.aendern) o.aendern(st.s); }
    }
    function auf(neu, p, weich) {
      var l = lage();
      st = zoomUm(st, Math.min(max, Math.max(1, neu)), p.x, p.y, l.x, l.y);
      anwenden(weich);
    }
    function mitte() { return { x: flaeche.clientWidth / 2, y: flaeche.clientHeight / 2 }; }
    function ganz(weich) { st = { s: 1, x: 0, y: 0 }; anwenden(weich); }
    function halten2(id) { try { flaeche.setPointerCapture(id); } catch (x) { /* geht auch ohne */ } }
    function paar() { var a = finger[0], b = finger[1]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y))) }; }

    function runter(ev) {
      if (ev.button > 0) return;
      if (ev.isPrimary) finger = [];   // ein neuer erster Finger: verlorene alte zählen nicht mehr
      finger = finger.filter(function (f) { return f.id !== ev.pointerId; });
      var p = punkt(ev); finger.push({ id: ev.pointerId, x: p.x, y: p.y });
      if (finger.length === 1) {
        var knopf = ev.target.closest && ev.target.closest("button, a");   // darauf kein Doppeltippen; ziehen geht
        schlucken = false; schiebt = false;
        darf = (!o.pruefen || !!o.pruefen(ev));
        tipp = { knopf: !!knopf, x: p.x, y: p.y, t: Date.now(), zweiter: !knopf && !!letzter && Date.now() - letzter.t < 300 && Math.abs(p.x - letzter.x) < 30 && Math.abs(p.y - letzter.y) < 30 };
        if (tipp.zweiter) griff("doppel");
      } else if (finger.length === 2) {
        tipp = letzter = null; schiebt = false; schlucken = true;
        finger.forEach(function (f) { halten2(f.id); });
        griff("zwei");
      }
    }
    function bewegt(ev) {
      var f = finger.filter(function (x) { return x.id === ev.pointerId; })[0]; if (!f) return;
      var p = punkt(ev);
      if (finger.length >= 2) {
        var alt = paar(); f.x = p.x; f.y = p.y;
        if (f !== finger[0] && f !== finger[1]) return;
        var neu = paar(), l = lage();
        st = zoomUm(st, Math.min(max, Math.max(1, st.s * neu.d / alt.d)), alt.x, alt.y, l.x, l.y);
        st.x += neu.x - alt.x; st.y += neu.y - alt.y;
        anwenden();
        return;
      }
      if (tipp && Math.abs(p.x - tipp.x) <= 8 && Math.abs(p.y - tipp.y) <= 8) return;   // noch ein Tipp
      if (tipp || !schiebt) {
        tipp = letzter = null;
        if (!schiebt && darf && st.s > 1) { schiebt = schlucken = true; halten2(f.id); griff("schieben"); }
      }
      if (schiebt) { st.x += p.x - f.x; st.y += p.y - f.y; }
      f.x = p.x; f.y = p.y;
      if (schiebt) anwenden();
    }
    function hoch(ev) {
      var vorher = finger.length;
      finger = finger.filter(function (f) { return f.id !== ev.pointerId; });
      if (finger.length === vorher) return;
      if (finger.length) { schiebt = finger.length === 1 && st.s > 1; return; }   // der letzte Finger verschiebt weiter
      schiebt = false;
      if (st.s > 1 && st.s < 1.05) ganz(true);
      var t = tipp; tipp = null;
      if (!t || t.knopf || ev.type !== "pointerup" || Date.now() - t.t > 300) { letzter = null; return; }
      if (!t.zweiter) { letzter = { x: t.x, y: t.y, t: Date.now() }; return; }
      letzter = null; schlucken = true;
      if (st.s > 1) ganz(true); else auf(doppel, t, true);
    }
    // Nach Ziehen, zwei Fingern oder Doppeltippen kommt vom Browser noch ein „click“: Er gilt nicht (Tastatur-Klicks: detail 0)
    function klick(ev) { if (schlucken && ev.detail !== 0) { ev.stopPropagation(); ev.preventDefault(); } }
    function rad(ev) {
      if (!ev.deltaY) return;
      ev.preventDefault(); griff("rad");
      auf(st.s * Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 16 : 1) * (ev.ctrlKey ? 0.01 : 0.002)), punkt(ev));
      wurzel.clearTimeout(radUhr);
      radUhr = wurzel.setTimeout(function () { if (st.s > 1 && st.s < 1.05) ganz(true); }, 250);
    }
    // + und − vergrößern und verkleinern, Pfeile verschieben (nur wenn vergrößert); true = verbraucht
    function taste(ev, ohnePfeile) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return false;
      if (ev.target && ev.target.matches && ev.target.matches("textarea, select, input:not([type=range]):not([type=checkbox])")) return false;
      var p = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key];
      if (ev.key === "+" || ev.key === "=") auf(st.s * 1.5, mitte(), true);
      else if (ev.key === "-" || ev.key === "−") { if (st.s / 1.5 < 1.05) ganz(true); else auf(st.s / 1.5, mitte(), true); }
      else if (p && st.s > 1 && !ohnePfeile) { st.x += p[0] * 60; st.y += p[1] * 60; anwenden(true); }
      else return false;
      ev.preventDefault();
      return true;
    }
    flaeche.addEventListener("pointerdown", runter, true);
    flaeche.addEventListener("click", klick, true);
    flaeche.addEventListener("wheel", rad, { passive: false });
    dok.addEventListener("pointermove", bewegt, true);
    dok.addEventListener("pointerup", hoch, true); dok.addEventListener("pointercancel", hoch, true);
    var ro = wurzel.ResizeObserver ? new wurzel.ResizeObserver(function () { if (st.s > 1) anwenden(); }) : null;
    if (ro) ro.observe(flaeche);
    return {
      stufe: function () { return st.s; },
      griffe: function () { return finger.length; },
      ganz: ganz,
      zoomen: function (stufe, weich) { auf(stufe, mitte(), weich); },
      taste: taste,
      // Der Inhalt hat ein anderes Bild bekommen und war vorher so breit: gleich groß weiterzeigen
      breiteWar: function (b) { if (st.s > 1 && b > 0 && inhalt.offsetWidth) { st.s = Math.min(max, Math.max(1, st.s * b / inhalt.offsetWidth)); anwenden(); } },
      ende: function () {
        wurzel.clearTimeout(radUhr); if (ro) ro.disconnect(); finger = [];
        flaeche.removeEventListener("pointerdown", runter, true); flaeche.removeEventListener("click", klick, true); flaeche.removeEventListener("wheel", rad, { passive: false });
        dok.removeEventListener("pointermove", bewegt, true); dok.removeEventListener("pointerup", hoch, true); dok.removeEventListener("pointercancel", hoch, true);
        inhalt.style.transform = ""; inhalt.classList.remove("ds-zoom-weich"); flaeche.classList.remove("ds-zoom", "ds-gezoomt"); flaeche.style.removeProperty("--ds-zoom");
      }
    };
  }

  var api = {
    VERSION: VERSION,
    melden: melden, fragen: fragen, arbeit: arbeit, arbeitEnde: arbeitEnde, arbeitLaeuft: arbeitLaeuft,
    meldungDauer: meldungDauer, fortschritt: fortschritt, knopfKlasse: knopfKlasse, frageHtml: frageHtml,
    wischleiste: wischleiste, einzelregler: einzelregler, regler: regler, reglerMitte: reglerMitte, reglerWertBei: reglerWertBei, halten: halten, zoomen: zoomen, zoomUm: zoomUm, zoomGrenze: zoomGrenze, mitteRollen: mitteRollen, leistePfeil: leistePfeil, UMBRUCH_AB: UMBRUCH_AB,
    kachelMasse: kachelMasse,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  wurzel.ImagicosmosDesign = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
