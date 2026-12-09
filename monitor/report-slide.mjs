#!/usr/bin/env node
/* TrAIce: il report per il cliente con la grafica di TrAIce (CLAUDE.md, regole di Luca del 4/12/2026).
   Pagine 16:9 come slide, salvate in PDF. Solo dati veri: storico del cliente, registro e visite dal gestionale.
   Uso: NODE_USE_ENV_PROXY=1 node monitor/report-slide.mjs <id-cliente> [--data=AAAA-MM-GG] [--tipo=settimanale|mensile]
   Scrive clienti/<id>/report/<data>.html e <data>.pdf. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { loadClient, NOMI_AI } from './grok.mjs';
import { parseRegistro } from './report-mese.mjs';

const SUPABASE_URL = 'https://qpqiiqpkfgqnlagehfvc.supabase.co';
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const LOGHI = { chatgpt: 'openai.svg', grok: 'grok.svg', gemini: 'gemini-color.svg', claude: 'claude-color.svg', copilot: 'copilot-color.svg', perplexity: 'perplexity-color.svg', deepseek: 'deepseek-color.svg', mistral: 'mistral-color.svg' };
const NOMI = { ...NOMI_AI, mistral: 'Mistral', meta: 'Meta AI' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const giorno = (d) => { const [y, m, g] = d.split('-').map(Number); return `${g} ${MESI[m - 1]} ${y}`; };
const giornoBreve = (d) => { const [, m, g] = d.split('-').map(Number); return `${g} ${MESI[m - 1].slice(0, 3)}`; };
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const addDays = (d, n) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const dominio = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
const n = (x) => x.toLocaleString('it-IT');

/** Tutti i controlli dello storico: una riga per AI e per data, con le risposte. */
export function leggiStorico(dir) {
  const p = join(dir, 'storico', 'index.json');
  const index = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : [];
  return index.map((x) => ({ ...x, ...JSON.parse(readFileSync(join(dir, 'storico', x.file), 'utf8')) })).sort((a, b) => a.data.localeCompare(b.data));
}

