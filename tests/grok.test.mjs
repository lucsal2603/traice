import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractJson, analyzeReport, parseFacts, checkChanges, applyToConfig, editableFields, grokPrompt, bakeHtml, allAiPrompt, extractReports } from '../monitor/grok.mjs';
import { resolve } from '../tag/src/core.mjs';

const scheda = { nome: 'Hotel Rossi', alias: ['Rossi Hotel'], domande: ['Hotel a Firenze?', 'Hotel romantico a Firenze?', 'Hotel vicino al Duomo?'] };
const report = `Ecco il resoconto:
\`\`\`json
{ "fonte": "grok", "data": "2026-12-01", "risposte": [
  { "n": 1, "domanda": "Hotel a Firenze?", "nomi": ["Hotel Bianchi", "Hotel Rossi Firenze", "Casa Verdi"], "fonti": ["https://www.tripadvisor.it/x", "booking.com"], "estratto": "Ti consiglio..." },
  { "n": 2, "domanda": "Hotel romantico a Firenze?", "nomi": ["Hotel Bianchi", "Casa Verdi"], "fonti": ["tripadvisor.it"], "estratto": "Per una coppia..." },
  { "n": 3, "domanda": "Hotel vicino al Duomo?", "nomi": [], "fonti": [], "estratto": "Il Rossi Hotel è a due passi." },
] }
\`\`\`
Fammi sapere se serve altro.`;

test('il prompt contiene le domande ma non il nome del cliente', () => {
  const p = grokPrompt(scheda, '2026-12-01');
  assert.match(p, /1\. Hotel a Firenze\?/);
  assert.ok(!p.includes('Rossi'));
  assert.match(p, /"data": "2026-12-01"/);
  assert.match(grokPrompt({ ...scheda, id: 'cliente-x' }, null), /per Claude, nella chat di TrAIce[\s\S]*"Resoconto Grok GEO-[0-9A-F]{5}"/);
  assert.ok(!grokPrompt({ ...scheda, id: "cliente-x" }, null).includes("cliente-x"));
  assert.match(grokPrompt(scheda, '2026-12-01', 'chatgpt'), /"fonte": "chatgpt"/);
  assert.throws(() => grokPrompt(scheda, '2026-12-01', 'altro'), /Fonte sconosciuta/);
  const prog = grokPrompt(scheda, null);
  assert.match(prog, /"data": "AAAA-MM-GG"/);
  assert.match(prog, /la data di oggi/);
});

test('estrae il JSON anche con testo intorno e virgole finali', () => {
  assert.equal(extractJson(report).risposte.length, 3);
  assert.equal(extractJson('{"a": "x } y", "b": 1}').b, 1);
  assert.throws(() => extractJson('nessun json qui'), /blocco JSON/);
});

test('analisi: presenza, posizione, concorrenti, fonti', () => {
  const a = analyzeReport(extractJson(report), scheda);
  assert.equal(a.presenza, 67);
  assert.equal(a.posizione_media, 2);
  assert.deepEqual(a.risposte.map((r) => r.citato), [true, false, true]);
  assert.equal(a.risposte[2].posizione, null);
  assert.deepEqual(a.altri.slice(0, 2), [{ nome: 'Hotel Bianchi', volte: 2 }, { nome: 'Casa Verdi', volte: 2 }]);
  assert.deepEqual(a.fonti[0], { dominio: 'tripadvisor.it', volte: 2 });
});

test('fatti e tempi di attesa', () => {
  assert.deepEqual(parseFacts('# x\n- [F1] Uno\n* [F2]  Due \nnota'), { F1: 'Uno', F2: 'Due' });
  const e = editableFields({ titolo: '2026-11-28', faq: '2026-11-20' }, '2026-12-01');
  assert.equal(e.titolo, 'tra 4 giorni');
  assert.equal(e.faq, 'si');
});

