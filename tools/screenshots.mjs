// Renders the README screenshots (docs/*.png) and the link preview (og.png):  node tools/screenshots.mjs
// Math.random is seeded, so the same pictures come out every time.
// Skeleton from the junkdrawer skill: fill in the three TODOs for this project.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(join(execSync('npm root -g').toString().trim(), 'playwright')); }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let body;
  try { body = await readFile(join(root, path === '/' ? 'index.html' : path)); } catch { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/html' });
  res.end(body);
}).listen(0);
const base = `http://localhost:${server.address().port}/`;
const SEED = 4; // change it until the pictures look good
const browser = await pw.chromium.launch();
await mkdir(join(root, 'docs'), { recursive: true });

async function open(viewport, deviceScaleFactor) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(seed => {
    let a = seed; // mulberry32
    Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    if (!localStorage.getItem('elbow-room.v1')) {
      const day = (k) => { const d = new Date(); d.setDate(d.getDate() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      const trees = [];
      for (let L = 1; L <= 23; L++) { const n = L <= 6 ? 5 : L <= 12 ? 6 : 7; trees.push({ k: 'L' + L, n, h: (L * 7) % 5 === 0 ? 1 : 0, t: 40 + L * 9, d: 'medium', at: day(30 - L), kind: 'L' }); if (L % 3 === 0 && L > 9) trees.push({ k: 'D' + day(Math.floor((23 - L) / 3) + 1), n: 8, h: L === 12 ? 2 : 0, t: 300, d: 'medium', at: day(1), kind: 'D' }); }
      localStorage.setItem('elbow-room.v1', JSON.stringify({ v: 1, level: 120, seen: true, settings: { auto: true, clock: true }, trees, games: { L120: { st: null, t: 96, h: 0, done: false } }, best: { 5: 31, 6: 74, 7: 133, 8: 288 }, practice: { n: 7, d: 'medium', key: null } }));
    }
  }, SEED);
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

// Phone screenshots for the README.
{
  const page = await open({ width: 390, height: 844 }, 2);
  await page.waitForSelector('#board .cell');
  const plant = async (rows) => {
    const [n, sol] = await page.evaluate(() => [__elbow.n(), __elbow.solution()]);
    const c = await page.$$('#board .cell');
    for (const y of rows) { const i = y * n + sol[y]; await c[i].click(); await c[i].click(); }
  };
  await plant([1, 4]);
  await page.click('#hint-btn');
  await page.screenshot({ path: join(root, 'docs/phone-play.png') });
  await page.click('#hint-close');
  await plant([...Array(await page.evaluate(() => __elbow.n())).keys()].filter(y => y !== 1 && y !== 4));
  await page.waitForSelector('#win:not([hidden])');
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(root, 'docs/phone-win.png') });
  globalThis.boardShot = (await page.locator('#board').screenshot({ type: 'png' })).toString('base64');
  await page.click('#win-orchard'); await page.waitForTimeout(900);
  await page.screenshot({ path: join(root, 'docs/phone-orchard.png') });
  await page.context().close();
}

// Link preview, 1200 x 630. Either the app itself at that size (like Cairn),
// or a card: the name and one line on the left, the app's real output on the right (like Trick Deck).
{
  const page = await open({ width: 1200, height: 630 }, 1);
  const font = async (f) => (await readFile(join(root, 'fonts', f))).toString('base64');
  await page.setContent(`<style>
    @font-face{font-family:F;src:url(data:font/woff2;base64,${await font('fraunces.woff2')})}
    @font-face{font-family:G;src:url(data:font/woff2;base64,${await font('figtree.woff2')})}
    body{margin:0;width:1200px;height:630px;background:#f3efe3;display:flex;align-items:center;gap:56px;padding:0 70px;box-sizing:border-box;color:#23281f}
    h1{font:600 92px/1 F;margin:0 0 22px;letter-spacing:-.02em}
    p{font:500 34px/1.3 G;margin:0;color:#4d5345;max-width:520px}
    img{width:470px;height:470px;flex:none;border-radius:14px;box-shadow:0 14px 40px rgba(40,50,30,.18)}
  </style><div><h1>Elbow Room</h1><p>Plant one sapling in every row, column and bed. None of them can touch.</p></div><img src="data:image/png;base64,${globalThis.boardShot}">`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(root, 'og.png') });
  await page.context().close();
}

await browser.close();
server.close();
console.log('screenshots written');