/** Le visite dalle AI dal gestionale (tabella ai_visits). null se il gestionale non risponde: allora la pagina non c'è. */
async function leggiVisite(site) {
  const out = [];
  try {
    for (let off = 0; off < 200000; off += 1000) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/ai_visits?select=source,kind,visited_at&site=eq.${encodeURIComponent(site)}&order=id.asc&limit=1000&offset=${off}`, { headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY || 'proxy' } });
      if (!r.ok) throw new Error(`gestionale ${r.status}`);
      const rows = await r.json();
      out.push(...rows);
      if (rows.length < 1000) break;
    }
    return out;
  } catch (e) {
    console.error(`Visite non lette (${e.message}): la pagina delle visite resta fuori.`);
    return null;
  }
}

export function calcola({ scheda, controlli, registro, visite, data }) {
  const marchio = [scheda.nome, ...(scheda.alias || [])].map((x) => x.toLowerCase());
  const sitoCliente = dominio(scheda.sito);
  const fino = controlli.filter((c) => c.data <= data);
  const date = [...new Set(fino.map((c) => c.data))].sort();
  const ultima = date[date.length - 1];
  const tutte = fino.flatMap((c) => c.risposte.filter(Boolean).map((r) => ({ ...r, ai: c.fonte, data: c.data })));
  const citaSito = (r) => (r.fonti || []).some((f) => dominio(f) === sitoCliente || dominio(f).endsWith(`.${sitoCliente}`));
  // media mobile a 7 giorni: per ogni data di controllo, le risposte dei 7 giorni fino a quel giorno
  const finestra = (g) => tutte.filter((r) => r.data > addDays(g, -7) && r.data <= g);
  const serie = date.map((g) => { const w = finestra(g); return { data: g, valore: pct(w.filter((r) => r.citato).length, w.length), risposte: w.length }; });
  const oggi = serie[serie.length - 1];
  // la pillola solo se esiste davvero la settimana prima
  const prima = serie.filter((s) => s.data <= addDays(ultima, -7)).pop() || null;
  const ultimoGiro = fino.filter((c) => c.data === ultima);
  const domande = (scheda.domande || []).map((testo, i) => {
    const r = ultimoGiro.map((c) => ({ ai: c.fonte, ...(c.risposte[i] || {}) })).filter((x) => x.domanda);
    const citati = r.filter((x) => x.citato);
    // fonti degli ultimi 14 giorni per questa domanda
    const conta = new Map();
    for (const c of fino.filter((c) => c.data > addDays(ultima, -14))) for (const f of (c.risposte[i] || {}).fonti || []) { const d = dominio(f); conta.set(d, (conta.get(d) || 0) + 1); }
    const fonti = [...conta.entries()].map(([d, v]) => ({ dominio: d, volte: v, cliente: d === sitoCliente })).sort((a, b) => b.volte - a.volte || a.dominio.localeCompare(b.dominio));
    return {
      n: i + 1, testo, lingua: /[àèéìòù]|\b(dove|qual|mi|siti|esiste|come|il|per|con|vicino|di|del|della|nel|nei|una|un|uno|da|dal|dai|quale|quali|chi|che|zona|dei|delle|degli|gli|al|ai|alla|sul|sulla|migliore|migliori)\b/i.test(testo) ? 'Italiano' : 'Inglese',
      ai: r.length, citati: citati.map((x) => ({ ai: x.ai, posizione: x.posizione, su: (x.nomi || []).length })),
      visibilita: pct(citati.length, r.length), fonti, fontiTot: fonti.reduce((a, f) => a + f.volte, 0),
    };
  });
  // un intervento è ogni voce del registro, tranne le misure ("**Modificato:** niente")
  const fatti = registro.filter((r) => r.data <= data && !/^niente\b/i.test(r.campi.trim()));
  const suggeriti = [...new Set(registro.filter((r) => r.data <= data).flatMap((r) => r.fuori))];
  const vis = visite && visite.filter((v) => v.visited_at.slice(0, 10) <= data);
  const persone = vis && vis.filter((v) => v.kind === 'visita');
  const perAi = persone && Object.entries(persone.reduce((a, v) => ({ ...a, [v.source]: (a[v.source] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  return {
    data, date, ultima, inizio: date[0], serie, oggi, prima, marchio,
    ai: [...new Set(fino.map((c) => c.fonte))],
    risposte: tutte.length, citate: tutte.filter((r) => r.citato).length,
    risposte7: finestra(ultima).length, citate7: finestra(ultima).filter((r) => r.citato).length,
    conFonte: tutte.filter(citaSito).length,
    domande, fatti, suggeriti,
    visite: vis && { persone: persone.length, perAi, dal: vis.length ? vis[0].visited_at.slice(0, 10) : null },
  };
}

const ASSETS_CLIENTE = '../../../assets'; // da clienti/<id>/report/
export const logo = (cls = '') => `<span class="logo ${cls}">Tr<span>AI</span>ce</span>`;

/* Grafica nostra, presa dal sito (assets/css/style.css e assets/js/main.js): titoli in maiuscolo stretto,
   adesivi inclinati, la fascia blu con la scritta, la linea con i riccioli. Niente testata in alto:
   il nome del cliente e il periodo stanno nella riga in fondo, la spiegazione in alto a destra. */

// la variazione è un adesivo inclinato, solo se esiste davvero la settimana prima
function adesivo(oggi, prima, cosa) {
  if (!prima) return '';
  const d = oggi - prima.valore;
  const freccia = d > 0 ? '↑' : d < 0 ? '↓' : '→';
  return `<span class="adesivo ${d < 0 ? 'giu' : ''}">${freccia} ${d > 0 ? '+' : ''}${d} punti rispetto ${cosa}</span>`;
}

// le fonti: righe con una barra, i primi cinque siti e «Altre fonti»; il sito del cliente è blu
function barreFonti(fonti, tot) {
  const top = fonti.slice(0, 5);
  const altre = tot - top.reduce((a, f) => a + f.volte, 0);
  const righe = top.map((f) => ({ ...f }));
  if (altre > 0) righe.push({ dominio: 'Altre fonti', volte: altre, altre: true });
  const max = Math.max(...righe.map((r) => r.volte));
  return `<ul class="barre">${righe.map((r) => `<li class="${r.cliente ? 'cli' : r.altre ? 'alt' : ''}"><span class="dom">${esc(r.dominio)}</span><span class="traccia"><i style="width:${Math.max(3, (r.volte / max) * 100).toFixed(1)}%"></i></span><b>${pct(r.volte, tot)}%</b></li>`).join('')}</ul>`;
}

function grafico(serie) {
  const W = 1000; const H = 320; const max = Math.max(20, ...serie.map((s) => s.valore));
  const y = (v) => H - (v / max) * (H - 24);
  const x = (i) => (serie.length === 1 ? W / 2 : 60 + (i / (serie.length - 1)) * (W - 120));
  const righe = [0, 0.5, 1].map((f) => `<line x1="0" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#EADFCC" stroke-width="2"/><text x="${W}" y="${y(max * f) - 8}" text-anchor="end" class="ax">${Math.round(max * f)}%</text>`).join('');
  const pts = serie.map((s, i) => `${x(i)},${y(s.valore)}`);
  const area = serie.length > 1 ? `<path d="M${x(0)},${H} L${pts.join(' L')} L${x(serie.length - 1)},${H} Z" fill="url(#sf)"/><polyline points="${pts.join(' ')}" fill="none" stroke="#0046FD" stroke-width="5" stroke-linejoin="round"/>` : '';
  const punti = serie.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.valore)}" r="10" fill="#0046FD" stroke="#FAF6EE" stroke-width="4"/><text x="${x(i)}" y="${y(s.valore) - 22}" class="ax val" text-anchor="middle">${s.valore}%</text><text x="${x(i)}" y="${H + 34}" class="ax" text-anchor="middle">${esc(giornoBreve(s.data))}</text>`).join('');
  return `<svg viewBox="-10 -10 ${W + 20} ${H + 54}" width="100%" height="100%" preserveAspectRatio="none"><defs><linearGradient id="sf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0046FD" stop-opacity=".3"/><stop offset="1" stop-color="#0046FD" stop-opacity="0"/></linearGradient></defs>${righe}${area}${punti}</svg>`;
}

/* La linea del sito (classe Pen di assets/js/main.js): poche Bézier ampie e riccioli ovali.
   È un'unica striscia lunga quanto tutte le slide in fila: ogni slide ne mostra il suo pezzo,
   così in qualche punto la linea passa da una slide all'altra, dietro i riquadri e mai sopra un testo. */
