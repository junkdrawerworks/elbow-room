"""Score mined gardens for difficulty and satisfaction, and pick the set for the ladder.
   python3 score.py OUT.json mined1.jsonl [mined2.jsonl ...]"""
import json, sys, math, collections

KINDS = ['single', 'confined', 'crowd', 'block', 'group2', 'group3', 'group4', 'trial']
S, CONF, CROWD, BLOCK, G2, G3, G4, TRIAL = range(8)
HARD = BLOCK  # a step whose easiest option is a block or harder is a bottleneck: the moment you have to think


def step_cost(kind, options, extra, N):
    base = {S: 0.05, CONF: 0.5, CROWD: 0.7, BLOCK: 2.5, G2: 5, G3: 9, G4: 14}.get(kind)
    if kind == TRIAL:
        base = 11 + 4 * (extra - 2)
    # the fewer places the next deduction hides, the harder it is to find; bigger boards hide them better
    scarcity = 0.55 + 0.45 / min(options, 4)
    return base * scarcity * (0.7 + 0.3 * N / 64)


def features(p):
    n, N = p['n'], p['n'] ** 2
    beds = p['beds']
    sizes = collections.Counter(beds)
    steps = p['steps']
    L = len(steps)
    kinds = [s[0] for s in steps]
    hard_idx = [i for i, k in enumerate(kinds) if k >= HARD]
    diff = 0.04 * N + sum(step_cost(k, o, e, N) for k, o, e, _ in steps)  # plus a scan of the board
    hardest = max(kinds)
    hi = max(range(L), key=lambda i: (kinds[i], -steps[i][1]))
    # what follows each bottleneck: how many saplings fall before the next one
    cascades = []
    for a, i in enumerate(hard_idx):
        end = hard_idx[a + 1] if a + 1 < len(hard_idx) else L
        cascades.append(sum(steps[j][3] for j in range(i + 1, end)))
    # grinding: hard steps in a row with no sapling planted in between
    grind = run = 0
    for k, o, e, placed in steps:
        if placed: run = 0
        elif k >= HARD: run += 1; grind = max(grind, run)
    opener = steps[0][1] if kinds[0] == S else 0
    return dict(
        n=n, diff=diff, hardest=KINDS[hardest], steps=L, bottlenecks=len(hard_idx),
        variety=len(set(kinds)), aha=steps[hi][1] == 1 and hardest >= HARD,
        hard_pos=hi / max(1, L - 1), cascade=sum(cascades) / len(cascades) if cascades else 0,
        grind=grind, opener=opener, tiny=sum(1 for v in sizes.values() if v == 1),
        maxshare=max(sizes.values()) / N, minsize=min(sizes.values()),
        kinds=dict(collections.Counter(KINDS[k] for k in kinds)),
    )


def satisfaction(f):
    s = 1.2 * f['variety'] + 1.0 * min(f['bottlenecks'], 7)
    s += 1.5 if f['aha'] else 0
    s += 0.8 * min(f['cascade'], 3)
    s += 1.0 if 0.25 <= f['hard_pos'] <= 0.85 else 0
    s -= 1.5 * max(0, f['tiny'] - 1)          # one free square to start is a welcome; three is a giveaway
    s -= 20 * max(0, f['maxshare'] - 0.3)     # one bed swallowing the garden makes for a dull picture
    s -= 0.8 * max(0, f['grind'] - 3)         # long stretches of hard thinking with nothing to show for it
    s -= 1.0 * max(0, f['opener'] - 1)
    if f['bottlenecks'] == 0: s -= 2          # nothing to work out
    return s


def main():
    out, files = sys.argv[1], [f for f in sys.argv[2:] if not f.startswith('--')]
    opts = dict(a[2:].split('=') for a in sys.argv[2:] if a.startswith('--'))
    seen, rows, unsolved, total = set(), [], 0, 0
    for fn in files:
        for line in open(fn):
            try: p = json.loads(line)
            except ValueError: continue
            total += 1
            if not p['solved']: unsolved += 1; continue
            if p['beds'] in seen: continue
            seen.add(p['beds'])
            f = features(p); f['sat'] = satisfaction(f)
            rows.append((p, f))
    print(f'{total} mined, {unsolved} beyond the solver, {len(rows)} distinct and solvable')
    by = collections.Counter(f['hardest'] for _, f in rows)
    print('hardest step needed:', dict(by))

    # quality gate, then pick the most satisfying in each band of difficulty so the ladder climbs evenly
    good = [(p, f) for p, f in rows if f['tiny'] <= 2 and f['maxshare'] <= 0.36 and f['bottlenecks'] >= 1 and f['grind'] <= 5 and f['sat'] >= 6]
    good.sort(key=lambda r: r[1]['diff'])
    KEEP, BANDS = int(opts.get('keep', 300)), int(opts.get('bands', 15))
    chosen = []
    # bands by difficulty quantile, but over a log scale so the hard end is not crowded out
    lo, hi = math.log(good[0][1]['diff']), math.log(good[-1][1]['diff'])
    edges = [math.exp(lo + (hi - lo) * k / BANDS) for k in range(BANDS + 1)]
    for b in range(BANDS):
        band = [r for r in good if edges[b] <= r[1]['diff'] < edges[b + 1] or (b == BANDS - 1 and r[1]['diff'] == edges[-1])]
        band.sort(key=lambda r: -r[1]['sat'])
        take = band[:KEEP // BANDS]
        chosen += take
        if band:
            print(f'band {b:2d} diff {edges[b]:6.1f}-{edges[b+1]:6.1f}: {len(band):6d} gardens, kept {len(take)}, sat {take[-1][1]["sat"]:.1f}-{take[0][1]["sat"]:.1f}, sizes {dict(collections.Counter(r[1]["n"] for r in take))}')
    # rare bands leave a shortfall: fill it from the hardest of the rest that are still very satisfying
    if len(chosen) < KEEP:
        ids = {id(r) for r in chosen}
        rest = sorted((r for r in good if id(r) not in ids and r[1]['sat'] >= 14), key=lambda r: -r[1]['diff'])
        print('shortfall filled with', KEEP - len(chosen), 'from difficulty', round(rest[KEEP - len(chosen) - 1][1]['diff'], 1), 'up')
        chosen += rest[:KEEP - len(chosen)]
    chosen.sort(key=lambda r: r[1]['diff'])
    pack = [dict(id=p['id'], n=p['n'], beds=p['beds'], sol=p['sol'], diff=round(f['diff'], 1), sat=round(f['sat'], 1),
                 hardest=f['hardest'], bottlenecks=f['bottlenecks'], steps=f['steps'], kinds=f['kinds']) for p, f in chosen]
    json.dump(pack, open(out, 'w'))
    print('kept', len(pack))


if __name__ == '__main__':
    main()
