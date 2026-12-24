// The shop's arithmetic. No DOM here, so Node can play thousands of days to check the balance.
// The state `s` is one plain object. Every random draw advances s.r and the state is saved after each action,
// so closing the page never rerolls anything.
import { MATS, GOODS, LANDS, GATES, GIVES, PEOPLE, TRAVELLERS, RUMORS, WORKS, OFFERS, SWORD, PRE, NOUN, PARTS, LEO } from './data.js';

export const TOP = 6, ROWS = 5, COLS = 5, GO = 2, PART_WORK = 2;
export const LABEL = { '-1': 0.8, 0: 1, 1: 1.25 };
const HEARTS = [3, 8, 16];
const ALONG = 0.03;
export const SHOW = 0.04;   // reputation for each kind of goods on show

// ---------- chance ----------
function rnd(s) {
  s.r = (s.r + 0x6d2b79f5) | 0;
  let t = Math.imul(s.r ^ (s.r >>> 15), 1 | s.r);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (s, n) => Math.floor(rnd(s) * n);
function pick(s, list, weight) {
  if (!weight) return list[int(s, list.length)];
  const w = list.map(weight);
  let x = rnd(s) * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) if ((x -= w[i]) < 0) return list[i];
  return list[list.length - 1];
}
const add = (o, k, n) => { o[k] = (o[k] || 0) + n; if (!o[k]) delete o[k]; };

// ---------- readings ----------
export const topTier = (s) => Math.min(TOP, s.star);
export const slots = (s) => 3 + s.up.shelf;
export const batch = (s) => 2 + s.up.bench;
export const workMax = (s) => 5 + s.up.hand;
export const tags = (s) => 3 + (s.perk.tag || 0);
export const workOf = (id) => [0, 1, 1, 2, 2, 2, 2][GOODS[id].t];
export const heartsOf = (c) => HEARTS.filter((h) => c >= h).length;
export const hearts = (s, p) => heartsOf(s.ppl[p]?.c || 0);
export const nextHeart = (s, p) => { const h = hearts(s, p); return h < HEARTS.length ? HEARTS[h] - (s.ppl[p]?.c || 0) : 0; };
export const regulars = (s) => PEOPLE.filter((_, p) => hearts(s, p) > 0).length;
export const keepsakes = (s, kind) => PEOPLE.filter((x, p) => (!kind || x.fav === kind) && hearts(s, p) >= 3).length;
export const fans = (s, id) => { let m = s.buyers[id] || 0, n = 0; while (m) { n += m & 1; m >>>= 1; } return n; };
export const rumorsOn = (s, day = s.day) => s.rumors.filter((r) => r.from <= day && day <= r.to).map((r) => ({ ...RUMORS[r.i], left: r.to - day + 1 }));
export const hot = (s, kind) => rumorsOn(s).some((r) => r.kinds?.includes(kind));
/** How much more than the list price a thing brings: people who bought it, offers, keepsakes and the shop itself. */
export const bonus = (s, id) => { const k = GOODS[id].k; return 1 + 0.04 * fans(s, id) + 0.3 * (s.perk[k] || 0) + 0.03 * keepsakes(s, k) + 0.03 * s.up.deco; };
export const fullPrice = (s, id) => Math.round(GOODS[id].p * bonus(s, id));
export const priceOf = (s, id) => Math.round(fullPrice(s, id) * LABEL[s.label[id] || 0]);
export const lowPrice = (s, id) => Math.round(fullPrice(s, id) * 0.7);
export const promisePrice = (s, id) => Math.round(fullPrice(s, id) * 1.3);
/** Reputation needed in all to reach a star. */
const NEED = [0, 0, 28, 100, 290, 740, 1800, 4000];
export const starNeed = (n) => (n < NEED.length ? NEED[n] : NEED[7] + 3600 * (n - 7) + 400 * (n - 7) * (n - 8));

