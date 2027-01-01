// Baustein „vorlagen“ – Statusbilder (und später Fotobuch-Seiten) zeichnen: Schriften, eingebaute Stile, Layouts, Collagen,
// Text-Hilfen und alle Vorlagen. Quelle: Repo imagicosmos/bausteine, vorlagen/vorlagen.js. In den Apps eine Kopie: NICHT VON HAND ÄNDERN.
// Herkunft: der Zeichenteil von Imagiclique (app/index.html), am 19.11.2026 unverändert hierher verschoben (Pixel für Pixel
// gleich geprüft), damit auch Imagicruise ihn nutzen kann (Status aus einer Reise, Fotobuch). Ohne fremden Code.
//
// Regel für alle Vorlagen: Jede Vorlage folgt dem Stil (stilGrund/stilPapier, Schrift auf Flächen über lesbar).
// Zeichenumgebung: Die Vorlagen zeichnen auf ctx in einer Fläche W × H (1080 × 1920) mit den sicheren Zonen SAFE_TOP/SAFE_BOTTOM.
// Die App liefert über einrichten() ihre Daten (daten: Titel, Text, Fußzeile, Schrift …, foto(i): Bild Nummer i,
// stilBild(stil, art): eigene Bilder eines Stils, beiSchrift(): nach dem Laden einer Schrift neu zeichnen).
// Neben dieser Datei liegen die Schriften (*.woff2) und der Stil-Katalog (stile/katalog.json, stile/<id>.imagistil); ORDNER ist ihr Pfad.
// Die gemeinsamen Werte (ctx, anim, dry, spill, moreFollows, tplInk, SAFE_TOP, SAFE_BOTTOM, ab 1.1.0 auch H) liest und setzt sie mit wert(name[, neu]).
// Formate (ab 1.1.0): Breite immer 1080, Höhe H frei (Status 1920, Fotobuch z. B. quadratisch 1080, A4 hoch 1527, A4 quer 764);
// für den Druck die Zeichenfläche größer anlegen und mit ctx.scale(Breite / 1080) zeichnen.
(function (wurzel) {
  var VERSION = "2.14.1";
  var dok = wurzel.document;

  // ---------- Zeichenumgebung ----------
  let W = 1080, H = 1920, PAD = 90, SAFE_TOP = 250, SAFE_BOTTOM = 260;
  let ctx = null, anim = null, dry = false, spill = '', moreFollows = false, tplInk = null, titelRest = null;   // titelRest (ab 2.9.0): Rest des Titels, '' = ganz im Bild, null = kein Titel gezeichnet
  // ab 2.1.0: Platz fürs Wasserzeichen frei halten (Pinwand); seite() setzt es nach marke, umgebung() ohne marke aus, sonst an
  let obenMehr = 0, untenMehr = 0;   // ab 2.8.0: um so viel ist die freie Zone gerade oben und unten größer (mehrPlatz)
  let markePlatz = true;
  let state = { title: '', text: '', footer: '', font: 'sans', fit: 'cover', fx: 50, fy: 50, colN: 4, colLay: {}, tpl: 'photo', shape: 'heart', cdDate: '' };
  let photo = () => null, styleImg = () => null, beiSchrift = () => {}, lichtVon = null, beiFein = null;   // lichtVon, beiFein (ab 2.10.0): Fotoland
  // ab 1.6.0 in seite()/umgebung(), ab 1.7.0 auch in messen(): nummer(bild) → Nummer oder null, ausschnitt(bild) → { fx, fy, zoom } oder null,
  // gemerkte Felder (wo jedes Foto gezeichnet wurde), basis = Umkehrung der Lage der Zeichenfläche zu Beginn
  let lage = null;
  // Ordner dieses Bausteins (neben vorlagen.js liegen die Schriften und der Stil-Katalog stile/); unter Node leer
  const ORDNER = dok && dok.currentScript && dok.currentScript.src ? dok.currentScript.src.replace(/[^/]*$/, '') : '';
  const schriftPfad = ORDNER;
  function wert(name, neu) {
    const set = arguments.length > 1;
    switch (name) {
      case 'ctx': if (set) ctx = neu; return ctx;
      case 'anim': if (set) anim = neu; return anim;
      case 'dry': if (set) dry = neu; return dry;
      case 'spill': if (set) spill = neu; return spill;
      case 'titelRest': if (set) titelRest = neu; return titelRest;
      case 'moreFollows': if (set) moreFollows = neu; return moreFollows;
      case 'tplInk': if (set) tplInk = neu; return tplInk;
      case 'markePlatz': if (set) markePlatz = !!neu; return markePlatz;   // ab 2.1.0: Platz fürs Wasserzeichen frei halten
      case 'SAFE_TOP': if (set) SAFE_TOP = neu; return SAFE_TOP;
      case 'SAFE_BOTTOM': if (set) SAFE_BOTTOM = neu; return SAFE_BOTTOM;
      case 'H': if (set) H = neu; return H;   // Höhe der Seite (Breite bleibt 1080; für andere Formate, z. B. Fotobuch)
      case 'W': return W;
      case 'PAD': return PAD;
      default: throw new Error('vorlagen: unbekannter Wert ' + name);
    }
  }
  function einrichten(o) {
    if (o.daten) state = o.daten;
    if (o.foto) photo = o.foto;
    if (o.stilBild) styleImg = o.stilBild;
    if (o.beiSchrift) beiSchrift = o.beiSchrift;
    if (o.licht) lichtVon = o.licht;       // ab 2.10.0, Fotoland: i → { stunde, tag, breite } des Fotos
    if (o.beiFein) beiFein = o.beiFein;    // ab 2.10.0, Fotoland: neu zeichnen, wenn nach dem Ziehen die feine Fassung dran ist
    return api;
  }

// ---------- Schriften und eingebaute Stile ----------
// Stile als Daten (Konzept „Vorlagen und Stile von Nutzern“, Stufe 1): Ein Stil ist ein reines Datenobjekt, das sich
// später als Datei speichern und weitergeben lässt. colors: Verlauf des Hintergrunds (bg1 → bg2), Schriftfarbe fg,
// Akzentfarbe acc (jeweils #rrggbb). font: Schrift, die beim Wählen des Stils eingestellt wird. desc: Beschreibung für
// die KI. deco: Schmuck aus einfachen Formen – back liegt auf dem Hintergrund hinter Fotos und Text, photo über einem
// bildfüllenden Foto. Je Eintrag: shape (flake, dot, star, confetti, heart, flower, leaf), n Stück, size [von, bis] in px, alpha, colors,
// area [oben, unten] als Anteil der Bildhöhe, seed für die feste Zufallsverteilung.
// Schriften für den Titel (state.font, je Gruppe; ein Stil kann eine mitbringen). Der Fließtext bleibt Inter, damit er
// lesbar bleibt. fam: CSS-Familie, w: Strichstärke der Datei (ersetzt die Stärke der Vorlage), k: Größenfaktor für Schriften,
// die bei gleicher Größe kleiner wirken. Alle liegen als Datei neben diesem Baustein (Lizenzen in LIZENZEN-schriften.txt),
// auch Inter (Fließtext) und Playfair Display (Elegant). Neue Schriften nur mit neuer Kennung; ältere App-Fassungen
// übergehen unbekannte Kennungen in Stilen.
const FONTS = [
  { id: 'sans', name: 'Modern', fam: 'Inter', fb: 'system-ui, sans-serif' },
  { id: 'serif', name: 'Elegant', fam: 'Playfair Display', fb: 'Georgia, serif' },
  { id: 'klassisch', name: 'Klassisch', fam: 'Cormorant Garamond', w: 700, k: 1.08, fb: 'Georgia, serif', file: 'cormorant-garamond-latin-700-normal' },
  { id: 'hand', name: 'Handschrift', fam: 'Caveat', w: 700, k: 1.15, fb: 'cursive', file: 'caveat-latin-700-normal' },
  { id: 'schwung', name: 'Schwungvoll', fam: 'Dancing Script', w: 700, k: 1.05, fb: 'cursive', file: 'dancing-script-latin-700-normal' },
  { id: 'schreibschrift', name: 'Schreibschrift', fam: 'Great Vibes', w: 400, k: 1.15, fb: 'cursive', file: 'great-vibes-latin-400-normal' },
  { id: 'plakativ', name: 'Plakativ', fam: 'Bebas Neue', w: 400, k: 1.1, fb: 'Impact, sans-serif', file: 'bebas-neue-latin-400-normal' },
  { id: 'kraeftig', name: 'Kräftig', fam: 'Oswald', w: 600, k: 1, fb: 'Impact, sans-serif', file: 'oswald-latin-600-normal' },
  { id: 'verspielt', name: 'Verspielt', fam: 'Fredoka', w: 600, k: 1, fb: 'system-ui, sans-serif', file: 'fredoka-latin-600-normal' },
  { id: 'rund', name: 'Rund', fam: 'Comfortaa', w: 700, k: .95, fb: 'system-ui, sans-serif', file: 'comfortaa-latin-700-normal' },
  { id: 'retro', name: 'Retro', fam: 'Pacifico', w: 400, k: .9, fb: 'cursive', file: 'pacifico-latin-400-normal' },
  { id: 'nostalgie', name: 'Nostalgie', fam: 'Lobster', w: 400, k: 1, fb: 'cursive', file: 'lobster-latin-400-normal' },
  { id: 'schreibmaschine', name: 'Schreibmaschine', fam: 'Special Elite', w: 400, k: .92, fb: 'monospace', file: 'special-elite-latin-400-normal' },
  { id: 'marker', name: 'Marker', fam: 'Permanent Marker', w: 400, k: .92, fb: 'cursive', file: 'permanent-marker-latin-400-normal' },
];
const fontOf = id => FONTS.find(f => f.id === id) || FONTS[0];
if (dok) (() => {   // die Dateien bekannt machen; geladen werden sie beim Start (ready) bzw. beim ersten Zeichnen (needFont)
  const css = dok.createElement('style');
  const grund = [['Inter', 400, 'inter-latin-400-normal'], ['Inter', 600, 'inter-latin-600-normal'], ['Inter', 800, 'inter-latin-800-normal'],
    ['Playfair Display', 600, 'playfair-display-latin-600-normal'], ['Playfair Display', 800, 'playfair-display-latin-800-normal']]
    .map(([fam, w, file]) => ({ fam, w, file }));
  css.textContent = grund.concat(FONTS.filter(f => f.file)).map(f => `@font-face { font-family:"${f.fam}"; font-weight:${f.w}; font-display:swap; src:url(${schriftPfad}${f.file}.woff2) format("woff2"); }`).join('\n');
  dok.head.appendChild(css);
})();
// Die Reihenfolge ist Teil der gespeicherten Gruppen (state.pal ist die Nummer): neue Stile nur hinten anfügen.
const STYLES = [
  { id: 'wald', name: 'Wald', desc: 'dunkelgrün mit hellgrünem Akzent', colors: { bg1: '#0b3d2e', bg2: '#1f7a52', fg: '#ffffff', acc: '#9ff5c4' } },
  { id: 'nacht', name: 'Nacht', desc: 'nachtblau bis violett mit gelbem Akzent', colors: { bg1: '#1b1f3b', bg2: '#4b3f9e', fg: '#ffffff', acc: '#ffcf5c' } },
  { id: 'sand', name: 'Sand', desc: 'hell: creme und beige mit rostrotem Akzent', colors: { bg1: '#f6efe6', bg2: '#e8d9c4', fg: '#2b2118', acc: '#b5562b' } },
  { id: 'kohle', name: 'Kohle', desc: 'schwarz mit rotem Akzent', colors: { bg1: '#111111', bg2: '#333333', fg: '#ffffff', acc: '#ff5a5f' } },
  { id: 'himmel', name: 'Himmel', desc: 'hell: hellblau mit kräftig blauem Akzent', colors: { bg1: '#e6f2ff', bg2: '#b9d9ff', fg: '#0d2440', acc: '#0a66c2' } },
  { id: 'weihnachten', name: 'Weihnachten', icon: '❄', font: 'serif',
    desc: 'Weihnachten: dunkelrot mit goldenem Akzent, Schneeflocken und Sterne',
    colors: { bg1: '#8a1423', bg2: '#3f0a13', fg: '#fff8ec', acc: '#f2c14e' },
    deco: {
      back: [
        { shape: 'flake', n: 16, size: [50, 120], alpha: .13, colors: ['#ffffff'], area: [0, 1], seed: 11 },
        { shape: 'dot', n: 60, size: [3, 9], alpha: .32, colors: ['#ffffff'], area: [0, 1], seed: 12 },
        { shape: 'star', n: 10, size: [14, 30], alpha: .5, colors: ['#f2c14e'], area: [0, 1], seed: 13 },
      ],
      photo: [
        { shape: 'dot', n: 70, size: [3, 10], alpha: .75, colors: ['#ffffff'], area: [0, .55], seed: 21 },
        { shape: 'flake', n: 7, size: [40, 90], alpha: .55, colors: ['#ffffff'], area: [0, .4], seed: 22 },
      ],
    } },
  { id: 'geburtstag', name: 'Geburtstag', icon: '🎈', font: 'sans',
    desc: 'Geburtstag: kräftiges Pink bis Violett mit gelbem Akzent und buntem Konfetti',
    colors: { bg1: '#d81b60', bg2: '#6a1b9a', fg: '#ffffff', acc: '#ffe066' },
    deco: {
      back: [
        { shape: 'confetti', n: 70, size: [14, 30], alpha: .5, colors: ['#ffe066', '#4dd0e1', '#ffffff', '#ff8a65', '#aed581'], area: [0, 1], seed: 31 },
        { shape: 'dot', n: 24, size: [6, 14], alpha: .35, colors: ['#ffe066', '#ffffff'], area: [0, 1], seed: 32 },
      ],
      photo: [
        { shape: 'confetti', n: 60, size: [14, 32], alpha: .9, colors: ['#ffe066', '#4dd0e1', '#ffffff', '#ff8a65', '#aed581', '#f06292'], area: [0, .32], seed: 41 },
      ],
    } },
];
// Die Vorlagen zeichnen mit dem flachen Farbsatz; style verweist auf den ganzen Stil
const PALETTES = STYLES.map(st => ({ ...st.colors, style: st }));
// Hinzugefügte Stile (aus dem Katalog, aus einem Link oder einer Datei) stehen hinter den eingebauten und liegen in
// localStorage. Alles von außen läuft durch cleanStyle(): nur bekannte Felder, Farben als #rrggbb, begrenzte Mengen.
const BUILTIN = STYLES.length;
const SHAPES = ['flake', 'dot', 'star', 'confetti', 'heart', 'flower', 'leaf'], HEX = /^#[0-9a-f]{6}$/i;
function cleanStyle(o) {
  if (!o || typeof o !== 'object' || !o.colors || typeof o.colors !== 'object') return null;
  const colors = {};
  for (const k of ['bg1', 'bg2', 'fg', 'acc']) { const v = o.colors[k]; if (typeof v !== 'string' || !HEX.test(v)) return null; colors[k] = v.toLowerCase(); }
  const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n) : '';
  const name = str(o.name, 24); if (!name) return null;
  const id = (str(o.id, 40) || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'stil';
  const num = (v, lo, hi, d) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  const layer = l => (Array.isArray(l) ? l : []).slice(0, 6).map(d => {
    if (!d || typeof d !== 'object' || !SHAPES.includes(d.shape)) return null;
    const cols = (Array.isArray(d.colors) ? d.colors : []).filter(x => typeof x === 'string' && HEX.test(x)).slice(0, 8);
    if (!cols.length) return null;
    const sz = Array.isArray(d.size) ? d.size : [], ar = Array.isArray(d.area) ? d.area : [];
    const s0 = num(sz[0], 1, 300, 10), a0 = num(ar[0], 0, 1, 0);
    return { shape: d.shape, n: Math.round(num(d.n, 0, 150, 20)), size: [s0, Math.max(s0, num(sz[1], 1, 300, s0))], alpha: num(d.alpha, 0, 1, .5),
             colors: cols, area: [a0, Math.max(a0, num(ar[1], 0, 1, 1))], seed: Math.round(num(d.seed, 0, 1e9, 1)) };
  }).filter(Boolean);
  const st = { id, name, desc: str(o.desc, 140) || name, colors };
  const icon = [...str(o.icon, 8)].slice(0, 2).join(''); if (icon) st.icon = icon;
  if (typeof o.font === 'string' && FONTS.some(f => f.id === o.font)) st.font = o.font;
  const back = layer(o.deco && o.deco.back), onPhoto = layer(o.deco && o.deco.photo);
  if (back.length || onPhoto.length) st.deco = { back, photo: onPhoto };
  return st;
}
// Stil als Datei (*.imagistil) bzw. im Link: dieselben Daten mit Kennung des Formats
const styleData = st => ({ format: 'imagistil', version: 1, ...st });

// ---------- Layouts und Collagen ----------
// --- Layouts als Daten (Konzept „Vorlagen und Stile von Nutzern“, letzte Stufe) ---
// Ein Layout legt fest, wo Fotos, Titel und Text stehen – als reine Daten in Anteilen der Bildfläche (0 bis 1):
// { id, name, photos: [[x, y, Breite, Höhe]], radius (px), title: { x, y, w, size (px), lines, align },
//   text: { x, y, w, size, align, bottom, follow }, gen }. text.follow: der Text beginnt direkt unter dem Titel;
// text.bottom: bis dorthin darf er reichen. gen: die Einstellungen des Editors (nur damit er das Layout wieder
// öffnen kann). Eine Gruppe benutzt ein Layout über die Vorlagen-Kennung „lay:<id>“. Farben, Schrift und Schmuck
// kommen weiter vom Stil; sichere Zonen, Textfluss, Fußzeile und Wasserzeichen bleiben Sache der App.
const LAYOUTS = {};
const isLay = tpl => typeof tpl === 'string' && tpl.startsWith('lay:');
const layOf = tpl => isLay(tpl) ? LAYOUTS[tpl.slice(4)] : undefined;
const LAY_GEN = { n: [1, 2, 3, 4, 5, 6], order: ['ptx', 'tpx', 'txp'], share: ['s', 'm', 'l'], edge: ['pad', 'full'], radius: ['0', '30', '70'], align: ['left', 'center'], tsize: ['n', 'l'] };
function cleanLayout(o) {
  if (!o || typeof o !== 'object') return null;
  const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n) : '';
  const num = (v, lo, hi, d) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  const name = str(o.name, 24); if (!name) return null;
  const id = (str(o.id, 40) || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'layout';
  const photos = (Array.isArray(o.photos) ? o.photos : []).slice(0, 12)
    .map(c => Array.isArray(c) ? [num(c[0], 0, .95, 0), num(c[1], 0, .95, 0), num(c[2], .05, 1, .5), num(c[3], .05, 1, .5)] : null).filter(Boolean);
  const block = b => b && typeof b === 'object' ? { x: num(b.x, 0, .9, .08), y: num(b.y, 0, 1, .2), w: num(b.w, .1, 1, .84), align: b.align === 'center' ? 'center' : 'left' } : null;
  const title = block(o.title), text = block(o.text);
  if (title) { title.size = num(o.title.size, 40, 120, 80); title.lines = Math.round(num(o.title.lines, 1, 3, 2)); }
  if (text) { text.size = num(o.text.size, 30, 70, 44); text.bottom = num(o.text.bottom, 0, 1, 1); text.follow = o.text.follow === true; }
  if (!photos.length && !title && !text) return null;
  const lay = { id, name, photos, radius: num(o.radius, 0, 120, 30), title, text };
  if (o.gen && typeof o.gen === 'object') {
    const g = {};
    for (const k of Object.keys(LAY_GEN)) { if (!LAY_GEN[k].includes(o.gen[k])) { g.bad = 1; break; } g[k] = o.gen[k]; }
    if (!g.bad) { g.lay = Math.round(num(o.gen.lay, 0, 20, 0)); lay.gen = g; }
  }
  return lay;
}
// zeichnet eine Gruppe nach einem Layout; Titel und Text bleiben in den sicheren Zonen, egal was im Layout steht
function drawLayout(lay, p) {
  bgGradient(p);
  lay.photos.forEach(([x, y, w, h], i) => {
    const a = [x * W, y * H, Math.min(w, 1 - x) * W, Math.min(h, 1 - y) * H];
    if (photo(i)) place(photo(i), ...a, lay.radius); else placeholder(...a, lay.radius, p);
  });
  const top = SAFE_TOP - 40, bot = H - SAFE_BOTTOM - 40, t = lay.title, s = lay.text;
  let end = top;
  if (t) {
    const tw = Math.min(t.w, 1 - t.x) * W, y1 = Math.min(Math.max(t.y * H, top), bot - t.size * 1.14);
    // ab 2.4.0: Ein größerer Titel bleibt in seinen Zeilen und über dem, was unter ihm steht (Fotos, Text, freie Zone)
    const unter = Math.min(s ? s.follow ? Math.min(s.bottom * H, bot) - s.size * textWunsch() * 1.8 : s.y * H > y1 ? s.y * H : bot : bot,
      ...lay.photos.filter(f => f[1] * H > y1 && f[0] < t.x + tw / W && f[0] + f[2] > t.x).map(f => f[1] * H - 8));
    const kt = titelFaktor(800, t.size, tw, (n, k) => n <= t.lines && y1 + t.size * k * (.85 + (n - 1) * 1.14 + .3) <= unter), ts = mal(t.size, kt);
    const lh = ts * 1.14, y = Math.min(Math.max(t.y * H, top), bot - lh);
    end = y;
    if (state.title.trim()) {
      font(800, ts, 'head'); ctx.fillStyle = p.fg;
      end = titelBlock(t.x * W, y + ts * .85, tw, lh, t.lines, t.align) - lh + ts * .3;
    }
  }
  if (s) {
    const oben = g => Math.max(top, s.follow && t ? end + g * .4 : s.y * H), zeilen = g => Math.max(0, Math.floor((Math.min(s.bottom * H, bot) - oben(g)) / (g * 1.36)));
    const ss = mal(s.size, textFaktor(400, s.size, Math.min(s.w, 1 - s.x) * W, (n, k) => zeilen(s.size * k) > 0)), lh = ss * 1.36, y = oben(ss), max = zeilen(ss);
    font(400, ss, 'text'); ctx.fillStyle = p.fg; ctx.globalAlpha = .9;
    bodyBlock(state.text, s.x * W, y + ss, Math.min(s.w, 1 - s.x) * W, lh, max, s.align); ctx.globalAlpha = 1;
  }
  footerLine(p);
}
// baut aus den Einstellungen des Editors (gen) die Flächen eines Layouts
function buildLayout(id, name, g) {
  const r4 = v => Math.round(v * 10000) / 10000;
  const X = PAD / W, WW = 1 - 2 * X, top = (SAFE_TOP - 40) / H, bot = (H - SAFE_BOTTOM - 40) / H, full = g.edge === 'full';
  const share = { s: .36, m: .5, l: .62 }[g.share], tsize = g.tsize === 'l' ? 96 : 74, gap = 36 / H;
  const tH = tsize * 1.14 * 2 / H, pH0 = (bot - top) * share;
  const list = COLLAGES[g.n] || [], cells = g.n === 1 ? [[0, 0, 1, 1]] : (list[g.lay] || list[0]).c;
  let py, pH = pH0, title, text;
  if (g.order === 'ptx') {
    py = full ? 0 : top; if (full) pH = top + pH0;
    title = { y: py + pH + gap }; text = { y: py + pH + gap + tH, bottom: bot, follow: true };
  } else if (g.order === 'tpx') {
    title = { y: top + 10 / H }; py = top + 10 / H + tH + gap / 2;
    text = { y: py + pH + gap, bottom: bot, follow: false };
  } else {
    title = { y: top + 10 / H }; py = bot - pH;
    text = { y: top + 10 / H + tH, bottom: py - gap, follow: true };
  }
  const px = full ? 0 : X, pw = full ? 1 : WW, e = 1e-6, m = 9;   // m: halber Abstand zwischen den Fotos in px
  const photos = cells.map(([cx, cy, cw, ch]) => {
    const l = cx > e ? m / W : 0, r = cx + cw < 1 - e ? m / W : 0, o = cy > e ? m / H : 0, u = cy + ch < 1 - e ? m / H : 0;
    return [r4(px + cx * pw + l), r4(py + cy * pH + o), r4(cw * pw - l - r), r4(ch * pH - o - u)];
  });
  const blk = b => ({ x: r4(X), w: r4(WW), align: g.align, ...b, y: r4(b.y) });
  return cleanLayout({ id, name, photos, radius: full && g.n === 1 ? 0 : +g.radius, title: { ...blk(title), size: tsize, lines: 2 },
                       text: { ...blk(text), size: 44, bottom: r4(text.bottom) }, gen: { ...g } });
}

// Collage-Anordnungen je Fotozahl: Zellen als [x, y, Breite, Höhe] in Anteilen der Collagefläche
const T = 1 / 3;
const COLLAGES = {
  2: [
    { n:'Übereinander', c:[[0,0,1,.5],[0,.5,1,.5]] },
    { n:'Nebeneinander', c:[[0,0,.5,1],[.5,0,.5,1]] },
    { n:'Groß oben, schmal unten', c:[[0,0,1,.64],[0,.64,1,.36]] },
  ],
  3: [
    { n:'Groß oben, zwei unten', c:[[0,0,1,.55],[0,.55,.5,.45],[.5,.55,.5,.45]] },
    { n:'Groß links, zwei rechts', c:[[0,0,.6,1],[.6,0,.4,.5],[.6,.5,.4,.5]] },
    { n:'Zwei oben, groß unten', c:[[0,0,.5,.45],[.5,0,.5,.45],[0,.45,1,.55]] },
    { n:'Drei Streifen', c:[[0,0,1,T],[0,T,1,T],[0,2*T,1,T]] },
  ],
  4: [
    { n:'Raster 2 × 2', c:[[0,0,.5,.5],[.5,0,.5,.5],[0,.5,.5,.5],[.5,.5,.5,.5]] },
    { n:'Groß oben, drei unten', c:[[0,0,1,.62],[0,.62,T,.38],[T,.62,T,.38],[2*T,.62,T,.38]] },
    { n:'Groß links, drei rechts', c:[[0,0,.62,1],[.62,0,.38,T],[.62,T,.38,T],[.62,2*T,.38,T]] },
    { n:'Vier Streifen', c:[[0,0,1,.25],[0,.25,1,.25],[0,.5,1,.25],[0,.75,1,.25]] },
  ],
  5: [
    { n:'Zwei oben, drei unten', c:[[0,0,.5,.56],[.5,0,.5,.56],[0,.56,T,.44],[T,.56,T,.44],[2*T,.56,T,.44]] },
    { n:'Groß oben, vier unten', c:[[0,0,1,.44],[0,.44,.5,.28],[.5,.44,.5,.28],[0,.72,.5,.28],[.5,.72,.5,.28]] },
    { n:'Groß in der Mitte', c:[[0,0,.5,.28],[.5,0,.5,.28],[0,.28,1,.44],[0,.72,.5,.28],[.5,.72,.5,.28]] },
  ],
  6: [
    { n:'Raster 2 × 3', c:[[0,0,.5,T],[.5,0,.5,T],[0,T,.5,T],[.5,T,.5,T],[0,2*T,.5,T],[.5,2*T,.5,T]] },
    { n:'Raster 3 × 2', c:[[0,0,T,.5],[T,0,T,.5],[2*T,0,T,.5],[0,.5,T,.5],[T,.5,T,.5],[2*T,.5,T,.5]] },
    { n:'Groß oben, zwei, drei', c:[[0,0,1,.42],[0,.42,.5,.3],[.5,.42,.5,.3],[0,.72,T,.28],[T,.72,T,.28],[2*T,.72,T,.28]] },
  ],
};
// 7–12 Fotos: Anordnungen aus Reihen erzeugt, z. B. [2,3,2] = drei Reihen mit 2, 3 und 2 Fotos;
// eine Reihe mit nur einem Foto wird höher
function rowsLayout(counts) {
  const wt = counts.map(n => n === 1 ? 1.5 : 1), sum = wt.reduce((a, b) => a + b, 0), c = [];
  let y = 0;
  counts.forEach((n, r) => { const h = wt[r] / sum; for (let i = 0; i < n; i++) c.push([i / n, y, 1 / n, h]); y += h; });
  return { n: (counts[0] === 1 ? 'Groß oben, dann ' + counts.slice(1).join(' · ') : 'Reihen ' + counts.join(' · ')), c };
}
Object.entries({
  7: [[2,3,2],[1,3,3],[3,4],[2,2,3]], 8: [[2,3,3],[3,2,3],[2,2,2,2],[1,3,4]], 9: [[3,3,3],[2,3,4],[1,4,4],[2,2,2,3]],
  10: [[3,4,3],[2,3,3,2],[1,3,3,3],[2,2,2,2,2]], 11: [[3,4,4],[2,3,3,3],[1,3,3,4]], 12: [[3,3,3,3],[4,4,4],[2,3,4,3],[1,3,4,4]],
}).forEach(([n, list]) => { COLLAGES[n] = list.map(rowsLayout); });
// ---- Collagen mit beweglichen Linien (ab 2.2.0, Karte #212) ----
// Teilungsbaum einer Anordnung, reine Daten: Knoten { d: 'h' | 'v', a, b, k: [links/oben, rechts/unten] }, Blatt = Nummer des Fotos.
// d 'h': die Linie läuft waagerecht (oben | unten), a und b sind ihre Höhe am linken und rechten Rand der geteilten Fläche;
// d 'v': sie läuft senkrecht (links | rechts), a und b sind ihre Lage am oberen und unteren Rand. Anteile 0–1, a ≠ b heißt schräg.
// Jede Fläche bleibt ein Viereck (Ecken: links oben, rechts oben, rechts unten, links unten).
// Neue Anordnungen stehen immer hinten (die Nummer wird gespeichert) und haben t (Baum), art ('gerade' | 'schraeg') und c (gerade
// Rechtecke als Ersatz für alle, die nur c kennen). Bei den älteren errechnet collageBaum() den Baum aus c.
const zwischen = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const EINHEIT = [[0, 0], [1, 0], [1, 1], [0, 1]];
// mehrere Streifen nebeneinander (d 'v') oder übereinander ('h'): gew = Gewichte, s = Schräge jeder Linie, zick = abwechselnd
function streifenBaum(d, gew, kinder, s, zick) {
  const sum = gew.reduce((x, y) => x + y, 0), m = gew.length, s0 = Math.sign(s) * Math.min(Math.abs(s), .2 * Math.min(...gew) / sum), g = [];
  let t = 0;
  for (let i = 0; i < m - 1; i++) { t += gew[i] / sum; const k = zick && i % 2 ? -s0 : s0; g.push([t + k, t - k]); }
  const bau = (i, A, B) => i === m - 1 ? kinder[i] : { d, a: (g[i][0] - A) / (1 - A), b: (g[i][1] - B) / (1 - B), k: [kinder[i], bau(i + 1, g[i][0], g[i][1])] };
  return bau(0, 0, 0);
}
// d 'h': Reihen, 'v': Spalten; zahlen = Fotos je Reihe bzw. Spalte (ein einzelnes Foto bekommt mehr Platz, wie bei rowsLayout)
function streifenLayout(n, art, d, zahlen, s = 0, v = 0, zick = false) {
  let i = 0;
  const kinder = zahlen.map(k => streifenBaum(d === 'h' ? 'v' : 'h', Array(k).fill(1), Array.from({ length: k }, () => i++), v, zick));
  const t = streifenBaum(d, zahlen.map(k => k === 1 ? 1.5 : 1), kinder, s, zick);
  return { n: n + ' ' + zahlen.join(' · '), art, c: collageZellen(t), t };
}
// gerade Rechtecke [x, y, Breite, Höhe] zu einem Baum: jede Linie in die Mitte ihrer beiden Enden gelegt
function collageZellen(t) {
  const c = [];
  (function geh(k, x, y, w, h) {
    if (typeof k === 'number') { c[k] = [x, y, w, h]; return; }
    const m = (k.a + k.b) / 2;
    if (k.d === 'h') { geh(k.k[0], x, y, w, h * m); geh(k.k[1], x, y + h * m, w, h * (1 - m)); }
    else { geh(k.k[0], x, y, w * m, h); geh(k.k[1], x + w * m, y, w * (1 - m), h); }
  })(t, 0, 0, 1, 1);
  return c;
}
Object.values(COLLAGES).forEach(l => l.forEach(e => { e.art = 'gerade'; }));
Object.entries({
  2: [[], [[[1, 1], .07], [[1, 1], -.07]], [[1, 1], .09]],
  3: [[[1, 1, 1], [2, 1]], [[[1, 2], .05, .06], [[1, 1, 1], .05], [[1, 1, 1], .05, 0, 1]], [[1, 2], .06, .05]],
  4: [[[1, 2, 1], [3, 1]], [[[2, 2], .05, .06], [[1, 2, 1], .05, .06, 1], [[1, 3], 0, .05]], [[2, 2], .06, .05]],
  5: [[[2, 3], [1, 2, 2], [2, 1, 2]], [[[2, 3], .05, .05], [[2, 1, 2], .05, .06, 1], [[3, 2], 0, .05]], [[2, 3], .06, .05]],
  6: [[[1, 2, 3], [1, 3, 2]], [[[2, 2, 2], .04, .06], [[1, 2, 3], .04, .05, 1], [[3, 3], 0, .05]], [[3, 3], .06, .04]],
  7: [[[2, 3, 2], [3, 4], [1, 3, 3]], [[[2, 3, 2], .04, .05], [[2, 3, 2], .04, .05, 1], [[1, 3, 3], 0, .05]], [[3, 4], .06, .04]],
  8: [[[2, 3, 3], [3, 2, 3]], [[[2, 3, 3], .04, .05], [[3, 2, 3], .04, .05, 1], [[2, 3, 3], 0, .05]], [[4, 4], .06, .03]],
  9: [[[2, 3, 4], [1, 4, 4]], [[[3, 3, 3], .04, .05], [[2, 3, 4], .04, .04, 1], [[3, 3, 3], 0, .05]], [[3, 3, 3], .05, .04]],
  10: [[[3, 4, 3], [2, 4, 4]], [[[3, 4, 3], .04, .04], [[2, 3, 3, 2], .035, .05, 1], [[3, 4, 3], 0, .04]], [[3, 4, 3], .05, .03]],
  11: [[[3, 4, 4], [4, 3, 4]], [[[3, 4, 4], .04, .04], [[2, 3, 3, 3], .035, .05, 1], [[4, 3, 4], 0, .04]], [[3, 4, 4], .05, .03]],
  12: [[[3, 5, 4], [2, 3, 4, 3]], [[[3, 3, 3, 3], .035, .05], [[4, 4, 4], .04, .04, 1], [[4, 4, 4], 0, .04]], [[4, 4, 4], .05, .03]],
}).forEach(([n, [gerade, reihen, spalte]]) => {
  gerade.forEach(z => COLLAGES[n].push(streifenLayout('Spalten', 'gerade', 'v', z)));
  reihen.forEach(([z, s, v, zick]) => COLLAGES[n].push(streifenLayout(zick ? 'Zickzack' : s ? s < 0 ? 'Schräge Reihen, andersherum' : 'Schräge Reihen' : 'Fächer', 'schraeg', 'h', z, s, v, !!zick)));
  COLLAGES[n].push(streifenLayout('Schräge Spalten', 'schraeg', 'v', ...spalte));
});
// Baum einer Anordnung (ein Eintrag aus COLLAGES); ohne t aus c errechnet: zuerst Linien über die ganze Breite, dann über die ganze Höhe
const baumMerk = new WeakMap();
function collageBaum(eintrag) {
  if (eintrag.t) return eintrag.t;
  if (baumMerk.has(eintrag)) return baumMerk.get(eintrag);
  const c = eintrag.c, e = 1e-6;
  const geh = l => {
    if (l.length === 1) return l[0];
    for (const [d, p, g] of [['h', 1, 3], ['v', 0, 2]]) {
      const von = Math.min(...l.map(i => c[i][p])), bis = Math.max(...l.map(i => c[i][p] + c[i][g]));
      const schnitte = [...new Set(l.map(i => c[i][p]))].filter(s => s > von + e && l.every(i => c[i][p] >= s - e || c[i][p] + c[i][g] <= s + e)).sort((x, y) => x - y);
      if (!schnitte.length) continue;
      const s = schnitte[0], m = (s - von) / (bis - von);
      return { d, a: m, b: m, k: [geh(l.filter(i => c[i][p] < s - e)), geh(l.filter(i => c[i][p] >= s - e))] };
    }
    throw new Error('vorlagen: Anordnung lässt sich nicht in Linien zerlegen');
  };
  const t = geh(c.map((_, i) => i));
  baumMerk.set(eintrag, t);
  return t;
}
// Baum über dem Viereck P ausrechnen: felder [{ i, ecken, innen: [oben, rechts, unten, links] (Kante liegt an einer Linie) }] und
// linien [{ nr, art, a, b, von, bis, ecken (die geteilte Fläche), eigen }]; nr zählt vom Stamm aus (erst die Linie, dann ihre Teile).
// eigene = [[a, b] | null, …] ersetzt die Lage der Linie mit dieser Nummer
function collageRechnen(baum, P, eigene) {
  const felder = [], linien = [];
  if (baum == null) return { felder, linien };                          // ab 2.5.0: alle Fotos liegen lose
  (function geh(k, P, innen) {
    if (typeof k === 'number') { felder.push({ i: k, ecken: P, innen }); return; }
    const nr = k.nr === undefined ? linien.length : k.nr, e = eigene && eigene[nr], a = e ? e[0] : k.a, b = e ? e[1] : k.b, [o, r, u, l] = innen;
    const h = k.d === 'h', von = h ? zwischen(P[0], P[3], a) : zwischen(P[0], P[1], a), bis = h ? zwischen(P[1], P[2], b) : zwischen(P[3], P[2], b);
    linien.push({ nr, art: k.d, a, b, von, bis, ecken: P, eigen: !!e });
    if (h) { geh(k.k[0], [P[0], P[1], bis, von], [o, r, true, l]); geh(k.k[1], [von, bis, P[2], P[3]], [true, r, u, l]); }
    else { geh(k.k[0], [P[0], von, bis, P[3]], [o, true, u, l]); geh(k.k[1], [von, P[1], P[2], bis], [o, r, u, true]); }
  })(baum, P, [false, false, false, false]);
  return { felder, linien };
}
// Vierecke einer Anordnung in Anteilen der Collagefläche, z. B. für Schemabilder: [[4 Ecken von Foto 0], [Foto 1], …]
function collageVierecke(eintrag, eigene) {
  const aus = [];
  collageRechnen(collageBaum(eintrag), EINHEIT, eigene).felder.forEach(f => { aus[f.i] = f.ecken; });
  return aus;
}
const kante = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
// wie dick ein Viereck an der schmalsten Stelle etwa ist
function dicke(P) {
  const k = P.map((p, i) => kante(p, P[(i + 1) % 4]));
  let f = 0; P.forEach((p, i) => { const q = P[(i + 1) % 4]; f += p[0] * q[1] - q[0] * p[1]; });
  return Math.min(...k, Math.abs(f) / 2 / (Math.max(...k) || 1));
}
// ---- Formen je Foto und Fotos obendrauf (ab 2.5.0, Karte #212) ----
// Eine Form ist eine Liste von Umrissen (Punkte im Kasten −0,5 bis 0,5), der erste ist der äußere. Zahlen und Buchstaben stehen unter dem
// Zeichen selbst ('0' bis '9', 'A' bis 'Z', 'Ä', 'Ö', 'Ü'); sie behalten ihr Seitenverhältnis. 'feld' = keine Form, die ganze Fläche.
const FORMEN = [
  { id: 'feld', name: 'Rechteck' }, { id: 'kreis', name: 'Kreis' }, { id: 'herz', name: 'Herz' }, { id: 'wabe', name: 'Wabe' }, { id: 'bogen', name: 'Bogen' },
  { id: 'stern', name: 'Stern' }, { id: 'bluete', name: 'Blüte' }, { id: 'blatt', name: 'Blatt' }, { id: 'puzzle', name: 'Puzzleteil' },
];
// Umrisse von Inter 800 (SIL Open Font License, siehe LIZENZEN-schriften.txt): [Breite durch Höhe, Pfad im Kasten 0 bis 1000]
const ZEICHEN = {
  0: [0.818, 'M500 1000Q343 1000 231 941Q120 881 60 770Q0 658 0 501Q0 343 60 231Q120 119 231 59Q343 0 500 0Q657 0 770 60Q882 120 941 231Q1000 343 1000 501Q1000 658 941 770Q882 881 770 941Q658 1000 500 1000M500 811Q568 811 615 775Q661 739 686 670Q710 601 710 501Q710 400 686 330Q661 261 615 224Q568 188 501 188Q433 188 386 224Q339 261 315 330Q291 400 291 501Q291 601 315 670Q339 739 386 775Q433 811 500 811'],
  1: [0.468, 'M1000 0L1000 1000L495 1000L495 206L481 206L0 361L0 153L476 0'],
  2: [0.740, 'M18 1000L18 832L503 515Q558 478 597 447Q636 415 657 384Q677 353 677 315Q677 274 653 245Q628 215 585 199Q543 183 487 183Q431 183 389 200Q347 217 324 248Q301 280 301 325L0 325Q0 225 61 152Q123 79 233 40Q343 0 488 0Q639 0 750 37Q861 75 922 142Q983 209 983 297Q983 354 953 408Q923 463 845 530Q767 598 622 691L456 805L456 811L1000 811L1000 1000'],
  3: [0.767, 'M495 1000Q351 1000 240 962Q129 924 65 857Q1 790 0 703L302 703Q303 735 329 759Q354 784 398 798Q442 812 497 812Q553 812 595 797Q637 782 661 755Q685 729 685 693Q685 658 659 631Q633 605 585 589Q537 574 472 574L348 574L348 409L472 409Q528 409 572 394Q615 379 639 353Q664 327 664 293Q664 259 643 234Q622 209 585 195Q548 181 498 181Q446 181 405 195Q363 209 338 234Q313 259 313 293L25 293Q26 207 87 141Q149 75 256 37Q363 0 499 0Q634 0 737 37Q840 73 897 136Q954 199 954 278Q954 359 885 413Q815 467 705 480L705 487Q802 495 868 526Q934 556 967 604Q1000 651 1000 711Q1000 795 936 860Q871 926 757 963Q643 1000 495 1000'],
  4: [0.830, 'M0 833L0 648L495 0L693 0L693 252L578 252L284 638L284 646L1000 646L1000 833M581 1000L581 777L587 695L587 0L855 0L855 1000'],
  5: [0.752, 'M496 1000Q352 1000 241 961Q130 923 66 855Q3 787 0 699L303 699Q304 734 330 762Q357 789 400 804Q444 819 496 819Q555 819 602 799Q648 779 674 743Q700 707 700 660Q700 611 673 575Q647 538 600 518Q554 498 493 498Q435 498 384 517Q333 536 306 569L31 530L88 0L924 0L924 189L344 189L314 424L321 424Q355 383 427 358Q499 332 591 332Q679 332 754 355Q828 379 884 422Q939 465 970 524Q1000 583 1000 654Q1000 755 937 833Q874 911 761 956Q647 1000 496 1000'],
  6: [0.778, 'M518 1000Q416 1000 323 974Q230 948 157 892Q85 835 42 743Q0 650 0 518Q0 397 37 301Q74 205 143 138Q212 71 309 35Q406 0 524 0Q655 0 754 40Q854 79 914 145Q975 212 986 293L694 293Q681 246 635 222Q589 197 524 197Q447 197 395 233Q344 268 319 332Q293 397 293 485L301 485Q327 441 375 410Q422 378 485 362Q548 345 617 345Q730 345 816 385Q902 425 951 496Q1000 567 1000 657Q1000 758 939 836Q877 913 769 957Q661 1000 518 1000M516 822Q573 822 617 801Q661 780 687 745Q713 709 713 664Q713 620 687 584Q662 548 618 528Q573 507 516 507Q475 507 440 519Q404 531 377 553Q350 575 335 603Q321 631 321 665Q321 708 346 744Q371 780 416 801Q460 822 516 822'],
  7: [0.719, 'M95 1000L658 198L658 192L0 192L0 0L1000 0L1000 194L435 1000'],
  8: [0.782, 'M499 1000Q355 1000 242 964Q130 927 65 865Q0 803 0 724Q0 663 37 613Q74 563 138 529Q201 495 278 485L278 479Q176 463 111 403Q45 343 45 263Q45 187 104 128Q163 69 266 34Q369 0 499 0Q630 0 733 34Q836 69 895 128Q955 188 955 263Q955 343 889 403Q823 463 722 479L722 485Q799 495 862 529Q926 563 963 613Q1000 663 1000 724Q1000 803 935 865Q870 927 758 964Q645 1000 499 1000M499 836Q556 836 599 819Q641 803 666 773Q690 743 690 705Q690 666 665 637Q640 607 598 590Q555 573 499 573Q445 573 402 590Q360 607 335 636Q310 666 310 705Q310 743 334 773Q358 802 401 819Q444 836 499 836M499 409Q548 409 585 393Q622 378 644 351Q666 324 666 289Q666 254 644 227Q623 201 586 186Q548 171 499 171Q452 171 414 186Q376 201 355 227Q334 254 334 289Q334 324 355 351Q376 378 414 393Q452 409 499 409'],
  9: [0.775, 'M476 1000Q346 1000 246 960Q146 921 86 854Q26 786 14 705L306 705Q320 752 366 778Q411 803 476 803Q553 803 605 768Q657 732 682 667Q707 602 707 515L699 515Q674 558 626 589Q578 620 516 637Q453 654 384 654Q271 654 185 614Q98 574 49 503Q0 433 0 343Q0 242 61 164Q123 87 231 43Q340 -1 483 0Q585 0 678 26Q771 52 843 109Q915 165 958 257Q1000 350 1000 482Q1000 603 963 699Q926 794 857 862Q788 929 692 965Q595 1000 476 1000M484 492Q526 492 562 480Q598 468 624 447Q651 425 665 397Q680 368 680 335Q680 292 655 257Q630 221 586 201Q542 180 484 180Q429 180 384 200Q339 221 314 256Q288 292 288 336Q288 381 314 416Q339 451 383 472Q427 492 484 492'],
  A: [0.995, 'M0 1000L335 0L655 0L1000 1000L733 1000L593 563Q559 454 528 331Q497 207 465 75L518 75Q488 208 460 331Q431 454 399 563L265 1000M228 787L228 606L773 606L773 787'],
  B: [0.793, 'M0 1000L0 0L523 0Q664 0 760 32Q855 64 903 121Q951 178 951 254Q951 311 921 355Q891 400 838 429Q785 458 716 470L716 481Q792 483 856 512Q921 542 961 595Q1000 648 1000 721Q1000 801 949 864Q898 928 800 964Q703 1000 562 1000M299 809L492 809Q593 809 641 778Q688 748 688 694Q688 655 666 626Q643 597 600 582Q557 566 498 566L299 566M299 412L472 412Q522 412 562 399Q601 385 624 360Q646 335 646 299Q646 248 600 219Q555 189 478 189L299 189'],
  C: [0.892, 'M517 1000Q370 1000 253 942Q136 884 68 772Q0 660 0 501Q0 340 69 228Q137 116 254 58Q372 0 517 0Q614 0 697 24Q780 48 844 93Q908 139 948 206Q988 272 999 357L738 357Q731 321 713 292Q696 264 668 244Q641 224 604 213Q567 203 523 203Q444 203 385 238Q327 273 296 340Q265 406 265 501Q265 598 297 664Q328 731 386 764Q444 797 522 797Q566 797 603 787Q639 776 667 756Q695 736 713 708Q732 679 738 643L1000 643Q993 708 958 772Q924 835 863 887Q801 939 715 969Q628 1000 517 1000'],
  D: [0.860, 'M428 1000L119 1000L119 797L416 797Q516 797 585 768Q654 740 689 674Q724 608 724 500Q724 392 689 327Q653 261 584 232Q514 203 412 203L113 203L113 0L428 0Q605 0 733 60Q861 120 931 232Q1000 344 1000 500Q1000 656 931 768Q862 881 733 940Q605 1000 428 1000M276 0L276 1000L0 1000L0 0'],
  E: [0.694, 'M0 1000L0 0L1000 0L1000 193L341 193L341 400L948 400L948 589L341 589L341 807L999 807L999 1000'],
  F: [0.680, 'M0 1000L0 0L1000 0L1000 193L348 193L348 447L936 447L936 636L348 636L348 1000'],
  G: [0.896, 'M522 1000Q367 1000 249 940Q132 879 66 767Q0 656 0 502Q0 342 70 230Q139 118 256 59Q373 0 519 0Q613 0 693 24Q774 48 837 93Q900 137 939 198Q978 258 988 331L728 331Q718 301 701 277Q683 253 656 236Q630 220 597 211Q564 203 523 203Q444 203 385 237Q327 272 295 338Q263 405 263 499Q263 593 294 660Q325 727 384 762Q442 797 524 797Q597 797 648 776Q699 754 725 714Q751 674 751 620L800 625L534 625L534 456L1000 456L1000 584Q1000 714 939 808Q877 901 769 950Q661 1000 522 1000'],
  H: [0.872, 'M0 1000L0 0L272 0L272 393L729 393L729 0L1000 0L1000 1000L729 1000L729 586L272 586L272 1000'],
  I: [0.237, 'M1000 0L1000 1000L0 1000L0 0'],
  J: [0.687, 'M503 1000Q266 1000 133 918Q0 836 0 685L0 625L340 625L340 689Q340 752 383 783Q427 815 503 815Q579 815 622 783Q665 752 665 687L665 0L1000 0L1000 683Q1000 836 869 918Q738 1000 503 1000'],
  K: [0.904, 'M197 798L197 591Q229 532 260 483Q291 434 330 385Q369 335 423 273L670 0L984 0L520 501L496 493M0 1000L0 0L262 0L262 246L257 516L262 632L262 1000M692 1000L393 572L558 397L1000 1000'],
  L: [0.655, 'M0 1000L0 0L362 0L362 807L1000 807L1000 1000'],
  M: [1.141, 'M0 1000L0 0L324 0L435 389Q445 425 457 484Q469 542 481 609Q494 677 504 739Q514 801 521 846L481 846Q488 802 498 740Q508 677 520 610Q532 542 544 484Q556 426 566 389L676 0L1000 0L1000 1000L791 1000L791 569Q791 536 792 483Q794 430 795 368Q796 307 798 244Q799 181 799 127L812 127Q801 187 787 250Q774 314 760 374Q746 435 733 485Q721 536 712 569L587 1000L414 1000L287 569Q278 536 265 486Q252 436 238 375Q224 315 210 251Q196 187 184 127L199 127Q200 180 201 242Q202 305 204 367Q205 430 207 482Q208 535 208 569L208 1000'],
  N: [0.897, 'M0 1000L0 0L290 0L602 452Q632 497 661 545Q689 593 718 651Q746 709 775 785L751 785Q746 730 741 663Q737 596 733 533Q729 469 729 426L729 0L1000 0L1000 1000L709 1000L424 586Q385 529 354 478Q323 427 292 367Q261 307 219 227L250 227Q255 299 260 367Q265 435 268 492Q271 548 271 586L271 1000'],
  O: [0.927, 'M501 1000Q359 1000 246 942Q133 884 66 772Q0 660 0 501Q0 340 66 228Q133 116 246 58Q359 0 501 0Q642 0 755 58Q868 116 934 228Q1000 340 1000 501Q1000 661 934 773Q868 884 755 942Q642 1000 501 1000M501 797Q577 797 632 763Q687 729 717 663Q746 597 746 501Q746 404 717 337Q687 271 632 237Q577 203 501 203Q424 203 369 237Q314 271 284 338Q255 404 255 501Q255 597 284 663Q314 729 369 763Q424 797 501 797'],
  P: [0.774, 'M0 1000L0 0L529 0Q675 0 781 44Q886 87 943 165Q1000 243 1000 346Q1000 449 942 526Q884 602 776 645Q669 688 520 688L193 688L193 501L465 501Q537 501 585 481Q634 462 658 427Q683 392 683 346Q683 299 658 264Q634 230 585 211Q536 192 464 192L306 192L306 1000'],
  Q: [0.873, 'M424 602L625 602L715 700L825 810L1000 1000L775 1000L652 872L582 783M500 940Q358 940 245 886Q132 831 66 726Q0 621 0 471Q0 320 66 215Q132 109 245 55Q358 0 500 0Q641 0 754 55Q867 109 933 215Q999 320 999 471Q999 621 933 726Q867 832 754 886Q641 940 500 940M500 750Q576 750 631 718Q686 686 715 624Q745 561 745 471Q745 380 715 317Q686 254 631 222Q576 191 500 191Q423 191 368 223Q313 255 284 317Q254 380 254 471Q254 561 284 623Q313 685 368 718Q423 750 500 750'],
  R: [0.809, 'M0 1000L0 0L506 0Q646 0 747 41Q848 81 902 156Q957 230 957 332Q957 435 901 508Q846 581 743 618Q640 656 498 656L175 656L175 468L445 468Q514 468 560 454Q606 439 629 409Q653 379 653 332Q653 285 629 254Q606 223 559 208Q513 192 444 192L293 192L293 1000M679 1000L378 543L691 543L1000 1000'],
  S: [0.790, 'M512 1000Q358 1000 244 963Q130 927 66 852Q2 778 0 665L281 665Q285 712 313 744Q342 776 392 792Q442 808 509 808Q570 808 613 795Q657 782 681 759Q704 735 704 704Q704 676 683 656Q661 637 617 622Q573 607 505 595L374 571Q214 542 123 476Q32 411 32 301Q32 211 94 143Q156 75 264 38Q373 0 512 0Q656 0 761 38Q866 76 924 145Q982 213 983 303L703 303Q697 250 648 221Q599 192 512 192Q454 192 414 204Q374 216 354 237Q334 258 334 286Q334 316 357 336Q379 357 421 371Q462 384 517 394L623 414Q713 429 783 455Q853 480 901 516Q950 552 975 599Q1000 646 1000 705Q1000 797 942 863Q883 929 774 965Q666 1000 512 1000'],
  T: [0.842, 'M0 193L0 0L1000 0L1000 193L640 193L640 1000L360 1000L360 193'],
  U: [0.833, 'M500 1000Q350 1000 237 955Q125 911 62 829Q0 747 0 637L0 0L281 0L281 618Q281 669 309 710Q337 750 385 773Q434 796 500 796Q565 796 615 773Q664 750 692 710Q719 669 719 618L719 0L1000 0L1000 637Q1000 747 937 829Q874 911 762 955Q649 1000 500 1000'],
  V: [0.995, 'M345 1000L0 0L268 0L408 437Q441 546 471 665Q502 785 533 917L481 917Q511 784 540 665Q570 546 601 437L735 0L1000 0L664 1000'],
  W: [1.392, 'M192 1000L0 0L189 0L259 442Q270 509 278 588Q287 666 295 744Q303 822 311 892L280 892Q289 822 298 744Q307 666 316 588Q326 509 338 442L414 0L587 0L662 442Q674 509 684 588Q693 666 702 744Q711 822 720 892L688 892Q697 822 705 744Q713 666 722 588Q730 509 741 442L811 0L1000 0L808 1000L615 1000L531 538Q514 444 504 333Q493 223 478 114L522 114Q505 221 496 331Q487 440 469 538L385 1000'],
  X: [0.981, 'M0 1000L429 401L429 581L36 0L316 0L413 150Q444 197 464 238Q484 279 500 315Q517 352 537 388L468 388Q489 352 505 315Q522 279 542 238Q563 197 593 150L693 0L965 0L582 568L582 398L1000 1000L713 1000L586 809Q558 766 541 737Q525 707 512 682Q500 657 482 628L517 628Q500 656 487 682Q474 707 458 737Q441 766 412 809L280 1000'],
  Y: [0.970, 'M383 1000L383 638L0 0L286 0L448 307Q472 351 490 396Q509 441 528 501L485 501Q503 440 520 395Q538 350 561 307L715 0L1000 0L626 638L626 1000'],
  Z: [0.788, 'M1 1000L1 864L494 329Q545 273 608 218Q670 162 734 107L755 184Q667 191 579 192Q491 193 402 193L0 193L0 0L999 0L999 136L515 662Q462 719 397 777Q331 835 265 893L244 816Q339 809 432 808Q526 807 619 807L1000 807L1000 1000'],
  Ä: [0.762, 'M0 1000L335 234L655 234L1000 1000L733 1000L593 665Q559 582 528 487Q497 393 465 292L518 292Q488 394 460 488Q431 582 399 665L265 1000M228 837L228 698L773 698L773 837M650 161Q605 161 573 138Q540 114 540 81Q540 47 573 24Q605 0 650 0Q696 0 728 24Q760 47 760 81Q760 114 728 138Q696 161 650 161M345 161Q300 161 268 138Q235 114 235 81Q235 47 268 24Q300 0 345 0Q391 0 423 24Q455 47 455 81Q455 114 423 138Q391 161 345 161'],
  Ö: [0.721, 'M501 1000Q359 1000 246 955Q133 909 66 822Q0 736 0 611Q0 486 66 399Q133 312 246 267Q359 222 501 222Q642 222 755 267Q868 312 934 399Q1000 486 1000 611Q1000 736 934 823Q868 910 755 955Q642 1000 501 1000M501 842Q577 842 632 816Q687 789 717 738Q746 686 746 611Q746 536 717 484Q687 432 632 406Q577 379 501 379Q424 379 369 406Q314 433 284 484Q255 536 255 611Q255 686 284 738Q314 789 369 816Q424 842 501 842M660 160Q613 160 579 136Q545 113 545 80Q545 47 579 23Q613 0 660 0Q707 0 741 23Q774 47 774 80Q774 113 741 136Q707 160 660 160M341 160Q293 160 260 136Q226 113 226 80Q226 47 260 23Q293 0 341 0Q389 0 422 23Q456 47 456 80Q456 113 422 136Q389 160 341 160'],
  Ü: [0.640, 'M500 1000Q350 1000 237 966Q125 931 62 868Q0 806 0 721L0 232L281 232L281 706Q281 746 309 777Q337 808 385 826Q434 843 500 843Q565 843 615 826Q664 808 692 777Q719 746 719 706L719 232L1000 232L1000 721Q1000 806 937 868Q874 931 762 966Q649 1000 500 1000M679 160Q626 160 588 136Q550 113 550 80Q550 47 588 23Q626 0 679 0Q733 0 770 23Q808 47 808 80Q808 113 770 136Q733 160 679 160M320 160Q266 160 228 136Q190 113 190 80Q190 47 228 23Q266 0 320 0Q373 0 411 23Q449 47 449 80Q449 113 411 136Q373 160 320 160'],
};
const FORM_WEG = {
  feld: s => s.weg('M', -.5, -.5).weg('L', .5, -.5).weg('L', .5, .5).weg('L', -.5, .5),
  kreis: s => s.bogen(0, 0, .5, 0, 360),
  herz: s => s.weg('M', 0, -.24).weg('C', -.12, -.58, -.56, -.52, -.5, -.12).weg('C', -.46, .16, -.16, .32, 0, .5).weg('C', .16, .32, .46, .16, .5, -.12).weg('C', .56, -.52, .12, -.58, 0, -.24),
  wabe: s => { for (let i = 0; i < 6; i++) s.weg('L', .5 * Math.cos(i * Math.PI / 3), .5 * Math.sin(i * Math.PI / 3)); },
  bogen: s => s.weg('M', -.42, .5).bogen(0, -.08, .42, 180, 360).weg('L', .42, .5),
  stern: s => { for (let i = 0; i < 10; i++) { const r = i % 2 ? .27 : .52, w = i * Math.PI / 5 - Math.PI / 2; s.weg('L', r * Math.cos(w), r * Math.sin(w) + .03); } },
  bluete: s => { for (let i = 0; i < 120; i++) { const w = i * Math.PI / 60, r = .42 + .08 * Math.cos(6 * w); s.weg('L', r * Math.cos(w), r * Math.sin(w)); } },
  blatt: s => s.weg('M', -.5, -.5).weg('L', .05, -.5).weg('Q', .5, -.5, .5, -.05).weg('L', .5, .5).weg('L', -.05, .5).weg('Q', -.5, .5, -.5, .05),
  // zwei Nasen (oben, rechts) und zwei Mulden (unten, links)
  puzzle: s => s.weg('M', -.5, -.28).bogen(-.11, -.37, .13, 136, 404).weg('L', .28, -.28).bogen(.37, .11, .13, -134, 134).weg('L', .28, .5).bogen(-.11, .41, .13, 44, -224).weg('L', -.5, .5).bogen(-.41, .11, .13, 134, -134),
};
const istForm = id => typeof id === 'string' && (Object.prototype.hasOwnProperty.call(FORM_WEG, id) || Object.prototype.hasOwnProperty.call(ZEICHEN, id));
const formMerk = new Map();
function formUmrisse(id) {
  if (formMerk.has(id)) return formMerk.get(id);
  const alle = []; let l = null;
  const s = {
    weg(art, ...p) {
      if (art === 'M' || !l) alle.push(l = []);
      const a = l[l.length - 1], n = p.length, x = p[n - 2], y = p[n - 1];
      if (art === 'M' || art === 'L') l.push([x, y]);
      else for (let i = 1, m = art === 'C' ? 40 : 12; i <= m; i++) {
        const t = i / m, u = 1 - t;
        l.push([0, 1].map(k => art === 'C' ? u * u * u * a[k] + 3 * u * u * t * p[k] + 3 * u * t * t * p[2 + k] + t * t * t * p[4 + k] : u * u * a[k] + 2 * u * t * p[k] + t * t * p[2 + k]));
      }
      return s;
    },
    bogen(x, y, r, von, bis) { const m = Math.ceil(Math.abs(bis - von) / 3); for (let i = 0; i <= m; i++) { const w = (von + (bis - von) * i / m) * Math.PI / 180; s.weg('L', x + r * Math.cos(w), y + r * Math.sin(w)); } return s; },
  };
  if (Object.prototype.hasOwnProperty.call(ZEICHEN, id)) for (const [, art, z] of ZEICHEN[id][1].matchAll(/([MLCQ])([^MLCQ]*)/g)) s.weg(art, ...z.trim().split(' ').map(v => v / 1000 - .5));
  else (FORM_WEG[id] || FORM_WEG.feld)(s);
  formMerk.set(id, alle);
  return alle;
}
// Breite und Höhe der Form in einem Kasten b × h: Zahlen und Buchstaben behalten ihr Seitenverhältnis, alles andere füllt ihn
function formMass(id, b, h) {
  const v = Object.prototype.hasOwnProperty.call(ZEICHEN, id) ? ZEICHEN[id][0] : 0;
  return !v ? [b, h] : b / h > v ? [h * v, h] : [b, b / v];
}
// Form als SVG-Pfad in einem Kasten b × h um die Mitte x, y (für Knöpfe und Schemabilder)
function formSvg(id, x, y, b, h, grad = 0) {
  const [w, k] = formMass(id, b, h), c = Math.cos(grad * Math.PI / 180), s = Math.sin(grad * Math.PI / 180), r = v => Math.round(v * 100) / 100;
  return formUmrisse(id).map(l => 'M' + l.map(([u, v]) => r(x + u * w * c - v * k * s) + ' ' + r(y + u * w * s + v * k * c)).join('L') + 'Z').join('');
}
// Pfad einer Form der Größe w × h um (0, 0)
function formPfad(id, w, h) {
  ctx.beginPath();
  formUmrisse(id).forEach(l => { l.forEach(([u, v], i) => i ? ctx.lineTo(u * w, v * h) : ctx.moveTo(u * w, v * h)); ctx.closePath(); });
}
// Anordnungen mit Formen und losen Fotos. Sie stehen absichtlich nicht in COLLAGES: Ihre Nummern (lay) beginnen bei COLLAGE_FORMEN_AB, und
// nur wer collageFormen(n) anzeigt, bietet sie an. Eintrag wie in COLLAGES, dazu nr, frei: [{ i, x, y (Mitte als Anteil der Fotofläche),
// s (Größe), q (Höhe durch Breite), r (Grad), form }] und karte (weißer Rand wie bei Abzügen). t: Baum der übrigen Fotos oder null.
const COLLAGE_FORMEN_AB = 100, formenMerk = {};
function collageFormen(n) {
  if (!Object.prototype.hasOwnProperty.call(COLLAGES, n)) return [];
  n = +n;
  if (formenMerk[n]) return formenMerk[n];
  const AUF = { 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [2, 2, 2], 7: [2, 3, 2], 8: [2, 3, 3], 9: [3, 3, 3], 10: [3, 4, 3], 11: [3, 4, 4], 12: [3, 3, 3, 3] }[n];
  const plaetze = AUF.flatMap((m, r) => Array.from({ length: m }, (_, i) => [(i + .5) / m, (r + .5) / AUF.length, m, AUF.length]));
  const c = streifenLayout('', 'gerade', 'h', AUF).c, name = f => FORMEN.find(x => x.id === f).name, liste = [];
  const rund = o => { for (const k in o) if (typeof o[k] === 'number') o[k] = Math.round(o[k] * 1e4) / 1e4; return o; };
  const dazu = o => liste.push(Object.assign({ c, t: null, nr: COLLAGE_FORMEN_AB + liste.length }, o));
  ['kreis', 'herz', 'wabe', 'bogen', 'bluete', ['kreis', 'stern', 'herz', 'wabe']].forEach(f => dazu({ n: Array.isArray(f) ? 'Gemischte Formen' : 'Alle: ' + name(f), art: 'formen',
    frei: plaetze.map(([x, y, m, r], i) => rund({ i, x, y, s: Math.min(.97 / m, 1.16 / r), q: 1, r: 0, form: Array.isArray(f) ? f[i % f.length] : f })) }));
  while (liste.length < 10) liste.push(null);                          // Platz für weitere, damit die Nummern bleiben
  ['kreis', 'herz', 'wabe', 'stern', 'bogen'].forEach(f => { if (n > 2) dazu({ n: 'Mit Mitte: ' + name(f), art: 'mitte', t: collageBaum(COLLAGES[n - 1][0]), frei: [{ i: n - 1, x: .5, y: .5, s: .46, q: 1, r: 0, form: f }] }); else liste.push(null); });
  while (liste.length < 20) liste.push(null);
  [7, 91, 403, 1201].forEach((keim, k) => {
    const z = () => (keim = keim * 16807 % 2147483647) / 2147483647, eng = (v, a, b) => Math.min(b, Math.max(a, v));
    dazu({ n: 'Gestreut ' + (k + 1), art: 'gestreut', karte: true, frei: plaetze.map(([x, y, m, r], i) => rund({ i, x: eng(x + (z() - .5) * .08, .2, .8), y: eng(y + (z() - .5) * .06, .16, .84), s: Math.min(.98 / m, 1 / r) * (.9 + z() * .14), q: 1.1, r: Math.round((z() - .5) * 22), form: 'feld' })) });
  });
  return formenMerk[n] = liste.filter(Boolean);
}
// Eintrag zu Fotozahl und Nummer, aus COLLAGES oder collageFormen(), oder undefined
const collageEintragVon = (n, lay) => lay >= COLLAGE_FORMEN_AB ? collageFormen(n).find(e => e.nr === lay) : collageListe(n)[lay];
// Baum aus Daten von außen prüfen: jedes Foto höchstens einmal, sonst undefined; null heißt „alle Fotos liegen lose“
function cleanBaum(t, n) {
  if (t === null) return null;
  const da = new Set(), eng = v => Math.min(.96, Math.max(.04, v)), zahl = v => typeof v === 'number' && Number.isFinite(v);
  const geh = (k, tief) => {
    if (typeof k === 'number') { if (!Number.isInteger(k) || k < 0 || k >= n || da.has(k)) throw 0; da.add(k); return k; }
    if (!k || typeof k !== 'object' || tief > 12 || (k.d !== 'h' && k.d !== 'v') || !zahl(k.a) || !zahl(k.b) || !Array.isArray(k.k) || k.k.length !== 2) throw 0;
    return { d: k.d, a: eng(k.a), b: eng(k.b), k: [geh(k.k[0], tief + 1), geh(k.k[1], tief + 1)] };
  };
  try { return geh(t, 0); } catch (e) { return undefined; }
}
// Eigene Angaben je Foto (Platz 0, 1, …): { form, x, y, s, q, r, z } oder null. Mit x, y und s liegt das Foto lose obendrauf; flach: true holt
// eines, das die gemerkte Vorlage lose legt, zurück in die Fläche.
function cleanTeile(l, n = 12) {
  if (!Array.isArray(l)) return null;
  const grenz = { x: [0, 1], y: [0, 1], s: [.08, 1.5], q: [.3, 3], r: [-180, 180], z: [-999, 999] };
  const aus = l.slice(0, n).map(o => {
    if (!o || typeof o !== 'object') return null;
    const e = {}; if (istForm(o.form)) e.form = o.form;
    if (o.flach === true) e.flach = true;
    else for (const k in grenz) if (typeof o[k] === 'number' && Number.isFinite(o[k])) e[k] = Math.min(grenz[k][1], Math.max(grenz[k][0], o[k]));
    return Object.keys(e).length ? e : null;
  });
  return aus.some(Boolean) ? aus : null;
}
// zwei Listen übereinander, b geht vor
function teileMischen(a, b) {
  return Array.from({ length: Math.max((a || []).length, (b || []).length) }, (_, i) => {
    const u = a && a[i], o = b && b[i]; if (!u || !o) return o || u || null;
    if (o.flach) return Object.assign(u.form ? { form: u.form } : {}, o);
    const { flach, ...rest } = u; return Object.assign(rest, o);
  });
}
const blaetterVon = t => t == null ? [] : typeof t === 'number' ? [t] : [...blaetterVon(t.k[0]), ...blaetterVon(t.k[1])];
// Nummern der Linien an die Knoten schreiben, damit sie bleiben, wenn Fotos aus dem Baum genommen werden (Reihenfolge wie in collageRechnen)
function baumNummern(t) { let nr = 0; const geh = k => { if (typeof k === 'number') return k; const o = { nr: nr++, d: k.d, a: k.a, b: k.b }; o.k = [geh(k.k[0]), geh(k.k[1])]; return o; }; return t == null ? null : geh(t); }
// Baum ohne die Fotos, für die weg(i) stimmt; der Nachbar bekommt ihren Platz
function baumOhne(t, weg) {
  if (t == null) return null;
  if (typeof t === 'number') return weg(t) ? null : t;
  const a = baumOhne(t.k[0], weg), b = baumOhne(t.k[1], weg);
  return a === null ? b : b === null ? a : Object.assign({}, t, { k: [a, b] });
}
// Aufbau einer Collage aus Eintrag, Vorgabe ({ linien, t, teile }) und eigenen Angaben je Foto: { baum, formen: { i: form }, lose: [{ i, x, y, s, q,
// r, z, form, auto, eigen }], karte }. einfach: weder Formen noch lose Fotos, dann gilt alles wie vor 2.5.0
function collageAufbau(e, v, eigene) {
  const n = e.c.length, anders = v && v.t !== undefined, wurzelBaum = anders ? v.t : e.frei ? e.t : collageBaum(e);
  let baum = v && v.linien && wurzelBaum != null ? baumMit(wurzelBaum, v.linien) : wurzelBaum;
  const flaechen = new Set(blaetterVon(baum)), alle = teileMischen(v && v.teile, eigene), formen = {}, lose = [], zahl = x => typeof x === 'number';
  for (let i = 0; i < n; i++) {
    const g = (!anders && e.frei && e.frei.find(f => f.i === i)) || null, { flach, ...o } = alle[i] || {};
    const gesetzt = !flach && zahl(o.x) && zahl(o.y) && zahl(o.s);
    if (flaechen.has(i) && !gesetzt) { if (o.form && o.form !== 'feld') formen[i] = o.form; continue; }
    const auto = Object.assign({ x: .5, y: .5, s: .42, q: 1, r: 0, z: i }, g), u = v && v.teile && v.teile[i];
    if (u && !u.flach) Object.assign(auto, u);
    delete auto.i; delete auto.form;
    lose.push(Object.assign({}, auto, { form: g ? g.form : 'feld' }, o, { i, auto, eigen: !!(eigene && eigene[i] && ['x', 'y', 's', 'r', 'z'].some(k => zahl(eigene[i][k]))) }));
  }
  const einfach = !lose.length && !Object.keys(formen).length;
  if (!einfach) baum = baumOhne(baumNummern(baum), i => lose.some(l => l.i === i));
  lose.sort((a, b) => a.z - b.z || a.i - b.i);
  return { baum, formen, lose, karte: anders ? !!v.karte : !!e.karte, einfach };
}
// Größe eines losen Fotos in der Fläche b × h: s ist die Breite als Anteil der Fläche, in niedrigen Flächen entsprechend kleiner
function loseMass(l, b, h, abstand) {
  const g = Math.max(8, l.s * Math.min(b, h * 940 / 1110) - abstand / 2);
  return formMass(l.form, g, g * l.q);
}
// Schemabild einer Anordnung als SVG-Pfade in einem Kasten b × h: [{ d, lose }]; vorgabe = eigener Aufbau (siehe cleanCollage)
function collageSchema(e, b, h, vorgabe) {
  const a = collageAufbau(e, vorgabe), aus = [];
  if (a.baum != null) collageRechnen(a.baum, [[0, 0], [b, 0], [b, h], [0, h]]).felder.forEach(f => aus.push({ d: 'M' + f.ecken.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z', lose: false }));
  a.lose.forEach(l => { const [w, k] = loseMass(l, b, h, 0); aus.push({ d: formSvg(l.form, l.x * b, l.y * h, w, k, l.r), lose: true }); });
  return aus;
}
// ---- Foto teilen und herausnehmen: o = { n, lay, collage } mit den Linien und Teilen des gezeigten Bilds (wie bei einer gemerkten Collage).
// Beide liefern eine neue { n, lay, collage }, deren Aufbau als vorgabe darin steht, oder null, wenn es nicht geht. ----
function collageFest(o) {
  const e = o && collageEintragVon(o.n, o.lay); if (!e) return null;
  const { kennung, linien, teile, vorgabe, ...rest } = cleanCollage(o.collage) || {}, v = vorgabe && vorgabe.n === o.n && vorgabe.lay === o.lay ? vorgabe : null;
  const a = collageAufbau(e, v, teile), alle = Array(o.n).fill(null);
  a.lose.forEach(({ i, x, y, s, q, r, z, form }) => { alle[i] = { form, x, y, s, q, r, z }; });
  Object.entries(a.formen).forEach(([i, form]) => { alle[i] = { form }; });
  let t = v && v.t !== undefined ? v.t : e.frei ? e.t : collageBaum(e);
  if (t != null) { if (v && v.linien) t = baumMit(t, v.linien); if (linien) t = baumMit(t, linien); t = baumOhne(t, i => a.lose.some(l => l.i === i)); }
  return { t, alle, rest, karte: a.karte };
}
const fertig = (n, t, alle, rest, karte) => ({ n, lay: 0, collage: Object.assign({}, rest, { vorgabe: Object.assign({ n, lay: 0, t: cleanBaum(t, n) }, karte && { karte }, alle.some(Boolean) ? { teile: cleanTeile(alle, n) } : null) }) });
// Platz i teilen; d 'v' = nebeneinander, 'h' = übereinander. Das neue Foto bekommt den letzten Platz (n)
function collageTeilen(o, i, d) {
  const f = collageFest(o); if (!f || o.n >= 12 || (d !== 'h' && d !== 'v') || !blaetterVon(f.t).includes(i)) return null;
  const geh = k => k === i ? { d, a: .5, b: .5, k: [i, o.n] } : typeof k === 'number' ? k : Object.assign({}, k, { k: k.k.map(geh) });
  return fertig(o.n + 1, geh(f.t), [...f.alle, null], f.rest, f.karte);
}
// Platz i herausnehmen; die Plätze dahinter rücken um eins vor
function collageHerausnehmen(o, i) {
  const f = collageFest(o); if (!f || o.n < 2 || !(i >= 0 && i < o.n)) return null;
  const rueck = k => typeof k === 'number' ? k > i ? k - 1 : k : k && Object.assign({}, k, { k: k.k.map(rueck) });
  return fertig(o.n - 1, rueck(baumOhne(f.t, k => k === i)), f.alle.filter((_, k) => k !== i), f.rest, f.karte);
}
// Eigene Werte einer Collage prüfen (alles freiwillig, alles von außen läuft hier durch, wie bei cleanLayout):
// { kennung, linien: [[a, b] | null, …], abstand (0–60), ecken (0–120), grund: 'stil' | 'hell' | 'dunkel' | 'akzent', voll }, ab 2.3.0 dazu
// ordnung: 'ptx' (Fotos, Titel, Text) | 'tpx' (Titel, Fotos, Text) | 'txp' (Titel, Text, Fotos), anteil: Höhe der Fotofläche als Anteil des
// nutzbaren Bereichs (fehlt = automatisch), ausrichtung: 'left' | 'center', titelgross, breit (Fotofläche randlos in der Breite), vorgabe:
// { n, lay, linien } = Linien, die für alle Bilder mit dieser Anordnung gelten; die eigenen (linien) gehen Linie für Linie vor.
// Ab 2.5.0 dazu teile (Form und Lage je Foto, siehe cleanTeile) und in der vorgabe t (eigener Baum statt dem der Anordnung) und teile.
// Ab 2.7.0 dazu titelplatz: Höhe des Bereichs für den Titel, gerechnet wie anteil (fehlt = so hoch wie seine Zeilen); siehe grenzeVerschieben().
// Liefert nur gültige Angaben oder null, wenn nichts übrig bleibt.
const COLLAGE = { abstand: 20, ecken: 28, grund: 'stil', voll: false, ordnung: 'ptx', anteil: null, ausrichtung: 'left', titelgross: false, breit: false, titelplatz: null };   // Vorgaben
const COLLAGE_GRUND = ['stil', 'hell', 'dunkel', 'akzent'], COLLAGE_ORDNUNG = ['ptx', 'tpx', 'txp'], COLLAGE_ANTEIL = [.2, .85], COLLAGE_TITELPLATZ = [.03, .6];   // kleinster und größter Anteil
// Collage mit einem Foto (ab 2.3.0): steht absichtlich nicht in COLLAGES, damit Apps, die COLLAGES durchlaufen, nichts davon merken
const COLLAGE_EINS = { n: 'Ein Foto', art: 'gerade', c: [[0, 0, 1, 1]] };
const collageListe = n => n === 1 ? [COLLAGE_EINS] : Object.prototype.hasOwnProperty.call(COLLAGES, n) ? COLLAGES[n] : [];
function cleanLinien(l, max = 11) {
  if (!Array.isArray(l)) return null;
  const zahl = v => typeof v === 'number' && Number.isFinite(v), eng = v => Math.min(.96, Math.max(.04, v));
  const aus = l.slice(0, max).map(e => Array.isArray(e) && zahl(e[0]) && zahl(e[1]) ? [eng(e[0]), eng(e[1])] : null);
  return aus.some(Boolean) ? aus : null;
}
function cleanCollage(o) {
  if (!o || typeof o !== 'object') return null;
  const zahl = v => typeof v === 'number' && Number.isFinite(v), eng = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), aus = {};
  if (typeof o.kennung === 'string' || zahl(o.kennung)) aus.kennung = String(o.kennung).slice(0, 80);
  const l = cleanLinien(o.linien); if (l) aus.linien = l;
  if (zahl(o.abstand)) aus.abstand = eng(o.abstand, 0, 60);
  if (zahl(o.ecken)) aus.ecken = eng(o.ecken, 0, 120);
  const te = cleanTeile(o.teile); if (te) aus.teile = te;
  if (COLLAGE_GRUND.includes(o.grund)) aus.grund = o.grund;
  if (typeof o.voll === 'boolean') aus.voll = o.voll;
  if (COLLAGE_ORDNUNG.includes(o.ordnung)) aus.ordnung = o.ordnung;
  if (zahl(o.anteil)) aus.anteil = eng(o.anteil, ...COLLAGE_ANTEIL);
  if (zahl(o.titelplatz)) aus.titelplatz = eng(o.titelplatz, ...COLLAGE_TITELPLATZ);
  if (o.ausrichtung === 'left' || o.ausrichtung === 'center') aus.ausrichtung = o.ausrichtung;
  if (typeof o.titelgross === 'boolean') aus.titelgross = o.titelgross;
  if (typeof o.breit === 'boolean') aus.breit = o.breit;
  const v = o.vorgabe;
  if (v && typeof v === 'object' && Number.isInteger(v.n) && Number.isInteger(v.lay) && collageEintragVon(v.n, v.lay)) {
    const vl = cleanLinien(v.linien, v.n - 1), vt = v.t === undefined ? undefined : cleanBaum(v.t, v.n), ve = cleanTeile(v.teile, v.n), w = { n: v.n, lay: v.lay };
    if (vl) w.linien = vl; if (vt !== undefined) { w.t = vt; if (v.karte === true) w.karte = true; } if (ve) w.teile = ve;
    if (Object.keys(w).length > 2) aus.vorgabe = w;
  }
  return Object.keys(aus).length ? aus : null;
}
// ---- Gemerkte Collage (ab 2.3.0): { id, name, n (Fotozahl 1–12), lay (Nummer der Anordnung), collage: { …Werte, linien } } ----
// Alles von außen (Link, Speicher) läuft hier durch: unbekannte Felder fallen weg, ohne Namen, mit falscher Fotozahl oder unbekannter
// Anordnung kommt null. linien sind hier die Linien der ganzen Vorlage; eine passende vorgabe wird mit hineingerechnet.
function cleanCollageVorlage(o) {
  if (!o || typeof o !== 'object') return null;
  const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n) : '';
  const name = str(o.name, 24).replace(/[\ud800-\udbff]$/, '').trim(), { n, lay } = o;   // kein halbes Emoji am Ende
  if (!name || !Number.isInteger(n) || !Number.isInteger(lay) || !collageEintragVon(n, lay)) return null;
  let id = (str(o.id, 40) || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'collage';
  if (id in {}) id = 'collage-' + id;                                   // z. B. „constructor“: sonst als Schlüssel eines Objekts unbrauchbar
  const { kennung, linien, teile, vorgabe, ...collage } = cleanCollage(o.collage) || {}, passt = vorgabe && vorgabe.n === n && vorgabe.lay === lay ? vorgabe : {};
  const eigen = linien || [], vor = passt.linien || [];
  const l = cleanLinien(Array.from({ length: n - 1 }, (_, i) => eigen[i] || vor[i] || null)); if (l) collage.linien = l;
  // ab 2.5.0: Formen und Lagen (teile) und ein eigener Aufbau (t)
  const te = cleanTeile(teileMischen(passt.teile, teile), n); if (te) collage.teile = te;
  const eigenT = o.collage && o.collage.t, t = eigenT === undefined ? passt.t : cleanBaum(eigenT, n); if (t !== undefined) { collage.t = t; if ((eigenT === undefined ? passt : o.collage).karte === true) collage.karte = true; }
  const aus = { id, name, n, lay, collage };
  // ab 2.4.0, freiwillig: Größe von Titel und Text (Prozent) und Schrift des Texts
  for (const k of ['titelGroesse', 'textGroesse']) if (typeof o[k] === 'number' && Number.isFinite(o[k])) aus[k] = schriftGroesse(o[k]);
  if (typeof o.textSchrift === 'string' && FONTS.some(f => f.id === o.textSchrift)) aus.textSchrift = o.textSchrift;
  return aus;
}
// „Titel: Groß“ aus 2.3.0 in die Schriftgröße umrechnen (ab 2.4.0): o = Gruppe oder gemerkte Collage mit { collage, titelGroesse }.
// Liefert eine Kopie ohne collage.titelgross, der Titel ist gleich groß (120 %). Ohne titelgross kommt o unverändert zurück.
function titelgrossUmrechnen(o) {
  if (!o || !o.collage || typeof o.collage !== 'object' || !('titelgross' in o.collage)) return o;
  const { titelgross, ...collage } = o.collage, aus = { ...o, collage };
  if (titelgross === true) aus.titelGroesse = schriftGroesse(Math.round(schriftGroesse(o.titelGroesse) * 1.2));
  return aus;
}
// gemerkte Collage auf eine Gruppe anwenden: { n, lay, collage }; ihre Linien stehen als vorgabe darin und gelten so für alle Bilder. Oder null
function collageAusVorlage(o) {
  const g = cleanCollageVorlage(o); if (!g) return null;
  const { linien, t, teile, karte, ...collage } = g.collage;
  if (linien || t !== undefined || teile) collage.vorgabe = Object.assign({ n: g.n, lay: g.lay }, linien && { linien }, t !== undefined && { t }, karte && { karte }, teile && { teile });
  const { id, name, ...rest } = g;
  return { ...rest, collage };
}
// altes eigenes Layout (mit gen, siehe buildLayout) → gemerkte Collage, die ihm möglichst gleicht; ohne brauchbares gen null
function collageAusLayout(o) {
  const l = cleanLayout(o), g = l && l.gen; if (!g) return null;
  return cleanCollageVorlage({ id: l.id, name: l.name, n: g.n, lay: collageListe(g.n)[g.lay] ? g.lay : 0, collage: { ordnung: g.order, anteil: { s: .36, m: .5, l: .62 }[g.share],
    breit: g.edge === 'full', abstand: 18, ecken: +g.radius, ausrichtung: g.align, titelgross: g.tsize === 'l' } });
}
// Eine Linie ziehen, wie mit dem Finger: linie = Eintrag aus felder.linien beim Anfassen, dx/dy = Weg seitdem in Punkten der Seite,
// ende: 0 = nur das Ende „von“ (links bzw. oben), 1 = nur „bis“, weglassen = die ganze Linie. Liefert die neue Liste für linien
// (null = alles wieder wie in der Vorlage). Nahe an gerade rastet ein Ende ein; kein Foto wird kleiner als etwa COLLAGE_MIN Punkte.
const COLLAGE_MIN = 120, COLLAGE_FANG = 16;
// Grenze zwischen Fotos, Titel und Text verschieben (ab 2.7.0): grenze aus geometrie.grenzen, dy in Punkten der Seite. Liefert die neuen Werte
// { anteil, titelplatz } der Collage. 'foto' ändert die Fotofläche, der Titel wandert mit und der Text bekommt den Rest; 'titel' ändert den
// Bereich des Titels gegen seinen Nachbarn (bei tpx die Fotos, sonst der Text). Die Schriftgröße bleibt.
function grenzeVerschieben(grenze, dy) {
  const { nr, ordnung, anteil, titel, maxAnteil, minTitel, maxTitel, einheit } = grenze, eng = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let d = dy / einheit; const [lo, hi] = COLLAGE_ANTEIL, rund = v => Math.round(v * 1e4) / 1e4;
  if (nr === 'foto') return { anteil: rund(eng(anteil + (ordnung === 'txp' ? -d : d), lo, Math.max(lo, Math.min(hi, maxAnteil)))), titelplatz: grenze.titelplatz };
  d = eng(d, Math.min(0, minTitel - titel), Math.max(0, ordnung === 'tpx' ? Math.min(anteil - lo, COLLAGE_TITELPLATZ[1] - titel) : maxTitel - titel));
  if (ordnung === 'tpx') d = Math.max(d, Math.min(0, anteil - hi));
  return { anteil: rund(eng(anteil - (ordnung === 'tpx' ? d : 0), lo, hi)), titelplatz: rund(eng(titel + d, ...COLLAGE_TITELPLATZ)) };
}
function linieVerschieben(linie, dx, dy, ende) {
  const c = linie.collage, h = linie.art === 'h', x = h ? 1 : 0, P = linie.ecken, weg = h ? dy : dx;
  const [a0, a1, b0, b1] = h ? [P[0], P[3], P[1], P[2]] : [P[0], P[1], P[3], P[2]], la = a1[x] - a0[x], lb = b1[x] - b0[x];
  if (Math.abs(la) < 1 || Math.abs(lb) < 1) return c.linien;
  let a = linie.a + (ende === 1 ? 0 : weg / la), b = linie.b + (ende === 0 ? 0 : weg / lb);
  if (ende === 0 || ende === 1) {
    const ya = a0[x] + la * a, yb = b0[x] + lb * b;
    if (Math.abs(ya - yb) < COLLAGE_FANG) { if (ende) b = (ya - b0[x]) / lb; else a = (yb - a0[x]) / la; }
  }
  const lauf = eigene => collageRechnen(c.baum, c.flaeche, eigene), orig = lauf(null).linien;
  const liste = Array.from({ length: Math.max(...orig.map(l => l.nr)) + 1 }, (_, i) => (c.linien && c.linien[i]) || null);
  const vorher = lauf(liste).felder.map(f => dicke(f.ecken)), F = c.flaeche, f0 = kante(F[0], F[1]) * kante(F[1], F[2]);
  const min = Math.min(COLLAGE_MIN, Math.sqrt(f0 / vorher.length) * .45), r4 = v => Math.round(v * 1e4) / 1e4;
  const bei = t => { const l = liste.slice(); l[linie.nr] = [linie.a + (a - linie.a) * t, linie.b + (b - linie.b) * t]; return l; };
  const geht = t => { const l = bei(t); return l[linie.nr].every(v => v >= .04 && v <= .96) && lauf(l).felder.every((f, i) => dicke(f.ecken) >= Math.min(min, vorher[i]) - .01); };
  let t = 1;
  if (!geht(1)) { let hi = 1; t = 0; for (let i = 0; i < 16; i++) { const m = (t + hi) / 2; if (geht(m)) t = m; else hi = m; } }
  const neu = bei(t), n = neu[linie.nr], o = orig.find(l => l.nr === linie.nr);
  neu[linie.nr] = Math.abs(n[0] - o.a) < 1e-4 && Math.abs(n[1] - o.b) < 1e-4 ? null : n.map(r4);
  return neu.some(Boolean) ? neu : null;
}

// --- Zeichnen ---
// Titel (kind 'head') in der Schrift der Gruppe, alles andere in Inter. Schriften aus einer Datei haben nur eine Stärke:
// die gilt statt der Stärke der Vorlage (sonst rechnet der Browser eine unschöne Fettung dazu), k gleicht die Größe an.
// Text (kind 'text', ab 2.4.0): Inter, außer die Gruppe hat für den Text eine eigene Schrift (state.textSchrift)
function fam(kind) {
  if (kind === 'text' && textSchrift()) { const f = textSchrift(); return `"${f.fam}", ${f.fb}`; }
  if (kind !== 'head') return 'Inter, system-ui, sans-serif';
  const f = fontOf(state.font);
  return `"${f.fam}", ${f.fb}`;
}
const fontWaits = new Set();
function needFont(f) {   // falls eine Schrift beim Zeichnen noch nicht geladen ist: laden und danach neu zeichnen
  if (!f.file || fontWaits.has(f.id) || !document.fonts || !document.fonts.load) return;
  fontWaits.add(f.id);
  if (!document.fonts.check(`${f.w} 40px "${f.fam}"`)) document.fonts.load(`${f.w} 40px "${f.fam}"`).then(() => beiSchrift(), () => {});
}
function font(weight, size, kind = 'body') {
  if (kind === 'head') {
    const f = fontOf(state.font);
    if (f.file) { weight = f.w; size = Math.round(size * f.k); needFont(f); }
  } else if (kind === 'text' && textSchrift()) {
    const f = textSchrift(); needFont(f.file ? f : { ...f, w: 600, file: 'playfair-display-latin-600-normal' });
    if (f.file) { weight = f.w; size = Math.round(size * f.k); }
  }
  ctx.font = `${weight} ${size}px ${fam(kind)}`;
}
// ---- Schriftgröße und Schriftart für Titel und Text getrennt (ab 2.4.0, Karte #217) ----
// state.titelGroesse, state.textGroesse: Prozent (GROESSE.min bis GROESSE.max, fehlt = 100 = wie die Vorlage es vorsieht);
// state.textSchrift: Kennung aus FONTS (fehlt oder 'sans' = Modern wie bisher). Ohne Angaben sieht jedes Bild Pixel für Pixel aus wie vorher.
// Die Größe ist ein Wunsch: Ein größerer Titel wird nur so groß, wie er ohne „…“ und ohne überstehendes Wort in seine Fläche passt
// (nie kleiner als bei 100 %). Text, der nicht mehr passt, steht wie immer in spill und läuft auf dem nächsten Bild weiter.
const GROESSE = { min: 70, max: 150, schritt: 5, normal: 100 };
function schriftGroesse(v) { return typeof v === 'number' && Number.isFinite(v) ? Math.min(GROESSE.max, Math.max(GROESSE.min, v)) : GROESSE.normal; }
function textSchrift() { const id = state.textSchrift; return id && id !== 'sans' ? FONTS.find(f => f.id === id) || null : null; }
// gewünschte Faktoren; ohne Titel bzw. Text immer 1, damit sich dann nichts verschiebt
const titelWunsch = () => String(state.title || '').trim() ? schriftGroesse(state.titelGroesse) / 100 : 1;
const textWunsch = () => String(state.text || '').trim() ? schriftGroesse(state.textGroesse) / 100 : 1;
const andereGroesse = () => titelWunsch() !== 1 || textWunsch() !== 1;
const mal = (g, k) => k === 1 ? g : Math.round(g * k * 10) / 10;      // Schriftgröße mal Faktor
// größter Faktor bis zum Wunsch, bei dem jedes Wort in breite passt und geht(Zeilen, Faktor) stimmt; verkleinert wird nie unter 1
function faktorFuer(wunsch, kind, weight, size, breite, text, geht) {
  if (wunsch <= 1) return wunsch;
  const worte = String(text).split(/\s+/).filter(Boolean);
  for (let k = wunsch; k > 1; k = Math.round((k - .01) * 1000) / 1000) {
    font(weight, mal(size, k), kind);
    if (worte.every(w => ctx.measureText(w).width <= breite) && (!geht || geht(wrap(text, breite).length, k))) return k;
  }
  return 1;
}
const titelFaktor = (weight, size, breite, geht, text = state.title) => faktorFuer(titelWunsch(), 'head', weight, size, breite, text, geht);
const textFaktor = (weight, size, breite, geht, kind = 'text') => faktorFuer(textWunsch(), kind, weight, size, breite, state.text, geht);
// Zuschläge, wenn eine Schrift der Größe g mit k wächst: nach oben (Oberlänge) und nach unten (Unterlänge)
const auf = (k, g) => (k - 1) * g * .75, ab = (k, g) => (k - 1) * g * .3;
// so viele Zeilen wie sonst n; kleinere Schrift darf mehr Zeilen auf derselben Fläche haben
const zeilenBei = (n, k) => k < 1 ? Math.floor((n + .3) / k) : n;
// Text in einem festen Streifen unten (Album, Blättern, Formen): bei 100 % rest hoch, erste Grundlinie y0 und letzte y1 über dem Ende der
// freien Zone, n Zeilen im Abstand lh. Größere Schrift macht den Streifen so viel höher, wie ihre Zeilen es brauchen.
function textStreifen(size, lh, n, breite, text, rest, y0, y1) {
  const k = textFaktor(400, size, breite); font(400, mal(size, k), 'text');
  for (let i = zeileMehr(); i > 0 && bodyLayout(text, breite, zeilenBei(n, k) + 1).lines.length > zeilenBei(n, k); i--) { n++; rest += lh; y0 += lh; }   // Zeilen mehr (ab 2.8.0)
  if (k === 1) return { k, lh, max: n, rest, y: H - SAFE_BOTTOM - y0 };
  const zn = bodyLayout(text, breite, n).lines.length, mehr = k > 1 ? (zn - 1) * lh * (k - 1) + auf(k, size) : 0;
  const hoch = y0 + (k > 1 ? (zn - 1) * lh * (k - 1) : -auf(k, size));
  return { k, lh: lh * k, max: Math.floor((hoch - y1) / (lh * k) + 1e-6) + 1, rest: rest + mehr, y: H - SAFE_BOTTOM - hoch };
}
// Verlauf hinter weißer Schrift auf einem Foto: Beginn bei 100 % ist start; liegt die Schrift höher (oben statt oben100), beginnt er
// entsprechend früher, damit es hinter ihrer ersten Zeile mindestens so dunkel ist wie bei 100 %
function verlaufStart(start, oben100, oben, k) {
  if (k <= 1 || oben >= oben100) return start;
  const f = Math.max((oben100 - start) / (H - start), .4 * Math.min(1, (k - 1) / .2));
  return Math.min(start, (oben - f * H) / (1 - f));
}
function wrap(text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = word; }
      else line = test;
    }
    out.push(line);
  }
  return out;
}
// zeichnet umbrochenen Text, liefert das neue y
function textBlock(text, x, y, maxW, lh, align = 'left') {
  ctx.textAlign = align;
  const ax = align === 'center' ? x + maxW / 2 : x;
  for (const l of wrap(text, maxW)) { ctx.fillText(l, ax, y); y += lh; }
  ctx.textAlign = 'left';
  return y;
}
// Zeile mit … beenden; so viele Wörter weglassen, bis sie in maxW passt
function punkte(s, maxW) {
  s = s.replace(/[\s.,;:!?–-]*$/, '') + ' …';
  while (/\s\S+ …$/.test(s) && ctx.measureText(s).width > maxW) s = s.replace(/[\s.,;:!?–-]*\s\S+ …$/, ' …');
  return s;
}
// die höchstens max Zeilen von clampBlock
function klammer(text, maxW, max, genau = false) {
  let l = wrap(text, maxW);
  if (l.length > max) { l = l.slice(0, max); l[max - 1] = punkte(l[max - 1], genau ? maxW : Infinity); l.gekuerzt = true; }
  return l;
}
// Titel (ab 2.9.0, Karte #223): merkt in titelRest, was nicht mehr ins Bild passte; die App lässt es auf dem nächsten Bild weitergehen.
// zeilen: aus klammer(); form: wie der Titel dort geschrieben steht (z. B. in Großbuchstaben)
const ohneLeer = t => t.replace(/\s+/g, '').length;
function titelMerken(zeilen, form = t => t) {
  titelRest = '';
  if (!zeilen.gekuerzt) return zeilen;
  const zahl = ohneLeer(zeilen.join(' ').replace(/ …$/, '')); let i = 0;
  while (i < state.title.length && ohneLeer(form(state.title.slice(0, i))) < zahl) i++;
  titelRest = state.title.slice(i).replace(/^[\s.,;:!?–-]+/, '').trim();
  return zeilen;
}
function titelBlock(x, y, maxW, lh, max, align = 'left', genau = false) {
  titelMerken(klammer(state.title, maxW, max, genau));
  return clampBlock(state.title, x, y, maxW, lh, max, align, genau);
}
// wie textBlock, aber höchstens max Zeilen (die letzte endet dann mit …)
function clampBlock(text, x, y, maxW, lh, max, align = 'left', genau = false) {   // genau (ab 2.3.0): auch mit … nie breiter als maxW
  const l = klammer(text, maxW, max, genau);
  ctx.textAlign = align;
  const ax = align === 'center' ? x + maxW / 2 : x;
  for (const s of l) { ctx.fillText(s, ax, y); y += lh; }
  ctx.textAlign = 'left';
  return y;
}
// Fließtext der Vorlagen: zeichnet höchstens max Zeilen und merkt sich in spill, was nicht mehr passte.
// Der Rest läuft auf dem nächsten Bild weiter (siehe flow()); nur wenn kein Bild mehr folgt, endet die letzte Zeile mit …
// Getrennt wird zwischen zwei Wörtern, auch mitten im Satz, und die letzte Zeile endet immer mit …, wenn es weitergeht (ab 2.6.0, Karte #217).
// Bleiben hinter einem Satzende nur ein oder zwei Wörter stehen, gehen sie mit aufs nächste Bild; dort stehen mindestens drei Wörter.
// spill, moreFollows und dry stehen oben bei der Umgebung (dry: nur messen, nichts Sichtbares zeichnen)
const ABBR = /^(?:\d+\.|[A-Za-zÄÖÜäöü]\.|(?:bzw|ca|Dr|Prof|Nr|St|Str|evtl|ggf|inkl|max|min|sog|vgl|Tel|Jh|Mo|Di|Mi|Do|Fr|Sa|So|Jan|Feb|Aug|Sept|Okt|Nov|Dez)\.)$/;
const sentEnd = (w, next) => /[.!?…]["“”»«‹›')\]]*$/.test(w) && !ABBR.test(w.replace(/^[("„“»«‚']+/, ''))
  && !(next && /^[a-zäöüß]/.test(next));
function bodyLayout(text, maxW, max) {
  const all = [];                                     // Zeilen als { w: Wörter, p: Absatz }
  String(text).split('\n').forEach((para, pi) => {
    let line = [], any = false;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (line.length && ctx.measureText(line.join(' ') + ' ' + word).width > maxW) { all.push({ w: line, p: pi }); any = true; line = [word]; }
      else line.push(word);
    }
    if (line.length || !any) all.push({ w: line, p: pi });
  });
  const n = Math.max(0, Math.min(max, all.length));
  if (n >= all.length) return { lines: all.map(l => l.w.join(' ')), spill: '' };
  let li = n - 1, wi = n ? all[li].w.length : 0;      // Ende des Bilds: nach Wort wi - 1 der Zeile li
  if (n && moreFollows && all[n].p === all[li].p) {   // die letzte Zeile endet mitten im Absatz
    const w = all[li].w, uebrig = all.slice(n).reduce((s, l) => s + l.w.length, 0);
    for (let j = 1; j <= 2; j++) if (w.length - j > 0 && sentEnd(w[w.length - j - 1], w[w.length - j])) { wi = w.length - j; break; }
    if (uebrig + w.length - wi < 3 && w.length > 3) wi = Math.min(wi, w.length - 3 + uebrig);
  }
  const lines = all.slice(0, li + 1).map(l => l.w.join(' '));
  if (n) lines[li] = all[li].w.slice(0, wi).join(' ');
  let rest = n ? all[li].w.slice(wi).join(' ') : '';
  for (let i = li + 1; i < all.length; i++) rest += (i && all[i].p === all[i - 1].p ? ' ' : '\n') + all[i].w.join(' ');
  return { lines, spill: rest.replace(/^\s+|\s+$/g, '') };
}
// „…“ am Ende eines Bilds, wenn der Text auf dem nächsten weitergeht: Ein Satzzeichen am Satzende bleibt stehen („kalt. …“)
function weiterPunkte(s, maxW) {
  const w = s.split(' ').filter(x => x !== '·');
  while (w.length > 1 && ctx.measureText(w.join(' ') + ' …').width > maxW) w.pop();
  const z = w.join(' ');
  return (sentEnd(w[w.length - 1] || '') ? z : z.replace(/[\s.,;:–-]*$/, '')) + ' …';
}
function bodyBlock(text, x, y, maxW, lh, max, align = 'left', genau = false) {   // genau: siehe clampBlock
  const lay = bodyLayout(text, maxW, max), n = lay.lines.length;
  spill = lay.spill;
  genau = genau || andereGroesse();                  // ab 2.4.0 ragt „…“ auch bei großer Schrift nicht hinaus
  ctx.textAlign = align;
  const ax = align === 'center' ? x + maxW / 2 : x;
  for (let i = 0; i < n; i++) {
    const cut = i === n - 1 && !!spill, zeile = cut ? (moreFollows ? weiterPunkte : punkte)(lay.lines[i], genau || moreFollows ? maxW : Infinity) : lay.lines[i];
    if (cut && (genau || moreFollows)) {                              // Wörter, die für „…“ weichen mussten, gehören zum Rest (ab 2.4.0)
      const alle = lay.lines[i].split(' ').filter(x => !moreFollows || x !== '·'), weg = alle.slice(zeile.split(' ').length - 1);
      if (weg.length) spill = weg.join(' ') + ' ' + spill;
    }
    ctx.fillText(zeile, ax, y); y += lh;
  }
  // Der Trennpunkt aus oneLine() soll nicht am Anfang des nächsten Bilds stehen (ab 2.6.0 auch bei 100 %)
  if (spill && text === oneLine(state.text)) spill = spill.replace(/^[·\s]+/, '');
  ctx.textAlign = 'left';
  return y;
}
// ab 2.1.1 (Karte #184, Fund B2c): Gibt es Text, halten collage, film und compare über der Fußzeile Platz für eine Zeile frei; sonst fiel
// er bei zweizeiligem Titel ganz weg. Grundlinie der Textzeile höchstens H - SAFE_BOTTOM - 60. Ohne Text bleibt alles wie bisher.
const mitText = () => !!String(state.text || '').trim();
const isDark = c => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16) < 384;
const oneLine = t => t.split('\n').filter(s => s.trim()).join(' · ');
function bgGradient(p) {
  if (dry) return;
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, p.bg1); g.addColorStop(1, p.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const im = p.style && styleImg(p.style, 'back');           // eigenes Hintergrundbild des Stils statt des Verlaufs
  if (im) ctx.drawImage(im, 0, 0, W, H);
  deco(p, 'back');
}
// ---- Regel für alle Vorlagen (19.11.2026): Jede Vorlage folgt dem Stil. Hintergrund und Schmuck über stilGrund() bzw.
// stilPapier(), Schrift auf farbigen Flächen über lesbar(). Feste Farben nur für Dinge mit eigener Farbe (Fotos,
// Sofortbild-Rahmen, Karteikarten). werkzeuge/vorlagen_pruefen.mjs prüft das vor jedem Bau und Veröffentlichen. ----
// Farbe a nach b mischen (t = 0 … 1), beide als #rrggbb
function mischen(a, b, t) {
  const x = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), y = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
// gut lesbare Schriftfarbe auf der Fläche c: weiß oder fast schwarz (nach der Helligkeit, wie sie das Auge sieht)
function lesbar(c) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b > .3 ? '#1f1a14' : '#ffffff';
}
// Hintergrund aus dem Stil (Farbverlauf oder eigenes Bild, dazu der Schmuck); struktur: 'kork' legt eine Körnung darüber
function stilGrund(p, o = {}) {
  bgGradient(p);
  if (dry || !o.struktur) return;
  const R = seeded(o.seed || 7);
  if (o.struktur === 'kork' && H < W) {   // ab 2.12.2 (Karte #161): Querformat, z. B. Doppelseite im Fotobuch: feinere Körnung, dunkler Rand als Oval statt als Kreis
    const f = H / W, n = Math.round(2600 * H / 1920 / (f * f));
    for (let i = 0; i < n; i++) { ctx.fillStyle = R() < .5 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.14)'; const r = (1 + R() * 3.2) * f; ctx.beginPath(); ctx.arc(R() * W, R() * H, r, 0, 7); ctx.fill(); }
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(1, f);
    const g = ctx.createRadialGradient(0, 0, W * .42, 0, 0, W * .74); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.18)');
    ctx.fillStyle = g; ctx.fillRect(-W / 2, -W / 2, W, W); ctx.restore();
  } else if (o.struktur === 'kork') {
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = R() < .5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.14)'; const r = 1 + R() * 3.2; ctx.beginPath(); ctx.arc(R() * W, R() * H, r, 0, 7); ctx.fill(); }
    const g = ctx.createRadialGradient(W / 2, H / 2, W * .3, W / 2, H / 2, H * .75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.3)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}
// Albumseite: ein helles Blatt auf dem Hintergrund des Stils (am Rand sichtbar), getönt in der kräftigeren Farbe des Stils,
// mit Papierstruktur und zartem Schmuck; liefert Papier- und Schriftfarbe. rand (ab 2.12.2) = so breit schaut der Hintergrund hervor
function stilPapier(p, seed = 11, rand = 30) {
  const { papier, ink } = papierFarben(p);
  if (dry) return { papier, ink };
  bgGradient(p);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
  ctx.fillStyle = papier; ctx.fillRect(rand, rand, W - 2 * rand, H - 2 * rand); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(rand, rand, W - 2 * rand, H - 2 * rand); ctx.clip();
  const R = seeded(seed);
  for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(120,90,50,${.04 + R() * .06})`; ctx.fillRect(R() * W, R() * H, 2 + R() * 3, 2 + R() * 3); }
  deco(p, 'back', .45);
  ctx.restore();
  return { papier, ink };
}
// Schmuck eines Stils (STYLES[..].deco[layer]): Formen an festen Zufallsstellen, bei jedem Zeichnen gleich; staerke dämpft (Papier)
function deco(p, layer, staerke = 1) {
  const list = !dry && p.style && p.style.deco && p.style.deco[layer];
  if (!list) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const d of list) {
    let a = d.seed >>> 0;
    const rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const [y0, y1] = d.area || [0, 1];
    for (let i = 0; i < d.n; i++) {
      const x = rnd() * W, y = (y0 + rnd() * (y1 - y0)) * H, sz = d.size[0] + rnd() * (d.size[1] - d.size[0]);
      const col = d.colors[Math.floor(rnd() * d.colors.length)], rot = rnd() * Math.PI * 2;
      // zum unteren Rand des Bereichs hin ausdünnen, damit der Schmuck nicht hart endet
      ctx.globalAlpha = staerke * d.alpha * (y1 - y0 < 1 && y1 > y0 ? Math.min(1, 1.6 * (1 - (y / H - y0) / (y1 - y0))) : 1);
      ctx.fillStyle = ctx.strokeStyle = col;
      ctx.save(); ctx.translate(x, y); ctx.rotate(d.shape === 'heart' ? (rot / Math.PI - 1) * .4 : rot);
      if (d.shape === 'dot') { ctx.beginPath(); ctx.arc(0, 0, sz / 2, 0, 7); ctx.fill(); }
      else if (d.shape === 'confetti') ctx.fillRect(-sz / 2, -sz / 5, sz, sz / 2.5);
      else if (d.shape === 'leaf') {                     // Blatt: zwei Bögen von Spitze zu Spitze
        const r = sz / 2; ctx.beginPath(); ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(r * 1.05, -r * .15, 0, r); ctx.quadraticCurveTo(-r * 1.05, -r * .15, 0, -r); ctx.fill();
      } else if (d.shape === 'heart') {
        const r = sz / 2; ctx.beginPath(); ctx.moveTo(0, r * .9);
        ctx.bezierCurveTo(-r * 1.5, -r * .1, -r * .7, -r * 1.1, 0, -r * .35);
        ctx.bezierCurveTo(r * .7, -r * 1.1, r * 1.5, -r * .1, 0, r * .9); ctx.fill();
      } else if (d.shape === 'flower') {                 // fünf Blütenblätter um eine Mitte
        const r = sz / 2; ctx.beginPath();
        for (let k = 0; k < 5; k++) { const w = k * Math.PI * .4; ctx.moveTo(Math.cos(w) * r * .55 + r * .36, Math.sin(w) * r * .55); ctx.arc(Math.cos(w) * r * .55, Math.sin(w) * r * .55, r * .36, 0, 7); }
        ctx.moveTo(r * .28, 0); ctx.arc(0, 0, r * .28, 0, 7); ctx.fill();
      } else if (d.shape === 'star') {                   // vierzackiger Funkelstern
        ctx.beginPath();
        for (let k = 0; k < 8; k++) { const r = k % 2 ? sz * .22 : sz, w = k * Math.PI / 4; ctx.lineTo(Math.cos(w) * r, Math.sin(w) * r); }
        ctx.fill();
      } else {                                           // Schneeflocke: sechs Arme mit je zwei Seitenästen
        const r = sz / 2; ctx.lineWidth = Math.max(2, sz / 16);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          ctx.moveTo(0, 0); ctx.lineTo(0, -r);
          ctx.moveTo(0, -r * .58); ctx.lineTo(-r * .24, -r * .82);
          ctx.moveTo(0, -r * .58); ctx.lineTo(r * .24, -r * .82);
          ctx.rotate(Math.PI / 3);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
// wie CSS object-fit: cover, mit Fokuspunkt; ab 1.6.0 mit eigenem Ausschnitt je Foto (seite(): ausschnitte)
function cover(img, x, y, w, h, r = 0) {
  if (dry) return;
  const a = lage && lage.ausschnitt(img);
  const fx = (a && a.fx != null ? a.fx : state.fx) / 100, fy = (a && a.fy != null ? a.fy : state.fy) / 100;
  const s = Math.max(w / img.width, h / img.height) * (anim ? anim.zoom : 1) * (a && a.zoom > 1 ? a.zoom : 1);
  const sw = w / s, sh = h / s;
  const sx = (img.width - sw) * fx, sy = (img.height - sh) * fy;
  ctx.save();
  if (r) { roundRect(x, y, w, h, r); ctx.clip(); }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}
// winzige Fassung eines Fotos für den weichen Hintergrund bei „Ganzes Foto“: die der App (img.blur als Zeichenfläche, Imagiclique)
// oder ab 1.8.1 selbst angelegt und gemerkt. Ein gewöhnliches Bild hat unter „blur“ nur die eingebaute Funktion (Fokus weg).
const weichMerk = typeof WeakMap === 'function' ? new WeakMap() : null;
function weich(img) {
  if (img.blur && typeof img.blur === 'object') return img.blur;
  let b = weichMerk && weichMerk.get(img);
  if (b) return b;
  const w = img.naturalWidth || img.videoWidth || img.width, h = img.naturalHeight || img.videoHeight || img.height;
  try {
    const k = 36 / Math.max(w, h, 1), bw = Math.max(1, Math.round(w * k)), bh = Math.max(1, Math.round(h * k));
    b = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(bw, bh) : document.createElement('canvas');
    b.width = bw; b.height = bh;
    const bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(img, 0, 0, bw, bh);
  } catch (e) { return img; }
  if (weichMerk) weichMerk.set(img, b);
  return b;
}
// unbeschnitten wie object-fit: contain; die Ränder füllt eine weichgezeichnete Fassung des Fotos
function contain(img, x, y, w, h, r = 0, lageGanz = null) {   // lageGanz (ab 2.2.0): { x, y (Mitte), s } im schrägen Viereck
  if (dry) return;
  ctx.save();
  roundRect(x, y, w, h, r); ctx.clip();
  const b = weich(img), bs = Math.max(w / b.width, h / b.height);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(b, x + (w - b.width * bs) / 2, y + (h - b.height * bs) / 2, b.width * bs, b.height * bs);
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(x, y, w, h);
  const s = lageGanz ? lageGanz.s : Math.min(w / img.width, h / img.height);
  if (lageGanz) ctx.drawImage(img, lageGanz.x - img.width * s / 2, lageGanz.y - img.height * s / 2, img.width * s, img.height * s);
  else ctx.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
  ctx.restore();
}
// Foto je nach Einstellung bildfüllend (Ausschnitt) oder ganz zeigen
function place(img, x, y, w, h, r = 0) { feldMerken(img, x, y, w, h); state.fit === 'contain' ? contain(img, x, y, w, h, r) : cover(img, x, y, w, h, r); }
// ---- Felder der Fotos (ab 1.6.0): seite() meldet, wo jedes Foto liegt, damit die App es im Bild antippen lässt ----
// Feld: { i (Nummer in o.fotos), ecken: 4 Punkte auf der Seite, w, h (Größe beim Zeichnen), skala, dreh (Bogenmaß) }.
function matrix() { const t = ctx.getTransform ? ctx.getTransform() : null; return t ? [t.a, t.b, t.c, t.d, t.e, t.f] : [1, 0, 0, 1, 0, 0]; }
function matrixMal(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
function matrixUmkehr(m) { const d = m[0] * m[3] - m[1] * m[2] || 1; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }
function feldMerken(img, x, y, w, h, viereck, um, gefuellt) {   // viereck (ab 2.2.0): die wirklichen Ecken, wenn das Feld schräg ist; x, y, w, h = Kasten darum; um (ab 2.5.0): Umriss einer Form, für genaues Antippen; gefuellt (ab 2.13.1): auch bei „Ganzes Foto“ bildfüllend gezeichnet
  if (!lage || dry || !img) return;
  const i = lage.nummer(img); if (i == null) return;
  const m = matrixMal(lage.basis, matrix()), p = (u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
  lage.felder.push({ i, bild: img, ecken: viereck ? viereck.map(q => p(q[0], q[1])) : [p(x, y), p(x + w, y), p(x + w, y + h), p(x, y + h)], ...(um ? { umriss: um.map(q => p(q[0], q[1])) } : null), ...(gefuellt ? { gefuellt: true } : null), w, h, skala: Math.hypot(m[0], m[1]), dreh: Math.atan2(m[1], m[0]) });
}
// ---- Fotos in schrägen Vierecken (ab 2.2.0) ----
// Viereck nach innen rücken, je Kante eigenes Maß d = [oben, rechts, unten, links]
function einruecken(P, d) {
  const K = P.map((p, i) => { const q = P[(i + 1) % 4], x = q[0] - p[0], y = q[1] - p[1], n = Math.hypot(x, y) || 1; return [p[0] - y / n * d[i], p[1] + x / n * d[i], x, y]; });
  return K.map((k, i) => {
    const v = K[(i + 3) % 4], n = v[2] * k[3] - v[3] * k[2];
    if (Math.abs(n) < 1e-6) return [k[0], k[1]];
    const t = ((k[0] - v[0]) * k[3] - (k[1] - v[1]) * k[2]) / n;
    return [v[0] + v[2] * t, v[1] + v[3] * t];
  });
}
const kasten = P => { const x = P.map(p => p[0]), y = P.map(p => p[1]), a = Math.min(...x), b = Math.min(...y); return [a, b, Math.max(...x) - a, Math.max(...y) - b]; };
// Pfad eines Vierecks mit runden Ecken; r = Radius je Ecke, begrenzt auf die halbe kürzere Kante daneben
function viereckPfad(P, r) {
  const start = zwischen(P[3], P[0], .5);
  ctx.beginPath(); ctx.moveTo(start[0], start[1]);
  P.forEach((p, i) => {
    const v = P[(i + 3) % 4], q = P[(i + 1) % 4], lv = kante(p, v), lq = kante(p, q);
    const cos = ((v[0] - p[0]) * (q[0] - p[0]) + (v[1] - p[1]) * (q[1] - p[1])) / (lv * lq || 1), halb = Math.acos(Math.max(-1, Math.min(1, cos))) / 2;
    const rr = Math.min(r[i], Math.tan(halb) * Math.min(lv, lq) / 2);
    if (rr > .01) ctx.arcTo(p[0], p[1], q[0], q[1], rr); else ctx.lineTo(p[0], p[1]);
  });
  ctx.closePath();
}
// Lage eines ganzen Fotos (bw × bh) im Viereck: Mitte des Vierecks, so groß, dass keine Kante es anschneidet: { x, y (Mitte), s }
function ganzImViereck(P, bw, bh) {
  const x = P.reduce((a, p) => a + p[0], 0) / 4, y = P.reduce((a, p) => a + p[1], 0) / 4;
  const s = Math.min(...P.map((p, i) => {
    const q = P[(i + 1) % 4], n = kante(p, q) || 1, nx = (p[1] - q[1]) / n, ny = (q[0] - p[0]) / n;   // nach innen
    return 2 * (nx * (x - p[0]) + ny * (y - p[1])) / (Math.abs(nx) * bw + Math.abs(ny) * bh);
  }));
  return { x, y, s: Math.max(0, s) };
}
// Foto (oder Platzhalter, wenn img fehlt) in einem Viereck; wie place() bzw. placeholder(), auch mit „ganzes Foto“ und Zoom der Diashow
function viereckFoto(img, P, r, p) {
  const [x, y, w, h] = kasten(P);
  if (img) feldMerken(img, x, y, w, h, P);
  if (dry) return;
  ctx.save(); viereckPfad(P, r);
  if (img) {
    ctx.clip();
    if (state.fit === 'contain') contain(img, x, y, w, h, 0, ganzImViereck(P, img.width, img.height)); else cover(img, x, y, w, h);
  } else {
    ctx.fillStyle = p.fg + '22'; ctx.fill();
    const l = zwischen(P[0], P[3], .5), re = zwischen(P[1], P[2], .5), klein = re[0] - l[0] < 360;
    font(600, klein ? 60 : 34); ctx.fillStyle = p.fg + '99'; ctx.textAlign = 'center';
    ctx.fillText(klein ? '+' : 'Foto hinzufügen', (l[0] + re[0]) / 2, (l[1] + re[1]) / 2 + (klein ? 20 : 12));
  }
  ctx.restore();
}
// ---- Freie Anordnung (ab 1.8.0): Vorlagen mit losen Teilen – Sofortbild, Pinwand, Album – zeichnen jedes Teil über teileZeichnen():
// die Fotos samt Rahmen, auf der Pinwand auch den Zettel mit dem Titel (art 'titel') und die Karteikarte mit dem Text (art 'text').
// Die App kann jedem Teil eine freie Lage geben (messen: o.lage, seite: o.lagen):
//   { x, y: Mitte als Anteil von Breite und Höhe der Seite, s: Breite als Anteil der Seitenbreite, r: Drehung in Grad, z: Ebene (größer = vorn) }.
// Fehlende Angaben bleiben automatisch; ohne Angaben ist alles Pixel für Pixel wie bisher. Gemeldet werden die Teile (teile) mit
// { art, i (Nummer des Fotos), bild, ecken, mitte, w, h, seite: { w, h }, lage (wirksame Werte), auto (automatische Werte), frei (eigene Lage) }.
// liste: [{ art: 'foto' | 'titel' | 'text', i, auto: { x, y (Mitte in Punkten), w, h (Größe), r (Bogenmaß) }, zeichne() }]; zeichne()
// malt das Teil um (0, 0), ungedreht und in der Größe w × h. Ohne eigene Ebenen liegt das spätere Teil der Liste oben.
function teileZeichnen(liste) {
  const frei = lage && lage.frei;
  const zahl = v => typeof v === 'number' && isFinite(v);
  const mit = liste.map((t, k) => {
    const teil = { art: t.art, i: t.i, bild: t.art === 'foto' ? photo(t.i) || null : null };
    const l = frei && (t.art !== 'foto' || teil.bild) ? frei(teil) || null : null;
    return { t, teil, l, k, z: l && zahl(l.z) ? l.z : k };
  });
  if (mit.some(m => m.z !== m.k)) mit.sort((a, b) => a.z - b.z || a.k - b.k);
  mit.forEach(({ t, teil, l, k: nr, z }) => {
    const a = t.auto;
    const cx = l && zahl(l.x) ? l.x * W : a.x, cy = l && zahl(l.y) ? l.y * H : a.y;
    const k = l && zahl(l.s) && l.s > 0 ? l.s * W / a.w : 1, rot = l && zahl(l.r) ? l.r * Math.PI / 180 : a.r;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); if (k !== 1) ctx.scale(k, k);
    if (lage && lage.teile && !dry) {
      const m = matrixMal(lage.basis, matrix()), p = (u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
      const hw = a.w / 2, hh = a.h / 2;
      lage.teile.push(Object.assign({}, teil, {
        ecken: [p(-hw, -hh), p(hw, -hh), p(hw, hh), p(-hw, hh)], mitte: p(0, 0), w: a.w * k, h: a.h * k, seite: { w: W, h: H },
        lage: { x: cx / W, y: cy / H, s: a.w * k / W, r: rot * 180 / Math.PI, z },
        auto: { x: a.x / W, y: a.y / H, s: a.w / W, r: a.r * 180 / Math.PI, z: nr },
        frei: !!l,
      }));
    }
    t.zeichne();
    ctx.restore();
  });
}
// ---- Messen beim eigenen Zeichnen (ab 1.7.0; für Apps mit einrichten(), z. B. Imagiclique) ----
// messen({ ausschnitt(bild) → { fx, fy, zoom } | null, nummer(bild) → Zahl | null, lage(teil) → { x, y, s, r, z } | null }, fn) ruft fn()
// und liefert die Felder aller Fotos, die fn() mit place()/cover() gezeichnet hat (wie felder bei seite(); dazu bild = das gezeichnete
// Foto). Ohne nummer werden die Fotos in der Reihenfolge ihres ersten Auftretens gezählt. Ab 1.8.0: lage(teil) gibt losen Teilen eine
// freie Lage (siehe teileZeichnen; teil = { art, i, bild }), die Teile stehen in felder.teile. Ausschnitte und Lagen gelten nur
// während fn(); danach ist alles wie vorher. Ab 2.2.0: collage({ n, nr, kennung }) → eigene Werte der Collage (siehe cleanCollage) oder
// null; ihre Linien stehen in felder.linien (siehe linienMelden).
function messen(o, fn) {
  o = o || {};
  const merk = lage, zaehl = new Map();
  const nummer = o.nummer || (img => { if (!zaehl.has(img)) zaehl.set(img, zaehl.size); return zaehl.get(img); });
  lage = { nummer, ausschnitt: o.ausschnitt || (() => null), frei: o.lage || null, collage: o.collage || null, felder: [], teile: [], linien: [], grenzen: [], basis: matrixUmkehr(ctx ? matrix() : [1, 0, 0, 1, 0, 0]) };
  const felder = lage.felder;
  felder.teile = lage.teile; felder.linien = lage.linien; felder.grenzen = lage.grenzen;
  try { fn(); } finally { lage = merk; }
  return felder;
}
// Feld unter einem Punkt der Seite (das zuletzt gezeichnete liegt oben) oder null
function feldBei(felder, x, y) {
  for (let k = (felder || []).length - 1; k >= 0; k--) {
    const e = felder[k].umriss || felder[k].ecken; let innen = false;
    for (let a = 0, b = e.length - 1; a < e.length; b = a++) if ((e[a][1] > y) !== (e[b][1] > y) && x < (e[b][0] - e[a][0]) * (y - e[a][1]) / (e[b][1] - e[a][1]) + e[a][0]) innen = !innen;
    if (innen) return felder[k];
  }
  return null;
}
// Ausschnitt eines Fotos um (dx, dy) Punkte der Seite verschieben, wie mit dem Finger: { fx, fy (0–100), zoom (ab 1) } → neuer Ausschnitt
function ausschnittVerschieben(feld, img, a, dx, dy) {
  a = Object.assign({ fx: 50, fy: 50, zoom: 1 }, a);
  const c = Math.cos(-feld.dreh), sn = Math.sin(-feld.dreh), lx = (dx * c - dy * sn) / feld.skala, ly = (dx * sn + dy * c) / feld.skala;
  const s = Math.max(feld.w / img.width, feld.h / img.height) * Math.max(1, a.zoom || 1);
  const rx = img.width - feld.w / s, ry = img.height - feld.h / s, grenz = v => Math.max(0, Math.min(100, v));
  if (rx > 0.5) a.fx = grenz(a.fx - lx / s / rx * 100);
  if (ry > 0.5) a.fy = grenz(a.fy - ly / s / ry * 100);
  return a;
}
function placeholder(x, y, w, h, r, p) {
  if (dry) return;
  ctx.save(); roundRect(x, y, w, h, r); ctx.fillStyle = p.fg + '22'; ctx.fill();
  font(600, w < 360 ? 60 : 34); ctx.fillStyle = p.fg + '99'; ctx.textAlign = 'center';
  ctx.fillText(w < 360 ? '+' : 'Foto hinzufügen', x + w / 2, y + h / 2 + (w < 360 ? 20 : 12)); ctx.restore();
}
function collageEintrag() {
  if (state.colN === 1) return COLLAGE_EINS;   // ab 2.3.0
  const lose = collageEintragVon(state.colN, state.colLay[state.colN] || 0); if (lose && lose.frei) return lose;   // ab 2.5.0
  const list = COLLAGES[state.colN] || COLLAGES[4];
  return list[state.colLay[state.colN] || 0] || list[0];
}
function collageCells() { return collageEintrag().c; }
// Baum mit anderer Lage seiner Linien (Nummern wie in collageRechnen: erst die Linie, dann ihre Teile)
function baumMit(baum, linien) {
  let nr = 0;
  return (function geh(k) {
    if (typeof k === 'number') return k;
    const e = linien[nr++] || [k.a, k.b];
    return { d: k.d, a: e[0], b: e[1], k: [geh(k.k[0]), geh(k.k[1])] };
  })(baum);
}
// wirksame Werte der Collage: Vorgaben, darüber die eigenen der App. alt: ohne eigene Werte und mit geraden Fotos wird gezeichnet wie
// vor 2.2.0 (Pixel für Pixel). Die Kennung bestimmt die App; ohne ihre Angabe „Fotozahl-Nummer der Anordnung“, z. B. '5-7'
function collageWerte(e) {
  const n = e.c.length, nr = e.nr || Math.max(0, (COLLAGES[n] || []).indexOf(e)), kennung = n + '-' + nr, q = lage && lage.collage;
  const w = Object.assign({ kennung, linien: null }, COLLAGE, cleanCollage(typeof q === 'function' ? q({ n, nr, kennung }) : q));
  w.n = n; w.nr = nr;
  const v = w.vorgabe && w.vorgabe.n === n && w.vorgabe.lay === nr ? w.vorgabe : null;   // ab 2.3.0: zählt wie die Linien der Anordnung selbst
  Object.assign(w, collageAufbau(e, v, w.teile));                       // ab 2.5.0: baum, formen, lose, karte, einfach
  // Werte ab 2.3.0 im Spiel (collageFrei); bis an den Rand zählen davon nur Ausrichtung und Titelgröße
  // ab 2.4.0 ebenso bei anderer Schriftgröße, dort sind alle Maße beweglich
  w.frei = andereGroesse() || w.ausrichtung !== 'left' || w.titelgross || (!w.voll && (w.ordnung !== 'ptx' || w.anteil != null || w.titelplatz != null || w.breit));
  w.alt = !v && w.einfach && e.art !== 'schraeg' && !w.linien && !w.voll && w.abstand === COLLAGE.abstand && w.ecken === COLLAGE.ecken;
  return w;
}
// Die Linien fürs Ziehen in der Vorschau melden: { nr, art: 'h' | 'v', a, b, von, bis, ecken (geteilte Fläche), eigen, collage: { kennung, n, nr,
// baum, flaeche, linien } }, Punkte der Seite wie bei den Feldern; linieVerschieben() rechnet damit
function linienMelden(w, F) {
  if (!lage || !lage.linien || dry) return;
  if (w.baum == null) return;
  const m = matrixMal(lage.basis, matrix()), flaeche = F.map(([u, v]) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]);
  const collage = { kennung: w.kennung, n: w.n, nr: w.nr, baum: w.baum, flaeche, linien: w.linien };
  collageRechnen(w.baum, flaeche, w.linien).linien.forEach(l => lage.linien.push(Object.assign(l, { collage })));
}
// Die Grenzen zwischen Fotos, Titel und Text melden (ab 2.7.0, lage.grenzen): { nr: 'foto' | 'titel', von, bis (Punkte der Seite), … } für
// grenzeVerschieben(). y: Höhe der Grenze auf der Seite, m: wirksame Maße { h, th, maxH, tz, maxT } in Punkten
function grenzenMelden(w, y, m) {
  if (!lage || !lage.grenzen || dry) return;
  const t = matrixMal(lage.basis, matrix()), N = H - SAFE_BOTTOM - mehrHoch() - SAFE_TOP, p = (u, v) => [t[0] * u + t[2] * v + t[4], t[1] * u + t[3] * v + t[5]];
  for (const nr of ['foto', 'titel']) if (y[nr] != null) lage.grenzen.push({ nr, art: 'h', grenze: true, von: p(PAD, y[nr]), bis: p(W - PAD, y[nr]), ordnung: w.ordnung, einheit: N * Math.hypot(t[2], t[3]),
    anteil: m.h / N, maxAnteil: m.maxH / N, titel: m.th / N, minTitel: m.tz / N, maxTitel: Math.max(m.th, m.maxT) / N, titelplatz: w.titelplatz, eigen: (nr === 'foto' ? w.anteil : w.titelplatz) != null });
}
// Fotos der Collage in der Fläche F (Viereck); der Rand bleibt bündig, der Abstand wirkt je zur Hälfte an den Linien
function collageFotos(p, w, F) {
  const bildrand = [F[0][1] <= 0, F[1][0] >= W, F[2][1] >= H, F[0][0] <= 0];   // welche Kanten der Fläche am Bildrand liegen: oben, rechts, unten, links
  collageRechnen(w.baum, F, w.linien).felder.forEach(f => {
    if (w.formen[f.i]) { formFoto(p, f, w); return; }                   // ab 2.5.0
    const d = w.abstand ? Math.min(w.abstand / 2, dicke(f.ecken) * .3) : -.6;   // ohne Abstand ein Hauch Überdeckung, sonst blitzt der Grund durch
    const P = einruecken(f.ecken, f.innen.map(i => i ? d : 0));
    // Ecken am Bildrand bleiben eckig
    const eckig = k => bildrand[k] && !f.innen[k];
    viereckFoto(photo(f.i), P, P.map((_, i) => eckig(i) || eckig((i + 3) % 4) ? 0 : w.ecken), p);
  });
  losesZeichnen(p, w, F);
}
// ab 2.5.0: Foto (oder Platzhalter) in einer Form der Größe w × h um (0, 0); rand > 0: heller Rand mit Schatten wie bei einem Abzug
function inForm(p, i, form, w, h, ecken, rand) {
  const img = photo(i), pfad = () => form === 'feld' ? roundRect(-w / 2, -h / 2, w, h, Math.min(ecken, w * .42, h * .42)) : formPfad(form, w, h);
  const um = form === 'feld' || formUmrisse(form).length > 1 || form.length === 1 ? null : formUmrisse(form)[0].map(([u, v]) => [u * w, v * h]);
  if (img) feldMerken(img, -w / 2, -h / 2, w, h, null, um, form !== 'feld');
  if (dry) return;
  if (rand) {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 8;
    pfad(); ctx.strokeStyle = '#fffdf8'; ctx.lineWidth = rand * 2; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
  }
  ctx.save(); pfad();
  if (img) { ctx.clip(); if (state.fit === 'contain' && form === 'feld') contain(img, -w / 2, -h / 2, w, h); else cover(img, -w / 2, -h / 2, w, h); }
  else {
    if (rand) { ctx.fillStyle = p.bg1; ctx.fill(); }
    ctx.fillStyle = p.fg + '22'; ctx.fill(); font(600, 60); ctx.fillStyle = p.fg + '99'; ctx.textAlign = 'center'; ctx.fillText('+', 0, 20);
  }
  ctx.restore();
}
// Foto mit Form in einer Fläche des Baums: so groß wie möglich um ihre Mitte
function formFoto(p, f, w) {
  const d = Math.min(w.abstand / 2, dicke(f.ecken) * .3), P = einruecken(f.ecken, f.innen.map(i => i ? d : 0)), [, , b, h] = kasten(P), g = Math.min(b, h) * .97;
  const [fb, fh] = w.formen[f.i].length === 1 ? formMass(w.formen[f.i], b * .97, h * .97) : [g, g];
  ctx.save(); ctx.translate(P.reduce((a, q) => a + q[0], 0) / 4, P.reduce((a, q) => a + q[1], 0) / 4);
  inForm(p, f.i, w.formen[f.i], fb, fh, 0, 0); ctx.restore();
}
// Lose Fotos über der Fläche F, nach Ebene. Sie stehen auch in felder.teile (wie bei teileZeichnen, dazu platz und gemischt: es gibt daneben
// Fotos in Flächen); x und y ihrer Lage sind Anteile der Fotofläche, seite ist deren Größe
function losesZeichnen(p, w, F) {
  const [X, Y, B, HH] = kasten(F), rand = w.baum != null || w.karte ? 16 : 0;
  w.lose.forEach(l => {
    const [b, h] = loseMass(l, B, HH, w.abstand), img = photo(l.i) || null;
    ctx.save(); ctx.translate(X + l.x * B, Y + l.y * HH); ctx.rotate(l.r * Math.PI / 180);
    if (lage && lage.teile && !dry && img) {
      const m = matrixMal(lage.basis, matrix()), q = (u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]], a = l.auto;
      lage.teile.push({ art: 'foto', i: l.i, bild: img, platz: l.i, gemischt: w.baum != null, form: l.form, ecken: [q(-b / 2, -h / 2), q(b / 2, -h / 2), q(b / 2, h / 2), q(-b / 2, h / 2)],
        mitte: q(0, 0), w: b, h, seite: { w: B, h: HH }, lage: { x: l.x, y: l.y, s: l.s, r: l.r, z: l.z }, auto: { x: a.x, y: a.y, s: a.s, r: a.r, z: a.z }, frei: l.eigen });
    }
    inForm(p, l.i, l.form, b, h, w.ecken, rand); ctx.restore();
  });
}
// Fotos in der Fläche x, y, w, h samt Linien; ohne eigene Werte (alt) gezeichnet wie vor 2.2.0
function collageFlaeche(p, wahl, x, y, w, h) {
  const F = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], gap = 20, e = 1e-6;
  if (!wahl.alt || wahl.breit) collageFotos(p, wahl, F);
  else collageCells().forEach(([cx, cy, cw, ch], i) => {
    // halber Abstand an jeder Kante, die nicht am Rand der Collagefläche liegt
    const x0 = x + cx * w + (cx > e ? gap / 2 : 0), x1 = x + (cx + cw) * w - (cx + cw < 1 - e ? gap / 2 : 0);
    const y0 = y + cy * h + (cy > e ? gap / 2 : 0), y1 = y + (cy + ch) * h - (cy + ch < 1 - e ? gap / 2 : 0);
    photo(i) ? place(photo(i), x0, y0, x1 - x0, y1 - y0, 28) : placeholder(x0, y0, x1 - x0, y1 - y0, 28, p);
  });
  linienMelden(wahl, F);
}
// Titel der Collage: [Größe, Zeilenabstand]; mit den Werten ab 2.3.0 kleiner, wenn sonst ein langes Wort über den Rand liefe
// ab 2.4.0 mal k (Schriftgröße des Titels); 120 % sind genau „titelgross“
function titelMass(w, b, k = titelWunsch()) {
  const gr = Math.round((w.titelgross ? 96 : 80) * k), tz = Math.round((w.titelgross ? 110 : 92) * k);
  if (!w.frei) return [gr, tz];
  font(800, gr, 'head');
  const eng = Math.min(1, b / Math.max(1, ...state.title.split(/\s+/).map(t => ctx.measureText(t).width)));
  return eng < 1 ? [Math.floor(gr * eng), Math.round(tz * eng)] : [gr, tz];
}
// Collage mit Reihenfolge, Anteil, Ausrichtung, großem Titel oder randloser Fotofläche (ab 2.3.0). Automatisch (ohne anteil): Fotos so groß
// wie sonst (bis 1150), Text höchstens zwei Zeilen. Mit anteil: Höhe der Fotofläche wie gewählt, der Text mit seinen Absätzen füllt den Rest.
// Wird es eng, geben zuerst weitere Zeilen des Titels nach (ab der dritten), dann die Fotofläche; Platz für eine Zeile Text bleibt frei.
// Ab 2.4.0 rechnen alle Maße mit der Schriftgröße (kx: Text). Ehe Zeilen des Titels wegfallen, wird er kleiner: bis 100 %, ab 120 % nur bis
// 120 % (dort fallen Zeilen weg wie bei „titelgross“, damit umgerechnete Collagen gleich aussehen).
function collageFrei(p, w) {
  const b = W - 2 * PAD, kx = textFaktor(400, 42, b), xg = mal(42, kx);
  let kt = titelWunsch(), m = collagePlan(w, b, kt, kx, xg);
  const mind = kt >= 1.2 ? 1.2 : 1;
  while (kt > mind && m.tn < m.alle) { kt = Math.max(mind, Math.round((kt - .02) * 1000) / 1000); m = collagePlan(w, b, kt, kx, xg); }
  const { eigen, ord, gr, tz, z, marke, uText, text, platzhalter, nach, t0, textOben, tn, n, h, y, ganzOben, mehr, rauf, runter, luft, xn } = m;
  if (!w.breit) collageFlaeche(p, w, PAD, y, b, h);
  else { const y0 = ganzOben ? 0 : y; collageFlaeche(p, w, 0, y0, W, (ord === 'txp' ? H : y + h) - y0); }
  if (w.breit && ord === 'txp') {                                       // Fußzeile und Wasserzeichen stehen auf den Fotos
    tplInk = '#ffffff';
    if (state.footer.trim() || markePlatz) dunklerVerlauf(Math.min(H - SAFE_BOTTOM - 70, marke - 10), y);
  }
  const titelY = (ord === 'ptx' ? y + h + nach : t0) + luft / 2;
  font(800, gr, 'head'); ctx.fillStyle = p.fg;
  if (tn && !platzhalter) titelBlock(PAD, titelY, b, tz, tn, w.ausrichtung, true);
  const textY = ord === 'txp' ? textOben(tn) : ord === 'tpx' || !tn ? y + h + 76 + rauf : titelY + luft / 2 + tn * tz + 10 + rauf;
  const room = Math.floor(((ord === 'txp' ? y - 50 - runter : uText) - textY) / z + 1e-6) + 1;
  font(400, xg, 'text'); ctx.fillStyle = p.fg; ctx.globalAlpha = w.grund === 'stil' ? .85 : 1;   // auf einfarbigem Grund voll, sonst zu wenig Kontrast
  bodyBlock(text, PAD, textY, b, z, Math.max(0, eigen ? room : Math.min(mehr, room)), w.ausrichtung, true); ctx.globalAlpha = 1;
  footerLine(p, w.breit && ord === 'txp' ? '#ffffff' : undefined);
  const mitTitel = tn && !platzhalter;
  grenzenMelden(w, { foto: ord === 'txp' ? y - 24 : y + h + 24, titel: !mitTitel ? null : ord === 'tpx' ? y - 24 : xn ? textY - 32 * kx - 22 : null },
    { h, th: tn * tz + luft, maxH: m.maxH, tz, maxT: m.maxT });
}
// Maße dazu: Lage und Höhe der Fotofläche, Zeilen von Titel (tn von alle) und Text (n)
function collagePlan(w, b, kt, kx, xg) {
  const eigen = w.anteil != null || w.titelplatz != null, ord = w.ordnung, N = H - SAFE_BOTTOM - mehrHoch() - SAFE_TOP, [gr, tz] = titelMass(w, b, kt), z = 56 * kx;
  const mehr = zeilenBei(2 + zeileMehr(), kx), rauf = auf(kx, 42), runter = Math.max(0, ab(kx, 42));
  const top = SAFE_TOP - 40, marke = markePlatz ? markeOben() : Infinity;
  const uText = Math.min(H - SAFE_BOTTOM - 30, marke - 12) - runter, uTitel = Math.min(H - SAFE_BOTTOM - 38, Math.min(H - SAFE_BOTTOM, marke) - gr * .46);   // letzte Grundlinien
  const uFoto = Math.min(H - SAFE_BOTTOM - 40, marke - 14);
  const text = eigen ? String(state.text || '') : oneLine(String(state.text || ''));
  font(400, xg, 'text'); const xn = mitText() ? bodyLayout(text, b, eigen ? Infinity : mehr).lines.length : 0;
  // oben ohne Titel bleibt sein Platz automatisch frei wie sonst, damit die Fotofläche beim Einstellen nicht springt
  const platzhalter = !state.title.trim() && ord === 'ptx' && !eigen;
  font(800, gr, 'head'); const alle = state.title.trim() ? wrap(state.title, b).length : platzhalter ? 1 : 0;
  const nach = 110 + (gr - 80) * .75, t0 = SAFE_TOP + gr;         // Fotos → Titel; erste Grundlinie des Titels, wenn er oben steht
  // Bereich des Titels (ab 2.7.0): so viele Zeilen, wie hineinpassen, mindestens eine; was übrig bleibt (luft), verteilt sich über und unter ihm
  const bereich = alle && w.titelplatz != null ? Math.max(tz, w.titelplatz * N) : 0, passtT = bereich ? Math.max(1, Math.min(alle, Math.floor(bereich / tz + .02))) : alle;
  let luft = 0; const titelEnde = tn => t0 + (tn - 1) * tz + (tn ? luft : 0), textOben = tn => tn ? titelEnde(tn) + tz + 10 + rauf : SAFE_TOP + 42 + rauf;
  // Platz für die Fotos bei tn Zeilen Titel und n Zeilen Text: [von, bis]
  const platz = (tn, n) => {
    const kopf = tn ? titelEnde(tn) + gr * .3 + 30 : top, text1 = uText - (n - 1) * z;
    if (ord === 'tpx') return [kopf, n ? text1 - 76 - rauf : uFoto];
    if (ord === 'txp') return [n ? textOben(tn) + (n - 1) * z + 50 + runter : kopf, uFoto];
    return [top, n ? text1 - (tn ? nach + tn * tz + luft + 10 + rauf : 76 + rauf) : tn ? uTitel - nach - (tn - 1) * tz - luft : uFoto];
  };
  const hoch = (tn, n) => { const [v, u] = platz(tn, n); return u - v; }, soll = w.anteil != null ? w.anteil * N : 1150, eins = Math.min(1, xn);
  let tn = passtT; while (tn > 1 && hoch(tn, eins) < (eigen && tn > 2 ? soll : Math.min(soll, 300))) tn--;
  const maxT = tn * tz + Math.max(0, hoch(tn, eins) - soll);
  if (bereich) luft = Math.max(0, Math.min(bereich, maxT) - tn * tz);    // die Fotofläche geht vor, erst dann kommt die Luft um den Titel
  const n = eigen || hoch(tn, xn) < 300 ? eins : xn, h = passend(soll, hoch(tn, n));
  const y = ord === 'txp' ? uFoto - h : platz(tn, n)[0], ganzOben = ord === 'ptx' || (ord === 'tpx' && !tn);
  return { eigen, ord, gr, tz, z, marke, uText, text, platzhalter, nach, t0, textOben, tn, alle, n, h, y, ganzOben, mehr, rauf, runter, luft, xn, maxT, maxH: hoch(tn, eins) };
}
// dunkler Verlauf unter weißer Schrift auf Fotos: ab oben kräftig, darüber weich auslaufend, nie höher als ab
function dunklerVerlauf(oben, ab = 0) {
  if (dry) return;
  const s = Math.max(ab, oben - 280), g = ctx.createLinearGradient(0, s, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(Math.max(.01, (oben - s) / (H - s)), 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,.85)');
  ctx.fillStyle = g; ctx.fillRect(0, s, W, H - s);
}
function helligkeit(c) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}
const kontrast = (a, b) => { const x = helligkeit(a), y = helligkeit(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
// Farbsatz für einen einfarbigen Grund aus den Farben des Stils: 'hell', 'dunkel' oder 'akzent'; die Schrift hat mindestens Kontrast 4,5
function collageGrund(p, art) {
  const nach = [p.bg1, p.bg2, p.acc, p.fg].sort((a, b) => helligkeit(a) - helligkeit(b)), farbig = papierFarben(p).papier;
  let f = art === 'hell' ? mischen(farbig, '#ffffff', .45) : art === 'dunkel' ? mischen(nach[0], '#000000', .35) : p.acc;
  const schrift = () => kontrast(f, '#ffffff') >= kontrast(f, '#1f1a14') ? '#ffffff' : '#1f1a14';
  let fg = schrift();
  for (let i = 0; i < 20 && kontrast(f, fg) < 4.6; i++) f = mischen(f, fg === '#ffffff' ? '#000000' : '#ffffff', .06);
  return Object.assign({}, p, { bg1: f, bg2: f, fg });
}
// Collage bis an den Rand: die Fotos füllen die Seite, Titel und Text stehen weiß darüber (in den sicheren Zonen) auf einem dunklen Verlauf
function collageVoll(p, w) {
  const F = [[0, 0], [W, 0], [W, H], [0, H]], b = W - 2 * PAD;
  collageFotos(p, w, F); linienMelden(w, F); deco(p, 'photo');
  const kx = textFaktor(400, 42, b), xg = mal(42, kx), z = 56 * kx, mehr = zeilenBei(2 + zeileMehr(), kx);   // Schriftgröße des Texts (ab 2.4.0)
  const [gr, tz] = titelMass(w, b), weg = (w.frei ? gr * .95 : 66) + auf(kx, 42);   // ab 2.3.0: großer Titel, mittig; weg = Titel → Text
  // letzte Grundlinie über Fußzeile und Wasserzeichen; mit den Werten ab 2.3.0 auch, wenn das Wasserzeichen über einer langen Fußzeile steht
  const text = oneLine(state.text); font(400, xg, 'text'); const bn = mitText() ? bodyLayout(text, b, mehr).lines.length : 0;
  const unten = Math.min(H - SAFE_BOTTOM - 75, w.frei && markePlatz ? markeOben() - (bn ? 12 + Math.max(0, ab(kx, 42)) : gr * .46) : Infinity);
  const ty = bn ? unten - (bn - 1) * z : unten + weg;                   // erste Grundlinie des Texts
  font(800, gr, 'head'); const max = Math.max(1, Math.floor((ty - weg - SAFE_TOP - gr) / tz) + 1);
  const tn = state.title.trim() ? Math.min(max, wrap(state.title, b).length) : 0, y0 = ty - weg - (tn - 1) * tz;
  const oben = tn ? y0 - gr : bn ? ty - 50 - auf(kx, 42) : H - SAFE_BOTTOM - 70;
  tplInk = '#ffffff';
  if (tn || bn || state.footer.trim() || markePlatz) dunklerVerlauf(oben);
  ctx.fillStyle = '#ffffff';
  if (tn) titelBlock(PAD, y0, b, tz, max, w.ausrichtung, w.frei);
  font(400, xg, 'text'); bodyBlock(text, PAD, ty, b, z, bn ? mehr : 0, w.ausrichtung, w.frei);
  footerLine(p, '#ffffff');
}
function footerLine(p, color) {
  const f = state.footer.trim(); if (!f) return;
  font(600, 34); ctx.fillStyle = color || p.fg; ctx.globalAlpha = 0.85;
  ctx.fillText(f, PAD, H - SAFE_BOTTOM + 20); ctx.globalAlpha = 1;
}

// Mehr Platz im WhatsApp-Status (ab 2.8.0, Karte #221), je 60 Punkte und eine Zeile Text (zeileMehr); die Fotos behalten ihre Größe
// (mehrHoch abziehen). oben: gemessen an fremden Status verdecken Balken, Bild und Name nur die obersten 55 Punkte (Handy 19,5:9), auf
// kürzeren Handys (18:9) knapp 150. unten: nur ohne Fußzeile und ohne Wasserzeichen, deren Platz gehört dann dem Text; die Schrift endet
// höher als sonst die Adresse unter dem Wasserzeichen, also auch über einer Bildunterschrift.
// mehrPlatz({ oben, unten }, fn) ruft fn mit dieser Zone auf; die App entscheidet, wann (bei seite() mit mehrPlatz: true, nie für format).
const MEHR = 60, mehrHoch = () => obenMehr + untenMehr, zeileMehr = () => Math.round(mehrHoch() / MEHR);
function mehrPlatz(wo, fn) {
  if (mehrHoch()) return fn();
  const merk = [SAFE_TOP, SAFE_BOTTOM, markePlatz];
  if (wo.oben) { obenMehr = Math.min(MEHR, SAFE_TOP); SAFE_TOP -= obenMehr; }
  if (wo.unten) { untenMehr = Math.min(MEHR, SAFE_BOTTOM); SAFE_BOTTOM -= untenMehr; markePlatz = false; }
  try { return fn(); } finally { [SAFE_TOP, SAFE_BOTTOM, markePlatz] = merk; obenMehr = untenMehr = 0; }
}

// ---------- Vorlagen ----------
// ---- Formatfest (19.11.2026): Die Vorlagen passen sich der Höhe der Seite an (Status 1080 × 1920, Fotobuch-Seiten). Fotos und
// Flächen werden nur kleiner, wenn Titel und Text sonst nicht auf die Seite oder über die Fußzeile passen; was im Status schon passte,
// bleibt Pixel für Pixel gleich. Geprüft mit tests/formate-pruefung.mjs (kein Text außerhalb der Seite, keiner überdeckt anderen).
const fussOben = () => H - SAFE_BOTTOM - 8;                        // Oberkante der Fußzeile (Grundlinie bei H - SAFE_BOTTOM + 20, Schrift 34 px)
// größerer Titel oben auf der Seite (ab 2.4.0): höchstens zwei Zeilen und drei Zehntel der freien Höhe
const titelOben = lh => (n, k) => n <= 2 && n * lh * k <= .3 * (H - SAFE_TOP - SAFE_BOTTOM);
// Text unter Fotos in Filmstreifen und Vorher/Nachher: eine Zeile, wenn sie passt; mit mehrPlatz eine oder zwei mehr (ab 2.8.0)
const zeilenUnten = (y, grund, lh) => y >= H - SAFE_BOTTOM - 60 ? 0 : 1 + Math.max(0, Math.min(zeileMehr(), Math.floor((H - SAFE_BOTTOM - 20 - grund) / lh)));
const passend = (soll, frei, min = 140) => Math.max(min, Math.min(soll, frei));   // so groß wie bisher, höchstens so groß wie frei
// Filmstreifen und Vorher/Nachher (ab 2.4.0): Faktoren für Titel (Größe g, Zeilenabstand lh) und Text unter den Fotos, zu = Zuschlag Titel → Text
function unterFotos(g, lh) {
  const b = W - 2 * PAD, kt = titelFaktor(800, g, b, n => n <= 2), kx = textFaktor(400, 42, b);
  return { kt, kx, zu: lh - lh * kt + ab(kt, g) + auf(kx, 42) };
}
// Zeichen von Imagicosmos (marke/imagicosmos.svg aus dem Repo imagicosmos, nachgezeichnet): Platte in Nachtviolett, darauf das
// Sofortbild mit vier Menschen in den Projektfarben unter einem Sternbild aus vier Sternen, darunter vier Punkte. x, y = linke obere Ecke, s = Kantenlänge.
function imagicosmosZeichen(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 512, s / 512);
  const gr = (x0, y0, x1, y1, st) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  roundRect(0, 0, 512, 512, 114); ctx.fillStyle = gr(0, 0, 512, 512, [[0, '#0b1026'], [.52, '#2e1065'], [1, '#7c3aed']]); ctx.fill();
  ctx.translate(256, 252); ctx.rotate(-4 * Math.PI / 180); ctx.translate(-256, -252);
  ctx.save(); ctx.shadowColor = 'rgba(30,10,42,.3)'; ctx.shadowBlur = 14 * s / 512; ctx.shadowOffsetY = 5 * s / 512;
  roundRect(106, 77, 300, 350, 11); ctx.fillStyle = '#fffdf8'; ctx.fill(); ctx.restore();
  ctx.fillStyle = gr(0, 99.5, 0, 343, [[0, '#0f172a'], [1, '#312e81']]); ctx.fillRect(128.5, 99.5, 255, 243.5);
  ctx.save(); ctx.beginPath(); ctx.rect(128.5, 99.5, 255, 243.5); ctx.clip();
  const sterne = [[170, 150, '#f59e0b'], [226, 127, '#22b8cf'], [290, 127, '#818cf8'], [346, 150, '#4ade80']];
  ctx.strokeStyle = 'rgba(255,250,242,.55)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); sterne.forEach(([sx, sy], i) => i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy)); ctx.stroke();
  sterne.forEach(([sx, sy, c]) => {
    ctx.fillStyle = c; ctx.globalAlpha = .22; ctx.beginPath(); ctx.arc(sx, sy, 20.1, 0, 7); ctx.fill();
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(sx, sy, 11.5, 0, 7); ctx.fill();
  });
  // Menschen: Kopf und Körper (hinten außen, vorn innen)
  [[180, 208, 27, 138.2, 221.8, 268, 241, '#f59e0b'], [332, 208, 27, 290.1, 373.9, 268, 241, '#4ade80'],
   [228, 236, 28, 184.6, 271.4, 298, 270, '#22b8cf'], [284, 236, 28, 240.6, 327.4, 298, 270, '#818cf8']].forEach(([cx, cy, r, l, re, y1, y0, c]) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(l, 343); ctx.lineTo(l, y1); ctx.quadraticCurveTo(l, y0, cx, y0); ctx.quadraticCurveTo(re, y0, re, y1); ctx.lineTo(re, 343); ctx.closePath(); ctx.fill();
  });
  ctx.restore();
  ctx.strokeStyle = 'rgba(31,36,48,.16)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(150, 385); ctx.lineTo(362, 385); ctx.stroke();
  ['#c2410c', '#0e7490', '#4338ca', '#15803d'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(150 + i * 70.7, 385, 13, 0, 7); ctx.fill(); });
  ctx.restore();
}

// Briefmarke der Postkarte im Querformat: gezackter Rand in der Farbe des Stils, innen ein helles Feld mit dem Zeichen und dem
// Schriftzug „Imagicosmos“ („cosmos“ in Violett wie in der Marke). k = Maßstab der Karte, paper = Farbe der Karte (für die Zacken).
function briefmarke(p, sx, sy, sw, sh, k, paper) {
  const rand = isDark(p.bg1) ? p.bg1 : p.acc;
  ctx.fillStyle = rand; ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = paper;
  const nx = Math.round(sw / 21), ny = Math.round(sh / 21);
  for (let i = 0; i <= nx; i++) for (const yy of [sy, sy + sh]) { ctx.beginPath(); ctx.arc(sx + i * sw / nx, yy, 8 * k, 0, 7); ctx.fill(); }
  for (let i = 0; i <= ny; i++) for (const xx of [sx, sx + sw]) { ctx.beginPath(); ctx.arc(xx, sy + i * sh / ny, 8 * k, 0, 7); ctx.fill(); }
  const fx = sx + 18 * k, fy = sy + 18 * k, fw = sw - 36 * k, fh = sh - 36 * k;
  ctx.fillStyle = '#fffdf8'; ctx.fillRect(fx, fy, fw, fh);
  ctx.strokeStyle = rand; ctx.lineWidth = 2 * k; ctx.strokeRect(fx + 6 * k, fy + 6 * k, fw - 12 * k, fh - 12 * k);
  // Schriftzug unten über die ganze Breite, Zeichen darüber in der Mitte
  let gr = 40 * k; const fam = '"Josefin Sans", Inter, sans-serif';
  ctx.font = `700 ${gr}px ${fam}`;
  const a = ctx.measureText('Imagi').width, b = ctx.measureText('cosmos').width, frei = fw - 48 * k;
  if (a + b > frei) { gr *= frei / (a + b); ctx.font = `700 ${gr}px ${fam}`; }
  const wa = ctx.measureText('Imagi').width, wb = ctx.measureText('cosmos').width, tx = fx + (fw - wa - wb) / 2, ty = fy + fh - 16 * k;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#1f2430'; ctx.fillText('Imagi', tx, ty);
  const g = ctx.createLinearGradient(tx + wa, 0, tx + wa + wb, 0); g.addColorStop(0, '#6d28d9'); g.addColorStop(1, '#7c3aed');
  ctx.fillStyle = g; ctx.fillText('cosmos', tx + wa, ty);
  const zs = Math.min(fh - gr - 34 * k, fw * .5);
  imagicosmosZeichen(fx + (fw - zs) / 2, fy + 12 * k, zs);
}

// Titel und Text unten auf einem bildfüllenden Foto (Foto + Text, ab 2.10.0 auch Fotoland): { oben, leer(p), verlauf(farbe, mehr), schreiben() }.
// Der Text wächst von unten nach oben, höchstens bis etwa zur Bildmitte (auf kleinen Seiten bis knapp unter den oberen Rand)
function fotoText() {
  const b = W - 2 * PAD, hoch = Math.min(720 + mehrHoch(), H - SAFE_BOTTOM - 85 - SAFE_TOP - 20);
  // Lage bei den Faktoren kt (Titel) und kx (Text): y = oberer Rand, t = erste Grundlinie des Titels, x = die des Texts
  const plan = (kt, kx) => {
    font(800, mal(92, kt), 'head'); const tn = wrap(state.title, b).length;
    font(400, mal(44, kx), 'text'); const bmax = Math.max(1, Math.floor((hoch - tn * 104 * kt) / (60 * kx)));
    const bn = bodyLayout(state.text, b, bmax).lines.length, x = H - SAFE_BOTTOM - 75 - (bn - 1) * 60 * kx;   // die letzte Zeile endet über dem Wasserzeichen
    const t = x - 114 - ab(kt, 92) - auf(kx, 44) - (tn - 1) * 104 * kt;
    return { kt, kx, bmax, x, t, y: t - 60 * kt };
  };
  const kx = textFaktor(400, 44, b); font(400, mal(44, kx), 'text');
  const platz = mitText() ? Math.min(2, wrap(state.text, b).length) * 60 * kx : 0;   // ein größerer Titel lässt dem Text zwei Zeilen
  const kt = titelFaktor(800, 92, b, (n, k) => n * 104 * k + platz <= hoch);
  const eins = plan(1, 1), l = kt === 1 && kx === 1 ? eins : plan(kt, kx), y = l.y;
  return {
    oben: state.title.trim() ? l.t - 80 * kt : l.x - 48 * kx,
    leer(p) {                                                  // Platzhalter über dem Text; ist dafür kein Platz, entfällt er
      bgGradient(p); const py = Math.min(500, SAFE_TOP + 250, Math.max(SAFE_TOP, y - 20 - 300)), room = y - 20 - py;
      if (room >= 80) placeholder(PAD, py, W - 2 * PAD, Math.min(700, room), 40, p);
    },
    verlauf(farbe, mehr = 0) {
      const ab0 = H * 0.45 - mehr, von = verlaufStart(ab0, eins.y, y, Math.max(kt, kx)), g = ctx.createLinearGradient(0, von, 0, H);   // wächst mit der Schrift (ab 2.4.0)
      g.addColorStop(0, `rgba(${farbe},0)`); g.addColorStop(1, `rgba(${farbe},0.85)`);
      ctx.fillStyle = g; if (von === H * 0.45) ctx.fillRect(0, H * 0.45, W, H * 0.55); else ctx.fillRect(0, Math.max(0, von), W, H - Math.max(0, von));
    },
    schreiben() {
      ctx.fillStyle = '#fff'; font(800, mal(92, kt), 'head'); titelBlock(PAD, l.t, b, 104 * kt, Infinity);
      font(400, mal(44, kx), 'text'); ctx.fillStyle = '#ffffffdd'; bodyBlock(state.text, PAD, l.x, b, 60 * kx, l.bmax);
    },
  };
}
const TEMPLATES = {
  photo(p) {
    const img = photo(0), t = fotoText();
    if (img) { place(img, 0, 0, W, H); deco(p, 'photo'); } else t.leer(p);
    t.verlauf('0,0,0'); t.schreiben(); footerLine(p, '#ffffff');
  },
  fotoland(p) { fotoland(p); },   // ab 2.10.0, Imagiclique Karte #50, siehe unten
  fotostapel(p) { fotostapel(p); },   // ab 2.11.0, Imagiclique Karte #232, siehe unten
  eintauchen(p) { eintauchen(p); },   // ab 2.12.0, Imagiclique Karte #233, siehe unten
  feuerwerk(p) { feuerwerk(p); },   // ab 2.13.0, Imagiclique Karte #235, siehe unten
  report(p) {
    bgGradient(p);
    let y = SAFE_TOP;
    const kx = textFaktor(400, 46, W - 2 * PAD - 50 * Math.max(1, textWunsch())), rein = 50 * kx, lh = 60 * kx;
    // ein größerer Titel lässt dem Foto mindestens 300 Punkte und darunter Platz für Stichpunkte
    const kt = titelFaktor(800, 84, W - 2 * PAD, (n, k) => H - SAFE_BOTTOM - 190 - auf(kx, 46) - (y + 166 + auf(k, 84) + ab(k, 84) + (n - 1) * 96 * k) >= 300);
    font(800, mal(84, kt), 'head'); ctx.fillStyle = p.fg; y = titelBlock(PAD, y + 70 + auf(kt, 84), W - 2 * PAD, 96 * kt, Infinity) - 96 * kt + 96 + ab(kt, 84);   // ohne Etikett „BERICHT“ (Wunsch des Nutzers, 19.11.2026)
    const ph = passend(640, H - SAFE_BOTTOM - mehrHoch() - 60 - 120 - auf(kx, 46) - (y + 10), 120);   // darunter Platz für mindestens zwei Stichpunkte
    if (photo(0)) place(photo(0), PAD, y + 10, W - 2 * PAD, ph, 36);
    else placeholder(PAD, y + 10, W - 2 * PAD, ph, 36, p);
    y += ph + 100 + auf(kx, 46);
    font(400, mal(46, kx), 'text');
    // Stichpunkte, solange Platz ist; ein zu langer Punkt wird geteilt, der Rest steht auf dem nächsten Bild
    const items = state.text.split('\n').filter(s => s.trim()), last = H - SAFE_BOTTOM - 60;
    let k = 0, rest = '';
    for (; k < items.length; k++) {
      const room = Math.floor((last - y) / lh) + 1;
      if (room < 1) break;
      ctx.fillStyle = p.acc; ctx.beginPath(); ctx.arc(PAD + 12 * kx, y - 15 * kx, 11 * kx, 0, 7); ctx.fill();
      ctx.fillStyle = p.fg; y = bodyBlock(items[k].trim(), PAD + rein, y, W - 2 * PAD - rein, lh, room) + 22 * kx;
      if (spill) { rest = spill; k++; break; }
    }
    spill = [rest, ...items.slice(k)].filter(Boolean).join('\n');
    footerLine(p);
  },
  collage(p) {
    const wahl = collageWerte(collageEintrag());                        // ab 2.2.0: eigene Linien, Abstand, Ecken, Grund, bis an den Rand
    if (wahl.grund !== 'stil') {
      p = collageGrund(p, wahl.grund); tplInk = p.fg;
      if (!dry) { ctx.fillStyle = p.bg1; ctx.fillRect(0, 0, W, H); deco(p, 'back', .45); }
    } else bgGradient(p);
    if (wahl.voll) { collageVoll(p, wahl); return; }
    if (wahl.frei) { collageFrei(p, wahl); return; }                    // ab 2.3.0: Reihenfolge, Anteil, Ausrichtung, Titelgröße, randlos
    const top = SAFE_TOP - 40, w = W - 2 * PAD;
    font(800, 80, 'head'); const tn = Math.max(1, wrap(state.title, w).length);
    const areaH = passend(1150, fussOben() - mehrHoch() - top - (110 + (tn - 1) * 92 + (mitText() ? 124 : 30)));   // darunter müssen der Titel und (ab 2.1.1) eine Textzeile über die Fußzeile passen
    collageFlaeche(p, wahl, PAD, top, w, areaH);
    let y = top + areaH + 110;
    font(800, 80, 'head'); ctx.fillStyle = p.fg; y = titelBlock(PAD, y, w, 92, Infinity);
    font(400, 42, 'text'); ctx.fillStyle = p.fg; ctx.globalAlpha = .85;
    const room = Math.floor((H - SAFE_BOTTOM - 30 - (y + 10)) / 56) + 1;   // nur so viele Zeilen, wie über der Fußzeile Platz haben
    bodyBlock(oneLine(state.text), PAD, y + 10, w, 56, Math.max(0, Math.min(2 + zeileMehr(), room))); ctx.globalAlpha = 1;
    footerLine(p);
    if (lage && lage.grenzen && !dry) {                                 // ab 2.7.0: gleiche Maße, wie collageFrei sie beim ersten Ziehen nimmt
      const m = collagePlan(Object.assign({}, wahl, { anteil: areaH / (H - SAFE_BOTTOM - mehrHoch() - SAFE_TOP) }), w, 1, 1, 42);
      grenzenMelden(wahl, { foto: top + areaH + 24, titel: state.title.trim() && m.xn ? y + 10 - 54 : null }, { h: areaH, th: tn * 92, maxH: m.maxH, tz: 92, maxT: m.maxT });
    }
  },
  quote(p) {
    bgGradient(p);
    if (photo(0)) { ctx.globalAlpha = .18; cover(photo(0), 0, 0, W, H); ctx.globalAlpha = 1; }
    const my = Math.min(SAFE_TOP + 390, H / 3);                      // Grundlinie des Anführungszeichens (Status: 640)
    if (state.text.trim()) { font(800, Math.min(360, Math.round(my * 1.2)), 'head'); ctx.fillStyle = p.acc; ctx.fillText('“', PAD - 10, my); }
    // Der Text steht hier in der Schrift des Titels, die Unterschrift in Modern. Hat der Text eine eigene Schrift (ab 2.4.0), ist es umgekehrt.
    const b = W - 2 * PAD, art = textSchrift() ? 'text' : 'head', artT = textSchrift() ? 'head' : 'body', name = '— ' + state.title;
    const kx = textFaktor(600, 70, b, null, art), lh = 92 * kx; let kt = titelWunsch();
    if (kt > 1) { font(800, mal(44, kt), artT); kt = Math.max(1, Math.min(kt, kt * b / ctx.measureText(name).width)); }   // einzeilig
    font(800, mal(44, kt), artT); const zuBreit = b / ctx.measureText(name).width;   // ab 2.9.0: langer Titel erst bis 80 % kleiner, dann gekürzt
    if (state.title.trim() && zuBreit < 1) kt = Math.max(Math.min(kt, .8), kt * Math.floor(zuBreit * 100) / 100);
    const tief = 50 + ab(kx, 70) + auf(kt, 44);                        // letzte Zeile + 92 → Unterschrift
    font(600, mal(70, kx), art); ctx.fillStyle = p.fg;
    const body = state.text.replace(/\n/g, ' ');
    const platz = fussOben() - (state.title.trim() ? 92 + tief + 14 + Math.max(0, ab(kt, 44)) : 25 + Math.max(0, ab(kx, 70)));   // letzte Grundlinie: Unterschrift steht 142 px tiefer, dann die Fußzeile
    const von = my + 80 + auf(kx, 70), maxL = Math.max(1, Math.min(zeilenBei(9 + zeileMehr(), kx), Math.floor((platz - von) / lh) + 1));
    const lines = bodyLayout(body, b, maxL).lines.length;
    let y = Math.min(Math.max(von, (H - lines * lh) / 2), platz - (lines - 1) * lh);
    y = bodyBlock(body, PAD, y, b, lh, maxL) - lh + 92;
    if (state.title.trim()) { font(800, mal(44, kt), artT); ctx.fillStyle = p.acc; const l = titelMerken(klammer(name, b, 1, true), t => '— ' + t); ctx.fillText(l[0], PAD, y + tief); }   // ab 2.9.0 nie über den Rand hinaus
    footerLine(p);
  },
  // Countdown: große Zahl der Tage bis zum Ereignis (state.cdDate), darunter Titel, Datum und kurzer Text.
  // Mit Foto liegt es abgedunkelt im Hintergrund, sonst der Verlauf des Stils. Gerechnet wird mit dem heutigen Tag.
  countdown(p) {
    const bg = photo(0), ink = bg ? '#ffffff' : p.fg, cd = countdownInfo(state.cdDate);
    if (bg) {
      cover(bg, 0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(.5, 'rgba(0,0,0,.38)'); g.addColorStop(1, 'rgba(0,0,0,.62)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); tplInk = ink;
    } else bgGradient(p);
    // Maßstab s: 1 im Status; kleiner nur, wenn Ring, Titel, Datum und Text sonst nicht über die Fußzeile passen
    const b = W - 2 * PAD, frei = fussOben() - SAFE_TOP;
    // Höhe ab SAFE_TOP mit den Faktoren kt (Titel) und kx (Text)
    const hoch = (kt, kx) => {
      font(800, mal(78, kt), 'head'); const tn = state.title.trim() ? Math.min(2, wrap(state.title, b).length) : 0;
      font(400, mal(42, kx), 'text'); const xn = state.text.trim() ? Math.min(zeilenBei(3 + zeileMehr(), kx), wrap(oneLine(state.text), b).length) : 0;
      let yy = 1010 + auf(kt, 78), ende = 580 + 344;                     // ab SAFE_TOP: erste Grundlinie des Titels, unterer Rand des Rings
      if (tn) { ende = yy + (tn - 1) * 90 * kt + 16; yy += (tn - 1) * 90 * kt + 94 + ab(kt, 78); }
      if (cd.date) { ende = yy + 20; yy += 74; }
      if (xn) ende = yy + 20 + auf(kx, 42) + (xn - 1) * 58 * kx + 14 + ab(kx, 42);
      return ende;
    };
    // Maßstäbe: s für den Ring, u für die Schrift darunter. Bei 100 % gleich; größere Schrift bekommt Platz vom Ring (bis auf sechs Zehntel),
    // reicht das nicht, wächst sie weniger
    let kt = titelFaktor(800, 78, b, n => n <= 2), kx = textFaktor(400, 42, b), s = Math.min(1, frei / hoch(1, 1));
    const u = s;
    if (kt !== 1 || kx !== 1) {
      const ring = () => (frei - (hoch(kt, kx) - 1010) * u) / 1010, runter = k => k > 1 ? Math.max(1, Math.round((k - .02) * 1000) / 1000) : k;
      while ((kt > 1 || kx > 1) && ring() < .6 * u) { kt = runter(kt); kx = runter(kx); }
      s = Math.min(u, ring());
    }
    const zx = zeilenBei(3 + zeileMehr(), kx);
    const fs = v => s === 1 ? v : Math.round(v * s), fu = v => u === 1 ? v : Math.round(v * u);
    const cx = W / 2, cy = SAFE_TOP + 580 * s;
    ctx.save(); ctx.strokeStyle = p.acc; ctx.globalAlpha = .55; ctx.lineWidth = 10 * s;
    ctx.beginPath(); ctx.arc(cx, cy, 300 * s, 0, 7); ctx.stroke(); ctx.globalAlpha = .25; ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.arc(cx, cy, 334 * s, 0, 7); ctx.stroke(); ctx.restore();
    ctx.textAlign = 'center'; ctx.fillStyle = ink;
    if (cd.top) { font(600, fs(60)); ctx.fillStyle = bg ? '#ffffff' : p.acc; ctx.fillText(cd.top, cx, cy - 190 * s); ctx.fillStyle = ink; }
    let size = fs(cd.big.length > 3 ? 260 : 330);
    font(800, size, 'head');
    const maxW = 520 * s, mw = ctx.measureText(cd.big).width;
    if (mw > maxW) { size = Math.floor(size * maxW / mw); font(800, size, 'head'); }
    const hs = +(ctx.font.match(/(\d+)px/) || [0, size])[1];
    ctx.fillText(cd.big, cx, cy + hs * .34);
    if (cd.unit) {                                   // muss in den Kreis passen (Sehne auf dieser Höhe gut 440 px)
      let us = fs(70); font(700, us); const uw = ctx.measureText(cd.unit).width;
      if (uw > 400 * s) { us = Math.floor(us * 400 * s / uw); font(700, us); }
      ctx.fillText(cd.unit, cx, cy + 200 * s);
    }
    let y = cy + 430 * s;
    if (state.title.trim()) { font(800, fu(mal(78, kt)), 'head'); y = titelBlock(PAD, y + auf(kt, 78) * u, W - 2 * PAD, 90 * kt * u, 2, 'center') + (4 + 90 - 90 * kt + ab(kt, 78)) * u; ctx.textAlign = 'center'; }   // clampBlock stellt auf links zurück
    if (cd.date) { font(500, fu(44)); ctx.globalAlpha = .85; ctx.fillText(cd.date, cx, y + 6 * u); ctx.globalAlpha = 1; y += 74 * u; }
    if (state.text.trim()) { font(400, fu(mal(42, kx)), 'text'); ctx.globalAlpha = .9; bodyBlock(oneLine(state.text), PAD, y + (20 + auf(kx, 42)) * u, W - 2 * PAD, 58 * kx * u, zx, 'center'); ctx.globalAlpha = 1; }
    ctx.textAlign = 'left';
    footerLine(p, bg ? '#ffffff' : undefined);
  },
  // Sofortbild: weißer Rahmen leicht gedreht, Titel als Bildunterschrift
  polaroid(p) {
    bgGradient(p);
    // Maßstab k des Sofortbilds: 1 im Status; kleiner nur, wenn der Text darunter sonst nicht über die Fußzeile passt
    const karte = kx => {
      const zx = zeilenBei(4 + zeileMehr(), kx), lh = 60 * kx, vor = 120 + auf(kx, 44), nach = 14 + Math.max(0, ab(kx, 44));
      font(400, mal(44, kx), 'text'); const xn = state.text.trim() ? Math.min(zx, bodyLayout(state.text, W - 2 * PAD, zx).lines.length) : 0;
      return { zx, lh, vor, nach, k: Math.max(.3, Math.min(1, (fussOben() - SAFE_TOP - 10 - (xn ? vor + (xn - 1) * lh + nach : 20)) / 1010)) };
    };
    const k1 = karte(1).k, kx = textFaktor(400, 44, W - 2 * PAD, (n, q) => karte(q).k >= .87 * k1), { zx, lh, vor, nach, k } = karte(kx);   // große Schrift macht das Sofortbild nur wenig kleiner
    const cw = 820 * k, ch = 1010 * k, m = 44 * k, ph = 760 * k, ink = '#26221d';
    teileZeichnen([{ art: 'foto', i: 0, auto: { x: W / 2, y: SAFE_TOP + 10 + ch / 2, w: cw, h: ch, r: -0.03 }, zeichne() {   // frei anordenbar (ab 1.8.0)
      ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
      ctx.fillStyle = '#fdfcf8'; ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      ctx.shadowColor = 'transparent';
      const x = -cw / 2 + m, y = -ch / 2 + m, w = cw - 2 * m;
      if (photo(0)) place(photo(0), x, y, w, ph); else placeholder(x, y, w, ph, 0, { fg: ink });
      const g = k === 1 ? 56 : Math.round(56 * k), kt = titelFaktor(700, g, w, n => n <= 2);   // höchstens zwei Zeilen auf dem weißen Rand
      font(700, mal(g, kt), 'head'); ctx.fillStyle = ink;
      const two = wrap(state.title, w).length > 1;
      titelBlock(x, y + ph + (two ? 80 - (kt - 1) * 19 : 114 + (kt - 1) * 14) * k, w, 66 * kt * k, 2, 'center');
    } }]);
    const tz = Math.max(0, Math.min(zx, Math.floor((fussOben() - nach - (SAFE_TOP + ch + vor)) / lh) + 1));   // Zeilen, die noch passen
    font(400, mal(44, kx), 'text'); ctx.fillStyle = p.fg; ctx.globalAlpha = .9;
    bodyBlock(state.text, PAD, SAFE_TOP + ch + vor, W - 2 * PAD, lh, tz); ctx.globalAlpha = 1;
    footerLine(p);
  },
  // ---- Vorlagen vom 19.11.2026 (Wunsch des Nutzers): Pinwand, Album, Magazin, Formen-Collage ----
  // Pinwand: bis zu 6 Fotos als Sofortbilder auf einer Pinnwand in den Farben des Stils (Kork-Körnung, Schmuck), mit Pinnadeln
  // und Klebeband; Titel auf einem Zettel in der Akzentfarbe, Text auf einer Karteikarte. Die Fotos dürfen sich überlappen.
  pinboard(p) {
    stilGrund(p, { struktur: 'kork' });
    const zettel = p.acc, zettelInk = lesbar(zettel);
    const hasT = !!state.title.trim(), hasX = !!state.text.trim();
    // Zettel, Fotos und Karteikarte sind lose Teile, frei anordenbar (ab 1.8.0); die automatische Lage ist die bisherige
    const teile = [];
    let top = SAFE_TOP - 30;
    if (hasT) {                                                                  // Zettel mit dem Titel
      const kt = titelFaktor(800, 74, W - 2 * PAD - 80, (n, k) => n <= 2 && n * 86 * k <= .27 * (H - SAFE_TOP - SAFE_BOTTOM)), lh = 86 * kt;
      font(800, mal(74, kt), 'head'); const tl = titelMerken(klammer(state.title, W - 2 * PAD - 80, 2, true)), nh = 70 + tl.length * lh;
      teile.push({ art: 'titel', auto: { x: W / 2, y: top + nh / 2, w: W - 2 * PAD, h: nh, r: -.025 }, zeichne() {
        font(800, mal(74, kt), 'head');
        ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
        ctx.fillStyle = zettel; ctx.fillRect(-(W - 2 * PAD) / 2, -nh / 2, W - 2 * PAD, nh); ctx.shadowColor = 'transparent';
        ctx.fillStyle = zettelInk; tl.forEach((l, i) => { ctx.textAlign = 'center'; ctx.fillText(l, 0, -nh / 2 + 100 + (kt - 1) * 46 + i * lh); }); ctx.textAlign = 'left';
        pin(0, -nh / 2 + 6, zettelInk === '#ffffff' ? '#f2f2f2' : '#d33');
      } });
      top += nh + 40;
    }
    // ab 2.1.0 (Karte #159): Die helle Karteikarte und die Sofortbilder bleiben über dem Wasserzeichen unten rechts (markeOben),
    // damit der Schriftzug ganz auf dem Hintergrund steht und lesbar ist. Meist rückt die Karte dafür etwas höher. Würden die Fotos
    // so deutlich kleiner (niedrige Seiten wie A4 quer oder quadratisch), steht die Karte schmaler rechts über dem Wasserzeichen und
    // die Fotos links daneben in voller Höhe; die Karte wächst dann nach oben, so weit ihr Text es braucht (höchstens bis zur Oberkante
    // der Fotos). Hochformate (Status) ordnen nie schmal an, dort reicht die Höhe. Ohne Wasserzeichen (markePlatz aus, z. B. Fotobuch) wie bisher.
    const k = Math.max(1, slots(6)), rows = k === 1 ? 1 : k === 2 ? 1.75 : k <= 4 ? 2 : 3;
    const groesse = (b, h) => Math.min(b * (k === 1 ? .9 : .6), h / rows / 1.2 * (k >= 5 ? 1.34 : 1.16));   // größer, sie dürfen überlappen
    const lim = markePlatz ? markeOben() - 16 : Infinity, kartW = W - 2 * PAD;
    // Schrift der Karte (fs Größe, lh Zeilenabstand, y0 erste Grundlinie) in der gewählten Größe (ab 2.4.0), so weit die Wörter in die Karte passen
    const schrift = (fs, lh, y0, breite) => { const k = textFaktor(400, fs, breite - 72); return { fs: mal(fs, k), lh: lh * k, y0: y0 + (k > 1 ? auf(k, fs) : 0), k }; };
    let ch = 280, kw = kartW, kx = W / 2, ks = schrift(40, 56, 98, kartW);
    if (hasX && ks.k > 1) {                                                      // größere Schrift: Karte höher, damit wie sonst drei Zeilen darauf passen
      font(400, ks.fs, 'text'); const n = Math.min(3, bodyLayout(state.text, kw - 72, 3).lines.length);
      ch = Math.max(280, Math.min(280 + ks.y0 - 98 + (n - 1) * (ks.lh - 56), .3 * (H - SAFE_TOP - SAFE_BOTTOM)));
    }
    if (hasX && zeileMehr()) { font(400, ks.fs, 'text'); for (let i = zeileMehr(); i > 0 && bodyLayout(state.text, kw - 72, 6).lines.length > Math.max(1, Math.floor((ch - ks.y0 - 20) / ks.lh) + 1); i--) ch += ks.lh; }   // Zeilen mehr (ab 2.8.0)
    const altY = H - SAFE_BOTTOM - ch - 20;
    let kartY = Math.min(altY, lim - ch);
    let aw = W - 2 * PAD, ah = (hasX ? kartY - 30 : H - SAFE_BOTTOM - 40) - top, fw = groesse(aw, ah);
    if (hasX && lim < Infinity && H < 1.4 * W) {
      const fwAlt = groesse(W - 2 * PAD, altY - 30 - top);                          // so groß wie in 2.0.0
      const awS = W - 2 * PAD - MARK_W - 30, ahS = H - SAFE_BOTTOM - 40 - top, fwS = groesse(awS, ahS);
      if ((fw < .9 * fwAlt || fw < 120) && fwS > fw) {                               // Karte schmal rechts, Fotos links daneben
        aw = awS; ah = ahS; fw = fwS; kw = W - 2 * PAD - awS - 40; kx = W - PAD - kw / 2;
        // Höhe nach dem Text (höchstens bis zur Oberkante der Fotos); passt er so nicht, etwas kleinere Schrift
        ks = schrift(40, 56, 98, kw);
        const hoehe = s => { font(400, s.fs, 'text'); return s.y0 + 70 + (Math.max(1, bodyLayout(state.text, kw - 72, 99).lines.length) - 1) * s.lh; };
        const klein = schrift(34, 48, 88, kw);
        if (hoehe(ks) > lim - top) ks = klein;
        ch = Math.max(160, Math.min(hoehe(ks), lim - top)); kartY = lim - ch;
      }
    }
    const LAY = { 1: [[.5, .5, -2]], 2: [[.33, .29, -5], [.67, .71, 4]], 3: [[.3, .2, -6], [.7, .5, 5], [.32, .8, -3]],
      4: [[.27, .25, -5], [.73, .27, 4], [.29, .75, 3], [.71, .76, -6]], 5: [[.27, .19, -5], [.73, .21, 4], [.5, .5, -2], [.27, .81, 3], [.73, .8, -5]],
      6: [[.27, .17, -5], [.73, .18, 4], [.28, .5, 3], [.72, .5, -4], [.27, .83, -3], [.73, .82, 5]] }[k];
    LAY.forEach(([cx, cy, rot], i) => {
      const fh = fw * 1.18, m = fw * .06, r = rot * Math.PI / 180, x = PAD + cx * aw;
      const ex = fw / 2 * Math.abs(Math.cos(r)) + fh / 2 * Math.abs(Math.sin(r)), ey = fh / 2 * Math.abs(Math.cos(r)) + fw / 2 * Math.abs(Math.sin(r));
      let y = top + cy * ah;
      if (x + ex > W - PAD - MARK_W && y + ey > lim) y = lim - ey;               // Sofortbild über dem Wasserzeichen (ab 2.1.0)
      teile.push({ art: 'foto', i, auto: { x, y, w: fw, h: fh, r }, zeichne() {
        ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12;
        ctx.fillStyle = '#fbfaf5'; ctx.fillRect(-fw / 2, -fh / 2, fw, fh); ctx.shadowColor = 'transparent';
        const img = photo(i);
        if (img) place(img, -fw / 2 + m, -fh / 2 + m, fw - 2 * m, fw - 2 * m); else placeholder(-fw / 2 + m, -fh / 2 + m, fw - 2 * m, fw - 2 * m, 0, { fg: '#555' });
        if (i % 3 === 1) tape(0, -fh / 2, fw * .42, rot); else pin(0, -fh / 2 + m * .5, ['#d33', '#2a7de1', '#2bb673', '#f2a516'][i % 4]);
      } });
    });
    if (hasX) {                                                                  // Karteikarte mit dem Text
      const zeilen = Math.max(1, Math.floor((ch - ks.y0 - 20) / ks.lh) + 1);         // so viele, wie hineinpassen; bei 280 hoch 3 wie bisher
      teile.push({ art: 'text', auto: { x: kx, y: kartY + ch / 2, w: kw, h: ch, r: .015 }, zeichne() {
        ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
        ctx.fillStyle = '#ffffff'; ctx.fillRect(-kw / 2, -ch / 2, kw, ch); ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(60,110,200,.25)'; ctx.lineWidth = 2;
        for (let y = -ch / 2 + ks.y0 - 6; y < ch / 2 - 10; y += ks.lh) { ctx.beginPath(); ctx.moveTo(-kw / 2 + 20, y + 12); ctx.lineTo(kw / 2 - 20, y + 12); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(220,60,60,.4)'; ctx.beginPath(); ctx.moveTo(-kw / 2, -ch / 2 + 50); ctx.lineTo(kw / 2, -ch / 2 + 50); ctx.stroke();
        font(400, ks.fs, 'text'); ctx.fillStyle = '#26303d';
        bodyBlock(state.text, -kw / 2 + 36, -ch / 2 + ks.y0, kw - 72, ks.lh, zeilen);
        pin(0, -ch / 2 + 4, p.acc);
      } });
    }
    teileZeichnen(teile);
    footerLine(p);
  },
  // Album: bis zu 4 Fotos mit Fotoecken auf Papier in den Farben des Stils (stilPapier: getönt, zarter Schmuck), Titel in Handschrift
  // (wenn keine Schrift gewählt ist), Text als Notiz. Die Fotos dürfen sich überlappen.
  scrapbook(p) {
    const { ink } = stilPapier(p), ecke = mischen(p.acc, '#000000', .45);
    ctx.strokeStyle = 'rgba(120,90,50,.18)'; ctx.lineWidth = 3; ctx.setLineDash([2, 14]);
    ctx.strokeRect(60, 60, W - 120, H - 120); ctx.setLineDash([]);
    tplInk = ink;
    const keepF = state.font; if (!state.font || state.font === 'sans') state.font = 'hand';
    let top = SAFE_TOP - 20;
    if (state.title.trim()) {
      const kt = titelFaktor(700, 96, W - 2 * PAD, titelOben(104));
      font(700, mal(96, kt), 'head'); ctx.fillStyle = ink; top = titelBlock(PAD, top + 80 + auf(kt, 96), W - 2 * PAD, 104 * kt, 2, 'center') + 10 + 104 - 104 * kt + ab(kt, 96);
      ctx.strokeStyle = p.acc; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath();
      for (let x = W / 2 - 180; x <= W / 2 + 180; x += 10) ctx.lineTo(x, top + Math.sin(x / 18) * 6); ctx.stroke(); top += 50;
    }
    state.font = keepF;
    const hasX = !!state.text.trim(), tx = textStreifen(42, 58, 3, W - 2 * PAD - 40, state.text, 250, 200, 84), bottom = H - SAFE_BOTTOM - (hasX ? tx.rest : 40);
    const k = Math.max(1, slots(4)), aw = W - 2 * PAD;
    let ah = bottom - top;
    const LAY = { 1: [[0, 0, 1, 1, -1.5]], 2: [[0, 0, .78, .5, -2.5], [.22, .5, .78, .5, 2]], 3: [[0, 0, .6, .52, -3], [.4, .2, .6, .45, 3], [.1, .55, .7, .45, -1.5]],
      4: [[0, 0, .5, .5, -3], [.5, .02, .5, .48, 2.5], [0, .5, .5, .48, 2], [.5, .52, .5, .48, -2.5]] }[k];
    const gr = k === 1 ? 1.03 : 1.13;                                            // größer, sie dürfen überlappen
    if (hasX) {                                                                  // Abstand zum Text (ab 2.11.1, Karte #231): Unterkante der gedrehten Fotos über der Oberkante der Schrift
      font(400, mal(42, tx.k), 'text');
      const frei = tx.y - ctx.measureText('ÄÖÜhlf').actualBoundingBoxAscent - .01 * (aw - 40) - Math.max(16, Math.min(36, ah * .045)) - top;
      for (const [, y, w, h, rot] of LAY) {
        const r = Math.abs(rot) * Math.PI / 180, c = gr / 2 * Math.cos(r);       // Unterkante = (y + h/2) · ah + (h · ah − 32) · c + halbe Breite · sin
        ah = Math.min(ah, (frei + 32 * c - (w * aw - 32) * gr / 2 * Math.sin(r)) / (y + h / 2 + h * c));
      }
    }
    teileZeichnen(LAY.map(([x, y, w, h, rot], i) => {                           // lose Teile, frei anordenbar (ab 1.8.0)
      const bw = (w * aw - 32) * gr, bh = (h * ah - 32) * gr, bx = PAD + (x + w / 2) * aw - bw / 2, by = top + (y + h / 2) * ah - bh / 2;
      return { art: 'foto', i, auto: { x: bx + bw / 2, y: by + bh / 2, w: bw, h: bh, r: rot * Math.PI / 180 }, zeichne() {
        ctx.shadowColor = 'rgba(70,50,20,.3)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
        ctx.fillStyle = '#ffffff'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh); ctx.shadowColor = 'transparent';
        const m = 18, img = photo(i);
        if (img) place(img, -bw / 2 + m, -bh / 2 + m, bw - 2 * m, bh - 2 * m); else placeholder(-bw / 2 + m, -bh / 2 + m, bw - 2 * m, bh - 2 * m, 0, { fg: ink });
        ctx.fillStyle = ecke; const c = Math.min(bw, bh) * .13;                   // Fotoecken in einem dunklen Ton der Akzentfarbe
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => { const ex = sx * bw / 2, ey = sy * bh / 2;
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - sx * c, ey); ctx.lineTo(ex, ey - sy * c); ctx.closePath(); ctx.fill(); });
      } };
    }));
    if (hasX) {
      font(400, mal(42, tx.k), 'text'); ctx.fillStyle = ink;
      ctx.save(); ctx.translate(PAD + 20, tx.y); ctx.rotate(-.01);
      bodyBlock(state.text, 0, 0, W - 2 * PAD - 40, tx.lh, tx.max); ctx.restore();
    }
    footerLine(p, ink);
  },
  // Blättern (ab 1.9.0, Imagiclique E72): eine Seite eines Fotoalbums, das im Video umgeblättert wird (umblaettern(), blattFlug()).
  // Papier in den Farben des Stils auf dem Hintergrund des Stils, links die Bindung, rechts die Kanten der Seiten darunter.
  // Bis zu 4 Fotos mit Fotoecken als lose Teile; Anordnung aus state.blatt.anord (locker, ordentlich, gestreut).
  // Titel nur, wenn die App ihn mitgibt (Imagiclique: nur Seite 1), Text unten auf jeder Seite. anim.seite = Nummer der Seite
  // (ab 0, für Seitenzahl und Papier), anim.ohne = Foto, das sich gerade herauslöst (seine Fotoecken bleiben auf der Seite).
  blaettern(p) {
    const { papier, ink } = papierFarben(p), r = blattRand(), ecke = mischen(p.acc, '#000000', .45);
    const nr = anim && anim.seite != null ? anim.seite : 0, ohne = anim && anim.ohne != null ? anim.ohne : -1;
    const art = BLATT_ANORD[state.blatt && state.blatt.anord] ? state.blatt.anord : BLATT.anord;
    if (!dry) {
      bgGradient(p);
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
      for (let i = 3; i >= 1; i--) { ctx.fillStyle = mischen(papier, '#000000', .05 * i); ctx.fillRect(r.x, r.y + i * 3, r.w + i * 4, r.h); }
      ctx.fillStyle = papier; ctx.fillRect(r.x, r.y, r.w, r.h); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
      const R = seeded(11 + nr);
      for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(120,90,50,${.04 + R() * .06})`; ctx.fillRect(r.x + R() * r.w, r.y + R() * r.h, 2 + R() * 3, 2 + R() * 3); }
      deco(p, 'back', .45);
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,90,50,.18)'; ctx.lineWidth = 3; ctx.setLineDash([2, 14]);
      ctx.strokeRect(r.x + 30, r.y + 30, r.w - 60, r.h - 60); ctx.setLineDash([]);
    }
    tplInk = ink;
    const keepF = state.font; if (!state.font || state.font === 'sans') state.font = 'hand';
    let top = SAFE_TOP - 20;
    if (state.title.trim()) {
      const kt = titelFaktor(700, 96, r.w - 140, titelOben(104));
      font(700, mal(96, kt), 'head'); ctx.fillStyle = ink; top = titelBlock(r.x + 70, top + 80 + auf(kt, 96), r.w - 140, 104 * kt, 2, 'center') + 10 + 104 - 104 * kt + ab(kt, 96);
      if (!dry) { ctx.strokeStyle = p.acc; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath();
        const mx = r.x + r.w / 2; for (let x = mx - 180; x <= mx + 180; x += 10) ctx.lineTo(x, top + Math.sin(x / 18) * 6); ctx.stroke(); }
      top += 50;
    }
    state.font = keepF;
    const hasX = !!state.text.trim(), tx = textStreifen(42, 58, 3, r.w - 180, state.text, 250, 200, 84), bottom = H - SAFE_BOTTOM - (hasX ? tx.rest : 40);
    const k = Math.max(1, slots(4)), a = BLATT_ANORD[art], ax = r.x + 70, aw = r.w - 140, ah = bottom - top, gr = a.gr(k);
    teileZeichnen((a.lay[k] || a.lay[4]).map(([x, y, w, h, rot], i) => {
      const bw = (w * aw - 32) * gr, bh = (h * ah - 32) * gr;
      return { art: 'foto', i, auto: { x: ax + (x + w / 2) * aw, y: top + (y + h / 2) * ah, w: bw, h: bh, r: rot * a.dreh * Math.PI / 180 }, zeichne() {
        if (dry) return;
        if (i === ohne) { ctx.fillStyle = 'rgba(90,60,20,.07)'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh); }
        else {
          ctx.shadowColor = 'rgba(70,50,20,.3)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
          ctx.fillStyle = '#ffffff'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh); ctx.shadowColor = 'transparent';
          const m = BLATT_RAND_FOTO, img = photo(i);
          if (img) place(img, -bw / 2 + m, -bh / 2 + m, bw - 2 * m, bh - 2 * m); else placeholder(-bw / 2 + m, -bh / 2 + m, bw - 2 * m, bh - 2 * m, 0, { fg: ink });
        }
        ctx.fillStyle = ecke; const c = Math.min(bw, bh) * .13;
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => { const ex = sx * bw / 2, ey = sy * bh / 2;
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - sx * c, ey); ctx.lineTo(ex, ey - sy * c); ctx.closePath(); ctx.fill(); });
      } };
    }));
    if (hasX) {
      font(400, mal(42, tx.k), 'text'); ctx.fillStyle = ink;
      ctx.save(); ctx.translate(r.x + 90, tx.y); ctx.rotate(-.01);
      bodyBlock(state.text, 0, 0, r.w - 180, tx.lh, tx.max); ctx.restore();
    }
    if (!dry) {
      font(600, 30); ctx.fillStyle = ink; ctx.globalAlpha = .5; ctx.textAlign = 'center';   // Seitenzahl unter Fußzeile und Wasserzeichen
      ctx.fillText(`– ${nr + 1} –`, r.x + r.w / 2, H - SAFE_BOTTOM - untenMehr + 100); ctx.globalAlpha = 1; ctx.textAlign = 'left';
      const sp = ctx.createLinearGradient(r.x, 0, r.x + 70, 0); sp.addColorStop(0, 'rgba(0,0,0,.22)'); sp.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sp; ctx.fillRect(r.x, r.y, 70, r.h);
    }
    footerLine(p, ink);
  },
  // Magazin-Cover: ein Foto bildfüllend, der Titel groß oben wie der Name einer Zeitschrift, der Text als Schlagzeilen
  magazine(p) {
    const img = photo(0);
    // erst messen (Name der Zeitschrift, Linie, Schlagzeilen), dann zeichnen: so kann der Platzhalter ohne Foto Platz lassen
    const name = (state.title.trim() || 'Imagi').toUpperCase();
    const b = W - 2 * PAD, kt = titelWunsch();
    let size = 230; font(900, size, 'head');
    while (size > 70 && ctx.measureText(name).width > b) { size -= 6; font(900, size, 'head'); }
    const zwei = ctx.measureText(name).width > b;                            // passt auch klein nicht: zwei Zeilen
    if (!zwei && kt < 1) size = mal(size, kt);
    if (!zwei && kt > 1 && size === 230) {                                   // größer geht nur ein kurzer Name, sonst füllt er die Breite schon
      size = Math.round(230 * kt); font(900, size, 'head');
      while (size > 230 && ctx.measureText(name).width > b) { size = Math.max(230, size - 2); font(900, size, 'head'); }
    }
    const k2 = zwei ? titelFaktor(900, 70, b, n => n <= 2, name) : 1, y2 = SAFE_TOP + 40 + auf(k2, 70); if (zwei) font(900, mal(70, k2), 'head');
    const ly = zwei ? y2 + Math.min(2, wrap(name, b).length) * 80 * k2 - 50 : SAFE_TOP - 10 + size * .8;   // Linie unter dem Namen
    const frei = H - SAFE_BOTTOM - 210 - (ly + 52 + 40), kx = textFaktor(800, 52, b - 60, (n, k) => frei - auf(k, 52) >= 66 * k), lh = 66 * kx, bar = 52 * kx;
    const maxS = Math.max(0, Math.min(zeilenBei(6 + zeileMehr(), kx), Math.floor((frei - Math.max(0, auf(kx, 52))) / lh)));   // Schlagzeilen, die passen
    font(800, 52, 'text'); const s1 = kx > 1 ? Math.min(6, bodyLayout(state.text, b - 60, 6).lines.length) : 0;   // so viele bei 100 %
    font(800, mal(52, kx), 'text'); const sn = state.text.trim() ? Math.min(maxS, bodyLayout(state.text, b - 60, maxS).lines.length) : 0;
    const sTop = H - SAFE_BOTTOM - 210 - sn * lh - bar;
    if (img) place(img, 0, 0, W, H);
    else {                                                     // Platzhalter zwischen Name und Schlagzeilen; ohne Platz entfällt er
      bgGradient(p); const py = Math.max(ly + 40, Math.min(500, ly + 80)), room = (sn ? sTop - 30 : H - SAFE_BOTTOM - 180) - py;
      if (room >= 80) placeholder(PAD, py, W - 2 * PAD, Math.min(900, room), 30, p);
    }
    // beide Verläufe wachsen mit der Schrift (ab 2.4.0)
    const oben = SAFE_TOP + 420 + 2 * Math.max(0, ly - SAFE_TOP - 174), von = verlaufStart(H * .5, H - SAFE_BOTTOM - 210 - s1 * 66 - 52, sTop, sn ? kx : 1);
    let g = ctx.createLinearGradient(0, 0, 0, oben); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, oben);
    g = ctx.createLinearGradient(0, von, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.75)');
    ctx.fillStyle = g; ctx.fillRect(0, Math.max(0, von), W, H - Math.max(0, von));
    tplInk = '#ffffff';
    if (zwei) { font(900, mal(70, k2), 'head'); ctx.fillStyle = '#fff'; if (state.title.trim()) titelMerken(klammer(name, W - 2 * PAD, 2), t => t.toUpperCase()); clampBlock(name, PAD, y2, W - 2 * PAD, 80 * k2, 2); }
    else { if (state.title.trim()) titelRest = ''; font(900, size, 'head'); ctx.fillStyle = '#fff'; ctx.fillText(name, PAD, SAFE_TOP - 40 + size * .8); }
    ctx.fillStyle = p.acc; ctx.fillRect(PAD, ly, W - 2 * PAD, 8);
    font(700, 30); ctx.fillStyle = '#fff'; ctx.globalAlpha = .9;
    const d = new Date(), mon = d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }).toUpperCase();
    ctx.fillText('AUSGABE ' + mon, PAD, ly + 52); ctx.textAlign = 'right'; ctx.fillText('IMAGICLIQUE', W - PAD, ly + 52); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    if (sn) {                                                                    // Schlagzeilen unten links
      font(800, mal(52, kx), 'text'); const max = maxS, y0 = H - SAFE_BOTTOM - 210 - sn * lh;
      ctx.fillStyle = p.acc; ctx.fillRect(PAD, y0 - bar, 14, bar);
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 14;
      bodyBlock(state.text, PAD + 34, y0, W - 2 * PAD - 60, lh, max); ctx.shadowColor = 'transparent';
    } else if (mitText()) spill = state.text;                 // kein Platz für eine Zeile: alles bleibt übrig
    const bx = PAD, by = H - SAFE_BOTTOM - 170, R = seeded(name.length + 3);   // kleiner Strichcode
    ctx.fillStyle = '#fff'; ctx.fillRect(bx - 8, by - 8, 150, 66); ctx.fillStyle = '#111';
    for (let x = 0; x < 134;) { const w = 1 + Math.floor(R() * 4); ctx.fillRect(bx + x, by, w, 50); x += w + 1 + Math.floor(R() * 3); }
    footerLine(p, '#ffffff');
  },
  // Formen-Collage: bis zu 7 Fotos in einem Herz (aufgeteilt wie die Collage), in Kreisen oder in Waben (state.shape)
  shapes(p) {
    bgGradient(p);
    const hasT = !!state.title.trim(), hasX = !!state.text.trim();
    let top = SAFE_TOP - 20;
    if (hasT) {
      const kt = titelFaktor(800, 80, W - 2 * PAD, titelOben(92));
      font(800, mal(80, kt), 'head'); ctx.fillStyle = p.fg; top = titelBlock(PAD, top + 70 + auf(kt, 80), W - 2 * PAD, 92 * kt, 2, 'center') + 30 + 92 - 92 * kt + ab(kt, 80);
    }
    const tx = textStreifen(42, 56, 2, W - 2 * PAD, state.text, 220, 150, 94), bottom = H - SAFE_BOTTOM - (hasX ? tx.rest : 40), aw = W - 2 * PAD, ah = bottom - top, cx = W / 2, cy = top + ah / 2;
    const k = Math.max(1, slots(7)), shape = state.shape || 'heart';
    const rahmen = () => { ctx.lineWidth = 10; ctx.strokeStyle = p.fg; ctx.globalAlpha = .9; ctx.stroke(); ctx.globalAlpha = 1; };
    const inPath = (path, i, bx, by, bw, bh) => { ctx.save(); path(); ctx.clip(); const img = photo(i); if (img) place(img, bx, by, bw, bh); else { ctx.fillStyle = p.acc; ctx.globalAlpha = .3; ctx.fillRect(bx, by, bw, bh); ctx.globalAlpha = 1; } ctx.restore(); path(); rahmen(); };
    if (shape === 'heart') {
      const s = Math.min(aw, ah * 1.05), hw = s, hh = s * .92, x0 = cx - hw / 2, y0 = cy - hh / 2;
      const herz = () => { ctx.beginPath(); ctx.moveTo(cx, y0 + hh * .28);
        ctx.bezierCurveTo(cx, y0 + hh * .05, x0 + hw * .02, y0, x0 + hw * .02, y0 + hh * .32);
        ctx.bezierCurveTo(x0 + hw * .02, y0 + hh * .6, cx - hw * .1, y0 + hh * .78, cx, y0 + hh);
        ctx.bezierCurveTo(cx + hw * .1, y0 + hh * .78, x0 + hw * .98, y0 + hh * .6, x0 + hw * .98, y0 + hh * .32);
        ctx.bezierCurveTo(x0 + hw * .98, y0, cx, y0 + hh * .05, cx, y0 + hh * .28); ctx.closePath(); };
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 40; herz(); ctx.fillStyle = p.fg; ctx.fill(); ctx.restore();
      ctx.save(); herz(); ctx.clip();
      const cells = k === 1 ? [[0, 0, 1, 1]] : (COLLAGES[k] && COLLAGES[k][0] ? COLLAGES[k][0].c : [[0, 0, 1, 1]]);
      cells.forEach(([x, y, w, h], i) => { const img = photo(i), bx = x0 + x * hw, by = y0 + y * hh, bw = w * hw, bh = h * hh;
        if (img) place(img, bx, by, bw, bh); else { ctx.fillStyle = p.acc; ctx.globalAlpha = .3; ctx.fillRect(bx, by, bw, bh); ctx.globalAlpha = 1; }
        ctx.strokeStyle = p.fg; ctx.lineWidth = 8; ctx.strokeRect(bx, by, bw, bh); });
      ctx.restore(); herz(); rahmen();
    } else {
      const hex = shape === 'hex';
      // Mitte und Ring: bei 1 eine große Form, sonst Mitte plus bis zu 6 drumherum (bei 2–3 nebeneinander/Dreieck)
      const r = k === 1 ? Math.min(aw, ah) * .46 : k <= 3 ? Math.min(aw / (k === 2 ? 4.2 : 4.4), ah / 4.4) : Math.min(aw, ah) / (hex ? 6.1 : 6.3);
      let pos;
      if (k === 1) pos = [[0, 0]];
      else if (k === 2) pos = [[-1.05, -.55], [1.05, .55]];
      else if (k === 3) pos = [[0, -1.05], [-1.1, .75], [1.1, .75]];
      else { const d = hex ? 1.78 : 2.1; pos = [[0, 0]]; for (let j = 0; j < k - 1; j++) { const a = (-90 + j * 360 / Math.max(6, k - 1)) * Math.PI / 180 + (hex ? Math.PI / 6 : 0); pos.push([Math.cos(a) * d, Math.sin(a) * d]); } }
      pos.forEach(([dx, dy], i) => {
        const x = cx + dx * r, y = cy + dy * r;
        const path = hex ? () => { ctx.beginPath(); for (let j = 0; j < 6; j++) { const a = (60 * j - 30) * Math.PI / 180; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); }
                         : () => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 24; path(); ctx.fillStyle = p.fg; ctx.fill(); ctx.restore();
        inPath(path, i, x - r, y - r, 2 * r, 2 * r);
      });
    }
    if (hasX) { font(400, mal(42, tx.k), 'text'); ctx.fillStyle = p.fg; ctx.globalAlpha = .9; bodyBlock(state.text, PAD, tx.y, W - 2 * PAD, tx.lh, tx.max, 'center'); ctx.globalAlpha = 1; }
    footerLine(p);
  },
  // Postkarte: Foto oben, darunter Schreibfeld mit Briefmarke, Stempel und Adresslinien
  postcard(p) {
    bgGradient(p);
    // Maßstab k der Karte: 1 im Status; kleiner nur, wenn die Karte sonst in die Fußzeile ragt (dann alles mit k, auch die Schrift)
    const k = Math.max(.3, Math.min(1, (fussOben() - (SAFE_TOP - 20)) / (1340 + 52 * zeileMehr()))), fs = v => k === 1 ? v : Math.round(v * k);
    const x = PAD - 30, y = SAFE_TOP - 20, w = W - 2 * PAD + 60, h = (1340 + 52 * zeileMehr()) * k, m = 34 * k, ph = 720 * k, ink = '#2b2118', paper = '#fbf6ea';
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 12;
    roundRect(x, y, w, h, 18); ctx.fillStyle = paper; ctx.fill(); ctx.restore();
    if (photo(0)) place(photo(0), x + m, y + m, w - 2 * m, ph, 8); else placeholder(x + m, y + m, w - 2 * m, ph, 8, { fg: ink });
    const ty = y + m + ph, split = x + w * .62;
    // Briefmarke im Querformat mit Zeichen und Schriftzug von Imagicosmos (seit 1.5.0; vorher hochkant mit „Imagi“)
    const sw = 290 * k, sh = 200 * k, sx = x + w - m - sw, sy = ty + 36 * k;
    briefmarke(p, sx, sy, sw, sh, k, paper);
    // Poststempel: Kreis an der linken unteren Ecke der Marke, Wellenlinien unter der Marke (der Schriftzug bleibt frei)
    ctx.save(); ctx.strokeStyle = ink; ctx.globalAlpha = .4; ctx.lineWidth = 4 * k;
    const px0 = sx + 2 * k, py0 = sy + sh + 6 * k;
    for (const r of [46, 34]) { ctx.beginPath(); ctx.arc(px0, py0, r * k, 0, 7); ctx.stroke(); }
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let j = 0; j <= 36; j++) { const qx = px0 + (56 + j * 5) * k, qy = py0 + (-6 + i * 20 + Math.sin(j / 3) * 5) * k; j ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy); }
      ctx.stroke();
    }
    ctx.restore();
    // Trennlinie und Adresslinien rechts
    ctx.save(); ctx.strokeStyle = ink; ctx.globalAlpha = .3; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(split, ty + 40 * k); ctx.lineTo(split, y + h - m); ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(split + 30, ty + (370 + i * 70) * k); ctx.lineTo(x + w - m, ty + (370 + i * 70) * k); ctx.stroke(); }
    ctx.restore();
    // Titel und Text links
    const tw = split - 30 - (x + m);
    const tief = y + h - m, kx = textFaktor(400, fs(38), tw), lh = 52 * kx * k;
    // ein größerer Titel lässt in seiner Spalte Platz für zwei Zeilen Text
    const kt = titelFaktor(800, fs(54), tw, (n, q) => n <= 2 && ty + (100 + auf(q, 54) + ab(q, 54) + (n - 1) * 64 * q + 70 + auf(kx, 38)) * k + (mitText() ? lh : 0) <= tief);
    font(800, mal(fs(54), kt), 'head'); ctx.fillStyle = ink;
    const yy = titelBlock(x + m, ty + (100 + auf(kt, 54)) * k, tw, 64 * kt * k, 2) + (64 - 64 * kt + ab(kt, 54) + auf(kx, 38)) * k;
    font(400, mal(fs(38), kx), 'text'); ctx.globalAlpha = .85;
    bodyBlock(state.text, x + m, yy + 6 * k, tw, lh, Math.max(k === 1 ? 1 : 0, Math.floor((tief - yy) / lh)));
    ctx.globalAlpha = 1;
    footerLine(p);
  },
  // Weißrand: Foto mit breitem weißem Rand, schlicht
  minimal(p) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); tplInk = '#1d1d1f';
    const x = 70, y = SAFE_TOP - 20, w = W - 140;
    const kt = titelFaktor(800, 70, w - 40, n => n <= 2), kx = textFaktor(400, 40, w - 40), zx = zeilenBei(2 + zeileMehr(), kx), vor = 108 + auf(kt, 70);
    const zu = 82 - 82 * kt + ab(kt, 70) + auf(kx, 40);                // Titel → Text: Zuschlag zum Zeilenabstand
    font(800, mal(70, kt), 'head'); const tn = state.title.trim() ? Math.min(2, wrap(state.title, w - 40).length) : kx === 1 ? 0 : 1;
    font(400, mal(40, kx), 'text'); const xn = state.text.trim() ? Math.min(zx, bodyLayout(oneLine(state.text), w - 40, zx).lines.length) : 0;
    const h = passend(1060, fussOben() - (y + vor + tn * 82 * kt + (xn ? zu + (xn - 1) * 54 * kx + 12 + Math.max(0, ab(kx, 40)) : -66 * kt)), 150);   // Foto kleiner nur, wenn der Text sonst nicht passt
    if (photo(0)) place(photo(0), x, y, w, h); else placeholder(x, y, w, h, 0, { fg: tplInk });
    font(800, mal(70, kt), 'head'); ctx.fillStyle = tplInk;
    const ty = titelBlock(x + 20, y + h + vor, w - 40, 82 * kt, 2) + zu;
    font(400, mal(40, kx), 'text'); ctx.fillStyle = '#5a5a60';
    bodyBlock(oneLine(state.text), x + 20, ty, w - 40, 54 * kx, zx);
    footerLine(p, '#5a5a60');
  },
  // Filmstreifen: drei Fotos untereinander auf dunklem Streifen mit Lochreihen
  film(p) {
    bgGradient(p);
    const sw = 760, sx = (W - sw) / 2, sy = SAFE_TOP - 50, edge = 74, n = 3, gap = 22;
    const { kt, kx, zu } = unterFotos(76, 88), vor = 110 + auf(kt, 76);
    font(800, mal(76, kt), 'head'); const tn = state.title.trim() ? Math.min(2, wrap(state.title, W - 2 * PAD).length) : 1;
    const sh = passend(1180, fussOben() - mehrHoch() - sy - vor - (tn - 1) * 88 * kt - (mitText() ? 141 + zu - 88 + 88 * kt + Math.max(0, ab(kx, 42)) : 16 + Math.max(0, ab(kt, 76))), 300);   // Streifen kürzer nur, wenn Titel und (ab 2.1.1) eine Textzeile sonst nicht passen
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#141414'; ctx.fillRect(sx, sy, sw, sh); ctx.restore();
    ctx.fillStyle = '#e9e6df';
    for (let yy = sy + 18; yy < sy + sh - 30; yy += 54) {
      roundRect(sx + 22, yy, 30, 34, 7); ctx.fill(); roundRect(sx + sw - 52, yy, 30, 34, 7); ctx.fill();
    }
    const fh = (sh - (n + 1) * gap) / n, fw = sw - 2 * edge;
    for (let i = 0; i < n; i++) {
      const fy = sy + gap + i * (fh + gap);
      photo(i) ? place(photo(i), sx + edge, fy, fw, fh, 6) : placeholder(sx + edge, fy, fw, fh, 6, { fg: '#ffffff' });
    }
    font(800, mal(76, kt), 'head'); ctx.fillStyle = p.fg;
    const ty = titelBlock(PAD, sy + sh + vor, W - 2 * PAD, 88 * kt, 2) + zu;
    font(400, mal(42, kx), 'text'); ctx.globalAlpha = .85;
    bodyBlock(oneLine(state.text), PAD, ty + 4, W - 2 * PAD, 56 * kx, zeilenUnten(ty, ty + 4, 56 * kx));
    ctx.globalAlpha = 1;
    footerLine(p);
  },
  // Vorher / Nachher: zwei Fotos übereinander mit Schild
  compare(p) {
    bgGradient(p);
    const top = SAFE_TOP - 40, gap = 20, w = W - 2 * PAD;
    const { kt, kx, zu } = unterFotos(80, 92), vor = 110 + auf(kt, 80);
    font(800, mal(80, kt), 'head'); const tn = state.title.trim() ? Math.min(2, wrap(state.title, w).length) : 1;
    const areaH = passend(1150, fussOben() - mehrHoch() - top - vor - (tn - 1) * 92 * kt - (mitText() ? 145 + zu - 92 + 92 * kt + Math.max(0, ab(kx, 42)) : 16 + Math.max(0, ab(kt, 80))), 300), ch = (areaH - gap) / 2;   // ab 2.1.1 mit Platz für eine Textzeile
    ['VORHER', 'NACHHER'].forEach((t, i) => {
      const y = top + i * (ch + gap);
      photo(i) ? place(photo(i), PAD, y, w, ch, 28) : placeholder(PAD, y, w, ch, 28, p);
      font(800, 30); const tw = ctx.measureText(t).width + 48;
      roundRect(PAD + 24, y + 24, tw, 58, 29); ctx.fillStyle = p.bg1; ctx.globalAlpha = .88; ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = p.acc; ctx.fillText(t, PAD + 48, y + 64);
    });
    let y = top + areaH + vor;
    font(800, mal(80, kt), 'head'); ctx.fillStyle = p.fg; y = titelBlock(PAD, y, w, 92 * kt, 2) + zu;
    font(400, mal(42, kx), 'text'); ctx.globalAlpha = .85;
    bodyBlock(oneLine(state.text), PAD, y + 10, w, 56 * kx, zeilenUnten(y, y + 10, 56 * kx));
    ctx.globalAlpha = 1;
    footerLine(p);
  },
};


// ---------- Zieldienste und Wasserzeichen (ab 1.2.0, vorher in Imagiclique) ----------
// Ziel des Status (Idee #14): Alle Dienste nehmen 9:16 in 1080×1920, sie unterscheiden sich in der Länge der Videos,
// in den verdeckten Rändern und darin, ob ein Link als Bildunterschrift mitgeht. Ein Profil ist reine Daten:
// maxSec = längstes Video je Teil, top/bottom = frei zu haltende Ränder in px, link: 'caption' (geht als
// Bildunterschrift mit) oder 'copy' (nur in die Zwischenablage, im Dienst von Hand einfügen).
// Neue Dienste hier anfügen; TikTok, Telegram und Signal fehlen, bis ihre Grenzen am Handy geprüft sind.
const TARGETS = [
  { id: 'wa', name: 'WhatsApp', label: 'WhatsApp-Status', where: 'In WhatsApp „Mein Status“ wählen', maxSec: 90, top: 250, bottom: 260, link: 'caption' },
  { id: 'ig', name: 'Instagram', label: 'Instagram-Story', where: 'In Instagram „Deine Story“ wählen (bei Facebook „Story“)', maxSec: 60, top: 250, bottom: 340, link: 'copy',
    note: 'Gilt genauso für Facebook-Storys.' },
];
// Logo als Wasserzeichen unten rechts: der Zauber-Schriftzug der App (imagicosmos/marke/zauber/, verkleinert auf 720 px).
// marke = { hell: Bild mit dunkler Schrift (für helle Flächen), dunkel: Bild mit heller Schrift, adresse: 'imagiclique.de' }.
// Auf dunklem Grund und auf Fotos die Fassung mit heller Schrift, auf hellen Farbschemata die mit dunkler Schrift.
// aufFoto: ein Foto füllt das Bild (dann mit Schatten). Wann es gezeichnet wird (z. B. erst nach 7 Tagen abschaltbar), entscheidet die App.
const MARK_W = 380, MARK_URL_FONT = '700 30px "Josefin Sans", Inter, system-ui, sans-serif';
// Platz des Wasserzeichens (ab 2.1.0, Karte #159), auch ohne Bild gerechnet: Vorlagen mit hellen Karten (Pinwand) lassen ihm Platz.
// markeGrund(): Grundlinie des Schriftzugs. Unterkante der Schrift auf Höhe der Fußzeile, die Adresse direkt darunter; ist die
// Fußzeile zu lang, beides eine Zeile höher. markeOben(): Oberkante der Schrift, gerechnet mit dem höchsten Schriftzug der Apps
// (MARK_H, Seitenverhältnis 2459 × 718). Rechts reicht das Wasserzeichen von W - PAD - MARK_W bis W - PAD.
const MARK_H = Math.ceil(MARK_W * 718 / 2459);
function markeGrund() {
  let base = H - SAFE_BOTTOM + 20;
  const f = state.footer.trim();
  if (f) { ctx.save(); font(600, 34); if (PAD + ctx.measureText(f).width + 30 > W - PAD - MARK_W) base -= 62; ctx.restore(); }
  return base;
}
function markeOben() { return markeGrund() - MARK_H * .79; }
function wasserzeichen(p, marke, aufFoto) {
  const onPhoto = aufFoto;
  const ink = onPhoto ? '#ffffff' : tplInk || p.fg;
  const lum = parseInt(ink.slice(1, 3), 16) + parseInt(ink.slice(3, 5), 16) + parseInt(ink.slice(5, 7), 16);
  const img = lum < 384 ? marke.hell : marke.dunkel;   // dunkle Schrift → heller Grund
  if (!img || !img.complete || !img.naturalWidth) return;
  const w = MARK_W, h = w * img.naturalHeight / img.naturalWidth;
  const base = markeGrund();
  ctx.save();
  const y = base - h * .79;                                 // Grundlinie des Schriftzugs liegt bei ca. 79 % der Bildhöhe
  if (onPhoto) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 12; }
  ctx.globalAlpha = .95;
  ctx.drawImage(img, W - PAD - w + 8, y, w, h);
  ctx.font = MARK_URL_FONT; ctx.textAlign = 'right'; ctx.fillStyle = ink; ctx.globalAlpha = .9;
  ctx.fillText(marke.adresse, W - PAD, base + 50);
  ctx.restore();
}

// Teil-Tage (ab 1.3.0, vorher in Imagiclique): Tage, an denen wirklich geteilt oder gespeichert wurde. Das Wasserzeichen lässt sich
// erst ausblenden, wenn es FREE_AFTER verschiedene Tage sind (Werbung für die App; in einer Web-App nicht fälschungssicher).
// Jede App zählt für sich unter ihrem eigenen Schlüssel (z. B. 'imagiclique.teiltage'). Tag nach Ortszeit, JJJJ-MM-TT.
const FREE_AFTER = 7;
function teiltage(schluessel) {
  const speicher = () => { try { return wurzel.localStorage || null; } catch (e) { return null; } };
  let tage = [];
  try { const d = JSON.parse((speicher() && speicher().getItem(schluessel)) || '[]'); if (Array.isArray(d)) tage = d.filter(x => typeof x === 'string'); } catch (e) {}
  return {
    get anzahl() { return tage.length; },
    get tage() { return tage.slice(); },
    frei: () => tage.length >= FREE_AFTER,
    // heute als Teil-Tag merken; true, wenn der Tag neu dazukam
    merken() {
      const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (tage.includes(day)) return false;
      tage.push(day);
      try { speicher().setItem(schluessel, JSON.stringify(tage)); } catch (e) {}
      return true;
    },
  };
}

// ---------- Eine Seite zeichnen, ohne die Daten einer App (ab 1.2.0; für Imagicruise, später das Fotobuch) ----------
// seite(ctx, { vorlage, fotos: [Canvas | Bild | ImageBitmap], titel, text, fusszeile, stil, schrift, ziel | format, marke,
//   fotosJeBild, anordnung, form, datum, einpassen, ab 2.4.0 titelGroesse, textGroesse (Prozent), textSchrift }) zeichnet auf ctx (Fläche 1080 × Höhe; für den Druck vorher ctx.scale()).
//   stil: Kennung ('wald', 'urlaub' …), ein Stil-Objekt (mit colors) oder ein Farbsatz { bg1, bg2, fg, acc };
//   ziel: 'wa' | 'ig' (Status, 1080 × 1920 mit dessen freien Rändern) oder format: { hoehe, oben, unten } (z. B. Fotobuch);
//   collage (ab 2.2.0): eigene Werte der Collage { kennung, linien, abstand, ecken, grund, voll, ab 2.3.0 ordnung, anteil … } (siehe cleanCollage) oder eine Funktion wie bei messen();
//   mehrPlatz: true (ab 2.8.0): fürs Ziel WhatsApp oben eine Zeile Text mehr, ohne Fußzeile und Wasserzeichen auch unten (siehe mehrPlatz);
//   marke: Wasserzeichen (siehe wasserzeichen), weglassen = keins. Ergebnis: { schriftfarbe, rest } (rest: Text, der nicht passte).
// Die Umgebung der App (einrichten, wert) bleibt dabei unverändert.
function farbsatz(stil) {
  if (stil && typeof stil === 'object' && stil.bg1) return stil;
  const st = typeof stil === 'string' ? STYLES.find(s => s.id === stil) : stil && stil.colors ? stil : null;
  return st ? { ...st.colors, style: st } : PALETTES[0];
}
function seite(zf, o) {
  o = o || {};
  const ziel = TARGETS.find(t => t.id === o.ziel) || null;
  const fmt = o.format || (ziel ? { hoehe: 1920, oben: ziel.top, unten: ziel.bottom } : { hoehe: 1920, oben: 250, unten: 260 });
  const tpl = TEMPLATES[o.vorlage] ? o.vorlage : 'photo';
  return umgebung(zf, Object.assign({}, o, { hoehe: fmt.hoehe, oben: fmt.oben, unten: fmt.unten, vorlage: tpl }), (p, fotos) => {
    if (o.mehrPlatz && !o.format && (!ziel || ziel.id === 'wa')) mehrPlatz({ oben: true, unten: !o.marke && !state.footer.trim() }, () => TEMPLATES[tpl](p)); else TEMPLATES[tpl](p);
    if (o.marke) wasserzeichen(p, o.marke, ((tpl === 'photo' || tpl === 'eintauchen') && !!fotos[0]) || tpl === 'feuerwerk');
    return { schriftfarbe: tplInk || p.fg, rest: spill, titelRest: titelRest || '' };
  });
}
// ---------- Eigene Zeichnungen mit den Hilfen dieses Bausteins (ab 1.4.0; für das Fotobuch, fotobuch.js) ----------
// umgebung(ctx, { hoehe, oben, unten, titel, text, fusszeile, schrift, einpassen, fotos, stil, … }, fn) richtet die
// Zeichenumgebung ein (Fläche 1080 × hoehe auf ctx, wie bei seite()), ruft fn(farbsatz, fotos) und stellt danach alles wieder her.
// In fn gelten font, wrap, textBlock, bodyBlock, stilGrund, stilPapier, deco, cover, place … für diese Fläche.
function umgebung(zf, o, fn) {
  o = o || {};
  const fotos = (o.fotos || []).filter(Boolean), tpl = o.vorlage || 'photo';
  const colN = o.fotosJeBild || Math.max(2, Math.min(Math.max(12, MULTI[tpl] || 0), fotos.length));
  const merk = { state, photo, ctx, H, SAFE_TOP, SAFE_BOTTOM, tplInk, spill, titelRest, moreFollows, dry, anim, lage, markePlatz, lichtVon, beiFein };
  try {
    state = { title: o.titel || '', text: o.text || '', footer: o.fusszeile || '', font: o.schrift || 'sans', fit: o.einpassen === 'ganz' ? 'contain' : 'cover',
      fx: 50, fy: 50, colN, colLay: o.anordnung != null ? { [colN]: o.anordnung } : {}, tpl, shape: o.form || 'heart', cdDate: o.datum || '', photos: fotos,
      titelGroesse: o.titelGroesse, textGroesse: o.textGroesse, textSchrift: o.textSchrift, land: o.land, stapel: o.stapel, tauchen: o.tauchen, feuer: o.feuer };   // ab 2.4.0, fehlen = wie bisher; land (ab 2.10.0): Fotoland
    lichtVon = o.licht ? () => o.licht : null; beiFein = null;
    photo = i => fotos[i] || null;
    // ab 1.6.0: Nummer und Ausschnitt je Foto (o.ausschnitte[i] gehört zu o.fotos[i]); Felder für die App
    const nummer = new Map(), aus = new Map();
    (o.fotos || []).forEach((f, i) => { if (f && !nummer.has(f)) { nummer.set(f, i); if (o.ausschnitte && o.ausschnitte[i]) aus.set(f, o.ausschnitte[i]); } });
    ctx = zf;
    // ab 1.8.0: freie Lage loser Teile, o.lagen = { fotos: [je Nummer in o.fotos], titel, text } (siehe teileZeichnen)
    const lg = o.lagen || null;
    const frei = lg ? t => (t.art === 'foto' ? (lg.fotos || [])[nummer.get(t.bild)] : lg[t.art]) || null : null;
    lage = { nummer: f => nummer.has(f) ? nummer.get(f) : null, ausschnitt: f => aus.get(f) || null, frei, collage: o.collage || null, felder: [], teile: [], linien: [], grenzen: [], basis: matrixUmkehr(matrix()) }; H = o.hoehe || 1920; SAFE_TOP = o.oben != null ? o.oben : 250; SAFE_BOTTOM = o.unten != null ? o.unten : 260;
    tplInk = null; spill = ''; titelRest = null; moreFollows = !!o.weiter; dry = false; anim = o.film ? { off: 0, zoom: 1, stapel: o.film, tauchen: o.film, feuer: o.film } : null; markePlatz = !!o.marke;   // film (ab 2.11.0): Fotostapel, ab 2.12.0 Eintauchen, ab 2.13.0 Jahresfeuerwerk
   
    const p = farbsatz(o.stil);
    ctx.save(); ctx.clearRect(0, 0, W, H); ctx.textBaseline = 'alphabetic';
    try { const erg = fn(p, fotos); if (erg && typeof erg === 'object') { erg.felder = lage.felder; erg.teile = lage.teile; erg.linien = lage.felder.linien = lage.linien; erg.grenzen = lage.felder.grenzen = lage.grenzen; } return erg; } finally { ctx.restore(); }
  } finally {
    ({ state, photo, ctx, H, SAFE_TOP, SAFE_BOTTOM, tplInk, spill, titelRest, moreFollows, dry, anim, lage, markePlatz, lichtVon, beiFein } = merk);
  }
}
// Schriften für eine Seite laden (Titel-Schrift, Inter, Josefin Sans des Wasserzeichens); danach zeichnet seite() ohne Nachladen
// ab 2.4.0: textSchrift = eigene Schrift des Texts
function schriftenLaden(schrift, textSchrift) {
  if (textSchrift && textSchrift !== schrift && textSchrift !== 'sans') return Promise.all([schriftenLaden(schrift), schriftenLaden(textSchrift)]).then(() => {});
  if (!dok || !dok.fonts || !dok.fonts.load) return Promise.resolve();
  const f = fontOf(schrift || 'sans'), l = [400, 500, 600, 700, 800, 900].map(w => dok.fonts.load(w + ' 40px Inter').catch(() => {}));
  l.push(dok.fonts.load(MARK_URL_FONT).catch(() => {}));
  if (f.file) l.push(dok.fonts.load(f.w + ' 40px "' + f.fam + '"').catch(() => {}));
  else if (f.fam === 'Playfair Display') l.push(dok.fonts.load('800 40px "Playfair Display"').catch(() => {}), dok.fonts.load('600 40px "Playfair Display"').catch(() => {}));
  return Promise.all(l).then(() => {});
}
// Vorschlag einer Vorlage für n Fotos (für „Als Status teilen“): keins Zitat, eins Foto + Text, sonst Collage
function vorlageFuer(n) { return n <= 0 ? 'quote' : n === 1 ? 'photo' : 'collage'; }

// Hilfen der Vorlagen vom 19.11.2026: Zufall mit festem Startwert (gleiches Bild bei jedem Zeichnen), Zahl der Fotos des Bilds,
// Pinnadel und Klebestreifen
function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function slots(max) { const n = Math.min(max, need(state.tpl, state.colN)); let k = 0; for (let i = 0; i < n; i++) if (photo(i)) k++; return k || (dry ? n : Math.min(n, 1)); }
function pin(x, y, col) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 5;
  const g = ctx.createRadialGradient(x - 6, y - 6, 2, x, y, 20); g.addColorStop(0, '#fff'); g.addColorStop(.25, col); g.addColorStop(1, col);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fill(); ctx.restore();
}
function tape(x, y, w, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate((-rot * 1.6) * Math.PI / 180);
  ctx.fillStyle = 'rgba(245,240,220,.72)'; ctx.fillRect(-w / 2, -26, w, 52);
  ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.lineWidth = 2; ctx.strokeRect(-w / 2, -26, w, 52); ctx.restore();
}

// Tage bis zum Datum (JJJJ-MM-TT) ab heute: { top, big, unit, date, days }; ohne Datum ein Fragezeichen
function countdownInfo(iso, heute = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return { top: 'Noch', big: '?', unit: 'Datum wählen', date: '', days: null };
  const ziel = new Date(+m[1], +m[2] - 1, +m[3]), tag = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
  const days = Math.round((ziel - tag) / 864e5);
  const date = ziel.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (days === 0) return { top: '', big: 'Heute', unit: 'ist es so weit!', date, days };
  if (days === 1) return { top: 'Morgen', big: '1', unit: 'Tag noch', date, days };
  if (days > 1) return { top: 'Noch', big: String(days), unit: 'Tage', date, days };
  return { top: 'Seit', big: String(-days), unit: days === -1 ? 'Tag' : 'Tagen', date, days };
}
// ---- Blättern (ab 1.9.0, Imagiclique E72): Album zum Umblättern ----
// Einstellungen (state.blatt bzw. werte): anord ('locker' | 'ordentlich' | 'gestreut'), flip (Sekunden fürs Umblättern, 0,5–3),
// voll (Fotos lösen sich heraus und gehen ins Vollbild), vollSek (Sekunden im Vollbild). BLATT nennt die Grundwerte.
const BLATT = { anord: 'locker', flip: 1, voll: false, vollSek: 2, flug: 0.9, pause: 0.5 };
const BLATT_RAND_FOTO = 18;
const BLATT_LOCKER = { 1: [[0, 0, 1, 1, -1.5]], 2: [[0, 0, .78, .5, -2.5], [.22, .5, .78, .5, 2]],
  3: [[0, 0, .6, .52, -3], [.4, .2, .6, .45, 3], [.1, .55, .7, .45, -1.5]],
  4: [[0, 0, .5, .5, -3], [.5, .02, .5, .48, 2.5], [0, .5, .5, .48, 2], [.5, .52, .5, .48, -2.5]] };
const BLATT_ANORD = {
  locker: { name: 'Locker', lay: BLATT_LOCKER, gr: k => k === 1 ? 1.03 : 1.13, dreh: 1 },
  ordentlich: { name: 'Ordentlich', lay: { 1: [[0, 0, 1, 1, 0]], 2: [[0, 0, 1, .5, 0], [0, .5, 1, .5, 0]], 3: [[0, 0, 1, .5, 0], [0, .5, .5, .5, 0], [.5, .5, .5, .5, 0]],
    4: [[0, 0, .5, .5, 0], [.5, 0, .5, .5, 0], [0, .5, .5, .5, 0], [.5, .5, .5, .5, 0]] }, gr: () => 1, dreh: 1 },
  gestreut: { name: 'Gestreut', lay: BLATT_LOCKER, gr: k => k === 1 ? .95 : 1.2, dreh: 2.6 },
};
// Papier- und Schriftfarbe einer Albumseite (wie stilPapier, ohne zu zeichnen)
function papierFarben(p) {
  const satt = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v); };
  const farbig = satt(p.bg2) >= satt(p.bg1) ? p.bg2 : p.bg1;
  const papier = mischen(mischen('#fbf8f1', farbig, .2), p.acc, .05), ink = mischen(lesbar(papier), farbig, .3);
  return { papier, ink };
}
// Lage der Seite im Bild: links die Bindung (um sie wird geblättert), rechts Platz für die Kanten der Seiten darunter
function blattRand() { return { x: 60, y: 30, w: W - 90, h: H - 60 }; }
// gültige Einstellungen aus beliebigen Angaben (z. B. gespeicherter Stand einer Gruppe)
function blattWerte(o) {
  o = o && typeof o === 'object' ? o : {};
  const zahl = (v, lo, hi, d) => { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  return { anord: BLATT_ANORD[o.anord] ? o.anord : BLATT.anord, flip: zahl(o.flip, .5, 3, BLATT.flip), voll: o.voll === true, vollSek: zahl(o.vollSek, 1, 5, BLATT.vollSek) };
}
// Zusatzzeit einer Seite mit n Fotos, wenn die Fotos ins Vollbild gehen (Herauslösen, Vollbild, Zurück, kurze Pause je Foto)
function blattExtra(n, werte) { const b = blattWerte(werte); return b.voll ? n * (2 * BLATT.flug + b.vollSek + BLATT.pause) : 0; }
// Ablauf einer Seite: dauer = Standzeit („Dauer je Foto“), n = Fotos auf der Seite, weiter: 'blatt' (es folgt eine Seite zum Umblättern),
// 'blende' (es folgt ein anderes Bild, Überblendung von blende Sekunden) oder '' (letztes Bild). Liefert { dauer: ganze Zeit der Seite,
// phasen: [{ art: 'stand' | 'raus' | 'voll' | 'rein' | 'blatt' | 'blende', j (Foto), von, bis }] }. Umblättern und Überblenden liegen
// am Ende der Seite, die Fotos gehen davor ins Vollbild.
function blattAblauf(o) {
  const b = blattWerte(o.werte), dauer = Math.max(.5, +o.dauer || 0), n = Math.max(0, o.n | 0);
  let wechsel = o.weiter === 'blatt' ? b.flip : o.weiter === 'blende' ? (+o.blende || .6) : 0;
  wechsel = Math.min(wechsel, Math.max(.3, dauer - .5));
  const ganz = dauer + blattExtra(n, b), phasen = [];
  let t = Math.max(0, dauer - wechsel);
  phasen.push({ art: 'stand', von: 0, bis: t });
  if (b.voll) for (let j = 0; j < n; j++) {
    phasen.push({ art: 'raus', j, von: t, bis: t += BLATT.flug }, { art: 'voll', j, von: t, bis: t += b.vollSek },
      { art: 'rein', j, von: t, bis: t += BLATT.flug }, { art: 'stand', von: t, bis: t += BLATT.pause });
  }
  if (wechsel) phasen.push({ art: o.weiter, von: t, bis: ganz });
  return { dauer: ganz, phasen };
}
// Umblättern: zeichnet auf zf (Punkte des Bilds, 1080 × H) den Übergang von Bild alt zu Bild neu (ganze Bilder, z. B. Zeichenflächen).
// e = 0 … 1 (am besten schon geglättet). Die Ecke unten rechts der Seite wandert nach links, gefaltet wird an der Mittelsenkrechten
// zwischen Ecke und Ziel; die Rückseite ist etwas dunkleres Papier, durch das die Fotos zart scheinen, mit Schatten auf der nächsten Seite.
function umblaettern(zf, alt, neu, e, p) {
  const r = blattRand(), PW = r.w, PH = r.h, ruecken = mischen(papierFarben(p).papier, '#000000', .07);
  e = Math.max(.002, Math.min(1, e));
  const ecke = [PW, PH], P = [PW - 2 * PW * e, PH - Math.sin(Math.PI * e) * PH * .1];
  const dx = ecke[0] - P[0], dy = ecke[1] - P[1], l = Math.hypot(dx, dy) || 1, n = [dx / l, dy / l], M = [(ecke[0] + P[0]) / 2, (ecke[1] + P[1]) / 2];
  const halb = (poly, nn) => { const out = [], f = q => (q[0] - M[0]) * nn[0] + (q[1] - M[1]) * nn[1];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
      if (fa > 0) out.push(a); if ((fa > 0) !== (fb > 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
    return out; };
  const pfad = poly => { zf.beginPath(); poly.forEach((q, i) => i ? zf.lineTo(q[0], q[1]) : zf.moveTo(q[0], q[1])); zf.closePath(); };
  const rect = [[0, 0], [PW, 0], [PW, PH], [0, PH]], weg = halb(rect, n), bleibt = halb(rect, [-n[0], -n[1]]);
  const spiegel = q => { const d = 2 * ((q[0] - M[0]) * n[0] + (q[1] - M[1]) * n[1]); return [q[0] - d * n[0], q[1] - d * n[1]]; };
  const lasche = weg.map(spiegel), breite = Math.max(40, 220 * Math.sin(Math.PI * e));
  zf.save();
  zf.drawImage(neu, 0, 0, W, H);
  zf.translate(r.x, r.y);
  if (weg.length > 2) { zf.save(); pfad(weg); zf.clip();
    const s = zf.createLinearGradient(M[0], M[1], M[0] + n[0] * breite, M[1] + n[1] * breite); s.addColorStop(0, 'rgba(0,0,0,.38)'); s.addColorStop(1, 'rgba(0,0,0,0)');
    zf.fillStyle = s; zf.fillRect(-PW, -PH, 3 * PW, 3 * PH); zf.restore(); }
  if (bleibt.length > 2) { zf.save(); pfad(bleibt); zf.clip(); zf.drawImage(alt, -r.x, -r.y, W, H); zf.restore(); }
  if (lasche.length > 2) {
    zf.save(); zf.shadowColor = 'rgba(0,0,0,.35)'; zf.shadowBlur = 40; zf.shadowOffsetX = -12; zf.fillStyle = ruecken; pfad(lasche); zf.fill(); zf.restore();
    zf.save(); pfad(lasche); zf.clip();
    const d = 2 * (M[0] * n[0] + M[1] * n[1]);
    zf.save(); zf.globalAlpha = .07; zf.transform(1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[1], 1 - 2 * n[1] * n[1], d * n[0], d * n[1]);
    zf.drawImage(alt, -r.x, -r.y, W, H); zf.restore();
    const g = zf.createLinearGradient(M[0], M[1], M[0] - n[0] * breite * 1.4, M[1] - n[1] * breite * 1.4);
    g.addColorStop(0, 'rgba(0,0,0,.22)'); g.addColorStop(.35, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(0,0,0,.05)');
    zf.fillStyle = g; zf.fillRect(-2 * PW, -PH, 4 * PW, 3 * PH); zf.restore();
  }
  zf.restore();
}
// Ein Foto löst sich aus der Seite und geht ins Vollbild: zeichnet auf zf das Bild leer (die Seite ohne dieses Foto, siehe anim.ohne),
// darüber das Foto bild auf dem Weg vom Platz teil (ein Eintrag aus teile/felder.teile der Seite) ins Vollbild. e = 0 auf der Seite,
// 1 im Vollbild; zoom > 1 rückt im Vollbild langsam näher; aus = Ausschnitt des Fotos { fx, fy, zoom } wie auf der Seite.
function blattFlug(zf, leer, bild, teil, e, zoom = 1, aus = null) {
  zf.save();
  zf.drawImage(leer, 0, 0, W, H);
  zf.fillStyle = `rgba(0,0,0,${.55 * e})`; zf.fillRect(0, 0, W, H);
  if (bild && teil && teil.ecken) {
    const [a, b, , d] = teil.ecken, cx = (teil.ecken[0][0] + teil.ecken[2][0]) / 2, cy = (teil.ecken[0][1] + teil.ecken[2][1]) / 2;
    const w0 = Math.hypot(b[0] - a[0], b[1] - a[1]), h0 = Math.hypot(d[0] - a[0], d[1] - a[1]), rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const k = teil.lage && teil.auto && teil.auto.s ? teil.lage.s / teil.auto.s : 1, hub = 1 + .05 * Math.sin(Math.PI * e);
    const w = (w0 + (W - w0) * e) * hub * zoom, h = (h0 + (H - h0) * e) * hub * zoom, m = BLATT_RAND_FOTO * k * (1 - e);
    zf.translate(cx + (W / 2 - cx) * e, cy + (H / 2 - cy) * e); zf.rotate(rot * (1 - e));
    if (e < 1) { const s = 16 + 54 * Math.sin(Math.PI * e); zf.shadowColor = 'rgba(40,30,15,.35)'; zf.shadowBlur = s; zf.shadowOffsetY = s * .35; }
    zf.fillStyle = '#ffffff'; zf.fillRect(-w / 2, -h / 2, w, h); zf.shadowColor = 'transparent';
    const merk = { ctx, anim, lage, dry };
    try {
      ctx = zf; anim = null; dry = false;
      lage = { nummer: () => null, ausschnitt: () => aus, frei: null, felder: [], teile: [], basis: [1, 0, 0, 1, 0, 0] };
      place(bild, -w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m);
    } finally { ({ ctx, anim, lage, dry } = merk); }
  }
  zf.restore();
}
// ---- Fotoland (ab 2.10.0, Imagiclique Karte #50): Das Foto wird zu einer geschichteten Landkarte ----
// Helligkeit wird Höhe: Das Foto liegt in LAND_N Lagen Papier übereinander, mit Höhenlinien und Schatten nach dem ungefähren Stand der Sonne.
// Um die Nadel bleibt das Foto echt („echte Stelle“, ihr Rand folgt den Höhenlinien). Alles wird aus dem Foto gerechnet, nichts geladen.
// Einstellungen (state.land, geprüft mit landWerte): farbe (Kennung aus LAND_FARBEN), mix (0–100: Foto … Karte), auftritt ('welle' | 'falten'),
// linien, siegel, legende (an/aus), ort (Name, steht vor der Fußzeile; leer = keiner), stunde (Uhrzeit der Sonne, null = wie beim Foto).
// licht(i) aus einrichten(): { stunde, tag (1–366), breite } des Fotos i, was fehlt gilt wie in LAND_LICHT. Der Ort wird nie als Koordinate gezeigt.
// Nadel: loses Teil art 'nadel' (felder.teile, lage wie bei teileZeichnen): x, y = Mitte der echten Stelle, s = ihre Breite.
// Bewegung: anim.land = { t (Sekunden seit Beginn des Bilds), bis (Sekunde, zu der wieder das Foto zu sehen ist) }; ohne anim.land das fertige Bild.
const LAND = { farbe: 'foto', mix: 78, auftritt: 'welle', linien: true, siegel: true, legende: true, ort: '', stunde: null };
const LAND_N = 11, LAND_FILM = 6.6, LAND_FERTIG = .78, LAND_ENDE = .65;   // LAND_FILM: Sekunden für t = 0 … 1 des Entwurfs; fertig ist das Bild bei LAND_FERTIG
const LAND_LICHT = { stunde: 15, tag: 172, breite: 50 };
const LAND_FARBEN = {
  foto: { name: 'Aus dem Foto' }, stil: { name: 'Vom Stil' },
  flower: { name: 'Flower Power', farben: ['#3a0f5c', '#7a1f8a', '#d61f7a', '#ff4d5e', '#ff8a1f', '#ffc21f', '#fff0a8', '#9fe3c4', '#20b7b0'] },
  wander: { name: 'Wanderkarte', farben: ['#2f7fa8', '#8cc7d6', '#7fae6b', '#a9c77d', '#dcd79a', '#d9b27a', '#b98555', '#e9ddc8', '#ffffff'] },
  nacht: { name: 'Nachtfahrt', farben: ['#0b0a24', '#141440', '#1d1f63', '#2b2f8c', '#4a35b0', '#8a35b8', '#d63aa8', '#ff6b8f', '#ffc07a'] },
};
const LAND_AUFTRITT = { welle: { name: 'Welle' }, falten: { name: 'Landkarte klappt auf' } };
function landWerte(o) {
  o = o && typeof o === 'object' ? o : {};
  const st = typeof o.stunde === 'number' && isFinite(o.stunde) ? Math.max(4, Math.min(22, o.stunde)) : null;
  return { farbe: Object.prototype.hasOwnProperty.call(LAND_FARBEN, o.farbe) ? o.farbe : LAND.farbe, mix: typeof o.mix === 'number' && isFinite(o.mix) ? Math.max(20, Math.min(100, o.mix)) : LAND.mix,
    auftritt: Object.prototype.hasOwnProperty.call(LAND_AUFTRITT, o.auftritt) ? o.auftritt : LAND.auftritt, linien: o.linien !== false, siegel: o.siegel !== false, legende: o.legende !== false,
    ort: typeof o.ort === 'string' ? o.ort.replace(/\s+/g, ' ').trim().slice(0, 60) : '', stunde: st };
}
// Zusatzzeit eines Bilds im Video: der Auftritt, danach steht es so lange wie jedes andere
const landExtra = () => LAND_FILM * LAND_FERTIG;
const landFlaeche = (b, h) => { const c = dok.createElement('canvas'); c.width = Math.max(1, Math.round(b)); c.height = Math.max(1, Math.round(h)); return c; };
const kl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, stufe = (a, b, v) => { v = kl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const feder = v => { v = kl(v); return 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2); };
const landRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// Gelände (0 … 1) in der Größe w × h: Helligkeit, weich, zu sieben Zehnteln nach Rang verteilt, damit auch ein dunkles Foto alle Höhen bekommt
function landGelaende(bild, w, h) {
  const bw = 180, bh = Math.max(20, Math.round(180 * h / w)), z = landFlaeche(bw, bh).getContext('2d', { willReadFrequently: true });
  z.imageSmoothingQuality = 'high'; z.drawImage(bild, 0, 0, bw, bh);
  const d = z.getImageData(0, 0, bw, bh).data, n = bw * bh, a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255;
  const wisch = (r, mal) => { while (mal--) {
    for (let y = 0; y < bh; y++) { let s = 0; for (let i = -r; i <= r; i++) s += a[y * bw + kl(i, 0, bw - 1)];
      for (let q = 0; q < bw; q++) { b[y * bw + q] = s / (2 * r + 1); s += a[y * bw + Math.min(bw - 1, q + r + 1)] - a[y * bw + Math.max(0, q - r)]; } }
    for (let q = 0; q < bw; q++) { let s = 0; for (let i = -r; i <= r; i++) s += b[kl(i, 0, bh - 1) * bw + q];
      for (let y = 0; y < bh; y++) { a[y * bw + q] = s / (2 * r + 1); s += b[Math.min(bh - 1, y + r + 1) * bw + q] - b[Math.max(0, y - r) * bw + q]; } }
  } };
  wisch(4, 3);
  let mi = 1, ma = 0; for (const v of a) { if (v < mi) mi = v; if (v > ma) ma = v; }
  const sp = ma - mi + 1e-6, hist = new Float32Array(1025);
  for (const v of a) hist[1 + Math.floor(kl((v - mi) / sp) * 1023)]++;
  for (let i = 1; i < 1025; i++) hist[i] += hist[i - 1];
  for (let i = 0; i < n; i++) { const v = kl((a[i] - mi) / sp), q = v * 1023, j = Math.floor(q); a[i] = .3 * v + .7 * (hist[j] + (hist[Math.min(1024, j + 1)] - hist[j]) * (q - j)) / n; }
  wisch(2, 2);
  const feld = new Float32Array(w * h), k = w / bw, ky = h / bh;
  for (let y = 0; y < h; y++) { const v = kl((y + .5) / ky - .5, 0, bh - 1.001), j = v | 0, f = v - j;
    for (let q = 0; q < w; q++) { const u = kl((q + .5) / k - .5, 0, bw - 1.001), i = u | 0, g = u - i, o = j * bw + i;
      feld[y * w + q] = (a[o] * (1 - g) + a[o + 1] * g) * (1 - f) + (a[o + bw] * (1 - g) + a[o + bw + 1] * g) * f; } }
  return feld;
}
// Farbe je Lage, unten (dunkel) nach oben (hell)
function landTafel(p, farbe, feld, px) {
  let l = LAND_FARBEN[farbe].farben;
  if (farbe === 'stil') { l = [p.bg1, p.bg2, p.acc, p.fg].sort((a, b) => helligkeit(a) - helligkeit(b)); l = [mischen(l[0], '#000000', .25), l[0], l[1], l[2], l[3]]; }
  if (l) { const c = l.map(landRgb); return Array.from({ length: LAND_N }, (_, i) => { const u = i / (LAND_N - 1) * (c.length - 1), j = Math.min(c.length - 2, u | 0); return [0, 1, 2].map(k => c[j][k] + (c[j + 1][k] - c[j][k]) * (u - j)); }); }
  const s = Array.from({ length: LAND_N }, () => [0, 0, 0, 0]);
  for (let i = 0; i < feld.length; i += 5) { const z = s[Math.min(LAND_N - 1, feld[i] * LAND_N | 0)]; z[0] += px[i * 4]; z[1] += px[i * 4 + 1]; z[2] += px[i * 4 + 2]; z[3]++; }
  return s.map((z, i) => { const c = z[3] ? [z[0] / z[3], z[1] / z[3], z[2] / z[3]] : [90, 90, 90], m = (c[0] + c[1] + c[2]) / 3, ziel = 38 + i / (LAND_N - 1) * 190; return c.map(v => kl(ziel * .55 + m * .45 + (v - m) * 3, 0, 255)); });
}
// Die Papierlagen eines Fotos rechnen; grob = halbe Auflösung für kleine Bildchen und während des Ziehens
function landBauen(img, a, p, w, grob) {
  const seite = landFlaeche(W, H), merk = { ctx, anim, lage, dry };
  try {   // das Foto so, wie es auf der Seite liegt (Ausschnitt, „Ganzes Foto“)
    ctx = seite.getContext('2d'); anim = null; dry = false;
    lage = { nummer: () => null, ausschnitt: () => a, frei: null, felder: [], teile: [], basis: [1, 0, 0, 1, 0, 0] };
    place(img, 0, 0, W, H);
  } finally { ({ ctx, anim, lage, dry } = merk); }
  const f = grob ? 4 : 2, lw = Math.round(W / f), lh = Math.round(H / f), klein = landFlaeche(lw, lh), kz = klein.getContext('2d', { willReadFrequently: true });
  kz.imageSmoothingQuality = 'high'; kz.drawImage(seite, 0, 0, lw, lh);
  const px = kz.getImageData(0, 0, lw, lh).data, feld = landGelaende(klein, lw, lh), tafel = landTafel(p, w.farbe, feld, px), mix = w.mix / 100;
  const lagen = [], schatten = [], linien = landFlaeche(lw, lh), Lz = linien.getContext('2d'), Li = Lz.createImageData(lw, lh), ld = Li.data, sw = lw >> 1, sh = lh >> 1;
  const g = new Float32Array(lw * lh);                          // Steigung, für gleich dicke, glatte Kanten
  for (let y = 1; y < lh - 1; y++) for (let q = 1; q < lw - 1; q++) { const o = y * lw + q; g[o] = Math.hypot(feld[o + 1] - feld[o - 1], feld[o + lw] - feld[o - lw]) * .5 + .0006; }
  for (let n = 0; n < LAND_N; n++) {
    const t = n / LAND_N, c = landFlaeche(lw, lh), cz = c.getContext('2d'), im = cz.createImageData(lw, lh), d = im.data, col = tafel[n], dick = (n % 3 === 0 ? 1.5 : .9) * 2 / f;
    for (let o = 0; o < feld.length; o++) {
      const deck = n ? kl((feld[o] - t) / (g[o] || .0006) + .5) : 1; if (deck <= 0) continue;
      const i = o * 4, e = n && g[o] ? kl(dick + .5 - Math.abs(feld[o] - t) / g[o]) : 0, kante = w.linien ? e * .55 : 0;
      for (let k = 0; k < 3; k++) { const v = col[k] * mix + px[i + k] * (1 - mix); d[i + k] = v + (255 - v) * kante; }
      d[i + 3] = deck * 255;
      if (e > 0) { ld[i] = ld[i + 1] = ld[i + 2] = 255; ld[i + 3] = Math.max(ld[i + 3], e * 255); }
    }
    cz.putImageData(im, 0, 0); lagen.push(c);
    const s = landFlaeche(sw, sh);
    if (n) { const sz = s.getContext('2d'), si = sz.createImageData(sw, sh);
      for (let y = 0; y < sh; y++) for (let q = 0; q < sw; q++) si.data[(y * sw + q) * 4 + 3] = stufe(-.035, .03, feld[y * 2 * lw + q * 2] - t) * 150;
      sz.putImageData(si, 0, 0); }
    schatten.push(s);
  }
  Lz.putImageData(Li, 0, 0);
  return { seite, lw, lh, feld, lagen, schatten, linien, tafel, grob, linse: null };
}
// Gemerkte Länder: höchstens zwei feine (Überblendung) und drei grobe. Ändert sich dasselbe Foto kurz nacheinander (Ziehen, Regler),
// kommt erst die grobe Fassung und nach einer kurzen Pause die feine (beiFein aus einrichten()).
const landMerk = [], landNr = typeof WeakMap === 'function' ? new WeakMap() : null; let landZaehler = 0, landUhr = 0, landZuletzt = { nr: 0, um: 0 };
function landHolen(img, p, w) {
  let nr = landNr.get(img); if (!nr) landNr.set(img, nr = ++landZaehler);
  const a = (lage && lage.ausschnitt(img)) || null, m = matrix(), klein = Math.hypot(m[0], m[1]) < .6;
  const s = [nr, img.width, img.height, H, state.fit, state.fx, state.fy, a ? [a.fx, a.fy, a.zoom] : 0, w.farbe, w.mix, w.linien, w.farbe === 'stil' ? [p.bg1, p.bg2, p.acc, p.fg] : 0].join();
  const da = grob => { const i = landMerk.findIndex(x => x.s === s && x.grob === grob); if (i < 0) return null; const x = landMerk.splice(i, 1)[0]; landMerk.push(x); return x; };
  let l = da(false) || (klein ? da(true) : null); if (l) return l;
  const jetzt = Date.now(), film = !!(anim && anim.land), zieht = !klein && !film && !!beiFein && landZuletzt.nr === nr && jetzt - landZuletzt.um < 350, grob = klein || zieht;
  if (!klein) landZuletzt = { nr, um: jetzt };
  if (zieht) { clearTimeout(landUhr); landUhr = setTimeout(() => { landZuletzt.um = 0; beiFein(); }, 220); l = da(true); if (l) return l; }
  l = landBauen(img, a, p, w, grob); l.s = s; landMerk.push(l);
  if (!klein) landZuletzt.um = Date.now();
  const viele = landMerk.filter(x => x.grob === grob); if (viele.length > (grob ? 3 : 2)) landMerk.splice(landMerk.indexOf(viele[0]), 1);
  return l;
}
// Echte Stelle um (x, y) mit dem Halbmesser r (Punkte der Seite): das Foto in voller Auflösung, ihr Rand und ihr Schatten
function landLinse(l, x, y, r) {
  const s = [x, y, r].map(Math.round).join(); if (l.linse && l.linse.s === s) return l.linse;
  const f = l.grob ? 8 : 4, w = Math.round(W / f), h = Math.round(H / f), m = landFlaeche(w, h), mz = m.getContext('2d'), mi = mz.createImageData(w, h), d = landFlaeche(w, h), dz = d.getContext('2d'), di = dz.createImageData(w, h);
  const rand = landFlaeche(w, h), rz = rand.getContext('2d'), ri = rz.createImageData(w, h), kx = l.lw / W, ky = l.lh / H, an = (u, v) => l.feld[kl(v * ky | 0, 0, l.lh - 1) * l.lw + kl(u * kx | 0, 0, l.lw - 1)], h0 = an(x, y);
  for (let v = 0; v < h; v++) for (let q = 0; q < w; q++) {
    const X = (q + .5) * f, Y = (v + .5) * f, wi = Math.atan2(Y - y, X - x), R = r * (1 - .55 * Math.abs(an(X, Y) - h0) + .05 * Math.sin(wi * 5 + h0 * 20) + .04 * Math.sin(wi * 3)), e = R - Math.hypot(X - x, (Y - y) * .86), i = (v * w + q) * 4;
    mi.data[i + 3] = kl(e / f + .5) * 255; ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = 255; ri.data[i + 3] = kl(6.4 / f + .5 - Math.abs(e) / f) * 255;
    di.data[i] = 18; di.data[i + 1] = 7; di.data[i + 2] = 38; di.data[i + 3] = mi.data[i + 3];
  }
  mz.putImageData(mi, 0, 0); rz.putImageData(ri, 0, 0); dz.putImageData(di, 0, 0);
  const c = landFlaeche(W, H), cz = c.getContext('2d'); cz.imageSmoothingQuality = 'high'; cz.drawImage(m, 0, 0, W, H); cz.globalCompositeOperation = 'source-in'; cz.drawImage(l.seite, 0, 0);
  return l.linse = { s, foto: c, rand, dunkel: d };
}
// Stand der Sonne aus Breite, Tag und ungefährer Ortszeit: dx, dy = Richtung des Schattens, lang = seine Länge, hoch = Höhe (−0,3 … 1)
function landSonne(std, licht) {
  const br = licht.breite * Math.PI / 180, de = -.4093 * Math.cos(2 * Math.PI * (licht.tag + 10) / 365), w = (std - 12.5) * Math.PI / 12;
  const ho = Math.asin(Math.sin(br) * Math.sin(de) + Math.cos(br) * Math.cos(de) * Math.cos(w)), az = Math.atan2(Math.sin(w), Math.cos(w) * Math.sin(br) - Math.tan(de) * Math.cos(br)), hoch = kl(ho / 1.1, -.3, 1);
  return { dx: -Math.sin(az), dy: -Math.cos(az), lang: kl(1.5 - hoch * 1.3, .35, 1.6), hoch };
}
function landLicht(w) {
  const roh = (lichtVon && lichtVon(0)) || {}, z = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? kl(v, a, b) : d;
  const l = { tag: z(roh.tag, 1, 366, LAND_LICHT.tag), breite: z(roh.breite, -66, 66, LAND_LICHT.breite) };
  let auf = 5, unter = 21; for (let s = 3; s < 12; s += .25) if (landSonne(s, l).hoch > .02) { auf = s; break; }
  for (let s = 22; s > 13; s -= .25) if (landSonne(s, l).hoch > .02) { unter = s; break; }
  l.auf = auf; l.stunde = kl(w.stunde != null ? w.stunde : z(roh.stunde, 0, 24, LAND_LICHT.stunde), auf, unter + .5);   // nachts gilt die Dämmerung
  return l;
}
// Nadel und echte Stelle: automatische Lage oder die freie der App; meldet das Teil für den Baustein vorschau
function landNadel() {
  const auto = { x: W / 2, y: H * .4, w: Math.min(W * .58, H * .42), r: 0 }, frei = lage && lage.frei ? lage.frei({ art: 'nadel', i: 0, bild: null }) : null, zahl = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;
  const n = { x: kl(zahl(frei && frei.x, auto.x / W), .02, .98) * W, y: kl(zahl(frei && frei.y, auto.y / H), .02, .98) * H, b: kl(zahl(frei && frei.s, auto.w / W), .16, 1.6) * W, r: zahl(frei && frei.r, 0) };
  if (lage && lage.teile && !dry) {
    const m = matrixMal(lage.basis, matrix()), c = Math.cos(n.r * Math.PI / 180), s = Math.sin(n.r * Math.PI / 180), q = (u, v) => { const X = n.x + u * c - v * s, Y = n.y + u * s + v * c; return [m[0] * X + m[2] * Y + m[4], m[1] * X + m[3] * Y + m[5]]; }, k = n.b / 2;
    lage.teile.push({ art: 'nadel', i: 0, bild: null, gemischt: true, ecken: [q(-k, -k), q(k, -k), q(k, k), q(-k, k)], mitte: q(0, 0), w: n.b, h: n.b, seite: { w: W, h: H },
      lage: { x: n.x / W, y: n.y / H, s: n.b / W, r: n.r, z: 1 }, auto: { x: auto.x / W, y: auto.y / H, s: auto.w / W, r: 0, z: 1 }, frei: !!frei });
  }
  return n;
}
let landCv = null, landText = null;   // Zeichenflächen für das Land (halbe Größe) und die Schrift im Film
const landFuer = (c, b, h) => { b = Math.round(b); h = Math.round(h); if (!c || c.width !== b || c.height !== h) return landFlaeche(b, h); const z = c.getContext('2d'); z.setTransform(1, 0, 0, 1, 0, 0); z.clearRect(0, 0, b, h); return c; };
// Das Land zum Zeitpunkt u (0 … 1, siehe LAND_FILM) auf z in halber Größe; ende = 0 … 1 zurück zum Foto. Liefert, wie weit die oberste Lage schwingt.
function landKarte(z, l, w, li, n, u, uhr, ende) {
  const B = W / 2, h = H / 2, x = n.x / 2, y = n.y / 2, frei = w.auftritt === 'falten', so = landSonne(li.auf + (li.stunde - li.auf) * stufe(.3, .8, u), li), max = Math.hypot(B, h);
  const sch = Math.sin(uhr * Math.PI / 3) * .9, hub = Math.cos(uhr * Math.PI * .222) * .6;
  z.drawImage(l.seite, 0, 0, B, h);
  if (!frei && u < .6) { z.save(); z.beginPath(); z.arc(x, y, stufe(.05, .34, u) * max, 0, 7); z.clip(); z.globalAlpha = .95; z.fillStyle = 'rgba(20,8,45,.42)'; z.fillRect(0, 0, B, h); z.drawImage(l.linien, 0, 0, B, h); z.restore(); }
  for (let i = 0; i < LAND_N; i++) {
    const a = frei ? 1 : kl((u - .17 - i * .011) / .2); if (a <= 0) continue;
    const f = feder(a), hoch = i * f * (1 - ende), k = 1 + hoch * .0045 + .012;
    z.save(); if (a < 1) { z.beginPath(); z.arc(x, y, stufe(0, 1, a) * max + 2, 0, 7); z.clip(); }
    z.translate(x, y); z.scale(k, k); z.translate(-x + sch * hoch * 1.5, -y + (hub - 1) * hoch * 1.1);
    if (i) { const s = so.lang * 9 * f * (1 - ende); z.globalAlpha = 1 - ende; z.drawImage(l.schatten[i], so.dx * s + 2, so.dy * s + 3, B, h); z.globalAlpha = 1; }
    z.drawImage(l.lagen[i], 0, 0, B, h); z.restore();
  }
  if ((frei || u > .3) && so.hoch < .3) {                       // tiefe Sonne: warm von vorn, violett im Schatten
    const m = (frei ? 1 : stufe(.3, .5, u)) * (1 - ende), g = z.createLinearGradient(B / 2 - so.dx * 400, h / 2 - so.dy * 500, B / 2 + so.dx * 400, h / 2 + so.dy * 500), d = kl((.3 - so.hoch) / .35);
    g.addColorStop(0, `rgba(255,150,60,${.34 * m * (1 - stufe(.55, 1, d))})`); g.addColorStop(1, `rgba(38,16,92,${(.3 + .3 * stufe(.6, 1, d)) * m * d})`); z.fillStyle = g; z.fillRect(0, 0, B, h);
  }
  return { so, ox: sch * LAND_N * 2.4, oy: (hub - 1) * LAND_N * 1.8 };
}
// Landkarte klappt auf: sechs Bahnen, danach noch eine Querfalte; auf dem Hintergrund des Stils
function landFalten(p, c, u) {
  const n = 6, o = kl(feder(kl((u - .02) / .36))), w = Math.PI / 2 * .97 * (1 - o), si = Math.sin(w), b = W / n, br = b * Math.cos(w), x0 = (W - br * n) / 2, k = .8 + .2 * o;
  bgGradient(p);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.rotate((1 - o) * -.12); ctx.translate(-W / 2, -H / 2);
  for (let i = 0; i < n; i++) {
    const v = i % 2 ? -1 : 1; ctx.save(); ctx.transform(Math.cos(w), si * .34 * v, 0, 1, x0 + i * br, v > 0 ? 0 : si * .34 * b);
    ctx.drawImage(c, i * c.width / n, 0, c.width / n, c.height, 0, 0, b + 1.6, H);
    ctx.fillStyle = v > 0 ? `rgba(20,8,45,${.5 * si + .05 * (1 - o)})` : `rgba(255,255,255,${.22 * si + .05 * (1 - o)})`; ctx.fillRect(0, 0, b + 1.6, H);
    ctx.fillStyle = `rgba(255,255,255,${.22 * (1 - stufe(.38, .52, u))})`; ctx.fillRect(0, 0, 3, H); ctx.restore();
  }
  const q = ctx.createLinearGradient(0, H / 2 - 28, 0, H / 2 + 28); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.48, 'rgba(255,255,255,.22)'); q.addColorStop(.52, 'rgba(20,8,45,.25)'); q.addColorStop(1, 'rgba(20,8,45,0)');
  ctx.globalAlpha = 1 - stufe(.38, .52, u); ctx.fillStyle = q; ctx.fillRect(x0, H / 2 - 28, br * n, 56); ctx.restore();
}
function landStift(x, y, e, so, farbe, dreh) {
  ctx.save(); ctx.translate(x, y); const l = so.lang * 92;
  ctx.strokeStyle = 'rgba(18,7,38,.42)'; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(so.dx * l, so.dy * l * .8 + 12); ctx.stroke();
  ctx.rotate(dreh * Math.PI / 180); ctx.translate(0, -(1 - e) * 660); ctx.scale(2, 2 * (1 + (e > 1 ? (e - 1) * .4 : 0)));
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-8, -26, -31, -38, -31, -66); ctx.arc(0, -66, 31, Math.PI, 0); ctx.bezierCurveTo(31, -38, 8, -26, 0, 0); ctx.fillStyle = farbe; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -66, 12, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(-10, -78, 16, 3.5, 4.6); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke(); ctx.restore();
}
// Siegel: Das Muster entsteht aus Titel, Ort und Fußzeile, gleiche Angaben ergeben immer dasselbe
function landSiegel(p, x, y, r, a, text) {
  let s = 2166136261; for (const c of text) { s ^= c.charCodeAt(0); s = Math.imul(s, 16777619); }
  const zu = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; for (let i = 0; i < 4; i++) zu();
  const n1 = 3 + (zu() * 7 | 0), n2 = 5 + (zu() * 9 | 0), a1 = .08 + zu() * .2, a2 = .04 + zu() * .1, dr = zu() * 2 - 1, { papier, ink } = papierFarben(p), akz = kontrast(papier, p.acc) < 2 ? mischen(p.acc, '#000000', .4) : p.acc;
  ctx.save(); ctx.translate(x, y); ctx.rotate(-.2); ctx.globalAlpha = a; ctx.fillStyle = papier; ctx.beginPath(); ctx.arc(0, 0, r * 1.12, 0, 7); ctx.fill(); ctx.lineWidth = 3;
  for (let k = 1; k <= 7; k++) { ctx.beginPath(); for (let i = 0; i <= 120; i++) { const w = i / 60 * Math.PI, q = r * k / 7 * (1 - (a1 * Math.cos(w * n1 + dr * k) + a2 * Math.cos(w * n2)) * (1 - k / 9)) * .97; ctx.lineTo(Math.cos(w) * q, Math.sin(w) * q); } ctx.strokeStyle = k % 3 ? ink : akz; ctx.stroke(); }
  ctx.restore();
}
function fotoland(p) {
  const img = photo(0), w = landWerte(state.land), fuss = state.footer; tplInk = '#ffffff';
  state.footer = w.ort && !fuss.toLowerCase().includes(w.ort.toLowerCase()) ? [w.ort, fuss.trim()].filter(Boolean).join('  ·  ') : fuss;
  try {
    const t = fotoText();
    if (dry) { t.schreiben(); return; }
    if (!img) { t.leer(p); t.verlauf('0,0,0'); t.schreiben(); footerLine(p, '#ffffff'); return; }
    feldMerken(img, 0, 0, W, H);
    const film = anim && anim.land ? anim.land : null, sek = film ? Math.max(0, film.t) : 0, u = film ? Math.min(1, sek / LAND_FILM) : 1, ende = film && film.bis != null ? stufe(film.bis - LAND_ENDE, film.bis, sek) : 0;
    const n = landNadel(), l = landHolen(img, p, w), li = landLicht(w), frei = w.auftritt === 'falten', x = ctx, da = 1 - ende;
    landCv = landFuer(landCv, W / 2, H / 2);
    const k = landKarte(landCv.getContext('2d'), l, w, li, n, u, film ? sek : 0, ende), so = k.so, zu = frei && u < .52;
    const stelle = e => {                                       // echte Stelle mit Schatten und Rand
      const c = landLinse(l, n.x, n.y, n.b / 2), s = so.lang * 24, g = 1.04 * Math.max(.01, e);
      ctx.save(); ctx.globalAlpha = da; ctx.translate(n.x + k.ox, n.y + k.oy); ctx.scale(g, g); ctx.translate(-n.x, -n.y);
      ctx.globalAlpha = .5 * da; ctx.drawImage(c.dunkel, so.dx * s + 4, so.dy * s + 10, W, H); ctx.globalAlpha = da; ctx.drawImage(c.foto, 0, 0); ctx.drawImage(c.rand, 0, 0, W, H); ctx.restore();
    };
    if (zu) {                                                   // gefaltet liegt die echte Stelle schon auf dem Papier
      const c = landCv.getContext('2d'); c.save(); c.scale(.5, .5); ctx = c; try { stelle(1); } finally { ctx = x; c.restore(); }
      landFalten(p, landCv, u);
    } else {
      ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(landCv, 0, 0, W, H); ctx.restore();
      if (ende > 0 || (!frei && u < .4)) { ctx.save(); ctx.globalAlpha = ende > 0 ? ende : 1 - stufe(.02, .06, u); ctx.drawImage(l.seite, 0, 0); ctx.restore(); }   // Anfang und Ende: das Foto in voller Auflösung
      if (ende < 1 && (frei || u > .42)) stelle(frei ? 1 : feder((u - .42) / .12));
    }
    deco(p, 'photo');
    const stift = (u - .46) / .13; if (stift > 0 && ende < 1) { ctx.save(); ctx.globalAlpha = da; landStift(kl(n.x + k.ox + n.b * .31, 80, W - 80), n.y + k.oy + n.b * .43, feder(stift), so, kontrast(p.acc, '#ffffff') < 1.7 ? mischen(p.acc, '#000000', .35) : p.acc, n.r); ctx.restore(); }
    // Schrift: im fertigen Bild gleich auf die Seite (antippbar), im Film auf eine eigene Fläche und in Streifen, die nacheinander hereinfallen
    const dunkel = landRgb(mischen([p.bg1, p.bg2].sort((a, b) => helligkeit(a) - helligkeit(b))[0], '#000000', .72)).join(), etwas = !!(state.title.trim() || state.text.trim() || state.footer.trim() || markePlatz);
    const alles = () => {
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 6; const m = matrix(), g = Math.hypot(m[0], m[1]); ctx.shadowOffsetX = so.dx * so.lang * 14 * g; ctx.shadowOffsetY = (so.dy * so.lang * 8 + 6) * g; t.schreiben(); ctx.restore();
      footerLine(p, '#ffffff');
      if (w.legende && (state.title.trim() || state.text.trim())) {
        const y = t.oben - 26, gelb = '#ffcf33'; ctx.save(); ctx.fillStyle = gelb; ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(PAD + 18, y - 30); ctx.lineTo(PAD + 36, y); ctx.fill(); font(600, 32); ctx.fillText('bester Moment', PAD + 50, y);
        const b = 180, r = W - PAD; ctx.fillRect(r - b, y - 16, b, 10); ctx.fillStyle = '#ffffff'; ctx.fillRect(r - b, y - 16, b / 2, 10); ctx.textAlign = 'right'; ctx.fillText('1 schöner Tag', r - b - 20, y); ctx.restore();
      }
    };
    const a = stufe(.54, .66, u) * da;
    if (etwas && a > 0) { ctx.save(); ctx.globalAlpha = a; t.verlauf(dunkel, w.legende ? 70 : 0); ctx.restore(); }
    if (!film) alles();
    else {
      landText = landFuer(landText, W, H); const z = landText.getContext('2d'); z.textBaseline = 'alphabetic'; ctx = z; try { alles(); } finally { ctx = x; }
      const oben = Math.max(0, Math.floor(t.oben - 90)), hoch = H - oben, s = 24;
      if (u >= LAND_FERTIG) { ctx.save(); ctx.globalAlpha = da; ctx.drawImage(landText, 0, 0); ctx.restore(); }
      else for (let i = 0; i * s < W; i++) { const b = kl((u - .56 - i * .0028) / .09); if (b > 0) { ctx.save(); ctx.globalAlpha = kl(b * 3) * da; ctx.drawImage(landText, i * s, oben, s, hoch, i * s, oben - (1 - feder(b)) * 180, s, hoch); ctx.restore(); } }
    }
    if (w.siegel && u > .7 && ende < 1) { const b = (u - .7) / .06; landSiegel(p, W - 164, SAFE_TOP + 118, 84 * (2 - feder(b)), kl(b * 2) * da, state.title + '|' + state.footer); }
  } finally { state.footer = fuss; }
}
// ---- Fotostapel (ab 2.11.0, Imagiclique Karte #232): Fotos fliegen auf einen Stapel, dann kommt eins nach dem anderen groß heraus ----
// Einstellungen (state.stapel, geprüft mit stapelWerte): tisch ('holz' | 'papier' | 'stil'), wurf ('ruhig' | 'schwung').
// Standbilder: ohne anim.stapel der Stapel mit Titelzettel, mit anim.stapel = { gross: i } das Großbild von Foto i mit state.text.
// Film: anim.stapel = { t, dauer, max, text(i), drauf(zf, i), stand }: Bild zur Sekunde t, allein aus t gerechnet (fester Zufall), also in
// Vorschau und Video gleich, auch beim Springen. Ablauf aus stapelAblauf({ n, dauer, max, werte }) oder fertig als ablauf mitgeben.
// drauf(zf, i) zeichnet, was auf Foto i klebt (Sticker, Masken), in den Punkten des Großbilds; zf ist so gedreht und verkleinert, dass es
// in jeder Lage an derselben Stelle des Fotos bleibt. stand: beliebiger Wert, ändert er sich, werden gemerkte Fotos und Sticker neu gezeichnet.
const STAPEL = { tisch: 'holz', wurf: 'schwung', start: .9, ruhe: .5, auf: .65, zu: .6, folgt: .3, schluss: 3, max: 60 };
const STAPEL_TISCH = { holz: { name: 'Holz' }, papier: { name: 'Papier' }, stil: { name: 'Farbe des Stils' } };
const STAPEL_WURF = { ruhig: { name: 'Ruhig', flug: .95, takt: .6, dreh: .7 }, schwung: { name: 'Schwungvoll', flug: .6, takt: .4, dreh: 2.6 } };
const STAPEL_PLATZ = [[170, 360], [905, 1560], [900, 390], [180, 1540], [150, 960], [930, 970], [540, 300], [545, 1650]];
function stapelWerte(o) {
  o = o && typeof o === 'object' ? o : {};
  const hat = (l, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(l, k);
  return { tisch: hat(STAPEL_TISCH, o.tisch) ? o.tisch : STAPEL.tisch, wurf: hat(STAPEL_WURF, o.wurf) ? o.wurf : STAPEL.wurf };
}
// Ablauf: n Fotos, dauer = Sekunden je Foto im Großbild, max = längstes Video (fehlt = ohne Grenze). Liefert { n, dauer (alles), je, steht,
// ab: [Sekunde, in der Foto j abhebt], phasen: [{ art: 'wurf' | 'liegt' | 'raus' | 'voll' | 'rein' | 'schluss', j, von, bis }],
// teile: [{ von, bis, foto, n }] }. Das nächste Foto hebt schon ab, während das vorige landet (rein und raus überlappen sich). Geschnitten
// wird nur, wenn alle Fotos liegen: Der nächste Teil beginnt mit dem Rest des Stapels.
function stapelAblauf(o) {
  o = o || {};
  const w = STAPEL_WURF[stapelWerte(o.werte).wurf], n = Math.max(0, Math.min(STAPEL.max, o.n | 0)), je = kl(+o.dauer || 3, .5, 60), max = +o.max > 0 ? +o.max : Infinity;
  const takt = Math.min(w.takt, 4 / Math.max(1, n)), steht = STAPEL.start + Math.max(0, n - 1) * takt + w.flug, land = STAPEL.auf + je + STAPEL.zu;
  const ab = [], teile = [], phasen = [{ art: 'wurf', von: 0, bis: steht }, { art: 'liegt', von: steht, bis: steht + STAPEL.ruhe }];
  let t = steht + STAPEL.ruhe, von = 0, foto = 0;
  for (let j = 0; j < n; j++) {
    if (j > foto && t + land + (j === n - 1 ? STAPEL.schluss - STAPEL.folgt : STAPEL.ruhe) - von > max + 1e-9) {
      const schnitt = ab[j - 1] + land + STAPEL.ruhe;
      teile.push({ von, bis: schnitt, foto, n: j - foto }); von = schnitt; foto = j; t = schnitt + STAPEL.ruhe;
    }
    ab.push(t);
    phasen.push({ art: 'raus', j, von: t, bis: t + STAPEL.auf }, { art: 'voll', j, von: t + STAPEL.auf, bis: t + STAPEL.auf + je }, { art: 'rein', j, von: t + STAPEL.auf + je, bis: t + land });
    t += land - STAPEL.folgt;
  }
  const dauer = t + STAPEL.schluss;
  phasen.push({ art: 'schluss', von: n ? t + STAPEL.folgt : t, bis: dauer }); teile.push({ von, bis: dauer, foto, n: n - foto });
  return { n, dauer, je, takt, flug: w.flug, steht, land, ab, phasen, teile };
}
// Zeit neben den Großbildern: ganze Länge = stapelExtra(n, werte) + n × dauer, solange nicht geteilt wird
const stapelExtra = (n, werte) => { const a = stapelAblauf({ n, dauer: 1, werte }); return a.dauer - a.n; };
const stapelZufall = (i, k) => seeded(i * 7919 + k * 104729 + 17)();
const stapelWeich = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, stapelAus = x => 1 - Math.pow(1 - x, 3.4), misch = (a, b, k) => a + (b - a) * k;
// Tisch über die ganze Fläche; liefert die Schriftfarbe darauf
function stapelTisch(p, art) {
  if (!dry) {
    if (art === 'holz') for (let b = 0; b < 5; b++) {
      const x = b * 216, R = seeded(31 + b); ctx.fillStyle = ['#8a5a36', '#7d4f2e', '#94623c', '#805231', '#8d5c38'][b]; ctx.fillRect(x, 0, 216, H);
      ctx.save(); ctx.beginPath(); ctx.rect(x, 0, 216, H); ctx.clip();
      for (let i = 0; i < 34; i++) { const y0 = x + R() * 216, a = 8 + R() * 16; ctx.strokeStyle = R() > .5 ? 'rgba(52,26,10,.20)' : 'rgba(255,214,165,.10)'; ctx.lineWidth = 1 + R() * 4;
        ctx.beginPath(); for (let y = 0; y <= H + 60; y += 60) ctx.lineTo(y0 + Math.sin(y / 310 + i * .35 + b) * a, y); ctx.stroke(); }
      ctx.restore(); ctx.fillStyle = 'rgba(30,13,4,.6)'; ctx.fillRect(x - 2, 0, 5, H); ctx.fillStyle = 'rgba(255,220,180,.14)'; ctx.fillRect(x + 3, 0, 3, H);
    } else {
      if (art === 'papier') { ctx.fillStyle = '#e9e1d2'; ctx.fillRect(0, 0, W, H); } else stilGrund(p);
      const R = seeded(37); for (let i = 0; i < 5000; i++) { ctx.fillStyle = R() > .5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.05)'; ctx.fillRect(R() * W, R() * H, 2 + R() * 7, 2); }
    }
    const l = ctx.createRadialGradient(380, H * .32, 200, 540, H / 2, H * .65); l.addColorStop(0, 'rgba(255,240,215,.20)'); l.addColorStop(.5, 'rgba(255,240,215,0)'); l.addColorStop(.5, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,0,0,.42)');
    ctx.fillStyle = l; ctx.fillRect(0, 0, W, H);
  }
  return stapelInk(p, art);
}
const stapelInk = (p, art) => art === 'holz' ? '#ffffff' : art === 'papier' ? lesbar('#e9e1d2') : p.fg;
// Maße eines Fotos: Abzug (w, h bei s = 1), Platz im Stapel (st) und auf dem Tisch danach (ab)
const stapelSeiten = img => img ? (img.naturalWidth || img.videoWidth || img.width) / (img.naturalHeight || img.videoHeight || img.height) || 1 : 4 / 3;
function stapelLage(i, n) {
  const hy = H / 1920, a = kl(stapelSeiten(photo(i)), .5, 2), f = Math.min(1, hy * 1.15), w = Math.sqrt(290000 * a) * f, z = k => stapelZufall(i, k) - .5;
  const wenig = n === 1 ? [[540, state.title.trim() ? 1400 : 960]] : n === 2 ? [[310, 560], [770, 1400]] : null, q = (wenig || STAPEL_PLATZ)[i % 8], j = i > 7 ? 120 : 40;
  // Titelzettel oben, Fußzeile und Wasserzeichen unten bleiben frei: Die Fotos rücken so weit wie nötig
  const halb = (s, r) => (w * s + 48 * s) / 2 * Math.abs(Math.sin(r)) + (w / a + 48) * s / 2 * Math.cos(r), oben = state.title.trim() ? SAFE_TOP + 115 * hy + .172 * H : 0, unten = markePlatz || state.footer.trim() ? markeOben() - 10 : H;
  const rahmen = (y, s, r, o) => Math.max(o + halb(s, r), Math.min(y, unten - halb(s, r)));
  const e = { w, h: w / a, st: { x: 540 + z(1) * 70, y: (1060 + z(2) * 70) * hy, r: z(3) * .34, s: 1 }, ab: { x: q[0] + z(4) * j, y: (q[1] + z(5) * j) * hy, r: z(6) * (wenig ? .25 : .7), s: wenig ? .85 : .58 } };
  e.st.y = rahmen(e.st.y, 1, e.st.r, oben); e.ab.y = rahmen(e.ab.y, e.ab.s, e.ab.r, 0); return e;
}
// Schrift im Großbild: so groß wie möglich, bei viel Text kleiner und mehr Zeilen; was dann noch fehlt, steht in spill
function stapelSchrift(text, hoch) {
  if (!text.trim()) return null;
  const merk = state.text, b = W - 2 * PAD; let e = null;
  try {
    state.text = text;   // textFaktor() liest den Text der Gruppe
    for (const [size, gewicht, zeilen] of [[62, 800, 2], [52, 600, 4], [44, 600, 99]]) {
      const k = textFaktor(gewicht, size, b), g = mal(size, k), lh = g * 1.23, max = Math.max(1, Math.min(zeilen, Math.floor((hoch - g * .8) / lh) + 1));
      font(gewicht, g, 'text'); const lay = bodyLayout(text, b, max);
      e = { gewicht, g, lh, max, b, hoch: g * .8 + (lay.lines.length - 1) * lh }; if (!lay.spill) break;
    }
  } finally { state.text = merk; }
  return e;
}
// Großbild: Hochfotos füllen das Bild, Quer- und Panoramafotos liegen mit weißem Rand auf dem dunklen Tisch, der Text darunter
function stapelGross(i, text) {
  const a = stapelSeiten(photo(i)), unten = H - SAFE_BOTTOM - (markePlatz || state.footer.trim() ? 84 : 20), s = stapelSchrift(text, .3 * H + mehrHoch());
  if (a < 1) return { x: W / 2, y: H / 2, w: W, h: H, rand: 0, s, ty: s ? unten - s.hoch + s.g * .8 : 0 };
  const v = Math.min(a, 3.5), rand = 20, platz = unten - (s ? s.hoch + 60 : 0) - 2 * rand - Math.max(20, SAFE_TOP - 30), h = Math.max(120, Math.min(1010 / v, platz));
  const y = Math.max(h / 2 + rand, Math.min((s ? 850 : 930) * H / 1920, unten - (s ? s.hoch + 60 : 0) - rand - h / 2));
  return { x: W / 2, y, w: h * v, h, rand, s, ty: s ? y + h / 2 + rand + 60 + s.g * .8 : 0 };
}
function stapelText(g, text, a) {
  if (!g.s || a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  if (!g.rand && !dry) { const o = Math.max(0, g.ty - g.s.g - 260), l = ctx.createLinearGradient(0, o, 0, H); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(kl((g.ty - g.s.g - o) / (H - o)), 'rgba(0,0,0,.5)'); l.addColorStop(1, 'rgba(0,0,0,.75)'); ctx.fillStyle = l; ctx.fillRect(0, o, W, H - o); }
  font(g.s.gewicht, g.s.g, 'text'); ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 14;
  bodyBlock(text, PAD, g.ty, g.s.b, g.s.lh, g.s.max, 'center', true); ctx.restore();
}
// Ausschnitt des Fotos in einem Feld b × h, wie cover() und contain() ihn zeichnen: { s (Maßstab), x, y (Punkt des Fotos oben links) }
function stapelAusschnitt(img, b, h) {
  const a = lage && lage.ausschnitt(img), ganz = state.fit === 'contain', s = ganz ? Math.min(b / img.width, h / img.height) : Math.max(b / img.width, h / img.height) * (a && a.zoom > 1 ? a.zoom : 1);
  const f = (k, n) => ganz ? .5 : (a && a[k] != null ? a[k] : n) / 100;
  return { s, x: (img.width - b / s) * f('fx', state.fx), y: (img.height - h / s) * f('fy', state.fy) };
}
// Abzug mit Schatten; l = { x, y, w, h, r, rand }, hoch = Höhe über dem Tisch (0 … 1). drauf und g (Großbild): was auf dem Foto klebt;
// neben = Deckkraft dessen, was im Großbild neben dem Foto liegt
function stapelKarte(i, l, hoch, g, drauf, neben = 0) {
  if (dry) return;
  const { w, h, rand } = l, img = photo(i), v = 10 + hoch * 70;
  ctx.save(); ctx.translate(l.x, l.y);
  ctx.save(); const m = matrix(); ctx.translate(v * .5, v); ctx.rotate(l.r); ctx.shadowColor = `rgba(15,6,0,${.5 - hoch * .2})`; ctx.shadowBlur = (12 + hoch * 50) * Math.hypot(m[0], m[1]);
  ctx.fillStyle = 'rgba(20,8,0,.35)'; ctx.fillRect(-w / 2 - rand + 4, -h / 2 - rand + 4, w + 2 * rand - 8, h + 2 * rand - 8); ctx.restore();
  ctx.rotate(l.r); ctx.imageSmoothingQuality = 'high';
  if (rand > .5) { ctx.fillStyle = '#fbfaf6'; ctx.fillRect(-w / 2 - rand, -h / 2 - rand, w + 2 * rand, h + 2 * rand); }
  const merk = anim; anim = null;
  try { if (img) place(img, -w / 2, -h / 2, w, h); else placeholder(-w / 2, -h / 2, w, h, 0, { fg: '#33230a' }); } finally { anim = merk; }
  if (img && drauf && g) {
    const jetzt = stapelAusschnitt(img, w, h), gr = stapelAusschnitt(img, g.w, g.h), k = jetzt.s / gr.s;
    const auf = z => { z.translate(-w / 2 + (gr.x - jetzt.x) * jetzt.s - (g.x - g.w / 2) * k, -h / 2 + (gr.y - jetzt.y) * jetzt.s - (g.y - g.h / 2) * k); z.scale(k, k); drauf(z, i); };
    if (neben < 1) { ctx.save(); ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip(); auf(ctx); ctx.restore(); }
    if (neben >= 1) { ctx.save(); auf(ctx); ctx.restore(); }
    else if (neben > 0) {
      stapelMerk.neben = landFuer(stapelMerk.neben, W, H); const z = stapelMerk.neben.getContext('2d');
      z.save(); z.translate(l.x, l.y); z.rotate(l.r); z.save(); auf(z); z.restore(); z.globalCompositeOperation = 'destination-out'; z.fillStyle = '#000'; z.fillRect(-w / 2, -h / 2, w, h); z.restore();
      ctx.save(); ctx.rotate(-l.r); ctx.translate(-l.x, -l.y); ctx.globalAlpha = neben; ctx.drawImage(stapelMerk.neben, 0, 0); ctx.restore();
    }
  }
  ctx.restore();
}
const stapelAbzug = (q, p) => ({ x: p.x, y: p.y, w: q.w * p.s, h: q.h * p.s, r: p.r, rand: 24 * p.s });
// Zettel mit dem Titel; mit = Mitte (x, y), fehlt = oben auf dem Tisch
function stapelZettel(p, x, y, r) {
  if (!state.title.trim()) return;
  const keepF = state.font; if (!state.font || state.font === 'sans') state.font = 'hand';
  ctx.save();
  try {
    const b = 690, hmax = .172 * H, worte = state.title.split(/\s+/), wunsch = titelWunsch();
    const grenze = g => Math.max(1, Math.min(g > 90 ? 2 : 4, Math.floor((hmax - g * .7) / (g * 1.2))));
    const passend = g => { for (; g > 38; g--) { font(700, g, 'head'); if (g * 1.9 <= hmax && worte.every(q => ctx.measureText(q).width <= b) && wrap(state.title, b).length <= grenze(g)) break; } return g; };
    let g = 118; font(700, g, 'head'); const eine = b / ctx.measureText(state.title.trim()).width;
    if (eine < 1 && eine >= .7) g = Math.floor(g * eine) - 1;      // lieber etwas kleiner auf einer Zeile
    g = passend(g); g = wunsch < 1 ? g * wunsch : wunsch > 1 ? Math.max(g, passend(Math.round(118 * wunsch))) : g;   // größer nur, soweit der Zettel reicht
    font(700, g, 'head'); const z = grenze(g);
    const zeilen = titelMerken(klammer(state.title, b, z, true)), lh = g * 1.2, hoch = zeilen.length * lh + g * .7, farbe = mischen(p.acc, '#ffffff', .25);
    ctx.translate(x, y == null ? SAFE_TOP + 95 * H / 1920 + hoch / 2 : y); ctx.rotate(r);
    if (!dry) { const m = matrix(); ctx.save(); ctx.shadowColor = 'rgba(15,6,0,.45)'; ctx.shadowBlur = 14 * Math.hypot(m[0], m[1]); ctx.shadowOffsetY = 8 * Math.hypot(m[0], m[1]); ctx.fillStyle = farbe; ctx.fillRect(-385, -hoch / 2, 770, hoch); ctx.restore(); }
    ctx.fillStyle = lesbar(farbe); ctx.textAlign = 'center';
    zeilen.forEach((s, i) => ctx.fillText(s, 0, -hoch / 2 + g * .35 + g * .8 + i * lh, b));
  } finally { ctx.restore(); state.font = keepF; }
}
// Gemerkt fürs Tempo (nur im Film): tisch = Tisch mit den Fotos, die schon abgelegt sind; stapel = die Fotos, die noch liegen;
// gruppen = je acht Fotos des Stapels fertig übereinander, sonst müsste bei jedem Abheben der ganze Rest neu gezeichnet werden
const stapelMerk = { schluessel: '', fotos: [], tisch: null, stapel: null, neben: null, gruppen: [], b: -1, von: -1, bis: -1 };
function stapelLeeren() { Object.assign(stapelMerk, { schluessel: '', fotos: [], tisch: null, stapel: null, neben: null, gruppen: [], b: -1, von: -1, bis: -1 }); }
function stapelFilm(p, w, o) {
  const plan = o.ablauf || stapelAblauf({ n: slots(STAPEL.max), dauer: o.dauer, max: o.max, werte: w }), n = plan.n, t = kl(+o.t || 0, 0, plan.dauer), M = stapelMerk;
  const text = i => String((o.text && o.text(i)) || ''), art = STAPEL_WURF[w.wurf], q = Array.from({ length: n }, (_, i) => stapelLage(i, n)), gr = [], g = i => gr[i] || (gr[i] = stapelGross(i, text(i)));
  const phase = i => t - plan.ab[i], b = plan.ab.filter(x => t - x >= plan.land).length, von = plan.ab.filter(x => t >= x).length;   // b abgelegt, von abgehoben
  let bis = n; for (let i = n - 1; i >= 0 && t >= STAPEL.start + (n - 1 - i) * plan.takt + plan.flug; i--) bis = i;                    // ab Foto bis liegt der Stapel
  const auf = (feld, leeren, fn) => { const merk = ctx; if (leeren || !M[feld]) M[feld] = landFuer(M[feld], W, H); ctx = M[feld].getContext('2d'); ctx.textBaseline = 'alphabetic'; try { fn(); } finally { ctx = merk; } };
  const liegt = i => stapelKarte(i, stapelAbzug(q[i], q[i].st), 0, g(i), o.drauf);
  const gruppe = (k, ab) => {                                       // Achtergruppe k, gezeichnet bis hinauf zu Foto ab
    let G = M.gruppen[k]; const bisher = Math.min(n, k * 8 + 8);
    if (!G) { const l = q.slice(k * 8, bisher), m = e => Math.hypot(e.w + 48, e.h + 48) / 2 + 40, x = Math.floor(Math.min(...l.map(e => e.st.x - m(e)))), y = Math.floor(Math.min(...l.map(e => e.st.y - m(e))));
      G = M.gruppen[k] = { x, y, ab: bisher, c: landFlaeche(Math.max(...l.map(e => e.st.x + m(e))) - x, Math.max(...l.map(e => e.st.y + m(e))) - y) }; }
    const merk = ctx; ctx = G.c.getContext('2d'); ctx.save(); ctx.translate(-G.x, -G.y); try { for (; G.ab > ab; G.ab--) liegt(G.ab - 1); } finally { ctx.restore(); ctx = merk; }
    return G;
  };
  if (!dry) {
    const fotos = q.map((_, i) => photo(i)), im = p.style && styleImg(p.style, 'back');
    const schluessel = JSON.stringify([w, p.bg1, p.bg2, p.acc, p.style && p.style.id, !!im, W, H, SAFE_TOP, SAFE_BOTTOM, state.fit, state.fx, state.fy, !!state.title.trim(), !!o.drauf, o.stand == null ? '' : String(o.stand), fotos.map(f => f && [f.width, f.height, lage && lage.ausschnitt(f)]), o.drauf ? q.map((_, i) => { const e = g(i); return [e.y, e.w]; }) : 0]);
    if (schluessel !== M.schluessel || fotos.length !== M.fotos.length || fotos.some((f, i) => f !== M.fotos[i])) Object.assign(M, { schluessel, fotos, gruppen: [], b: -1, von: -1, bis: -1 });
    if (M.b !== b) { const neu = M.b < 0 || b < M.b; auf('tisch', neu, () => { if (neu) stapelTisch(p, w.tisch); for (let i = neu ? 0 : M.b; i < b; i++) stapelKarte(i, stapelAbzug(q[i], q[i].ab), 0, g(i), o.drauf); }); M.b = b; }
    if (M.von !== von || M.bis !== bis) { const neu = M.von !== von || bis > M.bis; auf('stapel', neu, () => { const ende = Math.max(von, bis);
      if (!neu) for (let i = M.bis - 1; i >= ende; i--) { liegt(i); gruppe(i >> 3, i); }
      else for (let k = (n - 1) >> 3; k >= 0 && (k + 1) * 8 > ende; k--) {
        if (k * 8 >= ende) { const G = gruppe(k, k * 8); ctx.drawImage(G.c, G.x, G.y); } else for (let i = Math.min(n, k * 8 + 8) - 1; i >= ende; i--) liegt(i);
      } }); for (let k = 0; (k + 1) * 8 <= von; k++) M.gruppen[k] = null; M.von = von; M.bis = bis; }
    ctx.drawImage(M.tisch, 0, 0, W, H);
  }
  const weg = n ? kl(phase(0) / .6) : 0, zurueck = n ? kl((phase(n - 1) - plan.land + STAPEL.zu) / .6) : 0;
  if (weg < 1) { const e = stapelWeich(weg); ctx.save(); ctx.translate(0, -e * (SAFE_TOP + .35 * H)); stapelZettel(p, W / 2, null, -.04); ctx.restore(); }
  if (!dry) ctx.drawImage(M.stapel, 0, 0, W, H);
  for (let i = bis - 1; i >= 0; i--) {                            // im Flug: von unten oder von der Seite, mit Drehung, wird kleiner
    const k = (t - STAPEL.start - (n - 1 - i) * plan.takt) / plan.flug; if (k <= 0 || phase(i) >= 0) continue;
    const e = stapelAus(k), r = stapelZufall(i, 7) * 1.6 + (i % 2 ? -.8 : Math.PI - .8), ho = Math.pow(1 - k, 1.6), z = q[i].st, hy = H / 1920;
    stapelKarte(i, stapelAbzug(q[i], { x: misch(540 + Math.cos(r) * 1150, z.x, e), y: misch((1300 + Math.abs(Math.sin(r)) * 900) * hy, z.y, e), r: z.r + (i % 2 ? 1 : -1) * art.dreh * (1 - e), s: 1 + ho * .55 }), ho, g(i), o.drauf);
  }
  if (zurueck > 0) { const e = stapelAus(zurueck); stapelZettel(p, W / 2, misch(1.12 * H, H / 2, e), misch(.7, -.05, e)); }
  const dran = []; let dunkel = 0;
  for (let i = b; i < von; i++) { const u = phase(i), k = u < STAPEL.auf ? stapelWeich(u / STAPEL.auf) : u < plan.land - STAPEL.zu ? 1 : 1 - stapelWeich(kl((u - plan.land + STAPEL.zu) / STAPEL.zu)); dunkel = Math.max(dunkel, k); dran.push([i, u, k]); }
  if (dunkel && !dry) { ctx.fillStyle = `rgba(12,6,2,${dunkel * .68})`; ctx.fillRect(0, 0, W, H); }
  for (const [i, u, k] of dran) {
    const v = stapelAbzug(q[i], u < STAPEL.auf ? q[i].st : q[i].ab), z = g(i), nah = 1 + .035 * kl((u - STAPEL.auf) / plan.je) * k, a = kl((k - .8) / .2);
    stapelKarte(i, { x: misch(v.x, z.x, k), y: misch(v.y, z.y, k), w: misch(v.w, z.w, k) * nah, h: misch(v.h, z.h, k) * nah, r: v.r * (1 - k), rand: misch(v.rand, z.rand, k) }, Math.sin(k * Math.PI) * .8 + k * .2, z, o.drauf, a);
    stapelText(z, text(i), a);
  }
  const ink = stapelInk(p, w.tisch); tplInk = dunkel > .5 ? '#ffffff' : ink;
  stapelFuss(p, ink, 1 - dunkel); stapelFuss(p, '#ffffff', dunkel);
}
function stapelFuss(p, farbe, a) {
  if (a <= 0 || dry || !state.footer.trim()) return;
  if (a >= 1) return footerLine(p, farbe);
  font(600, 34); ctx.fillStyle = farbe; ctx.globalAlpha = .85 * a; ctx.fillText(state.footer.trim(), PAD, H - SAFE_BOTTOM + 20); ctx.globalAlpha = 1;
}
function fotostapel(p) {
  const w = stapelWerte(state.stapel), o = anim && anim.stapel || null;
  if (o && o.t != null) {
    const merk = [lage, moreFollows]; moreFollows = false;       // der Film meldet keine Felder, sonst stünden Fotos im Flug zum Antippen da
    if (lage) lage = Object.assign({}, lage, { nummer: () => null });
    try { stapelFilm(p, w, o); } finally { [lage, moreFollows] = merk; }
    spill = ''; return;
  }
  const n = slots(STAPEL.max), ink = stapelTisch(p, w.tisch);
  if (o && o.gross != null) {
    const g = stapelGross(o.gross, state.text); titelRest = null; spill = '';
    if (!dry) { ctx.fillStyle = 'rgba(12,6,2,.68)'; ctx.fillRect(0, 0, W, H); }
    stapelKarte(o.gross, { ...g, r: 0 }, .2); stapelText(g, state.text, 1);
    tplInk = '#ffffff'; footerLine(p, '#ffffff'); return;
  }
  stapelZettel(p, W / 2, null, -.04);
  for (let i = n - 1; i >= 0; i--) { const q = stapelLage(i, n); stapelKarte(i, stapelAbzug(q, q.st), 0, o && o.drauf ? stapelGross(i, String((o.text && o.text(i)) || '')) : null, o && o.drauf); }
  tplInk = ink; spill = state.text.trim(); footerLine(p, ink);   // der Stapel zeigt keinen Text: er geht auf den Großbildern weiter
}
// ---- Eintauchen (ab 2.12.0, Imagiclique Karte #233): Die Kamera fliegt in einen kleinen Punkt im Foto, dort wartet das nächste ----
// Einstellungen (state.tauchen, geprüft mit tauchWerte): art ('tauchen' | 'schrumpfen': umgekehrt, das Foto wird zum Punkt im nächsten),
// form ('kreis' | 'weich' | 'rahmen'), tempo ('ruhig' | 'rasant'), rueck (true: am Ende schnell durch alle Fotos zurück zum ersten).
// Standbild: ohne anim.tauchen Foto 1 mit Titel und Text, mit anim.tauchen = { gross: i } Foto i mit state.text (Titel nur bei Foto 0).
// Film: anim.tauchen = { t, dauer, max, text(i), drauf(zf, i), punkt(i), gesichter(i), stand, ablauf }: Bild zur Sekunde t, allein aus t
// gerechnet. punkt(i) = { x, y } als Anteil des ganzen Fotos i (von Hand gewählt) oder nichts: dann sucht der Baustein die Stelle, deren
// Farbe dem anderen Foto am nächsten kommt. gesichter(i) = [{ x, y, b, h }] als Anteile des Fotos (wie Baustein personenerkennung): Dort
// landet der gesuchte Punkt nicht. drauf(zf, i) zeichnet Sticker und Masken in den Punkten des bildfüllenden Fotos.
const TAUCH = { art: 'tauchen', form: 'kreis', tempo: 'ruhig', rueck: true, dauer: 2, max: 60, tief: 9, klein: .014, nah: 1.05, spalten: 36 };
const TAUCH_ART = { tauchen: { name: 'Eintauchen' }, schrumpfen: { name: 'Schrumpfen' } };
const TAUCH_FORM = { kreis: { name: 'Kreis' }, weich: { name: 'Weicher Rand' }, rahmen: { name: 'Rahmen' } };
const TAUCH_TEMPO = { ruhig: { name: 'Ruhig', flug: 1.6 }, rasant: { name: 'Rasant', flug: 1 } };
function tauchWerte(o) {
  o = o && typeof o === 'object' ? o : {};
  const aus = (l, k) => typeof o[k] === 'string' && Object.prototype.hasOwnProperty.call(l, o[k]) ? o[k] : TAUCH[k];
  return { art: aus(TAUCH_ART, 'art'), form: aus(TAUCH_FORM, 'form'), tempo: aus(TAUCH_TEMPO, 'tempo'), rueck: typeof o.rueck === 'boolean' ? o.rueck : TAUCH.rueck };
}
// Ablauf: n Fotos, dauer = Sekunden je Foto, max = längstes Video (fehlt = ohne Grenze). Liefert { n, dauer (alles), je, flug, schritt, vorn
// (Ende ohne Rückflug), zur (Länge des Rückflugs), phasen: [{ art: 'voll' | 'flug' | 'rueck', j, von, bis }], teile: [{ von, bis, foto, n }] }.
// Geschnitten wird nur, wenn ein Foto ganz zu sehen war: Der nächste Teil beginnt mit dem Flug ins nächste Foto (foto).
function tauchAblauf(o) {
  o = o || {};
  const w = tauchWerte(o.werte), flug = TAUCH_TEMPO[w.tempo].flug, n = Math.max(0, Math.min(TAUCH.max, o.n | 0)), je = kl(+o.dauer || TAUCH.dauer, .5, 60), max = +o.max > 0 ? +o.max : Infinity;
  const schritt = je + flug, vorn = n ? n * je + (n - 1) * flug : 0, zur = w.rueck && n > 1 ? Math.min(6, .9 + (n - 1) * .3) : 0, dauer = vorn + zur, phasen = [], teile = [];
  let von = 0, foto = 0;
  for (let j = 0; j < n; j++) {
    const t = j * schritt;
    if (j > foto && t + je + (j === n - 1 ? zur : 0) - von > max + 1e-9) { teile.push({ von, bis: t - flug, foto, n: j - foto }); von = t - flug; foto = j; }
    phasen.push({ art: 'voll', j, von: t, bis: t + je }); if (j < n - 1) phasen.push({ art: 'flug', j, von: t + je, bis: t + schritt });
  }
  if (zur) phasen.push({ art: 'rueck', von: vorn, bis: dauer });
  teile.push({ von, bis: dauer, foto, n: n - foto });
  return { n, dauer, je, flug, schritt, vorn, zur, phasen, teile };
}
// Zeit neben den stehenden Fotos: ganze Länge = tauchExtra(n, werte) + n × dauer (auch wenn geteilt wird)
const tauchExtra = (n, werte) => { const a = tauchAblauf({ n, dauer: 1, werte }); return a.dauer - a.n; };
const tauchFlug = (a, b, k) => a * Math.pow(b / a, k);              // gleichmäßig wirkender Zoom von a nach b
const tauchFest = (p, a) => (p * TAUCH.tief - a) / (TAUCH.tief - 1);   // Fixpunkt: am Ende des Flugs liegt der Punkt genau in der Bildmitte
// Was zur Sekunde t zu sehen ist: { foto, z } oder im Flug { wirt, gast, k, z0, zb } (k = 0: wirt füllt das Bild, k = 1: gast)
function tauchSzene(plan, w, t) {
  const rein = w.art === 'tauchen', N = plan.n;
  if (t > plan.vorn && plan.zur) {
    const u = (N - 1) * (1 - stufe(0, 1, (t - plan.vorn) / plan.zur)), i = Math.min(N - 2, Math.floor(u)), k = u - i;
    return rein ? { wirt: i, gast: i + 1, k, z0: 1, zb: i === N - 2 ? misch(1, TAUCH.nah, kl((k - .6) / .4)) : 1 } : { wirt: i + 1, gast: i, k: 1 - k, z0: 1, zb: i ? 1 : misch(TAUCH.nah, 1, kl(k / .4)) };
  }
  const i = Math.max(0, Math.min(N - 1, Math.floor(Math.min(t, plan.vorn) / plan.schritt))), q = Math.min(t, plan.vorn) - i * plan.schritt;
  if (q <= plan.je || i >= N - 1) { const k = kl(q / plan.je); return { foto: i, z: rein ? tauchFlug(1, TAUCH.nah, k) : tauchFlug(TAUCH.nah, 1, k) }; }
  const k = kl((q - plan.je) / plan.flug);
  return rein ? { wirt: i, gast: i + 1, k: Math.pow(stufe(0, 1, k), 1.15), z0: TAUCH.nah, zb: 1 } : { wirt: i + 1, gast: i, k: Math.pow(stufe(0, 1, 1 - k), 1.15), z0: TAUCH.nah, zb: 1 };
}
// ---- Punkt suchen: kleines Farbraster je Foto, gemerkt je Bild und Ausschnitt ----
let tauchMerk = { raster: null, weich: null, text: null };
function tauchLeeren() { tauchMerk = { raster: null, weich: null, text: null }; }
const tauchLab = (r, g, b) => {
  const l = [r, g, b].map(v => (v /= 255) <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)), q = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const x = q((.4124 * l[0] + .3576 * l[1] + .1805 * l[2]) / .9505), y = q(.2126 * l[0] + .7152 * l[1] + .0722 * l[2]), z = q((.0193 * l[0] + .1192 * l[1] + .9505 * l[2]) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const tauchWeite = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const tauchKante = v => [kl(v.x, .12 * W, .88 * W), kl(v.y, .12 * H, .88 * H)];   // so weit innen, dass das Foto beim Flug immer das Bild füllt
function tauchRaster(img, stand) {
  if (!tauchMerk.raster) tauchMerk.raster = new WeakMap();
  const nr = JSON.stringify([img.width, img.height, W, H, state.fit, state.fx, state.fy, lage && lage.ausschnitt(img), stand == null ? '' : String(stand)]);
  let r = tauchMerk.raster.get(img); if (r && r.nr === nr) return r;
  const b = TAUCH.spalten, h = Math.max(8, Math.round(b * H / W)), c = landFlaeche(b, h), merk = [ctx, lage, anim]; r = { nr, b, h, d: null, auto: {} };
  try {
    ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingQuality = 'high'; ctx.scale(b / W, h / H); anim = null; if (lage) lage = Object.assign({}, lage, { nummer: () => null });
    place(img, 0, 0, W, H); const d = ctx.getImageData(0, 0, b, h).data, s = [0, 0, 0]; let n = 0; const ra = .45 * Math.min(b, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) if (Math.hypot(x + .5 - b / 2, y + .5 - h / 2) <= ra) { const o = (y * b + x) * 4; for (let k = 0; k < 3; k++) s[k] += d[o + k]; n++; }
    r.d = d; r.mittel = tauchLab(...s.map(v => v / n));                // so sieht das Foto als kleiner Punkt aus
  } catch (_) { r.d = null; } finally { [ctx, lage, anim] = merk; }      // fremde Bilder ohne Erlaubnis lassen sich nicht lesen: dann die Bildmitte
  tauchMerk.raster.set(img, r); return r;
}
// Stelle in Foto f (Punkte der Seite), deren Farbe dem Foto g am nächsten kommt; ruhige Flächen und die Mitte leicht bevorzugt, Gesichter
// (mit Rand) und bei „Ganzes Foto“ der unscharfe Rand nur, wenn gar nichts anderes bleibt
function tauchSuche(f, g, gesichter, stand) {
  if (!f || !g) return { x: W / 2, y: H / 2 };
  const R = tauchRaster(f, stand), G = tauchRaster(g, stand); if (!R.d || !G.d) return { x: W / 2, y: H / 2 };
  const a = stapelAusschnitt(f, W, H), voll = state.fit !== 'contain', bild = voll ? [0, 0, W, H] : [-a.x * a.s, -a.y * a.s, (f.width - a.x) * a.s, (f.height - a.y) * a.s];
  const sperre = (Array.isArray(gesichter) ? gesichter : []).filter(q => q && q.b > 0 && q.h > 0).map(q => { const x = (q.x * f.width - a.x) * a.s, y = (q.y * f.height - a.y) * a.s, b = q.b * f.width * a.s, h = q.h * f.height * a.s, r = .25 * Math.max(b, h) + 40; return [x - r, y - r, x + b + r, y + h + r]; });
  const nr = JSON.stringify([G.mittel, sperre]); if (R.auto.nr === nr) return R.auto.p;
  const tief = (k, x, y) => Math.min(x - k[0], k[2] - x, y - k[1], k[3] - y);   // > 0: so weit im Kasten
  const farbe = (x, y, r) => { const s = [0, 0, 0]; let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const o = ((y + j) * R.b + x + i) * 4; for (let k = 0; k < 3; k++) s[k] += R.d[o + k]; n++; } return tauchLab(...s.map(v => v / n)); };
  const ry = Math.max(2, Math.round(R.h * .14)), rx = Math.round(R.b * .14); let best = null;
  for (let y = ry; y < R.h - ry; y++) for (let x = rx; x < R.b - rx; x++) {
    const m = farbe(x, y, 1), de = tauchWeite(m, G.mittel), px = (x + .5) * W / R.b, py = (y + .5) * H / R.h; let un = 0;
    for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) un += tauchWeite(farbe(x + i, y + j, 0), m) / 4;
    let wert = de + un * .3 + Math.hypot((px - W / 2) / (W / 2), (py - H / 2) / (H / 2)) * 4;
    for (const k of sperre) { const q = tief(k, px, py); if (q > 0) wert += 2000 + q; }
    if (!voll) { const q = tief(bild, px, py); if (q < 40) wert += 1000 + 40 - q; }
    if (!best || wert < best.wert) best = { wert, de, x: px, y: py };
  }
  R.auto = { nr, p: best || { x: W / 2, y: H / 2 } }; return R.auto.p;
}
// Punkt in Foto i in Punkten der Seite: von Hand (Anteil des Fotos, wandert also mit dem Ausschnitt mit) oder gesucht
function tauchPunkt(i, plan, w, o) {
  const img = photo(i), nach = w.art === 'tauchen' ? i + 1 : i - 1, hand = o.punkt && o.punkt(i); let p = null;
  if (img && hand && isFinite(hand.x) && isFinite(hand.y)) { const a = stapelAusschnitt(img, W, H); p = { x: (hand.x * img.width - a.x) * a.s, y: (hand.y * img.height - a.y) * a.s, hand: true }; }
  else p = nach < 0 || nach >= plan.n ? { x: W / 2, y: H / 2 } : tauchSuche(img, photo(nach), o.gesichter && o.gesichter(i), o.stand);
  const [x, y] = tauchKante(p); return { x, y, hand: !!p.hand };
}
const tauchPlan = (w, o) => o.ablauf || tauchAblauf({ n: slots(TAUCH.max), dauer: o.dauer, max: o.max, werte: w });
// Lage der Fotos einer Szene auf der Seite: [{ i, m: [Maßstab, x, y] (Punkt u des bildfüllenden Fotos liegt bei x + Maßstab · u), s }]; das vordere zuletzt
function tauchLagen(sz, punkt) {
  const um = (i, z) => { const p = punkt(i), x = tauchFest(p.x, W / 2), y = tauchFest(p.y, H / 2); return [z, x - x * z, y - y * z]; };
  if (sz.foto != null) return [{ i: sz.foto, m: um(sz.foto, sz.z), s: 1 }];
  const v = um(sz.wirt, tauchFlug(sz.z0, TAUCH.tief, sz.k)), p = punkt(sz.wirt), s = tauchFlug(TAUCH.klein, 1, sz.k), g = um(sz.gast, sz.zb), x = v[1] + v[0] * p.x, y = v[2] + v[0] * p.y;
  return [{ i: sz.wirt, m: v, s: 1 }, { i: sz.gast, m: [s * g[0], x + s * (g[1] - W / 2), y + s * (g[2] - H / 2)], s, x, y }];
}
// Für die Bedienung, wie das Zeichnen in messen() bzw. umgebung() aufrufen; o = dieselben Angaben wie im Film.
// tauchPunkte(o): je Foto { x, y (Anteile des Fotos), seite: { x, y } (Anteile der Seite), hand } oder null, wenn dieses Foto keinen Punkt braucht
function tauchPunkte(o) {
  o = o || {}; const w = tauchWerte(state.tauchen), plan = tauchPlan(w, o);
  return Array.from({ length: plan.n }, (_, i) => {
    const img = photo(i); if (!img || i === (w.art === 'tauchen' ? plan.n - 1 : 0)) return null;
    const p = tauchPunkt(i, plan, w, o), a = stapelAusschnitt(img, W, H);
    return { x: (p.x / a.s + a.x) / img.width, y: (p.y / a.s + a.y) / img.height, seite: { x: p.x / W, y: p.y / H }, hand: p.hand };
  });
}
// tauchTippen(o, x, y): Tippen auf die Seite (x, y als Anteile) zur Sekunde o.t. Liefert { foto, x, y (zum Merken, für punkt(i)), t (Stelle kurz
// vor dem Flug, zum Vorführen) } oder { grund: 'rueckflug' | 'letztes' | 'erstes' }, wenn es dort keinen Punkt gibt
function tauchTippen(o, x, y) {
  o = o || {}; const w = tauchWerte(state.tauchen), plan = tauchPlan(w, o), t = kl(+o.t || 0, 0, plan.dauer), rein = w.art === 'tauchen';
  if (t > plan.vorn && plan.zur) return { grund: 'rueckflug' };
  const l = tauchLagen(tauchSzene(plan, w, t), i => tauchPunkt(i, plan, w, o)), v = l[1] && l[1].s >= .4 ? l[1] : l[0], img = photo(v.i);
  if (!img || v.i === (rein ? plan.n - 1 : 0)) return { grund: rein ? 'letztes' : 'erstes' };
  const [px, py] = tauchKante({ x: (x * W - v.m[1]) / v.m[0], y: (y * H - v.m[2]) / v.m[0] }), a = stapelAusschnitt(img, W, H);
  return { foto: v.i, x: (px / a.s + a.x) / img.width, y: (py / a.s + a.y) / img.height, t: (rein ? v.i : v.i - 1) * plan.schritt + Math.max(0, plan.je - .7) };
}
// eigene Fläche in der Auflösung des Ziels; fn zeichnet darauf in Punkten der Seite
function tauchFlaeche(feld, fn) {
  const m = matrix(), g = kl(Math.hypot(m[0], m[1]), .1, 2), c = tauchMerk[feld] = landFuer(tauchMerk[feld], W * g, H * g), merk = ctx;
  ctx = c.getContext('2d'); ctx.save(); ctx.scale(c.width / W, c.height / H); ctx.textBaseline = 'alphabetic'; ctx.imageSmoothingQuality = 'high'; ctx.globalAlpha = 1;
  try { fn(); } finally { ctx.restore(); ctx = merk; }
  return c;
}
function tauchFilm(p, w, o) {
  const plan = tauchPlan(w, o), t = kl(+o.t || 0, 0, plan.dauer), sz = tauchSzene(plan, w, t), text = i => String((o.text && o.text(i)) || ''), pkt = {};
  const lagen = tauchLagen(sz, i => pkt[i] || (pkt[i] = tauchPunkt(i, plan, w, o)));
  const foto = l => { const img = photo(l.i); ctx.save(); ctx.translate(l.m[1], l.m[2]); ctx.scale(l.m[0], l.m[0]); if (img) place(img, 0, 0, W, H); else { ctx.fillStyle = p.bg1; ctx.fillRect(0, 0, W, H); } if (o.drauf && img) o.drauf(ctx, l.i); ctx.restore(); };
  ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  foto(lagen[0]);
  if (lagen[1]) {                                                    // das andere Foto als Fenster, die Form öffnet sich beim Wachsen zum ganzen Bild
    const l = lagen[1], s = l.s, a = stufe(TAUCH.klein, TAUCH.klein + .07, s), auf = stufe(.35, 1, s), B = W / 2, h0 = H / 2;
    if (a > 0 && w.form === 'weich') {
      const x0 = Math.max(0, l.x - B * s), y0 = Math.max(0, l.y - h0 * s), x1 = Math.min(W, l.x + B * s), y1 = Math.min(H, l.y + h0 * s);
      if (x1 > x0 && y1 > y0) {
        const c = tauchFlaeche('weich', () => {
          ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip(); foto(l);
          if (auf < 1) { ctx.globalCompositeOperation = 'destination-in'; const v = .46 * (1 - auf) + .001;
            for (const [gx, gy] of [[B * s, 0], [0, h0 * s]]) { const m = ctx.createLinearGradient(l.x - gx, l.y - gy, l.x + gx, l.y + gy); for (let n = 0; n < 5; n++) { const q = `rgba(0,0,0,${stufe(0, 1, n / 4)})`; m.addColorStop(v * n / 4, q); m.addColorStop(1 - v * n / 4, q); } ctx.fillStyle = m; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); } }
        });
        ctx.save(); ctx.globalAlpha = a; ctx.drawImage(c, 0, 0, W, H); ctx.restore();
      }
    } else if (a > 0) {
      const rahmen = w.form === 'rahmen', k = Math.min(B, h0), b = rahmen ? B : misch(k, B, auf), h = rahmen ? h0 : misch(k, h0, auf), r = rahmen ? 0 : k * (1 - auf), rand = rahmen ? 70 : Math.min(26, 5 / s), sicht = kl((s - .07) / .13), m = matrix();
      ctx.save(); ctx.globalAlpha = a; ctx.translate(l.x, l.y); ctx.scale(s, s);
      if (s < .999 && sicht) {                                       // Rand und Schatten erst, wenn der Punkt schon größer ist
        ctx.save(); ctx.globalAlpha = a * sicht; ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = Math.min(90, 210 * s) * Math.hypot(m[0], m[1]); ctx.fillStyle = '#fffdf7';
        roundRect(-b - rand, -h - rand, 2 * (b + rand), 2 * (h + rand), r ? r + rand : 0); ctx.fill(); ctx.restore();
      }
      roundRect(-b, -h, 2 * b, 2 * h, r); ctx.clip(); ctx.scale(1 / s, 1 / s); ctx.translate(-l.x, -l.y); foto(l); ctx.restore();
    }
  }
  deco(p, 'photo');
  tauchGrund();
  let i = 0, a = 0;
  if (t > plan.vorn && plan.zur) a = kl((t - plan.dauer + .3) / .3);
  else if (sz.foto != null) { i = sz.foto; const q = Math.min(t, plan.vorn) - i * plan.schritt; a = Math.min(i ? kl(q / .3) : 1, i < plan.n - 1 || plan.zur ? kl((plan.je - q) / .3) : 1); }
  if (a > 0) tauchSchrift(i, text(i), a);
  const g = matrix(); ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 10 * Math.hypot(g[0], g[1]); footerLine(p, '#ffffff');   // lesbar, auch wenn der weiße Rahmen dahinter vorbeizieht
  ctx.restore();
}
// leichte Abdunklung unten, damit Fußzeile und Wasserzeichen immer lesbar sind, auch im Flug
function tauchGrund() {
  if (dry || !(state.footer.trim() || markePlatz)) return;
  const g = ctx.createLinearGradient(0, H * .72, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = g; ctx.fillRect(0, H * .72, W, H * .28);
}
// Titel (nur auf Foto 0) und Text wie bei Foto + Text, mit Deckkraft a; ohne beides kein dunkler Verlauf (2.12.1, sonst blitzt es beim Ein- und
// Ausblenden). Liefert, ob etwas zu schreiben war
function tauchSchrift(i, text, a) {
  const merk = [state.title, state.text]; if (i) state.title = ''; state.text = text;
  const alles = () => { const t = fotoText(); if (!dry) t.verlauf('0,0,0'); t.schreiben(); };
  try {
    if (!state.title.trim() && !mitText()) { spill = ''; return false; }
    if (a >= 1) { ctx.save(); try { alles(); } finally { ctx.restore(); } }
    else { const c = tauchFlaeche('text', alles); ctx.save(); ctx.globalAlpha = a; ctx.drawImage(c, 0, 0, W, H); ctx.restore(); }
    return true;
  } finally { [state.title, state.text] = merk; }
}
function eintauchen(p) {
  const w = tauchWerte(state.tauchen), o = anim && anim.tauchen || null; tplInk = '#ffffff';
  if (o && o.t != null) {
    const merk = [lage, moreFollows]; moreFollows = false;       // wie beim Fotostapel: Der Film meldet keine Felder
    if (lage) lage = Object.assign({}, lage, { nummer: () => null });
    try { if (!dry) tauchFilm(p, w, o); } finally { [lage, moreFollows] = merk; }
    spill = ''; titelRest = null; return;
  }
  const i = o && o.gross != null ? Math.max(0, o.gross | 0) : 0, img = photo(i);
  if (img) { place(img, 0, 0, W, H); deco(p, 'photo'); } else fotoText().leer(p);
  titelRest = null; if (!tauchSchrift(i, state.text, 1) && img) tauchGrund(); footerLine(p, '#ffffff');
}
// ---- Jahresfeuerwerk (ab 2.13.0, Imagiclique Karte #235): Jede Rakete bringt ein Foto, um Mitternacht wird aus allen die neue Jahreszahl ----
// Einstellungen (state.feuer, geprüft mit feuerWerte): groesse, formen (Kennungen aus FORMEN/ZEICHEN, mehrere möglich), folge ('reihe' |
// 'zufall') und wurf (Zahl, mischt den Zufall neu), farbe, monate, countdown, stadt, jahr (das neue Jahr; 0 = von selbst),
// anfang { oben, unten }, gruss { oben, unten } (null = vorbelegt, '' = leer).
// Standbild: ohne anim.feuer Foto 1 mit Titel und Text, mit anim.feuer = { gross: i, kopf, datum, form, drauf } Foto i mit state.text.
// Film: anim.feuer = { t, dauer, max, kopf(i), datum(i), text(i), form(i), drauf(zf, i), stand, ablauf }: Bild zur Sekunde t, allein aus t
// gerechnet. kopf(i): Überschrift, null = Monat aus datum(i); drauf(zf, i) zeichnet Sticker und Masken in den Punkten der Seite des
// Standbilds { gross: i }. Sie stecken auch in den kleinen Fotos der Ziffern, ein verdecktes Gesicht bleibt also überall verdeckt.
const FEUER = { groesse: 'normal', formen: ['feld'], folge: 'reihe', wurf: 1, farbe: 'foto', monate: true, countdown: true, stadt: 'fantasie', schrift: 'serif', dauer: 1.5, max: 60, lesen: 20, stuecke: 1600, start: 2.6, pause: .9, finale: 9 };
const FEUER_GROESSE = { klein: { name: 'Klein', form: 640 }, normal: { name: 'Normal', form: 880 }, gross: { name: 'Groß', form: 1040 } };
const FEUER_FARBE = { foto: { name: 'Aus den Fotos' }, gold: { name: 'Gold' }, bunt: { name: 'Bunt' } };
const FEUER_FOLGE = { reihe: { name: 'Der Reihe nach' }, zufall: { name: 'Zufällig' } };
const FEUER_MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const FEUER_GOLD = ['#ffe9a8', '#ffc94d', '#fff6dc'], FEUER_BUNT = [['#ff5d73', '#ffd1d8', '#ff9a3d'], ['#4fd8ff', '#d6f6ff', '#5a8bff'], ['#7dff9b', '#eaffc2', '#ffe45c'], ['#d48bff', '#ffd3fb', '#ff6fb5'], FEUER_GOLD];
// Skylines als Daten. teile: [Bauwerk, x (Mitte, 0 bis 1080), Maßstab], von hinten nach vorn. art: 'haeuser' = nur Häuserzeilen, 'land' = Hügel;
// hinten = Höhe der Häuser dahinter. gruppe: 'de' | 'welt' | 'eigen'. Weitere kommen mit feuerStadtDazu() dazu, ohne Änderung am Programm.
const FEUER_STADT = {
  fantasie: { name: 'Fantasiestadt', gruppe: 'de', art: 'haeuser', teile: [] },
  dorf: { name: 'Dorf', gruppe: 'de', art: 'land', teile: [['tannen', 60], ['haeuser', 250], ['dorfkirche', 620, 1.25], ['haeuser', 800, .8], ['tannen', 930, 1.2]] },
  berlin: { name: 'Berlin', gruppe: 'de', teile: [['reichstag', 180, .95], ['fernsehturm', 455, .95], ['tor', 800, 1.25]] },
  chemnitz: { name: 'Chemnitz', gruppe: 'de', teile: [['lulatsch', 90], ['petri', 235], ['hotel', 400], ['altesrathaus', 590, 1.05], ['roterturm', 775, 1.15], ['nischel', 955, 1.25]] },
  hamburg: { name: 'Hamburg', gruppe: 'de', teile: [['kran', 95, 1.1], ['michel', 400, 1.15], ['elphi', 830, 1.25]] },
  koeln: { name: 'Köln', gruppe: 'de', teile: [['dom', 250, 1.2], ['bogenbruecke', 830, .95]] },
  muenchen: { name: 'München', gruppe: 'de', teile: [['alpen', 540], ['olympiaturm', 130, .85], ['rathaus', 360], ['frauenkirche', 690, 1.15]] },
  dresden: { name: 'Dresden', gruppe: 'de', teile: [['hofkirche', 150, 1.15], ['kuppel', 560, 1.2], ['bruecke', 880]] },
  paris: { name: 'Paris', gruppe: 'welt', teile: [['sacre', 190, 1.15], ['eiffel', 560], ['triumph', 910, 1.05]] },
  london: { name: 'London', gruppe: 'welt', teile: [['bigben', 90, .95], ['stpauls', 610, .85], ['towerbridge', 880, .85]] },
  rom: { name: 'Rom', gruppe: 'welt', teile: [['kolosseum', 230, 1.1], ['pinie', 480, 1.3], ['petersdom', 800, 1.15], ['pinie', 1040, 1.1]] },
  newyork: { name: 'New York', gruppe: 'welt', hinten: 250, teile: [['freiheit', 110, 1.15], ['tuerme', 200], ['empire', 590, .95], ['tuerme', 650, .85], ['chrysler', 960, .9]] },
};
// Bauwerke als Schattenriss, selbst gezeichnet, vereinfacht und nicht maßstäblich. 0/0 = Mitte am Boden, nach oben negativ. Je Eintrag
// '[- | ~Strichbreite][Farbe][@Deckkraft] SVG-Pfad'; '-' schneidet ein Loch, ohne Farbe gilt die Farbe der Stadt.
const FEUER_BAU = {
  fernsehturm: [' M-13 0L-5 -370L5 -370L13 0Z', ' M-33 -392A33 33 0 1 1 33 -392A33 33 0 1 1 -33 -392Z', ' M-9 -444h18v24h-18Z', '~5 M0 -440L0 -590', '#ffcf73 M-21 -395h6v7h-6ZM-9 -395h6v7h-6ZM3 -395h6v7h-6ZM15 -395h6v7h-6Z'],
  tor: [' M-170 -16h340v16h-340ZM-150 -148h24v138h-24ZM-95 -148h24v138h-24ZM-40 -148h24v138h-24ZM15 -148h24v138h-24ZM70 -148h24v138h-24ZM125 -148h24v138h-24ZM-172 -179h344v34h-344ZM-118 -203h236v24h-236ZM-34 -219h68v16h-68Z', ' M-24 -219L-20 -246L-10 -250L-12 -219Z', ' M-10 -219L-6 -246L4 -250L2 -219Z', ' M4 -219L8 -246L18 -250L16 -219Z', ' M18 -219L24 -268L32 -268L34 -219Z'],
  reichstag: [' M-160 -104h320v104h-320ZM-164 -136h34v136h-34ZM-60 -136h34v136h-34ZM30 -136h34v136h-34ZM130 -136h34v136h-34Z', ' M-52 -136L0 -164L52 -136Z', ' M-62 -138A62 65.1 0 0 1 62 -138', '#ffcf73 M-132 -59h8v13h-8ZM-100 -59h8v13h-8ZM-68 -59h8v13h-8ZM-36 -59h8v13h-8ZM-4 -59h8v13h-8ZM28 -59h8v13h-8ZM60 -59h8v13h-8ZM92 -59h8v13h-8ZM124 -59h8v13h-8Z'],
  michel: [' M-150 -112h150v112h-150Z', ' M-158 -112L-120 -160L-8 -160L6 -112Z', ' M-10 -230h84v230h-84ZM-18 -242h100v12h-100ZM-8 -294h9v54h-9ZM9 -294h9v54h-9ZM26 -294h9v54h-9ZM43 -294h9v54h-9ZM60 -294h9v54h-9ZM-14 -304h92v12h-92Z', ' M-6 -304A38 41.8 0 0 1 70 -304', ' M20 -374h24v34h-24Z', ' M19 -372L32 -464L45 -372Z', '#ffcf73 M22 -210h20v20h-20Z'],
  elphi: [' M-125 -118h250v118h-250Z', ' M-125 -126L-125 -300Q-92 -228 -52 -262Q-14 -206 28 -246Q66 -190 92 -222Q110 -204 125 -228L125 -126', '#ffcf73 M-107.5 -149h7v9h-7ZM-73.5 -149h7v9h-7ZM-39.5 -149h7v9h-7ZM-5.5 -149h7v9h-7ZM28.5 -149h7v9h-7ZM62.5 -149h7v9h-7ZM96.5 -149h7v9h-7ZM-107.5 -185h7v9h-7ZM-73.5 -185h7v9h-7ZM-39.5 -185h7v9h-7ZM-5.5 -185h7v9h-7ZM28.5 -185h7v9h-7ZM62.5 -185h7v9h-7ZM96.5 -185h7v9h-7Z'],
  kran: ['~9 M-40 0L-26 -170M40 0L26 -170', '~7 M-34 -70L34 -70', ' M-34 -189h68v24h-68Z', '~8 M-70 -186L120 -262', '~3 M108 -256L108 -150'],
  dom: [' M-20 -130h300v130h-300Z', ' M-20 -130L10 -196L262 -196L290 -130Z', ' M145 -190L160 -290L175 -190Z', ' M-88 -226h72v226h-72Z', ' M-85 -226L-52 -458L-19 -226Z', ' M-93 -215L-84 -281L-75 -215Z', ' M-29 -215L-20 -281L-11 -215Z', '~4 M-52 -440L-52 -478', '- M-60 -188h16v38h-16Z', '- M-60 -188A8 8 0 0 1 -44 -188', ' M-2 -226h72v226h-72Z', ' M1 -226L34 -458L67 -226Z', ' M-7 -215L2 -281L11 -215Z', ' M57 -215L66 -281L75 -215Z', '~4 M34 -440L34 -478', '- M26 -188h16v38h-16Z', '- M26 -188A8 8 0 0 1 42 -188', ' M85 -128L92 -174L99 -128Z', '#ffcf73 M87.5 -78h9v28h-9Z', ' M121 -128L128 -174L135 -128Z', '#ffcf73 M123.5 -78h9v28h-9Z', ' M157 -128L164 -174L171 -128Z', '#ffcf73 M159.5 -78h9v28h-9Z', ' M193 -128L200 -174L207 -128Z', '#ffcf73 M195.5 -78h9v28h-9Z', ' M229 -128L236 -174L243 -128Z', '#ffcf73 M231.5 -78h9v28h-9Z', ' M265 -128L272 -174L279 -128Z', '#ffcf73 M267.5 -78h9v28h-9Z'],
  bogenbruecke: [' M-250 -54h500v16h-500Z', '~12 M-246 -46A80 84 0 0 1 -86 -46', '~3 M-232 -46L-232 -93.5M-210 -46L-210 -116.2M-188 -46L-188 -126.8M-166 -46L-166 -130M-144 -46L-144 -126.8M-122 -46L-122 -116.2M-100 -46L-100 -93.5', '~12 M-80 -46A80 84 0 0 1 80 -46', '~3 M-66 -46L-66 -93.5M-44 -46L-44 -116.2M-22 -46L-22 -126.8M0 -46L0 -130M22 -46L22 -126.8M44 -46L44 -116.2M66 -46L66 -93.5', '~12 M86 -46A80 84 0 0 1 246 -46', '~3 M100 -46L100 -93.5M122 -46L122 -116.2M144 -46L144 -126.8M166 -46L166 -130M188 -46L188 -126.8M210 -46L210 -116.2M232 -46L232 -93.5', ' M-250 -46h16v46h-16ZM-90 -46h16v46h-16ZM76 -46h16v46h-16ZM238 -46h16v46h-16Z'],
  frauenkirche: [' M40 -120h250v120h-250Z', ' M40 -120L66 -216L272 -216L296 -120Z', ' M-86 -290h68v290h-68ZM-90 -294h76v10h-76Z', ' M-88 -294A36 41.4 0 0 1 -16 -294', ' M-61 -350h18v20h-18Z', ' M-63 -350A11 15.4 0 0 1 -41 -350', '~4 M-52 -360L-52 -388', '#ffcf73 M-58 -240h12v26h-12Z', ' M0 -290h68v290h-68ZM-4 -294h76v10h-76Z', ' M-2 -294A36 41.4 0 0 1 70 -294', ' M25 -350h18v20h-18Z', ' M23 -350A11 15.4 0 0 1 45 -350', '~4 M34 -360L34 -388', '#ffcf73 M28 -240h12v26h-12Z'],
  rathaus: [' M-160 -118h320v118h-320Z', ' M-154 -116L-144 -158L-134 -116Z', '#ffcf73 M-148 -72h8v22h-8Z', ' M-118 -116L-108 -158L-98 -116Z', '#ffcf73 M-112 -72h8v22h-8Z', ' M-82 -116L-72 -158L-62 -116Z', '#ffcf73 M-76 -72h8v22h-8Z', ' M-46 -116L-36 -158L-26 -116Z', '#ffcf73 M-40 -72h8v22h-8Z', ' M-10 -116L0 -158L10 -116Z', '#ffcf73 M-4 -72h8v22h-8Z', ' M26 -116L36 -158L46 -116Z', '#ffcf73 M32 -72h8v22h-8Z', ' M62 -116L72 -158L82 -116Z', '#ffcf73 M68 -72h8v22h-8Z', ' M98 -116L108 -158L118 -116Z', '#ffcf73 M104 -72h8v22h-8Z', ' M134 -116L144 -158L154 -116Z', '#ffcf73 M140 -72h8v22h-8Z', ' M-26 -250h52v250h-52Z', ' M-31 -250L-24 -294L-17 -250Z', ' M17 -250L24 -294L31 -250Z', ' M-25 -250L0 -366L25 -250Z', '#ffcf73 M-9 -214h18v18h-18Z'],
  olympiaturm: [' M-11 0L-7 -340L7 -340L11 0Z', ' M-26 -366h52v26h-52ZM-20 -390h40v18h-40Z', '~6 M0 -388L0 -520', '#ffcf73 M-15 -354h6v8h-6ZM9 -354h6v8h-6Z'],
  alpen: ['@0.55 M-600 0L-600 -130L-470 -215L-390 -160L-270 -262L-180 -190L-60 -286L40 -196L150 -270L260 -182L380 -250L490 -170L600 -220L600 0Z'],
  kuppel: [' M-112 -150h224v150h-224ZM-104 -168h208v18h-208ZM-116 -196h36v196h-36Z', ' M-116 -196A18 21.6 0 0 1 -80 -196', '~4 M-98 -214L-98 -244', ' M80 -196h36v196h-36Z', ' M80 -196A18 21.6 0 0 1 116 -196', '~4 M98 -214L98 -244', ' M-92 -168C-88 -262 -62 -318 -22 -338L22 -338C62 -318 88 -262 92 -168', ' M-20 -374h6v36h-6ZM-8.5 -374h6v36h-6ZM3 -374h6v36h-6ZM14.5 -374h6v36h-6ZM-24 -382h48v8h-48Z', ' M-20 -382A20 22 0 0 1 20 -382', '~5 M0 -402L0 -438', '- M-69 -90h18v40h-18Z', '- M-69 -90A9 9 0 0 1 -51 -90', '- M-9 -90h18v40h-18Z', '- M-9 -90A9 9 0 0 1 9 -90', '- M51 -90h18v40h-18Z', '- M51 -90A9 9 0 0 1 69 -90'],
  hofkirche: [' M-20 -100h210v100h-210Z', ' M-20 -100L0 -132L176 -132L196 -100Z', ' M-62 -190h52v190h-52ZM-56 -242h40v52h-40Z', ' M-60 -242L-36 -360L-12 -242Z', '- M-43 -220h14v24h-14Z', '- M-43 -220A7 7 0 0 1 -29 -220', '#ffcf73 M36 -53h8v13h-8ZM86 -53h8v13h-8ZM136 -53h8v13h-8Z'],
  eiffel: [' M-122 0C-60 -120 -26 -270 -9 -520L9 -520C26 -270 60 -120 122 0L74 0C60 -78 -60 -78 -74 0', ' M-78 -133h156v15h-156ZM-44 -248h88v12h-88ZM-14 -528h28v16h-28Z', '~5 M0 -524L0 -580', '- M-24 -142L0 -226L24 -142Z', '- M-13 -256L0 -400L13 -256Z', '#ffcf73 M-62.5 -127h5v6h-5ZM-42.5 -127h5v6h-5ZM-22.5 -127h5v6h-5ZM-2.5 -127h5v6h-5ZM17.5 -127h5v6h-5ZM37.5 -127h5v6h-5ZM57.5 -127h5v6h-5ZM-4 -524h8v8h-8Z'],
  sacre: [' M-170 0L-120 -70L120 -70L170 0Z', ' M-90 -150h180v90h-180ZM-89 -160h46v20h-46Z', ' M-89 -158A23 40.3 0 0 1 -43 -158', '~5 M-66 -189.1L-66 -216.2', ' M43 -160h46v20h-46Z', ' M43 -158A23 40.3 0 0 1 89 -158', '~5 M66 -189.1L66 -216.2', ' M-42 -186h84v46h-84Z', ' M-42 -184A42 73.5 0 0 1 42 -184', '~5 M0 -247.4L0 -275.5', '- M-49 -102h18v26h-18Z', '- M-49 -102A9 9 0 0 1 -31 -102', '- M-9 -102h18v26h-18Z', '- M-9 -102A9 9 0 0 1 9 -102', '- M31 -102h18v26h-18Z', '- M31 -102A9 9 0 0 1 49 -102'],
  triumph: [' M-96 -176h192v176h-192ZM-104 -152h208v12h-208Z', '- M-29 -78h58v78h-58Z', '- M-29 -78A29 29 0 0 1 29 -78', ' M-104 -182h208v10h-208Z'],
  bigben: [' M-34 -300h68v300h-68ZM-41 -360h82v60h-82Z', '- M-21 -330A21 21 0 1 1 21 -330A21 21 0 1 1 -21 -330Z', '#ffdf9a M-19 -330A19 19 0 1 1 19 -330A19 19 0 1 1 -19 -330Z', '~4 M0 -330L0 -345M0 -330L10 -326', ' M-41 -360L-22 -404L22 -404L41 -360Z', ' M-20 -422h40v22h-40Z', ' M-22 -420L0 -506L22 -420Z', ' M34 -104h330v104h-330Z', ' M45 -102L52 -136L59 -102Z', '#ffcf73 M48 -68h8v26h-8Z', ' M79 -102L86 -136L93 -102Z', '#ffcf73 M82 -68h8v26h-8Z', ' M113 -102L120 -136L127 -102Z', '#ffcf73 M116 -68h8v26h-8Z', ' M147 -102L154 -136L161 -102Z', '#ffcf73 M150 -68h8v26h-8Z', ' M181 -102L188 -136L195 -102Z', '#ffcf73 M184 -68h8v26h-8Z', ' M215 -102L222 -136L229 -102Z', '#ffcf73 M218 -68h8v26h-8Z', ' M249 -102L256 -136L263 -102Z', '#ffcf73 M252 -68h8v26h-8Z', ' M283 -102L290 -136L297 -102Z', '#ffcf73 M286 -68h8v26h-8Z', ' M317 -102L324 -136L331 -102Z', '#ffcf73 M320 -68h8v26h-8Z', ' M351 -102L358 -136L365 -102Z', '#ffcf73 M354 -68h8v26h-8Z', ' M330 -196h56v196h-56Z', ' M329 -194L336 -232L343 -194Z', ' M373 -194L380 -232L387 -194Z'],
  towerbridge: [' M-139 -212h68v212h-68Z', ' M-132 -212L-105 -294L-78 -212Z', ' M-144 -208L-135 -262L-126 -208Z', ' M-84 -208L-75 -262L-66 -208Z', '- M-114 -146h18v34h-18Z', '- M-114 -146A9 9 0 0 1 -96 -146', ' M71 -212h68v212h-68Z', ' M78 -212L105 -294L132 -212Z', ' M66 -208L75 -262L84 -208Z', ' M126 -208L135 -262L144 -208Z', '- M96 -146h18v34h-18Z', '- M96 -146A9 9 0 0 1 114 -146', ' M-80 -172h160v12h-160ZM-80 -195h160v9h-160ZM-270 -60h540v14h-540Z', '~8 M-136 -196Q-205 -70 -270 -72', ' M-272 -96h20v96h-20Z', '~3 M-162 -50L-162 -159M-188 -50L-188 -132M-214 -50L-214 -105M-240 -50L-240 -78M136 -196Q205 -70 270 -72', ' M252 -96h20v96h-20Z', '~3 M162 -50L162 -159M188 -50L188 -132M214 -50L214 -105M240 -50L240 -78'],
  stpauls: [' M-130 -100h260v100h-260ZM-58 -156h116v56h-116ZM-54 -190h7v34h-7ZM-39.6 -190h7v34h-7ZM-25.2 -190h7v34h-7ZM-10.8 -190h7v34h-7ZM3.6 -190h7v34h-7ZM18 -190h7v34h-7ZM32.4 -190h7v34h-7ZM46.8 -190h7v34h-7ZM-60 -197h120v9h-120Z', ' M-56 -196A56 67.2 0 0 1 56 -196', ' M-10 -290h20v30h-20Z', ' M-11 -290A11 14.3 0 0 1 11 -290', '~5 M0 -300L0 -332', ' M-129 -156h34v156h-34Z', ' M-129 -156L-112 -210L-95 -156Z', ' M95 -156h34v156h-34Z', ' M95 -156L112 -210L129 -156Z'],
  kolosseum: [' M-190 0L-190 -196L-40 -212L20 -206L44 -160L96 -152L118 -112L190 -106L190 0', '- M-178 -36h20v28h-20Z', '- M-178 -36A10 10 0 0 1 -158 -36', '- M-178 -88h20v24h-20Z', '- M-178 -88A10 10 0 0 1 -158 -88', '- M-177 -138h18v20h-18Z', '- M-177 -138A9 9 0 0 1 -159 -138', '- M-141 -36h20v28h-20Z', '- M-141 -36A10 10 0 0 1 -121 -36', '- M-141 -88h20v24h-20Z', '- M-141 -88A10 10 0 0 1 -121 -88', '- M-140 -138h18v20h-18Z', '- M-140 -138A9 9 0 0 1 -122 -138', '- M-104 -36h20v28h-20Z', '- M-104 -36A10 10 0 0 1 -84 -36', '- M-104 -88h20v24h-20Z', '- M-104 -88A10 10 0 0 1 -84 -88', '- M-103 -138h18v20h-18Z', '- M-103 -138A9 9 0 0 1 -85 -138', '- M-67 -36h20v28h-20Z', '- M-67 -36A10 10 0 0 1 -47 -36', '- M-67 -88h20v24h-20Z', '- M-67 -88A10 10 0 0 1 -47 -88', '- M-66 -138h18v20h-18Z', '- M-66 -138A9 9 0 0 1 -48 -138', '- M-30 -36h20v28h-20Z', '- M-30 -36A10 10 0 0 1 -10 -36', '- M-30 -88h20v24h-20Z', '- M-30 -88A10 10 0 0 1 -10 -88', '- M-29 -138h18v20h-18Z', '- M-29 -138A9 9 0 0 1 -11 -138', '- M7 -36h20v28h-20Z', '- M7 -36A10 10 0 0 1 27 -36', '- M7 -88h20v24h-20Z', '- M7 -88A10 10 0 0 1 27 -88', '- M8 -138h18v20h-18Z', '- M8 -138A9 9 0 0 1 26 -138', '- M44 -36h20v28h-20Z', '- M44 -36A10 10 0 0 1 64 -36', '- M44 -88h20v24h-20Z', '- M44 -88A10 10 0 0 1 64 -88', '- M81 -36h20v28h-20Z', '- M81 -36A10 10 0 0 1 101 -36', '- M81 -88h20v24h-20Z', '- M81 -88A10 10 0 0 1 101 -88', '- M118 -36h20v28h-20Z', '- M118 -36A10 10 0 0 1 138 -36', '- M118 -88h20v24h-20Z', '- M118 -88A10 10 0 0 1 138 -88', '- M155 -36h20v28h-20Z', '- M155 -36A10 10 0 0 1 175 -36', '#ffcf73 M-172 -178h8v10h-8ZM-135 -178h8v10h-8ZM-98 -178h8v10h-8ZM-61 -178h8v10h-8ZM-24 -178h8v10h-8Z'],
  petersdom: [' M-180 -108h360v108h-360ZM-180 -120h360v14h-360ZM-172 -138h10v20h-10ZM-139 -138h10v20h-10ZM-106 -138h10v20h-10ZM-73 -138h10v20h-10ZM-40 -138h10v20h-10ZM-7 -138h10v20h-10ZM26 -138h10v20h-10ZM59 -138h10v20h-10ZM92 -138h10v20h-10ZM125 -138h10v20h-10ZM158 -138h10v20h-10ZM-72 -168h144v50h-144ZM-68 -200h9v34h-9ZM-49.6 -200h9v34h-9ZM-31.2 -200h9v34h-9ZM-12.8 -200h9v34h-9ZM5.6 -200h9v34h-9ZM24 -200h9v34h-9ZM42.4 -200h9v34h-9ZM60.8 -200h9v34h-9ZM-74 -207h148v9h-148Z', ' M-70 -206A70 84 0 0 1 70 -206', ' M-13 -318h26v32h-26Z', ' M-14 -318A14 18.2 0 0 1 14 -318', '~5 M0 -334L0 -370', '#ffcf73 M-143 -68h10v24h-10ZM-97 -68h10v24h-10ZM-51 -68h10v24h-10ZM-5 -68h10v24h-10ZM41 -68h10v24h-10ZM87 -68h10v24h-10ZM133 -68h10v24h-10Z'],
  pinie: ['~9 M0 0L4 -120', ' M-62 -136A66 25 0 1 1 70 -136A66 25 0 1 1 -62 -136Z'],
  empire: [' M-78 -170h156v170h-156ZM-60 -260h120v90h-120ZM-44 -430h88v170h-88ZM-30 -464h60v34h-60ZM-17 -494h34v30h-34Z', ' M-10 -490L0 -586L10 -490Z', '#ffcf73 M-3 -201h6v11h-6ZM23 -201h6v11h-6ZM-29 -227h6v11h-6ZM-3 -227h6v11h-6ZM23 -227h6v11h-6ZM-29 -253h6v11h-6ZM23 -253h6v11h-6ZM-29 -279h6v11h-6ZM-3 -279h6v11h-6ZM-29 -305h6v11h-6ZM23 -305h6v11h-6ZM23 -331h6v11h-6ZM-3 -357h6v11h-6ZM23 -357h6v11h-6ZM-3 -383h6v11h-6ZM23 -383h6v11h-6ZM-29 -409h6v11h-6ZM23 -409h6v11h-6Z'],
  chrysler: [' M-52 -300h104v300h-104ZM-40 -346h80v46h-80Z', ' M-40 -346A40 46 0 0 1 40 -346', ' M-32.5 -368A32.5 37.4 0 0 1 32.5 -368', ' M-25 -390A25 28.7 0 0 1 25 -390', ' M-17.5 -412A17.5 20.1 0 0 1 17.5 -412', ' M-10 -434A10 11.5 0 0 1 10 -434', ' M-8 -440L0 -550L8 -440Z', '#ffcf73 M-3 -121h6v11h-6ZM23 -121h6v11h-6ZM-29 -151h6v11h-6ZM-3 -151h6v11h-6ZM23 -151h6v11h-6ZM-29 -181h6v11h-6ZM23 -181h6v11h-6ZM23 -211h6v11h-6ZM-29 -241h6v11h-6ZM-29 -271h6v11h-6ZM23 -271h6v11h-6Z'],
  tuerme: [' M0 -250h90v250h-90Z', '#ffcf73 M16.8 -70h6v10h-6ZM67.2 -70h6v10h-6ZM67.2 -94h6v10h-6ZM16.8 -118h6v10h-6ZM67.2 -118h6v10h-6ZM67.2 -142h6v10h-6ZM67.2 -166h6v10h-6ZM16.8 -190h6v10h-6ZM42 -190h6v10h-6ZM16.8 -214h6v10h-6ZM42 -214h6v10h-6ZM67.2 -214h6v10h-6ZM67.2 -238h6v10h-6Z', ' M96 -330h64v330h-64ZM124 -374h8v44h-8Z', '#ffcf73 M125 -70h6v10h-6ZM142.9 -70h6v10h-6ZM107.1 -94h6v10h-6ZM142.9 -94h6v10h-6ZM142.9 -118h6v10h-6ZM107.1 -166h6v10h-6ZM125 -166h6v10h-6ZM125 -190h6v10h-6ZM142.9 -190h6v10h-6ZM107.1 -238h6v10h-6ZM142.9 -238h6v10h-6Z', ' M166 -210h84v210h-84Z', '#ffcf73 M181.5 -70h6v10h-6ZM181.5 -118h6v10h-6ZM228.5 -118h6v10h-6ZM181.5 -142h6v10h-6ZM205 -142h6v10h-6ZM205 -166h6v10h-6ZM228.5 -166h6v10h-6ZM181.5 -190h6v10h-6ZM205 -190h6v10h-6ZM228.5 -190h6v10h-6ZM228.5 -214h6v10h-6ZM181.5 -238h6v10h-6ZM228.5 -238h6v10h-6Z', ' M256 -290h58v290h-58ZM281 -334h8v44h-8Z', '#ffcf73 M298.2 -70h6v10h-6ZM265.8 -94h6v10h-6ZM282 -94h6v10h-6ZM282 -118h6v10h-6ZM265.8 -142h6v10h-6ZM282 -142h6v10h-6ZM282 -166h6v10h-6ZM265.8 -190h6v10h-6ZM298.2 -190h6v10h-6ZM265.8 -238h6v10h-6ZM298.2 -238h6v10h-6Z'],
  freiheit: [' M-62 -46h124v46h-124Z', ' M-42 -46L-32 -130L32 -130L42 -46Z', ' M-27 -130L-20 -272L16 -272L30 -130Z', ' M-16 -288A14 14 0 1 1 12 -288A14 14 0 1 1 -16 -288Z', '~4 M-14 -298L-32 -310M-10 -298L-22 -314M-6 -298L-12 -318M-2 -298L-2 -322M2 -298L8 -318M6 -298L18 -314M10 -298L28 -310', '~13 M12 -262L34 -342', ' M24 -348h22v8h-22Z', '#ffcf73 M26 -348L35 -378L44 -348Z', ' M-30 -196L-24 -250L-8 -246L-14 -190Z'],
  lulatsch: [' M-19 0L-10 -560L10 -560L19 0Z', '#7fd6c9@0.6 M-15 -88h30v62h-30Z', '#c9dc5a@0.6 M-13.7 -165h27.5v62h-27.5Z', '#e5536a@0.6 M-12.5 -242h25v62h-25Z', '#6fb7ea@0.6 M-11.3 -319h22.6v62h-22.6Z', '#f2c14e@0.6 M-10 -396h20.1v62h-20.1Z', '#9a7bd0@0.6 M-8.8 -473h17.6v62h-17.6Z', '#4f9fd8@0.6 M-7.6 -550h15.2v62h-15.2Z', '#ffcf73 M-3.5 -569h7v7h-7Z'],
  petri: [' M-32 -214h64v214h-64Z', ' M-32 -214L0 -410L32 -214Z', ' M-34.5 -208L-27 -260L-19.5 -208Z', ' M19.5 -208L27 -260L34.5 -208Z', '~4 M0 -405L0 -434', ' M20 -104h96v104h-96Z', ' M20 -104L32 -164L106 -164L122 -104Z', '- M-8 -174h16v34h-16Z', '- M-8 -174A8 8 0 0 1 8 -174', '#ffcf73 M47.5 -70h9v30h-9ZM81.5 -70h9v30h-9Z'],
  hotel: [' M-60 -370h120v370h-120ZM-40 -390h46v20h-46Z', '~4 M-16 -390L-16 -424', ' M-92 -62h190v62h-190Z', '#ffcf73 M-48 -98h8v10h-8ZM-4 -98h8v10h-8ZM18 -98h8v10h-8ZM40 -98h8v10h-8ZM-26 -119h8v10h-8ZM18 -119h8v10h-8ZM-26 -140h8v10h-8ZM-4 -140h8v10h-8ZM-26 -161h8v10h-8ZM-4 -161h8v10h-8ZM-4 -182h8v10h-8ZM40 -182h8v10h-8ZM-48 -224h8v10h-8ZM-4 -224h8v10h-8ZM18 -224h8v10h-8ZM40 -224h8v10h-8ZM-48 -245h8v10h-8ZM18 -245h8v10h-8ZM-48 -266h8v10h-8ZM-26 -266h8v10h-8ZM18 -266h8v10h-8ZM18 -287h8v10h-8ZM40 -287h8v10h-8ZM18 -329h8v10h-8ZM18 -350h8v10h-8Z'],
  altesrathaus: [' M-14 -112h130v112h-130Z', ' M-14 -112L0 -176L104 -176L118 -112Z', ' M13 -150L24 -190L35 -150Z', ' M53 -150L64 -190L75 -150Z', ' M-58 -214h54v214h-54ZM-63 -223h64v9h-64Z', ' M-58 -223A27 31.1 0 0 1 -4 -223', ' M-41 -280h20v30h-20Z', ' M-44 -280A13 18.2 0 0 1 -18 -280', '~4 M-31 -296L-31 -330', '#ffdf9a M-44 -186A13 13 0 1 1 -18 -186A13 13 0 1 1 -44 -186Z', '#ffcf73 M13 -72h10v26h-10ZM39 -72h10v26h-10ZM65 -72h10v26h-10ZM91 -72h10v26h-10Z'],
  roterturm: [' M-42 -150h84v150h-84ZM-47 -190h94v40h-94Z', ' M-50 -190L-22 -262L22 -262L50 -190Z', ' M-13 -258L0 -300L13 -258Z', '- M-29 -172h10v14h-10Z', '- M-29 -172A5 5 0 0 1 -19 -172', '- M-5 -172h10v14h-10Z', '- M-5 -172A5 5 0 0 1 5 -172', '- M19 -172h10v14h-10Z', '- M19 -172A5 5 0 0 1 29 -172', '- M-5 -90h10v20h-10Z', '- M-5 -90A5 5 0 0 1 5 -90', '~3 M0 -296L0 -316'],
  nischel: [' M-58 -100h116v100h-116Z', ' M-30 -262A30 30 0 1 1 30 -262A30 30 0 1 1 -30 -262Z', ' M-55 -256A27 27 0 1 1 -1 -256A27 27 0 1 1 -55 -256Z', ' M1 -256A27 27 0 1 1 55 -256A27 27 0 1 1 1 -256Z', ' M-75 -236A25 25 0 1 1 -25 -236A25 25 0 1 1 -75 -236Z', ' M25 -236A25 25 0 1 1 75 -236A25 25 0 1 1 25 -236Z', ' M-85 -208A24 24 0 1 1 -37 -208A24 24 0 1 1 -85 -208Z', ' M37 -208A24 24 0 1 1 85 -208A24 24 0 1 1 37 -208Z', ' M-83 -180A23 23 0 1 1 -37 -180A23 23 0 1 1 -83 -180Z', ' M37 -180A23 23 0 1 1 83 -180A23 23 0 1 1 37 -180Z', ' M-75 -154A25 25 0 1 1 -25 -154A25 25 0 1 1 -75 -154Z', ' M25 -154A25 25 0 1 1 75 -154A25 25 0 1 1 25 -154Z', ' M-59 -130A25 25 0 1 1 -9 -130A25 25 0 1 1 -59 -130Z', ' M9 -130A25 25 0 1 1 59 -130A25 25 0 1 1 9 -130Z', ' M-36 -122A24 24 0 1 1 12 -122A24 24 0 1 1 -36 -122Z', ' M-12 -122A24 24 0 1 1 36 -122A24 24 0 1 1 -12 -122Z', ' M-50 -250h100v130h-100Z', '#39418a M-35 -186C-42 -236 -26 -262 0 -262C26 -262 42 -236 35 -186Q18 -168 0 -172Q-18 -168 -35 -186', '~6 M-31 -221L-20 -225L-8 -220M31 -221L20 -225L8 -220', ' M-26 -210A8 4.5 0 1 1 -10 -210A8 4.5 0 1 1 -26 -210Z', ' M10 -210A8 4.5 0 1 1 26 -210A8 4.5 0 1 1 10 -210Z', ' M-4 -216L-10 -186L10 -186L4 -216Z', '#4a53a3 M-3 -218L-8 -189L7 -189L3 -218Z', ' M0 -188Q-22 -190 -38 -170Q-16 -164 0 -172Q16 -164 38 -170Q22 -190 0 -188', '~3#2b3275 M-26.6 -158Q-39.9 -138 -30.4 -112M-14 -158Q-21 -138 -16 -112M0 -158Q0 -138 0 -112M14 -158Q21 -138 16 -112M26.6 -158Q39.9 -138 30.4 -112M-50.3 -229A11 11 0 0 1 -50.1 -251M-60.3 -197A11 11 0 0 1 -60.1 -219M-56.3 -165A11 11 0 0 1 -56.1 -187M49.7 -251A11 11 0 1 1 49.7 -229M59.7 -219A11 11 0 1 1 59.7 -197M55.7 -187A11 11 0 1 1 55.7 -165'],
  dorfkirche: [' M-10 -92h170v92h-170Z', ' M-18 -92L6 -170L146 -170L168 -92Z', ' M-64 -200h62v200h-62Z', ' M-57.4 -200C-82.3 -229 -53.3 -255.1 -33 -278.3C-12.7 -255.1 16.3 -229 -8.6 -200', '~4 M-33 -269.6L-33 -301.5', '#ffcf73 M-40 -174h14v24h-14ZM30 -64h12v30h-12ZM74 -64h12v30h-12ZM118 -64h12v30h-12Z'],
  haeuser: [' M0 -64h96v64h-96Z', ' M-8 -64L48 -110L104 -64Z', '#ffcf73 M24.8 -35.4h8v13h-8ZM63.2 -35.4h8v13h-8Z', ' M118 -78h80v78h-80Z', ' M110 -78L158 -124L206 -78Z', '#ffcf73 M138 -40.3h8v13h-8ZM170 -40.3h8v13h-8Z', ' M214 -58h110v58h-110Z', ' M206 -58L269 -104L332 -58Z', '#ffcf73 M243 -33.3h8v13h-8ZM287 -33.3h8v13h-8Z'],
  tannen: [' M-37.5 -18L0 -81L37.5 -18Z', ' M-28.5 -54L0 -117L28.5 -54Z', ' M-19.5 -90L0 -153L19.5 -90Z', ' M3 -23.5L52 -105.8L101 -23.5Z', ' M14.8 -70.6L52 -152.9L89.2 -70.6Z', ' M26.5 -117.6L52 -199.9L77.5 -117.6Z', ' M73 -16.8L108 -75.6L143 -16.8Z', ' M81.4 -50.4L108 -109.2L134.6 -50.4Z', ' M89.8 -84L108 -142.8L126.2 -84Z', ' M106 -21.1L150 -95L194 -21.1Z', ' M116.6 -63.4L150 -137.3L183.4 -63.4Z', ' M127.1 -105.6L150 -179.5L172.9 -105.6Z'],
  bruecke: [' M-230 -74h460v74h-460Z', '- M-222.6 0A38.6 53.3 0 0 1 -145.4 0', '- M-130.6 0A38.6 53.3 0 0 1 -53.4 0', '- M-38.6 0A38.6 53.3 0 0 1 38.6 0', '- M53.4 0A38.6 53.3 0 0 1 130.6 0', '- M145.4 0A38.6 53.3 0 0 1 222.6 0'],
};
const FEUER_STRICH = /^(-|(?:~(\d{1,2}(?:\.\d+)?))?(#[0-9a-f]{3}(?:[0-9a-f]{3})?)?(?:@(0?\.\d+|1))?) (M[MLHVCQAZmlhvcqaz\d .-]*)$/;
// Skyline von außen: { id, name, gruppe, art, hinten, teile, bauwerke: { kennung: [Einträge] } }. Liefert die Kennung oder null, wenn etwas nicht
// stimmt; eingebaute Städte und Bauwerke lassen sich nicht überschreiben. Ab 2.14.0 (Karte #236) auch gruppe 'eigen', art 'wasser' (alles spiegelt
// sich) und 'schnee' (es schneit) und art 'bild': fertiges Bild mit durchsichtigem Himmel, { bild (geladenes Bild oder Zeichenfläche), oben (so weit
// oben beginnt es, Anteil der Höhe), gr (Breite in Seitenbreiten, 1 bis 3), lr (0 = links, 1 = rechts) }; machen skyline.js, dort auch zum Speichern
const FEUER_ART = ['land', 'haeuser', 'wasser', 'schnee', 'bild'], feuerEigen = {};   // feuerEigen: Kennung → Bauwerke, die mit ihr gekommen sind
const feuerEingebaut = [FEUER_STADT, FEUER_BAU].map(l => new Set(Object.keys(l)));
function feuerStadtDazu(o) {
  const id = v => typeof v === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(v) && !(v in {}), zahl = (v, a, b) => typeof v === 'number' && v >= a && v <= b, bild = o && o.art === 'bild' ? o.bild : null;
  if (!o || !id(o.id) || feuerEingebaut[0].has(o.id) || typeof o.name !== 'string' || !o.name.trim()) return null;
  if (o.art === 'bild' && !(bild && typeof bild === 'object' && (bild.naturalWidth || bild.width) > 0 && (bild.naturalHeight || bild.height) > 0)) return null;
  const bau = o.bauwerke && typeof o.bauwerke === 'object' ? o.bauwerke : {}, neu = Object.keys(bau);
  if (neu.length > 20 || !neu.every(k => id(k) && !feuerEingebaut[1].has(k) && Array.isArray(bau[k]) && bau[k].length <= 80 && bau[k].every(z => typeof z === 'string' && z.length < 6000 && FEUER_STRICH.test(z)))) return null;
  const teile = Array.isArray(o.teile) ? o.teile : [];
  if (teile.length > 20 || !teile.every(q => Array.isArray(q) && (neu.includes(q[0]) || Object.prototype.hasOwnProperty.call(FEUER_BAU, q[0])) && zahl(q[1], -200, 1280) && (q[2] == null || zahl(q[2], .1, 4)))) return null;
  if (feuerEigen[o.id]) feuerStadtWeg(o.id);
  for (const k of neu) FEUER_BAU[k] = bau[k].slice(); feuerEigen[o.id] = neu;
  FEUER_STADT[o.id] = { name: o.name.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 30), gruppe: o.gruppe === 'de' || o.gruppe === 'eigen' ? o.gruppe : 'welt', teile: teile.map(q => q.slice(0, 3)) };
  if (FEUER_ART.includes(o.art)) FEUER_STADT[o.id].art = o.art; if (bild) Object.assign(FEUER_STADT[o.id], { bild, oben: zahl(o.oben, 0, 1) ? o.oben : 0, gr: zahl(o.gr, 1, 3) ? o.gr : 1.5, lr: zahl(o.lr, 0, 1) ? o.lr : .5 }); if (zahl(o.hinten, 0, 400)) FEUER_STADT[o.id].hinten = o.hinten;
  feuerMerk.stadt = null; return o.id;
}
// Skyline von außen wieder entfernen, z. B. wenn der Nutzer sie löscht (ab 2.14.0). Entwürfe damit zeigen dann die Fantasiestadt
function feuerStadtWeg(id) {
  if (!Object.prototype.hasOwnProperty.call(feuerEigen, id)) return false;
  const benutzt = new Set(); for (const k of Object.keys(FEUER_STADT)) if (k !== id) for (const q of FEUER_STADT[k].teile) benutzt.add(q[0]);
  for (const k of feuerEigen[id]) if (!benutzt.has(k)) delete FEUER_BAU[k];
  delete feuerEigen[id]; delete FEUER_STADT[id]; feuerMerk.stadt = null; return true;
}
function feuerWerte(o) {
  o = o && typeof o === 'object' ? o : {};
  const hat = (l, v) => typeof v === 'string' && Object.prototype.hasOwnProperty.call(l, v), aus = (l, k) => hat(l, o[k]) ? o[k] : FEUER[k], ja = k => typeof o[k] === 'boolean' ? o[k] : FEUER[k];
  const formen = [...new Set((Array.isArray(o.formen) ? o.formen : []).filter(istForm))].slice(0, 60), text = v => typeof v === 'string' ? v.slice(0, 120) : null, zwei = v => ({ oben: text(v && v.oben), unten: text(v && v.unten) });
  return { groesse: aus(FEUER_GROESSE, 'groesse'), formen: formen.length ? formen : FEUER.formen.slice(), folge: aus(FEUER_FOLGE, 'folge'), wurf: Number.isFinite(o.wurf) ? Math.abs(Math.round(o.wurf)) % 1e6 : FEUER.wurf, farbe: aus(FEUER_FARBE, 'farbe'),
    monate: ja('monate'), countdown: ja('countdown'), stadt: aus(FEUER_STADT, 'stadt'), jahr: Number.isInteger(o.jahr) && o.jahr >= 1000 && o.jahr <= 9999 ? o.jahr : 0, anfang: zwei(o.anfang), gruss: zwei(o.gruss) };
}
// das neue Jahr: ab Juli das nächste, davor das laufende
const feuerJahr = (heute = new Date()) => heute.getFullYear() + (heute.getMonth() < 6 ? 0 : 1);
// Monat aus dem Aufnahmedatum: 'JJJJ-MM-TT…' (ohne Umrechnung der Zeitzone), Date oder Millisekunden; sonst ''
function feuerMonat(d) {
  const m = typeof d === 'string' ? /^\d{4}[-:](\d{2})(?!\d)/.exec(d) : null; if (m) return FEUER_MONATE[m[1] - 1] || '';
  const z = d instanceof Date ? d : typeof d === 'number' ? new Date(d) : null; return z && !isNaN(z) ? FEUER_MONATE[z.getMonth()] : '';
}
const feuerZ = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };   // fester Zufall
// Form je Foto: der Reihe nach oder zufällig (jede gleich oft, nie zweimal hintereinander). Kommen Fotos dazu, bleiben die vorderen gleich
function feuerFormen(n, werte) {
  const w = feuerWerte(werte), l = w.formen, r = [];
  if (w.folge === 'reihe' || l.length < 2) return Array.from({ length: n }, (_, i) => l[i % l.length]);
  for (let b = 0; r.length < n; b++) { const s = l.map((f, i) => [feuerZ(i + b * 37, w.wurf + 200), f]).sort((x, y) => x[0] - y[0]).map(e => e[1]); if (s[0] === r[r.length - 1]) s.push(s.shift()); r.push(...s); }
  return r.slice(0, n);
}
// Ablauf: n Fotos, dauer = Sekunden je Foto (bis 90; mit längerem text(i) mehr, dadurch höchstens FEUER.lesen und nie länger als ein Video), max = längstes Video. Liefert { n, dauer (alles), platzt: [Sekunde],
// steht: [Sekunden], cd, mitte (Mitternacht), phasen: [{ art: 'anfang' | 'foto' | 'countdown' | 'finale', j, von, bis }], zeigen: { anfang, fotos, ende }
// (gute Stellen für die Vorschau), teile: [{ von, bis, foto, n }] }. Geschnitten wird nur, wenn ein Foto ganz zu sehen war: Der nächste Teil
// beginnt damit, dass es verglitzert und die nächste Rakete steigt. Countdown und Finale bleiben zusammen, zur Not als eigener Teil (n = 0).
function feuerAblauf(o) {
  o = o || {};
  const w = feuerWerte(o.werte), n = Math.max(0, Math.min(FEUER.max, o.n | 0)), je = kl(+o.dauer || FEUER.dauer, .5, 90), max = +o.max > 0 ? +o.max : Infinity, lesen = Math.max(0, Math.min(FEUER.lesen, max - FEUER.start)), platzt = [], steht = [], teile = [];
  let e = FEUER.start; for (let i = 0; i < n; i++) { const l = String((o.text && o.text(i)) || '').trim().length, d = Math.max(je, l ? Math.min(lesen, 1.1 + l * .055) : 0); platzt.push(e); steht.push(d); e += d + FEUER.pause; }
  const cd = e + .15, mitte = cd + (w.countdown ? 2.7 : .2), dauer = mitte + FEUER.finale, phasen = [{ art: 'anfang', von: 0, bis: n ? FEUER.start : cd }];
  for (let j = 0; j < n; j++) phasen.push({ art: 'foto', j, von: platzt[j], bis: j < n - 1 ? platzt[j + 1] : cd });
  if (w.countdown) phasen.push({ art: 'countdown', von: cd, bis: mitte }); phasen.push({ art: 'finale', von: mitte, bis: dauer });
  let von = 0, foto = 0; const fertig = j => platzt[j] + steht[j];
  for (let j = 1; j <= n; j++) if ((j < n ? fertig(j) : dauer) - von > max + 1e-9 && (j > foto)) { const s = fertig(j - 1); teile.push({ von, bis: s, foto, n: j - foto }); von = s; foto = j; }
  teile.push({ von, bis: dauer, foto, n: n - foto });
  return { n, dauer, platzt, steht, cd, mitte, phasen, zeigen: { anfang: 1.2, fotos: platzt.map((s, i) => s + Math.min(1.2, steht[i])), ende: mitte + 4 }, teile };
}
// Zeit neben den stehenden Fotos: ganze Länge = feuerExtra(n, werte) + n × dauer (ohne lange Texte)
const feuerExtra = (n, werte) => { const a = feuerAblauf({ n, dauer: 1, werte }); return a.dauer - a.n; };
let feuerMerk = { himmel: null, stadt: null, ziffer: null, foto: null, bild: [] };
function feuerLeeren() { feuerMerk = { himmel: null, stadt: null, ziffer: null, foto: null, bild: [] }; }
// Zeichenfläche b × h (Punkte der Seite) in der Auflösung des Ziels; gleicher schluessel = schon gezeichnet
function feuerFlaeche(feld, schluessel, b, h, fn) {
  const m = matrix(), g = kl(Math.hypot(m[0], m[1]), .1, 2), nr = schluessel + '|' + g.toFixed(4) + '|' + b + '|' + h, alt = feuerMerk[feld]; if (alt && schluessel && alt.nr === nr) return alt.c;
  const c = landFuer(alt && alt.c, b * g, h * g), merk = ctx; ctx = c.getContext('2d'); ctx.save(); ctx.scale(c.width / b, c.height / h); ctx.textBaseline = 'alphabetic'; ctx.imageSmoothingQuality = 'high';
  try { fn(g); } finally { ctx.restore(); ctx = merk; }
  feuerMerk[feld] = { nr, c }; return c;
}
// ---- Himmel und Stadt (stehen still, werden nur einmal gezeichnet) ----
function feuerHimmel() {
  const c = feuerFlaeche('himmel', 'himmel', W, H, () => {
    const l = ctx.createLinearGradient(0, 0, 0, H * .885); l.addColorStop(0, '#050a26'); l.addColorStop(.6, '#122052'); l.addColorStop(1, '#3d3a78'); ctx.fillStyle = l; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff';
    for (let i = 0; i < 190; i++) { ctx.globalAlpha = .25 + feuerZ(i, 3) * .6; ctx.beginPath(); ctx.arc(feuerZ(i, 1) * W, feuerZ(i, 2) * H * .7, .8 + feuerZ(i, 4) * 2, 0, 7); ctx.fill(); }
  });
  ctx.drawImage(c, 0, 0, W, H);
}
const FEUER_HOCH = 900;   // so hoch ist die Fläche der Stadt; ihr Boden (Bauwerke) liegt 230 über dem unteren Rand
function feuerBauwerk(name) {
  for (const z of FEUER_BAU[name]) {
    const m = FEUER_STRICH.exec(z); if (!m) continue; const d = new Path2D(m[5]);
    ctx.save(); if (m[1] === '-') ctx.globalCompositeOperation = 'destination-out'; if (m[4]) ctx.globalAlpha = +m[4]; if (m[3]) ctx.fillStyle = ctx.strokeStyle = m[3];
    if (m[2]) { ctx.lineWidth = +m[2]; ctx.stroke(d); } else ctx.fill(d); ctx.restore();
  }
}
function feuerStadt(id) {
  const o = FEUER_STADT[id], HOCH = o.art === 'bild' ? Math.min(1360, Math.round(H * .71)) : FEUER_HOCH;   // ein Foto darf höher hinauf als die Schattenrisse
  const c = feuerFlaeche('stadt', 'stadt ' + id, W, HOCH, sk => {
    const Z = feuerZ, unten = 1920; ctx.translate(0, HOCH - unten);
    const reihe = (grund, farbe, breit, hoch, s) => {
      for (let i = 0, x = -20; x < W; i++) {
        const b = breit * (.7 + Z(i, s) * .8), h = hoch * (.45 + Z(i, s + 1) * .75), y = grund - h, art = Z(i, s + 2); ctx.fillStyle = farbe; ctx.fillRect(x, y, b + 1, unten - y);
        if (art > .72) { ctx.beginPath(); ctx.moveTo(x + b * .2, y); ctx.lineTo(x + b / 2, y - h * .42); ctx.lineTo(x + b * .8, y); ctx.fill(); } else if (art < .25) { ctx.beginPath(); ctx.arc(x + b / 2, y, b * .32, Math.PI, 0); ctx.fill(); ctx.fillRect(x + b / 2 - 2, y - b * .32 - 34, 4, 36); }
        if (s > 20) for (let a = x + 14; a < x + b - 16; a += 26) for (let e = y + 20; e < 1800; e += 36) if (Z(a, e) > .66) { ctx.fillStyle = Z(a, e + 1) > .3 ? '#ffcf73' : '#ffe9bd'; ctx.globalAlpha = .85; ctx.fillRect(a, e, 11, 17); ctx.globalAlpha = 1; }
        x += b;
      }
    };
    if (o.art === 'bild') {                                        // fertiges Bild; unten läuft es ins Dunkel
      const bw = o.bild.naturalWidth || o.bild.width, bh = o.bild.naturalHeight || o.bild.height, b = W * o.gr, h = b * bh / bw, y = Math.max(1790 - h, unten - HOCH + 24 - o.oben * h);
      ctx.save(); ctx.shadowColor = 'rgba(150,150,235,.5)'; ctx.shadowBlur = 10 * sk; ctx.drawImage(o.bild, -(b - W) * o.lr, y, b, h); ctx.restore();
      const l = ctx.createLinearGradient(0, 1560, 0, 1790); l.addColorStop(0, 'rgba(5,8,34,0)'); l.addColorStop(1, '#0d1440'); ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = l; ctx.fillRect(0, 1560, W, unten - 1560); ctx.restore();
      ctx.fillStyle = '#0d1440'; ctx.fillRect(0, 1788, W, unten - 1788);
    } else if (o.art === 'haeuser') { reihe(1620, '#1d2357', 110, 250, 11); reihe(1700, '#0b1034', 140, 250, 31); }
    else {
      const land = o.art === 'land', wasser = o.art === 'wasser', schnee = o.art === 'schnee', grund = wasser ? 1612 : 1690;
      if (land || schnee) { ctx.fillStyle = '#1d2357'; ctx.beginPath(); ctx.moveTo(0, 1560); ctx.bezierCurveTo(240, 1400, 420, 1500, 620, 1470); ctx.bezierCurveTo(820, 1420, 960, 1500, W, 1430); ctx.lineTo(W, unten); ctx.lineTo(0, unten); ctx.fill(); }
      else if (!wasser || o.hinten) reihe(wasser ? 1600 : 1650, '#1d2357', 80, o.hinten == null ? 110 : o.hinten, 11);
      const f = landFlaeche(W * sk, FEUER_HOCH * sk), merk = ctx; ctx = f.getContext('2d'); ctx.scale(f.width / W, f.height / FEUER_HOCH); ctx.translate(0, FEUER_HOCH - unten); ctx.fillStyle = ctx.strokeStyle = '#0c1138'; ctx.lineCap = 'round';
      try { for (const [n, x, s = 1] of o.teile) { ctx.save(); ctx.translate(x, grund); ctx.scale(s, s); feuerBauwerk(n); ctx.restore(); } } finally { ctx = merk; }
      ctx.save(); ctx.shadowColor = 'rgba(150,150,235,.5)'; ctx.shadowBlur = 10 * sk; ctx.drawImage(f, 0, unten - FEUER_HOCH, W, FEUER_HOCH); ctx.restore();
      if (land) { ctx.fillStyle = '#080c2b'; ctx.fillRect(0, 1684, W, 300); }
      else if (wasser) {                                             // Spiegelung: was über der Wasserlinie steht, kopfüber und blass, dazu Wellen
        const s = landFlaeche(ctx.canvas.width, ctx.canvas.height); s.getContext('2d').drawImage(ctx.canvas, 0, 0);
        let l = ctx.createLinearGradient(0, grund, 0, unten); l.addColorStop(0, '#1a2563'); l.addColorStop(1, '#050822'); ctx.fillStyle = l; ctx.fillRect(0, grund, W, unten - grund);
        ctx.save(); ctx.beginPath(); ctx.rect(0, grund, W, unten - grund); ctx.clip(); ctx.globalAlpha = .42; ctx.translate(0, 2 * grund); ctx.scale(1, -1); ctx.drawImage(s, 0, unten - HOCH, W, HOCH); ctx.restore();
        ctx.save(); ctx.strokeStyle = '#8c9be8'; ctx.lineWidth = 2.4; for (let i = 0; i < 70; i++) { const y = grund + 8 + Z(i, 31) * 250, x = Z(i, 32) * W, b = 14 + Z(i, 33) * 60 * (.4 + (y - grund) / 250); ctx.globalAlpha = .1 + Z(i, 34) * .25; ctx.beginPath(); ctx.moveTo(x - b, y); ctx.lineTo(x + b, y); ctx.stroke(); } ctx.restore();
      } else if (schnee) {
        ctx.fillStyle = '#aebbe8'; ctx.beginPath(); ctx.moveTo(0, 1688); ctx.bezierCurveTo(300, 1670, 520, 1702, 760, 1682); ctx.bezierCurveTo(900, 1672, 1000, 1690, W, 1680); ctx.lineTo(W, unten); ctx.lineTo(0, unten); ctx.fill();
        const l = ctx.createLinearGradient(0, 1690, 0, unten); l.addColorStop(0, 'rgba(20,28,80,0)'); l.addColorStop(1, 'rgba(8,12,43,.85)'); ctx.fillStyle = l; ctx.fillRect(0, 1670, W, unten - 1670);
      } else reihe(1745, '#080c2b', 110, 75, 31);
    }
    ctx.fillStyle = ctx.strokeStyle = '#03051a'; ctx.lineWidth = 17; ctx.lineCap = 'round';   // Zuschauer
    for (let i = 0; i < 15; i++) {
      const x = i * 78 + Z(i, 51) * 40 - 10, y = 1800 + Z(i, 52) * 46, r = 27 + Z(i, 53) * 7; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); roundRect(x - r * 1.7, y + r * .8, r * 3.4, 200, r * 1.4); ctx.fill();
      if (Z(i, 54) > .62) { ctx.beginPath(); ctx.moveTo(x + r * 1.3, y + r * 1.5); ctx.lineTo(x + r * 1.9, y - r * 1.9); ctx.stroke(); }
    }
  });
  ctx.drawImage(c, 0, H - HOCH, W, HOCH);
}
// Schneefall vor der Stadt, allein aus der Sekunde t gerechnet
function feuerSchnee(id, t) {
  if (FEUER_STADT[id].art !== 'schnee') return; ctx.save(); ctx.fillStyle = '#fff';
  for (let i = 0; i < 80; i++) { const y = (feuerZ(i, 62) * H + t * (60 + feuerZ(i, 63) * 70)) % H; ctx.globalAlpha = .25 + feuerZ(i, 64) * .5; ctx.beginPath(); ctx.arc(feuerZ(i, 61) * W + Math.sin(t + i) * 22, y, 2 + feuerZ(i, 65) * 4, 0, 7); ctx.fill(); }
  ctx.restore();
}
// ---- Schrift ----
const feuerUnten = () => H - SAFE_BOTTOM - (markePlatz || state.footer.trim() ? 84 : 20);
// Wörter, die in der eingestellten Schrift breiter als b sind (lange Adressen, Emoji am Stück), umbrechen: FEUER_NAHT = Lücke, die feuerOhneNaht()
// aus dem Rest wieder entfernt
const FEUER_NAHT = ' \u2060', feuerOhneNaht = t => String(t).replace(/^\u2060/, '').replace(/ \u2060/g, '');
function feuerBruch(text, b) {
  return String(text).replace(/\S+/g, wort => {
    if (ctx.measureText(wort).width <= b) return wort;
    const z = typeof Intl === 'object' && Intl.Segmenter ? Array.from(new Intl.Segmenter('de', { granularity: 'grapheme' }).segment(wort), q => q.segment) : Array.from(wort), stuecke = []; let l = '', breit = 0;
    for (const q of z) { const w = ctx.measureText(q).width; if (l && breit + w > b * .97) { stuecke.push(l); l = ''; breit = 0; } l += q; breit += w; }
    return stuecke.concat(l).join(FEUER_NAHT);
  });
}
// Überschrift in der Schrift des Titels, höchstens hoch: stufen = [[Größe, höchstens Zeilen]], die letzte wird zur Not kleiner. Die Größe des Titels
// (titelGroesse) kommt obendrauf. Liefert { g, zeilen, lh, hoch (von der Oberkante bis zur letzten Grundlinie) } oder null
function feuerSatz(text, stufen, hoch) {
  text = String(text || '').trim(); if (!text) return null;
  const b = W - 2 * PAD, merk = state.title, passt = (g, max) => { font(800, g, 'head'); const l = wrap(text, b); return l.length <= max && l.every(z => ctx.measureText(z).width <= b) && g * (.8 + (l.length - 1) * 1.12) <= hoch; };
  state.title = text;
  try {
    const klein = stufen[stufen.length - 1][0]; font(800, klein * .7, 'head');   // sehr lange Wörter: erst kleiner, dann umbrechen
    if (text.split(/\s+/).some(w => ctx.measureText(w).width > b)) { font(800, klein, 'head'); state.title = text = feuerBruch(text, b); }
    const st = stufen.find(([g, max]) => passt(g, max)); let g = st ? st[0] : stufen[stufen.length - 1][0]; if (!st) while (g > 26 && !passt(g, 99)) g *= .94;
    font(800, g, 'head'); const n = wrap(text, b).length, k = titelFaktor(800, g, b, (m, f) => m <= n + 1 && g * f * (.8 + (m - 1) * 1.12) <= hoch);
    g = mal(g, k); font(800, g, 'head'); const zeilen = wrap(text, b); return { g, zeilen, lh: g * 1.12, hoch: g * (.8 + (zeilen.length - 1) * 1.12) };
  } finally { state.title = merk; }
}
function feuerSchrift(s, y, a = 1, farbe = '#ffe7ae') {   // y = Grundlinie der ersten Zeile
  if (!s || a <= 0) return;
  const m = matrix(); ctx.save(); ctx.globalAlpha *= a; ctx.textAlign = 'center'; font(800, s.g, 'head'); ctx.shadowColor = 'rgba(3,5,26,.85)'; ctx.shadowBlur = 26 * Math.hypot(m[0], m[1]); ctx.fillStyle = farbe;
  s.zeilen.forEach((z, i) => ctx.fillText(z, W / 2, y + i * s.lh)); ctx.restore();
}
// Text zum Foto: kurz groß, länger kleiner; Größe des Texts (textGroesse) obendrauf
function feuerText(text, hoch) {
  text = String(text); if (!text.trim()) return null;
  const merk = [state.text, state.textGroesse], b = W - 2 * PAD; state.text = text; state.textGroesse = 100;
  try {
    const st = [[62, 800, 2], [52, 600, 4], [44, 600, 99]], breit = t => t.split(/\s+/).some(w => ctx.measureText(w).width > b), voll = ([g, gw, n]) => { font(gw, g, 'text'); return !breit(text) && !bodyLayout(text, b, Math.max(1, Math.min(n, Math.floor((hoch - g * .8) / (g * 1.23)) + 1))).spill; };
    const [size, gewicht] = st.find(voll) || st[2]; state.textGroesse = merk[1];
    const k = textFaktor(gewicht, size, b), g = mal(size, k), lh = g * 1.23, max = Math.max(1, Math.floor((hoch - g * .8) / lh + 1e-6) + 1); font(gewicht, g, 'text'); if (breit(text)) text = feuerBruch(text, b);
    return { text, gewicht, g, lh, max, b, hoch: g * .8 + (bodyLayout(text, b, max).lines.length - 1) * lh };
  } finally { [state.text, state.textGroesse] = merk; }
}
function feuerTextZeichnen(s, y, a = 1) {
  if (!s || a <= 0) return;
  const m = matrix(); ctx.save(); ctx.globalAlpha *= a;
  if (!dry) { const o = y - s.g * .8 - 50, u = y - s.g * .8 + s.hoch + 70, l = ctx.createLinearGradient(0, o, 0, u); for (const [v, d] of [[0, 0], [.3, .5], [.7, .5], [1, 0]]) l.addColorStop(v, `rgba(3,5,26,${d})`); ctx.fillStyle = l; ctx.fillRect(0, o, W, u - o); }   // weicher dunkler Grund
  font(s.gewicht, s.g, 'text'); ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(3,5,26,.95)'; ctx.shadowBlur = 22 * Math.hypot(m[0], m[1]);
  bodyBlock(s.text, PAD, y, s.b, s.lh, s.max, 'center', true); spill = feuerOhneNaht(spill); ctx.restore();
}
// ---- Lage eines Fotos ----
// Überschrift, Foto und Text untereinander in der freien Zone; das Foto wird nur kleiner, wenn beides sonst nicht passt.
// { x, y (Mitte), w, h, form, kopf, ky, s (Text), ty }
function feuerLage(i, kopf, text, form, w) {
  const hy = kl(H / 1920, .35, 1), img = photo(i), oben = SAFE_TOP, unten = feuerUnten(), frei = unten - oben, gr = FEUER_GROESSE[w.groesse].form;
  const k = feuerSatz(kopf, [[124 * hy, 1], [92 * hy, 2], [66 * hy, 3]], .3 * frei), kh = k ? k.hoch + 40 + .25 * k.g : 0;
  const s = feuerText(text, Math.max(50, Math.min(.3 * H + mehrHoch(), frei - kh - 60 - 260 * hy))), th = s ? s.hoch + 60 : 0, platz = Math.max(110, frei - mehrHoch() - kh - th);
  let b, h;
  if (form !== 'feld') { [b, h] = formMass(form, Math.min(gr, 1000), Math.min(gr, platz)); if (formMass(form, 1, 1)[0] === 1 && formMass(form, 1, 1)[1] === 1) b = h = Math.min(b, h); }
  else if (w.groesse === 'gross') { b = 1000; h = Math.min(1130, platz); }
  else { const v = stapelSeiten(img); h = Math.min(960 / v, 1080, platz) * (w.groesse === 'klein' ? .7 : 1); b = h * v; }
  const y = Math.max(oben + kh + h / 2, Math.min(850 * H / 1920, unten - th - h / 2));
  return { x: W / 2, y, w: b, h, form, kopf: k, ky: k ? y - h / 2 - 40 - .25 * k.g - (k.zeilen.length - 1) * k.lh : 0, s, ty: s ? y + h / 2 + 60 + s.g * .8 : 0 };
}
const feuerKopf = (i, w, o) => { const k = o.kopf ? o.kopf(i) : null; return k != null ? String(k) : w.monate && o.datum ? feuerMonat(o.datum(i)) : ''; };
const feuerForm = (i, w, o) => { const f = o.form && o.form(i); return istForm(f) ? f : feuerFormen(i + 1, w)[i]; };
// Vorschlag für den Ausschnitt, der die Gesichter (Anteile des Fotos, wie personenerkennung) in die Mitte der Form rückt: { fx, fy, zoom } oder
// null. Wie das Zeichnen in messen() bzw. umgebung() aufrufen; form = Kennung (fehlt = nach den Einstellungen)
function feuerAusschnitt(i, gesichter, form) {
  const img = photo(i), g = (Array.isArray(gesichter) ? gesichter : []).filter(q => q && q.b > 0 && q.h > 0); if (!img || !g.length) return null;
  const w = feuerWerte(state.feuer), l = feuerLage(i, '', '', istForm(form) ? form : feuerForm(i, w, {}), w), s = Math.max(l.w / img.width, l.h / img.height);
  const mitte = (k, d) => (Math.min(...g.map(q => q[k])) + Math.max(...g.map(q => q[k] + q[d]))) / 2, f = (m, ganz, sicht) => ganz - sicht < .5 ? 50 : Math.round(kl((m * ganz - sicht / 2) / (ganz - sicht)) * 1000) / 10;
  return { fx: f(mitte('x', 'b'), img.width, l.w / s), fy: f(mitte('y', 'h'), img.height, l.h / s), zoom: 1 };
}
// ---- Kleine Fassung je Foto (mit Stickern und Masken): Farben der Rakete, Glitzer, Ziffern ----
const feuerUmriss = l => l.form === 'feld' ? roundRect(-l.w / 2, -l.h / 2, l.w, l.h, Math.min(26, l.w * .42, l.h * .42)) : formPfad(l.form, l.w, l.h);
// Drei Quadrate in der kleinen Fassung b × h, die ganz in der Form liegen: möglichst groß, links unten, in der Mitte und rechts oben. Was die Form
// im großen Foto wegschneidet, taucht so auch in den Ziffern und der Jahreszahl nie auf. Je Form und Größe gemerkt
const feuerPlatzMerk = new Map();
function feuerPlaetze(l, b, h) {
  const nr = [l.form, Math.round(l.w), Math.round(l.h), b, h].join(); if (feuerPlatzMerk.has(nr)) return feuerPlatzMerk.get(nr);
  const c = landFlaeche(b, h), merk = ctx; let d;
  ctx = c.getContext('2d', { willReadFrequently: true }); try { ctx.scale(b / l.w, h / l.h); ctx.translate(l.w / 2, l.h / 2); feuerUmriss(l); ctx.fill(); d = ctx.getImageData(0, 0, b, h).data; } finally { ctx = merk; }
  const g = new Uint16Array(b * h), max = Math.max(3, Math.floor(Math.min(b, h) * .8)), ziele = [[0, h], [b / 2, h / 2], [b, 0]], best = [null, null, null];
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {              // g = Kante des größten Quadrats mit der Ecke rechts unten hier
    const j = y * b + x; if (d[j * 4 + 3] < 255) continue; g[j] = x && y ? 1 + Math.min(g[j - 1], g[j - b], g[j - b - 1]) : 1;
    const s = Math.min(max, g[j] - 2); if (s < 1) continue; const mx = x - s / 2, my = y - s / 2;
    ziele.forEach(([zx, zy], k) => { const w = s - .15 * Math.hypot(mx - zx, my - zy); if (!best[k] || w > best[k].w) best[k] = { w, x: x - s, y: y - s, s }; });
  }
  if (feuerPlatzMerk.size > 200) feuerPlatzMerk.clear(); feuerPlatzMerk.set(nr, best); return best;
}
function feuerKlein(i, l, o) {
  const img = photo(i), nr = JSON.stringify([l.form, l.w, l.h, l.x, l.y, W, H, state.fit, state.fx, state.fy, img && [img.width, img.height], img && lage && lage.ausschnitt(img), !!o.drauf, o.stand == null ? '' : String(o.stand)]);
  let r = feuerMerk.bild[i]; if (r && r.nr === nr && r.img === img) return r;
  const k = 240 / Math.max(l.w, l.h), c = landFlaeche(l.w * k, l.h * k), merk = [ctx, lage, anim]; r = feuerMerk.bild[i] = { nr, img, c, ton: FEUER_GOLD, felder: null, kacheln: feuerPlaetze(l, c.width, c.height) };
  try {
    ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingQuality = 'high'; ctx.scale(c.width / l.w, c.height / l.h); ctx.translate(l.w / 2 - l.x, l.h / 2 - l.y); anim = null; if (lage) lage = Object.assign({}, lage, { nummer: () => null });
    ctx.translate(l.x, l.y); feuerUmriss(l); ctx.clip(); ctx.translate(-l.x, -l.y); ctx.fillStyle = '#ffc94d'; ctx.fillRect(l.x - l.w / 2, l.y - l.h / 2, l.w, l.h);   // nur, was auch im großen Foto zu sehen ist
    if (img) { const f = state.fit === 'contain' && l.form === 'feld' ? contain : cover; f(img, l.x - l.w / 2, l.y - l.h / 2, l.w, l.h); if (o.drauf) { ctx.save(); o.drauf(ctx, i); ctx.restore(); } }
  } finally { [ctx, lage, anim] = merk; }
  try {                                                              // kräftige, unterschiedliche Farben, hell genug für den Nachthimmel
    const z = landFlaeche(14, 10).getContext('2d', { willReadFrequently: true }); z.drawImage(c, 0, 0, 14, 10); const d = z.getImageData(0, 0, 14, 10).data, farben = [], t = [];
    for (let j = 0; img && j < d.length; j += 4) { const [a, b, e] = [d[j] / 255, d[j + 1] / 255, d[j + 2] / 255], x = Math.max(a, b, e), m = x - Math.min(a, b, e); if (m) farben.push([60 * (x === a ? ((b - e) / m + 6) % 6 : x === b ? (e - a) / m + 2 : (a - b) / m + 4), m / x * Math.sqrt(x)]); }
    farben.sort((a, b) => b[1] - a[1]); for (const [h] of farben) if (t.length < 2 && t.every(v => Math.abs((v - h + 540) % 360 - 180) > 38)) t.push(h);
    if (t.length) r.ton = [...t.map(h => `hsl(${h | 0},100%,66%)`), `hsl(${t[0] | 0},100%,88%)`];
  } catch (_) { /* fremde Bilder lassen sich nicht lesen: Gold */ }
  return r;
}
// Foto in kleine Stücke zerlegen: Ort, Farbe und wann das Stück zu Glitzer wird, abwechselnd von links und von rechts
function feuerStuecke(r, i, l) {
  if (r.felder) return r.felder;
  const k = Math.sqrt(l.w * l.h / FEUER.stuecke), nx = Math.max(4, Math.round(l.w / k)), ny = Math.max(4, Math.round(l.h / k)), f = { nx, ny, stueck: [], zeit: new Float32Array(nx * ny), maske: landFlaeche(nx, ny) }, merk = ctx, Z = feuerZ;
  const lies = nur => {                                              // nur: bloß die Form (für fremde Bilder)
    const z = landFlaeche(nx, ny).getContext('2d', { willReadFrequently: true }); ctx = z; ctx.imageSmoothingQuality = 'high'; ctx.scale(nx / l.w, ny / l.h); ctx.translate(l.w / 2, l.h / 2);
    try { if (l.form !== 'feld') { formPfad(l.form, l.w, l.h); ctx.clip(); } if (nur) { ctx.fillStyle = '#ffd98a'; ctx.fillRect(-l.w / 2, -l.h / 2, l.w, l.h); } else ctx.drawImage(r.c, -l.w / 2, -l.h / 2, l.w, l.h); return z.getImageData(0, 0, nx, ny).data; } finally { ctx = merk; }
  };
  let d; try { d = lies(false); } catch (_) { d = lies(true); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const j = y * nx + x, o = j * 4, m = o + i * 7919, u = (x + .5) / nx - .5, v = (y + .5) / ny - .5, t = f.zeit[j] = Z(m, 1) * .3 + (i % 2 ? .5 - u : u + .5) * .3; if (d[o + 3] < 128) continue;
    const e = Math.min(2.2, 235 / Math.max(60, d[o], d[o + 1], d[o + 2])), q = a => Math.min(255, Math.round(d[o + a] * e / 12) * 12);   // wenige Farbtöne, das spart Zeit
    f.stueck.push({ u: u * l.w, v: v * l.h, farbe: `rgb(${q(0)},${q(1)},${q(2)})`, t, x: (Z(m, 2) - .5) * 230, y: -40 - Z(m, 3) * 130, g: 3 + Z(m, 4) * 8, p: Z(m, 5) * 6.3 });
  }
  f.stueck.sort((a, b) => a.farbe < b.farbe ? -1 : a.farbe > b.farbe ? 1 : 0); return r.felder = f;
}
// ---- Feuerwerk: q = Sekunden seit dem Platzen ----
const feuerAus = x => 1 - Math.pow(1 - x, 3.2);
function feuerFunken(x, y, q, weit, ton, s, n = 96, lang = 1.9) {
  if (q < 0 || q > lang) return; const Z = feuerZ, k = q / lang, a = Math.pow(1 - k, 1.3), weide = Z(s, 90) > .62, fall = (weide ? 330 : 190) * weit / 520, kv = Math.max(0, k - (weide ? .17 : .09)), r0 = 1 - Math.exp(-3.6 * kv), r1 = 1 - Math.exp(-3.6 * k), f0 = fall * kv * kv, f1 = fall * k * k;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let f = 0; f < ton.length; f++) {
    ctx.beginPath();
    for (let i = f; i < n; i += ton.length) {
      if (k > .55 && Z(i, s + Math.floor(q * 14)) > .55) continue;
      const w = i / n * 6.283 + Z(i, s) * .12, v = weit * (i % 4 ? .72 + Z(i, s + 1) * .32 : .38 + Z(i, s + 2) * .2), c = Math.cos(w) * v, d = Math.sin(w) * v; ctx.moveTo(x + c * r0, y + d * r0 + f0); ctx.lineTo(x + c * r1, y + d * r1 + f1);
    }
    ctx.strokeStyle = ton[f]; if (a > .16) { ctx.globalAlpha = a * .28; ctx.lineWidth = 15; ctx.stroke(); } ctx.globalAlpha = a; ctx.lineWidth = 4.5; ctx.stroke();
  }
  if (q < .22) { const r = weit * .55 * (1 - q / .4), l = ctx.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, `rgba(255,255,245,${1 - q / .22})`); l.addColorStop(1, 'rgba(255,240,200,0)'); ctx.globalAlpha = 1; ctx.fillStyle = l; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
  ctx.restore();
}
function feuerSchein(x, y, q, ton, st = .5, r = 1100) {                        // Himmel leuchtet kurz in der Farbe der Rakete
  if (q < 0 || q > 1.5) return; const l = ctx.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, ton); l.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = st * Math.pow(1 - q / 1.5, 2); ctx.fillStyle = l; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.restore();
}
function feuerRakete(x0, x1, y1, q, s) {                             // q = 0 … 1
  if (q <= 0 || q >= 1) return; const Z = feuerZ, ort = e => { const k = 1 - Math.pow(1 - e, 1.9); return [misch(x0, x1, k) + Math.sin(e * 9 + s) * 9, misch(H - 280, y1, k)]; };
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) { ctx.globalAlpha = (1 - i / 16) * .8; ctx.strokeStyle = i < 3 ? '#fff7da' : '#ffb347'; ctx.lineWidth = 11 - i * .55; ctx.beginPath(); ctx.moveTo(...ort(Math.max(0, q - i * .014))); ctx.lineTo(...ort(Math.max(0, q - (i + 1) * .014))); ctx.stroke(); }
  ctx.fillStyle = '#ffd58a'; for (let i = 0; i < 22; i++) { const e = q - .03 - Z(i, s) * .24; if (e < 0) continue; const [x, y] = ort(e), d = q - e; ctx.globalAlpha = kl(1 - d * 3.6); ctx.beginPath(); ctx.arc(x + (Z(i, s + 1) - .5) * 190 * d, y + 520 * d * d + d * 60, 3.2, 0, 7); ctx.fill(); }
  ctx.restore();
}
function feuerRahmen(form, b, h, ecken, ton) {                       // goldener Rand um (0, 0), dahinter Leuchten in der Farbe der Rakete
  const pfad = () => form === 'feld' ? roundRect(-b / 2, -h / 2, b, h, Math.min(ecken, b * .42, h * .42)) : formPfad(form, b, h), a = ctx.globalAlpha;
  pfad(); ctx.lineJoin = 'round'; ctx.strokeStyle = ton; for (const v of [78, 56, 36]) { ctx.globalAlpha = a * .13; ctx.lineWidth = v; ctx.stroke(); }
  ctx.globalAlpha = a; ctx.strokeStyle = '#fff3d2'; ctx.lineWidth = 16; ctx.stroke(); return pfad;
}
// Foto i im Film, q = Sekunden seit dem Platzen: öffnet sich aus den Funken, steht, verglitzert
function feuerFoto(p, i, l, q, D, ton, o) {
  const Z = feuerZ, auf = feuerAus(kl(q / .5)), fort = q - D - .1, weg = kl(fort / .45); if (q < 0 || fort > 1.5) return;
  const s = misch(.04, 1, auf) * (1 + .03 * kl(q / D)) * (1 + .02 * kl(fort)), b = l.w * s, h = l.h * s, ecken = misch(.5 * Math.min(b, h), 26, kl(auf * 1.3 - .3)), drauf = z => { if (o.drauf && photo(i)) { z.save(); z.translate(-l.x, -l.y); o.drauf(z, i); z.restore(); } };
  if (fort < .65) {
    ctx.save(); ctx.translate(l.x, l.y); ctx.save(); ctx.globalAlpha = 1 - weg; const pfad = feuerRahmen(l.form, b, h, ecken, ton); ctx.restore();
    if (fort <= 0) {
      ctx.save(); ctx.scale(s, s); inForm(p, i, l.form, l.w, l.h, ecken / s, 0); drauf(ctx); ctx.restore();
      const hell = kl(1 - q / .45); if (hell) { pfad(); ctx.fillStyle = `rgba(255,250,230,${hell})`; ctx.fill(); }
    } else {                                                         // Stück für Stück weg: eine kleine Maske, ein Punkt je Stück
      const f = feuerStuecke(feuerKlein(i, l, o), i, l), z = f.maske.getContext('2d'), d = z.createImageData(f.nx, f.ny); for (let j = 0; j < f.zeit.length; j++) if (f.zeit[j] > fort) d.data[j * 4 + 3] = 255; z.putImageData(d, 0, 0);
      const mal1 = maske => feuerFlaeche('foto', '', W, H, () => {
        ctx.translate(l.x, l.y); ctx.save(); ctx.scale(s, s); inForm(p, i, l.form, l.w, l.h, ecken / s, 0); drauf(ctx); ctx.restore();
        if (maske) { ctx.imageSmoothingEnabled = false; ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(f.maske, -b / 2, -h / 2, b, h); } else { ctx.globalCompositeOperation = 'destination-out'; ctx.fillRect(-b / 2, -h / 2, b, h); }
      });
      ctx.translate(-l.x, -l.y); if (o.drauf && weg < 1) { const c = mal1(false); ctx.save(); ctx.globalAlpha = 1 - weg; ctx.drawImage(c, 0, 0, W, H); ctx.restore(); }   // was neben dem Foto klebt, blendet aus
      ctx.drawImage(mal1(true), 0, 0, W, H);
    }
    ctx.restore();
    const da = kl((q - .25) / .25) * (1 - weg); feuerSchrift(l.kopf, l.ky, da); feuerTextZeichnen(l.s, l.ty, da);
  }
  ctx.save(); ctx.translate(l.x, l.y); ctx.globalCompositeOperation = 'lighter';
  if (auf > .95 && weg < 1) {                                        // Funkeln am Rand
    const um = l.form === 'feld' ? [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]] : formUmrisse(l.form)[0]; ctx.strokeStyle = '#fff6d6'; ctx.lineWidth = 3;
    for (let j = 0; j < 34; j++) {
      const g = Math.pow(Math.max(0, Math.sin(q * 5 + Z(j, i + 60) * 6.3)), 5) * (1 - weg); if (g < .08) continue;
      const n = Z(j, i + 61) * um.length, a = um[Math.floor(n)], e = um[(Math.floor(n) + 1) % um.length], u = misch(a[0], e[0], n % 1) * b, v = misch(a[1], e[1], n % 1) * h;
      ctx.globalAlpha = g; ctx.beginPath(); ctx.moveTo(u - 15 * g, v); ctx.lineTo(u + 15 * g, v); ctx.moveTo(u, v - 15 * g); ctx.lineTo(u, v + 15 * g); ctx.stroke();
    }
  }
  if (fort > 0) for (const e of feuerStuecke(feuerKlein(i, l, o), i, l).stueck) {   // Glitzer in den Farben des Fotos
    const a = fort - e.t; if (a <= 0 || a > .9) continue; const k = a / .9, f = Math.abs(Math.sin(a * 13 + e.p)), al = (1 - k * k) * (.35 + .65 * f); if (al < .05) continue;
    const u = e.u * s + e.x * k, v = e.v * s + e.y * k + 300 * k * k, g = e.g * (1 - k * .6) * (.55 + f * .75); ctx.globalAlpha = al; ctx.fillStyle = f > .975 || a < .03 ? '#fffbe8' : e.farbe;
    if (e.g > 9.3) { const r = g * 1.7, n = g * .35; ctx.beginPath(); ctx.moveTo(u, v - r); ctx.lineTo(u + n, v - n); ctx.lineTo(u + r, v); ctx.lineTo(u + n, v + n); ctx.lineTo(u, v + r); ctx.lineTo(u - n, v + n); ctx.lineTo(u - r, v); ctx.lineTo(u - n, v - n); ctx.fill(); } else ctx.fillRect(u - g / 2, v - g / 2, g, g);
  }
  ctx.restore();
}
// Quadrat aus der kleinen Fassung, k = 0, 1, 2: links unten, Mitte, rechts oben
function feuerKachel(r, k, x, y, g) { const q = r.kacheln[k]; if (q) ctx.drawImage(r.c, q.x, q.y, q.s, q.s, x, y, g, g); else { ctx.fillStyle = '#ffc94d'; ctx.fillRect(x, y, g, g); } }
function feuerZahl(n, q, klein) {                                    // Zahl des Countdowns, mit Fotos gefüllt
  const s = misch(1.5, 1, feuerAus(kl(q / .22))) * (1 + q * .04), a = kl(q / .1) * kl((.88 - q) / .14); if (a <= 0) return;
  const oben = SAFE_TOP - 30, unten = feuerUnten(), B = 900, hoch = Math.min(1125, unten - oben), y = kl(880 * H / 1920, oben + hoch / 2, unten - hoch / 2), g = hoch * 1.04;
  const c = feuerFlaeche('ziffer', '', B, hoch + 40, () => {
    const h = hoch + 40, z = Math.max(B / 4, h / 5) + 1; for (let i = 0; i < 20; i++) feuerKachel(klein((i * 5 + n * 7)), i % 3, (i % 4) * (z - 1), Math.floor(i / 4) * (z - 1), z);
    ctx.globalCompositeOperation = 'destination-in'; ctx.textAlign = 'center'; font(800, g, 'head'); const m = ctx.measureText(n); ctx.fillText(n, B / 2, h / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  });
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, y); ctx.scale(s, s); font(800, g, 'head'); ctx.textAlign = 'center'; ctx.lineJoin = 'round'; const m = ctx.measureText(n), b = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.strokeStyle = '#ffc94d'; for (const v of [90, 62, 40]) { ctx.globalAlpha = a * .14; ctx.lineWidth = v; ctx.strokeText(n, 0, b); } ctx.globalAlpha = a; ctx.strokeStyle = '#ffe7ae'; ctx.lineWidth = 20; ctx.strokeText(n, 0, b); ctx.drawImage(c, -B / 2, -(hoch + 40) / 2, B, hoch + 40); ctx.restore();
}
const FEUER_ZIFFER = ['01110100011000110001100011000101110', '00100011000010000100001000010001110', '01110100010000100010001000100011111', '11110000010000101110000010000111110', '00010001100101010010111110001000010', '11111100001111000001000011000101110', '01110100001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010000101110'];
// Felder der Jahreszahl zwischen oben und unten, zwei mal zwei Ziffern oder (auf niedrigen Seiten) alle nebeneinander: { c (Abstand), ziel: [{ x, y }] }
function feuerJahrFelder(jahr, oben, unten) {
  const hoch = Math.min(82, (unten - oben) / 15.2, 900 / 11.1), quer = Math.min(82, (unten - oben) / 7, 900 / 23.3), neben = quer > hoch, c = Math.max(hoch, quer), sp = neben ? 4 : 2, zl = 4 / sp, dx = c * 6.1, dy = c * 8.2;
  const x0 = (W - (sp - 1) * dx - 5 * c) / 2, y0 = (oben + unten - (zl - 1) * dy - 7 * c) / 2, ziel = [];
  String(jahr).split('').forEach((d, n) => [...FEUER_ZIFFER[d]].forEach((p, i) => { if (p === '1') ziel.push({ x: x0 + (n % sp) * dx + (i % 5) * c, y: y0 + Math.floor(n / sp) * dy + Math.floor(i / 5) * c }); }));
  return { c, ziel };
}
function feuerFinale(m, w, plan, jahr, klein, ton) {                 // m = Sekunden seit Mitternacht
  const Z = feuerZ, unten = feuerUnten(), hy = kl(H / 1920, .35, 1), fertig = plan.n || 1, frei = unten - SAFE_TOP;
  const g1 = feuerSatz(w.gruss.oben == null ? 'Frohes neues Jahr!' : w.gruss.oben, [[122 * hy, 1], [88 * hy, 2], [62 * hy, 3]], .2 * frei), g2 = feuerText(w.gruss.unten || '', .1 * frei), gh = (g1 ? g1.hoch + 50 * hy : 0) + (g2 ? g2.hoch + 34 * hy : 0);
  const { c, ziel } = feuerJahrFelder(jahr, SAFE_TOP - 20, unten - gh), k0 = c / 82, gl = kl((m - 1.7) / .7);
  if (gl) {                                                          // dunkler Grund mit goldenem Saum
    const pfad = r => { ctx.beginPath(); for (const o of ziel) ctx.rect(o.x - r, o.y - r, c + 2 * r, c + 2 * r); }; ctx.save(); ctx.fillStyle = '#ffb52e'; for (const r of [34, 26, 18]) { ctx.globalAlpha = gl * .13; pfad(r * k0); ctx.fill(); } ctx.globalAlpha = gl; ctx.fillStyle = '#050a26'; pfad(9 * k0); ctx.fill(); ctx.restore();
  }
  for (let j = 0; j < ziel.length; j++) {
    const o = ziel[j], k = (m - .1 - Z(j, 91) * .75) / 1.15; if (k <= 0) continue; const e = stufe(0, 1, k), r = (Z(j, 92) - .5) * 7 * (1 - e), x = misch(W / 2 + (Z(j, 93) - .5) * 220, o.x + c / 2, e) + Math.sin(e * Math.PI) * (Z(j, 94) - .5) * 620, y = misch(H - 160, o.y + c / 2, e) - Math.sin(e * Math.PI) * 160;
    const g = (c + 1) * misch(.45, 1, e) * (1 + .13 * Math.pow(Math.max(0, Math.sin(m * 3 - j * .35)), 12) * (k > 1 ? 1 : 0)), hell = kl(1.35 - k) * (k > .9 ? 1 : .25);
    ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.fillStyle = '#ffd976'; ctx.fillRect(-g / 2, -g / 2, g, g); feuerKachel(klein(j), Math.floor(j / fertig) % 3, -g / 2 + 5 * k0, -g / 2 + 5 * k0, g - 10 * k0);
    ctx.fillStyle = 'rgba(255,205,95,.2)'; ctx.fillRect(-g / 2, -g / 2, g, g); if (hell > 0) { ctx.fillStyle = `rgba(255,246,214,${hell})`; ctx.fillRect(-g / 2, -g / 2, g, g); } ctx.restore();
  }
  const a = kl((m - 2) / .6); if (a && gh) {
    const v = (1 - feuerAus(a)) * 50, o = unten - gh - 40, l = ctx.createLinearGradient(0, o, 0, H); l.addColorStop(0, 'rgba(3,5,26,0)'); l.addColorStop(.4, `rgba(3,5,26,${.7 * a})`); l.addColorStop(1, `rgba(3,5,26,${.75 * a})`); ctx.fillStyle = l; ctx.fillRect(0, o, W, H - o);
    ctx.save(); ctx.translate(0, v); if (g1) feuerSchrift(g1, unten - gh + 50 * hy + g1.g * .8, a); feuerTextZeichnen(g2, g2 ? unten - g2.hoch + g2.g * .8 : 0, a); ctx.restore();
  }
  if (m < .5) { ctx.fillStyle = `rgba(255,250,232,${Math.pow(1 - m / .5, 2)})`; ctx.fillRect(0, 0, W, H); }
}
function feuerFilm(p, w, o) {
  const plan = o.ablauf || feuerAblauf({ n: slots(FEUER.max), dauer: o.dauer, max: o.max, werte: w, text: o.text }), n = plan.n, t = kl(+o.t || 0, 0, plan.dauer), m = t - plan.mitte, jahr = w.jahr || feuerJahr(), L = [], hy = H / 1920, formen = feuerFormen(n, w);
  const text = i => String((o.text && o.text(i)) || ''), lagen = i => L[i] || (L[i] = feuerLage(i, feuerKopf(i, w, o), text(i), istForm(o.form && o.form(i)) ? o.form(i) : formen[i], w)), klein = j => { const i = n ? j % n : 0; return feuerKlein(i, lagen(i), o); };
  const ton = j => w.farbe === 'gold' ? FEUER_GOLD : w.farbe === 'bunt' || !n ? FEUER_BUNT[j % 5] : klein(j).ton; let i = -1; while (i < n - 1 && t >= plan.platzt[i + 1]) i++;
  ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); feuerHimmel();
  if (i >= 0) feuerSchein(lagen(i).x, lagen(i).y, t - plan.platzt[i], ton(i)[0]);
  if (m >= 0) for (let j = 0; j < 27; j++) { const q = m - j * .27, x = 110 + feuerZ(j, 81) * 860, y = (170 + feuerZ(j, 82) * 900) * hy; if (q < 0) break; if (q > 2.1) continue; if (j % 2) feuerSchein(x, y, q, ton(j)[0], .22, 700); feuerFunken(x, y, q, 330 + feuerZ(j, 83) * 330, ton(j), j + 200, 84, 2.1); }
  else for (let j = 0; j < 3; j++) feuerFunken([210, 860, 560][j], [640, 520, 900][j] * hy, t - .15 - j * .55, 190, FEUER_BUNT[j], j + 300, 48, 1.5);   // kleiner Auftakt in der Ferne
  feuerStadt(w.stadt); feuerSchnee(w.stadt, t);
  tauchGrund();
  const an = kl(((n ? plan.platzt[0] : plan.cd) + .1 - t) / .3);
  if (an) {                                                          // Auftakt: zwei Zeilen, als Block etwas über der Mitte
    const titel = state.title.trim(), a1 = w.anfang.oben == null ? (titel ? '' : 'Unser') : w.anfang.oben, a2 = w.anfang.unten == null ? titel || String(jahr - 1) : w.anfang.unten, h = feuerUnten() - SAFE_TOP, k = kl(hy, .35, 1);
    const s1 = feuerSatz(a1, [[130 * k, 1], [92 * k, 2], [70 * k, 4]], .25 * h), s2 = feuerSatz(a2, [[330 * k, 1], [190 * k, 1], [120 * k, 2], [84 * k, 5]], .5 * h), ab0 = s1 && s2 ? 60 * k : 0, hoch = (s1 ? s1.hoch : 0) + ab0 + (s2 ? s2.hoch : 0), y = Math.max(SAFE_TOP, SAFE_TOP + (h - hoch) * .42);
    if (s1) feuerSchrift(s1, y + s1.g * .8, an); if (s2) feuerSchrift(s2, y + (s1 ? s1.hoch + ab0 : 0) + s2.g * .8, an, '#ffd36b');
  }
  for (let j = Math.max(0, i - 1); j <= i; j++) if (t - plan.platzt[j] < plan.steht[j] + 1.6) feuerFoto(p, j, lagen(j), t - plan.platzt[j], plan.steht[j], ton(j)[0], o);
  for (let j = Math.max(0, i); j < Math.min(n, i + 2); j++) { const q = t - plan.platzt[j]; if (q < -.95 || q > 1.8) continue; const l = lagen(j); feuerRakete(200 + feuerZ(j, 85) * 680, l.x, l.y, q / .95 + 1, j); feuerFunken(l.x, l.y, q, 720 * Math.max(.6, hy), ton(j), j + 100, 132, 1.8); }
  if (w.countdown && t >= plan.cd && m < 0) { const z = Math.min(2, Math.floor((t - plan.cd) / .9)), q = t - plan.cd - z * .9; feuerFunken(W / 2, 880 * hy, q, 760, ton(z), z + 400, 120, 1.5); feuerZahl(3 - z, q, klein); }
  if (m >= 0) feuerFinale(m, w, plan, jahr, klein, ton);
  const g = matrix(); ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 10 * Math.hypot(g[0], g[1]); footerLine(p, '#ffffff'); ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
  const zu = kl((t - plan.dauer + .6) / .55); if (zu) { ctx.fillStyle = `rgba(5,10,38,${zu})`; ctx.fillRect(0, 0, W, H); }
  if (m < 0) for (let j = 0; j < n; j++) { const r = feuerMerk.bild[j]; if (!r || r.img !== photo(j)) { klein(j); break; } }   // je Bild ein Foto vorbereiten, damit es zum Countdown nicht hakt
  ctx.restore();
}
function feuerwerk(p) {
  const w = feuerWerte(state.feuer), o = anim && anim.feuer || null; tplInk = '#ffffff';
  if (o && o.t != null) {
    const merk = [lage, moreFollows]; moreFollows = false;           // wie beim Fotostapel: Der Film meldet keine Felder
    if (lage) lage = Object.assign({}, lage, { nummer: () => null });
    try { if (!dry) feuerFilm(p, w, o); } finally { [lage, moreFollows] = merk; }
    spill = ''; titelRest = null; return;
  }
  const q = o || {}, i = q.gross != null ? Math.max(0, q.gross | 0) : 0, eigen = !!(q.kopf || q.datum), kopf = eigen ? feuerKopf(i, w, q) : i ? '' : state.title, l = feuerLage(i, kopf, state.text, feuerForm(i, w, q), w);
  if (!dry) {
    feuerHimmel(); const ton = w.farbe === 'gold' ? FEUER_GOLD : w.farbe === 'bunt' || !photo(i) ? FEUER_BUNT[i % 5] : feuerKlein(i, l, { stand: q.stand, drauf: q.drauf }).ton;
    feuerSchein(l.x, l.y, .35, ton[0]); feuerFunken(l.x, l.y, .75, 720, ton, i + 100, 132, 1.8); feuerStadt(w.stadt); feuerSchnee(w.stadt, 1); tauchGrund();
    ctx.save(); ctx.translate(l.x, l.y); feuerRahmen(l.form, l.w, l.h, 26, ton[0]); ctx.restore();
  }
  ctx.save(); ctx.translate(l.x, l.y); ctx.imageSmoothingQuality = 'high'; inForm(p, i, l.form, l.w, l.h, 26, 0); ctx.restore();
  spill = ''; titelRest = !eigen && !i && l.kopf ? '' : null; feuerSchrift(l.kopf, l.ky); feuerTextZeichnen(l.s, l.ty); footerLine(p, '#ffffff');
}
const MULTI = { pinboard: 6, scrapbook: 4, shapes: 7, blaettern: 4, fotostapel: STAPEL.max, eintauchen: 60, feuerwerk: FEUER.max };      // Vorlagen mit wählbarer Fotozahl (bis …)
const FREI = ['polaroid', 'pinboard', 'scrapbook', 'blaettern'];      // Vorlagen mit losen Teilen, frei anordenbar (ab 1.8.0, teileZeichnen)
const need = (tpl, n) => isLay(tpl) ? (layOf(tpl) ? layOf(tpl).photos.length : 1) : tpl === 'collage' || tpl === 'show' ? n : MULTI[tpl] ? Math.max(1, Math.min(n, MULTI[tpl])) : ({ film: 3, compare: 2, quote: 0, countdown: 0 })[tpl] ?? 1;

  var api = {
    VERSION: VERSION, ORDNER: ORDNER, wert: wert, einrichten: einrichten,
    TARGETS, mehrPlatz, MARK_W, MARK_URL_FONT, wasserzeichen, seite, umgebung, farbsatz, schriftenLaden, vorlageFuer, FREE_AFTER, teiltage,
    FONTS, fontOf, STYLES, PALETTES, BUILTIN, SHAPES, HEX, cleanStyle, styleData, LAYOUTS, isLay, layOf, LAY_GEN, cleanLayout, drawLayout, buildLayout, T, COLLAGES, rowsLayout,
    COLLAGE, COLLAGE_GRUND, COLLAGE_ORDNUNG, COLLAGE_ANTEIL, COLLAGE_MIN, COLLAGE_EINS, collageListe, cleanCollage, cleanCollageVorlage, collageAusVorlage, collageAusLayout, collageBaum, collageVierecke, FORMEN, collagePlaetze: blaetterVon, ZEICHEN: Object.keys(ZEICHEN), istForm, formSvg, COLLAGE_FORMEN_AB, collageFormen, collageEintragVon, collageSchema, collageTeilen, collageHerausnehmen, collageGrund, linieVerschieben, grenzeVerschieben, COLLAGE_TITELPLATZ,
    GROESSE, schriftGroesse, titelgrossUmrechnen,
    fam, needFont, font, wrap, textBlock, clampBlock, ABBR, sentEnd, bodyLayout, bodyBlock, isDark, oneLine, bgGradient, mischen, lesbar, stilGrund, stilPapier, deco, roundRect, cover, contain, place, placeholder, collageCells, footerLine,
    feldBei, ausschnittVerschieben, messen, teileZeichnen, FREI,
    TEMPLATES, seeded, slots, pin, tape,
    countdownInfo, MULTI, need,
    BLATT, BLATT_ANORD, blattRand, blattWerte, blattExtra, blattAblauf, umblaettern, blattFlug, papierFarben,
    LAND, LAND_FARBEN, LAND_AUFTRITT, LAND_LICHT, landWerte, landExtra,
    STAPEL, STAPEL_TISCH, STAPEL_WURF, stapelWerte, stapelAblauf, stapelExtra, stapelLeeren,
    TAUCH, TAUCH_ART, TAUCH_FORM, TAUCH_TEMPO, tauchWerte, tauchAblauf, tauchExtra, tauchPunkte, tauchTippen, tauchLeeren,
    FEUER, FEUER_GROESSE, FEUER_FARBE, FEUER_FOLGE, FEUER_STADT, feuerWerte, feuerAblauf, feuerExtra, feuerFormen, feuerJahr, feuerMonat, feuerAusschnitt, feuerStadtDazu, feuerStadtWeg, feuerLeeren,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  wurzel.ImagicosmosVorlagen = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
