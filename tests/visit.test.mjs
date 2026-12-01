import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVisit } from '../supabase/functions/ai-visit/validate.js';

test('visita valida, come la invia il tag', () => {
  const raw = JSON.stringify({ site: 'hotel-rossi', source: 'chatgpt', path: '/camere?utm=x#top', t: 1 });
  assert.deepEqual(parseVisit(raw), { site: 'hotel-rossi', source: 'chatgpt', path: '/camere' });
});

test('dati non validi vengono scartati', () => {
  assert.equal(parseVisit('non json'), null);
  assert.equal(parseVisit(JSON.stringify({ site: 'Hotel Rossi!', source: 'chatgpt' })), null);
  assert.equal(parseVisit(JSON.stringify({ site: 'hotel-rossi', source: 'google' })), null);
  assert.equal(parseVisit(null), null);
});

test('percorso ripulito e limitato', () => {
  assert.equal(parseVisit({ site: 'ab', source: 'gemini', path: 'pagina' }).path, '/pagina');
  assert.equal(parseVisit({ site: 'ab', source: 'gemini', path: '/' + 'x'.repeat(500) }).path.length, 300);
  assert.equal(parseVisit({ site: 'ab', source: 'gemini' }).path, '/');
});
