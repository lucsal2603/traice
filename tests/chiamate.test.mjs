import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coda, statoDopo, ESITI } from '../app/chiamate.js';
import { SETTORI, DOMANDE } from '../app/copione.js';
import { SECTORS } from '../app/leads.js';

const now = new Date('2026-12-09T09:00:00').getTime();
const h = (ore) => new Date(now + ore * 3600000).toISOString();

test('coda: prima i richiami di oggi, poi le nuove, poi chi non risponde, poi i richiami futuri, in fondo le chiuse', () => {
  const leads = [
    { id: 'chiusa', call_status: 'non interessata', last_call_at: h(-5) },
    { id: 'futuro', call_status: 'da ricontattare', call_back_at: h(48) },
    { id: 'nonrisp-recente', call_status: 'non risponde', last_call_at: h(-1) },
    { id: 'nonrisp-vecchia', call_status: 'non risponde', last_call_at: h(-30) },
    { id: 'nuova', created_at: h(-100) },
    { id: 'oggi-tardi', call_status: 'da ricontattare', call_back_at: h(6) },
    { id: 'scaduto', call_status: 'da ricontattare', call_back_at: h(-20) },
  ];
  assert.deepEqual(coda(leads, now).map((l) => l.id), ['scaduto', 'oggi-tardi', 'nuova', 'nonrisp-vecchia', 'nonrisp-recente', 'futuro', 'chiusa']);
});

test('statoDopo: la chiamata porta avanti il contatto, mai indietro', () => {
  assert.equal(statoDopo('da contattare', 'interessata'), 'interessata');
  assert.equal(statoDopo('contattata', 'appuntamento'), 'interessata');
  assert.equal(statoDopo('analisi fatta', 'interessata'), 'analisi fatta');
  assert.equal(statoDopo('contattata', 'non interessata'), 'non interessata');
  assert.equal(statoDopo('cliente', 'non interessata'), 'cliente');
  assert.equal(statoDopo('da contattare', 'non risponde'), 'da contattare');
  assert.equal(statoDopo('da contattare', 'da ricontattare'), 'da contattare');
});

test('gli esiti sono quelli ammessi dalla migrazione 007', async () => {
  const { readFile } = await import('node:fs/promises');
  const sql = await readFile(new URL('../supabase/migrations/007_chiamate.sql', import.meta.url), 'utf8');
  for (const e of ESITI) assert.ok(sql.includes(`'${e.id}'`), e.id);
});

test('copione: ogni settore ha domanda e argomenti, e niente prezzi né «·»', () => {
  for (const s of SECTORS) {
    const c = SETTORI[s.id];
    assert.ok(c && c.domanda && c.perche.length && c.guarda.length && c.chiedere, s.id);
  }
  const tutto = JSON.stringify({ SETTORI, DOMANDE });
  assert.doesNotMatch(tutto, /€|euro\b|·/);
});

import { aperte } from '../monitor/da-fare.mjs';
test('da-fare: aperta finché Claude non scrive dopo', () => {
  const ev = [
    { lead_id: 'a', at: '2026-12-09T10:00', author: 'info@traice.it', description: 'Chiamata (Seba). Da ricontattare. Per Claude: mandare la mail con l\'analisi' },
    { lead_id: 'b', at: '2026-12-09T10:05', author: 'info@traice.it', description: 'Chiamata (Seba). Non risponde' },
    { lead_id: 'c', at: '2026-12-09T09:00', author: 'info@traice.it', description: 'Chiamata (Seba). Interessata. Per Claude: richiamare lunedì' },
    { lead_id: 'c', at: '2026-12-09T11:00', author: 'Claude', description: 'Fatto da Claude: bozza pronta' },
  ];
  const r = aperte(ev);
  assert.equal(r.length, 1);
  assert.equal(r[0].lead_id, 'a');
  assert.equal(r[0].richiesta, 'mandare la mail con l\'analisi');
});
