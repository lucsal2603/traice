/* TrAIce Gestionale: le chiamate di Seba (9/12/2026).
   #/chiamate la coda delle aziende da chiamare, #/chiamate/<id> la telefonata: numero, chi risponde,
   settore, come presentarci, la bacheca con le risposte e l'esito della chiamata.
   Colonne in leads (migrazione 007): contact_person, call_status, call_back_at, last_call_at, calls.
   Ogni chiamata è anche una riga di lead_events (kind 'chiamata'). */
import { esc, dayKey, longDate } from './calc.js';
import { SECTORS, SECTOR } from './leads.js?v=20261202x';
import { OBIETTIVO, APERTURA, SETTORI, DOMANDE } from './copione.js?v=20261209a';

/** Gli esiti, nell'ordine dei pulsanti. «fatto» = esce dalla coda. */
export const ESITI = [
  { id: 'da chiamare', label: 'Da chiamare', fatto: false, bottone: false },
  { id: 'non risponde', label: 'Non risponde', fatto: false },
  { id: 'da ricontattare', label: 'Da ricontattare', fatto: false },
  { id: 'interessata', label: 'Interessata', fatto: true },
  { id: 'appuntamento', label: 'Appuntamento', fatto: true },
  { id: 'non interessata', label: 'Non ha accettato', fatto: true },
  { id: 'numero sbagliato', label: 'Numero sbagliato', fatto: true },
];
const ESITO = Object.fromEntries(ESITI.map((e) => [e.id, e]));

/** Le righe «Da fare per Claude» finiscono nella storia dopo questo segno: monitor/da-fare.mjs le trova e il giro di Claude le fa. */
export const PER_CLAUDE = 'Per Claude:';
const DA_FARE = new Set(ESITI.filter((e) => !e.fatto).map((e) => e.id));

const statoChiamata = (l) => l.call_status || 'da chiamare';
const fineOggi = () => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); };
const ora = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
const quando = (iso) => {
  if (!iso) return '';
  const k = dayKey(iso);
  const oggi = dayKey(Date.now());
  const domani = dayKey(Date.now() + 86400000);
  const giorno = k === oggi ? 'oggi' : k === domani ? 'domani' : longDate(k);
  return `${giorno} alle ${ora(iso)}`;
};
const telHref = (n) => `tel:${String(n).replace(/[^\d+]/g, '')}`;
const slug = (s) => String(s).replace(/\s+/g, '-');

/** La coda: prima i richiami scaduti o di oggi, poi le nuove, poi chi non ha risposto (il più vecchio prima), poi i richiami futuri. */
export function coda(leads, now = Date.now()) {
  const fine = (() => { const d = new Date(now); d.setHours(23, 59, 59, 999); return d.getTime(); })();
  const peso = (l) => {
    const s = statoChiamata(l);
    const t = l.call_back_at ? new Date(l.call_back_at).getTime() : null;
    if (s === 'da ricontattare' && (t == null || t <= fine)) return [0, t || 0];
    if (s === 'da chiamare') return [1, new Date(l.created_at || 0).getTime()];
    if (s === 'non risponde') return [2, l.last_call_at ? new Date(l.last_call_at).getTime() : 0];
    if (s === 'da ricontattare') return [3, t];
    return [4, l.last_call_at ? -new Date(l.last_call_at).getTime() : 0];
  };
  return leads.map((l) => ({ l, p: peso(l) })).sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1]).map((x) => x.l);
}

/** Lo stato del contatto dopo la chiamata: va solo avanti, mai indietro (un cliente resta cliente). */
export function statoDopo(status, esito) {
  const fila = ['da contattare', 'contattata', 'ha risposto', 'interessata', 'analisi fatta', 'cliente'];
  const i = fila.indexOf(status);
  if (esito === 'non interessata') return ['analisi fatta', 'cliente'].includes(status) ? status : 'non interessata';
  if (esito === 'interessata' || esito === 'appuntamento') return i >= 0 && i < 3 ? 'interessata' : status;
  return status;
}

const view = { filtro: 'da fare', settore: '', cerca: '' };

