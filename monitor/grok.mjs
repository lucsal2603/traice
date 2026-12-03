#!/usr/bin/env node
/* TrAIce: GEO dei clienti con Grok, senza API.

   Il ciclo:
   1. `node monitor/grok.mjs prompt <id>`   stampa il prompt da dare a Grok (solo le domande,
                                             senza il nome del cliente, così Grok non lo favorisce)
   2. si incolla in chat il resoconto di Grok, che viene salvato in un file di testo
   3. `node monitor/grok.mjs importa <id> <file>`  legge il resoconto, calcola presenza,
                                             posizione, nomi consigliati e fonti, lo salva nello storico
   4. si decidono le modifiche (solo con i fatti verificati del cliente) e si scrivono in un file JSON
   5. `node monitor/grok.mjs applica <id> <file-modifiche.json>`  controlla e applica le modifiche
                                             alla configurazione GEO (tag/sites/<id>.json) e al registro
   Altri comandi: `stato <id>` (andamento e parti modificabili oggi), `controlla <id> <file>` (prova senza salvare).

   Cartella del cliente: clienti/<id>/
     scheda.json   nome, varianti del nome, città, settore, sito, concorrenti, domande
     fatti.md      fatti verificati, uno per riga: "- [F1] Testo del fatto"
     storico/      resoconti importati (un file per giorno) e index.json
     registro.md   ogni modifica fatta, con il motivo
     stato.json    quando è stata cambiata l'ultima volta ogni parte */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { normalize, firstMention } from './analyze.mjs';
import { resolve } from '../tag/src/core.mjs';

export const COOLDOWN_DAYS = 7;
export const FIELDS = ['titolo', 'descrizione', 'in_breve', 'descrizione_azienda', 'faq', 'llms'];
const LIMITS = { titolo: 70, descrizione: 170, in_breve: 220, descrizione_azienda: 300, faq_q: 160, faq_a: 450, faq_n: 8, llms: 4000 };

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000);

/* ---------- Dati del cliente ---------- */
export function clientDir(root, id) {
  if (!/^[a-z0-9-]{2,64}$/.test(id || '')) throw new Error(`Id cliente non valido: "${id}" (minuscole, numeri e trattini)`);
  return join(root, 'clienti', id);
}

export function loadClient(root, id) {
  const dir = clientDir(root, id);
  const scheda = JSON.parse(readFileSync(join(dir, 'scheda.json'), 'utf8'));
  const fatti = existsSync(join(dir, 'fatti.md')) ? parseFacts(readFileSync(join(dir, 'fatti.md'), 'utf8')) : {};
  const stato = existsSync(join(dir, 'stato.json')) ? JSON.parse(readFileSync(join(dir, 'stato.json'), 'utf8')) : {};
  return { dir, scheda, fatti, stato };
}

/** "- [F1] Testo" -> { F1: "Testo" } */
export function parseFacts(md) {
  const out = {};
  for (const m of String(md).matchAll(/^\s*[-*]\s*\[(F\d+)\]\s*(.+?)\s*$/gm)) out[m[1]] = m[2];
  return out;
}