// ---------- a new shop ----------
const blankDay = () => ({ coin: 0, rep: 0, sold: [], gifts: [], tales: [], miss: [], learned: [], spent: 0 });
export function newGame(seed) {
  const s = {
    v: 1, r: seed | 0, day: 1, step: 'morning', star: 1, rep: 0, coin: 60, work: 5, mats: { herb: 4 }, stock: { bokuto: 2 }, shelf: ['bokuto'], label: {},
    known: { bokuto: 1, kizu: 1 }, buyers: {}, sold: {}, up: { shelf: 0, bench: 0, hand: 0, sign: 0, deco: 0 }, perk: {}, ppl: {}, due: [], queue: [], next: [], at: 0, cur: null,
    maps: {}, trip: null, rumors: [], deal: null, shop: {}, legend: { i: 0, part: 0, by: LEO, asked: 0, ready: 0, from: 1 }, plaques: [], depth: 0, dry: 0, giver: -1, offers: null, owed: 0, today: blankDay(), dearSeen: 0, fresh: 0,
  };
  // The first day is a script: Leo and the lie, two potions, one empty-handed guest to ask, one more wooden sword.
  s.queue = [{ p: LEO, w: 'bokuto', ev: 'legend' }, { p: 1, w: 'kizu' }, { p: 3, w: 'taimatsu' }, { p: 5, w: 'kizu' }, { p: -1, t: 6, w: 'bokuto' }];
  for (const q of s.queue) if (q.p >= 0) s.ppl[q.p] = { c: 0, w: q.w };
  stockMarket(s);
  return s;
}

// ---------- market ----------
export const matPrice = (s, m) => Math.max(1, Math.round(MATS[m].v * 1.15 * (s.deal === m ? 0.5 : 1) * 0.92 ** (s.perk.buy || 0) * rumorsOn(s).reduce((a, r) => a * (r.mats || 1), 1)));
function stockMarket(s) {
  const T = topTier(s);
  s.shop = {};
  for (const [m, d] of Object.entries(MATS)) if (!d.wild && d.t <= T) s.shop[m] = d.t === T && T > 1 ? 6 : 16;
  const list = Object.keys(s.shop);
  s.deal = s.day > 1 ? pick(s, list) : null;
  if (s.deal) s.shop[s.deal] = 12;
}
export function buy(s, m, n) {
  const k = Math.min(n, s.shop[m] || 0, Math.floor(s.coin / matPrice(s, m)));
  if (k <= 0) return 0;
  s.coin -= k * matPrice(s, m); s.today.spent += k * matPrice(s, m);
  s.shop[m] -= k; add(s.mats, m, k);
  return k;
}

// ---------- making things ----------
/** The largest amount (up to one batch) that can be made now, buying what is missing. */
export function plan(s, need, max, work) {
  if (s.work < work) return { n: 0, why: 'work' };
  let why = '', lack = null;
  for (let n = max; n > 0; n--) {
    let cost = 0, ok = true; const miss = {};
    for (const [m, q] of Object.entries(need)) {
      const gap = q * n - (s.mats[m] || 0);
      if (gap <= 0) continue;
      miss[m] = gap; cost += gap * matPrice(s, m);
      if (gap > (s.shop[m] || 0)) { ok = false; why = 'mats'; lack = m; }
    }
    if (ok && cost > s.coin) { ok = false; why = 'coin'; }
    if (ok) return { n, miss, cost, work };
  }
  return { n: 0, why, lack };
}
export const craftPlan = (s, id) => plan(s, GOODS[id].need, batch(s), workOf(id));
function pay(s, need, p) {
  for (const [m, q] of Object.entries(p.miss)) buy(s, m, q);
  for (const [m, q] of Object.entries(need)) add(s.mats, m, -q * p.n);
  s.work -= p.work;
}
export function craft(s, id) {
  const p = craftPlan(s, id);
  if (!p.n) return p;
  pay(s, GOODS[id].need, p);
  if (rnd(s) < 0.15 * (s.perk.luck || 0)) { p.n++; p.extra = 1; }
  add(s.stock, id, p.n);
  p.placed = place(s, id);
  return p;
}
/** Put a thing on the shelf if there is room; a sold-out place nobody is waiting for counts as room. Returns false, true, or what had to make way. */
export function place(s, id, swap = -1) {
  if (s.shelf.includes(id)) return true;
  if (swap >= 0) { s.shelf[swap] = id; return true; }
  if (s.shelf.length < slots(s)) { s.shelf.push(id); return true; }
  const need = wanted(s), i = s.shelf.findIndex((x) => !s.stock[x] && !need[x] && !s.due.some((d) => d.id === x));
  if (i < 0) return false;
  const old = s.shelf[i];
  s.shelf[i] = id;
  return old;
}
export const unplace = (s, id) => { s.shelf = s.shelf.filter((x) => x !== id); };
/** Shelf goods that have run low, in the order they should be made again. */
export function refillList(s) {
  const want = wanted(s);
  return s.shelf.filter((id) => s.known[id] && (s.stock[id] || 0) <= Math.floor(batch(s) / 2)).sort((a, b) => (want[b] || 0) - (want[a] || 0) || fullPrice(s, b) - fullPrice(s, a));
}
export function refillPlan(s) {
  const t = structuredClone(s), out = { list: [], cost: 0, work: 0 };
  for (const id of refillList(s)) {
    const before = t.coin, p = craft(t, id);
    if (p.n) { out.list.push(id); out.cost += before - t.coin; out.work += p.work; }
  }
  return out;
}
export const refill = (s) => refillPlan(s).list.map((id) => [id, craft(s, id)]);
/** Things people are known to come for today (or tomorrow, at night). */
export function wanted(s) {
  const o = {};
  for (const q of s.step === 'night' ? s.next : s.queue) if (q.p >= 0 && wishKnown(s, q.p) && (q.p !== LEO || s.star < 4)) o[q.w] = (o[q.w] || 0) + (q.due ? 2 : 1);
  return o;
}
export const wishKnown = (s, p) => p === LEO || !!s.ppl[p]?.k || hearts(s, p) > 0;

