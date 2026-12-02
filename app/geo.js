/* TrAIce Gestionale: editor della configurazione GEO di un cliente.
   Genera il file tag/sites/<id>.json letto da tag, plugin WordPress e worker,
   senza scrivere JSON a mano. Se il file esiste già lo carica e conserva
   le parti che l'editor non gestisce (altre pagine, sostituzioni, ecc.). */
import { esc, dayKey } from './calc.js';
import { SUPABASE_URL } from './config.js?v=20261202j';

// Tipo schema.org consigliato per ogni settore
const TYPES = [
  ['Hotel', 'Hotel'], ['BedAndBreakfast', 'B&B'], ['Resort', 'Resort'], ['Restaurant', 'Ristorante'], ['Winery', 'Cantina'],
  ['LegalService', 'Studio legale'], ['AccountingService', 'Commercialista'], ['ProfessionalService', 'Studio professionale'],
  ['MedicalClinic', 'Clinica / poliambulatorio'], ['Dentist', 'Studio dentistico'], ['Store', 'Negozio / e-commerce'],
  ['Organization', 'Azienda (B2B)'], ['RealEstateAgent', 'Agenzia immobiliare'], ['LocalBusiness', 'Attività locale (generica)'],
];
const SECTOR_TYPE = { Hospitality: 'Hotel', 'Studi professionali': 'ProfessionalService', 'Sanità privata': 'MedicalClinic', 'E-commerce': 'Store', 'Industria e B2B': 'Organization', 'Food & wine': 'Winery', 'Real estate': 'RealEstateAgent' };
const UPLOAD_URL = 'https://github.com/lucsal2603/traice/upload/main/tag/sites';

const val = (f, n) => (f.elements[n] ? f.elements[n].value.trim() : '');

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
}