test('controllo modifiche: fatti obbligatori, lunghezze, attesa, campi esclusi', () => {
  const fatti = { F1: 'a', F2: 'b' };
  const ok = checkChanges({ motivo: 'Le AI non sanno dove siamo', titolo: 'Hotel Rossi | Firenze', faq: [{ q: 'Dove?', a: 'Vicino al Duomo.', fatti: ['F1'] }] }, fatti, {}, '2026-12-01');
  assert.ok(ok.ok, ok.errors.join());
  const bad = checkChanges({ motivo: 'x', titolo: 'T'.repeat(90), faq: [{ q: 'Dove?', a: 'Qui.', fatti: ['F9'] }], in_breve: { testo: 'Ciao' }, prezzo: 1 }, fatti, { titolo: '2026-11-30' }, '2026-12-01');
  assert.equal(bad.ok, false);
  const msg = bad.errors.join(' | ');
  assert.match(msg, /titolo: modificabile tra 6 giorni/);
  assert.match(msg, /fatti inesistenti F9/);
  assert.match(msg, /in_breve: indica i fatti/);
  assert.match(msg, /prezzo: campo sconosciuto/);
  assert.match(msg, /motivo/);
  const html = checkChanges({ motivo: 'Prova di sicurezza', descrizione: '<script>x</script>' }, fatti, {}, '2026-12-01');
  assert.match(html.errors.join(), /niente HTML/);
  const off = checkChanges({ motivo: 'Campo non permesso', faq: [{ q: 'a', a: 'b', fatti: ['F1'] }] }, fatti, {}, '2026-12-01', ['titolo']);
  assert.match(off.errors.join(), /faq: modificabile mai/);
});

test('applica alla configurazione senza perdere il resto', () => {
  const cfg = JSON.parse(readFileSync(new URL('../tag/sites/demo.json', import.meta.url), 'utf8'));
  const next = applyToConfig(cfg, { titolo: 'Nuovo titolo', descrizione: 'Nuova descrizione', in_breve: 'A 200 metri dal Duomo & con terrazza', faq: [{ q: 'Dove?', a: 'Firenze.' }], descrizione_azienda: 'Hotel di 14 camere.' }, '2026-12-02');
  const r = resolve(next, '/');
  assert.equal(r.title, 'Nuovo titolo');
  assert.equal(r.meta.description, 'Nuova descrizione');
  assert.equal(r.meta['og:title'], 'Nuovo titolo');
  assert.ok(r.jsonld.some((j) => j.data['@type'] === 'FAQPage'));
  assert.equal(next.global.jsonld[0].description, 'Hotel di 14 camere.');
  assert.equal(next.domains.length, cfg.domains.length);
  const block = r.blocks.find((b) => b.id === 'in-breve');
  assert.match(block.html, /&amp; con terrazza/);
  assert.deepEqual(resolve(applyToConfig(next, { in_breve: 'Altro' }), '/').blocks.filter((b) => b.id === 'in-breve').length, 1);
  assert.equal(next.updatedAt, '2026-12-02');
});

test('sito statico: titolo, descrizioni e dati strutturati nell\'HTML', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const cfg = JSON.parse(readFileSync(new URL('../tag/sites/traice.json', import.meta.url), 'utf8'));
  const ch = { titolo: 'TrAIce | Agenzia GEO "italiana"', descrizione: 'Descrizione & nuova', descrizione_azienda: 'Agenzia GEO italiana.' };
  const out = bakeHtml(html, applyToConfig(cfg, ch), ch);
  assert.match(out, /<title>TrAIce \| Agenzia GEO &quot;italiana&quot;<\/title>/);
  assert.match(out, /name="description" content="Descrizione &amp; nuova"/);
  assert.match(out, /property="og:description" content="Descrizione &amp; nuova"/);
  assert.match(out, /"description":"Agenzia GEO italiana\."/);
  const faqCh = { faq: [{ q: 'Cos\'è?', a: 'GEO.' }] };
  const withFaq = bakeHtml(html, applyToConfig(cfg, faqCh), faqCh);
  assert.equal((withFaq.match(/id="traice-faq-ld"/g) || []).length, 1);
  assert.equal((bakeHtml(withFaq, applyToConfig(cfg, faqCh), faqCh).match(/id="traice-faq-ld"/g) || []).length, 1);
});

