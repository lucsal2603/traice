/* TrAIce: analisi di una risposta di un assistente AI.
   Dice se il cliente è citato, in che posizione rispetto ai concorrenti,
   e quali fonti (siti) l'assistente ha usato. Funzioni pure, senza rete. */

/** Minuscole, senza accenti, apostrofi e spazi uniformi. */
export function normalize(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[‐-―]/g, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Posizione (indice nel testo) della prima citazione di uno dei nomi, o -1. */
export function firstMention(text, names) {
  const t = normalize(text);
  let best = -1;
  for (const raw of names || []) {
    const n = normalize(raw).trim();
    if (n.length < 2) continue;
    // il nome deve essere una parola intera: "Vieri" non vale dentro "Vieriani"
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(n).replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`, 'u');
    const m = re.exec(t);
    if (m && (best === -1 || m.index < best)) best = m.index;
  }
  return best;
}

/**
 * @param {string} answer   testo della risposta
 * @param {string[]} brand  nomi del cliente (es. ["Palazzo Vieri", "Hotel Palazzo Vieri"])
 * @param {{name:string, aliases?:string[]}[]} competitors
 * @returns {{mentioned:boolean, position:number|null, competitors:{name:string, position:number}[]}}
 */
export function analyzeAnswer(answer, brand, competitors = []) {
  const found = [];
  const b = firstMention(answer, brand);
  if (b >= 0) found.push({ key: 'brand', idx: b });
  for (const c of competitors) {
    const i = firstMention(answer, [c.name, ...(c.aliases || [])]);
    if (i >= 0) found.push({ key: c.name, idx: i });
  }
  found.sort((x, y) => x.idx - y.idx);
  const rank = new Map(found.map((f, i) => [f.key, i + 1]));
  return {
    mentioned: rank.has('brand'),
    position: rank.get('brand') ?? null,
    competitors: found.filter((f) => f.key !== 'brand').map((f) => ({ name: f.key, position: rank.get(f.key) })),
  };
}

/** URL citati nel testo (se l'assistente non li restituisce a parte). */
export function urlsInText(text) {
  const out = new Set();
  for (const m of String(text || '').matchAll(/https?:\/\/[^\s)\]}>"']+/g)) out.add(m[0].replace(/[.,;:]+$/, ''));
  return [...out];
}

/** Dominio leggibile di una fonte: "https://www.tripadvisor.it/x" -> "tripadvisor.it". */
export function sourceDomain(source) {
  const url = typeof source === 'string' ? source : source && (source.url || source.uri);
  const title = source && typeof source === 'object' ? source.title : '';
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    // Gemini restituisce link di reindirizzamento: il dominio vero è nel titolo
    if (/vertexaisearch|googleusercontent/.test(host) && title) return String(title).replace(/^www\./, '').toLowerCase();
    return host;
  } catch (e) {
    return title ? String(title).toLowerCase() : null;
  }
}

/* ---------- Nomi consigliati in una risposta ----------
   Per le analisi gratuite non conosciamo i concorrenti: li ricaviamo dalle
   risposte stesse (voci di elenco e nomi in grassetto). */
const NOT_NAMES = new Set(['posizione', 'prezzo', 'prezzi', 'perche', 'pro', 'contro', 'nota', 'note', 'consiglio', 'consigli', 'vantaggi', 'svantaggi', 'indirizzo', 'contatti', 'orari', 'servizi', 'recensioni', 'punti di forza', 'ideale per', 'in sintesi', 'conclusione', 'riepilogo', 'fonti', 'cosa considerare', 'suggerimento', 'atmosfera', 'colazione', 'camere', 'zona', 'posizione centrale']);

function cleanName(raw) {
  let s = String(raw).replace(/\*\*|__|`|\[|\]\([^)]*\)/g, '').replace(/\[\d+\]/g, '').trim();
  s = s.split(/\s[–—-]\s|:\s|\s\(|,\s(?=[a-zà-ù])/)[0].trim().replace(/[.:;,]+$/, '');
  return s;
}

export function extractNames(answer) {
  const found = [];
  const text = String(answer || '');
  for (const m of text.matchAll(/\*\*([^*\n]{2,70})\*\*/g)) found.push(m[1]);
  for (const m of text.matchAll(/^[ \t]*(?:\d{1,2}[.)]|[-*•])[ \t]+(.{2,90})$/gm)) found.push(m[1]);
  const out = [];
  const seen = new Set();
  for (const raw of found) {
    const name = cleanName(raw);
    const key = normalize(name);
    if (name.length < 3 || name.length > 60 || seen.has(key) || NOT_NAMES.has(key)) continue;
    if (!/^[A-ZÀ-Ý0-9"«']/.test(name)) continue;          // i nomi propri iniziano con la maiuscola
    if (name.split(/\s+/).length > 7) continue;            // una frase, non un nome
    seen.add(key);
    out.push(name);
  }
  return out;
}
