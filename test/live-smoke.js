/* Canlı adreste kısa doğrulama: node test/live-smoke.js [adres] */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const URL0 = process.argv[2] || 'https://sozcelyk.github.io/';
const EXE = process.env.PW_CHROMIUM || `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const out = [];
  for (const [w, h] of [[1280, 720], [800, 480]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, permissions: ['camera', 'microphone'] });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const resp = await p.goto(URL0);
    const m = await p.evaluate(() => ({ scroll: document.scrollingElement.scrollHeight > innerHeight + 1, tiles: document.querySelectorAll('.tile').length, wa: document.getElementById('tileWa').href, secure: isSecureContext }));
    await p.screenshot({ path: path.join(__dirname, 'out', `canli-panel-${w}x${h}.png`) });
    await p.goto(`${URL0}#/test`);
    await p.click('#camStart');
    await p.waitForFunction(() => document.getElementById('camVideo').videoWidth > 0, null, { timeout: 8000 });
    const cam = await p.textContent('#camMsg');
    await p.goto(`${URL0}#/spotify`);
    await p.waitForTimeout(300);
    const sp = await p.evaluate(() => ({ setup: !document.getElementById('spSetup').hidden, login: !document.getElementById('spLogin').hidden, redirect: document.getElementById('spRedirect').textContent }));
    out.push({ size: `${w}x${h}`, status: resp.status(), redirected: resp.request().redirectedFrom() ? 'evet' : 'hayır', ...m, cam, sp, errs });
    await ctx.close();
  }
  await b.close();
  console.log(JSON.stringify(out, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
