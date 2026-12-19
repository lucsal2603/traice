/* TrAIce — motion v2
   GSAP + ScrollTrigger + SplitText + Lenis.
   La striscia blu è generata a runtime (Catmull-Rom) sulle posizioni reali degli
   elementi, così segue il layout a ogni larghezza. */
(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (typeof window.gsap === 'undefined') return;

  gsap.registerPlugin(ScrollTrigger, SplitText);
  gsap.defaults({ ease: 'expo.out', duration: 1 });

  const fmt = (v, dec = 0) => Number(v).toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const navH = () => parseFloat(getComputedStyle(root).getPropertyValue('--nav-h')) || 76;

  /* ---------------- Smooth scroll ---------------- */
  let lenis = null;
  if (!reduced && typeof window.Lenis !== 'undefined') {
    lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id === '#') return;
      const target = id === '#top' ? document.body : $(id);
      if (!target) return;
      e.preventDefault();
      closeMenu();
      const offset = id === '#top' || id === '#contatti' ? 0 : -navH() + 1;
      const jump = () => {
        if (lenis) lenis.scrollTo(id === '#top' ? 0 : target, { offset, immediate: true, force: true });
        else window.scrollTo({ top: id === '#top' ? 0 : target.getBoundingClientRect().top + window.scrollY + offset, behavior: 'auto' });
      };
      if (reduced || a.classList.contains('skip')) { jump(); if (a.classList.contains('skip')) target.focus({ preventScroll: true }); return; }
      threadJump(jump, target.closest('.footer') ? 'var(--cream)' : null);
    });
  });

  /* Passaggio tra le sezioni: un filo attraversa lo schermo da un bordo all'altro facendo un nodo; il filo si
     ingrossa fino a coprire lo schermo, sotto si salta alla sezione, poi torna sottile e ripercorre la strada al contrario. */
  let jumping = false;
  function threadJump(jump, color) {
    if (jumping) return;
    jumping = true;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const rnd = (a, b) => a + Math.random() * (b - a);
    // stesso disegno delle linee della home: un arco lungo con un solo ricciolo ovale, da bordo a bordo
    const dir = Math.random() < 0.5 ? -1 : 1; // -1: da destra a sinistra, 1: da sinistra a destra
    const k = Math.min(W / 1440, H / 900);
    const cl = W < 700 ? W * 0.24 : 240 * k; // larghezza del ricciolo
    const tall = W < 700 ? 64 : 180 * k; // altezza del ricciolo
    const cx = W * rnd(0.4, 0.6);
    const cy = H * rnd(0.45, 0.62);
    // i capi del filo uno in alto e uno in basso, così il filo fa un arco ampio come quelli della home
    const up = Math.random() < 0.5;
    const y0 = H * (up ? rnd(0.08, 0.28) : rnd(0.74, 0.94));
    const y1 = H * (up ? rnd(0.74, 0.94) : rnd(0.08, 0.28));
    const pen = new Pen(dir > 0 ? -60 : W + 60, y0);
    const x0 = cx - dir * cl * 0.62; // dove parte il ricciolo
    const xEnd = dir > 0 ? W + 60 : -60;
    pen.curve(dir > 0 ? W * 0.12 : W * 0.88, y0, x0 - dir * cl * 0.9, cy, x0, cy)
      .curl(dir > 0 ? -6 : 186, cl, tall, dir > 0 ? 1 : -1)
      .curve(pen.x + dir * cl * 0.9, pen.y, xEnd - dir * W * 0.12, y1, xEnd, y1);
    const d = pen.d;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'jump');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<path d="${d}"/>`;
    document.body.appendChild(svg);
    const path = svg.firstChild;
    if (color) path.style.stroke = color; // sul blu del fondo pagina il filo è chiaro
    const len = path.getTotalLength();
    const sw = parseFloat(getComputedStyle(path).strokeWidth) || 20;
    const cover = Math.hypot(W, H) * 2.2; // abbastanza spesso da coprire tutto lo schermo
    gsap.set(path, { strokeDasharray: `${len} ${len}`, strokeDashoffset: len });
    gsap.timeline({ onComplete: () => { svg.remove(); jumping = false; } })
      .to(path, { strokeDashoffset: 0, duration: 1.05, ease: 'power2.inOut' })
      .to(path, { strokeWidth: cover, duration: 0.7, ease: 'power3.in' })
      .add(jump)
      .to(path, { strokeWidth: sw, duration: 0.7, ease: 'power3.out' }, '+=0.1')
      .to(path, { strokeDashoffset: len, duration: 1, ease: 'power2.inOut' }, '-=0.08');
  }

  /* ---------------- Navigazione ---------------- */
  const nav = $('[data-nav]');
  const blueZones = $$('.footer');
  let lastY = 0;
  let ticking = false;
  const updateNav = () => {
    const y = window.scrollY;
    nav.classList.toggle('is-solid', y > 20);
    if (!nav.classList.contains('menu-open')) {
      if (y > 400 && y > lastY + 2) nav.classList.add('is-hidden');
      if (y < lastY - 2 || y < 400) nav.classList.remove('is-hidden');
    }
    lastY = y;
    const probe = navH() / 2;
    nav.classList.toggle('is-blue', blueZones.some((el) => { const r = el.getBoundingClientRect(); return r.top <= probe && r.bottom >= probe; }));
    ticking = false;
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(updateNav); } }, { passive: true });

  const toggle = $('.nav__toggle');
  const menu = $('#menu');
  function openMenu() {
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Chiudi il menu');
    nav.classList.add('menu-open');
    nav.classList.remove('is-hidden');
    lenis && lenis.stop();
    if (reduced) return;
    gsap.fromTo(menu, { clipPath: 'circle(0% at 100% 0%)' }, { clipPath: 'circle(150% at 100% 0%)', duration: 0.9, ease: 'expo.inOut' });
    gsap.fromTo($$('a', menu), { yPercent: 80, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, stagger: 0.06, delay: 0.3, duration: 0.9 });
  }
  function closeMenu() {
    if (!menu || menu.hidden) return;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Apri il menu');
    nav.classList.remove('menu-open');
    lenis && lenis.start();
    if (reduced) { menu.hidden = true; return; }
    gsap.to(menu, { clipPath: 'circle(0% at 100% 0%)', duration: 0.6, ease: 'expo.inOut', onComplete: () => { menu.hidden = true; } });
  }
  toggle.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  /* ---------------- Bottoni elastici ---------------- */
  if (!reduced) {
    $$('[data-elastic]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => gsap.to(btn, { '--wdth': 120, duration: 0.9, ease: 'elastic.out(1, 0.32)', overwrite: 'auto' }));
      btn.addEventListener('mouseleave', () => gsap.to(btn, { '--wdth': 100, duration: 0.8, ease: 'elastic.out(1, 0.4)', overwrite: 'auto' }));
    });
  }

  /* ---------------- Striscia: geometria ---------------- */
  // Penna che disegna con poche Bézier cubiche dalle maniglie ampie, come una linea
  // tracciata a mano: curve lunghe e riccioli ovali "corsivi", mai cerchi.
  class Pen {
    constructor(x, y) { this.x = x; this.y = y; this.t = null; this.d = `M${x.toFixed(1)},${y.toFixed(1)}`; }
    move(x, y) { this.x = x; this.y = y; this.t = null; this.d += ` M${x.toFixed(1)},${y.toFixed(1)}`; return this; }
    curve(x1, y1, x2, y2, x, y) {
      if (this.bounds) { const [lo, hi] = this.bounds; const c = (v) => Math.min(hi, Math.max(lo, v)); x1 = c(x1); x2 = c(x2); x = c(x); }
      // Mai angoli (regola di Luca del 4/12/2026): la prima maniglia di ogni tratto si gira
      // nella direzione in cui finiva il tratto prima, tenendo la sua lunghezza.
      if (this.t) {
        const l = Math.hypot(x1 - this.x, y1 - this.y) || Math.hypot(x - this.x, y - this.y) * 0.33;
        x1 = this.x + this.t[0] * l; y1 = this.y + this.t[1] * l;
      }
      this.d += ` C${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
      let tx = x - x2; let ty = y - y2;
      if (Math.hypot(tx, ty) < 0.01) { tx = x - x1; ty = y - y1; }
      const tl = Math.hypot(tx, ty);
      this.t = tl > 0.01 ? [tx / tl, ty / tl] : this.t;
      this.x = x; this.y = y;
      return this;
    }
    // Ricciolo corsivo: avanza nella direzione `deg`, sale di lato (side = 1 o -1),
    // torna indietro incrociandosi e riparte nella stessa direzione.
    // len = ingombro lungo la direzione, tall = altezza dell'ovale.
    curl(deg, len, tall, side = 1) {
      const a = deg * Math.PI / 180;
      const t = [Math.cos(a), Math.sin(a)];
      const n = [-Math.sin(a) * side, Math.cos(a) * side];
      const o = [this.x, this.y];
      const P = (u, v) => [o[0] + u * len * t[0] + v * tall * n[0], o[1] + u * len * t[1] + v * tall * n[1]];
      const seg = [
        [0.55, 0, 0.82, -0.22, 0.74, -0.66],
        [0.68, -1.08, 0.26, -1.04, 0.3, -0.6],
        [0.34, -0.16, 0.72, 0.04, 1.25, 0],
      ];
      seg.forEach(([u1, v1, u2, v2, u3, v3]) => {
        const c1 = P(u1, v1); const c2 = P(u2, v2); const e = P(u3, v3);
        this.curve(c1[0], c1[1], c2[0], c2[1], e[0], e[1]);
      });
      return this;
    }
  }

  const ribbons = {};
  function setRibbon(name, svg, d) {
    const path = $('.ribbon__main', svg) || $('path', svg);
    const box = svg.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${Math.max(1, box.width)} ${Math.max(1, box.height)}`);
    $$('path', svg).forEach((pa) => pa.setAttribute('d', d));
    const L = path.getTotalLength();
    const rb = ribbons[name] || (ribbons[name] = { p: reduced ? 1 : 0 });
    rb.path = path; rb.L = L;
    path.style.strokeDasharray = `${L} ${L + 10}`;
    drawRibbon(name);
  }
  function drawRibbon(name) {
    const rb = ribbons[name];
    if (rb && rb.path) rb.path.style.strokeDashoffset = rb.L * (1 - rb.p);
  }

  // Hero: due grandi archi ai lati, ognuno con un ricciolo ovale, che escono dallo schermo
  function buildHeroRibbon() {
    const svg = $('[data-ribbon="hero"]');
    const { width: w, height: h } = svg.getBoundingClientRect();
    if (w < 700) {
      // telefono: un solo tratto con un ricciolo, nello spazio tra i bottoni e i loghi
      const logos = $('.logos');
      const acts = $('.hero__actions');
      const base = logos ? logos.offsetTop + 34
        : Math.min(h - 40, acts.getBoundingClientRect().bottom - svg.getBoundingClientRect().top + 50);
      const p = new Pen(-40, base + 18);
      p.curve(w * 0.12, base + 22, w * 0.2, base, w * 0.34, base)
        .curl(-6, w * 0.2, 52, 1)
        .curve(w * 0.72, base + 4, w * 0.86, base + 26, w + 40, base + 10);
      setRibbon('hero', svg, p.d);
      return;
    }
    const s = Math.min(w / 1440, h / 900);
    const left = new Pen(-60, h * 1.02);
    left.curve(w * 0.08, h * 0.92, w * 0.1, h * 0.78, w * 0.07, h * 0.66)
      .curl(-100, 230 * s, 170 * s, -1)
      .curve(w * 0.04, h * 0.3, w * 0.02, h * 0.2, -60, h * 0.1);
    const right = new Pen(w + 60, -20);
    right.curve(w * 0.93, h * 0.06, w * 0.9, h * 0.18, w * 0.935, h * 0.3)
      .curl(78, 240 * s, 180 * s, -1)
      .curve(w * 0.97, h * 0.78, w * 0.99, h * 0.84, w + 60, h * 0.92);
    setRibbon('hero', svg, `${left.d} ${right.d}`);
  }

  // Servizi: un unico filo che entra dall'alto in ogni icona e ne esce dal basso.
  // Tra una voce e l'altra cambia strada (S morbida, giro largo, ricciolo appeso)
  // e resta sempre dentro lo schermo. Davanti è accennato in tenue, si accende scorrendo.
  function buildSnakeRibbon() {
    const wrap = $('[data-snake]');
    if (!wrap) return;
    const svg = $('[data-ribbon="snake"]', wrap);
    const W = wrap.clientWidth;
    const narrow = W < 700;
    const sw = parseFloat(getComputedStyle($('.ribbon__main', svg)).strokeWidth) || 20;
    const pad = sw / 2 + 4;
    const clampX = (v) => Math.min(W - pad, Math.max(pad, v));
    const nodes = $$('[data-svc]', wrap).map((el) => {
      const ic = $('.svc__icon', el);
      const t = $('.svc__title', el);
      return { x: el.offsetLeft + ic.offsetLeft + ic.offsetWidth / 2, y: el.offsetTop + ic.offsetTop + ic.offsetHeight / 2, h: ic.offsetHeight, top: el.offsetTop + t.offsetTop, bottom: el.offsetTop + el.offsetHeight, left: el.offsetLeft + t.offsetLeft, right: el.offsetLeft + t.offsetLeft + t.offsetWidth, tBottom: el.offsetTop + t.offsetTop + t.offsetHeight };
    });
    const first = nodes[0];
    const sy = first.top - (narrow ? 80 : 170);
    const pen = new Pen(W - pad, sy);
    pen.bounds = [pad, W - pad];
    // ingresso: dal bordo destro scivola verso sinistra e scende nell'icona
    pen.curve(W - pad - Math.abs(W - first.x) * 0.55, sy, first.x, first.y - (first.y - sy) * 0.75, first.x, first.y);

    const kinds = ['loop', 's', 'wide', 'loop', 's'];
    for (let k = 0; k < nodes.length - 1; k++) {
      const a = nodes[k];
      const b = nodes[k + 1];
      const dy = b.y - a.y;
      const dx = b.x - a.x;
      const sg = Math.sign(dx) || 1;
      const gapMid = (a.bottom + b.top) / 2;
      const kind = kinds[k % kinds.length];
      // Telefono: le voci sono quasi in colonna, ma la linea fa gli stessi giri del computer
      // (ricciolo, S, passaggio largo, ricciolo, S), sempre con curve morbide e mai a gomito.
      const toward = (a.x + b.x) / 2 < W / 2 ? 1 : -1; // verso il lato con più spazio
      const gy = (a.bottom + b.top) / 2;
      if (narrow && kind === 's') {
        // onda: si allarga di lato e torna nell'icona successiva
        const mx = clampX((a.x + b.x) / 2 + toward * Math.min(W * 0.3, 120));
        pen.curve(a.x, a.y + (gy - a.y) * 0.7, mx, gy - (gy - a.y) * 0.45, mx, gy)
          .curve(mx, gy + (b.y - gy) * 0.45, b.x, b.y - (b.y - gy) * 0.7, b.x, b.y);
      } else if (narrow && kind === 'wide') {
        // S coricata: a metà strada passa in orizzontale, come sul computer
        const mx = clampX((a.x + b.x) / 2);
        const h = W * 0.22;
        pen.curve(a.x, a.y + (gy - a.y) * 0.6, mx - toward * h, gy, mx, gy)
          .curve(mx + toward * h, gy, b.x, b.y - (b.y - gy) * 0.6, b.x, b.y);
      } else if (kind === 's') {
        pen.curve(a.x, a.y + dy * 0.6, b.x, b.y - dy * 0.6, b.x, b.y);
      } else if (kind === 'wide') {
        // scende, corre in orizzontale a metà strada, poi si tuffa nell'icona
        const mx = clampX((a.x + b.x) / 2);
        pen.curve(a.x, a.y + dy * 0.4, mx - sg * Math.abs(dx) * 0.32, gapMid, mx, gapMid)
          .curve(mx + sg * Math.abs(dx) * 0.32, gapMid, b.x, b.y - dy * 0.4, b.x, b.y);
      } else if (kind === 'swoop') {
        // supera la voce successiva, gira largo e torna indietro verso l'icona
        const ox = clampX(b.x + sg * W * 0.2);
        const oy = gapMid + dy * 0.08;
        pen.curve(a.x, a.y + dy * 0.45, ox - sg * W * 0.12, oy - dy * 0.05, ox, oy)
          .curve(ox + sg * W * 0.08, oy + dy * 0.12, b.x + sg * W * 0.06, b.y - dy * 0.45, b.x, b.y);
      } else {
        // ricciolo dentro una lunga diagonale: la linea scende verso la voce
        // successiva, a metà strada si arrotola su se stessa e prosegue
        const gap = b.top - a.bottom;
        if (gap < 150) {
          pen.curve(a.x, a.y + dy * 0.6, b.x, b.y - dy * 0.6, b.x, b.y);
        } else {
          const vdx = narrow && Math.abs(dx) < W * 0.35 ? toward * W * 0.5 : dx;
          const th = Math.atan2(dy * 0.35, vdx || 1);
          const dir = [Math.cos(th), Math.sin(th)];
          const len = narrow ? Math.min(W * 0.24, 96) : Math.min(W * 0.12, 175);
          const tall = Math.min(gap * 0.42, narrow ? 96 : 150);
          const side = dir[0] >= 0 ? 1 : -1; // l'ovale sale sopra la linea
          // sul telefono il ricciolo sta un po' più in alto e finisce sopra l'icona successiva,
          // così la linea ci scende dentro senza tornare indietro di colpo
          const my = a.bottom + gap * (narrow ? 0.5 : 0.62);
          const mx = narrow
            ? Math.min(W - pad - len * 1.3, Math.max(pad + len * 0.5, b.x - dir[0] * len * 1.1))
            : Math.min(W - pad - len * 1.3, Math.max(pad + len * 1.3, (a.x + b.x) / 2 - dir[0] * len * 0.62));
          pen.curve(a.x, a.y + (my - a.y) * 0.75, mx - dir[0] * len * 0.9, my - dir[1] * len * 0.9, mx, my)
            .curl(th * 180 / Math.PI, len, tall, side);
          const out = narrow ? 0.45 : 0.8;
          pen.curve(pen.x + dir[0] * len * out, pen.y + dir[1] * len * out, b.x, b.y - (b.y - pen.y) * 0.8, b.x, b.y);
        }
      }
    }
    // uscita: scende dall'ultima icona e si chiude verso sinistra, dentro lo schermo
    const last = nodes[nodes.length - 1];
    const endY = last.bottom + (narrow ? 70 : 150);
    pen.curve(last.x, last.y + (endY - last.y) * 0.7, last.x - Math.abs(last.x - pad) * 0.35, endY, pad, endY);
    setRibbon('snake', svg, pen.d);
  }

  // Numeri: un'onda lunga che attraversa la sezione con un ricciolo al centro
  function buildSwoosh() {
    const svg = $('[data-ribbon="swoosh"]');
    if (!svg) return;
    const { width: w, height: h } = svg.getBoundingClientRect();
    const base = Math.min(h * 0.24, 170);
    const tall = Math.min(base * 0.85, 140);
    const p = new Pen(-60, base * 0.55);
    p.curve(w * 0.14, base * 0.2, w * 0.3, base * 1.15, w * 0.44, base)
      .curl(-4, Math.min(w * 0.13, 190), tall, 1)
      .curve(w * 0.72, base * 0.85, w * 0.84, base * 0.15, w + 60, base * 0.45);
    setRibbon('swoosh', svg, p.d);
  }

  // Footer: una riga scritta a mano, con riccioli di misure diverse
  function buildFooterLoops() {
    const svg = $('[data-ribbon="footer"]');
    if (!svg) return;
    const { width: w, height: h } = svg.getBoundingClientRect();
    const u = Math.min(w / 1440, 1.2);
    const y = h * 0.52;
    const p = new Pen(-60, y + 60 * u);
    p.curve(w * 0.06, y + 80 * u, w * 0.1, y, w * 0.16, y - 20 * u)
      .curl(-12, 300 * u, 330 * u, 1)
      .curve(w * 0.48, y - 120 * u, w * 0.5, y + 40 * u, w * 0.58, y + 10 * u)
      .curl(8, 240 * u, 260 * u, -1)
      .curve(w * 0.84, y - 40 * u, w * 0.9, y - 160 * u, w + 60, y - 120 * u);
    setRibbon('footer', svg, p.d);
  }

  // Pagine dei settori: la linea arriva da sinistra, fa un ricciolo nello spazio accanto alla chat,
  // passa dietro il riquadro, ne fa un altro dall'altra parte ed esce. Sul telefono il ricciolo sta sopra.
  function buildChatRibbon() {
    const svg = $('[data-ribbon="chat"]');
    if (!svg) return;
    const card = $('[data-chat]');
    const sb = svg.getBoundingClientRect();
    const cb = card.getBoundingClientRect();
    const w = sb.width;
    const L = cb.left - sb.left; const R = cb.right - sb.left;
    const T = cb.top - sb.top; const B = cb.bottom - sb.top; const H = B - T;
    if (w < 860 || L < 150) {
      const y = T - 62;
      const len = Math.min(w * 0.24, 110);
      const p = new Pen(-40, y + 26);
      p.curve(w * 0.1, y + 26, w * 0.18, y + 4, w * 0.3, y)
        .curl(-6, len, 50, 1)
        .curve(w * 0.72, y - 6, w * 0.86, T + 30, w + 40, T + H * 0.3);
      setRibbon('chat', svg, p.d);
      return;
    }
    const lenL = Math.min(L * 0.42, 190);
    const lenR = Math.min((w - R) * 0.42, 190);
    const tall = Math.min(H * 0.34, 170);
    const y0 = T + H * 0.62;
    const p = new Pen(-60, y0 + H * 0.2);
    p.curve(L * 0.1, y0 + H * 0.2, L * 0.16, y0, L * 0.3, y0)
      .curl(-14, lenL, tall, 1)
      .curve(R - H * 0.1, T + H * 0.45, R + (w - R) * 0.05, T + H * 0.34, R + (w - R) * 0.3, T + H * 0.3)
      .curl(-8, lenR, tall * 0.9, 1)
      .curve(w - (w - R) * 0.06, T + H * 0.12, w - 10, T + H * 0.02, w + 60, T - H * 0.06);
    setRibbon('chat', svg, p.d);
  }

  function buildAllRibbons() {
    buildHeroRibbon();
    buildSnakeRibbon();
    buildSwoosh();
    buildChatRibbon();
    buildFooterLoops();
  }

  /* ---------------- Rotatore loghi AI nell'hero ---------------- */
  function startRotator() {
    const rot = $('[data-rotator]');
    if (!rot) return;
    const items = $$('.rot__item', rot);
    let i = 0;
    const widthOf = (el) => el.getBoundingClientRect().width;
    gsap.set(rot, { width: widthOf(items[0]) });
    gsap.set(items, { yPercent: 0 });
    const next = () => {
      const cur = items[i];
      i = (i + 1) % items.length;
      const nxt = items[i];
      nxt.classList.add('is-active');
      if (reduced) {
        cur.classList.remove('is-active');
        gsap.set(rot, { width: widthOf(nxt) });
        return;
      }
      const tl = gsap.timeline({ onComplete: () => cur.classList.remove('is-active') });
      tl.to(cur, { yPercent: -105, rotate: -4, duration: 0.7, ease: 'power3.in' }, 0)
        .fromTo(nxt, { yPercent: 105, rotate: 4 }, { yPercent: 0, rotate: 0, duration: 0.9, ease: 'expo.out' }, 0.55)
        .to(rot, { width: widthOf(nxt), duration: 0.9, ease: 'expo.inOut' }, 0.25);
    };
    // Il ritmo segue le animazioni: quando la scheda è in secondo piano si ferma, invece di accumulare cambi
    const loop = () => { if (!document.hidden) next(); gsap.delayedCall(2.4, loop); };
    gsap.delayedCall(2.4, loop);
    window.addEventListener('resize', () => gsap.set(rot, { width: widthOf(items[i]) }));
  }

  /* ---------------- Fascia con testo sulla curva ---------------- */
  function startBand() {
    const tp = $('[data-band-text]');
    if (!tp) return;
    const text = tp.closest('text');
    const unit = text.getComputedTextLength() / 4; // il testo contiene 4 ripetizioni
    const state = { off: 0, dir: 1, speed: 1 };
    gsap.ticker.add((t, dt) => {
      state.off -= state.dir * state.speed * dt * 0.09;
      if (state.off < -unit) state.off += unit;
      if (state.off > 0) state.off -= unit;
      tp.setAttribute('startOffset', state.off.toFixed(1));
    });
    ScrollTrigger.create({
      trigger: '.band', start: 'top bottom', end: 'bottom top',
      onUpdate: (self) => {
        state.dir = self.direction;
        const v = Math.min(Math.abs(self.getVelocity()) / 220, 7);
        gsap.to(state, { speed: 1 + v, duration: 0.2, overwrite: true, onComplete: () => gsap.to(state, { speed: 1, duration: 1.4 }) });
      },
    });
    gsap.fromTo('.band__svg', { rotate: -2, yPercent: 8 }, { rotate: 1.5, yPercent: -8, ease: 'none', scrollTrigger: { trigger: '.band', start: 'top bottom', end: 'bottom top', scrub: true } });
  }

  /* ---------------- Domande di oggi alle AI (stima dai dati ufficiali) ----------------
     Ritmo medio costante da mezzanotte, ora italiana: ChatGPT circa 2,5 miliardi al giorno (OpenAI, luglio 2025),
     Perplexity 780 milioni al mese (maggio 2025), cioè circa 25 milioni al giorno. */
  function startAiCounters() {
    const els = $$('[data-ai-day]');
    if (!els.length) return;
    const note = $('[data-ai-note]');
    if (note) note.hidden = false;
    const fmt = new Intl.NumberFormat('it-IT');
    const rome = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    const secondsToday = () => {
      const p = {};
      rome.formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
      return Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second) + (Date.now() % 1000) / 1000;
    };
    const paint = () => {
      const s = secondsToday();
      // anche nella copia della striscia creata dal marquee
      $$('[data-ai-day]').forEach((el) => { el.textContent = `${fmt.format(Math.floor((Number(el.dataset.aiDay) / 86400) * s))} domande oggi*`; });
    };
    paint();
    // si aggiorna a intervalli casuali di pochi decimi di secondo; più piano se l'utente preferisce meno movimento
    const tick = () => { paint(); setTimeout(tick, reduced ? 4000 : 150 + Math.random() * 450); };
    setTimeout(tick, 300);
  }

  /* ---------------- Marquee loghi ---------------- */
  function startMarquee() {
    const track = $('[data-marquee]');
    if (!track) return;
    const list = $('.logos__list', track);
    track.appendChild(list.cloneNode(true)).setAttribute('aria-hidden', 'true');
    if (reduced) return;
    const m = gsap.to($$('.logos__list', track), { xPercent: -100, duration: 34, ease: 'none', repeat: -1 });
    ScrollTrigger.create({
      onUpdate: (self) => {
        const v = Math.min(Math.abs(self.getVelocity()) / 300, 5);
        gsap.to(m, { timeScale: (1 + v) * self.direction, duration: 0.25, overwrite: true, onComplete: () => gsap.to(m, { timeScale: 1, duration: 1.2 }) });
      },
    });
  }

  /* ---------------- FAQ in stile chat ---------------- */
  function setupFaq() {
    if (!$('[data-faq]')) return;
    const qs = $$('.q', $('[data-faq]'));
    const open = (q) => {
      const btn = $('.q__btn', q);
      const ans = $('.q__ans', q);
      q.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      ans.hidden = false;
      if (reduced) return;
      gsap.fromTo(ans, { height: 0 }, { height: 'auto', duration: 0.6, ease: 'expo.out', onComplete: () => ScrollTrigger.refresh() });
      gsap.fromTo($('.answer', q), { scale: 0.86, autoAlpha: 0, transformOrigin: '100% 100%' }, { scale: 1, autoAlpha: 1, duration: 0.7, ease: 'back.out(1.6)', delay: 0.08 });
      gsap.fromTo($('.answer__av', q), { scale: 0 }, { scale: 1, duration: 0.6, ease: 'back.out(2.2)', delay: 0.2 });
    };
    const close = (q) => {
      const btn = $('.q__btn', q);
      const ans = $('.q__ans', q);
      q.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      if (reduced) { ans.hidden = true; return; }
      gsap.to(ans, { height: 0, duration: 0.45, ease: 'power3.inOut', onComplete: () => { ans.hidden = true; gsap.set(ans, { clearProps: 'height' }); ScrollTrigger.refresh(); } });
    };
    qs.forEach((q) => {
      $('.q__btn', q).addEventListener('click', () => {
        if (q.classList.contains('is-open')) { close(q); return; }
        qs.filter((o) => o !== q && o.classList.contains('is-open')).forEach(close);
        open(q);
      });
    });
  }

  /* ---------------- Form ---------------- */
  // Senza backend prepara un'email. Per l'invio diretto aggiungere data-endpoint al <form>.
  function setupForm() {
    const form = $('[data-form]');
    if (!form) return;
    const msg = $('[data-form-msg]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let first = null;
      $$('input[required]', form).forEach((input) => {
        let ok = input.value.trim() !== '';
        if (ok && input.type === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim());
        input.setAttribute('aria-invalid', ok ? 'false' : 'true');
        if (!ok && !first) first = input;
      });
      if (first) {
        msg.textContent = first.type === 'email' && first.value ? 'Controlla l\'indirizzo email: sembra incompleto.' : 'Compila tutti i campi per ricevere l\'analisi.';
        first.focus();
        if (!reduced) gsap.fromTo(first, { x: -8 }, { x: 0, duration: 0.6, ease: 'elastic.out(1, 0.3)' });
        return;
      }
      const data = Object.fromEntries(new FormData(form));
      if (form.dataset.endpoint) {
        // La conferma parte subito, l'invio continua in background. La richiesta va per due strade insieme:
        // 1) salvata nel gestionale fra i Contatti (Supabase, risponde in un attimo);
        // 2) mandata per email con FormSubmit, che a volte risponde con un errore o dopo 30 secondi anche quando la mail parte.
        // Basta che una delle due confermi. Se falliscono tutte e due il modulo torna con i dati.
        // keepalive: la richiesta arriva anche se la persona chiude la pagina.
        msg.textContent = '';
        const sent = playSent(form, data.email);
        if (data._honey) return; // compilato da un programma, non da una persona
        let fonte = '';
        try { fonte = sessionStorage.getItem('traice:visita') || ''; } catch (e) { fonte = ''; }
        // arrivato dal link di un partner negli ultimi 60 giorni (assets/js/visite.js): la richiesta è sua
        let partner = '';
        try { const v = JSON.parse(localStorage.getItem('traice:partner') || 'null'); if (v && Date.now() - v.t < 60 * 864e5) partner = v.s; } catch (e) { partner = ''; }
        const corpo = { p_nome: data.nome, p_email: data.email, p_sito: data.sito, p_pagina: location.pathname, p_fonte: fonte };
        if (partner) { corpo.p_partner = partner; data.partner = partner; }
        const salva = fetch('https://qpqiiqpkfgqnlagehfvc.supabase.co/rest/v1/rpc/richiesta_dal_sito', {
          method: 'POST', keepalive: true,
          headers: { apikey: 'sb_publishable_MMM5ieWd_kzKO3fAuGMm9A_FiN41C8z', 'Content-Type': 'application/json' },
          body: JSON.stringify(corpo),
        }).then((r) => (r.ok ? r.json() : false)).then((v) => v === true).catch(() => false);
        // FormSubmit risponde 200 anche quando non invia: conta il campo "success"
        const posta = fetch(form.dataset.endpoint, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) })
          .then(async (res) => { const out = await res.json().catch(() => ({})); return res.ok && String(out.success) === 'true'; })
          .catch(() => false);
        const ok = await new Promise((resolve) => {
          let no = 0;
          const fatto = (v) => { if (v) resolve(true); else if (++no === 2) resolve(false); };
          salva.then(fatto); posta.then(fatto);
        });
        if (ok) {
          // richiesta arrivata davvero: la segnala al pixel delle pubblicità (solo se la persona ha accettato i cookie)
          if (window.traiceLead) window.traiceLead();
        } else {
          sent.undo();
          msg.textContent = 'Invio non riuscito. Riprova tra poco o scrivici a info@traice.it.';
        }
        return;
      }
      const body = `Nome: ${data.nome}\nEmail: ${data.email}\nSito: ${data.sito}`;
      window.location.href = `mailto:info@traice.it?subject=${encodeURIComponent('Richiesta analisi gratuita TrAIce')}&body=${encodeURIComponent(body)}`;
      msg.textContent = 'Stiamo aprendo la tua email con la richiesta già compilata.';
    });
  }

  /* Richiesta inviata: il filo attraversa il modulo, fa un nodo e da lì si apre la conferma */
  function playSent(form, email) {
    const old = form.querySelector('.form-done');
    if (old) old.remove();
    const w = form.offsetWidth;
    const h = form.offsetHeight;
    const cx = w * 0.52;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.17;
    const ns = 'http://www.w3.org/2000/svg';
    // filo: entra dal bordo sinistro, gira in un nodo corsivo al centro, esce dal bordo destro (fuori dal modulo è tagliato)
    const sw0 = 40;
    const d = [
      `M ${-sw0} ${h * 0.74}`,
      `C ${w * 0.18} ${h * 0.8} ${w * 0.32} ${cy + r * 1.1} ${cx - r * 0.2} ${cy + r * 0.35}`,
      `C ${cx + r * 0.9} ${cy - r * 0.2} ${cx + r * 1.15} ${cy - r * 1.7} ${cx + r * 0.05} ${cy - r * 1.75}`,
      `C ${cx - r * 1.05} ${cy - r * 1.8} ${cx - r * 1.2} ${cy - r * 0.2} ${cx - r * 0.1} ${cy + r * 0.25}`,
      `C ${cx + r * 1.2} ${cy + r * 0.8} ${w * 0.8} ${h * 0.3} ${w + sw0} ${h * 0.22}`,
    ].join(' ');

    const box = document.createElement('div');
    box.className = 'form-done';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'form-done__thread');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    const panel = document.createElement('div');
    panel.className = 'form-done__panel';
    panel.setAttribute('role', 'status');
    panel.innerHTML = '<p class="form-done__title">Ricevuta.</p><p class="form-done__text"></p><button class="btn form-done__again" type="button"><span class="btn__label">Invia un\'altra richiesta</span></button>';
    const text = panel.querySelector('.form-done__text');
    text.append('Ti scriviamo entro 48 ore');
    if (email) { const b = document.createElement('b'); b.textContent = email; text.append(' a ', b); }
    text.append('.');
    box.append(svg, panel);
    form.appendChild(box);
    const parts = [...form.children].filter((el) => el !== box);
    const again = panel.querySelector('.form-done__again');

    const len = path.getTotalLength();
    const sw = parseFloat(getComputedStyle(path).strokeWidth) || 20;
    const cover = Math.hypot(w, h) * 2.2; // abbastanza spesso da riempire tutto il modulo

    // "Invia un'altra richiesta": tutto al contrario. Il filo torna sottile e ripercorre la strada all'indietro.
    const close = () => {
      const done = () => {
        box.remove();
        form.reset();
        gsap.set(parts, { clearProps: 'opacity' });
        const first = form.querySelector('input:not([type="hidden"]):not([tabindex="-1"])');
        if (first) first.focus();
      };
      if (reduced) return done();
      gsap.timeline({ onComplete: done })
        .to(panel.children, { opacity: 0, y: -10, duration: 0.25, stagger: 0.04, ease: 'power2.in' })
        .set(svg, { opacity: 1 })
        .set(panel, { opacity: 0 })
        .set(parts, { opacity: 0.18 })
        .to(path, { strokeWidth: sw, duration: 0.7, ease: 'power3.inOut' })
        .to(path, { strokeDashoffset: len, duration: 1.1, ease: 'power2.inOut' }, '-=0.1')
        .to(parts, { opacity: 1, duration: 0.4, ease: 'power1.out' }, '-=0.3');
    };
    again.addEventListener('click', close);
    let tl = null;
    // invio fallito: via la conferma, il modulo torna com'era con i dati scritti
    const undo = () => {
      if (tl) tl.kill();
      gsap.killTweensOf([path, panel, ...panel.children, ...parts]);
      box.remove();
      gsap.set(parts, { clearProps: 'opacity' });
    };

    if (reduced) {
      gsap.set(parts, { opacity: 0 });
      gsap.set(svg, { opacity: 0 });
      again.focus({ preventScroll: true });
      return { undo };
    }
    gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
    gsap.set(panel, { opacity: 0 });
    gsap.set(panel.children, { opacity: 0, y: 18 });
    tl = gsap.timeline({ onComplete: () => again.focus({ preventScroll: true }) })
      .to(parts, { opacity: 0.18, duration: 0.35, ease: 'power1.out' })
      .to(path, { strokeDashoffset: 0, duration: 1.25, ease: 'power2.inOut' }, '-=0.1')
      // il filo si ingrossa fino a riempire il modulo
      .to(path, { strokeWidth: cover, duration: 0.75, ease: 'power3.in' }, '-=0.1')
      .set(panel, { opacity: 1 })
      .set(svg, { opacity: 0 })
      .set(parts, { opacity: 0 })
      .to(panel.children, { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: 'power3.out' });
    return { undo };
  }

  /* Settori: su telefono le card scorrono in orizzontale (carosello nativo) */
  function setupCarousel() {
    const list = $('[data-cards]');
    if (!list) return;
    const cards = $$('.card', list);
    const prev = $('.cards-nav [data-dir="-1"]');
    const next = $('.cards-nav [data-dir="1"]');
    const cur = $('[data-cur]');
    $('[data-tot]').textContent = cards.length;
    const step = () => cards[0].getBoundingClientRect().width + (parseFloat(getComputedStyle(list).columnGap) || 14);
    const index = () => Math.round(list.scrollLeft / step());
    const update = () => {
      const i = Math.min(cards.length - 1, Math.max(0, index()));
      cur.textContent = i + 1;
      prev.disabled = list.scrollLeft < 8;
      next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 8;
    };
    const go = (dir) => {
      const i = Math.min(cards.length - 1, Math.max(0, index() + dir));
      list.scrollTo({ left: cards[i].offsetLeft - list.offsetLeft - parseFloat(getComputedStyle(list).paddingLeft), behavior: reduced ? 'auto' : 'smooth' });
    };
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    list.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    });
    list.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
    window.addEventListener('resize', update);
    update();
  }
  setupCarousel();

  /* Ogni card mostra in grande il logo dell'assistente che risponde */
  $$('[data-card]').forEach((c) => {
    const src = $('.bubble--a img', c).getAttribute('src');
    const big = document.createElement('img');
    big.src = src; big.alt = ''; big.className = 'card__logo'; big.width = 120; big.height = 120;
    $('.card__media', c).prepend(big);
  });

  /* ---------------- Animazioni di pagina ---------------- */
  function popSticker(el, trigger) {
    gsap.fromTo(el, { scale: 0.3, autoAlpha: 0, rotate: `+=${gsap.utils.random(-18, 18)}` }, {
      scale: 1, autoAlpha: 1, rotate: getComputedStyle(el).getPropertyValue('--r') || 0,
      duration: 1, ease: 'elastic.out(1, 0.45)',
      scrollTrigger: trigger ? { trigger, start: 'top 72%', toggleActions: 'play none none reverse' } : undefined,
    });
  }

  function init() {
    buildAllRibbons();
    startRotator();
    startAiCounters();
    startMarquee();
    setupFaq();
    setupForm();
    startBand();

    if (reduced) { updateNav(); return; }

    /* Hero: righe che salgono, adesivi che saltano fuori, la striscia si disegna */
    const intro = gsap.timeline({ delay: 0.15 });
    if ($('[data-hero-line]')) intro.from($$('[data-hero-line]'), { yPercent: 110, stagger: 0.12, duration: 1.3 });
    intro
      .to(ribbons.hero, { p: 1, duration: 2.2, ease: 'power2.inOut', onUpdate: () => drawRibbon('hero') }, 0)
      .from('[data-hero-fade]', { y: 30, autoAlpha: 0, stagger: 0.12, duration: 1.1 }, 0.5)
      .from(nav, { yPercent: -100, duration: 1, clearProps: 'transform' }, 0.3);
    $$('[data-sticker]').forEach((s, k) => {
      intro.fromTo(s, { scale: 0.2, autoAlpha: 0, rotate: k % 2 ? 30 : -30 }, { scale: 1, autoAlpha: 1, rotate: getComputedStyle(s).getPropertyValue('--r'), duration: 1.1, ease: 'elastic.out(1, 0.45)' }, 0.9 + k * 0.14);
      gsap.to(s, { y: k % 2 ? 8 : -8, duration: 2.4 + k * 0.4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2 });
    });
    // gli adesivi seguono leggermente il mouse
    const hero = $('.hero');
    const movers = $$('[data-sticker]').map((s, k) => ({ x: gsap.quickTo(s, 'x', { duration: 0.8, ease: 'power3' }), f: (k + 1) * 6 }));
    hero.addEventListener('pointermove', (e) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      movers.forEach((m) => m.x(nx * m.f * 2));
    });
    // in uscita dall'hero il titolo si allontana
    gsap.to('.hero__inner', { yPercent: -10, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

    /* Chi siamo: la sezione resta ferma e il testo si svela lettera per lettera.
       Davanti alla fascia le lettere sono spente, nella fascia sono blu e sollevate,
       dietro diventano piene. Le etichette saltano fuori quando la fascia le raggiunge. */
    if ($('[data-fill-words]')) {
    const fill = SplitText.create('[data-fill-words]', { type: 'words,chars', wordsClass: 'word', charsClass: 'char' });
    const chars = fill.chars;
    gsap.set(chars, { color: 'rgba(250, 246, 238, .16)' });
    const st = 0.06;
    const total = chars.length * st + 1.6;
    const reveal = gsap.timeline({ defaults: { ease: 'none' } })
      .to(chars, { color: '#3D6BFF', y: '-0.05em', duration: 0.5, stagger: st }, 0)
      .to(chars, { color: '#FAF6EE', y: 0, duration: 0.7, stagger: st }, 0.75);
    $$('.about [data-pop]').forEach((s, k) => {
      reveal.fromTo(s, { scale: 0.2, autoAlpha: 0, rotate: k % 2 ? 24 : -24 }, { scale: 1, autoAlpha: 1, rotate: getComputedStyle(s).getPropertyValue('--r'), duration: total * 0.08, ease: 'back.out(2.6)' }, total * (0.22 + k * 0.26));
    });
    const aboutMM = gsap.matchMedia();
    aboutMM.add('(min-width: 861px)', () => {
      ScrollTrigger.create({ trigger: '.about', start: 'top top', end: '+=170%', pin: true, scrub: 0.6, animation: reveal, anticipatePin: 1 });
    });
    aboutMM.add('(max-width: 860px)', () => {
      ScrollTrigger.create({ trigger: '[data-fill-words]', start: 'top 80%', end: 'bottom 35%', scrub: 0.6, animation: reveal });
    });
    }

    /* Titoli a righe */
    $$('[data-reveal-lines]').forEach((el) => {
      const sp = SplitText.create(el, { type: 'lines', mask: 'lines' });
      gsap.from(sp.lines, { yPercent: 110, stagger: 0.1, duration: 1.2, scrollTrigger: { trigger: el, start: 'top 85%', toggleActions: 'play none none none' } });
    });

    /* Servizi: la striscia si disegna con lo scroll, i titoli entrano */
    if (ribbons.snake) gsap.to(ribbons.snake, {
      p: 1, ease: 'none', onUpdate: () => drawRibbon('snake'),
      scrollTrigger: { trigger: '[data-snake]', start: 'top 75%', end: 'bottom 70%', scrub: 0.6 },
    });
    $$('[data-svc]').forEach((el) => {
      const words = $$('.svc__title > span:not(.svc__icon)', el);
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 82%', toggleActions: 'play none none none' } });
      tl.from(words, { yPercent: 60, autoAlpha: 0, stagger: 0.08, duration: 1 })
        .from($('.svc__icon', el), { scale: 0, rotate: -90, duration: 1, ease: 'back.out(2)' }, 0.1)
        .from($('.pill', el), { scale: 0.6, autoAlpha: 0, rotate: el.classList.contains('svc--r') ? 12 : -12, duration: 1, ease: 'elastic.out(1, 0.5)' }, 0.3);
    });

    /* Settori: le card si aprono dal basso, le bolle arrivano dopo */
    // stato iniziale impostato subito: le card restano nascoste finché non arrivi,
    // così non compaiono per un attimo prima dell'animazione
    if ($('[data-card]')) {
    gsap.set('.card__media', { clipPath: 'inset(100% 0% 0% 0% round 14px)' });
    gsap.set('.card .bubble', { y: 40, autoAlpha: 0 });
    gsap.set('.card__meta', { y: 16, autoAlpha: 0 });
    ScrollTrigger.batch('[data-card]', {
      start: 'top 88%', once: true,
      onEnter: (batch) => {
        gsap.to(batch.map((c) => $('.card__media', c)), { clipPath: 'inset(0% 0% 0% 0% round 14px)', stagger: 0.12, duration: 1.3, ease: 'expo.inOut' });
        gsap.to(batch.map((c) => $$('.bubble', c)).flat(), { y: 0, autoAlpha: 1, stagger: 0.08, duration: 1, delay: 0.5, ease: 'back.out(1.4)' });
        gsap.to(batch.map((c) => $('.card__meta', c)), { y: 0, autoAlpha: 1, stagger: 0.12, duration: 0.9, delay: 0.4 });
      },
    });
    }

    $$('.card__logo').forEach((l, k) => gsap.to(l, { y: -10, rotate: k % 2 ? 6 : -6, duration: 3 + k * 0.3, ease: 'sine.inOut', yoyo: true, repeat: -1 }));

    /* Numeri: la striscia passa sopra, i valori contano */
    if (ribbons.swoosh) gsap.to(ribbons.swoosh, { p: 1, ease: 'none', onUpdate: () => drawRibbon('swoosh'), scrollTrigger: { trigger: '.numbers', start: 'top 85%', end: 'top 25%', scrub: 0.6 } });
    $$('[data-count]').forEach((el) => {
      const end = parseFloat(el.dataset.count);
      const dec = parseInt(el.dataset.decimals || '0', 10);
      const o = { v: 0 };
      el.textContent = fmt(0, dec);
      gsap.to(o, { v: end, duration: 2.2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none none' }, onUpdate: () => { el.textContent = fmt(o.v, dec); } });
    });

    /* Pagine dei settori */
    if (ribbons.chat) {
      gsap.to(ribbons.chat, { p: 1, ease: 'none', onUpdate: () => drawRibbon('chat'), scrollTrigger: { trigger: '.s-chat', start: 'top 85%', end: 'bottom 55%', scrub: 0.6 } });
      const card = $('[data-chat]');
      const tl = gsap.timeline({ scrollTrigger: { trigger: card, start: 'top 80%', toggleActions: 'play none none none' } });
      tl.from(card, { clipPath: 'inset(100% 0% 0% 0% round 26px)', duration: 1.3, ease: 'expo.inOut' })
        .from($('.s-chat__logo', card), { scale: 0.4, rotate: -20, autoAlpha: 0, duration: 1.1, ease: 'back.out(2)' }, 0.6)
        .from($('.s-chat__chi', card), { y: -20, autoAlpha: 0, duration: 0.8 }, 0.7)
        .from($$('.bubble', card), { y: 40, autoAlpha: 0, scale: 0.9, stagger: 0.35, duration: 1, ease: 'back.out(1.6)' }, 0.9);
      gsap.to($('.s-chat__logo', card), { y: -10, rotate: -6, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.2 });
    }
    ScrollTrigger.batch('[data-ask]', {
      start: 'top 88%', once: true,
      onEnter: (batch) => gsap.fromTo(batch, { y: 50, autoAlpha: 0, scale: 0.86, rotate: (k) => (k % 2 ? 6 : -6) }, { y: 0, autoAlpha: 1, scale: 1, rotate: 0, stagger: 0.12, duration: 1.1, ease: 'back.out(1.7)', clearProps: 'transform' }),
    });
    if ($('[data-ask]')) gsap.set($$('[data-ask]'), { autoAlpha: 0 });
    $$('[data-fill]').forEach((el) => {
      const sp = SplitText.create(el, { type: 'words,chars', wordsClass: 'word', charsClass: 'char' });
      gsap.set(sp.chars, { color: 'rgba(250, 246, 238, .16)' });
      gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: el, start: 'top 85%', end: 'bottom 45%', scrub: 0.6 } })
        .to(sp.chars, { color: '#3D6BFF', y: '-0.05em', duration: 0.5, stagger: 0.04 }, 0)
        .to(sp.chars, { color: '#FAF6EE', y: 0, duration: 0.7, stagger: 0.04 }, 0.75);
    });
    ScrollTrigger.batch('[data-look]', {
      start: 'top 90%', once: true,
      onEnter: (batch) => gsap.fromTo(batch, { y: 70, autoAlpha: 0, rotate: (k) => (k % 2 ? 3 : -3) }, { y: 0, autoAlpha: 1, rotate: 0, stagger: 0.1, duration: 1.2, ease: 'back.out(1.3)', clearProps: 'transform' }),
    });
    if ($('[data-look]')) gsap.set($$('[data-look]'), { autoAlpha: 0 });
    $$('.s-note').forEach((n) => gsap.from(n, { x: 30, autoAlpha: 0, duration: 1, scrollTrigger: { trigger: n, start: 'top 88%', toggleActions: 'play none none none' } }));
    ScrollTrigger.batch('[data-more]', {
      start: 'top 92%', once: true,
      onEnter: (batch) => {
        gsap.fromTo(batch, { x: -40, autoAlpha: 0 }, { x: 0, autoAlpha: 1, stagger: 0.08, duration: 1, clearProps: 'transform' });
        gsap.from(batch.map((a) => $('.s-more__go', a)), { scale: 0, rotate: -90, stagger: 0.08, duration: 0.9, delay: 0.2, ease: 'back.out(2)', clearProps: 'transform' });
      },
    });
    if ($('[data-more]')) gsap.set($$('[data-more]'), { autoAlpha: 0 });

    /* Frase ponte */
    $$('.bridge [data-pop]').forEach((s) => popSticker(s, '.bridge'));

    /* FAQ */
    gsap.from('.q', { x: 40, autoAlpha: 0, stagger: 0.06, duration: 0.9, scrollTrigger: { trigger: '[data-faq]', start: 'top 85%', toggleActions: 'play none none none' } });

    /* Footer: i riccioli si disegnano, il marchio sale */
    gsap.to(ribbons.footer, { p: 1, ease: 'none', onUpdate: () => drawRibbon('footer'), scrollTrigger: { trigger: '.footer', start: 'top 90%', end: 'bottom bottom', scrub: 0.8 } });
    gsap.from('[data-footer-mark] span', { yPercent: 100, stagger: 0.08, ease: 'none', scrollTrigger: { trigger: '[data-footer-mark]', start: 'top bottom', end: 'bottom bottom', scrub: 0.6 } });

    updateNav();
  }

  // Ricostruisce la striscia quando cambia il layout
  let resizeT;
  ScrollTrigger.addEventListener('refresh', () => { clearTimeout(resizeT); resizeT = setTimeout(buildAllRibbons, 30); });

  let started = false;
  const start = () => { if (started) return; started = true; init(); ScrollTrigger.refresh(); };
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(start); setTimeout(start, 1500); } else start();
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
