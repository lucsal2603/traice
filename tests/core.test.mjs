import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizePath, matchPath, domainAllowed, resolve, jsonForScript, sanitizeHtml, aiSource, metaAttr } from '../tag/src/core.mjs';

const demo = JSON.parse(readFileSync(new URL('../tag/sites/demo.json', import.meta.url)));

test('normalizePath', () => {
  assert.equal(normalizePath(''), '/');
  assert.equal(normalizePath('/Camere/'), '/camere');
  assert.equal(normalizePath('camere//doppia?x=1#a'), '/camere/doppia');
});

test('matchPath: home, esatto, jolly', () => {
  assert.ok(matchPath('/', '/'));
  assert.ok(!matchPath('/', '/camere'));
  assert.ok(matchPath('/camere/*', '/camere/doppia'));
  assert.ok(matchPath('/camere/*', '/camere'));
  assert.ok(!matchPath('/camere/*', '/camerette'));
  assert.ok(matchPath('*', '/qualsiasi/cosa'));
  assert.ok(matchPath(['/a', '/b'], '/b/'));
});

test('domainAllowed: dominio, www e sottodomini; niente lista = niente', () => {
  assert.ok(domainAllowed(demo, 'esempio.it'));
  assert.ok(domainAllowed(demo, 'www.esempio.it'));
  assert.ok(domainAllowed(demo, 'shop.esempio.it'));
  assert.ok(!domainAllowed(demo, 'esempio.it.truffa.com'));
  assert.ok(!domainAllowed(demo, 'altro.it'));
  assert.ok(!domainAllowed({ version: 1 }, 'esempio.it'));
});

test('resolve: unisce globale e pagina, genera FAQPage e blocco FAQ', () => {
  const r = resolve(demo, '/');
  assert.match(r.title, /Palazzo Vieri/);
  assert.equal(r.meta['og:site_name'], 'Palazzo Vieri');
  assert.match(r.meta.description, /14 camere/);
  const types = r.jsonld.map((j) => j.data['@type']);
  assert.deepEqual(types, ['Hotel', 'FAQPage']);
  assert.equal(r.jsonld[1].data.mainEntity.length, 3);
  assert.deepEqual(r.jsonld.map((j) => j.id), ['traice-ld-0', 'traice-ld-1']);
  assert.ok(r.blocks.some((b) => b.id === 'traice-faq' && b.target === 'main'));
  assert.equal(r.replace[0].selector, 'h1');
});

test('resolve: pagina interna prende solo le sue regole', () => {
  const r = resolve(demo, '/camere/superior');
  assert.equal(r.title, null);
  assert.match(r.meta.description, /Le 14 camere/);
  assert.equal(r.blocks.length, 0);
  assert.deepEqual(r.jsonld.map((j) => j.data['@type']), ['Hotel']);
});

test('resolve: configurazione sconosciuta non applica nulla', () => {
  const r = resolve({ version: 2 }, '/');
  assert.equal(r.jsonld.length, 0);
  assert.equal(r.title, null);
});

test('jsonForScript non permette di chiudere il tag script', () => {
  const s = jsonForScript({ a: '</script><script>alert(1)</script>' });
  assert.ok(!s.includes('<'));
  assert.deepEqual(JSON.parse(s), { a: '</script><script>alert(1)</script>' });
});

test('sanitizeHtml: tiene il testo, toglie script, eventi e link pericolosi', () => {
  assert.equal(sanitizeHtml('<p>Ciao <strong>mondo</strong></p>'), '<p>Ciao <strong>mondo</strong></p>');
  assert.equal(sanitizeHtml('<p onclick="x()">a</p><script>alert(1)</script>'), '<p>a</p>');
  assert.equal(sanitizeHtml('<a href="javascript:alert(1)">x</a>'), '<a>x</a>');
  assert.equal(sanitizeHtml('<a href="https://esempio.it">x</a>'), '<a href="https://esempio.it" rel="noopener">x</a>');
  assert.equal(sanitizeHtml('<img src=x onerror=alert(1)>testo'), 'testo');
  assert.equal(sanitizeHtml('<p>aperto'), '<p>aperto</p>');
  assert.equal(sanitizeHtml('1 < 2 e 3 > 2'), '1 &lt; 2 e 3 &gt; 2');
  assert.equal(sanitizeHtml('<style>body{}</style><!-- c --><h2 class="t">T</h2>'), '<h2 class="t">T</h2>');
  assert.equal(sanitizeHtml('<p title="x" style="color:red">a</p>'), '<p>a</p>');
});

test('aiSource riconosce gli assistenti', () => {
  assert.equal(aiSource('https://chatgpt.com/'), 'chatgpt');
  assert.equal(aiSource('https://www.perplexity.ai/search'), 'perplexity');
  assert.equal(aiSource('https://www.google.com/'), null);
});

test('metaAttr', () => {
  assert.equal(metaAttr('og:title'), 'property');
  assert.equal(metaAttr('description'), 'name');
});
