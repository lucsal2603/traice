/* TrAIce Gestionale: la linea blu con i riccioli, come sul sito e nei report (Luca, 4/12/2026).
   Un solo disegno dietro alla pagina: passa negli spazi fra un riquadro e l'altro, gira fuori dallo schermo
   per riprendere più in basso (dietro i riquadri, mai sopra un testo), poi la fascia blu con
   «FATTI TROVARE / FATTI SCEGLIERE / FATTI CITARE» e il ricciolo sotto il logo nella pagina nera di chiusura.
   Sempre curve, mai angoli: ogni tratto riparte nella direzione in cui finiva il precedente. */

const NS = 'http://www.w3.org/2000/svg';
const FASCIA = 'FATTI TROVARE  /  FATTI SCEGLIERE  /  FATTI CITARE  /  ';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/* La penna del sito (assets/js/main.js) con la regola dei report: la prima maniglia di ogni curva
   è allineata all'ultima maniglia della curva prima, così non nasce mai un angolo. */
class Pen {
  constructor(x, y) { this.x = x; this.y = y; this.d = `M${x.toFixed(1)},${y.toFixed(1)}`; }
  curve(x1, y1, x2, y2, x, y) {
    if (this.c2) {
      const dx = this.x - this.c2[0]; const dy = this.y - this.c2[1]; const l = Math.hypot(dx, dy);
      const h = Math.max(Math.hypot(x1 - this.x, y1 - this.y), 1);
      if (l > 0.01) { x1 = this.x + (dx / l) * h; y1 = this.y + (dy / l) * h; }
    }
    this.d += ` C${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
    this.c2 = [x2, y2]; this.x = x; this.y = y;
    return this;
  }
  /* ricciolo corsivo: avanza nella direzione deg, sale di lato, torna indietro incrociandosi e riparte */
  curl(deg, len, tall, side = 1) {
    const a = (deg * Math.PI) / 180; const t = [Math.cos(a), Math.sin(a)]; const n = [-Math.sin(a) * side, Math.cos(a) * side]; const o = [this.x, this.y];
    const P = (u, v) => [o[0] + u * len * t[0] + v * tall * n[0], o[1] + u * len * t[1] + v * tall * n[1]];
    for (const [u1, v1, u2, v2, u3, v3] of [[0.55, 0, 0.82, -0.22, 0.74, -0.66], [0.68, -1.08, 0.26, -1.04, 0.3, -0.6], [0.34, -0.16, 0.72, 0.04, 1.25, 0]]) {
      const c1 = P(u1, v1); const c2 = P(u2, v2); const e = P(u3, v3);
      this.curve(c1[0], c1[1], c2[0], c2[1], e[0], e[1]);
    }
    return this;
  }
}

/* i blocchi della pagina fra cui può passare la linea */
const CARD = '.kpis, .panel, .grid2, .geo-cols';
const cards = (main) => [...main.children].filter((el) => el.matches(CARD));

/* dove passa la linea: dopo il primo riquadro e poi ogni due o tre (le pagine lunghe ne hanno di più) */
function markGaps(main) {
  const list = cards(main);
  const step = list.length >= 7 ? 3 : 2;
  list.forEach((el, i) => el.classList.toggle('ribbon-gap', i % step === 0 && i < list.length - 1));
}

const make = (tag, attrs, parent) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (parent) parent.appendChild(el);
  return el;
};

function draw(svg, main, animate) {
  svg.style.height = '0px';
  const W = document.documentElement.clientWidth;
  const H = document.documentElement.scrollHeight;
  svg.style.height = `${H}px`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();
  const y0 = window.scrollY;
  const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top + y0, bottom: r.bottom + y0, left: r.left, right: r.right }; };
  const out = 70; // quanto esce dallo schermo per girare
  const curlLen = Math.min(230, Math.max(120, W * 0.16));

  // 1. il filo fra i riquadri: entra da sinistra, ricciolo, esce a destra; rientra più in basso nell'altro verso
  const gaps = [...main.querySelectorAll(':scope > .ribbon-gap')].map((el) => {
    const a = box(el); const next = el.nextElementSibling; if (!next) return null;
    const b = box(next); const h = b.top - a.bottom;
    return h > 60 ? { y: a.bottom + h * 0.7, h } : null;
  }).filter(Boolean);
  const chiusura = document.querySelector('.chiusura');
  const filoChiusura = chiusura && chiusura.querySelector('.chiusura__filo');
  if (filoChiusura) { const f = box(filoChiusura); gaps.push({ y: f.top + (f.bottom - f.top) * 0.72, h: f.bottom - f.top, fine: true }); }

  let pen = null;
  gaps.forEach((g, i) => {
    const dir = i % 2 === 0 ? 1 : -1; // 1 = da sinistra a destra
    const X = (f) => (dir === 1 ? W * f : W * (1 - f));
    const start = dir === 1 ? -out : W + out;
    const end = dir === 1 ? W + out : -out;
    const tall = Math.min(g.h * 0.58, 120);
    if (!pen) pen = new Pen(start, g.y + 14);
    else {
      // gira fuori dallo schermo e rientra all'altezza del nuovo spazio
      const sx = start + dir * -1 * 260;
      pen.curve(sx, pen.y, sx, g.y, start, g.y);
    }
    const cx = X(g.fine ? 0.5 : i % 2 ? 0.58 : 0.34);
    pen.curve(X(0.1), g.y + 10, cx - dir * curlLen * 0.6, g.y - 6, cx - dir * curlLen * 0.2, g.y)
      .curl(dir === 1 ? -3 : 183, curlLen, tall, dir)
      .curve(cx + dir * curlLen * 1.6, g.y + 4, X(0.9), g.y + 12, end, g.y + 4);
  });
  const paths = [];
  if (pen) paths.push(make('path', { d: pen.d, class: 'filo' }, svg));

  // 2. la fascia blu con la scritta, in cima alla pagina nera di chiusura
  if (chiusura) {
    const c = box(chiusura);
    const p = new Pen(-120, c.top + 70);
    p.curve(W * 0.22, c.top + 112, W * 0.5, c.top + 92, W * 0.72, c.top + 20)
      .curve(W * 0.86, c.top - 22, W * 0.95, c.top - 34, W + 120, c.top - 36);
    make('path', { id: 'fascia-gestionale', d: p.d, class: 'fascia' }, svg);
    // quanto è lunga una volta la scritta: la fascia scorre di esattamente quel tanto, così il giro non si vede
    const prova = make('text', { class: 'fascia-testo' }, svg);
    prova.textContent = FASCIA;
    const giro = prova.getComputedTextLength() || 900;
    prova.remove();
    const lungo = svg.lastElementChild.getTotalLength();
    const text = make('text', { class: 'fascia-testo', dy: '0.35em' }, svg);
    const tp = make('textPath', { href: '#fascia-gestionale' }, text);
    tp.textContent = FASCIA.repeat(Math.ceil(lungo / giro) + 2);
    if (!reduced.matches) make('animate', { attributeName: 'startOffset', from: '0', to: `${-giro.toFixed(1)}`, dur: `${Math.round(giro / 40)}s`, repeatCount: 'indefinite' }, tp);
  }

  // la linea si disegna quando si apre una pagina
  if (animate && !reduced.matches) {
    for (const p of paths) {
      const L = p.getTotalLength();
      p.style.strokeDasharray = `${L} ${L + 10}`;
      p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: Math.min(3200, 1400 + L / 6), easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'both' });
    }
  }
}

export function startRibbon() {
  const main = document.getElementById('main');
  if (!main) return;
  const svg = make('svg', { class: 'ribbon-page', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
  document.body.prepend(svg);
  let frame = 0; let lastPage = null;
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const page = location.hash.replace(/\/geo$/, '') || '#/';
      draw(svg, main, page !== lastPage && main.querySelector(CARD) !== null);
      if (main.querySelector(CARD)) lastPage = page;
    });
  };
  // gli spazi più larghi si decidono subito, prima che la pagina si veda, così niente salta
  new MutationObserver(() => { markGaps(main); schedule(); }).observe(main, { childList: true, subtree: true });
  let lastW = 0; let lastH = 0;
  new ResizeObserver(() => {
    const w = document.documentElement.clientWidth; const h = main.offsetHeight;
    if (w !== lastW || Math.abs(h - lastH) > 2) { lastW = w; lastH = h; schedule(); }
  }).observe(main);
  window.addEventListener('resize', schedule);
  document.fonts?.ready.then(schedule);
  markGaps(main); schedule();
}
