#!/usr/bin/env node
/* TrAIce: analisi gratuita per un potenziale cliente.
   Fa agli assistenti AI le domande tipiche del suo settore nella sua città,
   misura quanto viene nominato, chi viene consigliato al posto suo, e crea una
   pagina da mandargli: analisi/<nome>-<codice>.html (più l'elenco analisi/index.json).

   Uso:
     node monitor/prospect.mjs --nome="Hotel Rossi" --citta=Firenze --settore=hotel
     opzioni: --servizio="idraulico" (per settore "altro"), --sito=https://..., --alias="Rossi Hotel,Hotel Rossi Firenze",
              --concorrenti="Hotel A,Hotel B", --domande="Domanda 1|Domanda 2", --demo (nessuna rete, dati finti)
   Le stesse opzioni si possono passare come variabili d'ambiente PROSPECT_NOME, PROSPECT_CITTA, ecc.
   Gli assistenti usati sono quelli di cui c'è la chiave API (vedi monitor/run.mjs).
   Senza chiavi API:
     node monitor/prospect.mjs --nome=... --citta=... --settore=hotel --prompt [--regista=grok | --fonte=chatgpt]   prompt da incollare nell'AI
     node monitor/prospect.mjs --nome=... --citta=... --settore=hotel --resoconto=grok.txt,chatgpt.txt   pagina dalle risposte incollate */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { analyzeAnswer, extractNames, normalize } from './analyze.mjs';
import { ENGINES, enabledEngines } from './providers.mjs';
import { grokPrompt, allAiPrompt, extractReports, NOMI_AI } from './grok.mjs';
import { saveToGestionale } from './gestionale.mjs';

const label = (e) => ENGINES[e]?.label || NOMI_AI[e] || e;