// ---------- the legend ----------
export function legend(s) {
  const { i, part, by, asked, ready } = s.legend;
  if (i === 0) return { i, by, asked, ready, part, n: '伝説の剣', art: 'densetsu', parts: SWORD };
  const k = i - 1, noun = NOUN[(k * 3 + Math.floor(k / 80)) % NOUN.length], big = 1 + 0.15 * Math.min(k, 8);
  const amount = (n) => Math.round(n * big);
  const wild = ['scale', 'ice', 'feather'][k % 3];
  return { i, by, asked, ready, part, n: (k >= 160 ? '二代目の' : '') + PRE[k % PRE.length] + noun[0], art: noun[1],
    parts: [{ n: PARTS[0], star: 7, need: { fire: amount(4), silver: amount(4) } }, { n: PARTS[1], star: 7, need: { [wild]: amount(4), star: amount(2) } }, { n: PARTS[2], star: 7, need: { mana: amount(5) } }] };
}
export function partPlan(s) {
  const L = legend(s), p = L.parts[L.part];
  if (!L.asked || L.ready || !p) return { n: 0, why: 'none' };
  if (s.star < p.star) return { n: 0, why: 'star', star: p.star };
  return plan(s, p.need, 1, PART_WORK);
}
export function makePart(s) {
  const p = partPlan(s);
  if (!p.n) return p;
  pay(s, legend(s).parts[s.legend.part].need, p);
  s.legend.part++; s.legend.when = s.day;
  if (s.legend.part >= legend(s).parts.length) s.legend.ready = 1;
  return p;
}
export const legendPay = (s) => (s.legend.i ? Math.round(9000 * (1 + 0.3 * (s.legend.i - 1)) * (1 + 0.03 * s.up.deco)) : 10 * s.day);
/** Hand the finished thing over. The buyer's visit then goes on as usual. */
export function sellLegend(s) {
  const L = legend(s), coin = legendPay(s), rep = Math.round((starNeed(s.star + 1) - starNeed(s.star)) * 0.2);
  s.coin += coin; s.rep += rep; s.today.coin += coin; s.today.rep += rep;
  s.plaques.push({ n: L.n, by: L.by, day: s.day, art: L.art });
  s.owed++;
  const list = PEOPLE.map((_, p) => p).filter((p) => hearts(s, p) > 0 && p !== L.by);
  s.legend = { i: L.i + 1, part: 0, by: L.i === 0 || !list.length ? LEO : pick(s, list), asked: 0, ready: 0, from: s.day + (L.i ? 2 + int(s, 3) : 1) };
  settleWish(s);
  return { n: L.n, coin, rep, i: L.i };
}

