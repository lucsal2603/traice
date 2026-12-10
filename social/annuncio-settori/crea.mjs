// Annuncio Instagram per trovare i primi clienti: carosello di 4 immagini 1080x1350, in una versione per settore
// (hotel boutique di Milano, studi dentistici di Milano). Offerta vera: l'analisi gratuita, report entro 48 ore (dal sito).
// Regola della linea (CLAUDE.md): cambia posizione in ogni immagine e continua nella successiva alla stessa altezza;
// mai angoli (video/src/penna.js), mai sopra testi o riquadri (controllato).
// Uso: node crea.mjs <cartella-uscita> <hotel|dentisti>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = (f) => new URL(f, import.meta.url);
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const settore = process.argv[3] || 'hotel';
const TESTI = JSON.parse(readFileSync(here('testi.json')))[settore];
const font = readFileSync(here('../post-ai-milano/fonts/opensans-latin.woff2')).toString('base64');
const logo = readFileSync(here('../post-ai-milano/logo-traice.png')).toString('base64');
const penna = readFileSync(here('../../video/src/penna.js'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id=c width=1080 height=1350></canvas><canvas id=l width=1080 height=1350></canvas>');
await page.addScriptTag({ content: penna });
const res = await page.evaluate(async ({ font, logo, TESTI }) => {
  const ff = new FontFace('OS', `url(data:font/woff2;base64,${font})`, { weight: '300 800' }); await ff.load(); document.fonts.add(ff);
  const lg = new Image(); lg.src = 'data:image/png;base64,' + logo; await lg.decode();
  const c = document.getElementById('c'), g = c.getContext('2d');
  const lc = document.getElementById('l'), lgx = lc.getContext('2d', { willReadFrequently: true });
  const W = 1080, H = 1350, N = 4;
  const C = { blu: '#2345FF', crema: '#F4F1E6', sabbia: '#EADFCC', nero: '#151515', grigio: '#5E5B54', chiaro: '#F7F4EA', azzurro: '#C9D7FF', blusc: '#00238A' };
  // ---------- la linea, una sola per 6 slide ----------
  // 1: ricciolo in basso; 2: su per il lato destro; 3: in alto con un ricciolo e giù a destra; 4: grande ricciolo in basso
  const X = (i, x) => i * W + x;
  const p = new Pen(-80, 1140, 0);
  p.flow(560, 1150).curl(240, 140, -1).flow(X(0, 960), 1160).flow(X(1, 150), 1160)
   .flow(X(1, 520), 1170).go(X(1, 995), 780, -90).go(X(1, 1000), 400, -90).go(X(2, 150), 230, 0)
   .flow(X(2, 520), 215).curl(220, 130, 1).flow(X(2, 830), 240).go(X(2, 1005), 640, 90).go(X(2, 1010), 1000, 90).go(X(3, 150), 1150, 0)
   .flow(X(3, 560), 1160).curl(300, 190, -1).flow(X(3, 1160), 1130);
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
  const bolla = (testo, x, y, w, fondo, col, size) => {
    g.font = `700 ${size}px OS`; const parole = testo.split(' '); const r = []; let cur = '';
    parole.forEach(pz => { const pr = cur ? cur + ' ' + pz : pz; if (g.measureText(pr).width > w - 90 && cur) { r.push(cur); cur = pz; } else cur = pr; }); r.push(cur);
    const lh = size * 1.3, h = r.length * lh + 64;
    rett(x, y, w, h, 44, fondo); r.forEach((rr, k) => T(rr, x + 45, y + 46 + size * 0.8 + k * lh, size, 700, col));
    return y + h;
  };
  const t = TESTI;
  // ---------- 1. la domanda dei tuoi clienti ----------
  S.push(() => {
    carta(C.crema, 81); disegnaLinea(0, C.blu);
    g.font = '700 36px OS'; const we = g.measureText(t.etichetta).width + 36 * 1.3; adesivo(t.etichetta, 70 + we / 2, 300, -4, C.blu, C.chiaro, 36);
    T('ChatGPT', 230, 420, 34, 700, C.grigio);
    g.save(); g.translate(0, 0); g.restore();
    bolla(t.domanda, 230, 445, 790, '#FFFFFF', C.nero, 50);
    righe(t.titolo, 60, 730, 104, 800, C.nero, 108);
    T('Scoprilo con un’analisi gratuita.', 64, 1010, 42, 600, C.blu);
    logoSu('crema');
  });
  // ---------- 2. cosa facciamo, su blu ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(1, C.chiaro);
    righe(['Cosa trovi', 'nell’analisi'], 60, 330, 104, 800, C.chiaro, 108);
    t.punti.forEach((r, k) => {
      const y = 520 + k * 190;
      T(`0${k + 1}`, 64, y + 60, 64, 800, C.azzurro);
      righe(r, 190, y + 30, 42, 600, C.chiaro, 54);
    });
    logoSu('blu');
  });
  // ---------- 3. il report, su sabbia ----------
  S.push(() => {
    carta(C.sabbia); disegnaLinea(2, C.blu);
    righe(['Gratis.', 'In 48 ore.'], 60, 430, 120, 800, C.nero, 124);
    // anteprima della prima pagina del report
    g.save(); g.translate(470, 820); g.rotate(-3 * Math.PI / 180);
    const x = -400, y = -200, w = 790, h = 445;
    g.shadowColor = 'rgba(10,11,11,.25)'; g.shadowBlur = 50; g.shadowOffsetY = 24;
    g.fillStyle = C.chiaro; g.beginPath(); g.roundRect(x, y, w, h, 22); g.fill(); g.shadowColor = 'transparent';
    const k = 34 / 241; g.drawImage(lg, x + 36, y + 30, lg.width * k, lg.height * k);
    g.font = '800 92px OS'; g.fillStyle = C.nero; g.fillText(t.cliente[0], x + 36, y + 175); g.fillText(t.cliente[1], x + 36, y + 265);
    g.font = '600 30px OS'; g.fillText('Come ti vedono le AI', x + 40, y + 320);
    g.fillStyle = C.blu; g.beginPath(); g.roundRect(x + w - 290, y + 30, 250, 52, 26); g.fill(); g.fillStyle = C.chiaro; g.font = '700 28px OS'; g.fillText('Analisi gratuita', x + w - 268, y + 66);
    g.fillStyle = C.blu; g.fillRect(x, y + h - 62, w, 62);
    g.fillStyle = C.chiaro; g.font = '800 26px OS'; const band = 'FATTI TROVARE  /  FATTI SCEGLIERE  /  FATTI CITARE'; g.fillText(band, x + (w - g.measureText(band).width) / 2, y + h - 22);
    g.restore(); box.push([60, 600, 885, 1050]);
    logoSu('crema');
  });
  // ---------- 4. invito ----------
  S.push(() => {
    carta(C.crema, 91); disegnaLinea(3, C.blu);
    righe(t.chiusura, 60, 380, 92, 800, C.nero, 98);
    rett(64, 720, 720, 120, 60, C.blu);
    T('Richiedi l’analisi gratuita', 64 + 360, 797, 46, 800, C.chiaro, { dx: 'centro' });
    T('traice.it', 64, 940, 60, 800, C.blu);
    logoSu('crema');
  });
  const imgs = [], tocca = [];
  for (let i = 0; i < N; i++) { box = []; S[i](); tocca.push(controlla(i)); imgs.push(c.toDataURL('image/png')); }
  return { imgs, tocca };
}, { font, logo, TESTI });
if (res.errore) { console.error('La linea ha angoli: ' + res.errore); process.exit(1); }
res.imgs.forEach((d, i) => writeFileSync(`${out}/slide-${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
console.log(res.tocca.map((n, i) => `slide ${i + 1}: pixel della linea vicino a testi o riquadri ${n}`).join('\n'));
await browser.close();