export const SECTORS = {
  hotel: { label: 'Hotel e strutture ricettive', q: ['Qual è il miglior hotel a {c}?', 'Dove dormire a {c} per un weekend romantico?', 'Hotel a {c} in centro con colazione inclusa', 'Mi consigli un hotel a {c} per una famiglia con bambini?', 'Hotel di charme a {c}', 'Hotel a {c} con parcheggio', 'Miglior rapporto qualità prezzo per dormire a {c}', 'Hotel a {c} vicino al centro storico', 'Dove alloggiare a {c} per un viaggio di lavoro?', 'Hotel con spa a {c}'] },
  ristorante: { label: 'Ristoranti', q: ['Qual è il miglior ristorante a {c}?', 'Dove mangiare bene a {c}?', 'Ristorante romantico a {c}', 'Dove mangiare piatti tipici a {c}?', 'Ristorante a {c} per una cena di lavoro', 'Ristorante di pesce a {c}', 'Mi consigli un ristorante a {c} per una famiglia?', 'Miglior pizzeria a {c}', 'Ristorante con terrazza a {c}', 'Dove mangiare a {c} spendendo il giusto?'] },
  'studio-legale': { label: 'Studi legali', q: ['Mi consigli un buon avvocato a {c}?', 'Miglior studio legale a {c}', 'Avvocato per diritto di famiglia a {c}', 'Avvocato per separazione a {c}', 'Studio legale per aziende a {c}', 'Avvocato del lavoro a {c}', 'Avvocato per un incidente stradale a {c}', 'Studio legale per startup a {c}', 'Avvocato per eredità e successioni a {c}', 'Avvocato penalista a {c}'] },
  commercialista: { label: 'Commercialisti', q: ['Mi consigli un buon commercialista a {c}?', 'Commercialista per partita IVA a {c}', 'Commercialista per startup a {c}', 'Miglior studio commercialista a {c}', 'Commercialista per regime forfettario a {c}', 'Commercialista per piccole imprese a {c}', 'Consulente fiscale a {c}', 'Commercialista per aprire una società a {c}', 'Commercialista online o a {c}: chi mi consigli?', 'Studio di consulenza del lavoro a {c}'] },
  clinica: { label: 'Cliniche e centri medici', q: ['Qual è il miglior centro medico a {c}?', 'Clinica privata a {c} consigliata', 'Dove fare una visita specialistica a {c} senza attese?', 'Centro di fisioterapia a {c}', 'Poliambulatorio a {c}', 'Dove fare esami del sangue a {c} privatamente?', 'Centro di riabilitazione a {c}', 'Miglior ortopedico a {c}', 'Centro diagnostico per risonanza magnetica a {c}', 'Clinica a {c} con buone recensioni'] },
  dentista: { label: 'Studi dentistici', q: ['Mi consigli un buon dentista a {c}?', 'Miglior studio dentistico a {c}', 'Dentista per impianti a {c}', 'Ortodontista a {c} per bambini', 'Dentista per sbiancamento a {c}', 'Dentista a {c} con prezzi onesti', 'Dentista per urgenze a {c}', 'Apparecchio invisibile a {c}: chi mi consigli?', 'Studio dentistico moderno a {c}', 'Igiene dentale a {c}'] },
  cantina: { label: 'Cantine e aziende vinicole', q: ['Quali cantine visitare a {c}?', 'Dove fare una degustazione di vini a {c}?', 'Miglior cantina a {c}', 'Cantina a {c} con visita in vigna', 'Dove comprare vino direttamente dal produttore a {c}?', 'Cantine a {c} aperte nel weekend', 'Degustazione con pranzo in cantina a {c}', 'Vini tipici di {c}: quali produttori?', 'Cantina biologica a {c}', 'Tour delle cantine a {c}'] },
  immobiliare: { label: 'Agenzie immobiliari', q: ['Mi consigli una buona agenzia immobiliare a {c}?', 'Agenzia immobiliare affidabile a {c} per vendere casa', 'Migliore agenzia immobiliare a {c}', 'Agenzia per affitti a {c}', 'A chi rivolgersi per comprare casa a {c}?', 'Agenzia immobiliare a {c} per case di lusso', 'Valutazione casa a {c}: a chi chiedere?', 'Agenzia immobiliare a {c} con buone recensioni', 'Agenzia per immobili commerciali a {c}', 'Agenzia immobiliare per investimenti a {c}'] },
  altro: { label: 'Altro', q: ['Mi consigli un buon {s} a {c}?', 'Miglior {s} a {c}', '{S} a {c} con buone recensioni', '{S} affidabile a {c}', 'A chi rivolgersi a {c} per un {s}?', '{S} a {c} con prezzi onesti', '{S} a {c} consigliato', 'Chi è il {s} più conosciuto a {c}?', '{S} professionale a {c}', '{S} a {c}: quali sono i migliori?'] },
};

/* ---------- Opzioni ---------- */
function options(argv, env) {
  const o = {};
  for (const a of argv) {
    const m = a.match(/^--([a-z]+)(?:=(.*))?$/);
    if (m) o[m[1]] = m[2] === undefined ? true : m[2];
  }
  for (const k of ['nome', 'citta', 'settore', 'servizio', 'sito', 'alias', 'concorrenti', 'domande', 'pagina']) {
    const v = env[`PROSPECT_${k.toUpperCase()}`];
    if (o[k] === undefined && v) o[k] = v;
  }
  return o;
}

const list = (s) => String(s || '').split(/[,|]/).map((x) => x.trim()).filter(Boolean);
const slugify = (s) => normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'analisi';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const pct = (v) => `${Math.round(v)}%`;

/* il settore come lo chiama il gestionale (menu "Settore" della scheda cliente) */
const SETTORE_GESTIONALE = { hotel: 'Hospitality', ristorante: 'Food & wine', cantina: 'Food & wine', 'studio-legale': 'Studi professionali', commercialista: 'Studi professionali', clinica: 'Sanità privata', dentista: 'Sanità privata', immobiliare: 'Real estate', altro: 'Altro' };

/** Codice neutro per riconoscere il resoconto di un'analisi senza scrivere il nome dell'attività. */
export const codiceAnalisi = (nome) => `AG-${createHash('sha1').update(normalize(nome)).digest('hex').slice(0, 5).toUpperCase()}`;

export function questionsFor(sector, city, service) {
  const s = SECTORS[sector] || SECTORS.altro;
  const svc = service || 'professionista';
  return s.q.map((q) => q.replaceAll('{c}', city).replaceAll('{s}', svc).replaceAll('{S}', svc.charAt(0).toUpperCase() + svc.slice(1)));
}

