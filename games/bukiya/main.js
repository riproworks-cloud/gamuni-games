// The screens of the shop: morning (make, buy, gather), open hours (one guest at a time), evening.
// All numbers come from rules.js. The state is saved after every action, so closing the page loses nothing.
import { initShell, showResult, recordPlay, vibrate, registerSW } from '../../assets/js/core.js';
import '../../assets/js/ads.js';
import * as R from './rules.js';
import { KINDS, MATS, GOODS, LANDS, GATES, PAGES, PEOPLE, TRAVELLERS, HMM, ROAD, LEO, LEO_TALK, LEO_AFTER, SWORD, WORKS, OFFERS, RANKS } from './data.js';
import { sprite, face, pic } from './art.js';
import { drawShop, drawTrail, spots } from './scene.js';

const ID = 'bukiya', NAME = '伝説の剣は売り切れです', KEY = `gamuni:${ID}:save`;
const $ = (q, el = document) => el.querySelector(q);
const stage = $('.game-stage'), statEl = $('#stat'), view = $('#view'), cv = $('#cv'), ctx = cv.getContext('2d'), pops = $('#pops'), body = $('#body');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

let S;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: play on without a save */ } };
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.v === 1 ? { ...R.newGame(1), ...s } : null; } catch { return null; } };
// What the screen remembers but the save does not need
const ui = { tab: 'make', msg: '', bad: false, more: false, swap: '', folk: -1, wipe: false, plan: null, walk: null, say: null, acts: '', pick: null, since: 0, logs: [], made: {}, seen: {}, lit: '', keys: '', held: 0, moved: 0 };
let run = 0;   // each visit, walk or day carries this number; a newer one silences the older

