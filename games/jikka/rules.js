// Rules of the closet, without any drawing (also used by tools/bot-jikka.mjs).
import { KINDS, ORDER, ALBUM } from './data.js';
import { rng } from '../../assets/js/core.js';

export const W = 7, H = 8;
export const T = {
  box: 6,                                   // cells of one kind that fill a box of memories
  goal: (w) => Math.min(34, 6 + w * 2),     // bags wanted on weekend w
  every: (w) => Math.max(3, 6 - Math.floor(w / 3)), // placements between two visits of the mother
  kinds: (w) => Math.min(6, 3 + w),
  junk: (w) => Math.min(10, Math.floor(w * .7)),      // things already inside at the start
  two: 6,                                   // from this weekend on she names two kinds at once
  tea: 4, maxTool: 3,
};
export const newGame = () => ({ v: 1, week: 1, best: 0, bags: 0, boxes: 0, album: [], tea: 1, truck: 1, run: null });

const rand = (s) => rng(s.run.seed + '|' + s.run.n++)();
const pick = (s, a) => a[Math.floor(rand(s) * a.length)];
export function turn(cells, r) {
  let c = cells;
  for (let i = 0; i < r % 4; i++) { const h = Math.max(...c.map((p) => p[1])); c = c.map(([x, y]) => [h - y, x]); }
  return c;
}
const near = (i) => { const x = i % W, o = []; if (x) o.push(i - 1); if (x < W - 1) o.push(i + 1); if (i >= W) o.push(i - W); if (i < W * (H - 1)) o.push(i + W); return o; };

