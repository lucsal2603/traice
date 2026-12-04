#!/usr/bin/env node
/* TrAIce: il report per il cliente con la grafica fissa (CLAUDE.md, regola di Luca del 4/12/2026).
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
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
  const tutte = fino.flatMap((c) => c.risposte.map((r) => ({ ...r, ai: c.fonte, data: c.data })));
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
      n: i + 1, testo, lingua: /[àèéìòù]|\b(dove|qual|mi|siti|esiste|come|il|per)\b/i.test(testo) ? 'Italiano' : 'Inglese',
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

const ASSETS = '../../../assets';
const logo = (chiaro) => `<span class="logo${chiaro ? ' chiaro' : ''}">Tr<span>AI</span>ce</span>`;

function pillola(oggi, prima, cosa) {
  if (!prima) return '';
  const d = oggi - prima.valore;
  const freccia = d > 0 ? '↑' : d < 0 ? '↓' : '→';
  return `<span class="pill ${d > 0 ? 'su' : d < 0 ? 'giu' : ''}">${freccia} ${d > 0 ? '+' : ''}${d} punti rispetto ${cosa}</span>`;
}

function ciambella(fonti, tot) {
  const top = fonti.slice(0, 5);
  const altre = tot - top.reduce((a, f) => a + f.volte, 0);
  const grigi = ['#0A0B0B', '#5E5B54', '#8F8A80', '#C2B8A6', '#EADFCC']; // toni del sito senza blu: il blu è solo del cliente
  let g = 0;
  const fette = top.map((f) => ({ ...f, colore: f.cliente ? '#0046FD' : grigi[g++] }));
  if (altre > 0) fette.push({ dominio: 'Altre fonti', volte: altre, colore: '#F1EADF' });
  const R = 70; const C = 2 * Math.PI * R; let off = 0;
  const archi = fette.map((f) => { const l = (f.volte / tot) * C; const s = `<circle r="${R}" cx="100" cy="100" fill="none" stroke="${f.colore}" stroke-width="34" stroke-dasharray="${l.toFixed(2)} ${(C - l).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`; off += l; return s; }).join('');
  const legenda = fette.map((f) => `<li><i style="background:${f.colore}"></i><span class="${f.cliente ? 'cli' : ''}">${esc(f.dominio)}</span><b>${pct(f.volte, tot)}%</b></li>`).join('');
  return `<div class="donut"><svg viewBox="0 0 200 200" width="200" height="200"><g transform="rotate(-90 100 100)">${archi}</g></svg><ul>${legenda}</ul></div>`;
}

function grafico(serie) {
  const W = 1000; const H = 300; const max = Math.max(20, ...serie.map((s) => s.valore));
  const y = (v) => H - (v / max) * (H - 20);
  const x = (i) => (serie.length === 1 ? W / 2 : 40 + (i / (serie.length - 1)) * (W - 80));
  const righe = [0, 0.5, 1].map((f) => `<line x1="0" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#EADFCC"/><text x="0" y="${y(max * f) - 6}" class="ax">${Math.round(max * f)}%</text>`).join('');
  const pts = serie.map((s, i) => `${x(i)},${y(s.valore)}`);
  const area = serie.length > 1 ? `<path d="M${x(0)},${H} L${pts.join(' L')} L${x(serie.length - 1)},${H} Z" fill="url(#sf)"/><polyline points="${pts.join(' ')}" fill="none" stroke="#0046FD" stroke-width="4"/>` : '';
  const punti = serie.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.valore)}" r="8" fill="#0046FD" stroke="#fff" stroke-width="3"/><text x="${x(i)}" y="${y(s.valore) - 18}" class="ax val" text-anchor="middle">${s.valore}%</text><text x="${x(i)}" y="${H + 30}" class="ax" text-anchor="middle">${esc(giornoBreve(s.data))}</text>`).join('');
  return `<svg viewBox="-10 -10 ${W + 20} ${H + 50}" width="100%" height="330" preserveAspectRatio="none"><defs><linearGradient id="sf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0046FD" stop-opacity=".35"/><stop offset="1" stop-color="#0046FD" stop-opacity="0"/></linearGradient></defs>${righe}${area}${punti}</svg>`;
}

/* La linea del sito (assets/js/main.js, classe Pen): poche Bézier ampie e riccioli ovali.
   Qui è un'unica striscia lunga quanto tutte le slide messe in fila: ogni slide ne mostra il suo pezzo,
   così in qualche punto la linea esce da una slide ed entra nella successiva, passando dietro le schede. */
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
/** I tratti della linea, in coordinate di tutta la striscia. tipi = il tipo di ogni slide, nell'ordine. */
function lineaTraSlide(tipi) {
  const tratti = [];
  const at = (i) => (x, y) => [i * W + x, y];
  // 1. dalla copertina (ricciolo a destra del titolo) dietro le schede di «Cosa abbiamo fatto»,
  //    esce sopra la terza scheda con un ricciolo accanto al titolo e finisce dietro la slide dopo
  if (tipi[0] === 'copertina' && tipi[1] === 'schede3') {
    const a = at(0); const b = at(1); const c = at(2);
    const p = new Pen(...a(720, 790));
    p.curve(...a(840, 700), ...a(780, 540), ...a(890, 500)).curl(-20, 190, 165, 1)
      .curve(...a(1180, 380), ...a(1230, 420), ...b(60, 440))
      .curve(...b(400, 470), ...b(800, 280), ...b(1100, 330))
      .curve(...b(1080, 260), ...b(960, 180), ...b(1040, 140))
      .curve(...b(1120, 105), ...b(1232, 110), ...b(1246, 210))
      .curve(...b(1256, 310), ...b(1210, 420), ...b(1150, 440))
      .curve(...b(1100, 450), ...c(-200, 470), ...c(260, 470));
    tratti.push(p.d);
  }
  // 2. dalla slide prima dell'«Andamento» esce sopra l'ultima scheda, fa un ricciolo e passa nell'«Andamento»
  const k = tipi.indexOf('andamento');
  if (k > 1) {
    const a = at(k - 1); const b = at(k);
    const p = new Pen(...a(900, 420));
    p.curve(...a(880, 300), ...a(860, 190), ...a(950, 140))
      .curve(...a(1040, 100), ...a(1232, 110), ...a(1246, 220))
      .curve(...a(1258, 330), ...a(1262, 420), ...b(40, 430))
      .curve(...b(120, 450), ...b(300, 470), ...b(420, 470));
    tratti.push(p.d);
  }
  // 3. dall'ultima domanda alla chiusura: esce da dietro la ciambella e gira sotto il logo
  const f = tipi.lastIndexOf('chiusura');
  if (f > 0 && tipi[f - 1] === 'domanda') {
    const a = at(f - 1); const b = at(f);
    const p = new Pen(...a(1000, 420));
    p.curve(...a(1200, 440), ...a(1300, 520), ...b(160, 600)).curl(-12, 300, 150, 1)
      .curve(...b(900, 520), ...b(1050, 700), ...b(1360, 640));
    tratti.push(p.d);
  }
  return tratti;
}
const conLinea = (pagine) => {
  const tratti = lineaTraSlide(pagine.map((p) => p.tipo));
  return pagine.map((p, i) => {
    const d = tratti.filter((t) => { const xs = [...t.matchAll(/(-?[\d.]+),/g)].map((m) => +m[1]); return xs.some((x) => x > i * W - 200 && x < (i + 1) * W + 200); });
    const svg = d.length ? `<svg class="ribbon" viewBox="${i * W} 0 ${W} 720" preserveAspectRatio="none" aria-hidden="true">${d.map((x) => `<path d="${x}"/>`).join('')}</svg>` : '';
    return p.html.replace('<!--linea-->', svg);
  });
};