/* ---------- 1. Prompt per Grok ---------- */
export const FONTI = ['grok', 'chatgpt', 'gemini', 'perplexity', 'claude', 'copilot', 'deepseek', 'mistral'];
// fonte 'amano': lo stesso testo per tutte le AI, incollato a mano da noi; l'AI scrive da sola chi è
export function grokPrompt(scheda, date = today(), fonte = 'grok') {
  const amano = fonte === 'amano';
  if (!FONTI.includes(fonte) && !amano) throw new Error(`Fonte sconosciuta: ${fonte} (${FONTI.join(', ')}, amano)`);
  const qs = scheda.domande.map((q, i) => `${i + 1}. ${q}`).join('\n');
  // date = null: prompt per un'attività programmata, la data la mette l'AI ogni volta
  const when = date || 'AAAA-MM-GG';
  const dateRule = date ? '' : '\n- in "data" metti la data di oggi nel formato AAAA-MM-GG;';
  const fonteRule = amano ? '\n- in "fonte" scrivi quale assistente sei, con una sola parola tra: chatgpt, gemini, perplexity, claude, copilot, deepseek, mistral, grok;' : '';
  const fine = amano
    ? '- non aggiungere altro testo oltre al blocco JSON.'
    : `- non aggiungere altro testo oltre al blocco JSON, salvo le istruzioni di invio che seguono.\n\n${invio(scheda)}`;
  return `Ti faccio ${scheda.domande.length} domande, come se te le facessero persone diverse in Italia oggi. Per ciascuna, pensa alla risposta che daresti davvero a una persona qualunque (usa la ricerca sul web se ti serve). Non favorire nessuno e non chiederti chi ha preparato le domande.

Domande:
${qs}

Non scrivere le risposte per esteso. Scrivi SOLO un blocco di codice JSON valido, esattamente in questo formato:

\`\`\`json
{
  "fonte": "${amano ? 'il tuo nome' : fonte}",
  "data": "${when}",
  "risposte": [
    {
      "n": 1,
      "domanda": "testo della domanda",
      "nomi": ["primo nome che consiglieresti", "secondo", "terzo"],
      "fonti": ["sito1.it", "sito2.com"],
      "estratto": "le prime due frasi della risposta che daresti"
    }
  ]
}
\`\`\`

Regole:
- una voce in "risposte" per ogni domanda, nello stesso ordine;${fonteRule}${dateRule}
- in "nomi" metti le attività o aziende che nomineresti, nell'ordine in cui le consiglieresti (al massimo 8); se non ne consiglieresti nessuna, lista vuota;
- in "fonti" metti i siti da cui prendi le informazioni (solo il dominio);
${fine}`;
}

export const NOMI_AI = { grok: 'Grok', chatgpt: 'ChatGPT', gemini: 'Gemini', perplexity: 'Perplexity', claude: 'Claude', copilot: 'Copilot', deepseek: 'DeepSeek', mistral: 'Mistral Le Chat' };
export const SITI_AI = { chatgpt: 'chatgpt.com', gemini: 'gemini.google.com', perplexity: 'perplexity.ai', claude: 'claude.ai', copilot: 'copilot.microsoft.com', deepseek: 'chat.deepseek.com', mistral: 'chat.mistral.ai' };

/** Codice neutro del cliente: nel prompt non deve comparire il nome, nemmeno nella riga di invio. */
export const codiceCliente = (id) => `GEO-${createHash('sha1').update(String(id)).digest('hex').slice(0, 5).toUpperCase()}`;

/** Dove va il messaggio di Grok: sempre a Claude, nella chat di TrAIce, con una prima riga che dice di cosa si tratta. */
export function invio(scheda) {
  const titolo = scheda.invio || `Resoconto Grok ${scheda.id ? codiceCliente(scheda.id) : '<codice>'}`;
  return `Istruzioni di invio: il messaggio che scrivi è per Claude, nella chat di TrAIce (è Claude che lo legge e fa il resto). Scrivi come prima riga "${titolo}" e subito sotto il blocco JSON, così è pronto da incollare in quella chat. Se hai un modo per mandarlo tu direttamente a quella chat, mandalo lì.`;
}

/** Prompt per l'AI "regista" che fa le domande a tutte le AI: risponde per sé e interroga le altre sui loro siti.
    Di base è ChatGPT (con la modalità agente); con regista = 'grok' è Grok, come all'inizio. */
