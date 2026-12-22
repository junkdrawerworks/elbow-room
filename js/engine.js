// Elbow Room puzzle engine: generation, uniqueness, and a human-style logic solver.
// A puzzle is { n, beds: Int8Array(n*n) of bed ids 0..n-1, solution: Int8Array(n) column per row }.

export function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shuffle = (arr, r) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

function placement(n, r) {
  const cols = new Array(n).fill(-1), used = new Array(n).fill(false);
  const go = (row) => {
    if (row === n) return true;
    for (const c of shuffle([...Array(n).keys()], r)) {
      if (used[c] || (row > 0 && Math.abs(cols[row - 1] - c) < 2)) continue;
      used[c] = true; cols[row] = c;
      if (go(row + 1)) return true;
      used[c] = false;
    }
    return false;
  };
  go(0);
  return cols;
}

function growBeds(n, sol, r) {
  const beds = new Int8Array(n * n).fill(-1);
  const size = new Array(n).fill(1);
  for (let row = 0; row < n; row++) beds[row * n + sol[row]] = row;
  let left = n * n - n;
  // Uneven target sizes make for more interesting shapes: some beds stay small.
  const weight = Array.from({ length: n }, () => 0.25 + r() * r() * 3);
  while (left > 0) {
    // pick a bed weighted by its appetite, then a random free 4-neighbour of it
    const w = weight.map((v, k) => size[k] > n * 2.2 ? v * 0.04 : v);
    let tot = 0; for (let b = 0; b < n; b++) tot += w[b];
    let pick = r() * tot, b = 0;
    for (; b < n - 1; b++) { pick -= w[b]; if (pick <= 0) break; }
    const frontier = [];
    for (let i = 0; i < n * n; i++) {
      if (beds[i] !== -1) continue;
      const x = i % n, y = (i / n) | 0;
      if ((x > 0 && beds[i - 1] === b) || (x < n - 1 && beds[i + 1] === b) || (y > 0 && beds[i - n] === b) || (y < n - 1 && beds[i + n] === b)) frontier.push(i);
    }
    if (!frontier.length) { weight[b] *= 0.5; if (weight.every(w => w < 1e-6)) break; continue; }
    beds[frontier[Math.floor(r() * frontier.length)]] = b; size[b]++; left--;
  }
  return beds;
}

// Count solutions up to `cap`, returning the first ones found.
export function solveAll(n, beds, cap = 2) {
  const out = [], cols = new Array(n), usedC = new Array(n).fill(false), usedB = new Array(n).fill(false);
  const go = (row) => {
    if (out.length >= cap) return;
    if (row === n) { out.push(cols.slice()); return; }
    for (let c = 0; c < n; c++) {
      const b = beds[row * n + c];
      if (usedC[c] || usedB[b] || (row > 0 && Math.abs(cols[row - 1] - c) < 2)) continue;
      usedC[c] = usedB[b] = true; cols[row] = c;
      go(row + 1);
      usedC[c] = usedB[b] = false;
    }
  };
  go(0);
  return out;
}

// Reassign one cell that an alternative solution relies on to a neighbouring bed, keeping beds connected.
function connected(n, beds, b) {
  let start = -1, count = 0;
  for (let i = 0; i < n * n; i++) if (beds[i] === b) { count++; if (start < 0) start = i; }
  if (start < 0) return false;
  const seen = new Uint8Array(n * n), stack = [start]; seen[start] = 1; let got = 0;
  while (stack.length) {
    const i = stack.pop(); got++;
    const x = i % n;
    for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) {
      if (j >= 0 && j < n * n && !seen[j] && beds[j] === b) { seen[j] = 1; stack.push(j); }
    }
  }
  return got === count;
}

