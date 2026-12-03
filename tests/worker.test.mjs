import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';

const config = JSON.stringify({ ...JSON.parse(readFileSync(new URL('../tag/sites/demo.json', import.meta.url), 'utf8')), beacon: 'https://beacon.test/v' });
const beacons = [];
const origin = `<!DOCTYPE html><html><head><title>Hotel</title><meta name="description" content="Benvenuti"></head>
<body><main><h1>Benvenuti</h1><section id="intro"><p>Centro storico.</p></section></main></body></html>`;

let mf;
let configStatus = 200;

before(async () => {
  mf = new Miniflare({
    modules: true,
    scriptPath: new URL('../integrations/cloudflare-worker/dist/worker.js', import.meta.url).pathname,
    compatibilityDate: '2024-11-01',
    bindings: { TRAICE_SITE: 'demo', TRAICE_CONFIG_URL: 'https://config.test/{site}.json' },
    // tutte le richieste in uscita del worker: configurazione e sito d'origine finti
    outboundService: async (req) => {
      const url = new URL(req.url);
      if (url.hostname === 'beacon.test') { beacons.push(JSON.parse(await req.text())); return new Response(null, { status: 204 }); }
      if (url.hostname === 'config.test') return new Response(configStatus === 200 ? config : 'no', { status: configStatus, headers: { 'content-type': 'application/json' } });
      if (url.pathname.endsWith('.png')) return new Response('PNG', { headers: { 'content-type': 'image/png' } });
      return new Response(origin, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    },
  });
});
after(() => mf && mf.dispose());

test('home: titolo, meta, dati strutturati, blocchi e FAQ nell\'HTML', async () => {
  configStatus = 200;
  const res = await mf.dispatchFetch('https://www.esempio.it/');
  const html = await res.text();
  assert.equal(res.headers.get('x-traice-geo'), '1.0.0');
  assert.match(html, /<title>Palazzo Vieri \| Hotel boutique a 200 metri dal Duomo di Firenze<\/title>/);
  assert.ok(!html.includes('content="Benvenuti"'), 'la vecchia descrizione è stata tolta');
  assert.equal((html.match(/name="description"/g) || []).length, 1);
  assert.match(html, /<script type="application\/ld\+json" data-traice="traice-ld-0">\{"@context":"https:\/\/schema.org","@type":"Hotel"/);
  assert.match(html, /"@type":"FAQPage"/);
  assert.match(html, /<h1>Palazzo Vieri, hotel boutique a 200 metri dal Duomo di Firenze<\/h1>/);
  assert.match(html, /<section id="intro"><p>Centro storico.<\/p><div class="traice-block" data-traice-block="intro-geo"><p><strong>In breve:<\/strong>/);
  assert.match(html, /data-traice-block="traice-faq"><section class="traice-faq"><h2>Domande frequenti<\/h2>/);
  assert.ok(html.indexOf('traice-faq') < html.indexOf('</main>'));
});

test('/llms.txt servito dalla configurazione', async () => {
  const res = await mf.dispatchFetch('https://esempio.it/llms.txt');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/markdown/);
  assert.match(await res.text(), /^# Palazzo Vieri/);
});

test('file non HTML passano invariati', async () => {
  const res = await mf.dispatchFetch('https://esempio.it/foto.png');
  assert.equal(await res.text(), 'PNG');
  assert.equal(res.headers.get('x-traice-geo'), null);
});

test('dominio non autorizzato: nessuna modifica', async () => {
  const res = await mf.dispatchFetch('https://altro-sito.it/');
  assert.equal(await res.text(), origin);
});

test('configurazione irraggiungibile dopo una buona: si tiene l\'ultima buona', async () => {
  configStatus = 500;
  const res = await mf.dispatchFetch('https://esempio.it/');
  assert.match(await res.text(), /Palazzo Vieri/);
  configStatus = 200;
});

const wait = () => new Promise((r) => setTimeout(r, 150));

test('robot delle AI: contati dal worker, anche su llms.txt', async () => {
  beacons.length = 0;
  await (await mf.dispatchFetch('https://esempio.it/camere', { headers: { 'user-agent': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot' } })).text();
  await (await mf.dispatchFetch('https://esempio.it/llms.txt', { headers: { 'user-agent': 'ClaudeBot/1.0' } })).text();
  await wait();
  assert.deepEqual(beacons.map((b) => [b.source, b.kind, b.path]), [['chatgpt', 'utente', '/camere'], ['claude', 'addestramento', '/llms.txt']]);
  assert.ok(beacons.every((b) => b.site === 'demo'));
});

test('persone arrivate da una AI: contate dal server, solo per le pagine', async () => {
  beacons.length = 0;
  await (await mf.dispatchFetch('https://esempio.it/', { headers: { referer: 'https://www.perplexity.ai/', accept: 'text/html', 'user-agent': 'Mozilla/5.0 Chrome/131' } })).text();
  await (await mf.dispatchFetch('https://esempio.it/?utm_source=chatgpt.com', { headers: { 'sec-fetch-dest': 'document', 'user-agent': 'Mozilla/5.0 Safari' } })).text();
  await (await mf.dispatchFetch('https://esempio.it/foto.png', { headers: { referer: 'https://chatgpt.com/', accept: 'image/png' } })).text();
  await (await mf.dispatchFetch('https://esempio.it/', { headers: { referer: 'https://www.google.com/', accept: 'text/html' } })).text();
  await wait();
  assert.deepEqual(beacons.map((b) => [b.source, b.kind]), [['perplexity', 'visita'], ['chatgpt', 'visita']]);
});
