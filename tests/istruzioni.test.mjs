import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riconosci, documento } from '../monitor/istruzioni-tag.mjs';

test('istruzioni del tag: riconosce WordPress e la cache', () => {
  assert.deepEqual(riconosci('<link href="/wp-content/x.css"><!-- Performance optimized by WP Rocket -->'), { wordpress: true, cache: 'wp-rocket' });
  assert.deepEqual(riconosci('<html><body>ciao</body></html>'), { wordpress: false, cache: null });
});

test('istruzioni del tag: su misura, una strada sola, mai «se avete…», mai «·»', () => {
  const s = { id: 'prova-sito', nome: 'Prova', dominio: 'www.prova.it', wordpress: true, cache: 'wp-rocket' };
  const wp = documento(s);
  assert.match(wp, /traice-geo\.zip/);
  assert.match(wp, /prova-sito/);
  assert.match(wp, /WP Rocket: niente da fare/);
  assert.doesNotMatch(wp, /data-site/); // su WordPress solo il plugin, niente riga da incollare
  const noWp = documento({ ...s, wordpress: false, cache: null });
  assert.match(noWp, /data-site=&quot;prova-sito&quot;/);
  assert.doesNotMatch(noWp, /traice-geo\.zip|WordPress/);
  for (const html of [wp, noWp, documento({ ...s, cache: null })]) {
    assert.doesNotMatch(html, /·/);
    assert.doesNotMatch(html, /\b(se|solo se) (avete|non potete|preferite|il sito usa|usate)\b/i);
    assert.doesNotMatch(html, /in alternativa|oppure/i);
  }
});
