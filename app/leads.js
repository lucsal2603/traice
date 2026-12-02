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

/** Le zone di Milano: i 9 Municipi, con i quartieri principali (per riconoscerli dall'indirizzo). */
export const MILANO_ZONES = [
  { id: 1, label: 'Municipio 1', area: 'Centro storico', quartieri: ['Duomo', 'Brera', 'Castello', 'Magenta', 'San Vittore', "Sant'Ambrogio", 'Guastalla', 'Porta Vigentina', 'Porta Ticinese', 'Conca del Naviglio', 'Quadrilatero della moda', 'Cordusio', 'San Babila', 'Missori'] },
  { id: 2, label: 'Municipio 2', area: 'Stazione Centrale, Gorla, Turro, Greco, Crescenzago', quartieri: ['Stazione Centrale', 'Gorla', 'Turro', 'Greco', 'Crescenzago', 'Precotto', 'Villaggio dei Giornalisti', 'NoLo', 'Loreto', 'Padova', 'Adriano', 'Maggiolina', 'Mirabello'] },
  { id: 3, label: 'Municipio 3', area: 'Città Studi, Lambrate, Porta Venezia', quartieri: ['Città Studi', 'Lambrate', 'Porta Venezia', 'Casoretto', 'Rubattino', 'Ortica', 'Cimiano', 'Feltre', 'Buenos Aires', 'Piola', 'Dateo'] },
  { id: 4, label: 'Municipio 4', area: 'Porta Vittoria, Forlanini, Corvetto, Rogoredo', quartieri: ['Porta Vittoria', 'Forlanini', 'Monluè', 'Rogoredo', 'Santa Giulia', 'Corvetto', 'Calvairate', 'Ponte Lambro', 'Taliedo', 'Morsenchio', 'XXII Marzo', 'Lodi'] },
  { id: 5, label: 'Municipio 5', area: 'Vigentino, Chiaravalle, Gratosoglio', quartieri: ['Vigentino', 'Chiaravalle', 'Gratosoglio', 'Ripamonti', 'Stadera', 'Le Terrazze', 'Morivione', 'Vaiano Valle', 'Macconago', 'Fondazione Prada', 'Quintosole'] },
  { id: 6, label: 'Municipio 6', area: 'Barona, Lorenteggio, Navigli', quartieri: ['Barona', 'Lorenteggio', 'Giambellino', 'Navigli', 'Porta Genova', 'Tortona', 'San Cristoforo', 'Ronchetto sul Naviglio', 'Moncucco', 'Solari', 'Arcobaleno'] },
  { id: 7, label: 'Municipio 7', area: 'Baggio, De Angeli, San Siro', quartieri: ['Baggio', 'De Angeli', 'San Siro', 'Quarto Cagnino', 'Quinto Romano', 'Figino', 'Forze Armate', 'Primaticcio', 'Muggiano', 'Bande Nere', 'Selinunte', 'Wagner'] },
  { id: 8, label: 'Municipio 8', area: 'Fiera, Gallaratese, Quarto Oggiaro', quartieri: ['Fiera', 'CityLife', 'Portello', 'Gallaratese', 'QT8', 'Quarto Oggiaro', 'Villapizzone', 'Sempione', 'Certosa', 'Musocco', 'Trenno', 'Lampugnano', 'Paolo Sarpi', 'Chinatown'] },
  { id: 9, label: 'Municipio 9', area: 'Porta Garibaldi, Niguarda, Bovisa', quartieri: ['Porta Garibaldi', 'Porta Nuova', 'Isola', 'Niguarda', 'Bovisa', 'Affori', 'Comasina', 'Bruzzano', 'Dergano', 'Bicocca', 'Prato Centenaro', "Ca' Granda", 'Fulvio Testi'] },
];

/** È Milano città? (le zone valgono solo lì, non per l'hinterland) */
export const isMilano = (city) => /^milano$/i.test(String(city || '').trim());

/** I numeri per zona di Milano, più le aziende di Milano ancora senza zona. */
export function zoneStats(leads) {
  const mi = leads.filter((l) => isMilano(l.city) || l.zone);
  const row = (z, list) => ({ ...z, total: list.length, contacted: list.filter((l) => l.contacted_on).length, replies: list.filter((l) => l.replied_on || ['ha risposto', 'interessata', 'analisi fatta', 'cliente', 'non interessata'].includes(l.status)).length, clients: list.filter((l) => l.status === 'cliente').length });
  return { rows: MILANO_ZONES.map((z) => row(z, mi.filter((l) => Number(l.zone) === z.id))), unzoned: mi.filter((l) => !l.zone), total: mi.length };
}
