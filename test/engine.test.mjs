import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, solveAll, logicSolve, rng } from '../js/engine.js';
import { LADDER, ladderPuzzle } from '../js/ladder.js';

const valid = (p) => {
  const { n, beds, solution } = p, bedsSeen = new Set(), cols = new Set(solution);
  solution.forEach((c, y) => bedsSeen.add(beds[y * n + c]));
  return cols.size === n && bedsSeen.size === n && [...solution].every((c, y) => y === 0 || Math.abs(c - solution[y - 1]) > 1);
};

test('every size and difficulty makes a garden with one answer, reachable by logic', () => {
  for (const n of [5, 6, 7, 8, 9, 10]) for (const d of ['easy', 'medium', 'hard']) for (let s = 0; s < 4; s++) {
    const p = generate(n, `t${s}`, d);
    assert.ok(p, `${n} ${d} ${s}`);
    assert.ok(valid(p), 'solution breaks the rules');
    const all = solveAll(n, p.beds, 2);
    assert.equal(all.length, 1, 'more than one answer');
    assert.deepEqual(all[0], Array.from(p.solution));
    assert.equal(logicSolve(p).solved, true, 'logic alone can not finish it');
    // every bed is in one piece
    for (let b = 0; b < n; b++) assert.ok(p.beds.includes(b));
  }
});

test('the same seed makes the same garden', () => {
  const a = generate(8, 'daily-2026-12-20', 'medium'), b = generate(8, 'daily-2026-12-20', 'medium');
  assert.deepEqual(Array.from(a.beds), Array.from(b.beds));
});

test('difficulty matches the hardest step needed', () => {
  assert.ok(generate(7, 'x', 'easy').hardest <= 2);
  assert.equal(generate(7, 'x', 'medium').hardest, 3);
  assert.ok(generate(7, 'x', 'hard').hardest >= 4);
});

test('rng is stable', () => { const r = rng('a'); assert.equal(typeof r(), 'number'); assert.equal(rng('a')(), rng('a')()); });

test('every ladder garden has one answer, and the hint solver can finish it', () => {
  assert.equal(LADDER.length, 300);
  const seen = new Set();
  for (let L = 1; L <= LADDER.length; L++) {
    const p = ladderPuzzle(L);
    assert.ok(!seen.has(LADDER[L - 1])); seen.add(LADDER[L - 1]);
    const all = solveAll(p.n, p.beds, 2);
    assert.equal(all.length, 1, `level ${L} has more than one answer`);
    assert.deepEqual(all[0], Array.from(p.solution));
    assert.equal(logicSolve(p).solved, true, `level ${L} can't be finished by the hints`);
  }
});
