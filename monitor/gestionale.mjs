/* TrAIce: tutto nel gestionale.
   Ogni analisi gratuita e ogni resoconto dei clienti (incollato a mano o arrivato da Grok) finisce nel database
   del gestionale: il cliente (creato se manca, stato "prova"), le domande, un giro con tutte le risposte
   di ogni AI (citato o no, posizione, chi c'era al posto suo, fonti) e una riga negli interventi con il link.
   Ogni controllo resta salvato accanto ai precedenti: il gestionale li mette a confronto.

   La chiave: SUPABASE_SERVICE_ROLE_KEY se c'è. Nelle sessioni di Claude la chiave segreta la aggiunge la rete
   (segreto dell'ambiente per qpqiiqpkfgqnlagehfvc.supabase.co), quindi qui basta un segnaposto.
   TRAICE_GESTIONALE=0 spegne il salvataggio (prove, demo). */
import { SUPABASE_URL } from '../app/config.js';
import { normalize } from './analyze.mjs';

export const ENGINE_IDS = ['chatgpt', 'perplexity', 'gemini', 'grok', 'claude', 'copilot', 'deepseek', 'mistral'];

export function slugify(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64);
}

/** Client REST minimo, senza dipendenze. */
export function gestionale(env = process.env, fetchImpl = globalThis.fetch) {
  const url = (env.SUPABASE_URL || SUPABASE_URL || '').replace(/\/$/, '');
  if (!url) throw new Error('Manca l\'indirizzo del database (app/config.js o SUPABASE_URL)');
  const key = env.SUPABASE_SERVICE_ROLE_KEY || 'proxy-injected';
  const headers = { apikey: key, 'content-type': 'application/json' };
  // le chiavi vecchie (JWT) vogliono anche l'Authorization; le nuove sb_secret_ bastano in apikey
  if (/^eyJ/.test(key)) headers.authorization = `Bearer ${key}`;
  const call = async (method, path, body, prefer) => {
    const res = await fetchImpl(`${url}/rest/v1/${path}`, { method, headers: { ...headers, ...(prefer ? { prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    if (!res.ok) {
      // il fetch di Node non passa dal proxy della sessione (che aggiunge la chiave) se non glielo si chiede
      const hint = res.status === 401 && key === 'proxy-injected' && !process.env.NODE_USE_ENV_PROXY ? ' (rilancia il comando con NODE_USE_ENV_PROXY=1 davanti)' : '';
      throw new Error(`gestionale ${method} ${path.split('?')[0]}: ${res.status} ${text.slice(0, 300)}${hint}`);
    }
    return text ? JSON.parse(text) : null;
  };
  return { call };
}

/** Righe nel formato delle analisi ({ engine, question, answer, sources, mentioned, position, names }) -> righe della tabella results. */
export function resultRows(rows, { clientId, runId, promptIds, brand, askedAt }) {
  const isBrand = (n) => brand.some((b) => normalize(n).includes(normalize(b)) || (normalize(n).length > 3 && normalize(b).includes(normalize(n))));
  return rows
    .filter((r) => ENGINE_IDS.includes(r.engine))
    .map((r) => {
      const names = (r.names || []).filter(Boolean);
      return {
        run_id: runId,
        client_id: clientId,
        prompt_id: promptIds.get(r.question) || null,
        engine: r.engine,
        model: r.model || null,
        asked_at: askedAt,
        answer: r.error ? null : [r.answer || '', names.length ? `\n\nNomi consigliati: ${names.join(', ')}.` : ''].join('').trim(),
        mentioned: !r.error && !!r.mentioned,
        position: r.mentioned ? r.position || null : null,
        competitors_mentioned: names.map((name, i) => ({ name, position: i + 1 })).filter((c) => !isBrand(c.name)),
        sources: (r.sources || []).map((s) => (typeof s === 'string' ? s : s.url)).filter(Boolean),
        error: r.error || null,
      };
    });
}

/** Il resoconto di un cliente (analyzeReport di grok.mjs) -> righe nel formato delle analisi. */
export function rowsFromAnalysis(analysis) {
  return analysis.risposte.map((r) => ({
    engine: analysis.fonte,
    question: r.domanda,
    answer: r.estratto,
    sources: r.fonti.map((d) => `https://${d}`),
    mentioned: r.citato,
    position: r.posizione,
    names: r.nomi,
  }));
}

/**
 * Salva tutto nel gestionale. Ritorna { client, created, results } oppure null se spento.
 * cliente: { slug?, name, city?, sector?, website?, brand_names? }
 * opts: { rows, date (AAAA-MM-GG), kind ('analisi' | 'resoconto'), note, intervention: { kind, description } }
 */
export async function saveToGestionale(cliente, opts, env = process.env, fetchImpl = globalThis.fetch) {
  if (env.TRAICE_GESTIONALE === '0') return null;
  const { call } = gestionale(env, fetchImpl);
  const slug = cliente.slug || slugify(cliente.name);
  const brand = (cliente.brand_names && cliente.brand_names.length ? cliente.brand_names : [cliente.name]).filter(Boolean);

  // 1. il cliente: per id del sito, poi per nome; se non c'è lo crea in prova
  const sel = 'id,name,slug,brand_names';
  let [client] = await call('GET', `clients?select=${sel}&slug=eq.${encodeURIComponent(slug)}`);
  if (!client && cliente.name) {
    const all = await call('GET', `clients?select=${sel}`);
    client = all.find((c) => normalize(c.name) === normalize(cliente.name) || (c.brand_names || []).some((b) => normalize(b) === normalize(cliente.name)));
  }
  let created = false;
  if (!client) {
    if (!cliente.name) throw new Error(`Cliente "${slug}" non trovato nel gestionale`);
    [client] = await call('POST', 'clients', {
      name: cliente.name, slug, status: 'prova', brand_names: brand,
      city: cliente.city || null, sector: cliente.sector || null, website: cliente.website || null,
    }, 'return=representation');
    created = true;
  } else {
    // i nomi nuovi con cui viene citato si aggiungono a quelli che c'erano
    const merged = [...new Set([...(client.brand_names || []), ...brand])];
    if (merged.length !== (client.brand_names || []).length) await call('PATCH', `clients?id=eq.${client.id}`, { brand_names: merged });
  }

  // 2. le domande: quelle che mancano si aggiungono
  const questions = [...new Set(opts.rows.map((r) => r.question).filter(Boolean))];
  const existing = await call('GET', `prompts?select=id,text&client_id=eq.${client.id}`);
  const promptIds = new Map(existing.map((p) => [p.text, p.id]));
  const missing = questions.filter((q) => !promptIds.has(q));
  if (missing.length) {
    const added = await call('POST', 'prompts', missing.map((text) => ({ client_id: client.id, text })), 'return=representation');
    for (const p of added) promptIds.set(p.text, p.id);
  }

  // 3. il controllo (un giro): ogni controllo resta salvato, così si possono confrontare.
  //    Se quel giorno c'è già un controllo e le AI che arrivano adesso non c'erano (es. ChatGPT fatto a parte),
  //    si completa quello; se invece rispondono di nuovo AI già controllate, è un controllo nuovo e il vecchio resta.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(opts.date || '') ? opts.date : new Date().toISOString().slice(0, 10);
  const rowsAll = opts.rows.filter((r) => ENGINE_IDS.includes(r.engine));
  const engines = [...new Set(rowsAll.map((r) => r.engine))];
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const sameDay = await call('GET', `results?select=run_id,engine,asked_at&client_id=eq.${client.id}&asked_at=gte.${date}T00:00:00Z&asked_at=lt.${next}T00:00:00Z&order=asked_at.desc`);
  const lastRun = sameDay.length ? sameDay[0].run_id : null;
  const lastEngines = new Set(sameDay.filter((r) => r.run_id === lastRun).map((r) => r.engine));
  const completes = lastRun && !engines.some((e) => lastEngines.has(e));
  const errors = rowsAll.filter((r) => r.error).length;
  let run;
  let askedAt;
  if (completes) {
    askedAt = sameDay[0].asked_at;
    [run] = await call('GET', `runs?select=id,questions,errors&id=eq.${lastRun}`);
    if (run) await call('PATCH', `runs?id=eq.${run.id}`, { questions: (run.questions || 0) + rowsAll.length, errors: (run.errors || 0) + errors });
  }
  if (!run) {
    // l'ora vera se il controllo è di oggi, altrimenti mezzogiorno di quel giorno (più un minuto per ogni controllo già fatto);
    // sempre almeno un secondo dopo il controllo più recente di quel giorno, così il nuovo è sempre l'ultimo e non ha mai la stessa ora
    const base = date === new Date().toISOString().slice(0, 10)
      ? Date.now()
      : Date.parse(`${date}T11:00:00Z`) + 60000 * new Set(sameDay.map((r) => r.run_id)).size;
    const latest = sameDay.length ? Date.parse(sameDay[0].asked_at) : 0;
    askedAt = new Date(Math.max(base, latest + 1000)).toISOString();
    const runBody = { started_at: askedAt, finished_at: askedAt, status: errors ? 'errori' : 'completato', questions: rowsAll.length, errors, kind: opts.kind || 'resoconto', note: opts.note || null };
    try {
      [run] = await call('POST', 'runs', runBody, 'return=representation');
    } catch (e) {
      // database senza la migrazione 002 (colonne kind e note): il giro si salva lo stesso
      if (!/kind|note|column/i.test(e.message)) throw e;
      const { kind, note, ...rest } = runBody;
      [run] = await call('POST', 'runs', rest, 'return=representation');
    }
  }
  const results = resultRows(rowsAll, { clientId: client.id, runId: run.id, promptIds, brand, askedAt });
  for (let i = 0; i < results.length; i += 200) await call('POST', 'results', results.slice(i, i + 200), 'return=minimal');

  // 4. il diario: una riga con il risultato e il link
  if (opts.intervention) {
    await call('POST', 'interventions', { client_id: client.id, done_on: date, kind: opts.intervention.kind || 'analisi', description: opts.intervention.description, author: 'Claude' }, 'return=minimal');
  }
  return { client, created, results: results.length, completato: !!completes && run.id === lastRun };
}