// ---------- gathering ----------
/** How many obstacles one thing gets you past in a place. */
export const uses = (id, land) => Math.max(0, Math.min(4, GOODS[id].t - Math.min(6, LANDS[land].t) + 3));
export const kitMax = (land) => (land === 'maze' ? 3 : 1);
export const startFloor = (s) => Math.floor(s.depth / 5) * 5 + 1;
function makeMap(s, land, floor = 0) {
  const L = LANDS[land], theme = pick(s, ['mon', 'bog', 'gap']), share = land === 'maze' ? Math.min(0.62, 0.42 + floor * 0.01) : 0.36 + 0.02 * L.t;
  const rich = 1 + floor * 0.014;
  const count = (q) => { const x = q * rich, n = Math.floor(x); return Math.max(1, n + (rnd(s) < x - n ? 1 : 0)); };
  const map = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, () => {
    const high = r > 2 ? 0.5 : 0;
    if (rnd(s) < share) {
      const k = rnd(s) < 0.66 ? theme : pick(s, ['mon', 'bog', 'gap']);
      return { k, m: pick(s, L.prize, (x) => x[1])[0], n: count(L.q * 1.45 + high) };
    }
    return { k: 'mat', m: pick(s, L.mats, (x) => x[1])[0], n: count(L.q - 0.5 + rnd(s) + high) };
  }));
  if (land === 'maze') return map;   // nobody promises a way through here
  // Everywhere else there is always one way for bare hands.
  const open = (r, c) => map[r][c].k === 'mat' && (r === 0 || [c - 1, c, c + 1].some((x) => reach[r - 1]?.[x]));
  const reach = [];
  for (let r = 0; r < ROWS; r++) {
    reach.push(map[r].map((_, c) => open(r, c)));
    if (reach[r].some(Boolean)) continue;
    const from = r ? reach[r - 1].findIndex(Boolean) : 2, c = Math.max(0, Math.min(COLS - 1, from + int(s, 3) - 1));
    map[r][c] = { k: 'mat', m: pick(s, L.mats, (x) => x[1])[0], n: count(L.q - 0.5) };
    reach[r][c] = true;
  }
  return map;
}
/** Today's map of a place. Looking is free and the map stays the same until somebody has walked it. */
export function mapOf(s, land) { return (s.maps[land] ??= makeMap(s, land, land === 'maze' ? startFloor(s) : 0)); }
export const landOpen = (s, land) => LANDS[land].t <= s.star;
/** Follow a path (one column per row, from the bottom) and tell what happens, without changing anything. */
export function walk(map, path, kit, bag = {}) {
  const left = kit.map((k) => k.left), got = { ...bag }, log = [];
  let halved = false;
  path.forEach((c, r) => {
    const cell = map[r][c];
    if (cell.k === 'mat') { add(got, cell.m, cell.n); log.push({ ...cell }); return; }
    let i = kit.findIndex((k, j) => left[j] > 0 && GATES[cell.k].by.includes(GOODS[k.id].k)), take = true;
    if (i < 0) { i = kit.findIndex((k, j) => left[j] > 0 && GOODS[k.id].k === 'bougu'); take = false; }
    if (i < 0 && !Object.keys(got).length) { log.push({ ...cell }); return; }   // nothing to lose yet
    if (i < 0) { halved = true; for (const m of Object.keys(got)) { got[m] = Math.floor(got[m] / 2); if (!got[m]) delete got[m]; } log.push({ ...cell, hurt: 1 }); return; }
    left[i]--;
    if (take) add(got, cell.m, cell.n);
    log.push({ ...cell, by: kit[i].id, took: take });
  });
  return { got, left, log, halved };
}
export const makeKit = (ids, land) => ids.map((id) => ({ id, left: uses(id, land) }));
export function setOut(s, land, ids) {
  if (s.work < GO || !landOpen(s, land)) return false;
  const map = mapOf(s, land);
  s.work -= GO;
  for (const id of ids) add(s.stock, id, -1);
  s.trip = { land, floor: land === 'maze' ? startFloor(s) : 0, map, kit: makeKit(ids, land), bag: {}, at: 'map', floors: 0 };
  delete s.maps[land];
  return true;
}
export function goAlong(s, path) {
  const t = s.trip, w = walk(t.map, path, t.kit, t.bag);
  t.kit.forEach((k, i) => { k.left = w.left[i]; });
  t.bag = w.got; t.at = 'top'; t.floors++;
  if (t.land === 'maze') { t.first = t.floor > s.depth ? 1 : 0; s.depth = Math.max(s.depth, t.floor); }
  return w;
}
/** Every fifth floor has a way back up, and the next visit starts below it. */
export const deeper = (s) => s.trip?.land === 'maze' && s.trip.floor % 5 > 0;
export function nextFloor(s) { const t = s.trip; if (!deeper(s)) return; t.floor++; t.map = makeMap(s, t.land, t.floor); t.at = 'map'; }
export function goHome(s) {
  const t = s.trip, more = 1 + 0.1 * (s.perk.basket || 0), got = {};
  for (const [m, n] of Object.entries(t.bag)) { const x = n * more, k = Math.floor(x) + (rnd(s) < x % 1 ? 1 : 0); got[m] = k; add(s.mats, m, k); }
  for (const k of t.kit) if (k.left === uses(k.id, t.land)) add(s.stock, k.id, 1);
  s.trip = null;
  return got;
}

