/* TrAIce GEO — worker Cloudflare
   Gira davanti al sito del cliente (route sul suo dominio Cloudflare) e inserisce
   titolo, meta, dati strutturati, blocchi e FAQ direttamente nell'HTML, prima che
   la pagina arrivi a chiunque: visitatori e robot delle AI vedono la stessa pagina,
   anche quelli che non eseguono JavaScript (ChatGPT, Perplexity, Claude).
   Serve anche /llms.txt se la configurazione lo prevede.

   Variabili d'ambiente:
     TRAICE_SITE        id del cliente, es. "hotel-demo"
     TRAICE_CONFIG_URL  (facoltativa) URL della configurazione; "{site}" viene sostituito
   Se la configurazione non si carica, il sito passa invariato. */
import { VERSION, resolve, domainAllowed, jsonForScript, sanitizeHtml, metaAttr, escapeHtml, normalizePath } from '../../../tag/src/core.mjs';

const DEFAULT_CONFIG_URL = 'https://lucsal2603.github.io/traice/tag/sites/{site}.json';
const POSITIONS = { beforebegin: 'before', afterbegin: 'prepend', beforeend: 'append', afterend: 'after' };

async function loadConfig(env) {
  const site = env.TRAICE_SITE;
  if (!site) return null;
  const url = (env.TRAICE_CONFIG_URL || DEFAULT_CONFIG_URL).replace('{site}', encodeURIComponent(site));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cf: { cacheTtl: 300, cacheEverything: true } });
    if (!res.ok) return null;
    const cfg = await res.json();
    return cfg && cfg.version === 1 && (!cfg.site || cfg.site === site) ? cfg : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function headHtml(r) {
  let html = `<meta name="traice-geo" content="worker ${VERSION}" data-traice="marker">`;
  for (const [k, v] of Object.entries(r.meta)) {
    html += `<meta ${metaAttr(k)}="${escapeHtml(k)}" content="${escapeHtml(v)}" data-traice="meta">`;
  }
  for (const j of r.jsonld) {
    html += `<script type="application/ld+json" data-traice="${j.id}">${jsonForScript(j.data)}</script>`;
  }
  return html;
}

export function rewrite(response, r) {
  let rw = new HTMLRewriter();
  let sawTitle = false;
  if (r.title) {
    rw = rw.on('title', { element(el) { sawTitle = true; el.setInnerContent(r.title); } });
  }
  for (const k of Object.keys(r.meta)) {
    rw = rw.on(`meta[${metaAttr(k)}="${k.replace(/["\\]/g, '')}"]`, { element(el) { el.remove(); } });
  }
  rw = rw.on('head', {
    element(el) {
      el.onEndTag((end) => {
        const title = r.title && !sawTitle ? `<title>${escapeHtml(r.title)}</title>` : '';
        end.before(title + headHtml(r), { html: true });
      });
    },
  });
  for (const b of r.blocks) {
    let done = false;
    const method = POSITIONS[b.position] || 'append';
    const html = `<div class="traice-block" data-traice-block="${escapeHtml(b.id)}">${sanitizeHtml(b.html || '')}</div>`;
    rw = rw.on(b.target, { element(el) { if (done) return; done = true; el[method](html, { html: true }); } });
  }
  for (const rep of r.replace) {
    if (typeof rep.text !== 'string') continue;
    let done = false;
    rw = rw.on(rep.selector, { element(el) { if (done) return; done = true; el.setInnerContent(rep.text); } });
  }
  return rw.transform(response);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return fetch(request);

    const cfg = await loadConfig(env);
    if (!cfg || !domainAllowed(cfg, url.hostname)) return fetch(request);

    const llms = cfg.global && typeof cfg.global.llms === 'string' ? cfg.global.llms : '';
    if (normalizePath(url.pathname) === '/llms.txt' && llms) {
      return new Response(llms, { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-traice-geo': VERSION } });
    }

    const res = await fetch(request);
    const type = res.headers.get('content-type') || '';
    if (!type.includes('text/html') || res.status !== 200) return res;

    const r = resolve(cfg, url.pathname);
    const out = rewrite(res, r);
    const headers = new Headers(out.headers);
    headers.set('x-traice-geo', VERSION);
    headers.delete('content-length');
    return new Response(out.body, { status: out.status, statusText: out.statusText, headers });
  },
};
