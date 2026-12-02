/* TrAIce: i contatti (CRM) dalla riga di comando. Lo usa la chat che manda le email ai potenziali clienti.
   Scrive nelle tabelle leads e lead_events del gestionale (migrazione 003_contatti.sql).

   NODE_USE_ENV_PROXY=1 node monitor/contatti.mjs <comando> [opzioni]

     cerca <email | sito | dominio | nome>      c'è già? (prima di scrivere a un'azienda)
     aggiungi --nome= --settore= --citta= --sito= --email= [--telefono=] [--indirizzo=] [--zona=1-9] [--note=]
     inviata --email= --oggetto= [--nome= --settore= --citta= --sito= --indirizzo= --zona=]   prima email mandata (aggiunge l'azienda se manca)
     zona --email= --zona=1-9 [--indirizzo=]     il Municipio di Milano (solo Milano città)
     richiamo --email= [--testo=]               richiamo mandato
     risposta --email= --testo= [--stato=ha risposto|interessata|non interessata]
     stato --email= --stato=                    cambia stato (da contattare, contattata, ha risposto, interessata, analisi fatta, non interessata)
     nota --email= --testo=
     lista [--settore=] [--stato=] [--richiamo]
     riepilogo                                  i numeri per settore
     zone                                       i numeri per Municipio di Milano, e chi di Milano non ha ancora la zona
     quartieri                                  i quartieri principali di ogni Municipio

   Al posto di --email si può dare --sito (o il dominio). Settori: dentisti, legali, estetica, immobiliare, industria, hotel. */
import { gestionale } from './gestionale.mjs';
import { SECTOR, STATUSES, MILANO_ZONES, domainOf, sectorOf, followupDue, sectorStats, zoneStats, isMilano } from '../app/leads.js';

const today = () => new Date().toISOString().slice(0, 10);

/** Il Municipio (1-9) da --zona: vale solo per Milano città. */
export function zoneOf(z, city) {
  if (z === undefined || z === null || z === '' || z === true) return null;
  const n = Number(String(z).replace(/[^0-9]/g, ''));
  if (!(n >= 1 && n <= 9)) throw new Error('--zona: il numero del Municipio di Milano, da 1 a 9');
  if (city && !isMilano(city)) throw new Error(`--zona vale solo per Milano città, non per ${city}`);
  return n;
}
const enc = encodeURIComponent;