function repair(n, beds, sol, alt, r) {
  const queenCells = new Set(sol.map((c, row) => row * n + c));
  const targets = shuffle(alt.map((c, row) => row * n + c).filter(i => !queenCells.has(i)), r);
  for (const i of targets) {
    const x = i % n, from = beds[i];
    const nb = shuffle([x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n].filter(j => j >= 0 && j < n * n && beds[j] !== from), r);
    for (const j of nb) {
      beds[i] = beds[j];
      if (connected(n, beds, from)) return true;
      beds[i] = from;
    }
  }
  return false;
}

// ---------- the logic solver ----------
// State: Int8Array(n*n), 0 unknown, 1 ruled out, 2 sapling.
// Each step returns { kind, place:[cells], clear:[cells], focus:[cells], text } or null.

export const TECH = { single: 1, confined: 2, block: 3, group: 4, trial: 5 };

export function units(n, beds) {
  const rows = [], cols = [], bedsU = Array.from({ length: n }, () => []);
  for (let y = 0; y < n; y++) { rows.push([]); for (let x = 0; x < n; x++) rows[y].push(y * n + x); }
  for (let x = 0; x < n; x++) { cols.push([]); for (let y = 0; y < n; y++) cols[x].push(y * n + x); }
  for (let i = 0; i < n * n; i++) bedsU[beds[i]].push(i);
  return { rows, cols, beds: bedsU };
}

export function neighbours(n, i) {
  const x = i % n, y = (i / n) | 0, out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < n && yy < n) out.push(yy * n + xx);
  }
  return out;
}

// cells a sapling at i rules out
export function shadow(n, beds, i) {
  const x = i % n, y = (i / n) | 0, s = new Set(neighbours(n, i));
  for (let k = 0; k < n; k++) { s.add(y * n + k); s.add(k * n + x); }
  for (let j = 0; j < n * n; j++) if (beds[j] === beds[i]) s.add(j);
  s.delete(i);
  return [...s];
}

const rowName = (y) => `row ${y + 1}`, colName = (x) => `column ${x + 1}`;

// Bring the state up to date with what saplings already rule out. Returns cells changed.
export function settle(n, beds, st) {
  const changed = [];
  for (let i = 0; i < n * n; i++) if (st[i] === 2) for (const j of shadow(n, beds, i)) if (st[j] === 0) { st[j] = 1; changed.push(j); }
  return changed;
}

