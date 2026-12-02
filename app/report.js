/* TrAIce: report mensile per cliente.
   report.html?cliente=<slug>&mese=AAAA-MM. "Scarica PDF" usa la stampa del browser. */
import { openStore, enginesIn, aiLogo, isDemo } from './data.js?v=20261202v';
import { esc, pct, dayKey, shortDate, longDate, monthLabel, fmtPos, presence, monthRows, prevMonth, rollingSeries, nameShares, topSources, promptPresence } from './calc.js';

const $ = (s, c = document) => c.querySelector(s);
const params = new URLSearchParams(location.search);
const slug = params.get('cliente') || '';

function daysOfMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  const today = dayKey(Date.now());
  return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`).filter((d) => d <= today);
}

function deltaText(now, before, unit = 'punti') {
  if (now == null || before == null) return '<span class="d">primo mese di dati</span>';
  const d = Math.round(now - before);
  const cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
  return `<span class="d ${cls}">${d > 0 ? '+' : ''}${d} ${unit} rispetto al mese prima</span>`;
}

/** Grafico statico per la stampa: presenza per assistente, media su 7 giorni. */
function staticChart(series, days) {
  const W = 680; const H = 220; const m = { l: 36, r: 104, t: 10, b: 24 };
  const x = (i) => m.l + (days.length > 1 ? (i / (days.length - 1)) : 0) * (W - m.l - m.r);
  const y = (v) => m.t + (1 - v / 100) * (H - m.t - m.b);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento della presenza nel mese per assistente">`;
  for (const g of [0, 25, 50, 75, 100]) svg += `<line class="g" x1="${m.l}" x2="${W - m.r}" y1="${y(g)}" y2="${y(g)}"/><text class="t" x="${m.l - 6}" y="${y(g) + 3.5}" text-anchor="end">${g}%</text>`;
  days.forEach((d, i) => { if ((i % 7 === 0 && i < days.length - 4) || i === days.length - 1) svg += `<text class="t" x="${x(i)}" y="${H - 6}" text-anchor="middle">${shortDate(d)}</text>`; });
  const ends = [];
  for (const s of series) {
    let path = ''; let pen = false;
    s.points.forEach((p, i) => { if (p.value == null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`; pen = true; });
    svg += `<path class="l" d="${path}" stroke="${s.color}"/>`;
    const last = [...s.points].reverse().find((p) => p.value != null);
    if (last) ends.push({ s, v: last.value, yy: y(last.value) });
  }
  ends.sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 14) ends[i].yy = ends[i - 1].yy + 14;
  for (const e of ends) svg += `<circle cx="${W - m.r}" cy="${y(e.v)}" r="3.5" fill="${e.s.color}"/><text class="e" x="${W - m.r + 8}" y="${e.yy + 3.5}">${esc(e.s.label)} ${Math.round(e.v)}%</text>`;
  return `${svg}</svg>`;
}

/** Prossimi passi proposti dai dati: si possono modificare prima di scaricare il PDF. */
function suggestions(c, prompts, shares, sources, siteHost) {
  const out = [];
  const weak = prompts.filter((p) => p.pct != null).sort((a, b) => a.pct - b.pct).slice(0, 2).filter((p) => p.pct < 50);
  if (weak.length) out.push(`Lavorare sulle domande in cui ${c.name} compare meno: ${weak.map((w) => `"${w.prompt.text}"`).join(' e ')}.`);
  const ahead = shares.filter((s) => !s.me && s.v > (shares.find((x) => x.me)?.v || 0));
  if (ahead.length) out.push(`Capire perché ${ahead.map((a) => a.name).join(' e ')} ${ahead.length > 1 ? 'vengono nominati' : 'viene nominato'} più spesso e colmare la differenza.`);
  const ext = sources.map(([d]) => d).filter((d) => !siteHost || !d.includes(siteHost)).slice(0, 3);
  if (ext.length) out.push(`Rafforzare la presenza sulle fonti che le AI usano di più nel settore: ${ext.join(', ')}.`);
  out.push('Aggiornare dati strutturati e FAQ del sito con le informazioni emerse dalle risposte.');
  return out;
}

async function render() {
  const store = await openStore();
  if (!(await store.session())) { location.href = 'index.html'; return; }
  const clients = await store.clients();
  const c = clients.find((x) => x.slug === slug);
  if (!c) { $('#report').innerHTML = '<p>Cliente non trovato. <a href="index.html">Torna al gestionale</a></p>'; return; }

  // mese: quello indicato, altrimenti il mese scorso (ultimo mese completo)
  const thisMonth = dayKey(Date.now()).slice(0, 7);
  const ym = /^\d{4}-\d{2}$/.test(params.get('mese') || '') ? params.get('mese') : prevMonth(thisMonth);
  const pm = prevMonth(ym);
  const since = new Date(`${pm}-01T00:00:00`).getTime() - 7 * 86400000;
  const [all, detail] = await Promise.all([store.results(new Date(since).toISOString()), store.clientDetail(c.id)]);
  const rs = all.filter((r) => r.client_id === c.id);
  const ENGINES = enginesIn(rs);
  const cur = monthRows(rs, ym);
  const prev = monthRows(rs, pm);
  const P = presence(cur); const PP = presence(prev);
  const days = daysOfMonth(ym);
  const series = ENGINES.map((e) => ({ label: e.label, color: e.color, points: rollingSeries(rs.filter((r) => r.engine === e.id), days) }));
  const byEngine = ENGINES.map((e) => ({ e, now: presence(cur.filter((r) => r.engine === e.id)), before: presence(prev.filter((r) => r.engine === e.id)) }));
  const prompts = promptPresence(cur, detail.prompts).sort((a, b) => b.pct - a.pct);
  const shares = nameShares(cur, c.name, detail.competitors);
  const sources = topSources(cur, 6);
  const interventions = detail.interventions.filter((i) => i.done_on.startsWith(ym)).sort((a, b) => a.done_on.localeCompare(b.done_on));
  let host = '';
  try { host = new URL(c.website).hostname.replace(/^www\./, ''); } catch (e) { /* nessun sito */ }

  // selettore del mese (ultimi 6)
  const months = []; let mm = thisMonth;
  for (let i = 0; i < 6; i++) { months.push(mm); mm = prevMonth(mm); }
  $('#month').innerHTML = months.map((m) => `<option value="${m}" ${m === ym ? 'selected' : ''}>${monthLabel(m)}</option>`).join('');
  $('#month').onchange = (e) => { params.set('mese', e.target.value); location.search = params.toString(); };
  $('#back').href = `index.html#/cliente/${encodeURIComponent(c.slug)}`;
  document.title = `Report ${monthLabel(ym)} ${c.name}`;

  if (!cur.length) {
    $('#report').innerHTML = `<header class="r-head"><div class="logo">Tr<span>AI</span>ce</div><p>Report mensile</p></header><h1>${esc(c.name)}</h1><p class="muted">Nessun dato di monitoraggio per ${esc(monthLabel(ym))}.</p>`;
    return;
  }

  $('#report').innerHTML = `
    <header class="r-head">
      <div class="logo">Tr<span>AI</span>ce</div>
      <p>Report mensile di visibilità sulle AI</p>
    </header>
    <section class="cover">
      <h1>${esc(c.name)}</h1>
      <p class="month">${esc(monthLabel(ym))}</p>
    </section>

    <section class="block">
      <h2>In sintesi</h2>
      <div class="hero-kpis">
        <div class="big"><p>Presenza nelle risposte</p><strong>${pct(P.pct)}</strong>${deltaText(P.pct, PP.pct)}</div>
        <div><p>Posizione media quando citato</p><strong>${fmtPos(P.avgPos)}</strong><span class="d">1 = primo nome della risposta</span></div>
        <div><p>Risposte analizzate</p><strong>${P.answers.toLocaleString('it-IT')}</strong><span class="d">${detail.prompts.filter((p) => p.active).length} domande, ${ENGINES.length} assistenti</span></div>
      </div>
      <table class="r-table">
        <thead><tr><th>Assistente</th><th class="num">Presenza</th><th class="num">Mese prima</th><th class="num">Variazione</th></tr></thead>
        <tbody>${byEngine.map(({ e, now, before }) => `<tr><td><span class="ai-name">${aiLogo(e)}${e.label}</span></td><td class="num"><b>${now.pct == null ? '–' : pct(now.pct)}</b></td><td class="num">${before.pct == null ? '–' : pct(before.pct)}</td><td class="num">${now.pct != null && before.pct != null ? `${Math.round(now.pct - before.pct) > 0 ? '+' : ''}${Math.round(now.pct - before.pct)} punti` : '–'}</td></tr>`).join('')}</tbody>
      </table>
    </section>

    <section class="block">
      <h2>Andamento nel mese</h2>
      <p class="muted">Quota di risposte in cui ${esc(c.name)} viene nominato, media su 7 giorni.</p>
      <div class="r-chart">${staticChart(series, days)}</div>
    </section>

    <section class="block">
      <h2>Le domande dei clienti</h2>
      <p class="muted">Per ogni domanda monitorata, in quante risposte compare ${esc(c.name)}.</p>
      <table class="r-table">
        <thead><tr><th>Domanda</th><th class="num">Presenza</th><th class="num">Posizione media</th></tr></thead>
        <tbody>${prompts.map((p) => `<tr><td>${esc(p.prompt.text)}</td><td class="num"><b>${pct(p.pct)}</b></td><td class="num">${fmtPos(p.avgPos)}</td></tr>`).join('')}</tbody>
      </table>
    </section>

    <div class="two">
      <section class="block">
        <h2>Chi viene nominato</h2>
        <ul class="r-bars">${shares.map((s) => `<li class="${s.me ? 'me' : ''}"><span>${esc(s.name)}</span><span class="tr"><i style="width:${Math.max(1, s.v).toFixed(1)}%"></i></span><b>${pct(s.v)}</b></li>`).join('')}</ul>
      </section>
      <section class="block">
        <h2>Fonti più usate dalle AI</h2>
        <ul class="r-list">${sources.map(([d, k]) => `<li><span>${esc(d)}</span><b>${k}</b></li>`).join('') || '<li class="muted">Nessuna fonte registrata.</li>'}</ul>
      </section>
    </div>

    <section class="block">
      <h2>Cosa abbiamo fatto</h2>
      ${interventions.length ? `<ul class="r-done">${interventions.map((i) => `<li><time>${esc(longDate(i.done_on))}</time><span>${esc(i.description)}</span></li>`).join('')}</ul>` : '<p class="muted">Nessun intervento registrato nel mese.</p>'}
    </section>

    <section class="block">
      <h2>Prossimi passi</h2>
      <p class="muted no-print">Proposte ricavate dai dati: puoi modificarle prima di scaricare il PDF.</p>
      <ol class="r-next" contenteditable="true" spellcheck="true">${suggestions(c, prompts, shares, sources, host).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    </section>

    <footer class="r-foot">
      <p>Dati raccolti da TrAIce interrogando ${ENGINES.map((e) => e.label).join(', ')} con le domande tipiche dei clienti. Le risposte delle AI cambiano da un giorno all'altro: conta l'andamento nel tempo più del singolo valore.</p>
      <p>traice.it${isDemo ? ' (report di esempio con dati simulati)' : ''}</p>
    </footer>`;
}

$('#print').addEventListener('click', () => window.print());
render().catch((e) => { $('#report').innerHTML = `<p>Report non disponibile: ${esc(e.message)}</p>`; });
