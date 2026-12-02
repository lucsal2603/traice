/* TrAIce GEO — logica comune
   Usata dal tag nel browser e dal worker Cloudflare. Funzioni pure, senza DOM:
   leggono la configurazione di un sito e calcolano cosa applicare a una pagina. */

export const VERSION = '1.0.0';

// Dove arrivano visite, contatti e robot delle AI: la funzione ai-visit del progetto Supabase di TrAIce.
// Vale per tutti i siti senza configurarla; una configurazione può indicarne un'altra, o "beacon": false per spegnerla.
export const DEFAULT_BEACON = 'https://qpqiiqpkfgqnlagehfvc.supabase.co/functions/v1/ai-visit';
export function beaconUrl(cfg) {
  if (!cfg || cfg.beacon === false) return null;
  return typeof cfg.beacon === 'string' && /^https:\/\//.test(cfg.beacon) ? cfg.beacon : DEFAULT_BEACON;
}

/** Percorso normalizzato: sempre con "/" iniziale, senza "/" finale (tranne la home), senza query. */
export function normalizePath(p) {
  let path = String(p || '/').split('#')[0].split('?')[0];
  if (!path.startsWith('/')) path = '/' + path;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path.toLowerCase();
}

/** "/" = solo la home, "/camere/*" = tutto sotto /camere, "*" = tutte le pagine. */
export function matchPath(pattern, path) {
  const target = normalizePath(path);
  const pats = Array.isArray(pattern) ? pattern : [pattern];
  return pats.some((raw) => {
    if (raw === '*') return true;
    const pat = normalizePath(raw);
    if (!pat.includes('*')) return pat === target;
    const re = new RegExp('^' + pat.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    // "/camere/*" vale anche per "/camere"
    return re.test(target) || (pat.endsWith('/*') && target === (pat.slice(0, -2) || '/'));
  });
}

/** Il dominio della pagina è tra quelli autorizzati nella configurazione? */
export function domainAllowed(config, hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  const list = (config && config.domains) || [];
  if (!list.length) return false;
  return list.some((d) => {
    const dom = String(d).toLowerCase().replace(/^www\./, '');
    return host === dom || host.endsWith('.' + dom);
  });
}

/** Unisce le regole globali con quelle delle pagine che corrispondono al percorso. */
export function resolve(config, path) {
  const out = { title: null, meta: {}, jsonld: [], blocks: [], replace: [], faq: [] };
  if (!config || config.version !== 1) return out;
  const layers = [config.global || {}].concat((config.pages || []).filter((p) => p && matchPath(p.match || '', path)));
  for (const l of layers) {
    if (typeof l.title === 'string' && l.title.trim()) out.title = l.title.trim();
    if (l.meta && typeof l.meta === 'object') {
      for (const [k, v] of Object.entries(l.meta)) if (typeof v === 'string') out.meta[k.toLowerCase()] = v;
    }
    if (Array.isArray(l.jsonld)) out.jsonld.push(...l.jsonld.filter((j) => j && typeof j === 'object'));
    if (Array.isArray(l.blocks)) out.blocks.push(...l.blocks.filter((b) => b && b.id && b.target));
    if (Array.isArray(l.replace)) out.replace.push(...l.replace.filter((r) => r && r.selector));
    if (Array.isArray(l.faq)) out.faq.push(...l.faq.filter((f) => f && f.q && f.a));
    if (l.faqBlock && l.faqBlock.target) out.faqBlock = l.faqBlock;
  }
  if (out.faq.length) {
    out.jsonld.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: out.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    });
    if (out.faqBlock) {
      out.blocks.push({ id: 'traice-faq', target: out.faqBlock.target, position: out.faqBlock.position || 'beforeend', html: faqHtml(out.faq, out.faqBlock.title) });
    }
  }
  // un id stabile per ogni blocco di dati strutturati, così le iniezioni sono idempotenti
  out.jsonld = out.jsonld.map((j, i) => ({ id: 'traice-ld-' + i, data: j }));
  return out;
}

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** JSON sicuro dentro <script type="application/ld+json">: niente "</script>" possibile. */
export function jsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function faqHtml(faq, title) {
  const items = faq.map((f) => `<h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p>`).join('');
  return `<section class="traice-faq">${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${items}</section>`;
}

