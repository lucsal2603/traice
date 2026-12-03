// tag/src/core.mjs
var VERSION = "1.0.0";
var DEFAULT_BEACON = "https://qpqiiqpkfgqnlagehfvc.supabase.co/functions/v1/ai-visit";
function beaconUrl(cfg) {
  if (!cfg || cfg.beacon === false) return null;
  return typeof cfg.beacon === "string" && /^https:\/\//.test(cfg.beacon) ? cfg.beacon : DEFAULT_BEACON;
}
function normalizePath(p) {
  let path = String(p || "/").split("#")[0].split("?")[0];
  if (!path.startsWith("/")) path = "/" + path;
  path = path.replace(/\/{2,}/g, "/");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  return path.toLowerCase();
}
function matchPath(pattern, path) {
  const target = normalizePath(path);
  const pats = Array.isArray(pattern) ? pattern : [pattern];
  return pats.some((raw) => {
    if (raw === "*") return true;
    const pat = normalizePath(raw);
    if (!pat.includes("*")) return pat === target;
    const re = new RegExp("^" + pat.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
    return re.test(target) || pat.endsWith("/*") && target === (pat.slice(0, -2) || "/");
  });
}
function domainAllowed(config, hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^www\./, "");
  const list = config && config.domains || [];
  if (!list.length) return false;
  return list.some((d) => {
    const dom = String(d).toLowerCase().replace(/^www\./, "");
    return host === dom || host.endsWith("." + dom);
  });
}
function resolve(config, path) {
  const out = { title: null, meta: {}, jsonld: [], blocks: [], replace: [], faq: [] };
  if (!config || config.version !== 1) return out;
  const layers = [config.global || {}].concat((config.pages || []).filter((p) => p && matchPath(p.match || "", path)));
  for (const l of layers) {
    if (typeof l.title === "string" && l.title.trim()) out.title = l.title.trim();
    if (l.meta && typeof l.meta === "object") {
      for (const [k, v] of Object.entries(l.meta)) if (typeof v === "string") out.meta[k.toLowerCase()] = v;
    }
    if (Array.isArray(l.jsonld)) out.jsonld.push(...l.jsonld.filter((j) => j && typeof j === "object"));
    if (Array.isArray(l.blocks)) out.blocks.push(...l.blocks.filter((b) => b && b.id && b.target));
    if (Array.isArray(l.replace)) out.replace.push(...l.replace.filter((r) => r && r.selector));
    if (Array.isArray(l.faq)) out.faq.push(...l.faq.filter((f) => f && f.q && f.a));
    if (l.faqBlock && l.faqBlock.target) out.faqBlock = l.faqBlock;
  }
  if (out.faq.length) {
    out.jsonld.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: out.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } }))
    });
    if (out.faqBlock) {
      out.blocks.push({ id: "traice-faq", target: out.faqBlock.target, position: out.faqBlock.position || "beforeend", html: faqHtml(out.faq, out.faqBlock.title) });
    }
  }
  out.jsonld = out.jsonld.map((j, i) => ({ id: "traice-ld-" + i, data: j }));
  return out;
}
function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function jsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
function faqHtml(faq, title) {
  const items = faq.map((f) => `<h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p>`).join("");
  return `<section class="traice-faq">${title ? `<h2>${escapeHtml(title)}</h2>` : ""}${items}</section>`;
}
var ALLOWED = /* @__PURE__ */ new Set(["p", "h2", "h3", "h4", "ul", "ol", "li", "strong", "em", "b", "i", "a", "br", "section", "div", "span", "blockquote", "small", "dl", "dt", "dd"]);
var VOID = /* @__PURE__ */ new Set(["br"]);
var DROP_WITH_CONTENT = /* @__PURE__ */ new Set(["script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math", "textarea", "select", "title"]);
var SAFE_URL = /^(https?:|mailto:|tel:|\/|#|\.\.?\/)/i;
function sanitizeHtml(input) {
  const html = String(input || "");
  const tagRe = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let out = "";
  let last = 0;
  let skip = null;
  const open = [];
  let m;
  while (m = tagRe.exec(html)) {
    const text = html.slice(last, m.index);
    last = tagRe.lastIndex;
    if (!skip) out += text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    if (m[0].startsWith("<!--")) continue;
    const closing = m[1] === "/";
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
    let attrs = "";
    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_:.-]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let a;
    while (a = attrRe.exec(m[3])) {
      const an = a[1].toLowerCase();
      const av = a[3] ?? a[4] ?? a[5] ?? "";
      if (an === "class" || an === "id") attrs += ` ${an}="${escapeHtml(av)}"`;
      else if (name === "a" && an === "href" && SAFE_URL.test(av.trim())) attrs += ` href="${escapeHtml(av.trim())}"`;
      else if (name === "a" && an === "title") attrs += ` title="${escapeHtml(av)}"`;
    }
    if (name === "a" && /^https?:/i.test((attrs.match(/href="([^"]*)"/) || [])[1] || "")) attrs += ' rel="noopener"';
    out += `<${name}${attrs}>`;
    if (!VOID.has(name)) open.push(name);
  }
  if (!skip) out += html.slice(last).replace(/</g, "&lt;").replace(/>/g, "&gt;");
  while (open.length) out += `</${open.pop()}>`;
  return out;
}
var AI_HOSTS = [
  ["chatgpt", ["chatgpt.com", "chat.openai.com"]],
  ["perplexity", ["perplexity.ai"]],
  ["gemini", ["gemini.google.com", "bard.google.com", "aistudio.google.com", "notebooklm.google.com"]],
  ["copilot", ["copilot.microsoft.com", "copilot.cloud.microsoft", "m365.cloud.microsoft"]],
  ["claude", ["claude.ai"]],
  ["deepseek", ["chat.deepseek.com"]],
  ["grok", ["grok.com", "x.ai"]],
  ["mistral", ["chat.mistral.ai"]],
  ["meta", ["meta.ai"]]
];
var AI_UTM = [
  ["chatgpt", /chatgpt|openai/],
  ["perplexity", /perplexity/],
  ["gemini", /gemini|bard/],
  ["copilot", /copilot/],
  ["claude", /claude|anthropic/],
  ["deepseek", /deepseek/],
  ["grok", /grok|x\.ai/],
  ["mistral", /mistral|le ?chat/],
  ["meta", /meta\.ai/]
];
function hostOf(url) {
  try {
    return new URL(String(url)).hostname.toLowerCase().replace(/^www\./, "");
  } catch (e) {
    return "";
  }
}
var onHost = (host, domains) => domains.some((d) => host === d || host.endsWith("." + d));
function aiSource(referrer, href) {
  const host = hostOf(referrer);
  if (host) {
    if (host === "bing.com" && /\/chat|copilot/i.test(String(referrer))) return "copilot";
    if (host === "x.com" && /\/i\/grok/i.test(String(referrer))) return "grok";
    const hit = AI_HOSTS.find(([, ds]) => onHost(host, ds));
    if (hit) return hit[0];
  }
  let utm = "";
  try {
    utm = (new URL(String(href)).searchParams.get("utm_source") || "").toLowerCase();
  } catch (e) {
  }
  if (!utm) return null;
  const u = AI_UTM.find(([, re]) => re.test(utm));
  return u ? u[0] : null;
}
var AI_BOTS = [
  [/ChatGPT-User/i, "chatgpt", "utente"],
  [/OAI-SearchBot/i, "chatgpt", "ricerca"],
  [/GPTBot/i, "chatgpt", "addestramento"],
  [/Claude-User/i, "claude", "utente"],
  [/Claude-SearchBot/i, "claude", "ricerca"],
  [/ClaudeBot|Claude-Web|anthropic-ai/i, "claude", "addestramento"],
  [/Perplexity-User/i, "perplexity", "utente"],
  [/PerplexityBot/i, "perplexity", "ricerca"],
  [/Gemini-Deep-Research|Google-NotebookLM|GoogleAgent/i, "gemini", "utente"],
  [/Google-CloudVertexBot/i, "gemini", "ricerca"],
  [/MistralAI-User/i, "mistral", "utente"],
  [/MistralAI/i, "mistral", "ricerca"],
  [/DeepSeek/i, "deepseek", "ricerca"],
  [/Grok|xAI-/i, "grok", "ricerca"],
  [/Copilot/i, "copilot", "utente"],
  [/meta-externalfetcher/i, "meta", "utente"],
  [/meta-externalagent|FacebookBot/i, "meta", "addestramento"],
  [/Applebot-Extended/i, "apple", "addestramento"],
  [/Bytespider/i, "bytedance", "addestramento"],
  [/CCBot/i, "commoncrawl", "addestramento"],
  [/DuckAssistBot/i, "duckduckgo", "utente"],
  [/YouBot/i, "you", "ricerca"],
  [/cohere-ai|cohere-training/i, "cohere", "addestramento"],
  [/AI2Bot/i, "ai2", "addestramento"],
  [/Amazonbot/i, "amazon", "ricerca"]
];
function aiBot(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return null;
  const hit = AI_BOTS.find(([re]) => re.test(ua));
  return hit ? { source: hit[1], kind: hit[2] } : null;
}
function metaAttr(key) {
  return /^(og|article|product|profile|book):/.test(key) ? "property" : "name";
}

// integrations/cloudflare-worker/src/index.mjs
var DEFAULT_CONFIG_URL = "https://traice.it/tag/sites/{site}.json";
var POSITIONS = { beforebegin: "before", afterbegin: "prepend", beforeend: "append", afterend: "after" };
var cached = { key: "", at: 0, cfg: null, ok: false };
var pending = null;
var FRESH_MS = 6e4;
var RETRY_MS = 3e4;
var TIMEOUT_MS = 1500;
function fetchConfig(url, site) {
  if (pending) return pending;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  pending = fetch(url, { signal: ctrl.signal, cf: { cacheTtl: 300, cacheEverything: true } }).then(async (res) => {
    if (!res.ok) throw new Error("config " + res.status);
    const cfg = await res.json();
    if (!cfg || cfg.version !== 1 || cfg.site && cfg.site !== site) throw new Error("config non valida");
    cached = { key: url, at: Date.now(), cfg, ok: true };
    return cfg;
  }).catch(() => {
    if (cached.key === url && cached.ok) {
      cached.at = Date.now() - FRESH_MS + RETRY_MS;
      return cached.cfg;
    }
    cached = { key: url, at: Date.now() - FRESH_MS + RETRY_MS, cfg: null, ok: false };
    return null;
  }).finally(() => {
    clearTimeout(timer);
    pending = null;
  });
  return pending;
}
async function loadConfig(env, ctx) {
  const site = env.TRAICE_SITE;
  if (!site || !/^[a-z0-9-]{2,64}$/.test(site)) return null;
  const url = (env.TRAICE_CONFIG_URL || DEFAULT_CONFIG_URL).replace("{site}", encodeURIComponent(site));
  if (cached.key === url) {
    if (Date.now() - cached.at < FRESH_MS) return cached.cfg;
    if (cached.ok) {
      const refresh = fetchConfig(url, site);
      if (ctx && ctx.waitUntil) ctx.waitUntil(refresh);
      return cached.cfg;
    }
  }
  return fetchConfig(url, site);
}
function headHtml(r) {
  let html = `<meta name="traice-geo" content="worker ${VERSION}" data-traice="marker">`;
  for (const [k, v] of Object.entries(r.meta)) {
    html += `<meta ${metaAttr(k)}="${escapeHtml(k)}" content="${escapeHtml(v)}" data-traice="meta">`;
  }
  for (const j of r.jsonld) {
    html += `<script type="application/ld+json" data-traice="${j.id}">${jsonForScript(j.data)}<\/script>`;
  }
  return html;
}
var safe = (fn) => function(x) {
  try {
    fn(x);
  } catch (e) {
  }
};
function on(rw, selector, handler) {
  try {
    return rw.on(selector, handler);
  } catch (e) {
    return rw;
  }
}
function rewrite(response, r) {
  let rw = new HTMLRewriter();
  let sawTitle = false;
  let headDone = false;
  const inject = () => (r.title && !sawTitle ? `<title>${escapeHtml(r.title)}</title>` : "") + headHtml(r);
  if (r.title) {
    rw = on(rw, "head > title", { element: safe((el) => {
      sawTitle = true;
      el.setInnerContent(r.title);
    }) });
  }
  for (const k of Object.keys(r.meta)) {
    rw = on(rw, `head meta[${metaAttr(k)}="${k.replace(/["\\]/g, "")}"]`, { element: safe((el) => el.remove()) });
  }
  rw = on(rw, "head", {
    element: safe((el) => {
      el.onEndTag(safe((end) => {
        if (headDone) return;
        headDone = true;
        end.before(inject(), { html: true });
      }));
    })
  });
  rw = on(rw, "body", { element: safe((el) => {
    if (headDone) return;
    headDone = true;
    el.before(inject(), { html: true });
  }) });
  for (const b of r.blocks) {
    let done = false;
    const method = POSITIONS[b.position] || "append";
    const html = `<div class="traice-block" data-traice-block="${escapeHtml(b.id)}">${sanitizeHtml(b.html || "")}</div>`;
    rw = on(rw, b.target, { element: safe((el) => {
      if (done) return;
      done = true;
      el[method](html, { html: true });
    }) });
  }
  for (const rep of r.replace) {
    if (typeof rep.text !== "string") continue;
    let done = false;
    rw = on(rw, rep.selector, { element: safe((el) => {
      if (done) return;
      done = true;
      el.setInnerContent(rep.text);
    }) });
  }
  return rw.transform(response);
}
var isDocPath = (p) => !/\.[a-z0-9]{1,6}$/i.test(p) || /\.(html?|txt|md|xml)$/i.test(p);
var CHARSET_OK = /^(utf-?8|iso-8859-1|latin1|windows-1252|us-ascii|ascii)$/i;
function rewritable(type) {
  if (!/^text\/html\b/i.test(type)) return false;
  const m = /charset\s*=\s*"?([^";\s]+)/i.exec(type);
  return !m || CHARSET_OK.test(m[1]);
}
var index_default = {
  async fetch(request, env, ctx) {
    const upstream = (req) => env.ORIGIN && typeof env.ORIGIN.fetch === "function" ? env.ORIGIN.fetch(req) : fetch(req);
    if (request.method !== "GET" && request.method !== "HEAD") return upstream(request);
    if (env.TRAICE_OFF === "1" || env.TRAICE_OFF === "true") return upstream(request);
    let res = null;
    try {
      const url = new URL(request.url);
      const isLlms = normalizePath(url.pathname) === "/llms.txt";
      const accept = request.headers.get("accept") || "";
      const isPage = request.headers.get("sec-fetch-dest") === "document" || /text\/html/.test(accept);
      let originReq = request;
      if (request.method === "GET" && isPage && (request.headers.has("if-none-match") || request.headers.has("if-modified-since"))) {
        const h = new Headers(request.headers);
        h.delete("if-none-match");
        h.delete("if-modified-since");
        originReq = new Request(request, { headers: h });
      }
      const [cfg, originRes] = await Promise.all([
        loadConfig(env, ctx).catch(() => null),
        isLlms ? Promise.resolve(null) : upstream(originReq)
      ]);
      res = originRes;
      if (!cfg || cfg.enabled === false || !domainAllowed(cfg, url.hostname)) return res || upstream(request);
      try {
        const beacon = (source, kind) => {
          const to = beaconUrl(cfg);
          if (!to) return;
          const body = JSON.stringify({ site: env.TRAICE_SITE, source, kind, path: url.pathname, t: Date.now() });
          const send = fetch(to, { method: "POST", headers: { "content-type": "application/json" }, body }).catch(() => {
          });
          if (ctx && ctx.waitUntil) ctx.waitUntil(send);
        };
        const bot = aiBot(request.headers.get("user-agent"));
        if (bot && isDocPath(url.pathname)) beacon(bot.source, bot.kind);
        if (!bot && isPage && request.method === "GET") {
          const from = aiSource(request.headers.get("referer"), request.url);
          if (from) beacon(from, "visita");
        }
      } catch (e) {
      }
      if (isLlms) {
        const llms = cfg.global && typeof cfg.global.llms === "string" ? cfg.global.llms : "";
        if (llms) return new Response(request.method === "HEAD" ? null : llms, { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=300", "x-traice-geo": VERSION } });
        return upstream(request);
      }
      if (request.method !== "GET" || res.status !== 200 || !rewritable(res.headers.get("content-type") || "")) return res;
      const r = resolve(cfg, url.pathname);
      const out = rewrite(res, r);
      const headers = new Headers(out.headers);
      headers.set("x-traice-geo", VERSION);
      headers.delete("content-length");
      headers.delete("etag");
      headers.delete("last-modified");
      return new Response(out.body, { status: out.status, statusText: out.statusText, headers });
    } catch (e) {
      return res && !res.bodyUsed ? res : upstream(request);
    }
  }
};
export {
  index_default as default,
  headHtml,
  rewrite
};
