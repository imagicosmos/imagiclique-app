// Tonspur für die Gesamtvorschau des Status (Auge in der Kopfleiste, Karte #89).
// Setzt Tonstücke zu einer Spur zusammen: jedes Stück beginnt an seiner Stelle („ab Sekunde X dieser Ton“), wo sich
// Stücke überlappen, werden sie addiert, Lücken bleiben still. Ohne Bezug auf Daten der App, damit es später in einen
// gemeinsamen Baustein umziehen kann (Imagicruise soll den Status auch als Video übergeben, docs/technik/offene-punkte.md).
//   ImagicliqueStatusTon.zusammensetzen(stuecke, gesamt) → AudioBuffer oder null
//     stuecke: [{ ab: Sekunden, ton: AudioBuffer, dauer?: Sekunden (höchstens so lang) }], gesamt: Länge der Spur in Sekunden
'use strict';
(function (wurzel) {
  function zusammensetzen(stuecke, gesamt) {
    const da = (stuecke || []).filter(s => s && s.ton && s.ton.length && isFinite(s.ab) && s.ab < gesamt);
    if (!da.length || !(gesamt > 0)) return null;
    const rate = da[0].ton.sampleRate, kanaele = Math.max(...da.map(s => s.ton.numberOfChannels));
    const laenge = Math.ceil(gesamt * rate);
    const spur = new AudioBuffer({ length: laenge, numberOfChannels: kanaele, sampleRate: rate });
    for (const s of da) {
      const schritt = s.ton.sampleRate / rate;                    // andere Abtastrate: nächster Wert (kommt in der App nicht vor)
      const start = Math.max(0, Math.round(s.ab * rate)), vorlauf = s.ab < 0 ? Math.round(-s.ab * rate) : 0;
      let n = Math.min(laenge - start, Math.floor(s.ton.length / schritt) - vorlauf);
      if (s.dauer != null) n = Math.min(n, Math.round(s.dauer * rate));
      if (n <= 0) continue;
      for (let k = 0; k < kanaele; k++) {
        const aus = spur.getChannelData(k), ein = s.ton.getChannelData(Math.min(k, s.ton.numberOfChannels - 1));
        if (schritt === 1) for (let i = 0; i < n; i++) aus[start + i] += ein[vorlauf + i];
        else for (let i = 0; i < n; i++) aus[start + i] += ein[Math.min(ein.length - 1, Math.floor((vorlauf + i) * schritt))];
      }
    }
    return spur;
  }
  wurzel.ImagicliqueStatusTon = { zusammensetzen };
})(typeof window !== 'undefined' ? window : globalThis);
