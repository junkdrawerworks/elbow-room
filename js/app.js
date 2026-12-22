import { generate, nextStep, settle, shadow } from './engine.js';
import { guardEdges } from './edge-guard.js';
import { LADDER, ladderPuzzle } from './ladder.js';

const $ = (s) => document.querySelector(s);
const STORE = 'elbow-room.v1';
const COLORS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'tan', 'grey'];
const DIFF = { easy: 'Gentle', medium: 'Tricky', hard: 'Tough' };
const LABEL = { ...DIFF, expert: 'Thorny' };
const HARDEST = { single: 'easy', confined: 'easy', crowd: 'easy', block: 'medium', group2: 'hard', group3: 'hard', group4: 'hard', trial: 'expert' };
const framed = (() => { try { return window.top !== window; } catch { return true; } })();

// ---------- saves ----------
const blank = () => ({ v: 1, level: 1, settings: { auto: false, clock: true }, trees: [], games: {}, best: {}, seen: false, practice: { n: 7, d: 'medium', key: null } });
let save;
try { save = Object.assign(blank(), JSON.parse(localStorage.getItem(STORE) || 'null') || {}); } catch { save = blank(); }
// December 2026: the ladder became a fixed set of mined gardens (300, then 1,000). Half-done ladder gardens from before
// belong to other boards, so they go. The orchard stays, and a player on the 300 set keeps their place: their level
// moves to the same point of difficulty in the longer ladder.
function migrate() {
  if (save.ladder === 3) return;
  for (const k of Object.keys(save.games)) if (k[0] === 'L' && !save.games[k].done) delete save.games[k];
  if (save.ladder === 2) save.level = save.level <= 300 ? 1 + Math.round((save.level - 1) * LADDER.length / 300) : LADDER.length + save.level - 300;
  save.ladder = 3;
}
migrate();
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(save)); } catch { /* storage full or blocked */ } };

// ---------- which garden is which ----------
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const DAILY = [[10, 'hard'], [7, 'medium'], [7, 'hard'], [8, 'medium'], [8, 'hard'], [9, 'medium'], [9, 'hard']];
const TIERS = [[3, 5, ['easy']], [6, 5, ['medium']], [12, 6, ['easy', 'medium']], [20, 7, ['easy', 'medium', 'medium']], [30, 7, ['medium', 'hard']], [42, 8, ['easy', 'medium', 'hard']], [56, 9, ['medium', 'medium', 'hard']]];
export function ladderSpec(L) {
  for (const [upTo, n, mix] of TIERS) if (L <= upTo) return [n, mix[L % mix.length]];
  return [[8, 9, 10][L % 3], ['medium', 'hard', 'hard'][L % 3]];
}
function spec(key) {
  if (key[0] === 'L') {
    const L = +key.slice(1), c = ladderPuzzle(L);
    if (c) return { n: c.n, d: HARDEST[c.hardest], title: `Level ${L}`, kind: 'L', curated: c, of: LADDER.length };
    const [n, d] = ladderSpec(L); return { n, d, seed: `ladder-${L}`, title: `Level ${L}`, kind: 'L' };
  }
  if (key[0] === 'D') { const date = key.slice(1); const [y, m, dd] = date.split('-').map(Number); const wd = new Date(y, m - 1, dd).getDay(); const [n, d] = DAILY[wd]; return { n, d, seed: `daily-${date}`, title: 'Today’s garden', kind: 'D', date }; }
  const [, n, d, seed] = key.split(':'); return { n: +n, d, seed, title: 'Practice', kind: 'P' };
}
const cache = new Map();
function puzzleFor(key) {
  if (!cache.has(key)) { const s = spec(key); cache.set(key, s.curated || generate(s.n, s.seed, s.d)); }
  return cache.get(key);
}

// ---------- current game ----------
let key, P, S, st, hist = [], won = false, hint = null, ticking = null, lastTick = 0;
const cells = [];
const board = $('#board');

function open(k) {
  key = k; S = spec(k); P = puzzleFor(k);
  const g = save.games[k] || (save.games[k] = { st: null, t: 0, h: 0, done: false });
  st = g.st ? Int8Array.from(g.st) : new Int8Array(P.n * P.n);
  hist = []; won = g.done; hint = null;
  $('#hint-bar').hidden = true;
  build(); render(); status();
  if (won) { showWon(false); } else { $('#win').hidden = true; board.classList.remove('won'); }
  persist();
}

