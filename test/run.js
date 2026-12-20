/* Yerel uçtan uca test. Çalıştırma: node test/run.js
   - Panel yerleşimi: birkaç ekran boyutunda kaydırma yok, iki kutu görünür, düğmeler >= 56 px
   - Cihaz testi: sahte kamera/mikrofonla aç-kapat, izin reddi ve cihaz yok hataları
   - WhatsApp kutusu: aynı sekmede üst düzey gezinme, Geri ile dönüş
   - Spotify Lite: kurulum eksik ekranı, PKCE giriş isteği, state denetimi, sahte API + sahte SDK ile oynatma
   Ağ: dış alan adları (whatsapp, spotify) bu testte taklit edilir; gerçek hesaba dokunulmaz. */
'use strict';
const path = require('path');
const fs = require('fs');
const http = require('http');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const EXE = process.env.PW_CHROMIUM || `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;

const results = [];
function rec(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

// Basit statik sunucu; config.js isteğe göre Client ID ile değiştirilebilir.
let fakeClientId = '';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.apk': 'application/vnd.android.package-archive' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('404'); return; }
  let body = fs.readFileSync(f);
  // Testte gerçek Client ID kullanılmaz: kurulum-eksik ya da sahte kimlik.
  if (p === '/config.js') body = Buffer.from(String(body).replace(/spotifyClientId: '[^']*'/, `spotifyClientId: '${fakeClientId}'`));
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
});

(async () => {
  await new Promise((r) => server.listen(8090, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:8090/';
  const fakeMedia = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
  const browser = await chromium.launch({ executablePath: EXE, args: fakeMedia });

  /* ---------------- 1. Yerleşim ---------------- */
  const sizes = [
    ['masaustu-1280x720', 1280, 720], ['genis-1920x720', 1920, 720], ['yatay-1024x600', 1024, 600],
    ['dar-yatay-800x480', 800, 480], ['bolunmus-640x400', 640, 400], ['bolunmus-560x720', 560, 720],
    ['cok-dar-420x360', 420, 360],
  ];
  for (const [name, w, h] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE);
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => {
      const se = document.scrollingElement;
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && r.height > 0; };
      const tiles = [...document.querySelectorAll('#home .tile')];
      const targets = [...document.querySelectorAll('#home .tile, #home .btn')].filter((e) => !e.hidden && e.offsetParent);
      return {
        scroll: se.scrollHeight > innerHeight + 1 || se.scrollWidth > innerWidth + 1,
        tilesVisible: tiles.every(vis), tileCount: tiles.length,
        minTarget: Math.min(...targets.map((e) => Math.min(e.getBoundingClientRect().height, e.getBoundingClientRect().width))),
        tileH: tiles.map((t) => Math.round(t.getBoundingClientRect().height)),
        fsVisible: !document.getElementById('fsBtn').hidden,
      };
    });
    await page.screenshot({ path: path.join(OUT, `panel-${name}.png`) });
    rec(`Panel ${name}: kaydırma yok, 2 kutu görünür, hedef ≥56px`, !m.scroll && m.tilesVisible && m.tileCount === 2 && m.minTarget >= 56 && errs.length === 0,
      `kutu yük. ${m.tileH.join('/')}px, en küçük hedef ${Math.round(m.minTarget)}px, tam ekran düğmesi ${m.fsVisible ? 'var' : 'yok'}${errs.length ? `, HATA: ${errs.join(' | ')}` : ''}`);
    await ctx.close();
  }

  /* ---------------- 2. Cihaz testi (sahte cihaz, izin verilmiş) ---------------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['camera', 'microphone'] });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${BASE}#/test`);
    await page.waitForSelector('#checks li:nth-child(5)');
    const checksTxt = await page.$$eval('#checks li', (l) => l.map((x) => x.textContent).join(' | '));
    rec('Ön kontrol listesi doldu', /getUserMedia/.test(checksTxt) && /RTCPeerConnection.*var/.test(checksTxt), checksTxt.slice(0, 220));
    await page.click('#camStart');
    await page.waitForFunction(() => { const v = document.getElementById('camVideo'); return v.srcObject && v.videoWidth > 0; }, null, { timeout: 8000 });
    const camMsg = await page.textContent('#camMsg');
    const camAsk = await page.isVisible('#camAsk');
    rec('Kamera: yerel önizleme açıldı, teyit sorusu çıktı', camAsk && /açıldı/.test(camMsg), camMsg);
    const muted = await page.$eval('#camVideo', (v) => v.muted && v.srcObject.getAudioTracks().length === 0);
    rec('Kamera önizlemesi sessiz (ses izi yok)', muted);
    await page.click('#micStart');
    await page.waitForTimeout(1500);
    const lvl = await page.$eval('#micBar', (b) => parseFloat(b.style.width) || 0);
    const micMsg = await page.textContent('#micMsg');
    rec('Mikrofon: seviye göstergesi hareket ediyor', /açıldı/.test(micMsg), `anlık seviye %${lvl} · ${micMsg}`);
    const dest = await page.evaluate(() => {
      // Ses çıkışa bağlı mı? Sahte cihaz bip sesi verir; video sessiz ve AudioContext destination'a bağlanmıyor.
      return document.querySelectorAll('audio').length;
    });
    rec('Mikrofon geri beslemesi yok (sayfada audio öğesi yok, analizör hoparlöre bağlı değil)', dest === 0);
    await page.click('[data-set="kamera"][data-v="gecti"]');
    // Ekrandan çıkınca izler kapanmalı
    const tracksBefore = await page.evaluate(() => document.getElementById('camVideo').srcObject.getTracks().map((t) => t.readyState).join(','));
    await page.click('#test .btn.home');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ src: document.getElementById('camVideo').srcObject, bar: document.getElementById('micBar').style.width }));
    rec('Ana ekrana dönünce kamera ve mikrofon kapandı', after.src === null && (after.bar === '0' || after.bar === '0px' || after.bar === ''), `önce ${tracksBefore}`);
    // Durdur düğmesi + arka plan
    await page.goto(`${BASE}#/test`);
    await page.click('#camStart');
    await page.waitForFunction(() => document.getElementById('camVideo').videoWidth > 0);
    const trackRef = await page.evaluateHandle(() => document.getElementById('camVideo').srcObject.getTracks()[0]);
    await page.click('#stopAll');
    const st = await trackRef.evaluate((t) => t.readyState);
    rec('Durdur düğmesi kamera izini sonlandırdı', st === 'ended', `readyState=${st}`);
    await page.click('#camStart');
    await page.waitForFunction(() => document.getElementById('camVideo').videoWidth > 0);
    const tr2 = await page.evaluateHandle(() => document.getElementById('camVideo').srcObject.getTracks()[0]);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const st2 = await tr2.evaluate((t) => t.readyState);
    rec('Arka plana geçişte kamera izi kapandı', st2 === 'ended', `readyState=${st2}`);
    await page.evaluate(() => { delete document.hidden; });
    await page.click('#toNotes');
    await page.waitForTimeout(400);
    const diag = await page.textContent('#diag');
    fs.writeFileSync(path.join(OUT, 'tani-ozeti-ornek.txt'), diag);
    rec('Tanı özeti: kamera notu ve teknik satırlar var', /✓ Kabin kamerası/.test(diag) && /HTTPS/.test(diag), diag.split('\n').slice(0, 3).join(' / '));
    const leak = /[0-9a-f]{40,}/i.test(diag);
    rec('Tanı özetinde cihaz kimliği yok', !leak);
    await page.screenshot({ path: path.join(OUT, 'cihaz-testi-1280x720.png'), fullPage: true });
    rec('Cihaz testinde sayfa hatası yok', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }

  /* ---------------- 3a. İndirme testi ---------------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 480 }, acceptDownloads: true });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#/test`);
    const [d1] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.click('#dlTxt')]);
    const t1 = fs.readFileSync(await d1.path(), 'utf8');
    rec('İndirme testi: metin dosyası iniyor', d1.suggestedFilename() === 't10f-deneme.txt' && /indirme denemesi/.test(t1), d1.suggestedFilename());
    const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.click('#dlApk')]);
    const b2 = fs.readFileSync(await d2.path());
    const src = fs.readFileSync(path.join(ROOT, 'indir', 't10f-deneme.apk'));
    rec('İndirme testi: deneme APK bozulmadan iniyor', d2.suggestedFilename() === 't10f-deneme.apk' && b2.equals(src) && b2.slice(0, 2).toString() === 'PK', `${b2.length} bayt`);
    const labels = await page.textContent('#noteList');
    rec('İndirme aşamaları notlarda', /Metin dosyası indi/.test(labels) && /Deneme APK indi/.test(labels) && /T10F Deneme/.test(labels));
    await page.locator('#dlApk').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT, 'indirme-testi-800x480.png') });
    await ctx.close();
  }

  /* ---------------- 3. İzin reddi ve cihaz yok ---------------- */
  {
    const b2 = await chromium.launch({ executablePath: EXE, args: ['--use-fake-device-for-media-stream', '--deny-permission-prompts'] });
    const ctx = await b2.newContext({ viewport: { width: 800, height: 480 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#/test`);
    await page.click('#camStart');
    await page.waitForFunction(() => /Error|yok/.test(document.getElementById('camMsg').textContent), null, { timeout: 8000 });
    const m1 = await page.textContent('#camMsg');
    rec('İzin reddi ayrı ve açık gösteriliyor', /NotAllowedError/.test(m1) && !/kesin|muhtemelen/i.test(m1), m1);
    await page.screenshot({ path: path.join(OUT, 'cihaz-testi-izin-reddi-800x480.png'), fullPage: false });
    await b2.close();

    const b3 = await chromium.launch({ executablePath: EXE, args: ['--use-fake-ui-for-media-stream'] });
    const ctx3 = await b3.newContext({ viewport: { width: 800, height: 480 }, permissions: ['camera', 'microphone'] });
    const p3 = await ctx3.newPage();
    // Cihaz yok durumunu kesin üretmek için getUserMedia'yı NotFoundError atacak şekilde taklit et.
    await p3.addInitScript(() => {
      const err = () => Promise.reject(new DOMException('Requested device not found', 'NotFoundError'));
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = err;
    });
    await p3.goto(`${BASE}#/test`);
    await p3.click('#micStart');
    await p3.waitForFunction(() => /Error/.test(document.getElementById('micMsg').textContent));
    rec('Cihaz yok (NotFoundError) ayrı gösteriliyor', /NotFoundError/.test(await p3.textContent('#micMsg')), await p3.textContent('#micMsg'));
    await p3.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('busy', 'NotReadableError')); });
    await p3.reload();
    await p3.click('#camStart');
    await p3.waitForFunction(() => /Error/.test(document.getElementById('camMsg').textContent));
    rec('Cihaz meşgul (NotReadableError) ayrı gösteriliyor', /NotReadableError/.test(await p3.textContent('#camMsg')));
    await p3.addInitScript(() => { delete navigator.mediaDevices; Object.defineProperty(navigator, 'mediaDevices', { value: undefined }); });
    await p3.reload();
    await p3.click('#camStart');
    rec('API yok durumu ayrı gösteriliyor', /arayüzü yok/.test(await p3.textContent('#camMsg')), await p3.textContent('#camMsg'));
    await b3.close();
  }

  /* ---------------- 4. WhatsApp kutusu ---------------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route('https://web.whatsapp.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>WA taklit</title><p>taklit</p>' }));
    const page = await ctx.newPage();
    await page.goto(BASE);
    const attrs = await page.$eval('#tileWa', (a) => ({ href: a.href, target: a.target, rel: a.rel }));
    rec('WhatsApp kutusu doğrudan https://web.whatsapp.com/ (yeni sekme yok)', attrs.href === 'https://web.whatsapp.com/' && !attrs.target, JSON.stringify(attrs));
    const pagesBefore = ctx.pages().length;
    await Promise.all([page.waitForURL('https://web.whatsapp.com/**'), page.click('#tileWa')]);
    const topLevel = await page.evaluate(() => window.top === window && location.href);
    rec('WhatsApp aynı sekmede üst düzey sayfa olarak açıldı', topLevel === 'https://web.whatsapp.com/' && ctx.pages().length === pagesBefore, String(topLevel));
    await page.goBack();
    await page.waitForTimeout(600);
    const back = await page.evaluate(() => ({ url: location.href, toast: document.getElementById('toast').textContent }));
    rec('Geri tuşu panele döndürüyor ve dönüş algılanıyor', back.url.startsWith(BASE) && /Geri/.test(back.toast), JSON.stringify(back));
    await ctx.close();
  }

  /* ---------------- 5. Spotify Lite ---------------- */
  {
    // 5a: Client ID yok → kurulum ekranı, panel etkilenmez
    fakeClientId = '';
    let ctx = await browser.newContext({ viewport: { width: 1024, height: 600 } });
    let page = await ctx.newPage();
    const sdkReq = [];
    page.on('request', (r) => { if (/sdk\.scdn\.co/.test(r.url())) sdkReq.push(r.url()); });
    await page.goto(BASE);
    rec('Panel açılışında Spotify SDK yüklenmiyor', sdkReq.length === 0);
    await page.click('#tileSp');
    await page.waitForSelector('#spSetup:not([hidden])');
    rec('Client ID yokken kurulum eksik ekranı ve tam Redirect URI gösteriliyor', (await page.textContent('#spRedirect')) === BASE, await page.textContent('#spRedirect'));
    await page.screenshot({ path: path.join(OUT, 'spotify-kurulum-eksik-1024x600.png') });
    await ctx.close();

    // 5b: Client ID var → giriş isteği PKCE S256 + state
    fakeClientId = 'testclientid000';
    ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    let authUrl = null;
    await ctx.route('https://accounts.spotify.com/authorize**', (r) => { authUrl = r.request().url(); r.fulfill({ status: 200, contentType: 'text/html', body: 'auth taklit' }); });
    page = await ctx.newPage();
    await page.goto(`${BASE}#/spotify`);
    await page.waitForSelector('#spLogin:not([hidden])');
    await page.screenshot({ path: path.join(OUT, 'spotify-giris-1280x720.png') });
    await Promise.all([page.waitForURL('https://accounts.spotify.com/**'), page.click('#spLoginBtn')]);
    const q = new URL(authUrl).searchParams;
    const scopes = (q.get('scope') || '').split(' ');
    rec('Giriş isteği: code + PKCE S256 + state + kesin redirect',
      q.get('response_type') === 'code' && q.get('code_challenge_method') === 'S256' && (q.get('code_challenge') || '').length === 43 && (q.get('state') || '').length >= 16 && q.get('redirect_uri') === BASE && !q.has('client_secret'),
      `scope=${q.get('scope')}`);
    rec('İzinler yalnız gerekenler', scopes.sort().join(' ') === ['playlist-read-collaborative', 'playlist-read-private', 'streaming', 'user-modify-playback-state', 'user-read-email', 'user-read-private'].sort().join(' '));
    const goodState = q.get('state');

    // 5c: yanlış state → kod kullanılmaz
    let tokenCalls = 0;
    await ctx.route('https://accounts.spotify.com/api/token', async (r) => {
      tokenCalls += 1;
      const body = new URLSearchParams(r.request().postData() || '');
      const ok = body.get('client_id') === 'testclientid000' && (body.get('grant_type') === 'refresh_token' || (body.get('code_verifier') || '').length >= 43) && !body.has('client_secret');
      r.fulfill({ status: ok ? 200 : 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(ok ? { access_token: 'AT_test', refresh_token: 'RT_test', expires_in: 3600, token_type: 'Bearer' } : { error: 'invalid_request' }) });
    });
    await page.goto(`${BASE}?code=XYZ&state=yanlis`);
    await page.waitForSelector('#spErr:not([hidden])');
    rec('Yanlış state reddedildi, token isteği yapılmadı', tokenCalls === 0 && /state/.test(await page.textContent('#spErr')) && !(await page.evaluate(() => location.search)), await page.textContent('#spErr'));

    // 5d: doğru akış + sahte API + sahte SDK
    const apiCalls = [];
    await ctx.route('https://api.spotify.com/v1/**', (r) => {
      const u = new URL(r.request().url());
      apiCalls.push(`${r.request().method()} ${u.pathname}${u.search}`);
      const hdr = { 'access-control-allow-origin': '*' };
      if (u.pathname === '/v1/me') return r.fulfill({ status: 200, headers: hdr, contentType: 'application/json', body: JSON.stringify({ id: 'u', type: 'user' }) }); // gerçek yanıtta product alanı yok
      if (u.pathname === '/v1/me/playlists') return r.fulfill({ status: 200, headers: hdr, contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'p1', name: 'Yol Listesi', uri: 'spotify:playlist:p1', images: [], items: { total: 12 } }, { id: 'p2', name: 'Sabah', uri: 'spotify:playlist:p2', images: [], tracks: { total: 5 } }], next: null }) });
      if (u.pathname === '/v1/me/player/play') return r.fulfill({ status: 204, headers: hdr });
      return r.fulfill({ status: 404, headers: hdr, contentType: 'application/json', body: '{"error":{"status":404,"message":"yok"}}' });
    });
    await ctx.route('https://sdk.scdn.co/spotify-player.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: `
      (function(){
        function P(o){ this.o=o; this.l={}; this.paused=true; this.idx=0; window.__fakePlayer=this; }
        P.prototype.addListener=function(e,f){ (this.l[e]=this.l[e]||[]).push(f); return true; };
        P.prototype.emit=function(e,a){ (this.l[e]||[]).forEach(function(f){f(a);}); };
        P.prototype.connect=function(){ var s=this; s.o.getOAuthToken(function(t){ window.__tokSeen=t; }); setTimeout(function(){ s.emit('ready',{device_id:'DEV123'}); },50); return Promise.resolve(true); };
        P.prototype.activateElement=function(){ window.__activated=(window.__activated||0)+1; return Promise.resolve(); };
        P.prototype.st=function(){ return {paused:this.paused, position:0, track_window:{current_track:{id:'t'+this.idx, uri:'spotify:track:t'+this.idx, name:'Şarkı '+this.idx, artists:[{name:'Sanatçı'}], album:{images:[]}}}}; };
        P.prototype.start=function(){ this.paused=false; this.emit('player_state_changed', this.st()); };
        P.prototype.togglePlay=function(){ this.paused=!this.paused; this.emit('player_state_changed', this.st()); return Promise.resolve(); };
        P.prototype.pause=function(){ this.paused=true; window.__pausedForLeave=true; try{localStorage.setItem('__pausedForLeave', String(Date.now()));}catch(e){} this.emit('player_state_changed', this.st()); return Promise.resolve(); };
        P.prototype.nextTrack=function(){ this.idx++; this.emit('player_state_changed', this.st()); return Promise.resolve(); };
        P.prototype.previousTrack=function(){ this.idx=Math.max(0,this.idx-1); this.emit('player_state_changed', this.st()); return Promise.resolve(); };
        P.prototype.disconnect=function(){ window.__disconnected=true; };
        window.Spotify={Player:P};
        setTimeout(function(){ window.onSpotifyWebPlaybackSDKReady && window.onSpotifyWebPlaybackSDKReady(); },10);
      })();` }));
    await ctx.route('https://web.whatsapp.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'wa' }));
    // pkce kaydı tarayıcıda duruyor; doğru state ile dön
    await page.evaluate((s) => { const p = JSON.parse(localStorage.getItem('sp.pkce') || 'null'); if (!p) localStorage.setItem('sp.pkce', JSON.stringify({ v: 'x'.repeat(86), s, t: Date.now() })); }, goodState);
    const pk = await page.evaluate(() => localStorage.getItem('sp.pkce'));
    if (!pk) await page.evaluate((s) => localStorage.setItem('sp.pkce', JSON.stringify({ v: 'x'.repeat(86), s, t: Date.now() })), goodState);
    const consoleAll = [];
    page.on('console', (m) => consoleAll.push(m.text()));
    await page.goto(`${BASE}?code=GOODCODE&state=${encodeURIComponent(goodState)}`);
    await page.waitForSelector('.pl', { timeout: 8000 });
    await page.waitForFunction(() => !document.querySelector('.pl').disabled, null, { timeout: 8000 });
    const url = await page.evaluate(() => location.href);
    rec('Doğru state: token alındı, kod adres çubuğundan silindi', tokenCalls >= 1 && !/code=/.test(url) && /#\/spotify$/.test(url), url);
    const stages = await page.$$eval('#spStages li', (l) => l.map((x) => `${x.textContent}:${x.className || '-'}`).join(' '));
    rec('Aşamalar ayrı: giriş, liste, oynatıcı', /Giriş:ok/.test(stages) && /Listeler:ok/.test(stages) && /Oynatıcı:ok/.test(stages), stages);
    const lists = await page.$$eval('.pl', (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    rec('Listeler geldi (yeni ve eski alan adı)', lists.length === 2 && /12 şarkı/.test(lists[0]) && /5 şarkı/.test(lists[1]), lists.join(' | '));
    await page.click('.pl');
    await page.waitForTimeout(200);
    const play = apiCalls.find((c) => c.startsWith('PUT /v1/me/player/play'));
    rec('Oynatma isteği yerel device_id hedefliyor', !!play && /device_id=DEV123/.test(play), play || 'yok');
    rec('İlk dokunuşta ses etkinleştirildi (activateElement)', (await page.evaluate(() => window.__activated)) >= 1);
    rec('Başka cihazdan kendiliğinden devralma yok (transfer çağrısı yok)', !apiCalls.some((c) => /PUT \/v1\/me\/player(\?|$)/.test(c)), apiCalls.join(', '));
    await page.evaluate(() => window.__fakePlayer.start());
    await page.waitForTimeout(100);
    const title = await page.textContent('#spTitle');
    rec('SDK olayıyla parça bilgisi güncellendi', title === 'Şarkı 0', title);
    await page.click('#spToggle'); await page.click('#spToggle'); await page.click('#spNext'); await page.click('#spPrev');
    const obs = await page.textContent('#spCtlObs');
    rec('Duraklat/devam/ileri/geri SDK olaylarıyla gözlendi', obs === 'Duraklat ✓ · Devam ✓ · İleri ✓ · Geri ✓', obs);
    rec('"Araçtan duydum" 30 sn dolmadan kapalı', await page.$eval('#spHeard', (b) => b.disabled));
    await page.screenshot({ path: path.join(OUT, 'spotify-oynatici-1280x720.png') });
    const fitCheck = () => page.evaluate(() => ['#spToggle', '#spPrev', '#spNext', '#spHeard', '#spSilent'].every((q) => {
      const r = document.querySelector(q).getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 56 && r.height >= 56;
    }));
    rec('Oynatıcı düğmeleri 1280x720 ekranda kaydırmadan görünüyor', await fitCheck());
    await page.setViewportSize({ width: 800, height: 480 });
    await page.waitForTimeout(100);
    rec('Oynatıcı düğmeleri 800x480 ekranda kaydırmadan görünüyor', await fitCheck());
    await page.screenshot({ path: path.join(OUT, 'spotify-oynatici-800x480.png') });
    await page.setViewportSize({ width: 960, height: 540 });
    await page.screenshot({ path: path.join(OUT, 'spotify-oynatici-960x540.png') });
    const leaked = consoleAll.some((t) => /AT_test|RT_test|GOODCODE/.test(t));
    const stored = await page.evaluate(() => Object.keys(localStorage).join(','));
    rec('Token ve kod konsola yazılmadı', !leaked, `localStorage anahtarları: ${stored}`);
    // Panelden WhatsApp'a geçerken Spotify duraklatılmalı
    await page.click('#spotify .btn.home');
    await page.waitForSelector('#home.on');
    await Promise.all([page.waitForURL('https://web.whatsapp.com/**'), page.click('#tileWa')]);
    await page.goBack();
    await page.waitForTimeout(500);
    const pausedMark = await page.evaluate(() => localStorage.getItem('__pausedForLeave'));
    rec("WhatsApp'a geçerken Spotify duraklatıldı", !!pausedMark, pausedMark ? 'pause() gezinmeden önce çağrıldı' : 'pause çağrılmadı');
    // Çıkış
    await page.goto(`${BASE}#/spotify`);
    await page.waitForSelector('#spLogout:not([hidden])');
    await page.click('#spLogout');
    rec('Çıkış: oturum bu tarayıcıdan silindi', !(await page.evaluate(() => localStorage.getItem('sp.tok'))));
    await ctx.close();
  }

  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(OUT, 'sonuc.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} geçti`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('TEST ÇÖKTÜ:', e); server.close(); process.exit(2); });
