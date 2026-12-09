import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('plugin WordPress: logica PHP', () => {
  const out = execFileSync('php', [new URL('./php/core_test.php', import.meta.url).pathname], { encoding: 'utf8' });
  assert.equal(out.trim(), 'OK');
});

test('plugin WordPress intero, con WP Rocket finto', () => {
  const out = execFileSync('php', [new URL('./php/plugin_test.php', import.meta.url).pathname], { encoding: 'utf8' });
  assert.equal(out.trim(), 'OK');
});