function build() {
  const n = P.n; board.style.setProperty('--n', n); board.innerHTML = ''; cells.length = 0;
  board.classList.remove('won');
  for (let i = 0; i < n * n; i++) {
    const c = document.createElement('button');
    c.className = 'cell'; c.dataset.i = i; c.tabIndex = i === 0 ? 0 : -1; c.setAttribute('role', 'gridcell');
    c.style.setProperty('--bed', `var(--b${P.beds[i]})`);
    const x = i % n, y = (i / n) | 0, b = P.beds[i], thick = '2.5px';
    if (y === 0 || P.beds[i - n] !== b) c.style.setProperty('--t', y === 0 ? '0' : thick);
    if (x === n - 1 || P.beds[i + 1] !== b) c.style.setProperty('--r', x === n - 1 ? '0' : thick);
    if (y === n - 1 || P.beds[i + n] !== b) c.style.setProperty('--b', y === n - 1 ? '0' : thick);
    if (x === 0 || P.beds[i - 1] !== b) c.style.setProperty('--l', x === 0 ? '0' : thick);
    board.appendChild(c); cells.push(c);
  }
}

export const SAPLING = '<svg class="sprout sapling" viewBox="0 0 24 24" aria-hidden="true"><path class="stem" d="M12 21.5V11" stroke-width="2.2" stroke-linecap="round" fill="none"/><path class="leaf" d="M12 14C7 14 4.5 10.5 4.5 7c4.5 0 7.5 2.5 7.5 7Z"/><path class="leaf" d="M12 11.5c0-5 3-7.5 7.5-7.5 0 4-3 7.5-7.5 7.5Z"/></svg>';
export function treeSvg({ fruit = false, size = 1, hue = 0, cls = '' } = {}) {
  const s = size, tw = 3 * s, th = 9 * s, r = 7 * s, cy = 22 - th - r + 3 * s;
  const fr = fruit ? [[-3.2, -1.6], [2.8, -2.6], [0.6, 2.6], [-1.2, -4.6], [3.6, 1.6]].map(([dx, dy]) => `<circle class="fruit" cx="${12 + dx * s}" cy="${cy + dy * s}" r="${1.05 * s}"/>`).join('') : '';
  return `<svg class="tree ${cls}" viewBox="0 0 24 24" aria-hidden="true" style="filter:hue-rotate(${hue}deg)"><rect class="trunk" x="${12 - tw / 2}" y="${22 - th}" width="${tw}" height="${th}" rx="${tw / 3}"/><circle class="canopy" cx="12" cy="${cy}" r="${r}"/><circle class="canopy2" cx="${12 - 2.2 * s}" cy="${cy - 2.2 * s}" r="${r * 0.5}"/>${fr}</svg>`;
}

function conflicts() {
  const n = P.n, sp = []; for (let i = 0; i < n * n; i++) if (st[i] === 2) sp.push(i);
  const bad = new Set();
  for (let a = 0; a < sp.length; a++) for (let b = a + 1; b < sp.length; b++) {
    const i = sp[a], j = sp[b], xi = i % n, yi = (i / n) | 0, xj = j % n, yj = (j / n) | 0;
    if (xi === xj || yi === yj || P.beds[i] === P.beds[j] || (Math.abs(xi - xj) <= 1 && Math.abs(yi - yj) <= 1)) { bad.add(i); bad.add(j); }
  }
  return { sp, bad };
}

