// Eigene Skyline für das Jahresfeuerwerk (Karte #236): Seite „Eigene Skyline“ mit den zwei Wegen „Aus einem Foto“ (ganz im Gerät) und
// „Aus Worten mit KI“, dazu umbenennen, ändern und löschen. Himmel suchen, Umwandeln, Frage und Prüfung der Antwort macht der Baustein
// vorlagen (bausteine/skyline.js, ImagicosmosSkyline); hier nur Bedienung und Speicher.
// Gespeichert werden Einträge (reine Daten, bei Fotos das fertige Bild, nie das Foto) in IndexedDB „meta“, Schlüssel „skylines“.
// state.feuer.stadt = Kennung. Sie bleibt stehen, auch solange der Eintrag noch nicht geladen ist (feuerStand); gezeichnet wird dann die Fantasiestadt.
const Skyline = (() => {
  const S = window.ImagicosmosSkyline, V = window.ImagicosmosVorlagen, MAX = 30, PROBE = 'eigen-entwurf', EIGEN = /^eigen-[a-z0-9]{1,20}$/;
  const $ = id => document.getElementById(id);
  const FELDER = ['skyname', 'skywunsch', 'skyin', 'skyprompt'], TEXTE = ['skymeldung', 'skyfotomeldung'];
  let liste = [], s = null, gemalt = 0;      // s: was auf der Seite gerade entsteht; bleibt beim Zurückgehen stehen, bis gespeichert ist
  let geparkt = null;                        // angefangene neue Skyline, solange „Diese ändern“ offen ist: { s, felder, texte, frage }
  const fassung = new Map(); let nummer = 0;  // Kennung → Nummer der letzten Änderung: fertige Videos mit der alten Skyline gelten danach nicht mehr (videoSig)
  const marke = feuer => { const id = feuer && feuer.stadt; return istEigen(id) ? [V.FEUER_STADT[id] ? 1 : 0, fassung.get(id) || 0] : 0; };
  const istEigen = id => typeof id === 'string' && EIGEN.test(id) && id !== PROBE;
  const finde = id => liste.find(e => e.id === id) || null;
  const auswahl = () => liste.filter(e => V.FEUER_STADT[e.id]).map(e => ({ id: e.id, name: V.FEUER_STADT[e.id].name }));

  async function laden() {
    const l = await dbGet('meta', 'skylines');
    if (Array.isArray(l)) for (const e of l) { try { if (e && istEigen(e.id) && !finde(e.id) && await S.dazu(e)) liste.push(e); } catch (f) { /* unlesbar: überspringen */ } }
    if (liste.length) feuerStaedteNeu();
  }
  // wirft, wenn der Speicher voll ist; erst danach gilt die neue Liste
  async function sichern(neu) { await dbDo('meta', 'readwrite', st => st.put(neu, 'skylines')); liste = neu; feuerStaedteNeu(); thumbCache.clear(); shotRev++; }

  // ---- Seite ----
  const leer = (art, alt) => ({ art, alt: alt || null, q: null, r: null, eintrag: null, roh: '', wahl: { stil: 'schatten', fenster: true, himmel: 0, striche: [] }, lage: { gr: alt && alt.gr || 1.5, lr: alt && alt.lr != null ? alt.lr : .5 }, finger: '' });
  const bereit = () => !!s && (s.art === 'foto' ? !!(s.r || s.alt) : !!(s.eintrag || s.alt));
  function wegwerfen() { if (s && s.q) s.q.ende(); s = null; S.weg(PROBE); }
  function felderLeeren() { for (const id of FELDER) $(id).value = ''; for (const id of TEXTE) $(id).textContent = ''; $('skyfrage').hidden = true; $('skyfrage').open = false; }
  function leeren() { wegwerfen(); felderLeeren(); }
  function allesLeeren() { if (geparkt && geparkt.s.q) geparkt.s.q.ende(); geparkt = null; leeren(); }      // „Neu beginnen“
  function parken() { geparkt = { s, felder: FELDER.map(id => $(id).value), texte: TEXTE.map(id => $(id).textContent), frage: $('skyfrage').hidden }; s = null; S.weg(PROBE); }
  function holen() { const g = geparkt; geparkt = null; s = g.s; FELDER.forEach((id, i) => { $(id).value = g.felder[i]; }); TEXTE.forEach((id, i) => { $(id).textContent = g.texte[i]; }); $('skyfrage').hidden = g.frage; if (bereit()) probe(); }
  const gilt = z => z === s || !!geparkt && geparkt.s === z;
  function oeffnen(id) {
    const alt = id ? finde(id) : null;
    if (alt) { if (s && !s.alt) parken(); leeren(); s = leer(alt.art !== 'bild' ? 'wort' : 'foto', alt); $('skyname').value = alt.name; probe(); }
    else if (!s || s.alt) { leeren(); if (geparkt) holen(); else s = leer('foto'); }
    openLayer('skyline'); $('skyline').querySelector('.body').scrollTop = 0; ui(); malen();
  }
  function ui() {
    if (!s) return;
    const foto = s.art === 'foto', alt = s.alt, an = KID.an();
    $('skytitel').textContent = alt ? 'Skyline ändern' : 'Eigene Skyline';
    $('skywege').hidden = !!alt; feuerMark('skywege', s.art); $('skyfoto').hidden = !foto; $('skywort').hidden = foto;
    $('skywahl').hidden = !!alt; $('skyfest').hidden = !(foto && alt);
    $('skyregler').hidden = !(foto && (s.r || alt)); $('skyaussehen').hidden = !s.q;
    feuerMark('skystil', s.wahl.stil); feuerMark('skyfenster', s.wahl.fenster ? 'an' : 'aus'); feuerMark('skyfinger', s.finger);
    for (const [k, w, t] of [['skygr', s.lage.gr, Math.round(s.lage.gr * 100) + ' %'], ['skylr', s.lage.lr, s.lage.lr < .45 ? 'links' : s.lage.lr > .55 ? 'rechts' : 'Mitte'], ['skyhi', s.wahl.himmel, s.wahl.himmel < 0 ? 'weniger' : s.wahl.himmel > 0 ? 'mehr' : 'normal']]) { if (+$(k).value !== w) { $(k).value = w; $(k).dispatchEvent(new Event('change')); } $(k + 'wert').textContent = t; }
    $('skystrichweg').disabled = !s.wahl.striche.length; $('skybild').classList.toggle('malt', !!s.finger);
    $('skywunschlbl').textContent = alt ? 'Was soll anders werden?' : 'Was möchtest du sehen?';
    const wunsch = !!$('skywunsch').value.trim(); for (const k of ['skycopy', 'skyshare', 'skydirekt']) $(k).disabled = !wunsch;
    $('skydirekt').hidden = !an; $('skydirekt').textContent = KI.TEXTE.direktFragen; $('skycopy').classList.toggle('primary', !an); $('skyshare').hidden = !KI.kannTeilen();
    $('skyuse').disabled = !$('skyin').value.trim();
    $('skyweg').hidden = !alt; $('skysave').disabled = speichert || s.sucht || !bereit(); $('skywahl').disabled = !!s.sucht; $('skynamebox').hidden = !bereit();
  }

  // ---- Vorschau: die echte Vorlage, nur der untere Teil mit der Stadt ----
  const gross = document.createElement('canvas'); gross.width = 1080; gross.height = 1920;
  function malen() {
    if (gemalt) return;
    gemalt = requestAnimationFrame(() => { gemalt = 0; if (layer !== 'skyline') return;
      const stadt = V.FEUER_STADT[PROBE] && bereit() ? PROBE : feuerStand(state.feuer).stadt, c = $('skycv'), g = gross.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
      V.seite(g, { vorlage: 'feuerwerk', fotos: [], schrift: 'serif', feuer: { stadt, anfang: { oben: '', unten: '' } }, film: { t: 1.2 } }); c.getContext('2d').drawImage(gross, 0, 560, 1080, 1360, 0, 0, c.width, c.height);
      if (s && s.q) bildMalen(); });
  }
  let probeNr = 0;
  // Entwurf anmelden: frisch aus einem Foto, aus der Antwort der KI oder ein gespeicherter mit neuer Größe und Lage
  async function probe() {
    const nr = ++probeNr, z = s;
    if (z.art === 'foto' && z.r) S.zeigen(z.r, z.lage);
    else if (z.art === 'wort' && z.eintrag) await S.dazu(z.eintrag);
    else if (z.alt) await S.dazu(z.alt.art === 'bild' ? { ...z.alt, id: PROBE, ...z.lage } : S.lesen(JSON.stringify(ohneKennung(z.alt)), PROBE).eintrag);
    if (nr === probeNr && z === s) malen();
  }
  const ohneKennung = e => { const n = k => k.startsWith(e.id + '-') ? k.slice(e.id.length + 1) : k; return { ...e, bauwerke: Object.fromEntries(Object.entries(e.bauwerke || {}).map(([k, v]) => [n(k), v])), teile: e.teile.map(q => [n(q[0]), ...q.slice(1)]) }; };

  // ---- Aus einem Foto ----
  async function fotoWaehlen(datei) {
    const z = s; if (!z || !datei) return;
    z.sucht = true; $('skyfotomeldung').textContent = 'Die App sucht den Himmel …'; ui();      // solange nicht speicherbar, sonst ginge das vorige Foto hinaus
    try {
      const q = await S.ausFoto(datei); if (!gilt(z)) { if (q.ende) q.ende(); return; }
      if (q.fehler) { fotoMeldung(z, q.fehler); return; }
      if (z.q) z.q.ende(); z.q = q; z.r = null; z.wahl = leer('foto').wahl; z.lage = { gr: 1.5, lr: .5 }; z.finger = '';
      await rechnen(z); if (z.r) fotoMeldung(z, 'Fertig. Darunter kannst du sie anpassen.');
    } finally { z.sucht = false; ui(); }
  }
  const fotoMeldung = (z, t) => { if (z === s) $('skyfotomeldung').textContent = t; else if (geparkt && geparkt.s === z) geparkt.texte[1] = t; };
  // z.lauf: die neueste Rechnung; Speichern wartet darauf, sonst ginge die vorige Fassung hinaus
  function rechnen(z = s) {
    const q = z && z.q; if (!q) return Promise.resolve();
    const lauf = (async () => {
      try { const r = await q.machen({ ...z.wahl, striche: z.wahl.striche.slice() }); if (!r || !gilt(z) || z.q !== q) return; z.r = r; if (z === s) { ui(); probe(); } }
      catch (e) { if (z.q === q) fotoMeldung(z, 'Das hat nicht geklappt. Versuche es bitte noch einmal oder nimm ein anderes Foto.'); }
    })();
    z.lauf = lauf; lauf.then(() => { if (z.lauf === lauf) z.lauf = null; }); return lauf;
  }
  // das Foto, der weggenommene Himmel ist eingefärbt; darauf wird mit dem Finger nachgebessert
  let maske = null;
  function bildMalen() {
    const c = $('skybild'), q = s.q; if (c.width !== q.breite || c.height !== q.hoehe) { c.width = q.breite; c.height = q.hoehe; }
    const g = c.getContext('2d'); g.drawImage(q.vorschau, 0, 0);
    if (s.r) {
      if (!maske) maske = document.createElement('canvas'); maske.width = c.width; maske.height = c.height; const m = maske.getContext('2d');
      m.fillStyle = '#7a2bd6'; m.fillRect(0, 0, c.width, c.height); m.globalCompositeOperation = 'destination-out'; m.drawImage(s.r.bild, 0, 0, c.width, c.height);
      g.globalAlpha = .62; g.drawImage(maske, 0, 0); g.globalAlpha = 1;
    }
  }
  let strich = null;
  function strichPunkt(e) {
    const c = $('skybild'), r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.width, p = strich.punkte, n = p.length, g = c.getContext('2d'), b = c.width;
    if (n && Math.hypot(x - p[n - 2], y - p[n - 1]) < .004) return;
    p.push(Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4); g.strokeStyle = strich.himmel ? '#7a2bd6' : '#ffcf73'; g.globalAlpha = .8; g.lineWidth = strich.r * 2 * b; g.lineCap = 'round';
    g.beginPath(); g.moveTo((n ? p[n - 2] : x) * b, (n ? p[n - 1] : y) * b); g.lineTo(x * b, y * b); g.stroke(); g.globalAlpha = 1;
  }

  // ---- Aus Worten mit KI ----
  const frageText = () => { const p = KI_NEU + '\n\n' + S.frage($('skywunsch').value, s.alt); $('skyprompt').value = p; $('skyfrage').hidden = false; return p; };
  function auswerten() {
    if (!s || !$('skyin').value.trim()) return;
    if (kiNurFrage('skyin')) { ui(); return; }
    const a = S.lesen($('skyin').value, PROBE);
    if (a.fehler) { $('skymeldung').textContent = a.fehler; ui(); return; }
    if (!s.alt && (!$('skyname').value.trim() || $('skyname').value === s.kiName)) $('skyname').value = s.kiName = a.eintrag.name;
    frageErledigt(); s.art = 'wort'; s.eintrag = a.eintrag; s.roh = $('skyin').value; probe();
    $('skymeldung').textContent = 'Gezeichnet. Gefällt sie dir, dann speichere sie unten. Sonst schreibe deinen Wunsch genauer und frage noch einmal.' + (a.weg ? ' ' + (a.weg === 1 ? 'Ein Teil war nicht brauchbar und fehlt.' : a.weg + ' Teile waren nicht brauchbar und fehlen.') : '');
    ui();
  }
  // Antwort, die aus der KI-App geteilt wurde (kiGeteilt)
  function antwort(text, id) {
    if (layer !== 'skyline' || (id || '') !== (s && s.alt ? s.alt.id : '')) oeffnen(finde(id) ? id : '');
    s.art = 'wort'; $('skyin').value = text; auswerten(); ui(); $('skymeldung').scrollIntoView({ block: 'nearest' });
  }

  // ---- Speichern, löschen ----
  // die offene Frage nach dieser Skyline ist beantwortet: Danach geteilter Text gehört wieder in den Status
  function frageErledigt() { const a = KI.offenerAuftrag(KI_AUFTRAG); if (a && a.art === 'skyline' && (a.id || '') === (s && s.alt ? s.alt.id : '')) kiErledigt(); }
  let speichert = false;
  async function speichern() { if (speichert) return; speichert = true; try { await sichernJetzt(); } finally { speichert = false; ui(); } }
  async function sichernJetzt() {
    if (!bereit() || s.sucht) return;
    const z = s; $('skysave').disabled = true; while (z.art === 'foto' && z.lauf) await z.lauf; if (z !== s) return;
    const alt = s.alt, id = alt ? alt.id : S.neueId(), name = $('skyname').value.trim();
    if (!alt && liste.length >= MAX) { toast(`Mehr als ${MAX} eigene Skylines gehen nicht. Lösche bitte zuerst eine.`, 5000); return; }
    let e;
    if (s.art === 'foto' && s.r) e = S.eintragAusFoto(s.r, { id, name, ...s.lage });
    else if (s.art === 'wort' && s.eintrag) { e = S.lesen(s.roh, id).eintrag; if (name) e.name = name; }
    else e = { ...alt, name: name || alt.name, ...(alt.art === 'bild' ? s.lage : {}) };
    e.name = e.name.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30) || (alt ? alt.name : 'Meine Skyline');
    try {
      if (!await S.dazu(e)) throw new Error('nicht lesbar');
      await sichern(alt ? liste.map(x => x.id === id ? e : x) : [...liste, e]);
    } catch (f) { if (alt) S.dazu(alt); else S.weg(id); toast('Die Skyline ließ sich nicht speichern. Vielleicht ist der Speicher voll.', 6000); return; }
    fassung.set(id, ++nummer); frageErledigt(); leeren(); if (layer === 'skyline') closeLayer();
    if (state.tpl === 'feuerwerk') feuerSetzen({ stadt: id }); else render();
    toast(`„${e.name}“ ist gespeichert${state.tpl === 'feuerwerk' ? ' und eingestellt' : '. Du findest sie beim Jahresfeuerwerk unter „Stadt am Horizont“'}.`, 4500);
  }
  async function loeschen() {
    const alt = s && s.alt; if (!alt || !await frage(`Skyline „${alt.name}“ löschen? Entwürfe damit zeigen dann die Fantasiestadt.`, { ja: 'Löschen', gefahr: true })) return;
    try { await sichern(liste.filter(x => x.id !== alt.id)); } catch (e) { toast('Das Löschen hat nicht geklappt. Bitte noch einmal versuchen.', 5000); return; }
    S.weg(alt.id); feuerStaedteNeu(); leeren(); closeLayer();
    if (feuerStand(state.feuer).stadt === alt.id) feuerSetzen({ stadt: V.FEUER.stadt }); else render();
    toast(`„${alt.name}“ ist gelöscht.`);
  }

  function einrichten() {
    $('skystil').innerHTML = ['umriss', 'schatten', 'fein'].map(k => `<button class="btn" data-v="${k}">${S.STILE[k].name}</button>`).join('');
    ImagicosmosTextfeld.aufbauen($('skywunsch'), { name: 'Dein Wunsch' }); ImagicosmosTextfeld.aufbauen($('skyin'), { name: 'Antwort der KI', diktat: false });
    const seg = (id, f) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b && s) { f(b.dataset.v); ui(); } });
    seg('skywege', v => { s.art = v; if (s.kiName) { const n = $('skyname'); if (v === 'foto' && n.value === s.kiName) n.value = ''; else if (v === 'wort' && !n.value.trim()) n.value = s.kiName; } if (bereit()) probe(); else malen(); });
    seg('skystil', v => { s.wahl.stil = v; rechnen(); }); seg('skyfenster', v => { s.wahl.fenster = v === 'an'; rechnen(); }); seg('skyfinger', v => { s.finger = s.finger === v ? '' : v; });
    for (const [k, f] of [['skygr', v => { s.lage.gr = v; probe(); }], ['skylr', v => { s.lage.lr = v; probe(); }], ['skyhi', v => { s.wahl.himmel = v; rechnen(); }]]) $(k).addEventListener('input', () => { if (s) { f(+$(k).value); ui(); } });
    $('skystrichweg').onclick = () => { s.wahl.striche.pop(); ui(); rechnen(); };
    const b = $('skybild');
    b.addEventListener('pointerdown', e => { if (!s || !s.q || !s.finger || strich) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (f) { /* geht auch ohne */ } strich = { himmel: s.finger === 'weg', r: .022, punkte: [], id: e.pointerId }; strichPunkt(e); });
    b.addEventListener('pointermove', e => { if (strich && e.pointerId === strich.id) strichPunkt(e); });
    const zu = e => { if (!strich || e.pointerId !== strich.id) return; const t = strich; strich = null; if (e.type === 'pointercancel') { malen(); return; } if (s && s.q && t.punkte.length) { s.wahl.striche.push({ himmel: t.himmel, r: t.r, punkte: t.punkte }); ui(); rechnen(); } };
    b.addEventListener('pointerup', zu); b.addEventListener('pointercancel', zu);
    $('skywahl').onclick = () => $('skydatei').click();
    $('skydatei').onchange = e => { const f = e.target.files[0]; e.target.value = ''; fotoWaehlen(f); };
    $('skywunsch').addEventListener('input', ui); $('skyin').addEventListener('input', () => { $('skymeldung').textContent = ''; ui(); });
    $('skycopy').onclick = () => { const p = frageText(); aiCopy(p, 'skyprompt', 'Frage kopiert. Jetzt in der KI einfügen und die ganze Antwort kopieren.'); kiWarten('skyin', 'skypaste', auswerten, p); };
    $('skyshare').onclick = async () => { const p = frageText(); kiWarten('skyin', 'skypaste', auswerten, p); if (await KI.teilen(p) === 'fehler') toast('Teilen ging hier nicht. Nimm bitte „Frage kopieren“.', 5000); };
    $('skydirekt').onclick = () => { const p = frageText(), id = s.alt ? s.alt.id : ''; kidFragen($('skydirekt'), p, [], text => antwort(text, id)).then(ui); };
    $('skypaste').onclick = () => { kiWartet = null; aiPaste('skyin', auswerten); }; $('skyuse').onclick = auswerten;
    $('skysave').onclick = speichern; $('skyweg').onclick = loeschen;
    $('feuerneu').onclick = () => oeffnen(''); $('feueraendern').onclick = () => oeffnen(feuerStand(state.feuer).stadt);
  }
  return { einrichten, laden, oeffnen, antwort, leeren: allesLeeren, marke, istEigen, auswahl, da: id => !!finde(id), offeneId: () => s && s.alt ? s.alt.id : '', stand: () => s };
})();
