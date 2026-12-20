/* Yedek yol denemesi: Google Çeviri'ye adres yazılınca çıkan bağlantı → panel asıl adrese geçiyor mu?
   node test/translate-route.js  (Android WebView kimliğiyle) */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const EXE = process.env.PW_CHROMIUM || `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const UA = 'Mozilla/5.0 (Linux; Android 12; Car Build/SP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36';
const OUT = path.join(__dirname, 'out');
(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, userAgent: UA, locale: 'tr-TR' });
  const p = await ctx.newPage();
  // 1) Doğrudan çeviri vekil adresi
  await p.goto('https://sozcelyk-github-io.translate.goog/?_x_tr_sl=auto&_x_tr_tl=tr&_x_tr_hl=tr', { waitUntil: 'load' });
  await p.waitForTimeout(2500);
  console.log('1) vekil adresten sonra:', p.url());
  // 2) translate.google.com arayüzünden
  await p.goto('https://translate.google.com/?sl=auto&tl=tr&text=sozcelyk.github.io&op=translate', { waitUntil: 'load' });
  await p.waitForTimeout(4000);
  await p.screenshot({ path: path.join(OUT, 'ceviri-1.png') });
  const links = await p.$$eval('a', (as) => as.map((a) => a.href).filter((h) => /translate\.goog|sozcelyk/.test(h)));
  console.log('2) çeviri sayfasındaki ilgili bağlantılar:', links.slice(0, 5));
  if (links.length) {
    const before = ctx.pages().length;
    await p.click(`a[href="${links[0]}"]`).catch((e) => console.log('tıklama hatası', e.message.split('\n')[0]));
    await p.waitForTimeout(5000);
    const pages = ctx.pages();
    const last = pages[pages.length - 1];
    console.log('   yeni sekme açıldı mı:', pages.length > before, '| son adres:', last.url());
    await last.screenshot({ path: path.join(OUT, 'ceviri-2.png') });
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
