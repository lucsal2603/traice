/* TrAIce Gestionale: i contatti (le aziende a cui scriviamo). Usato dal gestionale e da monitor/contatti.mjs. */

/** I settori su cui lavoriamo, nell'ordine in cui si vedono. "altro" raccoglie i primi contatti fuori da questi. */
export const SECTORS = [
  { id: 'dentisti', label: 'Cliniche dentistiche' },
  { id: 'legali', label: 'Studi legali specializzati' },
  { id: 'estetica', label: 'Cliniche estetiche' },
  { id: 'immobiliare', label: 'Agenzie immobiliari premium' },
  { id: 'industria', label: 'Aziende industriali B2B' },
  { id: 'hotel', label: 'Hotel boutique e resort' },
  { id: 'altro', label: 'Altro' },
];
export const SECTOR = Object.fromEntries(SECTORS.map((s) => [s.id, s]));

/** Gli stati, in fila come succedono. */
export const STATUSES = ['da contattare', 'contattata', 'ha risposto', 'interessata', 'analisi fatta', 'cliente', 'non interessata'];

/** Dopo quanti giorni senza risposta un'azienda è "da richiamare". */
export const FOLLOWUP_DAYS = 5;

/** Il dominio di un sito o di un'email: minuscolo, senza www, senza percorso. */
export function domainOf(s) {
  if (!s) return null;
  let v = String(s).trim().toLowerCase();
  if (v.includes('@') && !v.includes('/')) v = v.split('@').pop();
  v = v.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].replace(/^www\./, '').replace(/:\d+$/, '');
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(v) ? v : null;
}

/** Il settore da un testo libero ("cliniche dentistiche", "dentista", "hotel"...). */
export function sectorOf(s) {
  const v = String(s || '').toLowerCase();
  if (SECTOR[v]) return v;
  if (/dent|odont|ortodon/.test(v)) return 'dentisti';
  if (/legal|avvoc|studio leg/.test(v)) return 'legali';
  if (/estet|chirurg|derm|beauty/.test(v)) return 'estetica';
  if (/immobil|real estate|agenzi[ae] imm/.test(v)) return 'immobiliare';
  if (/industr|b2b|manifatt|produzion|meccanic/.test(v)) return 'industria';
  if (/hotel|resort|albergo|relais|boutique/.test(v)) return 'hotel';
  return 'altro';
}

const DAY = 86400000;
const todayIso = () => new Date().toISOString().slice(0, 10);

/** Contattata da almeno FOLLOWUP_DAYS giorni, nessuna risposta e nessun richiamo ancora. */
export function followupDue(lead, today = todayIso()) {
  if (lead.status !== 'contattata' || !lead.contacted_on || lead.followup_on) return false;
  return Date.parse(today) - Date.parse(lead.contacted_on) >= FOLLOWUP_DAYS * DAY;
}

/** I numeri per settore: quante aziende, contattate, che hanno risposto, interessate, clienti. */
export function sectorStats(leads) {
  const reached = new Set(STATUSES.slice(1));
  const answered = new Set(['ha risposto', 'interessata', 'analisi fatta', 'cliente', 'non interessata']);
  const warm = new Set(['interessata', 'analisi fatta', 'cliente']);
  const row = (id, label, list) => {
    const contacted = list.filter((l) => reached.has(l.status) || l.contacted_on).length;
    const replies = list.filter((l) => answered.has(l.status) || l.replied_on).length;
    return {
      id, label, total: list.length, contacted, replies,
      interested: list.filter((l) => warm.has(l.status)).length,
      clients: list.filter((l) => l.status === 'cliente').length,
      rate: contacted ? Math.round((100 * replies) / contacted) : null,
    };
  };
  const rows = SECTORS.map((s) => row(s.id, s.label, leads.filter((l) => l.sector === s.id)))
    .filter((r) => r.id !== 'altro' || r.total);
  return { rows, total: row('tutti', 'Totale', leads) };
}