export function nextStep(p, st, names, maxTech = 5) {
  const { n, beds } = p, U = units(n, beds);
  const bn = (b) => names(b);
  const all = [
    ...U.rows.map((c, k) => ({ cells: c, label: rowName(k), type: 'row', k })),
    ...U.cols.map((c, k) => ({ cells: c, label: colName(k), type: 'col', k })),
    ...U.beds.map((c, k) => ({ cells: c, label: `the ${bn(k)} bed`, type: 'bed', k })),
  ];
  const open = (cells) => cells.filter(i => st[i] === 0);
  const done = (cells) => cells.some(i => st[i] === 2);

  // A unit with nowhere left: the board is broken (only happens from player mistakes).
  for (const u of all) if (!done(u.cells) && !open(u.cells).length) return { kind: 'stuck', focus: u.cells, place: [], clear: [], text: `There's nowhere left to plant in ${u.label}. Something earlier is off.` };

  // 1. only one spot left in a unit
  for (const u of all) {
    if (done(u.cells)) continue;
    const o = open(u.cells);
    if (o.length === 1) return { kind: 'single', tech: 1, place: o, clear: [], focus: u.cells, text: `Only one square is left in ${u.label}, so the sapling goes there.` };
  }
  if (maxTech < 2) return null;

  // 2. a bed confined to one row/column, or a row/column confined to one bed
  for (const u of all) {
    if (done(u.cells)) continue;
    const o = open(u.cells);
    if (!o.length) continue;
    const ys = new Set(o.map(i => (i / n) | 0)), xs = new Set(o.map(i => i % n)), bs = new Set(o.map(i => beds[i]));
    const tryLine = (other, why) => {
      const clear = other.cells.filter(i => st[i] === 0 && !o.includes(i));
      if (clear.length) return { kind: 'confined', tech: 2, place: [], clear, focus: o, text: why(other.label) };
      return null;
    };
    if (u.type !== 'row' && ys.size === 1) { const y = [...ys][0]; const s = tryLine(all[y], (l) => `Every open square in ${u.label} is in ${l}. Its sapling has to be in ${l}, so nothing else in ${l} can be planted.`); if (s) return s; }
    if (u.type !== 'col' && xs.size === 1) { const x = [...xs][0]; const s = tryLine(all[n + x], (l) => `Every open square in ${u.label} is in ${l}. Its sapling has to be in ${l}, so nothing else in ${l} can be planted.`); if (s) return s; }
    if (u.type !== 'bed' && bs.size === 1) { const b = [...bs][0]; const s = tryLine(all[2 * n + b], (l) => `Every open square in ${u.label} is in ${l}. That bed's sapling has to be the one in ${u.label}, so the rest of ${l} stays empty.`); if (s) return s; }
  }
  // 2b. squares every option of a unit would crowd: if every open square of a unit touches/shadows a cell, rule it out
  for (const u of all) {
    if (done(u.cells)) continue;
    const o = open(u.cells);
    if (o.length < 2 || o.length > 4) continue;
    let common = null;
    for (const i of o) {
      const sh = new Set(neighbours(n, i));
      common = common ? new Set([...common].filter(j => sh.has(j))) : sh;
    }
    const clear = [...common].filter(j => st[j] === 0 && !u.cells.includes(j));
    if (clear.length) return { kind: 'crowd', tech: 2, place: [], clear, focus: o, text: `Wherever ${u.label} gets its sapling, it will touch ${clear.length === 1 ? 'this square' : 'these squares'}, so ${clear.length === 1 ? 'it stays' : 'they stay'} empty.` };
  }
  if (maxTech < 3) return null;

  // 3. planting here would leave some unit with nowhere to go
  for (let i = 0; i < n * n; i++) {
    if (st[i] !== 0) continue;
    const sh = new Set(shadow(n, beds, i)); sh.add(i);
    for (const u of all) {
      if (done(u.cells) || u.cells.includes(i)) continue;
      if (open(u.cells).every(j => sh.has(j))) return { kind: 'block', tech: 3, place: [], clear: [i], focus: [i, ...open(u.cells)], text: `A sapling here would rule out every open square in ${u.label}, which still needs one. So this square stays empty.` };
    }
  }
  if (maxTech < 4) return null;

  // 4. k beds squeezed into k rows (or columns), and the reverse
  const groups = [['bed', 'row'], ['bed', 'col'], ['row', 'bed'], ['col', 'bed']];
  const lineOf = (type, i) => type === 'row' ? (i / n) | 0 : type === 'col' ? i % n : beds[i];
  const unitOf = (type, k) => all[(type === 'row' ? 0 : type === 'col' ? n : 2 * n) + k];
  for (let k = 2; k <= 4; k++) for (const [A, B] of groups) {
    const As = all.filter(u => u.type === A && !done(u.cells));
    const spans = As.map(u => ({ u, s: new Set(open(u.cells).map(i => lineOf(B, i))) }));
    if (k > As.length - 1) continue;
    {
      const pick = [];
      const tryCombo = (start) => {
        if (pick.length === k) {
          const s = new Set(); pick.forEach(p => p.s.forEach(v => s.add(v)));
          if (s.size !== k) return null;
          const mine = new Set(pick.flatMap(p => p.u.cells));
          const clear = [...s].flatMap(v => unitOf(B, v).cells).filter(i => st[i] === 0 && !mine.has(i));
          if (!clear.length) return null;
          const plural = { row: 'rows', col: 'columns', bed: 'beds' }[B];
          const names2 = pick.map(p => p.u.label).join(', ').replace(/, ([^,]*)$/, ' and $1');
          const lines = [...s].sort((a, b) => a - b).map(v => unitOf(B, v).label.replace(/^(row|column) /, '').replace(/^the /, ''));
          return { kind: 'group', tech: 4, place: [], clear, focus: pick.flatMap(p => open(p.u.cells)), text: `${names2[0].toUpperCase() + names2.slice(1)} only have room in ${k} ${plural} between them (${B === 'bed' ? lines.join(', ') : lines.join(' and ')}). Those ${k} ${plural} are spoken for, so nothing else in them can be planted.` };
        }
        for (let j = start; j < spans.length; j++) {
          if (spans[j].s.size > k) continue;
          pick.push(spans[j]); const r = tryCombo(j + 1); pick.pop();
          if (r) return r;
        }
        return null;
      };
      const r = tryCombo(0);
      if (r) return r;
    }
  }
  if (maxTech < 5) return null;

  // 5. try it and see: a sapling here forces easy steps that leave some row, column or bed with nowhere to go
  let best = null;
  for (let i = 0; i < n * n; i++) {
    if (st[i] !== 0) continue;
    const t = Int8Array.from(st); t[i] = 2; settle(n, beds, t);
    for (let steps = 1; steps <= 12; steps++) {
      const starved = all.find(u => !u.cells.some(j => t[j] === 2) && !u.cells.some(j => t[j] === 0));
      if (starved) { if (!best || steps < best.steps) best = { i, steps, starved }; break; }
      const s2 = nextStep(p, t, names, 2);
      if (!s2 || s2.kind === 'stuck') break;
      applyStep(p, t, s2);
    }
    if (best && best.steps === 1) break;
  }
  if (best) {
    const { i, steps, starved } = best;
    const chain = steps === 1 ? 'That alone would rule out' : `That would force ${steps - 1} more easy step${steps > 2 ? 's' : ''} and rule out`;
    return { kind: 'trial', tech: 5, place: [], clear: [i], focus: [i, ...starved.cells], text: `Suppose a sapling went here. ${chain} every square in ${starved.label}, which still needs one. So this square stays empty.` };
  }
  return null;
}