export function crm(env = process.env, fetchImpl = globalThis.fetch) {
  const { call } = gestionale(env, fetchImpl);
  const author = env.TRAICE_AUTORE || 'Claude';

  /** Trova un'azienda per email, dominio del sito o nome (senza maiuscole). */
  async function find(key) {
    const k = String(key || '').trim().toLowerCase();
    if (!k) return null;
    const dom = domainOf(k);
    if (k.includes('@')) {
      const [byMail] = await call('GET', `leads?select=*&email=eq.${enc(k)}`);
      if (byMail) return byMail;
    }
    if (dom) {
      const [byDomain] = await call('GET', `leads?select=*&domain=eq.${enc(dom)}`);
      if (byDomain) return byDomain;
    }
    if (!k.includes('@') && !dom) {
      const all = await call('GET', 'leads?select=*');
      return all.find((l) => l.name.toLowerCase() === k) || null;
    }
    return null;
  }

  const event = (lead, kind, description) => call('POST', 'lead_events', { lead_id: lead.id, kind, description, author }, 'return=minimal');

  async function add(o) {
    if (!o.nome) throw new Error('Manca --nome');
    const email = o.email ? String(o.email).trim().toLowerCase() : null;
    const domain = domainOf(o.sito) || domainOf(email);
    const existing = (email && await find(email)) || (domain && await find(domain));
    if (existing) return { lead: existing, created: false };
    const [lead] = await call('POST', 'leads', {
      name: String(o.nome).trim(), sector: sectorOf(o.settore), city: o.citta || null,
      website: o.sito ? (/^https?:\/\//.test(o.sito) ? o.sito : `https://${o.sito}`) : null,
      domain, email, phone: o.telefono || null, notes: o.note || null, added_by: author,
      ...(o.indirizzo ? { address: o.indirizzo } : {}), ...(zoneOf(o.zona, o.citta) ? { zone: zoneOf(o.zona, o.citta) } : {}),
    }, 'return=representation');
    return { lead, created: true };
  }

  async function must(o) {
    const key = o.email || o.sito || o.nome;
    const lead = await find(key);
    if (!lead) throw new Error(`Nessuna azienda trovata per "${key}" (aggiungila prima con "aggiungi")`);
    return lead;
  }

  async function sent(o) {
    let lead = await find(o.email || o.sito);
    if (!lead) lead = (await add(o)).lead;
    if (lead.contacted_on) throw new Error(`A ${lead.name} abbiamo già scritto il ${lead.contacted_on}: niente seconda email`);
    const patch = { status: 'contattata', contacted_on: today(), subject: o.oggetto || null };
    const z = zoneOf(o.zona, lead.city || o.citta);
    if (z && !lead.zone) patch.zone = z;
    if (o.indirizzo && !lead.address) patch.address = o.indirizzo;
    if (o.email && !lead.email) patch.email = String(o.email).toLowerCase();
    await call('PATCH', `leads?id=eq.${lead.id}`, patch);
    await event(lead, 'email', `Prima email mandata a ${patch.email || lead.email || '?'}${o.oggetto ? `, oggetto «${o.oggetto}»` : ''}`);
    return { ...lead, ...patch };
  }

  async function followup(o) {
    const lead = await must(o);
    if (lead.followup_on) throw new Error(`A ${lead.name} il richiamo è già partito il ${lead.followup_on}`);
    await call('PATCH', `leads?id=eq.${lead.id}`, { followup_on: today() });
    await event(lead, 'richiamo', o.testo || 'Richiamo mandato');
    return lead;
  }

  async function reply(o) {
    const lead = await must(o);
    const status = o.stato || 'ha risposto';
    if (!['ha risposto', 'interessata', 'non interessata'].includes(status)) throw new Error('--stato per una risposta: ha risposto, interessata o non interessata');
    await call('PATCH', `leads?id=eq.${lead.id}`, { status, replied_on: lead.replied_on || today() });
    await event(lead, 'risposta', o.testo || 'Ha risposto');
    return { ...lead, status };
  }

  async function setStatus(o) {
    const lead = await must(o);
    if (!STATUSES.includes(o.stato)) throw new Error(`Stato non valido. Uno fra: ${STATUSES.join(', ')}`);
    if (o.stato === 'cliente') throw new Error('Cliente si diventa dal gestionale (pulsante "Diventa cliente"), così nasce anche la scheda cliente');
    await call('PATCH', `leads?id=eq.${lead.id}`, { status: o.stato });
    await event(lead, 'stato', `Stato: ${o.stato}`);
    return { ...lead, status: o.stato };
  }

  async function note(o) {
    const lead = await must(o);
    await event(lead, 'nota', o.testo);
    return lead;
  }

  async function setZone(o) {
    const lead = await must(o);
    const patch = { zone: zoneOf(o.zona, lead.city) };
    if (!patch.zone) throw new Error('Manca --zona (1-9)');
    if (o.indirizzo) patch.address = o.indirizzo;
    await call('PATCH', `leads?id=eq.${lead.id}`, patch);
    await event(lead, 'nota', `Zona: Municipio ${patch.zone}${o.indirizzo ? ` (${o.indirizzo})` : ''}`);
    return { ...lead, ...patch };
  }

  const list = () => call('GET', 'leads?select=*&order=created_at.desc');
  return { find, add, sent, followup, reply, setStatus, note, setZone, list };
}

/* ---------- riga di comando ---------- */
function parse(argv) {
  const o = { _: [] };
  for (const a of argv) {
    const m = a.match(/^--([a-z]+)(?:=([\s\S]*))?$/);
    if (m) o[m[1]] = m[2] === undefined ? true : m[2]; else o._.push(a);
  }
  return o;
}

const line = (l) => `${l.name} | ${SECTOR[l.sector]?.label || l.sector} | ${l.city || '-'}${l.zone ? ` (Municipio ${l.zone})` : isMilano(l.city) ? ' (SENZA ZONA)' : ''} | ${l.email || '-'} | ${l.status}${l.contacted_on ? ` (email ${l.contacted_on})` : ''}${followupDue(l) ? ' | DA RICHIAMARE' : ''}`;

async function cli() {
  const o = parse(process.argv.slice(2));
  const [cmd, arg] = o._;
  const c = crm();
  switch (cmd) {
    case 'cerca': {
      const l = await c.find(arg || o.email || o.sito || o.nome);
      console.log(l ? `GIÀ PRESENTE: ${line(l)}` : 'NON PRESENTE: si può scrivere');
      break;
    }
    case 'aggiungi': { const r = await c.add(o); console.log(`${r.created ? 'Aggiunta' : 'Già presente'}: ${line(r.lead)}`); break; }
    case 'inviata': { const l = await c.sent(o); console.log(`Segnata: ${line(l)}`); break; }
    case 'richiamo': { const l = await c.followup(o); console.log(`Richiamo segnato: ${l.name}`); break; }
    case 'risposta': { const l = await c.reply(o); console.log(`Risposta segnata: ${line(l)}`); break; }
    case 'stato': { const l = await c.setStatus(o); console.log(`Stato: ${line(l)}`); break; }
    case 'zona': { const l = await c.setZone(o); console.log(`Zona: ${line(l)}`); break; }
    case 'zone': {
      const z = zoneStats(await c.list());
      for (const r of z.rows) console.log(`${r.label} (${r.area})`.padEnd(64), `aziende ${r.total}  contattate ${r.contacted}  risposte ${r.replies}  clienti ${r.clients}`);
      if (z.unzoned.length) console.log(`\nDi Milano SENZA ZONA (da sistemare con "zona"): ${z.unzoned.map((l) => l.name).join(', ')}`);
      break;
    }
    case 'quartieri': for (const r of MILANO_ZONES) console.log(`${r.label}: ${r.quartieri.join(', ')}`); break;
    case 'nota': { const l = await c.note(o); console.log(`Nota aggiunta a ${l.name}`); break; }
    case 'lista': {
      const all = (await c.list()).filter((l) => (!o.settore || l.sector === sectorOf(o.settore)) && (!o.stato || l.status === o.stato) && (!o.richiamo || followupDue(l)));
      console.log(all.map(line).join('\n') || 'Nessuna azienda.');
      break;
    }
    case 'riepilogo': {
      const { rows, total } = sectorStats(await c.list());
      for (const r of [...rows, total]) console.log(`${r.label.padEnd(30)} aziende ${String(r.total).padStart(3)}  contattate ${String(r.contacted).padStart(3)}  risposte ${String(r.replies).padStart(3)}${r.rate == null ? '' : ` (${r.rate}%)`}  interessate ${r.interested}  clienti ${r.clients}`);
      break;
    }
    default:
      console.log('Comandi: cerca, aggiungi, inviata, zona, richiamo, risposta, stato, nota, lista, riepilogo, zone, quartieri (vedi in cima a monitor/contatti.mjs)');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) cli().catch((e) => { console.error(e.message); process.exit(1); });
