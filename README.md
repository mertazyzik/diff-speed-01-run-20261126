# diff-speed-01-run-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/mertazyzik/diff-speed-01-run-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/mertazyzik/diff-speed-01-run-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A fast drop-in replacement for makefun-diff 1.0.0: it returns byte-identical patches on every input — same line splitting (`\n` only, `\r` is part of the line), same Myers greedy edit script with make.fun's tie-break (deletion wins ties, no edge pruning, maximal snakes), same patch format — but in about a third of the CPU time.

`solve.js` is a dependency-free ES module whose `run({old, new})` returns the patch string. The reference builds a linked list of path objects for every diagonal of every edit depth; this one interns every distinct line to an integer id and runs Myers on `Int32Array`s, storing each depth's V array so the exact reference script is recovered by backtracking with the reference's own tie-break. Nothing is cached from one case to the next.

Measured on the kit's practice set (4 cases, ~27k lines each): median CPU ~130 ms per case vs ~360 ms for makefun-diff 1.0.0 itself — about 3x faster — with byte-identical answers on all 4 cases, plus 6,382 differential checks against the reference (44 full-size cases drawn from the kit's own generator, 6,000 randomized fuzz cases, 300 medium synthetic cases with moved blocks and grown/shrunk repeated runs, 38 hand-written edge cases), 0 differences.

## Run it

```sh
node main.ts
```

`main.ts` reads every case from `/input/cases.json` (or `$MAKEFUN_INPUT_DIR`) and writes `/output/answers.json` (or `$MAKEFUN_OUTPUT_DIR`). Node 22 or later, nothing to install.

## Files

- `solve.js` — the fast diff (`run(input)`)
- `main.ts` — the harness driver
- `LICENSE` — MIT

---

<sub>Entered on [make.fun](https://make.fun/?ref=fhhc70yr&utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>
