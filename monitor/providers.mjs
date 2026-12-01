/* TrAIce: come si interroga ogni assistente AI.
   Ogni funzione riceve la domanda e restituisce { answer, sources, model }.
   I modelli si cambiano con le variabili d'ambiente, senza toccare il codice:
   i nomi dei modelli cambiano spesso, verificate quelli attuali nella
   documentazione di ciascun fornitore. */
import { urlsInText } from './analyze.mjs';

const SYSTEM = 'Rispondi come faresti a una persona in Italia che ti chiede un consiglio. Se fai dei nomi, indica i motivi della scelta.';

async function post(url, headers, body, timeoutMs = 90000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

/** ChatGPT (API Responses di OpenAI, con ricerca web come nell'app). */
async function chatgpt(question, env) {
  const model = env.OPENAI_MODEL || 'gpt-5-mini';
  const data = await post('https://api.openai.com/v1/responses', { authorization: `Bearer ${env.OPENAI_API_KEY}` }, {
    model,
    instructions: SYSTEM,
    input: question,
    tools: [{ type: 'web_search' }],
  });
  const parts = [];
  const sources = [];
  for (const item of data.output || []) {
    if (item.type !== 'message') continue;
    for (const c of item.content || []) {
      if (c.type === 'output_text') {
        parts.push(c.text);
        for (const a of c.annotations || []) if (a.type === 'url_citation' && a.url) sources.push({ url: a.url, title: a.title || '' });
      }
    }
  }
  const answer = parts.join('\n').trim() || data.output_text || '';
  return { answer, sources: sources.length ? sources : urlsInText(answer).map((url) => ({ url })), model };
}

/** Perplexity (API Sonar, cerca sempre sul web). */
async function perplexity(question, env) {
  const model = env.PERPLEXITY_MODEL || 'sonar';
  const data = await post('https://api.perplexity.ai/chat/completions', { authorization: `Bearer ${env.PERPLEXITY_API_KEY}` }, {
    model,
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: question }],
  });
  const answer = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  const list = (data.search_results && data.search_results.map((s) => ({ url: s.url, title: s.title || '' }))) || (data.citations || []).map((url) => ({ url }));
  return { answer, sources: list, model };
}

/** Gemini (API di Google, con la ricerca Google attiva). */
async function gemini(question, env) {
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { 'x-goog-api-key': env.GEMINI_API_KEY }, {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: question }] }],
    tools: [{ google_search: {} }],
  });
  const cand = (data.candidates && data.candidates[0]) || {};
  const answer = ((cand.content && cand.content.parts) || []).map((p) => p.text || '').join('').trim();
  const chunks = (cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || [];
  const sources = chunks.filter((c) => c.web).map((c) => ({ url: c.web.uri, title: c.web.title || '' }));
  return { answer, sources, model };
}

/** Grok (API di xAI, compatibile con le Responses di OpenAI, con ricerca web).
    Da verificare alla prima chiamata vera: nomi dei modelli e degli strumenti di xAI cambiano spesso. */
async function grok(question, env) {
  const model = env.XAI_MODEL || 'grok-4';
  const data = await post('https://api.x.ai/v1/responses', { authorization: `Bearer ${env.XAI_API_KEY}` }, {
    model,
    instructions: SYSTEM,
    input: question,
    tools: [{ type: 'web_search' }],
  });
  const parts = [];
  const sources = [];
  for (const item of data.output || []) {
    if (item.type !== 'message') continue;
    for (const c of item.content || []) {
      if (c.type !== 'output_text') continue;
      parts.push(c.text);
      for (const a of c.annotations || []) if (a.url) sources.push({ url: a.url, title: a.title || '' });
    }
  }
  const answer = parts.join('\n').trim() || data.output_text || '';
  const cited = (data.citations || []).map((u) => ({ url: typeof u === 'string' ? u : u.url }));
  return { answer, sources: sources.length ? sources : cited.length ? cited : urlsInText(answer).map((url) => ({ url })), model };
}

/** Assistente finto per prove e demo: nessuna chiamata in rete. */
async function demo(question, env, ctx = {}) {
  const names = [...(ctx.competitors || []).map((c) => c.name)];
  const seed = [...question].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  if (ctx.brand && ctx.brand[0] && seed % 3 !== 0) names.splice(seed % (names.length + 1), 0, ctx.brand[0]);
  const answer = `Ecco alcune opzioni:\n${names.slice(0, 3).map((n, i) => `${i + 1}. ${n}: molto apprezzato nelle recensioni.`).join('\n')}`;
  return { answer, sources: [{ url: 'https://www.tripadvisor.it/esempio' }, { url: 'https://www.esempio.it/' }], model: 'demo' };
}

export const ENGINES = {
  chatgpt: { ask: chatgpt, key: 'OPENAI_API_KEY', label: 'ChatGPT' },
  perplexity: { ask: perplexity, key: 'PERPLEXITY_API_KEY', label: 'Perplexity' },
  gemini: { ask: gemini, key: 'GEMINI_API_KEY', label: 'Gemini' },
  grok: { ask: grok, key: 'XAI_API_KEY', label: 'Grok' },
};

export { demo as demoProvider };

/** Assistenti utilizzabili: quelli di cui c'è la chiave API. */
export function enabledEngines(env) {
  const only = (env.TRAICE_ENGINES || '').split(',').map((s) => s.trim()).filter(Boolean);
  return Object.entries(ENGINES)
    .filter(([id, e]) => env[e.key] && (!only.length || only.includes(id)))
    .map(([id]) => id);
}