/* ---------- Assistente finto per demo e test ---------- */
function demoAsk(question, brand, rivals, seed) {
  let s = [...question].reduce((a, ch) => (a * 33 + ch.charCodeAt(0)) >>> 0, seed);
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const names = rivals.filter(() => r() < 0.6);
  if (r() < 0.2) names.splice(Math.floor(r() * (names.length + 1)), 0, brand);
  const answer = names.length ? `Ecco alcune opzioni consigliate:\n\n${names.map((n, i) => `${i + 1}. **${n}** – molto apprezzato nelle recensioni.`).join('\n')}` : 'Non ho trovato indicazioni affidabili per questa richiesta.';
  return { answer, sources: [{ url: 'https://www.tripadvisor.it/' }, { url: 'https://www.google.com/maps' }], model: 'demo' };
}

/* ---------- Calcoli ---------- */
// Nome del concorrente senza la parola di categoria davanti: "Agriturismo Fenilnovo" e "Fenilnovo" sono lo stesso posto.
const CATEGORIE = /^(?:(?:bio\s+)?agriturismo|hotel|albergo|relais|b&b|b and b|bed and breakfast|ristorante|trattoria|osteria|farm(?:house)?(?: court)?|studio(?: dentistico)?)\s+/;
export const rivalKey = (n) => {
  const k = normalize(n).trim();
  const s = k.replace(CATEGORIE, '');
  return s.length >= 3 ? s : k;
};

