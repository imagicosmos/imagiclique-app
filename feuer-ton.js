// Feuerwerk hören (Karte #239): Knalle, Knistern und Abschüsse zum Jahresfeuerwerk, genau auf dem Ablauf des Films (feuerAblauf im
// Baustein vorlagen). Die Töne sind Ausschnitte aus einer eigenen Aufnahme von Mario (29.12.2026 freigegeben), nur das leise Rauschen
// beim Aufsteigen ist berechnet. feuerwerk-ton.bin: je Ausschnitt links, dann rechts, 8 Bit µ-law, 48 kHz, Reihenfolge wie TEILE.
// Eingemischt wird in mixSound() (index.html): Video, Gesamtvorschau und „Ton anhören“ bekommen dadurch denselben Ton.
'use strict';
window.FeuerTon = (() => {
  const SR = 48000, ALT = { aus: 0, leise: 38, mittel: 70, laut: 100 };       // Wörter: Testfassung vor den Reglern (Karte #241)
  const TEILE = [['knall', 58560, 1.6], ['knall', 66240, 1.6], ['knall', 42240, 1.6], ['knall', 43200, 1.6], ['knall', 39360, 1.6], ['knall', 67200, 1.6], ['salve', 47040, 1.343], ['salve', 30720, 1.345], ['knister', 29760, 1.6], ['knister', 19200, 1.6], ['schuss', 12000, 1.6], ['schuss', 12480, 1.6], ['wind', 43200, 1.6], ['wind', 43200, 1.6], ['wind', 43200, 1.6]];   // [Art, Länge, Spitze]
  const Z = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };   // fester Zufall wie im Baustein: Knall und Bild auf derselben Seite
  // Regler 0 bis 100 (70 = wie die freigegebene Hörprobe) und die Stärke dazu; unten feiner, weil das Ohr dort genauer unterscheidet
  const stufe = v => typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : typeof v === 'string' && Object.prototype.hasOwnProperty.call(ALT, v) ? ALT[v] : 70;
  const staerke = v => 2.6 * Math.pow(stufe(v) / 100, 1.5);
  let laden = null;
  // liefert { knall: [[links, rechts]], … } oder null (Datei fehlt); beim nächsten Mal wird es noch einmal versucht
  function toene() {
    return laden || (laden = (async () => {
      const a = await fetch('feuerwerk-ton.bin'); if (!a.ok) throw new Error('Tondatei fehlt');
      const u = new Uint8Array(await a.arrayBuffer()), q = {}; let ab = 0;
      if (u.length !== TEILE.reduce((s, t) => s + 2 * t[1], 0)) throw new Error('Tondatei passt nicht');
      const tab = Float32Array.from({ length: 256 }, (_, i) => { const y = (i - 128) / 127; return Math.sign(y) * (Math.pow(256, Math.abs(y)) - 1) / 255; });
      for (const [art, n, spitze] of TEILE) {
        const b = [new Float32Array(n), new Float32Array(n)];
        for (const d of b) { for (let i = 0; i < n; i++) d[i] = tab[u[ab++]] * spitze; }
        (q[art] = q[art] || []).push(b);
      }
      q.fern = q.knall.map(k => k.map(x => { let p = 0, r = 0; return x.map(v => { p += (v - p) * .11; r += (p - r) * .11; return r; }); }));   // dumpf wie aus der Ferne: für den Auftakt und die Echos von den Häusern
      return q;
    })().catch(e => { laden = null; return null; }));
  }
  // Feuerwerke eines Videos: liste = [{ ab: Sekunde im Video, plan: feuerAblauf() }]. Muss vor dem ersten await gerufen werden (liest die Gruppe).
  function liste(plan) {
    const aus = []; let start = 0;
    for (const pt of plan.parts) {
      let t = start; start += pt.secs;
      for (let i = pt.from; i < pt.from + pt.count; i++) {
        const sl = plan.list[i], film = sl.tpl === 'feuerwerk' && sl.gross == null;
        if (film && !(pt.ab > 0)) aus.push({ ab: t, plan: feuerPlan(sl, plan.D) });   // weitere Teile desselben Films laufen lückenlos weiter
        t += folienZeit(sl, plan.D);
      }
    }
    return aus;
  }
  // Alle Töne eines Films in den fertigen Ton buf mischen; ab = Beginn im Video, laut(t) = Lautstärke zur Sekunde t des Videos. Selbst gemischt statt
  // mit einem Tonknoten je Knall: Knoten rechnet der Browser über die ganze Länge des Films (40 Fotos: 8 s statt unter 1 s).
  async function legen(buf, q, plan, ab, laut) {
    const aus = [buf.getChannelData(0), buf.getChannelData(1)], N = buf.length; let pause = performance.now();
    const leg = (b, t, staerke, seite = 0, tempo = 1, kurz = false) => {
      const a = Math.round((ab + t) * SR), n = Math.floor((b[0].length - 1) / tempo), B = 64;
      for (const c of [0, 1]) {
        const x = b[c], y = aus[c], g = staerke * Math.min(1, c ? 1 + seite : 1 - seite);
        for (let i = 0; i < n && a + i < N; i += B) {
          const v = a + i < 0 ? 0 : g * laut((a + i) / SR) * (kurz ? Math.exp(-Math.max(0, i * tempo / SR - .05) * 5.5) : 1);
          if (v) for (let k = i, e = Math.min(n, i + B, N - a); k < e; k++) { const p = k * tempo, o = p | 0; y[a + k] += (x[o] + (x[o + 1] - x[o]) * (p - o)) * v; }
        }
      }
    };
    const atmen = async () => { if (performance.now() - pause > 12) { await new Promise(r => setTimeout(r)); pause = performance.now(); } };   // Oberfläche nicht anhalten
    const bumm = (k, t, laut, s = 0, r = 1, kurz = false) => {
      leg(q.knall[k % 6], t, laut, s, r, kurz); if (kurz) return;
      leg(q.fern[k % 6], t + .31 + .05 * (k % 3), laut * .22, -s * .8, r * .9); leg(q.fern[(k + 2) % 6], t + .74, laut * .1, s, r * .85);
    };
    for (let j = 0; j < 3; j++) leg(q.fern[j], .15 + j * .55, .3, [-.6, .6, 0][j], .85);                       // Auftakt in der Ferne
    for (const [j, t] of plan.platzt.entries()) {
      const s = (Z(j, 85) - .5) * .9;
      leg(q.schuss[j % 2], t - .95, .38, s); leg(q.wind[j % 3], t - .9, .045, s); bumm(j, t, .95, s * .3, .95 - .1 * (j % 2));
      leg(q.knister[j % 2], t + .35, .16, -s * .5); leg(q.knister[(j + 1) % 2], t + plan.steht[j] + .05, .14, s * .5);   // Funken, dann verglitzert das Foto
      await atmen();
    }
    if (plan.mitte - plan.cd > 1) for (let j = 0; j < 3; j++) bumm([5, 1, 0][j], plan.cd + j * .9, 1, 0, .78);  // 3 – 2 – 1
    for (let j = 0; j < 27; j++) {                                                                             // Finale: 27 Raketen, alle 0,27 s
      const t = plan.mitte + j * .27, s = (110 + Z(j, 81) * 860) / 540 - 1, g = Z(j, 83);
      if (!j) { bumm(1, t, 1.1, 0, .72); bumm(5, t + .02, .6, .2, .8); }
      else if (j % 5 === 3) leg(q.salve[j % 2], t, .42, s * .7);
      else bumm(j, t, [1, .45, .7, .35][j % 4] * (.8 + .3 * g), s * .7, .8 + .3 * Z(j, 9), j < 24);
      if (j % 2) leg(q.knister[j % 4 === 1 ? 0 : 1], t + .3, .15, s * .8); if (j % 3 === 2) leg(q.schuss[j % 2], t + .1, .25, -s);
      await atmen();
    }
  }
  // Begrenzer mit Vorausschau: Knalle bleiben hart, nichts wird abgeschnitten (auch nicht zusammen mit Musik und Sprache)
  async function begrenzen(buf) {
    const [L, R] = [buf.getChannelData(0), buf.getChannelData(1)], N = L.length, B = 60, sp = new Float32Array(Math.ceil(N / B) + 8); let g = 1;
    for (let i = 0; i < N; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])), b = i / B | 0; if (v > sp[b]) sp[b] = v; }
    for (let b = 0, i = 0; i < N; b++) {
      const ziel = Math.min(1, .82 / (Math.max(sp[b], sp[b + 1], sp[b + 2], sp[b + 3], sp[b + 4]) || 1)), k = ziel < g ? .02 : .00012;
      for (const e = Math.min(N, i + B); i < e; i++) { g += (ziel - g) * k; L[i] = Math.max(-.93, Math.min(.93, L[i] * g)); R[i] = Math.max(-.93, Math.min(.93, R[i] * g)); }
      if (b % 20000 === 19999) await new Promise(r => setTimeout(r));                                          // lange Filme: Oberfläche nicht anhalten
    }
    return buf;
  }
  // Höhepunkt eines Musikstücks in Sekunden (Karte #241): wo es danach am deutlichsten lauter ist als davor, auf den Einsatz genau.
  // Nur ein Vorschlag, der Regler „Höhepunkt im Musikstück“ stellt ihn nach.
  function hoehepunkt(buf) {
    const d = buf.getChannelData(0), F = Math.round(buf.sampleRate / 10), n = Math.floor(d.length / F), e = new Float32Array(n + 1);   // e: aufsummierte Energie je Zehntelsekunde
    if (n < 20) return 0;
    for (let i = 0; i < n; i++) { let s = 0; for (let k = i * F, z = k + F; k < z; k += 4) s += d[k] * d[k]; e[i + 1] = e[i] + s / (F / 4); }
    const laut = (a, b) => Math.sqrt(Math.max(0, e[b] - e[a]) / (b - a)), W = Math.max(5, Math.min(80, n >> 2)); let i0 = W, best = -1;
    for (let i = W; i + W <= n; i++) { const v = laut(i, i + W) - laut(i - W, i); if (v > best) { best = v; i0 = i; } }
    let ort = i0; best = -1;
    for (let i = Math.max(5, i0 - 15); i <= Math.min(n - 5, i0 + 15); i++) { const v = laut(i, i + 5) - laut(i - 5, i); if (v > best) { best = v; ort = i; } }
    return ort / 10;
  }
  return { hoehepunkt, stufe, staerke, toene, liste, legen, begrenzen };
})();
