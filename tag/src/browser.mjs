/* TrAIce GEO — tag per il browser
   Installazione sul sito del cliente (una volta sola):
   <script src="https://TUO-DOMINIO/tag/traice.js" data-site="ID-CLIENTE" async></script>

   Il tag scarica la configurazione del sito e applica titolo, meta, dati strutturati
   (JSON-LD), blocchi di testo e FAQ. Ogni elemento inserito ha un id "data-traice":
   se il worker o il plugin WordPress l'hanno già messo nell'HTML, il tag lo aggiorna
   invece di duplicarlo. Se qualcosa va storto non tocca nulla: il sito resta com'era. */
import { VERSION, resolve, domainAllowed, jsonForScript, sanitizeHtml, aiSource, metaAttr, normalizePath, beaconUrl } from './core.mjs';

(function () { try {
  const script = document.currentScript || document.querySelector('script[data-site][src*="traice"]');
  if (!script) return;
  const site = (script.getAttribute('data-site') || '').trim();
  if (!/^[a-z0-9-]{2,64}$/.test(site)) return;
  const base = script.src.replace(/[^/]*$/, '');
  const configUrl = script.getAttribute('data-config') || `${base}sites/${site}.json`;
  const debug = /[?&]traice-debug\b/.test(location.search) || script.hasAttribute('data-debug');
  const log = (...a) => { if (debug) console.info('[TrAIce]', ...a); };

  const api = (window.TrAIce = window.TrAIce || { version: VERSION, site, applied: null, config: null });

  const CACHE_KEY = `traice:${site}`;
  const CACHE_MS = 5 * 60 * 1000;
  function readCache() {
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      return c && Date.now() - c.t < CACHE_MS && !debug ? c.v : null;
    } catch (e) { return null; }
  }
  function writeCache(v) {
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), v })); } catch (e) { /* storage non disponibile */ }
  }

  async function loadConfig() {
    const cached = readCache();
    if (cached) return cached;
    const res = await fetch(configUrl, { credentials: 'omit', cache: debug ? 'no-store' : 'default' });
    if (!res.ok) throw new Error(`configurazione non trovata (${res.status})`);
    const cfg = await res.json();
    writeCache(cfg);
    return cfg;
  }

  const head = () => document.head || document.getElementsByTagName('head')[0];

  const esc = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));

  function setMeta(key, value) {
    const attr = metaAttr(key);
    let el = document.querySelector(`meta[${attr}="${esc(key)}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      head().appendChild(el);
    }
    el.setAttribute('content', value);
    el.setAttribute('data-traice', 'meta');
  }

  function setJsonLd(id, data) {
    let el = document.querySelector(`script[type="application/ld+json"][data-traice="${id}"]`);
    if (!el) {
      el = document.createElement('script');
      el.type = 'application/ld+json';
      el.setAttribute('data-traice', id);
      head().appendChild(el);
    }
    el.textContent = jsonForScript(data);
  }

  const POSITIONS = new Set(['beforebegin', 'afterbegin', 'beforeend', 'afterend']);
  function setBlock(b) {
    const html = sanitizeHtml(b.html || '');
    const existing = document.querySelector(`[data-traice-block="${esc(b.id)}"]`);
    if (existing) { existing.innerHTML = html; return true; }
    const target = document.querySelector(b.target);
    if (!target) { log('blocco non inserito, elemento non trovato:', b.target); return false; }
    const wrap = document.createElement('div');
    wrap.setAttribute('data-traice-block', b.id);
    wrap.className = 'traice-block';
    wrap.innerHTML = html;
    target.insertAdjacentElement(POSITIONS.has(b.position) ? b.position : 'beforeend', wrap);
    return true;
  }

  // Ogni modifica è separata: un selettore sbagliato salta solo quella, le altre vanno, la pagina non si tocca.
  const attempt = (fn) => { try { return fn() !== false; } catch (e) { log('modifica saltata:', e && e.message); return false; } };

  function apply(cfg) {
    if (!cfg || cfg.version !== 1) throw new Error('versione di configurazione non supportata');
    if (cfg.site && cfg.site !== site) throw new Error('la configurazione appartiene a un altro sito');
    if (cfg.enabled === false) { log('spento dalla configurazione'); return null; }
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (!domainAllowed(cfg, location.hostname) && !(local && debug)) {
      log('dominio non autorizzato:', location.hostname);
      return null;
    }
    const r = resolve(cfg, normalizePath(location.pathname));
    const done = { title: false, meta: 0, jsonld: 0, blocks: 0, replace: 0 };
    if (r.title) done.title = attempt(() => { document.title = r.title; });
    for (const [k, v] of Object.entries(r.meta)) if (attempt(() => setMeta(k, v))) done.meta++;
    for (const j of r.jsonld) if (attempt(() => setJsonLd(j.id, j.data))) done.jsonld++;
    for (const b of r.blocks) if (attempt(() => setBlock(b))) done.blocks++;
    for (const rep of r.replace) {
      if (attempt(() => {
        const el = document.querySelector(rep.selector);
        if (!el || typeof rep.text !== 'string') return false;
        el.textContent = rep.text;
      })) done.replace++;
    }
    return done;
  }

  // Persone arrivate da una risposta AI: la visita e, se poi contattano l'azienda, il contatto.
  // Si ricorda solo il nome dell'AI, e solo per questa sessione del browser (nessun dato personale).
  const AI_KEY = 'traice:ai';
  function trackAiReferral(cfg) {
    const send = (kind, source, path) => {
      const url = beaconUrl(cfg);
      if (!url || !navigator.sendBeacon) return;
      navigator.sendBeacon(url, JSON.stringify({ site, source, kind, path: path || location.pathname, t: Date.now() }));
    };
    let source = aiSource(document.referrer, location.href);
    if (source) {
      try { sessionStorage.setItem(AI_KEY, source); } catch (e) { /* storage non disponibile */ }
      // se c'è il worker Cloudflare la visita l'ha già contata il server
      if (!document.querySelector('meta[name="traice-geo"][content^="worker"]')) send('visita', source);
    } else {
      try { source = sessionStorage.getItem(AI_KEY); } catch (e) { source = null; }
    }
    if (!source) return;
    api.aiReferral = source;
    window.dispatchEvent(new CustomEvent('traice:ai-referral', { detail: { source, site } }));

    // contatti: telefono, email, WhatsApp, moduli. Uno per tipo per sessione, per non contare i doppi clic.
    const sent = {};
    const contact = (what) => {
      if (sent[what]) return;
      sent[what] = true;
      log('contatto da', source, what);
      window.dispatchEvent(new CustomEvent('traice:ai-contact', { detail: { source, site, what } }));
      send('contatto', source, `${location.pathname}#${what}`);
    };
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      const h = a.getAttribute('href') || '';
      if (/^tel:/i.test(h)) contact('telefono');
      else if (/^mailto:/i.test(h)) contact('email');
      else if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\//i.test(h)) contact('whatsapp');
    }, true);
    document.addEventListener('submit', () => contact('modulo'), true);
  }

  function run() {
    loadConfig()
      .then((cfg) => {
        api.config = cfg;
        api.applied = apply(cfg);
        log('applicato', api.applied);
        if (api.applied) attempt(() => trackAiReferral(cfg));
        window.dispatchEvent(new CustomEvent('traice:applied', { detail: api.applied }));
      })
      .catch((err) => { api.error = String(err && err.message || err); log('nessuna modifica:', api.error); });
  }

  // il tag gira una volta sola anche se è incollato due volte nella pagina
  if (api.started) return;
  api.started = true;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
  } catch (e) { /* il tag non deve mai disturbare la pagina */ }
})();
