// Carosello «Vero o falso?»: 4 luoghi comuni su AI e ricerca online, senza vendere (6 immagini 1080x1350).
// Regola della linea (CLAUDE.md): cambia posizione in ogni immagine e continua nella successiva
// alla stessa altezza; mai angoli (video/src/penna.js), mai sopra testi o riquadri (controllato).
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
  const C = { blu: '#2345FF', crema: '#F4F1E6', sabbia: '#EADFCC', nero: '#151515', grigio: '#5E5B54', chiaro: '#F7F4EA', azzurro: '#C9D7FF', blusc: '#00238A' };
  // ---------- la linea, una sola per 6 slide ----------
  // 1: in basso e poi su per il lato destro; 2: in alto con un ricciolo, poi giù a destra;
  // 3: in basso con un grande ricciolo; 4: un ricciolo enorme nella metà destra, poi esce in alto;
  // 5: in alto; 6: in alto e poi giù lungo il lato destro
  const X = (i, x) => i * W + x;
  const p = new Pen(-80, 1080, 0);
  p.flow(300, 1110).curl(240, 160, 1).go(990, 760, -90).go(X(1, 150), 290, 0)
   .flow(X(1, 430), 250).curl(200, 130, 1).flow(X(1, 800), 290).go(X(1, 995), 720, 90).go(X(2, 150), 1110, 0)
   .flow(X(2, 380), 1125).curl(260, 190, 1).flow(X(2, 820), 1120).flow(X(3, 300), 1170)
   .go(X(3, 720), 1020, -45).curl(260, 190, -1).go(X(3, 975), 420, -90).go(X(4, 150), 220, 0)
   .flow(X(4, 520), 205).curl(200, 120, 1).flow(X(4, 900), 235).flow(X(5, 130), 225)
   .flow(X(5, 420), 245).curl(220, 140, 1).flow(X(5, 760), 260).go(X(5, 985), 700, 90).go(X(5, 1160), 1060, 0);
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
  // timbro «Falso»: rettangolo arrotondato inclinato, contorno spesso
  const timbro = (cx, cy, rot, col) => {
    g.save(); g.translate(cx, cy); g.rotate(rot * Math.PI / 180); g.font = '800 64px OS'; g.letterSpacing = '6px';
    const w = g.measureText('FALSO').width + 70, h = 108;
    g.strokeStyle = col; g.lineWidth = 8; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 18); g.stroke();
    g.fillStyle = col; g.textBaseline = 'middle'; g.fillText('FALSO', -w / 2 + 35, 4); g.restore(); g.letterSpacing = '0px';
    box.push([cx - w / 2 - 20, cy - h / 2 - 40, cx + w / 2 + 20, cy + h / 2 + 40]);
  };
  const mito = (n, col, y = 470) => T(`Luogo comune ${n} di 4`, 64, y, 34, 700, col);
  // ---------- 1. copertina nera ----------
  S.push(() => {
    carta(C.nero); disegnaLinea(0, C.blu);
    righe(['Vero', 'o falso?'], 60, 330, 170, 800, C.chiaro, 170);
    righe(['4 cose che si sentono dire', 'su AI e ricerca online.'], 64, 640, 50, 500, '#D8D4CA', 64);
    adesivo('Scorri', 210, 850, -6, C.blu, C.chiaro, 44);
    const k = 46 / 241, o = document.createElement('canvas'); o.width = lg.width; o.height = lg.height; const og = o.getContext('2d'); og.drawImage(lg, 0, 0);
    const d = og.getImageData(0, 0, o.width, o.height);
    for (let q = 0; q < d.data.length; q += 4) { const blu = d.data[q + 2] > 200 && d.data[q] < 100; if (!blu) { d.data[q] = 247; d.data[q + 1] = 244; d.data[q + 2] = 234; } }
    og.putImageData(d, 0, 0); g.drawImage(o, 57 - 10 * k, 1217 - 10 * k, lg.width * k, lg.height * k);
  });
  // ---------- 2. crema: la SEO ----------
  S.push(() => {
    carta(C.crema, 7); disegnaLinea(1, C.blu);
    mito(1, C.grigio);
    righe(['«Con l’AI', 'la SEO non', 'serve più.»'], 64, 590, 104, 800, C.nero, 108);
    timbro(640, 880, -8, C.blu);
    righe(['Molti assistenti leggono anche i risultati', 'dei motori di ricerca. Una buona SEO', 'resta la base.'], 64, 1010, 40, 500, C.nero, 52);
    logoA(false);
  });
  // ---------- 3. blu: rifare il sito ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(2, C.chiaro);
    T('Luogo comune 2 di 4', 64, 220, 34, 700, C.azzurro);
    righe(['«Per farsi trovare', 'dalle AI bisogna', 'rifare il sito.»'], 64, 345, 100, 800, C.chiaro, 106);
    timbro(270, 650, 6, C.chiaro);
    righe(['Contano i contenuti, i dati e come', 'sono organizzati. La grafica', 'può restare com’è.'], 64, 790, 42, 500, C.chiaro, 54);
    logoA(true);
  });
  // ---------- 4. crema, testo a sinistra e il grande ricciolo a destra ----------
  S.push(() => {
    carta(C.crema, 9); disegnaLinea(3, C.blu);
    mito(3, C.grigio, 430);
    righe(['«Basta', 'essere su', 'ChatGPT.»'], 64, 560, 98, 800, C.nero, 102);
    timbro(735, 615, 7, C.blu);
    righe(['Si usano anche Gemini,', 'Perplexity, Claude e Copilot.', 'E leggono le stesse', 'informazioni.'], 64, 900, 40, 500, C.nero, 50);
    logoA(false);
  });
  // ---------- 5. sabbia: le recensioni ----------
  S.push(() => {
    carta(C.sabbia); disegnaLinea(4, C.blu);
    mito(4, C.grigio);
    righe(['«Le recensioni', 'non contano.»'], 64, 590, 104, 800, C.nero, 108);
    for (let k = 0; k < 5; k++) { g.save(); g.translate(96 + k * 66, 790); g.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? 13 : 28, a = -Math.PI / 2 + j * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = C.blu; g.fill(); g.restore(); }
    box.push([64, 760, 420, 820]);
    timbro(760, 790, 7, C.blu);
    righe(['Le AI si fidano di chi viene nominato', 'dagli altri: recensioni, articoli, guide.'], 64, 960, 42, 500, C.nero, 54);
    logoA(false);
  });
  // ---------- 6. azzurro: la domanda per i commenti ----------
  S.push(() => {
    carta(C.azzurro); disegnaLinea(5, C.blu);
    righe(['Quale', 'ti ha', 'sorpreso', 'di più?'], 64, 500, 124, 800, C.nero, 126);
    adesivo('Scrivilo nei commenti', 330, 1060, -5, C.nero, C.chiaro, 40);
    logoA(false);
  });
  const imgs = [], tocca = [];
  for (let i = 0; i < N; i++) { box = []; S[i](); tocca.push(controlla(i)); imgs.push(c.toDataURL('image/png')); }
  return { imgs, tocca };
}, { font, logo });
if (res.errore) { console.error('La linea ha angoli: ' + res.errore); process.exit(1); }
res.imgs.forEach((d, i) => writeFileSync(`${out}/slide-${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
console.log(res.tocca.map((n, i) => `slide ${i + 1}: pixel della linea vicino a testi o riquadri ${n}`).join('\n'));
await browser.close();
