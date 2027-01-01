// Baustein „bildbearbeitung“ – Freistellen „Hintergrund weg“ (seit 1.8.0, Karte #245). Alles läuft auf dem Gerät, kein Foto verlässt es.
// Quelle: Repo imagicosmos/bausteine, bildbearbeitung/bild-freistellen.js. In den Apps eine Kopie: NICHT VON HAND ÄNDERN.
//
// Drei Teile:
//  1. Modell-Liste (LISTE): nur diese Modelle dürfen geladen werden, mit fester Fassung, Größe und Prüfsumme.
//  2. Rechnen: grobe Maske holen (zweimal: ganzes Foto, dann nah am Motiv), Kante am Foto nachschärfen, Hintergrund durchsichtig,
//     einfarbig oder unscharf einrechnen.
//  3. Browser-Anschluss (browserAnschluss) mit MediaPipe aus dem Baustein personenerkennung, für PC und Web-Apps.
//
// Wer die grobe Maske rechnet, bestimmt die App mit einem „Anschluss“ (freisteller). In der Android-App macht das die Hülle in Java:
//   { stand()                    → { moeglich, grund?, modelle: { person: { da, fassung, groesse, neuer? }, motiv: { … } } }
//     laden(id, fortschritt)     → Promise; fortschritt(0…1); Fehler mit art "abgebrochen" | "offline" | "kaputt" | "platz"
//     abbrechen()                bricht das Laden ab
//     person(bild)               → Maske (weiß = Person)
//     antippen(bild, x, y)       → Maske des Motivs an der Stelle x, y (Anteile 0…1 von bild)
//     loeschen(id)               → Promise (nur für die Einstellungen der App) }
//   Jeder Aufruf darf einen Wert oder ein Promise liefern. bild ist eine Zeichenfläche (höchstens MAX_BILD Pixel lange Seite), nicht
//   immer das ganze Foto. Maske: Graustufen-Bild (Blob, data:-Adresse, <img>, Zeichenfläche, ImageBitmap) oder
//   { breite, hoehe, daten } mit 0…255 (Uint8) oder 0…1 (Float32); die Größe darf anders sein als die von bild.
//
// Im Browser: window.ImagicosmosFreistellen (nach bild-bearbeitung.js laden). Unter Node (Tests): require(), dort die Rechenteile.
(function (wurzel) {
  "use strict";
  var VERSION = "1.11.1";
  var MAX_BILD = 1024;        // so groß (lange Seite) bekommt der Anschluss ein Bild
  var MAX_MASKE = 1024;       // so groß wird die grobe Maske des ganzen Fotos gehalten
  var MAX_FEIN = 2048;        // so groß wird die Kante höchstens nachgeschärft
  var FEIN = { rechnen: 640, radius: 6, eps: 0.0012, abstand: 0.18, trenntAb: 1.4, trenntGanz: 2.8, umkreis: 18, sprenkelAb: 0.02, sprenkelGanz: 0.06, nahe: 2, weiten: 10, tiefAb: 3 };   // Nachschärfen: Rechengröße, Umkreis, Glättung, ab wann die Farben zählen
  var NAH = { rand: 0.18, ab: 0.8, mindest: 0.001, gleich: 0.5 };  // zweiter Blick: Rand ums Motiv, nur wenn es weniger als ab der Fläche braucht

  // ---------- 1. Modell-Liste ----------
  // Nur vom Originalanbieter, feste Fassung. MagicTouch gibt es auch neuer (30,5 MB, interactive_segmentation.task). Die braucht
  // MediaPipe ab 1.0, und das meldet Nutzungsdaten an Google. Deshalb hier bewusst die Fassung, die mit 0.10.35 läuft.
  var LISTE = {
    stand: "2026-12-30",
    modelle: [
      { id: "person", name: "MediaPipe Selfie Multiclass 256", fassung: "1", groesse: 16371837,
        sha256: "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0",
        adresse: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite",
        lizenz: "Apache-Lizenz 2.0", anbieter: "Google", braucht: { bildbearbeitung: "1.8.0" } },
      { id: "motiv", name: "MediaPipe MagicTouch", fassung: "1", groesse: 6227884,
        sha256: "e24338a717c1b7ad8d159666677ef400babb7f33b8ad60c4d96db4ecf694cd25",
        adresse: "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite",
        lizenz: "Apache-Lizenz 2.0", anbieter: "Google", braucht: { bildbearbeitung: "1.8.0" } }
    ]
  };
  // "1.10.0" gegen "1.9.2": negativ, 0 oder positiv
  function fassungVergleich(a, b) {
    var x = String(a).split("."), y = String(b).split("."), i, d;
    for (i = 0; i < Math.max(x.length, y.length); i++) { d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0); if (d) return d; }
    return 0;
  }
  // Liste prüfen (z. B. eine neuere aus dem Internet) → saubere Liste nur mit brauchbaren Einträgen, oder null.
  // fassungen: { imagicoll: "0.1.350" } = Fassung der App; ein Modell, das etwas Neueres oder Unbekanntes braucht, fällt weg.
  function listePruefen(liste, fassungen) {
    if (!liste || !Array.isArray(liste.modelle)) return null;
    var habe = { bildbearbeitung: VERSION }, k, ids = {};
    for (k in fassungen || {}) habe[k] = fassungen[k];
    var gut = liste.modelle.filter(function (m) {
      if (!m || (m.id !== "person" && m.id !== "motiv") || ids[m.id]) return false;
      if (typeof m.fassung !== "string" || !/^[\w.-]{1,40}$/.test(m.fassung) || !(m.groesse > 0) || m.groesse > 2e8) return false;
      if (!/^[0-9a-f]{64}$/.test(m.sha256 || "") || !/^https:\/\/[^\s@]+$/.test(m.adresse || "")) return false;
      for (var b in m.braucht || {}) if (!Object.prototype.hasOwnProperty.call(habe, b) || fassungVergleich(habe[b], m.braucht[b]) < 0) return false;
      ids[m.id] = true;
      return true;
    });
    return gut.length ? { stand: String(liste.stand || ""), modelle: gut } : null;
  }
  // „16 MB“, „6,2 MB“
  function groesseText(bytes) {
    var mb = bytes / 1e6;
    return (mb >= 10 ? String(Math.round(mb)) : mb.toFixed(1).replace(".", ",").replace(",0", "")) + " MB";
  }

  // ---------- 2. Rechnen ----------
  function grenze(v, a, b) { return v < a ? a : v > b ? b : v; }
  // Box-Mittel mit gleitender Summe, Rand: nur vorhandene Pixel zählen
  function mittel(a, b, h, r) {
    var z = new Float32Array(a.length), t = new Float32Array(a.length), x, y, s, n, i;
    for (y = 0; y < h; y++) {
      s = 0; n = 0; i = y * b;
      for (x = 0; x <= Math.min(r, b - 1); x++) { s += a[i + x]; n++; }
      for (x = 0; x < b; x++) {
        t[i + x] = s / n;
        if (x + r + 1 < b) { s += a[i + x + r + 1]; n++; }
        if (x - r >= 0) { s -= a[i + x - r]; n--; }
      }
    }
    var su = new Float64Array(b); n = 0;
    for (y = 0; y <= Math.min(r, h - 1); y++) { for (x = 0; x < b; x++) su[x] += t[y * b + x]; n++; }
    for (y = 0; y < h; y++) {
      for (x = 0; x < b; x++) z[y * b + x] = su[x] / n;
      if (y + r + 1 < h) { for (x = 0; x < b; x++) su[x] += t[(y + r + 1) * b + x]; n++; }
      if (y - r >= 0) { for (x = 0; x < b; x++) su[x] -= t[(y - r) * b + x]; n--; }
    }
    return z;
  }
  // bilinear in der Größe ändern (ein Kanal)
  function groesse(a, b, h, nb, nh) {
    if (b === nb && h === nh) return a;
    var z = new Float32Array(nb * nh), x, y;
    for (y = 0; y < nh; y++) {
      var gy = grenze((y + 0.5) * h / nh - 0.5, 0, h - 1), y0 = gy | 0, y1 = Math.min(h - 1, y0 + 1), fy = gy - y0;
      for (x = 0; x < nb; x++) {
        var gx = grenze((x + 0.5) * b / nb - 0.5, 0, b - 1), x0 = gx | 0, x1 = Math.min(b - 1, x0 + 1), fx = gx - x0;
        z[y * nb + x] = (a[y0 * b + x0] * (1 - fx) + a[y0 * b + x1] * fx) * (1 - fy) + (a[y1 * b + x0] * (1 - fx) + a[y1 * b + x1] * fx) * fy;
      }
    }
    return z;
  }
  // Gesprenkelter Grund (Waldboden, Laub, Muster): Hat der sichere Hintergrund ringsum viele Stellen in der Farbe des Motivs, sagt die
  // Farbe eines einzelnen Pixels nichts. Sonst blieben diese Stellen als Krümel um das Motiv stehen. Verkleinert trennt an Ort und Stelle;
  // bunt: 0…1, wie gesprenkelt es ist.
  function sprenkel(F, P, mP, b, h, trennt, bunt) {
    var n = b * h, R = FEIN.umkreis, i, k, nahe = mittel(P, b, h, FEIN.nahe), wM = new Float32Array(n), wG = new Float32Array(n);
    for (i = 0; i < n; i++) { wM[i] = P[i] > 0.95 ? 1 : 0; wG[i] = nahe[i] < 0.02 ? 1 : 0; }
    function summe(w, f) { var z = new Float32Array(n); for (var j = 0; j < n; j++) z[j] = w[j] * f[j]; return mittel(z, b, h, R); }
    var sM = mittel(wM, b, h, R), sG = mittel(wG, b, h, R), fM = F.map(function (f) { return summe(wM, f); }), fG = F.map(function (f) { return summe(wG, f); }), wie = new Float32Array(n);
    for (i = 0; i < n; i++) {
      if (!wG[i] || sM[i] < 1e-3) continue;
      var oben = 0, unten = 0;
      for (k = 0; k < 3; k++) { var g = fG[k][i] / sG[i], d = fM[k][i] / sM[i] - g; oben += (F[k][i] - g) * d; unten += d * d; }
      if (unten > 0.01 && oben > 0.5 * unten) wie[i] = 1;                      // näher an der Farbe des Motivs als an der des Hintergrunds
    }
    wie = mittel(wie, b, h, R);
    for (i = 0; i < n; i++) { var a = sG[i] > 1e-3 ? grenze((wie[i] / sG[i] - FEIN.sprenkelAb) / (FEIN.sprenkelGanz - FEIN.sprenkelAb), 0, 1) : 0; bunt[i] = a * a * (3 - 2 * a); }
    bunt.set(groesstes(bunt, b, h, FEIN.weiten));              // auch dort, wo kaum sicherer Grund ist (Spalt zwischen den Beinen)
    for (i = 0; i < n; i++) trennt[i] *= 1 - bunt[i];
  }
  // größter Wert im Umkreis r (Quadrat)
  function groesstes(a, b, h, r) {
    var q = new Float32Array(b * h), z = new Float32Array(b * h), x, y, k, v;
    for (y = 0; y < h; y++) for (x = 0; x < b; x++) { v = 0; for (k = Math.max(0, x - r); k <= Math.min(b - 1, x + r); k++) if (a[y * b + k] > v) v = a[y * b + k]; q[y * b + x] = v; }
    for (y = 0; y < h; y++) for (x = 0; x < b; x++) { v = 0; for (k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) if (q[k * b + x] > v) v = q[k * b + x]; z[y * b + x] = v; }
    return z;
  }
  // Abstand jedes Pixels zum nächsten mit ziel(i) = wahr (Schritte 1 und √2, zwei Durchläufe)
  function abstaende(b, h, ziel) {
    var d = new Float32Array(b * h), i, x, y, W = Math.SQRT2;
    for (i = 0; i < d.length; i++) d[i] = ziel(i) ? 0 : 1e6;
    for (y = 0; y < h; y++) for (x = 0; x < b; x++) { i = y * b + x; var v = d[i]; if (!v) continue; if (x) v = Math.min(v, d[i - 1] + 1); if (y) { v = Math.min(v, d[i - b] + 1); if (x) v = Math.min(v, d[i - b - 1] + W); if (x < b - 1) v = Math.min(v, d[i - b + 1] + W); } d[i] = v; }
    for (y = h - 1; y >= 0; y--) for (x = b - 1; x >= 0; x--) { i = y * b + x; v = d[i]; if (!v) continue; if (x < b - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + b] + 1); if (x < b - 1) v = Math.min(v, d[i + b + 1] + W); if (x) v = Math.min(v, d[i + b - 1] + W); } d[i] = v; }
    return d;
  }
  // Krümel weg: Was nach dem Abtragen des Rands kein größeres Stück mehr ist, verschwindet. Nur wo bunt (b × h) es sagt, damit Haare,
  // Finger und Riemen vor ruhigem Grund bleiben. Ändert m (gb × gh) an Ort und Stelle.
  function kruemelWeg(m, gb, gh, bunt, b, h) {
    var ist = false, i, s = Math.max(gb, gh) / 2048, ab = Math.max(1, 3 * s);
    for (i = 0; i < bunt.length && !ist; i++) ist = bunt[i] > 0.01;
    if (!ist) return m;
    var innen = abstaende(gb, gh, function (j) { return m[j] <= 0.5; }), kern = new Float32Array(gb * gh);
    for (i = 0; i < kern.length; i++) kern[i] = innen[i] > ab ? 1 : 0;
    aufraeumen(kern, gb, gh, null);                            // kleine Stücke verwerfen
    var weit = abstaende(gb, gh, function (j) { return kern[j] > 0.5; }), u = groesse(bunt, b, h, gb, gh);
    for (i = 0; i < m.length; i++) if (m[i] && u[i] > 0 && weit[i] > ab) { var k = grenze((ab + Math.max(1.5, 4 * s) - weit[i]) / Math.max(1, 3 * s), 0, 1); m[i] *= 1 - u[i] * (1 - k * k * (3 - 2 * k)); }
    return m;
  }
  // Kante nachschärfen: „guided filter“ mit den Farben des Fotos (He, Sun, Tang 2010). Die grobe Maske rastet an den Farbkanten ein.
  // Nur wo die Farben Motiv und Hintergrund auch trennen: Dunkle Hose vor dunklem Grund würde sonst den Falten und dem Pflaster
  // folgen und Fäden ziehen (Karte #245). Dort gilt der glatte Umriss der groben Maske.
  // maske: Float32 0…1, b × h; klein: RGBA des Fotos in b × h; gross: RGBA in gb × gh. → Float32 0…1 in gb × gh
  function kanteSchaerfen(maske, klein, b, h, gross, gb, gh, o) {
    o = o || {};
    // zwei Durchgänge: Der erste rückt eine Maske zurecht, die ein paar Pixel daneben liegt, der zweite macht sie scharf
    var trennt = o.trennt || new Float32Array(b * h), bunt = o.bunt || new Float32Array(b * h), erster = !o.trennt;
    var grob = o.grob || maske;
    if (erster) {
      // Unsichere Stellen tief im Motiv (z. B. Schuhe, Maske nur 0,6) gehören ganz dazu, sonst werden sie halb durchsichtig
      var innen = abstaende(b, h, function (j) { return grob[j] <= 0.5; });
      maske = grob = Float32Array.from(grob, function (v, j) { return Math.max(v, grenze((innen[j] - FEIN.tiefAb) / 2.5, 0, 1)); });
    }
    if (erster) maske = kanteSchaerfen(maske, klein, b, h, klein, b, h, { radius: o.radius, eps: o.eps, trennt: trennt, bunt: bunt, grob: grob, messen: true });
    var r = o.radius || FEIN.radius, eps = o.eps || FEIN.eps, n = b * h, i, k, m, F = [], P = maske;
    for (k = 0; k < 3; k++) { F[k] = new Float32Array(n); for (i = 0; i < n; i++) F[k][i] = klein[i * 4 + k] / 255; }
    function mal(p, q) { var z = new Float32Array(n); for (var j = 0; j < n; j++) z[j] = p[j] * q[j]; return z; }
    var mF = F.map(function (f) { return mittel(f, b, h, r); }), mP = mittel(P, b, h, r);
    var cP = F.map(function (f, j) { var z = mittel(mal(f, P), b, h, r); for (var q = 0; q < n; q++) z[q] -= mF[j][q] * mP[q]; return z; });
    var paare = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]];
    var S = paare.map(function (p) { var z = mittel(mal(F[p[0]], F[p[1]]), b, h, r); for (var q = 0; q < n; q++) z[q] -= mF[p[0]][q] * mF[p[1]][q]; return z; });
    var A = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], B = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var rr = S[0][i] + eps, rg = S[1][i], rb = S[2][i], gg = S[3][i] + eps, gbl = S[4][i], bb = S[5][i] + eps;
      var i00 = gg * bb - gbl * gbl, i01 = rb * gbl - rg * bb, i02 = rg * gbl - rb * gg, det = rr * i00 + rg * i01 + rb * i02;
      var i11 = rr * bb - rb * rb, i12 = rb * rg - rr * gbl, i22 = rr * gg - rg * rg, c0 = cP[0][i], c1 = cP[1][i], c2 = cP[2][i];
      A[0][i] = (i00 * c0 + i01 * c1 + i02 * c2) / det; A[1][i] = (i01 * c0 + i11 * c1 + i12 * c2) / det; A[2][i] = (i02 * c0 + i12 * c1 + i22 * c2) / det;
      B[i] = mP[i] - A[0][i] * mF[0][i] - A[1][i] * mF[1][i] - A[2][i] * mF[2][i];
    }
    if (o.messen) {   // Wie viel der Maske erklären die Farben im Umkreis? 0 = gar nichts, 1 = alles. Nach der Stärke der Kante gewichtet.
      var streu = mittel(mal(P, P), b, h, r), erklaert = new Float32Array(n), abstand = new Float32Array(n);
      for (i = 0; i < n; i++) { streu[i] = Math.max(0, streu[i] - mP[i] * mP[i]); erklaert[i] = A[0][i] * cP[0][i] + A[1][i] * cP[1][i] + A[2][i] * cP[2][i]; abstand[i] = Math.sqrt(cP[0][i] * cP[0][i] + cP[1][i] * cP[1][i] + cP[2][i] * cP[2][i]); }
      streu = mittel(streu, b, h, r); erklaert = mittel(erklaert, b, h, r); abstand = mittel(abstand, b, h, r);
      for (i = 0; i < n; i++) { var st = streu[i] + 1e-4, ab = abstand[i] / st / FEIN.abstand, g = grenze((erklaert[i] / st * (1 + ab * ab) - FEIN.trenntAb) / (FEIN.trenntGanz - FEIN.trenntAb), 0, 1); trennt[i] = g * g * (3 - 2 * g); }
      sprenkel(F, P, mP, b, h, trennt, bunt);
    }
    A = A.map(function (a) { return mittel(a, b, h, r); }); B = mittel(B, b, h, r);
    // auf die große Fassung übertragen (Beiwerte weich verteilt, Farben in voller Schärfe). Weit weg von der Kante gilt die Maske selbst.
    var sicher = mittel(P, b, h, r), aus = new Float32Array(gb * gh), x, y;
    for (y = 0; y < gh; y++) {
      var gy = grenze((y + 0.5) * h / gh - 0.5, 0, h - 1), y0 = gy | 0, y1 = Math.min(h - 1, y0 + 1), fy = gy - y0;
      for (x = 0; x < gb; x++) {
        var gx = grenze((x + 0.5) * b / gb - 0.5, 0, b - 1), x0 = gx | 0, x1 = Math.min(b - 1, x0 + 1), fx = gx - x0;
        var p0 = y0 * b + x0, p1 = y0 * b + x1, p2 = y1 * b + x0, p3 = y1 * b + x1;
        var w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
        m = sicher[p0] * w0 + sicher[p1] * w1 + sicher[p2] * w2 + sicher[p3] * w3;
        i = y * gb + x;
        if (m < 0.02) { aus[i] = 0; continue; }
        if (m > 0.98) { aus[i] = 1; continue; }
        var q = i * 4, v = (B[p0] * w0 + B[p1] * w1 + B[p2] * w2 + B[p3] * w3);
        for (k = 0; k < 3; k++) { var a = A[k]; v += (a[p0] * w0 + a[p1] * w1 + a[p2] * w2 + a[p3] * w3) * gross[q + k] / 255; }
        v = grenze((v - 0.12) / 0.76, 0, 1);                    // Schleier weg, klare Flächen
        v = v * v * (3 - 2 * v);
        var tr = trennt[p0] * w0 + trennt[p1] * w1 + trennt[p2] * w2 + trennt[p3] * w3;
        if (tr < 1) { var gl = grenze((P[p0] * w0 + P[p1] * w1 + P[p2] * w2 + P[p3] * w3 - 0.25) / 0.5, 0, 1); gl = gl * gl * (3 - 2 * gl);
          // gesprenkelter Grund: was am Rand klar die Farbe des Grunds hat, gehört nicht zum Motiv (nur wenige Pixel tief)
          var u = bunt[p0] * w0 + bunt[p1] * w1 + bunt[p2] * w2 + bunt[p3] * w3;
          if (u > 0 && v < gl) gl -= (gl - v) * u * grenze((0.8 - m) / 0.15, 0, 1);
          v = v * tr + gl * (1 - tr); }
        // gesprenkelter Grund: weiter draußen als der Umriss des Modells ist nichts vom Motiv (überall angewandt kostet das Haare)
        var us = bunt[p0] * w0 + bunt[p1] * w1 + bunt[p2] * w2 + bunt[p3] * w3;
        if (us > 0) { var de = grenze((grob[p0] * w0 + grob[p1] * w1 + grob[p2] * w2 + grob[p3] * w3 - 0.1) / 0.35, 0, 1); v = Math.min(v, 1 - us * (1 - de * de * (3 - 2 * de))); }
        aus[i] = v;
      }
    }
    return erster ? kruemelWeg(aus, gb, gh, bunt, b, h) : aus;
  }
  // Kasten um alles über 0,5 → { x, y, b, h } als Anteile und anteil (Fläche des Motivs), oder null
  function kasten(m, b, h) {
    var x0 = b, y0 = h, x1 = -1, y1 = -1, n = 0, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < b; x++) if (m[y * b + x] > 0.5) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return n ? { x: x0 / b, y: y0 / h, b: (x1 + 1 - x0) / b, h: (y1 + 1 - y0) / h, anteil: n / (b * h) } : null;
  }
  // Ausschnitt für den zweiten Blick (Anteile), etwas Rand ums Motiv; null = lohnt nicht, das Motiv füllt das Foto
  function nahAusschnitt(k, breite, hoehe) {
    if (!k) return null;
    var rand = NAH.rand * Math.max(k.b * breite, k.h * hoehe), rx = Math.max(rand, 16) / breite, ry = Math.max(rand, 16) / hoehe;
    var x0 = Math.max(0, k.x - rx), y0 = Math.max(0, k.y - ry), x1 = Math.min(1, k.x + k.b + rx), y1 = Math.min(1, k.y + k.h + ry);
    return (x1 - x0) * (y1 - y0) >= NAH.ab ? null : { x: x0, y: y0, b: x1 - x0, h: y1 - y0 };
  }
  // Aufräumen: Schleier strecken und Reste neben dem Motiv entfernen. punkt { x, y } (Anteile): nur das zusammenhängende Stück dort,
  // sonst alle Stücke ab 4 % des größten (mehrere Personen). Ändert m an Ort und Stelle.
  function aufraeumen(m, b, h, punkt) {
    var n = b * h, i, nr = new Int32Array(n), stapel = new Int32Array(n), flaeche = [0], beste = 0;
    for (i = 0; i < n; i++) m[i] = grenze((m[i] - 0.12) / 0.76, 0, 1);
    for (var s = 0; s < n; s++) {
      if (nr[s] || m[s] <= 0.15) continue;
      var k = flaeche.length, oben = 1, f = 0; stapel[0] = s; nr[s] = k;
      while (oben) {
        var p = stapel[--oben], x = p % b;
        if (m[p] > 0.5) f++;
        if (x > 0 && !nr[p - 1] && m[p - 1] > 0.15) { nr[p - 1] = k; stapel[oben++] = p - 1; }
        if (x < b - 1 && !nr[p + 1] && m[p + 1] > 0.15) { nr[p + 1] = k; stapel[oben++] = p + 1; }
        if (p >= b && !nr[p - b] && m[p - b] > 0.15) { nr[p - b] = k; stapel[oben++] = p - b; }
        if (p < n - b && !nr[p + b] && m[p + b] > 0.15) { nr[p + b] = k; stapel[oben++] = p + b; }
      }
      flaeche.push(f); if (f > flaeche[beste]) beste = k;
    }
    var hier = punkt ? nr[Math.min(h - 1, Math.floor(punkt.y * h)) * b + Math.min(b - 1, Math.floor(punkt.x * b))] || beste : 0;
    for (i = 0; i < n; i++) if (!nr[i] || (punkt ? nr[i] !== hier : flaeche[nr[i]] < 0.04 * flaeche[beste])) m[i] = 0;
    return m;
  }
  // Überdeckung zweier Masken gleicher Größe (0…1)
  function gleichheit(a, c) {
    var s = 0, v = 0, i;
    for (i = 0; i < a.length; i++) { var p = a[i] > 0.5, q = c[i] > 0.5; if (p && q) s++; if (p || q) v++; }
    return v ? s / v : 0;
  }
  // zwei Masken zusammen (das größere gilt)
  function vereinigen(a, c) { var z = new Float32Array(a.length); for (var i = 0; i < z.length; i++) z[i] = Math.max(a[i], c[i]); return z; }

  // Punkt im angezeigten, bearbeiteten Bild (Anteile 0…1) → Punkt im unbearbeiteten Foto (Anteile), Gegenstück zu backen()
  function punktZurueck(e, x, y, breite, hoehe) {
    var quer = e.rot % 180 !== 0, rw = quer ? hoehe : breite, rh = quer ? breite : hoehe, c = e.crop;
    var px = (c[0] + x * c[2]) * rw - rw / 2, py = (c[1] + y * c[3]) * rh - rh / 2, w, t;
    if (e.str) {
      w = Math.abs(e.str) * Math.PI / 180; var m = Math.cos(w) + Math.max(rw / rh, rh / rw) * Math.sin(w);
      w = -e.str * Math.PI / 180; t = (px * Math.cos(w) - py * Math.sin(w)) / m; py = (px * Math.sin(w) + py * Math.cos(w)) / m; px = t;
    }
    w = -e.rot * Math.PI / 180; t = px * Math.cos(w) - py * Math.sin(w); py = px * Math.sin(w) + py * Math.cos(w); px = e.flip ? -t : t;
    return { x: grenze(px / breite + 0.5, 0, 1), y: grenze(py / hoehe + 0.5, 0, 1) };
  }

  // Farbe „#rrggbb“ → [r, g, b]
  function farbeAus(t) { var m = /^#([0-9a-f]{6})$/i.exec(t || ""); var z = m ? parseInt(m[1], 16) : 0xffffff; return [z >> 16, z >> 8 & 255, z & 255]; }
  // Farben (RGBA klein, b × h) weich verteilt, jeder Pixel zählt mit gewicht → 3 Kanäle Float32. So läuft beim Unscharfmachen das
  // Motiv nicht in den Hintergrund aus, und am Rand des Motivs scheint der alte Hintergrund nicht durch.
  function weichGewichtet(rgba, gewicht, b, h, r) {
    var n = b * h, w = gewicht, k, i, l, aus = [], g = Float32Array.from(w);
    for (l = 0; l < 3; l++) g = mittel(g, b, h, r);
    var gross = Math.max(b, h) >> 1, g2 = mittel(mittel(w, b, h, gross), b, h, gross);
    for (k = 0; k < 3; k++) {
      var f = new Float32Array(n); for (i = 0; i < n; i++) f[i] = rgba[i * 4 + k] * w[i];
      var f2 = mittel(mittel(f, b, h, gross), b, h, gross);
      for (l = 0; l < 3; l++) f = mittel(f, b, h, r);
      for (i = 0; i < n; i++) f[i] = (f[i] + 0.002 * f2[i]) / Math.max(1e-6, g[i] + 0.002 * g2[i]);   // weit weg: der große Durchschnitt
      aus.push(f);
    }
    return aus;
  }
  // Hintergrund einrechnen, an Ort und Stelle. d: RGBA des Fotos (b × h), maske: Float32 b × h,
  // klein: { daten (RGBA), breite, hoehe } dasselbe Foto verkleinert. o = { art: "durchsichtig" | "farbe" | "unscharf", farbe, staerke }
  function einrechnen(d, b, h, maske, klein, o) {
    var kb = klein.breite, kh = klein.hoehe, km = groesse(maske, b, h, kb, kh), n = kb * kh, i, k, x, y;
    var innen = new Float32Array(n), aussen = new Float32Array(n), lang = Math.max(kb, kh);
    for (i = 0; i < n; i++) { innen[i] = km[i] > 0.95 ? 1 : 0; aussen[i] = km[i] < 0.05 ? 1 : 0; }
    var motiv = weichGewichtet(klein.daten, innen, kb, kh, Math.max(1, Math.round(lang / 160)));
    var hinter = o.art === "unscharf" ? weichGewichtet(klein.daten, aussen, kb, kh, Math.max(2, Math.round(lang * (o.staerke || 0.025)))) : null;
    var farbe = farbeAus(o.farbe), durch = o.art !== "farbe" && o.art !== "unscharf";
    for (y = 0; y < h; y++) {
      var gy = grenze((y + 0.5) * kh / h - 0.5, 0, kh - 1), y0 = gy | 0, y1 = Math.min(kh - 1, y0 + 1), fy = gy - y0;
      for (x = 0; x < b; x++) {
        i = y * b + x; var a = maske[i], q = i * 4;
        if (a >= 0.999) continue;
        if (a <= 0.001 && !hinter) { if (durch) { d[q] = d[q + 1] = d[q + 2] = d[q + 3] = 0; } else { d[q] = farbe[0]; d[q + 1] = farbe[1]; d[q + 2] = farbe[2]; } continue; }
        var gx = grenze((x + 0.5) * kb / b - 0.5, 0, kb - 1), x0 = gx | 0, x1 = Math.min(kb - 1, x0 + 1), fx = gx - x0;
        var p0 = y0 * kb + x0, p1 = y0 * kb + x1, p2 = y1 * kb + x0, p3 = y1 * kb + x1;
        var w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy, anteil = 1 - a;
        for (k = 0; k < 3; k++) {
          var c = d[q + k], M = motiv[k];
          c += (M[p0] * w0 + M[p1] * w1 + M[p2] * w2 + M[p3] * w3 - c) * anteil;           // alten Hintergrund aus der Kante nehmen
          if (!durch) { var H = hinter && hinter[k]; c = c * a + (H ? H[p0] * w0 + H[p1] * w1 + H[p2] * w2 + H[p3] * w3 : farbe[k]) * (1 - a); }
          d[q + k] = c;
        }
        if (durch) d[q + 3] = Math.round(a * 255);
      }
    }
    return d;
  }

  // ---------- Bilder (nur im Browser) ----------
  function BB() { return wurzel.ImagicosmosBildBearbeitung; }
  function leinwand(b, h) { var c = wurzel.document.createElement("canvas"); c.width = Math.max(1, Math.round(b)); c.height = Math.max(1, Math.round(h)); return c; }
  function daten(c) { return c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; }
  function ausschnitt(q, a, max) {
    var b = a.b * q.width, h = a.h * q.height, k = Math.min(1, max / Math.max(b, h)), c = leinwand(b * k, h * k), x = c.getContext("2d");
    x.imageSmoothingQuality = "high"; x.drawImage(q, a.x * q.width, a.y * q.height, b, h, 0, 0, c.width, c.height);
    return c;
  }
  // was der Anschluss liefert → { m: Float32 0…1, b, h }
  function maskeLesen(w) {
    if (!w) return Promise.reject(new Error("Freistellen: keine Maske bekommen"));
    if (w.daten && w.breite > 0 && w.hoehe > 0) {
      var n = w.breite * w.hoehe, z = new Float32Array(n), t = w.daten instanceof Float32Array ? 1 : 255;
      if (w.daten.length !== n) return Promise.reject(new Error("Freistellen: Maske hat die falsche Größe"));
      for (var i = 0; i < n; i++) z[i] = grenze(w.daten[i] / t, 0, 1);
      return Promise.resolve({ m: z, b: w.breite, h: w.hoehe });
    }
    var weg;
    if (typeof w === "string") {
      if (!/^data:image\//.test(w)) return Promise.reject(new Error("Freistellen: Maske nur als data:-Adresse"));   // nie etwas aus dem Netz holen
      weg = new Promise(function (ok, nein) { var im = new wurzel.Image(); im.onload = function () { ok(im); }; im.onerror = function () { nein(new Error("Freistellen: Maske nicht lesbar")); }; im.src = w; });
    } else weg = typeof Blob !== "undefined" && w instanceof Blob ? wurzel.createImageBitmap(w) : Promise.resolve(w);
    return weg.then(function (q) {
      var c = leinwand(q.naturalWidth || q.width, q.naturalHeight || q.height); c.getContext("2d").drawImage(q, 0, 0);
      var d = daten(c), z = new Float32Array(c.width * c.height); for (var i = 0; i < z.length; i++) z[i] = d[i * 4] / 255;
      return { m: z, b: c.width, h: c.height };
    });
  }
  // Grobe Maske des ganzen Fotos: erst ganz, dann nah am Motiv (dort ist sie feiner). src: unbearbeitetes Foto als Zeichenfläche.
  // punkt { x, y } (Anteile) = Motiv antippen, sonst Person. → { m, b, h } oder null (nichts gefunden)
  function maskeHolen(anschluss, src, punkt) {
    var k = Math.min(1, MAX_MASKE / Math.max(src.width, src.height)), b = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
    function fragen(a) {
      var bild = ausschnitt(src, a, MAX_BILD);
      return Promise.resolve(punkt ? anschluss.antippen(bild, grenze((punkt.x - a.x) / a.b, 0, 1), grenze((punkt.y - a.y) / a.h, 0, 1)) : anschluss.person(bild)).then(maskeLesen);
    }
    return fragen({ x: 0, y: 0, b: 1, h: 1 }).then(function (w) {
      var eins = aufraeumen(Float32Array.from(groesse(w.m, w.b, w.h, b, h)), b, h, punkt), k1 = kasten(eins, b, h);
      if (!k1 || k1.anteil < NAH.mindest * (punkt ? 0.1 : 1)) return null;
      var a = nahAusschnitt(k1, src.width, src.height);
      if (!a) return { m: eins, b: b, h: h };
      // auf ganze Pixel der Maske legen
      var x0 = Math.floor(a.x * b), y0 = Math.floor(a.y * h), ab = Math.min(b, Math.ceil((a.x + a.b) * b)) - x0, ah = Math.min(h, Math.ceil((a.y + a.h) * h)) - y0;
      return fragen({ x: x0 / b, y: y0 / h, b: ab / b, h: ah / h }).then(function (v) {
        var t = groesse(v.m, v.b, v.h, ab, ah), zwei = new Float32Array(b * h);
        for (var y = 0; y < ah; y++) for (var x = 0; x < ab; x++) zwei[(y0 + y) * b + x0 + x] = t[y * ab + x];
        aufraeumen(zwei, b, h, punkt);
        return { m: gleichheit(eins, zwei) >= NAH.gleich ? zwei : eins, b: b, h: h };   // widerspricht der zweite Blick, gilt der erste
      });
    });
  }
  // Maske am Foto nachschärfen → graue Zeichenfläche (so groß wie das Foto, höchstens MAX_FEIN)
  function maskeFein(maske, src, max) {
    var gross = BB().verkleinern(src, Math.min(max || MAX_FEIN, MAX_FEIN)), klein = BB().verkleinern(src, FEIN.rechnen);
    var m = kanteSchaerfen(groesse(maske.m, maske.b, maske.h, klein.width, klein.height), daten(klein), klein.width, klein.height, daten(gross), gross.width, gross.height);
    var c = leinwand(gross.width, gross.height), x = c.getContext("2d", { willReadFrequently: true }), im = x.createImageData(c.width, c.height);
    for (var i = 0; i < m.length; i++) { var v = Math.round(m[i] * 255); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0);
    return c;
  }
  // Foto + Einstellung + feine Maske (maskeFein) → fertige Zeichenfläche. Zuschnitt, Drehen und Farben sind eingerechnet.
  function backen(src, einstellung, fein, o, max) {
    var B = BB(), e = B.sauber(einstellung) || B.standard(), c = B.backen(src, e, max);
    if (c === src) c = B.verkleinern(src, max || 1e9);
    var mc = B.backen(fein, Object.assign(B.standard(), { rot: e.rot, flip: e.flip, crop: e.crop, str: e.str }), 0), voll = leinwand(c.width, c.height), vx = voll.getContext("2d", { willReadFrequently: true });
    vx.imageSmoothingQuality = "high"; vx.drawImage(mc, 0, 0, c.width, c.height);
    var md = daten(voll), m = new Float32Array(c.width * c.height); for (var i = 0; i < m.length; i++) m[i] = md[i * 4] / 255;
    var kl = B.verkleinern(c, 480), x = c.getContext("2d"), im = x.getImageData(0, 0, c.width, c.height);
    einrechnen(im.data, c.width, c.height, m, { daten: daten(kl), breite: kl.width, hoehe: kl.height }, o || {});
    x.putImageData(im, 0, 0);
    return c;
  }
  // Zeichenfläche → PNG-Blob (wie alsJpeg über toDataURL, weil toBlob in der Android-WebView Sekunden wartet)
  function alsPng(c) {
    if (c.toDataURL && Math.max(c.width, c.height) <= BB().SCHNELL_BIS) {
      try {
        var m = /^data:image\/png;base64,(.+)$/.exec(c.toDataURL("image/png"));
        if (m) { var t = atob(m[1]), z = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) z[i] = t.charCodeAt(i); return Promise.resolve(new Blob([z], { type: "image/png" })); }
      } catch (e) { /* dann der andere Weg */ }
    }
    return new Promise(function (ok, nein) { c.toBlob(function (b) { b ? ok(b) : nein(new Error("Das Bild konnte nicht gespeichert werden.")); }, "image/png"); });
  }
  // fertiges Bild zum Speichern → { blob, art, breite, hoehe }: durchsichtig als PNG, sonst JPEG. Ohne Aufnahmedaten.
  function fertig(src, einstellung, maske, o, w) {
    w = w || {};
    var c = backen(src, einstellung, maskeFein(maske, src), o, w.maxSeite || 0), png = !o || (o.art !== "farbe" && o.art !== "unscharf");
    return (png ? alsPng(c) : BB().alsJpeg(c, w.qualitaet)).then(function (b) { return { blob: b, art: png ? "image/png" : "image/jpeg", breite: c.width, hoehe: c.height }; });
  }

  // ---------- 3. Browser-Anschluss (MediaPipe aus personenerkennung) ----------
  function fehler(art, text) { return Object.assign(new Error(text), { art: art }); }
  function sha256(bytes) {
    var c = wurzel.crypto && wurzel.crypto.subtle;
    if (!c) return Promise.reject(fehler("kaputt", "Prüfsumme geht hier nicht (kein Web Crypto)."));
    return c.digest("SHA-256", bytes).then(function (h) { return Array.prototype.map.call(new Uint8Array(h), function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join(""); });
  }
  // Speicher im Browser (IndexedDB, bleibt nach dem Schließen; Aufräumen der Zwischenspeicher trifft ihn nicht)
  function dbSpeicher() {
    function tun(modus, f) {
      return new Promise(function (ok, nein) {
        var auf = wurzel.indexedDB.open("imagicosmos-freistellen", 1);
        auf.onupgradeneeded = function () { auf.result.createObjectStore("modelle"); };
        auf.onerror = function () { nein(auf.error); };
        auf.onsuccess = function () {
          var db = auf.result, t = db.transaction("modelle", modus), r = f(t.objectStore("modelle"));
          t.oncomplete = function () { db.close(); ok(r.result); };
          t.onabort = t.onerror = function () { db.close(); nein(t.error); };
        };
      });
    }
    return {
      lesen: function (k) { return tun("readonly", function (s) { return s.get(k); }); },
      schreiben: function (k, v) { return tun("readwrite", function (s) { return s.put(v, k); }); },
      loeschen: function (k) { return tun("readwrite", function (s) { return s.delete(k); }); }
    };
  }
  var ordnerHier = (function () { try { var s = wurzel.document && wurzel.document.currentScript; if (s && s.src) return s.src.replace(/[^/]*([?#].*)?$/, ""); } catch (e) { /* egal */ } return ""; })();
  // o = { ordner (mit mediapipe/ aus personenerkennung, Vorgabe: neben dieser Datei), liste (Vorgabe LISTE), holen, speicher, mediapipe (für Tests) }
  function browserAnschluss(o) {
    o = o || {};
    var ordner = o.ordner != null ? String(o.ordner).replace(/([^/])$/, "$1/") : ordnerHier;
    var holen = o.holen || (wurzel.fetch ? wurzel.fetch.bind(wurzel) : null), speicher = o.speicher || dbSpeicher();
    var liste = listePruefen(o.liste || LISTE, o.fassungen) || LISTE, laeuft = null, werke = {}, mp = null;
    function eintrag(id) { return liste.modelle.filter(function (m) { return m.id === id; })[0] || null; }
    function mediapipe() {
      if (!mp) { mp = o.mediapipe ? Promise.resolve(o.mediapipe) : import(ordner + "mediapipe/vision_bundle.js"); mp.catch(function () { mp = null; }); }
      return mp;
    }
    function geht() {
      return !!(wurzel.WebAssembly && wurzel.crypto && wurzel.crypto.subtle && holen && (o.speicher || wurzel.indexedDB));
    }
    function stand() {
      if (!geht()) return Promise.resolve({ moeglich: false, modelle: {} });
      return mediapipe().then(function () {
        return Promise.all(["person", "motiv"].map(function (id) { return speicher.lesen(id); })).then(function (l) {
          var s = { moeglich: true, modelle: {} };
          ["person", "motiv"].forEach(function (id, i) {
            var m = eintrag(id), g = l[i];
            if (!m && !g) return;
            s.modelle[id] = { da: !!g, fassung: g ? g.fassung : m.fassung, groesse: g ? g.groesse : m.groesse, name: (g || m).name, lizenz: (g || m).lizenz };
            if (g && m && g.sha256 !== m.sha256) s.modelle[id].neuer = { fassung: m.fassung, groesse: m.groesse };
          });
          return s;
        });
      }).catch(function () { return { moeglich: false, modelle: {} }; });
    }
    function werkAus(id, bytes) {
      return mediapipe().then(function (M) {
        var dateien = { wasmLoaderPath: ordner + "mediapipe/wasm/vision_wasm_internal.js", wasmBinaryPath: ordner + "mediapipe/wasm/vision_wasm_internal.wasm" };   // fester Ort, nie aus dem Internet
        // Als blob:-Adresse (bleibt im Browser): Mit modelAssetBuffer findet InteractiveSegmenter in 0.10.32 bis 0.10.35 das Modell nicht.
        var url = wurzel.URL.createObjectURL(new Blob([bytes])), ende = function () { wurzel.URL.revokeObjectURL(url); };
        return (id === "person" ? M.ImageSegmenter : M.InteractiveSegmenter).createFromOptions(dateien, { baseOptions: { modelAssetPath: url, delegate: "CPU" },
          runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false }).then(function (w) { ende(); return w; }, function (e) { ende(); throw e; });
      });
    }
    function pruefen(bytes, g) { return bytes.length !== g.groesse ? Promise.reject(fehler("kaputt", "Größe stimmt nicht")) : sha256(bytes).then(function (h) { if (h !== g.sha256) throw fehler("kaputt", "Prüfsumme stimmt nicht"); return bytes; }); }
    function werk(id) {
      if (werke[id]) return werke[id];
      var w = speicher.lesen(id).then(function (g) {
        if (!g) throw fehler("fehlt", "Modell ist noch nicht geladen");
        return pruefen(g.bytes, g).then(function () { return werkAus(id, g.bytes); });
      });
      werke[id] = w; w.catch(function () { if (werke[id] === w) delete werke[id]; });
      return w;
    }
    function weg(id) { var w = werke[id]; delete werke[id]; if (w) w.then(function (x) { x.close(); }).catch(function () { /* egal */ }); }
    function laden(id, fortschritt) {
      var m = eintrag(id);
      if (!m) return Promise.reject(fehler("fehlt", "Dieses Modell steht nicht in der Liste"));
      if (laeuft) return Promise.reject(fehler("belegt", "Es wird schon etwas geladen"));
      var ab = laeuft = new AbortController(), neu = null;
      function abgebrochen() { if (ab.signal.aborted) throw fehler("abgebrochen", "Laden abgebrochen"); }
      return Promise.resolve().then(function () {
        return holen(m.adresse, { signal: ab.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
      }).then(function (r) {
        if (!r || !r.ok) throw fehler("offline", "Laden hat nicht geklappt");
        if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { return new Uint8Array(b); });
        var leser = r.body.getReader(), alles = new Uint8Array(m.groesse), da = 0;
        return (function weiter() {
          return leser.read().then(function (t) {
            if (t.done) return alles.subarray(0, da);
            if (da + t.value.length > m.groesse) { leser.cancel(); throw fehler("kaputt", "Datei ist zu groß"); }
            alles.set(t.value, da); da += t.value.length;
            if (fortschritt) fortschritt(da / m.groesse);
            return weiter();
          });
        })();
      }).then(function (bytes) { abgebrochen(); return pruefen(bytes, m); }).then(function (bytes) {
        return werkAus(id, bytes).then(function (w) {        // erst ausprobieren, dann das alte ersetzen
          neu = w; abgebrochen();
          return speicher.schreiben(id, { fassung: m.fassung, groesse: m.groesse, sha256: m.sha256, name: m.name, lizenz: m.lizenz, bytes: bytes })
            .catch(function () { throw fehler("platz", "Speichern hat nicht geklappt"); });
        });
      }).then(function () { weg(id); werke[id] = Promise.resolve(neu); laeuft = null; }, function (e) {
        laeuft = null; if (neu) { try { neu.close(); } catch (x) { /* egal */ } }
        throw ab.signal.aborted ? fehler("abgebrochen", "Laden abgebrochen") : e.art ? e : fehler("offline", e.message);
      });
    }
    function rechnen(id, bild, punkt) {
      return werk(id).then(function (w) {
        return new Promise(function (ok) { wurzel.setTimeout(ok, 0); }).then(function () {
          var r = punkt ? w.segment(bild, { keypoint: { x: punkt.x, y: punkt.y } }) : w.segment(bild), alle = r.confidenceMasks;
          // Person: erste Maske ist der Hintergrund, die Person ist alles andere. Motiv: die letzte Maske ist das Motiv.
          var k = alle[id === "person" ? 0 : alle.length - 1], d = Float32Array.from(k.getAsFloat32Array()), aus = { breite: k.width, hoehe: k.height, daten: d };
          if (id === "person") for (var i = 0; i < d.length; i++) d[i] = 1 - d[i];
          r.close();
          return aus;
        });
      });
    }
    return {
      stand: stand, laden: laden, abbrechen: function () { if (laeuft) laeuft.abort(); },
      loeschen: function (id) { weg(id); return speicher.loeschen(id).then(function () { /* fertig */ }); },
      person: function (bild) { return rechnen("person", bild); },
      antippen: function (bild, x, y) { return rechnen("motiv", bild, { x: x, y: y }); },
      schliessen: function () { weg("person"); weg("motiv"); }
    };
  }

  var api = {
    VERSION: VERSION, LISTE: LISTE, MAX_BILD: MAX_BILD, MAX_FEIN: MAX_FEIN, listePruefen: listePruefen, fassungVergleich: fassungVergleich, groesseText: groesseText,
    groesse: groesse, kanteSchaerfen: kanteSchaerfen, kasten: kasten, aufraeumen: aufraeumen, nahAusschnitt: nahAusschnitt, gleichheit: gleichheit, vereinigen: vereinigen,
    punktZurueck: punktZurueck, einrechnen: einrechnen, maskeLesen: maskeLesen, maskeHolen: maskeHolen, maskeFein: maskeFein, backen: backen, fertig: fertig,
    browserAnschluss: browserAnschluss
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  wurzel.ImagicosmosFreistellen = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
