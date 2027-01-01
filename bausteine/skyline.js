// Baustein „vorlagen“, Teil „Wunsch-Skyline“ (ab 2.14.0, Imagiclique Karte #236): eigene Skylines für das Jahresfeuerwerk.
// Zwei Wege: aus Worten mit einer KI (frage, lesen: die Antwort sind nur Daten im Format von feuerStadtDazu, nie Programmcode) und aus einem
// eigenen Foto (ausFoto: Himmel ausschneiden, Rest in Nachttöne umsetzen, ganz im Gerät, ohne KI). Beides wird ein Eintrag, der sich als JSON
// speichern lässt; dazu(eintrag) meldet ihn bei vorlagen.js an, weg(id) entfernt ihn. In den Apps eine Kopie: NICHT VON HAND ÄNDERN.
// Im Browser nach vorlagen.js laden: window.ImagicosmosSkyline. Die Datei läuft zugleich als Hintergrundrechner (Worker), damit die Bedienung
// nicht stockt; geht das nicht, rechnet sie auf der Seite. Ohne fremden Code. Vorbild: Entwurf „Wunsch-Skyline“, zweite Fassung (29.12.2026).
(function (wurzel) {
  'use strict';
  const dok = wurzel.document, PFAD = dok && dok.currentScript && dok.currentScript.src || '';
  const kl = (v, a, b) => Math.max(a, Math.min(b, v));

  // ================= Aus Worten: Frage an die KI und strenge Prüfung der Antwort =================
  const ART = ['stadt', 'land', 'wasser', 'schnee', 'haeuser'];
  // fertige Bauwerke aus vorlagen.js, die eine KI mitbenutzen darf (Bekanntes steht schon in den eingebauten Städten)
  const FERTIG = { tannen: 'fünf Tannen', haeuser: 'drei kleine Häuser', pinie: 'eine Pinie', dorfkirche: 'Dorfkirche mit Zwiebelturm', bruecke: 'Steinbrücke mit fünf Bögen, 460 breit', alpen: 'Bergkette über die ganze Breite', tuerme: 'vier Hochhäuser', kran: 'Hafenkran' };
  const FARBEN = { schwarz: null, dunkel: null, black: null, licht: '#ffcf73', gelb: '#ffcf73', yellow: '#ffcf73', weiss: '#dfe6ff', white: '#dfe6ff', rot: '#c8434f', red: '#c8434f', gold: '#e8b04a', gruen: '#2f7a5c', green: '#2f7a5c', blau: '#4a8fd0', blue: '#4a8fd0', orange: '#e0803c' };
  const FRAGE = `Du zeichnest eine Skyline bei Nacht als Schattenriss für ein Feuerwerk-Video. Antworte NUR mit JSON, ohne Erklärung.

Wunsch: „{WUNSCH}“

Aufbau (Beispiel):
{"name":"kurzer Name","art":"stadt","bauwerke":{"kirche":["M-40 0L-40 -220L0 -340L40 -220L40 0Z","#ffcf73 M-8 -150h16v34h-16Z","- M-14 0L-14 -40A14 14 0 0 1 14 -40L14 0Z","~4 M0 -335L0 -370"]},"teile":[["tannen",120,1],["kirche",420,1.2]]}

"bauwerke": Du zeichnest jedes Bauwerk einzeln, mit eigenem Nullpunkt: x = 0 ist seine Mitte, y = 0 der Boden, nach OBEN wird y NEGATIV. Jedes Bauwerk ist eine Liste von Einträgen, die nacheinander übereinander gemalt werden. Ein Eintrag ist ein SVG-Pfad (nur M L H V C Q A Z und die kleinen Buchstaben), davor mit Leerzeichen getrennt auf Wunsch:
- nichts: gefüllt in der dunklen Farbe der Stadt (fast alles)
- "#ffcf73": gefüllt mit warmem Licht, für Fenster und Uhren (mehrere Fenster in einem Pfad: "#ffcf73 M-30 -80h8v14h-8ZM22 -80h8v14h-8Z")
- eine andere Farbe wie "#c8434f", nur für kleine Besonderheiten, oder "#1f2763" für Dinge weit hinten
- "-": schneidet ein Loch, durch das man den Himmel sieht (Torbogen, offene Fenster)
- "~6": Linie mit Strichstärke 6 statt Fläche (Masten, Seile, Geländer), auch mit Farbe: "~6#e8b04a"

"teile": Was wo steht, von hinten nach vorn: [Bauwerk, x der Mitte von 0 (links) bis 1080 (rechts), Maßstab]. Ein Bauwerk darf mehrfach vorkommen. Fertig vorhanden und ohne eigene Zeichnung benutzbar: {FERTIG}.
"art": "stadt" (niedrige Häuser davor und dahinter), "land" (Hügel und Wiese), "wasser" (y = 0 ist die Wasserlinie, alles spiegelt sich) oder "schnee" (verschneit, es schneit).

Regeln:
- Das Wichtigste aus dem Wunsch wird groß (300 bis 560 hoch) und ist an seinen typischen Merkmalen sofort zu erkennen: Umriss, Dachform, Anzahl der Türme. Anderes ist 80 bis 250 hoch. Unterschiedliche Höhen, kleine Lücken, die ganze Breite nutzen.
- Alles steht auf dem Boden: Die Unterkante jedes Bauwerks liegt bei y = 0, nichts schwebt. Schiffe beginnen mit dem Rumpf genau dort. Bei "stadt" verdecken Häuser die untersten 60.
- 3 bis 8 eigene Bauwerke mit je 4 bis 25 Einträgen, höchstens 12 teile. Mindestens zwei Bauwerke haben beleuchtete Fenster.
- Keine Schrift. Menschen nur, wenn sie im Wunsch stehen.`;
  // alt: ein gespeicherter Eintrag, der geändert werden soll
  function frage(wunsch, alt) {
    const w = String(wunsch == null ? '' : wunsch).replace(/\s+/g, ' ').trim().slice(0, 400), f = Object.keys(FERTIG).map(k => `"${k}" (${FERTIG[k]})`).join(', ');
    const s = alt && !alt.bild && Array.isArray(alt.teile) ? alt : null;
    return FRAGE.replace('{FERTIG}', () => f).replace('{WUNSCH}', () => w) + (s ? `\n\nDas ist die bisherige Skyline. Ändere nur, was der Wunsch verlangt, und gib alles vollständig zurück:\n${JSON.stringify(fuerFrage(s))}` : '');
  }
  const ohneVor = (n, id) => n.startsWith(id + '-') ? n.slice(id.length + 1) : n;   // in den Daten heißen eigene Bauwerke „<id>-kirche“
  function fuerFrage(s) {
    const b = {}; for (const k of Object.keys(s.bauwerke || {})) b[ohneVor(k, s.id)] = s.bauwerke[k].map(z => z.trim());
    const r = { name: s.name, art: s.art || 'stadt', bauwerke: b, teile: s.teile.map(q => [ohneVor(q[0], s.id), q[1], q[2] == null ? 1 : q[2]]) }; if (s.hinten != null) r.hinten = s.hinten; return r;
  }

  // ---- SVG-Pfad lesen: liefert Schritte mit festen Koordinaten [Buchstabe, Zahlen …] aus M L C Q A Z oder null. Nur diese kommen in die Daten ----
  const BRAUCHT = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  function pfad(text) {
    const zeichen = String(text).match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g); if (!zeichen || !/^[Mm]$/.test(zeichen[0]) || /[^MLHVCSQTAZmlhvcsqtaz\d\s.,+\-eE]/.test(text)) return null;
    const r = []; let i = 0, b = '', x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, vor = '';
    // Schalter eines Bogens dürfen ohne Abstand stehen („0 01 14 -40“): eine Ziffer nehmen, den Rest zurücklegen
    const schalter = () => { const t = zeichen[i]; if (!/^[01]/.test(t || '')) return NaN; if (t.length === 1) i++; else zeichen[i] = t.slice(1); return +t[0]; };
    while (i < zeichen.length && r.length < 600) {
      if (/^[a-zA-Z]$/.test(zeichen[i])) b = zeichen[i++]; else if (/[Zz]/.test(b)) return null; else if (b === 'M') b = 'L'; else if (b === 'm') b = 'l';
      const g = b.toUpperCase(), n = BRAUCHT[g], rel = b !== g; if (n === undefined) return null;
      const a = []; for (let k = 0; k < n; k++) a.push(g === 'A' && (k === 3 || k === 4) ? schalter() : /^[-+.\d]/.test(zeichen[i] || '') ? +zeichen[i++] : NaN);
      if (!a.every(v => Number.isFinite(v) && Math.abs(v) < 1e5)) return null;
      const dx = rel ? x : 0, dy = rel ? y : 0;
      if (g === 'Z') { r.push(['Z']); x = sx; y = sy; vor = g; continue; }
      if (g === 'H') { x = a[0] + dx; r.push(['L', x, y]); } else if (g === 'V') { y = a[0] + dy; r.push(['L', x, y]); }
      else if (g === 'A') { x = a[5] + dx; y = a[6] + dy; r.push(['A', Math.abs(a[0]), Math.abs(a[1]), a[2], a[3], a[4], x, y]); }
      else {
        const p = a.map((v, k) => v + (k % 2 ? dy : dx)), e = p.slice(-2);
        if (g === 'S') p.unshift(...(/[CS]/.test(vor) ? [2 * x - px, 2 * y - py] : [x, y])); if (g === 'T') p.unshift(...(/[QT]/.test(vor) ? [2 * x - px, 2 * y - py] : [x, y]));
        if (p.length > 2) [px, py] = p.slice(-4, -2);
        r.push([g === 'S' ? 'C' : g === 'T' ? 'Q' : g, ...p]); [x, y] = e; if (g === 'M') { sx = x; sy = y; }
      }
      vor = g;
    }
    return r.length > 1 ? r : null;
  }
  // Umriss [links, oben, rechts, unten] aus Punkten auf dem Pfad
  function umriss(s) {
    let x = 0, y = 0, sx = 0, sy = 0; const u = [1e9, 1e9, -1e9, -1e9], p = (a, b) => { u[0] = Math.min(u[0], a); u[1] = Math.min(u[1], b); u[2] = Math.max(u[2], a); u[3] = Math.max(u[3], b); };
    for (const [b, ...a] of s) {
      if (b === 'Z') { x = sx; y = sy; continue; }
      const ex = a[a.length - 2], ey = a[a.length - 1];
      if (b === 'C' || b === 'Q') for (let k = 1; k < 12; k++) { const t = k / 12, m = 1 - t; b === 'C' ? p(m * m * m * x + 3 * m * m * t * a[0] + 3 * m * t * t * a[2] + t * t * t * ex, m * m * m * y + 3 * m * m * t * a[1] + 3 * m * t * t * a[3] + t * t * t * ey) : p(m * m * x + 2 * m * t * a[0] + t * t * ex, m * m * y + 2 * m * t * a[1] + t * t * ey); }
      if (b === 'A' && a[0] && a[1] && (ex !== x || ey !== y)) {      // Mittelpunkt des Bogens wie in der SVG-Beschreibung
        const w = a[2] * Math.PI / 180, c = Math.cos(w), d = Math.sin(w), hx = (x - ex) / 2, hy = (y - ey) / 2, x1 = c * hx + d * hy, y1 = -d * hx + c * hy, l = Math.max(1, Math.sqrt(x1 * x1 / (a[0] * a[0]) + y1 * y1 / (a[1] * a[1]))), rx = a[0] * l, ry = a[1] * l;
        const q = x1 * x1 * ry * ry + y1 * y1 * rx * rx, f = (a[3] === a[4] ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - q) / q)), cx = f * rx * y1 / ry, cy = -f * ry * x1 / rx, mx = c * cx - d * cy + (x + ex) / 2, my = d * cx + c * cy + (y + ey) / 2;
        const von = Math.atan2((y1 - cy) / ry, (x1 - cx) / rx), bis = Math.atan2((-y1 - cy) / ry, (-x1 - cx) / rx); let weit = bis - von; if (a[4] && weit < 0) weit += 2 * Math.PI; if (!a[4] && weit > 0) weit -= 2 * Math.PI;
        for (let k = 1; k < 24; k++) { const t = von + weit * k / 24; p(mx + c * rx * Math.cos(t) - d * ry * Math.sin(t), my + d * rx * Math.cos(t) + c * ry * Math.sin(t)); }
      }
      p(ex, ey); x = ex; y = ey; if (b === 'M') { sx = x; sy = y; }
    }
    return u;
  }
  const rund = v => { const r = Math.round(v * 10) / 10; return Object.is(r, -0) ? 0 : r; };
  // Schritte als Text, um dy verschoben oder oben und unten vertauscht
  const alsText = (s, dy, drehen) => s.map(([b, ...a]) => b === 'Z' ? b : b === 'A' ? b + [rund(a[0]), rund(a[1]), rund(drehen ? -a[2] : a[2]), a[3], drehen ? 1 - a[4] : a[4], rund(a[5]), rund((drehen ? -a[6] : a[6]) + dy)].join(' ') : b + a.map((v, i) => rund(i % 2 ? (drehen ? -v : v) + dy : v)).join(' ')).join('');
  const VORSATZ = /^\s*(-(?=\s*[Mm])|(?:~\s*(\d+(?:\.\d+)?))?\s*(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|[a-zäöüß]{3,10}(?=\s+[Mm]))?\s*(?:@\s*(\d*\.?\d+))?)\s*([Mm][\s\S]*)$/;
  // ein Eintrag eines Bauwerks → { kopf, s (Schritte), dick } oder null
  function eintragLesen(z) {
    if (typeof z !== 'string' || z.length > 20000) return null; const m = VORSATZ.exec(z); if (!m) return null; const s = pfad(m[5]); if (!s) return null;
    if (m[1] === '-') return { kopf: '-', loch: true, dick: 0, s };
    let f = m[3] || ''; if (f && f[0] !== '#') { if (!Object.prototype.hasOwnProperty.call(FARBEN, f)) return null; f = FARBEN[f] || ''; }
    const dick = m[2] ? kl(Math.round(m[2] * 10) / 10, 1, 40) : 0, a = m[4] ? kl(Math.round(m[4] * 100) / 100, .05, 1) : 1;
    return { kopf: (dick ? '~' + dick : '') + f.toLowerCase() + (a < 1 ? '@' + a : ''), dick, s };
  }
  const HOCH = 640;   // höher wird kein Bauwerk (mit Maßstab), sonst ragt es aus dem Bild
  const FEHLER = {
    leer: 'In der Antwort steckt keine Bauanleitung. Kopiere bitte die ganze Antwort der KI.',
    kaputt: 'Die Antwort ist unvollständig oder beschädigt. Kopiere sie noch einmal ganz, oder bitte die KI: „Bitte noch einmal vollständig“.',
    nichts: 'In der Antwort war nichts, was sich zeichnen lässt. Versuch es noch einmal oder mit einer anderen KI.',
  };
  function jsonLesen(text) {
    let ki = wurzel.ImagicosmosKi; if (!ki && typeof module !== 'undefined' && module.exports) try { ki = require('../ki/ki-kern.js'); } catch (e) { /* ohne den Baustein ki einfach lesen */ }
    if (ki && ki.jsonFinden) return ki.jsonFinden(text, 'objekt');
    const a = text.indexOf('{'), b = text.lastIndexOf('}'); try { return JSON.parse(text.slice(a, b + 1)); } catch (e) { return null; }
  }
  const neueId = () => 'eigen-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');
  // Antwort der KI (Text oder schon gelesenes Objekt) → { eintrag, weg (so viele Teile waren unbrauchbar) } oder { fehler }. id: beim Ändern die bisherige
  function lesen(antwort, id) {
    let o = antwort;
    if (typeof antwort !== 'object' || !antwort) { const t = String(antwort == null ? '' : antwort).slice(0, 200000); if (t.indexOf('{') < 0) return { fehler: FEHLER.leer }; o = jsonLesen(t); if (!o) return { fehler: FEHLER.kaputt }; }
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { fehler: FEHLER.leer };
    id = typeof id === 'string' && /^eigen-[a-z0-9]{1,20}$/.test(id) ? id : neueId();
    const bau = Object.create(null), namen = Object.create(null), masse = Object.create(null); let weg = 0, nr = 0, zeichen = 0;
    const roh = o.bauwerke && typeof o.bauwerke === 'object' && !Array.isArray(o.bauwerke) ? o.bauwerke : {};
    for (const k of Object.keys(roh).slice(0, 20)) {
      const l = []; for (const z of Array.isArray(roh[k]) ? roh[k].slice(0, 80) : [roh[k]]) { const e = eintragLesen(z); if (e) l.push(e); else weg++; }
      const u = [1e9, 1e9, -1e9, -1e9]; for (const e of l) if (!e.loch) { const a = umriss(e.s), d = e.dick / 2; u[0] = Math.min(u[0], a[0] - d); u[1] = Math.min(u[1], a[1] - d); u[2] = Math.max(u[2], a[2] + d); u[3] = Math.max(u[3], a[3] + d); }
      if (!(u[2] - u[0] > 1 && u[3] - u[1] > 1)) continue;
      const drehen = u[3] > 60 && u[3] > -u[1] * 3; if (drehen) [u[1], u[3]] = [-u[3], -u[1]];   // die KI hat nach oben positiv gerechnet
      const dy = u[3] < -1 && u[3] > -60 ? -u[3] : 0;                                             // schwebt knapp: auf den Boden stellen; weit oben (Ballon) bleibt es
      if (u[1] + dy > -4) continue;                                                                // ganz unter dem Boden
      const texte = l.map(e => (e.kopf ? e.kopf + ' ' : ' ') + alsText(e.s, dy, drehen)).filter(t => t.length < 5900 && (zeichen += t.length) < 150000); if (!texte.length) continue;
      let n = k.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'bau'; n = id + '-' + n; if (bau[n]) n = n.slice(0, 36) + (++nr);
      bau[n] = texte; namen[k] = n; masse[n] = -(u[1] + dy);
    }
    const teile = [];
    for (const q of Array.isArray(o.teile) ? o.teile.slice(0, 60) : []) {
      const a = Array.isArray(q) ? q : q && typeof q === 'object' ? [q.bauwerk || q.name, q.x, q.massstab] : [], n = typeof a[0] === 'string' ? namen[a[0]] || (Object.prototype.hasOwnProperty.call(FERTIG, a[0]) ? a[0] : '') : '', x = Number(a[1]);
      if (!n || a[1] == null || !Number.isFinite(x) || teile.length > 19) { weg++; continue; }
      let s = Number(a[2] == null ? 1 : a[2]); s = Number.isFinite(s) && s > 0 ? kl(s, .1, 4) : 1; if (masse[n]) s = Math.max(.1, Math.min(s, HOCH / masse[n]));
      teile.push([n, Math.round(kl(x, -200, 1280)), Math.round(s * 100) / 100]);
    }
    if (!teile.length) { const l = Object.keys(bau); l.forEach((n, i) => teile.push([n, Math.round(1080 * (i + .5) / l.length), Math.round(Math.max(.1, Math.min(1, HOCH / masse[n])) * 100) / 100])); }   // Aufstellung fehlt: nebeneinander
    if (!teile.length) return { fehler: FEHLER.nichts };
    const da = new Set(teile.map(q => q[0])), bauwerke = {}; for (const n of Object.keys(bau)) if (da.has(n)) bauwerke[n] = bau[n];
    const e = { id, name: nameSauber(o.name, 'Meine Skyline'), gruppe: 'eigen', teile, bauwerke }; if (ART.indexOf(o.art) > 0) e.art = o.art; if (typeof o.hinten === 'number' && o.hinten >= 0) e.hinten = Math.min(400, o.hinten);
    return { eintrag: e, weg };
  }
  const nameSauber = (n, sonst) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30).trim() : '') || sonst;

  // ================= Aus einem Foto: nur Rechnen auf Zahlen, läuft im Hintergrundrechner =================
  const TOENE = [[7, 11, 40], [16, 23, 70], [30, 39, 101], [52, 62, 138], [84, 96, 178], [128, 141, 216]], LICHT = [255, 207, 115];
  // Mittelwert über ein Quadrat (2r+1)², schnell über Summentafel
  function mittel(a, w, h, r) {
    const W = w + 1, s = new Float64Array(W * (h + 1)), o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let z = 0; for (let x = 0; x < w; x++) { z += a[y * w + x]; s[(y + 1) * W + x + 1] = s[y * W + x + 1] + z; } }
    for (let y = 0; y < h; y++) {
      const a0 = Math.max(0, y - r) * W, a1 = Math.min(h, y + r + 1) * W, hoch = (a1 - a0) / W;
      for (let x = 0; x < w; x++) { const b0 = x > r ? x - r : 0, b1 = x + r + 1 < w ? x + r + 1 : w; o[y * w + x] = (s[a1 + b1] - s[a0 + b1] - s[a1 + b0] + s[a0 + b0]) / (hoch * (b1 - b0)); }
    }
    return o;
  }
  function kanten(k, w, h) {   // stärkste Änderung über alle drei Farben
    const g = new Float32Array(w * h);
    for (const a of k) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, p = a[x < w - 1 ? i + 1 : i] - a[x ? i - 1 : i], q = a[y < h - 1 ? i + w : i] - a[y ? i - w : i], v = p * p + q * q; if (v > g[i]) g[i] = v; }
    for (let i = 0; i < g.length; i++) g[i] = Math.sqrt(g[i]); return g;
  }
  // Vom oberen Rand aus fluten: pegel[i] = kleinste Schwelle, mit der man Punkt i erreicht (255 = nie). Damit gibt es den Himmel zu jeder Schwelle
  // ohne neues Rechnen. blau: nur Farben, die nicht deutlich wärmer als Grau sind, und nichts Dunkles
  const FEIN = 1.6;
  function fluten(g, k, w, h, blau) {
    const n = w * h, pegel = new Uint8Array(n).fill(255), topf = Array.from({ length: 255 }, () => []), [r, gr, b] = k;
    const ok = i => pegel[i] === 255 && (!blau || (b[i] > r[i] - 14 && r[i] + gr[i] + b[i] > 150)), hin = (i, min) => { const p = Math.max(min, Math.min(255, Math.floor(g[i] * FEIN))); if (p < 255) { pegel[i] = p; topf[p].push(i); } };
    for (let x = 0; x < w; x++) if (ok(x)) hin(x, 0);
    for (let p = 0; p < 255; p++) { const t = topf[p]; while (t.length) { const i = t.pop(), x = i % w; if (x && ok(i - 1)) hin(i - 1, p); if (x < w - 1 && ok(i + 1)) hin(i + 1, p); if (i >= w && ok(i - w)) hin(i - w, p); if (i < n - w && ok(i + w)) hin(i + w, p); } topf[p] = null; }
    return pegel;
  }
  // beste Schwelle: Himmel und Rest sollen in sich möglichst einheitlich sein
  function schwelle(pegel, k) {
    const s = Array.from({ length: 256 }, () => new Float64Array(7)), n = pegel.length;
    for (let i = 0; i < n; i++) { const q = s[pegel[i]]; q[0]++; for (let c = 0; c < 3; c++) { const v = k[c][i]; q[1 + c] += v; q[4 + c] += v * v; } }
    const alles = new Float64Array(7), da = new Float64Array(7); for (const q of s) for (let c = 0; c < 7; c++) alles[c] += q[c];
    const streu = q => { let e = 0; const m = q[0] || 1; for (let c = 0; c < 3; c++) e += q[4 + c] / m - (q[1 + c] / m) ** 2; return e; };
    let best = -1, stufe = 0;
    for (let p = 0; p <= 50 * FEIN; p++) { for (let c = 0; c < 7; c++) da[c] += s[p][c]; if (p < 4 * FEIN || da[0] < n * .04) continue; const v = 1e5 / (2.5 * streu(da) + streu(alles.map((a, c) => a - da[c])) + 1) * (n - da[0] < n * .05 ? .2 : 1); if (v > best * 1.02) { best = v; stufe = p; } }
    return { best, stufe };
  }
  function flecken(m, w, h, wert, sag) {   // zusammenhängende Flächen melden: (Punkte, links, oben, rechts, unten)
    const da = new Uint8Array(w * h), n = w * h;
    for (let s = 0; s < n; s++) {
      if (m[s] !== wert || da[s]) continue; const l = [s]; da[s] = 1; let x0 = w, x1 = 0, y0 = h, y1 = 0;
      for (let q = 0; q < l.length; q++) { const i = l[q], x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; const v = j => { if (m[j] === wert && !da[j]) { da[j] = 1; l.push(j); } }; if (x) v(i - 1); if (x < w - 1) v(i + 1); if (y) v(i - w); if (y < h - 1) v(i + w); }
      sag(l, x0, y0, x1, y1);
    }
  }
  const KEIN_HIMMEL = 'Auf diesem Foto finde ich keinen Himmel. Nimm ein Foto, auf dem über den Häusern Himmel zu sehen ist.';
  const UNSICHER = 'Himmel und Häuser lassen sich auf diesem Foto nicht sicher trennen. Am besten geht ein Foto bei Tag, auf dem sich die Häuser klar vom Himmel abheben.';
  // einmal je Foto. d: Bildpunkte RGBA
  function suchen(d, w, h) {
    const n = w * h, k = [0, 1, 2].map(c => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d[i * 4 + c]; return mittel(a, w, h, 1); }), g = kanten(k, w, h);
    const wege = [true, false].map(blau => { const pegel = fluten(g, k, w, h, blau); return Object.assign({ blau, pegel }, schwelle(pegel, k)); });
    const q = Object.assign({ w, h, k, g }, wege[0].best > 0 && wege[1].best < wege[0].best * 1.25 ? wege[0] : wege[1]);
    if (q.best < 0) return { fehler: KEIN_HIMMEL };
    let e = messen(q, himmel(q, 0)); q.werte = e; q.gegen = e.tief < .21 && e.hell > 85; if (q.gegen) e = messen(q, himmel(q, 0)); q.werte = e;
    if (e.breit < .35 || e.ruhe > 12 || e.himmel < .04) return { fehler: KEIN_HIMMEL, werte: e };
    if (e.ruhe > 7 || e.rest < .06 || e.kante < 14 || e.breite < .3 || (!q.blau && !q.gegen && e.ruhe > 3.2)) return { fehler: UNSICHER, werte: e };
    return q;
  }
  // wie sicher ist die Trennung? breit: Anteil des oberen Rands, ruhe: Unruhe im Himmel, kante: mittlerer Farbunterschied an der Grenze, breite: Anteil der Spalten
  // mit Häusern, tief: Helligkeit des dunkelsten Drittels gegen die des Himmels
  function messen(q, m) {
    const { w, h, k, g } = q, n = w * h; let hz = 0, ruhe = 0, breit = 0, kante = 0, kn = 0, hell = 0; const alle = new Uint32Array(256), licht = i => (k[0][i] + k[1][i] + k[2][i]) / 3; const spalten = new Uint8Array(w);
    for (let i = 0; i < n; i++) if (m[i]) { hz++; ruhe += g[i]; hell += k[0][i] + k[1][i] + k[2][i]; if (i < w) breit++; const j = i + w * 5; if (j < n && !m[i + w] && !m[j]) { const o = Math.max(0, i - w * 3); kante += Math.abs(k[0][o] - k[0][j]) + Math.abs(k[1][o] - k[1][j]) + Math.abs(k[2][o] - k[2][j]); kn++; } } else { spalten[i % w] = 1; alle[licht(i) | 0]++; }
    let tief = 0; for (let s = alle[0]; tief < 255 && s < (n - hz) * .3;) s += alle[++tief];
    return { himmel: hz / n, rest: 1 - hz / n, ruhe: ruhe / (hz || 1), breit: breit / w, kante: kante / (kn || 1) / 3, breite: spalten.reduce((a, b) => a + b, 0) / w, hell: hell / (hz || 1) / 3, tief: tief * 3 * hz / (hell || 1) };
  }
  // Himmel als Maske (1). mehr: -1 (weniger) bis 1 (mehr); striche: von Hand nachgebessert, [{ himmel, r, punkte: [x, y, x, y …] }] in Anteilen der Breite
  function himmel(q, mehr, striche) {
    const { w, h, k, g, pegel } = q, n = w * h, t = Math.min(254, q.stufe * Math.pow(3, mehr)), m = new Uint8Array(n); for (let i = 0; i < n; i++) if (pegel[i] <= t) m[i] = 1;
    const nah = (i, j) => Math.abs(k[0][i] - k[0][j]) + Math.abs(k[1][i] - k[1][j]) + Math.abs(k[2][i] - k[2][j]);
    // Hinter Ästen und Leitungen geht der Himmel weiter: ruhige Stellen gleicher Farbe dicht daneben gehören dazu und fluten selbst weiter
    // Bei Gegenlicht (dunkle Häuser vor hellem Himmel) gehört auch das helle Abendrot am Horizont dazu
    const weit = Math.max(6, Math.round(w / 90)), ruhig = t / FEIN * (q.gegen ? 2 : 1), grenze = (q.gegen ? 70 : 26) * Math.pow(1.6, mehr), dunkel = q.werte && q.gegen ? q.werte.hell * 1.8 : 0;
    const passt = (j, i) => m[j] === 0 && g[j] < ruhig && nah(i, j) < grenze && (q.gegen ? k[0][j] + k[1][j] + k[2][j] > dunkel : !q.blau || k[2][j] > k[0][j] - 14);
    let rand = []; for (let i = 0; i < n - w; i++) if (m[i] && (!m[i + w] || (i % w && !m[i - 1]) || (i % w < w - 1 && !m[i + 1]))) rand.push(i);
    while (rand.length) {
      const neu = []; for (const i of rand) { const x = i % w; for (const [j, gut] of [[i + weit * w, i + weit * w < n], [i - weit, x >= weit], [i + weit, x + weit < w]]) if (gut && passt(j, i)) { m[j] = 1; neu.push(j); } }
      rand = []; while (neu.length) { const i = neu.pop(), x = i % w; let am = false; for (const [j, gut] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, i >= w], [i + w, i < n - w]]) if (gut && !m[j]) { if (passt(j, i)) { m[j] = 1; neu.push(j); } else am = true; } if (am) rand.push(i); }
    }
    // Saum: Randpunkte, die noch wie der Himmel daneben aussehen
    for (let r = 0; r < 3; r++) { const neu = []; for (let i = w; i < n - w; i++) if (!m[i]) for (const j of [i - w, i - 1, i + 1, i + w]) if (m[j] === 1 && nah(i, j) < 42) { neu.push(i); break; } for (const i of neu) m[i] = 1; }
    flecken(m, w, h, 0, (l, x0, y0, x1, y1) => { if (y1 < h - 2 && l.length < n * .06) for (const i of l) m[i] = 1; });   // Wolken, Vögel, freie Leitungen
    flecken(m, w, h, 1, l => { if (l.length < n * .0002) for (const i of l) m[i] = 0; });
    for (const s of Array.isArray(striche) ? striche.slice(-400) : []) {
      const p = s && Array.isArray(s.punkte) ? s.punkte : [], r = kl(+s.r || .02, .002, .3) * w, v = s.himmel ? 1 : 0;
      for (let i = 0; i + 1 < p.length; i += 2) { const x = p[i] * w, y = p[i + 1] * w, ax = i ? p[i - 2] * w : x, ay = i ? p[i - 1] * w : y, z = Math.min(400, Math.ceil(Math.hypot(x - ax, y - ay) / Math.max(1, r / 3)) || 1);
        if (!Number.isFinite(x + y + ax + ay)) continue;
        for (let e = 1; e <= z; e++) { const cx = ax + (x - ax) * e / z, cy = ay + (y - ay) * e / z; for (let b = Math.max(0, Math.ceil(cy - r)); b <= Math.min(h - 1, cy + r); b++) for (let a = Math.max(0, Math.ceil(cx - r)); a <= Math.min(w - 1, cx + r); a++) if ((a - cx) ** 2 + (b - cy) ** 2 <= r * r) m[b * w + a] = v; } }
    }
    return m;
  }
  // wahl: { stil: 'umriss' | 'schatten' | 'fein', fenster, himmel, striche } → { rgba, w, h, oben, anteil, fenster }
  function machen(q, wahl) {
    const { w, h, k } = q, n = w * h, stil = wahl.stil, m = himmel(q, kl(+wahl.himmel || 0, -1, 1), wahl.striche), hell = new Float32Array(n), hist = new Uint32Array(256), nacht = q.werte.hell < 62; let zahl = 0;
    for (let i = 0; i < n; i++) { hell[i] = .3 * k[0][i] + .59 * k[1][i] + .11 * k[2][i]; if (!m[i]) { hist[Math.min(255, hell[i]) | 0]++; zahl++; } }
    let oben = 0; for (; oben < h; oben++) { let da = 0; for (let x = 0; x < w; x++) if (!m[oben * w + x]) da++; if (da > 2) break; }
    const wert = p => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= zahl * p) return i; } return 255; }, lo = wert(.04), hi = Math.max(lo + 30, wert(.96), q.gegen ? q.werte.hell * .9 : 0), ton = new Uint8Array(n);
    if (stil !== 'umriss') {   // malerisch glätten: von vier Nachbarfeldern das ruhigste nehmen
      const fein = stil === 'fein', r = fein ? 1 : 3, a = mittel(hell, w, h, r), b = mittel(hell.map(v => v * v), w, h, r), stufen = fein ? 6 : 5;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (m[i]) continue; let best = 1e9, v = 0;
        for (let e = 0; e < 4; e++) { const j = Math.min(h - 1, Math.max(0, y + (e & 2 ? r : -r))) * w + Math.min(w - 1, Math.max(0, x + (e & 1 ? r : -r))), s = b[j] - a[j] * a[j]; if (s < best) { best = s; v = a[j]; } }
        ton[i] = Math.min(stufen - 1, Math.max(0, Math.floor((v - lo) / (hi - lo) * stufen)));
      }
    }
    // Masten, Äste, Leitungen: Das Helle ist durchscheinender Himmel, also dunkel zeichnen; bei Gegenlicht ist alles eher dunkel
    const nahe = mittel(Float32Array.from(m), w, h, Math.max(4, Math.round(w / 110))), satt = mittel(Float32Array.from(mittel(Float32Array.from(m), w, h, 3), v => v < 1e-4 ? 1 : 0), w, h, 5);   // satt: gehört zu etwas, das breiter als 7 Punkte ist
    for (let i = 0; i < n; i++) if (satt[i] < 1e-4) ton[i] = Math.min(ton[i], 1); else if (q.gegen) ton[i] = Math.min(ton[i], nahe[i] > .02 ? 1 : 2);
    const licht = new Uint8Array(n); let fenster = 0;
    if (wahl.fenster) {        // dunkle Öffnungen werden zu Licht, bei Nachtfotos die hellen Stellen
      const um = mittel(hell, w, h, Math.max(4, Math.round(w / 55))), roh = new Float32Array(n), d = new Uint8Array(n), ab = 12 + (hi - lo) * .07, vz = nacht ? -1 : 1; for (let i = 0; i < n; i++) if (!m[i] && (um[i] - hell[i]) * vz > ab) roh[i] = 1;
      const voll = mittel(roh, w, h, 1); for (let i = 0; i < n; i++) if (voll[i] > .5 && !m[i]) d[i] = 1;
      flecken(d, w, h, 1, (l, x0, y0, x1, y1) => {
        const b = x1 - x0 + 1, z = y1 - y0 + 1, s = Math.sin(l[0] * 12.9898) * 43758.5453, klein = nacht ? 6 : 14;
        if (l.length < klein || b < (nacht ? 2 : 3) || z < (nacht ? 2 : 4) || l.length > n * .0016 || b > z * (nacht ? 3 : 1.35) || z > b * 4.5 || l.length < b * z * .66 || y1 > (oben + (h - oben) * (nacht ? .9 : .62)) || (!nacht && k[1][l[0]] > k[0][l[0]] + 12) || (!nacht && s - Math.floor(s) > .55)) return; fenster++; for (const i of l) licht[i] = 1;
      });
    }
    const f = [0, 1, 2].map(e => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = (licht[i] ? LICHT : stil === 'umriss' || m[i] ? TOENE[0] : TOENE[ton[i]])[e]; return mittel(a, w, h, 1); }), weich = mittel(Float32Array.from(m, v => v ? 0 : 255), w, h, 1), rgba = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) { const y = Math.floor(i / w), dunkel = 1 - .72 * Math.max(0, (y / h - .62) / .38), j = i * 4; for (let e = 0; e < 3; e++) rgba[j + e] = f[e][i] * dunkel; rgba[j + 3] = weich[i]; }
    return { rgba, w, h, oben: oben / h, anteil: zahl / n, fenster };
  }

  // ---------- als Hintergrundrechner: Nachrichten { nr, tun, … } ----------
  if (!dok && typeof wurzel.importScripts === 'function' && wurzel.name === 'imagicosmos-skyline') {
    let q = null;
    wurzel.onmessage = e => {
      const { nr, tun } = e.data;
      try {
        if (tun === 'suchen') { q = suchen(new Uint8ClampedArray(e.data.punkte), e.data.w, e.data.h); wurzel.postMessage({ nr, r: { fehler: q.fehler || '', werte: q.werte } }); }
        else { const r = machen(q, e.data.wahl); wurzel.postMessage({ nr, r }, [r.rgba.buffer]); }
      } catch (f) { wurzel.postMessage({ nr, kaputt: String(f && f.message || f) }); }
    };
    return;
  }

  // ================= Aus einem Foto: im Browser =================
  const PUNKTE = 720000;   // so viele Bildpunkte werden gerechnet, größere Fotos vorher verkleinert
  const STILE = { schatten: { name: 'Licht und Schatten' }, umriss: { name: 'Scherenschnitt' }, fein: { name: 'Fein' } };
  const flaeche = (w, h) => { const c = dok.createElement('canvas'); c.width = w; c.height = h; return c; };
  const pause = () => new Promise(r => setTimeout(r, 0));
  function bildLaden(url) { return new Promise((ja, nein) => { const b = new Image(); b.onload = () => ja(b); b.onerror = () => nein(new Error('Bild nicht lesbar')); b.src = url; }); }
  // Rechner für ein Foto: Worker, sonst auf der Seite
  function rechner() {
    let w = null, nr = 0, q = null; const offen = new Map();
    const alleAb = f => { for (const o of offen.values()) o.nein(f); offen.clear(); };
    const hier = async (tun, d) => { await pause(); if (tun === 'suchen') { q = suchen(d.punkte, d.w, d.h); return { fehler: q.fehler || '', werte: q.werte }; } return machen(q, d.wahl); };
    try {
      if (PFAD && api.HINTERGRUND && wurzel.Worker) {
        w = new Worker(PFAD, { name: 'imagicosmos-skyline' });
        w.onmessage = e => { const o = offen.get(e.data.nr); if (!o) return; offen.delete(e.data.nr); e.data.kaputt ? o.nein(new Error(e.data.kaputt)) : o.ja(e.data.r); };
        w.onerror = e => { if (e.preventDefault) e.preventDefault(); if (w) w.terminate(); w = null; alleAb(new Error('Hintergrundrechner')); };
      }
    } catch (e) { w = null; }
    return {
      async tun(tun, d) { if (w) try { return await new Promise((ja, nein) => { offen.set(++nr, { ja, nein }); w.postMessage(Object.assign({ nr, tun }, d)); }); } catch (e) { if (tun !== 'suchen') throw e; if (w) { w.terminate(); w = null; } } return hier(tun, d); },
      ende() { if (w) w.terminate(); w = null; q = null; alleAb(new Error('beendet')); },
    };
  }
  // quelle: Blob/File, Bild oder Zeichenfläche. Gedrehte Handyfotos stellt der Browser selbst aufrecht. Liefert { fehler } oder
  // { breite, hoehe, vorschau (verkleinertes Foto als Zeichenfläche), machen(wahl), ende() }
  async function ausFoto(quelle) {
    let b = quelle, url = '';
    try {
      if (quelle instanceof Blob) { url = URL.createObjectURL(quelle); b = await bildLaden(url); }
      const iw = b.naturalWidth || b.videoWidth || b.width, ih = b.naturalHeight || b.videoHeight || b.height; if (!iw || !ih) return { fehler: LESBAR };
      if (iw / ih > 8 || ih / iw > 5) return { fehler: 'Dieses Foto ist zu schmal. Nimm bitte ein anderes.' };
      const f = Math.min(1, Math.sqrt(PUNKTE / (iw * ih))), w = Math.max(2, Math.round(iw * f)), h = Math.max(2, Math.round(ih * f)); if (w < 120 || h < 120) return { fehler: 'Dieses Foto ist zu klein. Nimm bitte ein größeres.' };
      const c = flaeche(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, w, h);
      const r = rechner(), e = await r.tun('suchen', { punkte: g.getImageData(0, 0, w, h).data, w, h }); if (e.fehler) { r.ende(); return { fehler: e.fehler, werte: e.werte }; }
      let laeuft = null, naechste = null;
      const einmal = async wahl => { const s = await r.tun('machen', { wahl }), z = flaeche(s.w, s.h); z.getContext('2d').putImageData(new ImageData(s.rgba, s.w, s.h), 0, 0); return { bild: z, oben: s.oben, anteil: s.anteil, fenster: s.fenster }; };
      return {
        breite: w, hoehe: h, vorschau: c, werte: e.werte, ende: () => r.ende(),
        // Beim Ziehen am Regler darf man beliebig oft rufen: Es rechnet immer nur einer, überholte Wünsche liefern null
        machen(wahl) {
          const o = wahl || {}, l = { stil: STILE[o.stil] ? o.stil : 'schatten', fenster: o.fenster !== false, himmel: kl(+o.himmel || 0, -1, 1), striche: Array.isArray(o.striche) ? o.striche : [] };
          if (naechste) { naechste.ja(null); naechste = null; }
          const los = w => { const p = einmal(w), fertig = () => { laeuft = null; if (naechste) { const x = naechste; naechste = null; los(x.wahl).then(x.ja, x.nein); } }; laeuft = p; p.then(fertig, fertig); return p; };
          return laeuft ? new Promise((ja, nein) => { naechste = { wahl: l, ja, nein }; }) : los(l);
        },
      };
    } catch (e) { return { fehler: LESBAR }; } finally { if (url) URL.revokeObjectURL(url); }
  }
  const LESBAR = 'Dieses Bild lässt sich nicht öffnen. Nimm bitte ein JPG oder PNG.';
  // Ergebnis von machen() → Eintrag zum Speichern: nur das fertige Bild, klein gepackt, nicht das Foto. lage: { gr, lr }
  function eintragAusFoto(ergebnis, o) {
    o = o || {}; const c = ergebnis.bild; let bild = c.toDataURL('image/webp', .86); if (!/^data:image\/webp/.test(bild)) bild = c.toDataURL('image/png');
    return Object.assign({ id: typeof o.id === 'string' && /^eigen-[a-z0-9]{1,20}$/.test(o.id) ? o.id : neueId(), name: nameSauber(o.name, 'Mein Foto'), gruppe: 'eigen', art: 'bild', bild, oben: Math.round(kl(ergebnis.oben, 0, 1) * 1000) / 1000 }, lageSauber(o));
  }
  const lageSauber = o => ({ gr: Number.isFinite(o.gr) ? kl(o.gr, 1, 3) : 1.5, lr: Number.isFinite(o.lr) ? kl(o.lr, 0, 1) : .5 });
  // Eintrag (aus dem Speicher, wird neu geprüft) anmelden → Kennung oder null. Danach state.feuer.stadt = Kennung
  async function dazu(e) {
    const V = wurzel.ImagicosmosVorlagen; if (!V || !e || typeof e !== 'object' || typeof e.id !== 'string') return null;
    if (e.art !== 'bild') return V.feuerStadtDazu(Object.assign({}, e, { gruppe: 'eigen', bild: null }));
    if (typeof e.bild !== 'string' || e.bild.length > 6e6 || !/^data:image\/(webp|png);base64,[A-Za-z0-9+/]+=*$/.test(e.bild)) return null;
    let b; try { b = await bildLaden(e.bild); } catch (f) { return null; }
    return V.feuerStadtDazu(Object.assign({ id: e.id, name: e.name, gruppe: 'eigen', art: 'bild', bild: b, oben: e.oben }, lageSauber(e)));
  }
  // zum Ansehen, bevor gespeichert wird: ergebnis von machen() direkt anmelden (ohne Packen, für Regler)
  const zeigen = (ergebnis, o) => wurzel.ImagicosmosVorlagen.feuerStadtDazu(Object.assign({ id: 'eigen-entwurf', name: 'Entwurf', gruppe: 'eigen', art: 'bild', bild: ergebnis.bild, oben: ergebnis.oben }, lageSauber(o || {})));
  const weg = id => wurzel.ImagicosmosVorlagen.feuerStadtWeg(id);

  const api = { HINTERGRUND: true, STILE, FEHLER, KEIN_HIMMEL, UNSICHER, frage, lesen, ausFoto, eintragAusFoto, dazu, zeigen, weg, neueId, _: { pfad, umriss, suchen, machen, himmel } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  wurzel.ImagicosmosSkyline = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
