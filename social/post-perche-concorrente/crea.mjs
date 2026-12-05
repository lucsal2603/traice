// Carosello «Perché l'AI consiglia un tuo concorrente?»: 6 immagini 1080x1350.
// Stessa grafica del primo post (Open Sans, crema, logo TrAIce con AI blu).
// La linea blu è una sola, lunga 6 slide: esce da una ed entra nella successiva.
// È disegnata solo con la penna di video/src/penna.js e controllata: mai angoli.
// Uso: node crea.mjs <cartella-uscita>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = (f) => new URL(f, import.meta.url);
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const { slide } = JSON.parse(readFileSync(here('testi.json')));
const font = readFileSync(here('../post-ai-milano/fonts/opensans-latin.woff2')).toString('base64');
const logo = readFileSync(here('../post-ai-milano/logo-traice.png')).toString('base64');
const penna = readFileSync(here('../../video/src/penna.js'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id=c width=1080 height=1350></canvas>');
await page.addScriptTag({ content: penna });
const res = await page.evaluate(async ({ font, logo, slide }) => {
  const ff = new FontFace('OS', `url(data:font/woff2;base64,${font})`, { weight: '300 800' }); await ff.load(); document.fonts.add(ff);
  const lg = new Image(); lg.src = 'data:image/png;base64,' + logo; await lg.decode();
  const c = document.getElementById('c'), g = c.getContext('2d');
  const W = 1080, H = 1350, N = slide.length, INK = '#151515', BLU = '#2345FF', BG = [244, 241, 230];
  // la linea: entra da sinistra nella prima slide, un ricciolo ogni tanto, esce a destra dall'ultima
  // un ricciolo al centro di ogni slide, mai sul taglio fra due slide
  const R = [[480, 1080, 1], [1080 + 300, 980, -1], [2160 + 560, 1070, 1], [3240 + 330, 990, -1], [4320 + 560, 1060, 1], [5400 + 200, 1000, -1]];
  const p = new Pen(-80, 1020, 0);
  R.forEach(([x, y, lato], k) => { p.flow(x, y).curl(230, 150, lato); const nx = R[k + 1]; p.flow(nx ? (x + 287 + nx[0]) / 2 : N * W + 80, nx ? (y + nx[1]) / 2 + (k % 2 ? 40 : -40) : 1000); });
  const errori = controllaAngoli(p.d);
  if (errori.length) return { errore: errori.join('; ') };
  const linea = new Path2D(p.d);
  // testo a capo dentro una larghezza
  const righe = (t, w) => { const parole = t.split(' '), r = []; let cur = '';
    for (const pz of parole) { const prova = cur ? cur + ' ' + pz : pz; if (g.measureText(prova).width > w && cur) { r.push(cur); cur = pz; } else cur = prova; }
    if (cur) r.push(cur); return r; };
  const imgs = [], aree = [];
  for (let i = 0; i < N; i++) {
    const s = slide[i];
    // carta crema con grana leggera (come il primo post)
    const im = g.createImageData(W, H); let seed = 11 + i;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let k = 0; k < im.data.length; k += 4) { const n = rnd(); const d = n < 0.25 ? -1 : 0; im.data[k] = BG[0] + (n > 0.93 ? 1 : 0); im.data[k + 1] = BG[1] + d; im.data[k + 2] = BG[2] + d; im.data[k + 3] = 255; }
    g.putImageData(im, 0, 0);
    g.save(); g.translate(-i * W, 0); g.strokeStyle = BLU; g.lineWidth = 34; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(linea); g.restore();
    let y = 200; const X = 64;
    g.textBaseline = 'alphabetic'; g.fontKerning = 'normal';
    const box = [];
    if (s.numero) { g.font = '800 150px OS'; g.fillStyle = BLU; g.fillText(s.numero, X - 4, y + 110); y += 190; }
    else y += 40;
    // titolo: le righe sono quelle scritte in testi.json; se una è troppo larga si rimpicciolisce tutto il titolo
    const TR = s.titolo.split('|'); let fs = 118;
    g.font = `800 ${fs}px OS`; const wmax = Math.max(...TR.map(r => g.measureText(r).width));
    if (wmax > 940) fs = Math.floor(fs * 940 / wmax);
    g.font = `800 ${fs}px OS`; g.fillStyle = INK;
    for (const r of TR) { g.fillText(r, X, y + Math.round(fs * 0.76)); box.push([X, y, X + g.measureText(r).width, y + fs]); y += Math.round(fs * 1.04); }
    y += 40; g.font = '500 50px OS';
    for (const r of s.testo.split('|')) { g.fillText(r, X, y + 40); box.push([X, y, X + g.measureText(r).width, y + 58]); y += 62; }
    if (s.bottone) { g.fillStyle = BLU; g.beginPath(); g.roundRect(381, 1202, 654, 94, 47); g.fill(); g.fillStyle = 'rgb(247,244,234)'; g.font = '700 40px OS'; const w = g.measureText(s.bottone).width; g.fillText(s.bottone, 381 + (654 - w) / 2, 1262); }
    const k = 46 / 241; g.imageSmoothingQuality = 'high'; g.drawImage(lg, 57 - 10 * k, 1217 - 10 * k, lg.width * k, lg.height * k);
    // il testo non deve toccare la linea: cerco pixel blu dentro i riquadri del testo (con 20 px di margine)
    let tocca = 0; const D = g.getImageData(0, 0, W, H).data;
    for (const [x0, y0, x1, y1] of box) for (let yy = Math.max(0, y0 - 20); yy < Math.min(H, y1 + 20); yy++) for (let xx = Math.max(0, x0 - 20); xx < Math.min(W, x1 + 20); xx++) { const q = (yy * W + xx) * 4; if (D[q + 2] > 200 && D[q] < 80) tocca++; }
    aree.push({ fine_testo: y, tocca });
    imgs.push(c.toDataURL('image/png'));
  }
  return { imgs, aree };
}, { font, logo, slide });
if (res.errore) { console.error('La linea ha angoli: ' + res.errore); process.exit(1); }
res.imgs.forEach((d, i) => writeFileSync(`${out}/slide-${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
console.log(res.aree.map((a, i) => `slide ${i + 1}: testo fino a y ${a.fine_testo}, pixel blu vicino al testo ${a.tocca}`).join('\n'));
await browser.close();
