// Yodobashi order history scraper (working 2026-12). MUST use the Brave binary — Chrome-for-Testing is refused.
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));
const EXE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EXE,
    headless: false,
    userDataDir: path.join(__dirname, '..', 'profile_brave'),
    defaultViewport: null,
    args: ['--window-size=1300,900', '--disable-blink-features=AutomationControlled'],
  });
  const page = (await browser.pages())[0] || (await browser.newPage());
  await page.goto('https://order.yodobashi.com/yc/orderhistory/index.html', { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await wait(3000);

  const loggedIn = () => page.evaluate(() => !location.pathname.includes('/login') && !document.querySelector('input[type="password"]')).catch(() => false);
  if (!(await loggedIn())) {
    console.log('NEED_LOGIN — log in in the window');
    const start = Date.now();
    while (Date.now() - start < 15 * 60 * 1000) { await wait(5000); if (await loggedIn()) { console.log('LOGGED_IN'); break; } }
  }

  // filter: 全てのご注文 (period = '1'), then submit the search form
  await page.evaluate(() => { document.getElementById('selectedPeriod').value = '1'; });
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {}),
    page.click('#js_i_search'),
  ]);
  await wait(3000);

  const firstNo = () => page.evaluate(() => { const m = document.body.innerText.match(/注文番号：(\d+)/); return m ? m[1] : null; }).catch(() => null);
  let text = '', guard = 0, lastNo = null;
  while (true) {
    let fn = null, t = '';
    for (let i = 0; i < 4; i++) { t = await page.evaluate(() => document.body.innerText).catch(() => ''); fn = await firstNo(); if (fn) break; await wait(2000); }
    if (fn && fn === lastNo) break;
    if (!fn) break;
    text += '\n===PAGE===\n' + t;
    fs.writeFileSync(path.join(__dirname, '..', 'yodobashi_full.txt'), text);
    lastNo = fn;
    const handle = await page.$('#js_i_page_next_action');
    if (!handle) break;
    await handle.click().catch(() => {});
    await wait(5000);
    if (++guard > 15) break;
  }
  console.log('DONE chars', text.length);
  await browser.close();
})();