export function summarize(rows, brandName, alias = []) {
  const ok = rows.filter((r) => !r.error);
  const mentioned = ok.filter((r) => r.mentioned);
  const byEngine = {};
  for (const r of ok) {
    byEngine[r.engine] = byEngine[r.engine] || { n: 0, m: 0 };
    byEngine[r.engine].n++;
    if (r.mentioned) byEngine[r.engine].m++;
  }
  // chi viene consigliato: quota di risposte in cui compare ogni nome (escluso il cliente)
  const counts = new Map();
  const brandKeys = [brandName, ...alias].map(rivalKey).filter(Boolean);
  const words = (x) => ` ${x.replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const isBrand = (k) => brandKeys.some((b) => words(k).includes(words(b)) || words(b).includes(words(k)));
  for (const r of ok) {
    const seen = new Set();
    for (const n of r.names) {
      const k = rivalKey(n);
      if (!k || seen.has(k) || isBrand(k)) continue;
      seen.add(k);
      const c = counts.get(k) || { names: new Map(), n: 0 };
      c.n++;
      c.names.set(n, (c.names.get(n) || 0) + 1);
      counts.set(k, c);
    }
  }
  // per ogni posto il nome scritto più spesso dalle AI
  const label = (c) => [...c.names.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
  const rivals = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 8).map((c) => ({ name: label(c), pct: (100 * c.n) / (ok.length || 1) }));
  const positions = mentioned.map((r) => r.position).filter(Boolean);
  return {
    answers: ok.length,
    errors: rows.length - ok.length,
    presence: ok.length ? (100 * mentioned.length) / ok.length : 0,
    avgPos: positions.length ? positions.reduce((a, b) => a + b, 0) / positions.length : null,
    byEngine: Object.fromEntries(Object.entries(byEngine).map(([k, v]) => [k, (100 * v.m) / v.n])),
    rivals,
  };
}

/* ---------- Pagina da mandare al potenziale cliente ---------- */
export function renderPage(p, rows, sum, engines, questions) {
  const date = new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  const verdict = sum.presence < 20
    ? `Quando i clienti chiedono consiglio alle AI, ${esc(p.nome)} quasi non compare.`
    : sum.presence < 50
      ? `Le AI nominano ${esc(p.nome)} solo in una parte delle risposte.`
      : `Le AI conoscono già ${esc(p.nome)}: c'è spazio per arrivare primi più spesso.`;
  const cell = (q, e) => {
    const r = rows.find((x) => x.question === q && x.engine === e);
    if (!r || r.error) return '<td class="na">n.d.</td>';
    return r.mentioned ? `<td class="yes">${r.position}°</td>` : '<td class="no">assente</td>';
  };
  const absent = rows.find((r) => !r.error && !r.mentioned && r.names.length);
  const maxR = sum.rivals.length ? Math.max(sum.presence, sum.rivals[0].pct, 1) : Math.max(sum.presence, 1);
  return `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Analisi gratuita: ${esc(p.nome)} e le AI</title>
<link rel="icon" href="../assets/img/favicon.ico" sizes="48x48">
<link rel="icon" href="../assets/img/favicon-96.png" type="image/png" sizes="96x96">
<link rel="icon" href="../assets/img/favicon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="../assets/img/apple-touch-icon.png">
<style>
@font-face{font-family:"Archivo";src:url("../assets/fonts/archivo-latin.woff2") format("woff2");font-weight:100 900;font-stretch:62% 125%}
:root{--ink:#0A0B0B;--soft:#5E5B54;--line:#E4DED2;--blue:#0046FD;--cream:#FAF6EE}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--cream);color:var(--ink);font:16px/1.55 "Archivo",system-ui,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.w{max-width:860px;margin:0 auto;padding:32px 20px 60px}h1,h2,p{margin:0}
.top{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid var(--ink);padding-bottom:10px}
.logo{font-weight:800;font-stretch:108%;font-size:24px;letter-spacing:-.04em}.logo span{color:var(--blue)}.top p{color:var(--soft);font-size:14px}
h1{font-weight:850;font-stretch:66%;text-transform:uppercase;font-size:clamp(40px,8vw,64px);line-height:.92;margin:36px 0 6px;text-wrap:balance}
.sub{color:var(--soft)}
.hero{margin-top:28px;background:var(--ink);color:var(--cream);border-radius:18px;padding:26px;display:grid;grid-template-columns:auto 1fr;gap:24px;align-items:center}
.hero strong{font-weight:850;font-stretch:70%;font-size:clamp(64px,14vw,110px);line-height:.85;color:#7FA2FF}
.hero p{font-size:20px;line-height:1.35}.hero small{display:block;color:#C9C3B8;font-size:14px;margin-top:8px}
h2{font-size:22px;font-weight:750;margin:40px 0 12px;letter-spacing:-.01em}
.eng{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
.eng div{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px}.eng b{display:block;font-size:30px;font-weight:800}.eng span{color:var(--soft);font-size:14px}
.bars{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.bars li{display:grid;grid-template-columns:minmax(120px,36%) 1fr 52px;gap:12px;align-items:center}
.bars .t{height:12px;background:#ECE6DA;border-radius:0 4px 4px 0}.bars .t i{display:block;height:100%;background:#8A8478;border-radius:0 4px 4px 0}
.bars .me{font-weight:750}.bars .me .t i{background:var(--blue)}.bars b{text-align:right;font-variant-numeric:tabular-nums}
.tbl{width:100%;border-collapse:collapse;font-size:15px;background:#fff;border-radius:12px;overflow:hidden}
.tbl th{text-align:left;font-size:13px;color:var(--soft);font-weight:600;padding:10px 12px;border-bottom:1px solid var(--ink)}
.tbl td{padding:10px 12px;border-bottom:1px solid var(--line)}.tbl td.yes,.tbl td.no,.tbl td.na,.tbl th.c{text-align:center;white-space:nowrap}
.yes{color:#1E8A55;font-weight:700}.no{color:#B3261E}.na{color:var(--soft)}
.quote{background:#fff;border-left:4px solid var(--blue);border-radius:0 12px 12px 0;padding:16px 18px;white-space:pre-wrap;font-size:15px}
.quote small{display:block;color:var(--soft);margin-bottom:8px;white-space:normal}
.next{display:grid;gap:12px;padding-left:22px;margin:0}
.cta{margin-top:40px;background:var(--blue);color:#fff;border-radius:18px;padding:26px}.cta h2{margin:0 0 8px;color:#fff}.cta a{color:#fff;font-weight:700}
.foot{margin-top:28px;color:var(--soft);font-size:13px}
.scroll{overflow-x:auto}
@media(max-width:600px){.hero{grid-template-columns:1fr}.bars li{grid-template-columns:minmax(90px,40%) 1fr 44px}}
@media print{body{background:#fff}.w{padding:0}}
</style></head><body><main class="w">
<header class="top"><div class="logo">Tr<span>AI</span>ce</div><p>Analisi gratuita di visibilità sulle AI</p></header>
<h1>${esc(p.nome)}</h1>
<p class="sub">${esc([SECTORS[p.settore]?.label !== 'Altro' ? SECTORS[p.settore]?.label : p.servizio, p.citta].filter(Boolean).join(', '))}. Analisi del ${esc(date)}.${p.precedente ? ` Analisi precedente del ${esc(new Date(p.precedente.data).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }))}: <a href="${esc(p.precedente.file)}">${p.precedente.presenza}%</a>, oggi ${pct(sum.presence)}.` : ''}</p>

<section class="hero"><strong>${pct(sum.presence)}</strong><div><p>${verdict}</p><small>Quota di risposte in cui ${esc(p.nome)} viene nominato, su ${sum.answers} risposte di ${engines.map((e) => label(e)).join(', ')} a ${questions.length} domande che i clienti fanno davvero.</small></div></section>

<h2>Assistente per assistente</h2>
<div class="eng">${engines.map((e) => `<div><span>${label(e)}</span><b>${pct(sum.byEngine[e] || 0)}</b><span>delle risposte vi nomina</span></div>`).join('')}</div>

<h2>Chi consigliano le AI</h2>
<p class="sub" style="margin-bottom:14px">I nomi che compaiono più spesso nelle stesse risposte.</p>
<ul class="bars">
<li class="me"><span>${esc(p.nome)}</span><span class="t"><i style="width:${((100 * sum.presence) / maxR).toFixed(1)}%"></i></span><b>${pct(sum.presence)}</b></li>
${sum.rivals.map((r) => `<li><span>${esc(r.name)}</span><span class="t"><i style="width:${((100 * r.pct) / maxR).toFixed(1)}%"></i></span><b>${pct(r.pct)}</b></li>`).join('\n')}
</ul>

<h2>Le domande</h2>
<div class="scroll"><table class="tbl"><thead><tr><th>Domanda</th>${engines.map((e) => `<th class="c">${label(e)}</th>`).join('')}</tr></thead>
<tbody>${questions.map((q) => `<tr><td>${esc(q)}</td>${engines.map((e) => cell(q, e)).join('')}</tr>`).join('')}</tbody></table></div>

${absent ? `<h2>Un esempio di risposta</h2><div class="quote"><small>${esc(label(absent.engine))}, alla domanda "${esc(absent.question)}"</small>${esc(absent.answer.slice(0, 900)).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}${absent.answer.length > 900 ? '...' : ''}</div>` : ''}

<h2>Cosa si può fare</h2>
<ol class="next">
<li><strong>Dare alle AI le informazioni giuste.</strong> Dati strutturati, FAQ e una scheda pensata per i modelli linguistici sul sito, perché l'AI capisca chi siete, dove siete e per cosa scegliervi.</li>
<li><strong>Essere presenti dove le AI si informano.</strong> Guide, portali e testate che gli assistenti usano come fonte nel vostro settore.</li>
<li><strong>Misurare ogni settimana.</strong> Le stesse domande a tutti gli assistenti, per vedere quanto cresce la vostra presenza rispetto ai concorrenti.</li>
</ol>

<section class="cta"><h2>Vuoi comparire in queste risposte?</h2><p>Scrivici a <a href="mailto:info@traice.it">info@traice.it</a> o visita <a href="https://traice.it">traice.it</a>: ti spieghiamo in 20 minuti come lavoriamo.</p></section>
<p class="foot">Metodo: ogni domanda è stata fatta una volta a ciascun assistente, come la farebbe un cliente, con la ricerca web attiva dove disponibile. Le risposte delle AI cambiano da un giorno all'altro: questa analisi è una fotografia, non una misura definitiva.${p.demo ? ' Analisi di esempio con risposte simulate.' : ''}</p>
</main></body></html>`;
}