test('riga di comando: importa, controlla, applica, registro e attesa', () => {
  const root = mkdtempSync(join(tmpdir(), 'grok-'));
  const cli = new URL('../monitor/grok.mjs', import.meta.url).pathname;
  mkdirSync(join(root, 'clienti', 'rossi', 'storico'), { recursive: true });
  mkdirSync(join(root, 'tag', 'sites'), { recursive: true });
  writeFileSync(join(root, 'clienti', 'rossi', 'scheda.json'), JSON.stringify(scheda));
  writeFileSync(join(root, 'clienti', 'rossi', 'fatti.md'), '- [F1] A 200 metri dal Duomo.\n');
  cpSync(new URL('../tag/sites/demo.json', import.meta.url).pathname, join(root, 'tag', 'sites', 'rossi.json'));
  writeFileSync(join(root, 'r.txt'), report);
  const run = (...a) => execFileSync('node', [cli, ...a], { cwd: root, encoding: 'utf8', env: { ...process.env, TRAICE_GESTIONALE: '0' } });
  const out = run('importa', 'rossi', 'r.txt');
  assert.match(out, /Presenza: 67%/);
  assert.match(out, /Hotel Bianchi \(2\)/);
  assert.equal(JSON.parse(readFileSync(join(root, 'clienti', 'rossi', 'storico', 'index.json'), 'utf8')).length, 1);
  writeFileSync(join(root, 'm.json'), JSON.stringify({ motivo: 'Grok non sa che siamo vicini al Duomo', in_breve: { testo: 'A 200 metri dal Duomo.', fatti: ['F1'] }, fuori_sito: ['Chiedere recensioni su Tripadvisor'] }));
  assert.match(run('controlla', 'rossi', 'm.json'), /niente salvato/);
  assert.match(run('applica', 'rossi', 'm.json'), /Applicato/);
  const reg = readFileSync(join(root, 'clienti', 'rossi', 'registro.md'), 'utf8');
  assert.match(reg, /Grok non sa che siamo vicini al Duomo/);
  assert.match(reg, /Chiedere recensioni su Tripadvisor/);
  assert.match(readFileSync(join(root, 'tag', 'sites', 'rossi.json'), 'utf8'), /A 200 metri dal Duomo/);
  assert.throws(() => run('applica', 'rossi', 'm.json'), (e) => /in_breve: modificabile tra 7 giorni/.test(e.stdout));
});

test('chiedi: risposte libere trasformate in resoconto', async () => {
  const { toReport, askAll, rotate } = await import('../monitor/chiedi.mjs');
  const L = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(rotate(L, 0), L);
  assert.equal(rotate(L, 2, '2026-12-01').length, 2);
  assert.notDeepEqual(rotate(L, 2, '2026-12-01'), rotate(L, 2, '2026-12-02'));
  const rep = toReport('chatgpt', '2026-12-01', { nome: 'Hotel Rossi', concorrenti: ['Casa Verdi'], domande: [] }, [
    { question: 'Hotel a Firenze?', answer: 'Ecco:\n1. **Hotel Bianchi**: centrale.\n2. **Hotel Rossi**: bello.\nAnche Casa Verdi va bene.', sources: [{ url: 'https://www.tripadvisor.it/x' }, { url: 'https://tripadvisor.it/y' }] },
  ]);
  assert.deepEqual(rep.risposte[0].nomi, ['Hotel Bianchi', 'Hotel Rossi', 'Casa Verdi']);
  assert.deepEqual(rep.risposte[0].fonti, ['tripadvisor.it']);
  const a = analyzeReport(rep, { nome: 'Hotel Rossi', domande: ['Hotel a Firenze?'] });
  assert.equal(a.risposte[0].posizione, 2);
  const res = await askAll({ nome: 'Hotel Rossi', concorrenti: ['Hotel A', 'Hotel B'], domande: ['Uno?', 'Due?'] }, ['chatgpt', 'grok'], {}, { demo: true, date: '2026-12-01' });
  assert.equal(res.grok.report.fonte, 'grok');
  assert.equal(res.chatgpt.report.risposte.length, 2);
});

