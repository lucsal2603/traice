import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveToGestionale, resultRows, rowsFromAnalysis } from '../monitor/gestionale.mjs';

/* Supabase finto: tiene le tabelle in memoria e risponde come PostgREST (quanto basta) */
function fakeDb(seed = {}) {
  const t = { clients: [], prompts: [], runs: [], results: [], interventions: [], ...seed };
  const calls = [];
  let n = 0;
  const fetch = async (url, init) => {
    const u = new URL(url);
    const table = u.pathname.split('/').pop();
    const method = init.method;
    calls.push({ method, table, search: u.search, headers: init.headers });
    const q = [...u.searchParams].filter(([k]) => k !== 'select' && k !== 'order');
    const ms = (v) => Date.parse(v);
    const match = (row) => q.every(([k, v]) => {
      if (v.startsWith('eq.')) return String(row[k]) === decodeURIComponent(v.slice(3));
      if (v.startsWith('in.(')) return v.slice(4, -1).split(',').includes(row[k]);
      if (v.startsWith('gte.')) return ms(row[k]) >= ms(v.slice(4));
      if (v.startsWith('lt.')) return ms(row[k]) < ms(v.slice(3));
      return true;
    });
    let out = null;
    if (method === 'GET') {
      out = t[table].filter(match);
      if (u.searchParams.get('order') === 'asked_at.desc') out = [...out].sort((a, b) => ms(b.asked_at) - ms(a.asked_at));
    }
    if (method === 'POST') {
      const rows = [].concat(JSON.parse(init.body)).map((r) => ({ id: `id${++n}`, ...r }));
      t[table].push(...rows);
      out = init.headers.prefer === 'return=minimal' ? null : rows;
    }
    if (method === 'PATCH') { for (const r of t[table].filter(match)) Object.assign(r, JSON.parse(init.body)); }
    if (method === 'DELETE') t[table] = t[table].filter((r) => !match(r));
    return { ok: true, status: 200, text: async () => (out ? JSON.stringify(out) : '') };
  };
  return { t, calls, fetch };
}

const env = { SUPABASE_URL: 'https://db.test' };
const rows = [
  { engine: 'copilot', question: 'Chi fa allestimenti a Milano?', answer: 'Ecco alcuni nomi.', sources: [{ url: 'https://makingsrl.com' }], mentioned: true, position: 2, names: ['Prostand', 'Making S.r.l.', 'GBDue'] },
  { engine: 'grok', question: 'Chi fa allestimenti a Milano?', answer: 'Ecco.', sources: [], mentioned: false, position: null, names: ['Prostand'] },
  { engine: 'chatgpt', question: 'Chi fa allestimenti a Milano?', error: 'non raggiunta', names: [] },
];

test('analisi gratuita: crea il cliente in prova, le domande, il giro, le risposte e la riga negli interventi', async () => {
  const db = fakeDb();
  const g = await saveToGestionale({ name: 'Making Service srl', city: 'Milano', sector: 'Altro', brand_names: ['Making Service srl', 'Making srl', 'Making s.r.l'] },
    { rows, date: '2026-12-02', kind: 'analisi', intervention: { kind: 'analisi', description: 'Analisi gratuita: 6%. Pagina: https://traice.it/analisi/x.html' } }, env, db.fetch);
  assert.equal(g.created, true);
  assert.equal(db.t.clients[0].slug, 'making-service-srl');
  assert.equal(db.t.clients[0].status, 'prova');
  assert.equal(db.t.prompts.length, 1);
  assert.equal(db.t.runs[0].kind, 'analisi');
  assert.equal(db.t.runs[0].errors, 1);
  assert.equal(db.t.results.length, 3);
  const cop = db.t.results.find((r) => r.engine === 'copilot');
  assert.equal(cop.mentioned, true);
  assert.equal(cop.position, 2);
  assert.deepEqual(cop.competitors_mentioned.map((c) => c.name), ['Prostand', 'GBDue']); // il cliente non è un concorrente
  assert.deepEqual(cop.sources, ['https://makingsrl.com']);
  assert.equal(cop.prompt_id, db.t.prompts[0].id);
  assert.equal(db.t.results.find((r) => r.engine === 'chatgpt').error, 'non raggiunta');
  assert.match(db.t.interventions[0].description, /traice\.it\/analisi/);
  // nessuna chiave vera nel codice: la mette la rete (o SUPABASE_SERVICE_ROLE_KEY)
  assert.equal(db.calls[0].headers.apikey, 'proxy-injected');
  assert.equal(db.calls[0].headers.authorization, undefined);
});

test('ogni controllo resta salvato; le AI fatte a parte lo stesso giorno completano il controllo', async () => {
  const db = fakeDb({ clients: [{ id: 'c1', name: 'Making Service srl', slug: 'making-service-srl', brand_names: ['Making Service srl'] }] });
  const opts = { rows, date: '2026-12-02', kind: 'resoconto' };
  await saveToGestionale({ name: 'Making Service srl', brand_names: ['Making Service srl', 'Making srl'] }, opts, env, db.fetch);
  // ChatGPT arriva dopo, a parte: stesso controllo
  const chat = [{ engine: 'perplexity', question: 'Chi fa allestimenti a Milano?', answer: 'Making srl', mentioned: true, position: 1, names: ['Making srl'] }];
  const g2 = await saveToGestionale({ name: 'Making Service srl' }, { rows: chat, date: '2026-12-02' }, env, db.fetch);
  assert.equal(g2.completato, true);
  assert.equal(db.t.runs.length, 1);
  assert.equal(db.t.runs[0].questions, 4);
  assert.equal(new Set(db.t.results.map((r) => r.run_id)).size, 1);
  // le stesse AI rifanno le domande: controllo nuovo, quello di prima resta
  const g3 = await saveToGestionale({ name: 'Making Service srl' }, opts, env, db.fetch);
  assert.equal(g3.completato, false);
  assert.equal(db.t.clients.length, 1);
  assert.deepEqual(db.t.clients[0].brand_names, ['Making Service srl', 'Making srl']);
  assert.equal(db.t.prompts.length, 1);
  assert.equal(db.t.runs.length, 2);
  assert.equal(db.t.results.length, 7);
  const [a, b] = db.t.runs.map((r) => r.started_at);
  assert.notEqual(a, b);
});

test('spento con TRAICE_GESTIONALE=0', async () => {
  const db = fakeDb();
  assert.equal(await saveToGestionale({ name: 'X' }, { rows }, { ...env, TRAICE_GESTIONALE: '0' }, db.fetch), null);
  assert.equal(db.calls.length, 0);
});

test('resoconto di un cliente (formato di grok.mjs) in righe del gestionale', () => {
  const a = { fonte: 'gemini', data: '2026-12-02', risposte: [{ domanda: 'D1', estratto: 'E', fonti: ['a.it'], citato: true, posizione: 1, nomi: ['Animorio', 'Altro'] }] };
  const r = rowsFromAnalysis(a);
  assert.deepEqual(r[0], { engine: 'gemini', question: 'D1', answer: 'E', sources: ['https://a.it'], mentioned: true, position: 1, names: ['Animorio', 'Altro'] });
  const [row] = resultRows(r, { clientId: 'c', runId: 'r', promptIds: new Map([['D1', 'p']]), brand: ['Animorio'], askedAt: 'x' });
  assert.deepEqual(row.competitors_mentioned, [{ name: 'Altro', position: 2 }]);
  assert.match(row.answer, /Nomi consigliati: Animorio, Altro/);
});
