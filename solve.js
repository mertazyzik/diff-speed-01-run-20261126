// Fast drop-in for makefun-diff 1.0.0.
// Strategy: intern every distinct line to an integer id (one Map for \n-terminated
// lines, one tiny Map for the bare last line), then run Myers's greedy search on
// Int32Arrays, storing each depth's V array so the exact reference script can be
// recovered by backtracking with the reference's own tie-break (deletion wins ties,
// no edge pruning, maximal snakes). Patch formatting mirrors the reference exactly.
const KEEP = 0, DEL = 1, INS = 2;

export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const oldParts = input.old.split('\n');
  const newParts = input.new.split('\n');
  const n = oldParts[oldParts.length - 1] === '' ? oldParts.length - 1 : oldParts.length;
  const m = newParts[newParts.length - 1] === '' ? newParts.length - 1 : newParts.length;

  // Intern lines. Terminated lines (all but a bare last line) share one Map keyed by
  // the part; bare last lines use a second tiny Map. Ids come from one counter, so
  // two lines are equal iff their ids are equal (terminator included).
  const mapNL = new Map();
  const mapBare = new Map();
  let nextId = 0;
  const a = new Int32Array(n);
  const b = new Int32Array(m);
  const nTerm = oldParts.length - 1; // parts[0..nTerm-1] are terminated lines
  const mTerm = newParts.length - 1;
  for (let i = 0; i < nTerm; i++) { const s = oldParts[i]; let id = mapNL.get(s); if (id === undefined) { id = nextId++; mapNL.set(s, id); } a[i] = id; }
  if (n > nTerm) { const s = oldParts[nTerm]; let id = mapBare.get(s); if (id === undefined) { id = nextId++; mapBare.set(s, id); } a[nTerm] = id; }
  for (let j = 0; j < mTerm; j++) { const s = newParts[j]; let id = mapNL.get(s); if (id === undefined) { id = nextId++; mapNL.set(s, id); } b[j] = id; }
  if (m > mTerm) { const s = newParts[mTerm]; let id = mapBare.get(s); if (id === undefined) { id = nextId++; mapBare.set(s, id); } b[mTerm] = id; }

  // Common prefix, then common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;

  const midA = a.subarray(prefix, n - suffix);
  const midB = b.subarray(prefix, m - suffix);
  const N = midA.length, M = midB.length;

  // Edit ops of the middle, as merged runs [{kind,count}] in order (kind: KEEP/DEL/INS).
  const runs = [];
  const pushRun = (kind, count) => {
    if (count <= 0) return;
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === kind) last.count += count;
    else runs.push({ kind, count });
  };
  if (prefix > 0) pushRun(KEEP, prefix);
  if (N === 0 && M === 0) {
    // nothing in the middle
  } else if (N === 0) {
    pushRun(INS, M);
  } else if (M === 0) {
    pushRun(DEL, N);
  } else {
    myersRuns(midA, midB, pushRun);
  }
  if (suffix > 0) pushRun(KEEP, suffix);

  // Change runs, hunks and output: same logic as the reference.
  const changes = [];
  let o = 0, p = 0, deleted = 0, inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) { o += r.count; p += r.count; continue; }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DEL) { c.dels += r.count; o += r.count; deleted += r.count; }
    else { c.ins += r.count; p += r.count; inserted += r.count; }
  }
  const CONTEXT = 3;
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
  const written = (op, part, terminated) => terminated ? `${op}${part}\n` : `${op}${part}\n%\n`;
  const oldTerm = (i) => i < nTerm;
  const newTerm = (j) => j < mTerm;
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', oldParts[at], oldTerm(at)));
      for (let i = 0; i < c.dels; i++) out.push(written('-', oldParts[c.o + i], oldTerm(c.o + i)));
      for (let i = 0; i < c.ins; i++) out.push(written('+', newParts[c.p + i], newTerm(c.p + i)));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', oldParts[at], oldTerm(at)));
  }
  return out.join('');
}

// Myers greedy search on integer line ids; emits merged runs via pushRun.
// V[d] is an Int32Array indexed by k+d (k = -d..d step 2), holding oldPos (x-1)
// after the snake, or -2 when the diagonal is unreachable at that depth.
function myersRuns(a, b, pushRun) {
  const N = a.length, M = b.length;
  const Vs = [];
  // d = 0: initial snake on diagonal 0.
  let x = 0, y = 0;
  while (x < N && y < M && a[x] === b[y]) { x++; y++; }
  const V0 = new Int32Array(1);
  V0[0] = x - 1;
  Vs.push(V0);
  let foundD = -1, foundK = 0;
  if (x >= N && y >= M) { foundD = 0; }
  else {
    const maxD = N + M;
    outer: for (let d = 1; d <= maxD; d++) {
      const Vprev = Vs[d - 1];
      const Vcur = new Int32Array(2 * d + 1);
      for (let i = 0; i <= 2 * d; i += 2) {
        const k = i - d;
        // deletion candidate: Vprev[i-2] (diagonal k-1); insertion: Vprev[i] (diagonal k+1)
        const delPrev = i - 2 >= 0 ? Vprev[i - 2] : -2;
        const insPrev = i <= 2 * d - 2 ? Vprev[i] : -2;
        const canDel = delPrev !== -2 && delPrev + 1 < N;
        const canIns = insPrev !== -2 && insPrev - k < M;
        if (!canDel && !canIns) { Vcur[i] = -2; continue; }
        const delNew = canDel ? delPrev + 1 : -2;
        const insNew = canIns ? insPrev : -2;
        // deletion wins ties (delNew >= insNew), exactly the reference's rule
        let oldPos = delNew >= insNew ? delNew : insNew;
        x = oldPos + 1;
        y = x - k;
        while (x < N && y < M && a[x] === b[y]) { x++; y++; }
        oldPos = x - 1;
        Vcur[i] = oldPos;
        if (x >= N && y >= M) { foundD = d; foundK = k; Vs.push(Vcur); break outer; }
      }
      Vs.push(Vcur);
    }
  }
  if (foundD < 0) throw new Error('makefun-diff: the search ended without reaching both ends');
  // Backtrack from (foundD, foundK), collecting ops in reverse.
  const rev = []; // 0 keep, 1 del, 2 ins
  let d = foundD, k = foundK;
  x = Vs[d][k + d] + 1; // old lines consumed at depth d
  while (d > 0) {
    const Vprev = Vs[d - 1];
    const i = k + d;
    const delPrev = i - 2 >= 0 ? Vprev[i - 2] : -2;
    const insPrev = i <= 2 * d - 2 ? Vprev[i] : -2;
    const canDel = delPrev !== -2 && delPrev + 1 < N;
    const canIns = insPrev !== -2 && insPrev - k < M;
    const delNew = canDel ? delPrev + 1 : -2;
    const insNew = canIns ? insPrev : -2;
    const isDel = delNew >= insNew;
    const editOldPos = isDel ? delNew : insNew;
    const snake = (x - 1) - editOldPos;
    for (let t = 0; t < snake; t++) rev.push(KEEP);
    rev.push(isDel ? DEL : INS);
    if (isDel) { k = k - 1; x = delPrev + 1; }
    else { k = k + 1; x = insPrev + 1; }
    d--;
  }
  // Initial snake at d = 0: x lines kept.
  for (let t = 0; t < x; t++) rev.push(KEEP);
  // Reverse into merged runs.
  for (let i = rev.length - 1; i >= 0;) {
    const kind = rev[i];
    let j = i;
    while (j >= 0 && rev[j] === kind) j--;
    pushRun(kind, i - j);
    i = j;
  }
}
