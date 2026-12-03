/* TrAIce GEO — worker Cloudflare
   Gira davanti al sito del cliente (route sul suo dominio Cloudflare) e inserisce
   titolo, meta, dati strutturati, blocchi e FAQ direttamente nell'HTML, prima che
   la pagina arrivi a chiunque: visitatori e robot delle AI vedono la stessa pagina,
   anche quelli che non eseguono JavaScript (ChatGPT, Perplexity, Claude).
   Serve anche /llms.txt se la configurazione lo prevede, e conta i robot delle AI che leggono il sito
   (GPTBot, ClaudeBot, PerplexityBot...) e li manda al database di TrAIce.

   Variabili d'ambiente:
     TRAICE_SITE        id del cliente, es. "hotel-demo"
     TRAICE_CONFIG_URL  (facoltativa) URL della configurazione; "{site}" viene sostituito
   Binding (facoltativo):
     ORIGIN             service binding al Worker che serve il sito del cliente, quando il sito è a sua volta
                        un Worker sullo stesso account (Cloudflare non permette di raggiungerlo con fetch).
   Regola d'oro: il sito non si rompe mai. Se la configurazione non si carica o qualcosa va storto,
   la pagina passa invariata. Si toccano solo le pagine HTML con risposta 200 a una richiesta GET. */
import { VERSION, resolve, domainAllowed, jsonForScript, sanitizeHtml, metaAttr, escapeHtml, normalizePath, aiBot, aiSource, beaconUrl } from '../../../tag/src/core.mjs';

const DEFAULT_CONFIG_URL = 'https://traice.it/tag/sites/{site}.json';
const POSITIONS = { beforebegin: 'before', afterbegin: 'prepend', beforeend: 'append', afterend: 'after' };

// La configurazione resta in memoria: dopo il primo caricamento nessuna pagina la aspetta più.
// Passato un minuto si riscarica in sottofondo; se traice.it non risponde si tiene l'ultima buona.
let cached = { key: '', at: 0, cfg: null, ok: false };
let pending = null;
const FRESH_MS = 60000;
const RETRY_MS = 30000; // dopo un errore senza configurazione buona, non si riprova a ogni pagina
const TIMEOUT_MS = 1500;

function fetchConfig(url, site) {
  if (pending) return pending;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  pending = fetch(url, { signal: ctrl.signal, cf: { cacheTtl: 300, cacheEverything: true } })
    .then(async (res) => {
      if (!res.ok) throw new Error('config ' + res.status);
      const cfg = await res.json();
      if (!cfg || cfg.version !== 1 || (cfg.site && cfg.site !== site)) throw new Error('config non valida');
      cached = { key: url, at: Date.now(), cfg, ok: true };
      return cfg;
    })
    .catch(() => {
      // si tiene l'ultima configurazione buona; se non c'è, si aspetta un po' prima di riprovare
      if (cached.key === url && cached.ok) { cached.at = Date.now() - FRESH_MS + RETRY_MS; return cached.cfg; }
      cached = { key: url, at: Date.now() - FRESH_MS + RETRY_MS, cfg: null, ok: false };
      return null;
    })
    .finally(() => { clearTimeout(timer); pending = null; });
  return pending;
}

async function loadConfig(env, ctx) {
  const site = env.TRAICE_SITE;
  if (!site || !/^[a-z0-9-]{2,64}$/.test(site)) return null;
  const url = (env.TRAICE_CONFIG_URL || DEFAULT_CONFIG_URL).replace('{site}', encodeURIComponent(site));
  if (cached.key === url) {
    if (Date.now() - cached.at < FRESH_MS) return cached.cfg;
    if (cached.ok) {
      // vecchia di più di un minuto: si usa subito e si aggiorna in sottofondo
      const refresh = fetchConfig(url, site);
      if (ctx && ctx.waitUntil) ctx.waitUntil(refresh);
      return cached.cfg;
    }
  }
  return fetchConfig(url, site);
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

// Ogni gestore è protetto: un errore dentro HTMLRewriter troncherebbe la pagina a metà,
// quindi qualunque problema salta solo quella modifica e la pagina arriva intera.
const safe = (fn) => function (x) { try { fn(x); } catch (e) { /* modifica saltata, pagina intatta */ } };

function on(rw, selector, handler) {
  try { return rw.on(selector, handler); } catch (e) { return rw; } // selettore non supportato: si salta
}

export function rewrite(response, r) {
  let rw = new HTMLRewriter();
  let sawTitle = false;
  let headDone = false;
  const inject = () => (r.title && !sawTitle ? `<title>${escapeHtml(r.title)}</title>` : '') + headHtml(r);
  if (r.title) {
    // solo il titolo della pagina, non i <title> dentro le icone SVG del corpo
    rw = on(rw, 'head > title', { element: safe((el) => { sawTitle = true; el.setInnerContent(r.title); }) });
  }
  for (const k of Object.keys(r.meta)) {
    rw = on(rw, `head meta[${metaAttr(k)}="${k.replace(/["\\]/g, '')}"]`, { element: safe((el) => el.remove()) });
  }
  rw = on(rw, 'head', {
    element: safe((el) => {
      el.onEndTag(safe((end) => { if (headDone) return; headDone = true; end.before(inject(), { html: true }); }));
    }),
  });
  // pagine senza </head> scritto: si inserisce subito prima di <body>, che il browser legge ancora come testa
  rw = on(rw, 'body', { element: safe((el) => { if (headDone) return; headDone = true; el.before(inject(), { html: true }); }) });
  for (const b of r.blocks) {
    let done = false;
    const method = POSITIONS[b.position] || 'append';
    const html = `<div class="traice-block" data-traice-block="${escapeHtml(b.id)}">${sanitizeHtml(b.html || '')}</div>`;
    rw = on(rw, b.target, { element: safe((el) => { if (done) return; done = true; el[method](html, { html: true }); }) });
  }
  for (const rep of r.replace) {
    if (typeof rep.text !== 'string') continue;
    let done = false;
    rw = on(rw, rep.selector, { element: safe((el) => { if (done) return; done = true; el.setInnerContent(rep.text); }) });
  }
  return rw.transform(response);
}

// Pagine (non file): per contare i robot delle AI solo dove leggono contenuti, non su immagini e script.
const isDocPath = (p) => !/\.[a-z0-9]{1,6}$/i.test(p) || /\.(html?|txt|md|xml)$/i.test(p);

// Codifiche che HTMLRewriter sa leggere; con le altre la pagina passa com'è.
const CHARSET_OK = /^(utf-?8|iso-8859-1|latin1|windows-1252|us-ascii|ascii)$/i;
function rewritable(type) {
  if (!/^text\/html\b/i.test(type)) return false;
  const m = /charset\s*=\s*"?([^";\s]+)/i.exec(type);
  return !m || CHARSET_OK.test(m[1]);
}

