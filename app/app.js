/* TrAIce Gestionale: interfaccia.
   Pagine: #/ panoramica clienti, #/cliente/<slug> scheda cliente, #/contatti le aziende a cui scriviamo, #/analisi. */
import { openStore, ENGINES, enginesIn, aiLogo, isDemo, DAYS } from './data.js?v=20261202w';
import { renderGeo } from './geo.js';
import { SECTORS, SECTOR, STATUSES, MILANO_ZONES, domainOf, followupDue, sectorStats, zoneStats, isMilano } from './leads.js?v=20261202w';
import { esc, pct, eur, dayKey, shortDate, longDate, fmtPos, windowRows, trend, dailySeries, nameShares, topSources } from './calc.js';

const $ = (s, c = document) => c.querySelector(s);
const ENG = Object.fromEntries(ENGINES.map((e) => [e.id, e]));
/* i link scritti negli interventi (es. la pagina dell'analisi gratuita) diventano cliccabili; il testo è già escapato */
const linkify = (t) => t.replace(/https:\/\/[^\s<]+[^\s<.,;:)]/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);

let store;
let state = { clients: [], results: [], since: '' };

/* ---------------- Grafici ---------------- */
function sparkline(values) {
  const v = values.map((x) => x.value);
  const W = 120; const H = 32;
  const pts = v.map((y, i) => (y == null ? null : [(i / (v.length - 1)) * W, H - 3 - (y / 100) * (H - 6)])).filter(Boolean);
  if (pts.length < 2) return '<span class="muted">n.d.</span>';
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path d="${d}"/><circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="2.5"/></svg>`;
}

/** Grafico a linee: presenza % per assistente nel tempo, con legenda, etichette finali e tooltip. */
function lineChart(el, series) {
  const draw = () => {
    const W = el.clientWidth;
    const H = el.clientHeight;
    if (W < 120 || H < 80) return; // non ancora visibile
    const narrow = W < 520;
    const m = { l: 40, r: narrow ? 16 : 118, t: 14, b: 28 };
    const days = series[0].points.map((p) => p.day);
    const x = (i) => m.l + (i / (days.length - 1)) * (W - m.l - m.r);
    const y = (v) => m.t + (1 - v / 100) * (H - m.t - m.b);
    let svg = `<svg width="${W}" height="${H}" role="img" aria-label="Presenza nelle risposte, media su 7 giorni, per assistente">`;
    for (const g of [0, 25, 50, 75, 100]) svg += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(g)}" y2="${y(g)}"/><text class="tick" x="${m.l - 8}" y="${y(g) + 4}" text-anchor="end">${g}%</text>`;
    const every = narrow ? 20 : 10;
    days.forEach((d, i) => { if (i % every === 0 || i === days.length - 1) svg += `<text class="tick" x="${x(i)}" y="${H - 8}" text-anchor="middle">${shortDate(d)}</text>`; });
    const ends = [];
    for (const s of series) {
      let path = ''; let pen = false;
      s.points.forEach((p, i) => {
        if (p.value == null) { pen = false; return; }
        path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`; pen = true;
      });
      svg += `<path class="line" d="${path}" stroke="${s.color}"/>`;
      const last = [...s.points].reverse().find((p) => p.value != null);
      if (last) ends.push({ s, v: last.value, yy: y(last.value) });
    }
    if (!narrow) {
      // etichette finali senza sovrapposizioni
      ends.sort((a, b) => a.yy - b.yy);
      for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 18) ends[i].yy = ends[i - 1].yy + 18;
      for (const e of ends) svg += `<circle cx="${W - m.r}" cy="${y(e.v)}" r="4" fill="${e.s.color}" class="dot"/><text class="endlabel" x="${W - m.r + 10}" y="${e.yy + 4}">${esc(e.s.label)} ${Math.round(e.v)}%</text>`;
    }
    svg += `<line class="cross" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/><rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/></svg>`;
    el.innerHTML = svg + '<div class="tip" hidden></div>';
    const hit = $('.hit', el); const cross = $('.cross', el); const tip = $('.tip', el);
    const move = (ev) => {
      const r = el.getBoundingClientRect();
      const px = ev.clientX - r.left;
      const i = Math.max(0, Math.min(days.length - 1, Math.round(((px - m.l) / (W - m.l - m.r)) * (days.length - 1))));
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.innerHTML = `<strong>${longDate(days[i])}</strong>` + series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}<b>${pct(s.points[i].value)}</b></span>`).join('');
      const left = Math.min(W - tip.offsetWidth - 8, Math.max(8, x(i) + 12));
      tip.style.left = `${left}px`;
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  };
  const ro = new ResizeObserver(draw);
  ro.observe(el);
}

/* ---------------- Interfaccia comune ---------------- */
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, /^Non salvat|^Errore/.test(msg) ? 12000 : 3200);
}
/* Stato del cliente: l'etichetta è un menu, si clicca e si sceglie (prova, attivo, pausa, chiuso) */
const STATI = ['prova', 'attivo', 'pausa', 'chiuso'];
const statusPicker = (c) => `<span class="status-wrap status-wrap--${esc(c.status)}"><select class="status status--${esc(c.status)}" data-status="${esc(c.id)}" aria-label="Stato di ${esc(c.name)}">${STATI.map((x) => `<option value="${x}"${x === c.status ? ' selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></span>`;
function bindStatus(root) {
  root.querySelectorAll('[data-status]').forEach((sel) => {
    sel.addEventListener('click', (e) => e.stopPropagation());
    sel.addEventListener('keydown', (e) => e.stopPropagation());
    sel.addEventListener('change', async () => {
      const c = state.clients.find((x) => x.id === sel.dataset.status);
      const before = c ? c.status : null;
      const set = (v) => { sel.value = v; sel.className = `status status--${v}`; sel.parentElement.className = `status-wrap status-wrap--${v}`; };
      const next = sel.value;
      set(next);
      try {
        await store.setClientStatus(sel.dataset.status, next);
        if (c) c.status = next;
        if (isDemo) demoNote(); else toast(`Stato: ${next}.`);
      } catch (err) { if (before) set(before); toast(`Non salvato: ${err.message}`); }
    });
  });
}
const demoNote = () => isDemo && toast('Modalità demo: la modifica resta finché non ricarichi la pagina.');

function deltaHtml(d) {
  if (d == null) return '<span class="delta">n.d.</span>';
  const r = Math.round(d);
  const cls = r > 0 ? 'up' : r < 0 ? 'down' : '';
  const arrow = r > 0 ? '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 2 9 8H1z"/></svg>' : r < 0 ? '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 8 1 2h8z"/></svg>' : '';
  return `<span class="delta ${cls}">${arrow}${r > 0 ? '+' : ''}${r} punti</span>`;
}

const main = () => $('#main');

/* ---------------- Panoramica ---------------- */
function renderOverview() {
  const { clients, results } = state;
  const active = clients.filter((c) => c.status === 'attivo' || c.status === 'prova');
  const fee = clients.filter((c) => c.status === 'attivo').reduce((s, c) => s + Number(c.monthly_fee || 0), 0);
  const last30 = windowRows(results, 30, 0).filter((r) => !r.error).length;
  const all = trend(results);
  const rows = clients.map((c) => {
    const rs = results.filter((r) => r.client_id === c.id);
    return { c, t: trend(rs), s: dailySeries(rs, 30) };
  });

  main().innerHTML = `
    <header class="page-head">
      <div><h1>Panoramica</h1><p class="muted">Presenza dei clienti nelle risposte di ChatGPT, Gemini, Perplexity, Grok, Claude e delle altre AI.</p></div>
      <button class="btn" type="button" data-new-client>Nuovo cliente</button>
    </header>
    <section class="kpis">
      <div class="kpi"><p>Clienti seguiti</p><strong>${active.length}</strong></div>
      <div class="kpi"><p>Canoni mensili</p><strong>${eur(fee)}</strong></div>
      <div class="kpi"><p>Risposte analizzate, 30 giorni</p><strong>${last30.toLocaleString('it-IT')}</strong></div>
      <div class="kpi"><p>Presenza media, 7 giorni</p><strong>${pct(all.pct)}</strong>${deltaHtml(all.delta)}</div>
    </section>
    <section class="panel">
      <h2>Clienti</h2>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Cliente</th><th>Settore</th><th class="num">Presenza 7 gg</th><th>Variazione</th><th class="num">Posizione media</th><th>Ultimi 30 giorni</th><th>Stato</th></tr></thead>
        <tbody>${rows.map(({ c, t, s }) => `
          <tr data-go="${esc(c.slug)}" tabindex="0">
            <td><a href="#/cliente/${encodeURIComponent(c.slug)}">${esc(c.name)}</a><small>${esc(c.city || '')}</small></td>
            <td>${esc(c.sector || '')}</td>
            <td class="num"><strong>${pct(t.pct)}</strong></td>
            <td>${deltaHtml(t.delta)}</td>
            <td class="num">${fmtPos(t.avgPos)}</td>
            <td>${sparkline(s)}</td>
            <td>${statusPicker(c)}</td>
          </tr>`).join('') || '<tr><td colspan="7" class="muted">Nessun cliente. Aggiungi il primo con "Nuovo cliente".</td></tr>'}
        </tbody>
      </table></div>
      <p class="foot muted">Presenza: quota di risposte in cui il cliente viene nominato. Posizione: 1 = primo nome citato. Variazione: ultimi 7 giorni rispetto ai 7 precedenti.</p>
    </section>`;
  main().querySelectorAll('tr[data-go]').forEach((tr) => {
    const go = () => { location.hash = `#/cliente/${tr.dataset.go}`; };
    tr.addEventListener('click', (e) => { if (!e.target.closest('a')) go(); });
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });
  $('[data-new-client]').addEventListener('click', openNewClient);
  bindStatus(main());
}

/* ---------------- Scheda cliente ---------------- */
/* Controlli a confronto: ogni controllo (un giro di domande alle AI) resta salvato; qui si mettono uno accanto all'altro */
function groupControls(rows) {
  const m = new Map();
  for (const r of rows) {
    const k = r.run_id || dayKey(r.asked_at);
    let g = m.get(k);
    if (!g) m.set(k, (g = { key: k, at: r.asked_at, rows: [] }));
    if (r.asked_at < g.at) g.at = r.asked_at;
    g.rows.push(r);
  }
  const share = (rs) => { const ok = rs.filter((r) => !r.error); return ok.length ? (100 * ok.filter((r) => r.mentioned).length) / ok.length : null; };
  return [...m.values()].sort((a, b) => a.at.localeCompare(b.at)).map((g) => ({ ...g, pct: share(g.rows), byEngine: (id) => { const rs = g.rows.filter((r) => r.engine === id); return rs.length ? share(rs) : undefined; } }));
}
const hourOf = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
function controlsPanel(ctrl, EN, prompts) {
  if (!ctrl.length) return '';
  const shown = ctrl.slice(-8).reverse();
  const days = ctrl.reduce((m, g) => m.set(dayKey(g.at), (m.get(dayKey(g.at)) || 0) + 1), new Map());
  const label = (g) => `${esc(longDate(dayKey(g.at)))}${days.get(dayKey(g.at)) > 1 ? `, ore ${hourOf(g.at)}` : ''}`;
  const prev = (g) => ctrl[ctrl.indexOf(g) - 1];
  const rowsHtml = shown.map((g) => {
    const p = prev(g);
    return `<tr><td>${label(g)}</td>${EN.map((e) => { const v = g.byEngine(e.id); return `<td class="num">${v === undefined || v === null ? '<span class="muted" title="Nessuna risposta">–</span>' : pct(v)}</td>`; }).join('')}<td class="num"><strong>${pct(g.pct)}</strong></td><td>${p && g.pct != null && p.pct != null ? deltaHtml(g.pct - p.pct) : '<span class="muted small">primo controllo</span>'}</td></tr>`;
  }).join('');
  // cosa è cambiato fra gli ultimi due controlli, domanda per domanda e AI per AI
  let changes = '';
  if (ctrl.length > 1) {
    const [a, b] = ctrl.slice(-2);
    const idx = (g) => new Map(g.rows.filter((r) => !r.error).map((r) => [`${r.prompt_id}|${r.engine}`, r]));
    const A = idx(a); const B = idx(b);
    const text = new Map(prompts.map((p) => [p.id, p.text]));
    const name = (k) => { const [pid, eid] = k.split('|'); return `${esc(EN.find((e) => e.id === eid)?.label || ENGINES.find((e) => e.id === eid)?.label || eid)}: ${esc(text.get(pid) || 'domanda tolta')}`; };
    const gained = []; const lost = []; const moved = [];
    for (const [k, r] of B) {
      const o = A.get(k);
      if (!o) continue;
      if (r.mentioned && !o.mentioned) gained.push(`${name(k)} <b>${r.position ? `${r.position}°` : 'citato'}</b>`);
      else if (!r.mentioned && o.mentioned) lost.push(name(k));
      else if (r.mentioned && o.mentioned && r.position && o.position && r.position !== o.position) moved.push(`${name(k)} <b>da ${o.position}° a ${r.position}°</b>`);
    }
    const list = (t, xs, cls) => (xs.length ? `<div class="changes__col changes__col--${cls}"><h3>${t} <span class="muted">${xs.length}</span></h3><ul>${xs.slice(0, 8).map((x) => `<li>${x}</li>`).join('')}${xs.length > 8 ? `<li class="muted">e altre ${xs.length - 8}</li>` : ''}</ul></div>` : '');
    const body = list('Ora vi nominano', gained, 'up') + list('Non vi nominano più', lost, 'down') + list('Cambiata la posizione', moved, 'move');
    changes = `<h3 class="changes__title">Cosa è cambiato dal controllo del ${label(a)}</h3>${body ? `<div class="changes">${body}</div>` : '<p class="muted small">Nessuna differenza sulle domande e le AI presenti in tutti e due i controlli.</p>'}`;
  }
  return `<section class="panel">
      <div class="panel-head"><h2>Controlli a confronto</h2><p class="muted small">${ctrl.length} ${ctrl.length === 1 ? 'controllo salvato' : 'controlli salvati'}${ctrl.length > 8 ? ', qui gli ultimi 8' : ''}</p></div>
      <div class="table-wrap"><table class="table table--ctrl"><thead><tr><th>Controllo</th>${EN.map((e) => `<th class="num"><span class="ai-name">${aiLogo(e)}${e.label}</span></th>`).join('')}<th class="num">Totale</th><th>Rispetto al precedente</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
      <p class="foot muted">Ogni controllo resta salvato: quota di risposte in cui il cliente viene nominato, AI per AI.</p>
      ${changes}
    </section>`;
}

async function renderClient(slug) {
  const c = state.clients.find((x) => x.slug === slug);
  if (!c) { main().innerHTML = '<p class="muted">Cliente non trovato. <a href="#/">Torna alla panoramica</a></p>'; return; }
  main().innerHTML = '<p class="muted">Caricamento...</p>';
  const [detail, answers, allVisits, ctrlRows] = await Promise.all([store.clientDetail(c.id), store.latestAnswers(c.id, 10), store.aiVisits(c.slug, new Date(Date.now() - 30 * 86400000).toISOString()), store.controls(c.id)]);
  const VLABEL = { chatgpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', copilot: 'Copilot', claude: 'Claude', deepseek: 'DeepSeek', grok: 'Grok', mistral: 'Mistral', meta: 'Meta AI', apple: 'Apple', bytedance: 'ByteDance', commoncrawl: 'Common Crawl', duckduckgo: 'DuckDuckGo', you: 'You.com', cohere: 'Cohere', ai2: 'AI2', amazon: 'Amazon' };
  // persone arrivate da una risposta AI (tag) e robot delle AI che leggono il sito (worker)
  const bots = allVisits.filter((v) => ['utente', 'ricerca', 'addestramento'].includes(v.kind));
  const visits = allVisits.filter((v) => !v.kind || v.kind === 'visita');
  const contacts = allVisits.filter((v) => v.kind === 'contatto');
  const cKinds = contacts.reduce((m, v) => { const w = (v.path || '').split('#')[1] || 'altro'; m[w] = (m[w] || 0) + 1; return m; }, {});
  const bCount = [...bots.reduce((m, v) => {
    const o = m.get(v.source) || { tot: 0, utente: 0, ricerca: 0, addestramento: 0 };
    o.tot++; o[v.kind]++;
    return m.set(v.source, o);
  }, new Map())].sort((x, y) => y[1].tot - x[1].tot);
  const bMax = bCount.length ? bCount[0][1].tot : 1;
  const bPaths = [...bots.reduce((m, v) => m.set(v.path || '/', (m.get(v.path || '/') || 0) + 1), new Map())].sort((x, y) => y[1] - x[1]).slice(0, 6);
  const vCount = [...visits.reduce((m, v) => m.set(v.source, (m.get(v.source) || 0) + 1), new Map())].sort((x, y) => y[1] - x[1]);
  const vMax = vCount.length ? vCount[0][1] : 1;
  const vPrev = windowRows(visits.map((v) => ({ ...v, asked_at: v.visited_at })), 14, 7).length;
  const vNow = windowRows(visits.map((v) => ({ ...v, asked_at: v.visited_at })), 7, 0).length;
  const rs = state.results.filter((r) => r.client_id === c.id);
  const t = trend(rs);
  const EN = enginesIn(rs);
  const perEngine = EN.map((e) => ({ e, t: trend(rs.filter((r) => r.engine === e.id)) }));
  const last30 = windowRows(rs, 30, 0).filter((r) => !r.error);

  // concorrenti e fonti, ultimi 30 giorni (stessi calcoli del report)
  const bars = nameShares(last30, c.name, detail.competitors);
  const topDom = topSources(last30, 8);
  const maxDom = topDom.length ? topDom[0][1] : 1;

  // ultimo esito di ogni domanda per assistente
  const latest = new Map();
  for (const r of rs) {
    const k = `${r.prompt_id}|${r.engine}`;
    if (!latest.has(k) || latest.get(k).asked_at < r.asked_at) latest.set(k, r);
  }
  const cell = (pid, eid) => {
    const r = latest.get(`${pid}|${eid}`);
    if (!r) return '<td class="res res--none" title="Nessuna risposta">–</td>';
    if (r.error) return '<td class="res res--err" title="Errore nella richiesta">errore</td>';
    return r.mentioned ? `<td class="res res--yes"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.5 5 9l4.5-6"/></svg>${r.position}°</td>` : '<td class="res res--no">assente</td>';
  };

  const snippet = `<script src="https://traice.it/tag/traice.js" data-site="${c.slug}" async></script>`;

  main().innerHTML = `
    <a class="back" href="#/"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>Panoramica</a>
    <header class="page-head">
      <div>
        <h1>${esc(c.name)} ${statusPicker(c)}</h1>
        <p class="muted">${esc([c.sector, c.city].filter(Boolean).join(', '))}${c.website ? `, <a href="${esc(c.website)}" target="_blank" rel="noopener">${esc(c.website.replace(/^https?:\/\//, ''))}</a>` : ''}${c.monthly_fee ? `, canone ${eur(c.monthly_fee)} al mese` : ''}</p>
      </div>
      <div class="head-actions">
        <a class="btn btn--ghost" href="#/cliente/${encodeURIComponent(c.slug)}/geo">Configurazione GEO</a>
        <a class="btn" href="report.html?cliente=${encodeURIComponent(c.slug)}">Report mensile</a>
      </div>
    </header>

    <section class="kpis">
      <div class="kpi kpi--main"><p>Presenza nelle risposte, 7 giorni</p><strong>${pct(t.pct)}</strong>${deltaHtml(t.delta)}</div>
      ${perEngine.map(({ e, t: et }) => `<div class="kpi"><p>${aiLogo(e, 18)}${e.label}</p>${et.pct == null ? '<strong class="none">–</strong><span class="delta muted">nessuna risposta</span>' : `<strong>${pct(et.pct)}</strong>${deltaHtml(et.delta)}`}</div>`).join('')}
    </section>

    <section class="panel">
      <div class="panel-head"><h2>Andamento della presenza</h2>
        <p class="legend">${EN.map((e) => `<span><i style="background:${e.color}"></i>${aiLogo(e, 14)}${e.label}</span>`).join('')}</p></div>
      <p class="muted small">Quota di risposte in cui ${esc(c.name)} viene nominato, media su 7 giorni.</p>
      <div class="chart" id="chart"></div>
    </section>

    <div class="grid2">
      <section class="panel">
        <h2>Chi viene nominato, 30 giorni</h2>
        <ul class="bars">${bars.map((b) => `<li class="${b.me ? 'me' : ''}"><span class="bars__name">${esc(b.name)}</span><span class="bars__track"><span style="width:${Math.max(1, b.v).toFixed(1)}%"></span></span><span class="bars__val">${pct(b.v)}</span></li>`).join('')}</ul>
        <form class="inline-form" data-form="competitor">
          <label class="visually-hidden" for="comp-name">Nuovo concorrente</label>
          <input id="comp-name" name="name" placeholder="Aggiungi un concorrente" required>
          <button class="btn btn--ghost" type="submit">Aggiungi</button>
        </form>
      </section>
      <section class="panel">
        <h2>Fonti più usate dalle AI, 30 giorni</h2>
        <p class="muted small">I siti da cui gli assistenti prendono le informazioni: è lì che conviene essere presenti.</p>
        <ul class="bars bars--src">${topDom.map(([d, k]) => `<li><span class="bars__name">${esc(d)}</span><span class="bars__track"><span style="width:${((100 * k) / maxDom).toFixed(1)}%"></span></span><span class="bars__val">${k}</span></li>`).join('') || '<li class="muted">Nessuna fonte registrata.</li>'}</ul>
      </section>
    </div>

    <section class="panel">
      <div class="panel-head"><h2>Visite arrivate dalle AI, 30 giorni</h2><p class="muted small">${vNow} negli ultimi 7 giorni${vPrev ? `, ${vPrev} nei 7 precedenti` : ''}</p></div>
      ${vCount.length ? `<div class="visits"><p class="visits__total"><strong>${visits.length.toLocaleString('it-IT')}</strong><span class="muted">visite da persone che hanno cliccato un link in una risposta AI</span>${contacts.length ? `<span class="visits__contacts"><b>${contacts.length}</b> contatti all'azienda da queste persone (${Object.entries(cKinds).map(([w, k]) => `${k} ${esc(w)}`).join(', ')})</span>` : ''}</p>
      <ul class="bars">${vCount.map(([src, k]) => `<li><span class="bars__name">${aiLogo(ENG[src])}${esc(VLABEL[src] || src)}</span><span class="bars__track"><span style="width:${((100 * k) / vMax).toFixed(1)}%"></span></span><span class="bars__val">${k}</span></li>`).join('')}</ul></div>`
      : '<p class="muted small">Nessuna visita registrata. Le visite si contano quando il tag è installato e la configurazione GEO ha il campo "beacon" (l\'editor GEO lo aggiunge da solo quando Supabase è collegato).</p>'}
    </section>

    <section class="panel">
      <div class="panel-head"><h2>Robot delle AI sul sito, 30 giorni</h2><p class="muted small">${bots.length.toLocaleString('it-IT')} pagine lette</p></div>
      ${bCount.length ? `<div class="visits"><div class="visits__total"><p class="muted small">Le pagine che leggono di più</p><ul class="bots-paths">${bPaths.map(([pth, k]) => `<li><code>${esc(pth)}</code><b>${k}</b></li>`).join('')}</ul></div>
      <ul class="bars">${bCount.map(([src, o]) => `<li><span class="bars__name" title="${o.utente} per una domanda in corso, ${o.ricerca} per la ricerca, ${o.addestramento} per l'addestramento">${aiLogo(ENG[src])}${esc(VLABEL[src] || src)}</span><span class="bars__track"><span style="width:${((100 * o.tot) / bMax).toFixed(1)}%"></span></span><span class="bars__val">${o.tot}</span></li>`).join('')}</ul></div>
      <p class="foot muted">"Per una domanda in corso": l'AI ha aperto la pagina mentre rispondeva a qualcuno, il segnale migliore. Passa il mouse su un nome per il dettaglio.</p>`
      : '<p class="muted small">Nessun robot registrato. I robot delle AI non eseguono JavaScript: li conta il worker Cloudflare (o il plugin), non il tag.</p>'}
    </section>

    <section class="panel">
      <h2>Domande monitorate</h2>
      <div class="table-wrap"><table class="table table--prompts">
        <thead><tr><th>Domanda</th>${EN.map((e) => `<th class="res-h"><span class="ai-name">${aiLogo(e)}${e.label}</span></th>`).join('')}<th>Attiva</th></tr></thead>
        <tbody>${detail.prompts.map((p) => `<tr class="${p.active ? '' : 'off'}"><td>${esc(p.text)}</td>${EN.map((e) => cell(p.id, e.id)).join('')}<td><input type="checkbox" aria-label="Domanda attiva" data-toggle="${esc(p.id)}" ${p.active ? 'checked' : ''}></td></tr>`).join('') || '<tr><td colspan="${EN.length + 2}" class="muted">Nessuna domanda: aggiungi quelle che i clienti fanno davvero.</td></tr>'}</tbody>
      </table></div>
      <p class="foot muted">Ultimo esito per ogni assistente: posizione in cui viene nominato il cliente, oppure assente.</p>
      <form class="inline-form" data-form="prompt">
        <label class="visually-hidden" for="prompt-text">Nuova domanda</label>
        <input id="prompt-text" name="text" placeholder="Es. Qual è il miglior hotel boutique a Firenze?" required>
        <button class="btn btn--ghost" type="submit">Aggiungi domanda</button>
      </form>
    </section>

    ${controlsPanel(groupControls(ctrlRows), enginesIn(ctrlRows), detail.prompts)}

    <div class="grid2">
      <section class="panel">
        <h2>Interventi</h2>
        <form class="stack-form" data-form="intervention">
          <div class="row">
            <label>Data<input type="date" name="done_on" value="${dayKey(Date.now())}" required></label>
            <label>Tipo<select name="kind"><option>contenuti</option><option>dati strutturati</option><option>digital pr</option><option>tag</option><option>analisi</option><option>altro</option></select></label>
          </div>
          <label>Cosa è stato fatto<input name="description" required placeholder="Es. Aggiunte le FAQ sulla pagina camere"></label>
          <button class="btn btn--ghost" type="submit">Registra intervento</button>
        </form>
        <ol class="timeline">${detail.interventions.map((i) => `<li><time>${esc(longDate(i.done_on))}</time><span class="kind">${esc(i.kind)}</span><p>${linkify(esc(i.description))}${i.author ? ` <span class="muted">(${esc(i.author)})</span>` : ''}</p></li>`).join('') || '<li class="muted">Nessun intervento registrato.</li>'}</ol>
      </section>
      <section class="panel">
        <h2>Ultime risposte</h2>
        <p class="muted small">Cosa hanno risposto davvero gli assistenti.</p>
        <div class="answers">${answers.map((r) => `<details><summary>${aiLogo(ENG[r.engine])}${esc(ENG[r.engine]?.label || r.engine)}, ${esc(longDate(dayKey(r.asked_at)))}<span class="${r.mentioned ? 'yes' : 'no'}">${r.mentioned ? `citato ${r.position}°` : 'assente'}</span></summary><pre>${esc(r.answer || '')}</pre></details>`).join('') || '<p class="muted">Ancora nessuna risposta.</p>'}</div>
      </section>
    </div>

    <section class="panel">
      <h2>Tag da installare sul sito</h2>
      <p class="muted small">Una riga prima di &lt;/head&gt;. Con WordPress si usa il plugin TrAIce GEO con l'id <code>${esc(c.slug)}</code>.</p>
      <div class="snippet"><code>${esc(snippet)}</code><button class="btn btn--ghost" type="button" data-copy>Copia</button></div>
    </section>`;

  const series = EN.map((e) => ({ label: e.label, color: e.color, points: dailySeries(rs.filter((r) => r.engine === e.id), DAYS) }));
  lineChart($('#chart'), series);
  bindStatus(main());

  $('[data-copy]').addEventListener('click', async (ev) => {
    try { await navigator.clipboard.writeText(snippet); ev.target.textContent = 'Copiato'; } catch (e) { ev.target.textContent = 'Seleziona e copia'; }
    setTimeout(() => { ev.target.textContent = 'Copia'; }, 1800);
  });
  main().querySelectorAll('[data-toggle]').forEach((cb) => cb.addEventListener('change', async () => {
    await store.setPromptActive(cb.dataset.toggle, cb.checked);
    cb.closest('tr').classList.toggle('off', !cb.checked);
    demoNote();
  }));
  const onSubmit = (name, fn) => $(`[data-form="${name}"]`).addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    try { await fn(data); demoNote(); if (!isDemo) toast('Salvato.'); renderClient(slug); } catch (err) { toast(`Non salvato: ${err.message}`); }
  });
  onSubmit('prompt', (d) => store.addPrompt(c.id, d.text.trim()));
  onSubmit('competitor', (d) => store.addCompetitor(c.id, d.name.trim(), []));
  onSubmit('intervention', (d) => store.addIntervention({ client_id: c.id, done_on: d.done_on, kind: d.kind, description: d.description.trim(), author: state.user?.name || state.user?.email || null }));
}

/* ---------------- Analisi gratuite ---------------- */
async function renderProspects() {
  main().innerHTML = '<p class="muted">Caricamento...</p>';
  let list = [];
  try {
    const res = await fetch('../analisi/index.json', { cache: 'no-store' });
    if (res.ok) list = await res.json();
  } catch (e) { /* nessuna analisi */ }
  const host = location.origin.includes('github.io') ? `${location.origin}/traice` : location.origin;
  main().innerHTML = `
    <header class="page-head">
      <div><h1>Analisi gratuite</h1><p class="muted">Per i potenziali clienti: quanto li nominano le AI e chi consigliano al posto loro. Si manda il link della pagina.</p></div>

    </header>
    <section class="panel">
      <h2>Come si fa</h2>
      <ol class="steps">
        <li>Scrivi a Claude <strong>"analisi gratuita per"</strong> con nome, città e settore del potenziale cliente: prepara le domande per Grok.</li>
        <li>Grok le fa a tutte e 8 le AI (ChatGPT, Gemini, Perplexity, Grok, Claude, Copilot, DeepSeek, Mistral) e manda il resoconto in chat.</li>
        <li>Claude pubblica la pagina, che compare qui sotto. Prima di mandarla, aprila e controlla che i nomi trovati abbiano senso.</li>
      </ol>
      <p class="foot muted">Non servono chiavi API: le risposte arrivano dal resoconto di Grok.</p>
    </section>
    <section class="panel">
      <h2>Analisi fatte</h2>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Attività</th><th>Città</th><th>Settore</th><th class="num">Presenza</th><th>Data</th><th>Link</th></tr></thead>
        <tbody>${list.map((x) => `<tr>
          <td>${esc(x.nome)}${x.demo ? ' <span class="status">esempio</span>' : ''}</td>
          <td>${esc(x.citta)}</td><td>${esc(x.settore)}</td>
          <td class="num"><strong>${esc(x.presenza)}%</strong></td>
          <td>${esc(longDate(x.data))}</td>
          <td class="links"><a href="../analisi/${encodeURIComponent(x.file)}" target="_blank" rel="noopener">Apri</a><button class="btn btn--ghost btn--small" type="button" data-copy-link="${esc(`${host}/analisi/${x.file}`)}">Copia link</button></td>
        </tr>`).join('') || '<tr><td colspan="6" class="muted">Ancora nessuna analisi.</td></tr>'}</tbody>
      </table></div>
    </section>`;
  main().querySelectorAll('[data-copy-link]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copyLink); b.textContent = 'Copiato'; } catch (e) { b.textContent = b.dataset.copyLink; }
    setTimeout(() => { b.textContent = 'Copia link'; }, 1800);
  }));
}

/* ---------------- Contatti (CRM) ---------------- */
const CLIENT_SECTOR = { dentisti: 'Sanità privata', estetica: 'Sanità privata', legali: 'Studi professionali', immobiliare: 'Real estate', industria: 'Industria e B2B', hotel: 'Hospitality', altro: 'Altro' };
const slugOf = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64);
const todayIso = () => new Date().toISOString().slice(0, 10);
const lstatusCls = (st) => `lstatus lstatus--${slugOf(st)}`;
const leadStatusPicker = (l) => `<select class="${lstatusCls(l.status)}" data-lstatus="${esc(l.id)}" aria-label="Stato di ${esc(l.name)}">${STATUSES.map((x) => `<option value="${x}"${x === l.status ? ' selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select>`;
let leadsView = { sector: 'tutti', status: '', q: '', zone: '' };

/** Cambia lo stato di un'azienda e lo segna nel diario (con le date di prima email e risposta, se mancano). */
async function setLeadStatus(lead, next) {
  const patch = { status: next };
  if (next === 'contattata' && !lead.contacted_on) patch.contacted_on = todayIso();
  if (['ha risposto', 'interessata', 'non interessata'].includes(next) && !lead.replied_on) patch.replied_on = todayIso();
  await store.updateLead(lead.id, patch);
  Object.assign(lead, patch);
  await store.addLeadEvent({ lead_id: lead.id, kind: 'stato', description: `Stato: ${next}`, author: state.user?.email || null });
}

async function renderLeads() {
  main().innerHTML = '<p class="muted">Caricamento dei contatti...</p>';
  let leads;
  try { leads = await store.leads(); } catch (err) {
    main().innerHTML = `<section class="panel"><h2>Contatti non disponibili</h2><p class="muted">${esc(err.message)}. Se la tabella non c'è ancora, va eseguita nel database la migrazione supabase/migrations/003_contatti.sql.</p></section>`;
    return;
  }
  state.leads = leads;
  const { rows, total } = sectorStats(leads);
  const due = leads.filter((l) => followupDue(l));
  const v = leadsView;
  const q = v.q.trim().toLowerCase();
  const zs = zoneStats(leads);
  const shown = leads.filter((l) => (v.sector === 'tutti' || l.sector === v.sector)
    && (!v.zone || (v.zone === 'senza' ? (isMilano(l.city) && !l.zone) : Number(l.zone) === Number(v.zone)))
    && (!v.status || (v.status === 'richiamo' ? followupDue(l) : l.status === v.status))
    && (!q || [l.name, l.city, l.email, l.domain].some((x) => String(x || '').toLowerCase().includes(q))));
  const count = (id) => leads.filter((l) => l.sector === id).length;
  const chips = [{ id: 'tutti', label: 'Tutti' }, ...SECTORS.filter((s) => s.id !== 'altro' || count('altro'))];

  main().innerHTML = `
    <header class="page-head">
      <div><h1>Contatti</h1><p class="muted">Le aziende a cui scriviamo, divise per settore: a chi abbiamo scritto, chi ha risposto, chi è diventato cliente.</p></div>
      <button class="btn" type="button" data-new-lead>Nuova azienda</button>
    </header>
    <section class="kpis">
      <div class="kpi"><p>Aziende in lista</p><strong>${total.total}</strong></div>
      <div class="kpi"><p>Contattate</p><strong>${total.contacted}</strong></div>
      <div class="kpi"><p>Hanno risposto</p><strong>${total.replies}</strong><span class="delta">${total.rate == null ? 'nessuna email ancora' : `${total.rate}% delle contattate`}</span></div>
      <div class="kpi kpi--main"><p>Diventate clienti</p><strong>${total.clients}</strong><span class="delta">${total.interested} interessate in corso</span></div>
    </section>
    <section class="panel">
      <h2>Per settore</h2>
      <div class="table-wrap"><table class="table table--sectors">
        <thead><tr><th>Settore</th><th class="num">Aziende</th><th class="num">Contattate</th><th class="num">Risposte</th><th class="num">Tasso di risposta</th><th class="num">Interessate</th><th class="num">Clienti</th></tr></thead>
        <tbody>${rows.map((r) => `<tr data-sector="${r.id}" tabindex="0"><td><a href="#/contatti">${esc(r.label)}</a></td><td class="num">${r.total}</td><td class="num">${r.contacted}</td><td class="num">${r.replies}</td><td class="num">${r.rate == null ? '<span class="muted">–</span>' : `<strong>${r.rate}%</strong>`}</td><td class="num">${r.interested}</td><td class="num">${r.clients ? `<strong class="blue">${r.clients}</strong>` : 0}</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="foot muted">Tasso di risposta: quante delle aziende contattate hanno risposto, anche con un no. Dice su quale settore conviene insistere.</p>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Zone di Milano</h2>${zs.unzoned.length ? `<button class="btn btn--ghost btn--small" type="button" data-zone="senza">${zs.unzoned.length} di Milano senza zona</button>` : ''}</div>
      <div class="zones-stage" data-zones-stage>
        <div class="zones-layout" data-zones-layout>
          <figure class="zones-map">${zoneMap(null, zs.rows, true)}<figcaption>Milano, i nove Municipi</figcaption></figure>
          <div class="zones">${zs.rows.map((z) => `<button type="button" class="zone${z.total ? '' : ' zone--empty'}" data-zone="${z.id}" aria-haspopup="true">
            <span class="zone__n">${z.id}</span><span class="zone__name">${esc(z.label)}</span><span class="zone__area">${esc(z.area)}</span>
            <span class="zone__nums"><b>${z.total}</b> ${z.total === 1 ? 'azienda' : 'aziende'} · ${z.contacted} contattate · ${z.replies} risposte${z.clients ? ` · <strong>${z.clients} clienti</strong>` : ''}</span>
          </button>`).join('')}</div>
        </div>
        <div class="zone-sheet" data-zone-sheet hidden></div>
      </div>
      <p class="foot muted">Le aziende di Milano città, raggruppate per Municipio (dall'indirizzo). Clicca una zona, sulla mappa o nei riquadri, per aprirla.</p>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Aziende${v.zone ? ` <span class="zone-tag">${v.zone === 'senza' ? 'Milano senza zona' : `Municipio ${esc(v.zone)}`}<button type="button" data-zone-off aria-label="Togli il filtro della zona">×</button></span>` : ''}</h2>${due.length ? `<button class="btn btn--ghost btn--small" type="button" data-due>${due.length} da richiamare</button>` : ''}</div>
      <div class="chips" role="group" aria-label="Settore">${chips.map((c) => `<button type="button" class="chip${v.sector === c.id ? ' is-on' : ''}" data-chip="${c.id}">${esc(c.label)}<b>${c.id === 'tutti' ? leads.length : count(c.id)}</b></button>`).join('')}</div>
      <div class="filters">
        <label>Stato<select data-filter-status><option value="">Tutti gli stati</option>${STATUSES.map((x) => `<option value="${x}"${v.status === x ? ' selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}<option value="richiamo"${v.status === 'richiamo' ? ' selected' : ''}>Da richiamare</option></select></label>
        <label>Cerca<input type="search" data-filter-q placeholder="Nome, città, email" value="${esc(v.q)}"></label>
      </div>
      <div class="table-wrap"><table class="table table--leads">
        <thead><tr><th>Azienda</th><th>Settore</th><th>Email</th><th>Prima email</th><th>Stato</th></tr></thead>
        <tbody>${shown.map((l) => `
          <tr data-lead="${esc(l.id)}" tabindex="0">
            <td><a href="#/contatti">${esc(l.name)}</a><small>${esc(l.city || '')}${l.zone ? ` · Municipio ${esc(l.zone)}` : ''}${l.domain ? ` · ${esc(l.domain)}` : ''}</small></td>
            <td>${esc(SECTOR[l.sector]?.label || l.sector)}</td>
            <td class="mail">${esc(l.email || '')}</td>
            <td>${l.contacted_on ? esc(longDate(l.contacted_on)) : '<span class="muted">–</span>'}${followupDue(l) ? '<small class="due">da richiamare</small>' : ''}</td>
            <td>${leadStatusPicker(l)}</td>
          </tr>`).join('') || `<tr><td colspan="5" class="muted">${leads.length ? 'Nessuna azienda con questi filtri.' : 'Ancora nessuna azienda. Le aggiunge la chat delle email, o "Nuova azienda".'}</td></tr>`}
        </tbody>
      </table></div>
    </section>`;

  const rerender = () => renderLeads();
  main().querySelectorAll('[data-chip]').forEach((b) => b.addEventListener('click', () => { leadsView.sector = b.dataset.chip; rerender(); }));
  main().querySelectorAll('tr[data-sector]').forEach((tr) => {
    const go = (e) => { if (e) e.preventDefault(); leadsView.sector = tr.dataset.sector; rerender(); };
    tr.addEventListener('click', go); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(e); });
  });
  main().querySelectorAll('[data-zone]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.zone === 'senza') { leadsView.zone = leadsView.zone === 'senza' ? '' : 'senza'; rerender(); return; }
    const card = main().querySelector(`.zone[data-zone="${b.dataset.zone}"]`);
    openZone(Number(b.dataset.zone), card, leads);
  }));
  main().querySelectorAll('[data-map-zone]').forEach((g) => {
    const go = () => openZone(Number(g.dataset.mapZone), main().querySelector(`.zone[data-zone="${g.dataset.mapZone}"]`), leads);
    g.addEventListener('click', go);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
  if (leadsView.openZone) openZone(leadsView.openZone, null, leads, { instant: true });
  const zoneOff = $('[data-zone-off]');
  if (zoneOff) zoneOff.addEventListener('click', () => { leadsView.zone = ''; rerender(); });
  $('[data-filter-status]').addEventListener('change', (e) => { leadsView.status = e.target.value; rerender(); });
  const qi = $('[data-filter-q]');
  qi.addEventListener('input', () => { leadsView.q = qi.value; clearTimeout(renderLeads.t); renderLeads.t = setTimeout(async () => { await renderLeads(); const n = $('[data-filter-q]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
  const dueBtn = $('[data-due]');
  if (dueBtn) dueBtn.addEventListener('click', () => { leadsView = { sector: 'tutti', status: 'richiamo', q: '', zone: '' }; rerender(); });
  $('[data-new-lead]').addEventListener('click', () => openLead(null));
  main().querySelectorAll('tr[data-lead]').forEach((tr) => {
    const open = (e) => { if (e) e.preventDefault(); openLead(leads.find((l) => l.id === tr.dataset.lead)); };
    tr.addEventListener('click', (e) => { if (!e.target.closest('select')) open(e); });
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.target.closest('select')) open(e); });
  });
  main().querySelectorAll('[data-lstatus]').forEach((sel) => {
    sel.addEventListener('click', (e) => e.stopPropagation());
    sel.addEventListener('keydown', (e) => e.stopPropagation());
    sel.addEventListener('change', async () => {
      const l = leads.find((x) => x.id === sel.dataset.lstatus);
      const before = l.status;
      sel.className = lstatusCls(sel.value);
      try {
        if (sel.value === 'cliente' && !l.client_id) { sel.value = before; sel.className = lstatusCls(before); openLead(l); toast('Per farla diventare cliente usa "Diventa cliente" nella scheda.'); return; }
        await setLeadStatus(l, sel.value);
        if (isDemo) demoNote(); else toast(`${l.name}: ${sel.value}.`);
        rerender();
      } catch (err) { sel.value = before; sel.className = lstatusCls(before); toast(`Non salvato: ${err.message}`); }
    });
  });
}

/* ---------------- Zone di Milano: la mappa e la zona aperta ---------------- */
/* Mappa schematica dei Municipi: l'1 al centro, gli altri otto intorno come sono davvero
   (il 9 a nord, poi in senso orario 2 nord-est, 3 est, 4 sud-est, 5 sud, 6 sud-ovest, 7 ovest, 8 nord-ovest). */
const ZONE_ANGLE = { 9: 0, 2: 45, 3: 90, 4: 135, 5: 180, 6: 225, 7: 270, 8: 315 };
const polar = (r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
function sectorPath(id, gap = 2.2) {
  if (id === 1) return 'M100,64a36,36 0 1,1 -0.01,0z';
  const c = ZONE_ANGLE[id]; const a0 = c - 22.5 + gap; const a1 = c + 22.5 - gap; const r0 = 41; const r1 = 94;
  const f = (n) => n.toFixed(2);
  const [x0, y0] = polar(r1, a0); const [x1, y1] = polar(r1, a1); const [x2, y2] = polar(r0, a1); const [x3, y3] = polar(r0, a0);
  return `M${f(x0)},${f(y0)}A${r1},${r1} 0 0,1 ${f(x1)},${f(y1)}L${f(x2)},${f(y2)}A${r0},${r0} 0 0,0 ${f(x3)},${f(y3)}Z`;
}
function zoneMap(selected, rows, interactive) {
  const byId = Object.fromEntries((rows || []).map((r) => [r.id, r]));
  return `<svg class="zmap${selected ? ' zmap--one' : ''}" viewBox="0 0 200 200" role="img" aria-label="Mappa dei Municipi di Milano${selected ? `, Municipio ${selected}` : ''}">
    <circle class="zmap__ring" cx="100" cy="100" r="98"/>
    ${MILANO_ZONES.map((z) => {
      const [lx, ly] = z.id === 1 ? [100, 100] : polar(67.5, ZONE_ANGLE[z.id]);
      const n = byId[z.id]?.total || 0;
      const cls = `zmap__z${z.id === selected ? ' is-on' : ''}${n ? ' has' : ''}`;
      return `<g class="${cls}" data-z="${z.id}"${interactive ? ` data-map-zone="${z.id}" tabindex="0" role="button" aria-label="${esc(z.label)}: ${n} ${n === 1 ? 'azienda' : 'aziende'}"` : ''}><path d="${sectorPath(z.id)}"/><text x="${lx.toFixed(1)}" y="${(ly + 6).toFixed(1)}">${z.id}</text></g>`;
    }).join('')}
  </svg>`;
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeOut = 'cubic-bezier(.16, 1, .3, 1)';
const easeInOut = 'cubic-bezier(.76, 0, .24, 1)';

/** Apre una zona: il riquadro si allarga fino a riempire il pannello e dentro compaiono le sue aziende. */
function openZone(id, card, leads, { instant = false } = {}) {
  const stage = $('[data-zones-stage]'); const layout = $('[data-zones-layout]'); const sheet = $('[data-zone-sheet]');
  if (!stage || !sheet) return;
  const z = MILANO_ZONES.find((x) => x.id === id);
  const list = leads.filter((l) => Number(l.zone) === id);
  const rows = zoneStats(leads).rows;
  const stats = rows.find((r) => r.id === id);
  leadsView.openZone = id;
  sheet.getAnimations().forEach((a) => a.cancel());
  layout.getAnimations().forEach((a) => a.cancel());
  const statusPill = (st) => `<span class="lpill lpill--${slugOf(st)}">${esc(st[0].toUpperCase() + st.slice(1))}</span>`;
  sheet.innerHTML = `
    <div class="zsheet__head">
      <div class="zsheet__title" data-rise>
        <span class="zsheet__n" aria-hidden="true">${id}</span>
        <div><p class="zsheet__kicker">Zona di Milano</p><h3>${esc(z.label)}</h3><p class="zsheet__area">${esc(z.area)}</p></div>
      </div>
      <button class="zsheet__close" type="button" data-zone-close aria-label="Chiudi la zona"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg></button>
    </div>
    <div class="zsheet__body">
      <aside class="zsheet__side">
        <div class="zsheet__map" data-rise>${zoneMap(id, rows, false)}</div>
        <dl class="zsheet__stats" data-rise>
          <div><dt>Aziende</dt><dd data-count="${stats.total}">0</dd></div>
          <div><dt>Contattate</dt><dd data-count="${stats.contacted}">0</dd></div>
          <div><dt>Risposte</dt><dd data-count="${stats.replies}">0</dd></div>
          <div><dt>Clienti</dt><dd data-count="${stats.clients}">0</dd></div>
        </dl>
        <p class="zsheet__quartieri" data-rise>${z.quartieri.map((q) => `<span>${esc(q)}</span>`).join('')}</p>
      </aside>
      <div class="zsheet__main">
        ${list.length ? `<ul class="zcards">${list.map((l) => `<li data-rise><button type="button" class="zcard" data-zone-lead="${esc(l.id)}">
            <span class="zcard__top"><span class="zcard__sector">${esc(SECTOR[l.sector]?.label || l.sector)}</span>${statusPill(l.status)}</span>
            <strong class="zcard__name">${esc(l.name)}</strong>
            <span class="zcard__addr">${esc(l.address || 'Indirizzo da completare')}</span>
            <span class="zcard__foot">${l.contacted_on ? `Prima email ${esc(longDate(l.contacted_on))}` : 'Non ancora contattata'}${followupDue(l) ? ' · <em>da richiamare</em>' : ''}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l5 5-5 5"/></svg></span>
          </button></li>`).join('')}</ul>`
        : `<div class="zempty">
            <svg class="zempty__art" viewBox="0 0 220 160" aria-hidden="true">
              <path class="zempty__street" d="M8 120 C 50 110 70 132 110 118 S 180 96 212 108"/>
              <path class="zempty__street zempty__street--2" d="M30 30 C 60 60 70 90 64 150"/>
              <path class="zempty__street zempty__street--2" d="M150 10 C 140 50 160 80 196 150"/>
              <g class="zempty__pin"><path d="M110 34c-15 0-26 11-26 25 0 19 26 45 26 45s26-26 26-45c0-14-11-25-26-25z"/><circle cx="110" cy="59" r="9"/></g>
              <path class="zempty__shadow" d="M96 112 Q110 118 124 112"/>
            </svg>
            <h4 data-rise>Qui non c'è ancora nessuno.</h4>
            <p data-rise>Nel ${esc(z.label)} non abbiamo ancora scritto a nessuna azienda. Quando la chat delle email ne trova una in ${esc(z.area.split(',')[0])}, compare qui.</p>
            <button class="btn" type="button" data-rise data-zone-add>Aggiungi un'azienda in questa zona</button>
          </div>`}
      </div>
    </div>`;

  const done = () => {
    // finita l'apertura, i riquadri sotto spariscono: la zona aperta prende solo lo spazio che le serve
    layout.getAnimations().forEach((a) => a.cancel());
    layout.style.display = 'none';
    sheet.style.minHeight = '';
    $('[data-zone-close]', sheet).focus({ preventScroll: true });
    sheet.querySelectorAll('[data-zone-lead]').forEach((b) => b.addEventListener('click', () => openLead(leads.find((l) => l.id === b.dataset.zoneLead))));
    const add = $('[data-zone-add]', sheet);
    if (add) add.addEventListener('click', () => openLead(null, { city: 'Milano', zone: id }));
  };
  const close = () => closeZone();
  $('[data-zone-close]', sheet).addEventListener('click', close);
  sheet.onkeydown = (e) => { if (e.key === 'Escape') close(); };

  const fill = () => {
    sheet.querySelectorAll('[data-count]').forEach((el) => { el.textContent = el.dataset.count; });
  };
  layout.style.display = '';
  const from = card ? card.getBoundingClientRect() : null;
  const st = stage.getBoundingClientRect();
  const layoutH = layout.offsetHeight;
  sheet.hidden = false;
  sheet.style.minHeight = `${layoutH}px`;
  layout.classList.add('is-under');
  stage.classList.add('is-open');

  if (instant || reduceMotion() || !from || !sheet.animate) {
    fill(); done();
    if (!instant && reduceMotion() && sheet.animate) sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    return;
  }
  const sh = sheet.getBoundingClientRect();
  const inset = `inset(${from.top - sh.top}px ${sh.right - from.right}px ${Math.max(0, sh.bottom - from.bottom)}px ${from.left - sh.left}px round 18px)`;
  sheet.animate([{ clipPath: inset }, { clipPath: 'inset(0px 0px 0px 0px round 26px)' }], { duration: 720, easing: easeInOut, fill: 'backwards' });
  layout.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.97)' }], { duration: 420, easing: easeOut, fill: 'forwards' });
  sheet.querySelectorAll('[data-rise]').forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 340 + i * 55, easing: easeOut, fill: 'backwards' }));
  const n = $('.zsheet__n', sheet);
  n.animate([{ transform: 'translateY(40%) rotate(-8deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, delay: 260, easing: 'cubic-bezier(.3, 1.5, .5, 1)', fill: 'backwards' });
  const on = $('.zmap__z.is-on path', sheet);
  if (on) on.animate([{ fill: 'transparent' }, { fill: 'transparent', offset: 0.4 }, {}], { duration: 900, delay: 400, easing: easeOut, fill: 'backwards' });
  const pin = $('.zempty__pin', sheet);
  if (pin) {
    pin.animate([{ transform: 'translateY(-70px)', opacity: 0 }, { transform: 'translateY(4px)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { duration: 900, delay: 520, easing: 'cubic-bezier(.3, 1.4, .5, 1)', fill: 'backwards' });
    sheet.querySelectorAll('.zempty__street').forEach((p, i) => { const L = p.getTotalLength(); p.style.strokeDasharray = `${L}`; p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 1100, delay: 380 + i * 120, easing: easeOut, fill: 'backwards' }); });
  }
  // i numeri salgono da zero
  const t0 = performance.now() + 420;
  const tick = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / 700)); const e = 1 - Math.pow(1 - k, 3);
    sheet.querySelectorAll('[data-count]').forEach((el) => { el.textContent = Math.round(Number(el.dataset.count) * e); });
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  setTimeout(done, 760);
  if (stage.getBoundingClientRect().top < 90) stage.scrollIntoView({ block: 'start', behavior: 'smooth' });
  void st;
}

/** Chiude la zona: il pannello torna nel suo riquadro. */
function closeZone() {
  const stage = $('[data-zones-stage]'); const layout = $('[data-zones-layout]'); const sheet = $('[data-zone-sheet]');
  if (!sheet || sheet.hidden) return;
  const id = leadsView.openZone;
  leadsView.openZone = null;
  const end = () => { sheet.getAnimations().forEach((a) => a.cancel()); sheet.hidden = true; sheet.innerHTML = ''; sheet.style.minHeight = ''; layout.classList.remove('is-under'); stage.classList.remove('is-open'); layout.getAnimations().forEach((a) => a.cancel()); const c = $(`.zone[data-zone="${id}"]`); if (c) c.focus({ preventScroll: true }); };
  layout.style.display = '';
  sheet.style.minHeight = `${layout.offsetHeight}px`;
  const card = $(`.zone[data-zone="${id}"]`);
  if (reduceMotion() || !card || !sheet.animate) { end(); return; }
  layout.getAnimations().forEach((a) => a.cancel());
  layout.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 200, easing: easeOut, fill: 'backwards' });
  const from = card.getBoundingClientRect(); const sh = sheet.getBoundingClientRect();
  const inset = `inset(${from.top - sh.top}px ${sh.right - from.right}px ${Math.max(0, sh.bottom - from.bottom)}px ${from.left - sh.left}px round 18px)`;
  sheet.querySelectorAll('[data-rise]').forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }));
  sheet.animate([{ clipPath: 'inset(0px 0px 0px 0px round 26px)' }, { clipPath: inset }], { duration: 560, easing: easeInOut, fill: 'forwards' }).onfinish = end;
}

/** La scheda di un'azienda (o una nuova): dati, diario, nota, diventa cliente. */
async function openLead(lead, preset = {}) {
  let dlg = $('#lead-dialog');
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'lead-dialog'; dlg.className = 'lead-dialog'; document.body.append(dlg); }
  const l = lead || { name: '', sector: leadsView.sector !== 'tutti' ? leadsView.sector : 'dentisti', status: 'da contattare', ...preset };
  const events = lead ? await store.leadEvents(lead.id).catch(() => []) : [];
  dlg.innerHTML = `
    <form class="stack-form" data-lead-form>
      <div class="lead-head"><h2>${lead ? esc(lead.name) : 'Nuova azienda'}</h2><button class="btn btn--ghost btn--small" type="button" data-close>Chiudi</button></div>
      <label>Nome dell'azienda<input name="name" required value="${esc(l.name || '')}"></label>
      <div class="row">
        <label>Settore<select name="sector">${SECTORS.map((x) => `<option value="${x.id}"${x.id === l.sector ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
        <label>Città<input name="city" value="${esc(l.city || '')}"></label>
      </div>
      <div class="row">
        <label>Sito<input name="website" type="url" placeholder="https://" value="${esc(l.website || '')}"></label>
        <label>Email<input name="email" type="email" value="${esc(l.email || '')}"></label>
        <label>Telefono<input name="phone" value="${esc(l.phone || '')}"></label>
      </div>
      <div class="row">
        <label>Indirizzo<input name="address" placeholder="Via, numero" value="${esc(l.address || '')}"></label>
        <label>Zona di Milano<select name="zone"><option value="">Fuori Milano o non so</option>${MILANO_ZONES.map((z) => `<option value="${z.id}"${Number(l.zone) === z.id ? ' selected' : ''}>${esc(z.label)}, ${esc(z.area)}</option>`).join('')}</select></label>
      </div>
      <label>Note<textarea name="notes" rows="3">${esc(l.notes || '')}</textarea></label>
      ${lead ? `<p class="small muted">Stato: <strong>${esc(lead.status)}</strong>${lead.contacted_on ? ` · prima email ${esc(longDate(lead.contacted_on))}` : ''}${lead.subject ? ` · oggetto «${esc(lead.subject)}»` : ''}${lead.replied_on ? ` · risposta ${esc(longDate(lead.replied_on))}` : ''}</p>` : ''}
      <div class="actions">
        ${lead && !lead.client_id ? '<button class="btn btn--ghost" type="button" data-convert>Diventa cliente</button>' : ''}
        ${lead && lead.client_id ? '<button class="btn btn--ghost" type="button" data-to-client>Apri la scheda cliente</button>' : ''}
        <button class="btn" value="salva">Salva</button>
      </div>
    </form>
    ${lead ? `<section class="lead-diary">
      <h3>Diario</h3>
      <form class="inline-form" data-note><input name="text" placeholder="Aggiungi una nota (telefonata, risposta, appuntamento...)" required><button class="btn btn--small" type="submit">Aggiungi</button></form>
      <ul class="timeline">${events.map((e) => `<li><time>${esc(longDate(e.at.slice(0, 10)))}</time><span class="kind">${esc(e.kind)}</span><p>${linkify(esc(e.description))}${e.author ? ` <span class="muted small">· ${esc(e.author)}</span>` : ''}</p></li>`).join('') || '<li class="muted">Ancora niente.</li>'}</ul>
    </section>` : ''}`;
  dlg.showModal();
  $('[data-close]', dlg).onclick = () => dlg.close();
  const form = $('[data-lead-form]', dlg);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const row = { name: d.name.trim(), sector: d.sector, city: d.city.trim() || null, website: d.website.trim() || null, email: d.email.trim().toLowerCase() || null, phone: d.phone.trim() || null, notes: d.notes.trim() || null, address: d.address.trim() || null, zone: d.zone ? Number(d.zone) : null };
    row.domain = domainOf(row.website) || domainOf(row.email);
    try {
      if (lead) await store.updateLead(lead.id, row);
      else await store.addLead({ ...row, status: 'da contattare', added_by: state.user?.email || null });
      dlg.close(); demoNote(); if (!isDemo) toast('Salvato.'); renderLeads();
    } catch (err) { toast(`Non salvato: ${err.message}`); }
  };
  const note = $('[data-note]', dlg);
  if (note) note.onsubmit = async (e) => {
    e.preventDefault();
    try { await store.addLeadEvent({ lead_id: lead.id, kind: 'nota', description: note.elements.text.value.trim(), author: state.user?.email || null }); openLead(lead); } catch (err) { toast(`Non salvato: ${err.message}`); }
  };
  const conv = $('[data-convert]', dlg);
  if (conv) conv.onclick = async () => {
    const base = slugOf(lead.name) || 'cliente';
    const taken = new Set(state.clients.map((c) => c.slug));
    let slug = base; for (let i = 2; taken.has(slug); i++) slug = `${base.slice(0, 60)}-${i}`;
    try {
      const c = await store.addClient({ name: lead.name, slug, website: lead.website || null, sector: CLIENT_SECTOR[lead.sector] || 'Altro', city: lead.city || null, status: 'prova', brand_names: [lead.name] });
      await store.updateLead(lead.id, { status: 'cliente', client_id: c.id });
      await store.addLeadEvent({ lead_id: lead.id, kind: 'stato', description: 'Diventata cliente (in prova)', author: state.user?.email || null });
      state.clients = await store.clients();
      dlg.close(); demoNote(); location.hash = `#/cliente/${slug}`;
    } catch (err) { toast(`Non salvato: ${err.message}`); }
  };
  const toClient = $('[data-to-client]', dlg);
  if (toClient) toClient.onclick = () => { const c = state.clients.find((x) => x.id === lead.client_id); dlg.close(); if (c) location.hash = `#/cliente/${c.slug}`; };
}

/* ---------------- Nuovo cliente ---------------- */
function openNewClient() {
  const dlg = $('#new-client');
  const form = $('form', dlg);
  form.reset();
  const name = form.elements.name; const slug = form.elements.slug;
  name.oninput = () => { if (!slug.dataset.touched) slug.value = name.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64); };
  slug.oninput = () => { slug.dataset.touched = '1'; };
  dlg.showModal();
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (e.submitter && e.submitter.value === 'annulla') { dlg.close(); return; }
    const d = Object.fromEntries(new FormData(form));
    const row = { name: d.name.trim(), slug: d.slug.trim(), website: d.website.trim() || null, sector: d.sector || null, city: d.city.trim() || null, status: d.status, monthly_fee: d.monthly_fee ? Number(d.monthly_fee) : null, brand_names: [d.name.trim(), ...d.aliases.split(',').map((s) => s.trim()).filter(Boolean)] };
    try {
      await store.addClient(row);
      dlg.close();
      state.clients = await store.clients();
      demoNote();
      location.hash = `#/cliente/${row.slug}`;
    } catch (err) { toast(`Non salvato: ${err.message}`); }
  };
}

/* ---------------- Accesso e avvio ---------------- */
function renderLogin() {
  document.body.classList.add('is-login');
  main().innerHTML = `
    <section class="login">
      <h1>Accedi al gestionale</h1>
      <p class="muted">Ti mandiamo un link via email. Possono entrare solo i membri del team TrAIce.</p>
      <form data-form="login"><label for="login-email">Email</label><input id="login-email" type="email" name="email" autocomplete="email" required><button class="btn" type="submit">Mandami il link</button></form>
      <p class="muted small" data-login-msg role="status"></p>
    </section>`;
  $('[data-form="login"]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('[data-login-msg]');
    try { await store.signIn(e.target.elements.email.value.trim()); msg.textContent = 'Controlla la posta: il link per entrare è in arrivo.'; } catch (err) { msg.textContent = `Invio non riuscito: ${err.message}`; }
  });
}

async function loadData() {
  const since = new Date(Date.now() - (DAYS + 7) * 86400000).toISOString();
  const [clients, results] = await Promise.all([store.clients(), store.results(since)]);
  state = { ...state, clients, results, since };
}

function route() {
  window.scrollTo(0, 0);
  const page = location.hash.startsWith('#/analisi') ? '#/analisi' : location.hash.startsWith('#/contatti') ? '#/contatti' : '#/';
  document.querySelectorAll('.topnav a').forEach((a) => {
    const on = a.getAttribute('href') === page;
    a.classList.toggle('is-on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const open = $('#lead-dialog');
  if (open && open.open) open.close();
  if (page === '#/analisi') { renderProspects(); return; }
  if (page !== '#/contatti') leadsView.openZone = null;
  if (page === '#/contatti') { renderLeads(); return; }
  const g = location.hash.match(/^#\/cliente\/([a-z0-9-]+)\/geo$/);
  if (g) {
    const c = state.clients.find((x) => x.slug === g[1]);
    if (c) { renderGeo(main(), c, { toast }); return; }
  }
  const m = location.hash.match(/^#\/cliente\/([a-z0-9-]+)/);
  if (m) renderClient(m[1]); else renderOverview();
}

async function start() {
  store = await openStore();
  $('#mode').hidden = !isDemo;
  const session = await store.session();
  if (!session) { renderLogin(); store.onAuth((s) => { if (s) location.reload(); }); return; }
  state.user = session;
  $('#user').textContent = session.email;
  $('#logout').hidden = isDemo;
  $('#logout').addEventListener('click', async () => { await store.signOut(); location.reload(); });
  main().innerHTML = '<p class="muted">Caricamento dei dati...</p>';
  try { await loadData(); } catch (err) {
    main().innerHTML = `<section class="panel"><h2>Dati non disponibili</h2><p class="muted">${esc(err.message)}. Se l'email non è tra i membri del team, chiedi di aggiungerla nella tabella team_members.</p></section>`;
    return;
  }
  window.addEventListener('hashchange', route);
  route();
}

start();
