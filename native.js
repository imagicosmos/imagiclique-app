// Imagiclique als Android-App (android/…/MainActivity.java): Gegenstück in der Oberfläche.
//
// Läuft die Seite in der App, gibt es das Objekt window.ImagicliqueApp (die „Brücke“). Dann ersetzt diese Datei, was
// eine Seite in der App nicht selbst kann, durch Aufrufe an die App – unter denselben Namen, die die Oberfläche
// ohnehin benutzt (navigator.share, navigator.clipboard). Der übrige Code bleibt damit gleich.
// Im Browser (Web-App) tut diese Datei nichts. Wird vor dem Hauptskript geladen und greift erst zur Laufzeit auf
// dessen Namen zu (toast, addFiles, takeShared, openStyleLink, restoring).
(() => {
  const APP = window.ImagicliqueApp;
  if (!APP) return;
  const N = window.NATIVE = window.ImagicliqueNative = {};   // NATIVE: für die Oberfläche, ImagicliqueNative: so ruft die App
  const say = (t, ms) => { try { toast(t, ms); } catch (e) {} };
  // Ladeanzeige (Baustein design) beim Holen der Auswahl vom Handy, mit Zähler; danach übernimmt addFiles() („Fotos werden vorbereitet“)
  const holen = (i, n) => { if (window.ImagicosmosDesign) ImagicosmosDesign.arbeit(`Die Auswahl wird geholt … ${Math.min(i + 1, n)} von ${n}`, i, n); };
  const holenEnde = () => { if (window.ImagicosmosDesign) ImagicosmosDesign.arbeitEnde(); };

  // ---- Dateien an die App geben: in Stücken als Base64 (eine Seite kann der App keine Datei direkt reichen) ----
  let line = Promise.resolve();                       // immer nur ein Vorgang gleichzeitig
  const queue = fn => { const p = line.then(fn, fn); line = p.catch(() => {}); return p; };
  const STEP = 3 * 262144;                            // durch 3 teilbar: die Stücke lassen sich aneinanderhängen
  const piece = blob => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  async function hand(files) {
    APP.ausgabeBeginnen();
    for (const f of files) {
      // von der App selbst erzeugte Videos (videos/<name>) liegen schon dort: nur dazunehmen, nicht noch einmal herüberschicken
      if (f._nativ && APP.dateiUebernehmen && APP.dateiUebernehmen(f._nativ, f.type || '')) continue;
      if (!APP.dateiBeginnen(f.name || 'datei', f.type || '')) throw new Error('Auf dem Gerät ist kein Platz für die Datei.');
      for (let i = 0; i < f.size; i += STEP) {
        if (!APP.dateiTeil(await piece(f.slice(i, i + STEP)))) throw new Error('Die Datei konnte nicht geschrieben werden (Speicher voll?).');
      }
      if (!APP.dateiEnde()) throw new Error('Die Datei konnte nicht geschrieben werden.');
    }
  }

  // ---- Teilen: das Teilen-Menü von Android, ohne die 50-MB-Grenze des Browsers ----
  let shareNo = 0;
  const waiting = {};
  const share = data => queue(async () => {
    const files = data && data.files ? [...data.files] : [];
    const big = files.reduce((a, f) => a + (f._nativ ? 0 : f.size), 0) > 6e6;
    if (big) say('Wird zum Teilen vorbereitet …', 60000);
    await hand(files);
    if (big) say('', 1);
    const text = [data && data.text, data && data.url].filter(Boolean).join('\n');
    const nr = ++shareNo;
    // status: direkt an den WhatsApp-Status (ohne Teilen-Menü, „Mein Status“ ist schon gewählt); ältere App-Fassungen kennen das nicht
    const direkt = !!(data && data.status && APP.teilenStatus);
    return new Promise((ok, no) => { waiting[nr] = { ok, no }; (direkt ? APP.teilenStatus : APP.teilen).call(APP, nr, text, (data && data.title) || ''); });
  });
  N.teilenFertig = (nr, chosen, err) => {
    const w = waiting[nr]; if (!w) return;
    delete waiting[nr];
    if (chosen) w.ok(); else w.no(new DOMException(err || 'Teilen abgebrochen', err ? 'DataError' : 'AbortError'));
  };
  N.statusDirekt = !!APP.teilenStatus;
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });

  // ---- Speichern: Bilder und Videos in die Galerie (Album „Imagiclique“), anderes nach Download/Imagiclique ----
  N.save = (blob, name) => queue(async () => {
    try {
      await hand([new File([blob], name, { type: blob.type || '' })]);
      const ort = APP.speichern();
      if (!ort) throw 0;
      say(/^(Pictures|Movies)/.test(ort) ? 'Gespeichert – in der Galerie im Album „Imagiclique“.' : 'Gespeichert im Ordner Download/Imagiclique.', 5000);
    } catch (e) { say('Speichern hat nicht geklappt.' + (e && e.message ? ' ' + e.message : ''), 5000); }
  });

  // ---- Zwischenablage ----
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: async t => { APP.kopieren(String(t)); },
    readText: async () => APP.einfuegen(),
  } });

  // ---- Diktieren: die Spracheingabe des Geräts (Baustein „textfeld“ startet sie über ImagicliqueApp.diktieren) ----
  // Das Ergebnis geht an den Baustein; die frühere nachgebaute Spracherkennung entfällt (sonst öffnete der Baustein nach jedem
  // Ergebnis die Spracheingabe neu, weil er im Browser nach einer Pause weiter zuhört).
  N.diktat = text => { if (window.ImagicosmosTextfeld) ImagicosmosTextfeld.androidErgebnis(text); };

  // ---- Fotos und Videos: die App öffnet die Auswahl und gibt Fotos im Original heraus (mit Aufnahmeort) ----
  // Gewählte oder geteilte Dateien liegen unter /_wahl/<runde>/<nr> bereit.
  // Videos (seit 20.11.2026, Baustein videoschnitt 1.3.0): Die App legt nur ihre Kopie an (…/kopie → { schluessel, groesse, art }),
  // die Oberfläche bekommt einen Stellvertreter, der die Stücke erst bei Bedarf unter /_quelle/<schluessel> holt. Das ganze Video
  // herüberzuholen dauerte bei großen Videos viele Sekunden (Wunsch Mario: „Videos dauern so lange beim Laden“). null: alter Weg.
  async function videoFern(adresse, name, art) {
    const VS = window.ImagicosmosVideoSchnitt;
    if (!VS || !VS.fernDatei) return null;
    try {
      const r = await fetch(adresse);
      if (!r.ok) return null;
      const k = await r.json();
      if (!k || !k.schluessel || !(k.groesse > 0)) return null;
      const f = VS.fernDatei('/_quelle/' + k.schluessel, { groesse: k.groesse, art: art || k.art || 'video/mp4', name });
      if (/^v\d+$/.test(k.galerie || '')) f._galerie = k.galerie;   // Nummer in der Galerie, für die Historie (Karte #179)
      f._quelle = k.schluessel;                       // Kopie bei der App („Mit Gestaltung“, Bearbeitungsstand)
      return f;
    } catch (e) { return null; }
  }
  async function fetched(runde, namen, arten, keep, zeigen) {
    const out = [], alle = namen.map((_, i) => i).filter(keep);
    for (let i = 0; i < namen.length; i++) {
      if (!keep(i)) continue;
      if (zeigen) holen(alle.indexOf(i), alle.length);
      if (/^video\//.test(arten[i] || '')) { const f = await videoFern('/_wahl/' + runde + '/' + i + '/kopie', namen[i], arten[i]); if (f) { out.push(f); continue; } }
      const r = await fetch('/_wahl/' + runde + '/' + i);
      if (!r.ok) throw new Error('„' + namen[i] + '“ ließ sich nicht lesen.');
      const b = await r.blob(), f = new File([b], namen[i], { type: arten[i] || b.type || '' });
      const q = r.headers.get('X-Quelle'); if (q) f._quelle = q;   // Videos: Schlüssel der Kopie bei der App („Mit Gestaltung“)
      const m = r.headers.get('X-Media-Id'); if (m && /^\d+$/.test(m)) f._mediaId = m;   // Fotos aus dem MediaStore (Karte #166)
      out.push(f);
    }
    return out;
  }

  // ---- „Mit Gestaltung“: Videos rechnet die App selbst (VideoGestalten.java: Videochip und Grafikchip, wie WhatsApp) ----
  // auftrag wie bei APP.videoGestalten, aber ebenen[].datei und ton.datei als Nummer in dateien (PNG der Ebenen, Ton als
  // 16-Bit-PCM). Liefert { file (File mit _nativ), ton, bilder, millis, hinweis } oder null (abgebrochen); wirft bei Fehlern.
  if (APP.videoGestalten) {
    let gNr = 0;
    const gWarten = {};
    N.gestalten = (auftrag, dateien, fortschritt, abbrechen) => queue(async () => {
      await hand(dateien);
      const pfad = i => (APP.ausgabeOrt && APP.ausgabeOrt(i)) || 'teilen/' + i + '/' + dateien[i].name;   // seit 20.11.2026 eigener Ordner je Vorgang
      const a = Object.assign({}, auftrag, { ebenen: auftrag.ebenen.map(e => Object.assign({}, e, { datei: pfad(e.datei) })) });
      if (auftrag.ton) a.ton = Object.assign({}, auftrag.ton, { datei: pfad(auftrag.ton.datei) });
      const nr = ++gNr;
      const r = await new Promise((ok, no) => {
        const wache = setInterval(() => { if (abbrechen && abbrechen()) APP.videoAbbrechen(); }, 300);
        gWarten[nr] = { fortschritt, ok: v => { clearInterval(wache); ok(v); }, no: e => { clearInterval(wache); no(e); } };
        APP.videoGestalten(nr, JSON.stringify(a));
      });
      if (!r) return null;
      const antwort = await fetch('/_video/' + r.name);
      if (!antwort.ok) throw new Error('Das Video ließ sich nicht lesen.');
      const f = new File([await antwort.blob()], auftrag.anzeige || r.name, { type: 'video/mp4' });
      f._nativ = r.name;
      return Object.assign({ file: f }, r);
    });
    N.videoStand = (nr, v) => { const w = gWarten[nr]; if (w && w.fortschritt) w.fortschritt(v); };
    N.videoFertig = (nr, r, fehler) => {
      const w = gWarten[nr]; if (!w) return;
      delete gWarten[nr];
      if (r) w.ok(r); else if (fehler === 'abgebrochen') w.ok(null); else w.no(new Error(fehler || 'unbekannter Fehler'));
    };
    N.videoAusGalerie = (nr, name) => /^v\d+$/.test(nr) ? videoFern('/_galerie/kopie/' + nr, name || 'video.mp4', '') : Promise.resolve(null);   // Historie (Karte #179)
    N.quelleDa = k => !!k && APP.quelleDa(k);
    N.quelleSichern = file => queue(async () => { await hand([file]); return APP.quelleAusAusgabe() || null; });
    N.quellenBehalten = liste => { try { APP.quellenBehalten(JSON.stringify(liste)); } catch (e) {} };
  }
  const isStyle = (name, art) => /^text\/|json/.test(art) || /\.(imagistil|json|txt)$/i.test(name);
  const locHint = files => {
    if (APP.ortAusFotosErlaubt() || !files.some(f => f.type.startsWith('image/')) || localStorage.getItem('imagiclique.orthinweis')) return;
    localStorage.setItem('imagiclique.orthinweis', '1');
    setTimeout(() => say('Imagiclique darf den Aufnahmeort der Fotos nicht lesen – „Infos zum Ort“ kennt dann den Ort des Fotos nicht. Erlauben: Einstellungen des Handys → Apps → Imagiclique → Berechtigungen → Fotos und Videos → „Alle zulassen“.', 12000), 1500);
  };
  // „Fotos wählen“: Auswahl wie in der Galerie (gemeinsamer Baustein fotoauswahl, bausteine/foto-auswahl.js). Die App
  // liefert die Fotos des Handys unter /_galerie/… – im Original, also mit Aufnahmeort. Videos und Fotos aus anderen
  // Quellen holt der zweite Knopf „Galerie des Handys“ (APP.fotosWaehlen). Eine ältere App ohne galerieOeffnen
  // oder ohne Zugriff auf die Fotos nimmt gleich diesen Weg.
  N.pick = () => APP.galerieOeffnen && window.ImagicosmosFotoAuswahl ? APP.galerieOeffnen() : APP.fotosWaehlen();
  // Ohne Zugriff auf alle Fotos nimmt die App die Auswahl von Android, und Android entfernt dort den Aufnahmeort (E54, 28.11.2026,
  // Karte #61: bei Mario fehlte „Immer alle zulassen“). Höchstens einmal am Tag fragen; „Zugriff erlauben“ öffnet die Einstellungen der App.
  const ortFrage = async () => {
    if (!APP.einstellungenOeffnen) return false;
    const heute = new Date().toDateString();
    if (localStorage.getItem('imagiclique.ortfrage') === heute) return false;
    localStorage.setItem('imagiclique.ortfrage', heute);
    const ja = await frage('Imagiclique hat keinen Zugriff auf alle Fotos. Deshalb öffnet sich die Auswahl von Android, und Android entfernt dabei den Aufnahmeort – „Infos zum Ort“ und die KI kennen den Ort dann nicht. Erlauben: in den Einstellungen bei „Fotos und Videos“ „Immer alle zulassen“ wählen.',
      { titel: 'Aufnahmeort fehlt', ja: 'Zugriff erlauben', nein: 'Ohne Ort weiter' });
    if (ja) { APP.einstellungenOeffnen(); return true; }
    return false;
  };
  N.galerie = async erlaubt => {
    if (!erlaubt) { if (!await ortFrage()) APP.fotosWaehlen(); return; }
    try {
      await restoring;
      const frei = MAX_PHOTOS - pool.length;
      if (frei <= 0) { say(`Höchstens ${MAX_PHOTOS} Fotos. Bitte zuerst eines löschen.`); return; }
      // Sterne aus Imagicoll (Karte #69, wie Imagicruise #70): Die Hülle gibt sie in der Liste mit (Eintrag.sterne). Erst die Liste
      // holen, damit Sterne, Filter „ab 4 ★ · Unbewertet“ und „Beste wählen“ nur erscheinen, wenn wirklich Fotos bewertet sind.
      const r0 = await fetch('/_galerie/liste');
      if (!r0.ok) throw new Error('Die Fotos des Handys konnten nicht gelesen werden.');
      const galerie = await r0.json(), bewertet = galerie.some(e => e && e.sterne);
      const wahl = await ImagicosmosFotoAuswahl.oeffnen({
        quelle: Object.assign({
          liste: () => galerie,
          vorschau: e => '/_galerie/vorschau/' + e.id,
        }, bewertet ? { sterne: e => e.sterne || null } : {}),
        // „★ Beste“ im Kopf jedes Tages mit Fotos ab 4 ★ (fotoauswahl 1.7.0), nicht oben: meist geht es um den Status des Tages
        beste: { proTag: 5, ab: 4, knopf: 'tag' },
        // Lange drücken öffnet ein Foto groß; ist Imagicoll installiert, dort „★ In Imagicoll bewerten“ (fotoauswahl 1.5.0)
        bild: e => (e.video ? '/_galerie/vorschau/' : '/_galerie/bild/') + e.id,
        bewertenLassen: APP.imagicollDa && APP.imagicollDa() ? { text: '★ In Imagicoll bewerten', aktion: imagicollBewerten } : null,
        titel: 'Fotos wählen', knopf: 'Übernehmen', hoechstens: frei,
        weitere: { text: 'Galerie', aktion: () => APP.fotosWaehlen() },
        // Filter: Zeitraum, Herkunft und Format (Karte #246), alles aus der Galerie des Handys. Ohne die Angabe (ältere App) fehlt die Zeile.
        filterFenster: {
          herkunft: e => { const H = window.ImagicosmosHerkunft, art = H && e.ordner ? H.erkennen({ name: e.name, ordner: e.ordner, handy: true }) : ''; return art ? H.text(art) : null; },
          format: e => e.breite && e.hoehe ? { breite: e.breite, hoehe: e.hoehe, drehung: e.drehung || 0 } : null,
        },
      });
      if (!wahl || !wahl.length) return;
      await ausGalerie(wahl);
    } catch (e) { say(e.message || 'Die Auswahl konnte nicht gelesen werden.', 5000); }
    finally { holenEnde(); }
  };
  // „Aus Imagicoll wählen“ (Karte #246): Imagicoll öffnet seine eigene Auswahl mit Filtern nach Personen, Ort und mehr. Zurück kommen nur
  // die Nummern der Fotos; Namen, Orte und Filter bleiben in Imagicoll. Ohne (oder mit älterer) Imagicoll-App bleibt der Knopf weg.
  const collKnopf = () => { const k = document.getElementById('pickcoll'); if (k) k.hidden = !(APP.imagicollAuswahlDa && APP.imagicollAuswahlDa() === true); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) collKnopf(); });   // Imagicoll inzwischen installiert oder aktualisiert
  document.addEventListener('DOMContentLoaded', collKnopf);
  N.ausImagicoll = async () => {
    await restoring;
    const frei = MAX_PHOTOS - pool.length;
    if (frei <= 0) { say(`Höchstens ${MAX_PHOTOS} Fotos. Bitte zuerst eines löschen.`); return; }
    APP.imagicollAuswaehlen(frei);
  };
  N.imagicollGewaehlt = async (liste, meldung) => {
    if (meldung) { say(String(meldung), 8000); return; }
    if (!Array.isArray(liste) || !liste.length) return;             // abgebrochen
    try { await restoring; await ausGalerie(liste.slice(0, Math.max(0, MAX_PHOTOS - pool.length))); }
    catch (e) { say(e.message || 'Die Auswahl konnte nicht gelesen werden.', 5000); }
    finally { holenEnde(); }
  };
  // Gewählte Einträge ({ id, name, video }) im Original aus der Galerie des Handys holen und in den Fotopool legen
  const ausGalerie = async wahl => {
    const files = [];
    for (const e of wahl) {
      holen(files.length, wahl.length);
      if (e.video) { const f = await videoFern('/_galerie/kopie/' + e.id, e.name || 'video.mp4', ''); if (f) { files.push(f); continue; } }
      const r = await fetch('/_galerie/original/' + e.id);
      if (!r.ok) throw new Error('„' + (e.name || 'Foto') + '“ ließ sich nicht lesen.');
      const b = await r.blob(), f = new File([b], e.name || (e.video ? 'video.mp4' : 'foto.jpg'), { type: b.type || (e.video ? 'video/mp4' : 'image/jpeg') });
      if (e.video && /^v\d+$/.test(String(e.id))) f._galerie = String(e.id);   // Karte #179
      const q = r.headers.get('X-Quelle'); if (q) f._quelle = q;   // Videos (seit fotoauswahl 1.2.0 auch hier): Kopie bei der App für „Mit Gestaltung“
      if (!e.video && /^\d+$/.test(String(e.id))) f._mediaId = String(e.id);   // Nummer im MediaStore: Erkennung aus Imagicoll (Karte #166)
      files.push(f);
    }
    locHint(files);
    await addFiles(files);
  };
  // Karte #166: Personen auf Fotos aus Imagicoll (MainActivity.erkennungLesen). ids: Nummern im MediaStore, höchstens 50.
  // → { zeilen: [Zeilen wie bei Imagicoll], imagicoll } oder null (ältere App, Fehler, nach 30 s keine Antwort). Fehlt eine Zeile,
  // prüft der Baustein personenerkennung das Foto hier selbst (index.html, kpErkennung).
  if (APP.erkennungHolen) {
    let eNr = 0;
    const eWarten = {};
    N.erkennung = ids => new Promise(ok => {
      const nr = ++eNr, uhr = setTimeout(() => { if (eWarten[nr]) { delete eWarten[nr]; ok(null); } }, 30000);
      eWarten[nr] = r => { clearTimeout(uhr); ok(r); };
      try { APP.erkennungHolen(nr, JSON.stringify(ids.map(Number).filter(n => n > 0).slice(0, 50))); }
      catch (e) { delete eWarten[nr]; clearTimeout(uhr); ok(null); }
    });
    N.erkennungFertig = (nr, r) => { const w = eWarten[nr]; if (!w) return; delete eWarten[nr]; w(r && typeof r === 'object' ? r : null); };
  }
  // Imagicoll beim Foto öffnen (Karte #69); die Antwort kommt über N.bewertet
  let bewertenWartet = null;
  const imagicollBewerten = e => {
    if (bewertenWartet) bewertenWartet.ja(null);
    return new Promise((ja, nein) => { bewertenWartet = { ja, nein }; APP.imagicollBewerten(String(e.id)); });
  };
  // Antwort von Imagicoll nach „★ In Imagicoll bewerten“: { id, sterne, abgelehnt, geaendert } oder null (nicht bewertet)
  N.bewertet = (b, meldung) => {
    const w = bewertenWartet; bewertenWartet = null;
    if (!w) return;
    if (meldung) w.nein(new Error(String(meldung)));
    else w.ja(b && typeof b === 'object' ? { sterne: +b.sterne || 0, abgelehnt: !!b.abgelehnt } : null);
  };
  N.auswahl = async (runde, namen, arten) => {
    try {
      const files = await fetched(runde, namen, arten, () => true, true);
      locHint(files);
      await addFiles(files);
    } catch (e) { say(e.message || 'Die Auswahl konnte nicht gelesen werden.', 5000); }
    finally { holenEnde(); }
  };
  // an Imagiclique geteilt oder mit Imagiclique geöffnet: Fotos, Videos, Stil-Dateien, Text
  N.geteilt = async (runde, namen, arten, text, ereignis) => {   // ereignis: getrennte Angaben als JSON-Text (#29) oder nichts
    try {
      const files = await fetched(runde, namen, arten, i => !isStyle(namen[i], arten[i]), true);
      const stile = [];
      for (const f of await fetched(runde, namen, arten, i => isStyle(namen[i], arten[i]))) stile.push(await f.text());
      holenEnde();                                    // vor einer möglichen Rückfrage („Dazunehmen“ oder „Neu beginnen“)
      locHint(files);
      // Text ohne Fotos: eine Antwort aus einer KI-App geht an die KI-Hilfe (kiGeteilt), sonst in den Text der offenen Gruppe (E45)
      await takeShared(files, stile, text || '', !files.length && !stile.length && text ? { text } : null, files.length ? ereignis : null);
    } catch (e) { say('Die geteilten Dateien konnten nicht übernommen werden.', 5000); }
    finally { holenEnde(); }
  };
  // Link auf einen Stil oder ein Layout (app.imagiclique.de/?stil=…, früher …/imagiclique-app/?stil=…, oder #stil=… / #layout=… / #collage=…)
  N.link = (q, h) => {
    history.replaceState(history.state, '', location.pathname + (q ? '?' + q : '') + (h ? '#' + h : ''));
    openStyleLink();
  };
  N.meldung = t => say(String(t), 5000);
  // Zurück-Taste des Handys: Die Oberfläche führt offene Seiten und die Ansichten Bearbeiten/Senden im Verlauf
  // (layer, deep im Hauptskript). false = nichts mehr offen, die App darf in den Hintergrund.
  N.zurueck = () => {
    if (window.ImagicosmosEinwilligung && ImagicosmosEinwilligung.fensterSchliessen()) return true;   // Fenster „Personen auf X Fotos“ (Baustein einwilligung, Karte #167): Zurück = Abbrechen
    if (window.ImagicosmosKiPersonen && ImagicosmosKiPersonen.vorschauSchliessen()) return true;   // Vorschau „So geht es an die KI“ (Baustein ki, Karte #166)
    if (window.ImagicosmosOrtsInfo && ImagicosmosOrtsInfo.blattSchliessen()) return true;   // Blatt „Infos zum Ort“ (Baustein ortsinfo, Karte #164)
    const frage = document.querySelector('#ds-frage[open]');          // offene Rückfrage (Baustein design): Zurück heißt Abbrechen
    if (frage) { frage.close(); return true; }
    if (window.ImagicosmosDesign && ImagicosmosDesign.arbeitLaeuft()) return true;   // während der Ladeanzeige nichts tun
    const blatt = document.querySelector('dialog.gs-blatt[open]');      // Sticker- oder Emoji-Blatt (Baustein gestalten): Zurück schließt es
    if (blatt) { blatt.dispatchEvent(new Event('cancel', { cancelable: true })); return true; }
    const fgBlatt = document.querySelector('.fg-blatt');                 // Blatt einer Gruppe (Baustein fotogruppen): Zurück schließt es
    if (fgBlatt && fgBlatt.schliessen) { fgBlatt.schliessen(); return true; }
    const wahl = document.querySelector('dialog.fa-fenster[open]');   // offene Fotoauswahl: erst die große Ansicht schließen, dann Abbrechen
    if (wahl) { if (!(window.ImagicosmosFotoAuswahl && ImagicosmosFotoAuswahl.zurueck && ImagicosmosFotoAuswahl.zurueck())) wahl.close(); return true; }
    try { if (layer || deep) { history.back(); return true; } } catch (e) {}
    return false;
  };

  // ---- Leisten von Android in der Farbe der Oberfläche (hell/dunkel) ----
  const bars = () => {
    const m = document.querySelector('meta[name=theme-color]');
    if (m) APP.design(m.content, document.documentElement.dataset.theme === 'light');
  };
  document.addEventListener('DOMContentLoaded', () => {
    const m = document.querySelector('meta[name=theme-color]');
    if (m) new MutationObserver(bars).observe(m, { attributes: true });
    bars();
  });

  // Die Oberfläche steht und der Bearbeitungsstand ist geladen: Jetzt darf die App Geteiltes zustellen.
  // ---- Karte #33: Gemini Nano auf dem Handy (ML Kit GenAI, GeminiNano.java) ----
  // Erste Wahl hinter „✨ Mit KI verbessern“: oben auf der Seite #kihilfe der Teil #nanocard (index.html). Er erscheint nur, wenn das
  // Gerät Gemini Nano kann (bereit, ladbar oder lädt gerade); sonst bleibt alles wie bisher (KI-Hilfe darunter, eigener Schlüssel).
  // Korrigieren: fertige Aufgabe Proofreading, fehlt sie, dieselbe Aufgabe über die Prompt API. Zusammenfassen: Prompt API.
  // Ergebnisse übernimmt aiApply() (index.html), „Rückgängig“ im Thema Text holt den Stand davor zurück.
  if (APP.nanoDa && APP.nanoDa()) {
    const zustand = {}, offen = {};
    let nr = 0, laeuft = false;
    const el = id => document.getElementById(id);
    const z = t => { const o = zustand[t]; return o && o.ok !== false ? o.zustand : 'nicht'; };
    // Laden (Nachbesserung, Mario 08.12.2026: „man erkennt keinen Fortschritt“, „man kann Korrigieren drücken, obwohl die KI
    // noch nicht heruntergeladen ist“): Korrigieren und Zusammenfassen erst, wenn nichts mehr zu laden ist. Während des Ladens ein
    // Balken mit MB und Prozent (ohne Größe ein laufender Balken mit der Zeit seit dem Start) und alle 3 s eine Nachfrage beim Handy,
    // damit das Ende auch ohne Rückmeldung von AICore ankommt.
    const TEILNAME = { korrigieren: 'Korrigieren', prompt: 'Zusammenfassen' };
    let laden = null, takt = 0;      // laden: { teile, teil, bytes, gesamt, start } solange geladen wird
    const mb = b => Math.round(b / 1048576).toLocaleString('de-DE') + ' MB';
    const dauer = ms => { const t = Math.floor(ms / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
    const takten = an => {
      if (an && !takt) takt = setInterval(() => {
        const seite = el('kihilfe');
        if (seite && seite.classList.contains('on')) APP.nanoStatus();
        zeigen();
      }, 3000);
      if (!an && takt) { clearInterval(takt); takt = 0; }
    };
    const zeigen = () => {
      const card = el('nanocard'); if (!card) return;
      const k = z('korrigieren'), p = z('prompt'), alle = [k, p];
      const offen = ['korrigieren', 'prompt'].filter(t => z(t) === 'ladbar' || z(t) === 'laedt');
      const laedt = !!laden || alle.includes('laedt');
      const fertig = !offen.length && !laden;
      card.hidden = alle.every(x => x === 'nicht');
      el('nanokorr').hidden = !(fertig && (k === 'bereit' || p === 'bereit'));
      el('nanozus').hidden = !(fertig && p === 'bereit');
      el('nanokorr').disabled = el('nanozus').disabled = laeuft;
      el('nanoladen').hidden = laedt || !offen.length;
      const balken = el('nanobalken'), info = el('nanoinfo');
      balken.hidden = !laedt;
      takten(laedt);
      if (laedt) {
        const l = laden || {}, i = l.teile ? l.teile.indexOf(l.teil) : -1;
        const teil = l.teile && l.teile.length > 1 && i >= 0 ? ` (Teil ${i + 1} von ${l.teile.length}: ${TEILNAME[l.teil]})` : '';
        const pz = l.gesamt > 0 ? Math.min(100, Math.round(100 * (l.bytes || 0) / l.gesamt)) : -1;
        balken.classList.toggle('offen', pz < 0);
        balken.firstElementChild.style.width = pz < 0 ? '' : pz + '%';
        info.textContent = 'Die KI wird aufs Handy geladen' + teil + ': '
          + (pz >= 0 ? `${mb(l.bytes || 0)} von ${mb(l.gesamt)} (${pz} %)` : 'seit ' + dauer(Date.now() - (l.start || Date.now())))
          + '. Das kann einige Minuten dauern. Lass die Seite offen; Korrigieren und Zusammenfassen erscheinen, sobald alles da ist.';
      } else if (offen.length) {
        info.textContent = 'Die KI muss einmal aufs Handy geladen werden (am besten im WLAN). Erst danach kannst du korrigieren und zusammenfassen.';
      } else if (!laeuft && /geladen/.test(info.textContent)) info.textContent = '';
    };
    const ausgabe = () => el('nanoout');
    const hinweis = (t, warn) => { const n = document.createElement('div'); n.className = warn ? 'warn' : 'hint'; n.style.marginTop = '10px'; n.textContent = t; ausgabe().appendChild(n); };
    const karte = o => { textKarte(ausgabe(), o); ausgabe().lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };   // gleiche Karte wie bei der KI-Hilfe (Karte #218)
    const sek = ms => (Math.max(ms, 100) / 1000).toFixed(1).replace('.', ',') + ' s';
    // Aufträge an das Handy: jeder bekommt eine Nummer, fertig() kommt, wenn alle einer Runde zurück sind
    const runde = (auftraege, fertig) => {
      laeuft = true; zeigen(); ausgabe().innerHTML = ''; el('nanoinfo').textContent = '⏳ Die KI auf dem Handy arbeitet …';
      const erg = {}; let rest = auftraege.length;
      auftraege.forEach(([name, art, text]) => {
        const n = ++nr;
        offen[n] = o => {
          erg[name] = o;
          if (--rest) return;
          laeuft = false; el('nanoinfo').textContent = ''; zeigen(); fertig(erg);
        };
        APP.nanoAusfuehren(n, art, text);
      });
    };
    const fehlerText = o => 'Das hat nicht geklappt' + (o && o.fehler ? ' (' + o.fehler + (o.code != null ? ', Code ' + o.code : '') + ')' : '') + '. Du kannst unten die KI-Hilfe nehmen.';
    const erster = o => o && o.ok && (o.texte || []).map(t => String(t || '').trim()).find(Boolean) || '';
    el('nanokorr').onclick = () => {
      const titel = el('title').value.trim(), text = el('text').value.trim();
      if (!titel && !text) { say('Schreib zuerst einen Titel oder Text.'); return; }
      const art = z('korrigieren') === 'bereit' ? 'korrigieren' : 'p-korrigieren';
      runde([titel && ['title', art, titel], text && ['text', art, text]].filter(Boolean), erg => {
        const neu = {}, fehl = Object.values(erg).find(o => !o.ok); let ms = 0;
        Object.keys(erg).forEach(f => { ms = Math.max(ms, erg[f].ms || 0); const t = erster(erg[f]); if (t && t !== (f === 'title' ? titel : text)) neu[f] = t; });
        if (fehl && !Object.keys(neu).length) { hinweis(fehlerText(fehl), true); return; }
        if (!Object.keys(neu).length) { hinweis('Keine Fehler gefunden (' + sek(ms) + ').'); return; }
        karte({ name: 'Korrigiert', meta: 'Gemini Nano auf dem Handy · ' + sek(ms), titel: neu.title, titelAn: true, text: neu.text });
        if (fehl) hinweis(fehlerText(fehl), true);
      });
    };
    el('nanozus').onclick = () => {
      const text = el('text').value.trim();
      if (!text) { say('Schreib zuerst einen Text.'); return; }
      runde([['text', 'zusammenfassen', text]], erg => {
        const o = erg.text, t = erster(o);
        if (!t) { hinweis(o && o.ok ? 'Die KI hat keine Zusammenfassung geliefert.' : fehlerText(o), true); return; }
        karte({ name: 'Zusammenfassung', meta: 'Gemini Nano auf dem Handy · ' + sek(o.ms || 0), text: t, alsTitel: t });
      });
    };
    el('nanoladen').onclick = () => {
      const teile = ['korrigieren', 'prompt'].filter(t => z(t) === 'ladbar' || z(t) === 'laedt');
      laden = { teile, teil: teile[0], bytes: 0, gesamt: 0, start: Date.now() }; zeigen(); APP.nanoLaden();
    };
    N.nano = o => {
      if (!o) return;
      if (o.was === 'status') {
        zustand[o.teil] = o;
        // fertig geladen: nichts mehr ladbar und nichts lädt mehr
        if (laden && ['korrigieren', 'prompt'].every(t => z(t) !== 'ladbar' && z(t) !== 'laedt')) { laden = null; say('Die KI ist jetzt auf dem Handy.'); }
        zeigen();
      }
      else if (o.was === 'laden') {
        if (o.schritt === 'fehler') {
          laden = null; zeigen();
          el('nanoinfo').textContent = 'Laden hat nicht geklappt' + (o.fehler ? ' (' + o.fehler + ')' : '') + '. Versuch es später noch einmal, am besten im WLAN.';
          return;
        }
        if (!laden) laden = { teile: [o.teil], start: Date.now() };
        if (laden.teil !== o.teil) { laden.teil = o.teil; laden.bytes = 0; laden.gesamt = 0; }
        if (o.gesamt) laden.gesamt = o.gesamt;
        if (o.schritt === 'fortschritt') laden.bytes = o.bytes;
        if (o.schritt === 'fertig') laden.bytes = laden.gesamt;
        zeigen();
      } else if (o.was === 'ergebnis' && offen[o.nr]) { const f = offen[o.nr]; delete offen[o.nr]; f(o); }
    };
    N.nanoZeigen = () => { if (!laeuft) APP.nanoStatus(); };
  }

  window.addEventListener('load', () => {
    let p = null; try { p = restoring; } catch (e) {}
    Promise.resolve(p).catch(() => {}).then(() => APP.bereit());
  });
})();
