// Baustein „bildbearbeitung“ – das Bearbeitungsfenster (seit 1.2.0, ab 1.3.0 im einheitlichen Bedienkonzept „Foto bearbeiten“, Karte #124):
// oben Abbrechen | Titel | Übernehmen, darunter das Foto, darunter ein fest hohes Feld und die Werkzeugreihe Zuschnitt / Anpassen / Filter
// (dazu Zurücksetzen). Am PC stehen Feld und Werkzeuge rechts neben dem Foto (360 breit). Lange auf das Foto drücken zeigt das Original.
// Gerechnet wird alles im Rechenkern (bild-bearbeitung.js, window.ImagicosmosBildBearbeitung), der vorher geladen sein muss.
// Ab 1.3.0 braucht das Fenster den Baustein design ab 1.3.0 (design.js: ImagicosmosDesign.wischleiste, einzelregler, halten).
// Quelle: Repo imagicosmos/bausteine, bildbearbeitung/bild-fenster.js. In den Apps eine Kopie: NICHT VON HAND ÄNDERN.
// Vorbild: der von Mario angenommene Entwurf bildbearbeitung/entwurf.html. Aussehen aus dem Baustein design (--ds-…, ds-knopf).
//
//   ImagicosmosBildFenster.oeffnen(blob, einstellung, { formate, andere, titel, maxSeite, qualitaet, texte, ladeanzeige })
//     → Promise<null | { einstellung | null, blob, breite, hoehe, uebertragen }>
//     null = abgebrochen; einstellung null = wieder das Original (blob ist dann das Original); uebertragen: true = die App soll
//     danach Licht, Farbe und Filter auf die anderen Fotos übertragen (Knopf nur mit andere > 0).
//     ladeanzeige (ab 1.2.1): nach „Übernehmen“ zeigt der Baustein „Foto wird berechnet …“ (ImagicosmosDesign.arbeit), bis das
//     Ergebnis da ist. false = ohne; "lassen" = die Anzeige bleibt nach dem Ergebnis stehen, die App beendet sie (arbeitEnde), z. B.
//     nach dem Speichern, damit nichts flackert. Bei einem Fehler endet sie immer.
//     freisteller (ab 1.8.0): Anschluss für „Hintergrund weg“ (siehe bild-freistellen.js). Nur damit gibt es das Werkzeug
//     „Hintergrund“. Ist es benutzt, kommt { freigestellt: { blob, art, breite, hoehe }, blob: null, … } zurück: ein neues Bild, das
//     die App neben das Original legt. Immer zuerst r.freigestellt prüfen; freiMaxSeite (3000) begrenzt seine längere Seite.
//     zoom: true (ab 1.9.0, Karte #250, braucht design ab 1.8.0): ins Foto hineinzoomen (zwei Finger, Doppeltippen, Mausrad, + und −)
//     gesichter (ab 1.10.0, Karte #255): { finden(blob) → Promise<{ gesichter: [{ x, y, b, h }] } | null>, liste: gemerkte Wahl, nurWahl,
//     unschaerfe }: Werkzeug „Gesichter“. Gefundene antippen macht sie unscharf. Alle Listen in Anteilen des ORIGINALS. Zurück kommt dazu
//     gesichter: { liste (nur Entschiedenes, zum Merken), fassung (dieselben im neuen Bild), unscharf, offen, geaendert, eingerechnet }.
//     Das Bild kommt mit unscharfen Gesichtern zurück, auch bei einstellung null. Nur mit nurWahl: true bleibt blob scharf, dann macht
//     die App selbst unscharf (mit gesichter.fassung). „Unschärfe zeigen“ wirkt nur auf die Ansicht, nie auf das Ergebnis
//     ab 1.11.0: übersehene Gesichter selbst markieren, verschieben, Größe ändern (auch ohne finden); gesichter.einverstanden: null oder
//     Datum "JJJJ-MM-TT" der gemerkten Einwilligung zeigt „Alle sind einverstanden“, zurück kommen dann gesichter.einverstanden (true |
//     false) und einverstandenGeaendert. Ist ein Gesicht unscharf, ist einverstanden immer false
//     werkzeug (ab 1.11.0): "schnitt" | "licht" | "filter" | "gesichter" | "hintergrund" – damit beginnt das Fenster; gibt es das nicht: Zuschnitt
//   ImagicosmosBildFenster.zurueck() → für die Zurück-Taste (ab 1.9.0): zeigt erst wieder das ganze Foto, sonst wie „Abbrechen“;
//     true, wenn das Fenster offen war
//   ImagicosmosBildFenster.uebertragen(von, auf) → Einstellung oder null
//   ImagicosmosBildFenster.fassung(blob, einstellung, { maxSeite, qualitaet, gesichter: Liste, unschaerfe }) → Promise<{ blob, breite, hoehe }>
//   ImagicosmosBildFenster.FORMATE: Vorgabe der Formate, [Kennung, Beschriftung, Breite : Höhe] mit 0 = frei, -1 = wie das Foto
//
// Das Original bleibt immer erhalten: Die App speichert die Einstellung und, wenn sie mag, das gerechnete Bild daneben.
(function (wurzel) {
  "use strict";

  var FORMATE = [["frei", "Frei", 0], ["ganz", "Ganzes Foto", -1], ["4:3", "4:3", 4 / 3], ["3:2", "3:2", 1.5], ["16:9", "16:9", 16 / 9], ["1:1", "1:1", 1], ["3:4", "3:4", 0.75]];
  // original und originalHinweis werden ab 1.3.0 nicht mehr gebraucht (statt des Knopfs: lange auf das Foto drücken); sie bleiben für ältere Apps
  var TEXTE = {
    titel: "Foto bearbeiten", zuruecksetzen: "Zurücksetzen", original: "Original anzeigen",
    werkzeug: "Werkzeug", schnitt: "Zuschnitt", licht: "Anpassen", filter: "Filter",
    links: "↺ Links", rechts: "↻ Rechts", spiegeln: "⇋ Spiegeln", linksName: "Links drehen", rechtsName: "Rechts drehen", formate: "Format",
    begradigen: "Begradigen", auto: "✨ Automatisch",
    bri: "Helligkeit", con: "Kontrast", sat: "Farbe", wrm: "Wärme", vig: "Vignette", regler: "Regler", nullStellen: "Auf 0 stellen",
    ausschnitt: function (b, h) { return "Ausschnitt " + b + " × " + h + " Bildpunkte. Rahmen verschieben oder an den Ecken ziehen."; },
    rahmen: "Ausschnitt. Pfeiltasten verschieben, mit Umschalt ändern sie die Größe.",
    originalHinweis: "Du siehst das Original. Noch einmal tippen zeigt wieder die Bearbeitung.",
    originalMarke: "Original", foto: "Foto. Lange drücken zeigt das Original.",
    filterHinweis: "Seitlich wischen für mehr Filter. Lange auf das Foto drücken zeigt das Original.",
    filterHinweisPc: "Maustaste auf dem Foto gedrückt halten zeigt das Original.",
    uebertragen: function (n) { return "Übernehmen und auf " + (n === 1 ? "das andere Foto übertragen" : "die " + n + " anderen Fotos übertragen"); },
    uebertragenHinweis: "Übernimmt die Bearbeitung und überträgt Licht, Farbe und Filter. Zuschnitt, Drehen und Begradigen bleiben bei jedem Foto.",
    berechnen: "Foto wird berechnet …",
    hintergrund: "Hintergrund", person: "👤 Person", motiv: "👆 Motiv antippen", rueckgaengig: "Rückgängig", alsNeues: "Als neues Foto", alsNeuesName: "Als neues Foto speichern",
    freiStart: "Hintergrund weg: Tippe auf „Person“, oder tippe das Motiv selbst an.",
    freiTippen: "Tippe im Foto auf das, was bleiben soll.",
    freiMehr: "Fehlt etwas? Tippe es im Foto an.",
    freiSucht: "Motiv wird gesucht …",
    freiKeinePerson: "Keine Person gefunden. Tippe stattdessen das Motiv an.",
    freiKeinMotiv: "Hier war nichts zu erkennen. Tippe mitten auf das Motiv.",
    freiFehler: "Das hat nicht geklappt. Bitte versuche es noch einmal.",
    freiLadenFrage: function (g) { return "Dafür werden einmal " + g + " geladen. Danach geht es ohne Internet. Dein Foto bleibt auf diesem Gerät."; },
    freiLaden: function (g) { return "Laden (" + g + ")"; }, freiNichtLaden: "Nicht laden",
    freiLaedt: function (p) { return "Wird geladen … " + p + " %"; }, freiAbbrechen: "Laden abbrechen",
    freiOffline: "Laden hat nicht geklappt. Bist du mit dem Internet verbunden?",
    freiKaputt: "Die geladene Datei ist beschädigt und wurde verworfen. Bitte versuche es noch einmal.",
    freiPlatz: "Speichern hat nicht geklappt. Ist auf dem Gerät noch Platz?",
    freiArt: "Neuer Hintergrund", durchsichtig: "Durchsichtig", einfarbig: "Farbe", unscharf: "Unscharf",
    farben: ["Weiß", "Schwarz", "Grau", "Blau", "Grün", "Gelb"], eigeneFarbe: "Eigene Farbe",
    gesichter: "Gesichter", gesZeigen: "Unschärfe zeigen", gesMarke: "Nur Ansicht: ohne Unschärfe",
    gesSucht: "Gesichter werden gesucht …", gesKeine: "Kein Gesicht gefunden.",
    gesTippen: "Tippe ein Gesicht an: unscharf. Noch einmal: wieder scharf.",
    gesFehler: "Gesichter suchen hat nicht geklappt.", gesGemerkt: "Was schon unscharf war, bleibt unscharf.", gesAusserhalb: "Im gewählten Ausschnitt ist kein Gesicht.",
    gesNoch: "Noch einmal suchen",
    gesFehlt: "Fehlt eins? Tippe im Foto darauf.", gesSelbst: "Tippe im Foto auf ein Gesicht, um es unscharf zu machen.",
    gesAlle: "Alle unscharf", gesKleiner: "− Kleiner", gesGroesser: "+ Größer", gesKleinerName: "Markierung kleiner", gesGroesserName: "Markierung größer",
    gesWeg: "Entfernen", gesWegName: "Selbst markiertes Gesicht entfernen",
    gesEinv: "Alle sind einverstanden", gesEinvWeg: "Einwilligung zurücknehmen",
    gesEinvJa: function (datum) { return "Alle auf dem Foto sind einverstanden" + (datum ? " (seit " + datum.slice(8, 10) + "." + datum.slice(5, 7) + "." + datum.slice(0, 4) + ")" : "") + "."; },
    gesEinvEnde: "Ein Gesicht ist unscharf. „Alle sind einverstanden“ gilt deshalb nicht mehr.",
    gesName: function (nr, n, an, eigen) { return "Gesicht " + nr + " von " + n + (eigen ? ", selbst markiert" : "") + ", " + (an ? "unscharf" : "scharf"); },
    abbrechen: "Abbrechen", uebernehmen: "Übernehmen"
  };
  var REGLER = [["str", -15, 15, 0.5], ["bri", -100, 100, 1], ["con", -100, 100, 1], ["sat", -100, 100, 1], ["wrm", -100, 100, 1], ["vig", 0, 100, 1]];
  var SCHARF = 1600;   // ab 1.9.0: längere Seite der genaueren Vorschau beim Hineinzoomen (sonst 900)
  var PC_AB = 900;   // ab dieser Fensterbreite: Feld und Werkzeuge rechts neben dem Foto
  var SVG = {
    schnitt: "M6 2v16h16M2 6h16v16", licht: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM8 15a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
    filter: "M9 5a5 5 0 1 1 0 10A5 5 0 0 1 9 5zM15 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM12 10a5 5 0 1 1 0 10 5 5 0 0 1 0-10z",
    hintergrund: "M12 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM6 20c0-4 2.5-6.5 6-6.5s6 2.5 6 6.5M3 3v3M3 9v3M3 15v3M21 3v3M21 9v3M21 15v3",
    gesichter: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM9 9.5v.5M15 9.5v.5M8.5 14.5c1 1.3 2.1 2 3.5 2s2.5-.7 3.5-2",
    zurueck: "M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"
  };

  var FARBEN = ["#ffffff", "#000000", "#9aa0a8", "#2f6fde", "#2e9d5b", "#f2c230"];   // Namen in TEXTE.farben

  function BB() {
    var b = wurzel.ImagicosmosBildBearbeitung;
    if (!b) throw new Error("bildbearbeitung: bild-bearbeitung.js (Rechenkern) muss vor bild-fenster.js geladen sein");
    return b;
  }
  // Bedienteile aus dem Baustein design (ab 1.3.0). Einmal gefunden, bleiben sie gemerkt.
  var teile = null;
  function teileHolen() {
    var D = wurzel.ImagicosmosDesign;
    if (D && D.wischleiste && D.einzelregler && D.halten) teile = D;
    return teile;
  }
  teileHolen();
  var OHNE_DESIGN = "bildbearbeitung ab 1.3.0: Das Bearbeitungsfenster braucht den Baustein design ab 1.3.0 (design.js mit wischleiste, einzelregler, halten). " +
    "Bitte design nachziehen und design.js vor bild-fenster.js laden.";

  function el(tag, klasse, text) {
    var e = wurzel.document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text != null) e.textContent = text;
    return e;
  }
  function knopf(klasse, text, wert) { var b = el("button", klasse, text); b.type = "button"; if (wert != null) b.dataset.wert = wert; return b; }
  function symbol(d) {
    var ns = "http://www.w3.org/2000/svg", s = wurzel.document.createElementNS(ns, "svg"), p = wurzel.document.createElementNS(ns, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", d); s.appendChild(p);
    return s;
  }
  // Beschriftung eines Reglers mit Wert: „Helligkeit +12“, „Begradigen −1,5°“, „Vignette 30“
  function reglerText(T, k, v) { return T[k === "str" ? "begradigen" : k] + " " + reglerWert(k, v); }
  function reglerWert(k, v) { return (v > 0 && k !== "vig" ? "+" : "") + String(v).replace(".", ",").replace("-", "−") + (k === "str" ? "°" : ""); }

  var ed = null, plan = 0;   // ed: Zustand des offenen Fensters

  function bauen(T, formate, D, frei, zoom, ges) {
    var d = el("dialog", "bf-fenster"), id = "bf-titel-" + Date.now();
    d.setAttribute("aria-labelledby", id);
    d.lang = wurzel.document.documentElement.lang || "de";   // für die Silbentrennung bei großer Schrift (hyphens)
    // Kopf: Abbrechen | Titel | Übernehmen
    var kopf = el("div", "bf-kopf"), h = el("h2", null, T.titel); h.id = id;
    var nein = knopf("ds-knopf ds-zweit bf-abbrechen", T.abbrechen), ja = knopf("ds-knopf bf-fertig", T.uebernehmen);
    kopf.appendChild(nein); kopf.appendChild(h); kopf.appendChild(ja);

    var innen = el("div", "bf-innen");
    // Foto mit Rahmen zum Zuschneiden; lange drücken zeigt das Original
    var foto = el("div", "bf-foto"); foto.setAttribute("role", "group"); foto.setAttribute("aria-label", T.foto);
    var rahmen = el("div", "bf-rahmen"), cv = el("canvas"); cv.setAttribute("aria-hidden", "true");
    var aus = el("div", "bf-ausschnitt"); aus.tabIndex = 0; aus.setAttribute("role", "group"); aus.setAttribute("aria-label", T.rahmen);
    ["nw", "ne", "sw", "se"].forEach(function (g) { var i = el("i"); i.dataset.h = g; aus.appendChild(i); });
    rahmen.appendChild(cv); rahmen.appendChild(aus); foto.appendChild(rahmen);
    var marke = el("div", "bf-marke", T.originalMarke); marke.hidden = true; marke.setAttribute("aria-live", "polite"); foto.appendChild(marke);

    var unten = el("div", "bf-unten");
    // Werkzeugreihe: Zuschnitt, Anpassen, Filter, dazu Zurücksetzen
    var reihe = el("div", "bf-reihe"), werkzeuge = el("div", "bf-werkzeuge"); werkzeuge.setAttribute("role", "group"); werkzeuge.setAttribute("aria-label", T.werkzeug);
    [["schnitt", T.schnitt], ["licht", T.licht], ["filter", T.filter]].concat(ges ? [["gesichter", T.gesichter]] : [], frei ? [["hintergrund", T.hintergrund]] : []).forEach(function (w) {
      var b = knopf("bf-wz", null, w[0]); b.appendChild(symbol(SVG[w[0]])); b.appendChild(el("span", null, w[1])); werkzeuge.appendChild(b);
    });
    var zurueck = knopf("bf-wz bf-zurueck"); zurueck.appendChild(symbol(SVG.zurueck)); zurueck.appendChild(el("span", null, T.zuruecksetzen));
    reihe.appendChild(werkzeuge); reihe.appendChild(zurueck);
    if (frei || ges) {   // fünf oder sechs Knöpfe nebeneinander: lange Wörter an der richtigen Stelle trennen
      reihe.classList.add("bf-vier"); if (frei && ges) reihe.classList.add("bf-fuenf");
      Array.prototype.forEach.call(reihe.querySelectorAll("span"), function (x) { x.textContent = x.textContent.replace("Zurücksetzen", "Zurück\u00ADsetzen").replace("Hintergrund", "Hinter\u00ADgrund").replace("Gesichter", "Ge\u00ADsich\u00ADter").replace("Zuschnitt", "Zu\u00ADschnitt").replace("Anpassen", "An\u00ADpassen"); });
    }

    var bereich = el("div", "bf-bereich"); bereich.setAttribute("role", "region"); bereich.setAttribute("aria-label", T.werkzeug);
    // Zuschnitt: Drehen und Spiegeln, Formate als Wischleiste, Begradigen
    var schnitt = el("div", "bf-teil bf-schnitt"), dreh = el("div", "ds-knoepfe bf-dreh");
    var links = knopf("ds-knopf ds-zweit", T.links), rechts = knopf("ds-knopf ds-zweit", T.rechts), spiegel = knopf("ds-knopf ds-zweit", T.spiegeln);
    links.setAttribute("aria-label", T.linksName); rechts.setAttribute("aria-label", T.rechtsName);
    dreh.appendChild(links); dreh.appendChild(rechts); dreh.appendChild(spiegel);
    schnitt.appendChild(dreh);
    var fmt = D.wischleiste(schnitt, { label: T.formate, umbruchAmPc: true, eintraege: formate.map(function (f) { return { id: f[0], name: f[1] }; }),
      wahl: function (fid) { if (ed) { ed.original = false; formatSetzen(fid); } } });
    fmt.element.classList.add("bf-formate");
    var gerade = el("div", "ds-regler bf-gerade"), gl = el("label"), go = el("output"), gi = el("input");
    gi.type = "range"; gi.min = REGLER[0][1]; gi.max = REGLER[0][2]; gi.step = REGLER[0][3]; gi.dataset.wert = "str"; gi.id = id + "-str"; gl.htmlFor = gi.id; go.htmlFor = gi.id;
    gl.textContent = T.begradigen; gerade.appendChild(gl); gerade.appendChild(go); gerade.appendChild(gi);
    if (D.regler) D.regler(gi);   // ab design 1.6.0: verstellt sich beim Scrollen nicht, mit „−“ und „+“ (Karte #212)
    schnitt.appendChild(gerade);
    var groesse = el("p", "bf-hinweis bf-groesse"); schnitt.appendChild(groesse);

    // Anpassen: ein Schieber für alle Regler, „✨ Automatisch“ als Schalter. Ohne Farbfilter im Browser fehlen Helligkeit, Kontrast, Farbe.
    var licht = el("div", "bf-teil bf-licht"), kann = BB().kannFilter();
    var liste = [{ id: "auto", name: T.auto, schalter: true, wert: false }];
    REGLER.slice(1).forEach(function (r) {
      if (!kann && (r[0] === "bri" || r[0] === "con" || r[0] === "sat")) return;
      liste.push({ id: r[0], name: T[r[0]], min: r[1], max: r[2], schritt: r[3], wert: 0, format: function (v) { return reglerWert(r[0], v); } });
    });
    var regler = D.einzelregler(licht, { regler: liste, gewaehlt: kann ? "bri" : "wrm", nullText: T.nullStellen, label: T.regler,
      aendern: function (k, w) {
        if (!ed) return;
        ed.e[k] = w; ed.original = false;
        zurueckZeigen(); spaeter();
      } });
    regler.element.classList.add("bf-regler");

    // Filter: Kacheln mit Vorschau des eigenen Fotos
    var filter = el("div", "bf-teil bf-filter");
    var kacheln = D.wischleiste(filter, { label: T.filter, umbruchAmPc: true, eintraege: [], gewaehlt: "none",
      wahl: function (f) { if (!ed) return; ed.e.fil = f; ed.original = false; zurueckZeigen(); zeichnen(); } });
    kacheln.element.classList.add("bf-kacheln");
    var filterHinweis = el("p", "bf-hinweis bf-filter-hinweis"); filter.appendChild(filterHinweis);

    [schnitt, licht, filter].forEach(function (x) { bereich.appendChild(x); });

    // Hintergrund (ab 1.8.0, nur mit Anschluss der App): Person oder Motiv antippen, dann durchsichtig, Farbe oder unscharf
    var hinter = null;
    if (frei) {
      hinter = { teil: el("div", "bf-teil bf-hinter") };
      var wahl = el("div", "ds-knoepfe bf-dreh");
      hinter.person = knopf("ds-knopf ds-zweit", T.person); hinter.motiv = knopf("ds-knopf ds-zweit", T.motiv); hinter.zurueck = knopf("ds-knopf ds-zweit bf-schritt", "↶");
      hinter.zurueck.setAttribute("aria-label", T.rueckgaengig); hinter.zurueck.title = T.rueckgaengig; hinter.zurueck.appendChild(el("span", null, " " + T.rueckgaengig));   // schmal: nur das Zeichen
      [hinter.person, hinter.motiv, hinter.zurueck].forEach(function (b) { wahl.appendChild(b); });
      hinter.text = el("p", "bf-hinweis bf-frei-text"); hinter.text.setAttribute("role", "status");
      hinter.balken = el("progress"); hinter.balken.max = 100; hinter.balken.setAttribute("aria-label", T.freiLaedt("").replace(/[\s%]+$/, ""));
      hinter.laden = el("div", "ds-knoepfe bf-dreh"); hinter.ja = knopf("ds-knopf", ""); hinter.nein = knopf("ds-knopf ds-zweit", "");
      hinter.laden.appendChild(hinter.ja); hinter.laden.appendChild(hinter.nein);
      [wahl, hinter.text, hinter.balken, hinter.laden].forEach(function (x) { hinter.teil.appendChild(x); });
      hinter.art = D.wischleiste(hinter.teil, { label: T.freiArt, umbruchAmPc: true, gewaehlt: "durchsichtig",
        eintraege: [{ id: "durchsichtig", name: T.durchsichtig }, { id: "farbe", name: T.einfarbig }, { id: "unscharf", name: T.unscharf }], wahl: function (a) { freiSchritt({ art: a }); } });
      hinter.farben = el("div", "bf-farben"); hinter.farben.setAttribute("role", "group"); hinter.farben.setAttribute("aria-label", T.einfarbig);
      FARBEN.forEach(function (c, i) { var b = knopf("bf-farbe", null, c); b.setAttribute("aria-label", T.farben[i] || c); b.style.setProperty("--bf-farbe", c); b.onclick = function () { freiSchritt({ farbe: c }); }; hinter.farben.appendChild(b); });
      hinter.eigene = el("input", "bf-farbe"); hinter.eigene.type = "color"; hinter.eigene.value = "#c2410c"; hinter.eigene.setAttribute("aria-label", T.eigeneFarbe); hinter.eigene.title = T.eigeneFarbe;
      hinter.eigene.onchange = function () { freiSchritt({ farbe: this.value }); };
      hinter.farben.appendChild(hinter.eigene); hinter.teil.appendChild(hinter.farben); bereich.appendChild(hinter.teil);
      hinter.person.onclick = function () { freiStarten("person"); };
      hinter.motiv.onclick = function () { freiStarten("motiv"); };
      hinter.zurueck.onclick = freiZurueck;
      hinter.ja.onclick = freiLaden;
      hinter.nein.onclick = function () { if (!ed || !ed.frei) return; if (ed.frei.laedt) ed.frei.an.abbrechen(); else { ed.frei.frage = null; freiZeigen(); } };
    }

    // Gesichter (ab 1.10.0, nur mit Angabe der App): Rahmen auf dem Foto antippen; der Schalter wirkt nur auf die Ansicht
    var gesicht = null;
    if (ges) {
      gesicht = { teil: el("div", "bf-teil bf-gesichter"), rahmen: el("div", "bf-gesichtrahmen") };
      gesicht.text = el("p", "bf-hinweis"); gesicht.text.setAttribute("role", "status");
      gesicht.teil.appendChild(gesicht.text);
      var gesReihe = function (l) { var k = el("div", "ds-knoepfe bf-dreh"); l.forEach(function (x) { var b = gesicht[x[0]] = knopf("ds-knopf ds-zweit", x[1]); b.dataset.ges = x[0]; if (x[2]) b.setAttribute("aria-label", x[2]); b.onclick = function () { if (ed) x[3](); }; k.appendChild(b); }); gesicht.teil.appendChild(k); return k; };
      gesReihe([["zeigen", T.gesZeigen, null, function () { ed.ges.zeigen = !ed.ges.zeigen; ed.original = false; abgleichen(); }], ["alle", T.gesAlle, null, gesAlle], ["noch", T.gesNoch, null, gesSuchen]]);
      gesicht.hand = gesReihe([["kleiner", T.gesKleiner, T.gesKleinerName, function () { gesGroesse(1 / 1.2); }], ["groesser", T.gesGroesser, T.gesGroesserName, function () { gesGroesse(1.2); }], ["weg", T.gesWeg, T.gesWegName, gesWeg]]);
      gesReihe([["einv", T.gesEinv, null, gesEinverstanden]]);
      bereich.appendChild(gesicht.teil);
      rahmen.appendChild(gesicht.rahmen);
      foto.addEventListener("pointerdown", function () { if (ed) ed.gehalten = false; }, true);
      foto.addEventListener("keydown", function () { if (ed) ed.gehalten = false; }, true);
      gesicht.rahmen.addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (b && ed && !ed.gehalten) gesTippen(+b.dataset.wert); });
      gesicht.rahmen.addEventListener("focusin", function (ev) { var b = ev.target.closest("button"); if (b && ed && !ed.gesZug) { ed.ges.aktiv = +b.dataset.wert; gesZeigen(); } });
      gesicht.rahmen.addEventListener("keydown", gesTaste);
      rahmen.addEventListener("pointerdown", gesZugAnfang); rahmen.addEventListener("pointermove", gesZug);
      rahmen.addEventListener("pointerup", gesZugEnde); rahmen.addEventListener("pointercancel", gesZugEnde);
    }

    // Übertragen (nur mit anderen Fotos)
    var weiter = el("div", "bf-weiter"), ueb = knopf("ds-knopf ds-zweit bf-uebertragen", ""), uebHinweis = el("p", "ds-nur-vorleser", T.uebertragenHinweis);
    uebHinweis.id = id + "-ueb"; ueb.setAttribute("aria-describedby", uebHinweis.id);
    weiter.appendChild(ueb); weiter.appendChild(uebHinweis);

    unten.appendChild(bereich); unten.appendChild(weiter); unten.appendChild(reihe);
    innen.appendChild(foto); innen.appendChild(unten);
    d.appendChild(kopf); d.appendChild(innen);
    wurzel.document.body.appendChild(d);

    var t = { d: d, foto: foto, cv: cv, rahmen: rahmen, aus: aus, marke: marke, unten: unten, zurueck: zurueck, werkzeuge: werkzeuge, bereich: bereich,
      schnitt: schnitt, licht: licht, filter: filter, fmt: fmt, groesse: groesse, gerade: gi, geradeWert: go, regler: regler, kacheln: kacheln,
      filterHinweis: filterHinweis, weiter: weiter, ueb: ueb, kann: kann, hinter: hinter, gesicht: gesicht, ja: ja };

    werkzeuge.onclick = function (ev) { var b = ev.target.closest("button"); if (b && ed) { ed.werkzeug = b.dataset.wert; abgleichen(); } };
    // jede Änderung zeigt wieder die Bearbeitung (nicht mehr das Original)
    links.onclick = function () { ed.e = BB().drehen(ed.e, 3); ed.format = freiesFormat(); ed.original = false; abgleichen(); };
    rechts.onclick = function () { ed.e = BB().drehen(ed.e, 1); ed.format = freiesFormat(); ed.original = false; abgleichen(); };
    spiegel.onclick = function () { ed.e = BB().spiegeln(ed.e); ed.original = false; abgleichen(); };
    zurueck.onclick = function () { ed.e = BB().standard(); ed.original = false; if (ed.frei) freiLeeren(); formatAnfang(true); abgleichen(); };
    gi.oninput = function () { ed.e.str = +this.value; ed.original = false; go.textContent = reglerWert("str", ed.e.str); zurueckZeigen(); spaeter(); };
    nein.onclick = function () { d.close("nein"); };
    ja.onclick = function () { d.close("ja"); };
    ueb.onclick = function () { d.close("uebertragen"); };
    rahmen.addEventListener("pointerdown", ziehAnfang); rahmen.addEventListener("pointermove", ziehen);
    rahmen.addEventListener("pointerup", ziehEnde); rahmen.addEventListener("pointercancel", ziehEnde);
    aus.addEventListener("keydown", tasten);
    // Original: lange auf das Foto drücken (nicht beim Ziehen des Rahmens), Tastatur: Leertaste auf dem Foto
    t.halten = D.halten(foto, {
      pruefen: function (ev) { return !(t.zoom && t.zoom.griffe() > 1) && !(ed && ed.werkzeug === "schnitt" && ev.target.closest && ev.target.closest(".bf-ausschnitt")); },
      an: function () { if (!ed) return; ed.original = true; ed.gehalten = true; zeichnen(); if (wurzel.navigator && wurzel.navigator.vibrate) { try { wurzel.navigator.vibrate(10); } catch (x) { /* ohne */ } } },
      aus: function () { if (!ed) return; ed.original = false; zeichnen(); }
    });
    if (frei || ges) {
      var tippen = function (x, y) { if (ed && ed.werkzeug === "gesichter") gesMarkieren(x, y); else freiTippen(x, y); };
      foto.addEventListener("pointerdown", function () { if (ed) ed.gehalten = false; });
      rahmen.addEventListener("click", function (ev) {
        var r = rahmen.getBoundingClientRect(); if (!ed || ed.gehalten || !r.width || (ev.target.closest && ev.target.closest(".bf-gesicht"))) return;
        var x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
        if (!t.zoom) { tippen(x, y); return; }
        clearTimeout(t.tippUhr); t.tippUhr = setTimeout(function () { tippen(x, y); }, 320);   // erst abwarten, ob es ein Doppeltippen wird
      });
      foto.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && ev.target === foto && ed && ed.werkzeug === "hintergrund") { ev.preventDefault(); freiTippen(0.5, 0.5); }   // Tastatur: Mitte
        else if (ev.key === "Enter" && ev.target === foto && ed && ed.werkzeug === "gesichter") {   // Gesicht in der Mitte von dem, was zu sehen ist; die Pfeile verschieben es
          ev.preventDefault(); var f = foto.getBoundingClientRect(), r = rahmen.getBoundingClientRect();
          gesMarkieren((f.left + f.width / 2 - r.left) / r.width, (f.top + f.height / 2 - r.top) / r.height, true);
        } });
    }
    // Hineinzoomen (ab 1.9.0): Rahmen und Ecken gehören weiter dem Zuschnitt; zeigt der Rahmen das ganze Foto, verschiebt ein Finger das Foto
    if (zoom) t.zoom = D.zoomen(foto, { inhalt: rahmen,
      pruefen: function (ev) { if (ed && ed.werkzeug === "gesichter" && !ed.original && ev.target.closest(".bf-gesicht")) return false;   // darauf verschiebt ein Finger die Markierung
        return !(ed && ed.werkzeug === "schnitt" && !ed.original && aus.contains(ev.target)) || (ev.target === aus && rahmenVoll()); },
      griff: function (art) {
        clearTimeout(t.tippUhr);
        if (art !== "zwei") return;
        t.halten.abbrechen();
        if (ed && ed.gesZug) { var gz = ed.gesZug; ed.gesZug = null; if (gz.weit) { ed.ges.liste[gz.nr] = gz.g; gesZeigen(); } }   // der erste Finger hatte ein Gesicht angefasst
        if (ed && ed.zieh) { ed.e.crop = ed.zieh.c; ed.zieh = null; rahmenZeigen(); zurueckZeigen(); }   // der erste Finger hatte den Rahmen schon angefasst
      },
      aendern: function (s) { if (s > 1) schaerfer(); } });
    d.addEventListener("keydown", function (ev) { if (t.zoom && !ev.defaultPrevented) t.zoom.taste(ev, ev.target !== foto); });
    d.addEventListener("cancel", function (ev) { if (t.zoom && t.zoom.stufe() > 1) { ev.preventDefault(); t.zoom.ganz(true); } });
    // PC: Feld und Werkzeuge rechts (Klasse bf-pc); ds-breit lässt die Wischleisten dort umbrechen
    t.pcFrage = wurzel.matchMedia ? wurzel.matchMedia("(min-width: " + PC_AB + "px)") : null;
    t.pcWechsel = function () { var pc = !!(t.pcFrage && t.pcFrage.matches); d.classList.toggle("bf-pc", pc); unten.classList.toggle("ds-breit", pc); hinweisZeigen(); };
    if (t.pcFrage) { if (t.pcFrage.addEventListener) t.pcFrage.addEventListener("change", t.pcWechsel); else if (t.pcFrage.addListener) t.pcFrage.addListener(t.pcWechsel); }
    t.pcWechsel();
    // das Foto füllt seinen Platz (gleich groß bei jedem Werkzeug)
    if (wurzel.ResizeObserver) { t.ro = new wurzel.ResizeObserver(function () { passen(); }); t.ro.observe(foto); }
    return t;
  }
  function hinweisZeigen() { if (ed && ed.t) ed.t.filterHinweis.textContent = ed.t.d.classList.contains("bf-pc") ? ed.T.filterHinweisPc : ed.T.filterHinweis; }

  // ---------- Hintergrund (ab 1.8.0) ----------
  function FS() { return wurzel.ImagicosmosFreistellen; }
  // Zustand: an (Anschluss), stand (Antwort von an.stand()), maske (grob, ganzes Foto), fein (für die Vorschau), art, farbe,
  // schritte (für „Rückgängig“), modus ("motiv" = tippen), frage (Modell, das geladen werden soll), laedt (Prozent), sucht, text
  function freiAnfang(an) { return { an: an, stand: null, maske: null, fein: null, art: "durchsichtig", farbe: FARBEN[0], schritte: [], modus: null, frage: null, laedt: null, sucht: false, text: "" }; }
  function freiLeeren() { var f = ed.frei; f.maske = f.fein = null; f.schritte = []; f.art = "durchsichtig"; f.farbe = FARBEN[0]; f.modus = null; f.text = ""; }
  // der Anschluss darf Werte oder Promises liefern und auch werfen; nie hängt das Fenster daran
  function sicher(f) { return new Promise(function (ok) { ok(f()); }); }
  function freiStand() {
    var z = ed, f = z.frei;
    return sicher(function () { return f.an.stand(); }).then(function (s) { return s || { moeglich: false }; }, function () { return { moeglich: false }; }).then(function (s) {
      if (ed !== z) return;
      f.stand = s;
      if (!s.moeglich && !s.grund && z.werkzeug === "hintergrund") z.werkzeug = "schnitt";
      abgleichen();
    });
  }
  function freiModell(id) { var f = ed.frei; return f.stand && f.stand.modelle && f.stand.modelle[id]; }
  function freiStarten(id) {
    var f = ed && ed.frei; if (!f || f.sucht || f.laedt !== null) return;
    f.text = ""; ed.original = false;
    var m = freiModell(id);
    if (!m) return;
    if (!m.da) { f.frage = id; freiZeigen(); return; }
    f.frage = null; f.modus = id === "motiv" ? "motiv" : null;
    if (id === "person") freiSuchen(null); else freiZeigen();
  }
  function freiLaden() {
    var z = ed, f = z && z.frei, id = f && f.frage; if (!id || f.laedt !== null) return;
    f.laedt = 0; f.text = ""; freiZeigen();
    sicher(function () { return f.an.laden(id, function (a) { if (ed !== z || f.laedt === null) return; var p = Math.max(0, Math.min(100, Math.floor(a * 100))); if (p !== f.laedt) { f.laedt = p; freiZeigen(); } }); }).then(function () {
      if (ed !== z) return;
      f.laedt = null; f.frage = null;
      return freiStand().then(function () { if (ed === z && freiModell(id) && freiModell(id).da) freiStarten(id); });
    }, function (e) {
      if (ed !== z) return;
      var a = e && e.art;
      f.laedt = null; f.text = a === "abgebrochen" ? "" : a === "offline" ? z.T.freiOffline : a === "kaputt" ? z.T.freiKaputt : a === "platz" ? z.T.freiPlatz : z.T.freiFehler;
      if (a === "abgebrochen") f.frage = null;
      freiZeigen();
    });
  }
  function freiTippen(x, y) {
    var f = ed && ed.frei; if (!f || ed.werkzeug !== "hintergrund" || f.modus !== "motiv" || f.sucht || f.laedt !== null) return;
    freiSuchen(FS().punktZurueck(ed.e, x, y, ed.src.width, ed.src.height));
  }
  // punkt null = Person, sonst das Motiv dort. Beim Motiv kommt jedes weitere dazu, „Person“ beginnt neu.
  function freiSuchen(punkt) {
    var z = ed, f = z.frei;
    f.sucht = true; f.text = ""; freiZeigen();
    einBild(function () {
      if (ed !== z) return;
      sicher(function () { return FS().maskeHolen(f.an, z.src, punkt); }).then(function (m) {
        if (ed !== z) return;
        f.sucht = false;
        if (!m) { f.text = punkt ? z.T.freiKeinMotiv : z.T.freiKeinePerson; if (!punkt && freiModell("motiv") && freiModell("motiv").da) f.modus = "motiv"; freiZeigen(); return; }
        if (punkt && f.maske) m = { m: FS().vereinigen(f.maske.m, m.m), b: m.b, h: m.h };
        if (freiModell("motiv") && freiModell("motiv").da) f.modus = "motiv";   // nach „Person“ gleich weitertippen können
        freiSchritt({ maske: m });
      }).catch(function (e) {
        if (wurzel.console) wurzel.console.warn("Freistellen: " + (e && e.message));
        if (ed !== z) return;
        f.sucht = false; f.text = z.T.freiFehler; freiZeigen();
      });
    }, true);
  }
  // neuer Schritt: { maske } und/oder { art } und/oder { farbe }; der alte Stand bleibt für „Rückgängig“
  function freiSchritt(neu) {
    var f = ed && ed.frei; if (!f || f.sucht) return;
    f.schritte.push({ maske: f.maske, art: f.art, farbe: f.farbe }); if (f.schritte.length > 20) f.schritte.shift();
    freiSetzen(neu);
  }
  function freiSetzen(n) {
    var f = ed.frei;
    if ("maske" in n && n.maske !== f.maske) { f.maske = n.maske; f.fein = n.maske ? FS().maskeFein(n.maske, ed.pv) : null; }
    if (n.art) f.art = n.art;
    if (n.farbe) f.farbe = n.farbe;
    f.text = ""; ed.original = false; zurueckZeigen(); freiZeigen(); zeichnen();
  }
  function freiZurueck() { var f = ed && ed.frei; if (f && !f.sucht && f.schritte.length) freiSetzen(f.schritte.pop()); }
  function freiZeigen() {
    var f = ed.frei, h = ed.t.hinter, T = ed.T; if (!f) return;
    var s = f.stand, geht = !!(s && s.moeglich), da = !!f.maske, zu = f.sucht || f.laedt !== null || !geht, m = f.frage && freiModell(f.frage), g = m ? FS().groesseText(m.groesse) : "";
    h.person.parentNode.hidden = !!f.frage || (!!s && !geht);
    h.person.hidden = geht && !freiModell("person"); h.motiv.hidden = geht && !freiModell("motiv");
    h.person.disabled = h.motiv.disabled = zu; h.motiv.setAttribute("aria-pressed", f.modus === "motiv" ? "true" : "false");
    h.zurueck.hidden = !f.schritte.length; h.zurueck.disabled = zu;
    h.text.textContent = !s ? "" : !geht ? s.grund || "" : f.laedt !== null ? T.freiLaedt(f.laedt) : f.sucht ? T.freiSucht : f.text ? f.text + (f.frage ? " " + T.freiLadenFrage(g) : "") :
      f.frage ? T.freiLadenFrage(g) : da ? (f.modus === "motiv" ? T.freiMehr : "") : f.modus === "motiv" ? T.freiTippen : T.freiStart;
    h.text.hidden = !h.text.textContent;
    h.balken.hidden = f.laedt === null; h.balken.value = f.laedt || 0;
    h.laden.hidden = !f.frage; h.ja.hidden = f.laedt !== null; h.ja.textContent = T.freiLaden(g); h.nein.textContent = f.laedt !== null ? T.freiAbbrechen : T.freiNichtLaden;
    h.art.element.hidden = !da || !!f.frage; h.art.setzen(f.art);
    h.farben.hidden = !da || !!f.frage || f.art !== "farbe";
    Array.prototype.forEach.call(h.farben.querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", b.dataset.wert === f.farbe ? "true" : "false"); });
    h.eigene.classList.toggle("bf-an", FARBEN.indexOf(f.farbe) < 0);
    ed.t.foto.classList.toggle("bf-tippen", ed.werkzeug === "hintergrund" && f.modus === "motiv" && !zu && !f.frage);
    ed.t.foto.setAttribute("aria-busy", f.sucht ? "true" : "false");
    // mit Freistellen entsteht ein neues Foto; Übertragen auf andere passt dann nicht
    ed.t.ja.textContent = da ? T.alsNeues : T.uebernehmen; ed.t.ja.disabled = f.sucht;
    if (da) ed.t.ja.setAttribute("aria-label", T.alsNeuesName); else ed.t.ja.removeAttribute("aria-label");
    ed.t.weiter.hidden = !ed.andere || da;
  }

  // Kennung des ersten freien Formats (Verhältnis 0) oder null, wenn die App keins vorgibt
  // ---- Gesichter (ab 1.10.0) ----
  // ed.ges: { an (Angabe der App), liste (Anteile des Originals), zeigen (nur Ansicht), stand "neu" | "sucht" | "da" | "fehler", fertig (Zwischenspeicher der Ansicht) }
  // dazu ab 1.11.0: aktiv (Nummer des zuletzt angefassten oder -1), einv: null (App fragt nicht danach) oder { datum: gemerkt | null, ja, ende: Hinweis zeigen }
  // In liste je Gesicht: offen = gefunden, nie entschieden; vorher = Stand vor „Alle sind einverstanden“ (fürs Zurücknehmen)
  function gesAnfang(an) {
    var l = BB().gesichterZusammen(an.liste, []), datum = typeof an.einverstanden === "string" && /^\d{4}-\d{2}-\d{2}/.test(an.einverstanden) ? an.einverstanden.slice(0, 10) : null;
    var g = gesAnfangStand(an, l); g.aktiv = -1; g.einv = an.einverstanden === undefined ? null : { datum: datum, ja: !!datum, ende: false };
    gesRegel(g);   // gemerkt ist beides? Im Zweifel unscharf
    return g;
  }
  // Einverstanden und ein unscharfes Gesicht schließen sich aus
  function gesRegel(g) { if (g.einv && g.einv.ja && BB().gesichterUnscharf(g.liste).length) { g.einv.ja = false; g.einv.ende = true; g.liste.forEach(function (x) { delete x.vorher; }); } }
  function gesMerkform(l) { return JSON.stringify(l.map(function (x) { return [x.x, x.y, x.b, x.h, x.an, !!x.eigen]; })); }
  function gesAnfangStand(an, l) { return { an: an, liste: l, anfang: gesMerkform(l), zeigen: true, stand: typeof an.finden === "function" ? "neu" : "da", fertig: {} }; }
  function gesSuchen() {
    var z = ed, g = z && z.ges; if (!g || typeof g.an.finden !== "function" || g.stand === "sucht") return;
    g.stand = "sucht"; gesZeigen();
    sicher(function () { return g.an.finden(z.blob); }).then(function (r) {
      var l = Array.isArray(r) ? r : r && r.geprueft !== false && Array.isArray(r.gesichter) ? r.gesichter : null;
      if (!l) throw new Error("nicht geprüft");
      if (ed !== z) return;
      g.liste = BB().gesichterZusammen(g.liste, l); g.stand = "da"; gesZeigen();
    }).catch(function () { if (ed !== z) return; g.stand = "fehler"; gesZeigen(); });   // Gemerktes bleibt unscharf
  }
  function gesTippen(nr) {
    var g = ed.ges, x = g.liste[nr]; if (!x) return;
    g.aktiv = nr; x.an = x.an === false; delete x.offen; delete x.vorher;
    gesFertig();
  }
  // nach jeder Änderung: Regel prüfen, neu zeichnen
  function gesFertig() { var g = ed.ges; if (g.einv && !g.einv.ja) g.einv.ende = false; gesRegel(g); ed.original = false; zeichnen(); gesZeigen(); }
  function gesAlle() { ed.ges.liste.forEach(function (x) { x.an = true; delete x.offen; delete x.vorher; }); gesFertig(); }
  // Übersehenes Gesicht an dieser Stelle (Anteile der Ansicht) selbst markieren, gleich unscharf
  function gesMarkieren(x, y, tastatur) {
    var g = ed && ed.ges; if (!g || ed.werkzeug !== "gesichter" || ed.original) return;
    g.liste.push(BB().gesichtNeu(g.liste, ed.e, ed.src.width, ed.src.height, x, y)); g.aktiv = g.liste.length - 1;
    gesFertig();
    var b = tastatur && ed.t.gesicht.rahmen.querySelector('[data-wert="' + g.aktiv + '"]'); if (b) b.focus({ preventScroll: true });
  }
  function gesGroesse(mal) {
    var g = ed.ges, x = g.liste[g.aktiv]; if (!x) return;
    x = g.liste[g.aktiv] = BB().gesichtGroesse(x, mal, ed.src.width, ed.src.height); x.an = true; delete x.offen; delete x.vorher;   // wer die Größe einstellt, will es unscharf (wie in einwilligung)
    gesFertig();
  }
  function gesWeg() {
    var g = ed.ges, x = g.liste[g.aktiv]; if (!x || !x.eigen) return;
    g.liste.splice(g.aktiv, 1); g.aktiv = -1; gesFertig(); ed.t.foto.focus({ preventScroll: true });
  }
  // „Alle sind einverstanden“ stellt alle scharf. Zurücknehmen: wieder wie davor; was davor nicht bekannt ist, gilt als nicht entschieden
  function gesEinverstanden() {
    var g = ed.ges, e = g.einv; if (!e || g.stand === "sucht") return;
    e.ja = !e.ja; e.ende = false;
    g.liste.forEach(function (x) {
      if (e.ja) { x.vorher = { an: x.an, offen: !!x.offen }; x.an = false; delete x.offen; return; }
      var v = x.vorher || { an: false, offen: true }; delete x.vorher; x.an = v.an; if (v.offen) x.offen = true; else delete x.offen;
    });
    gesFertig();
  }
  // Verschieben mit Finger oder Maus: erst ab 8 Punkten, sonst ist es ein Tipp
  function gesZugAnfang(ev) {
    var b = ev.target.closest && ev.target.closest(".bf-gesicht"); if (!b || !ed || ed.original || ev.button > 0 || ev.isPrimary === false) return;
    var r = ed.t.rahmen.getBoundingClientRect(), nr = +b.dataset.wert;
    ed.gesZug = { finger: ev.pointerId, nr: nr, g: ed.ges.liste[nr], x: ev.clientX, y: ev.clientY, W: r.width, H: r.height, weit: false };
  }
  function gesZug(ev) {
    var z = ed && ed.gesZug; if (!z || ev.pointerId !== z.finger) return;
    var dx = ev.clientX - z.x, dy = ev.clientY - z.y;
    if (!z.weit) {
      if (ed.gehalten) { ed.gesZug = null; return; }   // lange gedrückt: zeigt das Original
      if (Math.abs(dx) <= 8 && Math.abs(dy) <= 8) return;
      z.weit = true; ed.ges.aktiv = z.nr; ed.t.halten.abbrechen(); try { ed.t.rahmen.setPointerCapture(ev.pointerId); } catch (x) { /* geht auch ohne */ }
    }
    ed.ges.liste[z.nr] = BB().gesichtSchieben(z.g, ed.e, ed.src.width, ed.src.height, dx / z.W, dy / z.H); gesZeigen();
  }
  function gesZugEnde(ev) {
    var z = ed && ed.gesZug; if (!z || ev.pointerId !== z.finger) return;
    ed.gesZug = null; if (z.weit) { ed.gehalten = true; gesFertig(); }   // der „click“ danach gilt nicht
  }
  // Tastatur auf einem Gesicht: Pfeile verschieben um 1 %, Entf entfernt ein selbst markiertes
  function gesTaste(ev) {
    var p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key], b = ev.target.closest("button"); if (!ed || !b) return;
    var nr = +b.dataset.wert, g = ed.ges, cv = ed.t.cv, k = 0.01 * Math.min(cv.width, cv.height);
    if (ev.key === "Delete" && g.liste[nr] && g.liste[nr].eigen) { ev.preventDefault(); g.aktiv = nr; gesWeg(); }
    if (!p || !g.liste[nr]) return;
    ev.preventDefault(); g.liste[nr] = BB().gesichtSchieben(g.liste[nr], ed.e, ed.src.width, ed.src.height, p[0] * k / cv.width, p[1] * k / cv.height); g.aktiv = nr; gesFertig();
  }
  // Ein Bild (ed.pv, ed.pvScharf, ed.klein) so, wie es die Ansicht braucht: Gesichter unscharf, bevor gedreht, geschnitten und gefiltert wird
  function gesBild(art) {
    var g = ed.ges, l = g && g.zeigen ? BB().gesichterUnscharf(g.liste) : [];
    if (!l.length) return ed[art];
    var wer = JSON.stringify(l), f = g.fertig[art];
    if (!f || f.wer !== wer) f = g.fertig[art] = { wer: wer, bild: BB().verpixeln(ed[art], l, g.an.unschaerfe) };
    return f.bild;
  }
  // Rahmen, Text und Schalter. Ein Rahmen ist ein Knopf; die Reihenfolge bleibt, damit die Tastatur nicht springt
  function gesZeigen() {
    var g = ed && ed.ges, t = ed && ed.t && ed.t.gesicht; if (!g || !t) return;
    var offen = ed.werkzeug === "gesichter" && !ed.original, T = ed.T;
    t.rahmen.hidden = !offen;
    ed.t.marke.textContent = ed.original ? T.originalMarke : T.gesMarke;
    ed.t.marke.hidden = !ed.original && (g.zeigen || !BB().gesichterUnscharf(g.liste).length);
    t.zeigen.setAttribute("aria-pressed", g.zeigen ? "true" : "false"); t.zeigen.disabled = !BB().gesichterUnscharf(g.liste).length && g.zeigen;
    t.noch.hidden = g.stand !== "fehler"; ed.t.foto.setAttribute("aria-busy", g.stand === "sucht" && offen ? "true" : "false");
    ed.t.foto.classList.toggle("bf-markieren", offen);
    if (!offen) return;
    var l = BB().gesichterHin(g.liste.map(function (x, i) { return Object.assign({ nr: i }, x); }), ed.e, ed.src.width, ed.src.height), da = t.rahmen.children;
    while (da.length > l.length) t.rahmen.removeChild(t.rahmen.lastChild);
    while (da.length < l.length) t.rahmen.appendChild(knopf("bf-gesicht"));
    l.forEach(function (x, i) {
      var b = da[i], an = x.an !== false;
      b.dataset.wert = x.nr; b.style.left = x.x * 100 + "%"; b.style.top = x.y * 100 + "%"; b.style.width = x.b * 100 + "%"; b.style.height = x.h * 100 + "%";
      b.style.zIndex = String(1 + Math.round((1 - x.b * x.h) * 1000));   // kleine über großen, sonst sind sie nicht zu treffen
      b.classList.toggle("bf-aktiv", x.nr === g.aktiv);
      b.setAttribute("aria-pressed", an ? "true" : "false"); b.setAttribute("aria-label", T.gesName(i + 1, l.length, an, !!x.eigen));
    });
    var gemerkt = BB().gesichterUnscharf(g.liste).length, da1 = l.filter(function (x) { return x.nr === g.aktiv; })[0], e = g.einv;
    t.alle.hidden = g.liste.length < 2; t.alle.disabled = gemerkt === g.liste.length;
    t.hand.hidden = !g.liste.length; t.kleiner.disabled = t.groesser.disabled = !da1; t.weg.hidden = !da1 || !da1.eigen;
    t.einv.parentNode.hidden = !e; t.einv.disabled = g.stand === "sucht"; t.einv.textContent = e && e.ja ? T.gesEinvWeg : T.gesEinv;
    if (e && g.stand !== "sucht" && (e.ja || e.ende)) { t.text.textContent = e.ja ? T.gesEinvJa(e.datum) : T.gesEinvEnde; return; }
    t.text.textContent = g.stand === "sucht" ? T.gesSucht : g.stand === "fehler" ? T.gesFehler + (gemerkt ? " " + T.gesGemerkt : "") + " " + T.gesSelbst : l.length ? T.gesTippen + " " + T.gesFehlt :
      g.liste.length ? T.gesAusserhalb + " " + T.gesFehlt : (typeof g.an.finden === "function" ? T.gesKeine + " " : "") + T.gesSelbst;
  }
  // Fürs Ergebnis: fragt nie „Unschärfe zeigen“ ab. Nicht Angetipptes ist nicht entschieden und steht deshalb nicht in liste
  function gesErgebnis(g, e, src, eingerechnet) {
    var rund = function (x) { var r = function (v) { return Math.round(v * 1e4) / 1e4; }, n = { x: r(x.x), y: r(x.y), b: r(x.b), h: r(x.h), an: x.an }; if (x.eigen) n.eigen = true; return n; };
    var l = g.liste.filter(function (x) { return !x.offen; });
    var aus = { liste: l.map(rund), fassung: BB().gesichterHin(l, e, src.width, src.height).map(rund), unscharf: BB().gesichterUnscharf(l).length, offen: g.liste.length - l.length,
      geaendert: gesMerkform(l) !== g.anfang, eingerechnet: eingerechnet };
    if (g.einv) { aus.einverstanden = g.einv.ja && !aus.unscharf; aus.einverstandenGeaendert = aus.einverstanden !== !!g.einv.datum; }
    return aus;
  }

  function freiesFormat() { var f = ed.formate.filter(function (x) { return x[2] === 0; })[0]; return f ? f[0] : null; }
  // Format beim Öffnen und Zurücksetzen: bei einer neuen Bearbeitung das erste Format der App (ein festes setzt gleich den Rahmen),
  // bei einer gespeicherten das freie (der gespeicherte Ausschnitt bleibt)
  function formatAnfang(neu) {
    masse();
    if (!neu) { ed.format = freiesFormat(); return; }
    ed.format = ed.formate[0][0];
    var r = verhaeltnis();
    if (r) ed.e.crop = BB().formatAusschnitt(r, ed.rw, ed.rh);
  }
  function masse() { var q = ed.e.rot % 180 !== 0; ed.rw = q ? ed.pv.height : ed.pv.width; ed.rh = q ? ed.pv.width : ed.pv.height; }
  function verhaeltnis() { var f = ed.formate.filter(function (x) { return x[0] === ed.format; })[0], r = f ? f[2] : 0; return r < 0 ? ed.rw / ed.rh : r; }
  function zurueckZeigen() { ed.t.zurueck.disabled = BB().istStandard(ed.e) && !(ed.frei && ed.frei.maske); }
  // Vorschaubilder der Filter: das eigene Foto mit der jetzigen Bearbeitung und je einem Filter, quadratisch zugeschnitten
  function filterEintraege() {
    return BB().FILTER.map(function (f) {
      return { id: f[0], name: f[1], bild: function (c) {
        var b = BB().backen(gesBild("klein"), Object.assign({}, ed.e, { fil: f[0] }), 144), k = Math.max(c.width / b.width, c.height / b.height);
        c.getContext("2d").drawImage(b, (c.width - b.width * k) / 2, (c.height - b.height * k) / 2, b.width * k, b.height * k);
      } };
    });
  }
  function abgleichen() {
    var t = ed.t, e = ed.e;
    masse();
    // ohne Farbfilter im Browser (wie im Vorbild): kein Werkzeug „Filter“; Verbessern, Wärme, Vignette und Begradigen rechnet der
    // Rechenkern auf den Bildpunkten, sie bleiben.
    if (!t.kann && ed.werkzeug === "filter") ed.werkzeug = "schnitt";
    Array.prototype.forEach.call(t.werkzeuge.children, function (b) {
      b.setAttribute("aria-pressed", b.dataset.wert === ed.werkzeug ? "true" : "false"); b.hidden = (!t.kann && b.dataset.wert === "filter") || (b.dataset.wert === "hintergrund" && !!ed.frei.stand && !ed.frei.stand.moeglich && !ed.frei.stand.grund);
    });
    t.schnitt.hidden = ed.werkzeug !== "schnitt"; t.licht.hidden = ed.werkzeug !== "licht"; t.filter.hidden = ed.werkzeug !== "filter";
    if (t.hinter) t.hinter.teil.hidden = ed.werkzeug !== "hintergrund";
    if (t.gesicht) { t.gesicht.teil.hidden = ed.werkzeug !== "gesichter"; if (ed.werkzeug === "gesichter" && ed.ges.stand === "neu") gesSuchen(); }
    t.fmt.setzen(ed.format);
    ["auto", "bri", "con", "sat", "wrm", "vig"].forEach(function (k) { if (t.regler.wert(k) !== undefined && t.regler.wert(k) !== e[k]) t.regler.setzen(k, e[k]); });
    t.gerade.value = e.str; t.geradeWert.textContent = reglerWert("str", e.str);
    t.weiter.hidden = !ed.andere;
    t.ueb.textContent = ed.T.uebertragen(ed.andere);
    zurueckZeigen();
    if (ed.werkzeug === "filter") { t.kacheln.neu(filterEintraege()); t.kacheln.setzen(e.fil); }
    else if (ed.werkzeug === "licht") t.regler.waehlen(t.regler.gewaehlt());   // gewählten Regler sichtbar rollen
    hinweisZeigen();
    if (ed.frei) freiZeigen();
    zeichnen();
  }
  function spaeter() { var raf = wurzel.requestAnimationFrame || function (f) { return setTimeout(f, 16); }; var nr = ++plan; raf(function () { if (nr === plan) zeichnen(); }); }
  // ab 1.9.0: vergrößert das Foto genauer zeigen. Rechnet, sobald kurz nichts mehr passiert; jede Änderung zeigt erst die schnelle Fassung.
  function schaerfer() {
    var z = ed; if (!z || !z.t || !z.t.zoom || Math.max(z.src.width, z.src.height) <= 900) return;
    clearTimeout(z.t.scharfUhr);
    z.t.scharfUhr = setTimeout(function () {
      if (ed !== z || z.t.zoom.stufe() === 1 || z.scharf) return;
      if (z.t.zoom.griffe() || z.zieh || (z.frei && z.frei.sucht)) { schaerfer(); return; }
      zeichnen(true);
    }, 400);
  }
  function zeichnen(genau) {
    if (!ed) return;
    ed.scharf = genau === true;
    if (ed.scharf && !ed.pvScharf) ed.pvScharf = BB().verkleinern(ed.src, SCHARF);
    var pv = gesBild(ed.scharf ? "pvScharf" : "pv"), max = ed.scharf ? SCHARF : 900;
    var schnitt = ed.werkzeug === "schnitt" && !ed.original, e = ed.original ? BB().standard() : ed.e;
    var cv = ed.t.cv, sicht = schnitt ? Object.assign({}, e, { crop: [0, 0, 1, 1] }) : e, f = !ed.original && ed.frei && ed.frei.fein ? ed.frei : null;
    if (f && ed.scharf && f.scharfVon !== f.maske) { f.scharfFein = FS().maskeFein(f.maske, ed.pvScharf); f.scharfVon = f.maske; }
    var c = f ? FS().backen(pv, sicht, ed.scharf ? f.scharfFein : f.fein, { art: f.art, farbe: f.farbe }, max) : BB().backen(pv, sicht, max);
    cv.classList.toggle("bf-karo", !!f && f.art === "durchsichtig");
    cv.width = c.width; cv.height = c.height; cv.getContext("2d").drawImage(c, 0, 0);
    ed.t.marke.hidden = !ed.original; if (ed.ges) gesZeigen();
    passen();
    rahmenZeigen();
    if (!ed.t.zoom) return;
    // anderer Ausschnitt oder gedreht: wieder ganz zeigen (nicht, solange nur kurz das Original zu sehen ist)
    var lage = sicht.crop.join() + "|" + sicht.rot;
    if (!ed.original) { if (ed.lage && ed.lage !== lage) ed.t.zoom.ganz(); ed.lage = lage; }
    if (!ed.scharf && ed.t.zoom.stufe() > 1) schaerfer();
  }
  function rahmenVoll() { return !!ed && ed.e.crop.join() === "0,0,1,1"; }
  // Foto in seinen Platz einpassen (12 Punkte Rand), Seitenverhältnis bleibt
  function passen() {
    if (!ed || !ed.t) return;
    var f = ed.t.foto, cv = ed.t.cv, aw = f.clientWidth - 24, ah = f.clientHeight - 24;
    if (aw <= 0 || ah <= 0 || !cv.width) return;
    var k = Math.min(aw / cv.width, ah / cv.height);
    ed.t.rahmen.style.width = Math.max(1, Math.floor(cv.width * k)) + "px"; ed.t.rahmen.style.height = Math.max(1, Math.floor(cv.height * k)) + "px";
  }
  function rahmenZeigen() {
    var t = ed.t, b = t.aus, c = ed.e.crop, quer = ed.e.rot % 180 !== 0;
    b.hidden = ed.werkzeug !== "schnitt" || ed.original;
    b.style.left = c[0] * 100 + "%"; b.style.top = c[1] * 100 + "%"; b.style.width = c[2] * 100 + "%"; b.style.height = c[3] * 100 + "%";
    var pw = Math.round(c[2] * (quer ? ed.src.height : ed.src.width)), ph = Math.round(c[3] * (quer ? ed.src.width : ed.src.height));
    t.groesse.textContent = ed.T.ausschnitt(pw, ph);
  }
  function formatSetzen(id) {
    ed.format = id; masse();
    var r = verhaeltnis();
    if (r) ed.e.crop = BB().formatAusschnitt(r, ed.rw, ed.rh);
    abgleichen();
  }
  // Ausschnitt mit Finger oder Maus: Rahmen verschieben oder an einer Ecke ziehen
  function ziehAnfang(ev) {
    if (!ed || ed.werkzeug !== "schnitt" || ed.original) return;
    var zo = ed.t.zoom; if (zo && (zo.griffe() > 1 || (zo.stufe() > 1 && ev.target === ed.t.aus && rahmenVoll()))) return;
    var h = ev.target.dataset.h || (ev.target === ed.t.aus ? "move" : ""); if (!h) return;
    ev.preventDefault();
    var r = ed.t.rahmen.getBoundingClientRect();
    ed.zieh = { finger: ev.pointerId, h: h, x0: ev.clientX, y0: ev.clientY, c: ed.e.crop.slice(), W: r.width, H: r.height };
    try { ed.t.rahmen.setPointerCapture(ev.pointerId); } catch (e) { /* geht auch ohne */ }
  }
  function ziehen(ev) {
    var z = ed && ed.zieh; if (!z || ev.pointerId !== z.finger) return;
    ed.e.crop = BB().ziehen(z.c, z.h, (ev.clientX - z.x0) / z.W, (ev.clientY - z.y0) / z.H, verhaeltnis(), ed.rw, ed.rh);
    rahmenZeigen(); zurueckZeigen();
  }
  function ziehEnde() { if (ed) ed.zieh = null; }
  // Tastatur: Pfeile verschieben den Rahmen um 2 %, mit Umschalt ändern sie seine Größe (Ecke unten rechts)
  function tasten(ev) {
    var p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!p || !ed) return;
    ev.preventDefault();
    ed.e.crop = BB().ziehen(ed.e.crop, ev.shiftKey ? "se" : "move", p[0] * 0.02, p[1] * 0.02, verhaeltnis(), ed.rw, ed.rh);
    rahmenZeigen(); zurueckZeigen();
  }

  // erst weiter, wenn der Browser einmal gezeichnet hat (requestAnimationFrame, dann setTimeout 0); in einem verdeckten Tab ruft er
  // requestAnimationFrame nicht auf, deshalb spätestens nach 100 ms. Ohne Anzeige gleich weiter.
  function einBild(f, warten) {
    if (!warten) { f(); return; }
    var los = false, weiter = function () { if (los) return; los = true; setTimeout(f, 0); };
    if (wurzel.requestAnimationFrame) wurzel.requestAnimationFrame(weiter);
    setTimeout(weiter, 100);
  }

  function texteVon(o) {
    var t = {}, k;
    for (k in TEXTE) t[k] = TEXTE[k];
    if (o && o.texte) for (k in o.texte) t[k] = o.texte[k];
    return t;
  }

  function oeffnen(blob, einstellung, o) {
    o = o || {};
    if (ed) return Promise.resolve(null);
    var D = teileHolen();
    if (!D) {   // design zu alt oder nicht geladen: verständlich melden, nichts bleibt hängen
      if (wurzel.console) wurzel.console.error(OHNE_DESIGN);
      return Promise.reject(new Error(OHNE_DESIGN));
    }
    var B = BB(), T = texteVon(o), formate = o.formate && o.formate.length ? o.formate : FORMATE;
    var frei = o.freisteller || null;
    if (frei && !FS()) { frei = null; if (wurzel.console) wurzel.console.error("bildbearbeitung: Für „Hintergrund“ bild-freistellen.js vor bild-fenster.js laden."); }
    var ges = o.gesichter && typeof o.gesichter === "object" ? o.gesichter : null;
    var zoom = !!o.zoom; if (zoom && !D.zoomen) { zoom = false; if (wurzel.console) wurzel.console.error("bildbearbeitung: Für „zoom“ fehlt der Baustein design ab 1.8.0."); }
    var maxSeite = o.maxSeite || 1920, qualitaet = o.qualitaet || 0.85;
    ed = { laedt: true };
    return B.laden(blob).then(function (src) {
      ed = { T: T, src: src, pv: B.verkleinern(src, 900), klein: B.verkleinern(src, 200), e: B.sauber(einstellung) || B.standard(), werkzeug: "schnitt", format: null,
        formate: formate, rw: 1, rh: 1, zieh: null, andere: o.andere || 0, original: false, frei: frei ? freiAnfang(frei) : null, ges: ges ? gesAnfang(ges) : null, blob: blob };
      var t;
      try { t = bauen(T, formate, D, !!frei, zoom, !!ges); } catch (x) { ed = null; throw x; }
      ed.t = t;
      if (o.werkzeug && Array.prototype.some.call(t.werkzeuge.children, function (b) { return b.dataset.wert === o.werkzeug; })) ed.werkzeug = o.werkzeug;
      formatAnfang(!B.sauber(einstellung) || B.istStandard(ed.e));
      abgleichen();
      if (frei) freiStand();
      return new Promise(function (ok, nein) {
        var d = t.d;
        d.returnValue = "nein";
        d.addEventListener("close", function () {
          var fr = ed.frei, g = ed.ges, unscharf = g ? B.gesichterUnscharf(g.liste) : [], e = B.sauber(ed.e), weiter = d.returnValue === "uebertragen", ja = d.returnValue === "ja" || weiter;
          clearTimeout(t.tippUhr); clearTimeout(t.scharfUhr); if (t.zoom) t.zoom.ende();
          t.halten.ende(); if (t.ro) t.ro.disconnect();
          if (t.pcFrage) { if (t.pcFrage.removeEventListener) t.pcFrage.removeEventListener("change", t.pcWechsel); else if (t.pcFrage.removeListener) t.pcFrage.removeListener(t.pcWechsel); }
          if (fr && fr.laedt !== null) { try { fr.an.abbrechen(); } catch (x) { /* egal */ } }
          ed = null; plan++;
          if (d.parentNode) d.parentNode.removeChild(d);
          if (!ja) { ok(null); return; }
          var selbst = !!(g && g.an.nurWahl), mitWahl = function (r, drin) { if (g) r.gesichter = gesErgebnis(g, e, src, drin); return r; };
          if (selbst && !(fr && fr.maske)) unscharf = [];   // die App macht selbst unscharf; ein freigestelltes neues Foto ist immer unscharf
          if (B.istStandard(e) && !(fr && fr.maske) && !unscharf.length) { ok(mitWahl({ einstellung: null, blob: blob, breite: src.width, hoehe: src.height, uebertragen: weiter }, false)); return; }
          // Rechnen dauert am Handy bei großen Fotos Sekunden (backen ist synchron): erst die Ladeanzeige zeichnen lassen, dann rechnen
          var DS = o.ladeanzeige === false ? null : wurzel.ImagicosmosDesign, mitAnzeige = !!(DS && DS.arbeit && DS.arbeitEnde);
          if (mitAnzeige) DS.arbeit(T.berechnen);
          var ende = function () { if (mitAnzeige) DS.arbeitEnde(); };
          einBild(function () {
            var c;
            try { if (unscharf.length) src = B.verpixeln(src, unscharf, g.an.unschaerfe); } catch (x) { ende(); nein(x); return; }   // lieber kein Ergebnis als ein scharfes
            if (fr && fr.maske) {
              sicher(function () { return FS().fertig(src, e, fr.maske, { art: fr.art, farbe: fr.farbe }, { maxSeite: o.freiMaxSeite || 3000, qualitaet: qualitaet }); }).then(function (n) {
                if (o.ladeanzeige !== "lassen") ende();
                ok(mitWahl({ freigestellt: n, einstellung: B.istStandard(e) ? null : e, blob: null, breite: n.breite, hoehe: n.hoehe, uebertragen: false }, unscharf.length > 0));
              }, function (x) { ende(); nein(x); });
              return;
            }
            try { c = B.backen(src, e, maxSeite); } catch (x) { ende(); nein(x); return; }
            B.alsJpeg(c, qualitaet).then(function (b) {
              if (o.ladeanzeige !== "lassen") ende();
              ok(mitWahl({ einstellung: B.istStandard(e) ? null : e, blob: b, breite: c.width, hoehe: c.height, uebertragen: weiter }, unscharf.length > 0));
            }, function (x) { ende(); nein(x); });
          }, mitAnzeige);
        });
        d.showModal();
        passen();
      });
    }, function (x) { ed = null; throw x; });
  }

  // null: nichts mehr verändert (dann gilt wieder das Original)
  function uebertragen(von, auf) { var B = BB(), e = B.sauber(B.uebertragen(B.sauber(von) || B.standard(), B.sauber(auf) || B.standard())); return B.istStandard(e) ? null : e; }
  // { blob, breite, hoehe }: mit Einstellung neu gerechnet; ohne Einstellung das Original selbst. Ab 1.10.0 o.gesichter (Anteile des Originals): unscharf eingerechnet
  function fassung(blob, einstellung, o) {
    var B = BB(); o = o || {};
    var l = B.gesichterUnscharf(o.gesichter);
    if (l.length) return B.laden(blob).then(function (src) {
      var c = B.backen(B.verpixeln(src, l, o.unschaerfe), einstellung, o.maxSeite || 1920);
      return B.alsJpeg(c, o.qualitaet || 0.85).then(function (b) { return { blob: b, breite: c.width, hoehe: c.height }; });
    });
    if (einstellung && !B.istStandard(B.sauber(einstellung))) return B.anwenden(blob, einstellung, { maxSeite: o.maxSeite || 1920, qualitaet: o.qualitaet || 0.85 });
    return B.laden(blob).then(function (src) { return { blob: blob, breite: src.width, hoehe: src.height }; });
  }

  function zurueck() {
    if (!ed || !ed.t) return false;
    if (ed.t.zoom && ed.t.zoom.stufe() > 1) ed.t.zoom.ganz(true); else ed.t.d.close("nein");
    return true;
  }

  wurzel.ImagicosmosBildFenster = { oeffnen: oeffnen, uebertragen: uebertragen, fassung: fassung, FORMATE: FORMATE, TEXTE: TEXTE, reglerText: reglerText,
    offen: function () { return !!(ed && ed.t); }, PC_AB: PC_AB, zurueck: zurueck };
})(typeof globalThis !== "undefined" ? globalThis : this);
