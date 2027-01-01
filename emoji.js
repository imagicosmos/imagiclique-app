// Imagiclique – Emoji (19.11.2026, Wunsch des Nutzers)
//  - Auswahl an Titel und Text: fügt das Emoji an der Schreibmarke ein (Blatt aus dem Baustein gestalten, Knöpfe [data-emo]).
//  - Emoji-Sticker auf dem Bild: Gruppenwert stickers = [{ e, x, y, s, r, k }] – e Emoji, x/y Mitte in Anteilen der Bildfläche,
//    s Größe in Anteilen der Bildbreite, r Drehung in Grad, k Nummer des Bilds in der Gruppe (slidesList().key).
//    Gezeichnet in paint() über der Vorlage (stickersDraw), im eigenen Video in der Ebene (clipOverlay). Verschieben durch
//    Ziehen in der Vorschau über den Baustein vorschau („Sticker“); bei eigenen Videos Ziehen (stickerHit), ✕ zum Entfernen (stickerMarke) und Regler im Thema Sticker. Die Liste wird nie verändert,
//    sondern immer ersetzt (die Vorgabe [] in DEFAULTS teilen sich die Gruppen).
//  - Bewegte Sticker (sticker-anim.js) stehen mit a statt e in derselben Liste; im Blatt „Sticker“ vorn als eigene Gruppen.
// Diese Datei wird vor dem Hauptskript geladen und greift erst zur Laufzeit auf dessen Namen zu.
// Emoji-Listen, „Zuletzt“ (Schlüssel imagiclique.emoji), das Blatt und das Zeichnen kommen seit 06.12.2026 aus dem Baustein gestalten 1.3.0
// (Karte #104, Schritt 3): G.stickerblatt, G.emojiZeichnen; gleiche Listen und Reihenfolge wie vorher hier.
let paintKey = 0;          // Nummer des Bilds, das paint() gerade zeichnet (setzt drawSlide)
let stSel = -1;            // gewählter Sticker (Index in state.stickers)
let stMarke = false;       // ✕ am gewählten Sticker in der Vorschau zeigen (nach Antippen, Ziehen, Hinzufügen)

// an der Schreibmarke eines Felds einfügen; das Feld meldet die Änderung wie beim Tippen (input)
function emojiInsert(feld, e) {
  const f = $(feld); if (!f) return;
  const a = f.selectionStart ?? f.value.length, b = f.selectionEnd ?? a;
  f.value = f.value.slice(0, a) + e + f.value.slice(b);
  f.selectionStart = f.selectionEnd = a + e.length;
  f.dispatchEvent(new Event('input', { bubbles: true }));
}

