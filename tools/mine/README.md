# Mining the ladder

The ladder's 300 gardens were picked from 100,000 generated ones.

```sh
gcc -O3 -march=native -o mine mine.c
./mine 0 50000 > a.jsonl & ./mine 100000000 50000 > b.jsonl & wait   # about four minutes on two cores
python3 score.py ladder-pack.json a.jsonl b.jsonl
```

Then rebuild `js/ladder.js` from `ladder-pack.json` (the snippet is in the commit that added it).

**`mine.c`** generates gardens the same way `js/engine.js` does, keeps the ones with exactly one answer, and solves
each like a person: at every point it applies the easiest kind of deduction available and counts how many of that kind
there were. The kinds, from easy to hard, are: the last square in a row, column or bed; a bed confined to one line (or a
line to one bed); squares every option touches; a square whose sapling would starve a row, column or bed; groups of
2, 3 or 4 beds squeezed into as many lines; and supposing a sapling and following easy steps until something runs out
of room. Seeds are fixed, so the same 100,000 come out every time. All 100,000 could be finished by these steps.

**`score.py`** gives each garden two numbers.

- **Difficulty** adds up the cost of every step: hard kinds cost more, a deduction is harder to spot when there's only
  one of it on the board, and bigger boards take longer to scan.
- **Satisfaction** rewards variety (many kinds of step), several "think" moments (bottlenecks where nothing easy is
  left), a single clear key step at the hardest point, cascades of saplings after each bottleneck, and the hardest
  moment falling mid-solve rather than at the start. It penalises giveaways (more than one one-square bed, several
  free squares at the start), one bed swallowing the board, and long grinds of hard steps that plant nothing.

Gardens that pass the quality gate are split into 15 bands of difficulty on a log scale, the most satisfying 20 are
kept from each band (fewer where a band is rare), and the 300 are sorted by difficulty.
