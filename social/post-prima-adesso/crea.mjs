// Carosello «Prima cercavi. Adesso chiedi.»: cosa cambia da Google all'AI, senza vendere (6 immagini 1080x1350).
// Regola della linea (CLAUDE.md): cambia posizione in ogni immagine e continua nella successiva alla
// stessa altezza (qui a 1150, 160, 700, 1150, 300); mai angoli (video/src/penna.js), mai sopra testi o riquadri.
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
  // 1: grande ricciolo in basso; 2: in basso e poi su per il lato destro fino in cima;
  // 3: in alto con un ricciolo, poi giù a destra fino a metà; 4: attraversa la metà con un grande ricciolo,
  // poi scende; 5: in basso e su per il lato destro; 6: in alto, poi giù fino all'angolo in basso
  const X = (i, x) => i * W + x;
  const p = new Pen(-80, 930, 0);
  p.flow(380, 990).curl(300, 210, -1).flow(X(0, 900), 1130).flow(X(1, 140), 1150)
   .flow(X(1, 640), 1160).curl(200, 110, -1).go(X(1, 985), 800, -90).go(X(1, 1000), 330, -90).go(X(2, 140), 160, 0)
   .flow(X(2, 470), 170).curl(200, 120, 1).flow(X(2, 800), 200).go(X(2, 990), 520, 90).go(X(3, 120), 700, 0)
   .flow(X(3, 420), 690).curl(260, 130, -1).flow(X(3, 820), 720).go(X(3, 1000), 980, 90).go(X(4, 160), 1150, 0)
   .flow(X(4, 400), 1160).curl(230, 150, 1).go(X(4, 990), 820, -90).go(X(5, 130), 300, 0)
   .flow(X(5, 470), 280).curl(220, 140, 1).flow(X(5, 800), 300).go(X(5, 990), 760, 90).go(X(5, 1160), 1120, 20);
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
  const etichetta = (txt, x, y, fondo, col) => { g.font = '800 34px OS'; g.letterSpacing = '4px'; const w = g.measureText(txt).width + 48; g.letterSpacing = '0px'; rett(x, y, w, 62, 31, fondo); T(txt, x + 24, y + 44, 34, 800, col, { ls: 4 }); };
  const logoSu = (tipo) => {
    if (tipo === 'chiaro') { const k = 46 / 241, o = document.createElement('canvas'); o.width = lg.width; o.height = lg.height; const og = o.getContext('2d'); og.drawImage(lg, 0, 0);
      const d = og.getImageData(0, 0, o.width, o.height);
      for (let q = 0; q < d.data.length; q += 4) { const blu = d.data[q + 2] > 200 && d.data[q] < 100; if (!blu) { d.data[q] = 247; d.data[q + 1] = 244; d.data[q + 2] = 234; } }
      og.putImageData(d, 0, 0); g.drawImage(o, 57 - 10 * k, 1217 - 10 * k, lg.width * k, lg.height * k); }
    else logoA(tipo === 'blu');
  };
  // ---------- 1. copertina ----------
  S.push(() => {
    carta(C.crema, 5); disegnaLinea(0, C.blu);
    righe(['Prima', 'cercavi.'], 60, 330, 150, 800, '#B7AE9E', 150);
    righe(['Adesso', 'chiedi.'], 60, 650, 150, 800, C.blu, 150);
    logoSu('crema');
  });
  // ---------- 2. prima: dieci link (sabbia) ----------
  S.push(() => {
    carta(C.sabbia); disegnaLinea(1, C.blu);
    etichetta('PRIMA', 64, 180, C.nero, C.chiaro);
    righe(['Una lista', 'di dieci link.'], 64, 400, 100, 800, C.nero, 104);
    rett(64, 560, 860, 92, 46, '#FFFFFF'); T('dentista milano', 120, 620, 40, 500, C.grigio);
    for (let k = 0; k < 6; k++) { const y = 690 + k * 46; g.fillStyle = k % 2 ? '#D6CAB5' : '#C9D7FF'; g.beginPath(); g.roundRect(64, y, [520, 760, 600, 700, 480, 640][k], 22, 11); g.fill(); box.push([64, y, 64 + [520, 760, 600, 700, 480, 640][k], y + 22]); }
    righe(['Confrontavi i siti', 'e sceglievi tu.'], 64, 1000, 46, 600, C.nero, 58);
    logoSu('crema');
  });
  // ---------- 3. adesso: una risposta (blu) ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(2, C.chiaro);
    etichetta('ADESSO', 64, 300, C.chiaro, C.blu);
    righe(['Una risposta', 'sola.'], 64, 500, 112, 800, C.chiaro, 116);
    rett(330, 640, 590, 100, 40, C.chiaro); T('Mi consigli un dentista?', 368, 705, 38, 700, C.blu);
    rett(64, 780, 760, 250, 40, C.blusc);
    T('Ti consiglio questi tre:', 104, 845, 38, 700, C.chiaro);
    ['1.', '2.', '3.'].forEach((n, k) => { T(n, 104, 905 + k * 48, 36, 800, C.azzurro); g.fillStyle = '#3F5BD9'; g.beginPath(); g.roundRect(160, 885 + k * 48, [380, 300, 420][k], 20, 10); g.fill(); });
    righe(['Sceglie l’AI, e fa pochi nomi.'], 64, 1110, 44, 600, C.chiaro, 56);
    logoSu('blu');
  });
  // ---------- 4. cosa cambia (crema): la linea passa in mezzo ----------
  S.push(() => {
    carta(C.crema, 41); disegnaLinea(3, C.blu);
    righe(['Non basta', 'essere nella', 'lista.'], 64, 250, 104, 800, C.nero, 108);
    righe(['Bisogna essere', 'nella risposta.'], 64, 1010, 92, 800, C.blu, 96);
    logoSu('crema');
  });
  // ---------- 5. cosa guarda l'AI (nero) ----------
  S.push(() => {
    carta(C.nero); disegnaLinea(4, C.blu);
    righe(['Per sceglierti,', 'l’AI guarda', 'tre cose:'], 64, 230, 96, 800, C.chiaro, 100);
    const q = ['Cosa sa di te.', 'Da quali fonti lo impara.', 'Quanto si fida.'];
    q.forEach((t, k) => { const y = 560 + k * 140; rett(64, y, 800, 110, 30, '#24262A'); T(`0${k + 1}`, 104, y + 74, 48, 800, C.blu); T(t, 200, y + 72, 44, 700, C.chiaro); });
    logoSu('chiaro');
  });
  // ---------- 6. chiusura (azzurro) ----------
  S.push(() => {
    carta(C.azzurro); disegnaLinea(5, C.blu);
    righe(['Prima: farsi', 'trovare.'], 64, 520, 100, 800, '#5E6B9A', 104);
    righe(['Adesso: farsi', 'scegliere.'], 64, 780, 100, 800, C.nero, 104);
    adesivo('Mandalo a chi ha un’azienda', 400, 1040, -5, C.nero, C.chiaro, 38);
    logoSu('crema');
  });
  const imgs = [], tocca = [];
  for (let i = 0; i < N; i++) { box = []; S[i](); tocca.push(controlla(i)); imgs.push(c.toDataURL('image/png')); }
  return { imgs, tocca };
}, { font, logo });
if (res.errore) { console.error('La linea ha angoli: ' + res.errore); process.exit(1); }
res.imgs.forEach((d, i) => writeFileSync(`${out}/slide-${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
console.log(res.tocca.map((n, i) => `slide ${i + 1}: pixel della linea vicino a testi o riquadri ${n}`).join('\n'));
await browser.close();