// ---------- the shop itself ----------
export const workCost = (s, id) => { const w = WORKS[id], n = s.up[id]; return n < w.cost.length ? w.cost[n] : id === 'deco' ? w.cost[w.cost.length - 1] + 9000 * (n - w.cost.length + 1) : 0; };
export function upgrade(s, id) {
  const c = workCost(s, id);
  if (!c || c > s.coin) return false;
  s.coin -= c; s.up[id]++;
  if (id === 'hand') s.work++;
  return true;
}
export function drawOffers(s) {
  if (s.offers || !s.owed) return s.offers;
  // Materials are a small part of the money from star 7 on: the offer for them would be an empty one.
  const pool = Object.keys(OFFERS).filter((k) => (!OFFERS[k].max || (s.perk[k] || 0) < OFFERS[k].max) && !(k === 'buy' && s.star > 6)), out = [];
  while (out.length < 3) { const k = pick(s, pool); if (!out.includes(k)) out.push(k); }
  return (s.offers = out);
}
export function takeOffer(s, k) { add(s.perk, k, 1); s.owed--; s.offers = null; }

// ---------- open for business ----------
export function openShop(s) { s.step = 'open'; s.at = 0; s.cur = null; s.show = variety(s); }
export const stocked = (s) => Object.keys(s.stock).length > 0;
/** How many kinds are on show: a well filled shelf is talked about. */
export const variety = (s) => s.shelf.filter((id) => s.stock[id] > 0).length;
/** Nothing left to sell and no legend on the way: close early. */
export const soldOut = (s) => !stocked(s) && !s.queue.slice(s.at).some((q) => q.ev);

function accepts(s, q, id) {
  const lb = s.label[id] || 0;
  if (lb < 0) return true;
  const isHot = hot(s, GOODS[id].k);
  if (lb > 0 && isHot) return true;
  return rnd(s) < (lb ? 0.45 : 0.86) + 0.2 * Math.min(2, topTier(s) - GOODS[id].t) + 0.05 * (q.p >= 0 ? hearts(s, q.p) : 0) + (isHot ? 0.4 : 0);
}
function settleWish(s) {
  const c = s.cur, on = (id) => s.shelf.includes(id) && s.stock[id] > 0;
  if (!c.due && s.stock[c.w] > 0 && s.due.some((d) => d.p === c.p && d.id === c.w)) c.due = 1;   // here before the day for something else
  if (c.due) { c.step = s.stock[c.w] > 0 ? 'buy' : 'sorry'; return; }
  if (c.p === LEO) { c.step = s.stock[c.w] > 0 ? 'buy' : 'look'; return; }   // a child with a daily question: never haggles, never counts as sent away
  // The shelf sells by itself. For somebody whose wish is known the keeper also looks in the back.
  if (on(c.w) || (s.stock[c.w] > 0 && c.p >= 0 && wishKnown(s, c.p))) { c.step = s.day < 4 || accepts(s, c, c.w) ? 'buy' : 'dear'; if (c.step === 'dear') { s.dearSeen = 1; c.open = 1; } return; }
  // The next best of the same kind will often do. Not for a thing the shop has never made: that guest has something to teach.
  const near = s.known[c.w] ? s.shelf.filter((id) => on(id) && GOODS[id].k === GOODS[c.w].k && Math.abs(GOODS[id].t - GOODS[c.w].t) === 1 && (s.label[id] || 0) < 1) : [];
  if (near.length && rnd(s) < 0.6) { c.alt = near.sort((a, b) => priceOf(s, b) - priceOf(s, a))[0]; c.step = 'buy'; return; }
  c.step = 'miss';
  if (c.p >= 0 && wishKnown(s, c.p)) reveal(s);
}
/** The next guest comes in. The result says what the screen has to show; reading it twice changes nothing. */
export function arrive(s) {
  if (s.cur) return s.cur;
  const q = s.queue[s.at];
  if (!q) return null;
  const x = q.p >= 0 ? s.ppl[q.p] : null, c = (s.cur = { ...q, first: x && !x.seen ? 1 : 0 });
  if (x) { x.seen = 1; x.last = s.day; }
  if (s.giver === q.p && q.p >= 0 && hearts(s, q.p) > 0) { c.gift = give(s, q.p); s.giver = -1; s.dry = 0; }
  if (q.ev) c.step = q.ev; else settleWish(s);
  return c;
}
/** "Sold out." The answer that starts every legend. */
export function saySoldOut(s) { s.legend.asked = 1; settleWish(s); return s.cur; }

