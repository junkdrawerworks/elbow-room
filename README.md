# Elbow Room

**Play it: [elbow-room.junkdrawer.works](https://elbow-room.junkdrawer.works/)**

**A logic puzzle in a garden: plant one sapling in every row, every column and every bed, and give each one elbow room.**
No two saplings can touch, not even at the corners. Every garden has exactly one answer, and you can always reach it
by reasoning, so you never need to guess.

<p align="center">
  <img src="docs/phone-play.png" width="250" alt="A 7 by 7 garden of coloured beds with two saplings planted, ruled-out squares dotted, and a hint saying only one square is left in the yellow bed.">
  <img src="docs/phone-win.png" width="250" alt="The same garden solved, its saplings grown into trees, with a card saying Level 24 planted.">
  <img src="docs/phone-orchard.png" width="250" alt="The orchard: rows of trees, most of them bearing red fruit, above the ladder level, daily streak and best times.">
</p>

## How it plays

- **Tap a square** once to mark it empty, twice to plant a sapling, three times to clear it. Drag to mark a run of
  squares empty. Saplings that break a rule turn red.
- **The ladder** starts at 5×5 and climbs to 10×10, and it never runs out. Each level is a garden of its own,
  Gentle, Tricky or Tough.
- **Today's garden** is the same for everyone on a given day: 7×7 early in the week, up to 10×10 on Sunday. Solve one
  each day to keep a streak.
- **Hints teach.** A hint shows the next thing you can work out and explains why, for example "the blue bed only has
  room in row 3, so nothing else in row 3 can be planted." It points out a misplaced sapling first if there is one.
  **Do it for me** makes the move.
- **The orchard** gets a tree for every garden you solve. Solve one without a hint and its tree bears fruit. It also
  keeps your level, daily streak and best time for each size, and offers practice gardens of any size.

## How it works

- **Gardens are generated in the browser.** It places a solution, grows the beds out from it, and then checks with a
  solver that there's only one answer. When there's more than one, it trims the cells the other answer needs.
- **A step-by-step solver rates each garden** and writes the hints. Its steps run from easiest to hardest: the last
  square left in a row, column or bed; a bed that fits in a single row or column; a square that would leave some row,
  column or bed with nowhere to go; and a group of beds that fit into the same number of rows. Gentle gardens need only
  the first two, Tricky ones need the third, and Tough ones need the fourth. A garden is used only if the solver can
  finish it.
- **Seeded,** so level 24 and today's garden come out the same on every device.
- **Saves stay in this browser** (localStorage). The menu can save a backup file and load it on another device. Works
  offline once opened.

## Running it

It's a static site: plain HTML, CSS and JavaScript, with no build step.

```sh
npx http-server -p 8080 -c-1 .    # then open http://localhost:8080/
npm test                          # solver unit tests, then the game in Chromium (needs Playwright)
node tools/screenshots.mjs        # README screenshots and og.png
node tools/make-icons.mjs         # app icons from icon.svg
node tools/build.mjs              # dist/elbow-room.html, a single-file copy
```

GitHub Pages serves it from `main`, `/ (root)`, at its own address (the `CNAME` file).

### Files

- `index.html`, `css/app.css`: the page.
- `js/engine.js`: generation, the uniqueness check and the step-by-step solver behind the hints.
- `js/app.js`: the board, the ladder, the daily garden, the orchard and saves.
- `js/edge-guard.js`: keeps Android's back swipe from ending a drag near the screen's edge.
- `sw.js`: the offline copy.
- `fonts/`: Fraunces and Figtree (SIL Open Font License), served from here so nothing loads from elsewhere.
- `test/`: `engine.test.mjs` (node:test) and `e2e.mjs` (Playwright).

MIT licensed; see `LICENSE`.
