/* TrAIce: conta le visite al sito (Luca, 7/12/2026). Niente cookie, niente indirizzo IP, niente dati personali:
   per ogni pagina vista manda solo la pagina, da dove arriva la visita, se è l'inizio della visita e se è un telefono.
   Le legge solo il team, nel gestionale (pagina «Sito»). Chi apre traice.it/?io una volta non viene più contato
   su quel browser (per noi due); traice.it/?io=no lo riattiva. */
(function () {
  try {
    var U = 'https://qpqiiqpkfgqnlagehfvc.supabase.co/rest/v1/rpc/conta_visita';
    var K = 'sb_publishable_MMM5ieWd_kzKO3fAuGMm9A_FiN41C8z';
    var q = new URLSearchParams(location.search);
    if (q.has('io')) {
      if (q.get('io') === 'no') localStorage.removeItem('traice:io'); else localStorage.setItem('traice:io', '1');
    }
    if (localStorage.getItem('traice:io') || navigator.webdriver) return;
    if (!/(^|\.)traice\.it$/.test(location.hostname)) return;

    var ref = '';
    try { ref = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { ref = ''; }
    var interno = /(^|\.)traice\.it$/.test(ref);
    var FONTI = [
      /* le app del telefono mandano il nome del pacchetto (es. com.openai.chatgpt) invece del sito */
      ['chatgpt', /^com\.openai\.chatgpt$/], ['email', /^com\.(google\.android\.gm|microsoft\.office\.outlook|yahoo\.mobile\.client\.android\.mail)$/],
      ['google', /^com\.google\.android\.(googlequicksearchbox|gms)$/], ['linkedin', /^com\.linkedin\.android$/],
      ['instagram', /^com\.instagram\.android$/], ['facebook', /^com\.facebook\.(katana|orca)$/], ['whatsapp', /^com\.whatsapp(\.w4b)?$/],
      ['email', /^(mail\.google\.com|outlook\.(live|office|office365)\.com|mail\.yahoo\.com|webmail\.|posta\.|mail\.libero\.it|mail\.virgilio\.it)/],
      ['chatgpt', /(^|\.)(chatgpt\.com|openai\.com)$/], ['perplexity', /(^|\.)perplexity\.ai$/], ['gemini', /^(gemini|bard)\.google\.com$/],
      ['claude', /(^|\.)claude\.ai$/], ['copilot', /(^|\.)copilot\.(microsoft\.com|cloud\.microsoft)$/], ['deepseek', /(^|\.)deepseek\.com$/],
      ['grok', /(^|\.)grok\.com$/], ['mistral', /(^|\.)mistral\.ai$/],
      ['google', /(^|\.)google\.[a-z.]+$/], ['bing', /(^|\.)bing\.com$/], ['duckduckgo', /(^|\.)duckduckgo\.com$/], ['ecosia', /(^|\.)ecosia\.org$/],
      ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/], ['instagram', /(^|\.)instagram\.com$/], ['facebook', /(^|\.)(facebook\.com|fb\.me)$/],
      ['tiktok', /(^|\.)tiktok\.com$/], ['x', /^(t\.co|x\.com|twitter\.com)$/], ['whatsapp', /(^|\.)whatsapp\.(com|net)$/]
    ];
    var fonte = (q.get('utm_source') || '').toLowerCase().replace(/[^a-z0-9 ._-]/g, '').slice(0, 40);
    if (!fonte && ref && !interno) {
      for (var i = 0; i < FONTI.length && !fonte; i++) if (FONTI[i][1].test(ref)) fonte = FONTI[i][0];
      if (!fonte) fonte = 'altro sito';
    }
    var S = 'traice:visita';
    var prima = !sessionStorage.getItem(S);
    if (!fonte) fonte = sessionStorage.getItem(S) || 'diretto';
    if (prima || (ref && !interno)) sessionStorage.setItem(S, fonte);

    var corpo = JSON.stringify({
      p_path: (location.pathname.replace(/index\.html$/, '') || '/').slice(0, 200),
      p_source: fonte,
      p_ref: ref && !interno ? ref.slice(0, 100) : null,
      p_new: prima,
      p_mobile: matchMedia('(max-width: 760px)').matches
    });
    fetch(U, { method: 'POST', keepalive: true, headers: { apikey: K, 'Content-Type': 'application/json' }, body: corpo }).catch(function () {});
  } catch (e) { /* il contatore non deve mai rompere la pagina */ }
})();