class Pen {
  constructor(x, y) { this.x = x; this.y = y; this.d = `M${x.toFixed(1)},${y.toFixed(1)}`; }
  // Mai angoli: ogni curva parte nella stessa direzione in cui finiva la precedente
  // (la prima maniglia è allineata all'ultima maniglia di prima; resta la lunghezza scelta).
  curve(x1, y1, x2, y2, x, y) {
    if (this.c2) {
      const dx = this.x - this.c2[0]; const dy = this.y - this.c2[1]; const l = Math.hypot(dx, dy);
      const h = Math.max(Math.hypot(x1 - this.x, y1 - this.y), 1);
      if (l > 0.01) { x1 = this.x + (dx / l) * h; y1 = this.y + (dy / l) * h; }
    }
    this.d += ` C${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
    this.c2 = [x2, y2]; this.x = x; this.y = y; return this;
  }
  curl(deg, len, tall, side = 1) {
    const a = deg * Math.PI / 180; const t = [Math.cos(a), Math.sin(a)]; const nn = [-Math.sin(a) * side, Math.cos(a) * side]; const o = [this.x, this.y];
    const P = (u, v) => [o[0] + u * len * t[0] + v * tall * nn[0], o[1] + u * len * t[1] + v * tall * nn[1]];
    for (const [u1, v1, u2, v2, u3, v3] of [[0.55, 0, 0.82, -0.22, 0.74, -0.66], [0.68, -1.08, 0.26, -1.04, 0.3, -0.6], [0.34, -0.16, 0.72, 0.04, 1.25, 0]]) {
      const c1 = P(u1, v1); const c2 = P(u2, v2); const e = P(u3, v3); this.curve(c1[0], c1[1], c2[0], c2[1], e[0], e[1]);
    }
    return this;
  }
}
const W = 1280;
const FASCIA = 'FATTI TROVARE  /  FATTI SCEGLIERE  /  FATTI CITARE  /  ';

/** I tratti, in coordinate di tutta la striscia. tipi = il tipo di ogni slide, nell'ordine. */
function lineaTraSlide(tipi) {
  const tratti = [];
  const at = (i) => (x, y) => [i * W + x, y];
  // la fascia con la scritta: sale in fondo alla copertina ed entra nella slide dopo, dietro la terza riga
  if (tipi[0] === 'copertina' && tipi[1] === 'righe') {
    const a = at(0); const b = at(1);
    const p = new Pen(...a(-120, 700));
    p.curve(...a(260, 740), ...a(620, 720), ...a(900, 650)).curve(...a(1100, 605), ...a(1220, 590), ...b(80, 592))
      .curve(...b(200, 594), ...b(300, 596), ...b(420, 596));
    tratti.push({ d: p.d, fascia: true });
  }
  // dalle visite: sale dal fondo, ricciolo nello spazio libero, gira dietro il lucchetto
  // ed entra nell'andamento sotto il numero, poi dietro il grafico
  const v = tipi.indexOf('visite');
  if (v > 0 && tipi[v + 1] === 'andamento') {
    const a = at(v); const b = at(v + 1);
    const p = new Pen(...a(650, 790));
    p.curve(...a(660, 720), ...a(610, 620), ...a(640, 530)).curl(-82, 190, 120, -1)
      .curve(...a(700, 190), ...a(800, 165), ...a(900, 250))
      .curve(...a(1000, 380), ...a(1150, 600), ...a(1250, 612))
      .curve(...b(60, 622), ...b(200, 628), ...b(420, 620));
    tratti.push({ d: p.d });
  }
  // dall'ultima domanda alla chiusura: esce da dietro il riquadro della posizione e gira sotto il logo
  const f = tipi.lastIndexOf('chiusura');
  if (f > 0 && ['domanda', 'passi'].includes(tipi[f - 1])) {
    const a = at(f - 1); const b = at(f);
    const p = new Pen(...a(1060, 380));
    p.curve(...a(1180, 380), ...a(1240, 420), ...b(40, 470))
      .curve(...b(200, 520), ...b(330, 560), ...b(430, 540)).curl(-10, 250, 160, 1)
      .curve(...b(900, 470), ...b(1100, 610), ...b(1360, 570));
    tratti.push({ d: p.d });
  }
  return tratti;
}
export const conLinea = (pagine) => {
  const tratti = lineaTraSlide(pagine.map((p) => p.tipo));
  return pagine.map((p, i) => {
    const qui = tratti.filter((t) => [...t.d.matchAll(/(-?[\d.]+),/g)].map((m) => +m[1]).some((x) => x > i * W - 200 && x < (i + 1) * W + 200));
    const svg = qui.length ? `<svg class="ribbon" viewBox="${i * W} 0 ${W} 720" preserveAspectRatio="none" aria-hidden="true">${qui.map((t, k) => (t.fascia
      ? `<path id="fascia-${i}-${k}" class="fascia" d="${t.d}"/><text class="fascia-testo" dy="0.35em"><textPath href="#fascia-${i}-${k}">${FASCIA.repeat(4)}</textPath></text>`
      : `<path d="${t.d}"/>`)).join('')}</svg>` : '';
    return p.html.replace('<!--linea-->', svg);
  });
};

/** Gli stili delle slide di TrAIce: li usa anche monitor/istruzioni-tag.mjs. */
export const stile = (ASSETS) => `@font-face{font-family:Archivo;src:url(${ASSETS}/fonts/archivo-latin.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%}
@font-face{font-family:Archivo;src:url(${ASSETS}/fonts/archivo-latin-ext.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%;unicode-range:U+0100-024F,U+1E00-1EFF}
@page{size:1280px 720px;margin:0}
*{box-sizing:border-box}
html,body{margin:0;background:#FAF6EE;font-family:Archivo,sans-serif;color:#0A0B0B;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pag{width:1280px;height:720px;padding:44px 56px 0;position:relative;overflow:hidden;page-break-after:always;break-after:page;background:#FAF6EE}
.pag:last-child{page-break-after:auto;break-after:auto}
.pag>*{position:relative;z-index:1}
.pag>.ribbon{position:absolute;inset:0;width:1280px;height:720px;z-index:0;overflow:hidden}
.ribbon path{fill:none;stroke:#0046FD;stroke-width:28;stroke-linecap:round;stroke-linejoin:round}
.ribbon path.fascia{stroke-width:96;stroke-linecap:butt}
.fascia-testo{fill:#FAF6EE;font:850 50px Archivo,sans-serif;font-stretch:70%;letter-spacing:.01em}
.logo{font-weight:800;font-size:30px;letter-spacing:-.02em}.logo span{color:#0046FD}
.logo.piccolo{font-size:20px}
.logo.chiaro{color:#FAF6EE}
/* testa: titolo a sinistra, spiegazione a destra */
.testa{display:flex;justify-content:space-between;align-items:flex-start;gap:40px;height:120px}
h2{font-size:84px;white-space:nowrap;line-height:.86;font-weight:850;font-stretch:62%;text-transform:uppercase;margin:0;letter-spacing:-.005em}
.misura{width:360px;flex:none;font-size:13.5px;line-height:1.45;color:#5E5B54;border-left:3px solid #0046FD;padding:2px 0 2px 14px}
.misura b{display:block;color:#0046FD;font-size:12px;text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px}
/* riga in fondo */
.piede{position:absolute;left:56px;right:56px;bottom:22px;display:flex;align-items:baseline;gap:20px;font-size:14px;color:#5E5B54}
.piede .cli{display:flex;gap:14px}.piede .cli b{color:#0A0B0B}
.piede .num{margin-left:auto;font-weight:700;color:#0A0B0B;font-variant-numeric:tabular-nums}
.m-cosa{font-size:15px;color:#5E5B54;margin:0;line-height:1.4}
.m-riga{font-size:16px;color:#2B2A27;margin:8px 0 0;line-height:1.45}
.enorme{font-size:210px;line-height:.82;font-weight:850;font-stretch:62%;letter-spacing:-.01em;margin:14px 0 6px}
.grande{font-size:120px;line-height:.85;font-weight:850;font-stretch:62%;margin:10px 0 4px}
.blu{color:#0046FD}.tenue{color:#C9C0AE}.fuori{font-size:54px;text-transform:uppercase;display:block;padding:22px 0 12px}
.adesivo{display:inline-block;background:#0046FD;color:#FAF6EE;font-weight:700;font-size:16px;padding:.5em 1.1em;border-radius:999px;transform:rotate(-4deg);margin-top:18px;white-space:nowrap}
.adesivo.giu{background:#0A0B0B}
.adesivo.chiaro{background:#C9D7FF;color:#00238A}
/* cosa abbiamo fatto: righe */
.righe{display:flex;flex-direction:column;gap:12px;margin-top:22px}
.riga-box{display:grid;grid-template-columns:170px 330px 1fr;gap:28px;align-items:center;background:#fff;border-radius:18px;height:150px;padding:0 30px}
.r-num{font-size:110px;line-height:.85;font-weight:850;font-stretch:62%;color:#0046FD}
.r-txt h3{margin:0 0 6px;font-size:23px;font-weight:800}.r-txt p{margin:0;font-size:14.5px;color:#5E5B54;line-height:1.4}
.r-det{font-size:14px;color:#2B2A27}
.righe.interv .riga-box{grid-template-columns:70px 1fr 1fr;height:146px;gap:30px}.righe.interv .r-num{font-size:96px}.righe.interv .r-txt h3{font-size:21px}.righe.interv .r-det{font-size:15px;line-height:1.4}
.visto{display:block;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#0046FD;margin-bottom:4px}.r-det .visto{color:#0A0B0B}
.loghi{display:flex;flex-wrap:wrap;gap:10px 22px;font-size:15px}.loghi span{display:flex;align-items:center;gap:8px}.loghi img{width:24px;height:24px}
.date{list-style:none;margin:0;padding:0}.date li{padding:4px 0;font-size:16px}.date b{display:inline-block;width:64px;color:#0046FD}
.passi{margin:0;padding:0;list-style:none;columns:2;column-gap:28px;font-size:13px;line-height:1.35}.passi li{break-inside:avoid;margin-bottom:6px;padding-left:14px;position:relative}
.passi li::before{content:'';position:absolute;left:0;top:.5em;width:6px;height:6px;border-radius:50%;background:#0046FD}
/* visibilità: metà blu */
.pag.con-blu .testa h2{color:#FAF6EE;width:520px;white-space:normal}
.pag.con-blu::before{content:'';position:absolute;left:0;top:0;bottom:0;width:620px;background:radial-gradient(120% 120% at 0% 0%,#3D6BFF 0%,#0046FD 45%,#00238A 100%)}
.pag.con-blu .piede .logo,.pag.con-blu .piede .cli b{color:#FAF6EE}.pag.con-blu .piede .cli{color:#C9D7FF}
.pag.con-blu .piede .logo span{color:#C9D7FF}
.meta{display:grid;grid-template-columns:508px 1fr;gap:112px;margin-top:70px}
.m-blu{color:#FAF6EE}.m-blu .m-cosa{color:#C9D7FF;font-size:18px}.m-blu .m-riga{color:#FAF6EE}
.m-blu .adesivo{background:#FAF6EE;color:#0046FD}
.m-crema{padding-top:40px}.m-crema .m-cosa{font-size:18px}
/* visite */
.visite{display:grid;grid-template-columns:480px 1fr 360px;margin-top:24px}
.v-num{grid-column:1}.chiuso{grid-column:3;height:430px;border:2px dashed #C9C0AE;border-radius:18px;background:#FAF6EE;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#5E5B54}
.chiuso h3{color:#0A0B0B;font-size:21px;margin:16px 0 4px}.chiuso p{margin:0;font-size:15px}
/* barre */
.barre{list-style:none;margin:18px 0 0;padding:0}
.barre li{display:grid;grid-template-columns:210px 1fr 56px;gap:14px;align-items:center;padding:7px 0;font-size:15px;border-bottom:1px solid #EADFCC}
.barre li:last-child{border-bottom:0}
.barre .traccia,.classifica .traccia{height:12px;background:#F1EADF;border-radius:99px;overflow:hidden}
.barre .traccia i,.classifica .traccia i{display:block;height:100%;background:#5E5B54;border-radius:99px}
.barre li.cli .dom{color:#0046FD;font-weight:800}.barre li.cli .traccia i{background:#0046FD}
.barre li.alt .dom{color:#5E5B54}.barre li.alt .traccia i{background:#C9C0AE}
.barre b{text-align:right;font-variant-numeric:tabular-nums}
.barre.corte li{grid-template-columns:110px 1fr 48px}
.barre.corte .traccia i{background:#0046FD}
/* andamento */
.andamento{display:grid;grid-template-columns:270px 1fr;gap:40px;margin-top:24px}
.a-graf{background:#fff;border-radius:18px;padding:26px 30px 18px;height:450px;display:flex;flex-direction:column}
.a-graf svg{flex:1}.nota{margin:8px 0 0;font-size:14px;color:#5E5B54}
.ax{font:700 22px Archivo,sans-serif;fill:#5E5B54}.ax.val{fill:#0046FD;font-weight:850;font-size:26px}
/* classifica */
.classifica{list-style:none;margin:16px 0 0;padding:0}
.classifica li{display:grid;grid-template-columns:44px 1fr 74px 150px 48px 128px;gap:16px;align-items:center;padding:9px 0;border-bottom:1px solid #EADFCC;font-size:15.5px}
.classifica li:last-child{border-bottom:0}
.classifica .pos{font-weight:850;font-stretch:62%;font-size:24px;color:#C9C0AE}
.classifica li.si .pos{color:#0046FD}.classifica .traccia i{background:#0046FD}
.classifica .lingua{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:#5E5B54}
.classifica b{text-align:right}.classifica li.si b{color:#0046FD}
.classifica .conc{text-align:right;color:#5E5B54;font-size:14px}.classifica li.si .conc{color:#0A0B0B;font-weight:700}
/* pagina della domanda */
.pag.domanda{display:grid;grid-template-columns:1fr 340px;gap:44px;padding-bottom:64px}
.d-sx{display:flex;flex-direction:column;min-height:0}
.d-sx .adesivo{margin:0 0 18px;align-self:flex-start;transform:rotate(-3deg)}
.d-titolo{white-space:normal;font-size:62px;line-height:.9;margin:0 0 22px;text-wrap:balance}
.fonti{background:#fff;border-radius:18px;padding:22px 28px;flex:1;min-height:0}
.fonti h3{margin:0 0 4px;font-size:21px}
.fonti .barre{margin-top:10px}
.d-dx{display:flex;flex-direction:column;gap:14px}
.stat{background:#fff;border-radius:18px;padding:20px 24px}
.stat .grande{font-size:100px}
.d-dx .misura{width:auto;margin-top:auto}
/* copertina */
.copertina{padding:48px 64px}
.cop-alto{display:flex;justify-content:space-between;align-items:center}
.cop-alto .adesivo{margin:0}
.cop-centro{margin-top:70px}
.sopra{font-size:22px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#0046FD;margin:0 0 10px}
.copertina h1.lungo{font-size:180px}
.copertina h1{font-size:250px;line-height:.82;font-weight:850;font-stretch:62%;text-transform:uppercase;margin:0;letter-spacing:-.01em}
.sotto{font-size:24px;margin:22px 0 0;display:flex;gap:28px;color:#2B2A27}.sotto span{color:#5E5B54}
/* chiusura */
.chiusura{background:#0A0B0B;display:flex;align-items:center;justify-content:center}
.fine .contatto{color:#FAF6EE;font-size:20px;margin-top:34px;letter-spacing:0;display:flex;gap:28px;justify-content:center}.fine .contatto span{color:#C9D7FF}
.rivali{margin-top:18px;background:#fff;border-radius:18px;padding:22px 30px;width:900px}.rivali .barre li{grid-template-columns:300px 1fr 64px;padding:8px 0;font-size:17px}
.tenue-t{color:#5E5B54}
.fine{text-align:center;margin-top:-330px}.fine .logo{font-size:150px}.fine p{color:#C9D7FF;font-size:22px;margin:12px 0 0;letter-spacing:.04em}
@media screen{body{display:flex;flex-direction:column;align-items:center;gap:24px;padding:24px 0;background:#EADFCC}}
`;

/* tipo: 'settimanale', 'mensile' o 'analisi gratuita' (Luca, 4/12/2026: anche le analisi gratuite si fanno con
   questo modello, mai più con la vecchia pagina). Per l'analisi: d.rivali (chi consigliano le AI);
   mai scritto quali AI mancano (Luca, 4/12/2026);
   niente andamento né visite, che con un solo controllo non esistono. */
export function render(scheda, d, tipo, { assets = ASSETS_CLIENTE } = {}) {
  const ASSETS = assets;
  const analisi = tipo === 'analisi gratuita';
  const periodo = d.inizio === d.data ? giorno(d.data) : `Dal ${giornoBreve(d.inizio)} al ${giorno(d.data)}`;
  const nomiAi = d.ai.map((a) => NOMI[a] || a);
  const elencoAi = nomiAi.length > 1 ? `${nomiAi.slice(0, -1).join(', ')} e ${nomiAi[nomiAi.length - 1]}` : nomiAi[0];
  const sito = esc(dominio(scheda.sito));
  const pagine = [];
  // ogni pagina: titolo grande in alto a sinistra, «Come lo misuriamo» in alto a destra, la riga in fondo
  const pagina = (tipoP, titolo, corpo, misura, cls = '') => pagine.push({ tipo: tipoP, html: (num, tot) => `<section class="pag ${cls}"><!--linea-->
    <div class="testa"><h2>${titolo}</h2>${misura ? `<aside class="misura"><b>Come lo misuriamo</b>${misura}</aside>` : ''}</div>
    ${corpo}
    <footer class="piede">${logo('piccolo')}<span class="cli"><b>${esc(scheda.nome)}</b><span>${esc(periodo)}</span></span><span class="num">${String(num).padStart(2, '0')} / ${String(tot).padStart(2, '0')}</span></footer></section>` });
  const lucchetto = '<svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="#5E5B54" stroke-width="1.6"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';

  // 1. copertina: crema, il nome enorme, la fascia blu con la scritta
  pagine.push({ tipo: 'copertina', html: () => `<section class="pag copertina"><!--linea-->
    <div class="cop-alto">${logo()}<span class="adesivo fisso">${analisi ? 'Analisi gratuita' : `Report ${esc(tipo)}`}</span></div>
    <div class="cop-centro"><p class="sopra">Come ti vedono le AI</p><h1${scheda.nome.length > 10 ? ' class="lungo"' : ''}>${esc(scheda.nome)}</h1><p class="sotto">${sito}<span>Dati al ${esc(giorno(d.data))}</span>${d.pratica ? `<span>Pratica n. ${esc(d.pratica)}</span>` : ''}</p></div>
  </section>` });

  // 2. cosa abbiamo fatto: tre righe una sotto l'altra, il numero a sinistra
  const loghi = `<div class="loghi">${d.ai.map((a) => `<span><img src="${ASSETS}/img/ai/${LOGHI[a]}" alt="">${esc(NOMI[a] || a)}</span>`).join('')}</div>`;
  const passi = d.suggeriti.map((x) => `<li>${esc(x.replace(/https?:\/\//g, '').replace(/\s*\([^)]*\)\s*$/, ''))}</li>`).join('');
  const riga = (numero, titolo, cosa, dettagli) => `<div class="riga-box"><div class="r-num">${numero}</div><div class="r-txt"><h3>${titolo}</h3><p>${cosa}</p></div><div class="r-det">${dettagli}</div></div>`;
  if (analisi) {
    const top = d.rivali.slice(0, 3).map((r) => esc(r.nome));
    pagina('righe', 'Cosa abbiamo fatto', `<div class="righe">
    ${riga(n(d.domande.length), 'Domande', 'Quelle che fanno i tuoi clienti, con le stesse parole, a ogni AI.', `<ul class="date">${d.domande.slice(0, 3).map((q) => `<li>${esc(q.testo)}</li>`).join('')}${d.domande.length > 3 ? `<li class="tenue-t">e altre ${d.domande.length - 3}</li>` : ''}</ul>`)}
    ${riga(n(d.risposte), 'Risposte analizzate', `Le risposte di ${d.ai.length} AI, il ${esc(giorno(d.ultima))}.`, loghi)}
    ${riga(n(d.rivali.length), 'Nomi consigliati al posto tuo', 'Le attività che le AI nominano più spesso nelle stesse risposte.', top.length ? `<ul class="date">${top.map((x) => `<li>${x}</li>`).join('')}</ul>` : 'Nessuno')}
  </div>`, `Abbiamo fatto le stesse domande, con le stesse parole, a ${esc(elencoAi)}, ognuna in una chat nuova, come le farebbe un cliente.`);
  } else pagina('righe', 'Cosa abbiamo fatto', `<div class="righe">
    ${riga(n(d.risposte), 'Risposte analizzate', `Le risposte delle AI alle ${d.domande.length} domande che fanno i tuoi clienti, dall'inizio. ${d.date.length === 1 ? 'Un controllo' : `${d.date.length} controlli`} su ${d.ai.length} AI.`, loghi)}
    ${riga(n(d.fatti.length), 'Interventi fatti', 'Le modifiche al sito e alla sua installazione, dal registro del cliente.', `<ul class="date">${d.fatti.map((r) => `<li><b>${esc(giornoBreve(r.data))}</b>${esc((r.titolo || 'intervento').replace(/^./, (c) => c.toUpperCase()))}</li>`).join('') || '<li>Ancora nessuno</li>'}</ul>`)}
    ${riga(n(d.suggeriti.length), 'Interventi suggeriti', 'Fuori dal sito, dove le AI prendono le informazioni.', d.suggeriti.length ? `<ul class="passi">${passi}</ul>` : 'Per ora nessuno')}
  </div>`, `Facciamo le stesse domande, con le stesse parole, a ${esc(elencoAi)}. Ogni intervento è scritto nel registro del cliente con data e motivo.`);

  // 3. visibilità: metà blu col numero principale, metà crema con le fonti
  pagina('meta', 'Visibilità sulle AI', `<div class="meta">
    <div class="m-blu"><p class="m-cosa">Risposte che nominano ${esc(scheda.nome)}</p><div class="enorme">${d.oggi.valore}%</div><p class="m-riga">${analisi ? `${d.citate7} risposte su ${d.risposte7}, controllo del ${esc(giorno(d.ultima))}` : `media degli ultimi 7 giorni: ${d.citate7} risposte su ${d.risposte7}${d.date.length === 1 ? `, controllo del ${esc(giornoBreve(d.ultima))}` : ''}`}</p>${analisi ? (d.precedente ? `<a class="prec" href="${esc(d.precedente.file)}">${adesivo(d.oggi.valore, d.precedente, `all'analisi del ${esc(giornoBreve(d.precedente.data))}`)}</a>` : '') : adesivo(d.oggi.valore, d.prima, 'alla settimana prima')}</div>
    <div class="m-crema"><p class="m-cosa">Risposte che usano ${sito} come fonte</p><div class="grande">${pct(d.conFonte, d.risposte)}%</div><p class="m-riga">dall'inizio: ${d.conFonte} risposte su ${d.risposte}</p></div>
  </div>`, `Una risposta ti nomina se il nome compare nel testo; usa il tuo sito come fonte se tra i link indicati dall'AI c'è ${sito}.${analisi ? ' Una fotografia di oggi: le AI cambiano risposta da un giorno all\'altro.' : d.date.length === 1 ? ` Il ${esc(giorno(d.ultima))} è il punto di partenza: le modifiche sono arrivate dopo.` : ''}`, 'con-blu');

  // 3b. analisi: chi consigliano le AI, il nome del cliente sempre in blu
  if (analisi) {
    const righe = [{ nome: scheda.nome, quota: d.oggi.valore, cli: true }, ...d.rivali.slice(0, 8)];
    const max = Math.max(1, ...righe.map((r) => r.quota));
    pagina('rivali', 'Chi consigliano le AI', `<div class="rivali"><p class="m-cosa">Quota di risposte che nominano ciascuno, su ${n(d.risposte)} risposte</p>
      <ul class="barre">${righe.map((r) => `<li class="${r.cli ? 'cli' : ''}"><span class="dom">${esc(r.nome)}</span><span class="traccia"><i style="width:${Math.max(2, (r.quota / max) * 100).toFixed(1)}%"></i></span><b>${r.quota}%</b></li>`).join('')}</ul></div>`,
    `Contiamo in quante risposte compare ogni nome. ${esc(scheda.nome)} è sempre in blu, gli altri in grigio.`);
  }

  // 4. visite dalle AI: il numero a sinistra, le AI in barre, il lucchetto a destra
  if (d.visite) {
    const max = Math.max(1, ...d.visite.perAi.map(([, v]) => v));
    pagina('visite', 'Visite dalle AI', `<div class="visite">
      <div class="v-num"><p class="m-cosa">Persone arrivate sul sito da una risposta delle AI, dal ${esc(giornoBreve(d.visite.dal))}</p><div class="enorme blu">${n(d.visite.persone)}</div>
        <ul class="barre corte">${d.visite.perAi.map(([a, v]) => `<li><span class="dom">${esc(NOMI[a] || a)}</span><span class="traccia"><i style="width:${Math.max(2, (v / max) * 100).toFixed(1)}%"></i></span><b>${n(v)}</b></li>`).join('')}</ul></div>
      <div class="chiuso">${lucchetto}<h3>Contatti da queste visite</h3><p>Non lo misuriamo ancora</p></div>
    </div>`, 'Le conta il nostro tag sul sito, dal link di provenienza: ChatGPT, Gemini, Perplexity, Copilot, Claude e gli altri assistenti. Nessun dato personale: solo assistente, pagina e ora.');
  }

  // 5. andamento: il numero di oggi a sinistra, il grafico in un riquadro a destra (non nell'analisi: un solo controllo)
  if (!analisi) pagina('andamento', 'Andamento', `<div class="andamento">
    <div class="a-sx"><p class="m-cosa">Visibilità oggi</p><div class="enorme blu">${d.oggi.valore}%</div><p class="m-riga">media mobile a 7 giorni, dal ${esc(giorno(d.inizio))}</p>${adesivo(d.oggi.valore, d.prima, 'alla settimana prima')}</div>
    <div class="a-graf">${grafico(d.serie)}${d.serie.length === 1 ? '<p class="nota">Il primo punto: la linea si allunga a ogni controllo.</p>' : ''}</div>
  </div>`, 'Ogni punto è la media delle risposte dei 7 giorni prima. Le AI cambiano risposta anche da un giorno all\'altro: conta la linea, non il singolo controllo.');

  // 6. le domande migliori: una classifica numerata con la barra della visibilità
  const ordinate = [...d.domande].sort((a, b) => b.visibilita - a.visibilita || a.n - b.n);
  pagina('classifica', 'Le domande migliori', `<ol class="classifica">${ordinate.map((q, i) => `<li class="${q.visibilita ? 'si' : ''}"><span class="pos">${String(i + 1).padStart(2, '0')}</span><span class="dom">${esc(q.testo)}</span><span class="lingua">${q.lingua}</span><span class="traccia"><i style="width:${Math.max(q.visibilita, 1)}%"></i></span><b>${q.visibilita}%</b><span class="conc">${q.citati.length ? posizione(q) : 'non nominato'}</span></li>`).join('')}</ol>`, `Visibilità: quante AI nominano ${esc(scheda.nome)} rispondendo, nel controllo del ${esc(giornoBreve(d.ultima))}. Posizione: il posto migliore fra i nomi della risposta.`);

  // 7. una pagina per domanda: la domanda è il titolo, le fonti in barre, i due numeri a destra
  for (const q of d.domande) {
    const su = q.citati.map((c) => `${c.posizione}° su ${c.su} con ${esc(NOMI[c.ai] || c.ai)}`).join(', ');
    pagine.push({ tipo: 'domanda', html: (num, tot) => `<section class="pag domanda"><!--linea-->
      <div class="d-sx"><span class="adesivo fisso chiaro">Domanda ${q.n} di ${d.domande.length}</span><h2 class="d-titolo">${esc(q.testo)}</h2>
        <div class="fonti"><h3>Da dove prendono le informazioni le AI</h3><p class="m-cosa">Siti indicati come fonte, ultimi 14 giorni. ${sito} è sempre in blu.</p>${q.fontiTot ? barreFonti(q.fonti, q.fontiTot) : '<p class="m-riga">Nessuna fonte indicata dalle AI per questa domanda.</p>'}</div></div>
      <div class="d-dx"><div class="stat"><p class="m-cosa">Visibilità</p><div class="grande ${q.visibilita ? 'blu' : ''}">${q.visibilita}%</div><p class="m-riga">${q.citati.length} AI su ${q.ai} nominano ${esc(scheda.nome)}</p></div>
        <div class="stat"><p class="m-cosa">Posizione</p><div class="grande">${q.citati.length ? `${Math.min(...q.citati.map((c) => c.posizione))}°` : '<span class="tenue fuori">Non nominato</span>'}</div><p class="m-riga">${q.citati.length ? su : `in nessuna delle ${q.ai} risposte`}</p></div>
        <aside class="misura"><b>Come lo misuriamo</b>Le AI ricevono la domanda con queste parole esatte; le fonti sono i link che indicano nella risposta.</aside></div>
      <footer class="piede">${logo('piccolo')}<span class="cli"><b>${esc(scheda.nome)}</b><span>${esc(periodo)}</span></span><span class="num">${String(num).padStart(2, '0')} / ${String(tot).padStart(2, '0')}</span></footer></section>` });
  }

  // 8b. analisi: cosa si può fare, come le righe della seconda pagina
  // con le modifiche concrete trovate sul sito (--interventi=file.json): tre per pagina, cosa abbiamo visto e cosa cambiamo
  const interventi = analisi && Array.isArray(d.interventi) ? d.interventi : [];
  for (const [dove, titolo, misura] of [
    ['sito', 'Le modifiche al sito', 'Le abbiamo trovate confrontando il sito con le risposte delle AI. Le facciamo noi da remoto con un tag: grafica e contenuti restano come sono.'],
    ['fuori', 'Fuori dal sito', `Partiamo dai siti che le AI hanno indicato come fonte in queste ${d.risposte} risposte. Ogni settimana misuriamo cosa cambia.`],
  ]) {
    const lista = interventi.filter((x) => (x.dove || 'sito') === dove);
    for (let i = 0; i < lista.length; i += 3) {
      pagina('passi', titolo, `<div class="righe interv">${lista.slice(i, i + 3).map((x, k) => riga(String(interventi.indexOf(x) + 1), esc(x.titolo),
        `<span class="visto">Cosa abbiamo visto</span>${esc(x.visto)}`, `<span class="visto">Cosa facciamo</span>${esc(x.facciamo)}`)).join('')}</div>`, misura);
    }
  }
  if (analisi && !interventi.length) {
    pagina('passi', 'Cosa si può fare', `<div class="righe">
    ${riga('1', 'Dare alle AI le informazioni giuste', `Dati strutturati, domande frequenti e una scheda per le AI sul sito di ${esc(scheda.nome)}.`, 'Perché capiscano chi sei, dove sei e per cosa sceglierti.')}
    ${riga('2', 'Essere dove le AI si informano', 'Guide, portali e testate che le AI usano come fonte.', d.fontiTop.length ? `Qui: ${esc(d.fontiTop.join(', '))}.` : 'Le fonti del tuo settore.')}
    ${riga('3', 'Misurare ogni settimana', 'Le stesse domande a tutte le AI, con un report ogni settimana.', 'Per vedere quanto cresci rispetto ai concorrenti.')}
  </div>`, 'Sono i passi del nostro lavoro: nel mese di prova li facciamo e misuriamo ogni settimana cosa cambia. Per cominciare: info@traice.it');
  }

  // 9. chiusura: nero, il logo grande e la linea blu
  pagine.push({ tipo: 'chiusura', html: () => `<section class="pag chiusura"><!--linea--><div class="fine">${logo('chiaro')}<p>Fatti trovare. Fatti scegliere. Fatti citare.</p></div></section>` });

  const tot = pagine.length;
  const html = pagine.map((p, i) => ({ tipo: p.tipo, html: p.html(i + 1, tot) }));

  return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>${analisi ? 'Analisi gratuita' : `Report ${esc(tipo)}`}: ${esc(scheda.nome)}, ${esc(giorno(d.data))}</title><meta name="robots" content="noindex">
<style>
${stile(ASSETS)}</style></head><body>
${conLinea(html).join('\n')}
${analisi ? `<script src="${ASSETS}/js/visite.js" defer></script>\n` : ''}</body></html>`;
}

const posizione = (q) => (q.citati.length ? `${Math.min(...q.citati.map((c) => c.posizione))}° su ${Math.max(...q.citati.map((c) => c.su))} nomi` : 'Non nominato');

async function main() {
  const args = process.argv.slice(2);
  const id = args.find((a) => !a.startsWith('--'));
  const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
  if (!id) { console.log('Uso: NODE_USE_ENV_PROXY=1 node monitor/report-slide.mjs <id-cliente> [--data=AAAA-MM-GG] [--tipo=settimanale|mensile] [--senza-visite]'); return; }
  const data = opt.data || new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  const tipo = opt.tipo || 'settimanale';
  const { dir, scheda } = loadClient(process.cwd(), id);
  const controlli = leggiStorico(dir);
  if (!controlli.length) throw new Error('Nessun controllo nello storico: niente report');
  const registro = existsSync(join(dir, 'registro.md')) ? parseRegistro(readFileSync(join(dir, 'registro.md'), 'utf8')) : [];
  const visite = 'senza-visite' in opt ? null : await leggiVisite(id);
  const d = calcola({ scheda, controlli, registro, visite, data });
  mkdirSync(join(dir, 'report'), { recursive: true });
  const html = join(dir, 'report', `${data}.html`);
  const pdf = join(dir, 'report', `${data}.pdf`);
  writeFileSync(html, render(scheda, d, tipo));
  const { chromium } = createRequire(import.meta.url)('playwright'); // quello già installato nella macchina
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(pathToFileURL(resolve(html)).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: pdf, width: '1280px', height: '720px', printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log(`Report ${tipo} di ${scheda.nome}: ${pdf} (visibilità ${d.oggi.valore}%, ${d.risposte} risposte, ${d.visite ? `${d.visite.persone} visite dalle AI` : 'visite non lette'})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
