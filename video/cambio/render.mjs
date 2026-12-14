// Rende video.html fotogramma per fotogramma con Chromium e lo passa a ffmpeg.
// Uso: node render.mjs <timeline.json> <uscita> [--fps=30] [--still=t1,t2,...]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [tlPath, out] = process.argv.slice(2);
const opt = Object.fromEntries(process.argv.slice(4).map(a => a.replace(/^--/, '').split('=')));
const fps = +(opt.fps || 30);
const timeline = JSON.parse(readFileSync(tlPath, 'utf8'));

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on('console', m => { if (m.type() === 'error') console.error('pagina:', m.text()); });
page.on('pageerror', e => console.error('errore pagina:', e.message));
await page.addInitScript(([t, m]) => { window.TIMELINE = t; window.MUTO = m; }, [timeline, 'muto' in opt]);
await page.goto(pathToFileURL(resolve(here, process.env.PAGINA || 'cambio.html')).href + (process.env.SETTORE ? '?v=' + process.env.SETTORE : ''));
await page.waitForFunction(() => window.READY === true || window.ERRORE);
const errore = await page.evaluate(() => window.ERRORE);
if (errore) { console.error(errore); await browser.close(); process.exit(1); }
await page.evaluate(() => document.fonts.ready);
const durata = await page.evaluate(() => window.DURATA);
const info = await page.evaluate(() => ({ cues: window.CUES, groups: window.GROUPS }));

if (opt.still) {
  mkdirSync(out, { recursive: true });
  for (const t of opt.still.split(',').map(Number)) {
    await page.evaluate(x => window.seek(x), t);
    await page.screenshot({ path: `${out}/t${t.toFixed(2).padStart(6, '0')}.png` });
  }
  await browser.close();
  process.exit(0);
}

writeFileSync(out.replace(/\.(mp4|mkv)$/, '') + '.info.json', JSON.stringify({ durata, fps, ...info }, null, 1));
const n = Math.ceil(durata * fps);
const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'lossless' in opt ? 'png' : 'mjpeg', '-i', '-',
  ...('lossless' in opt ? ['-c:v', 'libx264rgb', '-preset', 'ultrafast', '-crf', '0', '-pix_fmt', 'rgb24'] : ['-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p']), '-r', String(fps), out], { stdio: ['pipe', 'inherit', 'inherit'] });
const t0 = Date.now();
for (let i = 0; i < n; i++) {
  await page.evaluate(x => window.seek(x), i / fps);
  const buf = await page.screenshot('lossless' in opt ? { type: 'png' } : { type: 'jpeg', quality: 95 });
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (i % 150 === 0) console.log(`${i}/${n} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
ff.stdin.end();
await new Promise(r => ff.on('close', r));
await browser.close();
console.log('fatto', out, n, 'fotogrammi', durata.toFixed(2), 's');