// ---- Sticker ----
const stickersOf = k => (state.stickers || []).map((s, i) => ({ s, i })).filter(o => (o.s.k || 0) === k);
function stickersDraw(key) {
  if (dry) return;
  const an = flowCache && flowCache.sticker, alle = an && an.quelle === state.stickers ? an.liste : state.stickers || [];   // Fotostapel: Lage am Foto nachgerechnet (stapelAnker)
  const list = alle.filter(s => (s.k || 0) === key);
  list.forEach(s => {
    const size = Math.max(20, s.s * W);
    ctx.save(); ctx.translate(s.x * W, s.y * H); ctx.rotate((s.r || 0) * Math.PI / 180);
    if (s.a) {                                                 // bewegter Sticker (sticker-anim.js), Zeit aus stickerT
      ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = size * .04; ctx.shadowOffsetY = size * .015;
      stickerAnimZeichnen(ctx, s.a, size, stickerBewegt() ? stickerT : null); ctx.restore(); return;
    }
    G.emojiZeichnen(ctx, s.e, size); ctx.restore();
  });
}
function stickersSet(list) { state.stickers = list; stUI(); persist(); render(); animVorschau(); }
function stickerAdd(e) {                                       // e: Emoji oder { a } für einen bewegten Sticker
  if (istMaske(e)) return maskeAdd(e.a);
  const k = isClip() ? 0 : viewIdx, n = stickersOf(k).length;
  const neu = Object.assign(typeof e === 'string' ? { e } : { a: e.a }, { x: .5 + ((n % 3) - 1) * .18, y: .42 + Math.floor(n / 3) % 3 * .1, s: typeof e === 'string' ? .2 : .28, r: 0, k });
  stSel = (state.stickers || []).length; stMarke = isClip();
  stickersSet([...(state.stickers || []), neu]);
  const gross = typeof stickerBearbeiten === 'function' && stickerBearbeiten(stSel);   // große Vorschau mit „Sticker“ (seit 23.11.2026)
  toast(neu.a ? (isClip() ? 'Sticker gesetzt. Über einem eigenen Video steht er still.' : 'Sticker gesetzt – er bewegt sich in Vorschau, Diashow und Video. Ein Bild damit wird als kurzes Video geteilt.')
    : gross ? 'Sticker gesetzt – ziehen verschiebt ihn, gelber Punkt: Größe, weißer Kreis: drehen.' : 'Sticker gesetzt – in der Vorschau an die richtige Stelle ziehen.', 4500);
}
// ---- Masken für Gesichter (Karte #229) ----
// Ein Tipp setzt die Maske auf das größte Gesicht ohne Maske; haben alle eine, wird die zuletzt gewählte ausgetauscht (so lassen sich
// Masken durchprobieren). Gesucht wird im fertigen Bild, wie es zu sehen ist (ohne Sticker und Logo): Ausschnitt, Bearbeitung, Drehung und Vorlage
// sind darin schon enthalten. Der Baustein personenerkennung läuft auf dem Gerät und liefert mit { augen: true } die Lage der Augen;
// gemerkt wird sie nur, solange dasselbe Bild offen ist (maskenBild), nie gespeichert.
let maskenBild = null, maskenKette = Promise.resolve();
const maskenBildKey = () => [state.cur, viewIdx, state.tpl, state.photos.map(p => p.id).join()].join('|');
function maskeAdd(a) { return maskenKette = maskenKette.then(() => maskeSetzen(a)).catch(e => { console.warn('Maske', e); toast('Die Maske ließ sich nicht setzen. Tippe sie bitte noch einmal an.'); }); }
// das gezeigte Bild ohne Sticker und Logo auf eine eigene Fläche
function maskenGrund(sl) {
  const c = document.createElement('canvas'), ink = tplInk; c.width = W; c.height = H;
  animOhneOben = true;
  try { drawSlide(sl, 1, c.getContext('2d')); } finally { animOhneOben = false; tplInk = ink; }
  return c;
}
// → Gesichter des gezeigten Bilds als [{ x, y, s, r }] (Lage einer Maske in den Maßen eines Stickers), größte zuerst; null = Bild gewechselt
async function maskenGesichter() {
  const sl = slidesList()[viewIdx], PE = window.ImagicosmosPersonenErkennung; if (!sl || !PE) return [];
  const bild = maskenGrund(sl), klein = document.createElement('canvas'); klein.width = 36; klein.height = 64;
  klein.getContext('2d').drawImage(bild, 0, 0, 36, 64); const merkmal = klein.toDataURL();   // gleiches Bild: nicht noch einmal suchen
  if (maskenBild && maskenBild.merkmal === merkmal) return maskenBild.liste;
  const wo = maskenBildKey(); toast('Suche Gesichter …', 15000);
  const erk = await PE.erkennen(bild, { augen: true });
  if (maskenBildKey() !== wo) return null;
  const liste = ((erk && erk.gesichter) || []).filter(g => g.augen && !g.kopf).map(g => {
    const [p, q] = g.augen.map(([x, y]) => [x * W, y * H]), l = STK.maskeAuf(p, q, g.b * W);
    return { x: l.x / W, y: l.y / H, s: Math.max(.04, l.groesse / W), r: Math.round(l.drehung * 10) / 10 };
  }).sort((p, q) => q.s - p.s);
  if (sl.gross != null && sl.tpl === 'fotostapel') {
    const rand = await maskenAmRand(sl, liste, PE); if (maskenBildKey() !== wo) return null;
    liste.push(...rand);
  }
  maskenBild = { merkmal, liste };
  return liste;
}
// Fotostapel: Das große Hochfoto füllt den Bildschirm und ist an den Seiten abgeschnitten, auf dem Stapel und dem Tisch ist mehr davon zu sehen.
// Gesichter, die nur dort zu sehen sind, bekommen auch eine Maske; sie liegt im großen Bild neben dem Rand (Lage wie in stapelAnker).
async function maskenAmRand(sl, da, PE) {
  const feld = felderVon(sl)[0], p = stapelFoto(sl); if (!feld || !p || state.fit === 'contain') return [];
  const [x0, y0, breit] = fotoLage(feld), cv = p.cv, k = breit / cv.width, xs = feld.ecken.map(e => e[0]), ys = feld.ecken.map(e => e[1]), L = Math.min(...xs), R = Math.max(...xs), O = Math.min(...ys), U = Math.max(...ys);
  if (x0 > L - 2 && y0 > O - 2 && x0 + breit < R + 2 && y0 + cv.height * k < U + 2) return [];
  const a = (state.aus && state.aus[p.id]) || {}, form = Math.max(.5, Math.min(2, cv.width / cv.height)), m = Math.max(form / cv.width, 1 / cv.height) * (a.zoom > 1 ? a.zoom : 1);   // Ausschnitt auf dem Abzug (stapelLage im Baustein)
  const b = form / m, h = 1 / m, l = (cv.width - b) * (a.fx != null ? a.fx : state.fx) / 100, o = (cv.height - h) * (a.fy != null ? a.fy : state.fy) / 100;
  const erk = await PE.erkennen(cv, { augen: true });
  return ((erk && erk.gesichter) || []).filter(g => g.augen && !g.kopf).map(g => {
    const [u, v] = g.augen.map(([x, y]) => [x0 + x * breit, y0 + y * cv.height * k]), q = STK.maskeAuf(u, v, g.b * breit), px = (q.x - x0) / k, py = (q.y - y0) / k, halb = q.groesse / k / 2;
    if (px + halb < l || px - halb > l + b || py + halb < o || py - halb > o + h) return null;   // auch auf dem Abzug nicht zu sehen
    return { x: q.x / W, y: q.y / H, s: Math.max(.04, q.groesse / W), r: Math.round(q.drehung * 10) / 10, rand: q.x < L || q.x > R || q.y < O || q.y > U };
  }).filter(g => g && !da.some(d => Math.hypot((d.x - g.x) * W, (d.y - g.y) * H) < Math.max(d.s, g.s) * W * .5)).sort((s, t) => t.s - s.s);
}
async function maskeSetzen(a) {
  // Fotostapel (Karte #232): Masken gehören aufs große Foto, von dort wandern sie im Stapel und im Flug mit; vom Stapelbild geht es zu Foto 1
  if (!isClip() && (slidesList()[viewIdx] || {}).stapel && state.photos.length) view(viewIdx + 1);
  const k = isClip() ? 0 : viewIdx, gesichter = isClip() ? [] : await maskenGesichter();
  if (!gesichter) { toast('Das Bild hat gewechselt. Tippe die Maske bitte noch einmal an.'); return; }
  const da = stickersOf(k).filter(o => istMaske(o.s)), nah = (s, g) => Math.hypot((s.x - g.x) * W, (s.y - g.y) * H) < g.s * W * .5;
  const frei = gesichter.filter(g => !da.some(o => nah(o.s, g)));
  if (gesichter.length && !frei.length) {                      // alle haben eine: die zuletzt gewählte austauschen
    const i = (da.find(o => o.i === stSel) || da[da.length - 1]).i;
    stickerChange(i, { a }); stSel = i; stickersSet(state.stickers); toast('Maske getauscht.'); return;
  }
  const n = da.length, neu = Object.assign({ a, x: .5 + [0, -.18, .18][n % 3], y: .42, s: .4, r: 0, k }, frei[0] || {}), amRand = neu.rand; delete neu.rand;
  stSel = (state.stickers || []).length; stMarke = isClip();
  stickersSet([...(state.stickers || []), neu]);
  if (frei.length > 1 && frei[1].rand) { toast('Maske sitzt. Am Rand ist noch ein Gesicht, zu sehen nur auf dem Stapel. Tippe noch einmal, dann bekommt es auch eine Maske.', 7000); return; }
  if (amRand) { toast('Maske sitzt auf dem Gesicht am Rand. Groß ist es abgeschnitten, auf dem Stapel siehst du die Maske.', 6000); return; }
  if (frei.length) { toast(frei.length > 1 ? 'Maske sitzt. Die nächste kommt aufs nächste Gesicht.' : 'Maske sitzt. Im Bild antippen: verschieben, Größe, drehen.', 4500); return; }
  if (typeof stickerBearbeiten === 'function') stickerBearbeiten(stSel);
  toast(isClip() ? 'Maske gesetzt. Über einem eigenen Video steht sie still und folgt dem Gesicht nicht.' : 'Kein Gesicht gefunden. Zieh die Maske an ihren Platz.', 4500);
}
function stickerChange(i, werte) {
  const l = (state.stickers || []).slice(), a = l[i]; if (!a) return; l[i] = Object.assign({}, a, werte);
  if (Math.abs(l[i].x - a.x) > 1e-4 || Math.abs(l[i].y - a.y) > 1e-4) { delete l[i].o; if (!istFilmTpl(state.tpl)) { delete l[i].p; delete l[i].f; delete l[i].b; } }   // von Hand verschoben: gehört dem Foto, auf dem sie jetzt liegt (stapelAnker)
  state.stickers = l;
}
// Treffer in der Vorschau: Index des obersten Stickers des gezeigten Bilds unter dem Punkt (Anteile der Fläche) oder -1
function stickerHit(fx, fy) {
  const k = isClip() ? 0 : viewIdx, list = stickersOf(k);
  for (let j = list.length - 1; j >= 0; j--) {
    const s = list[j].s, rx = s.s / 2 * 1.1, ry = rx * W / H;
    if (Math.abs(fx - s.x) <= rx && Math.abs(fy - s.y) <= ry) return list[j].i;
  }
  return -1;
}
function stUI() {
  const box = $('stklist'); if (!box) return;   // Sticker-Liste (nicht #stlist: das ist die Liste der Stile)
  const k = isClip() ? 0 : viewIdx, list = stickersOf(k);
  if (!list.some(o => o.i === stSel)) { stSel = list.length ? list[list.length - 1].i : -1; stMarke = false; }   // anderes Bild oder andere Gruppe
  box.innerHTML = '';
  list.forEach(({ s, i }) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (i === stSel ? ' on' : ''); const an = s.a && STICKER_ANIM[s.a]; b.textContent = an ? an.symbol + (an.still ? '' : '✨') : s.e;
    b.setAttribute('aria-label', 'Sticker ' + (an ? an.name : s.e) + ' wählen'); b.onclick = () => { stSel = i; stMarke = true; stUI(); }; box.appendChild(b); });
  $('stkedit').hidden = stSel < 0;
  $('stinfo').textContent = list.length ? (isClip() || slidesList().length < 2 ? '' : `Sticker auf Bild ${k + 1}.`) : 'Noch kein Sticker auf diesem Bild.';
  // Bewegt oder still: nur, wenn die Gruppe bewegte Sticker hat (über eigenen Videos stehen sie ohnehin still)
  const anim = !isClip() && (state.stickers || []).some(stickerLebt);
  $('stmovebox').hidden = !anim;
  if (anim) $('stmovehint').textContent = !stickerBewegt() ? 'Die Sticker stehen still, jedes Bild bleibt ein Bild.'
    : state.motion === 'video' || state.tpl === 'show' ? 'Die Sticker bewegen sich im Video.'
    : 'Ein Bild mit bewegtem Sticker wird als kurzes Video (5 Sekunden) geteilt.';
  if (stSel >= 0) { const s = state.stickers[stSel]; $('stsize').value = Math.round(s.s * 100); $('strot').value = Math.round(s.r || 0);
    $('stsizewert').textContent = Math.round(s.s * 100) + ' %'; $('strotwert').textContent = String(Math.round(s.r || 0)).replace('-', '−') + '°'; }
  stickerMarke();
}
// Rahmen mit ✕ über dem gewählten Sticker in der Vorschau (#stkmark liegt über #cv, Lage in CSS-Pixeln der Vorschau)
function stickerMarke() {
  const m = $('stkmark'); if (!m) return;
  const s = stSel >= 0 && (state.stickers || [])[stSel], k = isClip() ? 0 : viewIdx, w = cv.offsetWidth, h = cv.offsetHeight;
  if (!stMarke || !s || (s.k || 0) !== k || !w) { m.hidden = true; return; }
  const px = Math.max(20 / W, s.s) * 1.1 * w;
  m.style.cssText = `left:${cv.offsetLeft + s.x * w - px / 2}px;top:${cv.offsetTop + s.y * h - px / 2}px;width:${px}px;height:${px}px;transform:rotate(${s.r || 0}deg)`;
  m.hidden = false;
}
function stickerEntfernen(i) {
  if (i < 0 || !(state.stickers || [])[i]) return;
  stSel = -1; stMarke = false;
  stickersSet(state.stickers.filter((_, j) => j !== i));
  toast('Sticker entfernt.');
}
function emojiInit() {
  document.querySelectorAll('[data-emo]').forEach(b => { b.onclick = () => G.stickerblatt({ titel: 'Emoji einfügen', nurEmoji: true, zuletzt: 'imagiclique.emoji', sticker: w => emojiInsert(b.dataset.emo, w.e) }); });
  // Sticker-Auswahl als Wischleiste direkt im Thema Sticker (gestalten 1.4.0, Karte #125); Größe und Drehung weiter im Bild
  window.stkWahl = G.stickerwahl($('stkwahl'), { wisch: true, rand: 12, emoji: true, zuletzt: 'imagiclique.emoji', sticker: w => stickerAdd(w.e || w) });
  $('stsize').oninput = () => { if (stSel < 0) return; stickerChange(stSel, { s: +$('stsize').value / 100 }); stUI(); render(); };
  $('strot').oninput = () => { if (stSel < 0) return; stickerChange(stSel, { r: +$('strot').value }); stUI(); render(); };
  $('stsize').onchange = $('strot').onchange = () => persist();
  $('stdel').onclick = $('stkx').onclick = () => stickerEntfernen(stSel);
  if (window.ResizeObserver) new ResizeObserver(() => stickerMarke()).observe(cv);   // Vorschau ändert die Größe (zuklappen, Tastatur)
  stUI();
}
