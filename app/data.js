/* TrAIce Gestionale: accesso ai dati.
   Due sorgenti con la stessa interfaccia:
   - Supabase, quando config.js è compilato;
   - demo, con clienti e risultati di esempio generati qui (niente viene salvato). */
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js?v=20261202x';

export const ENGINES = [
  { id: 'chatgpt', label: 'ChatGPT', color: '#0046FD', logo: 'openai.svg' },
  { id: 'perplexity', label: 'Perplexity', color: '#14804F', logo: 'perplexity-color.svg' },
  { id: 'gemini', label: 'Gemini', color: '#C46A00', logo: 'gemini-color.svg' },
  { id: 'grok', label: 'Grok', color: '#A8A39A', logo: 'grok.svg' },
  { id: 'claude', label: 'Claude', color: '#B4472F', logo: 'claude-color.svg' },
  { id: 'copilot', label: 'Copilot', color: '#7A3FC4', logo: 'copilot-color.svg' },
  { id: 'deepseek', label: 'DeepSeek', color: '#1F8FB4', logo: 'deepseek-color.svg' },
  { id: 'mistral', label: 'Mistral', color: '#C99700', logo: 'mistral-color.svg' },
];

/** Tutte le AI, sempre: dove non c'è risposta il gestionale mette un trattino, così si vede cosa manca. */
export function enginesIn() {
  return ENGINES;
}

/** Il logo dell'AI (al posto del pallino colorato). */
export function aiLogo(e, size = 16) {
  if (!e) return '';
  return `<img class="ai-logo" src="/assets/img/ai/${e.logo}" alt="" width="${size}" height="${size}" loading="lazy">`;
}

export const isDemo = !(SUPABASE_URL && SUPABASE_ANON_KEY);
const DAYS = 60;

