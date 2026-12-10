// Rende intro.html fotogramma per fotogramma con Chromium e lo passa a ffmpeg, con il mosso:
// ogni fotogramma a 60 fps è la media di 4 istanti (otturatore aperto per tutto il fotogramma).
// Uso: node render.mjs <uscita.mp4> [--fps=60] [--mosso=4] [--still=t1,t2,...]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2];
const opt = Object.fromEntries(process.argv.slice(3).map(a => a.replace(/^--/, '').split('=')));
const fps = +(opt.fps || 60), mosso = +(opt.mosso || 4);
const LOGO = JSON.parse(readFileSync(resolve(here, 'logo-vettoriale.json'), 'utf8'));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('errore pagina:', e.message));
await page.addInitScript(l => { window.LOGO = l; }, LOGO);
await page.goto(pathToFileURL(resolve(here, 'intro.html')).href);
await page.waitForFunction(() => window.READY === true || window.ERRORE);
const errore = await page.evaluate(() => window.ERRORE);
if (errore) { console.error(errore); await browser.close(); process.exit(1); }
const durata = await page.evaluate(() => window.DURATA);

if (opt.still) {
  mkdirSync(out, { recursive: true });
  for (const t of opt.still.split(',').map(Number)) {
    await page.evaluate(x => window.seek(x), t);
    await page.screenshot({ path: `${out}/t${t.toFixed(2).padStart(5, '0')}.png` });
  }
  await browser.close(); process.exit(0);
}

const n = Math.round(durata * fps) * mosso;
const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps * mosso), '-c:v', 'png', '-i', '-',
  '-vf', `tmix=frames=${mosso},select='not(mod(n+1\\,${mosso}))',setpts=N/${fps}/TB,format=yuv420p`,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-r', String(fps), '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const t0 = Date.now();
for (let i = 0; i < n; i++) {
  await page.evaluate(x => window.seek(x), i / (fps * mosso));
  const buf = await page.screenshot({ type: 'png' });
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (i % 200 === 0) console.log(`${i}/${n} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
ff.stdin.end();
await new Promise(r => ff.on('close', r));
await browser.close();
console.log('fatto', out, durata, 's');