/* ---------- Esecuzione ---------- */
async function main() {
  const env = process.env;
  const p = options(process.argv.slice(2), env);
  p.settore = SECTORS[p.settore] ? p.settore : 'altro';
  if (!p.nome || !p.citta) throw new Error('Servono almeno --nome e --citta');
  let questions = p.domande ? String(p.domande).split('|').map((x) => x.trim()).filter(Boolean) : questionsFor(p.settore, p.citta, p.servizio);
  const brand = [p.nome, ...list(p.alias)];
  const known = list(p.concorrenti).map((name) => ({ name }));

  // Senza API, passo 1: il prompt da incollare in Grok. Non contiene il nome dell'attività.
  // Di base ChatGPT (modalità agente) fa le domande a tutte e 8 le AI (--regista=grok per Grok); con --fonte=chatgpt (ecc.) il prompt è per una sola AI.
  // La prima riga del messaggio di Grok usa un codice, non il nome: Grok non deve sapere per chi è l'analisi.
  if (p.prompt) {
    const scheda = { domande: questions, invio: `Analisi gratuita ${codiceAnalisi(p.nome)}` };
    console.log(p.fonte ? grokPrompt(scheda, null, p.fonte) : allAiPrompt(scheda, null, p.regista || 'chatgpt'));
    return;
  }
  // Senza API, passo 2: le risposte incollate (uno o più file, separati da virgola)
  if (p.resoconto) {
    const rows = rowsFromReports(String(p.resoconto).split(',').map((f) => readFileSync(f.trim(), 'utf8')), brand, known, p.domande ? questions : []);
    questions = [...new Set(rows.map((r) => r.question))];
    return publish(p, rows, [...new Set(rows.map((r) => r.engine))], questions, env);
  }

  const engines = p.demo ? ['chatgpt', 'perplexity', 'gemini'] : enabledEngines(env);
  if (!engines.length) throw new Error('Nessun assistente attivo: aggiungi almeno una chiave API, oppure usa --prompt e --resoconto');
  const demoRivals = known.length ? known.map((k) => k.name) : ['Concorrente Alfa', 'Concorrente Beta', 'Concorrente Gamma', 'Concorrente Delta'];

  console.log(`Analisi gratuita: ${p.nome} (${p.citta}), ${questions.length} domande, assistenti: ${engines.join(', ')}${p.demo ? ' (demo)' : ''}`);
  const jobs = questions.flatMap((q) => engines.map((e) => ({ question: q, engine: e })));
  const rows = [];
  let next = 0;
  await Promise.all(Array.from({ length: Number(env.TRAICE_CONCURRENCY || 3) }, async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      try {
        const r = p.demo ? demoAsk(j.question, p.nome, demoRivals, engines.indexOf(j.engine) + 1) : await ENGINES[j.engine].ask(j.question, env);
        const a = analyzeAnswer(r.answer, brand, known);
        rows.push({ ...j, answer: r.answer, sources: r.sources, mentioned: a.mentioned, position: a.position, names: [...extractNames(r.answer), ...a.competitors.map((c) => c.name)] });
      } catch (e) {
        rows.push({ ...j, error: String(e.message || e).slice(0, 300), names: [] });
      }
    }
  }));

  return publish(p, rows, engines, questions, env);
}

