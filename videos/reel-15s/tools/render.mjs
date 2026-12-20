// Render the reel frame by frame with Playwright, then encode with ffmpeg.
// Usage: node tools/render.mjs [--scale 1] [--out renders/final/newsite-reel-15s-v1.mp4] [--audio cache/mix.wav]
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { extname, join, resolve, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const scale = Number(arg('--scale', '1'));
const out = resolve(root, arg('--out', 'renders/final/newsite-reel-15s-v1.mp4'));
const audio = arg('--audio', 'cache/mix.wav');
const FPS = 30, DUR = 15, N = FPS * DUR;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = createServer(async (q, r) => {
  try { const p = join(root, decodeURIComponent(q.url.split('?')[0])); r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); r.end(await readFile(p)); }
  catch { r.writeHead(404); r.end(); }
}).listen(0);
const port = server.address().port;

const frames = join(root, 'cache', 'frames');
await rm(frames, { recursive: true, force: true }); await mkdir(frames, { recursive: true }); await mkdir(dirname(out), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto(`http://localhost:${port}/src/index.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
const t0 = Date.now();
for (let f = 0; f < N; f++) {
  const url = await page.evaluate(([t, s]) => {
    window.renderFrame(t);
    const c = document.getElementById('c');
    if (s === 1) return c.toDataURL('image/png');
    const o = document.createElement('canvas'); o.width = Math.round(c.width * s); o.height = Math.round(c.height * s);
    o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o.toDataURL('image/png');
  }, [f / FPS, scale]);
  await writeFile(join(frames, String(f).padStart(5, '0') + '.png'), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close(); server.close();
if (errors.length) { console.error('page errors:', errors); process.exit(1); }
console.log(`frames: ${N} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(frames, '%05d.png'),
  '-i', resolve(root, audio), '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS),
  '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log('wrote', out);
