import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riconosci, documento } from '../monitor/istruzioni-tag.mjs';

test('istruzioni del tag: riconosce WordPress e la cache', () => {
  assert.deepEqual(riconosci('<link href="/wp-content/x.css"><!-- Performance optimized by WP Rocket -->'), { wordpress: true, cache: 'wp-rocket' });
  assert.deepEqual(riconosci('<html><body>ciao</body></html>'), { wordpress: false, cache: null });
});

test('istruzioni del tag: id giusto, passi della cache solo se serve, mai «·»', () => {
  const s = { id: 'prova-sito', nome: 'Prova', dominio: 'www.prova.it', wordpress: true, cache: 'wp-rocket' };
  const con = documento(s);
  assert.match(con, /data-site=&quot;prova-sito&quot;/);
  assert.match(con, /traice-geo\.zip/);
  assert.match(con, /Svuota e precarica la cache/);
  assert.doesNotMatch(con, /·/);
  const senza = documento({ ...s, cache: null });
  assert.doesNotMatch(senza, /WP Rocket/);
  const noWp = documento({ ...s, wordpress: false, cache: null });
  assert.doesNotMatch(noWp, /traice-geo\.zip/);
});
