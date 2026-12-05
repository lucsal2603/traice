// Carosello «Perché l'AI consiglia un tuo concorrente?»: 6 immagini 1080x1350, ognuna con uno stile suo
// (fondo blu, crema, sabbia, nero; numeri giganti, adesivi, scheda, tabella, barre), sempre con
// colori, carattere e logo di TrAIce. La linea è una sola per tutto il carosello: esce da una slide
// ed entra nella successiva (crema sul blu, blu sugli altri fondi). Fatta con video/src/penna.js:
// mai angoli. Il programma controlla anche che non passi sopra testi e riquadri.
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
  const W = 1080, H = 1350, N = 6;
  const C = { blu: '#2345FF', crema: '#F4F1E6', sabbia: '#EADFCC', nero: '#151515', grigio: '#5E5B54', chiaro: '#F7F4EA', azzurro: '#C9D7FF' };
  // ---------- la linea, una sola per 6 slide ----------
  const R = [[430, 1110, -1], [1080 + 640, 1150, -1], [2160 + 560, 1165, -1], [3240 + 560, 1165, -1], [4320 + 560, 1165, -1], [5400 + 520, 1080, -1]];
  const p = new Pen(-80, 1060, 0);
  R.forEach(([x, y, lato], k) => { p.flow(x, y).curl(220, 140, lato); const nx = R[k + 1]; p.flow(nx ? (x + 275 + nx[0]) / 2 : N * W + 80, nx ? Math.min(y, nx[1]) - 30 : 1060); });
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
  // ---------- 1. copertina: tutta blu, titolo enorme crema ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(0, C.crema);
    righe(['Perché l’AI', 'consiglia un tuo', 'concorrente', 'e non te?'], 60, 300, 116, 800, C.chiaro, 122);
    adesivo('Un motivo c’è.', 280, 820, -6, C.chiaro, C.nero, 46);
    logoA(true);
  });
  // ---------- 2. numero gigante e adesivi ----------
  S.push(() => {
    carta(C.crema, 21); disegnaLinea(1, C.blu);
    T('01', 44, 470, 430, 800, C.blu, { ls: -10 });
    righe(['Di lui', 'parlano gli altri.'], 64, 620, 104, 800, C.nero, 108);
    righe(['Le AI si fidano di chi viene', 'nominato da altri siti.'], 64, 830, 46, 500, C.nero, 58);
    adesivo('Recensioni', 690, 210, 7, C.nero, C.chiaro, 40);
    adesivo('Articoli', 820, 330, -5, C.blu, C.chiaro, 40);
    adesivo('Guide e classifiche', 770, 455, 4, C.sabbia, C.nero, 40);
    logoA(false);
  });
  // ---------- 3. sabbia, una pagina che risponde ----------
  S.push(() => {
    carta(C.sabbia); disegnaLinea(2, C.blu);
    g.beginPath(); g.arc(112, 200, 48, 0, Math.PI * 2); g.fillStyle = C.blu; g.fill(); box.push([64, 152, 160, 248]);
    T('02', 112, 216, 44, 800, C.chiaro, { dx: 'centro' });
    righe(['Il suo sito', 'risponde meglio.'], 64, 380, 104, 800, C.nero, 108);
    rett(64, 540, 952, 400, 34, '#FFFFFF');
    g.fillStyle = '#F4EEE3'; g.beginPath(); g.roundRect(64, 540, 952, 70, [34, 34, 0, 0]); g.fill();
    [0, 1, 2].forEach(k => { g.beginPath(); g.arc(110 + k * 34, 575, 10, 0, 7); g.fillStyle = '#D8CBB4'; g.fill(); });
    T('Quanto costa?', 110, 680, 46, 800, C.blu);
    g.fillStyle = C.sabbia; g.beginPath(); g.roundRect(110, 710, 620, 22, 11); g.fill();
    T('Dove siete?', 110, 800, 46, 800, C.blu);
    g.fillStyle = C.sabbia; g.beginPath(); g.roundRect(110, 830, 540, 22, 11); g.fill();
    T('Aperti la domenica?', 110, 910, 46, 800, C.blu);
    righe(['Risposte chiare alle domande vere', 'dei clienti, senza giri di parole.'], 64, 1015, 44, 500, C.nero, 56);
    logoA(false);
  });
  // ---------- 4. nero, i dati che non tornano ----------
  S.push(() => {
    carta(C.nero); disegnaLinea(3, C.blu);
    T('03', 64, 230, 130, 800, C.blu);
    righe(['I tuoi dati', 'non tornano.'], 64, 400, 104, 800, C.chiaro, 108);
    const rows = [['Sito', 'Lun–Ven 9–18'], ['Google', 'Lun–Sab 9–19'], ['Portale', 'Lun–Ven 8:30–18']];
    rows.forEach(([a, b], k) => {
      const y = 560 + k * 118;
      rett(64, y, 952, 96, 26, '#24262A');
      T(a, 100, y + 64, 44, 700, '#B9B6AE');
      T(b, 420, y + 64, 44, 800, k ? C.azzurro : C.chiaro);
    });
    adesivo('Quale è giusto?', 720, 190, 6, C.blu, C.chiaro, 40);
    righe(['Se sito, Google e portali dicono', 'cose diverse, l’AI non si fida.'], 64, 980, 44, 500, C.chiaro, 56);
    const k = 46 / 241; // logo chiaro sul nero: lettere crema, AI blu
    const o = document.createElement('canvas'); o.width = lg.width; o.height = lg.height; const og = o.getContext('2d'); og.drawImage(lg, 0, 0);
    const d = og.getImageData(0, 0, o.width, o.height);
    for (let q = 0; q < d.data.length; q += 4) { const blu = d.data[q + 2] > 200 && d.data[q] < 100; if (!blu) { d.data[q] = 247; d.data[q + 1] = 244; d.data[q + 2] = 234; } }
    og.putImageData(d, 0, 0); g.drawImage(o, 57 - 10 * k, 1217 - 10 * k, lg.width * k, lg.height * k);
  });
  // ---------- 5. crema, da dove prende le risposte l'AI ----------
  S.push(() => {
    carta(C.crema, 51); disegnaLinea(4, C.blu);
    righe(['Noi troviamo', 'il motivo.'], 64, 250, 112, 800, C.nero, 116);
    T('Da dove prende le risposte l’AI', 64, 470, 40, 700, C.grigio);
    const bars = [['Portali di recensioni', 760, C.nero], ['Articoli e guide', 600, C.nero], ['Sito del concorrente', 470, C.nero], ['Il tuo sito', 190, C.blu]];
    bars.forEach(([lab, w, col], k) => {
      const y = 510 + k * 104;
      T(lab, 64, y + 38, 38, 600, col === C.blu ? C.blu : C.nero);
      g.fillStyle = col === C.blu ? C.blu : '#D9D1C2'; g.beginPath(); g.roundRect(64, y + 56, w, 30, 15); g.fill(); box.push([64, y + 56, 64 + w, y + 86]);
    });
    righe(['Facciamo alle AI le domande dei tuoi', 'clienti e troviamo le fonti che contano.'], 64, 975, 42, 500, C.nero, 54);
    logoA(false);
  });
  // ---------- 6. blu, invito ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(5, C.crema);
    righe(['Scopri perché', 'l’AI sceglie', 'un altro.'], 60, 300, 132, 800, C.chiaro, 136);
    righe(['Ti mostriamo come ti vedono oggi', 'le AI e chi consigliano al posto tuo.'], 64, 720, 44, 500, C.chiaro, 56);
    rett(64, 800, 690, 110, 55, C.chiaro);
    T('Richiedi l’analisi gratuita', 64 + 345, 872, 44, 800, C.blu, { dx: 'centro' });
    T('traice.it', 790, 1265, 46, 800, C.chiaro);
    logoA(true);
  });
  const imgs = [], tocca = [];
  for (let i = 0; i < N; i++) { box = []; S[i](); tocca.push(controlla(i)); imgs.push(c.toDataURL('image/png')); }
  return { imgs, tocca };
}, { font, logo });
if (res.errore) { console.error('La linea ha angoli: ' + res.errore); process.exit(1); }
res.imgs.forEach((d, i) => writeFileSync(`${out}/slide-${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
console.log(res.tocca.map((n, i) => `slide ${i + 1}: pixel della linea vicino a testi o riquadri ${n}`).join('\n'));
await browser.close();