export function allAiPrompt(scheda, date = today(), regista = 'chatgpt') {
  const siti = { grok: 'grok.com', ...SITI_AI };
  if (!siti[regista]) throw new Error(`Regista sconosciuto: ${regista} (${Object.keys(siti).join(', ')})`);
  const qs = scheda.domande.map((q, i) => `${i + 1}. ${q}`).join('\n');
  const when = date || 'AAAA-MM-GG';
  const altre = Object.entries(siti).filter(([k]) => k !== regista).map(([k, url]) => `- ${NOMI_AI[k] || k} (${url}), "fonte": "${k}"`).join('\n');
  return `Devi fare le stesse ${scheda.domande.length} domande a 8 assistenti AI e riportare cosa rispondono, come se te le facessero persone diverse in Italia oggi.

Domande:
${qs}

Gli assistenti:
- tu stesso, ${NOMI_AI[regista] || regista}: rispondi come risponderesti a una persona qualunque (usa la ricerca sul web se ti serve), "fonte": "${regista}"
${altre}

Come fare con gli altri 7:
- apri il loro sito, usa una chat nuova e temporanea (o senza accesso), senza memoria e senza istruzioni personalizzate;
- incolla una domanda alla volta, esattamente come è scritta, in una chat nuova per ogni domanda;
- non aggiungere niente alla domanda e non dire chi le ha preparate;
- riporta quello che l'assistente ha risposto davvero, non quello che pensi tu.
Se un assistente non è raggiungibile (accesso obbligatorio, blocco, errore), non inventare: segnalo come "non raggiunta".

Non scrivere le risposte per esteso. Scrivi SOLO un blocco di codice JSON valido, esattamente in questo formato:

\`\`\`json
{
  "data": "${when}",
  "resoconti": [
    {
      "fonte": "${regista}",
      "risposte": [
        {
          "n": 1,
          "domanda": "testo della domanda",
          "nomi": ["primo nome consigliato", "secondo", "terzo"],
          "fonti": ["sito1.it", "sito2.com"],
          "estratto": "le prime due frasi della risposta"
        }
      ]
    },
    { "fonte": "deepseek", "stato": "non raggiunta", "motivo": "serve l'accesso" }
  ]
}
\`\`\`

Regole:
- un elemento in "resoconti" per ognuno degli 8 assistenti, con la sua "fonte";
- in "risposte" una voce per ogni domanda, nello stesso ordine;${date ? '' : '\n- in "data" metti la data di oggi nel formato AAAA-MM-GG;'}
- in "nomi" le attività o aziende nominate nella risposta, nell'ordine in cui compaiono (al massimo 8); se non ne nomina nessuna, lista vuota;
- in "fonti" i siti citati nella risposta (solo il dominio);
- non aggiungere altro testo oltre al blocco JSON, salvo le istruzioni di invio che seguono.

${invio(scheda)}`;
}

/* ---------- 2-3. Importazione del resoconto ---------- */
/** Trova il JSON nel testo incollato (dentro ```json ... ``` o il primo oggetto { ... } completo). */
export function extractJson(text) {
  const s = String(text || '');
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = fenced ? [fenced[1]] : [];
  const start = s.indexOf('{');
  if (start >= 0) {
    let depth = 0; let inStr = false; let esc = false;
    for (let i = start; i < s.length; i++) {
      const ch = s[i];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) { candidates.push(s.slice(start, i + 1)); break; }
    }
  }
  for (const c of candidates) {
    // prima così com'è (le virgolette curve dentro i testi sono valide), poi con le correzioni per i JSON scritti male
    for (const fix of [(x) => x, (x) => x.replace(/,\s*([}\]])/g, '$1'), (x) => x.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')]) {
      try { return JSON.parse(fix(c)); } catch (e) { /* prova il prossimo */ }
    }
  }
  throw new Error('Nel resoconto non trovo un blocco JSON valido: chiedi a Grok di rispondere solo con il blocco JSON del formato richiesto.');
}

/** Tutti i resoconti nel testo: un JSON con "resoconti" (più AI) o uno o più resoconti singoli. */
// "[sito.it](https://sito.it)" o "https://www.sito.it/pagina" → "sito.it"
const linkDomain = (d) => {
  const t = String(d || '').trim();
  const md = t.match(/^\[([^\]]*)\]\(([^)]*)\)$/);
  const v = md ? (md[2] || md[1]) : t;
  return v.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
};