/* ---------- Pulizia HTML ----------
   I blocchi di contenuto arrivano dalla nostra configurazione, ma li ripuliamo
   comunque: solo tag di testo, solo link sicuri, mai script o eventi. */
const ALLOWED = new Set(['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'a', 'br', 'section', 'div', 'span', 'blockquote', 'small', 'dl', 'dt', 'dd']);
const VOID = new Set(['br']);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'textarea', 'select', 'title']);
const SAFE_URL = /^(https?:|mailto:|tel:|\/|#|\.\.?\/)/i;

export function sanitizeHtml(input) {
  const html = String(input || '');
  const tagRe = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let out = '';
  let last = 0;
  let skip = null; // nome del tag di cui scartare tutto il contenuto
  const open = [];
  let m;
  while ((m = tagRe.exec(html))) {
    const text = html.slice(last, m.index);
    last = tagRe.lastIndex;
    if (!skip) out += text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (m[0].startsWith('<!--')) continue;
    const closing = m[1] === '/';
    const name = m[2].toLowerCase();
    if (skip) {
      if (closing && name === skip) skip = null;
      continue;
    }
    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing && !/\/\s*$/.test(m[3])) skip = name;
      continue;
    }
    if (!ALLOWED.has(name)) continue;
    if (closing) {
      const idx = open.lastIndexOf(name);
      if (idx === -1) continue;
      while (open.length > idx) out += `</${open.pop()}>`;
      continue;
    }
    let attrs = '';
    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_:.-]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let a;
    while ((a = attrRe.exec(m[3]))) {
      const an = a[1].toLowerCase();
      const av = a[3] ?? a[4] ?? a[5] ?? '';
      if (an === 'class' || an === 'id') attrs += ` ${an}="${escapeHtml(av)}"`;
      else if (name === 'a' && an === 'href' && SAFE_URL.test(av.trim())) attrs += ` href="${escapeHtml(av.trim())}"`;
      else if (name === 'a' && an === 'title') attrs += ` title="${escapeHtml(av)}"`;
    }
    if (name === 'a' && /^https?:/i.test((attrs.match(/href="([^"]*)"/) || [])[1] || '')) attrs += ' rel="noopener"';
    out += `<${name}${attrs}>`;
    if (!VOID.has(name)) open.push(name);
  }
  if (!skip) out += html.slice(last).replace(/</g, '&lt;').replace(/>/g, '&gt;');
  while (open.length) out += `</${open.pop()}>`;
  return out;
}

/* ---------- Le AI che arrivano sul sito ---------- */

// Persone che arrivano cliccando un link in una risposta AI: dominio del referrer.
const AI_HOSTS = [
  ['chatgpt', ['chatgpt.com', 'chat.openai.com']],
  ['perplexity', ['perplexity.ai']],
  ['gemini', ['gemini.google.com', 'bard.google.com', 'aistudio.google.com', 'notebooklm.google.com']],
  ['copilot', ['copilot.microsoft.com', 'copilot.cloud.microsoft', 'm365.cloud.microsoft']],
  ['claude', ['claude.ai']],
  ['deepseek', ['chat.deepseek.com']],
  ['grok', ['grok.com', 'x.ai']],
  ['mistral', ['chat.mistral.ai']],
  ['meta', ['meta.ai']],
];
// Alcune AI non passano il referrer ma aggiungono ?utm_source=... ai link (ChatGPT: utm_source=chatgpt.com).
const AI_UTM = [
  ['chatgpt', /chatgpt|openai/], ['perplexity', /perplexity/], ['gemini', /gemini|bard/], ['copilot', /copilot/],
  ['claude', /claude|anthropic/], ['deepseek', /deepseek/], ['grok', /grok|x\.ai/], ['mistral', /mistral|le ?chat/], ['meta', /meta\.ai/],
];

