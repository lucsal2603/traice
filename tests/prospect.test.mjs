import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractNames } from '../monitor/analyze.mjs';
import { questionsFor, summarize, rowsFromReports } from '../monitor/prospect.mjs';

test('extractNames: elenchi numerati, grassetti, niente parole comuni', () => {
  const a = 'Ecco alcuni hotel:\n\n1. **Hotel Serralta** – terrazza panoramica.\n2. **Casa Merlani**: tranquilla.\n3. Residenza dei Tintori (centro storico)\n\n**Perché**: ottime recensioni.\n- Posizione: centrale\n- prenota presto';
  assert.deepEqual(extractNames(a), ['Hotel Serralta', 'Casa Merlani', 'Residenza dei Tintori']);
  assert.deepEqual(extractNames('Nessun elenco qui.'), []);
});

test('domande per settore e città', () => {
  const q = questionsFor('hotel', 'Firenze');
  assert.equal(q.length, 10);
  assert.ok(q.every((x) => x.includes('Firenze')));
  const altro = questionsFor('altro', 'Bari', 'idraulico');
  assert.match(altro[0], /idraulico a Bari/);
  assert.match(altro[2], /^Idraulico a Bari/);
});

test('riepilogo: presenza, assistenti e nomi consigliati al posto del cliente', () => {
  const rows = [
    { engine: 'chatgpt', mentioned: true, position: 2, names: ['Hotel A', 'Hotel Rossi'] },
    { engine: 'chatgpt', mentioned: false, position: null, names: ['Hotel A', 'Hotel B'] },
    { engine: 'gemini', mentioned: false, position: null, names: ['Hotel B'] },
    { engine: 'gemini', error: 'timeout', names: [] },
  ];
  const s = summarize(rows, 'Hotel Rossi');
  assert.equal(s.answers, 3);
  assert.equal(s.errors, 1);
  assert.equal(Math.round(s.presence), 33);
  assert.equal(s.byEngine.chatgpt, 50);
  assert.equal(s.byEngine.gemini, 0);
  assert.deepEqual(s.rivals.map((r) => [r.name, Math.round(r.pct)]), [['Hotel A', 67], ['Hotel B', 67]]);
});

test('riepilogo: stesso posto con o senza "Agriturismo" davanti, alias del cliente esclusi', () => {
  const rows = [
    { engine: 'chatgpt', mentioned: false, position: null, names: ['Agriturismo Fenilnovo', 'Agriturismo Corte Barco Ristorante', 'Fenilnovo'] },
    { engine: 'claude', mentioned: true, position: 2, names: ['Fenilnovo', 'Beatilla', 'Villa dei Mulini'] },
  ];
  const s = summarize(rows, 'Agriturismo Beatilla', ['Beatilla', 'Corte Barco']);
  assert.deepEqual(s.rivals.map((r) => [r.name, Math.round(r.pct)]), [['Fenilnovo', 100], ['Villa dei Mulini', 50]]);
});

test('analisi demo: crea la pagina e l\'elenco', () => {
  const dir = mkdtempSync(join(tmpdir(), 'analisi-'));
  const out = execFileSync('node', [new URL('../monitor/prospect.mjs', import.meta.url).pathname, '--demo', '--nome=Studio Prova', '--citta=Torino', '--settore=commercialista', `--out=${dir}`], { encoding: 'utf8' });
  assert.match(out, /10 domande/);
  const files = readdirSync(dir);
  const page = files.find((f) => f.endsWith('.html'));
  assert.ok(page && page.startsWith('studio-prova-'));
  const html = readFileSync(join(dir, page), 'utf8');
  assert.match(html, /noindex/);
  assert.match(html, /Studio Prova/);
  assert.equal(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))[0].nome, 'Studio Prova');
});

