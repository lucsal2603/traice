#!/usr/bin/env node
/* TrAIce: i prezzi e la parte del partner, in un PDF a parte (Luca, 11/12/2026: «fai un PDF a parte con i nostri
   costi, sempre con quello stile lì nostro», per i consulenti SEO che ci portano clienti).
   Stessa grafica dei report (monitor/report-slide.mjs). Prezzi decisi da Luca l'11/12/2026: piccole e medie
   imprese da 1.200 a 1.500 € all'anno, grandi aziende da 1.600 a 2.400 € all'anno; al partner dal 15% al 20% del
   primo anno, per ogni cliente (Luca, 11/12/2026). Nel PDF non si parla del mese di prova (Luca: «toglilo proprio»).
   Uso: node monitor/listino-partner.mjs --nome="Nome del partner" [--ruolo="Consulente SEO"]
   Scrive analisi/da-allegare/TrAIce prezzi - <Nome>.pdf (fuori dal repository, va allegato alla mail). */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { conLinea, esc, logo, stile } from './report-slide.mjs';

export const PREZZI = {
  pmi: [1200, 1500],
  grandi: [1600, 2400],
  quota: [15, 20],
};
const mila = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const euro = (n) => `${mila(n)} €`;
const parte = (n, q) => Math.round((n * q) / 100);

