#!/usr/bin/env node
// Post-build smoke test: serves ./build exactly as GitHub Pages does
// (under /MazdooriApp/) and opens the main app and the rider app in a real
// browser. Fails if a page throws, stays blank, or shows the crash screen.
//
// All requests to other hosts (Firebase, Google Fonts, CDNs) are blocked, so
// this never touches the live database.
//
// Usage: npm run build && npm run smoke

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BUILD = path.join(__dirname, '..', 'build');
const BASE = '/MazdooriApp';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain', '.map': 'application/json' };

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let url = decodeURIComponent(req.url.split('?')[0]);
      if (!url.startsWith(BASE)) { res.writeHead(404); return res.end(); }
      let file = path.join(BUILD, url.slice(BASE.length));
      if (!file.startsWith(BUILD)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function check(browser, origin, route, mustContain) {
  const context = await browser.newContext(); // fresh storage: rider mode can't leak between pages
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
  await page.goto(origin + BASE + route, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const text = await page.locator('#root').innerText().catch(() => '');
  const html = await page.locator('#root').innerHTML().catch(() => '');
  await context.close();

  const problems = [];
  if (errors.length) problems.push(`page errors: ${errors.join(' | ')}`);
  if (html.trim().length < 50) problems.push('root is blank');
  if (/Something went wrong/.test(text)) problems.push('crash screen shown');
  for (const s of mustContain) if (!text.toLowerCase().includes(s.toLowerCase())) problems.push(`missing text "${s}"`);
  console.log(`${problems.length ? '✗' : '✓'} ${route.padEnd(8)} ${problems.join('; ') || 'rendered OK'}  [${text.replace(/\s+/g, ' ').trim().slice(0, 70)}…]`);
  return problems.length === 0;
}

(async () => {
  if (!fs.existsSync(path.join(BUILD, 'index.html')) || !fs.existsSync(path.join(BUILD, 'rider', 'index.html'))) {
    console.error('✗ build/ or build/rider/ missing — run `npm run build` first');
    process.exit(1);
  }
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  let ok = true;
  try {
    // Firebase is blocked, so both apps stop at the loading screen: this proves the
    // built bundle boots without errors. Screens after login are covered by Jest (src/screens.test.js).
    ok = (await check(browser, origin, '/', ['Connecting to database'])) && ok;
    ok = (await check(browser, origin, '/rider/', ['Connecting to database'])) && ok;
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('✗ smoke test failed to run:', e); process.exit(1); });
