import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { normalize, firstMention, analyzeAnswer, urlsInText, sourceDomain } from '../monitor/analyze.mjs';
import { enabledEngines } from '../monitor/providers.mjs';

const competitors = [{ name: 'Hotel Serralta' }, { name: 'Casa Merlani', aliases: ['Merlani'] }];

test('normalize: accenti, maiuscole e apostrofi', () => {
  assert.equal(normalize('Città  d’Arte'), "citta d'arte");
});

test('firstMention: parole intere, varianti, nessun falso positivo', () => {
  assert.equal(firstMention('Ti consiglio Palazzo Vieri.', ['Palazzo Vieri']), 13);
  assert.equal(firstMention('Ti consiglio palazzo  vieri!', ['Palazzo Vieri']), 13);
  assert.equal(firstMention('I Vieriani sono altro', ['Vieri']), -1);
  assert.equal(firstMention('Prova **Palazzo Vieri** in centro', ['Palazzo Vieri']) > 0, true);
  assert.equal(firstMention('Caffè Nero', ['caffe nero']), 0);
});

test('analyzeAnswer: posizione rispetto ai concorrenti', () => {
  const ans = '1. Hotel Serralta, terrazza.\n2. Palazzo Vieri, vicino al Duomo.\n3. Merlani, tranquillo.';
  const r = analyzeAnswer(ans, ['Palazzo Vieri'], competitors);
  assert.equal(r.mentioned, true);
  assert.equal(r.position, 2);
  assert.deepEqual(r.competitors, [{ name: 'Hotel Serralta', position: 1 }, { name: 'Casa Merlani', position: 3 }]);
});

test('analyzeAnswer: cliente assente', () => {
  const r = analyzeAnswer('Ti consiglio Casa Merlani.', ['Palazzo Vieri'], competitors);
  assert.equal(r.mentioned, false);
  assert.equal(r.position, null);
  assert.deepEqual(r.competitors, [{ name: 'Casa Merlani', position: 1 }]);
});

test('fonti: URL nel testo e dominio leggibile', () => {
  assert.deepEqual(urlsInText('Vedi https://www.tripadvisor.it/x, e (https://esempio.it).'), ['https://www.tripadvisor.it/x', 'https://esempio.it']);
  assert.equal(sourceDomain('https://www.tripadvisor.it/Hotel'), 'tripadvisor.it');
  assert.equal(sourceDomain({ url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc', title: 'booking.com' }), 'booking.com');
});

test('enabledEngines: solo gli assistenti con la chiave', () => {
  assert.deepEqual(enabledEngines({ OPENAI_API_KEY: 'x', GEMINI_API_KEY: 'y' }), ['chatgpt', 'gemini']);
  assert.deepEqual(enabledEngines({ OPENAI_API_KEY: 'x', GEMINI_API_KEY: 'y', TRAICE_ENGINES: 'gemini' }), ['gemini']);
  assert.deepEqual(enabledEngines({}), []);
});

test('giro di monitoraggio in modalità demo (nessuna rete)', () => {
  const out = execFileSync('node', [new URL('../monitor/run.mjs', import.meta.url).pathname, '--demo'], { encoding: 'utf8' });
  assert.match(out, /1 clienti, 6 domande/);
  assert.match(out, /Fatto: 6 risposte/);
});
