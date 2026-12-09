#!/usr/bin/env node
/* TrAIce: le istruzioni per chi gestisce il sito del cliente, in PDF a parte (Luca, 9/12/2026: «Il tag non
   metterlo nella mail, fai un file pdf a parte con dentro tutte le istruzioni sul come implementarlo»).
   Stessa grafica dei report (monitor/report-slide.mjs). Guarda da solo se il sito è WordPress e se ha un plugin
   di cache (WP Rocket, LiteSpeed, W3 Total Cache…): in quel caso aggiunge i passi per la cache.
   Uso: NODE_USE_ENV_PROXY=1 node monitor/istruzioni-tag.mjs --site=<id> --nome="Nome cliente" [--sito=https://...]
   Scrive analisi/da-allegare/TrAIce istruzioni - <Nome>.pdf (fuori dal repository, va allegato alla mail). */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { conLinea, esc, logo, stile } from './report-slide.mjs';

const ZIP = 'https://traice.it/tag/traice-geo.zip';
const TAG = 'https://traice.it/tag/traice.js';
const CACHE = [
  ['wp-rocket', /wp-rocket|RocketLazyLoadScripts|rocket-loader-|Performance optimized by WP Rocket/i],
  ['litespeed', /litespeed/i],
  ['w3tc', /W3 Total Cache|w3tc/i],
  ['altra', /wp-fastest-cache|wp-super-cache|autoptimize|sg-optimizer|breeze/i],
];

/** Cosa c'è sul sito: WordPress e un eventuale plugin di cache. */
export function riconosci(html) {
  const wordpress = /wp-content|wp-includes|wp-json/i.test(html);
  const cache = (CACHE.find(([, re]) => re.test(html)) || [null])[0];
  return { wordpress, cache };
}

