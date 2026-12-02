// TrAIce: controllo dei dati inviati dal tag (visita arrivata da un assistente AI).
// Separato dalla funzione per poterlo testare senza Supabase.

export const SOURCES = ['chatgpt', 'perplexity', 'gemini', 'copilot', 'claude', 'deepseek', 'grok', 'mistral', 'meta',
  'apple', 'bytedance', 'commoncrawl', 'duckduckgo', 'you', 'cohere', 'ai2', 'amazon'];
// visita = una persona arrivata da una risposta AI; contatto = quella persona ha telefonato, scritto o compilato un modulo (tag)
// utente, ricerca, addestramento = robot delle AI che leggono il sito (worker)
export const KINDS = ['visita', 'contatto', 'utente', 'ricerca', 'addestramento'];

/** Restituisce la riga da salvare, oppure null se i dati non sono validi. */
export function parseVisit(raw) {
  let body;
  try {
    body = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (e) {
    return null;
  }
  if (!body || typeof body !== 'object') return null;
  const site = String(body.site || '');
  const source = String(body.source || '');
  const kind = body.kind === undefined ? 'visita' : String(body.kind);
  if (!/^[a-z0-9-]{2,64}$/.test(site) || !SOURCES.includes(source) || !KINDS.includes(kind)) return null;
  let path = typeof body.path === 'string' ? body.path : '/';
  // per i contatti il tipo (telefono, email, whatsapp, modulo) viaggia dopo il #
  const what = kind === 'contatto' ? (path.split('#')[1] || '').replace(/[^a-z]/g, '').slice(0, 20) : '';
  path = path.split('?')[0].split('#')[0].slice(0, 300 - (what ? what.length + 1 : 0)) || '/';
  if (!path.startsWith('/')) path = '/' + path;
  if (what) path += '#' + what;
  return { site, source, kind, path };
}
