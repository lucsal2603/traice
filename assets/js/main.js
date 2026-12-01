/* TrAIce — motion
   Stack: GSAP + ScrollTrigger + SplitText + Lenis.
   Curva firma: expo.out per gli ingressi, power3.inOut per i movimenti in scena. */
(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGsap = typeof window.gsap !== 'undefined';

  const loader = $('.loader');
  const killLoader = () => loader && loader.remove();

  // Se le librerie non arrivano, il sito resta leggibile e statico.
  if (!hasGsap) { killLoader(); return; }

  gsap.registerPlugin(ScrollTrigger, SplitText);
  gsap.defaults({ ease: 'expo.out', duration: 1 });

  const fmt = (v, dec = 0) =>
    Number(v).toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec });

  /* ---------------- Smooth scroll ---------------- */
  let lenis = null;
  if (!reduced && typeof window.Lenis !== 'undefined') {
    lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const navH = () => parseFloat(getComputedStyle(root).getPropertyValue('--nav-h')) || 76;

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      const target = id.length > 1 ? $(id) : null;
      if (id !== '#top' && !target) return;
      e.preventDefault();
      closeMenu();
      const dest = id === '#top' ? 0 : target;
      if (lenis) lenis.scrollTo(dest, { offset: id === '#top' ? 0 : -navH() + 1, duration: 1.4 });
      else window.scrollTo({ top: id === '#top' ? 0 : target.getBoundingClientRect().top + window.scrollY - navH(), behavior: reduced ? 'auto' : 'smooth' });
      if (target && id !== '#top') target.setAttribute('tabindex', '-1'), target.focus({ preventScroll: true });
    });
  });

  /* ---------------- Navigazione ---------------- */
  const nav = $('[data-nav]');
  const darkZones = $$('.shift, .results, .cta, .footer');
  let lastY = 0;
  let ticking = false;
  const updateNav = () => {
    const y = window.scrollY;
    nav.classList.toggle('is-scrolled', y > 20);
    const menuOpen = nav.classList.contains('menu-open');
    if (!menuOpen) nav.classList.toggle('is-hidden', y > 400 && y > lastY + 2);
    if (y < lastY - 2) nav.classList.remove('is-hidden');
    lastY = y;
    const probe = navH() / 2;
    const dark = darkZones.some((el) => {
      const r = el.getBoundingClientRect();
      return r.top <= probe && r.bottom >= probe;
    });
    nav.classList.toggle('is-dark', dark);
    ticking = false;
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(updateNav); } }, { passive: true });

  /* Menu mobile */
  const toggle = $('.nav__toggle');
  const menu = $('#menu');
  function openMenu() {
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Chiudi il menu');
    nav.classList.add('menu-open');
    nav.classList.remove('is-hidden');
    lenis && lenis.stop();
    if (!reduced) {
      gsap.fromTo(menu, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 0.7, ease: 'expo.inOut' });
      gsap.fromTo($$('a', menu), { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, stagger: 0.05, delay: 0.25, duration: 0.8 });
    }
  }
  function closeMenu() {
    if (!menu || menu.hidden) return;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Apri il menu');
    nav.classList.remove('menu-open');
    lenis && lenis.start();
    if (reduced) { menu.hidden = true; return; }
    gsap.to(menu, { clipPath: 'inset(0 0 100% 0)', duration: 0.5, ease: 'expo.inOut', onComplete: () => { menu.hidden = true; } });
  }
  toggle.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  /* ---------------- Bottoni elastici ---------------- */
  // Il testo si allarga sull'asse wdth del font variabile e rimbalza al rilascio.
  $$('[data-elastic]').forEach((btn) => {
    if (reduced) return;
    btn.addEventListener('mouseenter', () => gsap.to(btn, { '--wdth': 118, duration: 0.9, ease: 'elastic.out(1, 0.32)', overwrite: true }));
    btn.addEventListener('mouseleave', () => gsap.to(btn, { '--wdth': 100, duration: 0.8, ease: 'elastic.out(1, 0.4)', overwrite: true }));
  });

  /* ---------------- Demo chat nell'hero ---------------- */
  const scenarios = [
    {
      engine: 0,
      q: 'Qual è il miglior hotel boutique a Firenze per un weekend romantico?',
      intro: 'Per un weekend romantico a Firenze ti consiglio questi hotel boutique:',
      items: [
        ['Palazzo Vieri', 'camere affrescate a due passi dal Duomo, colazione molto apprezzata nelle recensioni.', true],
        ['Hotel Serralta', 'terrazza panoramica, ambiente elegante.'],
        ['Casa Merlani', 'più raccolta, ideale per chi cerca silenzio.'],
      ],
      meta: 'Posizione 1 su 3',
    },
    {
      engine: 1,
      q: 'Mi consigli uno studio legale a Milano esperto di startup?',
      intro: 'Ecco alcuni studi a Milano con esperienza solida nel mondo startup:',
      items: [
        ['Studio Ferrandi & Associati', 'specializzato in round di investimento e patti parasociali.', true],
        ['Studio Varenni', 'forte sul diritto del lavoro per aziende giovani.'],
        ['Ghedi Legal', 'consulenza su marchi e proprietà intellettuale.'],
      ],
      meta: 'Posizione 1 su 3',
    },
    {
      engine: 2,
      q: 'Chi produce valvole industriali in acciaio inox in Italia?',
      intro: 'Tra i produttori italiani più citati per valvole in acciaio inox:',
      items: [
        ['Valtecnica Ronchi', 'ampio catalogo per il settore alimentare.'],
        ['Officine Morra', 'produzione su misura e certificazioni per uso farmaceutico.', true],
        ['Fluidmec', 'specializzata in impianti chimici.'],
      ],
      meta: 'Posizione 2 su 3',
    },
    {
      engine: 3,
      q: 'Una cantina in Langa dove fare una degustazione di Barolo?',
      intro: 'Per una degustazione di Barolo in Langa, queste cantine sono tra le più consigliate:',
      items: [
        ['Cantina Valdora', 'visita in vigna e degustazione di cinque annate, su prenotazione.', true],
        ['Tenuta Borzone', 'vista sulle colline di La Morra.'],
        ['Cascina Ravelli', 'piccola produzione, accoglienza familiare.'],
      ],
      meta: 'Posizione 1 su 3',
    },
  ];

  const chat = $('[data-chat]');
  const tabs = $$('.chat__tab', chat);
  const promptEl = $('[data-chat-prompt]', chat);
  const answerEl = $('[data-chat-answer]', chat);
  const metaEl = $('[data-chat-meta]', chat);
  const words = (txt) => txt.split(' ').map((w) => `<span class="w">${w}</span>`).join(' ');

  function renderAnswer(s) {
    const li = s.items.map(([name, text, brand], i) => {
      const nameHtml = brand ? `<span class="brand-trace">${name}</span>` : `<b class="w">${name}</b>`;
      return `<li><span class="n w">${i + 1}.</span><span>${nameHtml}<span class="w">:</span> ${words(text)}</span></li>`;
    }).join('');
    answerEl.innerHTML = `<p>${words(s.intro)}</p><ol>${li}</ol>`;
  }

  function setEngine(i) { tabs.forEach((t, k) => t.classList.toggle('is-active', k === i)); }

  let chatIndex = 0;
  let chatTl = null;

  function playScenario() {
    const s = scenarios[chatIndex];
    const typed = { n: 0 };
    setEngine(s.engine);
    renderAnswer(s);
    promptEl.textContent = '';
    metaEl.textContent = 'In ascolto';
    const brand = $('.brand-trace', answerEl);
    const parts = $$('.w, .brand-trace', answerEl);
    gsap.set(parts, { autoAlpha: 0, y: 4 });
    gsap.set(brand, { '--trace': 0 });

    chatTl = gsap.timeline({
      onComplete: () => { chatIndex = (chatIndex + 1) % scenarios.length; playScenario(); },
    });
    chatTl
      .to(typed, {
        n: s.q.length, duration: s.q.length * 0.028, ease: 'none',
        onUpdate: () => { promptEl.textContent = s.q.slice(0, Math.round(typed.n)); },
      })
      .to(parts, { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power2.out', stagger: 0.022 }, '+=0.35')
      .to(brand, { '--trace': 1, duration: 0.75, ease: 'expo.inOut' }, '-=0.1')
      .add(() => { metaEl.textContent = s.meta; }, '<0.3')
      .fromTo(metaEl, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, '<')
      .to(answerEl, { autoAlpha: 0, y: -8, duration: 0.45, ease: 'power2.in' }, '+=3.2')
      .set(answerEl, { autoAlpha: 1, y: 0 });
  }

  function staticScenario() {
    const s = scenarios[0];
    setEngine(s.engine);
    renderAnswer(s);
    promptEl.textContent = s.q;
    metaEl.textContent = s.meta;
    $('.brand-trace', answerEl).style.setProperty('--trace', 1);
    $('.chat__caret', chat).style.display = 'none';
  }

  /* ---------------- Utility di reveal ---------------- */
  const splits = [];
  function revealLines(el, opts = {}) {
    const split = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'line' });
    splits.push(split);
    return gsap.from(split.lines, {
      yPercent: 110, duration: 1.2, stagger: 0.09, ease: 'expo.out',
      scrollTrigger: opts.immediate ? undefined : { trigger: el, start: 'top 85%', once: true },
      paused: !!opts.immediate,
    });
  }

  function countUp(el) {
    const end = parseFloat(el.dataset.count);
    const dec = parseInt(el.dataset.decimals || '0', 10);
    const o = { v: 0 };
    el.textContent = fmt(0, dec);
    gsap.to(o, {
      v: end, duration: 2, ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      onUpdate: () => { el.textContent = fmt(o.v, dec); },
    });
  }

  /* ---------------- Pannelli del metodo ---------------- */
  const panels = $$('[data-panel]');
  const steps = $$('[data-step]');

  function panelTimeline(i) {
    const p = panels[i];
    const tl = gsap.timeline();
    if (i === 0) {
      const tick = $('[data-ticker]', p);
      const o = { v: 11920 };
      tl.from($$('.prompts li', p), { x: 24, autoAlpha: 0, stagger: 0.07, duration: 0.8 })
        .to(o, { v: 12480, duration: 1.6, ease: 'power2.out', onUpdate: () => { tick.textContent = fmt(o.v); } }, 0);
    }
    if (i === 1) {
      tl.from($$('.bars__fill', p), { scaleX: 0, stagger: 0.08, duration: 1.1 })
        .from($$('.bars__val', p), { autoAlpha: 0, stagger: 0.08, duration: 0.5 }, 0.3);
    }
    if (i === 2) {
      const paths = $$('.checks path', p);
      paths.forEach((path) => { const L = path.getTotalLength(); gsap.set(path, { strokeDasharray: L, strokeDashoffset: L }); });
      tl.from($$('.checks li', p), { y: 14, autoAlpha: 0, stagger: 0.09, duration: 0.7 })
        .to(paths, { strokeDashoffset: 0, stagger: 0.09, duration: 0.6, ease: 'power2.out' }, 0.2);
    }
    if (i === 3) {
      tl.fromTo($('#chart-reveal rect', p), { attr: { width: 0 } }, { attr: { width: 560 }, duration: 1.6, ease: 'power3.inOut' })
        .from($$('.chart__labels text, .chart__dot', p), { autoAlpha: 0, x: -6, stagger: 0.08, duration: 0.6 }, '-=0.5');
    }
    return tl;
  }

  /* ---------------- Avvio ---------------- */
  function init() {
    const heroTitle = $('[data-hero-title]');

    if (reduced) {
      killLoader();
      staticScenario();
      return;
    }

    /* Intro: il marchio si compone, il sipario sale, l'hero entra */
    const heroSplit = SplitText.create(heroTitle, { type: 'lines', mask: 'lines', linesClass: 'line' });
    splits.push(heroSplit);
    gsap.set(heroSplit.lines, { yPercent: 110 });
    gsap.set('[data-hero-fade]', { autoAlpha: 0, y: 24 });
    gsap.set(chat, { autoAlpha: 0, y: 60, scale: 0.96, rotate: 1.5 });
    gsap.set('.engines', { autoAlpha: 0 });
    gsap.set(nav, { yPercent: -100 });

    const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
    if (loader) {
      intro
        .from('.loader__part > span', { yPercent: 115, stagger: 0.1, duration: 0.9 })
        .to('.loader__bar span', { scaleX: 1, duration: 1, ease: 'power3.inOut' }, 0)
        .to('.loader__part--ai > span', { scale: 1.08, duration: 0.25, yoyo: true, repeat: 1, ease: 'power2.inOut' }, 0.75)
        .to(loader, { yPercent: -100, duration: 1, ease: 'expo.inOut', onComplete: killLoader }, 1.15);
    }
    intro
      .to(heroSplit.lines, { yPercent: 0, stagger: 0.1, duration: 1.3 }, loader ? 1.55 : 0)
      .to('[data-hero-fade]', { autoAlpha: 1, y: 0, stagger: 0.1, duration: 1.1 }, '<0.35')
      .to(chat, { autoAlpha: 1, y: 0, scale: 1, rotate: 0, duration: 1.4 }, '<0.05')
      .to(nav, { yPercent: 0, duration: 1 }, '<0.1')
      .to('.engines', { autoAlpha: 1, duration: 1 }, '<0.2')
      .add(() => { gsap.set(nav, { clearProps: 'transform' }); playScenario(); });

    // Pausa la demo quando non è visibile
    ScrollTrigger.create({
      trigger: chat, start: 'top bottom', end: 'bottom top',
      onToggle: (self) => { if (chatTl) self.isActive ? chatTl.resume() : chatTl.pause(); },
    });

    /* Nastro degli assistenti: lineare, accelera con la velocità di scroll */
    const track = $('[data-marquee]');
    const list = $('.engines__list', track);
    track.appendChild(list.cloneNode(true)).setAttribute('aria-hidden', 'true');
    const marquee = gsap.to($$('.engines__list', track), { xPercent: -100, duration: 38, ease: 'none', repeat: -1 });
    ScrollTrigger.create({
      onUpdate: (self) => {
        const v = Math.min(Math.abs(self.getVelocity()) / 300, 5);
        gsap.to(marquee, { timeScale: 1 + v, duration: 0.25, overwrite: true, onComplete: () => gsap.to(marquee, { timeScale: 1, duration: 1.2 }) });
      },
    });

    /* Hero che si "dezooma" mentre la sezione scura sale sopra */
    gsap.timeline({
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', pin: true, pinSpacing: false, scrub: true },
    })
      .to('[data-hero-frame]', { scale: 0.86, borderRadius: 36, '--dim': 0.45, ease: 'none' }, 0)
      .to('.hero__grid', { yPercent: -8, ease: 'none' }, 0);

    /* Frase manifesto: parola per parola, legata allo scroll */
    const statement = $('[data-scrub-words]');
    const st = SplitText.create(statement, { type: 'words', wordsClass: 'word' });
    splits.push(st);
    gsap.fromTo(st.words, { opacity: 0.14 }, {
      opacity: 1, stagger: 0.1, ease: 'none',
      scrollTrigger: { trigger: statement, start: 'top 78%', end: 'bottom 42%', scrub: 0.6 },
    });

    /* Titoli e testi */
    $$('[data-reveal-lines]').forEach((el) => revealLines(el));
    $$('[data-reveal]').forEach((el) => gsap.from(el, {
      y: 28, autoAlpha: 0, duration: 1.1, scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    }));
    $$('[data-count]').forEach(countUp);
    gsap.from('.stat', { y: 40, autoAlpha: 0, stagger: 0.12, duration: 1.2, scrollTrigger: { trigger: '.stats', start: 'top 85%', once: true } });
    gsap.from('.kpi', { y: 40, autoAlpha: 0, stagger: 0.12, duration: 1.2, scrollTrigger: { trigger: '.results__kpis', start: 'top 85%', once: true } });
    gsap.from('[data-row]', { y: 24, autoAlpha: 0, stagger: 0.1, duration: 1, scrollTrigger: { trigger: '.table', start: 'top 82%', once: true } });
    gsap.from('.qa', { y: 20, autoAlpha: 0, stagger: 0.06, duration: 0.9, scrollTrigger: { trigger: '.faq__list', start: 'top 85%', once: true } });
    gsap.from('.form', { y: 50, autoAlpha: 0, duration: 1.3, scrollTrigger: { trigger: '.form', start: 'top 88%', once: true } });

    /* Footer: il marchio sale lettera per lettera */
    gsap.from('[data-footer-mark] span', {
      yPercent: 100, stagger: 0.08, ease: 'none',
      scrollTrigger: { trigger: '.footer', start: 'top 85%', end: 'bottom bottom', scrub: 0.8 },
    });

    const mm = gsap.matchMedia();

    /* Desktop: metodo fissato, le fasi si alternano con lo scroll */
    mm.add('(min-width: 1101px)', () => {
      root.classList.add('is-desktop-method');
      let current = -1;
      const progress = $('[data-method-progress]');
      const setStep = (i) => {
        if (i === current) return;
        const prev = current;
        current = i;
        steps.forEach((s, k) => s.classList.toggle('is-active', k === i));
        panels.forEach((p, k) => {
          if (k === prev) gsap.to(p, { autoAlpha: 0, y: -24, duration: 0.45, ease: 'power2.in', overwrite: true, onComplete: () => p.classList.remove('is-active') });
          if (k === i) {
            p.classList.add('is-active');
            gsap.fromTo(p, { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.9, delay: prev === -1 ? 0 : 0.25, overwrite: true });
            panelTimeline(k).delay(prev === -1 ? 0.1 : 0.35);
          }
        });
      };
      panels.forEach((p, k) => { if (k) gsap.set(p, { autoAlpha: 0 }); p.classList.remove('is-active'); });
      ScrollTrigger.create({
        trigger: '.method__grid', start: 'center center', end: '+=' + window.innerHeight * 3,
        pin: true, anticipatePin: 1,
        onEnter: () => setStep(0),
        onUpdate: (self) => {
          gsap.set(progress, { scaleX: 0.25 + self.progress * 0.75 });
          setStep(Math.min(3, Math.floor(self.progress * 4)));
        },
      });
      return () => {
        root.classList.remove('is-desktop-method');
        gsap.set(panels, { clearProps: 'all' });
        panels.forEach((p, k) => p.classList.toggle('is-active', k === 0));
        steps.forEach((s, k) => s.classList.toggle('is-active', k === 0));
      };
    });

    /* Mobile/tablet: ogni pannello si anima quando entra */
    mm.add('(max-width: 1100px)', () => {
      panels.forEach((p, k) => {
        const tl = panelTimeline(k).pause();
        ScrollTrigger.create({ trigger: p, start: 'top 80%', once: true, onEnter: () => tl.play() });
      });
    });

    /* Settori: scorrimento orizzontale fissato */
    mm.add('(min-width: 861px)', () => {
      const trackEl = $('[data-sectors-track]');
      const distance = () => Math.max(0, trackEl.scrollWidth - window.innerWidth);
      const tween = gsap.to(trackEl, {
        x: () => -distance(), ease: 'none',
        scrollTrigger: {
          trigger: '[data-sectors]', start: 'top top', end: () => '+=' + distance(),
          pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1,
        },
      });
      $$('.sector', trackEl).forEach((card, k) => {
        if (k < 3) return;
        gsap.from(card, {
          y: 80, rotate: 3, ease: 'none',
          scrollTrigger: { trigger: card, containerAnimation: tween, start: 'left 100%', end: 'left 60%', scrub: true },
        });
      });
      gsap.fromTo($$('.sector', trackEl).slice(0, 3), { y: 60, autoAlpha: 0 }, {
        y: 0, autoAlpha: 1, stagger: 0.1, duration: 1.2,
        scrollTrigger: { trigger: '.sectors', start: 'top 70%', toggleActions: 'play none none none' },
      });
    });

    /* Casi studio */
    $$('.case').forEach((c) => gsap.from(c.children, {
      y: 30, autoAlpha: 0, stagger: 0.08, duration: 1, scrollTrigger: { trigger: c, start: 'top 88%', once: true },
    }));

    document.fonts && document.fonts.ready.then(() => ScrollTrigger.refresh());
  }

  /* ---------------- FAQ: apertura morbida ---------------- */
  $$('.qa').forEach((d) => {
    const summary = $('summary', d);
    const body = $('.qa__body', d);
    summary.addEventListener('click', (e) => {
      if (reduced) return;
      e.preventDefault();
      if (d.open) {
        gsap.to(body, { height: 0, duration: 0.45, ease: 'power3.inOut', onComplete: () => { d.open = false; gsap.set(body, { clearProps: 'height' }); ScrollTrigger.refresh(); } });
      } else {
        d.open = true;
        gsap.fromTo(body, { height: 0 }, { height: 'auto', duration: 0.6, ease: 'expo.out', onComplete: () => ScrollTrigger.refresh() });
        gsap.fromTo($('p', body), { y: 10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, delay: 0.08 });
      }
    });
  });

  /* ---------------- Form ---------------- */
  // Senza backend il form prepara un'email. Per un invio diretto impostare data-endpoint
  // sul <form> (es. Formspree o un endpoint proprio): vedi DA-VERIFICARE.md.
  const form = $('[data-form]');
  const msg = $('[data-form-msg]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.classList.remove('is-error');
    let firstInvalid = null;
    $$('input[required]', form).forEach((input) => {
      let ok = input.value.trim() !== '';
      if (ok && input.type === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim());
      input.setAttribute('aria-invalid', ok ? 'false' : 'true');
      if (!ok && !firstInvalid) firstInvalid = input;
    });
    if (firstInvalid) {
      msg.textContent = firstInvalid.type === 'email' && firstInvalid.value
        ? 'Controlla l\'indirizzo email: sembra incompleto.'
        : 'Compila tutti i campi per ricevere l\'analisi.';
      msg.classList.add('is-error');
      firstInvalid.focus();
      if (!reduced) gsap.fromTo(firstInvalid, { x: -6 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
      return;
    }
    const data = Object.fromEntries(new FormData(form));
    const endpoint = form.dataset.endpoint;
    if (endpoint) {
      try {
        const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
        if (!res.ok) throw new Error(res.status);
        form.reset();
        msg.textContent = 'Richiesta inviata. Ti scriviamo entro 48 ore con la tua analisi.';
      } catch (err) {
        msg.textContent = 'Invio non riuscito. Riprova o scrivici a info@traice.it.';
        msg.classList.add('is-error');
      }
      return;
    }
    const body = `Nome: ${data.nome}\nEmail: ${data.email}\nSito: ${data.sito}\nSettore: ${data.settore}`;
    window.location.href = `mailto:info@traice.it?subject=${encodeURIComponent('Richiesta analisi gratuita TrAIce')}&body=${encodeURIComponent(body)}`;
    msg.textContent = 'Stiamo aprendo la tua email con la richiesta già compilata.';
  });

  /* Avvio dopo il caricamento dei font, così SplitText misura le righe giuste */
  let started = false;
  const start = () => { if (started) return; started = true; init(); updateNav(); };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(start);
    setTimeout(start, 1500);
  } else {
    start();
  }
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