export function extractReports(text) {
  const s = String(text || '');
  const blocks = [...s.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((m) => m[1]);
  const objs = [];
  for (const b of blocks.length > 1 ? blocks : [s]) objs.push(extractJson(b.includes('{') ? b : s));
  const out = [];
  const saltate = [];
  for (const o of objs) {
    const list = Array.isArray(o.resoconti) ? o.resoconti : [o];
    for (const r of list) {
      const raw = String(r.fonte || 'grok').toLowerCase();
      const fonte = FONTI.includes(raw) ? raw : FONTI.find((f) => raw.includes(f)) || (raw.includes('le chat') ? 'mistral' : null);
      if (!fonte) { saltate.push(`${raw} (AI sconosciuta)`); continue; }
      // risposte vuote (l'AI non ha risposto a quella domanda): non contano, né come "nominato" né come "non nominato"
      const risposte = (Array.isArray(r.risposte) ? r.risposte : [])
        .filter((x) => x && ((Array.isArray(x.nomi) && x.nomi.length) || String(x.estratto || '').trim()))
        .map((x) => ({ ...x, fonti: (Array.isArray(x.fonti) ? x.fonti : []).map(linkDomain).filter(Boolean) }));
      if (!risposte.length) { saltate.push(`${fonte}${r.motivo ? ` (${r.motivo})` : ''}`); continue; }
      const vuote = (Array.isArray(r.risposte) ? r.risposte.length : 0) - risposte.length;
      if (vuote > 0) saltate.push(`${fonte}: ${vuote} domande senza risposta`);
      out.push({ ...r, risposte, fonte, data: r.data || o.data });
    }
  }
  if (!out.length) throw new Error(`Nel resoconto non ci sono risposte${saltate.length ? `: AI non raggiunte ${saltate.join(', ')}` : ''}`);
  return { reports: out, saltate };
}

const cleanDomain = (d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');

/** Analizza le risposte: il cliente è nominato? in che posizione? chi al posto suo? */
export function analyzeReport(report, scheda) {
  if (!report || !Array.isArray(report.risposte) || !report.risposte.length) throw new Error('Il resoconto non contiene risposte');
  const brand = [scheda.nome, ...(scheda.alias || [])];
  const risposte = report.risposte.map((r, i) => {
    const nomi = (Array.isArray(r.nomi) ? r.nomi : []).map((n) => String(n).trim()).filter(Boolean).slice(0, 12);
    const pos = nomi.findIndex((n) => firstMention(n, brand) >= 0 || brand.some((b) => firstMention(b, [n]) >= 0 && normalize(n).length > 3));
    const inEstratto = pos < 0 && firstMention(r.estratto || '', brand) >= 0;
    return {
      n: r.n || i + 1,
      domanda: String(r.domanda || scheda.domande[i] || '').trim(),
      nomi,
      citato: pos >= 0 || inEstratto,
      posizione: pos >= 0 ? pos + 1 : null,
      altri: nomi.filter((_, k) => k !== pos),
      fonti: (Array.isArray(r.fonti) ? r.fonti : []).map(cleanDomain).filter(Boolean),
      estratto: String(r.estratto || '').slice(0, 600),
    };
  });
  const cit = risposte.filter((r) => r.citato);
  const pos = cit.map((r) => r.posizione).filter(Boolean);
  const count = (lists) => {
    const m = new Map();
    for (const l of lists) for (const x of new Set(l.map((v) => normalize(v)))) m.set(x, (m.get(x) || 0) + 1);
    return m;
  };
  const display = new Map();
  for (const r of risposte) for (const n of r.altri) if (!display.has(normalize(n))) display.set(normalize(n), n);
  const altri = [...count(risposte.map((r) => r.altri))].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => ({ nome: display.get(k), volte: n }));
  const fonti = [...count(risposte.map((r) => r.fonti))].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => ({ dominio: k, volte: n }));
  return {
    fonte: FONTI.includes(String(report.fonte).toLowerCase()) ? String(report.fonte).toLowerCase() : 'grok',
    data: /^\d{4}-\d{2}-\d{2}$/.test(report.data || '') ? report.data : today(),
    presenza: Math.round((100 * cit.length) / risposte.length),
    posizione_media: pos.length ? Math.round((10 * pos.reduce((a, b) => a + b, 0)) / pos.length) / 10 : null,
    risposte,
    altri,
    fonti,
  };
}

export function saveImport(dir, analysis) {
  const sdir = join(dir, 'storico');
  mkdirSync(sdir, { recursive: true });
  // ogni controllo resta: un secondo resoconto della stessa AI nello stesso giorno va in un file a parte (-2, -3...)
  let file = `${analysis.data}-${analysis.fonte}.json`;
  for (let k = 2; existsSync(join(sdir, file)); k++) file = `${analysis.data}-${analysis.fonte}-${k}.json`;
  writeFileSync(join(sdir, file), JSON.stringify(analysis, null, 2) + '\n');
  const idxPath = join(sdir, 'index.json');
  const idx = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')) : [];
  const row = { data: analysis.data, fonte: analysis.fonte, presenza: analysis.presenza, posizione_media: analysis.posizione_media, domande: analysis.risposte.length, file };
  const next = [...idx, row].sort((a, b) => a.data.localeCompare(b.data));
  writeFileSync(idxPath, JSON.stringify(next, null, 2) + '\n');
  return next;
}