function render() {
  const n = P.n, { bad } = conflicts();
  const autoSet = new Set();
  if (save.settings.auto) for (let i = 0; i < n * n; i++) if (st[i] === 2) shadow(n, P.beds, i).forEach(j => autoSet.add(j));
  const focus = new Set(hint?.focus || []), target = new Set([...(hint?.clear || []), ...(hint?.place || [])]);
  cells.forEach((c, i) => {
    const v = st[i];
    let want = v === 2 ? (won ? 'tree' : 'sap') : won ? '' : v === 1 ? 'x' : autoSet.has(i) ? 'auto' : '';
    if (!won && v === 0 && hint?.clear?.includes(i)) want = 'px';
    if (!won && v !== 2 && hint?.place?.includes(i)) want = 'ps';
    if (c.dataset.v !== want) {
      c.dataset.v = want;
      c.innerHTML = want === 'sap' ? SAPLING : want === 'ps' ? SAPLING.replace('class="sprout sapling"', 'class="sapling ghost"') : want === 'tree' ? treeSvg({ fruit: !save.games[key].h, cls: 'sprout' }) : (want === 'x' || want === 'auto' || want === 'px') ? '<span class="x"></span>' : '';
      if (want === 'tree') c.style.setProperty('--k', (i / P.n) | 0);
    }
    c.classList.toggle('preview', want === 'px');
    c.classList.toggle('auto', want === 'auto');
    c.classList.toggle('bad', bad.has(i));
    c.classList.toggle('focus', focus.has(i) && !target.has(i));
    c.classList.toggle('target', target.has(i));
    const y = ((i / n) | 0) + 1, x = (i % n) + 1;
    c.setAttribute('aria-label', `Row ${y}, column ${x}, ${COLORS[P.beds[i]]} bed${v === 2 ? ', sapling' : v === 1 ? ', marked empty' : ''}`);
  });
  $('#undo-btn').disabled = won || !hist.length;
  $('#clear-btn').disabled = won || !st.some(v => v);
  $('#hint-btn').disabled = won;
}

function status() {
  $('#title').textContent = S.title;
  const bits = [`${P.n}×${P.n}`, LABEL[S.d]];
  if (S.of) bits.push(`${key.slice(1)} of ${S.of.toLocaleString("en-US")}`);
  if (S.kind === 'D') bits.unshift(new Date(S.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }));
  $('#sub').textContent = bits.join(' · ');
  clockText();
}
const fmt = (t) => { t = Math.round(t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(s).padStart(2, '0'); };
function clockText() { const c = $('#clock'); c.textContent = fmt(save.games[key]?.t || 0); c.classList.toggle('off', !save.settings.clock); }

function tick() {
  const now = performance.now();
  if (!won && document.visibilityState === 'visible' && !$('#play').hidden && $('#sheet').hidden) {
    save.games[key].t += Math.min(5, (now - lastTick) / 1000);
    clockText();
  }
  lastTick = now;
}

// ---------- moves ----------
function commit(before) {
  if (before.every((v, i) => v === st[i])) return;
  hist.push(before); if (hist.length > 300) hist.shift();
  const g = save.games[key]; g.st = Array.from(st);
  if (hint) { hint = null; $('#hint-bar').hidden = true; }
  render(); persist(); checkWin();
}
const cycle = (v) => (v + 1) % 3;

let drag = null;
board.addEventListener('pointerdown', (e) => {
  const c = e.target.closest('.cell'); if (!c || won) return;
  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  drag = { start: +c.dataset.i, mode: null, before: Int8Array.from(st), id: e.pointerId };
});
board.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.cell');
  if (!el) return;
  const i = +el.dataset.i;
  if (drag.mode === null) {
    if (i === drag.start) return;
    const v = st[drag.start];
    drag.mode = v === 0 ? 'mark' : v === 1 ? 'erase' : 'none';
    paint(drag.start);
  }
  paint(i);
});
function paint(i) {
  if (drag.mode === 'mark' && st[i] === 0) st[i] = 1;
  else if (drag.mode === 'erase' && st[i] === 1) st[i] = 0;
  else return;
  render();
}
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.mode === null && e.type === 'pointerup') { st[drag.start] = cycle(st[drag.start]); cells.forEach((c, k) => c.tabIndex = k === drag.start ? 0 : -1); }
  const before = drag.before; drag = null; commit(before);
};
board.addEventListener('pointerup', endDrag);
board.addEventListener('pointercancel', endDrag);

board.addEventListener('keydown', (e) => {
  const c = e.target.closest('.cell'); if (!c) return;
  const n = P.n; let i = +c.dataset.i;
  const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[e.key];
  if (mv !== undefined) {
    const j = i + mv; if (j < 0 || j >= n * n || (Math.abs(mv) === 1 && ((j / n) | 0) !== ((i / n) | 0))) return;
    e.preventDefault(); c.tabIndex = -1; cells[j].tabIndex = 0; cells[j].focus(); return;
  }
  if (won) return;
  const set = { ' ': null, Enter: null, x: 1, X: 1, s: 2, S: 2, Backspace: 0, Delete: 0 };
  if (!(e.key in set)) return;
  e.preventDefault();
  const before = Int8Array.from(st);
  st[i] = set[e.key] === null ? cycle(st[i]) : (st[i] === set[e.key] ? 0 : set[e.key]);
  commit(before);
});

