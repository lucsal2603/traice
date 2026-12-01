import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';

const config = readFileSync(new URL('../tag/sites/demo.json', import.meta.url), 'utf8');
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

test('configurazione irraggiungibile: il sito passa invariato', async () => {
  configStatus = 500;
  const res = await mf.dispatchFetch('https://esempio.it/');
  assert.equal(await res.text(), origin);
  configStatus = 200;
});
