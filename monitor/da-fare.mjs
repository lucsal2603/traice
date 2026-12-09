/* TrAIce: le cose da fare scritte nelle chiamate (Sebastian e Luca, 9/12/2026).
   Chi chiama scrive nel gestionale, sotto «Da fare per Claude», cosa va fatto dopo la telefonata
   (la mail con l'analisi, una risposta, un'informazione da mandare). Nella storia del contatto la riga
   diventa «Chiamata (Seba). Da ricontattare. … Per Claude: …».
   Il giro di Claude, ogni ora nei giorni feriali, lancia questo programma, fa quello che c'è scritto
   (regole in GESTIONALE.md, «Le note per Claude») e lo segna fatto: una riga nella storia firmata «Claude».
   Legge anche la nota delle aziende aggiunte a mano nei Contatti (dal 9/12/2026).
   Una richiesta conta come fatta quando dopo di lei, nello stesso contatto, c'è una riga firmata Claude.

   NODE_USE_ENV_PROXY=1 node monitor/da-fare.mjs                       elenco di quello che resta da fare
   NODE_USE_ENV_PROXY=1 node monitor/da-fare.mjs --fatto=<id contatto> --testo="Bozza pronta…"
                                                                        segna fatto (riga «nota» firmata Claude) */
import { gestionale } from './gestionale.mjs';

export const SEGNO = 'Per Claude:';
/** Da quando il giro legge anche le note delle aziende nuove. */
const DAL = '2026-12-09T15:00:00Z';

/** Le richieste ancora aperte: righe con «Per Claude:» senza una riga di Claude dopo, nello stesso contatto. */
export function aperte(eventi) {
  const perLead = new Map();
  for (const e of [...eventi].sort((a, b) => a.at.localeCompare(b.at))) {
    if (!perLead.has(e.lead_id)) perLead.set(e.lead_id, []);
    perLead.get(e.lead_id).push(e);
  }
  const out = [];
  for (const lista of perLead.values()) {
    lista.forEach((e, i) => {
      const k = (e.description || '').indexOf(SEGNO);
      if (k < 0 || e.author === 'Claude') return;
      if (lista.slice(i + 1).some((d) => d.author === 'Claude')) return;
      out.push({ ...e, richiesta: e.description.slice(k + SEGNO.length).trim(), storia: lista.slice(0, i + 1) });
    });
  }
  return out;
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/s); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  const { call } = gestionale();
  if (args.fatto) {
    if (!args.testo) throw new Error('Manca --testo="cosa è stato fatto"');
    await call('POST', 'lead_events', { lead_id: args.fatto, kind: 'nota', description: `Fatto da Claude: ${args.testo}`, author: 'Claude' });
    console.log('Segnato fatto.');
    return;
  }
  const eventi = await call('GET', 'lead_events?select=id,lead_id,at,kind,description,author&order=at.asc');
  const da = aperte(eventi);
  /* anche le aziende aggiunte a mano con una nota (es. «fare analisi e mandamela a me»), finché Claude non ci scrive */
  const nuove = await call('GET', `leads?select=id,notes,created_at,added_by&created_at=gte.${DAL}&notes=not.is.null&added_by=not.in.(Claude,sito)`);
  for (const l of nuove) {
    if (!l.notes.trim() || eventi.some((e) => e.lead_id === l.id && e.author === 'Claude')) continue;
    da.push({ lead_id: l.id, at: l.created_at, richiesta: `(nota dell'azienda nuova, aggiunta da ${l.added_by}) ${l.notes}`, storia: eventi.filter((e) => e.lead_id === l.id) });
  }
  if (!da.length) { console.log('Niente da fare.'); return; }
  const ids = [...new Set(da.map((e) => e.lead_id))];
  const leads = await call('GET', `leads?select=id,name,sector,city,website,email,phone,contact_person,status,call_status,call_back_at,notes&id=in.(${ids.join(',')})`);
  const L = Object.fromEntries(leads.map((l) => [l.id, l]));
  for (const e of da) {
    const l = L[e.lead_id] || {};
    console.log(`\n=== ${l.name} (contatto ${e.lead_id})`);
    console.log(`Richiesta del ${e.at.slice(0, 16).replace('T', ' ')}: ${e.richiesta}`);
    console.log(`Settore ${l.sector || '?'}, ${l.city || '?'}; sito ${l.website || '-'}; email ${l.email || '-'}; chi risponde ${l.contact_person || '-'}; stato ${l.status}, chiamata ${l.call_status}`);
    if (l.notes) console.log(`Note: ${l.notes}`);
    console.log('Storia:');
    for (const s of e.storia) console.log(`  ${s.at.slice(0, 16).replace('T', ' ')} ${s.kind} (${s.author || '-'}): ${s.description}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