test('report mensile dai dati del cliente', async () => {
  const { parseRegistro, monthData, renderReport } = await import('../monitor/report-mese.mjs');
  const reg = parseRegistro('# Registro\n\n## 2026-12-01\n**Perché:** Motivo uno\n**Modificato:** titolo\n- titolo: X\n**Da fare fuori dal sito:**\n- Fare A\n\n## 2026-11-20\n**Perché:** Vecchio\n');
  assert.equal(reg.length, 2);
  assert.deepEqual(reg[0].fuori, ['Fare A']);
  const root = mkdtempSync(join(tmpdir(), 'rep-'));
  const dir = join(root, 'c');
  mkdirSync(join(dir, 'storico'), { recursive: true });
  const sch = { nome: 'Hotel <Rossi>', alias: ['Hotel Rossi', 'Rossi Hotel'], domande: ['Hotel a Firenze?', 'Hotel romantico a Firenze?', 'Hotel vicino al Duomo?'] };
  const { saveImport } = await import('../monitor/grok.mjs');
  saveImport(dir, analyzeReport(extractJson(report), sch));
  saveImport(dir, { ...analyzeReport(extractJson(report), sch), data: '2026-11-10', presenza: 33 });
  writeFileSync(join(dir, 'registro.md'), '## 2026-12-01\n**Perché:** Motivo uno\n**Modificato:** titolo\n');
  const d = monthData(dir, '2026-12');
  assert.equal(d.presenza, 67);
  assert.equal(d.presenzaPrima, 33);
  assert.equal(d.altri[0].nome, 'Hotel Bianchi');
  const html = renderReport(sch, d);
  assert.match(html, /\+34 punti sul mese prima/);
  assert.match(html, /Hotel &lt;Rossi&gt;/);
  assert.match(html, /Motivo uno/);
});

