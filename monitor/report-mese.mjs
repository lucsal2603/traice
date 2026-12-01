#!/usr/bin/env node
/* TrAIce: report mensile di un cliente, dai dati in clienti/<id>/ (storico e registro).
   Funziona senza API e senza Supabase.
   Uso: node monitor/report-mese.mjs <id-cliente> [AAAA-MM]   (senza mese: il mese in corso)
   Scrive clienti/<id>/report/<AAAA-MM>.html, pronta da stampare in PDF (A4). */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadClient } from './grok.mjs';
import { normalize } from './analyze.mjs';

const LABEL = { grok: 'Grok', chatgpt: 'ChatGPT', gemini: 'Gemini', perplexity: 'Perplexity', claude: 'Claude', copilot: 'Copilot' };
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const prevMonth = (m) => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };
const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
const monthName = (m) => { const [y, mo] = m.split('-').map(Number); return `${MESI[mo - 1]} ${y}`; };
const shortDate = (d) => { const [, m, g] = d.split('-').map(Number); return `${g} ${MESI[m - 1].slice(0, 3)}`; };

/** Voci del registro: "## AAAA-MM-GG" seguito dal testo. */
export function parseRegistro(md) {
  const out = [];
  for (const block of String(md).split(/\n(?=## \d{4}-\d{2}-\d{2})/)) {
    const m = block.match(/^## (\d{4}-\d{2}-\d{2})\n([\s\S]*)$/);
    if (!m) continue;
    const body = m[2];
    const perche = (body.match(/\*\*Perché:\*\* (.+)/) || [])[1] || '';
    const campi = (body.match(/\*\*Modificato:\*\* (.+)/) || [])[1] || '';
    const fuori = ((body.split('**Da fare fuori dal sito:**')[1] || '').match(/^- .+$/gm) || []).map((x) => x.slice(2));
    out.push({ data: m[1], perche, campi, fuori });
  }
  return out;
}

export function monthData(dir, month) {
  const idxPath = join(dir, 'storico', 'index.json');
  const index = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')) : [];
  const inMonth = (m) => index.filter((x) => x.data.startsWith(m));
  const cur = inMonth(month);
  const prev = inMonth(prevMonth(month));
  const fonti = [...new Set(cur.map((x) => x.fonte))];
  const perFonte = fonti.map((f) => ({
    fonte: f,
    presenza: avg(cur.filter((x) => x.fonte === f).map((x) => x.presenza)),
    prima: avg(prev.filter((x) => x.fonte === f).map((x) => x.presenza)),
    volte: cur.filter((x) => x.fonte === f).length,
  }));
  const files = cur.map((x) => JSON.parse(readFileSync(join(dir, 'storico', x.file), 'utf8')));
  const tally = (pick) => {
    const m = new Map();
    for (const f of files) for (const it of pick(f)) { const k = normalize(it.k); const c = m.get(k) || { nome: it.k, n: 0 }; c.n += it.n; m.set(k, c); }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 6);
  };
  const altri = tally((f) => f.altri.map((a) => ({ k: a.nome, n: a.volte })));
  const fontiWeb = tally((f) => f.fonti.map((a) => ({ k: a.dominio, n: a.volte })));
  const last = files[files.length - 1];
  const regPath = join(dir, 'registro.md');
  const registro = existsSync(regPath) ? parseRegistro(readFileSync(regPath, 'utf8')).filter((r) => r.data.startsWith(month)) : [];
  return {
    month, cur, perFonte, altri, fontiWeb, registro, last,
    presenza: avg(cur.map((x) => x.presenza)),
    presenzaPrima: avg(prev.map((x) => x.presenza)),
    risposte: files.reduce((a, f) => a + f.risposte.length, 0),
  };
}

export function renderReport(scheda, d) {
  const delta = (a, b) => (a == null || b == null ? '' : a === b ? 'come il mese prima' : `${a > b ? '+' : ''}${a - b} punti sul mese prima`);
  const bars = d.cur.map((x) => `<div class="bar"><span style="height:${Math.max(2, x.presenza)}%"></span><b>${x.presenza}%</b><small>${esc(shortDate(x.data))}<br>${esc(LABEL[x.fonte] || x.fonte)}</small></div>`).join('');
  const qs = d.last ? d.last.risposte : [];
  const fuori = [...new Set(d.registro.flatMap((r) => r.fuori))];
  return `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><title>Report ${esc(monthName(d.month))}: ${esc(scheda.nome)}</title><meta name="robots" content="noindex">
<style>
@font-face{font-family:Archivo;src:url(../../../assets/fonts/archivo-latin.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%}
@page{size:A4;margin:14mm}
*{box-sizing:border-box}body{margin:0;font:10.5pt/1.45 Archivo,sans-serif;color:#0A0B0B;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.wrap{max-width:182mm;margin:0 auto}
header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #DCD5C8;padding-bottom:3mm}
.logo{font-weight:800;font-size:16pt}.logo span{color:#0046FD}.muted{color:#5B5D63}
h1{font-size:28pt;line-height:1;font-weight:800;font-stretch:78%;margin:7mm 0 2mm}
h2{font-size:13pt;font-weight:800;font-stretch:85%;text-transform:uppercase;margin:7mm 0 2.5mm}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;margin-top:5mm}
.kpi{background:#F4EFE6;border-radius:4mm;padding:4mm 5mm}.kpi b{display:block;font-size:24pt;font-weight:800;font-stretch:80%;color:#0046FD;line-height:1.1}
.kpi.dark{background:#0A0B0B;color:#F4EFE6}.kpi.dark b{color:#8FAEFF}
.chart{display:flex;gap:3mm;align-items:flex-end;height:42mm;border-bottom:1px solid #DCD5C8;padding-top:6mm}
.bar{flex:1;max-width:22mm;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;position:relative}
.bar span{display:block;width:70%;background:#0046FD;border-radius:2mm 2mm 0 0}.bar b{font-size:8.5pt;order:-1}
.bar small{position:absolute;top:100%;font-size:7.5pt;color:#5B5D63;text-align:center;margin-top:1mm;line-height:1.2}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:6mm}
table{width:100%;border-collapse:collapse;font-size:9.5pt}td,th{text-align:left;padding:1.6mm 2mm;border-bottom:1px solid #E6E0D5;vertical-align:top}th{font-size:7.5pt;text-transform:uppercase;color:#5B5D63;letter-spacing:.05em}
.n{text-align:right;white-space:nowrap}.yes{color:#0A7A45;font-weight:700}.no{color:#B3261E;font-weight:700}
ul{margin:0;padding-left:5mm}li{margin-bottom:1.5mm}
.note{font-size:8.5pt;color:#5B5D63;margin-top:6mm}
</style></head><body><div class="wrap">
<header><span class="logo">Tr<span>AI</span>ce</span><span class="muted">Report mensile GEO · ${esc(monthName(d.month))}</span></header>
<h1>${esc(scheda.nome)}</h1>
<p class="muted">Come ti hanno nominato le intelligenze artificiali a ${esc(monthName(d.month))}: ${d.cur.length} ${d.cur.length === 1 ? 'controllo' : 'controlli'}, ${d.risposte} risposte a domande che fanno i tuoi clienti.</p>
<div class="kpis">
  <div class="kpi dark"><span>Presenza media</span><b>${d.presenza ?? '-'}%</b><span>${esc(delta(d.presenza, d.presenzaPrima) || 'delle risposte ti nomina')}</span></div>
  ${d.perFonte.slice(0, 2).map((f) => `<div class="kpi"><span>${esc(LABEL[f.fonte] || f.fonte)}</span><b>${f.presenza}%</b><span>${esc(delta(f.presenza, f.prima) || `${f.volte} ${f.volte === 1 ? 'controllo' : 'controlli'}`)}</span></div>`).join('')}
</div>
<h2>Andamento</h2>
<div class="chart">${bars || '<p class="muted">Nessun controllo questo mese.</p>'}</div>
<div style="height:9mm"></div>
<div class="cols">
  <div><h2>Chi consigliano al posto tuo</h2><table><thead><tr><th>Nome</th><th class="n">Volte</th></tr></thead><tbody>${d.altri.map((a) => `<tr><td>${esc(a.nome)}</td><td class="n">${a.n}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Nessuno</td></tr>'}</tbody></table></div>
  <div><h2>Da dove prendono le risposte</h2><table><thead><tr><th>Sito</th><th class="n">Volte</th></tr></thead><tbody>${d.fontiWeb.map((a) => `<tr><td>${esc(a.nome)}</td><td class="n">${a.n}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Nessuna fonte indicata</td></tr>'}</tbody></table></div>
</div>
<h2>Le domande dell'ultimo controllo</h2>
<table><thead><tr><th>Domanda</th><th>Ti nomina?</th></tr></thead><tbody>${qs.map((r) => `<tr><td>${esc(r.domanda)}</td><td>${r.citato ? `<span class="yes">Sì</span>${r.posizione ? `, ${r.posizione}° nome` : ''}` : '<span class="no">No</span>'}</td></tr>`).join('')}</tbody></table>
<h2>Cosa abbiamo fatto</h2>
${d.registro.length ? `<ul>${d.registro.map((r) => `<li><strong>${esc(shortDate(r.data))}</strong>: ${esc(r.perche)}${r.campi ? ` <span class="muted">(${esc(r.campi.replace(/_/g, ' '))})</span>` : ''}</li>`).join('')}</ul>` : '<p class="muted">Questo mese nessuna modifica al sito: abbiamo misurato e lasciato lavorare quelle precedenti.</p>'}
${fuori.length ? `<h2>Prossimi passi</h2><ul>${fuori.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
<p class="note">Le risposte delle AI cambiano anche da un giorno all'altro: conta l'andamento nei mesi, non il singolo controllo. Nessuno può garantire la posizione in una risposta; noi la misuriamo e lavoriamo per migliorarla.</p>
</div></body></html>`;
}

async function main() {
  const [id, month = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' }).slice(0, 7)] = process.argv.slice(2);
  if (!id) { console.log('Uso: node monitor/report-mese.mjs <id-cliente> [AAAA-MM]'); return; }
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Mese nel formato AAAA-MM');
  const { dir, scheda } = loadClient(process.cwd(), id);
  const d = monthData(dir, month);
  mkdirSync(join(dir, 'report'), { recursive: true });
  const out = join(dir, 'report', `${month}.html`);
  writeFileSync(out, renderReport(scheda, d));
  console.log(`Report ${monthName(month)}: ${out} (presenza media ${d.presenza ?? '-'}%, ${d.cur.length} controlli)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
