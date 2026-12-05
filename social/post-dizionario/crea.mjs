// Carosello «Il piccolo dizionario dell'AI»: 5 parole da sapere se hai un'azienda, senza vendere (7 immagini 1080x1350).
// Regola della linea (CLAUDE.md): cambia posizione in ogni immagine e continua nella successiva alla
// stessa altezza (qui a 1150, 220, 1120, 700, 220, 1150); mai angoli (video/src/penna.js), mai sopra testi o riquadri.
// Uso: node crea.mjs <cartella-uscita>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = (f) => new URL(f, import.meta.url);
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const font = readFileSync(here('../post-ai-milano/fonts/opensans-latin.woff2')).toString('base64');
const logo = readFileSync(here('../post-ai-milano/logo-traice.png')).toString('base64');
const penna = readFileSync(here('../../video/src/penna.js'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id=c width=1080 height=1350></canvas><canvas id=l width=1080 height=1350></canvas>');
await page.addScriptTag({ content: penna });
const res = await page.evaluate(async ({ font, logo }) => {
  const ff = new FontFace('OS', `url(data:font/woff2;base64,${font})`, { weight: '300 800' }); await ff.load(); document.fonts.add(ff);
  const lg = new Image(); lg.src = 'data:image/png;base64,' + logo; await lg.decode();
  const c = document.getElementById('c'), g = c.getContext('2d');
  const lc = document.getElementById('l'), lgx = lc.getContext('2d', { willReadFrequently: true });
  const W = 1080, H = 1350, N = 7;
  const C = { blu: '#2345FF', crema: '#F4F1E6', sabbia: '#EADFCC', nero: '#151515', grigio: '#5E5B54', chiaro: '#F7F4EA', azzurro: '#C9D7FF', blusc: '#00238A' };
  // ---------- la linea, una sola per 6 slide ----------
  // 1: grande ricciolo in basso; 2: in basso e su per il lato destro; 3: in alto e giù a destra;
  // 4: ricciolo in basso a sinistra e poi su in diagonale fino a metà; 5: entra a metà, grande ricciolo al centro,
  // esce in alto; 6: in alto e giù lungo il lato; 7: ricciolo in basso
  const X = (i, x) => i * W + x;
  const p = new Pen(-80, 980, 0);
  p.flow(360, 1010).curl(300, 210, -1).flow(X(0, 900), 1140).flow(X(1, 160), 1150)
   .flow(X(1, 560), 1150).curl(210, 130, 1).go(X(1, 990), 780, -90).go(X(1, 1000), 380, -90).go(X(2, 150), 220, 0)
   .flow(X(2, 460), 215).curl(200, 120, 1).flow(X(2, 800), 235).go(X(2, 990), 640, 90).go(X(3, 130), 1120, 0)
   .flow(X(3, 300), 1130).curl(220, 140, 1).go(X(3, 900), 860, -45).go(X(4, 120), 700, 0)
   .flow(X(4, 380), 700).curl(320, 180, -1).go(X(4, 900), 560, -60).go(X(5, 140), 220, 0)
   .flow(X(5, 500), 205).curl(200, 120, 1).flow(X(5, 820), 230).go(X(5, 990), 700, 90).go(X(6, 140), 1150, 0)
   .flow(X(6, 500), 1150).curl(260, 170, -1).flow(X(6, 1160), 1120);
  const errori = controllaAngoli(p.d);
  if (errori.length) return { errore: errori.join('; ') };
  const linea = new Path2D(p.d);
  // ---------- strumenti ----------
  const carta = (col, seed) => {
    g.fillStyle = col; g.fillRect(0, 0, W, H);
    if (col !== C.crema) return;
    const im = g.getImageData(0, 0, W, H); let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let k = 0; k < im.data.length; k += 4) { const n = rnd(); if (n < 0.25) { im.data[k + 1]--; im.data[k + 2]--; } else if (n > 0.93) im.data[k]++; }
    g.putImageData(im, 0, 0);
  };
  let box = [];
  const T = (txt, x, y, size, peso, col, opt = {}) => {
    g.font = `${peso} ${size}px OS`; g.fillStyle = col; g.textBaseline = 'alphabetic'; g.fontKerning = 'normal'; g.letterSpacing = (opt.ls || 0) + 'px';
    const w = g.measureText(txt).width; const xx = opt.dx === 'centro' ? x - w / 2 : x;
    g.fillText(txt, xx, y); box.push([xx, y - size * 0.8, xx + w, y + size * 0.25]); g.letterSpacing = '0px'; return w;
  };
  const righe = (rr, x, y, size, peso, col, lh) => rr.forEach((r, k) => T(r, x, y + k * lh, size, peso, col));
  const rett = (x, y, w, h, r, col, bordo) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (col) { g.fillStyle = col; g.fill(); } if (bordo) { g.strokeStyle = bordo; g.lineWidth = 4; g.stroke(); } box.push([x, y, x + w, y + h]); };
  const adesivo = (txt, cx, cy, rot, fondo, col, size = 44) => {
    g.save(); g.translate(cx, cy); g.rotate(rot * Math.PI / 180); g.font = `700 ${size}px OS`;
    const w = g.measureText(txt).width + size * 1.3, h = size * 1.9;
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.fillStyle = fondo; g.fill();
    g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(txt, -w / 2 + size * 0.65, 2); g.restore();
    const r = Math.hypot(w, h) / 2; box.push([cx - w / 2 - 10, cy - h / 2 - 20, cx + w / 2 + 10, cy + h / 2 + 20]);
  };
  // logo: le lettere dell'immagine di Luca; sul blu «Tr ce» crema e «AI» nera
  const logoA = (sfondoBlu) => {
    const k = 46 / 241, x = 57 - 10 * k, y = 1217 - 10 * k;
    if (!sfondoBlu) { g.imageSmoothingQuality = 'high'; g.drawImage(lg, x, y, lg.width * k, lg.height * k); return; }
    const o = document.createElement('canvas'); o.width = lg.width; o.height = lg.height; const og = o.getContext('2d'); og.drawImage(lg, 0, 0);
    const d = og.getImageData(0, 0, o.width, o.height);
    for (let q = 0; q < d.data.length; q += 4) { const blu = d.data[q + 2] > 200 && d.data[q] < 100; const col = blu ? [21, 21, 21] : [247, 244, 234]; d.data[q] = col[0]; d.data[q + 1] = col[1]; d.data[q + 2] = col[2]; }
    og.putImageData(d, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(o, x, y, lg.width * k, lg.height * k);
  };
  const disegnaLinea = (i, col) => { g.save(); g.translate(-i * W, 0); g.strokeStyle = col; g.lineWidth = 34; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(linea); g.restore(); };
  const controlla = (i) => {
    lgx.clearRect(0, 0, W, H); lgx.save(); lgx.translate(-i * W, 0); lgx.strokeStyle = '#000'; lgx.lineWidth = 34; lgx.lineCap = 'round'; lgx.stroke(linea); lgx.restore();
    const D = lgx.getImageData(0, 0, W, H).data; let n = 0;
    for (const [x0, y0, x1, y1] of box) for (let y = Math.max(0, y0 - 16 | 0); y < Math.min(H, y1 + 16); y++) for (let x = Math.max(0, x0 - 16 | 0); x < Math.min(W, x1 + 16); x++) if (D[(y * W + x) * 4 + 3] > 0) n++;
    return n;
  };
  const S = [];
  const logoSu = (tipo) => {
    if (tipo === 'chiaro') { const k = 46 / 241, o = document.createElement('canvas'); o.width = lg.width; o.height = lg.height; const og = o.getContext('2d'); og.drawImage(lg, 0, 0);
      const d = og.getImageData(0, 0, o.width, o.height);
      for (let q = 0; q < d.data.length; q += 4) { const blu = d.data[q + 2] > 200 && d.data[q] < 100; if (!blu) { d.data[q] = 247; d.data[q + 1] = 244; d.data[q + 2] = 234; } }
      og.putImageData(d, 0, 0); g.drawImage(o, 57 - 10 * k, 1217 - 10 * k, lg.width * k, lg.height * k); }
    else logoA(tipo === 'blu');
  };
  // voce del dizionario: numero, parola enorme, che tipo di parola è, filetto, spiegazione
  const voce = (n, parola, tipo, def, o) => {
    const { y = 260, col = C.nero, acc = C.blu, tcol = C.grigio, size = 150, defy, defw = null } = o;
    T(`${n} / 5`, 64, y - 70, 32, 700, tcol);
    T(parola, 56, y + size * 0.78, size, 800, acc);
    T(tipo, 64, y + size + 30, 36, 500, tcol);
    g.fillStyle = col; g.fillRect(64, y + size + 60, 120, 6); box.push([64, y + size + 60, 184, y + size + 66]);
    righe(def, 64, defy ?? y + size + 140, 46, 500, col, 60);
  };
  // ---------- 1. copertina blu ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(0, C.chiaro);
    T('Il piccolo', 60, 300, 120, 800, C.chiaro);
    T('dizionario', 60, 420, 120, 800, C.chiaro);
    T('dell’AI.', 60, 540, 120, 800, C.chiaro);
    righe(['5 parole da sapere', 'se hai un’azienda.'], 64, 680, 50, 500, C.azzurro, 64);
    logoSu('blu');
  });
  // ---------- 2. GEO (crema) ----------
  S.push(() => {
    carta(C.crema, 17); disegnaLinea(1, C.blu);
    voce(1, 'GEO', 'sigla di Generative Engine Optimization', ['Il lavoro per farsi nominare', 'e consigliare dalle AI quando', 'qualcuno chiede a chi rivolgersi.'], { y: 360, size: 220 });
    T('Come la SEO, ma per le risposte delle AI.', 64, 925, 38, 700, C.blu);
    logoSu('crema');
  });
  // ---------- 3. AI Overview (nero) ----------
  S.push(() => {
    carta(C.nero); disegnaLinea(2, C.blu);
    voce(2, 'AI Overview', 'nome inglese, di Google', ['Il riassunto scritto dall’AI che', 'Google mostra sopra i risultati.', 'Spesso chi cerca si ferma lì.'], { y: 420, size: 140, col: C.chiaro, tcol: '#B9B6AE' });
    logoSu('chiaro');
  });
  // ---------- 4. Fonti (sabbia), testo a sinistra ----------
  S.push(() => {
    carta(C.sabbia); disegnaLinea(3, C.blu);
    voce(3, 'Fonti', 'sostantivo, plurale', ['I siti da cui un’AI', 'prende le informazioni', 'per rispondere: guide,', 'recensioni, articoli,', 'il tuo sito.'], { y: 260, size: 200 });
    logoSu('crema');
  });
  // ---------- 5. Dati strutturati (azzurro): la linea passa a metà ----------
  S.push(() => {
    carta(C.azzurro); disegnaLinea(4, C.blu);
    T('4 / 5', 64, 190, 32, 700, C.blusc);
    righe(['Dati', 'strutturati'], 56, 330, 130, 800, C.blu, 130);
    T('espressione, in gergo «schema»', 64, 515, 36, 500, C.blusc);
    righe(['Orari, indirizzo, prezzi scritti nel', 'codice del sito, in un formato fatto', 'apposta per le macchine.'], 64, 1005, 44, 500, C.nero, 58);
    logoSu('crema');
  });
  // ---------- 6. llms.txt (crema) ----------
  S.push(() => {
    carta(C.crema, 29); disegnaLinea(5, C.blu);
    voce(5, 'llms.txt', 'file di testo, proposta recente', ['Un file sul sito che riassume', 'per le AI chi sei e cosa fai,', 'in poche righe chiare.'], { y: 420, size: 160 });
    rett(64, 960, 600, 90, 24, C.nero);
    g.font = '500 34px "DejaVu Sans Mono", monospace'; g.fillStyle = C.azzurro; g.fillText('tuosito.it/llms.txt', 100, 1018);
    logoSu('crema');
  });
  // ---------- 7. chiusura (blu) ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(6, C.chiaro);
    righe(['Quale parola', 'non conoscevi?'], 60, 420, 120, 800, C.chiaro, 124);
    righe(['Scrivila nei commenti.', 'E salva il dizionario.'], 64, 700, 50, 500, C.azzurro, 64);
    logoSu('blu');
  });
  const imgs = [], tocca = [];
  for (let i = 0; i < N; i++) { box = []; S[i](); tocca.push(controlla(i)); imgs.push(c.toDataURL('image/png')); }
  return { imgs, tocca };
}, { font, logo });
if (res.errore) { console.error('La linea ha angoli: ' + res.errore); process.exit(1); }
res.imgs.forEach((d, i) => writeFileSync(`${out}/slide-${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
console.log(res.tocca.map((n, i) => `slide ${i + 1}: pixel della linea vicino a testi o riquadri ${n}`).join('\n'));
await browser.close();
