// Rakuten order history scraper (working 2026-12). Dump innerText; parse with Python by 注文番号.
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    headless: false,
    userDataDir: path.join(__dirname, '..', 'profile'),
    defaultViewport: null,
    args: ['--window-size=1300,900'],
  });
  const page = (await browser.pages())[0] || (await browser.newPage());

  const loggedIn = () => page.evaluate(() => location.hostname === 'order.my.rakuten.co.jp' && !location.pathname.includes('login')).catch(() => false);

  let text = '';
  for (const y of [2026, 2025]) {
    await page.goto('https://order.my.rakuten.co.jp/purchase-history/order-list?order_year=' + y, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
    await wait(3000);
    if (y === 2026 && !(await loggedIn())) {
      console.log('NEED_LOGIN — log in in the window');
      const start = Date.now();
      while (Date.now() - start < 25 * 60 * 1000) { await wait(4000); if (await loggedIn()) { console.log('LOGGED_IN'); break; } }
    }
    let lastLen = -1, guard = 0;
    while (true) {
      text += '\n' + await page.evaluate(() => document.body.innerText).catch(() => '');
      const len = text.length;
      if (len === lastLen) break;
      lastLen = len;
      const hasNext = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll('a,button'));
        const n = els.find(el => /次へ|次の|もっと見る|さらに表示/.test(el.innerText || ''));
        if (n && !n.disabled) { n.click(); return true; } return false;
      }).catch(() => false);
      if (!hasNext) break;
      await wait(3000);
      if (++guard > 20) break;
    }
  }
  fs.writeFileSync(path.join(__dirname, '..', 'rakuten.txt'), text);
  console.log('DONE chars', text.length);
  await browser.close();
})();