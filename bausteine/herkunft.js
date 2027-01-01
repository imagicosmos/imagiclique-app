// Baustein „herkunft“: Woher kommt ein Foto? Gemeinsame Regel für alle Apps (Karte #247). Nichts verlässt das Gerät.
// Dieselbe Regel in Python: Baustein „pc-herkunft“. Beide laufen gegen dieselben Fälle (herkunft/tests/faelle.json): immer beide ändern.
//
// Benutzen: const H = window.ImagicosmosHerkunft;   (unter Node: require)
//   H.erkennen({ name, ordner, handy, kamera }) → "kamera" | "whatsapp" | "screenshot" | "download" | "andere" | "" (unbekannt)
//       name:   Dateiname, auch mit Pfad davor
//       ordner: Ordner des Fotos. handy: true = der Ordner kommt vom Handy (RELATIVE_PATH, z. B. "DCIM/Camera/")
//       kamera: true, wenn die Bilddaten eine Kamera nennen (Hersteller oder Modell)
//   H.text("whatsapp") → "WhatsApp"; unbekannt oder fremd → "Unbekannt"
//   H.ARTEN → alle Arten in fester Reihenfolge, ohne „unbekannt“
// Reihenfolge: Dateiname, Ordner, Kameradaten. Was unklar ist, bleibt "": nicht raten.
(function (wurzel) {
  "use strict";
  var VERSION = "1.0.0";
  var TEXTE = { kamera: "Kamera", whatsapp: "WhatsApp", screenshot: "Screenshots", download: "Downloads", andere: "Andere Apps" };
  var ARTEN = Object.keys(TEXTE);
  var NAMEN = [
    ["whatsapp", /^(img|vid)-[0-9]{8}-wa[0-9]+/], ["whatsapp", /^whatsapp (image|video|bild) /],
    ["screenshot", /^(screenshot|screen_recording|bildschirmfoto|bildschirmaufnahme)([ _-]|\.|[0-9])/]
  ];
  var BILDSCHIRM = ["screenshot", "screenshots", "bildschirmfotos", "screen recordings", "screenrecordings", "bildschirmaufnahmen"];
  var DOWNLOAD = ["download", "downloads"];

  function teile(pfad) { return (pfad == null ? "" : String(pfad)).toLowerCase().split(/[\\/]+/).filter(Boolean); }

  function erkennen(a) {
    a = a || {};
    var name = teile(a.name).pop() || "", ordner = teile(a.ordner), i;
    for (i = 0; i < NAMEN.length; i++) if (NAMEN[i][1].test(name)) return NAMEN[i][0];
    var drin = function (liste) { return ordner.some(function (t) { return liste.indexOf(t) >= 0; }); };
    if (ordner.some(function (t) { return /^(com\.)?whatsapp([ .]|$)/.test(t); })) return "whatsapp";
    if (drin(BILDSCHIRM)) return "screenshot";
    if (a.handy === true && ordner.length) {
      if (drin(DOWNLOAD)) return "download";
      // DCIM/Camera, DCIM/100ANDRO, DCIM/100MEDIA, DCIM selbst; DCIM/Imagicoll u. Ä. legen andere Apps an
      if (ordner[0] === "dcim") return ordner.length === 1 || ordner[1] === "camera" || /^[1-9][0-9]{2}[a-z0-9_]{5}$/.test(ordner[1]) ? "kamera" : "andere";
      return "andere";
    }
    if (a.kamera === true) return "kamera";   // am PC vor „Downloads“: Dort liegen oft Kamerafotos aus einer Cloud
    return drin(DOWNLOAD) ? "download" : "";
  }
  function text(art) { return ARTEN.indexOf(art) >= 0 ? TEXTE[art] : "Unbekannt"; }

  var api = { version: VERSION, ARTEN: ARTEN, erkennen: erkennen, text: text };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else wurzel.ImagicosmosHerkunft = api;
})(typeof window !== "undefined" ? window : this);
