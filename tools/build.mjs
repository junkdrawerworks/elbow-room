// Bundles the game into one self-contained file, dist/elbow-room.html:  node tools/build.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(join(root, p), 'utf8');
const b64 = async (p) => (await readFile(join(root, p))).toString('base64');

let css = await read('css/app.css');
css = css.replace(/url\(\.\.\/fonts\/([\w-]+)\.woff2\)/g, (m, f) => `url(__FONT_${f}__)`);
for (const f of ['figtree', 'fraunces']) css = css.replace(`url(__FONT_${f}__)`, `url(data:font/woff2;base64,${await b64(`fonts/${f}.woff2`)})`);

const strip = (src) => src.replace(/^import .*$/gm, '').replace(/^export (?=(async )?function|const|let|class)/gm, '');
const js = [await read('js/engine.js'), await read('js/edge-guard.js'), await read('js/ladder.js'), await read('js/app.js')].map(strip).join('\n;\n');

let html = await read('index.html');
html = html.replace('<title>Elbow Room</title>', '<title>Elbow Room</title>\n  <meta name="claude:search" content="A logic puzzle game set in a garden, like the Queens or Star Battle puzzles. Plant one sapling in every row, column and coloured garden bed so that no two touch. It has an endless ladder of levels, a daily garden with a streak, hints that explain each deduction, and an orchard of trees for every solve.">');
html = html.replace(/\s*<link rel="(manifest|preload|apple-touch-icon)"[^>]*>/g, '');
html = html.replace('<link rel="icon" href="icon.svg" type="image/svg+xml">', `<link rel="icon" href="data:image/svg+xml;base64,${await b64('icon.svg')}">`);
html = html.replace('<link rel="stylesheet" href="css/app.css">', `<style>\n${css}\n</style>`);
html = html.replace('<script type="module" src="js/app.js"></script>', () => `<script type="module">\n${js}\n</script>`);
await mkdir(join(root, 'dist'), { recursive: true });
await writeFile(join(root, 'dist/elbow-room.html'), html);
console.log('dist/elbow-room.html', (html.length / 1024).toFixed(0), 'KB');