function give(s, p) {
  const fav = PEOPLE[p].fav, T = topTier(s), level = s.star >= 5 ? 2 : s.star >= 3 ? 1 : 0;
  let m = GIVES[fav][level], worth = [0, 26, 60, 110, 190, 330, 700][T] * (0.8 + rnd(s) * 0.5) * (1 + 0.1 * Math.max(0, s.star - 6));
  if (s.star >= 6 && rnd(s) < 0.12) { m = 'star'; worth = 900; }
  const n = Math.max(1, Math.round(worth / MATS[m].v));
  add(s.mats, m, n);
  s.today.gifts.push([p, m, n]);
  return [m, n];
}
/** One thing over the counter: money, reputation and who has bought it. */
function ring(s, id, price, times) {
  const { p } = s.cur, lb = s.label[id] || 0;
  const rep = Math.sqrt(price) * 0.5 * times * (p >= 0 && hearts(s, p) ? 1.3 : 1) * (lb < 0 ? 1.15 : lb > 0 && !hot(s, GOODS[id].k) ? 0.9 : 1) * (1 + 0.03 * s.up.deco + 0.08 * (s.perk.rep || 0) + SHOW * (s.show || 0));
  add(s.stock, id, -1); add(s.sold, id, 1);
  s.coin += price; s.rep += rep; s.today.coin += price; s.today.rep += rep;
  s.today.sold.push([p, id, price]);
  if (p >= 0) s.buyers[id] = ((s.buyers[id] || 0) | (1 << p)) >>> 0;
}
/** Whoever has found the right thing sometimes takes a second one along: the fuller the shelf, the likelier. Only what nobody else is coming for. */
function along(s, id) {
  const { p } = s.cur, spare = (x) => s.stock[x] - s.queue.slice(s.at + 1).filter((q) => q.w === x).length - s.due.filter((d) => d.id === x).length;
  const list = s.day < 4 || p === LEO || s.cur.step === 'dear' ? [] : s.shelf.filter((x) => x !== id && spare(x) > 0 && (s.label[x] || 0) < 1);
  if (!list.length || rnd(s) >= ALONG * list.length + 0.04 * (p >= 0 ? hearts(s, p) : 0)) return null;
  const x = pick(s, list, (k) => (p >= 0 && PEOPLE[p].fav === GOODS[k].k ? 3 : 1)), price = priceOf(s, x);
  ring(s, x, price, 1);
  return { id: x, price };
}
function sell(s, id, price, times) {
  const c = s.cur, x = c.p >= 0 ? s.ppl[c.p] : null, before = c.p >= 0 ? hearts(s, c.p) : 0, out = { id, price, p: c.p };
  ring(s, id, price, times);
  out.along = along(s, id);
  if (x) {
    x.c += c.due ? 2 : 1;
    x.w = null; x.k = 0; x.miss = 0;
    const now = hearts(s, c.p);
    if (now > before) { out.heart = now; s.today.tales.push([c.p, now]); if (now === 1) out.gift = give(s, c.p); }
  }
  s.due = s.due.filter((d) => d.p !== c.p || !(c.due || d.id === id));   // buying the promised thing early keeps the promise too
  leave(s);
  return out;
}
function leave(s) { s.cur = null; s.at++; }
function away(s, extra = {}) {
  const c = s.cur, x = c.p >= 0 ? s.ppl[c.p] : null;
  s.today.miss.push({ p: c.p, t: c.t, w: c.w, asked: c.open ? 1 : 0, ...extra });
  // Somebody who asked twice for a thing the shop could have made wants something else next time.
  if (x && !extra.day && GOODS[c.w].t <= s.star) { x.miss = (x.miss || 0) + 1; if (x.miss > 1) { x.w = null; x.k = 0; x.miss = 0; } }
  leave(s);
}

