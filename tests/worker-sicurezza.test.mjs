/* Il worker non deve mai far saltare il sito del cliente.
   Ogni prova mette il worker davanti a un sito finto e controlla che, qualunque cosa succeda
   (configurazione che non arriva, selettori sbagliati, pagine strane, file, errori), la pagina arrivi intera. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare } from 'miniflare';

const scriptPath = new URL('../integrations/cloudflare-worker/dist/worker.js', import.meta.url).pathname;
const instances = [];
after(() => Promise.all(instances.map((m) => m.dispose())));

const PAGE = `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Sito</title><meta name="description" content="Vecchia"></head>
<body><svg><title>Icona del carrello</title><path d="M0 0"/></svg><main><h1>Titolo</h1><p>Testo con àccenti e €.</p></main></body></html>`;

function cfg(extra = {}) {
  return {
    version: 1, site: 'prova', domains: ['prova.it'], beacon: false,
    global: { meta: { 'og:site_name': 'Prova' } },
    pages: [{ match: '*', title: 'Titolo nuovo', meta: { description: 'Nuova' }, jsonld: [{ '@type': 'Organization', name: 'Prova' }],
      blocks: [{ id: 'giusto', target: 'main', html: '<p>In breve.</p>' }] }],
    ...extra,
  };
}

/* sito: (req) => Response. config: oggetto, numero (stato HTTP) o 'lento' */
function worker({ site, config = cfg(), bindings = {}, origin } = {}) {
  const seen = [];
  const opts = {
    modules: true, scriptPath, compatibilityDate: '2024-11-01',
    bindings: { TRAICE_SITE: 'prova', TRAICE_CONFIG_URL: 'https://config.test/{site}.json', ...bindings },
    outboundService: async (req) => {
      const url = new URL(req.url);
      if (url.hostname === 'config.test') {
        if (config === 'lento') { await new Promise((r) => setTimeout(r, 4000)); return new Response('{}'); }
        if (typeof config === 'number') return new Response('errore', { status: config });
        if (typeof config === 'string') return new Response(config, { headers: { 'content-type': 'application/json' } });
        return Response.json(config);
      }
      seen.push(req);
      return site(req);
    },
  };
  if (origin) opts.serviceBindings = { ORIGIN: origin };
  const mf = new Miniflare(opts);
  instances.push(mf);
  return { mf, seen };
}
const html = (body = PAGE, headers = {}) => () => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });

test('configurazione che non arriva fin dall\'inizio (errore 500): pagina identica all\'originale', async () => {
  const { mf } = worker({ site: html(), config: 500 });
  const res = await mf.dispatchFetch('https://prova.it/');
  assert.equal(res.status, 200);
  assert.equal(await res.text(), PAGE);
});

test('configurazione che non è JSON: pagina identica', async () => {
  const { mf } = worker({ site: html(), config: '<html>non json' });
  assert.equal(await (await mf.dispatchFetch('https://prova.it/')).text(), PAGE);
});

test('configurazione lentissima: la pagina arriva lo stesso in meno di 2 secondi, identica', async () => {
  const { mf } = worker({ site: html(), config: 'lento' });
  const t = Date.now();
  const text = await (await mf.dispatchFetch('https://prova.it/')).text();
  assert.ok(Date.now() - t < 2000, `troppo lenta: ${Date.now() - t} ms`);
  assert.equal(text, PAGE);
});

test('modifiche applicate e il <title> delle icone SVG non si tocca', async () => {
  const { mf } = worker({ site: html() });
  const out = await (await mf.dispatchFetch('https://prova.it/')).text();
  assert.match(out, /<head>.*<title>Titolo nuovo<\/title>/s);
  assert.match(out, /<svg><title>Icona del carrello<\/title>/);
  assert.equal((out.match(/name="description"/g) || []).length, 1);
  assert.match(out, /content="Nuova"/);
  assert.match(out, /Testo con àccenti e €\./);
  assert.match(out, /data-traice-block="giusto"/);
  assert.ok(out.indexOf('application/ld+json') < out.indexOf('</head>'));
});

