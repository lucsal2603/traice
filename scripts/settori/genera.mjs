/* TrAIce: crea le pagine dei settori (geo-hotel/, geo-dentisti/...) dai testi in dati.json,
   con la grafica della home (Luca, 7/12/2026). Uso: node scripts/settori/genera.mjs
   Per cambiare un testo si cambia dati.json e si rilancia; per cambiare la grafica si cambiano
   questo file, assets/css/settore.css e assets/js/main.js (la linea blu e le animazioni sono le stesse della home). */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const V = '20261209b';
const DATI = JSON.parse(readFileSync(join(ROOT, 'scripts/settori/dati.json'), 'utf8'));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* il titolo ha già <em>: si lascia passare solo quello */
const conEm = (s) => esc(s).replace(/&lt;(\/?)em&gt;/g, '<$1em>');
const AI = {
  chatgpt: ['openai.svg', 'ChatGPT'], gemini: ['gemini-color.svg', 'Gemini'], perplexity: ['perplexity-color.svg', 'Perplexity'],
  claude: ['claude-color.svg', 'Claude'], copilot: ['copilot-color.svg', 'Copilot'], grok: ['grok.svg', 'Grok'],
};
/* le icone dei quattro passi, le stesse dei servizi in home */
const ICONE = [
  '<circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="8"/><path d="M24 24 36 12"/>',
  '<path d="M13 7h16l8 8v26H13z"/><path d="M29 7v8h8M19 24h12M19 31h12"/>',
  '<path d="M9 20v8h6l14 9V11l-14 9z"/><path d="M35 18c2 2 2 10 0 12M39 14c4 4 4 16 0 20"/>',
  '<path d="M8 40h32"/><path d="M12 34V24M20 34V16M28 34V20M36 34V9"/>',
];
const POSTI = ['40%', '6%', '34%', '12%'];
const COLORI = ['blue', 'ink', 'pale', 'sand', 'deep', 'ink'];
const freccia = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';

/* il titolo del passo con l'icona dopo la prima parola (dopo la seconda se la prima è corta: «Ti mostriamo») */
function titoloPasso(t, i) {
  const w = t.split(' ');
  const k = w.length > 1 && w[0].length <= 2 ? 2 : 1;
  const icona = `<span class="svc__icon" aria-hidden="true"><svg viewBox="0 0 48 48">${ICONE[i % ICONE.length]}</svg></span>`;
  const dopo = w.slice(k).join(' ');
  return `<span>${esc(w.slice(0, k).join(' '))}</span>\n            ${icona}${dopo ? `\n            <span>${esc(dopo)}</span>` : ''}`;
}

function pagina(d) {
  const [logo, nomeAi] = AI[d.ai] || AI.chatgpt;
  const altri = DATI.filter((x) => x.slug !== d.slug);
  const corto = d.nome.replace(/^GEO per /, '');
  const url = `https://traice.it/${d.slug}/`;
  const faq = d.faq.map(([q, a], i) => `
        <div class="q${i === 0 ? ' is-open' : ''}">
          <button class="q__btn" type="button" aria-expanded="${i === 0}" aria-controls="a${i + 1}" id="q${i + 1}">${esc(q)}</button>
          <div class="q__ans" id="a${i + 1}" role="region" aria-labelledby="q${i + 1}"${i === 0 ? '' : ' hidden'}><div class="answer"><p>${esc(a)}</p><span class="answer__av" aria-hidden="true">AI</span></div></div>
        </div>`).join('');
  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(d.title)}</title>
  <meta name="description" content="${esc(d.description)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(d.title)}">
  <meta property="og:description" content="${esc(d.description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="https://traice.it/assets/img/traice-a.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="1200">
  <meta property="og:locale" content="it_IT">
  <meta property="og:site_name" content="TrAIce">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <meta name="theme-color" content="#0A0B0B">
  <link rel="icon" href="../assets/img/favicon.ico" sizes="48x48">
  <link rel="icon" href="../assets/img/favicon-96.png" type="image/png" sizes="96x96">
  <link rel="icon" href="../assets/img/favicon-192.png" type="image/png" sizes="192x192">
  <link rel="apple-touch-icon" href="../assets/img/apple-touch-icon.png">
  <link rel="preload" href="../assets/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="../assets/css/style.css?v=${V}">
  <link rel="stylesheet" href="../assets/css/settore.css?v=${V}">