$('#undo-btn').onclick = () => { if (!hist.length || won) return; st = hist.pop(); save.games[key].st = Array.from(st); hint = null; $('#hint-bar').hidden = true; render(); persist(); };
$('#clear-btn').onclick = () => { if (won) return; const before = Int8Array.from(st); st.fill(0); commit(before); };

// ---------- hints ----------
function findHint() {
  const n = P.n, sol = new Set(Array.from(P.solution, (c, y) => y * n + c));
  for (let i = 0; i < n * n; i++) if (st[i] === 2 && !sol.has(i)) return { focus: [i], place: [], clear: [], fix: [[i, 0]], text: 'This sapling can’t be part of the answer. Take it out, and the hint can show you what comes next.' };
  for (let i = 0; i < n * n; i++) if (st[i] === 1 && sol.has(i)) return { focus: [i], place: [], clear: [], fix: [[i, 0]], text: 'This square is marked empty, but the answer needs a sapling here. Clear the mark and carry on.' };
  if (!save.settings.auto) {
    const imp = implied();
    if (imp.length) { const src = []; for (let i = 0; i < n * n; i++) if (st[i] === 2) src.push(i); return { focus: src, clear: imp, place: [], text: imp.length === 1 ? 'Your saplings already rule this square out: it shares a row, column or bed with one, or touches it.' : 'Your saplings already rule these squares out: each shares a row, column or bed with one, or touches it.' }; }
  }
  const s2 = Int8Array.from(st); settle(n, P.beds, s2);
  const step = nextStep(P, s2, (b) => COLORS[b]);
  return step && step.kind !== 'stuck' ? step : null;
}
function implied() {
  const n = P.n, out = [];
  for (let i = 0; i < n * n; i++) if (st[i] === 2) for (const j of shadow(n, P.beds, i)) if (st[j] === 0 && !out.includes(j)) out.push(j);
  return out;
}
$('#hint-btn').onclick = () => {
  if (won) return;
  let h = findHint();
  if (!h) { const n = P.n; const y = [...Array(n).keys()].find(y => st[y * n + P.solution[y]] !== 2); h = { focus: [], clear: [], place: [y * n + P.solution[y]], text: 'Here’s a sapling to get you moving again.' }; }
  hint = h;
  save.games[key].h++; persist();
  $('#hint-text').textContent = h.text;
  $('#hint-apply').textContent = h.fix ? 'Fix it' : 'Do it for me';
  $('#hint-bar').hidden = false;
  render();
};
$('#hint-close').onclick = () => { hint = null; $('#hint-bar').hidden = true; render(); };
$('#hint-apply').onclick = () => {
  if (!hint) return;
  const before = Int8Array.from(st), h = hint;
  if (h.fix) for (const [i, v] of h.fix) st[i] = v;
  for (const i of h.clear) if (st[i] === 0) st[i] = 1;
  for (const i of h.place) { st[i] = 2; for (const j of shadow(P.n, P.beds, i)) if (st[j] === 0) st[j] = 1; }
  hint = null; $('#hint-bar').hidden = true;
  commit(before);
};

// ---------- winning ----------
function checkWin() {
  const { sp, bad } = conflicts();
  if (sp.length !== P.n || bad.size) return;
  won = true;
  const g = save.games[key]; g.done = true; g.st = Array.from(st);
  const tree = { k: key, n: P.n, h: g.h, t: Math.round(g.t), d: S.d, at: today(), kind: S.kind };
  save.trees.push(tree);
  const bk = `${P.n}`; if (!save.best[bk] || g.t < save.best[bk]) { save.best[bk] = Math.round(g.t); tree.best = true; }
  if (S.kind === 'L' && +key.slice(1) === save.level) save.level++;
  newTree = save.trees.length - 1;
  persist();
  showWon(true);
}
let newTree = -1;