test('testo del potenziale cliente non diventa HTML', () => {
  const dir = mkdtempSync(join(tmpdir(), 'analisi-'));
  execFileSync('node', [new URL('../monitor/prospect.mjs', import.meta.url).pathname, '--demo', '--nome=<script>alert(1)</script>', '--citta=Roma', `--out=${dir}`], { encoding: 'utf8' });
  const page = readdirSync(dir).find((f) => f.endsWith('.html'));
  const html = readFileSync(join(dir, page), 'utf8');
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('analisi senza API: prompt e pagina dai resoconti incollati', () => {
  const dir = mkdtempSync(join(tmpdir(), 'analisi-'));
  const cli = new URL('../monitor/prospect.mjs', import.meta.url).pathname;
  const prompt = execFileSync('node', [cli, '--nome=Hotel Rossi', '--citta=Firenze', '--settore=hotel', '--prompt'], { encoding: 'utf8' });
  assert.match(prompt, /Qual è il miglior hotel a Firenze\?/);
  assert.ok(!prompt.includes('Rossi'));
  const rep = { fonte: 'grok', data: '2026-12-01', risposte: [
    { n: 1, domanda: 'Qual è il miglior hotel a Firenze?', nomi: ['Hotel Bianchi', 'Hotel Rossi'], fonti: ['tripadvisor.it'], estratto: 'Ti consiglio...' },
    { n: 2, domanda: 'Dove dormire a Firenze per un weekend romantico?', nomi: ['Hotel Bianchi'], fonti: [], estratto: 'Per una coppia...' },
  ] };
  writeFileSync(join(dir, 'grok.txt'), 'ecco:\n```json\n' + JSON.stringify(rep) + '\n```');
  const out = execFileSync('node', [cli, '--nome=Hotel Rossi', '--citta=Firenze', '--settore=hotel', `--resoconto=${join(dir, 'grok.txt')}`, `--out=${dir}`], { encoding: 'utf8', env: { ...process.env, TRAICE_GESTIONALE: '0' } });
  assert.match(out, /Presenza: 50%/);
  const page = readdirSync(dir).find((f) => f.endsWith('.html'));
  assert.match(readFileSync(join(dir, page), 'utf8'), /Grok/);

  // un controllo nuovo: pagina nuova, la prima resta e la nuova la cita
  const again = (...extra) => execFileSync('node', [cli, '--nome=Hotel Rossi', '--citta=Firenze', '--settore=hotel', `--resoconto=${join(dir, 'grok.txt')}`, `--out=${dir}`, ...extra], { encoding: 'utf8', env: { ...process.env, TRAICE_GESTIONALE: '0' } });
  again();
  const pages = readdirSync(dir).filter((f) => f.endsWith('.html'));
  assert.equal(pages.length, 2);
  const second = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))[0].file;
  assert.notEqual(second, page);
  // la nuova ha l'adesivo col confronto e il link alla precedente (modello a slide dei report, Luca 4/12/2026)
  const nuova = readFileSync(join(dir, second), 'utf8');
  assert.match(nuova, new RegExp(`<a class="prec" href="${page}">`));
  assert.match(nuova, /rispetto all'analisi del/);
  assert.match(nuova, /Analisi gratuita/);
  assert.ok(!nuova.includes('·'));
  // --pagina: completa la stessa pagina (es. ChatGPT arrivato dopo), niente pagine in più
  again(`--pagina=${second}`);
  assert.equal(readdirSync(dir).filter((f) => f.endsWith('.html')).length, 2);
  assert.equal(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).length, 2);
});

test('resoconto con più AI: una riga per AI e domanda, domande allineate per numero', () => {
  const text = '```json\n' + JSON.stringify({ data: '2026-12-02', resoconti: [
    { fonte: 'grok', risposte: [{ n: 1, domanda: 'Dove trovo animazioni?', nomi: ['CodePen', 'Animorio'], fonti: ['codepen.io'], estratto: 'Prova CodePen.' }] },
    { fonte: 'Mistral Le Chat', risposte: [{ n: 1, domanda: 'dove trovo animazioni web', nomi: ['Codrops'], estratto: 'Codrops.' }] },
    { fonte: 'deepseek', stato: 'non raggiunta', motivo: "serve l'accesso" },
  ] }) + '\n```';
  const rows = rowsFromReports([text], ['Animorio'], [], ['Dove trovo animazioni web gratis?']);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.engine), ['grok', 'mistral']);
  assert.ok(rows.every((r) => r.question === 'Dove trovo animazioni web gratis?'));
  assert.equal(rows[0].mentioned, true);
  assert.equal(rows[0].position, 2);
  assert.equal(rows[1].mentioned, false);
});