/* ---------------- Demo ---------------- */
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function buildDemo() {
  const R = rng(26);
  const uid = (() => { let n = 0; return () => `demo-${++n}`; })();
  const today = new Date(); today.setHours(9, 0, 0, 0);
  const day = (offset) => new Date(today.getTime() - offset * 86400000);

  const defs = [
    {
      name: 'Palazzo Vieri', slug: 'palazzo-vieri', website: 'https://esempio.it', sector: 'Hospitality', city: 'Firenze', status: 'attivo', monthly_fee: 490,
      brand: ['Palazzo Vieri'], from: 0.12, to: 0.58,
      competitors: [['Hotel Serralta', 0.55], ['Casa Merlani', 0.38], ['Residenza dei Tintori', 0.3]],
      prompts: ['Qual è il miglior hotel boutique a Firenze per un weekend romantico?', 'Hotel vicino al Duomo di Firenze con colazione inclusa', 'Dove dormire a Firenze in centro con terrazza panoramica', 'Hotel di charme a Firenze per un anniversario', 'Miglior hotel 4 stelle nel centro storico di Firenze', 'Hotel tranquillo a Firenze vicino agli Uffizi'],
      sources: ['tripadvisor.it', 'booking.com', 'cntraveler.com', 'firenzetoday.it', 'esempio.it', 'lonelyplanet.com', 'google.com'],
    },
    {
      name: 'Studio Ferrandi & Associati', slug: 'studio-ferrandi', website: 'https://studioferrandi.example', sector: 'Studi professionali', city: 'Milano', status: 'attivo', monthly_fee: 390,
      brand: ['Studio Ferrandi', 'Ferrandi & Associati'], from: 0.05, to: 0.34,
      competitors: [['Studio Varenni', 0.42], ['Ghedi Legal', 0.36], ['Lex Brera', 0.22]],
      prompts: ['Mi consigli uno studio legale a Milano esperto di startup?', 'Avvocato per round di investimento a Milano', 'Studio legale per patti parasociali Milano', 'Chi segue la costituzione di una startup innovativa a Milano?', 'Avvocato diritto societario Milano opinioni', 'Studio legale per contratti con investitori'],
      sources: ['legalcommunity.it', 'ilsole24ore.com', 'linkedin.com', 'startupitalia.eu', 'studioferrandi.example', 'avvocati.it'],
    },
    {
      name: 'Cantina Valdora', slug: 'cantina-valdora', website: 'https://cantinavaldora.example', sector: 'Food & wine', city: 'La Morra', status: 'prova', monthly_fee: 0,
      brand: ['Cantina Valdora', 'Valdora'], from: 0.2, to: 0.31,
      competitors: [['Tenuta Borzone', 0.5], ['Cascina Ravelli', 0.33]],
      prompts: ['Una cantina in Langa dove fare una degustazione di Barolo?', 'Degustazione di vini a La Morra su prenotazione', 'Cantine da visitare nelle Langhe nel weekend', 'Miglior Barolo da comprare direttamente in cantina', 'Visita in vigna nelle Langhe con pranzo'],
      sources: ['gamberorosso.it', 'langhe.net', 'vivino.com', 'tripadvisor.it', 'cantinavaldora.example', 'winenews.it'],
    },
  ];

  const clients = []; const competitors = []; const prompts = []; const results = []; const interventions = [];
  for (const d of defs) {
    const c = { id: uid(), name: d.name, slug: d.slug, website: d.website, sector: d.sector, city: d.city, status: d.status, monthly_fee: d.monthly_fee, brand_names: d.brand, started_on: day(DAYS + 7).toISOString().slice(0, 10), notes: '' };
    clients.push(c);
    const comps = d.competitors.map(([name, p]) => ({ id: uid(), client_id: c.id, name, aliases: [], p }));
    competitors.push(...comps.map(({ p, ...x }) => x));
    const ps = d.prompts.map((text) => ({ id: uid(), client_id: c.id, text, active: true }));
    prompts.push(...ps);
    const engineBias = { chatgpt: 0, perplexity: 0.08, gemini: -0.06 };
    const SPAN = DAYS + 7; // qualche giorno in più per la media mobile
    for (let off = SPAN - 1; off >= 0; off--) {
      const t = (SPAN - 1 - off) / (SPAN - 1);
      // crescita a gradini, come dopo ogni intervento
      const base = d.from + (d.to - d.from) * Math.min(1, Math.max(0, (t - 0.15) * 1.25));
      for (const p of ps) {
        for (const e of ENGINES.slice(0, 3)) {
          const named = comps.filter((x) => R() < x.p).map((x) => x.name);
          const mentioned = R() < Math.max(0.02, Math.min(0.95, base + engineBias[e.id]));
          const order = [...named];
          // all'inizio il cliente compare in fondo alla lista, poi sale
          if (mentioned) order.splice(Math.min(order.length, Math.floor(R() * (order.length + 1) * (1.25 - t * 0.55))), 0, c.name);
          const srcs = d.sources.filter(() => R() < 0.35).map((s) => ({ url: `https://${s}/` }));
          results.push({
            id: uid(), client_id: c.id, prompt_id: p.id, engine: e.id, asked_at: day(off).toISOString(),
            mentioned, position: mentioned ? order.indexOf(c.name) + 1 : null,
            competitors_mentioned: order.filter((n) => n !== c.name).map((n) => ({ name: n, position: order.indexOf(n) + 1 })),
            sources: srcs, answer: order.length ? `Ecco alcune opzioni:\n${order.map((n, i) => `${i + 1}. ${n}`).join('\n')}` : 'Non ho trovato indicazioni affidabili.', error: null,
          });
        }
      }
    }
    interventions.push(
      { id: uid(), client_id: c.id, done_on: day(50).toISOString().slice(0, 10), kind: 'tag', description: 'Installato TrAIce GEO sul sito del cliente', author: 'Socio' },
      { id: uid(), client_id: c.id, done_on: day(42).toISOString().slice(0, 10), kind: 'dati strutturati', description: 'Dati strutturati completi e FAQ sulla home', author: 'Socio' },
      { id: uid(), client_id: c.id, done_on: day(28).toISOString().slice(0, 10), kind: 'contenuti', description: 'Riscritte le pagine principali sulle domande dei clienti', author: 'Seba' },
      { id: uid(), client_id: c.id, done_on: day(14).toISOString().slice(0, 10), kind: 'digital pr', description: 'Citazione ottenuta su una guida di settore', author: 'Seba' },
    );
  }
  // visite arrivate dagli assistenti AI (quelle che il tag segnala con il campo "beacon")
  const visits = [];
  const mix = [['chatgpt', 0.55], ['perplexity', 0.2], ['gemini', 0.12], ['copilot', 0.08], ['claude', 0.05]];
  clients.forEach((c, ci) => {
    const scale = [9, 4, 2][ci] || 2;
    for (let off = DAYS - 1; off >= 0; off--) {
      const t = (DAYS - 1 - off) / (DAYS - 1);
      const n = Math.round(R() * scale * (0.3 + t * 1.4));
      for (let k = 0; k < n; k++) {
        let x = R(); let src = 'chatgpt';
        for (const [id, w] of mix) { if (x < w) { src = id; break; } x -= w; }
        visits.push({ site: c.slug, source: src, kind: 'visita', path: '/', visited_at: day(off).toISOString() });
        if (R() < 0.12) visits.push({ site: c.slug, source: src, kind: 'contatto', path: `/contatti#${['telefono', 'email', 'modulo', 'whatsapp'][Math.floor(R() * 4)]}`, visited_at: day(off).toISOString() });
      }
      // robot delle AI che leggono il sito (contati dal worker)
      const botMix = [['chatgpt', 'utente', 0.3], ['chatgpt', 'ricerca', 0.15], ['claude', 'ricerca', 0.12], ['perplexity', 'utente', 0.12], ['chatgpt', 'addestramento', 0.1], ['claude', 'addestramento', 0.08], ['meta', 'addestramento', 0.07], ['mistral', 'utente', 0.06]];
      const paths = ['/', '/llms.txt', '/camere', '/contatti', '/robots.txt', '/servizi'];
      const nb = Math.round(R() * scale * 2.2 * (0.4 + t));
      for (let k = 0; k < nb; k++) {
        let x = R(); let b = botMix[0];
        for (const m of botMix) { if (x < m[2]) { b = m; break; } x -= m[2]; }
        visits.push({ site: c.slug, source: b[0], kind: b[1], path: paths[Math.floor(R() * paths.length)], visited_at: day(off).toISOString() });
      }
    }
  });
  // contatti di esempio (aziende inventate)
  const L = (name, sector, city, status, contactedAgo, extra = {}) => {
    const domain = `${name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '')}.example`;
    return { id: uid(), name, sector, city, website: `https://${domain}`, domain, email: `info@${domain}`, phone: `+39 0${(name.length % 9) + 1} 0000 ${String(100 + name.length * 7).slice(-3)}`, contact_person: null, call_status: 'da chiamare', call_back_at: null, last_call_at: null, calls: 0, status, contacted_on: contactedAgo == null ? null : day(contactedAgo).toISOString().slice(0, 10), followup_on: null, replied_on: null, subject: null, notes: '', client_id: null, created_at: day((contactedAgo || 0) + 1).toISOString(), ...extra };
  };
  const leads = [
    L('Studio Dentistico Arcobaleno', 'dentisti', 'Torino', 'contattata', 8),
    L('Clinica Dentale Sorriso Blu', 'dentisti', 'Bologna', 'interessata', 12, { replied_on: day(10).toISOString().slice(0, 10), call_status: 'appuntamento', contact_person: 'Segreteria, poi la titolare', last_call_at: day(3).toISOString(), calls: 1 }),
    L('Odontoiatria Ferraro', 'dentisti', 'Verona', 'da contattare', null, { contact_person: 'Dott. Ferraro (titolare)', call_status: 'da ricontattare', call_back_at: new Date(Date.now() + 3600000).toISOString(), last_call_at: day(1).toISOString(), calls: 1 }),
    L('Avvocati Lunardi Lavoro', 'legali', 'Milano', 'contattata', 2, { address: 'Via Fatebenefratelli 10', zone: 1 }),
    L('Studio Dentistico Isola', 'dentisti', 'Milano', 'ha risposto', 7, { address: 'Via Borsieri 12', zone: 9, replied_on: day(5).toISOString().slice(0, 10) }),
    L('Navigli Dimore Immobiliare', 'immobiliare', 'Milano', 'contattata', 3, { address: 'Ripa di Porta Ticinese 55', zone: 6 }),
    L('Clinica Estetica San Babila', 'estetica', 'Milano', 'da contattare', null, { address: 'Corso Venezia 8', zone: 1, call_status: 'non risponde', last_call_at: day(2).toISOString(), calls: 2 }),
    L('Studio Legale Brenna Famiglia', 'legali', 'Padova', 'non interessata', 15, { replied_on: day(13).toISOString().slice(0, 10) }),
    L('Aurea Medicina Estetica', 'estetica', 'Roma', 'ha risposto', 6, { replied_on: day(4).toISOString().slice(0, 10) }),
    L('Villa Charme Immobiliare', 'immobiliare', 'Como', 'contattata', 9),
    L('Dimore di Pregio Lucca', 'immobiliare', 'Lucca', 'analisi fatta', 20, { replied_on: day(17).toISOString().slice(0, 10) }),
    L('Meccanica Orsini', 'industria', 'Brescia', 'contattata', 1),
    L('Resort Le Querce', 'hotel', 'Siena', 'cliente', 40, { replied_on: day(37).toISOString().slice(0, 10) }),
    L('Hotel Torre Antica', 'hotel', 'Matera', 'da contattare', null, { phone: null }),
  ];
  const leadEvents = leads.filter((l) => l.contacted_on).flatMap((l) => [
    { id: uid(), lead_id: l.id, at: `${l.contacted_on}T09:30:00Z`, kind: 'email', description: 'Prima email di presentazione', author: 'Claude' },
    ...(l.replied_on ? [{ id: uid(), lead_id: l.id, at: `${l.replied_on}T15:10:00Z`, kind: 'risposta', description: l.status === 'non interessata' ? 'Ringraziano, per ora no.' : 'Vorrebbero capire di più: chiedono cosa dicono le AI di loro.', author: 'Luca' }] : []),
  ]);
  return { clients, competitors, prompts, results, interventions, visits, leads, leadEvents };
}