/* ---------- 4-5. Modifiche alla configurazione GEO ---------- */
/** Parti modificabili oggi: ognuna al massimo una volta ogni COOLDOWN_DAYS giorni. */
export function editableFields(stato, date = today()) {
  return Object.fromEntries(FIELDS.map((f) => {
    const last = stato[f];
    const wait = last ? COOLDOWN_DAYS - daysBetween(last, date) : 0;
    return [f, wait <= 0 ? 'si' : `tra ${wait} giorni`];
  }));
}

/** Controlla le modifiche proposte. Restituisce { ok, errors, changes } con solo i campi validi. */
/** Testo senza indirizzi web ed email, per controllare numeri e primati. */
function normalizeClaims(t) {
  return String(t || '').replace(/https?:\/\/\S+/g, ' ').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' ').replace(/\bwww\.\S+/g, ' ');
}

export function checkChanges(changes, fatti, stato, date = today(), campi = FIELDS) {
  const errors = [];
  const out = {};
  const can = editableFields(stato, date);
  for (const f of FIELDS) if (!campi.includes(f)) can[f] = 'mai per questo cliente';
  for (const k of Object.keys(changes)) if (!FIELDS.includes(k) && !['motivo', 'fuori_sito'].includes(k)) errors.push(`${k}: campo sconosciuto`);
  const factIds = new Set(Object.keys(fatti));
  const needFacts = (ids, where) => {
    const list = Array.isArray(ids) ? ids : [];
    if (!list.length) { errors.push(`${where}: indica i fatti usati (campo "fatti", es. ["F1"])`); return false; }
    const bad = list.filter((x) => !factIds.has(x));
    if (bad.length) { errors.push(`${where}: fatti inesistenti ${bad.join(', ')}`); return false; }
    return true;
  };
  // numeri e superlativi: si possono scrivere solo se stanno nei fatti
  const NUM = /(?<![\p{L}\d])\d+(?:[.,]\d+)*(?![\p{L}\d])/gu;
  const factText = normalizeClaims(Object.values(fatti).join(' '));
  const factNums = new Set(factText.match(NUM) || []);
  const claims = (s, where) => {
    const plain = normalizeClaims(s);
    const nums = plain.match(NUM) || [];
    const bad = [...new Set(nums.filter((n) => !factNums.has(n)))];
    if (bad.length) { errors.push(`${where}: numeri che non stanno nei fatti (${bad.join(', ')})`); return false; }
    const sup = plain.match(/\b(il|la|lo|i|le|gli) miglior[ei]?\b|\bnumero (1|uno)\b|\bn\. ?1\b|\bleader\b|\bgarantit[oaie]\b|\bgarantiamo\b/i);
    if (sup && !factText.toLowerCase().includes(sup[0].toLowerCase())) { errors.push(`${where}: "${sup[0]}" è una promessa o un primato non verificato`); return false; }
    return true;
  };
  const text = (f, max) => {
    const v = changes[f];
    if (v === undefined || v === null) return;
    if (can[f] !== 'si') { errors.push(`${f}: modificabile ${can[f]}`); return; }
    const s = String(v.testo ?? v).trim();
    if (!s) { errors.push(`${f}: testo vuoto`); return; }
    if (s.length > max) { errors.push(`${f}: troppo lungo (${s.length}/${max} caratteri)`); return; }
    if (/<[a-z/!]/i.test(s)) { errors.push(`${f}: niente HTML`); return; }
    // in_breve e descrizione_azienda devono sempre citare i fatti; titolo e descrizione, se li citano, devono esistere
    if ((['in_breve', 'descrizione_azienda'].includes(f) || v.fatti !== undefined) && !needFacts(v.fatti, f)) return;
    if (!claims(s, f)) return;
    out[f] = s;
  };
  text('titolo', LIMITS.titolo);
  text('descrizione', LIMITS.descrizione);
  text('in_breve', LIMITS.in_breve);
  text('descrizione_azienda', LIMITS.descrizione_azienda);
  if (changes.llms !== undefined && changes.llms !== null) {
    const v = changes.llms;
    const s = String(typeof v === 'object' ? v.testo ?? '' : v).trim();
    if (can.llms !== 'si') errors.push(`llms: modificabile ${can.llms}`);
    else if (!s) errors.push('llms: testo vuoto');
    else if (s.length > LIMITS.llms) errors.push('llms: troppo lungo');
    else if (typeof v === 'object' && v.fatti !== undefined && !needFacts(v.fatti, 'llms')) { /* errore già segnato */ }
    else if (claims(s, 'llms')) out.llms = s;
  }
  if (changes.faq !== undefined && changes.faq !== null) {
    if (can.faq !== 'si') errors.push(`faq: modificabile ${can.faq}`);
    else if (!Array.isArray(changes.faq) || changes.faq.length > LIMITS.faq_n) errors.push(`faq: da 1 a ${LIMITS.faq_n} domande`);
    else {
      const faq = [];
      changes.faq.forEach((x, i) => {
        const q = String(x.q || '').trim(); const a = String(x.a || '').trim();
        if (!q || !a) { errors.push(`faq ${i + 1}: domanda o risposta vuota`); return; }
        if (q.length > LIMITS.faq_q || a.length > LIMITS.faq_a) { errors.push(`faq ${i + 1}: troppo lunga`); return; }
        if (!needFacts(x.fatti, `faq ${i + 1}`)) return;
        if (!claims(`${q} ${a}`, `faq ${i + 1}`)) return;
        faq.push({ q, a });
      });
      if (faq.length && faq.length === changes.faq.length) out.faq = faq;
    }
  }
  if (!changes.motivo || String(changes.motivo).trim().length < 10) errors.push('motivo: spiega in una frase perché fai queste modifiche');
  return { ok: errors.length === 0 && Object.keys(out).length > 0, errors, changes: out };
}

