// File unico da incollare nell editor di Supabase (Edge Functions, Deploy a new function, Via editor), nome ai-visit. Generato da index.ts e validate.js con npm run build: non modificarlo a mano.

// supabase/functions/ai-visit/validate.js
var SOURCES = [
  "chatgpt",
  "perplexity",
  "gemini",
  "copilot",
  "claude",
  "deepseek",
  "grok",
  "mistral",
  "meta",
  "apple",
  "bytedance",
  "commoncrawl",
  "duckduckgo",
  "you",
  "cohere",
  "ai2",
  "amazon"
];
var KINDS = ["visita", "contatto", "utente", "ricerca", "addestramento"];
function parseVisit(raw) {
  let body;
  try {
    body = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch (e) {
    return null;
  }
  if (!body || typeof body !== "object") return null;
  const site = String(body.site || "");
  const source = String(body.source || "");
  const kind = body.kind === void 0 ? "visita" : String(body.kind);
  if (!/^[a-z0-9-]{2,64}$/.test(site) || !SOURCES.includes(source) || !KINDS.includes(kind)) return null;
  let path = typeof body.path === "string" ? body.path : "/";
  const what = kind === "contatto" ? (path.split("#")[1] || "").replace(/[^a-z]/g, "").slice(0, 20) : "";
  path = path.split("?")[0].split("#")[0].slice(0, 300 - (what ? what.length + 1 : 0)) || "/";
  if (!path.startsWith("/")) path = "/" + path;
  if (what) path += "#" + what;
  return { site, source, kind, path };
}

// supabase/functions/ai-visit/index.ts
var URL_DB = Deno.env.get("SUPABASE_URL");
var KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
var headers = { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" };
var cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
var known = /* @__PURE__ */ new Set();
var knownAt = 0;
async function knownSites() {
  if (Date.now() - knownAt < 10 * 60 * 1e3) return known;
  const res = await fetch(`${URL_DB}/rest/v1/clients?select=slug`, { headers });
  if (res.ok) {
    known = new Set((await res.json()).map((c) => c.slug));
    knownAt = Date.now();
  }
  return known;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return new Response("Solo POST", { status: 405, headers: cors });
  const raw = await req.text();
  if (raw.length > 2e3) return new Response("Troppo grande", { status: 413, headers: cors });
  const visit = parseVisit(raw);
  if (!visit) return new Response("Dati non validi", { status: 400, headers: cors });
  if (!(await knownSites()).has(visit.site)) return new Response(null, { status: 204, headers: cors });
  const res = await fetch(`${URL_DB}/rest/v1/ai_visits`, { method: "POST", headers: { ...headers, prefer: "return=minimal" }, body: JSON.stringify(visit) });
  return new Response(null, { status: res.ok ? 204 : 502, headers: cors });
});