function deal(s) {
  const r = s.run, kinds = ORDER.slice(0, T.kinds(s.week));
  let k = pick(s, kinds);
  if (r.hand.filter((h) => h?.k === k).length > 1) k = pick(s, kinds);
  const n = Math.floor(rand(s) * 3);
  return { k, n, r: 0, name: pick(s, KINDS[k].items) };
}
// The mother names something that is there, more often than not.
function nextMom(s) {
  const r = s.run, here = [...new Set(r.grid.filter((c) => c && !c.keep).map((c) => c.k))].filter((k) => k !== r.mom?.k);
  const all = ORDER.slice(0, T.kinds(s.week)).filter((k) => k !== r.mom?.k);
  const k = pick(s, here.length && rand(s) < .75 ? here : all), rest = all.filter((q) => q !== k);
  return { k, k2: s.week >= T.two ? pick(s, rest) : null, left: T.every(s.week) };
}
export function startWeek(s, seed = Math.floor(Math.random() * 1e9)) {
  s.run = { seed, n: 0, grid: Array(W * H).fill(null), hand: [null, null, null], bags: 0, boxes: 0, ids: 1, mom: null, state: 'play' };
  const r = s.run;
  for (let j = 0, guard = 0; j < T.junk(s.week) && guard < 200; guard++) {
    const it = deal(s); it.r = Math.floor(rand(s) * 4);
    const x = Math.floor(rand(s) * W), y = H - 1 - Math.floor(rand(s) * 4);
    if (fits(r.grid, it, x, y)) { put(s, it, x, y); j++; }
  }
  for (let i = 0; i < 3; i++) r.hand[i] = deal(s);
  r.mom = nextMom(s);
  return s;
}
export const cellsOf = (it) => turn(KINDS[it.k].shapes[it.n], it.r);
export function fits(grid, it, x, y) {
  return cellsOf(it).every(([a, b]) => x + a >= 0 && x + a < W && y + b >= 0 && y + b < H && !grid[(y + b) * W + x + a]);
}
function put(s, it, x, y) { const id = s.run.ids++; for (const [a, b] of cellsOf(it)) s.run.grid[(y + b) * W + x + a] = { k: it.k, id, name: it.name, keep: false }; }
export function group(grid, i) {
  const k = grid[i].k, seen = new Set([i]), todo = [i];
  while (todo.length) for (const j of near(todo.pop())) if (!seen.has(j) && grid[j]?.k === k) { seen.add(j); todo.push(j); }
  return [...seen];
}
/** Groups that hold something to keep. */
export function wanted(grid) {
  const done = new Set(), out = [];
  grid.forEach((c, i) => { if (c?.keep && !done.has(i)) { const g = group(grid, i); g.forEach((j) => done.add(j)); out.push(g); } });
  return out;
}
function settle(s, ev) {
  const r = s.run, g = r.grid, gone = new Map();
  let rows = 0;
  for (let y = 0; y < H; y++) {
    const row = Array.from({ length: W }, (_, x) => y * W + x);
    if (row.every((i) => g[i]) && row.some((i) => !g[i].keep)) { rows++; row.forEach((i) => { if (!g[i].keep) gone.set(i, 'bag'); }); }
  }
  for (const c of wanted(g)) if (c.length >= T.box) {
    c.forEach((i) => gone.set(i, 'box'));
    r.boxes++; s.boxes++;
    const k = g[c[0]].k, left = ALBUM.map((a, i) => i).filter((i) => ALBUM[i][0] === k && !s.album.includes(i));
    const card = left.length ? left[0] : null;
    if (card != null) s.album.push(card);
    if (s.truck < T.maxTool && s.boxes % 3 === 0) { s.truck++; ev.push({ t: 'tool', w: 'truck' }); }
    ev.push({ t: 'box', k, card, cells: c });
  }
  if (rows) { const n = rows * 2 - 1; r.bags += n; s.bags += n; ev.push({ t: 'bag', rows, n }); }
  if (gone.size) { ev.push({ t: 'gone', cells: [...gone].map(([i, why]) => ({ i, why, c: g[i] })) }); gone.forEach((_, i) => { g[i] = null; }); }
}
export function stuck(s) {
  const g = s.run.grid;
  return !s.run.hand.some((h) => { if (!h) return false; for (let r = 0; r < 4; r++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fits(g, { ...h, r }, x, y)) return true; return false; });
}
function judge(s, ev) {
  const r = s.run;
  if (r.bags >= T.goal(s.week)) { r.state = 'won'; ev.push({ t: 'won' }); }
  else if (stuck(s)) { if (s.truck) ev.push({ t: 'tight' }); else { r.state = 'lost'; ev.push({ t: 'lost' }); } }
  return ev;
}
/** Put hand item h with its corner at x, y. Returns the list of things that happened, or null. */
export function place(s, h, x, y) {
  const r = s.run, it = r.hand[h];
  if (r.state !== 'play' || !it || !fits(r.grid, it, x, y)) return null;
  const ev = [];
  put(s, it, x, y);
  r.hand[h] = null;
  if (r.hand.every((q) => !q)) for (let i = 0; i < 3; i++) r.hand[i] = deal(s);
  settle(s, ev);
  if (--r.mom.left <= 0) {
    const { k, k2 } = r.mom, hit = r.grid.map((c, i) => (c && (c.k === k || c.k === k2) && !c.keep ? i : -1)).filter((i) => i >= 0);
    if (hit.length) hit.forEach((i) => { r.grid[i].keep = true; });
    else { r.bags++; s.bags++; }
    ev.push({ t: 'mom', k, k2, cells: hit });
    settle(s, ev);
    r.mom = nextMom(s);
  }
  return judge(s, ev);
}
export function tea(s) {
  if (!s.tea || s.run.state !== 'play' || s.run.mom.left > 9) return null;
  s.tea--; s.run.mom.left += T.tea; return [{ t: 'tea' }];
}
export function truck(s, i) {
  const c = s.run.grid[i];
  if (!s.truck || !c || s.run.state !== 'play') return null;
  const cells = s.run.grid.map((d, j) => (d?.id === c.id ? j : -1)).filter((j) => j >= 0);
  const ev = [{ t: 'truck' }, { t: 'gone', cells: cells.map((j) => ({ i: j, why: 'truck', c: s.run.grid[j] })) }];
  cells.forEach((j) => { s.run.grid[j] = null; });
  s.truck--;
  return judge(s, ev);
}
/** After a won weekend: one more tool of each sort, up to the limit. */
export function nextWeek(s, seed) {
  s.best = Math.max(s.best, s.week); s.week++;
  s.tea = Math.min(T.maxTool, s.tea + 1); if (s.week % 2) s.truck = Math.min(T.maxTool, s.truck + 1);
  return startWeek(s, seed);
}
/** After a lost one: the same weekend again, never without help. */
export function again(s, seed) { s.tea = Math.max(1, s.tea); s.truck = Math.max(1, s.truck); return startWeek(s, seed); }