${d.jsonld.map((j) => `  <script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
  <script>document.documentElement.classList.add('js');</script>
</head>
<body>
  <a class="skip" href="#contenuto">Vai al contenuto</a>

  <header class="nav" data-nav>
    <nav class="nav__left" aria-label="Principale">
      <a class="chip" href="#domande">Le domande</a>
      <a class="chip" href="#metodo">Cosa facciamo</a>
      <a class="chip" href="#settori">Altri settori</a>
    </nav>
    <a class="nav__logo" href="../" aria-label="TrAIce, pagina principale">Tr<span>AI</span>ce</a>
    <div class="nav__right">
      <p class="nav__hours">Lunedì–Venerdì<br>9:00–18:00</p>
      <a class="btn btn--dark" href="#contatti" data-elastic><span class="btn__label">Parliamone</span></a>
      <button class="nav__toggle" type="button" aria-expanded="false" aria-controls="menu" aria-label="Apri il menu">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="l1" d="M3 8h18"/><path class="l2" d="M3 16h18"/></svg>
      </button>
    </div>
  </header>

  <div class="menu" id="menu" hidden>
    <nav aria-label="Menu mobile">
      <a href="#domande">Le domande</a>
      <a href="#metodo">Cosa facciamo</a>
      <a href="#settori">Settori</a>
      <a href="#contatti">Contatti</a>
    </nav>
  </div>

  <main id="contenuto" tabindex="-1">

    <section class="hero s-hero" id="top">
      <svg class="ribbon ribbon--hero" data-ribbon="hero" aria-hidden="true"><path/></svg>
      <div class="hero__inner">
        <p class="s-crumbs" data-hero-fade><a href="../">TrAIce</a> / ${esc(d.nome)}</p>
        <h1 class="s-hero__title" data-reveal-lines>${conEm(d.h1)}</h1>
        <span class="sticker sticker--s1" data-sticker>${esc(d.nome)}</span>
        <span class="sticker sticker--s2" data-sticker>Analisi gratuita</span>
        <span class="sticker sticker--s3" data-sticker>Solo dati veri</span>
        <p class="hero__lead" data-hero-fade>${esc(d.lead)}</p>
        <div class="hero__actions" data-hero-fade>
          <a class="btn" href="#contatti" data-elastic><span class="btn__label">Richiedi l'analisi gratuita</span></a>
          <a class="btn btn--ghost" href="#metodo" data-elastic><span class="btn__label">Cosa facciamo</span></a>
        </div>
      </div>
      <div class="s-hero__space" aria-hidden="true"></div>
    </section>

    <section class="band" aria-label="Fatti trovare, fatti scegliere, fatti citare">
      <svg class="band__svg" viewBox="0 0 1440 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <path id="band-path" d="M-200,300 C 200,300 420,120 760,110 S 1300,190 1700,40"/>
        </defs>
        <use href="#band-path" class="band__stroke"/>
        <text class="band__text" dy="0.34em"><textPath href="#band-path" startOffset="0%" data-band-text>${'FATTI TROVARE &#160;/&#160; FATTI SCEGLIERE &#160;/&#160; FATTI CITARE &#160;/&#160; '.repeat(4).trim()}</textPath></text>
      </svg>
    </section>

    <section class="s-chat" aria-label="${esc(d.ask.chi)}">
      <svg class="ribbon ribbon--chat" data-ribbon="chat" aria-hidden="true"><path/></svg>
      <div class="s-chat__card" data-chat>
        <img class="s-chat__logo" src="../assets/img/ai/${logo}" alt="" width="110" height="110">
        <p class="s-chat__chi">${esc(d.ask.chi)}</p>
        <p class="bubble bubble--q">${esc(d.ask.q)}</p>
        <p class="bubble bubble--a"><img src="../assets/img/ai/${logo}" alt="${esc(nomeAi)}" width="22" height="22">Tra quelli che ti consiglio c'è <b>${esc(d.risposta)}</b>…</p>
      </div>
      <p class="s-chat__nota">${esc(d.ask.nota)}</p>
    </section>

    <section class="s-sec" id="domande" aria-labelledby="domande-titolo">
      <div class="s-head">
        <p class="label">Le domande vere</p>
        <div>
          <h2 class="display" id="domande-titolo" data-reveal-lines>${esc(d.domande.titolo)}</h2>
          <p class="s-intro">${esc(d.domande.intro)}</p>
        </div>
      </div>
      <ul class="s-asks">
${d.domande.lista.map((q) => `        <li data-ask><p class="bubble bubble--q">${esc(q)}</p></li>`).join('\n')}
      </ul>
      <p class="s-end" data-fill>${esc(d.domande.chiusura)}</p>
    </section>

    <section class="s-sec" aria-labelledby="guarda-titolo">
      <div class="s-head">
        <p class="label">Cosa conta</p>
        <h2 class="display" id="guarda-titolo" data-reveal-lines>${esc(d.guarda.titolo)}</h2>
      </div>
      <ul class="s-look">
${d.guarda.voci.map(([t, x], i) => `        <li class="look look--${COLORI[i % COLORI.length]}" data-look><h3>${esc(t)}</h3><p>${esc(x.replace(/^./, (c) => c.toUpperCase()))}</p></li>`).join('\n')}
      </ul>${d.guarda.nota ? `\n      <p class="s-note"><b>Da sapere</b>${esc(d.guarda.nota)}</p>` : ''}
    </section>

    <section class="services" id="metodo" aria-labelledby="metodo-titolo">
      <div class="services__head">
        <p class="label">Cosa facciamo</p>
        <h2 class="display" id="metodo-titolo" data-reveal-lines>${esc(d.facciamo.titolo)}</h2>
      </div>
      <div class="snake" data-snake>
        <svg class="ribbon ribbon--snake" data-ribbon="snake" aria-hidden="true"><path class="ribbon__main"/></svg>
${d.facciamo.passi.map(([t, x], i) => `
        <article class="svc" style="--x:${POSTI[i % POSTI.length]}" data-svc${i === 1 ? ' data-far' : ''}>
          <h3 class="svc__title">${titoloPasso(t, i)}</h3>
          <p class="pill">${esc(x)}</p>
        </article>`).join('\n')}
      </div>${d.facciamo.nota ? `\n      <p class="s-note"><b>Le regole che rispettiamo</b>${esc(d.facciamo.nota)}</p>` : ''}
    </section>

    <section class="faq" id="faq" aria-labelledby="faq-titolo">
      <div class="faq__head">
        <p class="label">Domande frequenti</p>
        <h2 class="display" id="faq-titolo" data-reveal-lines>Cose che potresti chiederci</h2>
      </div>
      <div class="faq__chat" data-faq>${faq}
      </div>
    </section>

    <section class="s-sec" id="settori" aria-labelledby="settori-titolo">
      <div class="s-head">
        <p class="label">Per chi lavoriamo</p>
        <h2 class="display" id="settori-titolo" data-reveal-lines>Altri settori</h2>
      </div>
      <nav class="s-more" aria-label="Altri settori">
${altri.map((x) => `        <a class="s-more__item" href="../${x.slug}/" data-more><span class="s-more__name">${esc(x.nome.replace(/^GEO per /, ''))}</span><span class="s-more__what">${esc(x.breve.replace(/^./, (c) => c.toUpperCase()))}.</span><span class="s-more__go">${freccia}</span></a>`).join('\n')}
      </nav>
    </section>

    <section class="bridge" aria-label="Parliamone">
      <p class="bridge__text display display--blue" data-reveal-lines>Partiamo da cosa dicono oggi di te.</p>
      <span class="sticker sticker--g" data-pop>Senza impegno</span>
      <span class="sticker sticker--h" data-pop>Risposta in 48 ore</span>
      <span class="sticker sticker--i" data-pop>Solo dati veri</span>
    </section>
  </main>

  <footer class="footer" id="contatti">
    <svg class="footer__loops" data-ribbon="footer" aria-hidden="true"><path/></svg>
    <div class="footer__top">
      <div class="footer__intro">
        <h2 class="footer__title">Ok, basta leggere.<br>Parliamone.</h2>
        <p class="footer__lead">Richiedi l'analisi gratuita: entro 48 ore ti mandiamo un report su come ti vedono oggi ChatGPT, Gemini, Perplexity, Grok, Claude e le altre AI, e chi consigliano al posto tuo.</p>
        <div class="footer__contact">
          <p class="footer__small">Scrivici</p>
          <a href="mailto:info@traice.it">info@traice.it</a>
        </div>
      </div>

      <form class="form" data-form data-endpoint="https://formsubmit.co/ajax/info@traice.it" novalidate>
        <input type="hidden" name="_subject" value="Nuova richiesta di analisi gratuita dal sito TrAIce (${esc(corto)})">
        <input type="hidden" name="_template" value="table">
        <input type="hidden" name="pagina" value="${esc(d.nome)}">
        <div class="hp" aria-hidden="true"><label for="f-hp">Non compilare</label><input id="f-hp" type="text" name="_honey" tabindex="-1" autocomplete="off"></div>
        <div class="field"><label for="f-name">Nome e cognome</label><input id="f-name" name="nome" type="text" autocomplete="name" required></div>
        <div class="field"><label for="f-email">Email aziendale</label><input id="f-email" name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="f-site">Sito web dell'azienda</label><input id="f-site" name="sito" type="text" inputmode="url" placeholder="www.tuaazienda.it" required></div>
        <button class="btn btn--cream btn--wide" type="submit" data-elastic><span class="btn__label">Richiedi l'analisi gratuita</span></button>
        <p class="form__msg" data-form-msg role="status" aria-live="polite"></p>
        <p class="form__note">Usiamo questi dati solo per rispondere alla tua richiesta. <a href="../privacy/">Informativa privacy</a>.</p>
      </form>
    </div>

    <div class="footer__mid">
      <p class="footer__small">&copy; 2026 TrAIce, agenzia GEO italiana</p>
      <nav class="footer__nav" aria-label="Footer">
        <a href="../">Home</a><a href="../#servizi">Servizi</a>${DATI.map((x) => `<a href="../${x.slug}/"${x.slug === d.slug ? ' aria-current="page"' : ''}>${esc(x.nome.replace('GEO per palestre e centri benessere', 'GEO per palestre').replace('GEO per studi professionali', 'GEO per studi'))}</a>`).join('')}<a href="../privacy/">Privacy</a><a href="#cookie" data-cookie>Preferenze cookie</a><a href="https://www.linkedin.com/in/traice-ai-85485b453" rel="me noopener" target="_blank">LinkedIn</a>
      </nav>
      <p class="footer__small">Fatto a mano in Italia.<br>Pensato per le macchine.</p>
    </div>

    <p class="footer__mark" aria-hidden="true" data-footer-mark><span>Tr</span><span class="is-ai">AI</span><span>ce</span></p>
  </footer>

  <script src="../assets/vendor/gsap.min.js"></script>
  <script src="../assets/vendor/ScrollTrigger.min.js"></script>
  <script src="../assets/vendor/SplitText.min.js"></script>
  <script src="../assets/vendor/lenis.min.js"></script>
  <script src="../assets/js/main.js?v=${V}"></script>
  <script src="/assets/js/visite.js" defer></script>
  <script src="/assets/js/consenso.js?v=${V}" defer></script>
</body>
</html>
`;
}

for (const d of DATI) {
  writeFileSync(join(ROOT, d.slug, 'index.html'), pagina(d));
  console.log(`${d.slug}/index.html`);
}
