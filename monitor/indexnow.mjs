#!/usr/bin/env node
/* TrAIce: avvisa Bing (e gli altri motori che usano IndexNow) che delle pagine di traice.it sono cambiate.
   Bing è anche la ricerca usata da ChatGPT: avvisarlo fa arrivare prima le modifiche.
   Uso: node monitor/indexnow.mjs                      tutte le pagine della sitemap
        node monitor/indexnow.mjs https://traice.it/geo-hotel/ ...   solo queste
   La chiave è il file <chiave>.txt nella radice del sito (pubblico per regola di IndexNow, non è un segreto).
   Va lanciato dopo che la pubblicazione è online (1-2 minuti dopo il push). */
import { readdirSync, readFileSync } from 'node:fs';

const HOST = 'traice.it';

export function findKey(dir = '.') {
  const f = readdirSync(dir).find((n) => /^[0-9a-f]{32}\.txt$/.test(n));
  if (!f) throw new Error('Manca il file della chiave IndexNow nella radice del sito');
  return f.slice(0, 32);
}

export function sitemapUrls(xml) {
  return [...String(xml).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

export function payload(key, urls) {
  const list = [...new Set(urls)].filter((u) => { try { return new URL(u).hostname === HOST; } catch (e) { return false; } });
  if (!list.length) throw new Error(`Nessun indirizzo di ${HOST} da inviare`);
  return { host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList: list.slice(0, 10000) };
}

async function main() {
  const key = findKey();
  const urls = process.argv.slice(2).length ? process.argv.slice(2) : sitemapUrls(readFileSync('sitemap.xml', 'utf8'));
  const body = payload(key, urls);
  const live = await fetch(body.keyLocation).then((r) => r.ok ? r.text() : '').catch(() => '');
  if (live.trim() !== key) throw new Error(`La chiave non è ancora online su ${body.keyLocation}: riprova tra un paio di minuti`);
  const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
  // 200 e 202 = ricevuto; 403 = chiave non valida; 422 = indirizzi non del sito; 429 = troppe richieste
  console.log(`IndexNow: risposta ${res.status} per ${body.urlList.length} pagine`);
  if (![200, 202].includes(res.status)) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