function showWon(fresh) {
  const g = save.games[key];
  board.classList.add('won');
  hint = null; render();
  const t = fmt(g.t), hints = g.h ? `${g.h} hint${g.h > 1 ? 's' : ''}` : 'no hints';
  let title = 'Planted';
  const best = fresh && save.best[P.n] === Math.round(g.t) && save.trees.filter(t => t.n === P.n).length > 1;
  let text = `${best ? 'A new best for' : 'Planted'} ${P.n}×${P.n} in ${t}, with ${hints}.`;
  text += g.h ? ' A tree goes in your orchard. Solve one without a hint and its tree bears fruit.' : ' That earns a fruit tree in your orchard.';
  if (S.kind === 'D') { title = fresh ? 'Today’s garden is planted' : 'Already planted today'; text += ` ${streakLine()} A new garden comes at midnight.`; }
  if (S.kind === 'L') title = `Level ${key.slice(1)} planted`;
  $('#win-title').textContent = title; $('#win-text').textContent = text;
  $('#win-next').textContent = S.kind === 'L' ? `Level ${save.level}` : S.kind === 'D' ? `Back to the ladder` : 'Another practice garden';
  const showCard = () => { if (key === lastKeyShown()) $('#win').hidden = false; };
  $('#hint-bar').hidden = true;
  if (fresh) setTimeout(showCard, 1100); else showCard();
}
const lastKeyShown = () => key;

function dailyDates() { return new Set(save.trees.filter(t => t.kind === 'D').map(t => t.k.slice(1))); }
export function streaks(dates, now = today()) {
  const has = (d) => dates.has(d);
  const shift = (d, k) => { const [y, m, dd] = d.split('-').map(Number); const x = new Date(y, m - 1, dd + k); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  let cur = 0, d = has(now) ? now : shift(now, -1);
  while (has(d)) { cur++; d = shift(d, -1); }
  let best = 0;
  for (const s of dates) { if (has(shift(s, -1))) continue; let k = 0, x = s; while (has(x)) { k++; x = shift(x, 1); } best = Math.max(best, k); }
  return { cur, best };
}
function streakLine() { const { cur } = streaks(dailyDates()); return cur > 1 ? `That’s ${cur} days in a row.` : 'Come back tomorrow to start a streak.'; }

$('#win-next').onclick = () => {
  $('#win').hidden = true;
  if (S.kind === 'L') open(`L${save.level}`);
  else if (S.kind === 'D') { setTab('ladder'); }
  else practiceGo();
};
$('#win-orchard').onclick = () => { $('#win').hidden = true; setTab('orchard'); };

// ---------- tabs ----------
let tab = 'ladder';
function setTab(t) {
  tab = t;
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $('#play').hidden = t === 'orchard'; $('#orchard').hidden = t !== 'orchard';
  if (t === 'orchard') { $('#win').hidden = true; drawOrchard(); }
  else if (t === 'ladder') open(`L${save.level}`);
  else open(`D${today()}`);
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));