export async function renderChiamate(root, store, { toast, user, demoNote, id }) {
  root.innerHTML = '<p class="muted">Carico le aziende…</p>';
  let leads;
  try { leads = await store.leads(); } catch (err) { root.innerHTML = `<p class="muted">Non riesco a leggere i contatti: ${esc(err.message)}</p>`; return; }
  const migrata = !leads.length || 'call_status' in leads[0];
  const io = user?.email || null;
  if (id) { const l = leads.find((x) => x.id === id); if (l) return telefonata(root, store, l, leads, { toast, io, demoNote, migrata }); }
  elenco(root, leads, migrata);
}

/* ---------------- La coda ---------------- */
function elenco(root, leads, migrata) {
  const tutti = leads.filter((l) => l.status !== 'cliente');
  const fine = fineOggi();
  const conNumero = tutti.filter((l) => l.phone);
  const n = (f) => conNumero.filter(f).length;
  const kpi = [
    ['Da chiamare', n((l) => statoChiamata(l) === 'da chiamare'), true],
    ['Da richiamare oggi', n((l) => statoChiamata(l) === 'da ricontattare' && (!l.call_back_at || new Date(l.call_back_at).getTime() <= fine))],
    ['Interessate', n((l) => statoChiamata(l) === 'interessata')],
    ['Appuntamenti', n((l) => statoChiamata(l) === 'appuntamento')],
  ];
  const filtri = [
    ['da fare', 'Da fare', (l) => l.phone && DA_FARE.has(statoChiamata(l))],
    ...ESITI.map((e) => [e.id, e.label, (l) => l.phone && statoChiamata(l) === e.id]),
    ['senza numero', 'Senza numero', (l) => !l.phone],
  ];
  const sel = filtri.find((f) => f[0] === view.filtro) || filtri[0];
  const q = view.cerca.trim().toLowerCase();
  const righe = coda(tutti.filter(sel[2]).filter((l) => !view.settore || l.sector === view.settore)
    .filter((l) => !q || `${l.name} ${l.city || ''} ${l.contact_person || ''} ${l.domain || ''}`.toLowerCase().includes(q)));
  const fine2 = fine;
  root.innerHTML = `
    <div class="page-head"><div><h1>Chiamate</h1><p class="muted">Le aziende da chiamare, in ordine: prima chi va richiamato oggi, poi le nuove. Clicca un'azienda per aprire la telefonata con il copione e le risposte.</p></div></div>
    ${migrata ? '' : '<p class="call-warn">Manca la migrazione <code>007_chiamate.sql</code>: si vedono numeri e copione, ma l\'esito delle chiamate non si salva ancora. Va lanciata una volta nel SQL Editor di Supabase.</p>'}
    <div class="kpis">${kpi.map(([t, v, main]) => `<div class="kpi${main ? ' kpi--main' : ''}"><p>${t}</p><strong>${v}</strong></div>`).join('')}</div>
    <div class="chips" role="group" aria-label="Filtra per esito">${filtri.map(([fid, label, f]) => `<button type="button" class="chip${fid === sel[0] ? ' is-on' : ''}" data-filtro="${esc(fid)}">${esc(label)} <b>${tutti.filter(f).length}</b></button>`).join('')}</div>
    <div class="filters">
      <label>Settore<select data-settore><option value="">Tutti</option>${SECTORS.map((s) => `<option value="${s.id}"${s.id === view.settore ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
      <label>Cerca<input type="search" data-cerca value="${esc(view.cerca)}" placeholder="Nome, città, referente"></label>
    </div>
    ${righe.length ? `<div class="table-wrap"><table class="table call-table">
      <thead><tr><th>Azienda</th><th>Settore</th><th>Telefono</th><th>Chi risponde</th><th>Esito</th></tr></thead>
      <tbody>${righe.map((l) => {
        const s = statoChiamata(l);
        const scaduto = s === 'da ricontattare' && l.call_back_at && new Date(l.call_back_at).getTime() <= fine2;
        return `<tr data-go="#/chiamate/${esc(l.id)}" tabindex="0">
          <td><a href="#/chiamate/${esc(l.id)}">${esc(l.name)}</a><small>${esc(l.city || '')}${l.domain ? `, ${esc(l.domain)}` : ''}</small></td>
          <td>${esc(SECTOR[l.sector]?.label || l.sector || '')}</td>
          <td class="call-num">${l.phone ? esc(l.phone) : '<span class="muted">manca</span>'}</td>
          <td>${l.contact_person ? esc(l.contact_person) : '<span class="muted">da scoprire</span>'}</td>
          <td><span class="lpill call-pill call-pill--${slug(s)}">${esc(ESITO[s]?.label || s)}</span>${l.call_back_at && s === 'da ricontattare' ? `<small class="${scaduto ? 'call-due' : ''}">${esc(quando(l.call_back_at))}</small>` : ''}${l.calls ? `<small>${l.calls} ${l.calls === 1 ? 'chiamata' : 'chiamate'}</small>` : ''}</td>
        </tr>`;
      }).join('')}</tbody></table></div>` : '<p class="muted call-empty">Nessuna azienda in questo elenco.</p>'}`;
  root.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => { view.filtro = b.dataset.filtro; elenco(root, leads, migrata); }));
  root.querySelector('[data-settore]').addEventListener('change', (e) => { view.settore = e.target.value; elenco(root, leads, migrata); });
  const cerca = root.querySelector('[data-cerca]');
  cerca.addEventListener('input', () => {
    view.cerca = cerca.value; const pos = cerca.selectionStart;
    elenco(root, leads, migrata);
    const c2 = root.querySelector('[data-cerca]'); c2.focus(); c2.setSelectionRange(pos, pos);
  });
  root.querySelectorAll('tr[data-go]').forEach((tr) => {
    tr.addEventListener('click', (e) => { if (!e.target.closest('a')) location.hash = tr.dataset.go; });
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = tr.dataset.go; });
  });
}

/* ---------------- La telefonata ---------------- */
async function telefonata(root, store, l, leads, { toast, io, demoNote, migrata }) {
  const set = SETTORI[l.sector] || SETTORI.altro;
  const chi = localStorage.getItem('traice-chi-chiama') || 'Seba';
  const riempi = (t) => esc(t).replace('{io}', `<b data-io>${esc(chi)}</b>`).replace(/\{nome\}/g, `<b>${esc(l.name)}</b>`).replace('{domanda}', esc(set.domanda));
  const domande = [...DOMANDE.filter((d) => d.per && d.per.includes(l.sector)), ...DOMANDE.filter((d) => !d.per)];
  let eventi = [];
  try { eventi = await store.leadEvents(l.id); } catch { eventi = []; }
  const s = statoChiamata(l);
  const prossima = coda(leads.filter((x) => x.phone && x.status !== 'cliente' && DA_FARE.has(statoChiamata(x)) && x.id !== l.id))[0];
  const domani = new Date(Date.now() + 86400000); domani.setHours(10, 0, 0, 0);
  const valoreData = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  root.innerHTML = `
    <p class="call-back"><a href="#/chiamate">Torna alla coda</a>${prossima ? `<a href="#/chiamate/${esc(prossima.id)}" class="call-next">Prossima: ${esc(prossima.name)}</a>` : ''}</p>
    <div class="call-grid">
      <section class="call-left" aria-label="La chiamata">
        <p class="call-sector">${esc(SECTOR[l.sector]?.label || 'Altro')}${l.city ? `, ${esc(l.city)}` : ''}</p>
        <h1 class="call-name">${esc(l.name)}</h1>
        ${l.phone ? `<a class="call-phone" href="${telHref(l.phone)}">${esc(l.phone)}</a>` : '<p class="call-phone call-phone--none">Numero mancante</p>'}
        <dl class="call-facts">
          <div><dt>Chi risponde</dt><dd>${l.contact_person ? esc(l.contact_person) : '<span class="muted">da scoprire</span>'}<small>${esc(set.chiedere)}</small></dd></div>
          ${l.website ? `<div><dt>Sito</dt><dd><a href="${esc(l.website)}" target="_blank" rel="noopener">${esc(l.domain || l.website)}</a></dd></div>` : ''}
          ${l.email ? `<div><dt>Email</dt><dd>${esc(l.email)}</dd></div>` : ''}
          <div><dt>Contatti di prima</dt><dd>${l.contacted_on ? `Abbiamo scritto il ${esc(longDate(l.contacted_on))}` : 'Mai scritto'}${l.calls ? `, ${l.calls} ${l.calls === 1 ? 'chiamata' : 'chiamate'} (l'ultima ${esc(quando(l.last_call_at))})` : ''}</dd></div>
          ${l.notes ? `<div><dt>Note</dt><dd>${esc(l.notes)}</dd></div>` : ''}
        </dl>
        <details class="call-edit"><summary>Cambia numero o referente</summary>
          <form class="stack-form" data-dati>
            <label>Telefono<input name="phone" value="${esc(l.phone || '')}" inputmode="tel" autocomplete="off"></label>
            <label>Chi risponde (nome e ruolo)<input name="contact_person" value="${esc(l.contact_person || '')}" autocomplete="off"${migrata ? '' : ' disabled placeholder="dopo la migrazione 007"'}></label>
            <button class="btn btn--small" type="submit">Salva</button>
          </form>
        </details>

        <div class="panel call-esito">
          <h2>Com'è andata</h2>
          <p class="muted small">Adesso: <span class="lpill call-pill call-pill--${slug(s)}">${esc(ESITO[s]?.label || s)}</span>${s === 'da ricontattare' && l.call_back_at ? ` ${esc(quando(l.call_back_at))}` : ''}</p>
          <form data-esito>
            <div class="chips" role="radiogroup" aria-label="Esito della chiamata">${ESITI.filter((e) => e.bottone !== false).map((e) => `<label class="chip call-chip"><input type="radio" name="esito" value="${esc(e.id)}" class="visually-hidden">${esc(e.label)}</label>`).join('')}</div>
            <label class="call-when" hidden>Quando richiamare<input type="datetime-local" name="quando" value="${valoreData(domani)}"></label>
            <label class="call-note">Nota (cosa ha detto, email, a chi chiedere)<textarea name="nota" rows="3"></textarea></label>
            <label class="call-note call-note--claude">Da fare per Claude<textarea name="claude" rows="3" placeholder="Es.: mandare la mail con l'analisi, ho parlato con la segretaria, chiedere della dottoressa. Claude la prepara entro un'ora."></textarea><small>Claude legge queste righe ogni ora, nei giorni feriali dalle 9 alle 19, e le fa: bozze delle mail, analisi, aggiornamenti. Quello che ha fatto lo trovi qui sotto, nella storia.</small></label>
            <button class="btn" type="submit" disabled>Salva l'esito</button>
          </form>
        </div>

        <div class="panel">
          <h2>Storia</h2>
          ${eventi.length ? `<ol class="timeline">${eventi.map((e) => `<li><time>${esc(longDate(dayKey(e.at)))} ${esc(ora(e.at))}</time><span class="kind">${esc(e.kind)}</span><p>${esc(e.description)}${e.author ? ` <span class="muted small">(${esc(e.author)})</span>` : ''}</p></li>`).join('')}</ol>` : '<p class="muted">Ancora niente.</p>'}
        </div>
      </section>

      <aside class="call-board" aria-label="Bacheca">
        <h2 class="call-board__title">Bacheca</h2>
        <p class="call-goal"><b>Obiettivo</b> ${esc(OBIETTIVO)}</p>
        <section class="call-script">
          <h3>Come presentarci</h3>
          <ol>${APERTURA.map((t) => `<li>${riempi(t)}</li>`).join('')}</ol>
          <p class="small muted">Chi chiama: <button type="button" class="call-io" data-cambia-io>${esc(chi)}</button></p>
        </section>
        <section class="call-faq">
          <h3>Se chiedono</h3>
          <label class="call-search"><span class="visually-hidden">Cerca una domanda</span><input type="search" placeholder="Cerca: prezzo, sito, tempi, SEO…" data-cerca-faq></label>
          <div class="call-faq__list">${domande.map((d) => `<details data-testo="${esc(`${d.q} ${d.a}`.toLowerCase())}"><summary>${esc(d.q)}</summary><p>${esc(d.a)}</p></details>`).join('')}</div>
          <p class="muted small" data-nessuna hidden>Nessuna risposta pronta: prometti di farla sapere via email e scrivilo nella nota.</p>
        </section>
        <section class="call-why">
          <h3>Perché conviene a loro</h3>
          <p class="call-ask"><span>${esc(set.chi)}</span>«${esc(set.domanda)}»</p>
          <ul>${set.perche.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <h3>Cosa guarda l'AI</h3>
          <ul>${set.guarda.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        </section>
      </aside>
    </div>`;

  const ricarica = () => renderChiamate(root, store, { toast, user: io ? { email: io } : null, demoNote, id: l.id });

  /* numero e referente */
  root.querySelector('[data-dati]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const patch = { phone: f.phone.value.trim() || null };
    if (migrata) patch.contact_person = f.contact_person.value.trim() || null;
    try { await store.updateLead(l.id, patch); if (demoNote) demoNote(); else toast('Salvato.'); ricarica(); } catch (err) { toast(`Non salvato: ${err.message}`); }
  });

  /* esito */
  const form = root.querySelector('[data-esito]');
  const salva = form.querySelector('button[type="submit"]');
  form.querySelectorAll('input[name="esito"]').forEach((r) => r.addEventListener('change', () => {
    form.querySelectorAll('.call-chip').forEach((c) => c.classList.toggle('is-on', c.querySelector('input').checked));
    form.querySelector('.call-when').hidden = r.value !== 'da ricontattare';
    salva.disabled = false;
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const esito = form.elements.esito.value;
    if (!esito) return;
    const nota = form.elements.nota.value.trim().replace(/\.$/, '');
    const perClaude = form.elements.claude.value.trim();
    const quandoRichiamo = esito === 'da ricontattare' && form.elements.quando.value ? new Date(form.elements.quando.value).toISOString() : null;
    const adesso = new Date().toISOString();
    const nuovoStato = statoDopo(l.status, esito);
    salva.disabled = true;
    try {
      const patch = {};
      if (migrata) Object.assign(patch, { call_status: esito, call_back_at: quandoRichiamo, last_call_at: adesso, calls: (l.calls || 0) + 1 });
      if (nuovoStato !== l.status) patch.status = nuovoStato;
      if (Object.keys(patch).length) await store.updateLead(l.id, patch);
      const descr = `${ESITO[esito].label}${quandoRichiamo ? `: richiamare ${quando(quandoRichiamo)}` : ''}${nota ? `. ${nota}` : ''}${perClaude ? `. ${PER_CLAUDE} ${perClaude}` : ''}`;
      await store.addLeadEvent({ lead_id: l.id, kind: migrata ? 'chiamata' : 'nota', description: `Chiamata (${chi}). ${descr}`, author: io });
      if (demoNote) demoNote(); else toast(migrata ? 'Esito salvato.' : 'Salvato come nota: manca la migrazione 007.');
      ricarica();
    } catch (err) { salva.disabled = false; toast(`Non salvato: ${err.message}`); }
  });

  /* chi chiama */
  root.querySelector('[data-cambia-io]').addEventListener('click', () => {
    const v = prompt('Il tuo nome, come lo dici al telefono', chi);
    if (v && v.trim()) { localStorage.setItem('traice-chi-chiama', v.trim()); ricarica(); }
  });

  /* ricerca nella bacheca */
  const cerca = root.querySelector('[data-cerca-faq]');
  const voci = [...root.querySelectorAll('.call-faq__list details')];
  cerca.addEventListener('input', () => {
    const q = cerca.value.trim().toLowerCase();
    let viste = 0;
    voci.forEach((d) => {
      const ok = !q || q.split(/\s+/).every((w) => d.dataset.testo.includes(w));
      d.hidden = !ok; if (ok) viste += 1;
      d.open = Boolean(q) && ok && viste <= 2;
    });
    root.querySelector('[data-nessuna]').hidden = viste > 0;
  });
}
