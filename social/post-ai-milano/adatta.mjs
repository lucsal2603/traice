// Trova dimensione, interlinea, posizione, peso e spaziatura dei testi
// confrontandoli pixel per pixel con le immagini originali.
// Uso: node adatta.mjs <cartella-originali> > misure.json
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2];
const spec = JSON.parse(readFileSync(new URL('testi.json', import.meta.url)));
const font = readFileSync(new URL('fonts/opensans-latin.woff2', import.meta.url)).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id=c width=1080 height=1350></canvas>');
await page.evaluate(async (f) => {
  const ff = new FontFace('OS', `url(data:font/woff2;base64,${f})`, { weight: '300 800' });
  await ff.load(); document.fonts.add(ff);
}, font);
const out = [];
for (let i = 0; i < spec.length; i++) {
  const img = readFileSync(`${dir}/${i + 1}.png`).toString('base64');
  const res = await page.evaluate(async ({ img, sl }) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + img; await im.decode();
    const c = document.getElementById('c'), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0); const O = g.getImageData(0, 0, 1080, 1350).data;
    const ris = [];
    for (const b of sl.blocchi) {
      const [ax, ay, bx, by] = b.area, w = bx - ax, h = by - ay;
      const T = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = ((y + ay) * 1080 + x + ax) * 4; const sm = O[k] + O[k + 1] + O[k + 2], blu = O[k + 2] > 180 && O[k] < 130; T[y * w + x] = b.maschera === 'tutto' ? ((sm < 300 || blu) ? 1 : 0) : b.maschera === 'chiaro' ? (sm > 600 ? 1 : 0) : b.maschera === 'blu' ? (blu ? 1 : 0) : (sm < 300 ? 1 : 0); }
      const score = (p) => {
        g.clearRect(0, 0, 1080, 1350);
        g.font = `${p.peso} ${p.size}px OS`; g.letterSpacing = `${p.ls}px`; g.fontKerning = 'normal'; g.fillStyle = '#000'; g.textBaseline = 'alphabetic';
        b.righe.forEach((rr, k) => { const a = (p.adj || [])[k] || { ox: 0, oy: 0, sc: 1 }; g.font = `${p.peso} ${p.size * a.sc}px OS`; let x = p.x + a.ox; rr.split('|').forEach((pz, j) => { if (j) x += (p.dx || 0); g.fillText(pz, x, p.y + k * p.lh + a.oy); x += g.measureText(pz).width; }); });
        const D = g.getImageData(ax, ay, w, h).data; let I = 0, U = 0;
        for (let n = 0; n < w * h; n++) { const a = D[n * 4 + 3] > 127 ? 1 : 0; I += a & T[n]; U += a | T[n]; }
        return I / U;
      };
      // la prima riga dell'originale: alto dell'inchiostro, per partire vicino
      let best = null;
      const pesi = b.peso >= 700 ? [650, 700, 750, 800] : [400, 450, 500, 550, 600];
      for (const peso of pesi) {
        // partenza dalle misure dell'inchiostro: alto, basso, sinistra e destra del blocco
        let top = h, bot = 0, lft = w, rgt = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (T[y * w + x]) { top = Math.min(top, y); bot = Math.max(bot, y); lft = Math.min(lft, x); rgt = Math.max(rgt, x); }
        g.font = `${peso} 100px OS`; g.letterSpacing = '0px';
        const M = b.righe.map(r => g.measureText(r.replace('|', '')));
        const wmax = Math.max(...M.map(m => m.actualBoundingBoxRight + m.actualBoundingBoxLeft));
        const size = 100 * (rgt - lft) / wmax, k = size / 100;
        const y0 = ay + top + M[0].actualBoundingBoxAscent * k;
        const yN = ay + bot - M[M.length - 1].actualBoundingBoxDescent * k;
        const lh = M.length > 1 ? (yN - y0) / (M.length - 1) : b.lh;
        let p = { dx: 0, peso, size, lh, x: ax + lft + M[0].actualBoundingBoxLeft * k, y: y0, ls: 0 }, s = score(p);
        for (const st of [2, 1, 0.5, 0.25, 0.125]) {
          let mig = true;
          while (mig) {
            mig = false;
            for (const k of (b.righe.some(r => r.includes('|')) ? ['y', 'x', 'size', 'lh', 'ls', 'dx'] : ['y', 'x', 'size', 'lh', 'ls'])) for (const sg of [1, -1]) {
              const q = { ...p, [k]: p[k] + sg * (k === 'ls' ? st / 4 : st) }; const sq = score(q);
              if (sq > s + 1e-5) { p = q; s = sq; mig = true; }
            }
          }
        }
        // ogni riga da sola: piccoli spostamenti e scala
        p.adj = b.righe.map(() => ({ ox: 0, oy: 0, sc: 1 }));
        for (let k = 0; k < b.righe.length; k++) for (const st of [1, 0.5, 0.25]) {
          let mig = true;
          while (mig) {
            mig = false;
            for (const key of ['ox', 'oy', 'sc']) for (const sg of [1, -1]) {
              const adj = p.adj.map(o => ({ ...o })); adj[k][key] += sg * (key === 'sc' ? st * 0.004 : st);
              const q = { ...p, adj }; const sq = score(q);
              if (sq > s + 1e-5) { p = q; s = sq; mig = true; }
            }
          }
        }
        if (!best || s > best.s) best = { ...p, s };
      }
      ris.push({ id: b.id, ...best });
    }
    return ris;
  }, { img, sl: spec[i] });
  out.push(res);
  console.error(i + 1, res.map(r => `${r.id}: peso ${r.peso} size ${r.size} lh ${r.lh} x ${r.x} y ${r.y} ls ${r.ls} IoU ${r.s.toFixed(3)}`).join(' | '));
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
