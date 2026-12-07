/* TrAIce Gestionale: le visite al nostro sito traice.it (Luca, 7/12/2026).
   Le conta assets/js/visite.js sulle pagine del sito e delle analisi gratuite; tabella site_visits (migrazione 005).
   Niente cookie né dati personali: pagina, da dove arriva la visita, inizio visita, telefono. */
import { esc, dayKey, shortDate, longDate } from './calc.js';

const NOMI = {
  diretto: 'Diretto', google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', ecosia: 'Ecosia',
  linkedin: 'LinkedIn', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X', whatsapp: 'WhatsApp', email: 'Email',
  chatgpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude', copilot: 'Copilot', deepseek: 'DeepSeek', grok: 'Grok', mistral: 'Mistral',
  'altro sito': 'Altri siti',
};
const PAGINE = { '/': 'Home', '/privacy/': 'Privacy', '/privacy': 'Privacy' };
const nomePagina = (p, analisi) => {
  if (PAGINE[p]) return PAGINE[p];
  const a = p.match(/^\/analisi\/([^/]+)\.html$/);
  if (a) return `Analisi: ${analisi.get(`${a[1]}.html`) || a[1]}`;
  const s = p.match(/^\/geo-([a-z-]+)\/?$/);
  if (s) return `Settore: ${s[1].replace(/-/g, ' ')}`;
  return p;
};
const conta = (rows, key) => {
  const m = new Map();
  for (const r of rows) { const k = key(r); m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const barre = (list, nome, vuoto) => {
  const max = Math.max(1, ...list.map(([, k]) => k));
  return `<ul class="bars">${list.map(([k, n]) => `<li><span class="bars__name">${esc(nome(k))}</span><span class="bars__track"><span style="width:${((100 * n) / max).toFixed(1)}%"></span></span><span class="bars__val">${n}</span></li>`).join('') || `<li class="muted">${vuoto}</li>`}</ul>`;
};

/* colonne per giorno: le visite (inizio visita) in blu pieno, le pagine viste in azzurro dietro */
function colonne(el, giorni) {
  const draw = () => {
    const W = el.clientWidth; const H = el.clientHeight;
    if (W < 120 || H < 80) return;
    const m = { l: 36, r: 10, t: 12, b: 28 };
    const max = Math.max(4, ...giorni.map((g) => g.pagine));
    const passo = max <= 8 ? 2 : max <= 20 ? 5 : max <= 50 ? 10 : max <= 200 ? 50 : 100;
    const top = Math.ceil(max / passo) * passo;
    const y = (v) => m.t + (1 - v / top) * (H - m.t - m.b);
    const cw = (W - m.l - m.r) / giorni.length;
    const bw = Math.max(2, cw * 0.62);
    let svg = `<svg width="${W}" height="${H}" role="img" aria-label="Visite al sito per giorno">`;
    for (let g = 0; g <= top; g += passo) svg += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(g)}" y2="${y(g)}"/><text class="tick" x="${m.l - 8}" y="${y(g) + 4}" text-anchor="end">${g}</text>`;
    const ogni = W < 520 ? 10 : 5;
    giorni.forEach((g, i) => {
      const x = m.l + i * cw + (cw - bw) / 2;
      if (g.pagine) svg += `<rect class="col col--pag" x="${x.toFixed(1)}" y="${y(g.pagine).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(0) - y(g.pagine)).toFixed(1)}" rx="${Math.min(4, bw / 2)}"/>`;
      if (g.visite) svg += `<rect class="col col--vis" x="${x.toFixed(1)}" y="${y(g.visite).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(0) - y(g.visite)).toFixed(1)}" rx="${Math.min(4, bw / 2)}"/>`;
      if (i % ogni === 0 || i === giorni.length - 1) svg += `<text class="tick" x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${shortDate(g.day)}</text>`;
    });
    svg += `<rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/></svg>`;
    el.innerHTML = `${svg}<div class="tip" hidden></div>`;
    const hit = el.querySelector('.hit'); const tip = el.querySelector('.tip');
    hit.addEventListener('pointermove', (ev) => {
      const r = el.getBoundingClientRect();
      const i = Math.max(0, Math.min(giorni.length - 1, Math.floor((ev.clientX - r.left - m.l) / cw)));
      const g = giorni[i];
      tip.hidden = false;
      tip.innerHTML = `<strong>${longDate(g.day)}</strong><span><i style="background:#0046FD"></i>Visite<b>${g.visite}</b></span><span><i style="background:#C9D7FF"></i>Pagine viste<b>${g.pagine}</b></span>`;
      tip.style.left = `${Math.min(W - tip.offsetWidth - 8, Math.max(8, m.l + i * cw + cw + 8))}px`;
    });
    hit.addEventListener('pointerleave', () => { tip.hidden = true; });
  };
  new ResizeObserver(draw).observe(el);
}

export async function renderSito(main, store) {
  main.innerHTML = '<p class="muted">Caricamento delle visite...</p>';
  const da = new Date(Date.now() - 30 * 86400000);
  let rows; let analisi = new Map();
  try {
    [rows, analisi] = await Promise.all([
      store.siteVisits(da.toISOString()),
      fetch('../analisi/index.json').then((r) => (r.ok ? r.json() : [])).then((l) => new Map(l.map((a) => [a.file, a.nome]))).catch(() => new Map()),
    ]);
  } catch (err) {
    main.innerHTML = `<section class="panel"><h2>Visite non disponibili</h2><p class="muted">${esc(err.message)}. Se la tabella site_visits non esiste ancora, va eseguita una volta la migrazione supabase/migrations/005_visite_sito.sql nell'editor SQL di Supabase.</p></section>`;
    return;
  }
  const visite = rows.filter((r) => r.new_visit);
  const oggi = dayKey(new Date());
  const giorni = [];
  for (let i = 29; i >= 0; i--) {
    const day = dayKey(new Date(Date.now() - i * 86400000));
    giorni.push({ day, visite: 0, pagine: 0 });
  }
  const idx = new Map(giorni.map((g, i) => [g.day, i]));
  for (const r of rows) { const i = idx.get(dayKey(r.visited_at)); if (i != null) { giorni[i].pagine++; if (r.new_visit) giorni[i].visite++; } }
  const sette = giorni.slice(-7).reduce((s, g) => s + g.visite, 0);
  const prima = giorni.slice(-14, -7).reduce((s, g) => s + g.visite, 0);
  const telefono = visite.length ? Math.round((100 * visite.filter((r) => r.mobile).length) / visite.length) : null;
  const fonti = conta(visite, (r) => r.source);
  const pagine = conta(rows.filter((r) => !r.path.startsWith('/analisi/')), (r) => r.path.replace(/\/$/, '') || '/');
  const aperte = new Map();
  for (const r of rows.filter((x) => x.path.startsWith('/analisi/'))) {
    const a = aperte.get(r.path) || { path: r.path, volte: 0, ultima: r.visited_at, fonte: r.source };
    a.volte++; if (r.visited_at > a.ultima) { a.ultima = r.visited_at; a.fonte = r.source; }
    aperte.set(r.path, a);
  }
  const listaAperte = [...aperte.values()].sort((a, b) => b.ultima.localeCompare(a.ultima));
  const siti = conta(rows.filter((r) => r.ref_host && r.new_visit), (r) => r.ref_host).slice(0, 8);
  const diff = sette - prima;

  main.innerHTML = `
    <header class="page-head">
      <div><h1>Il nostro sito</h1><p class="muted">Chi entra su traice.it e nelle analisi gratuite, ultimi 30 giorni. Oggi è il ${esc(longDate(oggi))}.</p></div>
    </header>
    <section class="kpis">
      <div class="kpi kpi--main"><p>Visite, ultimi 7 giorni</p><strong>${sette}</strong>${rows.length ? `<span class="delta ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : ''}${diff} rispetto ai 7 prima</span>` : ''}</div>
      <div class="kpi"><p>Visite, 30 giorni</p><strong>${visite.length}</strong></div>
      <div class="kpi"><p>Pagine viste, 30 giorni</p><strong>${rows.length}</strong></div>
      <div class="kpi"><p>Da telefono</p><strong>${telefono == null ? 'n.d.' : `${telefono}%`}</strong></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Giorno per giorno</h2><aside class="misura"><b>Come lo misuriamo</b>Una visita è una persona che entra nel sito, anche se guarda più pagine. Senza cookie e senza dati personali. Noi due non contiamo: basta aprire una volta traice.it/?io dal proprio browser.</aside></div>
      <div class="chart chart--col" id="sito-chart"></div>
    </section>
    <div class="grid2">
      <section class="panel">
        <div class="panel-head"><h2>Da dove arrivano</h2><aside class="misura"><b>Come lo misuriamo</b>Dal sito da cui arriva la persona, o dal link che ha usato (per esempio il nostro link nelle email).</aside></div>
        ${barre(fonti, (k) => NOMI[k] || k, 'Ancora nessuna visita.')}
        ${siti.length ? `<p class="muted small" style="margin-top:14px">Siti precisi: ${siti.map(([k, n]) => `${esc(k)} (${n})`).join(', ')}</p>` : ''}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Pagine più viste</h2><aside class="misura"><b>Come lo misuriamo</b>Ogni volta che una pagina del sito si apre.</aside></div>
        ${barre(pagine.slice(0, 10), (k) => nomePagina(k === '/' ? '/' : `${k}/`, analisi), 'Ancora nessuna pagina vista.')}
      </section>
    </div>
    <section class="panel">
      <div class="panel-head"><h2>Analisi gratuite aperte</h2><aside class="misura"><b>Come lo misuriamo</b>Quando qualcuno apre la pagina della sua analisi: è il momento giusto per richiamarlo.</aside></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Analisi</th><th class="num">Aperta</th><th>Ultima volta</th><th>Da</th></tr></thead>
        <tbody>${listaAperte.map((a) => `<tr><td><a href="..${esc(a.path)}" target="_blank" rel="noopener">${esc(nomePagina(a.path, analisi).replace(/^Analisi: /, ''))}</a></td><td class="num">${a.volte} ${a.volte === 1 ? 'volta' : 'volte'}</td><td>${esc(longDate(dayKey(a.ultima)))}, ${new Date(a.ultima).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })}</td><td>${esc(NOMI[a.fonte] || a.fonte)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nessuna analisi aperta negli ultimi 30 giorni.</td></tr>'}</tbody>
      </table></div>
    </section>`;
  colonne(main.querySelector('#sito-chart'), giorni);
}