// ---------- orchard ----------
function hueFor(t, k) { let h = 0; for (const ch of t.k) h = (h * 31 + ch.charCodeAt(0)) | 0; return ((h % 40) + 40) % 40 - 20 + (k % 3) * 3; }
function drawOrchard() {
  const f = $('#field'), trees = save.trees;
  $('#orchard-count').textContent = trees.length ? `${trees.length} tree${trees.length > 1 ? 's' : ''} planted` : 'Your orchard';
  const fruit = trees.filter(t => !t.h).length;
  $('#orchard-sub').textContent = trees.length ? (fruit ? `${fruit} bear${fruit === 1 ? 's' : ''} fruit: solved without a hint.` : 'None bear fruit yet. Solve a garden without a hint and its tree does.') : 'Every garden you solve plants a tree here.';
  f.innerHTML = trees.length ? '' : '<p class="empty">Nothing planted yet.</p>';
  trees.forEach((t, k) => {
    const d = document.createElement('div'); d.className = 't' + (k === newTree ? ' new' : '');
    d.title = `${t.kind === 'D' ? 'Daily' : t.kind === 'L' ? 'Level ' + t.k.slice(1) : 'Practice'} · ${t.n}×${t.n} · ${fmt(t.t)}${t.h ? '' : ' · no hints'}`;
    d.innerHTML = treeSvg({ fruit: !t.h, size: 0.72 + (t.n - 5) * 0.055, hue: hueFor(t, k) });
    f.appendChild(d);
  });
  newTree = -1;
  const { cur, best } = streaks(dailyDates());
  const times = Object.keys(save.best).sort((a, b) => a - b).map(n => `${n}×${n} ${fmt(save.best[n])}`).join(' · ') || '—';
  $('#stats').innerHTML = [['Ladder', `Level ${save.level}`], ['Daily streak', `${cur} day${cur === 1 ? '' : 's'}`], ['Longest streak', `${best} day${best === 1 ? '' : 's'}`], ['Best times', times]]
    .map(([a, b]) => `<div${a === 'Best times' ? ' style="grid-column:1/-1"' : ''}><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}

function seg(el, opts, get, setv) {
  el.innerHTML = '';
  for (const [v, label] of opts) {
    const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.textContent = label;
    b.setAttribute('aria-checked', String(get() === v));
    b.onclick = () => { setv(v); persist(); seg(el, opts, get, setv); };
    el.appendChild(b);
  }
}
seg($('#p-size'), [5, 6, 7, 8, 9, 10].map(n => [n, `${n}×${n}`]), () => save.practice.n, v => save.practice.n = v);
seg($('#p-level'), Object.entries(DIFF), () => save.practice.d, v => save.practice.d = v);
function practiceGo() {
  const k = `P:${save.practice.n}:${save.practice.d}:${Date.now().toString(36)}`;
  if (save.practice.key && save.games[save.practice.key] && !save.games[save.practice.key].done) delete save.games[save.practice.key];
  save.practice.key = k;
  tab = 'ladder';
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', 'false'));
  $('#play').hidden = false; $('#orchard').hidden = true;
  open(k);
}
$('#p-go').onclick = practiceGo;

// ---------- menu / settings ----------
function openSheet() {
  $('#sheet').hidden = false;
  $('#set-auto').checked = save.settings.auto; $('#set-clock').checked = save.settings.clock;
  $('#sheet-close').focus();
}
$('#menu-btn').onclick = openSheet;
$('#sheet-close').onclick = () => { $('#sheet').hidden = true; save.seen = true; persist(); };
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') $('#sheet-close').click(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) $('#sheet-close').click(); });
$('#set-auto').onchange = (e) => { save.settings.auto = e.target.checked; persist(); if (!won) render(); };
$('#set-clock').onchange = (e) => { save.settings.clock = e.target.checked; persist(); clockText(); };
if (framed) $('#export-btn').hidden = true;
$('#export-btn').onclick = () => {
  const blob = new Blob([JSON.stringify(save, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `elbow-room-${today()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#import-file').onchange = async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data?.v !== 1 || !Array.isArray(data.trees)) throw new Error('not ours');
    if (!confirm(`Replace this browser's progress with the backup (${data.trees.length} trees, level ${data.level})?`)) return;
    save = Object.assign(blank(), data); migrate(); persist(); $('#sheet').hidden = true; toast('Backup loaded'); setTab('ladder');
  } catch { toast('That file isn’t an Elbow Room backup'); }
  e.target.value = '';
};

function rulePic() {
  // a small solved example
  const ex = generate(5, 'rules', 'easy'), n = 5, beds = ex.beds, sol = ex.solution;
  const wrap = $('#rule-pic');
  wrap.innerHTML = `<div class="board" style="--n:${n}">${Array.from(beds).map((b, i) => {
    const x = i % n, y = (i / n) | 0, t = '2px';
    const side = (cond, edge) => cond ? (edge ? '0' : t) : '.5px';
    return `<div class="cell" style="--bed:var(--b${b});--t:${side(y === 0 || beds[i - n] !== b, y === 0)};--r:${side(x === n - 1 || beds[i + 1] !== b, x === n - 1)};--b:${side(y === n - 1 || beds[i + n] !== b, y === n - 1)};--l:${side(x === 0 || beds[i - 1] !== b, x === 0)}">${sol[y] === x ? SAPLING : ''}</div>`;
  }).join('')}</div>`;
}

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }

// ---------- start ----------
window.__elbow = { solution: () => Array.from(P.solution), n: () => P.n, key: () => key };
rulePic();
guardEdges({ surfaces: [board] });
const startKey = new URLSearchParams(location.search).get('daily') !== null ? 'daily' : 'ladder';
setTab(startKey);
lastTick = performance.now();
ticking = setInterval(tick, 1000);
document.addEventListener('visibilitychange', () => { lastTick = performance.now(); if (document.visibilityState === 'visible' && tab === 'daily' && key !== `D${today()}`) open(`D${today()}`); });
if (!save.seen) openSheet();
$('#tip').hidden = save.trees.length >= 3;

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !framed) navigator.serviceWorker.register('sw.js').catch(() => {});
