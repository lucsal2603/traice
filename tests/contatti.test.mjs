import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crm } from '../monitor/contatti.mjs';
import { domainOf, sectorOf, followupDue, sectorStats } from '../app/leads.js';

/* Supabase finto (PostgREST, quanto basta) */
function fakeDb() {
  const t = { leads: [], lead_events: [] };
  let n = 0;
  const fetch = async (url, init) => {
    const u = new URL(url);
    const table = u.pathname.split('/').pop();
    const q = [...u.searchParams].filter(([k]) => !['select', 'order'].includes(k));
    const match = (row) => q.every(([k, v]) => (v.startsWith('eq.') ? String(row[k]) === v.slice(3) : true));
    let out = null;
    if (init.method === 'GET') out = t[table].filter(match);
    if (init.method === 'POST') { const rows = [].concat(JSON.parse(init.body)).map((r) => ({ id: `id${++n}`, status: 'da contattare', ...r })); t[table].push(...rows); out = init.headers.prefer === 'return=minimal' ? null : rows; }
    if (init.method === 'PATCH') for (const r of t[table].filter(match)) Object.assign(r, JSON.parse(init.body));
    return { ok: true, status: 200, text: async () => (out ? JSON.stringify(out) : '') };
  };
  return { t, fetch };
}
const env = { SUPABASE_URL: 'https://db.test' };

test('dominio, settore, richiamo e numeri per settore', () => {
  assert.equal(domainOf('https://www.Clinica-Rossi.it/contatti?x=1'), 'clinica-rossi.it');
  assert.equal(domainOf('Info@ClinicaRossi.it'), 'clinicarossi.it');
  assert.equal(domainOf('non è un sito'), null);
  assert.equal(sectorOf('Cliniche dentistiche'), 'dentisti');
  assert.equal(sectorOf('studio legale'), 'legali');
  assert.equal(sectorOf('resort'), 'hotel');
  assert.equal(sectorOf('hotel'), 'hotel');
  assert.equal(sectorOf('traslochi'), 'altro');
  assert.equal(followupDue({ status: 'contattata', contacted_on: '2026-12-01' }, '2026-12-06'), true);
  assert.equal(followupDue({ status: 'contattata', contacted_on: '2026-12-03' }, '2026-12-06'), false);
  assert.equal(followupDue({ status: 'ha risposto', contacted_on: '2026-11-01' }, '2026-12-06'), false);
  const s = sectorStats([
    { sector: 'dentisti', status: 'contattata', contacted_on: 'x' },
    { sector: 'dentisti', status: 'interessata', contacted_on: 'x', replied_on: 'y' },
    { sector: 'hotel', status: 'da contattare' },
  ]);
  const d = s.rows.find((r) => r.id === 'dentisti');
  assert.deepEqual([d.total, d.contacted, d.replies, d.rate, d.interested], [2, 2, 1, 50, 1]);
  assert.equal(s.rows.some((r) => r.id === 'altro'), false); // "Altro" solo se c'è qualcosa
  assert.equal(s.total.total, 3);
});

test('la chat delle email: cerca, segna inviata, mai due email alla stessa azienda, risposta', async () => {
  const db = fakeDb();
  const c = crm(env, db.fetch);
  assert.equal(await c.find('info@studiobianchi.it'), null);
  const l = await c.sent({ email: 'Info@StudioBianchi.it', oggetto: '"Mi consigli un dentista a Torino?"', nome: 'Studio Bianchi', settore: 'cliniche dentistiche', citta: 'Torino', sito: 'www.studiobianchi.it' });
  assert.equal(l.status, 'contattata');
  assert.equal(db.t.leads[0].email, 'info@studiobianchi.it');
  assert.equal(db.t.leads[0].domain, 'studiobianchi.it');
  assert.equal(db.t.leads[0].sector, 'dentisti');
  assert.equal(db.t.leads[0].website, 'https://www.studiobianchi.it');
  assert.match(db.t.lead_events[0].description, /Mi consigli un dentista/);
  // ritrovata dal sito, dal dominio o da un'altra email dello stesso dominio
  assert.equal((await c.find('https://studiobianchi.it/chi-siamo')).id, l.id);
  assert.equal((await c.find('segreteria@studiobianchi.it')).id, l.id);
  await assert.rejects(c.sent({ email: 'info@studiobianchi.it', oggetto: 'di nuovo' }), /già scritto/);
  const again = await c.add({ nome: 'Studio Bianchi Srl', sito: 'studiobianchi.it' });
  assert.equal(again.created, false);
  assert.equal(db.t.leads.length, 1);
  await c.reply({ email: 'info@studiobianchi.it', testo: 'Sì, fateci vedere', stato: 'interessata' });
  assert.equal(db.t.leads[0].status, 'interessata');
  assert.ok(db.t.leads[0].replied_on);
  await assert.rejects(c.setStatus({ email: 'info@studiobianchi.it', stato: 'cliente' }), /gestionale/);
  await assert.rejects(c.setStatus({ email: 'info@studiobianchi.it', stato: 'boh' }), /non valido/);
  await assert.rejects(c.note({ email: 'nessuno@altro.it', testo: 'x' }), /Nessuna azienda/);
  assert.equal(db.t.lead_events.length, 2);
});

test('zone di Milano: il Municipio dall\'indirizzo, solo per Milano città', async () => {
  const { zoneOf } = await import('../monitor/contatti.mjs');
  const { zoneStats, MILANO_ZONES } = await import('../app/leads.js');
  assert.equal(MILANO_ZONES.length, 9);
  assert.equal(zoneOf('9', 'Milano'), 9);
  assert.equal(zoneOf('Municipio 3', 'milano'), 3);
  assert.equal(zoneOf(undefined, 'Milano'), null);
  assert.throws(() => zoneOf('12', 'Milano'), /da 1 a 9/);
  assert.throws(() => zoneOf('2', 'Torino'), /solo per Milano/);
  const db = fakeDb();
  const c = crm(env, db.fetch);
  await c.sent({ email: 'info@dentistaisola.it', oggetto: 'x', nome: 'Dentista Isola', settore: 'dentisti', citta: 'Milano', indirizzo: 'Via Borsieri 12', zona: '9' });
  assert.equal(db.t.leads[0].zone, 9);
  assert.equal(db.t.leads[0].address, 'Via Borsieri 12');
  await c.add({ nome: 'Studio Senza Zona', citta: 'Milano', email: 'info@senzazona.it' });
  await c.setZone({ email: 'info@senzazona.it', zona: '1', indirizzo: 'Via Manzoni 1' });
  assert.equal(db.t.leads[1].zone, 1);
  const z = zoneStats([...db.t.leads, { city: 'Milano', status: 'da contattare' }, { city: 'Torino', status: 'contattata' }]);
  assert.equal(z.rows[8].total, 1);
  assert.equal(z.rows[8].contacted, 1);
  assert.equal(z.unzoned.length, 1);
  assert.equal(z.total, 3);
});