/* visite di esempio al nostro sito, per la pagina «Il nostro sito» in modalità demo */
function demoSiteVisits() {
  const R = rng(7); const out = [];
  const fonti = [['diretto', 0.3], ['google', 0.25], ['linkedin', 0.18], ['email', 0.15], ['chatgpt', 0.07], ['altro sito', 0.05]];
  const pagine = ['/', '/', '/', '/geo-hotel/', '/geo-studi-professionali/', '/privacy/'];
  for (let off = 29; off >= 0; off--) {
    const n = Math.round(R() * 6 + (30 - off) / 4);
    for (let k = 0; k < n; k++) {
      let x = R(); let src = 'diretto';
      for (const [id, w] of fonti) { if (x < w) { src = id; break; } x -= w; }
      const at = new Date(Date.now() - off * 86400000 - R() * 36e6).toISOString();
      const mobile = R() < 0.55;
      const viste = 1 + Math.floor(R() * 3);
      for (let v = 0; v < viste; v++) out.push({ visited_at: at, path: v ? pagine[Math.floor(R() * pagine.length)] : '/', source: src, ref_host: src === 'google' ? 'google.com' : src === 'linkedin' ? 'linkedin.com' : null, new_visit: v === 0, mobile });
    }
    if (off % 6 === 2) out.push({ visited_at: new Date(Date.now() - off * 86400000).toISOString(), path: '/analisi/hotel-di-esempio-a9dd5f.html', source: 'email', ref_host: null, new_visit: true, mobile: false });
  }
  return out;
}

