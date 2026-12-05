// Crea i 5 post (1080x1350 PNG) con le misure di misure.json e le linee di linea*.json.
// Uso: node crea.mjs <cartella-uscita> [cartella-originali per il confronto]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = (f) => new URL(f, import.meta.url);
const [out, orig] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const spec = JSON.parse(readFileSync(here('testi.json')));
const mis = JSON.parse(readFileSync(here('misure.json')));
const linee = [1, 2, 3, 4, 5].map(i => JSON.parse(readFileSync(here(`linea${i}.json`))));
const font = readFileSync(here('fonts/opensans-latin.woff2')).toString('base64');
const logo = readFileSync(here('logo-traice.png')).toString('base64');
const penna = readFileSync(here('../../video/src/penna.js'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id=c width=1080 height=1350></canvas>');
await page.addScriptTag({ content: penna });
await page.evaluate(async (f) => { const ff = new FontFace('OS', `url(data:font/woff2;base64,${f})`, { weight: '300 800' }); await ff.load(); document.fonts.add(ff); }, font);
for (let i = 0; i < 5; i++) {
  const ref = orig ? readFileSync(`${orig}/${i + 1}.png`).toString('base64') : null;
  const r = await page.evaluate(async ({ sl, m, ln, ref, i, logo }) => {
    const c = document.getElementById('c'), g = c.getContext('2d', { willReadFrequently: true });
    const BG = [244, 241, 230], INK = '#151515', BLU = '#2345FF';
    // carta: crema con una grana leggerissima, come l'originale
    const im = g.createImageData(1080, 1350); let seed = 7 + i;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let k = 0; k < im.data.length; k += 4) { const n = rnd(); const d = n < 0.25 ? -1 : n > 0.85 ? 1 : 0; im.data[k] = BG[0] + (n > 0.93 ? 1 : 0); im.data[k + 1] = BG[1] + Math.min(0, d); im.data[k + 2] = BG[2] + Math.min(0, d); im.data[k + 3] = 255; }
    g.putImageData(im, 0, 0);
    // la linea blu: nessun angolo, si controlla prima di disegnarla
    const err = controllaAngoli(ln.d);
    if (err.length) return { errore: err.join('; ') };
    g.strokeStyle = BLU; g.lineWidth = ln.spessore; g.lineCap = 'round'; g.lineJoin = 'round';
    g.stroke(new Path2D(ln.d));
    const txt = (id, color) => {
      const b = sl.blocchi.find(x => x.id === id), p0 = m.find(x => x.id === id);
      // «scala»: testo nuovo più lungo dell'originale, rimpicciolito per non finire sotto la linea
      const p = b.scala ? { ...p0, size: p0.size * b.scala } : p0;
      g.font = `${p.peso} ${p.size}px OS`; g.letterSpacing = `${p.ls}px`; g.fontKerning = 'normal'; g.fillStyle = color; g.textBaseline = 'alphabetic';
      b.righe.forEach((rr, k) => { const a = (p.adj || [])[k] || { ox: 0, oy: 0, sc: 1 }; g.font = `${p.peso} ${p.size * a.sc}px OS`; let x = p.x + a.ox; rr.split('|').forEach((pz, j) => { if (j) x += (p.dx || 0); g.fillText(pz, x, p.y + k * p.lh + a.oy); x += g.measureText(pz).width; }); });
    };
    if (sl.nuvola) {
      // la nuvoletta copre la linea: fondo crema, bordo nero, codina in basso a destra
      const x0 = 148, y0 = 622, x1 = 927, y1 = 957.5, R = 78;
      g.save(); g.fillStyle = 'rgb(247,244,234)';
      g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, R); g.fill();
      g.beginPath(); g.moveTo(760, 957); g.lineTo(852, 1010); g.lineTo(828, 957); g.closePath(); g.fill();
      g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'miter'; g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(828, y1); g.lineTo(x1 - R, y1); g.arcTo(x1, y1, x1, y1 - R, R); g.lineTo(x1, y0 + R); g.arcTo(x1, y0, x1 - R, y0, R);
      g.lineTo(x0 + R, y0); g.arcTo(x0, y0, x0, y0 + R, R); g.lineTo(x0, y1 - R); g.arcTo(x0, y1, x0 + R, y1, R); g.lineTo(758, y1);
      g.stroke();
      g.beginPath(); g.moveTo(758, y1); g.lineTo(852, 1010); g.lineTo(828, y1 - 1); g.stroke();
      g.lineWidth = 1.2; g.beginPath(); g.moveTo(758, y1); g.lineTo(818, y1 - 0.5); g.stroke();
      g.restore();
    }
    if (sl.bottone) { g.fillStyle = BLU; g.beginPath(); g.roundRect(381, 1202, 654, 94, 47); g.fill(); txt('btn', 'rgb(247,244,234)'); }
    for (const b of sl.blocchi) if (b.id !== 'btn' && !b.id.startsWith('logo')) txt(b.id, INK);
    // il logo TrAIce in basso a sinistra (dall'immagine di Luca, «AI» in blu): maiuscole alte 46 px
    const lg = new Image(); lg.src = 'data:image/png;base64,' + logo; await lg.decode();
    const k = 46 / 241; g.imageSmoothingQuality = 'high';
    g.drawImage(lg, 57 - 10 * k, 1217 - 10 * k, lg.width * k, lg.height * k);
    const png = c.toDataURL('image/png');
    let diff = null;
    if (ref) {
      const A = g.getImageData(0, 0, 1080, 1350).data;
      const o = new Image(); o.src = 'data:image/png;base64,' + ref; await o.decode();
      g.drawImage(o, 0, 0); const B = g.getImageData(0, 0, 1080, 1350).data;
      let s = 0, big = 0; const D = g.createImageData(1080, 1350);
      for (let k = 0; k < A.length; k += 4) {
        const d = (Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2])) / 3; s += d; if (d > 60) big++;
        const v = 255 - Math.min(255, d * 3); D.data[k] = 255; D.data[k + 1] = v; D.data[k + 2] = v; D.data[k + 3] = 255;
      }
      g.putImageData(D, 0, 0); diff = { media: s / (A.length / 4), pixel_diversi: big, png: c.toDataURL('image/png') };
    }
    return { png, diff };
  }, { sl: spec[i], m: mis[i], ln: linee[i], ref, i, logo });
  if (r.errore) { console.error(`post ${i + 1}: la linea ha angoli: ${r.errore}`); process.exit(1); }
  writeFileSync(`${out}/post-${i + 1}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
  if (r.diff) { writeFileSync(`${out}/diff-${i + 1}.png`, Buffer.from(r.diff.png.split(',')[1], 'base64')); console.log(`post ${i + 1}: differenza media ${r.diff.media.toFixed(2)}, pixel molto diversi ${r.diff.pixel_diversi} (${(r.diff.pixel_diversi / 14580).toFixed(2)}%)`); }
}
await browser.close();