/** Dai campi del modulo alla configurazione (sopra a quella esistente). */
export function buildConfig(base, slug, f, faq) {
  const cfg = JSON.parse(JSON.stringify(base || {}));
  cfg.version = 1;
  cfg.site = slug;
  cfg.updatedAt = dayKey(Date.now());
  // il tag segnala qui le visite arrivate dagli assistenti AI
  if (SUPABASE_URL) cfg.beacon = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/ai-visit`;
  cfg.domains = val(f, 'domains').split(',').map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean);
  const name = val(f, 'name');
  const site = val(f, 'url');
  const org = {
    '@context': 'https://schema.org',
    '@type': val(f, 'type') || 'LocalBusiness',
    name,
    description: val(f, 'about') || undefined,
    url: site || undefined,
    telephone: val(f, 'phone') || undefined,
    email: val(f, 'email') || undefined,
    priceRange: val(f, 'price') || undefined,
  };
  if (val(f, 'street') || val(f, 'city')) {
    org.address = { '@type': 'PostalAddress', streetAddress: val(f, 'street') || undefined, postalCode: val(f, 'zip') || undefined, addressLocality: val(f, 'city') || undefined, addressRegion: val(f, 'region') || undefined, addressCountry: 'IT' };
  }
  cfg.global = cfg.global || {};
  cfg.global.meta = { ...(cfg.global.meta || {}), 'og:site_name': name, 'og:locale': 'it_IT' };
  const otherLd = (cfg.global.jsonld || []).slice(1);
  cfg.global.jsonld = [org, ...otherLd];
  cfg.global.llms = val(f, 'llms') || undefined;

  const pages = (cfg.pages || []).filter((p) => !(p.match === '/' || (Array.isArray(p.match) && p.match.includes('/'))));
  const homeOrig = (cfg.pages || []).find((p) => p.match === '/' || (Array.isArray(p.match) && p.match.includes('/'))) || {};
  const home = { ...homeOrig, match: homeOrig.match || '/' }; // conserva eventuali percorsi aggiuntivi
  home.title = val(f, 'title') || undefined;
  home.meta = { ...(home.meta || {}), description: val(f, 'description') || undefined, 'og:title': val(f, 'title') || undefined, 'og:description': val(f, 'description') || undefined };
  home.faq = faq.length ? faq : undefined;
  home.faqBlock = faq.length && f.elements.faqVisible.checked ? { target: val(f, 'faqTarget') || 'main', position: 'beforeend', title: 'Domande frequenti' } : undefined;
  const brief = val(f, 'brief');
  const blocks = (home.blocks || []).filter((b) => b.id !== 'in-breve');
  if (brief) blocks.unshift({ id: 'in-breve', target: val(f, 'briefTarget') || 'main', position: 'afterbegin', html: `<p><strong>In breve:</strong> ${esc(brief)}</p>` });
  home.blocks = blocks.length ? blocks : undefined;
  cfg.pages = [home, ...pages];
  // via i campi vuoti, così il file resta pulito
  return JSON.parse(JSON.stringify(cfg));
}

/** Scheda llms.txt proposta dai dati inseriti. */
function draftLlms(f, faq) {
  const name = val(f, 'name');
  const lines = [`# ${name}`, ''];
  if (val(f, 'about')) lines.push(`> ${val(f, 'about')}`, '');
  const info = [];
  const addr = [val(f, 'street'), [val(f, 'zip'), val(f, 'city')].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  if (addr) info.push(`- Indirizzo: ${addr}`);
  if (val(f, 'phone')) info.push(`- Telefono: ${val(f, 'phone')}`);
  if (val(f, 'email')) info.push(`- Email: ${val(f, 'email')}`);
  if (val(f, 'url')) info.push(`- Sito: ${val(f, 'url')}`);
  if (val(f, 'brief')) info.push(`- In breve: ${val(f, 'brief')}`);
  if (info.length) lines.push('## Informazioni', ...info, '');
  if (faq.length) { lines.push('## Domande frequenti'); for (const q of faq) lines.push(`- ${q.q} ${q.a}`); lines.push(''); }
  return lines.join('\n');
}

export async function renderGeo(main, client, { toast }) {
  const slug = client.slug;
  let base = null;
  try {
    const res = await fetch(`../tag/sites/${encodeURIComponent(slug)}.json`, { cache: 'no-store' });
    if (res.ok) base = await res.json();
  } catch (e) { /* nessun file ancora */ }

  const org = (base && base.global && base.global.jsonld && base.global.jsonld[0]) || {};
  const home = (base && (base.pages || []).find((p) => p.match === '/' || (Array.isArray(p.match) && p.match.includes('/')))) || {};
  const brief = ((home.blocks || []).find((b) => b.id === 'in-breve') || {}).html || '';
  const faq = (home.faq || []).map((x) => ({ ...x }));
  const pick = (a, b) => (a != null && a !== '' ? a : b || '');
  const v = {
    domains: base ? (base.domains || []).join(', ') : hostOf(client.website),
    type: pick(org['@type'], SECTOR_TYPE[client.sector] || 'LocalBusiness'),
    name: pick(org.name, client.name), about: pick(org.description), url: pick(org.url, client.website), phone: pick(org.telephone), email: pick(org.email), price: pick(org.priceRange),
    street: pick(org.address && org.address.streetAddress), zip: pick(org.address && org.address.postalCode), city: pick(org.address && org.address.addressLocality, client.city), region: pick(org.address && org.address.addressRegion),
    title: pick(home.title), description: pick(home.meta && home.meta.description),
    brief: brief.replace(/<[^>]+>/g, '').replace(/^In breve:\s*/, ''), briefTarget: pick(((home.blocks || []).find((b) => b.id === 'in-breve') || {}).target, 'main'),
    faqTarget: pick(home.faqBlock && home.faqBlock.target, 'main'), faqVisible: base ? !!home.faqBlock : true,
    llms: pick(base && base.global && base.global.llms),
  };
  const field = (n, label, attrs = '') => `<label>${label}<input name="${n}" value="${esc(v[n])}" ${attrs}></label>`;

  main.innerHTML = `
    <a class="back" href="#/cliente/${encodeURIComponent(slug)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>${esc(client.name)}</a>
    <header class="page-head"><div><h1>Configurazione GEO</h1>
      <p class="muted">${base ? 'Caricata la configurazione pubblicata.' : 'Nessuna configurazione pubblicata: ne prepariamo una nuova dai dati del cliente.'} Il file si chiama <code>${esc(slug)}.json</code>.</p></div></header>
    <form class="geo" data-geo novalidate>
      <div class="geo-cols">
        <div class="geo-form">
          <section class="panel"><h2>Sito</h2>
            ${field('domains', 'Domini su cui vale (separati da virgola)', 'required placeholder="hotelrossi.it"')}
          </section>
          <section class="panel"><h2>L'azienda, come la leggono le AI</h2>
            <div class="row">
              <label>Tipo di attività<select name="type">${TYPES.map(([id, l]) => `<option value="${id}" ${id === v.type ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
              ${field('name', 'Nome', 'required')}
            </div>
            <label>Descrizione in una o due frasi<textarea name="about" rows="2" placeholder="Hotel boutique di 14 camere a 200 metri dal Duomo di Firenze.">${esc(v.about)}</textarea></label>
            <div class="row">${field('url', 'Sito', 'type="url"')}${field('phone', 'Telefono')}${field('email', 'Email', 'type="email"')}</div>
            <div class="row">${field('street', 'Indirizzo')}${field('zip', 'CAP')}${field('city', 'Città')}${field('region', 'Regione')}</div>
            <label>Fascia di prezzo<select name="price">${['', '€', '€€', '€€€', '€€€€'].map((p) => `<option value="${p}" ${p === v.price ? 'selected' : ''}>${p || 'non indicata'}</option>`).join('')}</select></label>
          </section>
          <section class="panel"><h2>Home page</h2>
            <label>Titolo <span class="count" data-count="title" data-max="65"></span><input name="title" value="${esc(v.title)}" placeholder="Hotel Rossi | Hotel 3 stelle sul lago di Garda"></label>
            <label>Descrizione <span class="count" data-count="description" data-max="160"></span><textarea name="description" rows="2">${esc(v.description)}</textarea></label>
            <div class="row">
              <label>Testo "In breve" (facoltativo)<input name="brief" value="${esc(v.brief)}" placeholder="14 camere, colazione inclusa, terrazza sul Duomo."></label>
              <label>Dove inserirlo (selettore)<input name="briefTarget" value="${esc(v.briefTarget)}"></label>
            </div>
          </section>
          <section class="panel"><h2>Domande frequenti</h2>
            <p class="muted small">Diventano dati FAQPage per le AI e, se vuoi, un blocco visibile in pagina. Scrivi le domande che i clienti fanno davvero.</p>
            <div class="faq-list" data-faq></div>
            <button class="btn btn--ghost" type="button" data-add-faq>Aggiungi domanda</button>
            <div class="row" style="margin-top:12px">
              <label class="check"><input type="checkbox" name="faqVisible" ${v.faqVisible ? 'checked' : ''}> Mostrale anche nella pagina</label>
              <label>Dove inserirle (selettore)<input name="faqTarget" value="${esc(v.faqTarget)}"></label>
            </div>
          </section>
          <section class="panel"><h2>Scheda per le AI (llms.txt)</h2>
            <p class="muted small">Testo semplice che riassume l'azienda per i modelli linguistici. Si compila dai dati sopra; puoi modificarlo.</p>
            <textarea name="llms" rows="9">${esc(v.llms)}</textarea>
            <button class="btn btn--ghost" type="button" data-llms>Ricompila dai dati</button>
          </section>
        </div>
        <aside class="geo-out panel">
          <h2>File di configurazione</h2>
          <p class="muted small" data-geo-msg></p>
          <pre data-json></pre>
          <div class="geo-actions">
            <button class="btn" type="button" data-download>Scarica ${esc(slug)}.json</button>
            <button class="btn btn--ghost" type="button" data-copy-json>Copia</button>
          </div>
          <ol class="small muted geo-steps">
            <li>Scarica il file.</li>
            <li>Caricalo su GitHub nella cartella <code>tag/sites</code>: <a href="${UPLOAD_URL}" target="_blank" rel="noopener">apri la pagina di caricamento</a>, trascina il file e premi "Commit changes".</li>
            <li>Entro qualche minuto il sito del cliente si aggiorna da solo.</li>
          </ol>
        </aside>
      </div>
    </form>`;

  const f = main.querySelector('[data-geo]');
  const list = main.querySelector('[data-faq]');
  const pre = main.querySelector('[data-json]');
  const msg = main.querySelector('[data-geo-msg]');

  const drawFaq = () => {
    list.innerHTML = faq.map((x, i) => `
      <div class="faq-item" data-i="${i}">
        <label>Domanda<input data-k="q" value="${esc(x.q)}"></label>
        <label>Risposta<textarea data-k="a" rows="2">${esc(x.a)}</textarea></label>
        <button class="btn btn--ghost btn--small" type="button" data-del>Rimuovi</button>
      </div>`).join('') || '<p class="muted small">Nessuna domanda.</p>';
  };
  const currentFaq = () => faq.filter((x) => x.q.trim() && x.a.trim()).map((x) => ({ q: x.q.trim(), a: x.a.trim() }));

  let cfg;
  const update = () => {
    cfg = buildConfig(base, slug, f, currentFaq());
    pre.textContent = JSON.stringify(cfg, null, 2);
    main.querySelectorAll('[data-count]').forEach((s) => {
      const n = val(f, s.dataset.count).length; const max = Number(s.dataset.max);
      s.textContent = `${n}/${max}`; s.classList.toggle('over', n > max);
    });
    const problems = [];
    if (!cfg.domains.length) problems.push('indica almeno un dominio');
    if (!val(f, 'name')) problems.push('manca il nome');
    msg.textContent = problems.length ? `Da completare: ${problems.join(', ')}.` : 'Pronto da pubblicare.';
    msg.classList.toggle('warn', problems.length > 0);
  };

  list.addEventListener('input', (e) => {
    const item = e.target.closest('[data-i]');
    if (item && e.target.dataset.k) { faq[Number(item.dataset.i)][e.target.dataset.k] = e.target.value; update(); }
  });
  list.addEventListener('click', (e) => {
    if (!e.target.matches('[data-del]')) return;
    faq.splice(Number(e.target.closest('[data-i]').dataset.i), 1); drawFaq(); update();
  });
  main.querySelector('[data-add-faq]').addEventListener('click', () => { faq.push({ q: '', a: '' }); drawFaq(); list.querySelector('.faq-item:last-child input').focus(); });
  main.querySelector('[data-llms]').addEventListener('click', () => { f.elements.llms.value = draftLlms(f, currentFaq()); update(); });
  f.addEventListener('input', update);
  f.addEventListener('change', update);
  main.querySelector('[data-download]').addEventListener('click', () => {
    update();
    if (!cfg.domains.length || !val(f, 'name')) { toast('Completa dominio e nome prima di scaricare.'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(cfg, null, 2) + '\n'], { type: 'application/json' }));
    a.download = `${slug}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  main.querySelector('[data-copy-json]').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(JSON.stringify(cfg, null, 2)); e.target.textContent = 'Copiato'; } catch (err) { e.target.textContent = 'Seleziona e copia'; }
    setTimeout(() => { e.target.textContent = 'Copia'; }, 1800);
  });

  if (!v.llms) f.elements.llms.value = draftLlms(f, currentFaq());
  drawFaq();
  update();
}
