// TrAIce: controllo dei dati inviati dal tag (visita arrivata da un assistente AI).
// Separato dalla funzione per poterlo testare senza Supabase.

export const SOURCES = ['chatgpt', 'perplexity', 'gemini', 'copilot', 'claude', 'deepseek', 'grok', 'mistral'];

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
  if (!/^[a-z0-9-]{2,64}$/.test(site) || !SOURCES.includes(source)) return null;
  let path = typeof body.path === 'string' ? body.path : '/';
  path = path.split('?')[0].split('#')[0].slice(0, 300) || '/';
  if (!path.startsWith('/')) path = '/' + path;
  return { site, source, path };
}
