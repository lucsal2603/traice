// TrAIce: riceve dal tag le visite arrivate dagli assistenti AI e le salva in ai_visits.
// Deploy (una volta): supabase functions deploy ai-visit --no-verify-jwt
// Indirizzo da mettere nel campo "beacon" della configurazione GEO:
//   https://<progetto>.supabase.co/functions/v1/ai-visit
import { parseVisit } from './validate.js';

const URL_DB = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers = { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };

// i siti esistenti, letti al massimo ogni 10 minuti: le visite di siti sconosciuti si scartano
let known: Set<string> = new Set();
let knownAt = 0;
async function knownSites(): Promise<Set<string>> {
  if (Date.now() - knownAt < 10 * 60 * 1000) return known;
  const res = await fetch(`${URL_DB}/rest/v1/clients?select=slug`, { headers });
  if (res.ok) {
    known = new Set((await res.json()).map((c: { slug: string }) => c.slug));
    knownAt = Date.now();
  }
  return known;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return new Response('Solo POST', { status: 405, headers: cors });
  const raw = await req.text();
  if (raw.length > 2000) return new Response('Troppo grande', { status: 413, headers: cors });
  const visit = parseVisit(raw);
  if (!visit) return new Response('Dati non validi', { status: 400, headers: cors });
  if (!(await knownSites()).has(visit.site)) return new Response(null, { status: 204, headers: cors });
  const res = await fetch(`${URL_DB}/rest/v1/ai_visits`, { method: 'POST', headers: { ...headers, prefer: 'return=minimal' }, body: JSON.stringify(visit) });
  return new Response(null, { status: res.ok ? 204 : 502, headers: cors });
});