function hostOf(url) {
  try { return new URL(String(url)).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return ''; }
}
const onHost = (host, domains) => domains.some((d) => host === d || host.endsWith('.' + d));

/** Da quale assistente AI arriva una persona: dal referrer, oppure dal parametro utm_source dell'indirizzo. */
export function aiSource(referrer, href) {
  const host = hostOf(referrer);
  if (host) {
    if (host === 'bing.com' && /\/chat|copilot/i.test(String(referrer))) return 'copilot';
    if (host === 'x.com' && /\/i\/grok/i.test(String(referrer))) return 'grok';
    const hit = AI_HOSTS.find(([, ds]) => onHost(host, ds));
    if (hit) return hit[0];
  }
  let utm = '';
  try { utm = (new URL(String(href)).searchParams.get('utm_source') || '').toLowerCase(); } catch (e) { /* nessun indirizzo */ }
  if (!utm) return null;
  const u = AI_UTM.find(([, re]) => re.test(utm));
  return u ? u[0] : null;
}

// Robot delle AI, dallo user agent. Non eseguono JavaScript: li vede solo il server (worker Cloudflare).
// tipo: "addestramento" = raccoglie testi per addestrare il modello; "ricerca" = indicizza per le risposte con ricerca;
// "utente" = apre la pagina perché in quel momento una persona ha chiesto qualcosa all'AI.
const AI_BOTS = [
  [/ChatGPT-User/i, 'chatgpt', 'utente'], [/OAI-SearchBot/i, 'chatgpt', 'ricerca'], [/GPTBot/i, 'chatgpt', 'addestramento'],
  [/Claude-User/i, 'claude', 'utente'], [/Claude-SearchBot/i, 'claude', 'ricerca'], [/ClaudeBot|Claude-Web|anthropic-ai/i, 'claude', 'addestramento'],
  [/Perplexity-User/i, 'perplexity', 'utente'], [/PerplexityBot/i, 'perplexity', 'ricerca'],
  [/Gemini-Deep-Research|Google-NotebookLM|GoogleAgent/i, 'gemini', 'utente'], [/Google-CloudVertexBot/i, 'gemini', 'ricerca'],
  [/MistralAI-User/i, 'mistral', 'utente'], [/MistralAI/i, 'mistral', 'ricerca'],
  [/DeepSeek/i, 'deepseek', 'ricerca'],
  [/Grok|xAI-/i, 'grok', 'ricerca'],
  [/Copilot/i, 'copilot', 'utente'],
  [/meta-externalfetcher/i, 'meta', 'utente'], [/meta-externalagent|FacebookBot/i, 'meta', 'addestramento'],
  [/Applebot-Extended/i, 'apple', 'addestramento'],
  [/Bytespider/i, 'bytedance', 'addestramento'],
  [/CCBot/i, 'commoncrawl', 'addestramento'],
  [/DuckAssistBot/i, 'duckduckgo', 'utente'],
  [/YouBot/i, 'you', 'ricerca'],
  [/cohere-ai|cohere-training/i, 'cohere', 'addestramento'],
  [/AI2Bot/i, 'ai2', 'addestramento'],
  [/Amazonbot/i, 'amazon', 'ricerca'],
];

/** Robot di un'AI dallo user agent: { source, kind } oppure null. */
export function aiBot(userAgent) {
  const ua = String(userAgent || '');
  if (!ua) return null;
  const hit = AI_BOTS.find(([re]) => re.test(ua));
  return hit ? { source: hit[1], kind: hit[2] } : null;
}

/** Nome dell'attributo di un meta tag: "og:*" e "article:*" usano property, il resto name. */
export function metaAttr(key) {
  return /^(og|article|product|profile|book):/.test(key) ? 'property' : 'name';
}