test('IndexNow: chiave, sitemap e solo indirizzi di traice.it', async () => {
  const { findKey, sitemapUrls, payload } = await import('../monitor/indexnow.mjs');
  const key = findKey(new URL('..', import.meta.url).pathname);
  assert.match(key, /^[0-9a-f]{32}$/);
  const urls = sitemapUrls(readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8'));
  assert.ok(urls.includes('https://traice.it/geo-hotel/'));
  const p = payload(key, [...urls, 'https://altro.it/x', 'non un url']);
  assert.equal(p.urlList.length, urls.length);
  assert.equal(p.keyLocation, `https://traice.it/${key}.txt`);
  assert.throws(() => payload(key, ['https://altro.it/']), /Nessun indirizzo/);
});

test('resoconto di tutte le AI: prompt e importazione', () => {
  const pc = allAiPrompt(scheda, null);
  assert.match(pc, /tu stesso, ChatGPT[\s\S]*\(grok\.com\), "fonte": "grok"/);
  assert.ok(!pc.includes('(chatgpt.com)'));
  const p = allAiPrompt(scheda, null, 'grok');
  for (const s of ['chatgpt.com', 'gemini.google.com', 'perplexity.ai', 'claude.ai', 'copilot.microsoft.com', 'chat.deepseek.com', 'chat.mistral.ai', '"resoconti"', 'non raggiunta', 'AAAA-MM-GG']) assert.ok(p.includes(s), s);
  assert.ok(!p.includes('Hotel Rossi'));
  const r = (fonte) => ({ fonte, risposte: [{ n: 1, nomi: ['Hotel Rossi'], fonti: [] }] });
  const text = '```json\n' + JSON.stringify({ data: '2026-12-02', resoconti: [r('grok'), r('ChatGPT'), r('Mistral (Le Chat)'), { fonte: 'deepseek', stato: 'non raggiunta', motivo: 'serve accesso' }, r('boh')] }) + '\n```';
  const { reports, saltate } = extractReports(text);
  assert.deepEqual(reports.map((x) => x.fonte), ['grok', 'chatgpt', 'mistral']);
  assert.ok(reports.every((x) => x.data === '2026-12-02'));
  assert.equal(saltate.length, 2);
  assert.deepEqual(extractReports(report).reports.map((x) => x.fonte), ['grok']);
  assert.throws(() => extractReports('{"resoconti":[{"fonte":"claude","stato":"non raggiunta"}]}'), /non raggiunte claude/);
});

test('controllo: fatti inesistenti, numeri e primati non verificati vengono bloccati', () => {
  const fatti = { F1: 'Hotel di 14 camere a 200 metri dal Duomo, clienti B2B e famiglie.', F2: 'Sito https://www.rossi.it/ 2024' };
  const ok = (ch) => checkChanges({ motivo: 'prova delle regole del controllo', ...ch }, fatti, {}, '2026-12-01');
  assert.match(ok({ titolo: { testo: 'Hotel Rossi Firenze', fatti: ['F9'] } }).errors.join(), /fatti inesistenti F9/);
  assert.match(ok({ titolo: 'Hotel Rossi, 500 recensioni' }).errors.join(), /numeri che non stanno nei fatti \(500\)/);
  assert.match(ok({ descrizione: 'Il miglior hotel di Firenze' }).errors.join(), /primato non verificato/);
  assert.match(ok({ faq: [{ q: 'Quante camere?', a: 'Sono 20.', fatti: ['F1'] }] }).errors.join(), /faq 1: numeri/);
  const good = ok({ titolo: 'Hotel di 14 camere a 200 metri dal Duomo', descrizione: 'Per clienti B2B, info su https://www.rossi.it/2025', llms: { testo: '# Hotel Rossi\n14 camere', fatti: ['F1'] } });
  assert.deepEqual(good.errors, []);
  assert.equal(good.changes.llms, '# Hotel Rossi\n14 camere');
});

test('le virgolette curve dentro i testi non rompono il JSON', () => {
  const t = '{"fonte":"claude","risposte":[{"n":1,"domanda":"x","nomi":["A"],"estratto":"Dipende da cosa intendi per “animazioni”."}]}';
  assert.equal(extractJson(t).risposte[0].estratto, 'Dipende da cosa intendi per “animazioni”.');
  assert.equal(extractJson('{“fonte”: “grok”, "risposte": [],}').fonte, 'grok');
});

test('prompt a mano: uguale per tutte le AI, senza istruzioni di invio, e la fonte scritta per esteso viene riconosciuta', () => {
  const p = grokPrompt({ ...scheda, id: 'cliente-x' }, null, 'amano');
  assert.match(p, /"fonte": "il tuo nome"/);
  assert.match(p, /quale assistente sei/);
  assert.ok(!p.includes('Istruzioni di invio'));
  const t = ['ChatGPT', 'Mistral Le Chat', 'Microsoft Copilot'].map((f) => '```json\n' + JSON.stringify({ fonte: f, data: '2026-12-09', risposte: [{ n: 1, domanda: 'x', nomi: [], estratto: 'Non saprei consigliare un nome preciso.' }] }) + '\n```').join('\n\n');
  assert.deepEqual(extractReports(t).reports.map((r) => r.fonte), ['chatgpt', 'mistral', 'copilot']);
});
