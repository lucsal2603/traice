// Carosello «Le domande sono cambiate»: da due parole su Google a domande intere all'AI, senza vendere (7 immagini 1080x1350).
// Regola della linea (CLAUDE.md): cambia posizione in ogni immagine e continua nella successiva alla stessa altezza;
// mai angoli (video/src/penna.js), mai sopra testi o riquadri (controllato).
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
  // 1: grande ricciolo in basso; 2: ricciolo in basso a sinistra e su per il lato destro; 3: in alto e giù a destra;
  // 4: in basso con due riccioli; 5: su per il lato destro; 6: in alto e giù a destra; 7: grande ricciolo in basso
  const X = (i, x) => i * W + x;
  const p = new Pen(-80, 1010, 0);
  p.flow(380, 1050).curl(300, 200, -1).flow(X(0, 900), 1150).flow(X(1, 160), 1160)
   .flow(X(1, 420), 1165).curl(220, 140, -1).go(X(1, 995), 820, -90).go(X(1, 1000), 400, -90).go(X(2, 150), 240, 0)
   .flow(X(2, 520), 225).curl(210, 130, 1).flow(X(2, 820), 250).go(X(2, 995), 680, 90).go(X(3, 150), 1160, 0)
   .flow(X(3, 420), 1170).curl(200, 120, -1).flow(X(3, 720), 1160).curl(180, 110, -1).flow(X(4, 140), 1160)
   .flow(X(4, 520), 1170).go(X(4, 995), 760, -90).go(X(5, 150), 260, 0)
   .flow(X(5, 470), 240).curl(220, 140, 1).flow(X(5, 820), 270).go(X(5, 995), 700, 90).go(X(6, 150), 1100, 0)
   .flow(X(6, 420), 1120).curl(300, 200, -1).flow(X(6, 1160), 1090);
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
  // barra di ricerca con le due parole di una volta, barrate
  const ricerca = (txt, x, y, fondo, col) => {
    rett(x, y, 620, 92, 46, fondo);
    g.beginPath(); g.arc(x + 50, y + 42, 15, 0, 7); g.strokeStyle = col; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.moveTo(x + 61, y + 53); g.lineTo(x + 72, y + 64); g.stroke();
    const w = T(txt, x + 100, y + 60, 40, 600, col);
    g.fillStyle = col; g.fillRect(x + 96, y + 45, w + 8, 4);
  };
  // la domanda di oggi in una nuvoletta: i dettagli sono evidenziati
  const bolla = (pezzi, x, y, w, fondo, col, colDett, fondoDett, size = 52) => {
    g.font = `800 ${size}px OS`;
    const parole = []; pezzi.forEach(([t, d]) => t.split(' ').forEach(pz => pz && parole.push([pz, d])));
    const righe_ = []; let cur = [], cw = 0; const sp = g.measureText(' ').width;
    parole.forEach(([pz, d]) => { const pw = g.measureText(pz).width; if (cw + pw > w - 90 && cur.length) { righe_.push(cur); cur = []; cw = 0; } cur.push([pz, d, pw]); cw += pw + sp; });
    righe_.push(cur);
    const lh = size * 1.32, h = righe_.length * lh + 70;
    rett(x, y, w, h, 44, fondo);
    righe_.forEach((r, k) => {
      let xx = x + 45; const yy = y + 50 + size * 0.8 + k * lh;
      r.forEach(([pz, d, pw], j) => {
        if (d) { const prossimo = r[j + 1] && r[j + 1][1] === d; g.fillStyle = fondoDett; g.beginPath(); g.roundRect(xx - 6, yy - size * 0.82, pw + 12 + (prossimo ? sp : 0), size * 1.08, 10); g.fill(); }
        g.font = `800 ${size}px OS`; g.fillStyle = d ? colDett : col; g.fillText(pz, xx, yy); xx += pw + sp;
      });
    });
    return y + h;
  };
  const settore = (i, fondo, scuro, kw, domanda, dettagli) => {
    carta(fondo, 30 + i); disegnaLinea(i, C.blu);
    const sec = scuro ? '#B9B6AE' : C.grigio, ink = scuro ? C.chiaro : C.nero;
    T('Prima cercavi', 64, 400, 36, 700, sec);
    ricerca(kw, 64, 430, scuro ? '#24262A' : '#FFFFFF', sec);
    T('Adesso chiedi', 64, 640, 36, 700, scuro ? C.azzurro : C.blu);
    const fine = bolla(domanda, 64, 670, 840, C.blu, C.chiaro, C.blu, C.azzurro);
    T(`${dettagli} dettagli in una domanda sola.`, 64, fine + 75, 40, 700, ink);
    logoSu(scuro ? 'chiaro' : 'crema');
  };
  // ---------- 1. copertina blu ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(0, C.chiaro);
    ricerca('hotel venezia', 64, 300, '#3A57FF', C.azzurro);
    righe(['Le domande', 'sono', 'cambiate.'], 60, 560, 140, 800, C.chiaro, 140);
    T('Adesso sono frasi intere, con i dettagli.', 64, 920, 42, 500, C.azzurro);
    logoSu('blu');
  });
  // ---------- 2-5. quattro settori ----------
  S.push(() => settore(1, C.crema, false, 'hotel venezia', [['Dove dormire a', 0], ['Venezia', 1], ['vicino a San Marco', 2], ['con due bambini', 3], ['?', 0]], 3));
  S.push(() => settore(2, C.sabbia, false, 'commercialista torino', [['Mi consigli un commercialista a', 0], ['Torino', 1], ['esperto di startup', 2], ['?', 0]], 2));
  S.push(() => settore(3, C.nero, true, 'fisioterapia roma', [['Qual è il centro migliore a', 0], ['Roma', 1], ['per la', 0], ['riabilitazione del ginocchio', 2], ['?', 0]], 2));
  S.push(() => settore(4, C.crema, false, 'dentista milano', [['Mi consigli un dentista a', 0], ['Milano', 1], ['aperto il sabato', 2], ['?', 0]], 2));
  // ---------- 6. nero: la lezione ----------
  S.push(() => {
    carta(C.azzurro); disegnaLinea(5, C.blu);
    righe(['Ogni dettaglio', 'è un filtro.'], 60, 500, 118, 800, C.nero, 122);
    righe(['L’AI cerca chi risponde proprio a quel', 'dettaglio: vicino a San Marco, esperto di', 'startup, aperto il sabato.'], 64, 720, 42, 500, C.nero, 56);
    logoSu('crema');
  });
  // ---------- 7. chiusura ----------
  S.push(() => {
    carta(C.crema, 77); disegnaLinea(6, C.blu);
    righe(['Il tuo sito', 'risponde a', 'queste domande?'], 60, 380, 104, 800, C.nero, 110);
    righe(['Scrivi i dettagli che i tuoi clienti', 'cercano: dove sei, per chi lavori,', 'quando sei aperto.'], 64, 760, 42, 500, C.nero, 56);
    adesivo('Salvalo per dopo', 760, 960, -5, C.blu, C.chiaro, 38);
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