test('selettori sbagliati o non supportati: si saltano solo loro, il resto va e la pagina è intera', async () => {
  const config = cfg();
  config.pages[0].blocks.push({ id: 'rotto', target: 'div[[[', html: '<p>x</p>' }, { id: 'strano', target: 'p:has(span)', html: '<p>y</p>' });
  config.pages[0].replace = [{ selector: '>>>', text: 'z' }];
  const { mf } = worker({ site: html(), config });
  const out = await (await mf.dispatchFetch('https://prova.it/')).text();
  assert.match(out, /<\/html>$/);
  assert.match(out, /Titolo nuovo/);
  assert.match(out, /data-traice-block="giusto"/);
  assert.ok(!out.includes('data-traice-block="rotto"'));
});

test('pagina senza </head> e senza <head> scritti: i dati vanno comunque nella testa', async () => {
  const page = '<!DOCTYPE html><title>Vecchio</title><meta name="description" content="Vecchia"><body><p>Ciao</p></body>';
  const { mf } = worker({ site: html(page) });
  const out = await (await mf.dispatchFetch('https://prova.it/')).text();
  assert.match(out, /<meta name="traice-geo"[^>]*>.*<body>/s);
  assert.match(out, /<p>Ciao<\/p>/);
});

test('file, 404, redirect, errori del sito e altre codifiche: passano come sono', async () => {
  const bin = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  const { mf } = worker({
    site: (req) => {
      const p = new URL(req.url).pathname;
      if (p === '/foto.jpg') return new Response(bin, { headers: { 'content-type': 'image/jpeg', etag: '"f1"' } });
      if (p === '/stile.css') return new Response('body{color:red}', { headers: { 'content-type': 'text/css' } });
      if (p === '/manca') return new Response('<html><head><title>404</title></head></html>', { status: 404, headers: { 'content-type': 'text/html' } });
      if (p === '/vecchia') return new Response(null, { status: 301, headers: { location: 'https://prova.it/nuova' } });
      if (p === '/rotta') return new Response('errore', { status: 500, headers: { 'content-type': 'text/html' } });
      if (p === '/sjis') return new Response('<html><head></head></html>', { headers: { 'content-type': 'text/html; charset=Shift_JIS' } });
      if (p === '/video.mp4') return new Response('parte', { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': 'bytes 0-4/100' } });
      return new Response('?');
    },
  });
  const foto = await mf.dispatchFetch('https://prova.it/foto.jpg');
  assert.deepEqual(new Uint8Array(await foto.arrayBuffer()), bin);
  assert.equal(foto.headers.get('etag'), '"f1"');
  assert.equal(await (await mf.dispatchFetch('https://prova.it/stile.css')).text(), 'body{color:red}');
  const manca = await mf.dispatchFetch('https://prova.it/manca');
  assert.equal(manca.status, 404);
  assert.ok(!(await manca.text()).includes('traice'));
  const vecchia = await mf.dispatchFetch('https://prova.it/vecchia', { redirect: 'manual' });
  assert.equal(vecchia.status, 301);
  assert.equal(vecchia.headers.get('location'), 'https://prova.it/nuova');
  assert.equal((await mf.dispatchFetch('https://prova.it/rotta')).status, 500);
  assert.equal(await (await mf.dispatchFetch('https://prova.it/sjis')).text(), '<html><head></head></html>');
  const video = await mf.dispatchFetch('https://prova.it/video.mp4', { headers: { range: 'bytes=0-4' } });
  assert.equal(video.status, 206);
  assert.equal(video.headers.get('content-range'), 'bytes 0-4/100');
});

test('moduli inviati (POST) e altri metodi: arrivano al sito con il loro contenuto', async () => {
  const { mf, seen } = worker({ site: async (req) => new Response(`ricevuto ${req.method} ${await req.text()}`) });
  const res = await mf.dispatchFetch('https://prova.it/contatti', { method: 'POST', body: 'nome=Anna', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(await res.text(), 'ricevuto POST nome=Anna');
  assert.equal(seen.at(-1).method, 'POST');
});

test('cookie, intestazioni e stato del sito restano; etag tolto solo sulle pagine cambiate', async () => {
  const h = new Headers({ 'content-type': 'text/html; charset=utf-8', etag: '"v1"', 'last-modified': 'Mon, 01 Dec 2026 10:00:00 GMT', 'cache-control': 'public, max-age=0', 'x-sito': 'si' });
  h.append('set-cookie', 'a=1; Path=/');
  h.append('set-cookie', 'b=2; Path=/');
  const { mf } = worker({ site: () => new Response(PAGE, { headers: h }) });
  const res = await mf.dispatchFetch('https://prova.it/');
  await res.text();
  assert.equal(res.headers.get('x-sito'), 'si');
  assert.equal(res.headers.get('cache-control'), 'public, max-age=0');
  assert.deepEqual(res.headers.getSetCookie(), ['a=1; Path=/', 'b=2; Path=/']);
  assert.equal(res.headers.get('etag'), null);
  assert.equal(res.headers.get('last-modified'), null);
  assert.equal(res.headers.get('x-traice-geo'), '1.0.0');
});

test('aprendo una pagina il sito non risponde "304 uguale a prima": si chiede la pagina intera', async () => {
  const { mf, seen } = worker({ site: html() });
  await (await mf.dispatchFetch('https://prova.it/', { headers: { accept: 'text/html', 'if-none-match': '"v1"', 'if-modified-since': 'Mon, 01 Dec 2026 10:00:00 GMT' } })).text();
  assert.equal(seen.at(-1).headers.get('if-none-match'), null);
  await (await mf.dispatchFetch('https://prova.it/foto.jpg', { headers: { accept: 'image/*', 'if-none-match': '"f1"' } })).text();
  assert.equal(seen.at(-1).headers.get('if-none-match'), '"f1"', 'sui file il 304 resta');
});

test('HEAD: risposta del sito, senza corpo e senza errori', async () => {
  const { mf } = worker({ site: html() });
  const res = await mf.dispatchFetch('https://prova.it/', { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '');
});

test('interruttori: "enabled": false nella configurazione e TRAICE_OFF spengono tutto', async () => {
  const a = worker({ site: html(), config: cfg({ enabled: false }) });
  assert.equal(await (await a.mf.dispatchFetch('https://prova.it/')).text(), PAGE);
  const b = worker({ site: html(), bindings: { TRAICE_OFF: '1' } });
  assert.equal(await (await b.mf.dispatchFetch('https://prova.it/')).text(), PAGE);
});

test('dominio non in elenco e id del cliente sbagliato: pagina identica', async () => {
  const a = worker({ site: html() });
  assert.equal(await (await a.mf.dispatchFetch('https://altro.it/')).text(), PAGE);
  const b = worker({ site: html(), config: cfg({ site: 'altro' }) });
  assert.equal(await (await b.mf.dispatchFetch('https://prova.it/')).text(), PAGE);
  const c = worker({ site: html(), bindings: { TRAICE_SITE: '../../x' } });
  assert.equal(await (await c.mf.dispatchFetch('https://prova.it/')).text(), PAGE);
});

test('pagina molto grande: arriva intera, in streaming', async () => {
  const big = PAGE.replace('<p>Testo', '<p>' + 'parola '.repeat(400000) + '</p><p>Testo');
  const { mf } = worker({ site: html(big) });
  const out = await (await mf.dispatchFetch('https://prova.it/')).text();
  assert.ok(out.length > big.length);
  assert.match(out, /<\/html>$/);
});

test('sito che è a sua volta un Worker: si raggiunge col collegamento ORIGIN', async () => {
  const origin = new Miniflare({ name: 'sito', modules: true, script: `export default { fetch(req) { return new Response('<html><head><title>W</title></head><body><main>dal worker ' + new URL(req.url).host + '</main></body></html>', { headers: { 'content-type': 'text/html' } }); } }` });
  instances.push(origin);
  const mf = new Miniflare({
    modules: true, scriptPath, compatibilityDate: '2024-11-01',
    bindings: { TRAICE_SITE: 'prova', TRAICE_CONFIG_URL: 'https://config.test/{site}.json' },
    serviceBindings: { ORIGIN: async (req) => origin.dispatchFetch(req) },
    outboundService: async (req) => (new URL(req.url).hostname === 'config.test' ? Response.json(cfg()) : new Response('non doveva passare di qui', { status: 599 })),
  });
  instances.push(mf);
  const out = await (await mf.dispatchFetch('https://prova.it/')).text();
  assert.match(out, /dal worker prova\.it/);
  assert.match(out, /Titolo nuovo/);
});
