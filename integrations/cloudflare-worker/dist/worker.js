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
async function loadConfig(env) {
  const site = env.TRAICE_SITE;
  if (!site) return null;
  const url = (env.TRAICE_CONFIG_URL || DEFAULT_CONFIG_URL).replace("{site}", encodeURIComponent(site));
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
function rewrite(response, r) {
  let rw = new HTMLRewriter();
  let sawTitle = false;
  if (r.title) {
    rw = rw.on("title", { element(el) {
      sawTitle = true;
      el.setInnerContent(r.title);
    } });
  }
  for (const k of Object.keys(r.meta)) {
    rw = rw.on(`meta[${metaAttr(k)}="${k.replace(/["\\]/g, "")}"]`, { element(el) {
      el.remove();
    } });
  }
  rw = rw.on("head", {
    element(el) {
      el.onEndTag((end) => {
        const title = r.title && !sawTitle ? `<title>${escapeHtml(r.title)}</title>` : "";
        end.before(title + headHtml(r), { html: true });
      });
    }
  });
  for (const b of r.blocks) {
    let done = false;
    const method = POSITIONS[b.position] || "append";
    const html = `<div class="traice-block" data-traice-block="${escapeHtml(b.id)}">${sanitizeHtml(b.html || "")}</div>`;
    rw = rw.on(b.target, { element(el) {
      if (done) return;
      done = true;
      el[method](html, { html: true });
    } });
  }
  for (const rep of r.replace) {
    if (typeof rep.text !== "string") continue;
    let done = false;
    rw = rw.on(rep.selector, { element(el) {
      if (done) return;
      done = true;
      el.setInnerContent(rep.text);
    } });
  }
  return rw.transform(response);
}
var index_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return fetch(request);
    const cfg = await loadConfig(env);
    if (!cfg || !domainAllowed(cfg, url.hostname)) return fetch(request);
    const beacon = (source, kind) => {
      const to = beaconUrl(cfg);
      if (!to) return;
      const body = JSON.stringify({ site: env.TRAICE_SITE, source, kind, path: url.pathname, t: Date.now() });
      const send = fetch(to, { method: "POST", headers: { "content-type": "application/json" }, body }).catch(() => {
      });
      if (ctx && ctx.waitUntil) ctx.waitUntil(send);
    };
    const bot = aiBot(request.headers.get("user-agent"));
    if (bot) beacon(bot.source, bot.kind);
    const isPage = request.headers.get("sec-fetch-dest") === "document" || /text\/html/.test(request.headers.get("accept") || "");
    if (!bot && isPage) {
      const from = aiSource(request.headers.get("referer"), request.url);
      if (from) beacon(from, "visita");
    }
    const llms = cfg.global && typeof cfg.global.llms === "string" ? cfg.global.llms : "";
    if (normalizePath(url.pathname) === "/llms.txt" && llms) {
      return new Response(llms, { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=300", "x-traice-geo": VERSION } });
    }
    const res = await fetch(request);
    const type = res.headers.get("content-type") || "";
    if (!type.includes("text/html") || res.status !== 200) return res;
    const r = resolve(cfg, url.pathname);
    const out = rewrite(res, r);
    const headers = new Headers(out.headers);
    headers.set("x-traice-geo", VERSION);
    headers.delete("content-length");
    return new Response(out.body, { status: out.status, statusText: out.statusText, headers });
  }
};
export {
  index_default as default,
  headHtml,
  rewrite
};
