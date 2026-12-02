/* Scheda cliente TrAIce: sei capitoli, un filo che avanza, bozza salvata sul dispositivo. */
(function () {
  var form = document.getElementById('scheda');
  var pages = [].slice.call(form.querySelectorAll('.page'));
  var rail = form.querySelector('[data-rail]');
  var fill = form.querySelector('.rail__fill');
  var bg = form.querySelector('.rail__bg');
  var svg = form.querySelector('.rail__thread');
  var prev = form.querySelector('[data-prev]');
  var next = form.querySelector('[data-next]');
  var send = form.querySelector('[data-send]');
  var msg = document.getElementById('msg');
  var save = document.querySelector('[data-save]');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY = 'traice-scheda';
  var current = 0;
  var seen = {};

  /* capitoli nella colonna */
  pages.forEach(function (p, i) {
    var li = document.createElement('li');
    var b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = '<b>' + String(i + 1).padStart(2, '0') + '</b><span></span>';
    b.querySelector('span').textContent = p.dataset.title;
    b.addEventListener('click', function () { show(i); });
    li.appendChild(b);
    rail.appendChild(li);
    p.querySelector('.page__head').setAttribute('tabindex', '-1');
  });
  var steps = [].slice.call(rail.querySelectorAll('button'));

  /* il filo: scende ondeggiando lungo i capitoli e si colora fino a quello aperto */
  var len = 0;
  function drawThread() {
    var h = svg.getBoundingClientRect().height;
    if (!h) return;
    svg.setAttribute('viewBox', '0 0 60 ' + h);
    var n = pages.length;
    var d = 'M 26 0';
    for (var i = 0; i < n; i++) {
      var y = ((i + 0.5) / n) * h;
      var x = i % 2 ? 40 : 14;
      d += ' S ' + x + ' ' + (y - h / n / 3) + ' 26 ' + y;
    }
    d += ' S 26 ' + (h - 10) + ' 26 ' + h;
    bg.setAttribute('d', d);
    fill.setAttribute('d', d);
    len = fill.getTotalLength();
    fill.style.strokeDasharray = len + ' ' + len;
    paintThread();
  }
  function lengthAtY(y) {
    var lo = 0; var hi = len;
    for (var k = 0; k < 24; k++) { var mid = (lo + hi) / 2; if (fill.getPointAtLength(mid).y < y) lo = mid; else hi = mid; }
    return lo;
  }
  function paintThread() {
    if (!len) return;
    var btn = steps[current];
    var sr = svg.getBoundingClientRect();
    var br = btn.getBoundingClientRect();
    var y = br.top + br.height / 2 - sr.top;
    fill.style.strokeDashoffset = len - lengthAtY(y);
  }

  function show(i, focus) {
    if (i < 0 || i >= pages.length) return;
    seen[current] = true;
    current = i;
    pages.forEach(function (p, k) {
      p.hidden = k !== i;
      p.classList.remove('is-in');
    });
    void pages[i].offsetWidth;
    pages[i].classList.add('is-in');
    steps.forEach(function (b, k) {
      b.classList.toggle('is-current', k === i);
      b.classList.toggle('is-done', k !== i && !!seen[k]);
      if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    prev.hidden = i === 0;
    next.hidden = i === pages.length - 1;
    send.hidden = i !== pages.length - 1;
    msg.textContent = '';
    paintThread();
    pages[i].querySelectorAll('textarea').forEach(grow);
    if (focus !== false) {
      var top = form.getBoundingClientRect().top + window.scrollY;
      if (window.scrollY > top) window.scrollTo({ top: top, behavior: reduced ? 'auto' : 'smooth' });
      pages[i].querySelector('.page__head').focus({ preventScroll: true });
    }
  }
  prev.addEventListener('click', function () { show(current - 1); });
  next.addEventListener('click', function () { show(current + 1); });

  /* le righe dei testi si allungano mentre si scrive */
  function grow(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
  form.addEventListener('input', function (e) { if (e.target.tagName === 'TEXTAREA') grow(e.target); });

  /* Invio in un campo di testo: passa al campo dopo, non invia la scheda */
  form.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox' || e.target.type === 'radio') return;
    e.preventDefault();
    var fields = [].slice.call(pages[current].querySelectorAll('input:not([type=hidden]), textarea'));
    var k = fields.indexOf(e.target);
    if (k >= 0 && k < fields.length - 1) fields[k + 1].focus(); else if (current < pages.length - 1) show(current + 1);
  });

  /* bozza salvata sul dispositivo */
  function setSaved(text) { save.textContent = text; save.classList.add('is-saved'); }
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    var any = false;
    Object.keys(saved).forEach(function (k) {
      var el = form.elements[k];
      if (!el || k.charAt(0) === '_') return;
      any = true;
      if (el.length && el[0] && el[0].type === 'radio') [].forEach.call(el, function (r) { r.checked = r.value === saved[k]; });
      else if (el.type === 'checkbox') el.checked = !!saved[k];
      else el.value = saved[k];
    });
    if (any) setSaved('Bozza ripresa');
  } catch (e) {}
  var timer;
  form.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      var d = {};
      new FormData(form).forEach(function (v, k) { if (k.charAt(0) !== '_') d[k] = v; });
      try {
        localStorage.setItem(KEY, JSON.stringify(d));
        setSaved('Bozza salvata alle ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }));
      } catch (e) {}
    }, 400);
  });
  form.addEventListener('change', function (e) {
    if (e.target.type === 'radio') { var g = e.target.closest('.chips'); if (g) g.removeAttribute('aria-invalid'); }
    if (e.target.getAttribute('aria-invalid') === 'true') e.target.setAttribute('aria-invalid', 'false');
  });

  /* invio */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var first = null;
    [].forEach.call(form.querySelectorAll('[required]'), function (el) {
      var ok;
      if (el.type === 'radio') {
        ok = !!form.querySelector('input[name="' + el.name + '"]:checked');
        el.closest('.chips').setAttribute('aria-invalid', ok ? 'false' : 'true');
      } else {
        ok = el.type === 'checkbox' ? el.checked : el.value.trim() !== '';
        if (ok && el.type === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim());
        el.setAttribute('aria-invalid', ok ? 'false' : 'true');
      }
      if (!ok && !first) first = el;
    });
    if (first) {
      var page = pages.indexOf(first.closest('.page'));
      if (page !== current) show(page, false);
      msg.textContent = first.type === 'checkbox' ? 'Serve la conferma qui sopra.' : 'Manca qualcosa in "' + pages[page].dataset.title + '": completa le righe in rosso.';
      first.focus();
      return;
    }
    var data = {};
    new FormData(form).forEach(function (v, k) { if (String(v).trim() !== '' || k.charAt(0) === '_') data[k] = v; });
    send.disabled = true; send.textContent = 'Invio in corso...';
    msg.textContent = '';
    fetch(form.dataset.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (o) { if (!r.ok || String(o.success) !== 'true') throw new Error(o.message || r.status); }); })
      .then(function () {
        clearTimeout(timer); // niente bozza salvata dopo l'invio
        try { localStorage.removeItem(KEY); } catch (err) {}
        finish();
      })
      .catch(function () {
        msg.textContent = 'Invio non riuscito. Riprova tra poco: quello che hai scritto resta salvato su questo dispositivo.';
      })
      .finally(function () { send.disabled = false; send.textContent = 'Invia la scheda'; });
  });

  function finish() {
    var intro = document.querySelector('.intro');
    var done = document.querySelector('.done');
    form.hidden = true;
    intro.hidden = true;
    save.textContent = 'Scheda inviata';
    done.hidden = false;
    window.scrollTo(0, 0);
    var path = done.querySelector('path');
    var l = path.getTotalLength();
    if (!reduced) {
      path.style.strokeDasharray = l + ' ' + l;
      path.style.strokeDashoffset = l;
      path.getBoundingClientRect();
      path.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.65,0,.35,1)';
      path.style.strokeDashoffset = 0;
    }
    done.querySelector('.done__title').focus({ preventScroll: true });
  }

  window.addEventListener('resize', drawThread);
  document.fonts && document.fonts.ready.then(drawThread);
  drawThread();
  show(0, false);
})();
