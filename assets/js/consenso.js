/* TrAIce: consenso ai cookie e pixel di OpenAI Ads (Luca, 9/12/2026).
   Il pixel serve solo a sapere se le pubblicità su ChatGPT portano richieste di analisi.
   Parte SOLO se la persona accetta: prima non si carica niente di OpenAI.
   La scelta resta nel browser (localStorage «traice:cookie» = si / no) e si cambia da «Preferenze cookie» nel piede.
   Il sito segnala la richiesta inviata con window.traiceLead() (main.js, quando il modulo è partito davvero).
   Per provare il pixel con i messaggi di controllo: aprire una pagina con ?pixel-test. */
(function () {
  'use strict';
  var PIXEL = '483mbfzV6u5FViGJP7jhvQ';
  var KEY = 'traice:cookie';
  var store = {
    get: function () { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    set: function (v) { try { localStorage.setItem(KEY, v); } catch (e) { /* niente */ } },
  };
  var test = false;
  try {
    if (/[?&]pixel-test\b/.test(location.search)) sessionStorage.setItem('traice:pixel-test', '1');
    test = !!sessionStorage.getItem('traice:pixel-test');
  } catch (e) { test = false; }

  var caricato = false;
  function caricaPixel() {
    if (caricato) return;
    caricato = true;
    (function (w, d, s, u) {
      if (w.oaiq) return;
      var q = function () { q.q.push(arguments); };
      q.q = []; w.oaiq = q;
      var j = d.createElement(s); j.async = 1; j.src = u;
      var f = d.getElementsByTagName(s)[0];
      f.parentNode.insertBefore(j, f);
    })(window, document, 'script', 'https://bzrcdn.openai.com/sdk/oaiq.min.js');
    window.oaiq('init', { pixelId: PIXEL, debug: test });
  }

  /* chiamata da main.js quando la richiesta di analisi è stata inviata */
  window.traiceLead = function () {
    if (caricato && window.oaiq) window.oaiq('measure', 'lead_created', { type: 'customer_action' });
  };

  var css = [
    '.cc{position:fixed;left:16px;bottom:16px;z-index:400;max-width:430px;background:#1E1F22;color:#FAF6EE;border-radius:22px;padding:20px 20px 18px;',
    'font-family:"Archivo",system-ui,sans-serif;font-size:15px;line-height:1.45;box-shadow:0 18px 50px rgba(0,0,0,.45);',
    'opacity:0;transform:translateY(24px);transition:opacity .5s ease,transform .7s cubic-bezier(.16,1,.3,1)}',
    '.cc.is-in{opacity:1;transform:none}',
    '.cc__t{font-weight:800;font-stretch:70%;text-transform:uppercase;font-size:22px;line-height:1;margin:0 0 8px;letter-spacing:.01em}',
    '.cc p{margin:0;color:rgba(250,246,238,.78)}',
    '.cc a{color:#FAF6EE;text-decoration:underline;text-underline-offset:3px}',
    '.cc__b{display:flex;gap:10px;margin-top:16px}',
    '.cc__b button{flex:1;font:inherit;font-weight:650;font-size:15px;border:0;border-radius:999px;padding:12px 16px;cursor:pointer;transition:transform .4s cubic-bezier(.34,1.56,.64,1),background-color .25s ease,color .25s ease}',
    '.cc__si{background:#0046FD;color:#FAF6EE}',
    '.cc__no{background:transparent;color:#FAF6EE;box-shadow:inset 0 0 0 1.5px #FAF6EE}',
    '@media (hover:hover){.cc__b button:hover{transform:scale(1.04)}.cc__no:hover{background:#FAF6EE;color:#0A0B0B}.cc__si:hover{background:#3D6BFF}}',
    '.cc__b button:focus-visible{outline:2px solid #3D6BFF;outline-offset:3px}',
    '@media (max-width:600px){.cc{left:10px;right:10px;bottom:10px;max-width:none}}',
    '@media (prefers-reduced-motion:reduce){.cc{transition:opacity .3s ease;transform:none}}',
  ].join('');

  var box = null;
  function chiudi() {
    if (!box) return;
    var b = box; box = null;
    b.classList.remove('is-in');
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 600);
  }
  function scegli(v) {
    store.set(v);
    if (v === 'si') caricaPixel();
    /* chi ritira il consenso con il pixel già partito: ricaricando la pagina il pixel non c'è più */
    else if (caricato) { location.reload(); return; }
    chiudi();
  }
  function mostra() {
    if (box) return;
    if (!document.getElementById('cc-stile')) {
      var st = document.createElement('style'); st.id = 'cc-stile'; st.textContent = css;
      document.head.appendChild(st);
    }
    box = document.createElement('div');
    box.className = 'cc';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Preferenze cookie');
    box.innerHTML = '<p class="cc__t">Cookie</p>'
      + '<p>Usiamo un pixel di OpenAI solo per sapere se le nostre pubblicità su ChatGPT portano richieste di analisi. '
      + 'Parte solo se accetti, e puoi cambiare idea quando vuoi da «Preferenze cookie» in fondo alla pagina. '
      + '<a href="/privacy/#cookie">Privacy</a></p>'
      + '<div class="cc__b"><button type="button" class="cc__no">No, grazie</button><button type="button" class="cc__si">Accetto</button></div>';
    document.body.appendChild(box);
    box.querySelector('.cc__si').addEventListener('click', function () { scegli('si'); });
    box.querySelector('.cc__no').addEventListener('click', function () { scegli('no'); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (box) box.classList.add('is-in'); }); });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-cookie]');
    if (!a) return;
    e.preventDefault();
    mostra();
  });

  var scelta = store.get();
  if (scelta === 'si') caricaPixel();
  else if (scelta !== 'no') setTimeout(mostra, 1400);
})();