/** Applica le modifiche valide alla configurazione (conserva tutto il resto). */
export function applyToConfig(cfg, ch, date = today()) {
  const c = JSON.parse(JSON.stringify(cfg));
  c.updatedAt = date;
  c.pages = c.pages || [];
  let home = c.pages.find((p) => p.match === '/' || (Array.isArray(p.match) && p.match.includes('/')));
  if (!home) { home = { match: '/' }; c.pages.unshift(home); }
  if (ch.titolo) { home.title = ch.titolo; home.meta = { ...(home.meta || {}), 'og:title': ch.titolo }; }
  if (ch.descrizione) home.meta = { ...(home.meta || {}), description: ch.descrizione, 'og:description': ch.descrizione };
  if (ch.faq) home.faq = ch.faq;
  if (ch.in_breve) {
    const esc = (s) => s.replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
    const blocks = (home.blocks || []).filter((b) => b.id !== 'in-breve');
    const prev = (home.blocks || []).find((b) => b.id === 'in-breve');
    blocks.unshift({ id: 'in-breve', target: (prev && prev.target) || 'main', position: (prev && prev.position) || 'afterbegin', html: `<p><strong>In breve:</strong> ${esc(ch.in_breve)}</p>` });
    home.blocks = blocks;
  }
  c.global = c.global || {};
  if (ch.llms) c.global.llms = ch.llms;
  if (ch.descrizione_azienda && Array.isArray(c.global.jsonld) && c.global.jsonld[0]) c.global.jsonld[0].description = ch.descrizione_azienda;
  return c;
}

