/* TrAIce Gestionale: calcoli condivisi da gestionale e report mensile,
   così i numeri sono sempre gli stessi ovunque. */

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const pct = (v) => (v == null ? 'n.d.' : `${Math.round(v)}%`);
export const eur = (v) => (v ? new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v) : 'n.d.');
export const dayKey = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
export const shortDate = (k) => { const [, m, d] = k.split('-'); return `${d}/${m}`; };
export const longDate = (k) => new Date(`${k}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
export const monthLabel = (ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
export const fmtPos = (v) => (v ? v.toFixed(1).replace('.', ',') : 'n.d.');

/** Gli ultimi n giorni (chiavi AAAA-MM-GG, ora italiana), dal più vecchio a oggi. */
export function lastDays(n) {
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(now.getTime() - i * 86400000));
  return out;
}

/** Presenza: quota di risposte valide in cui il cliente è citato, e posizione media. */
export function presence(rows) {
  const ok = rows.filter((r) => !r.error);
  const m = ok.filter((r) => r.mentioned);
  const pos = m.filter((r) => r.position).map((r) => r.position);
  return { answers: ok.length, mentions: m.length, pct: ok.length ? (100 * m.length) / ok.length : null, avgPos: pos.length ? pos.reduce((a, b) => a + b, 0) / pos.length : null };
}

/** Righe comprese tra "fromDaysAgo" e "toDaysAgo" giorni fa (oggi incluso se toDaysAgo = 0). */
export function windowRows(rows, fromDaysAgo, toDaysAgo) {
  const days = lastDays(fromDaysAgo);
  const keep = new Set(days.slice(0, days.length - toDaysAgo));
  return rows.filter((r) => keep.has(dayKey(r.asked_at)));
}

/** Ultimi 7 giorni rispetto ai 7 precedenti. */
export function trend(rows) {
  const now = presence(windowRows(rows, 7, 0));
  const before = presence(windowRows(rows, 14, 7));
  return { ...now, delta: now.pct != null && before.pct != null ? now.pct - before.pct : null };
}

/** Righe di un mese ("AAAA-MM"). */
export function monthRows(rows, ym) {
  return rows.filter((r) => dayKey(r.asked_at).startsWith(ym));
}

/** Mese precedente di "AAAA-MM". */
export function prevMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** Presenza giornaliera in % come media mobile su 7 giorni, sui giorni indicati. */
export function rollingSeries(rows, days) {
  const first = new Date(`${days[0]}T12:00:00`).getTime();
  const all = [...Array.from({ length: 6 }, (_, i) => dayKey(first - (6 - i) * 86400000)), ...days];
  const byDay = new Map(all.map((d) => [d, { a: 0, m: 0 }]));
  for (const r of rows) {
    if (r.error) continue;
    const b = byDay.get(dayKey(r.asked_at));
    if (b) { b.a++; if (r.mentioned) b.m++; }
  }
  const vals = all.map((d) => byDay.get(d));
  const out = [];
  for (let i = 6; i < vals.length; i++) {
    const w = vals.slice(i - 6, i + 1);
    const a = w.reduce((s, x) => s + x.a, 0);
    const m = w.reduce((s, x) => s + x.m, 0);
    out.push({ day: all[i], value: a ? (100 * m) / a : null });
  }
  return out;
}

/** Stessa serie sugli ultimi n giorni. */
export function dailySeries(rows, n) {
  return rollingSeries(rows, lastDays(n));
}

/** Cliente e concorrenti: quota di risposte in cui ciascuno è nominato, dal più citato. */
export function nameShares(rows, clientName, competitors) {
  const ok = rows.filter((r) => !r.error);
  const n = ok.length || 1;
  const count = new Map(competitors.map((c) => [c.name, 0]));
  for (const r of ok) for (const cm of r.competitors_mentioned || []) if (count.has(cm.name)) count.set(cm.name, count.get(cm.name) + 1);
  return [{ name: clientName, v: (100 * ok.filter((r) => r.mentioned).length) / n, me: true }, ...[...count].map(([name, k]) => ({ name, v: (100 * k) / n }))].sort((a, b) => b.v - a.v);
}

/** Domini più citati come fonte dagli assistenti. */
export function topSources(rows, limit = 8) {
  const dom = new Map();
  for (const r of rows) {
    if (r.error) continue;
    for (const s of r.sources || []) {
      let d = null;
      try { d = new URL(s.url || s.uri || s).hostname.replace(/^www\./, ''); } catch (e) { d = s.title || null; }
      if (/vertexaisearch|googleusercontent/.test(d || '') && s.title) d = String(s.title).toLowerCase();
      if (d) dom.set(d, (dom.get(d) || 0) + 1);
    }
  }
  return [...dom].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

/** Presenza per domanda (tutti gli assistenti insieme). */
export function promptPresence(rows, prompts) {
  return prompts.map((p) => ({ prompt: p, ...presence(rows.filter((r) => r.prompt_id === p.id)) })).filter((x) => x.answers);
}