// ---------- words and numbers ----------
const short = (n, up) => { const f = up ? Math.ceil : Math.floor; n = f(n); return n >= 1e8 ? `${f(n / 1e6) / 100}億` : n >= 1e5 ? `${f(n / 1e3) / 10}万` : n >= 1e4 ? n.toLocaleString('en-US') : String(n); };
const G = (n) => `${short(n)}G`, cost = (n) => `${short(n, true)}G`;
const tsu = (n) => (n < 10 ? `${n}つ` : `${n}個`);
const icon = (id, size = 32) => pic(sprite(id), size);
const head = (look, size = 32) => pic(face(look), size);
const guest = (q) => (q.p >= 0 ? PEOPLE[q.p] : TRAVELLERS[q.t]);
const heartsHtml = (p) => { const h = R.hearts(S, p); return `<span class="b-hearts" aria-label="親しさ ${h}">${'♥'.repeat(h)}<i>${'♥'.repeat(3 - h)}</i></span>`; };
const rank = (n) => RANKS[Math.min(n, RANKS.length) - 1];
const mats = (o, size = 16, name = true) => Object.entries(o).map(([m, n]) => `<span class="b-need"${name ? '' : ` aria-label="${MATS[m].n} ${n}"`}>${icon(m, size)}${name ? MATS[m].n : ''} ${n}</span>`).join('');
const btn = (doing, label, { sub = '', on = false, off = false, cls = '' } = {}) => `<button type="button" class="btn ${on ? 'btn--primary' : ''} ${cls}" data-do="${doing}" ${off ? 'disabled' : ''}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
const said = (msg, bad = false) => { ui.msg = msg; ui.bad = bad; };
const mode = () => (S.step === 'morning' && (S.trip || ui.plan) ? 'trip' : S.step);

// ---------- the frame ----------
let clock = 0, last = 0, drawn = 0;
const timers = [], crowd = [];
const TR = { land: 'hill', step: 0, walk: 1, spots: [], foe: '', hurt: 0, dusk: 0 };
const speed = () => (S.fast && S.step === 'open' ? 3 : 1);
const sleep = (ms) => new Promise((r) => timers.push({ t: clock + ms / 1000, r }));
const walkTo = (g, x) => new Promise((r) => { g.done?.(); g.tx = x; g.left = x < g.x; g.done = r; });
/** A tap on the picture or the words finishes whatever is being waited for. */
const hurry = () => { for (const x of timers) x.t = 0; for (const g of crowd) if (g.tx != null) g.x = g.tx; TR.walk = 1; };
function frame(now) {
  requestAnimationFrame(frame);
  const d = Math.min(0.06, (now - last) / 1000 || 0) * speed();
  last = now; clock += d;
  for (const x of timers.filter((x) => x.t <= clock)) { timers.splice(timers.indexOf(x), 1); x.r(); }
  for (const g of [...crowd]) {
    if (g.tx == null) continue;
    const gap = g.tx - g.x, step = 165 * d;
    if (Math.abs(gap) <= step) { g.x = g.tx; g.tx = null; g.step = 0; const f = g.done; g.done = null; f?.(); } else { g.x += Math.sign(gap) * step; g.step = Math.floor(clock * 9) % 2; }
  }
  if (TR.walk < 1) TR.walk = Math.min(1, TR.walk + d / 0.32);
  if (TR.hurt > 0) TR.hurt = Math.max(0, TR.hurt - d * 2.5);
  if (now - drawn < (crowd.length || ui.walk ? 30 : 130)) return;
  drawn = now; draw();
}
function draw() {
  if (view.hidden) return;
  const W = cv.width, H = Math.max(66, cv.height), m = mode();   // a lower canvas shows the picture without its floor
  ctx.imageSmoothingEnabled = false;
  if (m === 'trip') drawTrail(ctx, W, cv.height, { ...TR, t: clock, still: still.matches });
  else drawShop(ctx, W, H, { t: clock, light: m === 'open' ? 0.05 + 0.7 * S.at / S.queue.length : m === 'night' ? 1 : 0, slots: R.slots(S), shelf: S.shelf.map((id) => ({ id, n: S.stock[id] || 0 })), people: crowd, deco: Math.min(6, S.up.deco), still: still.matches });
}
function fit(m) {
  const W = stage.clientWidth, H = stage.clientHeight;
  // The map with its bars around it. A low screen has no room for a picture above it: the cells get that room.
  const rest = H - 28 - 38 - 57 - 63 - 2, bare = m === 'trip' && !ui.walk && S.trip?.at !== 'top' && rest - 46 * 5 < 76;
  const cell = clamp(Math.floor((rest - (bare ? 0 : 86)) / 5), bare ? 40 : 46, 78);
  stage.style.setProperty('--cell', `${cell}px`);
  const h = m === 'open' ? clamp(H - 318, 132, 240) : m === 'trip' ? (bare ? 0 : clamp(rest - cell * 5, 76, 240)) : m === 'night' ? (H > 600 ? 132 : 0) : H > 620 ? 160 : 112;
  const w2 = Math.ceil(W / 2), h2 = Math.round(h / 2);
  view.hidden = !h;
  if (cv.width !== w2 || cv.height !== h2) { cv.width = w2; cv.height = Math.max(1, h2); cv.style.width = `${w2 * 2}px`; cv.style.height = `${h2 * 2}px`; }
}
function paintStat() {
  const a = R.starNeed(S.star), b = R.starNeed(S.star + 1), p = clamp((S.rep - a) / (b - a), 0, 1) * 100;
  const max = Math.max(R.workMax(S), S.work);
  const right = S.step === 'open' ? `客 ${Math.min(S.at + (S.cur ? 1 : 0), S.queue.length)}/${S.queue.length}` : S.step === 'morning' ? `<span role="img" aria-label="仕事 あと${S.work}">仕事<i>${'●'.repeat(S.work)}</i><i class="is-off">${'○'.repeat(max - S.work)}</i></span>` : '夜';
  statEl.innerHTML = `<span>${S.day}日目</span><span class="b-stat__star" role="img" aria-label="星${S.star}、次の星まで${Math.floor(p)}パーセント">★${S.star}<span class="b-bar" style="--p:${p.toFixed(1)}%"></span></span><span>${G(S.coin)}</span><span class="b-stat__right">${right}</span>`;
}
let shown = '';
// While the keyboard is in use, the focus follows to the next thing to press.
let typing = false;
addEventListener('keydown', () => { typing = true; }, true);
addEventListener('pointerdown', () => { typing = false; }, true);
const follow = (sel) => { if (typing) $(sel, body)?.focus({ preventScroll: true }); };

function render() {
  const m = mode(), key = m + (m === 'morning' ? ui.tab : ''), held = document.activeElement?.dataset?.do, list = $('.b-list', body), top = list && shown === key ? list.scrollTop : 0, y = list?.offsetTop;
  fit(m); paintStat();
  body.innerHTML = { morning, open: openHours, night, trip }[m]();
  const still = shown === key;
  shown = key;
  const keys = [...body.querySelectorAll('.b-foot [data-do], .b-pick')].map((b) => b.dataset.do).join();
  if (keys !== ui.keys) { ui.keys = keys; ui.held = performance.now(); }
  const now = $('.b-list', body);   // the map has none
  if (now && top) now.scrollTop = top;
  if (now && still && list && now.offsetTop !== y) ui.moved = performance.now();   // a longer or shorter sentence above
  const same = held && $(`[data-do="${held}"]`, body);
  if (same && !same.disabled) same.focus({ preventScroll: true });
  else follow(ui.wipe ? '[data-do="wipeNo"]' : m === 'open' && ui.pick ? '#acts .btn' : still && m === 'morning' ? `[data-do="tab:${ui.tab}"]` : '.b-pick, .b-foot .btn');
  const lit = now && $('.btn--primary', now), next = lit?.dataset.do || '';
  if (next && next !== ui.lit) { const at = now.scrollTop; lit.closest('.b-row').scrollIntoView({ block: 'nearest' }); if (now.scrollTop !== at) ui.moved = performance.now(); }
  ui.lit = next;
  if (m === 'trip') { $('#map')?.addEventListener('pointerdown', press); paintMap(); }
  if (m === 'open') { paintSay(); paintLogs(); }
  draw();
}

// ---------- morning ----------
const TABS = [['buy', '仕入れ', 2], ['go', '採る', 3], ['make', '作る', 1], ['shelf', '棚', 1], ['folk', '客', 5], ['shop', '店', 4]];
const NEWS = { 2: ['buy', '足りない材料は、作るときに一緒に買います。「仕入れ」では、半額の日に買いだめできます。'], 3: ['go', '「採る」で裏山に行けます。お金はかかりません。'], 4: ['shop', '「店」で、棚や看板を直せます。'], 5: ['folk', '「客」に、来た人の名前を書いておきました。'], 6: ['make', '「売れた分を作る」で、減った品をまとめて作れます。'] };
const firstPotion = () => S.day === 1 && S.work === 5;   // the very first tap of the game
const ordered = (q) => q.p >= 0 && R.wishKnown(S, q.p) && (q.p !== LEO || S.star < 4);
/** The row whose button is lit: today's orders first; in the first days also sold-out goods and tomorrow's promises. */
function advice() {
  if (firstPotion()) return 'kizu';
  if (S.day === 1) return '';
  const lacks = (id) => S.queue.filter((q) => q.w === id && ordered(q)).length > (S.stock[id] || 0) || (S.day < 5 && !S.stock[id] && (S.shelf.includes(id) || S.due.some((d) => d.id === id && d.day === S.day + 1)));
  return makeOrder().find((id) => lacks(id) && R.craftPlan(S, id).n > 0) || '';
}
const firstTrip = () => ui.tab === 'go' && S.day === 3 && S.work >= R.GO && !ui.seen.home;
const dueNow = () => S.due.filter((d) => d.day <= S.day && !(S.stock[d.id] > 0));
const rumour = (r) => `${r.n}${r.kinds ? `（${r.kinds.map((k) => KINDS[k]).join('・')}）` : ''}`;
function morningWord() {
  if (ui.msg) return ui.msg;
  if (S.day === 1) return firstPotion() ? '開店の日です。まず、薬草でポーションを作ります。' : '棚に並びました。店を開けましょう。';
  const d = dueNow()[0];
  if (d) return `${PEOPLE[d.p].n}と約束の${GOODS[d.id].n}が、まだありません。`;
  if (NEWS[S.day] && ui.tab === 'make' && (S.day !== 6 || R.refillPlan(S).list.length)) return NEWS[S.day][1];
  const n = S.queue.length, k = S.queue.filter((q) => q.p > 0 && R.wishKnown(S, q.p)).length, r = R.rumorsOn(S);
  if (r.length) return r.map((x, i) => `<span>${i ? '' : '町のうわさ：'}${rumour(x)}</span>`).join('');
  return `きょうの客は${n}人。${k ? `${k}人はほしい物が分かっています。` : ''}`;
}
function morning() {
  const tab = { buy: buyTab, go: goTab, make: makeTab, shelf: shelfTab, folk: folkTab, shop: shopTab }[ui.tab]();
  const ready = !R.soldOut(S), r = S.day > 5 ? R.refillPlan(S) : { list: [] }, next = advice(), trial = firstTrip(), low = !next && !trial && r.list.some((id) => !S.stock[id]);
  return `<p class="b-word ${ui.bad ? 'is-bad' : ''}" aria-live="polite">${morningWord()}</p>
    <nav class="b-tabs" aria-label="朝の支度">${TABS.map(([k, n, day]) => (S.day < day ? `<button type="button" disabled>${n}<small>${day}日目</small></button>` : `<button type="button" data-do="tab:${k}" aria-pressed="${ui.tab === k}" class="${NEWS[S.day]?.[0] === k && ui.tab !== k && !ui.seen[k] ? 'is-new' : ''} ${k === 'make' && ui.tab !== k && next && !trial ? 'is-lit' : ''}">${n}</button>`)).join('')}</nav>
    <div class="b-list">${tab}</div>
    <div class="b-foot">${r.list.length ? btn('refill', '売れた分を作る', { on: low, sub: `<span class="visually-hidden">${r.list.map((id) => GOODS[id].n).join('、')}</span>${r.list.slice(0, 4).map((id) => icon(id, 16)).join('')}${r.list.length > 4 ? '…' : ''} ●${r.work}${r.cost ? ` ${cost(r.cost)}` : ''}`, cls: 'is-two' }) : ''}${btn('open', ready ? '店を開ける' : '店を開けずに休む', { sub: S.day > 1 && S.work ? `仕事 あと${S.work}${S.day < 5 ? '（あしたには残せません）' : ''}` : '', on: ready && !next && !trial && !low, cls: 'is-two' })}</div>`;
}
const chips = (id) => {
  const g = GOODS[id], out = [];
  const due = {};
  for (const d of S.due) if (d.id === id) { const k = Math.max(0, d.day - S.day); due[k] = (due[k] || 0) + 1; }
  for (const [k, n] of Object.entries(due)) out.push(`<i class="b-chip ${+k ? '' : 'is-now'}">約束 ${+k ? `${k}日後` : 'きょう'}${n > 1 ? ` ${n}人` : ''}</i>`);
  const n = S.queue.filter((q) => q.w === id && !q.due && ordered(q)).length;
  if (n) out.push(`<i class="b-chip is-now">きょう${n}人</i>`);
  if (R.hot(S, g.k)) out.push('<i class="b-chip is-hot">うわさ</i>');
  if (S.shelf.includes(id) && !S.stock[id]) out.push('<i class="b-chip">売り切れ</i>');
  return out.slice(0, 2).join('');
};
const needs = (need, n) => Object.entries(need).map(([m, q]) => `<span class="b-need ${(S.mats[m] || 0) < q * n ? 'is-short' : ''}" aria-label="${MATS[m].n}">${icon(m, 16)}${S.mats[m] || 0}/${q * n}</span>`).join('');
const whyNot = (p) => ({ work: ['仕事が', '足りない'], coin: ['お金が', '足りない'], mats: [`${MATS[p.lack]?.n || '材料'}が`, '足りない'], star: [`★${p.star}で`, '作れる'] }[p.why] || ['', '']);
const makeBtn = (doing, p, label, on) => (p.n ? btn(doing, label, { sub: `${p.cost ? `仕入れ${cost(p.cost)} ` : ''}●${p.work}`, on }) : btn(doing, whyNot(p)[0], { sub: whyNot(p)[1], off: true }));
const goodsPic = (id) => `<span class="b-row__pic">${icon(id)}${S.stock[id] ? `<b>${S.stock[id]}</b>` : ''}</span>`;
function makeRow(id, lit) {
  const g = GOODS[id], p = R.craftPlan(S, id);
  return `<div class="b-row">${goodsPic(id)}<div><div class="b-name">${g.n}${chips(id)}</div><div class="b-info"><em>${G(R.priceOf(S, id))}</em>${needs(g.need, p.n || 1)}</div></div>${makeBtn(`craft:${id}`, p, `${p.n}個作る`, id === lit)}</div>`;
}
function legendRow() {
  const L = R.legend(S), part = L.parts[L.part];
  if (S.day < 2 || !L.asked) return '';
  const total = L.parts.length;
  if (L.ready) return `<div class="b-row is-hot"><span class="b-row__pic">${icon(L.art)}</span><div><div class="b-name">${L.n}</div><div class="b-info">できあがり。${S.queue.some((q) => q.ev === 'sell') ? 'きょう' : 'あした'}、${PEOPLE[L.by].n}が取りに来ます。</div></div><span></span></div>`;
  const p = R.partPlan(S);
  return `<div class="b-row ${p.n ? 'is-hot' : ''}"><span class="b-row__pic">${icon(L.art)}</span><div><div class="b-name">${L.n}<i class="b-chip">部品 ${L.part}/${total}</i></div><div class="b-info">次は「${part.n}」${needs(part.need, 1)}</div></div>${makeBtn('part', p, '1つ作る')}</div>`;
}
const want = (id) => S.queue.reduce((a, q) => a + (q.w === id && ordered(q) ? (q.due ? 9 : 2) : 0), 0) + S.due.filter((d) => d.id === id).length * 0.5;
function makeOrder() {
  const score = (id) => (S.day === 1 && id === 'kizu' ? 1e8 : 0) + want(id) * 1e6 + (S.shelf.includes(id) && !S.stock[id] ? 5e5 : 0) + (S.made?.[id] ? 2e5 : 0) + GOODS[id].p;
  // The order is fixed for the whole morning, so rows do not jump under the finger.
  const key = `${S.day}/${Object.keys(S.known).length}`;
  if (ui.order?.key !== key) {
    const ids = Object.keys(S.known).sort((a, b) => score(b) - score(a)), low = R.refillList(S), T = R.topTier(S);
    const due = (id) => want(id) || low.includes(id) || S.made?.[id] || !S.sold[id] || (R.hot(S, GOODS[id].k) && GOODS[id].t >= T - 1);
    ui.order = { key, ids, rest: ids.length > 8 ? ids.filter((id) => !due(id)) : [] };
  }
  return ui.order.ids;
}
function makeTab() {
  const T = R.topTier(S);
  const ids = makeOrder(), lit = advice(), { rest } = ui.order, main = ids.filter((id) => !rest.includes(id)), top = R.partPlan(S).n > 0 || R.legend(S).ready;
  const unknown = Object.keys(GOODS).filter((id) => GOODS[id].t <= T && !S.known[id]).length;
  return `${top ? legendRow() : ''}${main.map((id) => makeRow(id, lit)).join('')}${top ? '' : legendRow()}
    ${rest.length ? btn('more', ui.more ? 'ほかの品を閉じる' : `ほかの品（${rest.length}）`) : ''}${ui.more ? rest.map((id) => makeRow(id, lit)).join('') : ''}
    ${unknown && S.day > 1 ? `<h3>まだ知らない品が${unknown}つあります。客に聞くと作り方が分かります。</h3>` : ''}`;
}
function buyTab() {
  const row = (m) => {
    const d = MATS[m], p = R.matPrice(S, m), left = S.shop[m] || 0;
    const b = (n) => btn(`buy:${m}:${n}`, `${n}つ`, { off: left < 1 || S.coin < p || (n > 1 && (left < 2 || S.coin < p * 2)) });
    return `<div class="b-row"><span class="b-row__pic">${icon(m)}${S.mats[m] ? `<b>${S.mats[m]}</b>` : ''}</span><div><div class="b-name">${d.n}${S.deal === m ? '<i class="b-chip is-now">半額</i>' : ''}</div><div class="b-info"><em>1つ ${G(p)}</em>${left < 10 ? `のこり${left}` : ''}</div></div><div class="b-btns">${b(1)}${b(5)}</div></div>`;
  };
  const wild = Object.keys(MATS).filter((m) => MATS[m].wild && MATS[m].t <= S.star), list = Object.keys(S.shop).sort((a, b) => (b === S.deal) - (a === S.deal) || MATS[b].t - MATS[a].t);
  return `${list.map(row).join('')}${wild.length ? `<h3>市場には出ません。採りに行くと手に入ります。</h3><div class="b-bag">${wild.map((m) => `<span class="b-need">${icon(m, 20)}${MATS[m].n} ${S.mats[m] || 0}</span>`).join('')}</div>` : ''}`;
}
function goTab() {
  const open = Object.keys(LANDS).filter((l) => R.landOpen(S, l)).reverse(), next = Object.keys(LANDS).find((l) => !R.landOpen(S, l));
  return `${open.map((l) => {
    const L = LANDS[l];
    return `<button type="button" class="b-row" data-do="land:${l}"><span class="b-row__pic">${icon(L.foe[0])}</span><span><span class="b-name">${L.n}${l === 'maze' ? `<i class="b-chip">${R.startFloor(S)}階から</i>` : ''}</span><span class="b-info">${L.mats.map(([m]) => `<span class="b-need">${icon(m, 16)}${MATS[m].n}</span>`).join('')}</span></span>${l === 'hill' && firstTrip() ? '<span class="btn btn--primary">見る</span>' : '<span class="b-info">見る ▶</span>'}</button>`;
  }).join('')}${next ? `<div class="b-row is-dim"><span class="b-row__pic">？</span><div><div class="b-name">${LANDS[next].n}</div><div class="b-info">★${LANDS[next].t}で行けます。</div></div><span></span></div>` : ''}
    <h3>地図を見るだけなら、仕事は減りません。</h3>`;
}
const LABELS = { '-1': '安め', 0: 'ふつう', 1: '高め' };
function shelfTab() {
  const max = R.slots(S), rest = Object.keys(S.stock).filter((id) => !S.shelf.includes(id)).sort((a, b) => GOODS[b].p - GOODS[a].p);
  const row = (id, on) => `<div class="b-row ${ui.swap && on ? 'is-hot' : ''}">${goodsPic(id)}<div><div class="b-name">${GOODS[id].n}${chips(id)}</div><div class="b-info"><em>${G(R.priceOf(S, id))}</em>${R.fans(S, id) ? `買った人 ${R.fans(S, id)}` : ''}</div></div><div class="b-btns">${!on ? btn(`place:${id}`, '並べる', { on: false }) : ui.swap ? btn(`swap:${id}`, '入れ替え') : `${S.dearSeen ? btn(`label:${id}`, LABELS[S.label[id] || 0], { sub: '値段' }) : ''}${btn(`unplace:${id}`, 'しまう')}`}</div></div>`;
  return `<h3>棚 ${S.shelf.length}/${max}　品ぞろえで評判 +${Math.round(R.SHOW * R.variety(S) * 100)}%</h3>${S.shelf.map((id) => row(id, true)).join('')}${S.shelf.length < max ? `<div class="b-row is-dim"><span></span><span class="b-info">空きが${max - S.shelf.length}つあります。作った品が並びます。</span><span></span></div>` : ''}${rest.length ? `<h3>奥にしまってある品。ほしいと聞いた相手には出せます。</h3>${rest.map((id) => row(id, false)).join('')}` : ''}<h3>棚に並ぶ品が多いほど、評判が上がりやすくなります。買った人が多い品ほど、高く売れます。${S.dearSeen ? '安めは評判が上がりやすく、高めは売れにくくなります。' : ''}</h3>`;
}
function folkTab() {
  const list = Object.keys(S.ppl).map(Number).filter((p) => S.ppl[p].seen).sort((a, b) => S.ppl[b].c - S.ppl[a].c || a - b);
  return `<h3>常連 ${R.regulars(S)}人　思い出の品 ${R.keepsakes(S)}/${PEOPLE.length}</h3>${list.map((p) => {
    const x = PEOPLE[p], h = R.hearts(S, p), n = R.nextHeart(S, p), w = S.ppl[p].w, today = S.queue.some((q) => q.p === p), open = ui.folk === p;
    const wish = p === LEO ? '木刀があれば、毎日1本買います' : w && R.wishKnown(S, p) ? `ほしい物：${GOODS[w].n}${S.known[w] ? '' : '（作り方は、来たら聞けます）'}` : w ? 'ほしい物：まだ聞いていません' : '次に来るまで分かりません';
    return `<button type="button" class="b-row" data-do="folk:${p}" aria-expanded="${open}"><span class="b-row__pic">${head(x.look)}</span><span><span class="b-name">${x.n}<span class="b-info">${x.job}</span></span><span class="b-info">${wish}</span></span><span class="b-info">${today ? '<i class="b-chip is-now">きょう</i>' : ''}${heartsHtml(p)}</span></button>${open ? `<div class="b-card">${[2, 3, 4].slice(0, h).map((i) => `<p>「${x.lines[i].replace(/。$/, '')}」</p>`).join('')}${h >= 3 ? `<p>思い出の品：${x.keep[0]}。${x.keep[1]}</p>` : `<p class="b-info">あと${n}回買ってもらうと、${h ? '話が聞けます' : '常連になります'}。</p>`}</div>` : ''}`;
  }).join('')}`;
}
function shopTab() {
  const works = Object.keys(WORKS).map((id) => { const w = WORKS[id], c = R.workCost(S, id); return `<div class="b-row"><span class="b-row__pic">${S.up[id]}</span><div><div class="b-name">${w.n}</div><div class="b-info">${w.d}</div></div>${c ? btn(`work:${id}`, cost(c), { off: S.coin < c }) : '<span class="b-info">完了</span>'}</div>`; }).join('');
  const perks = Object.entries(S.perk).map(([k, n]) => `<p>${OFFERS[k].n}${n > 1 ? ` ×${n}` : ''}<span class="b-info">${OFFERS[k].d}</span></p>`).join('');
  const total = Object.values(S.sold).reduce((a, b) => a + b, 0);
  return `<h3>店を直す（数字は今までに直した回数）</h3>${works}
    ${perks ? `<h3>お祝いにもらったもの</h3><div class="b-card">${perks}</div>` : ''}
    ${S.plaques.length ? `<h3>売り切れの札</h3><div class="b-plaques">${S.plaques.slice(-30).reverse().map((q) => `<span>${q.n}は売り切れです</span>`).join('')}</div>` : ''}
    ${S.depth ? `<h3>古い帳面 ${PAGES.filter(([f]) => f <= S.depth).length}/${PAGES.length}枚　迷宮で見つかります。</h3><div class="b-card b-pages">${PAGES.filter(([f]) => f <= S.depth).map(([, words]) => `<p>${words}</p>`).join('')}</div>` : ''}
    <h3>記録</h3><div class="b-card"><p>${rank(S.star)}（★${S.star}）</p><p>売った品 ${short(total)}　作り方 ${Object.keys(S.known).length}/${Object.keys(GOODS).length}　常連 ${R.regulars(S)}人${S.depth ? `　迷宮 ${S.depth}階` : ''}</p></div>
    ${btn('share', '店の記録を共有する')}
    ${ui.wipe ? `<div class="b-card"><p>店の記録がすべて消えます。元には戻せません。</p><div class="b-btns">${btn('wipeNo', 'やめる')}${btn('wipeYes', '消してはじめる')}</div></div>` : btn('wipe', 'はじめからやり直す')}`;
}

// ---------- gathering ----------
const foeName = (k, land) => (k === 'mon' ? LANDS[land].foe[1] : GATES[k].n);
const foePic = (k, land) => (k === 'mon' ? LANDS[land].foe[0] : k);
const planned = () => { const t = S.trip, pl = ui.plan; return t ? { land: t.land, map: t.map, kit: t.kit, bag: t.bag, path: pl?.path || [] } : { land: pl.land, map: R.mapOf(S, pl.land), kit: R.makeKit(pl.kit, pl.land), bag: {}, path: pl.path }; };
/** "The dragon takes half of the load" / "half of the load falls into the bog" */
const loses = (k, land, end) => `${foeName(k, land)}${k === 'mon' ? 'に荷物を半分取られ' : 'で荷物を半分落とし'}${end}`;
const passes = (kit, k) => kit.some((x) => x.left > 0 && (GATES[k].by.includes(GOODS[x.id].k) || GOODS[x.id].k === 'bougu'));
const kitText = (id, n) => `${{ ken: '魔物', yumi: '魔物', kusuri: '毒の沼', dougu: 'がけ', bougu: '何でも' }[GOODS[id].k]}<br>${n}回まで`;
const page = (floor) => PAGES.find(([f]) => f === floor);
function trip() {
  const t = S.trip, { land, map, kit, bag } = planned(), L = LANDS[land];
  Object.assign(TR, { land });
  if (ui.walk || t?.at === 'top') {
    const w = ui.walk, done = !w, items = w ? w.bag : bag, held = w ? w.kit : kit, down = done && R.deeper(S), left = kit.reduce((a, k) => a + k.left, 0);
    return `<p class="b-word ${w?.bad ? 'is-bad' : ''}" aria-live="polite">${w ? w.msg : land === 'maze' ? `${t.floor}階を抜けました。${down ? '次の階は、入るまで見えません。' : 'ここに帰り道があります。次はこの下から始められます。'}` : `${L.n}から帰ります。`}</p>
      <div class="b-list">${done && t.first && page(t.floor) ? `<div class="b-card"><p>古い帳面の${PAGES.indexOf(page(t.floor)) + 1}枚目を拾いました。</p><p>「${page(t.floor)[1].replace(/。$/, '')}」</p></div>` : ''}<h3>かごの中</h3><div class="b-bag">${Object.keys(items).length ? mats(items, 24) : 'まだ空です。'}</div>${held.length ? `<h3>持ち物（使った品は、帰ると無くなります）</h3><div class="b-bag">${held.map((k) => `<span class="b-need">${icon(k.id, 24)}${GOODS[k.id].n} あと${k.left}回</span>`).join('')}</div>` : ''}</div>
      <div class="b-foot">${done ? `${down ? btn('down', '次の階へ', { on: left > 0 }) : ''}${btn('home', '店に帰る', { on: !down || !left })}` : btn('hurry', '急ぐ')}</div>`;
  }
  const max = R.kitMax(land), have = Object.keys(S.stock).filter((id) => R.uses(id, land)).sort((a, b) => R.uses(b, land) - R.uses(a, land) || GOODS[a].p - GOODS[b].p);
  const cells = [];
  for (let r = R.ROWS - 1; r >= 0; r--) for (let c = 0; c < R.COLS; c++) {
    const x = map[r][c], gate = x.k !== 'mat';
    cells.push(`<button type="button" class="b-cell ${gate ? (passes(kit, x.k) ? 'is-gate is-pass' : 'is-gate') : ''}" data-cell="${r},${c}" aria-label="${gate ? `${foeName(x.k, land)}、奥に` : ''}${MATS[x.m].n} ${x.n}">${gate ? `${icon(foePic(x.k, land), 32)}<span class="b-prize">${icon(x.m, 16)}</span>` : icon(x.m, 32)}<b>${x.n}</b></button>`);
  }
  return `<p class="b-word" id="hint" aria-live="polite"></p>
    <div class="b-map" id="map">${cells.join('')}<svg viewBox="0 0 500 500" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="#ffd84a" stroke-width="5" stroke-linejoin="round" vector-effect="non-scaling-stroke" points=""/></svg></div>
    <div class="b-kit">${t ? (kit.length ? kit.map((k) => `<button type="button" disabled>${icon(k.id)}<span>${kitText(k.id, k.left)}</span></button>`).join('') : '<p>何も持っていません。</p>') : have.length ? have.map((id) => `<button type="button" data-do="kit:${id}" aria-pressed="${ui.plan.kit.includes(id)}" aria-label="${GOODS[id].n}を持っていく">${icon(id)}<span>${kitText(id, R.uses(id, land))}</span></button>`).join('') : `<p>店の品を${max}つ持っていけます。今は使える品がありません。</p>`}</div>
    <div class="b-foot">${t ? '' : btn('back', 'もどる')}${btn('depart', t ? 'この道で進む' : `この道で行く ●${R.GO}`, { off: true })}</div>`;
}
/** Everything on the map that changes while a finger is down; the cells themselves stay. */
function paintMap() {
  if (!$('#map')) return;
  const { land, map, kit, bag, path } = planned(), w = R.walk(map, path, kit, bag), full = path.length === R.ROWS, hint = $('#hint'), go = $('[data-do="depart"]', body);
  const fits = S.trip || S.work >= R.GO;
  body.querySelectorAll('.b-cell').forEach((el) => {
    const [r, c] = el.dataset.cell.split(',').map(Number), on = path[r] === c;
    el.classList.toggle('is-on', on && !w.log[r]?.hurt);
    el.classList.toggle('is-hurt', on && !!w.log[r]?.hurt);
    el.classList.toggle('is-next', !on && r === path.length && (!r || Math.abs(path[r - 1] - c) < 2));
  });
  $('#map polyline').setAttribute('points', path.map((c, r) => `${c * 100 + 50},${450 - r * 100}`).join(' '));
  go.disabled = !full || !fits; go.classList.toggle('btn--primary', full && !!fits && (!!S.trip || Object.keys(w.got).length > 0));
  const hurt = w.log.find((x) => x.hurt), spare = !S.trip && Object.keys(S.stock).some((id) => R.uses(id, land));
  const waiting = (id) => S.stock[id] <= S.queue.filter((q) => q.w === id && ordered(q)).length + S.due.filter((d) => d.id === id && d.day > S.day).length;
  const line = (l, text) => (l.length ? `<span>${l.length > 1 ? tsu(l.length) : GOODS[l[0].id].n}${text}</span>` : '');
  const kept = (l, brief) => {
    const own = l.filter((k) => waiting(k.id));
    if (brief) return own.length ? '<span>客の分も使います。</span>' : l.length ? '<span>持ち物は無くなります。</span>' : '';
    return line(own, 'は、買いに来る人の分です。') || line(l, `${l.length > 1 ? 'とも' : 'は'}、使うと無くなります。`);
  };
  const used = S.trip ? [] : kit.filter((k, i) => w.left[i] < k.left), last = w.log.at(-1);
  const stuck = last && last.k !== 'mat' && !last.by && !last.hurt ? `${foeName(last.k, land)}です。${GATES[last.k].tip}がないと採れません。` : '何も残りません。';
  const start = !S.trip && kit.length ? `${line(kit, `${kit.length > 1 ? 'とも' : 'は'}、使うと無くなります。`)}${kit.some((k) => waiting(k.id)) ? kept(kit) : ''}` : `下の段から上の段まで、指でなぞって道を決めます。${spare ? `店の品を${R.kitMax(land)}つ持っていけます。` : ''}`;
  hint.classList.toggle('is-bad', !!hurt || !fits);
  // There is room for two lines, or the map would slide away under the finger: the first wording that fits is taken.
  const way = (named, brief) => `${hurt ? `<span>${loses(hurt.k, land, 'ます。')}</span>` : ''}<span class="b-mats">${mats(w.got, 16, named) || (hurt ? '何も残りません。' : stuck)}</span>${kept(used, brief)}`;
  const words = !fits ? ['仕事が足りないので、きょうは行けません。'] : !path.length ? [start] : [way(true), way(false), way(false, true)];
  for (const html of words) { hint.innerHTML = html; if (hint.scrollHeight <= hint.clientHeight) break; }
}
function trace(r, c, start) {
  const p = ui.plan.path;
  if (r === 0) { if (!start && p[0] === c && p.length === 1) return; p.length = 0; p.push(c); }
  else if (r > p.length || Math.abs(p[r - 1] - c) > 1 || (r === p.length - 1 && p[r] === c)) return;
  else { p.length = r; p.push(c); }
  paintMap();
}
let finger = null;
const cellAt = (e, edge) => {
  const b = $('#map').getBoundingClientRect(), x = (e.clientX - b.left) / b.width * R.COLS, y = (e.clientY - b.top) / b.height * R.ROWS, c = Math.floor(x), r = R.ROWS - 1 - Math.floor(y);
  if (c < 0 || c >= R.COLS || r < 0 || r >= R.ROWS) return null;
  // While dragging only the middle of a cell counts, so that a diagonal stroke does not touch its neighbours.
  return edge && (Math.abs(x - c - 0.5) > 0.36 || Math.abs(y - Math.floor(y) - 0.5) > 0.38) ? null : [r, c];
};
// Listened for on the map alone: everything else in the body has to scroll.
const press = (e) => {
  const at = cellAt(e); if (!at) return;
  finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
  trace(at[0], at[1], true);
};
addEventListener('pointermove', (e) => {
  if (!finger || finger.id !== e.pointerId || !$('#map')) return;
  // A fast stroke skips cells: walk along the line between two events.
  const n = Math.ceil(Math.hypot(e.clientX - finger.x, e.clientY - finger.y) / 6) || 1;
  for (let i = 1; i <= n; i++) { const at = cellAt({ clientX: finger.x + (e.clientX - finger.x) * i / n, clientY: finger.y + (e.clientY - finger.y) * i / n }, true); if (at) trace(at[0], at[1]); }
  finger.x = e.clientX; finger.y = e.clientY;
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { if (finger?.id === e.pointerId) finger = null; });

async function depart() {
  const me = ++run, path = ui.plan.path.slice();
  if (path.length < R.ROWS || (!S.trip && !R.setOut(S, ui.plan.land, ui.plan.kit))) return;
  const land = S.trip.land, before = { ...S.trip.bag }, kit = S.trip.kit.map((k) => ({ ...k })), w = R.goAlong(S, path);
  save();
  const bag = before, now = (ui.walk = { bag, kit, msg: `${LANDS[land].n}を進みます。` }), say = (msg, bad) => { now.msg = msg; now.bad = bad; };
  for (let i = 0; i < w.log.length; i++) {
    const c = w.log[i], gate = c.k !== 'mat', name = gate && foeName(c.k, land), by = c.by && GOODS[c.by].n;
    Object.assign(TR, { step: i, walk: 0, foe: gate ? foePic(c.k, land) : '', spots: gate ? [] : Array.from({ length: Math.min(3, c.n) }, () => ({ id: c.m, kind: 'bush' })), dusk: i / 6 });
    if (gate) say(`${name}${c.k === 'mon' ? 'が出ました。' : 'があります。'}`);
    render(); await sleep(gate ? 650 : 380); if (me !== run) return;
    if (gate) {
      TR.foe = c.hurt || !c.took ? TR.foe : ''; TR.hurt = c.hurt ? 1 : 0; TR.spots = c.took ? [{ id: c.m, kind: 'glow' }] : [];
      const k = c.by && kit.find((x) => x.id === c.by); if (k) k.left--;
      if (c.hurt) { for (const m of Object.keys(bag)) { bag[m] = Math.floor(bag[m] / 2); if (!bag[m]) delete bag[m]; } vibrate(40); }
      say(c.hurt ? loses(c.k, land, 'ました。') : c.took ? `${by}で${{ mon: '追い払いました', bog: '毒を消して渡りました', gap: '越えました' }[c.k]}。` : by ? `${by}でしのぎました。荷物は無事です。` : `${name}をよけました。かごはまだ空です。`, c.hurt);
    } else say(`${MATS[c.m].n}を${tsu(c.n)}採りました。`);
    if (!gate || c.took) bag[c.m] = (bag[c.m] || 0) + c.n;
    render(); await sleep(gate ? 750 : 420); if (me !== run) return;
  }
  ui.walk = null; ui.plan.path = []; Object.assign(TR, { foe: '', spots: [], dusk: 0.8 });
  render();
}

// ---------- open hours ----------
const openHours = () => `<div class="b-say" id="say" aria-live="polite"></div><div class="b-acts" id="acts">${ui.acts}</div><ol class="b-logs" id="logs"></ol>
  <div class="b-foot">${btn('fast', S.fast ? '早送り中' : '早送り', { cls: S.fast ? 'is-on' : '' })}</div>`;
function paintSay() { const el = $('#say'); if (el) el.innerHTML = (ui.say || []).map(([who, text]) => `<p>${who ? `<b>${who}</b>` : ''}${text}</p>`).join(''); }
function paintLogs() { const el = $('#logs'); if (el) el.innerHTML = ui.logs.slice(0, 14).map(([a, b]) => `<li><span>${a}</span>${b ? `<span>${b}</span>` : ''}</li>`).join(''); }
const say = (...lines) => { ui.say = lines; paintSay(); };
const note = (a, b) => { ui.logs.unshift([a, b]); paintLogs(); };
/** Show buttons and wait for one of them. Taps in the first moment belong to what was there before. */
const choose = (html) => new Promise((r) => { ui.acts = html; ui.pick = r; ui.since = performance.now(); const el = $('#acts'); if (el) { el.innerHTML = html; follow($('.btn--primary', el) ? '#acts .btn--primary' : '#acts .btn'); } });
const pickBtn = (value, label, { sub = '', on = false, wide = false, pic: img = '' } = {}) => `<button type="button" class="btn ${on ? 'btn--primary' : ''} ${wide ? 'is-wide' : ''}" data-pick="${value}">${img}<span>${label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
function pop(text) {
  const el = document.createElement('span');
  el.className = 'b-pop'; el.textContent = text; el.style.left = `${(cv.width - 48) * 2}px`; el.style.top = `${cv.height * 2 - 84 + 26 * pops.querySelectorAll('.b-pop').length}px`;
  pops.append(el); setTimeout(() => el.remove(), 1150);
}
const plaque = (name) => { const el = document.createElement('div'); el.className = 'b-plaque'; el.innerHTML = `${name}は<br>売り切れです`; pops.append(el); return el; };
const leoTalk = () => {
  const L = S.legend;
  if (L.i) return LEO_AFTER[(S.day + 1) % LEO_AFTER.length];
  if (L.part >= SWORD.length) return SWORD[SWORD.length - 1].leo;   // made this morning, handed over tomorrow
  return L.part && L.when === S.day - 1 ? SWORD[L.part - 1].leo : LEO_TALK[(S.day - 2 + LEO_TALK.length) % LEO_TALK.length];
};

async function serve() {
  const me = ++run;
  crowd.length = 0; ui.acts = ''; ui.say = null;
  while (me === run && S.step === 'open' && (S.cur || (S.at < S.queue.length && !R.soldOut(S)))) await visit(me);
  if (me !== run || S.step !== 'open') return;
  const early = S.at < S.queue.length;
  say(['', early ? (S.today.coin ? '売り切れました。きょうは店じまいです。' : S.at ? '売る物がないので、きょうは店じまいです。' : 'きょうは店を休みます。') : '日が暮れました。店じまいです。']);
  await sleep(early ? 1100 : 700); if (me !== run) return;
  crowd.length = 0;
  R.closeShop(S); S.made = ui.made; ui.made = {};
  save(); recordPlay(ID, { mode: 'free', score: Math.floor(S.rep) });
  render();
}
async function visit(me) {
  const c = R.arrive(S); save();
  const who = guest(c), name = who.n, sp = spots(cv.width), g = { look: who.look, x: -16, left: false, step: 0 };
  const line = (id = c.w) => (c.p < 0 ? ROAD[(S.day + S.at) % ROAD.length] : c.first && !c.ev ? who.lines[0] : who.lines[1]).replace('{}', GOODS[id].n);
  const spot = (id) => (S.shelf.includes(id) ? sp.shelf[S.shelf.indexOf(id) % 5] : sp.till), gone = () => me !== run;
  crowd.push(g); ui.acts = ''; say(); paintStat();
  const paid = async (r) => {
    const ring = (x) => { pop(`+${G(x.price)}`); vibrate(8); note(`${name}：${GOODS[x.id].n}`, `+${G(x.price)}`); };
    save(); ring(r); g.bubble = r.heart ? 'heart' : 'note'; paintStat();
    if (r.along) { await sleep(450); if (gone()) return; g.bubble = r.along.id; say([name, 'それと、これも。']); ring(r.along); await sleep(500); if (gone()) return; }
    if (r.heart === 1) { say([name, who.lines[2]]); note(`${name}が常連になりました`); if (r.gift) note(`${name}が${MATS[r.gift[0]].n}を${tsu(r.gift[1])}くれました`); await sleep(2300); }
    else { if (r.heart) note(`${name}と、もっと親しくなりました`); await sleep(280); }
  };
  if (c.gift) {
    await walkTo(g, sp.till); if (gone()) return;
    g.bubble = 'gift'; say([name, 'これ、どうぞ。']); note(`${name}が${MATS[c.gift[0]].n}を${tsu(c.gift[1])}くれました`); await sleep(1000); if (gone()) return;
  }
  if (c.step === 'legend') {
    const L = R.legend(S);
    await walkTo(g, sp.till); if (gone()) return;
    say([name, L.i ? `「${L.n}」はありますか。` : who.lines[0]]);
    if (!L.i && await choose(pickBtn('no', 'ありません') + pickBtn('yes', '売り切れです')) === 'no') { if (gone()) return; say(['', '目が本気なので、言えなかった。']); await choose(pickBtn('yes', '売り切れです', { on: true, wide: true })); }
    else if (L.i) await choose(pickBtn('yes', '売り切れです', { on: true, wide: true }));
    if (gone()) return;
    R.saySoldOut(S); save();
    const sign = plaque(L.n); say([name, L.i ? who.wait[0] : 'じゃあ、入るまで待ってます。待つあいだ、木刀で練習します。']); await sleep(L.i ? 2200 : 2600); sign.remove(); if (gone()) return;
  } else if (c.step === 'sell') {
    const L = R.legend(S);
    await walkTo(g, sp.till); if (gone()) return;
    say([name, L.i ? `「${L.n}」ができたと聞きました。` : '入りましたか。']);
    await choose(pickBtn('yes', L.i ? '渡す' : '入りました', { on: true, wide: true })); if (gone()) return;
    const r = R.sellLegend(S); save(); paintStat();
    pop(`+${G(r.coin)}`); vibrate([20, 40, 20]); g.bubble = L.art; note(`${name}：${L.n}`, `+${G(r.coin)}`);
    say([name, L.i ? who.wait[1] : 'びんごと置いていきます。足りない分は、勇者になったら払います。']); await sleep(L.i ? 2200 : 2800); if (gone()) return;
    const el = plaque(L.n); say(['店主', L.i ? 'また1つ、売り切れました。' : '今度は本当です。']); await sleep(L.i ? 1600 : 2600);
    if (!L.i) { el.remove(); shareSheet(`${L.n}は売り切れです`, `${S.day}日目`, '今度は本当です。', `${S.day}日目に、本当に売り切れました`); while ($('.sheet').classList.contains('is-open')) await sleep(200); } else el.remove();
    if (gone()) return;
  }
  const talk = c.p === LEO && !c.ev ? leoTalk() : null;
  if (c.step === 'buy') {
    const id = c.alt || c.w, back = !c.due && c.p !== LEO && !S.shelf.includes(id);
    say(...(talk ? [[name, talk[0]], ['店主', talk[1]]] : [[name, c.due ? `約束の${GOODS[id].n}、できましたか。` : c.alt ? `${GOODS[c.w].n}は……ない。じゃあ、${GOODS[id].n}を。` : line()], ...(back ? [['店主', '奥にあります。']] : [])]));
    await walkTo(g, c.due ? sp.till : spot(id)); if (gone()) return;
    g.bubble = id; await sleep(talk ? 1300 : c.first ? 1500 : c.alt ? 900 : 420); if (gone()) return;
    await walkTo(g, sp.till); if (gone()) return;
    await paid(R.settle(S));
  } else if (c.step === 'look') {
    if (talk) say([name, talk[0]], ['店主', talk[1]]);
    await walkTo(g, sp.till); if (gone()) return;
    g.bubble = 'dots'; await sleep(1500); if (gone()) return;
    R.settle(S); save(); note(`${name}：剣を見て帰りました`);
  } else if (c.step === 'sorry') {
    say([name, `約束の${GOODS[c.w].n}は……。`]);
    await walkTo(g, sp.till); if (gone()) return;
    g.bubble = 'dots'; say([name, `約束の${GOODS[c.w].n}は……。`], ['店主', 'すみません。まだです。']); await sleep(1500); if (gone()) return;
    R.settle(S); save(); note(`${name}：約束に間に合いませんでした`);
  } else if (c.step === 'dear') {
    await walkTo(g, spot(c.w)); if (gone()) return;
    g.bubble = 'what'; say([name, `${GOODS[c.w].n}、もう少し安ければ……。`]);
    const a = await choose(pickBtn('cut', `${G(R.lowPrice(S, c.w))}にまける`, { on: true }) + pickBtn('pass', '見送る')); if (gone()) return;
    if (a === 'cut') { say([name, 'じゃあ、それで。']); const r = R.haggle(S); await walkTo(g, sp.till); if (gone()) return; await paid(r); } else { R.pass(S); save(); note(`${name}：高いと言って帰りました`); }
  } else await empty(me, c, g, name, line, sp, paid);
  if (gone()) return;
  g.bubble = ''; ui.acts = ''; const el = $('#acts'); if (el) el.innerHTML = '';
  walkTo(g, -20).then(() => { const i = crowd.indexOf(g); if (i >= 0) crowd.splice(i, 1); });
  await sleep(160);
}
/** Somebody who does not find the thing: ask, offer something else, promise, or let go. */
async function empty(me, c, g, name, line, sp, paid) {
  const n = GOODS[c.w].n, gone = () => me !== run, letGo = (text) => { R.pass(S); save(); note(`${name}：${text}`); };
  await walkTo(g, sp.shelf[(S.at * 2 + 1) % 5]); if (gone()) return;
  if (!c.open) {
    g.bubble = 'dots'; say([name, HMM[(S.at + S.day) % HMM.length]]);
    const a = await choose(pickBtn('ask', '聞く', { on: true }) + pickBtn('pass', '見送る')); if (gone()) return;
    if (a === 'pass') return letGo('何も買わずに帰りました');
    R.ask(S); save();
    if (c.step === 'buy') { g.bubble = c.w; say([name, line()], ['店主', '奥にあります。']); await sleep(900); if (gone()) return; await walkTo(g, sp.till); if (gone()) return; return paid(R.settle(S)); }
  }
  g.bubble = c.w; say([name, line()], ['', c.learned ? `${n}の作り方を覚えました。` : `ほしい物：${n}`]);
  if (c.learned) note(`作り方を覚えました：${n}`);
  if (!c.offers.length && !c.tag) { await sleep(1700); if (gone()) return; return letGo(`${n}がなくて帰りました`); }
  // Lit is what brings the most: chance x price. Something they will probably refuse is lit only when there is nothing else.
  const left = R.tags(S) - S.due.length, later = R.promisePrice(S, c.w), worth = (o) => o.x * o.v, top = c.offers.slice().sort((a, b) => (b.x >= 0.4) - (a.x >= 0.4) || worth(b) - worth(a))[0];
  const best = top && (!c.tag || (top.x >= 0.4 && worth(top) > later * 0.75)) ? top : null;
  const one = c.offers.length === 1, offers = c.offers.map((o) => pickBtn(`s:${o.id}`, `${GOODS[o.id].n}${one ? 'をすすめる' : ''}`, { sub: `${o.x >= 0.7 ? 'たぶん買う' : o.x >= 0.4 ? '半々' : 'たぶん断る'} ${G(o.v)}`, on: o === best, wide: one, pic: icon(o.id, 24) })).join('');
  const a = await choose(offers + (c.tag ? pickBtn('tag', '作ると約束', { sub: `${G(later)} あと${left}人まで`, on: !best }) : '') + pickBtn('pass', '見送る', { wide: !c.tag })); if (gone()) return;
  if (a === 'tag') { const r = R.promise(S); save(); g.bubble = 'note'; say([name, `じゃあ、${r.day - S.day}日後に。`]); note(`約束：${name}に${n}（${r.day - S.day}日後）`); await sleep(1100); return; }
  if (a === 'pass') return letGo(`${n}がなくて帰りました`);
  const r = R.suggest(S, a.slice(2)); save();
  if (r.no) { g.bubble = 'dots'; say([name, 'うーん……。それは、ちょっと。']); note(`${name}：${GOODS[r.id].n}は断られました`); await sleep(900); return; }
  g.bubble = r.id; say([name, 'じゃあ、それを。']); await walkTo(g, sp.till); if (gone()) return;
  await paid(r);
}

// ---------- evening ----------
const fate = (m) => (m.day ? `約束 ${m.day - S.day}日後` : m.sorry ? '約束に間に合わず' : m.dear ? '高いと言った' : m.shut ? (S.today.off ? '休みの日に来た' : '店じまいの後に来た') : m.no ? `${GOODS[m.no].n}は断った` : '手ぶらで帰った');
function night() {
  const d = S.today, need = R.starNeed(S.star + 1), base = R.starNeed(S.star), unasked = d.miss.filter((m) => !m.asked).length, out = [];
  const days = Math.ceil((need - S.rep) / (d.rep || 1)), pace = S.day > 1 && d.rep > 0 && days < 10 ? days : 0, regulars = d.tales.filter(([, h]) => h === 1).map(([p]) => PEOPLE[p].n);
  if (d.star) out.push(`<div class="b-card b-up">★${S.star} ${rank(S.star)}<small>${Object.values(LANDS).find((l) => l.t === S.star) ? `${Object.values(LANDS).find((l) => l.t === S.star).n}に行けます。` : ''}${S.star > R.TOP ? '' : '新しい品を頼まれるようになります。'}</small></div>`);
  if (S.offers) out.push(`<h3>お祝いに、1つ選べます。</h3>${S.offers.map((k) => `<button type="button" class="b-pick" data-do="offer:${k}">${OFFERS[k].n}<small>${OFFERS[k].d}</small></button>`).join('')}`);
  out.push(`<div class="b-card b-sum"><span>売上<br><b>${G(d.coin)}</b></span><span>評判<br><b>+${Math.round(d.rep)}</b></span><span class="b-bar" style="--p:${(clamp((S.rep - base) / (need - base), 0, 1) * 100).toFixed(1)}%"></span><span class="b-info" style="grid-column:1/-1">★${S.star + 1}まで、あと${short(need - S.rep, true)}${pace ? `（この調子なら、${pace < 2 ? 'あした' : `${pace}日`}）` : ''}</span></div>`);
  if (S.day === 1) out.push('<div class="b-card"><p>伝説の剣は、一度も仕入れたことがない。</p></div>');
  if (regulars.length) out.push(`<div class="b-card"><p>新しい常連：${regulars.join('、')}</p><p class="b-info">ときどき、物をくれます。</p></div>`);
  for (const [p, h] of d.tales) if (h > 1) { const x = PEOPLE[p]; out.push(`<div class="b-card b-talk"><span>${head(x.look)}</span><div><p>${x.n} ${heartsHtml(p)}</p><p>「${x.lines[h + 1]}」</p>${h === 3 ? `<p>思い出の品：${x.keep[0]}。${KINDS[x.fav]}が3%高く売れます。</p>` : ''}</div></div>`); }
  if (d.gifts.length) out.push(`<div class="b-card"><p>もらい物</p>${d.gifts.map(([p, m, n]) => `<p class="b-need">${icon(m, 20)}${MATS[m].n} ${n}（${PEOPLE[p].n}）</p>`).join('<br>')}</div>`);
  const sure = S.next.filter((q) => q.p >= 0 && R.wishKnown(S, q.p)), rest = S.next.length - sure.length, r = R.rumorsOn(S, S.day + 1);
  out.push(`<div class="b-card"><p>あした来る人</p><div class="b-tom">${sure.map((q) => `<span>${head(PEOPLE[q.p].look, 24)}${icon(q.w, 24)}</span>`).join('')}${rest ? `<span>${sure.length ? 'ほかに' : ''}${rest}人</span>` : ''}</div>${r.length ? `<p>町のうわさ：${r.map(rumour).join('、')}</p>` : ''}</div>`);
  if (d.miss.length) {
    out.push(`<h3>何も買わなかった人${unasked && S.day < 4 ? '　小さい町なので、夜でも家まで聞きに行けます。' : ''}</h3><div>${d.miss.map((m) => { const x = guest(m); return `<div class="b-miss">${head(x.look, 32)}<span>${x.n}<small>${fate(m)}</small></span><span>${m.asked ? `${icon(m.w, 24)}${GOODS[m.w].n}` : '？'}</span></div>`; }).join('')}</div>`);
  }
  if (d.learned.length) out.push(`<div class="b-card"><p>作り方を覚えた品</p>${d.learned.map((id) => `<p class="b-need">${icon(id, 20)}${GOODS[id].n}<span class="b-info">${GOODS[id].d}</span></p>`).join('<br>')}</div>`);
  return `<div class="b-list">${out.join('')}</div><div class="b-foot">${S.offers ? '' : `${unasked ? btn('askrest', `まだの${unasked}人に聞く`, { on: true }) : ''}${btn('next', '次の朝へ', { on: !unasked })}`}</div>`;
}

// ---------- everything that can be tapped ----------
// Taps that were meant for what the sheet has just covered must neither close it nor share anything.
let sheetAt = -1e4;
addEventListener('click', (e) => { if (performance.now() - sheetAt < 500 && e.target.closest?.('.sheet, .sheet-backdrop')) { sheetAt = performance.now(); e.preventDefault(); e.stopPropagation(); } }, true);
function shareSheet(title, score, sub, second) {
  sheetAt = performance.now();
  showResult({ title, score, sub, retryLabel: '店にもどる', onRetry() {}, dismiss: true, shareText: `Gamuni ${NAME}\n${second || `${S.day}日目 ★${S.star} 常連${R.regulars(S)}人`}\n${S.legend.i ? `売り切れの札 ${S.plaques.length}枚` : `レオは${S.day}日待っています`}` });
}
const DO = {
  tab(k) { ui.tab = k; ui.seen[k] = 1; ui.msg = ''; ui.bad = false; ui.swap = ''; ui.wipe = false; },
  craft(id) { const p = R.craft(S, id); if (!p.n) return; ui.made[id] = 1; vibrate(8); said(S.day === 1 ? '' : `${GOODS[id].n}を${p.n}個作りました。${p.placed === true ? '' : p.placed ? `売り切れの${GOODS[p.placed].n}と入れ替えました。` : '棚がいっぱいなので、奥にしまいました。'}`); },
  part() { const L = R.legend(S), n = L.parts[L.part].n, p = R.makePart(S); if (!p.n) return; vibrate([10, 30, 10]); said(S.legend.ready ? `「${L.n}」ができました。あした、${PEOPLE[L.by].n}が取りに来ます。` : `「${L.n}」の${n}ができました。残りは${L.parts.length - S.legend.part}つです。`); },
  refill() { const l = R.refill(S); for (const [id] of l) ui.made[id] = 1; vibrate(8); said(`${l.map(([id, p]) => `${GOODS[id].n}${p.n}個`).slice(0, 3).join('、')}${l.length > 3 ? 'など' : ''}を作りました。`); },
  more() { ui.more = !ui.more; },
  buy(m, n) { const k = R.buy(S, m, +n); if (k) said(`${MATS[m].n}を${tsu(k)}買いました。`); },
  place(id) {
    const old = R.place(S, id);
    if (old) { ui.swap = ''; said(`${GOODS[id].n}を並べました。${old === true ? '' : `売り切れの${GOODS[old].n}は、棚から外しました。`}`); return; }
    // The goods to choose from are at the top of the list.
    ui.swap = id; said(`${GOODS[id].n}と入れ替える品を選びます。`); render(); $('.b-list', body).scrollTop = 0; ui.moved = performance.now(); return false;
  },
  swap(id) { R.place(S, ui.swap, S.shelf.indexOf(id)); said(`${GOODS[ui.swap].n}を並べました。`); ui.swap = ''; },
  unplace(id) { R.unplace(S, id); said(`${GOODS[id].n}をしまいました。`); },
  label(id) { const n = (S.label[id] || 0) + 1; S.label[id] = n > 1 ? -1 : n; said(`${GOODS[id].n}を${LABELS[S.label[id]]}の${G(R.priceOf(S, id))}にしました。`); },
  land(l) { R.mapOf(S, l); ui.plan = { land: l, kit: [], path: [] }; Object.assign(TR, { land: l, step: 0, walk: 1, spots: [], foe: '', dusk: 0, hurt: 0 }); },
  kit(id) { const k = ui.plan.kit, i = k.indexOf(id); if (i >= 0) k.splice(i, 1); else { if (k.length >= R.kitMax(ui.plan.land)) k.shift(); k.push(id); } },
  back() { ui.plan = null; ui.msg = ''; },
  depart() { depart(); return false; },
  hurry() { hurry(); return false; },
  down() { R.nextFloor(S); ui.plan = { land: 'maze', kit: [], path: [] }; Object.assign(TR, { step: 0, walk: 1, spots: [], foe: '', dusk: 0 }); },
  home() { const { land, kit } = S.trip, used = kit.filter((k) => k.left < R.uses(k.id, land)).map((k) => GOODS[k.id].n), got = R.goHome(S); ui.plan = null; ui.tab = 'make'; ui.seen.home = 1; said(`${Object.keys(got).length ? `${LANDS[land].n}から ${mats(got)}` : `${LANDS[land].n}から手ぶらで帰りました。`}${used.length ? `<span>${used.join('と')}は、もう使えません。</span>` : ''}`); },
  folk(p) { ui.folk = ui.folk === +p ? -1 : +p; },
  work(id) { if (R.upgrade(S, id)) { vibrate(10); said(WORKS[id].done); ui.moved = performance.now(); } },
  share() { shareSheet(`${S.day}日目の店`, `★${S.star}`, rank(S.star)); return false; },
  wipe() { ui.wipe = true; },
  wipeNo() { ui.wipe = false; },
  wipeYes() { fresh(); },
  open() { R.openShop(S); ui.logs = []; ui.msg = ''; ui.bad = false; ui.swap = ''; save(); render(); serve(); return false; },
  fast() { S.fast = S.fast ? 0 : 1; },
  askrest() { R.askRest(S); vibrate(8); },
  offer(k) { R.takeOffer(S, k); R.drawOffers(S); vibrate(10); },
  next() { R.nextDay(S); ui.tab = 'make'; ui.msg = ''; ui.bad = false; ui.more = false; ui.made = {}; ui.seen = {}; },
};
stage.addEventListener('click', (e) => {
  const p = e.target.closest('[data-pick]');
  if (p) { if (ui.pick && performance.now() - ui.since > 400) { const r = ui.pick; ui.pick = null; ui.acts = ''; $('#acts').innerHTML = ''; r(p.dataset.pick); } return; }
  const b = e.target.closest('[data-do]');
  if (b) {
    // The screen has just changed or moved under the finger: a quick second tap was meant for what was there before.
    const now = performance.now(), foot = b.matches('.b-foot [data-do], .b-pick');
    if (now - (foot ? ui.held : ui.moved) < 400) { if (foot) ui.held = now; return; }
    const [k, ...a] = b.dataset.do.split(':'), y = b.getBoundingClientRect().top;
    if (DO[k](...a) !== false) {
      save(); render();
      const to = $(`[data-do="${b.dataset.do}"]`, body);
      if (!foot && (!to || Math.abs(to.getBoundingClientRect().top - y) > 8)) ui.moved = performance.now();
    }
    return;
  }
  const cell = e.target.closest('.b-cell');
  if (cell) { if (!e.detail) trace(...cell.dataset.cell.split(',').map(Number), true); return; }   // from the keyboard
  if (S.step === 'open' && e.target.closest('.b-view, .b-say, .b-logs')) hurry();
  if (ui.walk && e.target.closest('.b-view, .b-list')) hurry();
});
let wide = 0;
addEventListener('resize', () => { const k = stage.clientWidth * 1e4 + stage.clientHeight; if (k !== wide) { wide = k; if (S) render(); } });

function fresh() {
  run++; S = R.newGame((Math.random() * 2 ** 31) | 0);
  Object.assign(ui, { tab: 'make', msg: '', bad: false, more: false, swap: '', folk: -1, wipe: false, plan: null, walk: null, say: null, acts: '', pick: null, logs: [], made: {}, seen: {}, order: null, lit: '', keys: '' });
  crowd.length = 0; save();
}
initShell({ onModeChange() {
  S = load();
  if (!S) fresh();
  if (S.trip) { ui.plan = { land: S.trip.land, kit: [], path: [] }; Object.assign(TR, { land: S.trip.land, dusk: S.trip.at === 'top' ? 0.8 : 0 }); }
  render();
  if (S.step === 'open') serve();
} });
requestAnimationFrame(frame);
registerSW();
window.__game = { get s() { return S; }, set s(v) { S = v; }, R, ui, crowd, render, save, serve, DO, hurry, fresh };
