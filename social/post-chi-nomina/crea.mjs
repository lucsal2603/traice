// Carosello «Sai chi nomina l'AI?»: la domanda di un paziente a un'AI e cosa decide chi viene nominato (6 immagini 1080x1350).
// Regola della linea (CLAUDE.md): cambia posizione in ogni immagine e continua nella successiva alla
// stessa altezza (qui a 1150, 240, 1130, 640, 230); mai angoli (video/src/penna.js), mai sopra testi o riquadri.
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
  // 1: ricciolo in basso; 2: in basso e su per il lato destro; 3: ricciolo in alto e giù a destra;
  // 4: ricciolo in basso e su in diagonale fino a metà; 5: entra a metà, grande ricciolo al centro, esce in alto;
  // 6: ricciolo in alto, giù lungo il lato ed esce in basso a destra
  const X = (i, x) => i * W + x;
  const p = new Pen(-80, 1060, 0);
  p.flow(300, 1080).curl(280, 190, -1).flow(X(0, 900), 1140).flow(X(1, 160), 1150)
   .flow(X(1, 560), 1150).curl(210, 130, 1).go(X(1, 990), 780, -90).go(X(1, 1000), 380, -90).go(X(2, 150), 240, 0)
   .flow(X(2, 460), 235).curl(200, 120, 1).flow(X(2, 800), 250).go(X(2, 990), 640, 90).go(X(3, 130), 1130, 0)
   .flow(X(3, 300), 1140).curl(220, 140, 1).go(X(3, 900), 860, -45).go(X(4, 120), 640, 0)
   .flow(X(4, 380), 650).curl(320, 180, -1).go(X(4, 900), 560, -60).go(X(5, 140), 230, 0)
   .flow(X(5, 500), 215).curl(200, 120, 1).flow(X(5, 820), 240).go(X(5, 1000), 700, 90).go(X(5, 1000), 1000, 90).go(X(5, 1160), 1250, 50);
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
  // ---------- il segno di questo carosello: la chat ----------
  // fumetto del paziente (blu, a destra) e risposta dell'AI (bianca, a sinistra, con il pallino)
  const fumetto = (rr, xDestra, y, size = 40, lh = 52, w = null) => {
    g.font = `600 ${size}px OS`; const ww = w ?? Math.max(...rr.map(r => g.measureText(r).width)) + 80;
    const h = 46 + rr.length * lh, x = xDestra - ww;
    g.beginPath(); g.roundRect(x, y, ww, h, [36, 36, 8, 36]); g.fillStyle = C.blu; g.fill(); box.push([x, y, x + ww, y + h]);
    rr.forEach((r, k) => { g.fillStyle = C.chiaro; g.fillText(r, x + 40, y + 20 + size + k * lh); });
    return y + h;
  };
  const risposta = (x, y, w, intro, nomi, o = {}) => {
    const h = 150 + nomi * 86 + (o.coda ? 70 : 0);
    g.beginPath(); g.roundRect(x, y, w, h, [36, 36, 36, 8]); g.fillStyle = '#fff'; g.fill(); box.push([x, y, x + w, y + h]);
    g.fillStyle = C.blu; g.beginPath(); g.arc(x + 52, y + 50, 18, 0, 7); g.fill();
    g.font = '600 30px OS'; g.fillStyle = C.grigio; g.fillText('Risposta dell’AI', x + 84, y + 61);
    g.font = '600 38px OS'; g.fillStyle = C.nero; g.fillText(intro, x + 36, y + 125);
    for (let k = 0; k < nomi; k++) {
      const yy = y + 160 + k * 86;
      g.font = '800 38px OS'; g.fillStyle = C.blu; g.fillText(`${k + 1}.`, x + 36, yy + 32);
      g.fillStyle = C.sabbia; g.beginPath(); g.roundRect(x + 90, yy + 6, [300, 250, 330][k % 3], 34, 17); g.fill();
      g.fillStyle = '#EFE8DC'; g.beginPath(); g.roundRect(x + 90 + [300, 250, 330][k % 3] + 16, yy + 12, 120, 22, 11); g.fill();
    }
    if (o.coda) { g.font = '500 32px OS'; g.fillStyle = C.grigio; g.fillText(o.coda, x + 36, y + h - 40); }
    return y + h;
  };
  // ---------- 1. copertina: la chat ----------
  S.push(() => {
    carta(C.crema, 5); disegnaLinea(0, C.blu);
    T('Sai chi nomina l’AI?', 60, 170, 76, 800, C.nero);
    let y = fumetto(['Mi consigli un dentista a Milano,', 'vicino a Porta Romana?'], 1010, 230);
    risposta(64, y + 36, 800, 'Ecco tre studi che ti consiglio:', 3);
    T('Sei sicuro che sia tu?', 60, 940, 64, 800, C.blu);
    adesivo('Scorri', 900, 930, -6, C.nero, C.chiaro, 36);
    logoSu('crema');
  });
  // ---------- 2. prima / adesso (blu, riquadro chiaro) ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(1, C.chiaro);
    rett(70, 170, 810, 820, 40, C.chiaro);
    T('Prima', 120, 290, 40, 700, C.grigio);
    righe(['Su Google trovava', 'dieci risultati.'], 120, 370, 64, 800, C.nero, 76);
    g.fillStyle = C.sabbia; g.fillRect(120, 500, 700, 5); box.push([120, 500, 820, 505]);
    T('Adesso', 120, 600, 40, 700, C.blu);
    righe(['Chiede all’AI e', 'riceve [pochi nomi].'.replace(/[\[\]]/g, '')], 120, 680, 64, 800, C.nero, 76);
    righe(['E di solito sceglie tra quelli.'], 120, 890, 40, 500, C.grigio, 52);
    logoSu('blu');
  });
  // ---------- 3. come sceglie (sabbia, le fonti come etichette) ----------
  S.push(() => {
    carta(C.sabbia); disegnaLinea(2, C.blu);
    righe(['Come sceglie', 'quei nomi?'], 60, 440, 96, 800, C.nero, 106);
    righe(['Legge quello che trova su di te:'], 64, 650, 40, 500, C.grigio, 54);
    const et = (t, x, y) => { g.font = '700 38px OS'; const w = g.measureText(t).width + 56; rett(x, y, w, 76, 38, '#fff'); g.fillStyle = C.nero; g.fillText(t, x + 28, y + 51); return w + 16; };
    let x = 64; ['il tuo sito', 'le recensioni'].forEach(t => x += et(t, x, 700));
    x = 64; ['i portali come MioDottore'].forEach(t => x += et(t, x, 796));
    x = 64; ['articoli e guide'].forEach(t => x += et(t, x, 892));
    righe(['Se le informazioni sono poche o diverse', 'tra loro, sceglie un altro studio.'], 64, 1040, 38, 600, C.blu, 50);
    logoSu('crema');
  });
  // ---------- 4. i dettagli (nero) ----------
  S.push(() => {
    carta(C.nero); disegnaLinea(3, C.blu);
    righe(['I pazienti', 'chiedono', 'i dettagli.'], 56, 230, 104, 800, C.chiaro, 112);
    fumetto(['aperto il sabato?'], 740, 520, 38, 50);
    fumetto(['anche per chi ha paura?'], 740, 620, 38, 50);
    righe(['Se il tuo sito non lo dice,', 'l’AI non può saperlo.'], 64, 790, 42, 600, '#B9B6AE', 56);
    logoSu('chiaro');
  });
  // ---------- 5. la prova (crema) ----------
  S.push(() => {
    carta(C.crema, 31); disegnaLinea(4, C.blu);
    T('Fai tu la prova.', 56, 200, 96, 800, C.nero);
    righe(['Fai a ChatGPT, Gemini e Perplexity', 'la domanda di un tuo paziente.'], 64, 300, 42, 500, C.grigio, 56);
    righe(['Guarda se ci sei,', 'e quali siti cita.'], 64, 990, 64, 800, C.blu, 76);
    logoSu('crema');
  });
  // ---------- 6. chiusura: Scrivimi ANALISI (azzurro) ----------
  S.push(() => {
    carta(C.azzurro); disegnaLinea(5, C.blu);
    righe(['Vuoi sapere', 'chi nomina l’AI', 'al posto tuo?'], 56, 430, 84, 800, C.nero, 94);
    T('Scrivimi', 64, 720, 54, 700, C.blusc);
    rett(64, 750, 520, 140, 30, C.blu);
    g.font = '800 92px OS'; g.fillStyle = C.chiaro; g.fillText('ANALISI', 98, 852);
    T('in DM.', 610, 852, 54, 700, C.blusc);
    righe(['Facciamo 10 domande del tuo settore', 'a 8 AI. Il report arriva in 48 ore.'], 64, 990, 38, 500, C.blusc, 52);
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
