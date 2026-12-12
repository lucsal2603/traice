// Storie in evidenza di TrAIce (Luca, 12/12/2026): copertine dei cerchi e storie verticali 1080x1920.
// Quattro cerchi con storie (Chi siamo, Come funziona, Consigli, Analisi) e la copertina del cerchio Video.
// Regola della linea (CLAUDE.md): dentro ogni cerchio è una sola linea che passa da una storia alla successiva
// alla stessa altezza, cambiando posto (in basso, in alto, in basso...); mai angoli (video/src/penna.js),
// mai sopra testi o riquadri (il programma lo controlla). Zone libere di Instagram: niente testi nei primi
// 260 px in alto e negli ultimi 380 px in basso.
// Uso: node crea.mjs <cartella-uscita>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = (f) => new URL(f, import.meta.url);
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const font = readFileSync(here('../post-ai-milano/fonts/opensans-latin.woff2')).toString('base64');
const logo = readFileSync(here('../post-ai-milano/logo-traice.png')).toString('base64');
const penna = readFileSync(here('../../video/src/penna.js'), 'utf8');
const PROVA = (process.argv.find(x => x.startsWith('--icone=')) || '').slice(8);
const CERCHI = PROVA ? PROVA.split(',').map(i => ({ cartella: 'prova-' + i, icona: i })) : JSON.parse(readFileSync(here('storie.json'), 'utf8'));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id=c width=1080 height=1920></canvas><canvas id=l width=1080 height=1920></canvas>');
await page.addScriptTag({ content: penna });
const res = await page.evaluate(async ({ font, logo, CERCHI }) => {
  const ff = new FontFace('OS', `url(data:font/woff2;base64,${font})`, { weight: '300 800' }); await ff.load(); document.fonts.add(ff);
  const lg = new Image(); lg.src = 'data:image/png;base64,' + logo; await lg.decode();
  const c = document.getElementById('c'), g = c.getContext('2d');
  const lc = document.getElementById('l'), lgx = lc.getContext('2d', { willReadFrequently: true });
  const W = 1080, H = 1920, YT = 270, YB = 1640, DX = 940;
  const C = { blu: '#2345FF', crema: '#F4F1E6', sabbia: '#EADFCC', nero: '#151515', grigio: '#5E5B54', chiaro: '#F7F4EA', azzurro: '#C9D7FF', blusc: '#00238A' };
  // per ogni fondo: colore del titolo, dell'accento, del testo piccolo, della linea, del logo
  const TEMA = {
    blu: { t: C.chiaro, a: C.nero, p: C.azzurro, l: C.chiaro, logo: 'blu' },
    crema: { t: C.nero, a: C.blu, p: C.grigio, l: C.blu, logo: 'crema' },
    sabbia: { t: C.nero, a: C.blu, p: C.grigio, l: C.blu, logo: 'crema' },
    azzurro: { t: C.nero, a: C.blu, p: C.blusc, l: C.blu, logo: 'crema' },
    nero: { t: C.chiaro, a: C.blu, p: '#B9B6AE', l: C.blu, logo: 'chiaro' },
  };
  let box = [];
  const T = (txt, x, y, size, peso, col) => {
    g.font = `${peso} ${size}px OS`; g.fillStyle = col; g.textBaseline = 'alphabetic';
    const w = g.measureText(txt).width; g.fillText(txt, x, y); box.push([x, y - size * 0.8, x + w, y + size * 0.25]); return w;
  };
  const rett = (x, y, w, h, r, col, bordo) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (col) { g.fillStyle = col; g.fill(); } if (bordo) { g.strokeStyle = bordo; g.lineWidth = 4; g.stroke(); } box.push([x, y, x + w, y + h]); };
  const adesivo = (txt, cx, cy, rot, fondo, col, size = 44) => {
    g.save(); g.translate(cx, cy); g.rotate(rot * Math.PI / 180); g.font = `700 ${size}px OS`;
    const w = g.measureText(txt).width + size * 1.3, h = size * 1.9;
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.fillStyle = fondo; g.fill();
    g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(txt, -w / 2 + size * 0.65, 2); g.restore();
    box.push([cx - w / 2 - 10, cy - h / 2 - 20, cx + w / 2 + 10, cy + h / 2 + 20]);
  };
  // testo con parole in accento tra [ ]
  const riga = (r, x, y, size, peso, col, acc) => {
    let xx = x;
    r.split(/(\[[^\]]+\])/).forEach(pz => { if (!pz) return; const ev = pz.startsWith('['); xx += T(ev ? pz.slice(1, -1) : pz, xx, y, size, peso, ev ? acc : col); });
  };
  const carta = (col, seed) => {
    g.fillStyle = col; g.fillRect(0, 0, W, H);
    if (col !== C.crema && col !== C.sabbia) return;
    const im = g.getImageData(0, 0, W, H); let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let k = 0; k < im.data.length; k += 4) { const n = rnd(); if (n < 0.25) { im.data[k + 1]--; im.data[k + 2]--; } else if (n > 0.93) im.data[k]++; }
    g.putImageData(im, 0, 0);
  };
  const logoSu = (tipo, x = 64, y = 1470, alto = 60) => {
    const k = alto / 241, o = document.createElement('canvas'); o.width = lg.width; o.height = lg.height; const og = o.getContext('2d'); og.drawImage(lg, 0, 0);
    if (tipo !== 'crema') {
      const d = og.getImageData(0, 0, o.width, o.height);
      for (let q = 0; q < d.data.length; q += 4) { const blu = d.data[q + 2] > 200 && d.data[q] < 100; const col = blu ? (tipo === 'blu' ? [21, 21, 21] : null) : [247, 244, 234]; if (col) { d.data[q] = col[0]; d.data[q + 1] = col[1]; d.data[q + 2] = col[2]; } }
      og.putImageData(d, 0, 0);
    }
    g.imageSmoothingQuality = 'high'; g.drawImage(o, x, y, lg.width * k, lg.height * k); box.push([x, y, x + lg.width * k, y + lg.height * k]);
  };
  const stellina = (cx, cy, r, col) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); g.fillStyle = col; g.fill(); };

  // ---------- i pezzi di una storia ----------
  function storia(s, i, linea, tm) {
    box = [];
    carta(C[s.fondo], 7 + i * 13);
    g.save(); g.translate(-i * W, 0); g.strokeStyle = tm.l; g.lineWidth = 34; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(linea); g.restore();
    let y = s.y ?? 420;
    if (s.sopra) { T(s.sopra, 70, y, 40, 700, tm.p); y += 60; }
    if (s.numero) { T(s.numero, 60, y + 230, 300, 800, tm.a); y += 300; }
    const ts = s.ts ?? 120;
    (s.titolo || []).forEach(r => { y += ts * 1.04; riga(r, 62, y, ts, 800, tm.t, tm.a); });
    if (s.titolo) y += 40;
    const ps = s.ps ?? 46;
    (s.testo || []).forEach(r => { y += ps * 1.35; riga(r, 70, y, ps, 500, tm.p, tm.t); });
    y += 40;
    for (const e of s.extra || []) y = extra(e, y, tm, s);
    logoSu(tm.logo);
  }
  function extra(e, y, tm, s) {
    if (e.tipo === 'cerca') {
      rett(70, y, 840, 120, 60, '#fff');
      g.strokeStyle = C.grigio; g.lineWidth = 6; g.beginPath(); g.arc(135, y + 55, 18, 0, 7); g.stroke(); g.beginPath(); g.moveTo(149, y + 69); g.lineTo(165, y + 85); g.stroke();
      T(e.testo, 190, y + 78, 52, 600, C.nero); return y + 170;
    }
    if (e.tipo === 'bolla') {
      g.font = '600 48px OS'; const rr = e.righe, h = 60 + rr.length * 64;
      rett(130, y, 780, h, 44, C.blu); rr.forEach((r, k) => T(r, 170, y + 80 + k * 64, 48, 600, C.chiaro)); return y + h + 50;
    }
    if (e.tipo === 'passi') {
      e.righe.forEach((r, k) => { T(String(k + 1), 70, y + 100, 120, 800, tm.a); r.forEach((q, j) => T(q, 190, y + 52 + j * 58, 46, 600, tm.t)); y += 190; });
      return y;
    }
    if (e.tipo === 'etichette') {
      let x = 70; g.font = '700 42px OS';
      e.voci.forEach(v => { const w = g.measureText(v).width + 64; if (x + w > DX - 20) { x = 70; y += 100; } rett(x, y, w, 82, 41, s.fondo === 'nero' ? C.chiaro : '#fff'); T(v, x + 32, y + 56, 42, 700, C.nero); x += w + 18; });
      return y + 140;
    }
    if (e.tipo === 'voci') {
      e.voci.forEach(([a, b]) => { T(a, 70, y + 80, 96, 800, tm.a); T(b, 74, y + 140, 42, 500, tm.p); y += 200; });
      return y;
    }
    if (e.tipo === 'recensione') {
      const h = 110 + e.righe.length * 60; rett(70, y, 840, h, 30, '#fff');
      for (let k = 0; k < 5; k++) stellina(120 + k * 52, y + 50, 20, C.blu);
      e.righe.forEach((r, k) => riga(r, 104, y + 116 + k * 60, 44, 500, C.nero, C.blu)); return y + h + 40;
    }
    if (e.tipo === 'adesivo') { adesivo(e.testo, e.x ?? 700, e.y ?? y + 40, e.rot ?? -6, e.fondo ? C[e.fondo] : C.blu, e.col ? C[e.col] : C.chiaro, e.size ?? 48); return e.y ? y : y + 120; }
    if (e.tipo === 'link') {
      // dove mettere l'adesivo «Link» di Instagram
      g.setLineDash([18, 14]); rett(70, y, 840, 150, 75, null, tm.p); g.setLineDash([]);
      T('qui l’adesivo con il link', 250, y + 92, 38, 600, tm.p); return y + 200;
    }
    return y;
  }
  // ---------- la linea di un cerchio: in basso, poi su a destra, poi in alto... ----------
  function lineaCerchio(n) {
    const X = (i, x) => i * W + x, p = new Pen(-80, YB, 0);
    for (let i = 0; i < n; i++) {
      const c1 = 300 + (i % 3) * 110, ultimo = i === n - 1, giu = i % 2 === 0;
      if (giu) {
        p.flow(X(i, c1), YB).curl(240, 150, -1).flow(X(i, 780), YB + 10);
        if (ultimo) p.flow(X(i, 1160), YB - 20);
        else p.go(X(i, 1000), YB - 380, -90).go(X(i, 1000), YT + 380, -90).go(X(i + 1, 140), YT, 0);
      } else {
        p.flow(X(i, c1), YT).curl(220, 130, 1).flow(X(i, 780), YT + 10);
        if (ultimo) p.flow(X(i, 1160), YT - 20);
        else p.go(X(i, 1000), YT + 380, 90).go(X(i, 1000), YB - 380, 90).go(X(i + 1, 140), YB, 0);
      }
    }
    return p;
  }
  const controlla = (linea, i) => {
    lgx.clearRect(0, 0, W, H); lgx.save(); lgx.translate(-i * W, 0); lgx.lineWidth = 34; lgx.lineCap = 'round'; lgx.stroke(linea); lgx.restore();
    const D = lgx.getImageData(0, 0, W, H).data; let n = 0;
    for (const [x0, y0, x1, y1] of box) for (let y = Math.max(0, y0 - 16 | 0); y < Math.min(H, y1 + 16); y++) for (let x = Math.max(0, x0 - 16 | 0); x < Math.min(W, x1 + 16); x++) if (D[(y * W + x) * 4 + 3] > 0) n++;
    const fuori = box.filter(([x0, y0, x1, y1]) => x1 > DX + 30 || y0 < 250 || y1 > 1560).length;
    return { n, fuori };
  };
  // ---------- copertine: fondo blu, un disegno crema al centro, niente scritte ----------
  function copertina(icona) {
    g.fillStyle = C.blu; g.fillRect(0, 0, W, H);
    g.save(); g.translate(540, 960); g.strokeStyle = C.chiaro; g.fillStyle = C.chiaro; g.lineWidth = 30; g.lineCap = 'round'; g.lineJoin = 'round';
    if (icona === 'ricciolo') { const p = new Pen(-300, 60, 0); p.flow(-120, 50).curl(260, 220, 1).flow(300, 40); g.stroke(new Path2D(p.d)); }
    // lente d'ingrandimento
    if (icona === 'lente') { g.beginPath(); g.arc(-50, -50, 170, 0, 7); g.stroke(); g.beginPath(); g.moveTo(70, 70); g.lineTo(220, 220); g.lineWidth = 46; g.stroke(); g.lineWidth = 30; }
    // punto interrogativo
    if (icona === 'domanda') { g.beginPath(); g.arc(0, -120, 135, Math.PI, Math.PI * 2.25); g.quadraticCurveTo(25, 45, 0, 95); g.lineWidth = 40; g.stroke(); g.beginPath(); g.arc(0, 205, 32, 0, 7); g.fill(); g.lineWidth = 30; }

    // ingranaggio
    if (icona === 'ingranaggio') {
      g.beginPath(); const n = 8;
      for (let k = 0; k < n * 4; k++) { const a = k * Math.PI * 2 / (n * 4) - Math.PI / (n * 4), r = (k % 4 < 2) ? 240 : 190; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.stroke(); g.beginPath(); g.arc(0, 0, 80, 0, 7); g.stroke();
    }
    // il percorso: un punto, il filo con un ricciolo, un altro punto
    if (icona === 'percorso') { const p = new Pen(-240, 120, -50); p.go(-120, -10, 0).curl(180, 150, 1).go(240, -120, -50); g.stroke(new Path2D(p.d)); g.beginPath(); g.arc(-240, 120, 44, 0, 7); g.fill(); g.beginPath(); g.arc(240, -120, 44, 0, 7); g.fill(); }
    // la scintilla dell'AI: quattro punte con i lati curvi, più una piccola accanto
    if (icona === 'scintilla') {
      const sc = (cx, cy, r) => { g.beginPath(); g.moveTo(cx, cy - r); g.quadraticCurveTo(cx, cy, cx + r, cy); g.quadraticCurveTo(cx, cy, cx, cy + r); g.quadraticCurveTo(cx, cy, cx - r, cy); g.quadraticCurveTo(cx, cy, cx, cy - r); g.closePath(); };
      sc(-40, 30, 230); g.stroke(); sc(190, -170, 80); g.fill();
    }
    if (icona === 'fumetto') { g.beginPath(); g.roundRect(-250, -190, 500, 320, 80); g.stroke(); g.beginPath(); g.moveTo(-120, 128); g.quadraticCurveTo(-150, 210, -220, 240); g.quadraticCurveTo(-90, 220, -30, 132); g.stroke(); [-110, 0, 110].forEach(x => { g.beginPath(); g.arc(x, -30, 26, 0, 7); g.fill(); }); }
    if (icona === 'stella') { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 110 : 250; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr + 20); } g.closePath(); g.stroke(); }
    if (icona === 'barre') { [[-180, 90], [-10, 0], [160, -110]].forEach(([x, top], k) => { g.beginPath(); g.roundRect(x - 55, top - 60, 110, 290 - top, 30); k === 2 ? g.fill() : g.stroke(); }); }
    if (icona === 'play') { g.beginPath(); g.arc(0, 0, 260, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-70, -120); g.lineTo(130, 0); g.lineTo(-70, 120); g.closePath(); g.fill(); g.stroke(); }
    g.restore();
    return c.toDataURL('image/png');
  }
  const uscita = [];
  for (const cer of CERCHI) {
    const r = { nome: cer.cartella, copertina: copertina(cer.icona), storie: [], tocca: [] };
    if (cer.storie) {
      const p = lineaCerchio(cer.storie.length); const err = controllaAngoli(p.d);
      if (err.length) return { errore: cer.cartella + ': ' + err.join('; ') };
      const linea = new Path2D(p.d);
      cer.storie.forEach((s, i) => { storia(s, i, linea, TEMA[s.fondo]); r.tocca.push(controlla(linea, i)); r.storie.push(c.toDataURL('image/png')); });
    }
    uscita.push(r);
  }
  return { uscita };
}, { font, logo, CERCHI });
if (res.errore) { console.error('La linea ha angoli: ' + res.errore); process.exit(1); }
let problemi = 0;
for (const r of res.uscita) {
  const dir = `${out}/${r.nome}`; mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/copertina.png`, Buffer.from(r.copertina.split(',')[1], 'base64'));
  r.storie.forEach((d, i) => writeFileSync(`${dir}/storia-${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
  r.tocca.forEach(({ n, fuori }, i) => { if (n || fuori) { problemi++; console.log(`${r.nome} storia ${i + 1}: linea vicino ai testi ${n}, testi fuori dalle zone libere ${fuori}`); } });
}
console.log(problemi ? `${problemi} storie da sistemare` : 'tutto a posto');
await browser.close();