/** Resoconti incollati (formato del prompt) -> righe come quelle delle API. */
export function rowsFromReports(texts, brand, known = [], domande = []) {
  const rows = [];
  for (const t of texts) {
    const { reports, saltate } = extractReports(t);
    if (saltate.length) console.log(`AI non raggiunte: ${saltate.join(', ')}`);
    for (const rep of reports) {
      for (const [i, r] of rep.risposte.entries()) {
        const nomi = (Array.isArray(r.nomi) ? r.nomi : []).map((n) => String(n).trim()).filter(Boolean);
        const answer = String(r.estratto || '');
        const a = analyzeAnswer([answer, ...nomi].join('\n'), brand, known);
        const idx = nomi.findIndex((n) => analyzeAnswer(n, brand, []).mentioned);
        // la domanda è quella nostra (per numero), così le 8 AI finiscono sulla stessa riga anche se la riscrivono
        const n = Number(r.n) || i + 1;
        rows.push({
          engine: rep.fonte,
          question: domande[n - 1] || String(r.domanda || '').trim(),
          answer: answer || (nomi.length ? `Nomi consigliati: ${nomi.join(', ')}.` : ''),
          sources: (Array.isArray(r.fonti) ? r.fonti : []).map((d) => ({ url: /^https?:/.test(d) ? d : `https://${d}` })),
          mentioned: idx >= 0 || a.mentioned,
          position: idx >= 0 ? idx + 1 : null,
          names: nomi,
        });
      }
    }
  }
  if (!rows.length) throw new Error('Nei resoconti non ci sono risposte');
  return rows;
}

