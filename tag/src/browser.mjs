/* TrAIce GEO — tag per il browser
   Installazione sul sito del cliente (una volta sola):
   <script src="https://TUO-DOMINIO/tag/traice.js" data-site="ID-CLIENTE" async></script>

   Il tag scarica la configurazione del sito e applica titolo, meta, dati strutturati
   (JSON-LD), blocchi di testo e FAQ. Ogni elemento inserito ha un id "data-traice":
   se il worker o il plugin WordPress l'hanno già messo nell'HTML, il tag lo aggiorna
   invece di duplicarlo. Se qualcosa va storto non tocca nulla: il sito resta com'era. */
import { VERSION, resolve, domainAllowed, jsonForScript, sanitizeHtml, aiSource, metaAttr, normalizePath } from './core.mjs';

(function () {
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

  function setMeta(key, value) {
    const attr = metaAttr(key);
    let el = document.querySelector(`meta[${attr}="${CSS.escape(key)}"]`);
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
    const existing = document.querySelector(`[data-traice-block="${CSS.escape(b.id)}"]`);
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

  function apply(cfg) {
    if (!cfg || cfg.version !== 1) throw new Error('versione di configurazione non supportata');
    if (cfg.site && cfg.site !== site) throw new Error('la configurazione appartiene a un altro sito');
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (!domainAllowed(cfg, location.hostname) && !(local && debug)) {
      log('dominio non autorizzato:', location.hostname);
      return null;
    }
    const r = resolve(cfg, normalizePath(location.pathname));
    const done = { title: false, meta: 0, jsonld: 0, blocks: 0, replace: 0 };
    if (r.title) { document.title = r.title; done.title = true; }
    for (const [k, v] of Object.entries(r.meta)) { setMeta(k, v); done.meta++; }
    for (const j of r.jsonld) { setJsonLd(j.id, j.data); done.jsonld++; }
    for (const b of r.blocks) if (setBlock(b)) done.blocks++;
    for (const rep of r.replace) {
      const el = document.querySelector(rep.selector);
      if (el && typeof rep.text === 'string') { el.textContent = rep.text; done.replace++; }
    }
    return done;
  }

  // Misura delle visite arrivate dagli assistenti AI (solo se la configurazione ha un endpoint)
  function trackAiReferral(cfg) {
    const source = aiSource(document.referrer);
    if (!source) return;
    api.aiReferral = source;
    window.dispatchEvent(new CustomEvent('traice:ai-referral', { detail: { source, site } }));
    if (cfg.beacon && /^https:\/\//.test(cfg.beacon) && navigator.sendBeacon) {
      navigator.sendBeacon(cfg.beacon, JSON.stringify({ site, source, path: location.pathname, t: Date.now() }));
    }
  }

  function run() {
    loadConfig()
      .then((cfg) => {
        api.config = cfg;
        api.applied = apply(cfg);
        log('applicato', api.applied);
        trackAiReferral(cfg);
        window.dispatchEvent(new CustomEvent('traice:applied', { detail: api.applied }));
      })
      .catch((err) => { api.error = String(err && err.message || err); log('nessuna modifica:', api.error); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
})();
