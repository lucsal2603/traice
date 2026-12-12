// Carosello «Recensioni: le AI le leggono»: 5 consigli sulle recensioni, senza vendere (7 immagini 1080x1350).
// Regola della linea (CLAUDE.md): cambia posizione in ogni immagine e continua nella successiva alla
// stessa altezza (qui a 1150, 240, 1130, 640, 230, 1150); mai angoli (video/src/penna.js), mai sopra testi o riquadri.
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
  // ---------- la linea, una sola per 7 slide ----------
  // 1: ricciolo in basso; 2: in basso e su per il lato destro; 3: ricciolo in alto e giù a destra;
  // 4: ricciolo in basso e su in diagonale fino a metà; 5: entra a metà, grande ricciolo al centro, esce in alto a destra;
  // 6: ricciolo in alto e giù lungo il lato; 7: ricciolo in basso ed esce
  const X = (i, x) => i * W + x;
  const p = new Pen(-80, 1060, 0);
  p.flow(300, 1080).curl(280, 190, -1).flow(X(0, 900), 1140).flow(X(1, 160), 1150)
   .flow(X(1, 560), 1150).curl(210, 130, 1).go(X(1, 990), 780, -90).go(X(1, 1000), 380, -90).go(X(2, 150), 240, 0)
   .flow(X(2, 460), 235).curl(200, 120, 1).flow(X(2, 800), 250).go(X(2, 990), 640, 90).go(X(3, 130), 1130, 0)
   .flow(X(3, 300), 1140).curl(220, 140, 1).go(X(3, 900), 860, -45).go(X(4, 120), 640, 0)
   .flow(X(4, 380), 650).curl(320, 180, -1).go(X(4, 900), 560, -60).go(X(5, 140), 230, 0)
   .flow(X(5, 500), 215).curl(200, 120, 1).flow(X(5, 820), 240).go(X(5, 990), 700, 90).go(X(6, 140), 1150, 0)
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
  // ---------- il segno di questo carosello: le stelline ----------
  const stella = (cx, cy, r, piena, col, vuota) => {
    g.beginPath();
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    g.closePath(); g.lineJoin = 'round';
    if (piena) { g.fillStyle = col; g.fill(); } else { g.strokeStyle = vuota; g.lineWidth = 5; g.stroke(); }
    box.push([cx - r, cy - r, cx + r, cy + r]);
  };
  // quale consiglio è: n stelline piene su 5
  const stelle = (n, x, y, col, vuota, r = 26) => { for (let k = 0; k < 5; k++) stella(x + r + k * r * 2.5, y, r, k < n, col, vuota); };
  // una recensione: riquadro con stelline e testo
  const recensione = (x, y, w, rr, o = {}) => {
    const { fondo = '#fff', col = C.nero, size = 40, lh = 54, ev = [] } = o;
    const h = 120 + rr.length * lh;
    rett(x, y, w, h, 28, fondo);
    for (let k = 0; k < 5; k++) stella(x + 50 + k * 50, y + 52, 18, true, C.blu);
    g.font = `500 ${size}px OS`;
    rr.forEach((r, k) => {
      let xx = x + 34; const yy = y + 120 + k * lh;
      // le parole tra [ ] sono evidenziate in blu
      r.split(/(\[[^\]]+\])/).forEach(pz => {
        if (!pz) return; const evid = pz.startsWith('['); const t = evid ? pz.slice(1, -1) : pz;
        g.font = `${evid ? 700 : 500} ${size}px OS`; const ww = g.measureText(t).width;
        if (evid) { g.fillStyle = C.azzurro; g.beginPath(); g.roundRect(xx - 6, yy - size * 0.82, ww + 12, size * 1.08, 8); g.fill(); }
        g.fillStyle = evid ? C.blusc : col; g.fillText(t, xx, yy); xx += ww;
      });
    });
    return h;
  };
  // ---------- 1. copertina crema ----------
  S.push(() => {
    carta(C.crema, 11); disegnaLinea(0, C.blu);
    T('Recensioni:', 60, 250, 112, 800, C.nero);
    T('le AI', 60, 370, 112, 800, C.blu);
    T('le leggono.', 60, 490, 112, 800, C.blu);
    righe(['5 consigli per farle', 'lavorare per te.'], 64, 600, 48, 500, C.grigio, 62);
    g.save(); g.translate(560, 860); g.rotate(-4 * Math.PI / 180);
    const b0 = box.length; recensione(-420, -150, 840, ['Camera [silenziosa], a due passi', 'dal [Duomo]. Colazione [ottima].'], {}); 
    for (let k = b0; k < box.length; k++) { const [x0, y0, x1, y1] = box[k]; box[k] = [x0 + 560 - 30, y0 + 860 - 40, x1 + 560 + 30, y1 + 860 + 40]; }
    g.restore();
    logoSu('crema');
  });
  // ---------- 2. consiglio 1: il momento giusto (blu, riquadro bianco) ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(1, C.chiaro);
    rett(70, 200, 810, 780, 40, C.chiaro);
    stelle(1, 130, 300, C.blu, C.azzurro);
    righe(['Chiedile al', 'momento giusto.'], 124, 450, 80, 800, C.nero, 92);
    righe(['Subito dopo un’esperienza', 'bella: al check-out, a fine', 'visita. Con un link diretto,', 'senza passaggi in più.'], 128, 670, 44, 500, C.grigio, 60);
    logoSu('blu');
  });
  // ---------- 3. consiglio 2: i dettagli (sabbia, due recensioni a confronto) ----------
  S.push(() => {
    carta(C.sabbia); disegnaLinea(2, C.blu);
    stelle(2, 64, 420, C.blu, C.grigio);
    T('Chiedi i dettagli.', 60, 550, 84, 800, C.nero);
    righe(['Le domande alle AI sono piene di', 'dettagli. Le recensioni che li', 'contengono rispondono meglio.'], 64, 640, 40, 500, C.grigio, 54);
    recensione(64, 820, 360, ['Tutto ok.'], { fondo: C.crema, col: C.grigio });
    recensione(450, 820, 430, ['[Tranquillo], perfetto', 'per [famiglie].'], { size: 36, lh: 50 });
    logoSu('crema');
  });
  // ---------- 4. consiglio 3: rispondi a tutte (nero) ----------
  S.push(() => {
    carta(C.nero); disegnaLinea(3, C.blu);
    stelle(3, 64, 170, C.blu, '#5E5B54');
    righe(['Rispondi', 'a tutte.'], 56, 360, 130, 800, C.chiaro, 136);
    righe(['Anche alle negative: con calma,', 'con i fatti, firmando col nome.', 'Chi legge, persona o AI, vede', 'un’attività presente.'], 64, 600, 42, 500, '#B9B6AE', 56);
    logoSu('chiaro');
  });
  // ---------- 5. consiglio 4: mai comprarle (crema, grande «no») ----------
  S.push(() => {
    carta(C.crema, 23); disegnaLinea(4, C.blu);
    stelle(4, 64, 130, C.blu, C.grigio);
    righe(['Mai', 'comprarle.'], 56, 300, 120, 800, C.nero, 122);
    adesivo('Vietato', 600, 260, 8, C.blu, C.chiaro, 40);
    righe(['Le recensioni false sono contro', 'le regole delle piattaforme:', 'possono essere tolte e il profilo', 'può essere limitato.'], 64, 930, 42, 500, C.grigio, 56);
    logoSu('crema');
  });
  // ---------- 6. consiglio 5: non solo Google (azzurro, etichette) ----------
  S.push(() => {
    carta(C.azzurro); disegnaLinea(5, C.blu);
    stelle(5, 64, 420, C.blu, C.blusc);
    righe(['Non solo', 'Google.'], 56, 580, 120, 800, C.blu, 122);
    righe(['Le AI leggono più fonti. Cura', 'quelle che contano nel tuo settore.'], 64, 790, 40, 500, C.blusc, 54);
    const et = (t, x, y) => { g.font = '700 38px OS'; const w = g.measureText(t).width + 56; rett(x, y, w, 76, 38, C.chiaro); g.fillStyle = C.nero; g.fillText(t, x + 28, y + 51); return w; };
    let x = 64; ['Hotel:', 'Booking', 'TripAdvisor'].forEach((t, k) => { x += (k ? 16 : 0) + (k ? et(t, x, 900) : (T(t, x, 952, 36, 700, C.blusc), 140)); });
    x = 64; ['Dentisti:', 'MioDottore', 'Google'].forEach((t, k) => { x += (k ? 16 : 0) + (k ? et(t, x, 1000) : (T(t, x, 1052, 36, 700, C.blusc), 170)); });
    logoSu('crema');
  });
  // ---------- 7. chiusura (blu) ----------
  S.push(() => {
    carta(C.blu); disegnaLinea(6, C.chiaro);
    for (let k = 0; k < 5; k++) stella(90 + k * 75, 260, 30, true, C.chiaro);
    righe(['Ogni recensione', 'è una fonte', 'in più.'], 60, 440, 104, 800, C.chiaro, 112);
    righe(['Salva il post per quando chiedi', 'la prossima recensione.'], 64, 800, 46, 500, C.azzurro, 60);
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
