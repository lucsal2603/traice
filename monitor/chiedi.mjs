#!/usr/bin/env node
/* TrAIce: fa le domande della scheda di un cliente direttamente agli assistenti AI (via API)
   e salva i resoconti nello storico, come se fossero stati incollati in chat.

   Uso:
     node monitor/chiedi.mjs <id-cliente>                    tutti gli assistenti di cui c'è la chiave
     node monitor/chiedi.mjs <id-cliente> --ai=chatgpt,gemini solo alcuni
     node monitor/chiedi.mjs <id-cliente> --proxy             chiavi aggiunte dal proxy dell'ambiente cloud
     node monitor/chiedi.mjs <id-cliente> --domande=4         solo 4 domande, a rotazione giorno per giorno
     node monitor/chiedi.mjs <id-cliente> --demo              nessuna rete, risposte finte (prove)
   Le domande non contengono il nome del cliente. Le risposte complete restano in
   clienti/<id>/storico/<data>-<ai>-risposte.json, il riepilogo in <data>-<ai>.json. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractNames, sourceDomain } from './analyze.mjs';
import { ENGINES, enabledEngines, demoProvider } from './providers.mjs';
import { loadClient, analyzeReport, saveImport, summaryText } from './grok.mjs';

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });

/** Trasforma le risposte libere nel formato dei resoconti incollati. */
export function toReport(fonte, date, scheda, rows) {
  return {
    fonte,
    data: date,
    risposte: rows.map((r, i) => {
      const names = extractNames(r.answer);
      for (const c of scheda.concorrenti || []) if (r.answer.toLowerCase().includes(c.toLowerCase()) && !names.includes(c)) names.push(c);
      return {
        n: i + 1,
        domanda: r.question,
        nomi: names,
        fonti: [...new Set((r.sources || []).map((s) => sourceDomain(s)).filter(Boolean))],
        estratto: r.answer,
      };
    }),
  };
}

export async function askAll(scheda, engines, env, { demo = false, date = today(), log = () => {} } = {}) {
  const out = {};
  for (const e of engines) {
    const rows = [];
    for (const q of scheda.domande) {
      try {
        const r = demo ? await demoProvider(q, env, { brand: [scheda.nome], competitors: (scheda.concorrenti || []).map((name) => ({ name })) }) : await ENGINES[e].ask(q, env);
        rows.push({ question: q, answer: r.answer || '', sources: r.sources || [], model: r.model });
      } catch (err) {
        rows.push({ question: q, answer: '', sources: [], error: String(err.message || err).slice(0, 300) });
      }
      log(`${ENGINES[e].label}: ${rows.length}/${scheda.domande.length}`);
    }
    out[e] = { rows, report: toReport(e, date, scheda, rows.filter((r) => !r.error)) };
  }
  return out;
}

/** N domande del giorno, a rotazione: in pochi giorni le fa tutte. */
export function rotate(list, n, date = today()) {
  if (!n || n >= list.length) return list;
  const day = Math.floor(Date.parse(`${date}T12:00:00Z`) / 86400000);
  const start = (day * n) % list.length;
  return Array.from({ length: n }, (_, i) => list[(start + i) % list.length]);
}

async function main() {
  const args = process.argv.slice(2);
  const id = args.find((a) => !a.startsWith('--'));
  const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
  if (!id) { console.log('Uso: node monitor/chiedi.mjs <id-cliente> [--ai=chatgpt,gemini,perplexity,grok] [--proxy] [--demo]'); return; }
  const env = { ...process.env };
  const wanted = opt.ai ? String(opt.ai).split(',') : Object.keys(ENGINES);
  if (opt.proxy) for (const e of wanted) if (ENGINES[e] && !env[ENGINES[e].key]) env[ENGINES[e].key] = 'proxy';
  env.TRAICE_ENGINES = wanted.join(',');
  const engines = opt.demo ? wanted.filter((e) => ENGINES[e]) : enabledEngines(env);
  if (!engines.length) throw new Error('Nessun assistente attivo: servono le chiavi API (o --proxy nell\'ambiente cloud)');
  const root = process.cwd();
  const { dir, scheda: full } = loadClient(root, id);
  // --domande=N: ogni giorno N domande a rotazione, per spendere meno con lo stesso quadro settimanale
  const scheda = { ...full, domande: rotate(full.domande, Number(opt.domande) || 0) };
  const res = await askAll(scheda, engines, env, { demo: !!opt.demo, log: (m) => process.stderr.write(`\r${m}   `) });
  process.stderr.write('\n');
  for (const [e, { rows, report }] of Object.entries(res)) {
    const errors = rows.filter((r) => r.error);
    if (errors.length) console.log(`${ENGINES[e].label}: ${errors.length} errori, es. ${errors[0].error}`);
    if (!report.risposte.length) continue;
    const analysis = analyzeReport(report, scheda);
    const hist = saveImport(dir, analysis);
    writeFileSync(join(dir, 'storico', `${analysis.data}-${e}-risposte.json`), JSON.stringify(rows, null, 2) + '\n');
    console.log('\n' + summaryText(scheda, analysis, hist.filter((h) => h.fonte === e)));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
