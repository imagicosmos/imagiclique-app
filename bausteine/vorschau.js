// Baustein „vorschau“ – Fotos und Sticker direkt in der Vorschau eines Bildes bedienen: ein Foto antippen wählt es, Ziehen verschiebt
// seinen Ausschnitt, ein Regler zoomt, „Tauschen“ setzt zwei Fotos auf den Platz des anderen (ziehen oder nacheinander antippen),
// Sticker liegen obenauf und lassen sich ziehen. Wo welches Foto liegt, meldet der Baustein vorlagen (ab 1.6.0 felder von seite(),
// ab 1.7.0 messen() beim eigenen Zeichnen); ausschnittVerschieben und feldBei kommen ebenfalls von dort.
// Ab 1.1.0 „Anordnen“: In Vorlagen mit losen Teilen (vorlagen ab 1.8.0: Sofortbild, Pinwand, Album) lassen sich Fotos samt Rahmen,
// Zettel und Karteikarte frei verschieben, vergrößern (Punkt unten rechts), drehen (Kreis darunter) und nach vorn oder hinten legen.
// Ab 1.2.0 Sticker wie Fotos: Mit sticker.teile schaltet die Leiste zwischen „Fotos“ und „Sticker“ um. Bei „Sticker“ trifft ein Tipp nur
// Sticker (Griffe für Größe und Drehen, Vorn/Hinten, Entfernen), bei „Fotos“ nur Fotos – so greift man nie den falschen.
// Ab 1.3.0 mit fest: true (braucht sticker.teile): kein Umschalter mehr, ein Tipp wählt, was oben liegt (Sticker vor Zettel/Karte vor
// Foto; Text über text.bei), und die Leiste hat immer dieselben Knöpfe an derselben Stelle, Unpassendes ist ausgegraut. „Darunter“ wählt,
// was unter dem Gewählten liegt. Ohne fest bleibt alles wie in 1.2.0.
// Ab 1.5.0 mit nurBeiAuswahl: true (nur zusammen mit fest): Die Leiste ist verborgen, solange nichts gewählt ist, und erscheint beim
// ersten Tipp; der Hinweis darunter bleibt. Ohne die Angabe bleibt sie wie bisher immer da, mit grauen Knöpfen.
// Ab 1.6.0 mit ohneAuswahl: "hinweis" (nur mit fest): Ohne Auswahl bleibt die Leiste gleich hoch stehen, ist grau und nicht antippbar,
// darüber steht „Tippe oben auf Text, Sticker oder Foto …“ (beim ersten Mal auffällig mit Pfeil nach oben, danach ruhig; ein Tipp auf
// die graue Leiste hebt ihn kurz hervor). "weg" ist dasselbe wie nurBeiAuswahl, "grau" wie bis 1.4.0. Umschalten mit b.ohneAuswahl(art).
// Ab 1.6.1: Der Hinweis passt immer ganz in die Leiste (bei großer Schrift wird die Leiste so hoch wie der Hinweis, grau und aktiv gleich),
// er ist deckend und zeigt keinen Fokusrahmen.
// Ab 1.6.2: mit Auswahl bleibt der Hinweis unsichtbar im Raster (Klasse vs-still statt hidden), auch wenn die App [hidden] mit
// display: none !important belegt (Imagiclique) – die Leiste ist grau und aktiv wirklich gleich hoch.
// Ab 1.7.0 mit nurArt: true (nur mit fest, Karte #181): In Zeile 2 steht nur, was zur gewählten Art gehört – Zoomen: großer Regler und
// „Zurück“; Tauschen: nur „Tippe das zweite Foto an.“; Ordnen: Vorn, Hinten, Darunter, Weg, „Alle zurück“ (beim Sticker statt dessen
// „Größe“). Die drei Inhalte liegen übereinander im selben Raster, nur einer ist sichtbar (Klasse vs-still, nicht hidden): die Leiste
// bleibt beim Wechsel der Art gleich hoch. Umschalten mit b.nurArt(true | false). Ohne die Angabe wie 1.6.2 (alles da, Unpassendes grau).
// Ab 1.8.0 mit linienSetzen (Karte #212, braucht vorlagen ab 2.2.0): Die Trennlinien einer Collage lassen sich ziehen. Jede Linie hat in der
// Mitte einen Griff; antippen wählt sie, dann stellen Griffe an beiden Enden sie schräg. Die Linie hat nur nahe an ihr Vorrang, ein
// kurzer Tipp auf ein Foto wählt weiter das Foto. Beim „Tauschen“ ruhen die Linien. Ohne die Angabe bleibt alles wie 1.7.2.
// Quelle: Repo imagicosmos/bausteine, vorschau/vorschau.js. In den Apps eine Kopie: NICHT VON HAND ÄNDERN.
// Herkunft: die Bedienung von „Als Status teilen“ in Imagicruise (studio/status.js, 22.11.2026), hierher verschoben, damit Imagiclique
// dieselbe Bedienung bekommt. „Anordnen“ wie die freie Anordnung der Jahresseite in Imagichron. Ohne fremden Code.
// Was gespeichert wird, wie gezeichnet wird und wo Sticker liegen, bestimmt die App.
//
// const b = ImagicosmosVorschau.bedienen(zeichenflaeche, {
//   vorlagen: ImagicosmosVorlagen,           // für feldBei und ausschnittVerschieben
//   felder: () => [...],                     // Felder der letzten Zeichnung (in Punkten der Zeichenfläche)
//   nr: feld => …,                           // Kennung des Fotos zu einem Feld (Zahl oder Objekt; Vorgabe feld.i)
//   bild: nr => Bild,                        // das Foto (für den Ausschnitt; Vorgabe: feld.bild)
//   ausschnitt: nr => { fx, fy, zoom } | null, ausschnittSetzen: (nr, a | null) => …,
//   tauschen: (nrA, nrB) => …,               // die App tauscht die Plätze in ihrer Reihenfolge
//   neuZeichnen: () => …,                    // danach zeichnet die App und ruft b.rahmen(ctx)
//   ausschnittAn: () => true,                // false z. B. bei „ganz zeigen“ (dann nur Tauschen)
//   an: () => true,                          // false = Bedienung ruht (z. B. eigenes Video, Aufnahme läuft); Tippen und Ziehen gehen dann an die App
//   sticker: { bei: p => id | null, lage: id => { x, y }, schieben: (id, x, y) => …, waehlen: id | null => … },   // weglassen = keine
//   ab 1.2.0 stattdessen: sticker: { teile: () => [{ id, ecken, mitte, seite: { w, h }, lage: { x, y, s, r } }], setzen: (id, { x, y, s, r }) => …,
//     ebene: (id, vorn) => neue id | undefined, entfernen: id => …, waehlen: id | null => … }   // Sticker wie Fotos, mit Umschalter „Fotos | Sticker“
//   erneut: nr => …,                         // ein schon gewähltes Foto noch einmal angetippt (z. B. Vollbild)
//   leer: punkt => …,                        // ins Leere getippt (nicht gezogen)
//   aenderung: () => …,                      // Auswahl oder Modus hat sich geändert (für die übrige Oberfläche der App)
//   ab 1.3.0: fest: true,                     // feste Leiste, Antippen wählt (siehe oben)
//   text: { bei: punkt => kennung | null, waehlen: kennung => … },   // nur mit fest: Text im Bild angetippt (nicht gezogen)
//   ab 1.5.0: nurBeiAuswahl: true,          // nur mit fest: Leiste verborgen, solange nichts gewählt ist (Hinweis bleibt); weglassen = ausgegraut
//   ab 1.6.0: ohneAuswahl: "hinweis",       // nur mit fest: ohne Auswahl grau mit Hinweis darüber ("weg" = nurBeiAuswahl, "grau" = Vorgabe)
//   ab 1.7.0: nurArt: true,                // nur mit fest: Zeile 2 zeigt nur, was zur gewählten Art gehört (Zoomen, Tauschen, Ordnen)
//   ausschnittEigen: nr => true | false,      // nur mit fest: hat das Foto einen eigenen Ausschnitt? („Zurück“ sonst grau; Vorgabe: ausschnitt(nr) gesetzt)
//   ab 1.8.0: linienSetzen: (kennung, linien | null, linie) => …,   // Linie gezogen: die Liste unter der Kennung speichern (null = wie in der Vorlage)
//   linien: () => [...],                     // Linien der letzten Zeichnung (Vorgabe: felder().linien, vorlagen ab 2.2.0)
//   leiste: Element,                         // hier baut der Baustein Modus, Zoom, „Zurücksetzen“ und den Hinweis (weglassen = keine)
//   texte: { … },                            // eigene Hinweise (siehe TEXTE)
//   // ab 1.1.0, „Anordnen“ (weglassen = kein Anordnen):
//   teile: () => [...],                      // lose Teile der letzten Zeichnung (vorlagen: felder.teile bzw. seite().teile); Vorgabe felder().teile
//   teilNr: teil => …,                       // Kennung eines Teils (Vorgabe: Fotos wie nr, sonst teil.art, also 'titel' oder 'text')
//   lage: nr => { x, y, s, r, z } | null,    // gespeicherte freie Lage
//   lageSetzen: (nr, lage | null) => …,      // speichern (null = wieder automatisch)
// });
// b.rahmen(ctx) zeichnet die Auswahlrahmen (nicht fürs fertige Bild aufrufen); b.aktiv(), b.waehlen(nr | null), b.tauschen(true | false),
// b.modus() bzw. b.modus('aus' | 'tausch' | 'frei'), ab 1.2.0 b.ziel() bzw. b.ziel('fotos' | 'sticker'), b.zustand(), b.pruefen() (nach dem Zeichnen: verschwundenes Foto abwählen,
// „Anordnen“ ein- oder ausblenden), b.anzeigen(), b.loesen(); ab 1.6.0 b.ohneAuswahl() bzw. b.ohneAuswahl('grau' | 'weg' | 'hinweis');
// ab 1.7.0 b.nurArt() bzw. b.nurArt(true | false); ab 1.8.0 b.linie(): die gewählte Linie { kennung, nr } oder null.
// ab 1.12.0 freiwillig magnet (Karte #161): beim „Anordnen“ rasten Teile an Linien ein, die beim Ziehen sichtbar werden. true oder eine
// Funktion → null (aus) | { x: { kanten: [], mitten: [] }, y: {…}, abstand, weite } (Punkte der Zeichenfläche; weite in Bildschirmpunkten).
// b.fangen(achse, wert, ende, ev) und b.hilfslinien(true | false): dasselbe für eigene Griffe der App.
// ab 1.13.0 freiwillig mehrfach (Karte #161): beim „Anordnen“ mehrere Teile markieren und gemeinsam ändern. true oder
// { setzen: liste => …, bereiche: () => [{ x0, y0, x1, y1 }], entfernen: nummern => …, formatFrei: true }; b.gruppe(), b.markieren(nummern), b.mehrere(an), b.ordnen(art).
// ab 1.14.0 freiwillig je loses Teil (Karte #161): min = kleinste Breite als Anteil der Seite (sonst 0.08), formatFest = Seitenverhältnis bleibt immer (z. B. Sticker).
(function (wurzel) {
  "use strict";
  var VERSION = "1.15.0";
  // ab 1.10.0 (Karte #212, vorlagen ab 2.5.0): teile mit gemischt: true liegen in einer Collage neben Fotos in Flächen. Dann bleiben die
  // Linien da, ein loses Foto lässt sich sofort ziehen; nach „Zoomen“ verschiebt Ziehen seinen Ausschnitt, solange es gewählt ist.
  var BETONT = 2500;   // ab 1.6.0: so lange (ms) ist der Hinweis nach einem Tipp auf die graue Leiste hervorgehoben
  var ZITTERN = 6;   // so viele Bildschirmpunkte darf der Finger beim Tippen wackeln, bevor es als Ziehen gilt
  var GRIFF = 24;    // Griffe beim Anordnen: so viele Bildschirmpunkte um den Griff herum treffen ihn
  var LINIE_TIPP = 8;   // ab 1.8.0: ein kurzer Tipp wählt eine Linie nur so nah an ihr (oder am Griff); Ziehen greift bis FINGER
  var FINGER = 22;      // halbe Trefferfläche der Linien und ihrer Griffe in Bildschirmpunkten (zusammen 44)
  var TEXTE = {
    keins: "Ein Foto im Bild antippen: Ausschnitt verschieben, zoomen oder mit einem anderen Foto tauschen.",
    keinsTausch: "Ein Foto im Bild antippen und auf ein anderes ziehen – dann tauschen beide die Plätze.",
    keinsFrei: "Ein Foto, einen Zettel oder eine Karte im Bild antippen und ziehen – so ordnest du alles frei an.",
    aus: "Im Bild ziehen verschiebt den Ausschnitt dieses Fotos.",
    tausch: "Das Foto im Bild auf ein anderes ziehen oder das andere antippen – dann tauschen beide die Plätze.",
    frei: "Ziehen verschiebt. Punkt unten rechts: Größe. Kreis darunter: drehen.",
    keinsSticker: "Einen Sticker im Bild antippen: ziehen verschiebt, Punkt unten rechts: Größe, Kreis darunter: drehen.",
    stickerLeer: "Auf diesem Bild ist noch kein Sticker.",
    modusAus: "Ausschnitt verschieben", modusTausch: "Tauschen", modusFrei: "Anordnen", zoom: "Zoom", zurueck: "Ausschnitt zurücksetzen",
    vorn: "Nach vorn", hinten: "Nach hinten", automatisch: "Wieder automatisch",
    zielFotos: "Fotos", zielSticker: "Sticker", entfernen: "✕ Entfernen",
    // ab 1.3.0, feste Leiste
    // ab 1.4.0 (Karte #159) kürzere Wörter in der ersten Zeile, damit am kleinen Handy mit großer Schrift kein Wort bricht:
    // „Zoomen“ statt „Ausschnitt“, „Ordnen“ statt „Anordnen“ (festFrei; wer nur modusFrei überschreibt, behält seinen Text)
    festKeins: "Tippe auf ein Foto, einen Sticker, eine Karte oder den Text.", festAus: "Zoomen", festFrei: "Ordnen", festAlle: "Alle zurück",
    festZurueck: "Zurück", festVorn: "Vorn", festHinten: "Hinten", festDarunter: "Darunter", festWeg: "Weg", groesse: "Größe",
    festSticker: "Ziehen verschiebt den Sticker. Punkt: Größe, Kreis: drehen.",
    // ab 1.6.0 (Karte #180), ohneAuswahl: "hinweis": steht über der grauen Leiste
    auswahlHinweis: "Tippe oben auf Text, Sticker oder Foto, dann kannst du es hier bearbeiten.",
    // ab 1.7.0 (Karte #181), nurArt: Zeile 2 bei „Tauschen“ (mit gewähltem Foto bzw. ohne)
    // ab 1.8.0 (Karte #212): eine Linie der Collage ist gewählt
    grenzeFoto: "Fotos", grenzeTitel: "Titel", grenzeKleiner: "kleiner", grenzeGroesser: "größer", grenzeAuto: "Automatisch",   // ab 1.11.0
    linie: "Zieh die Linie. Die Punkte an den Enden stellen sie schräg.",
    // ab 1.13.0 (Karte #161): mehrere Teile markieren
    mehrere: "Mehrere markieren", mehrereZahl: "{n} markiert", mehrereTipp: "Weitere Teile antippen oder einen Rahmen darum ziehen. Noch einmal antippen nimmt ein Teil heraus.",
    mehrereFrei: "Ziehen verschiebt alle zusammen. Punkt unten rechts: Größe. Kreis darunter: drehen.",
    mehrereMaus: "Mehrere: mit Strg dazuklicken oder auf leerer Stelle einen Rahmen ziehen.",
    gleichGross: "Gleiche Größe", breite: "Breite", hoehe: "Höhe",
    buendig: "Bündig", verteilen: "Gleiche Abstände", aufheben: "Auswahl aufheben", alleWeg: "Alle weglassen",
    links: "links", mitte: "Mitte", rechts: "rechts", oben: "oben", mitteHoch: "Mitte", unten: "unten", nebeneinander: "nebeneinander", untereinander: "untereinander",
    festTauschZweit: "Tippe das zweite Foto an.", festTauschErst: "Tippe ein Foto an, dann das zweite."
  };
  var ARTEN = ["grau", "weg", "hinweis"];
  /** ab 1.6.0: wie sich die feste Leiste ohne Auswahl zeigt. Angaben → "grau" | "weg" | "hinweis" */
  function ohneAuswahlArt(o) {
    if (o && ARTEN.indexOf(o.ohneAuswahl) >= 0) return o.ohneAuswahl;
    return o && o.nurBeiAuswahl ? "weg" : "grau";
  }

  /* ---------- ab 1.12.0: magnetische Linien ---------- */
  var MAGNET = 6, MAGNET_FINGER = 10;   // so nah (Bildschirmpunkte) rastet es ein: Maus, Finger
  // Umgebendes Rechteck eines Teils; gerade = Kanten liegen waagerecht und senkrecht (auch um 90° gedreht)
  function kasten(ecken) {
    var xs = ecken.map(function (e) { return e[0]; }), ys = ecken.map(function (e) { return e[1]; }), a = ecken[0], b = ecken[1];
    var k = { x: { a: Math.min.apply(null, xs), b: Math.max.apply(null, xs) }, y: { a: Math.min.apply(null, ys), b: Math.max.apply(null, ys) } };
    k.x.m = (k.x.a + k.x.b) / 2; k.y.m = (k.y.a + k.y.b) / 2;
    k.gerade = Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) <= Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.006;
    return k;
  }
  // Ziele einer Achse für einen Kasten: [{ w, an: ["a", "b", "m"], luecke: Kasten des Nachbarn oder null }] (a = links/oben, b = rechts/unten, m = Mitte)
  function magnetZiele(achse, ich, andere, m) {
    var l = [], q = achse === "x" ? "y" : "x", fest = m[achse] || {}, kanten = ["a", "b"];
    (fest.kanten || []).forEach(function (w) { l.push({ w: w, an: kanten, luecke: null }); });
    (fest.mitten || []).forEach(function (w) { l.push({ w: w, an: ["m"], luecke: null }); });
    andere.forEach(function (k) {
      l.push({ w: k[achse].m, an: ["m"], luecke: null });
      if (!k.gerade) return;
      l.push({ w: k[achse].a, an: kanten, luecke: null }, { w: k[achse].b, an: kanten, luecke: null });
      if (m.abstand > 0 && Math.min(k[q].b, ich[q].b) - Math.max(k[q].a, ich[q].a) > 0)   // nur echte Nachbarn: nebeneinander bzw. übereinander
        l.push({ w: k[achse].b + m.abstand, an: ["a"], luecke: k }, { w: k[achse].a - m.abstand, an: ["b"], luecke: k });
    });
    return l;
  }
  // Nächstes Ziel: { d: Verschiebung, w, ende } oder null; enden = welche Stellen des Kastens zählen
  function magnetFang(achse, ich, andere, m, weite, enden) {
    var best = null;
    magnetZiele(achse, ich, andere, m).forEach(function (z) {
      z.an.forEach(function (e) {
        if (enden.indexOf(e) < 0) return;
        var d = z.w - ich[achse][e];
        if (Math.abs(d) <= weite && (!best || Math.abs(d) < Math.abs(best.d) - 0.01)) best = { d: d, w: z.w, ende: e };
      });
    });
    return best;
  }

  // ab 1.15.0 (Karte #230): was gerade anliegt, zum Zeichnen: [{ achse: "x" | "y", w }] (Linie) oder [{ achse, luecke: { x, y, b, h } }] (gleicher Abstand)
  function magnetLinien(ich, andere, m, genau) {
    var l = [], gesehen = {};
    ["x", "y"].forEach(function (a) {
      var q = a === "x" ? "y" : "x";
      magnetZiele(a, ich, andere, m).forEach(function (z) {
        z.an.forEach(function (e) {
          if ((e !== "m" && !ich.gerade) || Math.abs(z.w - ich[a][e]) > genau) return;
          if (z.luecke) {
            var n = z.luecke, u = e === "a" ? n[a].b : ich[a].b, v = Math.max(n[q].a, ich[q].a), h = Math.min(n[q].b, ich[q].b) - v;
            l.push({ achse: a, luecke: a === "x" ? { x: u, y: v, b: m.abstand, h: h } : { x: v, y: u, b: h, h: m.abstand } });
            return;
          }
          var s = a + Math.round(z.w); if (gesehen[s]) return; gesehen[s] = true;
          l.push({ achse: a, w: z.w });
        });
      });
    });
    return l;
  }

  /* ---------- ab 1.13.0: mehrere Teile gemeinsam (Karte #161) ---------- */
  // Gemeinsamer Kasten einer Liste von Ecken-Listen
  function sammelkasten(liste) { var k = kasten([].concat.apply([], liste)); k.gerade = true; return k; }
  function kastenEcken(k) { return [[k.x.a, k.y.a], [k.x.b, k.y.a], [k.x.b, k.y.b], [k.x.a, k.y.b]]; }
  // Ein Teil um einen Punkt drehen (Grad) und vergrößern; t = { ecken, mitte, lage, seite, hoeheFolgt }. Rückgabe: neues Teil derselben Form
  function teilWandeln(t, um, faktor, grad, dx, dy) {
    var w = grad * Math.PI / 180, c = Math.cos(w), s = Math.sin(w), e = t.ecken;
    var x = (t.mitte[0] - um[0]) * faktor, y = (t.mitte[1] - um[1]) * faktor, m = [um[0] + x * c - y * s + dx, um[1] + x * s + y * c + dy];
    // halbe Kanten des Teils; bei hoeheFolgt (Karte mit Text) ändert die Größe nur die Breite
    var u = [(e[1][0] - e[0][0]) / 2 * faktor, (e[1][1] - e[0][1]) / 2 * faktor], h = t.hoeheFolgt ? 1 : faktor, v = [(e[3][0] - e[0][0]) / 2 * h, (e[3][1] - e[0][1]) / 2 * h];
    function dreh(q) { return [q[0] * c - q[1] * s, q[0] * s + q[1] * c]; }
    u = dreh(u); v = dreh(v);
    var r = ((t.lage.r || 0) + grad + 180) % 360; r = (r + 360) % 360 - 180;
    return Object.assign({}, t, { mitte: m, ecken: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (z) { return [m[0] + z[0] * u[0] + z[1] * v[0], m[1] + z[0] * u[1] + z[1] * v[1]]; }),
      lage: Object.assign({}, t.lage, { x: m[0] / t.seite.w, y: m[1] / t.seite.h, s: t.lage.s * faktor, r: Math.abs(r) < 0.01 ? 0 : r }) });
  }
  function teilSchieben(t, dx, dy) { return teilWandeln(t, t.mitte, 1, 0, dx, dy); }
  // Bereiche (z. B. die druckbaren Flächen der beiden Buchseiten): Nummer des Bereichs, in dem die Mitte liegt (sonst der nächste)
  function bereichVon(p, bereiche) {
    var best = 0, weit = Infinity;
    bereiche.forEach(function (b, i) { var d = Math.hypot(Math.max(b.x0 - p[0], 0, p[0] - b.x1), Math.max(b.y0 - p[1], 0, p[1] - b.y1)); if (d < weit) { weit = d; best = i; } });
    return best;
  }
  function gruppen(liste, bereiche) {   // Teile nach Bereich, leere fallen weg
    if (!bereiche || !bereiche.length) return [{ b: null, l: liste }];
    return bereiche.map(function (b, i) { return { b: b, l: liste.filter(function (t) { return bereichVon(t.mitte, bereiche) === i; }) }; }).filter(function (g) { return g.l.length; });
  }
  // Teile mit ihrer jetzigen Aufteilung in die Bereiche rücken; null = passt nicht. ziel: alle in diesen Bereich
  function einpassen(paare) {
    var erg = [];
    for (var i = 0; i < paare.length; i++) {
      var b = paare[i].b, l = paare[i].l, k = sammelkasten(l.map(function (t) { return t.ecken; })), dx = 0, dy = 0;
      if (b) {
        if (k.x.b - k.x.a > b.x1 - b.x0 + 0.5 || k.y.b - k.y.a > b.y1 - b.y0 + 0.5) return null;
        dx = Math.max(b.x0 - k.x.a, Math.min(0, b.x1 - k.x.b)); dy = Math.max(b.y0 - k.y.a, Math.min(0, b.y1 - k.y.b));
      }
      l.forEach(function (t) { erg.push(dx || dy ? teilSchieben(t, dx, dy) : t); });
    }
    return erg;
  }
  // Gemeinsam verschieben: Liegt alles in einem Bereich, darf es als Ganzes in einen anderen; sonst bleibt jedes Teil in seinem. Die Anordnung bleibt
  function alleSchieben(liste, dx, dy, bereiche) {
    var g = gruppen(liste, bereiche), k;
    if (!g[0].b) {   // ohne Bereiche: jede Mitte bleibt auf der Fläche
      liste.forEach(function (t) {
        dx = Math.max(-t.mitte[0], Math.min(t.seite.w - t.mitte[0], dx)); dy = Math.max(-t.mitte[1], Math.min(t.seite.h - t.mitte[1], dy));
      });
    } else if (g.length === 1) {
      k = sammelkasten(liste.map(function (t) { return t.ecken; }));
      var neu = liste.map(function (t) { return teilSchieben(t, dx, dy); });
      return einpassen([{ b: bereiche[bereichVon([k.x.m + dx, k.y.m + dy], bereiche)], l: neu }]) || einpassen([{ b: g[0].b, l: neu }]) || liste;
    } else g.forEach(function (x) {
      k = sammelkasten(x.l.map(function (t) { return t.ecken; }));
      dx = Math.max(Math.min(0, x.b.x0 - k.x.a), Math.min(Math.max(0, x.b.x1 - k.x.b), dx)); dy = Math.max(Math.min(0, x.b.y0 - k.y.a), Math.min(Math.max(0, x.b.y1 - k.y.b), dy));
    });
    return liste.map(function (t) { return teilSchieben(t, dx, dy); });
  }
  // Gemeinsam vergrößern und drehen, um die Mitte aller Teile. Passt es nicht in die Bereiche, wird die Größe so weit wie möglich geändert
  function alleWandeln(liste, faktor, grad, bereiche, min) {
    var m = sammelkasten(liste.map(function (t) { return t.ecken; })), um = [m.x.m, m.y.m], s = liste.map(function (t) { return t.lage.s; });
    faktor = Math.max(Math.min(1, Math.max.apply(null, liste.map(function (t) { return (t.min || min) / t.lage.s; }))), Math.min(Math.max(1, 1.5 / Math.max.apply(null, s)), faktor));
    var g = gruppen(liste, bereiche);
    for (var i = 0; i <= 20; i++) {
      var f = faktor + (1 - faktor) * i / 20;
      var erg = einpassen(g.map(function (x) { return { b: x.b, l: x.l.map(function (t) { return teilWandeln(t, um, f, grad, 0, 0); }) }; }));
      if (erg) return erg;
      if (faktor === 1) break;
    }
    return null;
  }
  // Gleiche Breite ("x") oder Höhe ("y") für alle; das breiteste bzw. höchste Teil gibt das Maß vor. Passt eins damit nicht in seinen Bereich,
  // wird das Maß für alle kleiner. Jede Mitte bleibt, soweit der Bereich es erlaubt. formatFrei: nur diese Seite ändert sich (lage.v = Höhe durch Breite),
  // sonst behält das Teil sein Seitenverhältnis. Karten mit hoeheFolgt haben keine eigene Höhe und bleiben bei "y", wie sie sind
  function alleGleich(liste, a, bereiche, formatFrei) {
    function kante(t, i) { return Math.hypot(t.ecken[i][0] - t.ecken[0][0], t.ecken[i][1] - t.ecken[0][1]); }
    var l = liste.filter(function (t) { return a === "x" || !t.hoeheFolgt; }), masse = l.map(function (t) { return kante(t, a === "x" ? 1 : 3); });
    if (l.length < 2) return null;
    var gross = Math.max.apply(null, masse), klein = Math.min.apply(null, masse);
    function formen(ziel) {
      var erg = [];
      for (var i = 0; i < liste.length; i++) {
        var t = liste[i], k = l.indexOf(t), n = t;
        if (k >= 0) {
          var q = ziel / masse[k];
          n = teilWandeln(t, t.mitte, a === "y" && formatFrei && !t.formatFest ? 1 : q, 0, 0, 0);
          if (formatFrei && !t.hoeheFolgt && !t.formatFest) {
            var fx = a === "x" ? q : 1, fy = a === "y" ? q : 1, m = t.mitte, e = t.ecken;
            var u = [(e[1][0] - e[0][0]) / 2 * fx, (e[1][1] - e[0][1]) / 2 * fx], v = [(e[3][0] - e[0][0]) / 2 * fy, (e[3][1] - e[0][1]) / 2 * fy];
            n.ecken = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (z) { return [m[0] + z[0] * u[0] + z[1] * v[0], m[1] + z[0] * u[1] + z[1] * v[1]]; });
            n.lage.v = kante(t, 3) * fy / (kante(t, 1) * fx);
          }
        }
        var p = k < 0 ? [n] : einpassen([{ b: bereiche && bereiche.length ? bereiche[bereichVon(t.mitte, bereiche)] : null, l: [n] }]);
        if (!p) return null;
        erg.push(p[0]);
      }
      return erg;
    }
    for (var i = 0; i <= 40; i++) { var erg = formen(gross + (klein - gross) * i / 40); if (erg) return erg; }
    return null;
  }
  // Ordnen: "links" | "mitte" | "rechts" | "oben" | "mitte-hoch" | "unten" bündig, "verteilen-x" | "verteilen-y" gleiche Abstände.
  // Jeder Bereich (Buchseite) für sich; null = hier gibt es nichts zu ordnen
  function alleOrdnen(liste, art, bereiche) {
    var verteilen = /^verteilen/.test(art), a = /^(links|mitte|rechts|verteilen-x)$/.test(art) ? "x" : "y", e = { links: "a", oben: "a", rechts: "b", unten: "b" }[art] || "m", etwas = false, erg = [];
    gruppen(liste, bereiche).forEach(function (g) {
      if (g.l.length < (verteilen ? 3 : 2)) { erg = erg.concat(g.l); return; }
      etwas = true;
      var l = g.l.map(function (t) { return { t: t, k: kasten(t.ecken)[a] }; }), alle = sammelkasten(g.l.map(function (t) { return t.ecken; }))[a];
      function hin(x, d) { erg.push(a === "x" ? teilSchieben(x.t, d, 0) : teilSchieben(x.t, 0, d)); }
      if (!verteilen) { l.forEach(function (x) { hin(x, alle[e] - x.k[e]); }); return; }
      l.sort(function (p, q) { return p.k.m - q.k.m; });
      var luft = (alle.b - alle.a - l.reduce(function (n, x) { return n + x.k.b - x.k.a; }, 0)) / (l.length - 1), stelle = alle.a;
      l.forEach(function (x) { hin(x, stelle - x.k.a); stelle += x.k.b - x.k.a + luft; });
    });
    return etwas ? erg : null;
  }

  function bedienen(zf, o) {
    o = o || {};
    var V = o.vorlagen || wurzel.ImagicosmosVorlagen;
    var texte = Object.assign({}, TEXTE, o.texte || {});
    var nrVon = o.nr || function (f) { return f.i; };
    var aktiv = null, modus = "aus", ziel = null, zug = null, warFrei = false;
    var stickerNeu = !!(o.sticker && o.sticker.teile), was = "fotos";   // ab 1.2.0: Sticker wie Fotos; was = „Fotos“ oder „Sticker“ bearbeiten
    var stickerZiel = function () { return stickerNeu && was === "sticker"; };
    var fest = stickerNeu && !!o.fest, stapel = [], stapelNr = 0, halten = false;   // ab 1.3.0: alles, was unter dem letzten Tipp liegt, oben zuerst
    var ohne = ohneAuswahlArt(o), laut = true, betontUhr = 0;   // ab 1.6.0: Art ohne Auswahl; laut bis zur ersten Auswahl
    var nurArt = fest && !!o.nurArt, gebaut = null;   // ab 1.7.0: Zeile 2 nur für die gewählte Art; gebaut = wie die Leiste gerade aufgebaut ist
    var felder = function () { return (o.felder && o.felder()) || []; };
    var freiMoeglich = !!(o.lage && o.lageSetzen);
    var teile = function () {
      if (!freiMoeglich) return [];
      return (o.teile ? o.teile() : felder().teile) || [];
    };
    var teilNr = o.teilNr || function (t) { return t.art === "foto" ? (t.bild ? nrVon(t) : null) : t.art; };
    var ausschnittAn = function () { return !o.ausschnittAn || o.ausschnittAn() !== false; };
    var freiDa = function () { return teile().length > 0; };
    var gemischt = function () { return teile().some(function (t) { return t.gemischt; }); };   // ab 1.10.0
    // wirksamer Modus: „Anordnen“ nur mit losen Teilen, „Ausschnitt“ nur, wenn ein Ausschnitt möglich ist
    var wirksam = function () {
      if (modus === "frei") return freiDa() ? "frei" : (ausschnittAn() ? "aus" : "tausch");
      return modus === "tausch" || !ausschnittAn() ? "tausch" : "aus";
    };
    // ---- ab 1.13.0: mehrere Teile. gruppe hat nie genau eins: ein einzelnes Teil ist wie bisher aktiv ----
    var gruppe = [], mehrModus = false, mf = !o.mehrfach ? null : o.mehrfach === true ? {} : o.mehrfach;
    function mehrAn() { return !!mf && !stickerZiel() && wirksam() === "frei"; }
    function auswahl() { return gruppe.length ? gruppe : aktiv != null ? [aktiv] : []; }
    function auswahlSetzen(l) {
      l = l.filter(function (n, i) { return l.indexOf(n) === i; });
      var gleich = l.join("|") === auswahl().join("|");
      gruppe = l.length > 1 ? l : []; aktiv = l.length === 1 ? l[0] : null; stapel = []; stapelNr = 0; halten = false;
      return !gleich;
    }
    // Mit der Maus geht alles über Strg und Rahmen; den Knopf „Mehrere markieren“ gibt es nur für Finger und Stift
    var finger = false;
    try { finger = wurzel.matchMedia("(pointer: coarse)").matches; } catch (e) { /* ohne Browser */ }
    function gruppenTeile() { return gruppe.map(function (n) { var t = teilVon(n); return t && Object.assign({}, t, { nr: n, seite: t.seite || { w: zf.width, h: zf.height } }); }).filter(Boolean); }
    function gruppenRahmen() { var l = gruppenTeile(); if (l.length < 2) return null; var k = sammelkasten(l.map(function (t) { return t.ecken; })); return { ecken: kastenEcken(k), mitte: [k.x.m, k.y.m] }; }
    function bereiche() { return (mf && mf.bereiche && mf.bereiche()) || null; }
    // liste: Teile mit neuer Lage; zurueck = true: wieder an den Platz der Vorlage
    function gruppeSetzen(liste, zurueck) {
      var l = liste.map(function (t) {
        var alt = o.lage(t.nr), n = { x: t.lage.x, y: t.lage.y, s: t.lage.s, r: t.lage.r };
        if (mf && mf.formatFrei && typeof t.lage.v === "number") n.v = t.lage.v;
        if (typeof t.lage.z === "number" && (alt && typeof alt.z === "number" || t.zNeu)) n.z = t.lage.z;
        return { nr: t.nr, lage: zurueck ? null : n };
      });
      if (mf && mf.setzen) mf.setzen(l); else l.forEach(function (x) { o.lageSetzen(x.nr, x.lage); });
    }
    // true = erledigt, false = der Tipp gilt einem einzelnen Teil wie bisher
    function mehrUnten(ev, p) {
      var plus = mehrModus || !!(ev.ctrlKey || ev.metaKey || ev.shiftKey), rg = gruppenRahmen(), g = rg ? griffe(rg) : null, art = null, tb = teilBei(p);
      if (fest) { var ob = treffer(p)[0]; if (ob && ob.sorte === "sticker") return false; }
      if (!plus && !g && (tb || aktiv != null && teilVon(aktiv) && amGriffVon(aktiv, p))) return false;
      var z = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, bewegt: false, p: p, vorher: aktiv, plus: plus };
      if (g && Math.hypot(p.x - g.groesse[0], p.y - g.groesse[1]) <= g.radius) art = "g-groesse";
      else if (g && Math.hypot(p.x - g.dreh[0], p.y - g.dreh[1]) <= g.radius) art = "g-dreh";
      else if (tb && (plus || gruppe.indexOf(tb.nr) >= 0)) {
        art = "g-schieben"; z.nr = tb.nr; z.war = auswahl().indexOf(tb.nr) >= 0;
        if (!z.war) auswahlSetzen(auswahl().concat(tb.nr));
      } else if (tb) { gruppe = []; return false; }
      else { art = "g-rahmen"; z.basis = plus ? auswahl().slice() : []; if (!plus) auswahlSetzen([]); }
      z.art = art; zug = z;
      try { zf.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ } if (ev.preventDefault) ev.preventDefault();
      geaendert(); neu();
      return true;
    }
    function amGriffVon(nr, p) { var g = griffe(teilVon(nr)); return Math.hypot(p.x - g.groesse[0], p.y - g.groesse[1]) <= g.radius || Math.hypot(p.x - g.dreh[0], p.y - g.dreh[1]) <= g.radius; }
    function mehrBewegen(z, p, ev) {
      if (z.art === "g-rahmen") {
        z.bis = p;
        var x0 = Math.min(z.p.x, p.x), x1 = Math.max(z.p.x, p.x), y0 = Math.min(z.p.y, p.y), y1 = Math.max(z.p.y, p.y);
        var drinnen = teile().filter(function (t) { return t.mitte && teilNr(t) != null && t.mitte[0] >= x0 && t.mitte[0] <= x1 && t.mitte[1] >= y0 && t.mitte[1] <= y1; }).map(teilNr);
        if (auswahlSetzen(z.basis.concat(drinnen))) geaendert();
        return;
      }
      if (!z.start) {   // Ausgangslage beim ersten Bewegen; ein einzelnes Teil (Strg und Ziehen) zählt als Gruppe aus einem
        z.start = gruppe.length ? gruppenTeile() : auswahl().map(function (n) { var t = teilVon(n); return t && Object.assign({}, t, { nr: n, seite: t.seite || { w: zf.width, h: zf.height } }); }).filter(Boolean);
        if (!z.start.length) return;
        var k0 = sammelkasten(z.start.map(function (t) { return t.ecken; })); z.mitte = [k0.x.m, k0.y.m];
      }
      if (!z.start.length) return;
      var erg, dx = p.x - z.p.x, dy = p.y - z.p.y;
      z.frei = !!ev.altKey; z.finger = ev.pointerType === "touch";
      if (z.art === "g-schieben") {
        var m = z.frei ? null : magnetJetzt();
        if (m) {
          var k = sammelkasten(z.start.map(function (t) { return t.ecken; })), andere = andereKaesten(), weite = magnetWeite(m, z.finger);
          ["a", "b", "m"].forEach(function (e) { k.x[e] += dx; k.y[e] += dy; });
          var fx = magnetFang("x", k, andere, m, weite, ["a", "b", "m"]), fy = magnetFang("y", k, andere, m, weite, ["a", "b", "m"]);
          if (fx) dx += fx.d; if (fy) dy += fy.d;
        }
        erg = alleSchieben(z.start, dx, dy, bereiche());
      } else if (z.art === "g-groesse") {
        var d0 = Math.hypot(z.p.x - z.mitte[0], z.p.y - z.mitte[1]) || 1;
        erg = alleWandeln(z.start, Math.hypot(p.x - z.mitte[0], p.y - z.mitte[1]) / d0, 0, bereiche(), Q().min);
      } else {
        var w = (Math.atan2(p.y - z.mitte[1], p.x - z.mitte[0]) - Math.atan2(z.p.y - z.mitte[1], z.p.x - z.mitte[0])) * 180 / Math.PI;
        w = ((w + 180) % 360 + 360) % 360 - 180; if (Math.abs(w) < 2) w = 0;
        erg = alleWandeln(z.start, 1, w, bereiche(), Q().min);
      }
      if (erg) gruppeSetzen(erg);
    }
    function mehrLos(z, ev) {
      if (ev.type === "pointerup" && !z.bewegt) {
        if (z.art === "g-schieben") {
          if (!z.plus) auswahlSetzen([z.nr]);                                             // Tipp ohne Taste: nur noch dieses Teil
          else if (z.war) auswahlSetzen(auswahl().filter(function (n) { return n !== z.nr; }));   // noch einmal: herausnehmen
        } else if (z.art === "g-rahmen" && !z.plus && o.leer) o.leer(z.p);
      }
      geaendert(); neu();
    }
    function geordnet(l, art, b) { return /^gleich-/.test(art) ? alleGleich(l, art.slice(-1), b, !!(mf && mf.formatFrei)) : alleOrdnen(l, art, b); }
    function ordnen(art) { var l = mehrAn() && gruppe.length ? geordnet(gruppenTeile(), art, bereiche()) : null; if (l) { gruppeSetzen(l); neu(); geaendert(); } return !!l; }
    function mehrereSetzen(an) { mehrModus = !!an && !!mf; geaendert(); }
    var neu = function () { if (o.neuZeichnen) o.neuZeichnen(); };
    var geaendert = function () { anzeigen(); if (o.aenderung) o.aenderung(); };

    function punkt(ev) {
      var r = zf.getBoundingClientRect();
      return { x: (ev.clientX - r.left) * zf.width / (r.width || 1), y: (ev.clientY - r.top) * zf.height / (r.height || 1) };
    }
    function pro() { var r = zf.getBoundingClientRect(); return zf.width / (r.width || zf.width || 1); }   // Punkte der Fläche je Bildschirmpunkt
    function fotoBei(p) {
      var f = V.feldBei(felder(), p.x, p.y);
      return f ? { feld: f, nr: nrVon(f) } : null;
    }
    // Quelle der losen Teile: Fotos, Zettel, Karte (vorlagen) oder ab 1.2.0 die Sticker
    function Q() {
      if (stickerZiel()) return { teile: function () { return o.sticker.teile() || []; }, nr: function (t) { return t.id; },
        lage: function () { return null; }, setzen: o.sticker.setzen, min: 0.04 };
      return { teile: teile, nr: teilNr, lage: o.lage, setzen: o.lageSetzen, min: 0.08 };
    }
    function teilBei(p) {
      var q = Q(), t = V.feldBei(q.teile(), p.x, p.y), nr = t ? q.nr(t) : null;
      return t && nr != null ? { teil: t, nr: nr } : null;
    }
    // ab 1.3.0: liegt p im Viereck e (Ecken der Reihe nach)?
    function drin(e, p) {
      var vz = 0;
      for (var k = 0; k < e.length; k++) {
        var a = e[k], b = e[(k + 1) % e.length], c = (b[0] - a[0]) * (p.y - a[1]) - (b[1] - a[1]) * (p.x - a[0]);
        if (c !== 0) { if (vz && (c > 0) !== (vz > 0)) return false; vz = c; }
      }
      return true;
    }
    // ab 1.3.0: alles unter p, oben zuerst: Sticker (zuletzt gezeichnet = oben), lose Teile nach Ebene, dann das Foto im Feld
    function treffer(p) {
      var l = [], st = (o.sticker.teile() || []).slice().reverse();
      st.forEach(function (t) { if (t.ecken && drin(t.ecken, p)) l.push({ sorte: "sticker", nr: t.id }); });
      var tl = teile().map(function (t, i) { return { t: t, i: i, z: t.lage && typeof t.lage.z === "number" ? t.lage.z : 0 }; });
      tl.sort(function (a, b) { return b.z - a.z || b.i - a.i; });
      var f = fotoBei(p), m0 = wirksam();
      tl.forEach(function (x) {
        var nr = teilNr(x.t);
        if (nr == null || !x.t.ecken || (x.t.form ? !(f && f.nr === nr) && !V.feldBei([x.t], p.x, p.y) : !drin(x.t.ecken, p))) return;
        if (x.t.form && f && f.nr !== nr && felder().some(function (g) { return g.umriss && nrVon(g) === nr; })) return;   // ab 1.10.0: neben der Form liegt schon das nächste Foto
        if (m0 !== "frei" && f && nr === f.nr && !(x.t.gemischt && m0 === "aus" && nr !== aktiv)) return;   // Foto mit Rahmen: außerhalb von „Anordnen“ zählt das Foto (Ausschnitt, Tauschen)
        l.push({ sorte: "teil", nr: nr, art: x.t.art });
      });
      if (f && !l.some(function (x) { return x.sorte === "teil" && x.nr === f.nr; })) l.push({ sorte: "foto", nr: f.nr, lose: teile().some(function (t) { return t.gemischt && teilNr(t) === f.nr; }) });
      return l;
    }
    // ab 1.3.0: einen Eintrag aus dem Stapel wählen (Sorte stellt Ziel und Modus passend)
    function stapelWaehlen(x) {
      if (!x) { aktiv = null; if (was === "sticker" && o.sticker.waehlen) o.sticker.waehlen(null); return; }
      if (x.sorte === "sticker") { was = "sticker"; aktiv = x.nr; if (o.sticker.waehlen) o.sticker.waehlen(x.nr); return; }
      if (was === "sticker" && o.sticker.waehlen) o.sticker.waehlen(null);
      was = "fotos"; aktiv = x.nr;
      if (x.sorte === "teil") modus = "frei"; else if (modus === "frei") modus = ausschnittAn() ? "aus" : "tausch";
    }
    function teilVon(nr) { var q = Q(), l = q.teile(); for (var k = 0; k < l.length; k++) if (q.nr(l[k]) === nr) return l[k]; return null; }
    var freiJetzt = function () { return stickerZiel() || wirksam() === "frei"; };
    function bildVon(nr, feld) { return (o.bild && o.bild(nr)) || (feld && feld.bild) || null; }
    function tauschenJetzt(a, b) { if (a !== b && a != null && b != null && o.tauschen) o.tauschen(a, b); }

    // Griffe am gewählten Teil: Größe an der Ecke unten rechts, Drehen auf einem Kreis unter der Mitte der Unterkante
    function griffe(t) {
      var e = t.ecken, m = t.mitte, u = [(e[2][0] + e[3][0]) / 2, (e[2][1] + e[3][1]) / 2];
      var dx = u[0] - m[0], dy = u[1] - m[1], d = Math.hypot(dx, dy) || 1, a = 34 * pro();
      return { groesse: e[2], unten: u, dreh: [u[0] + dx / d * a, u[1] + dy / d * a], radius: GRIFF * pro() };
    }
    function startFrei(z, t, nr, art, p) {
      aktiv = nr; z.art = art; z.teil = t; z.p0 = p; z.l0 = Object.assign({}, t.lage); z.mitte = t.mitte;
    }

    // ---- ab 1.8.0: Linien der Collage ----
    var linie = null;   // gewählte Linie { kennung, nr }
    // ab 1.11.0 mit grenzenSetzen (Karte #220, braucht vorlagen ab 2.7.0): Die Grenzen zwischen Fotos, Titel und Text zieht man genauso;
    // sie haben keine Punkte zum Schrägstellen, dafür in der Leiste „−“, „+“ und „Automatisch“.
    var linien = function () {
      var l = (o.linien ? o.linien() : felder().linien) || [], g = o.grenzenSetzen ? (o.grenzen ? o.grenzen() : felder().grenzen) || [] : [];
      return (o.linienSetzen ? l : []).concat(g);
    };
    function kennungVon(l) { return l.grenze ? "grenze" : l.collage.kennung; }
    function grenzeJetzt() { var l = linieJetzt(); return l && l.grenze ? l : null; }
    // Grenze verschieben: Punkte der Seite; null = wieder automatisch
    function grenzeSetzen(g, dy) {
      var w = dy == null ? (g.nr === "foto" ? { anteil: null } : { titelplatz: null }) : V.grenzeVerschieben(g, dy);
      o.grenzenSetzen(w, g);
    }
    function grenzeTippen(was) {   // Knöpfe der Leiste: ein Schritt sind 2 % der nutzbaren Höhe
      var g = grenzeJetzt(); if (!g) return;
      // „+“ macht den Bereich größer, der im Namen steht: die Fotofläche oder den Titel
      var hoch = g.nr === "foto" && g.ordnung === "txp" ? -1 : 1;
      grenzeSetzen(g, was === 0 ? null : was * hoch * g.einheit * 0.02);
      neu(); geaendert();
    }
    // Linien ruhen beim „Tauschen“ und „Anordnen“ und (ohne fest) bei „Sticker“. Bei „ganz zeigen“ ist Tauschen der einzige Modus für
    // Fotos und nicht abwählbar; die Linien bleiben dort beweglich.
    var linienAn = function () {
      return !!(o.linienSetzen || o.grenzenSetzen) && !(modus === "tausch" && ausschnittAn()) && (wirksam() !== "frei" || gemischt()) && (fest || !stickerZiel());
    };
    function istGewaehlt(l) { return !!linie && l.nr === linie.nr && kennungVon(l) === linie.kennung; }
    function linieJetzt() { return linie && linienAn() ? linien().filter(istGewaehlt)[0] || null : null; }
    function auf(l, t) { return [l.von[0] + (l.bis[0] - l.von[0]) * t, l.von[1] + (l.bis[1] - l.von[1]) * t]; }
    function weit(p, q) { return Math.hypot(p.x - q[0], p.y - q[1]); }
    // Griffe an den Enden: ein Stück nach innen, damit sie am Bildrand greifbar bleiben
    function enden(l) {
      if (l.grenze) return [];
      var lang = Math.hypot(l.bis[0] - l.von[0], l.bis[1] - l.von[1]) || 1, t = Math.min(FINGER * pro() / lang, 0.15);
      return [auf(l, t), auf(l, 1 - t)];
    }
    function abstandLinie(p, l) {
      var x = l.bis[0] - l.von[0], y = l.bis[1] - l.von[1], t = ((p.x - l.von[0]) * x + (p.y - l.von[1]) * y) / (x * x + y * y || 1);
      return weit(p, auf(l, Math.max(0, Math.min(1, t))));
    }
    // halbe Breite des Fotos unter p an seiner schmalsten Seite: in kleinen Fotos bleibt so genug Platz fürs Foto selbst
    function schmal(p) {
      var f = V.feldBei(felder(), p.x, p.y); if (!f) return Infinity;
      return Math.min.apply(null, f.ecken.map(function (e, k) { var q = f.ecken[(k + 1) % 4]; return Math.hypot(q[0] - e[0], q[1] - e[1]); })) / 2;
    }
    // Was der Finger bei p von den Linien trifft: { linie, ende (0 | 1 | undefined), tipp: zählt schon ein kurzer Tipp? } oder null
    function linieBei(p) {
      if (!linienAn()) return null;
      var k = pro(), r = FINGER * k, s = schmal(p), l = linieJetzt(), best = null, d;
      if (l) {
        enden(l).concat([auf(l, 0.5)]).forEach(function (q, i, alle) { d = weit(p, q); if (d <= r && (!best || d < best.d)) best = { d: d, linie: l, ende: i < alle.length - 1 ? i : undefined, tipp: true }; });
        if (best) return best;
      }
      linien().forEach(function (x) { d = weit(p, auf(x, 0.5)); if (d <= r && (!best || d < best.d)) best = { d: d, linie: x, tipp: d <= Math.min(r, s * 0.7), nurLinie: !!x.grenze && d > LINIE_TIPP * k }; });
      if (best) return best;
      linien().forEach(function (x) { d = abstandLinie(p, x); if (d <= Math.min(r, s / 2) && (!best || d < best.d)) best = { d: d, linie: x, tipp: d <= LINIE_TIPP * k, nurLinie: true }; });
      return best;
    }
    // liegt bei p etwas über den Linien (Sticker, Griff des gewählten Stickers)?
    function ueberLinie(p) {
      if (o.sticker && !stickerNeu) return o.sticker.bei(p) != null;
      if (!fest) return false;
      var t = freiJetzt() && aktiv != null ? teilVon(aktiv) : null, g = t ? griffe(t) : null;
      if (g && (weit(p, g.groesse) <= g.radius || weit(p, g.dreh) <= g.radius)) return true;
      return treffer(p).some(function (x) { return x.sorte !== "foto" || x.lose; });   // lose (ab 1.10.0): ein Foto obendrauf geht auch beim Zoomen vor
    }
    function linieWaehlen(l) {
      linie = { kennung: kennungVon(l), nr: l.nr };
      if (o.sticker && (was === "sticker" || !stickerNeu) && o.sticker.waehlen) o.sticker.waehlen(null);
      if (fest) was = "fotos";
      aktiv = null; stapel = []; stapelNr = 0; halten = false;
    }

    function unten(ev, ohneLinien) {
      if (ev.button > 0 || (o.an && !o.an())) { zug = null; return; }
      var p = punkt(ev), lt = ohneLinien === true || !(o.linienSetzen || o.grenzenSetzen) ? null : linieBei(p);
      if (lt && !ueberLinie(p)) {   // ab 1.8.0: erst Ziehen oder Loslassen entscheidet, ob die Linie oder das Foto gemeint ist
        zug = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, bewegt: false, p: p, vorher: aktiv, art: "linie", treffer: lt, ev: ev };
        try { zf.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ } if (ev.preventDefault) ev.preventDefault();
        return;
      }
      linie = null;
      if (mf) {   // ab 1.13.0
        if (ev.pointerType === "touch" || ev.pointerType === "pen") finger = true;
        // Strg in „Ausschnitt“ oder „Tauschen“ heißt: mehrere markieren, also anordnen
        if ((ev.ctrlKey || ev.metaKey || ev.shiftKey) && !stickerZiel() && wirksam() !== "frei" && freiDa()) modus = "frei";
        if (mehrAn() && mehrUnten(ev, p)) return;
      }
      var st = o.sticker && !stickerNeu ? o.sticker.bei(p) : null, vorher = aktiv;
      if (fest) {
        // am Griff des Gewählten bleibt die Wahl; sonst entscheidet, was oben liegt
        var tg = aktiv != null && freiJetzt() ? teilVon(aktiv) : null, gg = tg ? griffe(tg) : null;
        var amGriff = gg && (Math.hypot(p.x - gg.groesse[0], p.y - gg.groesse[1]) <= gg.radius || Math.hypot(p.x - gg.dreh[0], p.y - gg.dreh[1]) <= gg.radius);
        if (!amGriff) {
          var neuS = treffer(p), hier = -1;
          if (halten) neuS.forEach(function (x, k) { if (hier < 0 && x.nr === aktiv && (x.sorte === "sticker") === (was === "sticker")) hier = k; });
          if (hier >= 0) { stapel = neuS; stapelNr = hier; }   // nach „Darunter“ bleibt das Gewählte in der Hand, auch wenn etwas darüber liegt
          else {
            halten = false; stapel = neuS; stapelNr = 0;
            var oben = stapel[0], tauschZweit = oben && oben.sorte === "foto" && wirksam() === "tausch" && vorher != null && was === "fotos";
            if (!tauschZweit) {
              if (oben && oben.sorte === "sticker") { if (was !== "sticker") { stapelWaehlen(null); was = "sticker"; } }
              else {
                if (was === "sticker") stapelWaehlen(null);
                was = "fotos";
                if (oben && oben.sorte === "teil") modus = "frei";
                else if (oben && oben.sorte === "foto" && modus === "frei") modus = ausschnittAn() ? "aus" : "tausch";
              }
            }
          }
        }
      }
      var m = freiJetzt() ? "frei" : wirksam();
      if (o.sticker && !stickerNeu) o.sticker.waehlen(st == null ? null : st);
      zug = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, bewegt: false, p: p, vorher: vorher };
      if (st != null) {
        var l = o.sticker.lage(st) || { x: p.x, y: p.y };
        zug.art = "sticker"; zug.st = st; zug.dx = l.x - p.x; zug.dy = l.y - p.y; aktiv = null;
      } else if (m === "frei") {
        var ta = aktiv != null ? teilVon(aktiv) : null, g = ta ? griffe(ta) : null, tb;
        if (g && Math.hypot(p.x - g.groesse[0], p.y - g.groesse[1]) <= g.radius) startFrei(zug, ta, aktiv, "groesse", p);
        else if (g && Math.hypot(p.x - g.dreh[0], p.y - g.dreh[1]) <= g.radius) startFrei(zug, ta, aktiv, "dreh", p);
        else if ((tb = fest && halten && ta && drin(ta.ecken, p) ? { teil: ta, nr: aktiv } : teilBei(p))) startFrei(zug, tb.teil, tb.nr, "schieben", p);
        else { aktiv = null; zug.art = "leer"; }
        if (stickerZiel() && o.sticker.waehlen) o.sticker.waehlen(aktiv);
      } else {
        var f = fotoBei(p), tausch = m === "tausch", tl;
        if (f && tausch && vorher != null && f.nr !== vorher && felder().some(function (h) { return nrVon(h) === vorher; })) {
          tauschenJetzt(vorher, f.nr); zug.art = "fertig";   // zweites Foto antippen tauscht; das erste bleibt gewählt
        } else if (f) {
          aktiv = f.nr; zug.art = tausch ? "tausch" : "aus"; zug.feld = f.feld; zug.x = p.x; zug.y = p.y;
        } else if (freiMoeglich && (tl = teilBei(p))) {
          modus = "frei"; startFrei(zug, tl.teil, tl.nr, "schieben", p);   // Rahmen, Zettel oder Karte getroffen: gleich anordnen
        } else {
          aktiv = null; zug.art = "leer";
        }
      }
      if (zug.art !== "leer") { try { zf.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ } if (ev.preventDefault) ev.preventDefault(); }
      geaendert(); neu();
    }
    // ---- ab 1.12.0: magnetische Linien ----
    var zieht = false;   // die App zieht an einem eigenen Griff
    function magnetJetzt() {
      var m = stickerZiel() || !o.magnet ? null : typeof o.magnet === "function" ? o.magnet() : o.magnet;
      if (m === true) m = { x: { kanten: [0, zf.width], mitten: [zf.width / 2] }, y: { kanten: [0, zf.height], mitten: [zf.height / 2] } };
      return m || null;
    }
    function magnetWeite(m, finger) { return (m.weite || (finger ? MAGNET_FINGER : MAGNET)) * pro(); }
    function andereKaesten() { return teile().filter(function (t) { return t.ecken && auswahl().indexOf(teilNr(t)) < 0; }).map(function (t) { return kasten(t.ecken); }); }
    // Stelle eines eigenen Griffs der App einrasten lassen: achse "x" | "y", ende "a" (links/oben) | "b" (rechts/unten) des gewählten Teils
    function fangen(achse, wert, ende, ev) {
      var m = magnetJetzt(), t = aktiv != null ? teilVon(aktiv) : null, k;
      if (!m || !t || (ev && ev.altKey) || !(k = kasten(t.ecken)).gerade) return wert;
      k[achse][ende] = wert;
      var f = magnetFang(achse, k, andereKaesten(), m, magnetWeite(m, ev && ev.pointerType === "touch"), [ende]);
      return f ? f.w : wert;
    }
    function einrasten(z, l, s) {
      var m = z.frei ? null : magnetJetzt();
      if (!m) return;
      var k = kasten(z.teil.ecken), andere = andereKaesten(), weite = magnetWeite(m, z.finger), best = null;
      if (z.art === "schieben") {
        var dx = (l.x - z.l0.x) * s.w, dy = (l.y - z.l0.y) * s.h;
        ["a", "b", "m"].forEach(function (e) { k.x[e] += dx; k.y[e] += dy; });
        var enden = k.gerade ? ["a", "b", "m"] : ["m"], fx = magnetFang("x", k, andere, m, weite, enden), fy = magnetFang("y", k, andere, m, weite, enden);
        if (fx) l.x += fx.d / s.w;
        if (fy) l.y += fy.d / s.h;
      } else if (z.art === "groesse" && k.gerade) {   // wächst um die Mitte: die nächste Kante bestimmt die Größe
        var f = l.s / z.l0.s, mitte = { x: z.mitte[0], y: z.mitte[1] }, k0 = kasten(z.teil.ecken);
        ["x", "y"].forEach(function (a) { ["a", "b"].forEach(function (e) { k[a][e] = mitte[a] + (k0[a][e] - mitte[a]) * f; }); });
        (z.teil.hoeheFolgt ? ["x"] : ["x", "y"]).forEach(function (a) {   // hoeheFolgt: nur die Breite ändert sich, die Höhe ergibt sich beim Zeichnen
          var g = magnetFang(a, k, andere, m, weite, ["a", "b"]);
          if (g && (!best || Math.abs(g.d) < Math.abs(best.d))) best = { d: g.d, s: z.l0.s * (g.w - mitte[a]) / (k0[a][g.ende] - mitte[a]) };
        });
        if (best) l.s = Math.max(z.teil.min || Q().min, Math.min(1.5, best.s));
      }
    }
    // Linien, an denen das gezogene Teil gerade wirklich liegt (nach dem Zeichnen gemessen, also auch nach Grenzen der App)
    function hilfslinienZeichnen(x, t) {
      var m = magnetJetzt(), aktivZug = zieht || (zug && zug.bewegt && !zug.frei && (zug.art === "schieben" || zug.art === "groesse" || zug.art === "g-schieben"));
      if (!m || !aktivZug) return;
      var k = pro();
      x.save(); x.setLineDash([]);
      magnetLinien(kasten(t.ecken), andereKaesten(), m, Math.max(1, 0.5 * k)).forEach(function (l) {
        if (l.luecke) { x.fillStyle = "rgba(224,33,138,.45)"; x.fillRect(l.luecke.x, l.luecke.y, l.luecke.b, l.luecke.h); return; }   // gleicher Abstand: der Zwischenraum leuchtet
        [[3.5, "rgba(255,255,255,.8)"], [1.5, "#e0218a"]].forEach(function (f) {
          x.beginPath(); if (l.achse === "x") { x.moveTo(l.w, 0); x.lineTo(l.w, zf.height); } else { x.moveTo(0, l.w); x.lineTo(zf.width, l.w); }
          x.lineWidth = f[0] * k; x.strokeStyle = f[1]; x.stroke();
        });
      });
      x.restore();
    }
    function freiSetzen(z, p) {
      var q = Q(), l = Object.assign({}, z.l0), s = z.teil.seite || { w: zf.width, h: zf.height }, gespeichert = q.lage(aktiv);
      if (z.art === "schieben") {
        l.x = Math.max(0, Math.min(1, z.l0.x + (p.x - z.p0.x) / s.w));
        l.y = Math.max(0, Math.min(1, z.l0.y + (p.y - z.p0.y) / s.h));
      } else if (z.art === "groesse") {
        var d0 = Math.hypot(z.p0.x - z.mitte[0], z.p0.y - z.mitte[1]) || 1, d1 = Math.hypot(p.x - z.mitte[0], p.y - z.mitte[1]);
        l.s = Math.max(z.teil.min || q.min, Math.min(1.5, z.l0.s * d1 / d0));
      } else {
        var w0 = Math.atan2(z.p0.y - z.mitte[1], z.p0.x - z.mitte[0]), w1 = Math.atan2(p.y - z.mitte[1], p.x - z.mitte[0]);
        var r = z.l0.r + (w1 - w0) * 180 / Math.PI;
        r = ((r + 180) % 360 + 360) % 360 - 180;
        l.r = Math.abs(r) < 2 ? 0 : r;                    // nahe an gerade rastet ein
      }
      einrasten(z, l, s);
      var neuL = { x: l.x, y: l.y, s: l.s, r: l.r };
      if (gespeichert && typeof gespeichert.z === "number") neuL.z = gespeichert.z;
      q.setzen(aktiv, neuL);
    }
    function bewegen(ev) {
      if (!zug || ev.pointerId !== zug.id) return;
      if (!zug.bewegt && Math.hypot(ev.clientX - zug.sx, ev.clientY - zug.sy) < ZITTERN) return;
      var erst = !zug.bewegt; zug.bewegt = true;
      var p = punkt(ev);
      if (zug.art === "linie") {
        var lz = zug.treffer.linie;
        if (erst) { linieWaehlen(lz); geaendert(); }
        if (lz.grenze) grenzeSetzen(lz, p.y - zug.p.y);
        else o.linienSetzen(lz.collage.kennung, V.linieVerschieben(lz, p.x - zug.p.x, p.y - zug.p.y, zug.treffer.ende), lz);
      } else if (zug.art === "sticker") {
        o.sticker.schieben(zug.st, Math.max(0, Math.min(zf.width, p.x + zug.dx)), Math.max(0, Math.min(zf.height, p.y + zug.dy)));
      } else if (zug.art === "aus") {
        var b = bildVon(aktiv, zug.feld); if (!b) return;
        o.ausschnittSetzen(aktiv, V.ausschnittVerschieben(zug.feld, b, o.ausschnitt(aktiv), p.x - zug.x, p.y - zug.y));
        zug.x = p.x; zug.y = p.y;
      } else if (zug.art === "tausch") {
        var z = fotoBei(p), n = z && z.nr !== aktiv ? z.nr : null;
        if (n === ziel) return;
        ziel = n;
      } else if (zug.art === "schieben" || zug.art === "groesse" || zug.art === "dreh") {
        if (fest && zug.art === "schieben" && stapel.length) { stapel = []; halten = false; anzeigen(); }   // verschoben: was darunter lag, stimmt nicht mehr
        zug.frei = !!ev.altKey; zug.finger = ev.pointerType === "touch";   // ab 1.12.0: mit der Alt-Taste rastet nichts ein
        freiSetzen(zug, p);
      } else if (/^g-/.test(zug.art)) mehrBewegen(zug, p, ev);
      else return;
      neu();
    }
    // ab 1.3.1: Nach einem Fingertipp schickt der Browser noch ein mousedown hinterher; das nähme dem Feld, das text.waehlen()
    // gerade bereit zum Schreiben gemacht hat, den Fokus wieder weg (Thema Text ginge auf, die Tastatur nicht)
    function mausSchlucken() {
      var weg = function () { zf.removeEventListener("mousedown", halt, true); }, halt = function (e) { e.preventDefault(); weg(); };
      zf.addEventListener("mousedown", halt, true); setTimeout(weg, 800);
    }
    function loslassen(ev) {
      if (!zug || ev.pointerId !== zug.id) return;
      var z = zug, getauscht = false; zug = null;
      if (/^g-/.test(z.art)) { mehrLos(z, ev); return; }   // ab 1.13.0
      if (z.art === "linie") {
        if (z.bewegt) { geaendert(); return; }
        if (ev.type !== "pointerup") return;
        var textDa = z.treffer.nurLinie && fest && o.text && o.text.bei && o.text.bei(z.p) != null;
        if (z.treffer.tipp && !textDa) { linieWaehlen(z.treffer.linie); geaendert(); neu(); return; }
        unten(z.ev, true); loslassen(ev);   // kurzer Tipp neben der Linie: gilt dem Foto (oder Text) darunter, genau wie ohne Linien
        return;
      }
      if (z.art === "tausch" && ziel != null && ev.type === "pointerup") { tauschenJetzt(aktiv, ziel); getauscht = true; }
      var warZiel = ziel != null; ziel = null;
      if (ev.type === "pointerup" && !z.bewegt) {
        // ab 1.3.0: Text angetippt – nur wenn kein Sticker, Zettel oder Karte darüber liegt; der Text gilt auch über einem schon gewählten Foto
        // ab 1.3.1 auch auf dem Rahmen eines Fotos (Titel im Sofortbild)
        var oben = stapel[stapelNr], tx = fest && o.text && o.text.bei && was !== "sticker" && (!oben || oben.sorte === "foto" || oben.art === "foto") && !halten ? o.text.bei(z.p) : null;
        if (tx != null && o.text.waehlen) {
          aktiv = null; geaendert(); neu(); mausSchlucken(); o.text.waehlen(tx);
          return;
        }
        if (z.art === "leer" && o.leer) o.leer(z.p);
        else if ((z.art === "aus" || z.art === "tausch" || z.art === "schieben") && z.vorher === aktiv && aktiv != null && o.erneut && !stickerZiel()) o.erneut(aktiv);
      }
      if (getauscht || warZiel) neu();
      if (z.bewegt && (z.art === "schieben" || z.art === "groesse" || z.art === "dreh")) { geaendert(); if (o.magnet) neu(); }   // ab 1.12.0: Hilfslinien wieder weg
      else if (z.bewegt && z.art === "aus" && fest) anzeigen();   // ab 1.3.0: Ausschnitt verschoben, „Zurück“ wird aktiv
    }
    var untenEreignis = function (ev) { unten(ev); };
    zf.addEventListener("pointerdown", untenEreignis);
    zf.addEventListener("pointermove", bewegen);
    zf.addEventListener("pointerup", loslassen);
    zf.addEventListener("pointercancel", loslassen);
    if (zf.style) zf.style.touchAction = "none";

    function umriss(x, ecken) { x.beginPath(); ecken.forEach(function (q, k) { if (k) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); x.closePath(); }
    // ab 1.8.0: Griff in der Mitte jeder Linie; die gewählte Linie ist gelb und hat Punkte an beiden Enden
    function linienZeichnen(x) {
      var k = pro(), an = linieJetzt();
      x.save(); x.lineCap = "round";
      if (an) {
        [[7, "rgba(0,0,0,.55)"], [3.5, "rgba(255,200,40,1)"]].forEach(function (s) {
          x.beginPath(); x.moveTo(an.von[0], an.von[1]); x.lineTo(an.bis[0], an.bis[1]); x.lineWidth = s[0] * k; x.strokeStyle = s[1]; x.stroke();
        });
      }
      linien().forEach(function (l) {
        var m = auf(l, 0.5), w = Math.atan2(l.bis[1] - l.von[1], l.bis[0] - l.von[0]), u = Math.cos(w) * 9 * k, v = Math.sin(w) * 9 * k;
        [[10, "rgba(0,0,0,.65)"], [6.5, l === an ? "rgba(255,200,40,1)" : "#ffffff"]].forEach(function (s) {
          x.beginPath(); x.moveTo(m[0] - u, m[1] - v); x.lineTo(m[0] + u, m[1] + v); x.lineWidth = s[0] * k; x.strokeStyle = s[1]; x.stroke();
        });
      });
      if (an) enden(an).forEach(function (q) {
        x.beginPath(); x.arc(q[0], q[1], 8 * k, 0, 2 * Math.PI); x.fillStyle = "#ffffff"; x.fill(); x.lineWidth = 2 * k; x.strokeStyle = "rgba(0,0,0,.65)"; x.stroke();
      });
      x.restore();
    }
    // Rahmen ums gewählte Foto (gestrichelt, weiß) und ums Ziel beim Tauschen (durchgehend, gelb); beim Anordnen ums Teil mit Griffen
    function rahmen(x) {
      if (linienAn()) linienZeichnen(x);
      if (freiJetzt()) {
        var rg = mehrAn() ? gruppenRahmen() : null;
        if (rg) gruppenTeile().forEach(function (q) { x.save(); umriss(x, q.ecken); x.lineWidth = 2.5 * pro(); x.strokeStyle = "rgba(255,200,40,1)"; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 3 * pro(); x.stroke(); x.restore(); });
        if (zug && zug.art === "g-rahmen" && zug.bis) {
          x.save(); x.beginPath(); x.rect(zug.p.x, zug.p.y, zug.bis.x - zug.p.x, zug.bis.y - zug.p.y); x.fillStyle = "rgba(255,200,40,.18)"; x.fill();
          x.lineWidth = 1.5 * pro(); x.setLineDash([6 * pro(), 4 * pro()]); x.strokeStyle = "rgba(0,0,0,.7)"; x.stroke(); x.restore(); return;
        }
        var t = rg || (aktiv != null ? teilVon(aktiv) : null); if (!t) return;
        hilfslinienZeichnen(x, t);
        var g = griffe(t), k = pro();
        x.save(); umriss(x, t.ecken);
        x.lineWidth = 2.5 * k; x.setLineDash([9 * k, 6 * k]); x.strokeStyle = "rgba(255,255,255,.95)"; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 3 * k; x.stroke();
        x.setLineDash([]); x.lineWidth = 2 * k;
        x.beginPath(); x.moveTo(g.unten[0], g.unten[1]); x.lineTo(g.dreh[0], g.dreh[1]); x.stroke();
        [g.groesse, g.dreh].forEach(function (q, i) {
          x.beginPath(); x.arc(q[0], q[1], 9 * k, 0, 2 * Math.PI); x.fillStyle = i ? "#ffffff" : "rgba(255,200,40,1)"; x.fill();
          x.strokeStyle = "rgba(0,0,0,.65)"; x.stroke();
        });
        x.restore();
        return;
      }
      felder().forEach(function (f) {
        var nr = nrVon(f), istZiel = ziel != null && nr === ziel;
        if ((aktiv == null || nr !== aktiv) && !istZiel) return;
        x.save(); umriss(x, f.umriss || f.ecken);
        x.lineWidth = istZiel ? 12 : 6; x.setLineDash(istZiel ? [] : [22, 14]); x.strokeStyle = istZiel ? "rgba(255,200,40,.95)" : "rgba(255,255,255,.95)";
        x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 8; x.stroke(); x.restore();
      });
    }

    // Ebene: nach vorn bzw. hinten (z über bzw. unter allen anderen Teilen)
    function ebene(vorn) {
      if (gruppe.length) {   // ab 1.13.0: alle Markierten, ihre Reihenfolge untereinander bleibt
        var za = teile().map(function (t) { return t.lage && typeof t.lage.z === "number" ? t.lage.z : 0; }), l = gruppenTeile();
        l.forEach(function (t, i) { t.platz = i; }); l.sort(function (a, b) { return (a.lage.z || 0) - (b.lage.z || 0) || a.platz - b.platz; });
        var ab = vorn ? Math.max.apply(null, za) + 1 : Math.min.apply(null, za) - l.length;
        gruppeSetzen(l.map(function (t, i) { return Object.assign({}, t, { zNeu: true, lage: Object.assign({}, t.lage, { z: ab + i }) }); })); neu(); geaendert(); return;
      }
      if (aktiv == null) return;
      if (stickerZiel()) {
        if (o.sticker.ebene) { var n = o.sticker.ebene(aktiv, vorn); if (n !== undefined) aktiv = n; if (o.sticker.waehlen) o.sticker.waehlen(aktiv); }
        neu(); geaendert(); return;
      }
      var zs = teile().map(function (t) { return t.lage && typeof t.lage.z === "number" ? t.lage.z : 0; });
      if (!zs.length) return;
      var z = vorn ? Math.max.apply(null, zs) + 1 : Math.min.apply(null, zs) - 1;
      o.lageSetzen(aktiv, Object.assign({}, o.lage(aktiv) || {}, { z: z })); neu(); geaendert();
    }
    function entfernen() {
      if (aktiv == null || !stickerZiel() || !o.sticker.entfernen) return;
      var nr = aktiv; aktiv = null; o.sticker.entfernen(nr); if (o.sticker.waehlen) o.sticker.waehlen(null); neu(); geaendert();
    }
    function automatisch() {
      if (gruppe.length) { gruppeSetzen(gruppenTeile(), true); neu(); geaendert(); return; }   // ab 1.13.0: nur die Markierten
      teile().forEach(function (t) { var nr = teilNr(t); if (nr != null && t.frei) o.lageSetzen(nr, null); });
      neu(); geaendert();
    }

    // Leiste: Modus, Zoom, Zurücksetzen bzw. Ebene und „Wieder automatisch“, Hinweis
    var el = null;
    if (o.leiste && o.leiste.ownerDocument) {
      var dok = o.leiste.ownerDocument;
      var knopf = function (text, klasse, daten) {
        var k = dok.createElement("button"); k.type = "button"; k.className = klasse; k.textContent = text;
        Object.keys(daten || {}).forEach(function (n) { k.dataset[n] = daten[n]; }); return k;
      };
      el = {};
      el.leiste = dok.createElement("div"); el.leiste.className = "vs-leiste" + (fest ? " vs-fest" : ""); el.leiste.hidden = true;
      el.was = dok.createElement("div"); el.was.className = "vs-was"; el.was.setAttribute("role", "group"); el.was.hidden = !stickerNeu;
      [["fotos", texte.zielFotos], ["sticker", texte.zielSticker]].forEach(function (m) { el.was.appendChild(knopf(m[1], "ds-knopf ds-klein", { vsZiel: m[0] })); });
      el.modus = dok.createElement("div"); el.modus.className = "vs-modus"; el.modus.setAttribute("role", "group");
      var eigen = o.texte || {}, festFrei = eigen.festFrei || eigen.modusFrei || TEXTE.festFrei;   // ab 1.4.0, abwärtskompatibel
      (fest ? [["aus", texte.festAus], ["tausch", texte.modusTausch], ["frei", festFrei]] : [["frei", texte.modusFrei], ["aus", texte.modusAus], ["tausch", texte.modusTausch]]).forEach(function (m) {
        el.modus.appendChild(knopf(m[1], "ds-knopf ds-klein", { vsModus: m[0] }));
      });
      el.zoomFeld = dok.createElement("label"); el.zoomFeld.className = "vs-zoom";
      el.zoomFeld.appendChild(dok.createTextNode(texte.zoom + " "));
      el.zoom = dok.createElement("input"); el.zoom.type = "range"; el.zoom.min = "1"; el.zoom.max = "3"; el.zoom.step = "0.05"; el.zoom.value = "1";
      el.zoomFeld.appendChild(el.zoom);
      el.zurueck = knopf(texte.zurueck, "ds-knopf ds-zweit ds-klein", { vsZurueck: "" });
      el.ebene = dok.createElement("div"); el.ebene.className = "vs-ebene";
      el.vorn = knopf(texte.vorn, "ds-knopf ds-zweit ds-klein", { vsEbene: "vorn" });
      el.hinten = knopf(texte.hinten, "ds-knopf ds-zweit ds-klein", { vsEbene: "hinten" });
      el.ebene.appendChild(el.vorn); el.ebene.appendChild(el.hinten);
      el.auto = knopf(texte.automatisch, "ds-knopf ds-zweit ds-klein", { vsAutomatisch: "" });
      el.weg = knopf(texte.entfernen, "ds-knopf ds-zweit ds-klein vs-weg", { vsEntfernen: "" });
      if (fest) {
        // ab 1.3.0: zwei feste Zeilen; Zeile 1 wie Fotos bewegt werden, Zeile 2 was mit dem Gewählten geht
        var sym = function (k, z, t) { k.textContent = ""; var b = dok.createElement("b"); b.textContent = z; b.setAttribute("aria-hidden", "true"); k.appendChild(b); k.appendChild(dok.createTextNode(t)); k.className = "ds-knopf ds-zweit vs-i"; return k; };
        el.sym = sym;
        el.tat = dok.createElement("div"); el.tat.className = "vs-tat";
        el.zoomFeld = dok.createElement("label"); el.reglerName = dok.createElement("span"); el.reglerName.textContent = texte.zoom;
        el.zoomFeld.appendChild(el.reglerName); el.zoomFeld.appendChild(el.zoom); el.zoomFeld.className = "vs-zoom vs-regler";
        el.darunter = knopf("", "", { vsDarunter: "" });
        sym(el.zurueck, "↺", texte.festZurueck); sym(el.vorn, "▲", texte.festVorn); sym(el.hinten, "▼", texte.festHinten);
        sym(el.darunter, "⧉", texte.festDarunter); sym(el.weg, "✕", texte.festWeg); el.weg.className += " vs-weg";
        // ab 1.7.0 (nurArt): je Art ein Inhalt für Zeile 2; dazu ein eigener Regler „Größe“ für Sticker (der Zoom-Regler bleibt beim Foto)
        var teilFlaeche = function (klasse, art) { var d = dok.createElement("div"); d.className = klasse; if (art) d.dataset.vsArt = art; return d; };
        el.artAus = teilFlaeche("vs-art vs-art-aus", "aus"); el.artTausch = teilFlaeche("vs-art vs-art-tausch", "tausch"); el.artFrei = teilFlaeche("vs-art vs-art-frei", "frei");
        el.tauschText = dok.createElement("p"); el.tauschText.className = "vs-tausch-text"; el.artTausch.appendChild(el.tauschText);
        el.platz = teilFlaeche("vs-platz");
        el.gFeld = dok.createElement("label"); el.gFeld.className = "vs-zoom vs-regler vs-groesse vs-gross";
        var gName = dok.createElement("span"); gName.textContent = texte.groesse; el.gFeld.appendChild(gName);
        el.gZoom = dok.createElement("input"); el.gZoom.type = "range"; el.gZoom.min = "0.04"; el.gZoom.max = "0.8"; el.gZoom.step = "0.01"; el.gZoom.value = "0.2";
        el.gFeld.appendChild(el.gZoom);
        aufbauen();
        [el.modus, el.tat].forEach(function (k) { el.leiste.appendChild(k); });
        el.darunter.addEventListener("click", function (ev) {
          ev.stopPropagation(); if (stapel.length < 2) return;
          stapelNr = (stapelNr + 1) % stapel.length; stapelWaehlen(stapel[stapelNr]); halten = true; geaendert(); neu();
        });
      } else
      [el.was, el.modus, el.zoomFeld, el.zurueck, el.ebene, el.auto, el.weg].forEach(function (k) { el.leiste.appendChild(k); });
      // ab 1.9.0 (Karte #212, mit design ab 1.6.0): Zoom und Größe lassen sich nur am runden Knopf und nur seitwärts ziehen. Ohne „−“ und „+“,
      // denn hier zählt jeder Punkt Breite; genau stellen geht mit den Pfeiltasten.
      var DS = (dok.defaultView || {}).ImagicosmosDesign;
      if (DS && DS.regler) [[el.zoom, el.zoomFeld], [el.gZoom, el.gFeld]].forEach(function (r) { if (r[0]) DS.regler(r[0], { knoepfe: false, flaeche: r[1], rand: function () { return nurArt ? 24 : 8; } }); });
      if (mf && !fest) {   // ab 1.13.0: Knopf „Mehrere markieren“ und, sobald mehrere markiert sind, die Knöpfe zum Ordnen
        el.mehrKnopf = knopf(texte.mehrere, "ds-knopf ds-zweit ds-klein", { vsMehrere: "" }); el.leiste.insertBefore(el.mehrKnopf, el.ebene);
        el.mehr = dok.createElement("div"); el.mehr.className = "vs-mehr"; el.mehr.setAttribute("role", "group"); el.mehr.hidden = true;
        el.mehrZahl = dok.createElement("strong"); el.mehrZahl.setAttribute("aria-live", "polite"); el.mehr.appendChild(el.mehrZahl);
        el.mehrAuf = knopf(texte.aufheben, "ds-knopf ds-zweit ds-klein", { vsAufheben: "" }); el.mehr.appendChild(el.mehrAuf);
        if (mf.entfernen) { el.mehrWeg = knopf(texte.alleWeg, "ds-knopf ds-zweit ds-klein", { vsAlleWeg: "" }); el.mehr.appendChild(el.mehrWeg); }
        [[texte.gleichGross, [["gleich-x", texte.breite, "↔"], ["gleich-y", texte.hoehe, "↕"]]],
          [texte.buendig, [["links", texte.links, "⇤"], ["mitte", texte.mitte, "↔"], ["rechts", texte.rechts, "⇥"], ["oben", texte.oben, "⤒"], ["mitte-hoch", texte.mitteHoch, "↕"], ["unten", texte.unten, "⤓"]]],
          [texte.verteilen, [["verteilen-x", texte.nebeneinander, "⇹"], ["verteilen-y", texte.untereinander, "⇳"]]]].forEach(function (g) {
          var d = dok.createElement("div"), n = dok.createElement("span"); d.className = "vs-ordnen"; d.setAttribute("role", "group"); d.setAttribute("aria-label", g[0]); n.textContent = g[0]; n.setAttribute("aria-hidden", "true"); d.appendChild(n);
          g[1].forEach(function (a) { var k = knopf(a[2] + " " + a[1], "ds-knopf ds-zweit ds-klein", { vsOrdnen: a[0] }); k.setAttribute("aria-label", g[0] + " " + a[1] + (a[0] === "mitte-hoch" ? " (Höhe)" : "")); d.appendChild(k); });
          el.mehr.appendChild(d);
        });
        el.leiste.appendChild(el.mehr);
        el.mehrKnopf.addEventListener("click", function (ev) { ev.stopPropagation(); mehrereSetzen(!mehrModus); neu(); });
        el.mehr.addEventListener("click", function (ev) {
          var k = ev.target.closest("button"); if (!k) return;
          ev.stopPropagation();
          if (k.dataset.vsOrdnen) ordnen(k.dataset.vsOrdnen);
          else if (k === el.mehrAuf) { mehrModus = false; auswahlSetzen([]); geaendert(); neu(); (el.mehrKnopf.hidden ? el.modus.querySelector('[data-vs-modus="frei"]') : el.mehrKnopf).focus(); }
          else if (k === el.mehrWeg) { var l = gruppe.slice(); auswahlSetzen([]); mehrModus = false; mf.entfernen(l); geaendert(); neu(); }
        });
      }
      el.tipp = dok.createElement("p"); el.tipp.className = "vs-tipp";
      o.leiste.appendChild(el.leiste); o.leiste.appendChild(el.tipp);
      el.modus.addEventListener("click", function (ev) {
        var k = ev.target.closest("button"); if (!k || !k.dataset.vsModus) return;
        ev.stopPropagation(); modus = k.dataset.vsModus; gruppe = []; mehrModus = false;
        if (modus !== "frei" && aktiv != null && !felder().some(function (f) { return nrVon(f) === aktiv; })) aktiv = null;   // Zettel, Karte: nur beim Anordnen
        geaendert(); neu();
      });
      el.zoom.addEventListener("input", function () {
        if (aktiv == null) return;
        if (fest && stickerZiel()) {   // ab 1.3.0: beim Sticker heißt der Regler „Größe“
          var ts = teilVon(aktiv); if (!ts) return;
          o.sticker.setzen(aktiv, Object.assign({}, ts.lage, { s: +el.zoom.value })); neu(); return;
        }
        o.ausschnittSetzen(aktiv, Object.assign({ fx: 50, fy: 50 }, o.ausschnitt(aktiv), { zoom: +el.zoom.value })); neu();
        if (fest) anzeigen();   // „Zurück“ wird aktiv
      });
      if (el.gZoom) el.gZoom.addEventListener("input", function () {   // ab 1.7.0 (nurArt): Regler „Größe“ des Stickers
        if (aktiv == null || !stickerZiel()) return;
        var ts = teilVon(aktiv); if (!ts) return;
        o.sticker.setzen(aktiv, Object.assign({}, ts.lage, { s: +el.gZoom.value })); neu();
      });
      el.zurueck.addEventListener("click", function (ev) {
        ev.stopPropagation(); if (aktiv == null) return;
        if (fest && wirksam() === "frei" && !stickerZiel()) { o.lageSetzen(aktiv, null); geaendert(); neu(); return; }   // ab 1.3.0: Teil wieder automatisch
        o.ausschnittSetzen(aktiv, null); anzeigen(); neu();
      });
      el.vorn.addEventListener("click", function (ev) { ev.stopPropagation(); ebene(true); });
      el.hinten.addEventListener("click", function (ev) { ev.stopPropagation(); ebene(false); });
      el.auto.addEventListener("click", function (ev) { ev.stopPropagation(); automatisch(); });
      el.weg.addEventListener("click", function (ev) { ev.stopPropagation(); entfernen(); });
      el.was.addEventListener("click", function (ev) {
        var k = ev.target.closest("button"); if (!k) return;
        ev.stopPropagation(); zielSetzen(k.dataset.vsZiel);
      });
    }
    function zielSetzen(z) {
      if (!stickerNeu || (z !== "fotos" && z !== "sticker") || z === was) return;
      was = z; aktiv = null; gruppe = []; if (o.sticker.waehlen) o.sticker.waehlen(null); geaendert(); neu();
    }
    // ab 1.7.0: die feste Leiste für die Art aufbauen – nurArt: Zeile 2 mit drei übereinanderliegenden Inhalten, sonst wie bis 1.6.2.
    // Die Knöpfe bleiben dieselben Elemente (nur umgehängt), ihre Ereignisse gelten weiter.
    function aufbauen() {
      if (gebaut === nurArt) return;
      gebaut = nurArt;
      var fokus = el.leiste.ownerDocument.activeElement, rein = function (ziel, l) { l.forEach(function (k) { ziel.appendChild(k); }); };
      if (nurArt) {
        el.sym(el.auto, "↺", texte.festAlle);
        // ab 1.7.0: beim Zoomen darf „Zurück“ bei wenig Platz nur das Symbol zeigen (CSS); das Wort steht dafür in einem eigenen span
        if (!el.zurueckWort) {
          el.zurueckWort = el.leiste.ownerDocument.createElement("span"); el.zurueckWort.className = "vs-wort"; el.zurueckWort.textContent = texte.festZurueck;
          el.sym(el.zurueck, "↺", ""); el.zurueck.appendChild(el.zurueckWort);
        }
        el.zurueck.setAttribute("aria-label", texte.festZurueck); el.zurueck.setAttribute("title", texte.festZurueck);
        rein(el.artAus, [el.zoomFeld, el.zurueck]);
        rein(el.platz, [el.auto, el.gFeld]);
        rein(el.artFrei, [el.vorn, el.hinten, el.darunter, el.weg, el.platz]);
        rein(el.tat, [el.artAus, el.artTausch, el.artFrei]);
      } else {
        el.auto.textContent = "↺ " + texte.festAlle; el.auto.className = "ds-knopf ds-zweit ds-klein"; el.auto.inert = false; el.auto.removeAttribute("aria-hidden");
        el.zurueck.removeAttribute("aria-label"); el.zurueck.removeAttribute("title");
        el.modus.appendChild(el.auto);
        rein(el.tat, [el.zoomFeld, el.zurueck, el.vorn, el.hinten, el.darunter, el.weg]);
        [el.artAus, el.artTausch, el.artFrei].forEach(function (k) { if (k.remove) k.remove(); });
      }
      if (fokus && fokus.focus && el.leiste.contains && el.leiste.contains(fokus) && el.leiste.ownerDocument.activeElement !== fokus) fokus.focus();
    }
    // ab 1.7.0: unsichtbar, hält aber seinen Platz (nicht hidden: Apps mit [hidden] { display: none !important } würden springen)
    function stillSetzen(e, an) {
      e.className = e.className.replace(/\s*\bvs-still\b/g, "") + (an ? " vs-still" : "");
      e.inert = an;
      if (an) e.setAttribute("aria-hidden", "true"); else e.removeAttribute("aria-hidden");
    }
    // ab 1.3.0: feste Leiste – nichts kommt oder geht, nur aktiv oder grau
    function anzeigenFest() {
      var st = stickerZiel(), sel = aktiv != null, an = ausschnittAn(), da = freiDa(), m = wirksam(), frei = !st && m === "frei";
      var t = sel && (st || frei) ? teilVon(aktiv) : null, lage = !st && sel && frei ? o.lage(aktiv) : null;
      var fotoZahl = felder().filter(function (f) { return nrVon(f) != null; }).length;
      el.tipp.dataset.vsLeer = sel ? "" : "1";
      // ab 1.5.0 (Karte #175, B6): mit nurBeiAuswahl verborgen, solange nichts gewählt ist. Steht der Fokus gerade in der Leiste
      // (z. B. nach „✕ Weg“), wandert er auf die Zeichenfläche bzw. den Hinweis, damit er nicht in einer verborgenen Leiste hängt.
      // ab 1.6.0 (Karte #180) mit ohneAuswahl "hinweis": bleibt stehen, ist aber nicht antippbar (inert), darüber der Hinweis
      var gr = grenzeZeigen(), weg = ohne === "weg" && !sel && !gr, ruht = (ohne === "hinweis" || !!gr) && !sel, fokus = dok.activeElement;
      if (sel) { laut = false; if (betontUhr) { clearTimeout(betontUhr); betontUhr = 0; } }   // mit Auswahl ist der Hinweis erledigt
      if ((weg || ruht) && fokus && el.leiste.contains && el.leiste.contains(fokus) && fokus !== el.auswahl && !(gr && el.grenze.contains(fokus))) {
        var hin = zf.tabIndex >= 0 && zf.focus ? zf : ruht ? hinweisBauen() : el.tipp;
        if (hin === el.tipp) el.tipp.setAttribute("tabindex", "-1");
        if (hin.focus) hin.focus();
      }
      aufbauen();
      el.leiste.hidden = weg;
      el.modus.inert = el.tat.inert = ruht;
      el.leiste.className = "vs-leiste vs-fest" + (nurArt ? " vs-nur-art" : "") + (ohne === "hinweis" ? " vs-mit-hinweis" : "") + (ruht ? " vs-ruht" : "") + (gr ? " vs-hat-grenze" : "");
      el.tipp.hidden = ohne === "hinweis";        // der Hinweis steht über der Leiste, keine eigene Zeile darunter
      if (ohne === "hinweis" || el.auswahl) {
        // ab 1.6.2 (Karte #180): mit Auswahl nicht mehr per hidden ausblenden, sondern nur unsichtbar (Klasse vs-still, aria-hidden, inert).
        // Apps wie Imagiclique haben [hidden] { display: none !important } – dann fiel der Hinweis aus dem Raster und die Leiste sprang.
        // hidden nur noch, wenn die Art nicht "hinweis" ist (dann soll er wirklich weg sein).
        var hw = hinweisBauen(), still = ohne === "hinweis" && (!ruht || !!gr);
        hw.hidden = ohne !== "hinweis";
        hw.inert = still;
        if (still) hw.setAttribute("aria-hidden", "true"); else hw.removeAttribute("aria-hidden");
        hinweisText();
        hw.className = "vs-auswahl" + (laut ? " vs-laut" : "") + (betontUhr && !laut ? " vs-betont" : "") + (still ? " vs-still" : "");
      }
      var artJetzt = st ? "frei" : m;   // ab 1.7.0 (nurArt): ein Sticker gehört zu „Ordnen“
      Array.prototype.forEach.call(el.modus.querySelectorAll("[data-vs-modus]"), function (k) {
        var art = k.dataset.vsModus, g = nurArt ? art === artJetzt : !st && art === m;
        k.hidden = false;
        k.disabled = nurArt && st && art === "frei" ? false : st || (art === "frei" ? !da : art === "aus" ? !an : fotoZahl < 2);
        k.className = "ds-knopf ds-klein" + (g ? "" : " ds-zweit"); k.setAttribute("aria-pressed", g ? "true" : "false");
      });
      el.auto.hidden = false; el.auto.disabled = !frei || !teile().some(function (x) { return x.frei; });
      var zoomAn = !st && sel && an && m === "aus";
      el.reglerName.textContent = st ? texte.groesse : texte.zoom;
      if (st && t) { el.zoom.min = "0.04"; el.zoom.max = "0.8"; el.zoom.step = "0.01"; el.zoom.value = String(t.lage.s); }
      else { el.zoom.min = "1"; el.zoom.max = "3"; el.zoom.step = "0.05"; var a = zoomAn ? o.ausschnitt(aktiv) : null; el.zoom.value = String((a && a.zoom) || 1); }
      if (nurArt) {   // ab 1.7.0: der Zoom-Regler gehört nur dem Foto, beim Sticker gibt es den Regler „Größe“ in „Ordnen“
        el.zoom.min = "1"; el.zoom.max = "3"; el.zoom.step = "0.05"; var az = zoomAn ? o.ausschnitt(aktiv) : null; el.zoom.value = String((az && az.zoom) || 1);
        el.reglerName.textContent = texte.zoom;
        if (st && t) el.gZoom.value = String(t.lage.s);
        el.gZoom.disabled = !(st && t); el.gFeld.className = "vs-zoom vs-regler vs-groesse vs-gross" + (el.gZoom.disabled ? " vs-aus" : "");
      }
      el.zoom.disabled = !(zoomAn || (!nurArt && st && t)); el.zoomFeld.className = "vs-zoom vs-regler" + (nurArt ? " vs-gross" : "") + (el.zoom.disabled ? " vs-aus" : "");
      var eigen = zoomAn && (o.ausschnittEigen ? o.ausschnittEigen(aktiv) : !!o.ausschnitt(aktiv));   // ab 1.3.0: nur wenn schon verschoben oder gezoomt
      el.zurueck.disabled = !eigen && !(frei && lage);
      el.vorn.disabled = el.hinten.disabled = !t;
      el.darunter.disabled = stapel.length < 2 || !sel;
      el.weg.disabled = !(st && sel);
      [el.zoomFeld, el.zurueck, el.vorn, el.hinten, el.darunter, el.weg].forEach(function (k) { k.hidden = false; });
      if (nurArt) {
        // ab 1.7.0 (Karte #181): nur der Inhalt der gewählten Art ist zu sehen; die anderen bleiben unsichtbar im Raster (gleiche Höhe).
        // Steht der Fokus in einem Inhalt, der gerade verschwindet (z. B. nach „✕ Weg“), wandert er auf den gedrückten Knopf der Art.
        var vorFokus = dok.activeElement, wegFokus = false;
        [el.artAus, el.artTausch, el.artFrei].forEach(function (p) {
          var aus = p.dataset.vsArt !== artJetzt;
          if (aus && vorFokus && p.contains && p.contains(vorFokus)) wegFokus = true;
          stillSetzen(p, aus);
        });
        if (st && vorFokus === el.auto) wegFokus = true;
        stillSetzen(el.auto, st); stillSetzen(el.gFeld, !st);
        el.tauschText.textContent = sel ? texte.festTauschZweit : texte.festTauschErst;
        if (wegFokus && !ruht && !weg) {
          var gedrueckt = el.modus.querySelector && el.modus.querySelector('[aria-pressed="true"]');
          if (gedrueckt && gedrueckt.focus) gedrueckt.focus();
        }
      }
      el.tipp.textContent = !sel && linieJetzt() ? texte.linie : !sel ? (st && !(o.sticker.teile() || []).length ? texte.stickerLeer : texte.festKeins)
        : (st ? texte.festSticker : frei ? texte.frei : m === "tausch" ? texte.tausch : texte.aus);
    }
    // ab 1.8.0: Ist eine Linie gewählt, sagt der Hinweis, was mit ihr geht (nur setzen, wenn er sich ändert: Vorleser sagen ihn sonst neu an)
    var hinweisUhr = 0;
    // ab 1.11.0: Knöpfe zur gewählten Grenze; sie liegen über den anderen Knöpfen der Leiste
    function grenzeZeigen() {
      var g = grenzeJetzt(), d = el.leiste.ownerDocument;
      if (!g && !el.grenze) return null;
      if (!el.grenze) {
        el.grenze = d.createElement("div"); el.grenze.className = "vs-grenze"; el.grenze.setAttribute("role", "group");
        el.grenzeName = d.createElement("span");
        el.grenzeKnoepfe = [[-1, "−"], [1, "+"], [0, "↺ " + texte.grenzeAuto]].map(function (x) {
          var k = d.createElement("button"); k.type = "button"; k.className = "ds-knopf ds-zweit ds-klein"; k.textContent = x[1]; k.dataset.vsGrenze = String(x[0]);
          k.addEventListener("click", function (ev) { ev.stopPropagation(); grenzeTippen(x[0]); });
          return k;
        });
        [el.grenzeKnoepfe[0], el.grenzeName, el.grenzeKnoepfe[1], el.grenzeKnoepfe[2]].forEach(function (k) { el.grenze.appendChild(k); });
        el.leiste.appendChild(el.grenze);
      }
      el.grenze.hidden = !g;
      if (g) {
        var name = g.nr === "foto" ? texte.grenzeFoto : texte.grenzeTitel;
        el.grenzeName.textContent = name; el.grenze.setAttribute("aria-label", name);
        el.grenzeKnoepfe[0].setAttribute("aria-label", name + " " + texte.grenzeKleiner); el.grenzeKnoepfe[1].setAttribute("aria-label", name + " " + texte.grenzeGroesser);
        el.grenzeKnoepfe[2].disabled = !g.eigen;
      }
      return g;
    }
    function hinweisSoll() { return linieJetzt() ? texte.linie : texte.auswahlHinweis; }
    function hinweisText() { if (!hinweisUhr && el.auswahlText.textContent !== hinweisSoll()) el.auswahlText.textContent = hinweisSoll(); }
    // ab 1.6.0: Hinweis über der grauen Leiste (einmal gebaut, liegt in der Leiste; ab 1.6.1 im selben Raster wie die Knöpfe)
    function hinweisBauen() {
      if (el.auswahl) return el.auswahl;
      var d = el.leiste.ownerDocument;
      el.auswahl = d.createElement("div"); el.auswahl.className = "vs-auswahl"; el.auswahl.setAttribute("aria-live", "polite"); el.auswahl.setAttribute("tabindex", "-1");
      var pf = d.createElement("span"); pf.className = "vs-pfeil"; pf.setAttribute("aria-hidden", "true"); pf.textContent = "↑";
      el.auswahlText = d.createElement("span"); el.auswahlText.textContent = hinweisSoll();
      el.auswahl.appendChild(pf); el.auswahl.appendChild(el.auswahlText);
      el.leiste.appendChild(el.auswahl);
      el.auswahl.addEventListener("click", function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); hinweisZeigen(); });
      // ab 1.6.1: ein Tipp nimmt keinen Fokus (der Hinweis ist nicht bedienbar, kein Fokusrahmen; der Fokus bleibt, wo er war)
      el.auswahl.addEventListener("mousedown", function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); });
      return el.auswahl;
    }
    /** Tipp auf die graue Leiste: Hinweis kurz hervorheben und für Vorleser noch einmal ansagen (Text kurz leeren, dann wieder setzen) */
    function hinweisZeigen() {
      if (!el || !el.auswahl) return;
      clearTimeout(betontUhr);
      betontUhr = setTimeout(function () { betontUhr = 0; anzeigen(); }, BETONT);
      if (betontUhr && betontUhr.unref) betontUhr.unref();
      el.auswahlText.textContent = ""; clearTimeout(hinweisUhr);
      hinweisUhr = setTimeout(function () { hinweisUhr = 0; if (el && el.auswahlText) hinweisText(); }, 60);
      if (hinweisUhr && hinweisUhr.unref) hinweisUhr.unref();
      anzeigen();
    }
    function anzeigen() {
      if (!el) return;
      if (fest) { anzeigenFest(); return; }
      Array.prototype.forEach.call(el.was.querySelectorAll("button"), function (k) {
        var g = k.dataset.vsZiel === was; k.className = "ds-knopf ds-klein" + (g ? "" : " ds-zweit"); k.setAttribute("aria-pressed", g ? "true" : "false");
      });
      el.tipp.dataset.vsLeer = aktiv == null ? "1" : "";
      if (stickerZiel()) {
        el.leiste.hidden = false; el.modus.hidden = el.zoomFeld.hidden = el.zurueck.hidden = el.auto.hidden = true;
        el.ebene.hidden = el.weg.hidden = aktiv == null;
        el.tipp.textContent = aktiv != null ? texte.frei : (o.sticker.teile() || []).length ? texte.keinsSticker : texte.stickerLeer;
        return;
      }
      el.weg.hidden = true;
      var gz = grenzeZeigen();
      var an = ausschnittAn(), m = wirksam(), da = freiDa(), frei = m === "frei";
      var irgendFrei = teile().some(function (t) { return t.frei; });
      el.leiste.hidden = aktiv == null && !(frei && irgendFrei) && !stickerNeu && !gz && !mehrAn();
      el.modus.hidden = !an && !da;
      Array.prototype.forEach.call(el.modus.querySelectorAll("button"), function (k) {
        var art = k.dataset.vsModus;
        k.hidden = art === "frei" ? !da : art === "aus" ? !an : false;
        var gedrueckt = art === m;
        k.className = "ds-knopf ds-klein" + (gedrueckt ? "" : " ds-zweit"); k.setAttribute("aria-pressed", gedrueckt ? "true" : "false");
      });
      el.zoomFeld.hidden = el.zurueck.hidden = !an || frei || aktiv == null;
      if (aktiv != null && an && !frei) { var a = o.ausschnitt(aktiv); el.zoom.value = String((a && a.zoom) || 1); }
      el.ebene.hidden = !frei || !auswahl().length;
      el.auto.hidden = !frei || !irgendFrei;
      if (el.mehr) {
        var ga = mehrAn() ? gruppenTeile() : [], ba = ga.length ? bereiche() : null;
        el.mehrKnopf.hidden = !mehrAn() || !(finger || mehrModus); el.mehrKnopf.setAttribute("aria-pressed", mehrModus ? "true" : "false"); el.mehrKnopf.className = "ds-knopf ds-klein" + (mehrModus ? "" : " ds-zweit");
        el.mehr.hidden = ga.length < 2;
        if (ga.length > 1) {
          var za = texte.mehrereZahl.replace("{n}", ga.length); if (el.mehrZahl.textContent !== za) el.mehrZahl.textContent = za;
          Array.prototype.forEach.call(el.mehr.querySelectorAll("[data-vs-ordnen]"), function (k) { k.disabled = !geordnet(ga, k.dataset.vsOrdnen, ba); });
        }
      }
      el.tipp.textContent = mehrAn() && gruppe.length ? texte.mehrereFrei : mehrAn() && mehrModus ? texte.mehrereTipp : aktiv == null && linieJetzt() ? texte.linie : aktiv == null ? (frei ? texte.keinsFrei : an ? texte.keins : texte.keinsTausch) : frei ? texte.frei : m === "tausch" ? texte.tausch : texte.aus;
      if (mehrAn() && !fest && !finger && !gruppe.length && !mehrModus) el.tipp.textContent += " " + texte.mehrereMaus;
    }
    anzeigen();

    return {
      rahmen: rahmen, fangen: fangen, hilfslinien: function (an) { zieht = !!an; },
      aktiv: function () { return aktiv; },
      waehlen: function (nr) { linie = null; aktiv = nr == null ? null : nr; gruppe = []; if (nr == null) mehrModus = false; stapel = []; geaendert(); },
      // ab 1.13.0: gruppe() = alles Markierte (auch ein einzelnes Teil), markieren([…]), mehrere(true | false) wie der Knopf, ordnen(art)
      gruppe: function () { return auswahl().slice(); },
      markieren: function (l) { linie = null; auswahlSetzen(l || []); geaendert(); neu(); },
      mehrere: function (an) { if (an === true || an === false) mehrereSetzen(an); return mehrModus; },
      ordnen: ordnen,
      linie: function () { return linie ? { kennung: linie.kennung, nr: linie.nr } : null; },
      grenze: function () { var g = grenzeJetzt(); return g ? { nr: g.nr, eigen: g.eigen } : null; },   // ab 1.11.0: gewählte Grenze der Collage
      grenzeTippen: grenzeTippen,   // ab 1.11.0: -1 kleiner, 1 größer, 0 automatisch – für eigene Knöpfe der App
      tauschen: function (an) { modus = an ? "tausch" : "aus"; geaendert(); },
      modus: function (m) { if (m === "aus" || m === "tausch" || m === "frei") { modus = m; geaendert(); } return wirksam(); },
      ziel: function (z) { if (z) zielSetzen(z); return was; },
      zustand: function () { return { aktiv: aktiv, tauschen: wirksam() === "tausch", modus: wirksam(), was: was, ziel: ziel, linie: linie ? { kennung: linie.kennung, nr: linie.nr } : null, zieht: !!(zug && zug.bewegt), stapel: stapel.slice() }; },
      pruefen: function () {
        // „Anordnen“ ist die Vorgabe, sobald die Vorlage lose Teile hat; ohne sie zurück zu „Ausschnitt“
        var da = freiDa(), ok = true;
        if (da && !warFrei && !gemischt()) modus = "frei";
        else if (!da && warFrei && modus === "frei") modus = "aus";
        var wechsel = da !== warFrei; warFrei = da;
        if (gruppe.length) { var da2 = mehrAn() ? gruppe.filter(teilVon) : []; if (da2.length !== gruppe.length) { auswahlSetzen(da2); ok = false; } }   // ab 1.13.0
        if (stickerZiel()) { if (aktiv != null && !teilVon(aktiv)) { aktiv = null; ok = false; } }
        else if (aktiv != null && !felder().some(function (f) { return nrVon(f) === aktiv; }) && !(wirksam() === "frei" && teilVon(aktiv))) { aktiv = null; ok = false; }
        if (linie && (!linienAn() || !linieJetzt())) { linie = null; ok = false; }   // ab 1.8.0: andere Anordnung, anderes Bild oder „Tauschen“
        if (!ok || wechsel) geaendert();
        return ok;
      },
      anzeigen: anzeigen,
      ohneAuswahl: function (art) {   // ab 1.6.0: z. B. je nach Anordnung umschalten (Handy hochkant "hinweis", sonst "weg")
        if (ARTEN.indexOf(art) >= 0 && art !== ohne) { ohne = art; anzeigen(); }
        return ohne;
      },
      nurArt: function (an) {   // ab 1.7.0: z. B. je nach Anordnung umschalten
        if (fest && el && (an === true || an === false) && an !== nurArt) { nurArt = an; anzeigen(); }
        return nurArt;
      },
      loesen: function () {
        clearTimeout(betontUhr); betontUhr = 0; clearTimeout(hinweisUhr);
        zf.removeEventListener("pointerdown", untenEreignis); zf.removeEventListener("pointermove", bewegen);
        zf.removeEventListener("pointerup", loslassen); zf.removeEventListener("pointercancel", loslassen);
        if (el) { el.leiste.remove(); el.tipp.remove(); el = null; }
      }
    };
  }

  var api = { VERSION: VERSION, bedienen: bedienen, TEXTE: TEXTE, ZITTERN: ZITTERN, GRIFF: GRIFF, FINGER: FINGER, BETONT: BETONT, ohneAuswahlArt: ohneAuswahlArt, MAGNET: MAGNET, kasten: kasten, magnetFang: magnetFang, magnetLinien: magnetLinien, sammelkasten: sammelkasten, alleSchieben: alleSchieben, alleWandeln: alleWandeln, alleOrdnen: alleOrdnen, alleGleich: alleGleich };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  wurzel.ImagicosmosVorschau = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
