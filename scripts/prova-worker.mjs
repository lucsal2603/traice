/* Prova dal vivo del worker davanti al sito VERO di un cliente, prima di accenderlo.
   Per ogni pagina (dalla sitemap), file, video a pezzi, redirect, 404 e HEAD confronta la risposta del sito
   con quella che passa dal worker: tolto quello che aggiunge il worker, deve essere identica byte per byte.
   Uso: NODE_USE_ENV_PROXY=1 node scripts/prova-worker.mjs <id-cliente> [quante-pagine]
   Esempio: NODE_USE_ENV_PROXY=1 node scripts/prova-worker.mjs animorio 80 */
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const SITE = process.argv[2];
const N = Number(process.argv[3] || 60);
if (!/^[a-z0-9-]{2,64}$/.test(SITE || '')) { console.error('Uso: node scripts/prova-worker.mjs <id-cliente> [quante-pagine]'); process.exit(2); }
const config = readFileSync(new URL(`../tag/sites/${SITE}.json`, import.meta.url), 'utf8');
const DOMAIN = JSON.parse(config).domains[0];
const BASE = `https://${DOMAIN}`;
const clean = (h) => { const o = new Headers(h); for (const k of [...o.keys()]) if (k.startsWith('cf-') || k === 'host') o.delete(k); return o; };
const real = (req) => fetch(req.url, { method: req.method, headers: clean(req.headers), body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body, redirect: 'manual', duplex: 'half' });
const mf = new Miniflare({
  modules: true, compatibilityDate: '2026-11-01',
  scriptPath: new URL('../integrations/cloudflare-worker/dist/worker.js', import.meta.url).pathname,
  bindings: { TRAICE_SITE: SITE, TRAICE_CONFIG_URL: 'https://config.test/{site}.json' },
  outboundService: async (req) => {
    const u = new URL(req.url);
    if (u.hostname === 'config.test') return new Response(config, { headers: { 'content-type': 'application/json' } });
    if (u.hostname.endsWith('supabase.co')) return new Response(null, { status: 204 });
    const r = await real(req);
    return new Response(r.body, { status: r.status, headers: r.headers });
  },
});

// pagine: dalla sitemap (anche indici di sitemap e quelle indicate in robots.txt)
async function sitemapUrls() {
  const robots = await fetch(BASE + '/robots.txt').then((r) => (r.ok ? r.text() : '')).catch(() => '');
  const queue = [...robots.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]);
  if (!queue.length) queue.push(BASE + '/sitemap.xml', BASE + '/sitemap_index.xml', BASE + '/sitemap-index.xml');
  const out = new Set();
  for (let i = 0; i < queue.length && i < 20; i++) {
    const xml = await fetch(queue[i]).then((r) => (r.ok ? r.text() : '')).catch(() => '');
    for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      if (/<sitemapindex/i.test(xml)) queue.push(m[1]); else out.add(m[1].replace(/&amp;/g, '&'));
    }
  }
  return [...out];
}
const all = await sitemapUrls();
const step = Math.max(1, Math.floor(all.length / N));
const configured = JSON.parse(config).pages.flatMap((p) => [].concat(p.match)).filter((m) => typeof m === 'string' && !m.includes('*')).map((m) => BASE + m);
const pages = [...new Set([BASE + '/', ...configured, ...all.filter((_, i) => i % step === 0).slice(0, N)])];
const home = await (await fetch(BASE + '/')).text();
const assets = [...new Set([...home.matchAll(/(?:src|href)="(\/[^"/][^"]*\.(?:js|css|webp|png|jpg|jpeg|svg|mp4|webm|woff2?|ico|json)[^"]*)"/g)].map((m) => BASE + m[1]))].slice(0, 30);
const others = [BASE + '/robots.txt', BASE + '/llms.txt', BASE + '/questa-pagina-non-esiste-traice/', `https://www.${DOMAIN.replace(/^www\./, '')}/`];

const strip = (h) => h
  .replace(/<meta [^>]*data-traice="[^"]*"[^>]*>/g, '')
  .replace(/<script type="application\/ld\+json" data-traice="[^"]*">[\s\S]*?<\/script>/g, '');
let ok = 0; const bad = [];
async function compare(url, opts = {}) {
  const [a, b] = await Promise.all([fetch(url, { redirect: 'manual', ...opts }), mf.dispatchFetch(url, { redirect: 'manual', ...opts })]);
  const ta = (a.headers.get('content-type') || '');
  try {
    assert.equal(b.status, a.status, 'stato');
    assert.equal(b.headers.get('location'), a.headers.get('location'), 'redirect');
    assert.equal(b.headers.get('content-type'), a.headers.get('content-type'), 'tipo');
    const [ba, bb] = [Buffer.from(await a.arrayBuffer()), Buffer.from(await b.arrayBuffer())];
    if (ta.includes('text/html') && a.status === 200 && !opts.method) {
      const sa = ba.toString(), sb = bb.toString();
      assert.ok(sb.includes('<meta name="traice-geo"'), 'manca il segno del worker');
      // tolto quello che inseriamo e quello che sostituiamo, la pagina deve essere identica byte per byte
      let A = sa; let B = strip(sb);
      const title = (sb.match(/<head>[\s\S]*?<title>([\s\S]*?)<\/title>/) || [])[1];
      A = A.replace(/(<head>[\s\S]*?<title>)[\s\S]*?(<\/title>)/, `$1${title}$2`);
      A = A.replace(/<meta (name|property)="(description|og:description)" content="[^"]*"\s*\/?>/g, (m, at, k) => (sb.includes(`${at}="${k}" content=`) && /data-traice="meta"/.test(sb) && new RegExp(`${at}="${k}"[^>]*data-traice`).test(sb) ? '' : m));
      if (A !== B) {
        let i = 0; while (A[i] === B[i]) i++;
        throw new Error('HTML diverso al carattere ' + i + ': ' + JSON.stringify(A.slice(i - 80, i + 80)) + ' vs ' + JSON.stringify(B.slice(i - 80, i + 80)));
      }
      const scripts = [...sb.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
      for (const s of scripts) JSON.parse(s[1]);
    } else {
      assert.ok(ba.equals(bb), 'contenuto diverso (' + ba.length + ' vs ' + bb.length + ')');
      assert.equal(b.headers.get('x-traice-geo'), null, 'file toccato');
    }
    ok++;
  } catch (e) { bad.push(url + (opts.method ? ' ' + opts.method : '') + (opts.headers ? ' ' + JSON.stringify(opts.headers) : '') + ' -> ' + e.message); }
}
const list = [...pages, ...assets, ...others];
for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map((u) => compare(u)));
await compare(BASE + '/', { method: 'HEAD' });
const video = assets.find((u) => /\.(mp4|webm)$/.test(u));
if (video) await compare(video, { headers: { range: 'bytes=0-999' } });
console.log(`pagine ${pages.length}, file ${assets.length}, altri ${others.length}: ${ok} uguali, ${bad.length} diversi`);
for (const b of bad) console.log('  DIVERSO', b);
await mf.dispose();
process.exit(bad.length ? 1 : 0);
