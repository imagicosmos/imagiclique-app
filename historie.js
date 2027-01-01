// Historie der veröffentlichten Status (Karte #179): Immer wenn eine Gruppe zum Teilen übergeben wurde, merkt sich die App Datum und
// Uhrzeit, ein kleines Vorschaubild, Vorlage und Ziel. Alles bleibt auf dem Gerät: je Eintrag ein Datensatz in IndexedDB (Speicher
// „meta“ aus index.html, Schlüssel „hist:<id>“), die Aufbewahrungszeit in localStorage. WhatsApp meldet nicht zurück, ob der Status
// wirklich gesendet wurde, deshalb heißt es überall „übergeben“. Dazu die Bauanleitung der Gruppe („histplan:<id>“, Wunsch Mario
// 23.12.2026): alle Werte (GKEYS), Fotos in Arbeitsgröße, Sprachaufnahme, Musik (einmal je Datei, „histmusik:<Kennung>“), Videos nur als
// Verweis auf die Galerie. „Noch einmal veröffentlichen“ baut daraus eine Gruppe, die nicht mehr in der App ist, neu auf.
// Einfaches Skript nach dem Muster von edit.js; die Namen aus index.html (state, dbPut, groupThumb …) werden erst beim Aufruf gebraucht.
const Historie = (() => {
  const MERKER = 'imagiclique.historie', VOR = 'hist:', PLAN = 'histplan:', MUSIK = 'histmusik:', TAG = 86400000, VORGABE = '30';
  const STUFEN = [['7', '7 Tage'], ['30', '30 Tage'], ['90', '90 Tage'], ['365', '1 Jahr'], ['nie', 'Nie löschen'], ['aus', 'Aus']];
  // Aussehen, das „Als Vorlage nehmen“ übernimmt: keine Texte, Links, Sticker und Ausschnitte (die gehören zu den Fotos)
  const AUSSEHEN = ['tpl', 'colN', 'colLay', 'colTouched', 'font', 'fit', 'motion', 'slideSec', 'totalSec', 'titleAll', 'shape', 'blatt', 'land', 'stapel', 'tauchen', 'feuer', 'collage', 'colVon', 'titelGroesse', 'textGroesse', 'textSchrift'];   // collage samt gezogener Linien: Sie gehören zur Anordnung, nicht zu den Fotos (Karte #212)
  let naechste = null;      // Aussehen für die nächste neue Gruppe
  let urls = [];            // Adressen der gezeigten Vorschaubilder

  function stufe() { let s = null; try { s = localStorage.getItem(MERKER); } catch (e) {} return STUFEN.some(x => x[0] === s) ? s : VORGABE; }
  // ab welchem Zeitpunkt Einträge bleiben: 0 = alle, Infinity = keiner
  const grenze = (s, jetzt = Date.now()) => s === 'nie' ? 0 : s === 'aus' ? Infinity : jetzt - Number(s) * TAG;
  const bereich = (v = VOR) => IDBKeyRange.bound(v, v + '\uffff');

  // alle Einträge, neueste zuerst
  async function liste() {
    const l = await dbDo('meta', 'readonly', st => st.getAll(bereich())).catch(() => []);
    return (l || []).filter(e => e && e.id && Number.isFinite(e.zeit)).sort((a, b) => b.zeit - a.zeit);
  }
  async function loeschen(id) {
    await dbDel('meta', VOR + id); await dbDel('meta', PLAN + id);
    const noch = new Set((await liste()).map(e => e.musik).filter(Boolean));      // Musik weg, die kein Eintrag mehr braucht
    const da = await dbDo('meta', 'readonly', st => st.getAllKeys(bereich(MUSIK))).catch(() => []);
    for (const k of da || []) if (!noch.has(k.slice(MUSIK.length))) await dbDel('meta', k);
  }
  const alleLoeschen = () => dbDo('meta', 'readwrite', st => { st.delete(bereich()); st.delete(bereich(PLAN)); return st.delete(bereich(MUSIK)); }).catch(() => {});
  async function aufraeumen() {
    const s = stufe(); if (s === 'nie') return;
    if (s === 'aus') { await alleLoeschen(); return; }
    const ab = grenze(s);
    for (const e of await liste()) if (e.zeit < ab) await loeschen(e.id);
  }

  // Kein Vorschaubild, wenn Fotos mit Personen über „Trotzdem“ ohne Einwilligung geteilt wurden (Karte #167). Unscharf gemachte
  // Gesichter sind schon im Foto unscharf, weggelassene Fotos sind nicht mehr in der Gruppe.
  function geschuetzt(g) {
    const best = ewBest();
    return g.ph.some(id => { const p = pool.find(x => x.id === id); return !!p && !p.weich && ewDurch.has(p.cv) && !EW.bestaetigtAm(best, p.id); });
  }
  const tplName = t => t === 'clip' ? 'Eigenes Video' : TPL_NAMES[t] || (isLay(t) && layOf(t) ? 'Eigenes Layout ' + layOf(t).name : 'Eigenes Layout');
  // Bauanleitung der Gruppe, sofort eingesammelt (danach lädt die App schon die nächste Gruppe). Fotos wie in savePhoto(), ohne Ort.
  function planVon(g) {
    const werte = {}; GKEYS.forEach(k => { werte[k] = g[k]; });
    const m = withGroup(g, needMake) ? ownMusic() : null, v = voices[g.id];
    return { werte: JSON.parse(JSON.stringify(werte)), ph: g.ph.map(id => pool.find(p => p.id === id)).filter(Boolean).map(p => p.kind === 'video'
        ? { id: p.id, video: true, galerie: p.galerie || null, name: p.file.name || '', groesse: p.file.size }
        : { id: p.id, blob: p.blob || null, cv: p.blob ? null : p.cv, edit: p.blob && p.edit || null, zeit: p.zeit || null, mediaId: p.mediaId || null, weich: p.weich || null }),
      musik: m && m.blob ? { blob: m.blob, name: m.name, start: m.start, hoch: m.hoch } : null, stimme: v && v.blob ? v.blob : null,
      status: { footer: state.footer, footerTouched: state.footerTouched, footerFoto: state.footerFoto, musicMode: state.musicMode, musicVol: state.musicVol, target: state.target } };
  }
  async function planSichern(e, plan) {
    for (const f of plan.ph) if (f.cv) { f.blob = await new Promise(r => f.cv.toBlob(r, 'image/jpeg', .9)); delete f.cv; }
    if (plan.musik) {
      const k = `${plan.musik.name}|${plan.musik.blob.size}`, { blob, name } = plan.musik;
      await dbDo('meta', 'readwrite', st => st.put({ blob, name }, MUSIK + k));
      plan.musik = { kennung: k, start: plan.musik.start, hoch: plan.musik.hoch }; e.musik = k;
    }
    await dbDo('meta', 'readwrite', st => st.put(plan, PLAN + e.id));
    e.plan = true; e.videos = plan.ph.filter(f => f.video).length; e.videosDa = plan.ph.every(f => !f.video || f.galerie);
  }
  // nach dem Teilen aufrufen, bevor die nächste Gruppe geladen wird. Ein Fehler hier darf das Teilen nie stören.
  function merken(g) {
    if (!g || stufe() === 'aus') return Promise.resolve();
    try {
      stashGroup();
      const look = {}; AUSSEHEN.forEach(k => { look[k] = gval(k, g[k]); });
      look.blatt = seitenLeer(look.blatt); look.stapel = stapelLeer(look.stapel); look.tauchen = tauchLeer(look.tauchen); look.feuer = feuerLeer(look.feuer);
      const pal = PALETTES[g.pal], e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), zeit: Date.now(), gruppe: g.id,
        vorlage: tplName(g.tpl), umfang: groupKind(g), ziel: target().name, look, stil: pal && pal.style ? pal.style.id : null, pal: g.pal, bild: null };
      const c = geschuetzt(g) ? null : groupThumb(g, 90);
      e.verdeckt = !c;
      const bild = c ? new Promise(r => c.toBlob(r, 'image/jpeg', .8)) : Promise.resolve(null), plan = planVon(g);
      return bild.then(async b => {
        e.bild = b;
        try { await planSichern(e, plan); } catch (x) { e.plan = false; e.musik = null; }   // Speicher voll: Eintrag ohne Bauanleitung
        await dbPut('meta', VOR + e.id, e);
      }).catch(() => {});
    } catch (e) { return Promise.resolve(); }
  }

  // ---- „Als Vorlage nehmen“ ----
  const tplDa = t => TPLS.some(x => x[0] === t) || (isLay(t) && !!layOf(t));   // ein eigenes Layout kann inzwischen gelöscht sein
  const alsVorlageGeht = e => !!e.look && tplDa(e.look.tpl);
  function anwenden(ziel, e) {
    const { ort, stunde } = landWerte(ziel.land);    // Ort und Uhrzeit („Fotoland“) gehören zu den Fotos
    const { koepfe, einzeln, anfang, gruss } = feuerStand(ziel.feuer), tauchPunkte = tauchStand(ziel.tauchen).punkte, stapelTexte = stapelStand(ziel.stapel).texte, texte = blattStand(ziel.blatt).texte;      // eigene Texte je Seite („Blättern“) gehören der Gruppe und bleiben
    const look = { ...e.look }, neu = ['collage', 'colVon', 'titelGroesse', 'textGroesse', 'textSchrift'];   // kennen ältere Einträge nicht: dann wie in der Vorlage
    titelgrossWeg(look);
    AUSSEHEN.forEach(k => { if (k in look || neu.includes(k)) ziel[k] = gval(k, look[k]); });
    ziel.blatt = { ...blattStand(ziel.blatt), texte }; ziel.land = { ...landWerte(ziel.land), ort, stunde };
    ziel.stapel = { ...stapelStand(ziel.stapel), texte: stapelTexte }; ziel.tauchen = { ...tauchStand(ziel.tauchen), punkte: tauchPunkte }; ziel.feuer = { ...feuerStand(ziel.feuer), koepfe, einzeln, anfang, gruss };
    const i = e.stil ? PALETTES.findIndex(p => p.style && p.style.id === e.stil) : e.pal;
    if (PALETTES[i]) ziel.pal = i;
  }
  // von newGroup() aufgerufen: das gemerkte Aussehen gilt einmal, für die nächste Gruppe aus Fotos
  function fuerNeueGruppe(g, photos) {
    if (!naechste || !photos.length || photos.some(p => p.kind === 'video')) return;
    const e = naechste; naechste = null;
    if (alsVorlageGeht(e)) anwenden(g, e);
  }
  // Seite schließen und warten, bis der Verlauf des Browsers zurück ist (sonst nähme er die neue Ansicht gleich wieder weg)
  const zu = () => new Promise(r => { if (layer !== 'historie') { r(); return; } window.addEventListener('popstate', () => r(), { once: true }); closeLayer(); });
  async function alsVorlage(e) {
    await zu();
    const g = curGroup();
    if (g && g.status === 'open' && g.tpl !== 'clip') {
      go(2);                       // zuerst öffnen: der bisherige Stand ist dann der Anfang für „Rückgängig“
      const mitnehmen = stickerMitnehmen(e.look.tpl);   // Fotostapel zählt die Bilder anders: Masken und Sticker bleiben an ihrem Foto (#232)
      anwenden(state, e); mitnehmen(); syncUI(); persist(); render(); drawStrip();
      toast(`Gruppe ${state.groups.indexOf(g) + 1} hat jetzt dieses Aussehen. ↶ oben nimmt es zurück.`, 6000);
    } else {
      naechste = e; go(1);
      toast('Gemerkt: Wähle jetzt Fotos. Die nächste Gruppe bekommt dieses Aussehen.', 6000);
    }
  }
  const gruppeDa = e => state.groups.find(g => g.id === e.gruppe) || null;
  // warum „Noch einmal veröffentlichen“ nicht geht ('' = geht). Ist die Gruppe noch da, teilt man sie unter „Senden“.
  function hindernis(e) {
    if (gruppeDa(e)) return 'Die Gruppe ist noch in der App: Noch einmal teilen kannst du sie unter „Senden“.';
    if (!e.plan) return 'Noch einmal veröffentlichen geht nicht: Zu diesem Eintrag sind keine Fotos gespeichert.';
    if (e.videos && !(window.NATIVE && NATIVE.videoAusGalerie)) return 'Noch einmal veröffentlichen geht hier nicht: Eigene Videos kann nur die Android-App wieder aus der Galerie holen.';
    if (!e.videosDa) return 'Noch einmal veröffentlichen geht nicht: Die App weiß nicht, wo das Video in der Galerie liegt.';
    return '';
  }
  async function videoHolen(f) {
    const d = await NATIVE.videoAusGalerie(f.galerie, f.name);
    return d && d.size === f.groesse ? toClip(d) : null;        // andere Größe: Unter der Nummer liegt inzwischen ein anderes Video
  }
  async function dekodieren(blob) { return getAudioCtx().decodeAudioData(await blob.arrayBuffer()); }
  let baut = false;
  // stellt die Gruppe aus der Bauanleitung neu zusammen und öffnet sie unter „Senden“. Erst alles holen, dann einsetzen: Fehlt etwas, bleibt die App, wie sie ist.
  async function nochmal(e) {
    if (baut || hindernis(e)) return;
    baut = true;
    try {
      const plan = await dbGet('meta', PLAN + e.id);
      if (!plan) { toast('Zu diesem Eintrag ist nichts mehr gespeichert.', 5000); return; }
      if (pool.length + plan.ph.length > MAX_PHOTOS) { toast(`In der App ist nicht genug Platz: höchstens ${MAX_PHOTOS} Fotos. Beginne neu oder lösche zuerst Fotos.`, 7000); return; }
      toast('Die Gruppe wird zusammengestellt …', 20000);
      const fotos = []; let text = JSON.stringify(plan.werte);
      for (const f of plan.ph) {
        const p = f.video ? await videoHolen(f) : f.blob ? await toPhoto(f.blob) : null;
        if (!p) {
          toast(f.video ? `Das Video „${f.name}“ ist nicht mehr in der Galerie, oder die App darf es nicht lesen. Es wurde nichts geändert.` : 'Ein Foto ließ sich nicht laden. Es wurde nichts geändert.', 8000);
          return;
        }
        if (!pool.some(x => x.id === f.id)) p.id = f.id;          // sonst gilt die neue Kennung, auch in Ausschnitten und Anordnung
        else text = text.split(f.id).join(p.id);
        if (!f.video) {
          p.blob = f.blob; if (f.zeit) p.zeit = f.zeit; if (f.mediaId) p.mediaId = f.mediaId; if (f.weich) p.weich = true;
          if (f.edit) await editRestore(p, f.edit);
        }
        fotos.push(p);
      }
      const stimme = plan.stimme ? await dekodieren(plan.stimme).catch(() => null) : null;
      const md = plan.musik ? await dbGet('meta', MUSIK + plan.musik.kennung) : null, jetzt = sound.music;
      let musik = null;
      if (md && !(jetzt && jetzt.blob && jetzt.name === md.name && jetzt.blob.size === md.blob.size)
        && ((!jetzt && !state.groups.length) || await frage(`Damals lief „${md.name}“, jetzt ist ${jetzt ? '„' + jetzt.name + '“' : 'keine Musik'} gewählt. Die Musik gilt für alle Gruppen.`,
          { titel: 'Musik von damals nehmen?', ja: 'Musik von damals', nein: jetzt ? 'Jetzige behalten' : 'Ohne Musik' }))) {
        const buf = await dekodieren(md.blob).catch(() => null);
        if (buf) musik = { buf, name: md.name, start: plan.musik.start || 0, hoch: hochStand(plan.musik.hoch), blob: md.blob };
      }
      if (gruppeDa(e)) return;
      await zu();
      const allein = !state.groups.length, werte = JSON.parse(text);
      stashGroup();
      const g = { id: e.gruppe, ph: fotos.map(p => p.id), status: 'done' };
      GKEYS.forEach(k => { g[k] = gval(k, k in werte ? werte[k] : DEFAULTS[k]); });
      const i = e.stil ? PALETTES.findIndex(p => p.style && p.style.id === e.stil) : e.pal;
      const ohneStil = !PALETTES[i]; g.pal = ohneStil ? 0 : i;
      const ohneVorlage = g.tpl !== 'clip' && !tplDa(g.tpl); if (ohneVorlage) g.tpl = 'photo';
      pool.push(...fotos); state.groups.push(g);
      for (const p of fotos) await savePhoto(p);
      if (stimme) { voices[g.id] = { buf: stimme, blob: plan.stimme }; dbPut('meta', 'voice:' + g.id, { blob: plan.stimme }); }
      // Fußzeile, Ziel und Musikart gelten für alle Gruppen: nur übernehmen, wenn sonst keine da ist
      if (allein) { Object.assign(state, plan.status); applyTarget(); }
      if (musik) sound.music = musik;
      state.sendMode = 'one'; shotRev++; loadGroup(g); saveSound(); targetUI(); saveMeta(); go(6);
      toast(ohneVorlage ? 'Die Gruppe ist wieder da. Ihre Vorlage gibt es nicht mehr, deshalb steht sie auf „Foto + Text“.' : ohneStil ? 'Die Gruppe ist wieder da. Ihren Stil gibt es nicht mehr, deshalb hat sie andere Farben.' : 'Die Gruppe ist wieder da. Unten antippen zum Teilen.', 6000);
    } catch (x) { toast('Die Gruppe ließ sich nicht zusammenstellen: ' + (x.message || x), 7000); }
    finally { baut = false; }
  }

  // ---- Seite „Historie“ (#historie) ----
  function zeitText(ms, jetzt = new Date()) {
    const d = new Date(ms), uhr = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const gestern = new Date(jetzt); gestern.setDate(gestern.getDate() - 1);
    const tag = d.toDateString() === jetzt.toDateString() ? 'Heute' : d.toDateString() === gestern.toDateString() ? 'Gestern'
      : d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    return `${tag}, ${uhr} Uhr`;
  }
  const angaben = e => [e.vorlage, e.umfang, e.ziel].filter(Boolean).join(' · ');

  async function menueZeigen(e) {
    const grund = hindernis(e), vorlage = alsVorlageGeht(e);
    const a = await F.menue({ titel: zeitText(e.zeit), zeile: angaben(e) + (e.verdeckt ? ' · Ohne Vorschaubild, weil Personen darauf sind, die nicht zugestimmt haben.' : '') + (grund ? ' · ' + grund : ''), reihen: [
      ...(grund ? [] : [[{ id: 'nochmal', text: 'Noch einmal veröffentlichen', haupt: true }]]),
      [{ id: 'vorlage', text: 'Als Vorlage nehmen', aus: !vorlage }],
      [{ id: 'weg', text: 'Aus der Historie löschen', gefahr: true }]] });
    if (a === 'nochmal') await nochmal(e);
    else if (a === 'vorlage') await alsVorlage(e);
    else if (a === 'weg') await einzelnWeg(e);
  }
  async function einzelnWeg(e) { await loeschen(e.id); await zeichnen(); toast('Eintrag gelöscht.', 2500); }

  // nach links wischen löscht den Eintrag; senkrecht rollt die Liste weiter (touch-action: pan-y)
  function wischen(zeile, e) {
    let x0 = 0, dx = 0, id = null, gewischt = false;
    const ende = weg => {
      if (id == null) return; id = null; zeile.style.transform = ''; zeile.classList.remove('wischt');
      if (weg && dx < -zeile.offsetWidth * .4) einzelnWeg(e);
    };
    zeile.addEventListener('pointerdown', ev => { if (ev.button) return; id = ev.pointerId; x0 = ev.clientX; dx = 0; gewischt = false; });
    zeile.addEventListener('pointermove', ev => {
      if (ev.pointerId !== id) return;
      dx = Math.min(0, ev.clientX - x0);
      if (dx > -10 && !gewischt) return;
      if (!gewischt) { gewischt = true; try { zeile.setPointerCapture(id); } catch (x) {} }
      zeile.style.transform = `translateX(${dx}px)`; zeile.classList.add('wischt');
    });
    zeile.addEventListener('pointerup', () => ende(true));
    zeile.addEventListener('pointercancel', () => ende(false));
    zeile.addEventListener('click', () => { if (gewischt) { gewischt = false; return; } menueZeigen(e); });
  }

  let lauf = 0;
  async function zeichnen() {
    const nr = ++lauf, l = await liste();
    if (nr !== lauf) return;                       // inzwischen neu gezeichnet
    const s = stufe(), box = $('histliste');
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    $('histstufen').replaceChildren(...STUFEN.map(([wert, name]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (wert === s ? ' on' : ''); b.dataset.stufe = wert;
      b.textContent = name; b.setAttribute('aria-pressed', wert === s); b.onclick = () => setzen(wert); return b;
    }));
    $('histinfo').textContent = s === 'aus' ? 'Die App merkt sich nichts.' : s === 'nie' ? 'Einträge bleiben, bis du sie löschst.'
      : 'Ältere Einträge löscht die App von selbst.';
    $('histleeren').disabled = !l.length;
    box.replaceChildren(...l.map(e => {
      const z = document.createElement('button'); z.type = 'button'; z.className = 'histzeile'; z.dataset.id = e.id;
      let bild;
      if (e.bild) { bild = document.createElement('img'); bild.alt = ''; bild.draggable = false; const u = URL.createObjectURL(e.bild); urls.push(u); bild.src = u; }
      else { bild = document.createElement('span'); bild.textContent = 'ohne Bild'; }
      bild.className = 'histbild';
      const t = document.createElement('span'), wann = document.createElement('b'), was = document.createElement('small');
      t.className = 'histtext'; wann.textContent = zeitText(e.zeit); was.textContent = angaben(e); t.append(wann, was);
      z.append(bild, t); wischen(z, e); return z;
    }));
    if (!l.length) {
      const p = document.createElement('p'); p.className = 'hint';
      p.textContent = s === 'aus' ? 'Die Historie ist aus.' : 'Noch nichts da. Sobald du einen Status teilst, steht er hier.';
      box.append(p);
    }
  }
  async function setzen(wert) {
    if (wert === stufe()) return;
    const ab = grenze(wert), weg = (await liste()).filter(e => e.zeit < ab).length;
    if (weg && !await frage(`${weg === 1 ? 'Ein Eintrag wird' : weg + ' Einträge werden'} dabei gelöscht.`,
      { titel: wert === 'aus' ? 'Historie ausschalten?' : 'Kürzer aufbewahren?', ja: wert === 'aus' ? 'Ausschalten und löschen' : 'Ändern und löschen', nein: 'Abbrechen', gefahr: true })) return;
    try { localStorage.setItem(MERKER, wert); } catch (e) {}
    await aufraeumen(); await zeichnen();
  }
  async function leeren() {
    if (!await frage('Alle Einträge der Historie mit ihren Fotos und Texten löschen? Die Fotos und Gruppen, an denen du gerade arbeitest, bleiben.', { titel: 'Historie löschen', ja: 'Löschen', nein: 'Abbrechen', gefahr: true })) return;
    await alleLoeschen(); await zeichnen(); toast('Historie gelöscht.', 2500);
  }
  async function oeffnen() {
    await aufraeumen(); await zeichnen();
    $('historie').querySelector('.body').scrollTop = 0; openLayer('historie');
  }
  return { STUFEN, stufe, grenze, liste, merken, aufraeumen, setzen, leeren, oeffnen, zeichnen, zeitText, fuerNeueGruppe, nochmal, hindernis, loeschen };
})();