/** Le pagine, una per slide. s: { id, nome, dominio, wordpress, cache }. */
export function pagine(s) {
  const id = esc(s.id);
  const codice = (t) => `<code>${esc(t)}</code>`;
  const out = [];
  const piede = (num, tot) => `<footer class="piede">${logo('piccolo')}<span class="cli"><b>${esc(s.nome)}</b><span>Istruzioni per il sito</span></span><span class="num">${String(num).padStart(2, '0')} / ${String(tot).padStart(2, '0')}</span></footer>`;
  const pagina = (tipo, titolo, corpo, misura, cls = '') => out.push({ tipo, html: (num, tot) => `<section class="pag ${cls}"><!--linea-->
    <div class="testa"><h2>${titolo}</h2>${misura ? `<aside class="misura">${misura}</aside>` : ''}</div>
    ${corpo}
    ${piede(num, tot)}</section>` });
  const riga = (numero, titolo, cosa, dettagli) => `<div class="riga-box"><div class="r-num">${numero}</div><div class="r-txt"><h3>${titolo}</h3><p>${cosa}</p></div><div class="r-det">${dettagli}</div></div>`;
  const conCache = Boolean(s.cache);
  const rocket = s.cache === 'wp-rocket';
  const nomeCache = { 'wp-rocket': 'WP Rocket', litespeed: 'LiteSpeed Cache', w3tc: 'W3 Total Cache' }[s.cache] || 'il plugin di cache';

  // copertina
  out.push({ tipo: 'copertina', html: () => `<section class="pag copertina"><!--linea-->
    <div class="cop-alto">${logo()}<span class="adesivo fisso">Istruzioni per il sito</span></div>
    <div class="cop-centro"><p class="sopra">Come collegare il sito a TrAIce</p><h1${s.nome.length > 10 ? ' class="lungo"' : ''}>${esc(s.nome)}</h1><p class="sotto">${esc(s.dominio)}<span>Id del sito: <b class="blu">${id}</b></span><span>Per chi gestisce il sito</span></p></div>
  </section>` });

  // prima di cominciare: tre numeri veri
  pagina('righe', 'Prima di cominciare', `<div class="righe">
    ${riga('5', 'Minuti di lavoro', 'Il tempo per installarlo. Si fa una volta sola.', s.wordpress ? 'Un plugin WordPress, da caricare come tutti gli altri.' : 'Una riga da incollare nel codice delle pagine.')}
    ${riga('0', 'Cambi alla grafica', 'Pagine, testi visibili e aspetto del sito restano come sono.', 'Si aggiunge solo quello che leggono le AI: titoli e descrizioni delle pagine, i dati dell\'azienda, le domande frequenti e il file llms.txt.')}
    ${riga('1', 'Dato da inserire', `L'id del sito: ${codice(s.id)}`, 'Il resto lo prepariamo noi su traice.it e arriva al sito da solo, senza chiedervi altri accessi.')}
  </div>`, '<b>Come funziona</b>Prepariamo su traice.it la configurazione del vostro sito. Il plugin la legge ogni cinque minuti e la inserisce nelle pagine, dove la trovano ChatGPT, Gemini, Claude, Perplexity e le altre AI.');

  if (s.wordpress) {
    pagina('passi', 'Il plugin WordPress', `<div class="righe interv">
      ${riga('1', 'Scaricate il plugin', 'Un file zip: non va aperto né decompresso.', `<span class="url">${esc(ZIP)}</span>`)}
      ${riga('2', 'Installatelo e attivatelo', 'Dal pannello di WordPress, con un utente amministratore.', `<b>Plugin → Aggiungi nuovo plugin → Carica plugin</b>. Scegliete il file, cliccate <b>Installa ora</b>, poi <b>Attiva plugin</b>.`)}
      ${riga('3', 'Inserite l\'id del sito', `<b>Impostazioni → TrAIce GEO</b>`, `Nel campo «Id del sito» scrivete ${codice(s.id)}. Lasciate vuoto «URL configurazione» e spuntata la casella «Carica anche il tag». Cliccate <b>Salva</b>.`)}
    </div>`, '<b>Dove si fa</b>Nel pannello di amministrazione di WordPress. Il plugin è nostro, gratuito, e si toglie quando volete.');

    const quattro = riga('4', 'Controllate', 'In cima alla pagina TrAIce GEO, dopo il salvataggio, deve comparire:', '<b>«Collegato. Configurazione aggiornata il …»</b><br>Se invece c\'è «Nessuna configurazione caricata», controllate l\'id: tutto minuscolo, con il trattino.');
    if (conCache) {
      pagina('righe', `Con ${esc(nomeCache)}`, `<div class="righe interv">
        ${quattro}
        ${riga('5', rocket ? 'Escludete traice.js' : 'Escludete traice.js', `Il sito usa ${esc(nomeCache)}, che ritarda gli script e tiene le pagine in memoria.`, rocket
          ? '<b>Impostazioni → WP Rocket → Ottimizzazione file</b> (File Optimization): scrivete <code>traice.js</code> nei file esclusi di «Ritarda l\'esecuzione JavaScript» (Delay JavaScript execution) e, se sono attive, di minificazione e caricamento differito.'
          : `Nelle impostazioni di ${esc(nomeCache)}, scrivete <code>traice.js</code> fra i file JavaScript esclusi da ritardo, minificazione e unione.`)}
        ${riga('6', 'Svuotate la cache', 'Così le pagine salvate in memoria si aggiornano subito.', rocket
          ? 'Dalla barra in alto: <b>WP Rocket → Svuota e precarica la cache</b> (Clear and preload cache). Da rifare quando vi avvisiamo di una modifica.'
          : `Dal menu di ${esc(nomeCache)}: svuota la cache. Da rifare quando vi avvisiamo di una modifica.`)}
      </div>`, `<b>Perché</b>Senza questi due passi le modifiche resterebbero nascoste dietro le pagine già salvate, e il tag partirebbe solo quando un visitatore tocca la pagina: Google non lo vedrebbe.`);
    } else {
      pagina('righe', 'Il controllo', `<div class="righe interv">${quattro}</div>`, '<b>Se avete un plugin di cache</b>Dopo l\'installazione svuotate la cache, e aggiungete traice.js ai file esclusi dal ritardo degli script.');
    }
  }

  // la riga da incollare: per chi non ha WordPress, o non può installare plugin
  pagina('codice', s.wordpress ? 'Senza plugin' : 'La riga da incollare', `<div class="codice">
    <p class="m-cosa">${s.wordpress ? 'Solo se non potete installare plugin: incollate questa riga nel codice di tutte le pagine, subito prima di' : 'Incollate questa riga nel codice di tutte le pagine, subito prima di'} <code>&lt;/head&gt;</code></p>
    <pre>${esc(`<script src="${TAG}" data-site="${s.id}" async></script>`)}</pre>
    <p class="m-riga">${conCache ? `Con ${esc(nomeCache)} valgono anche qui i passi per la cache: escludete traice.js e svuotate la cache.` : 'Se il sito usa un plugin o un servizio di cache, svuotatelo dopo averla incollata.'}</p>
  </div>`, `<b>${s.wordpress ? 'Perché il plugin è meglio' : 'Cosa vede chi'}</b>${s.wordpress
    ? 'Con il plugin le modifiche sono nella pagina che arriva dal server, e le leggono tutte le AI. Con la sola riga le vedono Google e Gemini, ma non ChatGPT, Perplexity e Claude, che non eseguono JavaScript.'
    : 'Le modifiche le vedono Google e Gemini. ChatGPT, Perplexity e Claude non eseguono JavaScript: per loro, se il sito usa Cloudflare, possiamo collegarlo anche da lì. Scriveteci.'}`);

  // come controllare
  pagina('righe', 'Come controllare', `<div class="righe interv">
    ${s.wordpress ? riga('A', 'Nel pannello', 'Impostazioni → TrAIce GEO', 'Deve esserci la scritta «Collegato».') : ''}
    ${riga(s.wordpress ? 'B' : 'A', 'Nel codice della home', `Aprite ${esc(s.dominio)}, tasto destro, «Visualizza sorgente pagina» (Ctrl+U), e cercate:`, `<code>data-site="${id}"</code><br>Deve esserci una volta.`)}
    ${riga(s.wordpress ? 'C' : 'B', 'Scriveteci due righe', 'A info@traice.it, quando avete finito.', 'Controlliamo noi da qui che la configurazione arrivi al sito e vi confermiamo che è tutto a posto.')}
  </div>`, '<b>Cosa guardiamo</b>Che la pagina del vostro sito contenga il nostro collegamento e che la configurazione arrivi senza errori.');

  // cosa succede dopo
  pagina('passi', 'Cosa succede dopo', `<div class="righe interv">
    ${riga('1', 'Lavoriamo da remoto', 'Aggiorniamo la configurazione del vostro sito su traice.it.', `Le modifiche arrivano al sito entro cinque minuti, senza toccare il pannello.${conCache ? ' Vi avvisiamo a ogni modifica, così svuotate la cache.' : ''}`)}
    ${riga('2', 'Misuriamo ogni settimana', 'Facciamo le stesse domande alle AI, con le stesse parole.', 'Vi mandiamo un report con quello che è cambiato e le modifiche fatte.')}
    ${riga('3', 'Si spegne quando volete', s.wordpress ? 'Disattivate il plugin, o eliminatelo.' : 'Togliete la riga dal codice.', 'Il sito torna esattamente com\'era: nelle pagine non resta niente di nostro.')}
  </div>`, '<b>Cosa cambiamo</b>Solo informazioni vere, prese dal vostro sito: servizi, zone, contatti, orari e domande frequenti. Ogni modifica è scritta nel registro, con data e motivo.');

  out.push({ tipo: 'chiusura', html: () => `<section class="pag chiusura"><!--linea--><div class="fine">${logo('chiaro')}<p>Fatti trovare. Fatti scegliere. Fatti citare.</p></div><p class="contatto">Per qualsiasi dubbio<span>info@traice.it</span></p></section>` });
  return out;
}

export function documento(s, { assets = '../../assets' } = {}) {
  const lista = pagine(s);
  const tot = lista.length;
  const html = lista.map((p, i) => ({ tipo: p.tipo, html: p.html(i + 1, tot) }));
  return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Istruzioni per il sito: ${esc(s.nome)}</title><meta name="robots" content="noindex">
<style>
${stile(assets)}
code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.95em;background:#F1EADF;color:#00238A;padding:.1em .4em;border-radius:6px;white-space:nowrap}
.url{display:block;font-size:22px;font-weight:800;color:#0046FD;letter-spacing:-.01em}
.misura b{display:block;color:#0046FD;font-size:12px;text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px}
.righe.interv .riga-box{height:150px}.righe.interv .r-txt p{font-size:15px}.righe.interv .r-det{font-size:15px;line-height:1.45}
.codice{margin-top:40px;background:#fff;border-radius:18px;padding:34px 40px}
.codice .m-cosa{font-size:20px;color:#0A0B0B}
.codice pre{margin:22px 0;background:#0A0B0B;color:#FAF6EE;border-radius:14px;padding:30px 32px;font:600 18px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre;overflow:hidden}
.codice .m-riga{font-size:17px;color:#5E5B54}
.sotto b{font-weight:800}
.chiusura .contatto{position:absolute;left:64px;bottom:52px;margin:0;font-size:18px;color:#C9D7FF;letter-spacing:.02em}.chiusura .contatto span{display:block;color:#FAF6EE;font-size:28px;font-weight:800;margin-top:4px}
</style></head><body>
${conLinea(html).join('\n')}
</body></html>`;
}

async function main() {
  const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; }));
  if (!opt.site || !opt.nome) { console.log('Uso: NODE_USE_ENV_PROXY=1 node monitor/istruzioni-tag.mjs --site=<id> --nome="Nome cliente" [--sito=https://...]'); return; }
  const file = `tag/sites/${opt.site}.json`;
  if (!existsSync(file)) throw new Error(`Manca ${file}: prima si crea la configurazione del sito`);
  const cfg = JSON.parse(readFileSync(file, 'utf8'));
  const sito = opt.sito || `https://${cfg.domains.find((d) => d.startsWith('www.')) || cfg.domains[0]}/`;
  // la configurazione deve essere già online, altrimenti il plugin direbbe «Nessuna configurazione caricata»
  const online = await fetch(`https://traice.it/${file}`);
  if (!online.ok) throw new Error(`https://traice.it/${file} non risponde (${online.status}): pubblica prima la configurazione`);
  const html = await (await fetch(sito)).text();
  const { wordpress, cache } = riconosci(html);
  const s = { id: opt.site, nome: opt.nome, dominio: sito.replace(/^https?:\/\//, '').replace(/\/$/, ''), wordpress, cache };
  mkdirSync('analisi/da-allegare', { recursive: true });
  const nome = `TrAIce istruzioni - ${opt.nome.replace(/[\\/:*?"<>|]/g, '')}`;
  const outHtml = `analisi/da-allegare/${nome}.html`;
  const outPdf = `analisi/da-allegare/${nome}.pdf`;
  writeFileSync(outHtml, documento(s));
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(pathToFileURL(resolve(outHtml)).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: outPdf, width: '1280px', height: '720px', printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log(`Istruzioni per ${opt.nome}: ${outPdf} (${wordpress ? 'WordPress' : 'non WordPress'}${cache ? `, cache: ${cache}` : ''})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