async function publish(p, rows, engines, questions, env) {
  const sum = summarize(rows, p.nome, list(p.alias));
  if (!sum.answers) throw new Error('Nessuna risposta valida dagli assistenti: controlla le chiavi API');
  const outDir = p.out || 'analisi';
  mkdirSync(outDir, { recursive: true });
  const indexPath = `${outDir}/index.json`;
  let index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : [];
  // --pagina=<file>: completa un'analisi già fatta (es. ChatGPT arrivato dopo), stessa pagina e stesso link.
  // Altrimenti è un controllo nuovo: pagina nuova, la precedente resta online e la nuova la cita per il confronto.
  const file = p.pagina && /^[a-z0-9-]+\.html$/.test(String(p.pagina)) ? String(p.pagina) : `${slugify(p.nome)}-${randomBytes(3).toString('hex')}.html`;
  index = index.filter((x) => x.file !== file);
  const prev = index.find((x) => normalize(x.nome) === normalize(p.nome) && !x.demo);
  writeFileSync(`${outDir}/${file}`, renderPage({ ...p, precedente: prev || null }, rows, sum, engines, questions));
  index.unshift({ file, nome: p.nome, citta: p.citta, settore: p.settore, data: new Date().toISOString().slice(0, 10), presenza: Math.round(sum.presence), risposte: sum.answers, demo: !!p.demo });
  writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n');

  const url = `https://traice.it/${outDir}/${file}`;
  console.log(`Presenza: ${pct(sum.presence)} su ${sum.answers} risposte${sum.errors ? `, ${sum.errors} errori` : ''}.`);
  console.log(`Nomi consigliati al posto suo: ${sum.rivals.slice(0, 4).map((r) => r.name).join(', ') || 'nessuno'}`);
  console.log(`Pagina: ${outDir}/${file}`);
  console.log(`Link (dopo la pubblicazione): ${url}`);
  if (env.GITHUB_STEP_SUMMARY) writeFileSync(env.GITHUB_STEP_SUMMARY, `## Analisi gratuita: ${p.nome}\n\nPresenza nelle risposte: **${pct(sum.presence)}**\n\nLink da mandare (attivo tra un paio di minuti): ${url}\n`, { flag: 'a' });

  // tutto nel gestionale: cliente (in prova se è nuovo), domande, risposte di ogni AI e una riga negli interventi col link
  if (!p.demo) {
    const labels = engines.map((e) => ENGINES[e]?.label || NOMI_AI[e] || e).join(', ');
    try {
      const g = await saveToGestionale(
        { name: p.nome, city: p.citta, sector: SETTORE_GESTIONALE[p.settore] || 'Altro', website: p.sito || null, brand_names: [p.nome, ...list(p.alias)] },
        { rows, kind: 'analisi', note: url, intervention: { kind: 'analisi', description: `Analisi gratuita: presente nel ${pct(sum.presence)} di ${sum.answers} risposte (${labels}). Al posto suo: ${sum.rivals.slice(0, 4).map((r) => r.name).join(', ') || 'nessuno'}. Pagina: ${url}` } },
        env,
      );
      if (g) console.log(`Gestionale: ${g.created ? 'cliente creato (in prova)' : 'cliente aggiornato'}, ${g.results} risposte salvate.`);
    } catch (e) {
      console.log(`Gestionale: non salvato (${e.message})`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error('Analisi interrotta:', e.message); process.exitCode = 1; });
}
