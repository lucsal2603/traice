#!/usr/bin/env node
/* TrAIce: giro di monitoraggio.
   Per ogni cliente attivo fa le sue domande a ogni assistente disponibile,
   analizza le risposte e salva i risultati su Supabase.

   Uso:
     node monitor/run.mjs            giro completo (scrive su Supabase)
     node monitor/run.mjs --dry      fa le domande ma non salva: stampa i risultati
     node monitor/run.mjs --demo     nessuna rete: cliente e assistente finti, per provare
     node monitor/run.mjs --client=hotel-rossi   solo un cliente

   Variabili d'ambiente:
     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY      database (la chiave service_role resta segreta)
     OPENAI_API_KEY, PERPLEXITY_API_KEY, GEMINI_API_KEY   gli assistenti attivi sono quelli con la chiave
     OPENAI_MODEL, PERPLEXITY_MODEL, GEMINI_MODEL facoltative
     TRAICE_ENGINES=chatgpt,gemini                facoltativa, limita gli assistenti
     TRAICE_CONCURRENCY=3                         domande in parallelo */
import { analyzeAnswer } from './analyze.mjs';
import { ENGINES, enabledEngines, demoProvider } from './providers.mjs';

const args = new Set(process.argv.slice(2).filter((a) => !a.includes('=')));
const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.includes('=')).map((a) => a.replace(/^--/, '').split('=')));
const DRY = args.has('--dry') || args.has('--demo');
const DEMO = args.has('--demo');
const env = process.env;

/* ---------- Supabase via REST (nessuna dipendenza) ---------- */
function db() {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Mancano SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  const call = async (method, path, body, prefer) => {
    const res = await fetch(`${url}/rest/v1/${path}`, { method, headers: { ...headers, ...(prefer ? { prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase ${method} ${path.split('?')[0]}: ${res.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
  };
  return {
    clients: () => call('GET', 'clients?select=id,name,slug,brand_names,status,prompts(id,text,active),competitors(name,aliases)&status=in.(prova,attivo)'),
    startRun: async () => (await call('POST', 'runs', {}, 'return=representation'))[0],
    finishRun: (id, patch) => call('PATCH', `runs?id=eq.${id}`, patch),
    saveResults: (rows) => (rows.length ? call('POST', 'results', rows, 'return=minimal') : null),
  };
}

const DEMO_CLIENT = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Palazzo Vieri',
  slug: 'demo',
  brand_names: ['Palazzo Vieri'],
  prompts: [
    { id: 'p1', text: 'Qual è il miglior hotel boutique a Firenze per un weekend romantico?', active: true },
    { id: 'p2', text: 'Hotel vicino al Duomo di Firenze con colazione inclusa', active: true },
  ],
  competitors: [{ name: 'Hotel Serralta', aliases: [] }, { name: 'Casa Merlani', aliases: [] }],
};

/* ---------- Esecuzione con un numero limitato di domande in parallelo ---------- */
async function pool(items, size, worker) {
  const out = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, size) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await worker(items[i], i);
    }
  });
  await Promise.all(lanes);
  return out;
}

async function ask(engineId, question, ctx) {
  if (DEMO) return demoProvider(question, env, ctx);
  const engine = ENGINES[engineId];
  try {
    return await engine.ask(question, env);
  } catch (e) {
    // un secondo tentativo dopo una breve pausa (limiti di frequenza, errori temporanei)
    await new Promise((r) => setTimeout(r, 4000));
    return engine.ask(question, env);
  }
}

async function main() {
  const engines = DEMO ? ['chatgpt', 'perplexity', 'gemini'] : enabledEngines(env);
  if (!engines.length) throw new Error('Nessun assistente attivo: aggiungi almeno una chiave API (OPENAI_API_KEY, PERPLEXITY_API_KEY, GEMINI_API_KEY)');

  const store = DEMO ? null : db();
  let clients = DEMO ? [DEMO_CLIENT] : await store.clients();
  if (opt.client) clients = clients.filter((c) => c.slug === opt.client);

  const jobs = [];
  for (const c of clients) {
    const brand = (c.brand_names && c.brand_names.length ? c.brand_names : [c.name]);
    for (const p of (c.prompts || []).filter((x) => x.active)) {
      for (const e of engines) jobs.push({ client: c, brand, prompt: p, engine: e });
    }
  }
  console.log(`TrAIce monitoraggio: ${clients.length} clienti, ${jobs.length} domande, assistenti: ${engines.join(', ')}${DRY ? ' (prova, nessun salvataggio)' : ''}`);
  if (!jobs.length) return;

  const run = DRY ? { id: null } : await store.startRun();
  let errors = 0;
  const rows = await pool(jobs, Number(env.TRAICE_CONCURRENCY || 3), async (j) => {
    const base = { run_id: run.id, client_id: j.client.id, prompt_id: j.prompt.id, engine: j.engine, asked_at: new Date().toISOString() };
    try {
      const r = await ask(j.engine, j.prompt.text, { brand: j.brand, competitors: j.client.competitors || [] });
      const a = analyzeAnswer(r.answer, j.brand, j.client.competitors || []);
      return { ...base, model: r.model, answer: r.answer, mentioned: a.mentioned, position: a.position, competitors_mentioned: a.competitors, sources: r.sources || [] };
    } catch (e) {
      errors++;
      return { ...base, error: String(e.message || e).slice(0, 500) };
    }
  });

  for (const r of rows) {
    const j = jobs[rows.indexOf(r)];
    const esito = r.error ? `errore: ${r.error.slice(0, 80)}` : r.mentioned ? `citato, posizione ${r.position}` : 'non citato';
    console.log(`- ${j.client.name} | ${ENGINES[j.engine].label} | ${j.prompt.text.slice(0, 60)}... -> ${esito}`);
  }

  if (!DRY) {
    for (let i = 0; i < rows.length; i += 200) await store.saveResults(rows.slice(i, i + 200));
    await store.finishRun(run.id, { finished_at: new Date().toISOString(), status: errors ? 'errori' : 'completato', questions: rows.length, errors });
  }
  const cited = rows.filter((r) => r.mentioned).length;
  console.log(`Fatto: ${rows.length} risposte, citato in ${cited}, errori ${errors}.`);
  if (errors === rows.length) process.exitCode = 1;
}

main().catch((e) => { console.error('Monitoraggio interrotto:', e.message); process.exitCode = 1; });
