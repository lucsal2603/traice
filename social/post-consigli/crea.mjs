// Carosello di consigli «5 cose che puoi fare oggi per farti trovare dalle AI» (niente vendita):
// 7 immagini 1080x1350. Stile diverso dagli altri post: un'icona per ogni consiglio, la linea
// che corre in alto, fondi crema, azzurro, blu, nero, sabbia. Colori, carattere e logo di TrAIce.
// La linea è una sola per tutto il carosello (crema sul blu, blu sugli altri fondi), fatta con
// video/src/penna.js: mai angoli. Il programma controlla che non passi sopra testi e riquadri.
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
  const R = [[560, 190, 1], [1080 + 330, 210, 1], [2160 + 600, 190, 1], [3240 + 300, 210, 1], [4320 + 620, 195, 1], [5400 + 340, 210, 1], [6480 + 560, 200, 1]];
  const p = new Pen(-80, 230, 0);
  R.forEach(([x, y, lato], k) => { p.flow(x, y).curl(200, 120, lato); const nx = R[k + 1]; p.flow(nx ? (x + 250 + nx[0]) / 2 : N * W + 80, nx ? Math.max(y, nx[1]) + 30 : 230); });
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
  // etichetta «Consiglio n di 5» e icona tonda
  const conta = (n, col) => T(`Consiglio ${n} di 5`, 64, 380, 34, 700, col);
  const icona = (x, y, fondo, disegna) => { g.beginPath(); g.arc(x, y, 70, 0, 7); g.fillStyle = fondo; g.fill(); box.push([x - 70, y - 70, x + 70, y + 70]); g.save(); g.translate(x, y); disegna(); g.restore(); };
  const tratto = (col, w = 9) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; };
  // ---------- 0. copertina: un 5 enorme ----------
  S.push(() => {
    carta(C.crema, 3); disegnaLinea(0, C.blu);
    T('5', 30, 880, 680, 800, C.blu, { ls: -20 });
    righe(['cose che puoi', 'fare oggi per', 'farti trovare', 'dalle AI.'], 445, 470, 78, 800, C.nero, 88);
    adesivo('Salvalo per dopo', 690, 1010, -6, C.nero, C.chiaro, 40);
    logoA(false);
  });
  // ---------- 1. dati uguali ovunque ----------
  S.push(() => {
    carta(C.crema, 13); disegnaLinea(1, C.blu);
    conta(1, C.grigio);
    righe(['Stessi dati,', 'ovunque.'], 64, 500, 112, 800, C.nero, 116);
    const rows = ['Sito', 'Google', 'Portali'];
    rows.forEach((r, k) => {
      const y = 640 + k * 112; rett(64, y, 952, 92, 26, '#FFFFFF');
      T(r, 100, y + 60, 40, 700, C.nero); T('nome, indirizzo, orari, telefono', 330, y + 60, 34, 500, C.grigio);
      g.beginPath(); g.arc(970, y + 46, 26, 0, 7); g.fillStyle = C.blu; g.fill();
      g.save(); g.translate(970, y + 46); tratto(C.chiaro, 6); g.beginPath(); g.moveTo(-11, 1); g.lineTo(-3, 9); g.lineTo(12, -8); g.stroke(); g.restore();
    });
    righe(['Se in un posto c’è un orario diverso,', 'l’AI non sa a chi credere.'], 64, 1020, 42, 500, C.nero, 54);
    logoA(false);
  });
  // ---------- 2. FAQ, risposta nella prima frase (azzurro) ----------
  S.push(() => {
    carta(C.azzurro); disegnaLinea(2, C.blu);
    conta(2, C.blusc);
    righe(['Rispondi alle', 'domande vere.'], 64, 500, 112, 800, C.nero, 116);
    rett(64, 650, 952, 330, 34, '#FFFFFF');
    T('«Avete il parcheggio?»', 110, 735, 46, 800, C.blu);
    T('Sì, gratuito, in via Esempio 4.', 110, 815, 44, 700, C.nero);
    g.fillStyle = '#E8E4DA'; g.beginPath(); g.roundRect(110, 860, 700, 20, 10); g.fill(); g.beginPath(); g.roundRect(110, 900, 560, 20, 10); g.fill();
    adesivo('La risposta nella prima frase', 600, 990, -4, C.blu, C.chiaro, 34);
    righe(['Una pagina di domande e risposte, scritta', 'con le parole che usano i tuoi clienti.'], 64, 1090, 40, 500, C.nero, 52);
    logoA(false);
  });
  // ---------- 3. recensioni con i dettagli (blu) ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(3, C.chiaro);
    conta(3, C.azzurro);
    righe(['Chiedi recensioni', 'con i dettagli.'], 64, 500, 104, 800, C.chiaro, 110);
    rett(64, 640, 952, 300, 40, C.chiaro);
    for (let k = 0; k < 5; k++) { g.save(); g.translate(124 + k * 56, 700); g.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? 11 : 24, a = -Math.PI / 2 + j * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = C.blu; g.fill(); g.restore(); }
    T('«Camera silenziosa, colazione', 110, 800, 44, 700, C.nero);
    T('ottima, a due passi dal Duomo.»', 110, 860, 44, 700, C.nero);
    T('Esempio', 110, 912, 30, 600, C.grigio);
    righe(['Una recensione che dice cosa, dove e per chi', 'aiuta l’AI a capire quando consigliarti.'], 64, 1020, 40, 500, C.chiaro, 52);
    logoA(true);
  });
  // ---------- 4. prova tu (nero, chat) ----------
  S.push(() => {
    carta(C.nero); disegnaLinea(4, C.blu);
    conta(4, '#B9B6AE');
    righe(['Fai tu la prova.'], 64, 500, 112, 800, C.chiaro, 116);
    rett(330, 580, 686, 120, 40, C.blu);
    T('Mi consigli un… a Milano?', 370, 655, 44, 700, C.chiaro);
    rett(64, 740, 700, 230, 40, '#24262A');
    T('1.', 104, 815, 40, 800, '#B9B6AE'); g.fillStyle = '#3A3C41'; g.beginPath(); g.roundRect(160, 795, 440, 22, 11); g.fill();
    T('2.', 104, 870, 40, 800, '#B9B6AE'); g.beginPath(); g.roundRect(160, 850, 360, 22, 11); g.fill();
    T('3.', 104, 925, 40, 800, '#B9B6AE'); g.beginPath(); g.roundRect(160, 905, 480, 22, 11); g.fill();
    righe(['Fai a ChatGPT la domanda di un tuo cliente.', 'Guarda chi nomina e quali siti cita.'], 64, 1050, 40, 500, C.chiaro, 52);
    const k = 46 / 241, o = document.createElement('canvas'); o.width = lg.width; o.height = lg.height; const og = o.getContext('2d'); og.drawImage(lg, 0, 0);
    const d = og.getImageData(0, 0, o.width, o.height);
    for (let q = 0; q < d.data.length; q += 4) { const blu = d.data[q + 2] > 200 && d.data[q] < 100; if (!blu) { d.data[q] = 247; d.data[q + 1] = 244; d.data[q + 2] = 234; } }
    og.putImageData(d, 0, 0); g.drawImage(o, 57 - 10 * k, 1217 - 10 * k, lg.width * k, lg.height * k);
  });
  // ---------- 5. dati strutturati (sabbia, codice) ----------
  S.push(() => {
    carta(C.sabbia); disegnaLinea(5, C.blu);
    conta(5, C.grigio);
    righe(['Parla anche', 'alle macchine.'], 64, 500, 112, 800, C.nero, 116);
    rett(64, 650, 952, 320, 34, C.nero);
    const code = [['{', C.chiaro], ['  "@type": "LocalBusiness",', C.azzurro], ['  "name": "La tua azienda",', C.chiaro], ['  "openingHours": "Mo-Fr 09:00-18:00"', C.chiaro], ['}', C.chiaro]];
    g.font = '500 34px "DejaVu Sans Mono", monospace';
    code.forEach(([t, col], k) => { g.fillStyle = col; g.fillText(t, 104, 715 + k * 54); });
    righe(['Sono i «dati strutturati» (schema.org):', 'dicono alle AI chi sei, dove sei e quando', 'sei aperto, in un formato fatto per loro.'], 64, 1040, 40, 500, C.nero, 52);
    logoA(false);
  });
  // ---------- 6. chiusura: salva ----------
  S.push(() => {
    carta(C.crema, 63); disegnaLinea(6, C.blu);
    righe(['Ti è stato', 'utile?'], 64, 520, 132, 800, C.nero, 136);
    righe(['Salva il post per la prossima volta', 'che aggiorni il sito, e mandalo a chi', 'ha un’azienda.'], 64, 760, 46, 500, C.nero, 60);
    adesivo('Seguici per altri consigli', 560, 1030, -5, C.blu, C.chiaro, 40);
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