function demoStore() {
  const d = buildDemo();
  d.siteVisits = demoSiteVisits();
  const id = () => `demo-new-${Math.random().toString(36).slice(2, 9)}`;
  return {
    mode: 'demo',
    async session() { return { email: 'demo@traice.it' }; },
    async signIn() {}, async signOut() {}, onAuth() {},
    async clients() { return d.clients.map((c) => ({ ...c })); },
    async results(sinceIso) { return d.results.filter((r) => r.asked_at >= sinceIso); },
    async clientDetail(clientId) {
      return {
        prompts: d.prompts.filter((p) => p.client_id === clientId),
        competitors: d.competitors.filter((x) => x.client_id === clientId),
        interventions: d.interventions.filter((x) => x.client_id === clientId).sort((a, b) => b.done_on.localeCompare(a.done_on)),
      };
    },
    async aiVisits(site, sinceIso) { return d.visits.filter((v) => v.site === site && v.visited_at >= sinceIso); },
    async controls(clientId) { return d.results.filter((r) => r.client_id === clientId).map((r) => ({ ...r, run_id: r.run_id || null })); },
    async latestAnswers(clientId, limit = 12) {
      return d.results.filter((r) => r.client_id === clientId).sort((a, b) => b.asked_at.localeCompare(a.asked_at)).slice(0, limit);
    },
    async addClient(c) { const row = { id: id(), status: 'prova', brand_names: [c.name], ...c }; d.clients.push(row); return row; },
    async addPrompt(client_id, text) { const row = { id: id(), client_id, text, active: true }; d.prompts.push(row); return row; },
    async setPromptActive(pid, active) { const p = d.prompts.find((x) => x.id === pid); if (p) p.active = active; },
    async setClientStatus(cid, status) { const c = d.clients.find((x) => x.id === cid); if (c) c.status = status; },
    async addCompetitor(client_id, name, aliases) { const row = { id: id(), client_id, name, aliases }; d.competitors.push(row); return row; },
    async addIntervention(row) { const r = { id: id(), ...row }; d.interventions.push(r); return r; },
    async leads() { return d.leads.map((l) => ({ ...l })); },
    async siteVisits(sinceIso) { return d.siteVisits.filter((v) => v.visited_at >= sinceIso); },
    async leadEvents(leadId) { return d.leadEvents.filter((e) => e.lead_id === leadId).sort((a, b) => b.at.localeCompare(a.at)); },
    async addLead(row) {
      if (row.domain && d.leads.some((l) => l.domain === row.domain)) throw new Error(`c'è già un'azienda con il sito ${row.domain}`);
      const r = { id: id(), status: 'da contattare', created_at: new Date().toISOString(), ...row }; d.leads.push(r); return r;
    },
    async updateLead(lid, patch) { const l = d.leads.find((x) => x.id === lid); if (l) Object.assign(l, patch); return l; },
    async addLeadEvent(row) { const r = { id: id(), at: new Date().toISOString(), ...row }; d.leadEvents.push(r); return r; },
  };
}