export default {
  async fetch(request, env, ctx) {
    const upstream = (req) => (env.ORIGIN && typeof env.ORIGIN.fetch === 'function' ? env.ORIGIN.fetch(req) : fetch(req));
    if (request.method !== 'GET' && request.method !== 'HEAD') return upstream(request);
    if (env.TRAICE_OFF === '1' || env.TRAICE_OFF === 'true') return upstream(request);

    let res = null;
    try {
      const url = new URL(request.url);
      const isLlms = normalizePath(url.pathname) === '/llms.txt';
      // Aprendo una pagina si chiede sempre quella intera al sito: se il browser avesse in memoria la versione
      // di prima del worker, con un "304 non è cambiata" continuerebbe a vedere quella senza le modifiche.
      const accept = request.headers.get('accept') || '';
      const isPage = request.headers.get('sec-fetch-dest') === 'document' || /text\/html/.test(accept);
      let originReq = request;
      if (request.method === 'GET' && isPage && (request.headers.has('if-none-match') || request.headers.has('if-modified-since'))) {
        const h = new Headers(request.headers);
        h.delete('if-none-match');
        h.delete('if-modified-since');
        originReq = new Request(request, { headers: h });
      }
      // la pagina del sito e la configurazione partono insieme: il worker non aggiunge attese
      const [cfg, originRes] = await Promise.all([
        loadConfig(env, ctx).catch(() => null),
        isLlms ? Promise.resolve(null) : upstream(originReq),
      ]);
      res = originRes;
      if (!cfg || cfg.enabled === false || !domainAllowed(cfg, url.hostname)) return res || upstream(request);

      // Robot delle AI (ChatGPT, Claude, Perplexity...): non eseguono JavaScript, quindi li conta il worker.
      // Solo le pagine (anche robots.txt, llms.txt, sitemap), non immagini e script; la risposta non aspetta l'invio.
      try {
        const beacon = (source, kind) => {
          const to = beaconUrl(cfg);
          if (!to) return;
          const body = JSON.stringify({ site: env.TRAICE_SITE, source, kind, path: url.pathname, t: Date.now() });
          const send = fetch(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body }).catch(() => {});
          if (ctx && ctx.waitUntil) ctx.waitUntil(send);
        };
        const bot = aiBot(request.headers.get('user-agent'));
        if (bot && isDocPath(url.pathname)) beacon(bot.source, bot.kind);
        // Persone che arrivano da una risposta AI: le conta il server, quindi anche con JavaScript o blocco pubblicità attivi.
        // Solo l'apertura di una pagina; il tag nel browser vede il segno del worker e non le conta due volte.
        if (!bot && isPage && request.method === 'GET') {
          const from = aiSource(request.headers.get('referer'), request.url);
          if (from) beacon(from, 'visita');
        }
      } catch (e) { /* il conteggio non deve mai fermare la pagina */ }

      if (isLlms) {
        const llms = cfg.global && typeof cfg.global.llms === 'string' ? cfg.global.llms : '';
        if (llms) return new Response(request.method === 'HEAD' ? null : llms, { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-traice-geo': VERSION } });
        return upstream(request);
      }

      if (request.method !== 'GET' || res.status !== 200 || !rewritable(res.headers.get('content-type') || '')) return res;

      const r = resolve(cfg, url.pathname);
      const out = rewrite(res, r);
      const headers = new Headers(out.headers);
      headers.set('x-traice-geo', VERSION);
      headers.delete('content-length');
      // la pagina ora è diversa da quella del sito: i suoi "validatori" non valgono più
      headers.delete('etag');
      headers.delete('last-modified');
      return new Response(out.body, { status: out.status, statusText: out.statusText, headers });
    } catch (e) {
      // qualunque errore prima di rispondere: il sito passa com'è
      return res && !res.bodyUsed ? res : upstream(request);
    }
  },
};
