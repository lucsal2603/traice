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
      if (lenis) lenis.scrollTo(id === '#top' ? 0 : target, { offset, duration: 1.4 });
      else window.scrollTo({ top: id === '#top' ? 0 : target.getBoundingClientRect().top + window.scrollY + offset, behavior: reduced ? 'auto' : 'smooth' });
    });
  });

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
      btn.addEventListener('mouseenter', () => gsap.to(btn, { '--wdth': 120, duration: 0.9, ease: 'elastic.out(1, 0.32)', overwrite: true }));
      btn.addEventListener('mouseleave', () => gsap.to(btn, { '--wdth': 100, duration: 0.8, ease: 'elastic.out(1, 0.4)', overwrite: true }));
    });
  }

  /* ---------------- Striscia: geometria ---------------- */
  // Curva morbida che passa per tutti i punti (Catmull-Rom convertita in Bézier).
  function smoothPath(pts) {
    if (pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }
  // Un ricciolo: punti su un cerchio, un giro abbondante, nel verso indicato.
  function loop(cx, cy, r, startDeg, dir = 1, turn = 1.12, steps = 9) {
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const a = (startDeg + dir * 360 * turn * (i / steps)) * Math.PI / 180;
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return out;
  }

  const ribbons = {};
  function setRibbon(name, svg, d) {
    const path = $('path', svg);
    const box = svg.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${Math.max(1, box.width)} ${Math.max(1, box.height)}`);
    path.setAttribute('d', d);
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

  function buildHeroRibbon() {
    const svg = $('[data-ribbon="hero"]');
    const { width: w, height: h } = svg.getBoundingClientRect();
    if (w < 700) {
      // su telefono un solo tratto sotto i bottoni, lontano dal testo
      const pts = [[-60, h * 0.86], [w * 0.22, h * 0.76], ...loop(w * 0.52, h * 0.73, 24, 90, -1, 1.05, 8), [w * 0.8, h * 0.8], [w + 60, h * 0.72]];
      setRibbon('hero', svg, smoothPath(pts));
      return;
    }
    const r = Math.min(w * 0.042, 70);
    const left = [[-80, h * 0.92], [w * 0.02, h * 0.8], [w * 0.05, h * 0.66], ...loop(w * 0.055, h * 0.52, r, 90, -1), [w * 0.015, h * 0.36], [-80, h * 0.26]];
    const right = [[w + 80, h * 0.1], [w * 0.975, h * 0.2], ...loop(w * 0.95, h * 0.38, r, 270, 1), [w * 0.98, h * 0.58], [w + 80, h * 0.68]];
    setRibbon('hero', svg, `${smoothPath(left)} ${smoothPath(right)}`);
  }

  function buildSnakeRibbon() {
    const wrap = $('[data-snake]');
    const svg = $('[data-ribbon="snake"]', wrap);
    const base = wrap.getBoundingClientRect();
    const W = base.width;
    const items = $$('[data-svc]', wrap);
    const pts = [];
    const narrow = W < 700;
    items.forEach((el, i) => {
      // offset* ignora le trasformazioni in corso (le animazioni d'ingresso)
      const title = $('.svc__title', el);
      const pill = $('.pill', el);
      const y = el.offsetTop + pill.offsetTop + pill.offsetHeight / 2;
      const isR = el.classList.contains('svc--r') && !narrow;
      const xl = el.offsetLeft + title.offsetLeft;
      const xr = xl + title.offsetWidth;
      // Alterna il verso: destra→sinistra, poi sinistra→destra
      const rtl = i % 2 === 0;
      if (i === 0) pts.push([W + 60, y - 220], [W * 0.92, y - 120]);
      const a = rtl ? [Math.min(W + 30, xr + 60), y] : [Math.max(-30, xl - 60), y];
      const b = rtl ? [Math.max(-30, (isR ? xl : xl) - 50), y] : [Math.min(W + 30, xr + 50), y];
      pts.push(a, [(a[0] * 2 + b[0]) / 3, y + 6], [(a[0] + b[0] * 2) / 3, y - 6], b);
      const next = items[i + 1];
      if (next) {
        const nt = $('.svc__title', next);
        const nTop = next.offsetTop + nt.offsetTop;
        const nxl = next.offsetLeft + nt.offsetLeft;
        const nxr = nxl + nt.offsetWidth;
        const nRtl = (i + 1) % 2 === 0;
        const entryX = nRtl ? Math.min(W + 30, nxr + 60) : Math.max(-30, nxl - 60);
        // ricciolo nel vuoto tra le due voci, poi corsa orizzontale e discesa lungo il bordo
        const gapY = (y + nTop) / 2 + 10;
        const lr = Math.max(26, Math.min(narrow ? 30 : 58, (nTop - y) * 0.22));
        const cx = rtl ? Math.max(lr + 16, b[0] + lr + (narrow ? 20 : 60)) : Math.min(W - lr - 16, b[0] - lr - (narrow ? 20 : 60));
        pts.push(...loop(cx, gapY - lr * 0.2, lr, 270, rtl ? -1 : 1, 1.05, 8));
        pts.push([(cx + entryX) / 2, gapY + 6], [entryX, nTop - 24]);
      } else {
        pts.push([rtl ? -80 : W + 80, y + 140]);
      }
    });
    setRibbon('snake', svg, smoothPath(pts));
  }

  function buildSwoosh() {
    const svg = $('[data-ribbon="swoosh"]');
    const { width: w, height: h } = svg.getBoundingClientRect();
    const top = Math.min(h * 0.16, 110);
    const pts = [[-80, top * 1.6], [w * 0.18, top * 0.7], [w * 0.36, top * 1.1], ...loop(w * 0.5, top * 0.95, Math.min(60, top * 0.6), 90, -1, 1.05, 8), [w * 0.68, top * 0.7], [w * 0.86, top * 1.2], [w + 80, top * 0.4]];
    setRibbon('swoosh', svg, smoothPath(pts));
  }

  function buildFooterLoops() {
    const svg = $('[data-ribbon="footer"]');
    const { width: w, height: h } = svg.getBoundingClientRect();
    const r = Math.min(w, h) * 0.09;
    const pts = [[-80, h * 0.2], [w * 0.12, h * 0.12], ...loop(w * 0.22, h * 0.26, r, 270, 1), [w * 0.3, h * 0.48], [w * 0.42, h * 0.4], ...loop(w * 0.52, h * 0.22, r * 0.8, 180, 1), [w * 0.64, h * 0.34], [w * 0.74, h * 0.56], ...loop(w * 0.86, h * 0.44, r, 180, -1), [w * 0.95, h * 0.7], [w + 80, h * 0.62]];
    setRibbon('footer', svg, smoothPath(pts));
  }

  function buildAllRibbons() {
    buildHeroRibbon();
    buildSnakeRibbon();
    buildSwoosh();
    buildFooterLoops();
  }

  /* ---------------- Rotatore loghi AI nell'hero ---------------- */
  function startRotator() {
    const rot = $('[data-rotator]');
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
    setInterval(next, 2400);
    window.addEventListener('resize', () => gsap.set(rot, { width: widthOf(items[i]) }));
  }

  /* ---------------- Fascia con testo sulla curva ---------------- */
  function startBand() {
    const tp = $('[data-band-text]');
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

  /* ---------------- Marquee loghi ---------------- */
  function startMarquee() {
    const track = $('[data-marquee]');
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
        try {
          const res = await fetch(form.dataset.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
          if (!res.ok) throw new Error(res.status);
          form.reset();
          msg.textContent = 'Richiesta inviata. Ti scriviamo entro 48 ore con la tua analisi.';
        } catch (err) {
          msg.textContent = 'Invio non riuscito. Riprova o scrivici a info@traice.it.';
        }
        return;
      }
      const body = `Nome: ${data.nome}\nEmail: ${data.email}\nSito: ${data.sito}`;
      window.location.href = `mailto:info@traice.it?subject=${encodeURIComponent('Richiesta analisi gratuita TrAIce')}&body=${encodeURIComponent(body)}`;
      msg.textContent = 'Stiamo aprendo la tua email con la richiesta già compilata.';
    });
  }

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
    startMarquee();
    setupFaq();
    setupForm();
    startBand();

    if (reduced) { updateNav(); return; }

    /* Hero: righe che salgono, adesivi che saltano fuori, la striscia si disegna */
    const intro = gsap.timeline({ delay: 0.15 });
    intro
      .from('[data-hero-line]', { yPercent: 110, stagger: 0.12, duration: 1.3 })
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

    /* Chi siamo: il testo si colora parola per parola */
    const fill = SplitText.create('[data-fill-words]', { type: 'words', wordsClass: 'word' });
    gsap.set(fill.words, { color: '#B9CBFF' });
    gsap.timeline({ scrollTrigger: { trigger: '[data-fill-words]', start: 'top 78%', end: 'bottom 45%', scrub: 0.5 } })
      .to(fill.words, { color: '#0046FD', stagger: 0.1, duration: 0.4, ease: 'none' }, 0)
      .to(fill.words, { color: '#0A0B0B', stagger: 0.1, duration: 0.4, ease: 'none' }, 0.35);
    $$('.about [data-pop]').forEach((s) => popSticker(s, s));

    /* Titoli a righe */
    $$('[data-reveal-lines]').forEach((el) => {
      const sp = SplitText.create(el, { type: 'lines', mask: 'lines' });
      gsap.from(sp.lines, { yPercent: 110, stagger: 0.1, duration: 1.2, scrollTrigger: { trigger: el, start: 'top 85%', toggleActions: 'play none none none' } });
    });

    /* Servizi: la striscia si disegna con lo scroll, i titoli entrano */
    gsap.to(ribbons.snake, {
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
    ScrollTrigger.batch('[data-card]', {
      start: 'top 88%', once: true,
      onEnter: (batch) => {
        gsap.fromTo(batch.map((c) => $('.card__media', c)), { clipPath: 'inset(100% 0% 0% 0% round 14px)' }, { clipPath: 'inset(0% 0% 0% 0% round 14px)', stagger: 0.12, duration: 1.3, ease: 'expo.inOut' });
        gsap.from(batch.map((c) => $$('.bubble', c)).flat(), { y: 40, autoAlpha: 0, stagger: 0.08, duration: 1, delay: 0.5, ease: 'back.out(1.4)' });
        gsap.from(batch.map((c) => $('.card__meta', c)), { y: 16, autoAlpha: 0, stagger: 0.12, duration: 0.9, delay: 0.4 });
      },
    });

    $$('.card__logo').forEach((l, k) => gsap.to(l, { y: -10, rotate: k % 2 ? 6 : -6, duration: 3 + k * 0.3, ease: 'sine.inOut', yoyo: true, repeat: -1 }));

    /* Numeri: la striscia passa sopra, i valori contano */
    gsap.to(ribbons.swoosh, { p: 1, ease: 'none', onUpdate: () => drawRibbon('swoosh'), scrollTrigger: { trigger: '.numbers', start: 'top 85%', end: 'top 25%', scrub: 0.6 } });
    $$('[data-count]').forEach((el) => {
      const end = parseFloat(el.dataset.count);
      const dec = parseInt(el.dataset.decimals || '0', 10);
      const o = { v: 0 };
      el.textContent = fmt(0, dec);
      gsap.to(o, { v: end, duration: 2.2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none none' }, onUpdate: () => { el.textContent = fmt(o.v, dec); } });
    });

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
