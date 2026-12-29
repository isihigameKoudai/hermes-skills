// Amazon order history scraper (working 2026-12). Bundled Chrome-for-Testing is fine here.
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));

const OUT = path.join(__dirname, 'orders.jsonl');

async function loggedIn(page) {
  return page.evaluate(() => {
    const el = document.querySelector('#nav-link-accountList');
    const t = el ? (el.innerText || '') : '';
    return t.length > 0 && !/ログイン|サインイン|sign in/i.test(t);
  }).catch(() => false);
}

async function scrapeYear(page, y, fd, seen) {
  const url = 'https://www.amazon.co.jp/gp/your-account/order-history?timeFilter=year-' + y;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await wait(3000);
  let pn = 0;
  while (true) {
    pn++;
    const cards = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.order-card'))
        .map(o => o.innerText.replace(/\s*\n+\s*/g, '\n').trim())
        .filter(t => t.length > 5));
    let added = 0;
    for (const text of cards) {
      const m = text.match(/注文番号\s+([\w-]+)/);
      const key = m ? m[1] : text.slice(0, 60);
      if (!seen.has(key)) { seen.add(key); fs.writeSync(fd, JSON.stringify({ year: y, page: pn, text }) + '\n'); added++; }
    }
    if (cards.length === 0 || added === 0) break;
    const clicked = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('a,button'));
      const next = els.find(el => /^\s*次へ/.test(el.innerText || ''));
      if (next) { next.click(); return true; } return false;
    }).catch(() => false);
    if (!clicked) break;
    await wait(3200);
    if (pn > 60) break;
  }
}

(async () => {
  const browser = await puppeteer.launch({
    headless: false,
    userDataDir: path.join(__dirname, '..', 'profile'),
    defaultViewport: null,
    args: ['--window-size=1300,900'],
  });
  const page = (await browser.pages())[0] || (await browser.newPage());

  await page.goto('https://www.amazon.co.jp/gp/your-account/order-history?timeFilter=year-2026', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await wait(2500);
  if (!(await loggedIn(page))) {
    console.log('NEED_LOGIN — log in in the window');
    const start = Date.now();
    while (Date.now() - start < 25 * 60 * 1000) { await wait(4000); if (await loggedIn(page)) { console.log('LOGGED_IN'); break; } }
  }

  const fd = fs.openSync(OUT, 'w');
  const seen = new Set();
  await scrapeYear(page, 2026, fd, seen);
  await scrapeYear(page, 2025, fd, seen);
  fs.closeSync(fd);
  console.log('DONE', seen.size, 'orders');
  await browser.close();
})();