const posizione = (q) => (q.citati.length ? `${Math.min(...q.citati.map((c) => c.posizione))}° su ${Math.max(...q.citati.map((c) => c.su))} nomi` : 'Non nominato');

export function render(scheda, d, tipo) {
  const periodo = d.inizio === d.data ? giorno(d.data) : `Dal ${giornoBreve(d.inizio)} al ${giorno(d.data)}`;
  const testa = `<header>${logo()}<span class="chi"><b>${esc(scheda.nome)}</b><span class="per">${esc(periodo)}</span></span></header>`;
  const pagina = (tipo, titolo, corpo, misura) => ({ tipo, html: `<section class="pag"><!--linea-->${testa}<h2>${titolo}</h2>${corpo}${misura ? `<footer><p>${misura}</p></footer>` : ''}</section>` });
  const scheda_ = (titolo, sotto, numero, riga, extra = '') => `<div class="card"><h3>${titolo}</h3><p class="cosa">${sotto}</p><div class="num">${numero}</div><p class="riga">${riga}</p>${extra}</div>`;
  const lucchetto = '<svg class="lock" viewBox="0 0 24 24" width="88" height="88" fill="none" stroke="#5E5B54" stroke-width="1.6"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
  const loghi = `<div class="loghi">${d.ai.map((a) => `<span><img src="${ASSETS}/img/ai/${LOGHI[a]}" alt="">${esc(NOMI[a] || a)}</span>`).join('')}</div>`;
  const nomiAi = d.ai.map((a) => NOMI[a] || a);
  const elencoAi = nomiAi.length > 1 ? `${nomiAi.slice(0, -1).join(', ')} e ${nomiAi[nomiAi.length - 1]}` : nomiAi[0];
  const pagine = [];

  pagine.push({ tipo: 'copertina', html: `<section class="pag cover"><!--linea--><div class="cover-top">${logo(true)}</div><div><p class="kicker">Report GEO</p><h1>Come le AI parlano di ${esc(scheda.nome)}</h1><p class="cliente">${esc(dominio(scheda.sito))}</p></div><p class="cover-foot">Report ${tipo} | Dati al ${esc(giorno(d.data))}</p></section>` });

  const passi = d.suggeriti.map((x) => `<li>${esc(x.replace(/https?:\/\//g, '').replace(/\s*\([^)]*\)\s*$/, ''))}</li>`).join('');
  pagine.push(pagina('schede3', 'Cosa abbiamo fatto', `<div class="cards c3">
    ${scheda_('Risposte analizzate', 'Risposte delle AI alle domande che fanno i tuoi clienti, dall\'inizio', n(d.risposte), `${d.domande.length} domande, ${d.date.length === 1 ? 'un controllo' : `${d.date.length} controlli`} su ${d.ai.length} AI`, loghi)}
    ${scheda_('Interventi fatti', 'Modifiche al sito e alla sua installazione, dal registro del cliente', n(d.fatti.length), d.fatti.map((r) => `${esc(giornoBreve(r.data))}: ${esc((r.titolo || 'intervento').replace(/^./, (c) => c.toUpperCase()))}`).join('<br>') || 'Ancora nessuno')}
    ${scheda_('Interventi suggeriti', 'Cose da fare fuori dal sito, dove le AI prendono le informazioni', n(d.suggeriti.length), d.suggeriti.length ? `<ul class="passi">${passi}</ul>` : 'Per ora nessuno')}
  </div>`, `Le risposte le raccogliamo facendo le stesse domande, con le stesse parole, a ${esc(elencoAi)}. Ogni intervento sul sito è scritto nel registro del cliente con data e motivo.`));

  pagine.push(pagina('schede2', 'Visibilità sulle AI', `<div class="cards c2">
    ${scheda_('Risposte che ti nominano', 'Quota delle risposte delle AI in cui compare il nome ' + esc(scheda.nome) + ', media degli ultimi 7 giorni', `${d.oggi.valore}%`, `${d.citate7} risposte su ${d.risposte7}${d.date.length === 1 ? `, controllo del ${esc(giornoBreve(d.ultima))}` : ''}`, pillola(d.oggi.valore, d.prima, 'alla settimana prima'))}
    ${scheda_('Risposte che usano il tuo sito come fonte', `Quota delle risposte che citano ${esc(dominio(scheda.sito))} tra le fonti, dall'inizio`, `${pct(d.conFonte, d.risposte)}%`, `${d.conFonte} risposte su ${d.risposte}`)}
  </div>`, `Una risposta ti nomina se il nome del sito compare nel testo. Una risposta usa il tuo sito come fonte se tra i link che l'AI indica c'è ${esc(dominio(scheda.sito))}. ${d.date.length === 1 ? `Il ${esc(giorno(d.ultima))} è il punto di partenza: le prime modifiche sono arrivate dopo, il confronto parte dal prossimo controllo.` : ''}`));

  if (d.visite) {
    const perAi = d.visite.perAi.map(([a, v]) => `${esc(NOMI[a] || a)} ${n(v)}`).join(', ');
    pagine.push(pagina('schede2', 'Visite dalle AI', `<div class="cards c2">
      ${scheda_('Visite arrivate da un assistente AI', `Persone entrate sul sito cliccando un link in una risposta delle AI, dal ${esc(giornoBreve(d.visite.dal))}`, n(d.visite.persone), perAi || 'Ancora nessuna')}
      <div class="card vuota"><h3>Contatti da queste visite</h3><p class="cosa">Richieste e contatti arrivati da chi è entrato da una risposta AI</p><div class="num">${lucchetto}</div><p class="riga">Non lo misuriamo ancora</p></div>
    </div>`, 'Le visite le conta il nostro tag sul sito: riconosce chi arriva da ChatGPT, Gemini, Perplexity, Copilot, Claude e dagli altri assistenti, dal link di provenienza. Non salviamo dati personali dei visitatori, solo l\'assistente, la pagina e l\'ora.'));
  }

  pagine.push(pagina('andamento', 'Andamento', `<div class="card wide"><div class="trend-head"><div><h3>Visibilità sulle AI</h3><p class="cosa">Quota di risposte che nominano ${esc(scheda.nome)}, media mobile a 7 giorni, dal ${esc(giorno(d.inizio))}</p></div><div class="trend-num"><div class="num sm">${d.oggi.valore}%</div>${pillola(d.oggi.valore, d.prima, 'alla settimana prima')}</div></div>${grafico(d.serie)}${d.serie.length === 1 ? '<p class="riga">Il primo punto della linea: si allunga a ogni controllo.</p>' : ''}</div>`, `Ogni punto è la media delle risposte dei 7 giorni prima. Le risposte delle AI cambiano anche da un giorno all'altro: conta la linea nel tempo, non il singolo controllo.`));

  const ordinate = [...d.domande].sort((a, b) => b.visibilita - a.visibilita || a.n - b.n);
  pagine.push(pagina('tabella', 'Le domande migliori', `<div class="card wide tab"><table><thead><tr><th>Domanda</th><th>Lingua</th><th class="r">Visibilità</th><th class="r">Posizione rispetto ai concorrenti</th></tr></thead><tbody>${ordinate.map((q) => `<tr><td>${esc(q.testo)}</td><td>${q.lingua}</td><td class="r"><b class="${q.visibilita ? 'blu' : ''}">${q.visibilita}%</b></td><td class="r">${q.citati.length ? `<b>${posizione(q)}</b>` : '<span class="grigio">Non nominato</span>'}</td></tr>`).join('')}</tbody></table></div>`, `Visibilità: quante delle AI controllate il ${esc(giornoBreve(d.ultima))} nominano ${esc(scheda.nome)} rispondendo alla domanda. Posizione: il posto migliore fra i nomi della risposta, contando tutti i siti consigliati.`));

  for (const q of d.domande) {
    const su = q.citati.map((c) => `${c.posizione}° su ${c.su} con ${esc(NOMI[c.ai] || c.ai)}`).join(', ');
    pagine.push(pagina('domanda', `Domanda ${q.n}`, `<p class="domanda">«${esc(q.testo)}»</p><div class="cards c3q">
      ${scheda_('Visibilità', `Quante AI nominano ${esc(scheda.nome)} rispondendo`, `${q.visibilita}%`, `${q.citati.length} AI su ${q.ai}`)}
      ${scheda_('Posizione', 'Il posto fra i nomi della risposta', q.citati.length ? `${Math.min(...q.citati.map((c) => c.posizione))}°` : '<span class="trattino">–</span>', q.citati.length ? su : 'Non nominato')}
      <div class="card"><h3>Da dove prendono le informazioni le AI</h3><p class="cosa">Siti indicati come fonte (ultimi 14 giorni)</p>${q.fontiTot ? ciambella(q.fonti, q.fontiTot) : '<p class="riga" style="margin-top:60px">Nessuna fonte indicata dalle AI per questa domanda</p>'}</div>
    </div>`, `Le AI ricevono la domanda con queste parole esatte. Le fonti sono i siti che indicano nella risposta; ${esc(dominio(scheda.sito))}, quando c'è, è sempre in blu.`));
  }

  pagine.push({ tipo: 'chiusura', html: `<section class="pag cover fine"><!--linea--><div class="fine-logo">${logo(true)}</div></section>` });

  return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Report ${esc(tipo)}: ${esc(scheda.nome)}, ${esc(giorno(d.data))}</title><meta name="robots" content="noindex">
<style>
@font-face{font-family:Archivo;src:url(${ASSETS}/fonts/archivo-latin.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%}
@font-face{font-family:Archivo;src:url(${ASSETS}/fonts/archivo-latin-ext.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%;unicode-range:U+0100-024F,U+1E00-1EFF}
@page{size:1280px 720px;margin:0}
*{box-sizing:border-box}
html,body{margin:0;background:#FAF6EE;font-family:Archivo,sans-serif;color:#0A0B0B;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pag{width:1280px;height:720px;padding:40px 64px 34px;position:relative;overflow:hidden;page-break-after:always;break-after:page;background:#FAF6EE;display:flex;flex-direction:column}
.pag>*{position:relative;z-index:1}
.pag>.ribbon{position:absolute;inset:0;width:1280px;height:720px;z-index:0;overflow:hidden}
.ribbon path{fill:none;stroke:#0046FD;stroke-width:28;stroke-linecap:round;stroke-linejoin:round}
.cover .ribbon path{stroke:#FAF6EE}
.pag:last-child{page-break-after:auto;break-after:auto}
header{display:flex;justify-content:space-between;align-items:center;font-size:17px}
.chi{color:#5E5B54;display:flex;gap:18px;align-items:baseline}.chi b{color:#0A0B0B}
.logo{font-weight:800;font-size:30px;letter-spacing:-.02em}.logo span{color:#0046FD}
.logo.chiaro{color:#FAF6EE}.logo.chiaro span{color:#C9D7FF}
h2{font-size:58px;line-height:1;font-weight:900;font-stretch:80%;letter-spacing:-.01em;margin:30px 0 26px}
.cards{display:grid;gap:24px;flex:1;min-height:0}
.c2{grid-template-columns:1fr 1fr}.c3{grid-template-columns:repeat(3,1fr)}.c3q{grid-template-columns:1fr 1fr 1.7fr}
.card{background:#fff;border:1px solid #EADFCC;border-radius:20px;box-shadow:0 6px 22px rgba(10,11,11,.06);padding:26px 30px;display:flex;flex-direction:column;align-items:center;text-align:center;min-height:0}
.card h3{font-size:22px;font-weight:800;margin:0;align-self:stretch;text-align:left}
.card .cosa{font-size:15px;color:#5E5B54;margin:6px 0 0;align-self:stretch;text-align:left;line-height:1.35}
.num{font-size:118px;font-weight:900;font-stretch:78%;line-height:1;margin:auto 0 10px;color:#0A0B0B;letter-spacing:-.02em}
.num.sm{font-size:84px;margin:0}
.riga{font-size:16px;color:#2B2A27;margin:0 0 auto;line-height:1.45}
.pill{display:inline-block;margin-top:12px;padding:6px 14px;border-radius:99px;background:#C9D7FF;color:#00238A;font-weight:700;font-size:15px}
.pill.giu{background:#FBE9E7;color:#B3261E}
.vuota .num{margin:auto 0 12px}.lock{display:block}
.loghi{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 16px;margin-top:16px;font-size:14px;color:#2B2A27}
.loghi span{display:flex;align-items:center;gap:6px}.loghi img{width:20px;height:20px}
footer{border-top:1px solid #EADFCC;margin-top:22px;padding-top:12px}
footer p{margin:0;font-size:14px;color:#5E5B54;line-height:1.45;max-width:1080px}
footer p::before{content:'Come lo misuriamo';display:block;font-weight:800;color:#0A0B0B;margin-bottom:3px;font-size:14px}
.wide{align-items:stretch;text-align:left;flex:1}
.trend-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px}
.trend-num{text-align:right}
.ax{font:600 22px Archivo,sans-serif;fill:#5E5B54}.ax.val{fill:#0046FD;font-weight:800}
.wide .riga{margin-top:6px;color:#5E5B54}
.tab{padding:14px 30px}
table{width:100%;border-collapse:collapse;font-size:16px}
th{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#5E5B54;text-align:left;padding:8px 10px;border-bottom:1px solid #EADFCC}
td{padding:8.5px 10px;border-bottom:1px solid #F1EADF;vertical-align:middle}
tr:last-child td{border-bottom:0}
.r{text-align:right;white-space:nowrap}.blu{color:#0046FD}.grigio{color:#5E5B54}
.domanda{font-size:26px;font-weight:700;margin:-12px 0 22px;color:#0046FD}
.trattino{color:#EADFCC}
.donut{display:flex;align-items:center;gap:28px;margin:auto 0;align-self:stretch}
.donut ul{list-style:none;margin:0;padding:0;flex:1;text-align:left;font-size:15px}
.donut li{display:flex;align-items:center;gap:10px;padding:5px 0;border-bottom:1px solid #F1EADF}
.donut li:last-child{border-bottom:0}
.donut i{width:14px;height:14px;border-radius:4px;flex:none}
.donut li span{flex:1}.donut li span.cli{color:#0046FD;font-weight:800}
.passi{margin:4px 0 0;padding-left:18px;font-size:13.5px;line-height:1.35;text-align:left;align-self:stretch;color:#2B2A27}.passi li{margin-bottom:5px}
.c3 .card{padding:22px 26px}.c3 .num{margin:auto 0 8px;font-size:100px}.c3 .card:last-child .num{margin:6px 0 4px;font-size:60px}
.c3 .loghi{gap:6px 12px;font-size:13px;margin-top:auto}.c3 .loghi img{width:17px;height:17px}
.cover{background:radial-gradient(120% 140% at 100% 0%,#3D6BFF 0%,#0046FD 45%,#00238A 100%);color:#FAF6EE;justify-content:space-between;padding:56px 72px}
.kicker{font-size:20px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#C9D7FF;margin:0 0 14px}
.cover h1{font-size:86px;line-height:.98;font-weight:900;font-stretch:78%;margin:0;max-width:980px;letter-spacing:-.015em}
.cliente{font-size:26px;margin:22px 0 0;color:#C9D7FF}
.cover-foot{font-size:20px;margin:0;color:#C9D7FF;border-top:1px solid rgba(255,255,255,.3);padding-top:16px}
.fine{justify-content:center;align-items:center}.fine-logo .logo{font-size:120px}
@media screen{body{display:flex;flex-direction:column;align-items:center;gap:24px;padding:24px 0;background:#EADFCC}}
</style></head><body>
${conLinea(pagine).join('\n')}
</body></html>`;
}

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