/** The guest found the thing and pays, or came for a promise that was not kept. */
export function settle(s) {
  const c = s.cur;
  if (c.step === 'buy') return sell(s, c.alt || c.w, c.due ? promisePrice(s, c.w) : priceOf(s, c.alt || c.w), c.due ? 3 : 1);
  if (c.step === 'look') { leave(s); return { look: 1, p: c.p, id: c.w }; }
  s.due = s.due.filter((d) => d.p !== c.p);
  c.open = 1; away(s, { sorry: 1 });
  return { sorry: 1, p: c.p, id: c.w };
}
/** How likely a guest who wanted `w` takes `id` instead. */
export function odds(s, p, w, id) {
  const a = GOODS[w], b = GOODS[id], d = b.t - a.t, lb = s.label[id] || 0;
  let x = a.k === b.k ? (d === -1 ? 0.62 : d === 1 ? 0.45 : d < 0 ? 0.36 : 0.22) : 0.12;
  if (a.k !== b.k && p >= 0 && PEOPLE[p].fav === b.k) x += 0.2;
  x += 0.08 * (s.perk.talk || 0) + 0.05 * (p >= 0 ? hearts(s, p) : 0) + (hot(s, b.k) ? 0.15 : 0) - 0.1 * lb;
  return Math.max(0.05, Math.min(0.95, x));
}
function reveal(s) {
  const c = s.cur;
  c.open = 1;
  if (c.p >= 0) s.ppl[c.p].k = 1;
  if (!s.known[c.w]) { s.known[c.w] = 1; s.today.learned.push(c.w); c.learned = 1; }
  // Two things to offer instead: the best bet and the surest one.
  const list = s.shelf.filter((id) => id !== c.w && s.stock[id] > 0).map((id) => ({ id, x: odds(s, c.p, c.w, id), v: priceOf(s, id) })).sort((a, b) => b.x * b.v - a.x * a.v);
  const best = list.shift(), sure = list.sort((a, b) => b.x - a.x)[0];
  c.offers = s.day === 1 ? [] : [best, sure].filter(Boolean).sort((a, b) => b.x - a.x);
  c.tag = c.p >= 0 && s.due.length < tags(s) && GOODS[c.w].t <= s.star && !s.due.some((d) => d.p === c.p) ? 1 : 0;
}
/** The guest tells the wish. If the thing is in the back, that settles it. */
export function ask(s) { const c = s.cur; if (!c.open) { reveal(s); if (s.stock[c.w] > 0) { c.step = 'buy'; c.back = 1; } } return c; }
export function suggest(s, id) {
  const c = s.cur, o = c.offers.find((x) => x.id === id);
  if (rnd(s) < o.x) return sell(s, id, o.v, 1);
  away(s, { no: id });
  return { no: 1, id, p: c.p };
}
export function promise(s) {
  const c = s.cur, day = s.day + 2 + (GOODS[c.w].t > 2 ? int(s, 2) : 0);
  s.due.push({ p: c.p, id: c.w, day });
  away(s, { day });
  return { day, id: c.w, p: c.p };
}
export function haggle(s) { const c = s.cur; return sell(s, c.w, lowPrice(s, c.w), 0.8); }
export function pass(s) { const c = s.cur; away(s, c.step === 'dear' ? { dear: 1 } : {}); return { p: c.p, w: c.w }; }