export function pagine(s) {
  const out = [];
  const piede = (num, tot) => `<footer class="piede">${logo('piccolo')}<span class="cli"><b>${esc(s.nome)}</b><span>Prezzi e programma partner</span></span><span class="num">${String(num).padStart(2, '0')} / ${String(tot).padStart(2, '0')}</span></footer>`;
  const pagina = (tipo, titolo, corpo, misura, classe = '') => out.push({ tipo, html: (num, tot) => `<section class="pag ${classe}"><!--linea-->
    <div class="testa"><h2>${titolo}</h2>${misura ? `<aside class="misura">${misura}</aside>` : ''}</div>
    ${corpo}
    ${piede(num, tot)}</section>` });
  const riga = (numero, titolo, cosa, dettagli) => `<div class="riga-box"><div class="r-num">${numero}</div><div class="r-txt"><h3>${titolo}</h3><p>${cosa}</p></div><div class="r-det">${dettagli}</div></div>`;
  const [p1, p2] = PREZZI.pmi; const [g1, g2] = PREZZI.grandi; const [q1, q2] = PREZZI.quota;

  out.push({ tipo: 'copertina', html: () => `<section class="pag copertina"><!--linea-->
    <div class="cop-alto">${logo()}<span class="adesivo fisso">Programma partner</span></div>
    <div class="cop-centro"><p class="sopra">I prezzi di TrAIce e la tua parte</p><h1${s.nome.length > 10 ? ' class="lungo"' : ''}>${esc(s.nome)}</h1><p class="sotto">${esc(s.ruolo)}<span>Prezzi all'anno</span><span>Dicembre 2026</span></p></div>
  </section>` });

  pagina('righe', 'Cosa paga il cliente', `<div class="righe">
    ${riga('80', 'Risposte ogni settimana', 'Dieci domande dei suoi clienti, fatte a otto AI.', 'ChatGPT, Gemini, Claude, Perplexity, Copilot, Grok, DeepSeek e Mistral. Segniamo se compare, in che posizione, chi consigliano al suo posto e quali fonti usano.')}
    ${riga('1', 'Riga di codice', 'Oppure il plugin WordPress o un worker Cloudflare.', 'Da lì applichiamo dati strutturati, titoli, descrizioni e llms.txt pensati per le AI. Contenuti, link e SEO restano tuoi. Ogni modifica è nel registro e si toglie in un attimo.')}
    ${riga('12', 'Report all\'anno', 'Uno al mese, con i dati veri.', 'Dove lo citano, chi gli sta davanti, le visite arrivate dalle AI (con il worker anche i passaggi dei loro crawler), cosa abbiamo cambiato e perché.')}
  </div>`, '<b>Tutto compreso</b>Un prezzo solo, all\'anno, che comprende monitoraggio, modifiche e report.');

  out.push({ tipo: 'meta', html: (num, tot) => `<section class="pag con-blu"><!--linea-->
    <div class="testa"><h2>I prezzi</h2><aside class="misura"><b>Come si sceglie</b>Dipende da quante sedi, servizi e domande seguiamo. Il prezzo esatto lo diciamo dopo l'analisi gratuita.</aside></div>
    <div class="meta prezzi">
      <div class="m-blu"><p class="m-cosa">Piccole e medie imprese</p><p class="cifra">${mila(p1)}<span>${mila(p2)} €</span></p><p class="m-riga">all'anno. Studi dentistici, studi professionali, hotel, negozi e attività locali.</p></div>
      <div class="m-crema"><p class="m-cosa">Grandi aziende</p><p class="cifra blu">${mila(g1)}<span>${mila(g2)} €</span></p><p class="m-riga">all'anno. Più sedi, più servizi o più lingue da seguire.</p></div>
    </div>
    ${piede(num, tot)}</section>` });

  pagina('passi', 'La tua parte', `<div class="righe interv parte">
    ${riga(`${q1}–${q2}%`, 'Su ogni singolo cliente', 'Di quello che paga il primo anno, per ogni cliente che porti e che firma.', `Non è una cifra in totale: ogni cliente ha la sua parte, dal ${q1}% al ${q2}%, senza limiti. Il cliente resta sempre tuo, noi gli vendiamo solo il servizio sulle AI.`)}
    ${riga(`${parte(p1, q1)}–${parte(p2, q2)} €`, 'Per ogni piccola o media impresa', `Su un contratto da ${euro(p1)} a ${euro(p2)} all'anno.`, 'Uno studio dentistico, per esempio. Tre studi, tre volte la tua parte.')}
    ${riga(`${parte(g1, q1)}–${parte(g2, q2)} €`, 'Per ogni grande azienda', `Su un contratto da ${euro(g1)} a ${euro(g2)} all'anno.`, 'Più sedi o più servizi da seguire.')}
  </div>`, '<b>Come funziona</b>Ci segnali il cliente, gli facciamo l\'analisi gratuita e la ricevi tu per prima. Per ogni cliente che firma, la tua parte arriva sul suo primo anno pagato.');

  out.push({ tipo: 'chiusura', html: () => `<section class="pag chiusura"><!--linea--><div class="fine">${logo('chiaro')}<p>Fatti trovare. Fatti scegliere. Fatti citare.</p></div><p class="contatto">Per qualsiasi dubbio<span>info@traice.it</span></p></section>` });
  return out;
}

export function documento(s, { assets = '../../assets' } = {}) {
  const lista = pagine(s);
  const tot = lista.length;
  const html = lista.map((p, i) => ({ tipo: p.tipo, html: p.html(i + 1, tot) }));
  return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Prezzi e programma partner: ${esc(s.nome)}</title><meta name="robots" content="noindex">
<style>
${stile(assets)}
.misura b{display:block;color:#0046FD;font-size:12px;text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px}
.pag.con-blu .misura{color:#5E5B54}
.meta.prezzi{margin-top:60px}
.cifra{font-size:150px;line-height:.82;font-weight:850;font-stretch:62%;letter-spacing:-.01em;margin:18px 0 10px;white-space:nowrap}
.cifra span{display:block;font-size:150px}
.cifra span::before{content:'fino a ';font-size:34px;font-weight:700;font-stretch:100%;letter-spacing:0;vertical-align:middle;margin-right:10px}
.m-blu .cifra{color:#FAF6EE}.m-blu .cifra span::before{color:#C9D7FF}.m-crema .cifra span::before{color:#5E5B54}
.m-crema .m-riga,.m-blu .m-riga{font-size:18px;max-width:440px}
.righe.parte .riga-box{grid-template-columns:330px 340px 1fr}
.righe.parte .r-num{font-size:84px;white-space:nowrap}
.righe.parte .riga-box:first-child .r-num{font-size:110px}
.chiusura .contatto{position:absolute;left:64px;bottom:52px;margin:0;font-size:18px;color:#C9D7FF;letter-spacing:.02em}.chiusura .contatto span{display:block;color:#FAF6EE;font-size:28px;font-weight:800;margin-top:4px}
</style></head><body>
${conLinea(html).join('\n')}
</body></html>`;
}

async function main() {
  const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; }));
  if (!opt.nome) { console.log('Uso: node monitor/listino-partner.mjs --nome="Nome del partner" [--ruolo="Consulente SEO"]'); return; }
  const s = { nome: opt.nome, ruolo: opt.ruolo || 'Consulente SEO' };
  mkdirSync('analisi/da-allegare', { recursive: true });
  const nome = `TrAIce prezzi - ${opt.nome.replace(/[\\/:*?"<>|]/g, '')}`;
  const outHtml = `analisi/da-allegare/${nome}.html`;
  const outPdf = `analisi/da-allegare/${nome}.pdf`;
  writeFileSync(outHtml, documento(s));
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(pathToFileURL(resolve(outHtml)).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: outPdf, width: '1280px', height: '720px', printBackground: true, preferCSSPageSize: true });
  if (opt.foto) {
    const n = await page.locator('.pag').count();
    for (let i = 0; i < n; i++) await page.locator('.pag').nth(i).screenshot({ path: `${opt.foto}-${i + 1}.png` });
  }
  await browser.close();
  console.log(`Prezzi per ${opt.nome}: ${outPdf}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
