import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = new URL('..', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

let server;
let browser;
let base;

before(async () => {
  server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const body = await readFile(join(root, p));
      res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
      res.end(body);
    } catch (e) { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function open(url) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.TrAIce && (window.TrAIce.applied !== undefined && (window.TrAIce.applied !== null || window.TrAIce.error || window.TrAIce.config)), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(200);
  return { page, errors };
}

test('tag: applica la configurazione (in locale solo in modalità debug)', async () => {
  const { page, errors } = await open(`${base}/tag/demo/?traice-debug`);
  const s = await page.evaluate(() => ({
    title: document.title,
    desc: document.querySelector('meta[name="description"]').content,
    descCount: document.querySelectorAll('meta[name="description"]').length,
    ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((x) => JSON.parse(x.textContent)['@type']),
    h1: document.querySelector('h1').textContent,
    intro: !!document.querySelector('#intro [data-traice-block="intro-geo"]'),
    faq: document.querySelectorAll('main [data-traice-block="traice-faq"] h3').length,
    applied: window.TrAIce.applied,
  }));
  assert.deepEqual(errors, []);
  assert.match(s.title, /^Palazzo Vieri/);
  assert.match(s.desc, /14 camere/);
  assert.equal(s.descCount, 1);
  assert.deepEqual(s.ld, ['Hotel', 'FAQPage']);
  assert.match(s.h1, /Palazzo Vieri/);
  assert.ok(s.intro);
  assert.equal(s.faq, 3);
  await page.close();
});

test('tag: su un dominio non autorizzato non tocca nulla', async () => {
  const { page } = await open(`${base}/tag/demo/`);
  const s = await page.evaluate(() => ({ title: document.title, ld: document.querySelectorAll('script[type="application/ld+json"]').length, applied: window.TrAIce.applied }));
  assert.equal(s.title, 'Hotel');
  assert.equal(s.ld, 0);
  assert.equal(s.applied, null);
  await page.close();
});

test('tag: non duplica ciò che il server ha già inserito', async () => {
  const page = await browser.newPage();
  // HTML come lo restituirebbe il worker/plugin, con il tag caricato sopra
  await page.route('**/tag/demo/?server', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!DOCTYPE html><html><head><title>Palazzo Vieri</title>
      <script type="application/ld+json" data-traice="traice-ld-0">{"@type":"Hotel"}</script>
      <script src="${base}/tag/traice.js" data-site="demo" data-config="${base}/tag/sites/demo.json" data-debug async></script></head>
      <body><main><h1>x</h1><section id="intro"><div class="traice-block" data-traice-block="intro-geo"><p>vecchio</p></div></section></main></body></html>`,
  }));
  await page.goto(`${base}/tag/demo/?server`);
  await page.waitForFunction(() => window.TrAIce && window.TrAIce.applied, null, { timeout: 5000 });
  const s = await page.evaluate(() => ({
    ld0: document.querySelectorAll('[data-traice="traice-ld-0"]').length,
    intro: document.querySelectorAll('[data-traice-block="intro-geo"]').length,
    introText: document.querySelector('[data-traice-block="intro-geo"]').textContent,
  }));
  assert.equal(s.ld0, 1);
  assert.equal(s.intro, 1);
  assert.match(s.introText, /In breve/);
  await page.close();
});

test('tag: persona arrivata da una AI, poi contatto (una volta per tipo)', async () => {
  const page = await browser.newPage();
  const beacons = [];
  await page.route('**/tag/sites/demo.json', async (route) => {
    const res = await route.fetch();
    const cfg = await res.json();
    await route.fulfill({ json: { ...cfg, beacon: 'https://beacon.test/v' } });
  });
  await page.route('https://beacon.test/**', async (route) => { beacons.push(JSON.parse(route.request().postData())); await route.fulfill({ status: 204 }); });
  await page.goto(`${base}/tag/demo/?traice-debug&utm_source=chatgpt.com`);
  await page.waitForFunction(() => window.TrAIce && window.TrAIce.aiReferral, null, { timeout: 5000 });
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<a id="tel" href="tel:+39055123">chiama</a><form id="f" onsubmit="return false"><button>invia</button></form>');
  });
  await page.click('#tel');
  await page.click('#tel');
  await page.click('#f button');
  await page.waitForTimeout(300);
  assert.deepEqual(beacons.map((b) => [b.source, b.kind, b.path.split('#')[1] || '']), [['chatgpt', 'visita', ''], ['chatgpt', 'contatto', 'telefono'], ['chatgpt', 'contatto', 'modulo']]);
  // pagina successiva della stessa visita: niente nuova visita, ma i contatti contano ancora
  beacons.length = 0;
  await page.goto(`${base}/tag/demo/?traice-debug`);
  await page.waitForFunction(() => window.TrAIce && window.TrAIce.aiReferral, null, { timeout: 5000 });
  await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<a id="m" href="mailto:info@esempio.it">scrivi</a>'); });
  await page.click('#m');
  await page.waitForTimeout(300);
  assert.deepEqual(beacons.map((b) => [b.kind, b.path.split('#')[1]]), [['contatto', 'email']]);
  await page.close();
});
