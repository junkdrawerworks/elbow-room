# Mining the ladder

The ladder's 1,000 gardens were picked from 300,000 generated ones.

```sh
gcc -O3 -march=native -o mine mine.c
./mine 0 50000 > a.jsonl & ./mine 100000000 50000 > b.jsonl & wait                 # about 4 minutes on two cores
./mine 200000000 100000 big > c.jsonl & ./mine 300000000 100000 big > d.jsonl & wait   # about 12 minutes; mostly 9x9 and 10x10
python3 score.py ladder-pack.json a.jsonl b.jsonl c.jsonl d.jsonl --keep=1000 --bands=20
```

Then `python3 to_ladder.py` writes `js/ladder.js` from `ladder-pack.json`.

**`mine.c`** generates gardens the same way `js/engine.js` does, keeps the ones with exactly one answer, and solves
each like a person: at every point it applies the easiest kind of deduction available and counts how many of that kind
there were. The kinds, from easy to hard, are: the last square in a row, column or bed; a bed confined to one line (or a
line to one bed); squares every option touches; a square whose sapling would starve a row, column or bed; groups of
2, 3 or 4 beds squeezed into as many lines; and supposing a sapling and following easy steps until something runs out
of room. Seeds are fixed, so the same gardens come out every time. All 300,000 could be finished by these steps.

**`score.py`** gives each garden two numbers.

- **Difficulty** adds up the cost of every step: hard kinds cost more, a deduction is harder to spot when there's only
  one of it on the board, and bigger boards take longer to scan.
- **Satisfaction** rewards variety (many kinds of step), several "think" moments (bottlenecks where nothing easy is
  left), a single clear key step at the hardest point, cascades of saplings after each bottleneck, and the hardest
  moment falling mid-solve rather than at the start. It penalises giveaways (more than one one-square bed, several
  free squares at the start), one bed swallowing the board, and long grinds of hard steps that plant nothing.

Gardens that pass the quality gate are split into 20 bands of difficulty on a log scale and the most satisfying 50 are
kept from each. The hardest and easiest bands are rare, so the shortfall is made up from the hardest of the rest that
still score well, and the 1,000 are sorted by difficulty.