/* ---------- Siti statici nostri (traice.it): le modifiche vanno anche nell'HTML ----------
   Così le leggono anche i bot che non eseguono JavaScript, senza tag né worker. */
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export function bakeHtml(html, cfg, ch) {
  const r = resolve(cfg, '/');
  let h = html;
  const setMeta = (key, prop, val) => {
    const re = new RegExp(`(<meta\\s+${prop}="${key}"\\s+content=")[^"]*(")`);
    if (re.test(h)) h = h.replace(re, (m, a, b) => a + attr(val) + b);
  };
  if (ch.titolo) {
    h = h.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${attr(ch.titolo)}</title>`);
    setMeta('og:title', 'property', ch.titolo);
  }
  if (ch.descrizione) { setMeta('description', 'name', ch.descrizione); setMeta('og:description', 'property', ch.descrizione); }
  if (ch.descrizione_azienda) {
    h = h.replace(/(<script type="application\/ld\+json">)(\{[^<]*"@type":"ProfessionalService"[^<]*\})(<\/script>)/, (m, a, json, c) => {
      const d = JSON.parse(json); d.description = ch.descrizione_azienda;
      return a + JSON.stringify(d).replace(/</g, '\\u003c') + c;
    });
  }
  if (ch.faq) {
    const faq = r.jsonld.find((j) => j.data['@type'] === 'FAQPage');
    const tag = `<script type="application/ld+json" id="traice-faq-ld">${JSON.stringify(faq.data).replace(/</g, '\\u003c')}</script>`;
    h = /<script type="application\/ld\+json" id="traice-faq-ld">[\s\S]*?<\/script>/.test(h)
      ? h.replace(/<script type="application\/ld\+json" id="traice-faq-ld">[\s\S]*?<\/script>/, () => tag)
      : h.replace(/(\n\s*)(<script>document\.documentElement)/, (m, sp, x) => `${sp}${tag}${sp}${x}`);
  }
  return h;
}
function bakeStatic(root, st, cfg, ch) {
  if (st.html) {
    const p = join(root, st.html);
    writeFileSync(p, bakeHtml(readFileSync(p, 'utf8'), cfg, ch));
  }
  if (st.llms && ch.llms) writeFileSync(join(root, st.llms), ch.llms.endsWith('\n') ? ch.llms : ch.llms + '\n');
  console.log(`Aggiornati anche i file del sito: ${[st.html, ch.llms && st.llms].filter(Boolean).join(', ')}`);
}

/* ---------- Riepilogo per la chat ---------- */
export function summaryText(scheda, analysis, history) {
  const prev = history.filter((h) => h.data < analysis.data && (h.fonte || 'grok') === analysis.fonte).slice(-1)[0];
  const delta = prev ? ` (prima: ${prev.presenza}% il ${prev.data})` : '';
  const lines = [
    `${scheda.nome}, resoconto ${analysis.fonte} del ${analysis.data}`,
    `Presenza: ${analysis.presenza}% delle risposte${delta}${analysis.posizione_media ? `, posizione media ${analysis.posizione_media}` : ''}`,
    `Consigliati al posto suo: ${analysis.altri.slice(0, 5).map((a) => `${a.nome} (${a.volte})`).join(', ') || 'nessuno'}`,
    `Fonti più usate: ${analysis.fonti.slice(0, 5).map((f) => `${f.dominio} (${f.volte})`).join(', ') || 'nessuna'}`,
    'Domande in cui non compare:',
    ...analysis.risposte.filter((r) => !r.citato).map((r) => `  - ${r.domanda}`),
  ];
  return lines.join('\n');
}

/* ---------- Riga di comando ---------- */
async function main() {
  const [cmd, id, file] = process.argv.slice(2);
  const root = process.cwd();
  if (cmd === 'codice') {
    // node monitor/grok.mjs codice GEO-XXXXX -> quale cliente è
    const ids = readdirSync(join(root, 'clienti')).filter((d) => !d.startsWith('_'));
    const hit = ids.find((x) => codiceCliente(x) === String(id).toUpperCase());
    console.log(hit || 'nessun cliente con questo codice');
    if (!id) console.log(ids.map((x) => `${codiceCliente(x)} ${x}`).join('\n'));
    return;
  }
  if (!cmd || !id) {
    console.log('Uso: node monitor/grok.mjs <prompt|importa|stato|controlla|applica> <id-cliente> [file | per prompt: tutte, grok, chatgpt, gemini, perplexity, claude, copilot, deepseek, mistral]');
    return;
  }
  const { dir, scheda, fatti, stato } = loadClient(root, id);
  const histPath = join(dir, 'storico', 'index.json');
  const history = existsSync(histPath) ? JSON.parse(readFileSync(histPath, 'utf8')) : [];

  if (cmd === 'prompt' && file === 'tutte') { const rg = (process.argv.find((a) => a.startsWith('--regista=')) || '--regista=chatgpt').split('=')[1]; console.log(allAiPrompt({ ...scheda, id }, process.argv.includes('--programmato') ? null : today(), rg)); return; }
  if (cmd === 'prompt') { console.log(grokPrompt({ ...scheda, id }, process.argv.includes('--programmato') ? null : today(), file && !file.startsWith('--') ? file : 'grok')); return; }

  if (cmd === 'importa') {
    if (!file) throw new Error('Indica il file con il resoconto di Grok');
    const { reports, saltate } = extractReports(readFileSync(file, 'utf8'));
    const done = [];
    for (const r of reports) {
      const analysis = analyzeReport(r, scheda);
      const hist = saveImport(dir, analysis);
      done.push(analysis);
      console.log(summaryText(scheda, analysis, hist) + '\n');
    }
    if (saltate.length) console.log(`AI non raggiunte: ${saltate.join(', ')}`);
    // tutto nel gestionale: le risposte di ogni AI e una riga negli interventi
    if (done.length) {
      const { saveToGestionale, rowsFromAnalysis } = await import('./gestionale.mjs');
      const per = done.map((a) => `${NOMI_AI[a.fonte] || a.fonte} ${a.presenza}%`).join(', ');
      try {
        const g = await saveToGestionale(
          { slug: id, name: scheda.nome, website: scheda.sito || null, brand_names: [scheda.nome, ...(scheda.alias || [])] },
          { rows: done.flatMap(rowsFromAnalysis), date: done[0].data, kind: 'resoconto', intervention: { kind: 'analisi', description: `Resoconto delle AI: ${per}.${saltate.length ? ` Non raggiunte: ${saltate.map((x) => x.split(' ')[0]).join(', ')}.` : ''}` } },
        );
        if (g) console.log(`Gestionale: ${g.results} risposte salvate.`);
      } catch (e) {
        console.log(`Gestionale: non salvato (${e.message})`);
      }
    }
    return;
  }

  if (cmd === 'stato') {
    console.log(`${scheda.nome}: modalità ${scheda.modalita || 'automatico'}`);
    console.log('Andamento:', history.map((h) => `${h.data} ${h.fonte} ${h.presenza}%`).join(' | ') || 'nessun resoconto');
    console.log('Fatti verificati:', Object.keys(fatti).length);
    console.log('Modificabili oggi:', Object.entries(editableFields(stato)).filter(([k]) => (scheda.campi || FIELDS).includes(k)).map(([k, v]) => `${k}: ${v}`).join(', '));
    return;
  }

  if (cmd === 'controlla' || cmd === 'applica') {
    if (!file) throw new Error('Indica il file JSON con le modifiche');
    const proposed = JSON.parse(readFileSync(file, 'utf8'));
    const res = checkChanges(proposed, fatti, stato, today(), scheda.campi || FIELDS);
    if (res.errors.length) console.log('Da correggere:\n' + res.errors.map((e) => `  - ${e}`).join('\n'));
    if (!res.ok) { process.exitCode = 1; return; }
    const cfgPath = join(root, 'tag', 'sites', `${id}.json`);
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    const next = applyToConfig(cfg, res.changes);
    const r = resolve(next, '/');
    console.log(`Anteprima home: titolo "${r.title || '(invariato)'}", ${r.jsonld.length} blocchi di dati strutturati, ${r.blocks.length} blocchi di testo`);
    if (cmd === 'controlla') { console.log('Controllo superato: niente salvato.'); return; }
    if ((scheda.modalita || 'automatico') !== 'automatico') {
      mkdirSync(join(dir, 'proposte'), { recursive: true });
      writeFileSync(join(dir, 'proposte', `${today()}.json`), JSON.stringify(proposed, null, 2) + '\n');
      console.log('Modalità "proposta": modifiche salvate in proposte/, non applicate al sito.');
      return;
    }
    writeFileSync(cfgPath, JSON.stringify(next, null, 2) + '\n');
    if (scheda.statico) bakeStatic(root, scheda.statico, next, res.changes);
    const d = today();
    for (const f of Object.keys(res.changes)) stato[f] = d;
    writeFileSync(join(dir, 'stato.json'), JSON.stringify(stato, null, 2) + '\n');
    const entry = [`\n## ${d}`, `**Perché:** ${String(proposed.motivo).trim()}`, `**Modificato:** ${Object.keys(res.changes).join(', ')}`,
      ...Object.entries(res.changes).filter(([k]) => k !== 'faq' && k !== 'llms').map(([k, v]) => `- ${k}: ${v}`),
      ...(res.changes.faq ? [`- faq: ${res.changes.faq.length} domande (${res.changes.faq.map((x) => x.q).join(' / ')})`] : []),
      ...(Array.isArray(proposed.fuori_sito) && proposed.fuori_sito.length ? ['**Da fare fuori dal sito:**', ...proposed.fuori_sito.map((x) => `- ${x}`)] : []), ''];
    if (!existsSync(join(dir, 'registro.md'))) writeFileSync(join(dir, 'registro.md'), `# Registro GEO: ${scheda.nome}\n`);
    appendFileSync(join(dir, 'registro.md'), entry.join('\n'));
    console.log(`Applicato a tag/sites/${id}.json e registrato. Il sito si aggiorna dopo la pubblicazione (pochi minuti).`);
    return;
  }
  throw new Error(`Comando sconosciuto: ${cmd}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