export function applyStep(p, st, step) {
  for (const i of step.clear) st[i] = 1;
  for (const i of step.place) { st[i] = 2; settle(p.n, p.beds, st); }
}

// Solve with logic alone; returns { solved, hardest, steps }
export function logicSolve(p, maxTech = 5) {
  const st = new Int8Array(p.n * p.n);
  let hardest = 0, steps = 0, tally = [0, 0, 0, 0, 0, 0];
  for (;;) {
    const s = nextStep(p, st, (b) => String(b), maxTech);
    if (!s || s.kind === 'stuck') break;
    applyStep(p, st, s); steps++; hardest = Math.max(hardest, s.tech); tally[s.tech]++;
    if ([...st].filter(v => v === 2).length === p.n) return { solved: true, hardest, steps, tally };
  }
  return { solved: false, hardest, steps, tally };
}

// target: 'easy' (tech<=2), 'medium' (needs 3), 'hard' (needs 4)
export function generate(n, seed, target = 'medium') {
  const r = rng(`${n}:${seed}:${target}`);
  const want = { easy: [1, 2], medium: [3, 3], hard: [4, 5] }[target];
  let best = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const sol = placement(n, r);
    let beds = growBeds(n, sol, r);
    for (let fix = 0; fix < 40; fix++) {
      const found = solveAll(n, beds, 2);
      if (found.length === 1) break;
      const alt = found.find(a => a.some((c, row) => c !== sol[row]));
      if (!alt || !repair(n, beds, sol, alt, r)) break;
    }
    if (solveAll(n, beds, 2).length !== 1) continue;
    const p = { n, beds, solution: Int8Array.from(sol) };
    const res = logicSolve(p);
    if (!res.solved) continue;
    p.hardest = res.hardest; p.steps = res.steps;
    if (res.hardest >= want[0] && res.hardest <= want[1]) return p;
    if (!best || Math.abs(res.hardest - want[0]) < Math.abs(best.hardest - want[0])) best = p;
  }
  return best;
}