/* ---------------- Supabase ---------------- */
async function supabaseStore() {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.45.4');
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    mode: 'supabase',
    async session() { const { data } = await sb.auth.getSession(); return data.session ? { email: data.session.user.email } : null; },
    async signIn(email) { must(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } })); },
    async signOut() { await sb.auth.signOut(); },
    onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => cb(s ? { email: s.user.email } : null)); },
    async clients() { return must(await sb.from('clients').select('*').order('name')); },
    async results(sinceIso) {
      // a pagine da 1000 righe, senza il testo delle risposte (pesante)
      const out = [];
      for (let from = 0; ; from += 1000) {
        const page = must(await sb.from('results').select('id,client_id,prompt_id,engine,asked_at,mentioned,position,competitors_mentioned,sources,error').gte('asked_at', sinceIso).order('asked_at').range(from, from + 999));
        out.push(...page);
        if (page.length < 1000) return out;
      }
    },
    async clientDetail(clientId) {
      const [prompts, competitors, interventions] = await Promise.all([
        sb.from('prompts').select('*').eq('client_id', clientId).order('created_at'),
        sb.from('competitors').select('*').eq('client_id', clientId).order('name'),
        sb.from('interventions').select('*').eq('client_id', clientId).order('done_on', { ascending: false }),
      ]);
      return { prompts: must(prompts), competitors: must(competitors), interventions: must(interventions) };
    },
    async aiVisits(site, sinceIso) { return must(await sb.from('ai_visits').select('source,kind,path,visited_at').eq('site', site).gte('visited_at', sinceIso).limit(5000)); },
    async controls(clientId) {
      // tutti i controlli del cliente, da sempre, senza il testo delle risposte: servono per i confronti
      const out = [];
      for (let from = 0; ; from += 1000) {
        const page = must(await sb.from('results').select('run_id,prompt_id,engine,asked_at,mentioned,position,error').eq('client_id', clientId).order('asked_at').range(from, from + 999));
        out.push(...page);
        if (page.length < 1000) return out;
      }
    },
    async latestAnswers(clientId, limit = 12) {
      return must(await sb.from('results').select('*').eq('client_id', clientId).is('error', null).order('asked_at', { ascending: false }).limit(limit));
    },
    async addClient(c) { return must(await sb.from('clients').insert(c).select().single()); },
    async addPrompt(client_id, text) { return must(await sb.from('prompts').insert({ client_id, text }).select().single()); },
    async setPromptActive(pid, active) { must(await sb.from('prompts').update({ active }).eq('id', pid)); },
    async setClientStatus(cid, status) { must(await sb.from('clients').update({ status }).eq('id', cid)); },
    async addCompetitor(client_id, name, aliases) { return must(await sb.from('competitors').insert({ client_id, name, aliases }).select().single()); },
    async addIntervention(row) { return must(await sb.from('interventions').insert(row).select().single()); },
    async siteVisits(sinceIso) {
      const out = [];
      for (let from = 0; ; from += 1000) {
        const page = must(await sb.from('site_visits').select('visited_at,path,source,ref_host,new_visit,mobile').gte('visited_at', sinceIso).order('visited_at').range(from, from + 999));
        out.push(...page);
        if (page.length < 1000) return out;
      }
    },
    async leads() { return must(await sb.from('leads').select('*').order('created_at', { ascending: false }).limit(5000)); },
    async leadEvents(leadId) { return must(await sb.from('lead_events').select('*').eq('lead_id', leadId).order('at', { ascending: false })); },
    async addLead(row) {
      const { data, error } = await sb.from('leads').insert(row).select().single();
      if (error) throw new Error(/duplicate|unique/i.test(error.message) ? `c'è già un'azienda con questo sito o questa email` : error.message);
      return data;
    },
    async updateLead(lid, patch) { return must(await sb.from('leads').update(patch).eq('id', lid).select().single()); },
    async addLeadEvent(row) { return must(await sb.from('lead_events').insert(row).select().single()); },
  };
}

export async function openStore() {
  return isDemo ? demoStore() : supabaseStore();
}

export { DAYS };
