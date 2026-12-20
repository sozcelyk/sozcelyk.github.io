/* web.whatsapp.com hangi tarayıcı kimliğinde QR, hangisinde "bilgisayarda açın" gösteriyor? Giriş yapılmaz. */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const EXE = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const UAS = {
  'android-webview-mobil': 'Mozilla/5.0 (Linux; Android 12; Car Build/SP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36',
  'android-webview-mobilsiz': 'Mozilla/5.0 (Linux; Android 12; Car Build/SP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Safari/537.36',
  'android-chrome-tablet': 'Mozilla/5.0 (Linux; Android 12; Car) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.230 Safari/537.36',
  'masaustu-linux-chrome': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};
(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  for (const [name, ua] of Object.entries(UAS)) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, userAgent: ua, locale: 'tr-TR' });
    const p = await ctx.newPage();
    try {
      await p.goto('https://web.whatsapp.com/', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await p.waitForTimeout(9000);
      const r = await p.evaluate(() => ({
        url: location.href,
        qr: !!document.querySelector('canvas, [data-ref]'),
        txt: document.body.innerText.replace(/\s+/g, ' ').slice(0, 140),
      }));
      console.log(`${name}: QR ${r.qr ? 'VAR' : 'yok'} | ${r.url} | ${r.txt}`);
      await p.screenshot({ path: path.join(__dirname, 'out', `wa-${name}.png`) });
    } catch (e) { console.log(`${name}: hata ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
  await b.close();
})();