// ---------- evening ----------
export function askRest(s) {
  const out = [];
  for (const m of s.today.miss) {
    if (m.asked) continue;
    m.asked = 1;
    if (m.p >= 0 && s.ppl[m.p].w === m.w) s.ppl[m.p].k = 1;
    if (!s.known[m.w]) { s.known[m.w] = 1; s.today.learned.push(m.w); out.push(m.w); }
  }
  return out;
}
export function closeShop(s) {
  if (!s.at) s.today.off = 1;
  for (const q of s.queue.slice(s.at)) { if (q.p === LEO) continue; s.today.miss.push({ p: q.p, t: q.t, w: q.w, asked: q.p >= 0 && wishKnown(s, q.p) ? 1 : 0, shut: 1, ...(q.due ? { sorry: 1 } : {}) }); if (q.p >= 0) { s.ppl[q.p].last = s.day; s.due = s.due.filter((d) => d.p !== q.p || d.day > s.day); } }
  s.at = s.queue.length; s.cur = null; s.step = 'night';
  if (s.rep >= starNeed(s.star + 1)) {
    s.star++; s.owed++; s.today.star = s.star;
    // A new star always brings one new recipe to start with.
    const fresh = Object.keys(GOODS).filter((id) => GOODS[id].t === s.star && !s.known[id]);
    if (fresh.length) { const id = pick(s, fresh); s.known[id] = 1; s.today.learned.push(id); }
  }
  // Rumours: one from the 6th day, two from the 15th. They are told the evening before.
  for (const [slot, from, days] of [[0, 5, 3], [1, 14, 5]]) {
    const r = s.rumors.find((x) => x.slot === slot);
    if (s.day < from || (r && r.to > s.day) || rnd(s) < 0.25) continue;
    s.rumors = s.rumors.filter((x) => x.slot !== slot);
    const used = s.rumors.map((x) => x.i).concat(r ? [r.i] : []);
    s.rumors.push({ slot, i: pick(s, RUMORS.map((_, i) => i).filter((i) => !used.includes(i))), from: s.day + 1, to: s.day + days });
  }
  s.next = s.day === 1 ? secondDay(s) : guests(s, s.day + 1);
  drawOffers(s);
}
export const SHARE = (d) => [0.4, 0.38, 0.14, 0.05][d] ?? 0.015;   // how much each tier is wanted, counted down from the newest
function newWish(s, fav) {
  const T = topTier(s), unknown = Object.values(s.ppl).filter((x) => x.w && !s.known[x.w]).length + s.fresh;
  const heat = rumorsOn(s, s.day + 1);
  const ids = Object.keys(GOODS).filter((id) => GOODS[id].t <= T);
  return pick(s, ids, (id) => {
    const g = GOODS[id];
    return SHARE(T - g.t) * (g.k === fav ? 4 : 1) * (heat.some((r) => r.kinds?.includes(g.k)) ? 3 : 1) * (s.known[id] ? 1 : unknown > 1 ? 0.05 : 1.2);
  });
}
function secondDay(s) {
  s.dry = 1;
  return [{ p: LEO, w: 'bokuto' }, { p: 1, w: 'kizu' }, { p: 2, w: 'yumi' }, { p: -1, t: 1, w: 'taimatsu' }, { p: 5, w: 'kizu' }].filter((q) => !s.due.some((d) => d.p === q.p)).map((q) => { if (q.p >= 0) (s.ppl[q.p] ??= { c: 0 }).w = q.w; return q; });
}
/** Who comes on a day. Settled the evening before, so the shop can tell who is expected. */
function guests(s, day) {
  const out = [], inside = new Set();
  s.fresh = 0;
  const come = (p, more) => { if (inside.has(p)) return; inside.add(p); const x = (s.ppl[p] ??= { c: 0, w: PEOPLE[p].first }); x.w ??= p === LEO ? 'bokuto' : newWish(s, PEOPLE[p].fav); out.push({ p, w: x.w, ...more }); };
  const L = s.legend, talk = L.ready ? 'sell' : !L.asked && day >= L.from ? 'legend' : '';
  for (const d of s.due) if (d.day <= day) come(d.p, { due: 1, w: d.id, ...(talk === 'sell' && d.p === L.by ? { ev: talk } : {}) });
  if (talk === 'sell' || (talk && !s.due.some((d) => d.p === L.by))) come(L.by, { ev: talk });
  come(LEO);
  const waiting = new Set(s.due.map((d) => d.p)), n = Math.min(8, 3 + s.star);
  PEOPLE.map((x, p) => p).filter((p) => PEOPLE[p].star <= s.star && !s.ppl[p]?.seen && !waiting.has(p)).slice(0, s.star < 4 ? 1 : 2).forEach((p) => { if (out.length < n) come(p); });
  while (out.length < n) {
    const pool = PEOPLE.map((_, p) => p).filter((p) => s.ppl[p]?.seen && !inside.has(p) && !waiting.has(p));
    if (!pool.length) break;
    come(pick(s, pool, (p) => { const gap = day - (s.ppl[p].last || 0); return (gap < 2 ? 0.3 : gap < 3 ? 0.9 : 1 + 0.4 * gap) * (hearts(s, p) ? 1.4 : 1); }));
  }
  const more = rumorsOn(s, day).reduce((a, r) => a + (r.guests || 0), 0);
  const free = Math.max(1, 1 + s.up.sign + (s.perk.guest || 0) + more);
  while (out.length < Math.min(14 + Math.max(0, more), n + free)) { const w = newWish(s); if (!s.known[w]) s.fresh++; out.push({ p: -1, t: int(s, TRAVELLERS.length), w }); }
  // Promises first, then everybody else mixed.
  const head = out.filter((q) => q.due), tail = out.filter((q) => !q.due);
  for (let i = tail.length - 1; i > 0; i--) { const j = int(s, i + 1); [tail[i], tail[j]] = [tail[j], tail[i]]; }
  // One regular brings something on about every second day, and never less than every fourth.
  const list = tail.filter((q) => q.p >= 0 && hearts(s, q.p) > 0);
  s.dry++;
  s.giver = list.length && (s.dry > 3 || rnd(s) < 0.42 + 0.14 * (s.perk.gift || 0)) ? pick(s, list).p : -1;
  return [...head, ...tail];
}
export function nextDay(s) {
  s.day++; s.step = 'morning'; s.work = workMax(s); s.queue = s.next; s.next = []; s.at = 0; s.cur = null; s.maps = {}; s.trip = null; s.today = blankDay();
  stockMarket(s);
}
