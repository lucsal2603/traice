#!/usr/bin/env node
/* TrAIce: i partner che ci portano clienti (Luca, 19/12/2026). Ogni partner ha:
   - il suo link, traice.it/<nome>: apre il modulo dell'analisi gratuita e lo ricorda per 60 giorni;
   - la sua pagina, traice.it/partner/?k=<chiave>: quante persone hanno aperto il link, chi ha chiesto l'analisi
     e a che punto è (mai email né telefono).
   Il database deve avere la migrazione supabase/migrations/008_partner.sql.

   NODE_USE_ENV_PROXY=1 node monitor/partner.mjs nuovo <nome-nel-link> --nome="Nome Cognome"
        crea il partner nel database e la cartella <nome-nel-link>/ del sito (da pubblicare con un commit)
   NODE_USE_ENV_PROXY=1 node monitor/partner.mjs elenco
        i partner, coi loro link e i loro numeri
   NODE_USE_ENV_PROXY=1 node monitor/partner.mjs richiesta <nome-nel-link> --nome="Mario Rossi" [--sito=rossi.it]
        aggiunge a mano chi è arrivato da lui senza passare dal link (DM su Instagram, telefonata) */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gestionale } from './gestionale.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SLUG = /^[a-z0-9][a-z0-9-]{1,30}$/;
/** Nomi che il sito usa già o potrebbe usare: mai come link di un partner. */
const RISERVATI = new Set(['partner', 'assets', 'app', 'analisi', 'privacy', 'tag', 'scheda', 'social', 'video', 'clienti', 'monitor', 'scripts', 'supabase', 'tests', 'integrations', 'crescita', 'node-modules', 'blog', 'contatti', 'admin', 'login']);

/** Il nome nel link è valido e libero (niente cartelle del sito con lo stesso nome)? */
export function controllaSlug(slug, root = ROOT) {
  if (!SLUG.test(slug || '')) return 'Il nome nel link vuole solo lettere minuscole, numeri e trattini (2-31 caratteri), es. marco-rossi';
  if (RISERVATI.has(slug) || slug.startsWith('geo-')) return `«${slug}» è un nome che il sito usa già`;
  const cartelle = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name.toLowerCase());
  if (cartelle.includes(slug) && !existsSync(join(root, slug, '.partner'))) return `Nel sito c'è già una cartella «${slug}»`;
  return null;
}

/** La pagina del link: porta subito al modulo dell'analisi, col partner attaccato. */
export function paginaLink(slug) {
  const dove = `/?p=${slug}#contatti`;
  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>TrAIce | Analisi gratuita: come ti vedono le AI</title>
  <meta name="description" content="Scopri se ChatGPT e le altre intelligenze artificiali consigliano la tua azienda. Analisi gratuita di TrAIce.">
  <meta name="robots" content="noindex">
  <link rel="canonical" href="https://traice.it/">
  <meta property="og:type" content="website">
  <meta property="og:title" content="TrAIce | Come ti vedono le AI">
  <meta property="og:description" content="Scopri se ChatGPT e le altre intelligenze artificiali consigliano la tua azienda. Analisi gratuita.">
  <meta property="og:url" content="https://traice.it/${slug}/">
  <meta property="og:image" content="https://traice.it/assets/img/og-traice.png">
  <meta property="og:locale" content="it_IT">
  <meta property="og:site_name" content="TrAIce">
  <meta http-equiv="refresh" content="0; url=${dove}">
  <link rel="icon" href="/assets/img/favicon.ico" sizes="48x48">
  <!-- Link del partner «${slug}» (monitor/partner.mjs): porta al modulo dell'analisi, il sito conta il clic. -->
  <script>location.replace(${JSON.stringify(dove)});</script>
  <style>body{margin:0;background:#FAF6EE;color:#0A0B0B;font:18px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}a{color:#0046FD}</style>
</head>
<body>
  <p><a href="${dove}">Vai a TrAIce</a></p>
</body>
</html>
`;
}

export function scriviLink(slug, root = ROOT) {
  const dir = join(root, slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), paginaLink(slug));
  writeFileSync(join(dir, '.partner'), 'Cartella del link di un partner, creata da monitor/partner.mjs.\n');
  return dir;
}

const pagina = (token) => `https://traice.it/partner/?k=${token}`;

async function main(argv) {
  const [cmd, slugArg] = argv.filter((a) => !a.startsWith('--'));
  const opt = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; }));
  const { call } = gestionale();
  const slug = (slugArg || '').toLowerCase();

  if (cmd === 'nuovo') {
    const no = controllaSlug(slug);
    if (no) throw new Error(no);
    if (!opt.nome) throw new Error('Manca --nome="Nome Cognome"');
    const token = randomBytes(24).toString('base64url');
    const [p] = await call('POST', 'partners', { slug, name: opt.nome.trim(), token }, 'return=representation');
    scriviLink(slug);
    console.log(`Partner creato: ${p.name}\n  Link da mettere in bio: https://traice.it/${slug}\n  La sua pagina coi numeri: ${pagina(token)}\n  Ora pubblica la cartella ${slug}/ con un commit su main.`);
    return;
  }
  if (cmd === 'elenco') {
    const lista = await call('GET', 'partners?select=id,slug,name,token,active,created_at&order=created_at');
    if (!lista.length) { console.log('Nessun partner.'); return; }
    for (const p of lista) {
      const [clic, richieste] = await Promise.all([
        call('GET', `partner_clicks?select=new_person&partner_id=eq.${p.id}`),
        call('GET', `partner_requests?select=id&partner_id=eq.${p.id}`),
      ]);
      console.log(`${p.name}${p.active ? '' : ' (spento)'}\n  https://traice.it/${p.slug}\n  ${pagina(p.token)}\n  ${clic.filter((c) => c.new_person).length} persone, ${clic.length} clic, ${richieste.length} richieste`);
    }
    return;
  }
  if (cmd === 'richiesta') {
    if (!opt.nome) throw new Error('Manca --nome="Nome della persona"');
    const [p] = await call('GET', `partners?select=id,name&slug=eq.${encodeURIComponent(slug)}`);
    if (!p) throw new Error(`Nessun partner «${slug}»`);
    await call('POST', 'partner_requests', { partner_id: p.id, person: opt.nome.trim(), website: opt.sito || null });
    console.log(`Aggiunta alla pagina di ${p.name}: ${opt.nome.trim()}${opt.sito ? ` (${opt.sito})` : ''}.`);
    return;
  }
  console.log('Uso: node monitor/partner.mjs nuovo <nome-nel-link> --nome="Nome Cognome" | elenco | richiesta <nome-nel-link> --nome="..." [--sito=...]');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
