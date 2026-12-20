/* Araç Paneli: ana panel + cihaz testi + Spotify Lite.
   Hiçbir veri sunucuya gönderilmez; notlar ve oturum yalnız bu tarayıcıda durur. */
(() => {
  'use strict';

  const CFG = window.PANEL_CONFIG || {};
  const VERSION = CFG.version || '0';
  const $ = (s, r = document) => r.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fmtTime = (ts) => {
    if (!ts) return '—';
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

  // Android'de :active'in dokunuşta anında görünmesi için.
  document.addEventListener('touchstart', () => {}, { passive: true });

  /* ------------------------------------------------------------------ */
  /* Depolama (localStorage yoksa bellekte tutar)                        */
  /* ------------------------------------------------------------------ */
  const store = (() => {
    let ok = false;
    const mem = {};
    try {
      localStorage.setItem('__t', '1');
      ok = localStorage.getItem('__t') === '1';
      localStorage.removeItem('__t');
    } catch (_) { ok = false; }
    return {
      ok,
      get(k, d = null) {
        try {
          const v = ok ? localStorage.getItem(k) : mem[k];
          return v == null ? d : JSON.parse(v);
        } catch (_) { return d; }
      },
      set(k, v) {
        const s = JSON.stringify(v);
        try { if (ok) localStorage.setItem(k, s); else mem[k] = s; } catch (_) { mem[k] = s; }
      },
      del(k) { try { if (ok) localStorage.removeItem(k); delete mem[k]; } catch (_) {} },
    };
  })();

  const visits = store.get('panel.visits', { first: 0, last: 0, count: 0 });
  const prevVisit = visits.last;
  visits.first = visits.first || Date.now();
  visits.last = Date.now();
  visits.count += 1;
  store.set('panel.visits', visits);

  function toast(text, ms = 3500) {
    const t = $('#toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, ms);
  }

  /* ------------------------------------------------------------------ */
  /* Test notları                                                        */
  /* ------------------------------------------------------------------ */
  const STAGES = [
    ['panel', 'Panel açıldı, iki kutu kaydırmasız sığdı'],
    ['kamera', 'Kabin kamerası önizlemesi görüldü'],
    ['mikrofon', 'Mikrofon seviyesi hareket etti'],
    ['indir', 'Metin dosyası indi'],
    ['apk_indir', 'Deneme APK indi'],
    ['apk_kur', 'APK kuruldu, "T10F Deneme" açıldı'],
    ['wa_acildi', 'WhatsApp Web resmî sayfası açıldı'],
    ['wa_qr', 'QR çıktı, telefonla giriş yapıldı'],
    ['wa_arama', 'Görüntülü arama simgesi var'],
    ['wa_gorusme', '30 sn görüntülü görüşme: iki taraf da gördü ve duydu'],
    ['wa_geri', 'Geri tuşuyla panele dönüldü'],
    ['wa_oturum', 'Yeniden açınca WhatsApp oturumu duruyordu'],
    ['sp_giris', 'Spotify girişi'],
    ['sp_liste', 'Çalma listelerim geldi'],
    ['sp_sdk', 'Oynatıcı hazır (SDK)'],
    ['sp_ses', '30 sn araç hoparlöründen müzik'],
    ['sp_kontrol', 'Duraklat/devam ve ileri/geri çalıştı'],
    ['yeniden', 'Panel kapatıp açınca adres ve oturum yerindeydi'],
  ];
  const notes = {
    all() { return store.get('panel.notes', {}); },
    set(id, v, d) {
      const n = this.all();
      if (v === '') delete n[id];
      else n[id] = { v, d: d || '', t: Date.now() };
      store.set('panel.notes', n);
      renderNotes();
    },
  };

  function renderNotes() {
    const box = $('#noteList');
    if (!box) return;
    const n = notes.all();
    box.textContent = '';
    for (const [id, label] of STAGES) {
      const cur = n[id] || { v: '' };
      const row = document.createElement('div');
      row.className = 'note';
      const lbl = document.createElement('div');
      lbl.className = 'lbl';
      lbl.textContent = label;
      if (cur.d) {
        const sm = document.createElement('small');
        sm.textContent = cur.d;
        lbl.appendChild(sm);
      }
      const seg = document.createElement('div');
      seg.className = 'seg';
      for (const [v, txt, aria] of [['gecti', '✓', 'Geçti'], ['kaldi', '✕', 'Kaldı'], ['', '–', 'Denenmedi']]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.v = v;
        b.textContent = txt;
        b.setAttribute('aria-label', aria);
        if (cur.v === v) b.classList.add('on');
        b.addEventListener('click', () => notes.set(id, v, v === (n[id] && n[id].v) ? n[id].d : ''));
        seg.appendChild(b);
      }
      row.append(lbl, seg);
      box.appendChild(row);
    }
    renderDiag();
  }

  /* ------------------------------------------------------------------ */
  /* Görünümler (hash yönlendirme)                                       */
  /* ------------------------------------------------------------------ */
  let current = null;
  const views = {
    home: { enter: enterHome, leave() {} },
    test: { enter: () => Dev.enter(), leave: () => Dev.stopAll('ekrandan çıkıldı') },
    spotify: { enter: () => Sp.enter(), leave() {} },
  };
  function route() {
    const name = (location.hash.replace(/^#\/?/, '').split(/[?/]/)[0]) || 'home';
    const next = views[name] ? name : 'home';
    if (current === next) return;
    if (current) views[current].leave();
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.dataset.view === next));
    current = next;
    window.scrollTo(0, 0);
    views[next].enter();
  }

  /* ------------------------------------------------------------------ */
  /* Ana panel                                                           */
  /* ------------------------------------------------------------------ */
  function enterHome() {
    const meta = $('#homeMeta');
    const parts = [`v${VERSION}`];
    parts.push(store.ok ? `açılış ${visits.count}` : 'depolama yok');
    meta.textContent = parts.join(' · ');
  }

  // Tam ekran: yalnız destekleniyorsa görünür.
  (() => {
    const de = document.documentElement;
    const req = de.requestFullscreen || de.webkitRequestFullscreen;
    const enabled = document.fullscreenEnabled || document.webkitFullscreenEnabled;
    const btn = $('#fsBtn');
    if (!req || !enabled) return;
    btn.hidden = false;
    const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
    const sync = () => { btn.textContent = isFs() ? 'Tam ekrandan çık' : 'Tam ekran'; };
    btn.addEventListener('click', async () => {
      try {
        if (isFs()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else await req.call(de, { navigationUI: 'hide' });
      } catch (e) { toast(`Tam ekran açılamadı (${e.name || 'hata'})`); }
      sync();
    });
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
  })();

  // WhatsApp kutusu: aynı sekmede resmî sayfa. Spotify çalıyorsa önce duraklat.
  $('#tileWa').addEventListener('click', (e) => {
    store.set('panel.leave', { to: 'whatsapp', t: Date.now() });
    if (!Sp.isPlaying()) return; // olağan bağlantı gibi gitsin
    e.preventDefault();
    const href = e.currentTarget.href;
    Sp.pauseForLeave().finally(() => location.assign(href));
  });

  // WhatsApp'tan geri dönüşü teknik olarak gözle (içerik okunmaz).
  function navType() {
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      return nav ? nav.type : '';
    } catch (_) { return ''; }
  }
  function checkReturn(persisted) {
    const lv = store.get('panel.leave');
    if (!lv || Date.now() - lv.t > 6 * 3600e3) return;
    const how = persisted ? 'back_forward (önbellekten)' : navType() || 'bilinmiyor';
    store.set('panel.return', { from: lv.to, how, t: Date.now(), after: Date.now() - lv.t });
    store.del('panel.leave');
    if (lv.to === 'whatsapp') {
      if (persisted || navType() === 'back_forward') {
        notes.set('wa_geri', 'gecti', `otomatik: Geri ile dönüldü (${how})`);
        toast("WhatsApp'tan Geri tuşuyla dönüldü.");
      } else {
        toast(`WhatsApp'tan dönüldü (${how}).`);
      }
    }
  }
  window.addEventListener('pageshow', (e) => { if (e.persisted) { checkReturn(true); route(); } });

  /* ------------------------------------------------------------------ */
  /* Cihaz testi                                                         */
  /* ------------------------------------------------------------------ */
  const ERR_TEXT = {
    'API yok': 'Bu tarayıcıda kamera/mikrofon arayüzü yok (navigator.mediaDevices.getUserMedia bulunamadı).',
    NotAllowedError: 'İzin verilmedi (NotAllowedError). İzni kimin ya da neyin reddettiği bu sayfadan görülemiyor.',
    NotFoundError: 'Cihaz bulunamadı (NotFoundError). Tarayıcı bu türde bir giriş cihazı listelemiyor.',
    NotReadableError: 'Cihaz açılamadı (NotReadableError). Tarayıcı cihazı görüyor ama okuyamıyor.',
    OverconstrainedError: 'Seçilen cihaz kullanılamadı (OverconstrainedError).',
    SecurityError: 'Güvenlik engeli (SecurityError). Sayfa bu özelliği kullanamıyor.',
    AbortError: 'İşlem yarıda kesildi (AbortError).',
    TypeError: 'Geçersiz istek (TypeError).',
  };
  const errText = (name) => ERR_TEXT[name] || `Beklenmeyen hata (${name}).`;

  const Dev = (() => {
    let camStream = null;
    let micStream = null;
    let audioCtx = null;
    let raf = 0;
    let checks = null;
    const res = store.get('panel.devres', {});
    const save = () => store.set('panel.devres', res);
    const hasGum = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

    async function permState(name) {
      try {
        if (!navigator.permissions || !navigator.permissions.query) return 'API yok';
        const s = await navigator.permissions.query({ name });
        return s.state;
      } catch (_) { return 'bilinmiyor'; }
    }

    async function widevine() {
      if (!navigator.requestMediaKeySystemAccess) return { ok: false, err: 'EME API yok' };
      try {
        await navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{
          initDataTypes: ['cenc'],
          audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"' }],
        }]);
        return { ok: true };
      } catch (e) { return { ok: false, err: e.name || 'hata' }; }
    }

    // Yalnız yerel aday sayısı; STUN/TURN sunucusu kullanılmaz, ağa çıkılmaz.
    async function rtc() {
      if (!window.RTCPeerConnection) return { ok: false, err: 'API yok' };
      let pc;
      try {
        pc = new RTCPeerConnection({ iceServers: [] });
        pc.createDataChannel('t');
        await pc.setLocalDescription(await pc.createOffer());
        const n = await new Promise((resolve) => {
          let c = 0;
          const to = setTimeout(() => resolve(c), 2000);
          pc.onicecandidate = (e) => { if (e.candidate) c += 1; else { clearTimeout(to); resolve(c); } };
        });
        return { ok: true, cand: n };
      } catch (e) {
        return { ok: false, err: e.name || 'hata' };
      } finally { try { pc && pc.close(); } catch (_) {} }
    }

    async function runChecks() {
      const md = !!navigator.mediaDevices;
      const c = {
        https: location.protocol === 'https:',
        secure: !!window.isSecureContext,
        md,
        gum: hasGum(),
        enumerate: !!(md && navigator.mediaDevices.enumerateDevices),
        rtc: await rtc(),
        permCam: await permState('camera'),
        permMic: await permState('microphone'),
        wv: await widevine(),
        fs: !!(document.fullscreenEnabled || document.webkitFullscreenEnabled),
        storage: store.ok,
        screen: `${window.innerWidth}×${window.innerHeight} @${(window.devicePixelRatio || 1).toFixed(2)}`,
        ua: navigator.userAgent,
        // Yalnız tarayıcı kimlik metnine (UA) göre: Android WebView 'wv' işareti taşır.
        uaWebView: /\bwv\b/.test(navigator.userAgent),
        uaMobile: /Mobile/i.test(navigator.userAgent),
      };
      checks = c;
      renderChecks();
      renderDiag();
      return c;
    }

    function li(k, v, cls) {
      const el = document.createElement('li');
      const a = document.createElement('span'); a.className = 'k'; a.textContent = k;
      const b = document.createElement('span'); b.className = `v ${cls || ''}`; b.textContent = v;
      el.append(a, b);
      return el;
    }
    const yn = (x) => (x ? ['var', 'ok'] : ['yok', 'bad']);
    function renderChecks() {
      const ul = $('#checks');
      if (!ul || !checks) return;
      const c = checks;
      ul.textContent = '';
      ul.append(
        li('HTTPS / güvenli bağlam', `${c.https ? 'evet' : 'hayır'} / ${c.secure ? 'evet' : 'hayır'}`, c.https && c.secure ? 'ok' : 'bad'),
        li('mediaDevices', ...yn(c.md)),
        li('getUserMedia', ...yn(c.gum)),
        li('enumerateDevices', ...yn(c.enumerate)),
        li('RTCPeerConnection', c.rtc.ok ? `var (yerel aday ${c.rtc.cand})` : `yok (${c.rtc.err})`, c.rtc.ok ? 'ok' : 'bad'),
        li('İzin durumu kamera / mikrofon', `${c.permCam} / ${c.permMic}`, c.permCam === 'denied' || c.permMic === 'denied' ? 'warn' : ''),
        li('Widevine (Spotify için)', c.wv.ok ? 'var' : `yok (${c.wv.err})`, c.wv.ok ? 'ok' : 'warn'),
        li('Tam ekran', c.fs ? 'destekleniyor' : 'yok', c.fs ? 'ok' : ''),
        li('Kalıcı depolama', c.storage ? `var (ilk açılış ${fmtTime(visits.first)})` : 'yok', c.storage ? 'ok' : 'warn'),
        li('Gömülü tarayıcı (UA\'ya göre)', c.uaWebView ? 'evet, Android WebView (wv)' : 'işaret yok', c.uaWebView ? 'warn' : ''),
        li('Mobil kimlik (UA)', c.uaMobile ? 'evet' : 'hayır'),
        li('Ekran', c.screen),
        li('Tarayıcı', c.ua),
      );
    }

    async function listDevices() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return { cams: [], mics: [] };
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        return { cams: all.filter((d) => d.kind === 'videoinput'), mics: all.filter((d) => d.kind === 'audioinput') };
      } catch (_) { return { cams: [], mics: [] }; }
    }
    function fillSelect(sel, list, base, activeId) {
      const prev = sel.value;
      sel.textContent = '';
      list.forEach((d, i) => {
        const o = document.createElement('option');
        o.value = d.deviceId;
        o.textContent = d.label || `${base} ${i + 1}`;
        sel.appendChild(o);
      });
      if (activeId && list.some((d) => d.deviceId === activeId)) sel.value = activeId;
      else if (prev && list.some((d) => d.deviceId === prev)) sel.value = prev;
      sel.hidden = list.length < 2;
    }
    async function refreshDevices(activeCam, activeMic) {
      const { cams, mics } = await listDevices();
      fillSelect($('#camSel'), cams, 'Kamera', activeCam);
      fillSelect($('#micSel'), mics, 'Mikrofon', activeMic);
      res.camCount = cams.length;
      res.micCount = mics.length;
      save();
    }

    function msg(id, text, cls) {
      const el = $(id);
      el.textContent = text;
      el.className = `msg ${cls || ''}`;
    }

    async function startCam() {
      stopCam();
      if (!hasGum()) {
        res.cam = { ok: false, err: 'API yok', t: Date.now() }; save();
        msg('#camMsg', errText('API yok'), 'bad');
        notes.set('kamera', 'kaldi', 'API yok');
        return;
      }
      const sel = $('#camSel');
      const id = !sel.hidden && sel.value ? sel.value : '';
      const constraints = { audio: false, video: id ? { deviceId: { exact: id } } : { width: { ideal: 1280 }, height: { ideal: 720 } } };
      msg('#camMsg', 'Kamera isteniyor…', 'warn');
      const t0 = performance.now();
      try {
        camStream = await navigator.mediaDevices.getUserMedia(constraints);
        const ms = Math.round(performance.now() - t0);
        const v = $('#camVideo');
        v.srcObject = camStream;
        try { await v.play(); } catch (_) {}
        $('#camEmpty').hidden = true;
        const track = camStream.getVideoTracks()[0];
        const st = track && track.getSettings ? track.getSettings() : {};
        track && track.addEventListener('ended', () => msg('#camMsg', 'Kamera akışı kendiliğinden kesildi (ended).', 'warn'));
        res.cam = { ok: true, ms, size: st.width ? `${st.width}×${st.height}` : '', t: Date.now() }; save();
        msg('#camMsg', `Kamera açıldı${st.width ? ` (${st.width}×${st.height})` : ''}. Görüntü sende mi, aşağıdan teyit et.`, 'ok');
        $('#camAsk').hidden = false;
        await refreshDevices(st.deviceId, null);
      } catch (e) {
        const ms = Math.round(performance.now() - t0);
        res.cam = { ok: false, err: e.name || 'hata', ms, t: Date.now() }; save();
        msg('#camMsg', `${errText(e.name)} Yanıt süresi: ${ms} ms.`, 'bad');
        notes.set('kamera', 'kaldi', `${e.name || 'hata'} (${ms} ms)`);
      }
      renderDiag();
    }

    function stopCam() {
      if (camStream) camStream.getTracks().forEach((t) => t.stop());
      camStream = null;
      const v = $('#camVideo');
      if (v) { v.pause(); v.srcObject = null; }
      const e = $('#camEmpty'); if (e) e.hidden = false;
      const a = $('#camAsk'); if (a) a.hidden = true;
    }

    async function startMic() {
      stopMic();
      if (!hasGum()) {
        res.mic = { ok: false, err: 'API yok', t: Date.now() }; save();
        msg('#micMsg', errText('API yok'), 'bad');
        notes.set('mikrofon', 'kaldi', 'API yok');
        return;
      }
      const sel = $('#micSel');
      const id = !sel.hidden && sel.value ? sel.value : '';
      const constraints = { video: false, audio: id ? { deviceId: { exact: id } } : true };
      msg('#micMsg', 'Mikrofon isteniyor…', 'warn');
      const t0 = performance.now();
      try {
        micStream = await navigator.mediaDevices.getUserMedia(constraints);
        const ms = Math.round(performance.now() - t0);
        const AC = window.AudioContext || window.webkitAudioContext;
        let peak = 0;
        if (AC) {
          audioCtx = new AC();
          try { await audioCtx.resume(); } catch (_) {}
          const src = audioCtx.createMediaStreamSource(micStream);
          const an = audioCtx.createAnalyser();
          an.fftSize = 1024;
          src.connect(an); // hoparlöre (destination) bağlanmaz: geri besleme yok
          const buf = new Uint8Array(an.fftSize);
          const bar = $('#micBar');
          const loop = () => {
            an.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; sum += x * x; }
            const rms = Math.sqrt(sum / buf.length);
            const level = Math.min(1, rms * 4);
            if (level > peak) peak = level;
            bar.style.width = `${Math.round(level * 100)}%`;
            if (peak > 0.08 && res.mic && !res.mic.moved) { res.mic.moved = true; save(); }
            raf = requestAnimationFrame(loop);
          };
          loop();
        }
        const track = micStream.getAudioTracks()[0];
        const st = track && track.getSettings ? track.getSettings() : {};
        track && track.addEventListener('ended', () => msg('#micMsg', 'Mikrofon akışı kendiliğinden kesildi (ended).', 'warn'));
        res.mic = { ok: true, ms, moved: false, t: Date.now() }; save();
        msg('#micMsg', AC ? 'Mikrofon açıldı. Konuş, çubuk hareket etmeli.' : 'Mikrofon açıldı ama seviye ölçülemiyor (AudioContext yok).', AC ? 'ok' : 'warn');
        $('#micAsk').hidden = false;
        await refreshDevices(null, st.deviceId);
      } catch (e) {
        const ms = Math.round(performance.now() - t0);
        res.mic = { ok: false, err: e.name || 'hata', ms, t: Date.now() }; save();
        msg('#micMsg', `${errText(e.name)} Yanıt süresi: ${ms} ms.`, 'bad');
        notes.set('mikrofon', 'kaldi', `${e.name || 'hata'} (${ms} ms)`);
      }
      renderDiag();
    }

    function stopMic() {
      cancelAnimationFrame(raf);
      raf = 0;
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
      if (audioCtx) { try { audioCtx.close(); } catch (_) {} }
      audioCtx = null;
      const b = $('#micBar'); if (b) b.style.width = '0';
      const a = $('#micAsk'); if (a) a.hidden = true;
    }

    function stopAll(reason) {
      const hadCam = !!camStream;
      const hadMic = !!micStream;
      const had = hadCam || hadMic;
      stopCam();
      stopMic();
      if (hadCam) msg('#camMsg', `Kamera kapatıldı${reason ? ` (${reason})` : ''}.`, '');
      if (hadMic) msg('#micMsg', `Mikrofon kapatıldı${reason ? ` (${reason})` : ''}.`, '');
      if (had && reason && current === 'test') toast(`Kamera ve mikrofon kapatıldı (${reason}).`);
    }

    let wired = false;
    function wire() {
      if (wired) return;
      wired = true;
      $('#camStart').addEventListener('click', startCam);
      $('#micStart').addEventListener('click', startMic);
      $('#camStop').addEventListener('click', () => { stopCam(); msg('#camMsg', 'Kamera kapatıldı.', ''); });
      $('#micStop').addEventListener('click', () => { stopMic(); msg('#micMsg', 'Mikrofon kapatıldı.', ''); });
      $('#stopAll').addEventListener('click', () => {
        stopAll();
        msg('#camMsg', 'Kamera kapatıldı.', '');
        msg('#micMsg', 'Mikrofon kapatıldı.', '');
      });
      $('#camSel').addEventListener('change', () => { if (camStream) startCam(); });
      $('#micSel').addEventListener('change', () => { if (micStream) startMic(); });
      $('#dlTxt').addEventListener('click', () => toast('İndirme istendi. Hiçbir şey olmadıysa bu tarayıcı dosya indirmiyor.', 6000));
      $('#dlApk').addEventListener('click', () => toast('APK istendi. İndiyse açmayı dene; olmadıysa bu tarayıcı indirmiyor.', 6000));
      $('#toNotes').addEventListener('click', () => $('#notesCard').scrollIntoView({ behavior: 'smooth', block: 'start' }));
      document.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => {
        const id = b.dataset.set;
        const v = b.dataset.v;
        let d = 'kullanıcı teyidi';
        if (id === 'kamera' && res.cam && res.cam.size) d += ` · ${res.cam.size}`;
        if (id === 'mikrofon' && res.mic) d += res.mic.moved ? ' · seviye hareket etti' : ' · seviye eşiği aşılmadı';
        notes.set(id, v, d);
        b.parentElement.hidden = true;
        toast('Not kaydedildi.');
      }));
      $('#diagCopy').addEventListener('click', async () => {
        const text = $('#diag').textContent;
        try { await navigator.clipboard.writeText(text); toast('Özet kopyalandı.'); }
        catch (_) {
          const r = document.createRange(); r.selectNodeContents($('#diag'));
          const s = getSelection(); s.removeAllRanges(); s.addRange(r);
          toast('Kopyalanamadı; metin seçildi.');
        }
      });
      $('#notesReset').addEventListener('click', () => {
        store.del('panel.notes');
        store.del('panel.devres');
        store.del('panel.return');
        Object.keys(res).forEach((k) => delete res[k]);
        renderNotes();
        toast('Notlar sıfırlandı.');
      });
    }

    function enter() {
      wire();
      renderNotes();
      runChecks();
      refreshDevices();
    }

    return { enter, stopAll, res, get checks() { return checks; }, runChecks };
  })();

  // Arka plana geçişte ve sayfadan çıkışta tüm medya izlerini kapat.
  document.addEventListener('visibilitychange', () => { if (document.hidden) Dev.stopAll('arka plana geçildi'); });
  window.addEventListener('pagehide', () => { Dev.stopAll(); Sp.teardown(); });

  /* ------------------------------------------------------------------ */
  /* Tanı özeti: yalnız teknik sonuçlar, ekranda kalır                   */
  /* ------------------------------------------------------------------ */
  function renderDiag() {
    const el = $('#diag');
    if (!el) return;
    const c = Dev.checks;
    const r = Dev.res;
    const n = notes.all();
    const L = [];
    L.push(`Araç Paneli v${VERSION} · özet ${fmtTime(Date.now())}`);
    if (c) {
      L.push(`HTTPS ${c.https ? 'evet' : 'hayır'} · güvenli bağlam ${c.secure ? 'evet' : 'hayır'} · getUserMedia ${c.gum ? 'var' : 'yok'} · RTCPeerConnection ${c.rtc.ok ? `var (${c.rtc.cand} aday)` : `yok (${c.rtc.err})`}`);
      L.push(`İzin durumu: kamera ${c.permCam} · mikrofon ${c.permMic}`);
      L.push(`Widevine ${c.wv.ok ? 'var' : `yok (${c.wv.err})`} · tam ekran ${c.fs ? 'var' : 'yok'} · depolama ${c.storage ? 'kalıcı' : 'yok'}`);
      L.push(`Ekran ${c.screen} · UA: WebView ${c.uaWebView ? 'evet (wv)' : 'işaret yok'} · mobil ${c.uaMobile ? 'evet' : 'hayır'}`);
    }
    const one = (x, name) => {
      if (!x) return `${name}: denenmedi`;
      if (x.ok) return `${name}: açıldı (${x.ms} ms${x.size ? `, ${x.size}` : ''}${x.moved != null ? `, seviye ${x.moved ? 'hareketli' : 'eşik altı'}` : ''})`;
      return `${name}: hata ${x.err}${x.ms != null ? ` (${x.ms} ms)` : ''}`;
    };
    L.push(`${one(r.cam, 'Kamera')} · ${r.camCount != null ? `${r.camCount} kamera` : ''}`);
    L.push(`${one(r.mic, 'Mikrofon')} · ${r.micCount != null ? `${r.micCount} mikrofon` : ''}`);
    L.push(`Açılış ${visits.count} · ilk ${fmtTime(visits.first)} · önceki ${fmtTime(prevVisit)}`);
    const ret = store.get('panel.return');
    if (ret) L.push(`Son dönüş: ${ret.from}'tan ${ret.how}, ${fmtTime(ret.t)}`);
    const sp = Sp.summary();
    if (sp) L.push(`Spotify: ${sp}`);
    L.push('— Notlar —');
    for (const [id, label] of STAGES) {
      const x = n[id];
      const mark = !x ? '–' : x.v === 'gecti' ? '✓' : '✕';
      L.push(`${mark} ${label}${x && x.d ? ` [${x.d}]` : ''}`);
    }
    if (c) L.push(`Tarayıcı: ${c.ua}`);
    el.textContent = L.join('\n');
  }

  /* ------------------------------------------------------------------ */
  /* Spotify Lite                                                        */
  /* ------------------------------------------------------------------ */
  const Sp = (() => {
    const CLIENT_ID = String(CFG.spotifyClientId || '').trim();
    const REDIRECT = String(CFG.spotifyRedirectUri || '').trim()
      || (location.origin + location.pathname.replace(/[^/]*$/, ''));
    const SCOPES = [
      'streaming', 'user-read-email', 'user-read-private', // Web Playback SDK için zorunlu
      'user-modify-playback-state', // seçilen listeyi bu cihazda başlatmak için
      'playlist-read-private', 'playlist-read-collaborative', // kendi listelerini görmek için
    ];
    const AUTH = 'https://accounts.spotify.com/authorize';
    const TOKEN = 'https://accounts.spotify.com/api/token';
    const API = 'https://api.spotify.com/v1';
    const KIND = {
      kurulum: 'Kurulum', yetki: 'Yetki', hesap: 'Hesap', sdk: 'SDK başlatma', autoplay: 'Otomatik oynatma',
      ag: 'Ağ', api: 'Spotify API', cihaz: 'Cihaz', oynatma: 'Oynatma',
    };

    class SpErr extends Error { constructor(kind, msg) { super(msg); this.kind = kind; } }

    let player = null;
    let deviceId = null;
    let sdkPromise = null;
    let state = null;
    let wired = false;
    let isPremium = null;
    let nextUrl = null;
    let playStart = 0;
    let playedMs = 0;
    let tick = 0;
    let lastAction = '';
    let lastTrackId = '';
    let lastPaused = null;
    let wvResult = null;
    const ctlSeen = { pause: false, resume: false, next: false, prev: false };
    const stage = { login: '', list: '', sdk: '', sound: '' };

    /* ---------- yardımcılar ---------- */
    function b64url(buf) {
      let s = '';
      const b = new Uint8Array(buf);
      for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
      return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    function rand(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); }

    function setStage(k, v, detail) {
      stage[k] = v;
      const el = document.querySelector(`#spStages [data-s="${k}"]`);
      if (el) {
        el.className = v;
        el.title = detail || '';
      }
      renderDiag();
    }
    function showErr(e) {
      const box = $('#spErr');
      if (!e) { box.hidden = true; return; }
      const kind = e.kind || (e instanceof TypeError ? 'ag' : 'api');
      const text = e.kind ? e.message : (e instanceof TypeError ? 'Ağ hatası: Spotify sunucusuna ulaşılamadı.' : `Beklenmeyen hata (${e.name || 'hata'}).`);
      box.textContent = '';
      const b = document.createElement('b');
      b.textContent = `${KIND[kind] || 'Hata'}: `;
      box.append(b, document.createTextNode(text));
      box.hidden = false;
      if (kind === 'sdk' || kind === 'hesap') $('#spFallback').style.fontWeight = '700';
    }

    /* ---------- token ---------- */
    function saveTok(j) {
      const old = store.get('sp.tok') || {};
      store.set('sp.tok', {
        a: j.access_token,
        r: j.refresh_token || old.r || '',
        e: Date.now() + (Math.max(60, Number(j.expires_in) || 3600) - 60) * 1000,
      });
    }
    let refreshing = null;
    async function getToken() {
      const t = store.get('sp.tok');
      if (!t || !t.a) throw new SpErr('yetki', 'Giriş yapılmamış.');
      if (Date.now() < t.e) return t.a;
      if (!t.r) { store.del('sp.tok'); throw new SpErr('yetki', 'Oturum süresi doldu, yeniden giriş yap.'); }
      if (!refreshing) {
        refreshing = (async () => {
          let r;
          try {
            r = await fetch(TOKEN, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.r, client_id: CLIENT_ID }),
            });
          } catch (_) { throw new SpErr('ag', 'Oturum yenilenemedi: ağ hatası.'); }
          const j = await r.json().catch(() => ({}));
          if (!r.ok) {
            if (r.status === 400 || r.status === 401) store.del('sp.tok');
            throw new SpErr('yetki', `Oturum yenilenemedi (${r.status}${j.error ? ` ${j.error}` : ''}). Yeniden giriş yap.`);
          }
          saveTok(j);
          return j.access_token;
        })().finally(() => { refreshing = null; });
      }
      return refreshing;
    }

    async function api(path, opt = {}) {
      const { method = 'GET', body, retry = true } = opt;
      const tok = await getToken();
      let r;
      try {
        r = await fetch(path.startsWith('http') ? path : API + path, {
          method,
          headers: Object.assign({ Authorization: `Bearer ${tok}` }, body ? { 'Content-Type': 'application/json' } : {}),
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch (_) { throw new SpErr('ag', 'Ağ hatası: Spotify sunucusuna ulaşılamadı.'); }
      if (r.status === 401 && retry) {
        const t = store.get('sp.tok');
        if (t) { t.e = 0; store.set('sp.tok', t); }
        return api(path, Object.assign({}, opt, { retry: false }));
      }
      if (r.status === 202 || r.status === 204) return null;
      const j = await r.json().catch(() => null);
      if (!r.ok) {
        const m = (j && j.error && (j.error.message || j.error)) || '';
        const reason = (j && j.error && j.error.reason) || '';
        if (r.status === 401) throw new SpErr('yetki', 'Yetki reddedildi (401). Yeniden giriş yap.');
        if (r.status === 403) {
          if (reason === 'PREMIUM_REQUIRED' || /premium/i.test(m)) throw new SpErr('hesap', 'Bu işlem Spotify Premium ister.');
          if (/not registered|developer dashboard/i.test(m)) throw new SpErr('hesap', 'Bu hesap uygulamanın kullanıcı listesinde değil (geliştirici panelinde Users).');
          throw new SpErr('yetki', `Erişim reddedildi (403${m ? `: ${m}` : ''}).`);
        }
        if (r.status === 404) throw new SpErr('cihaz', `Bulunamadı (404${m ? `: ${m}` : ''}).`);
        if (r.status === 429) throw new SpErr('ag', 'Çok fazla istek (429). Biraz bekleyip tekrar dene.');
        throw new SpErr('api', `${r.status}${m ? ` ${m}` : ''}`);
      }
      return j;
    }

    /* ---------- giriş (Authorization Code + PKCE S256) ---------- */
    async function login() {
      try {
        if (!window.crypto || !crypto.subtle) throw new SpErr('kurulum', 'Bu tarayıcıda güvenli şifreleme (crypto.subtle) yok; giriş başlatılamıyor.');
        const verifier = rand(64);
        const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
        const st = rand(16);
        store.set('sp.pkce', { v: verifier, s: st, t: Date.now() });
        const p = new URLSearchParams({
          client_id: CLIENT_ID,
          response_type: 'code',
          redirect_uri: REDIRECT,
          code_challenge_method: 'S256',
          code_challenge: challenge,
          state: st,
          scope: SCOPES.join(' '),
        });
        setStage('login', 'run', 'Spotify giriş sayfası açılıyor');
        location.assign(`${AUTH}?${p}`);
      } catch (e) { showErr(e); setStage('login', 'err'); }
    }

    // Sayfa ?code=… ya da ?error=… ile açıldıysa giriş dönüşünü işle.
    let callbackResult = null;
    async function handleCallback() {
      const q = new URLSearchParams(location.search);
      if (!q.has('code') && !q.has('error')) return false;
      const pk = store.get('sp.pkce');
      store.del('sp.pkce');
      const code = q.get('code');
      const err = q.get('error');
      const st = q.get('state');
      // Kodu adres çubuğundan ve geçmişten hemen sil.
      history.replaceState(null, '', `${location.pathname}#/spotify`);
      try {
        if (err) throw new SpErr('yetki', err === 'access_denied' ? 'Giriş iptal edildi.' : `Spotify girişi hata verdi (${err}).`);
        if (!pk || !st || st !== pk.s) throw new SpErr('yetki', 'Güvenlik denetimi (state) tutmadı; dönen kod kullanılmadı. Yeniden giriş yap.');
        if (Date.now() - pk.t > 20 * 60e3) throw new SpErr('yetki', 'Giriş isteği çok eski; yeniden giriş yap.');
        let r;
        try {
          r = await fetch(TOKEN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: CLIENT_ID, code_verifier: pk.v,
            }),
          });
        } catch (_) { throw new SpErr('ag', 'Giriş tamamlanamadı: ağ hatası.'); }
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.access_token) throw new SpErr('yetki', `Giriş tamamlanamadı (${r.status}${j.error ? ` ${j.error}` : ''}).`);
        saveTok(j);
        callbackResult = { ok: true };
      } catch (e) {
        callbackResult = { ok: false, e };
      }
      return true;
    }

    /* ---------- SDK ---------- */
    function loadSdk() {
      if (window.Spotify && window.Spotify.Player) return Promise.resolve();
      if (sdkPromise) return sdkPromise;
      sdkPromise = new Promise((resolve, reject) => {
        const to = setTimeout(() => { sdkPromise = null; reject(new SpErr('sdk', 'SDK 20 sn içinde hazır olmadı.')); }, 20000);
        window.onSpotifyWebPlaybackSDKReady = () => { clearTimeout(to); resolve(); };
        const s = document.createElement('script');
        s.src = 'https://sdk.scdn.co/spotify-player.js';
        s.async = true;
        s.onerror = () => { clearTimeout(to); sdkPromise = null; reject(new SpErr('sdk', 'SDK dosyası yüklenemedi (ağ ya da engel).')); };
        document.head.appendChild(s);
      });
      return sdkPromise;
    }

    async function initPlayer() {
      if (player) return;
      setStage('sdk', 'run', 'Oynatıcı yükleniyor');
      try { await loadSdk(); } catch (e) { setStage('sdk', 'err', e.message); notes.set('sp_sdk', 'kaldi', e.message); showErr(e); return; }
      player = new window.Spotify.Player({
        name: CFG.playerName || 'T10F Panel',
        getOAuthToken: (cb) => { getToken().then(cb).catch((e) => showErr(e)); },
        volume: 0.8,
      });
      player.addListener('ready', ({ device_id: id }) => {
        deviceId = id;
        setStage('sdk', 'ok', 'Oynatıcı hazır');
        notes.set('sp_sdk', 'gecti', 'otomatik: ready');
        enableControls(true);
        document.querySelectorAll('.pl').forEach((b) => { b.disabled = false; });
      });
      player.addListener('not_ready', () => {
        deviceId = null;
        setStage('sdk', 'err', 'not_ready');
        showErr(new SpErr('sdk', 'Oynatıcı çevrimdışı oldu (not_ready). Ağ bağlantısını kontrol et.'));
      });
      player.addListener('initialization_error', ({ message }) => {
        setStage('sdk', 'err', message);
        notes.set('sp_sdk', 'kaldi', `initialization_error: ${message}`);
        showErr(new SpErr('sdk', `Oynatıcı bu tarayıcıda başlatılamadı: ${message}`));
      });
      player.addListener('authentication_error', ({ message }) => {
        setStage('sdk', 'err', message);
        showErr(new SpErr('yetki', `Oynatıcı yetki hatası: ${message}. Çıkış yapıp yeniden gir.`));
      });
      player.addListener('account_error', ({ message }) => {
        setStage('sdk', 'err', message);
        notes.set('sp_sdk', 'kaldi', `account_error: ${message}`);
        showErr(new SpErr('hesap', `Hesap hatası (Premium gerekir): ${message}`));
      });
      player.addListener('playback_error', ({ message }) => {
        showErr(new SpErr('oynatma', `Oynatma hatası: ${message}`));
      });
      player.addListener('autoplay_failed', () => {
        showErr(new SpErr('autoplay', 'Tarayıcı sesi kendiliğinden başlatmayı engelledi. Oynat düğmesine dokun.'));
      });
      player.addListener('player_state_changed', onState);
      let ok = false;
      try { ok = await player.connect(); } catch (_) { ok = false; }
      if (!ok) {
        setStage('sdk', 'err', 'connect=false');
        showErr(new SpErr('sdk', 'Oynatıcı Spotify\'a bağlanamadı (connect başarısız).'));
      }
    }

    function enableControls(on) {
      ['#spPrev', '#spToggle', '#spNext'].forEach((s) => { $(s).disabled = !on; });
    }

    let activated = false;
    function activate() {
      if (activated || !player || !player.activateElement) return;
      activated = true;
      try { player.activateElement(); } catch (_) {}
    }

    function onState(s) {
      if (!s) {
        state = null;
        stopTimer();
        $('#spTitle').textContent = 'Bu tarayıcıda çalan yok';
        $('#spArtist').textContent = 'Çalma başka bir cihaza geçmiş olabilir.';
        setToggleIcon(true);
        return;
      }
      state = s;
      const t = s.track_window && s.track_window.current_track;
      if (t) {
        $('#spTitle').textContent = t.name || '';
        $('#spArtist').textContent = (t.artists || []).map((a) => a.name).join(', ');
        const imgs = (t.album && t.album.images) || [];
        const img = imgs.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0];
        const cov = $('#spCover');
        if (img && img.url) { cov.src = img.url; cov.hidden = false; $('#spCoverPh').hidden = true; }
        const tid = t.id || (t.uri || '').split(':').pop();
        if (tid) {
          $('#spOpen').href = `https://open.spotify.com/track/${encodeURIComponent(tid)}`;
          $('#spOpenTx').textContent = "Spotify'da aç";
        }
        if (lastAction === 'next' && lastTrackId && tid !== lastTrackId) ctlSeen.next = true;
        if (lastAction === 'prev' && lastTrackId && (tid !== lastTrackId || s.position < 3000)) ctlSeen.prev = true;
        lastTrackId = tid;
      }
      if (lastPaused !== null && lastAction === 'toggle' && lastPaused !== s.paused) {
        if (s.paused) ctlSeen.pause = true; else ctlSeen.resume = true;
      }
      lastPaused = s.paused;
      setToggleIcon(s.paused);
      renderCtl();
      if (!s.paused) {
        if (!playStart) playStart = Date.now();
        startTimer();
        if (stage.sound !== 'ok') setStage('sound', 'run', 'SDK çalıyor; sesi kulakla teyit et');
      } else {
        if (playStart) { playedMs += Date.now() - playStart; playStart = 0; }
        stopTimer();
        renderTime();
      }
    }
    function setToggleIcon(paused) {
      $('#spToggleIco').innerHTML = paused ? '<path d="M8 5v14l11-7z"/>' : '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>';
    }
    function renderCtl() {
      const m = (b) => (b ? '✓' : '–');
      $('#spCtlObs').textContent = `Duraklat ${m(ctlSeen.pause)} · Devam ${m(ctlSeen.resume)} · İleri ${m(ctlSeen.next)} · Geri ${m(ctlSeen.prev)}`;
    }
    const playedSec = () => (playedMs + (playStart ? Date.now() - playStart : 0)) / 1000;
    function renderTime() {
      const sec = playedSec();
      $('#spTime').textContent = `Bu tarayıcıda çalma: ${mmss(sec)}`;
      $('#spHeard').disabled = sec < 30;
    }
    function startTimer() { if (!tick) tick = setInterval(renderTime, 1000); renderTime(); }
    function stopTimer() { clearInterval(tick); tick = 0; }

    /* ---------- listeler ---------- */
    function plRow(p) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pl';
      b.disabled = !deviceId;
      const imgs = p.images || [];
      const img = imgs.slice().sort((a, x) => (a.width || 999) - (x.width || 999)).find((i) => (i.width || 999) >= 60) || imgs[0];
      if (img && img.url) {
        const im = document.createElement('img');
        im.src = img.url; im.alt = ''; im.loading = 'lazy';
        b.appendChild(im);
      } else {
        const ph = document.createElement('span'); ph.className = 'ph'; b.appendChild(ph);
      }
      const tx = document.createElement('span');
      tx.className = 'tx';
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = p.name || '(adsız liste)';
      const total = p.items && p.items.total != null ? p.items.total : (p.tracks && p.tracks.total != null ? p.tracks.total : null);
      const ct = document.createElement('span'); ct.className = 'ct';
      ct.textContent = total != null ? `${total} şarkı` : '';
      tx.append(nm, ct);
      b.appendChild(tx);
      b.addEventListener('click', () => playList(p, b));
      return b;
    }

    async function loadLists(url) {
      if (!url) setStage('list', 'run', 'Listeler okunuyor');
      try {
        const j = await api(url || '/me/playlists?limit=50');
        const box = $('#spLists');
        if (!url) box.textContent = '';
        const items = (j && j.items ? j.items : []).filter(Boolean);
        items.forEach((p) => box.appendChild(plRow(p)));
        nextUrl = j && j.next ? j.next : null;
        $('#spMore').hidden = !nextUrl;
        const count = box.children.length;
        if (!count) {
          box.textContent = 'Hesapta çalma listesi görünmüyor.';
          setStage('list', 'err', 'liste yok');
          notes.set('sp_liste', 'kaldi', 'liste yok');
        } else {
          setStage('list', 'ok', `${count} liste`);
          notes.set('sp_liste', 'gecti', `otomatik: ${count} liste`);
        }
      } catch (e) {
        setStage('list', 'err', e.message);
        notes.set('sp_liste', 'kaldi', `${KIND[e.kind] || 'hata'}: ${e.message}`);
        showErr(e);
      }
    }

    async function playList(p, btn) {
      activate();
      showErr(null);
      if (!deviceId) { showErr(new SpErr('sdk', 'Oynatıcı henüz hazır değil. "Oynatıcı" yeşil olunca tekrar dokun.')); return; }
      document.querySelectorAll('.pl.sel').forEach((x) => x.classList.remove('sel'));
      btn.classList.add('sel');
      $('#spTitle').textContent = 'Başlatılıyor…';
      $('#spArtist').textContent = p.name || '';
      const go = () => api(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT', body: { context_uri: p.uri } });
      try { await go(); }
      catch (e) {
        if (e.kind === 'cihaz') {
          await sleep(1500);
          try { await go(); } catch (e2) { showErr(e2); }
        } else showErr(e);
      }
    }

    /* ---------- ekran ---------- */
    function show(part) {
      $('#spSetup').hidden = part !== 'setup';
      $('#spLogin').hidden = part !== 'login';
      $('#spMain').hidden = part !== 'main';
      $('#spLogout').hidden = part !== 'main';
    }

    function wire() {
      if (wired) return;
      wired = true;
      $('#spLoginBtn').addEventListener('click', login);
      $('#spMore').addEventListener('click', () => nextUrl && loadLists(nextUrl));
      $('#spotify').addEventListener('pointerdown', activate, { capture: true });
      $('#spPrev').addEventListener('click', () => { activate(); lastAction = 'prev'; player && player.previousTrack().catch(() => {}); });
      $('#spNext').addEventListener('click', () => { activate(); lastAction = 'next'; player && player.nextTrack().catch(() => {}); });
      $('#spToggle').addEventListener('click', () => {
        activate();
        lastAction = 'toggle';
        if (!state) { showErr(new SpErr('oynatma', 'Önce soldan bir liste seç.')); return; }
        player && player.togglePlay().catch(() => {});
      });
      $('#spHeard').addEventListener('click', () => {
        const sec = Math.floor(playedSec());
        setStage('sound', 'ok', `${sec} sn`);
        notes.set('sp_ses', 'gecti', `kullanıcı teyidi · ${sec} sn çaldı`);
        toast('Ses teyidi kaydedildi.');
      });
      $('#spSilent').addEventListener('click', () => {
        const sec = Math.floor(playedSec());
        setStage('sound', 'err', 'ses yok');
        notes.set('sp_ses', 'kaldi', `kullanıcı: ses yok · SDK ${sec} sn çalıyor gösterdi`);
        toast('Kaydedildi: ses yok.');
      });
      $('#spCtlOk').addEventListener('click', () => {
        const m = (b) => (b ? '✓' : '–');
        notes.set('sp_kontrol', 'gecti', `kullanıcı teyidi · SDK: duraklat ${m(ctlSeen.pause)} devam ${m(ctlSeen.resume)} ileri ${m(ctlSeen.next)} geri ${m(ctlSeen.prev)}`);
        toast('Kontrol teyidi kaydedildi.');
      });
      $('#spLogout').addEventListener('click', logout);
    }

    function logout() {
      teardown();
      store.del('sp.tok');
      isPremium = null;
      Object.keys(stage).forEach((k) => setStage(k, ''));
      $('#spLists').textContent = '';
      showErr(null);
      show('login');
      toast('Spotify oturumu bu tarayıcıdan silindi.');
    }

    function teardown() {
      stopTimer();
      if (playStart) { playedMs += Date.now() - playStart; playStart = 0; }
      if (player) { try { player.disconnect(); } catch (_) {} }
      player = null;
      deviceId = null;
      state = null;
      activated = false;
      enableControls(false);
    }

    async function wvCheck() {
      if (!wvResult) {
        if (!navigator.requestMediaKeySystemAccess) wvResult = { ok: false, err: 'EME API yok' };
        else {
          try {
            await navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{
              initDataTypes: ['cenc'], audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"' }],
            }]);
            wvResult = { ok: true };
          } catch (e) { wvResult = { ok: false, err: e.name || 'hata' }; }
        }
      }
      const el = $('#spWv');
      if (el) {
        el.textContent = wvResult.ok
          ? 'Ön kontrol: Widevine (EME) var. Bu tek başına çalacağı anlamına gelmez.'
          : `Ön kontrol: Widevine (EME) yok (${wvResult.err}). Oynatıcı bu tarayıcıda büyük ihtimalle başlamaz; giriş ve listeler yine denenebilir.`;
      }
      return wvResult;
    }

    async function enter() {
      wire();
      $('#spRedirect').textContent = REDIRECT;
      if (callbackResult) {
        if (!callbackResult.ok) { showErr(callbackResult.e); setStage('login', 'err', callbackResult.e.message); notes.set('sp_giris', 'kaldi', callbackResult.e.message); }
        callbackResult = null;
      }
      if (!CLIENT_ID) {
        show('setup');
        setStage('login', 'err', 'Client ID yok');
        showErr(new SpErr('kurulum', 'Spotify Client ID tanımlı değil. Panelin geri kalanı çalışır.'));
        return;
      }
      wvCheck();
      if (!store.get('sp.tok')) { show('login'); return; }
      show('main');
      if (player) return; // zaten açık
      setStage('login', 'run', 'Hesap denetleniyor');
      try {
        const me = await api('/me');
        // Spotify, Personal katmandaki uygulamalara 'product' alanını artık göndermiyor (2026).
        // Alan yoksa engelleme yok; Premium denetimini oynatıcının account_error olayı yapar.
        const product = me && typeof me.product === 'string' ? me.product : '';
        isPremium = product ? product === 'premium' : null;
        const label = product ? `hesap türü ${product}` : 'hesap türü bildirilmedi; Premium denetimini oynatıcı yapar';
        setStage('login', 'ok', label);
        notes.set('sp_giris', 'gecti', `otomatik · ${label}`);
      } catch (e) {
        setStage('login', 'err', e.message);
        notes.set('sp_giris', 'kaldi', `${KIND[e.kind] || 'hata'}: ${e.message}`);
        showErr(e);
        if (e.kind === 'yetki') { store.del('sp.tok'); show('login'); }
        return;
      }
      loadLists();
      if (isPremium === false) {
        setStage('sdk', 'err', 'Premium değil');
        notes.set('sp_sdk', 'kaldi', 'hesap Premium değil');
        showErr(new SpErr('hesap', 'Hesap Premium değil. Listeler görünür ama bu tarayıcıda çalmak Premium ister.'));
        return;
      }
      initPlayer();
    }

    function isPlaying() { return !!(player && state && !state.paused); }
    async function pauseForLeave() {
      if (!isPlaying()) return;
      try { await Promise.race([player.pause(), sleep(800)]); } catch (_) {}
    }
    function summary() {
      if (!CLIENT_ID) return 'kurulum eksik (Client ID yok)';
      const m = (v) => ({ ok: 'tamam', err: 'hata', run: 'sürüyor', '': 'bekliyor' }[v] || v);
      const parts = [`giriş ${m(stage.login)}`, `listeler ${m(stage.list)}`, `oynatıcı ${m(stage.sdk)}`, `ses ${m(stage.sound)}`];
      if (wvResult) parts.push(`Widevine ${wvResult.ok ? 'var' : 'yok'}`);
      const sec = Math.floor(playedSec());
      if (sec) parts.push(`çalma ${sec} sn`);
      return parts.join(' · ');
    }

    return { enter, handleCallback, isPlaying, pauseForLeave, teardown, summary };
  })();

  /* ------------------------------------------------------------------ */
  /* Başlangıç                                                           */
  /* ------------------------------------------------------------------ */
  (async () => {
    const wasCallback = await Sp.handleCallback();
    if (!wasCallback) checkReturn(false);
    route();
    window.addEventListener('hashchange', route);
  })();
})();
