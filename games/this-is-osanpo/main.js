// Fingers, keys and pads in; pictures, bubbles, hints, the report card and the save out.
import { initShell, showResult, closeResult, recordPlay, shareHeader, vibrate, registerSW } from '../../assets/js/core.js';
import { loop } from '../../assets/js/baka3d.js';
import '../../assets/js/ads.js';
import { newRun, go, step, retry, tally, clockText, BREEDS, TUNE } from './rules.js';
import { STAGES } from './course.js';
import { LOOKS } from './people.js';
import { View } from './view.js';
import * as sound from './sound.js';

const ID = 'this-is-osanpo', NAME = 'ThisIsOSANPO', KEY = `gamuni:${ID}:save`;
const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const ROADS = Object.keys(STAGES), DOGS = Object.keys(BREEDS);

// ---------- what is kept between visits ----------
const S = { points: {}, stars: {}, metres: {}, hints: {}, sound: true, road: 'morning', dog: 'golden' };
try { const old = JSON.parse(localStorage.getItem(KEY)) ?? {}; for (const k in S) if (old[k] !== null && typeof old[k] === typeof S[k]) S[k] = old[k]; } catch { /* first visit, or storage is off */ }
if (!STAGES[S.road]) S.road = 'morning';
if (!BREEDS[S.dog]) S.dog = 'golden';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: play on without saving */ } };

// ---------- state ----------
const view = new View($('view'));
let run, state = 'title', wait = 0, slow = 1, slowFor = 0, freeze = 0, hintFor = 0, beep = 0, tremble = 0, dirty = 0, lastTie = 0, youFor = 0, overAt = 0;
const input = { x: 0, y: 0, umbrella: false, net: false, treat: false }, keys = new Set(), joined = [];
const seed = () => window.__game?.seed ?? 1 + Math.floor(Math.random() * 1e9);
const people = () => (joined.length > 1 ? ['you', ...joined.slice(1).map(() => 'pad')] : ['you', 'ai']);

function prepare() { // the dog waits at the start
  run = newRun(S.road, { seed: seed(), people: people(), breed: S.road === 'endless' ? S.dog : undefined });
  view.load(run); bubbles.forEach((b) => b.hide());
}
function toTitle() {
  state = 'title'; prepare(); view.front = 1; closeResult(); sound.resetMusic();
  $('overlay').hidden = false; $('hud').hidden = $('tools').hidden = $('quit-btn').hidden = true; hideHint(); callout(''); set('grip', false, () => $('grip').classList.remove('is-show'));
  drawRoads();
}
function start() {
  if (state !== 'title' && state !== 'over') return;
  sound.unlock(); closeResult();
  if (state === 'over' || run.t > 0 && run.phase !== 'ready') prepare();
  state = 'play'; bestBefore = S.metres[run.breed] ?? 0; wait = view.front > .5 ? 1.25 : .7; $('overlay').hidden = true; $('hud').hidden = $('tools').hidden = $('quit-btn').hidden = false;
  $('map').querySelectorAll('u').forEach((e) => e.remove());
  const st = STAGES[run.stageId]; $('map').style.display = st.length < Infinity ? '' : 'none';
  st.checkpoints?.forEach((d) => { const u = document.createElement('u'); u.style.left = `${d / st.length * 100}%`; $('map').append(u); });
  release(); snap = shutter = null; youFor = 6; callout('いってきます！', 1.6); sound.play('start');
}

// ---------- choosing a road ----------
function drawRoads() {
  const st = STAGES[S.road], breed = S.road === 'endless' ? S.dog : st.breed;
  $('dog-name').textContent = S.road === 'endless' ? BREEDS[breed].name : `${st.name}・${BREEDS[breed].name}`; $('blurb').textContent = st.blurb; panel = 0;
  $('dog-prev').hidden = $('dog-next').hidden = S.road !== 'endless';
  $('roads').replaceChildren(...ROADS.map((id) => {
    const r = STAGES[id], b = document.createElement('button'), best = Math.max(0, ...Object.values(S.metres)), stars = clamp(S.stars[id] | 0, 0, 3);
    b.className = 'os-road'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', id === S.road);
    b.append(r.short); const s = document.createElement('span');
    s.textContent = id === 'endless' ? (best ? `ベスト ${best}m` : 'どこまでも') : stars ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${S.points[id] ?? 0}点` : 'まだ';
    b.append(s); b.onclick = () => { S.road = id; save(); prepare(); view.front = 1; drawRoads(); sound.unlock(); sound.play('bark', BREEDS[run.breed].voice, 1); };
    return b;
  }));
}
const turnDog = (k) => { S.dog = DOGS[(DOGS.indexOf(S.dog) + k + DOGS.length) % DOGS.length]; save(); prepare(); view.front = 1; drawRoads(); sound.unlock(); sound.play('bark', BREEDS[run.breed].voice, 1); };
$('dog-prev').onclick = () => turnDog(-1); $('dog-next').onclick = () => turnDog(1);
$('start-btn').onclick = start;
$('roads-btn').onclick = toTitle;
// Stopping on purpose is the good way to end the endless road, so it gets its result too.
$('quit-btn').onclick = () => { document.querySelector('dialog.help').close(); if (run.stageId === 'endless' && run.phase !== 'ready' && run.dog.d > 10) { run.phase = 'fail'; finish(); } else toTitle(); };
$('next-btn').onclick = () => { S.road = ROADS[(ROADS.indexOf(S.road) + 1) % ROADS.length]; save(); state = 'over'; start(); };

// ---------- words on the screen ----------
class Bubble {
  constructor() { this.el = document.createElement('div'); this.el.className = 'os-bubble'; $('stage').insertBefore(this.el, $('hud')); this.t = 0; }
  say(text, sec = 1.1, kind = '') { this.el.textContent = text; this.el.className = `os-bubble is-show ${kind}`; this.t = sec; this.w = 0; }
  hide() { this.t = 0; this.el.classList.remove('is-show'); }
  place(p, dt) {
    if (this.t <= 0) return;
    if ((this.t -= dt) <= 0) { this.hide(); return; }
    this.w ||= this.el.offsetWidth; this.h ||= this.el.offsetHeight;
    const W = $('stage').clientWidth, x = clamp(p.x - this.w / 2, 6, W - this.w - 6), y = clamp(p.y - this.el.offsetHeight - 6, 76, $('stage').clientHeight - 150);
    this.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}
const dogBubble = new Bubble(), folk = [0, 1, 2, 3].map(() => new Bubble()), bubbles = [dogBubble, ...folk];
let calloutT = 0;
function callout(text, sec = 1.2, small = '') { const c = $('callout'); c.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; c.append(s); } c.classList.toggle('is-show', !!text); calloutT = text ? sec : 0; }

/** Shown once, at the moment it is needed; time slows down so that it can be read. */
const HINTS = {
  move: { text: '画面をドラッグで動く。<b>左右に引く</b>と、犬もそっちへ寄る', go: 'side', sec: 4.2, slow: 0 },
  call: { text: '「ソレッ！」に合わせて<b>下にドラッグ</b>。ふたり同時なら犬が止まる', go: 'down', sec: 3.4, slow: 2 },
  brace: { text: '犬が走りだした。<b>下にドラッグ</b>でふんばる', go: 'down', sec: 3, slow: 1.2 },
  drop: { text: 'おしりがふるえたら落とし物。よけるか、<b>網を長押し</b>ですくう', focus: ['t-net'], sec: 3.4, slow: 1.4 },
  lob: { text: '落とし物は、光る輪に落ちてくる。輪の上で<b>傘か網を長押し</b>', focus: ['t-net', 't-umbrella'], sec: 3.4, slow: 1.6 },
  balk: { text: '犬が足を止めた。<b>おやつ</b>を投げると、すぐに渡る', focus: ['t-treat'], sec: 4, slow: 0 },
  hole: { text: '♪ よそ見して穴へ向かっている。<b>横に引いて</b>そらす', sec: 2.8, slow: 1.8, now: true },
  off: { text: '手がはなれた。白い輪まで走って、<b>リードをつかみなおす</b>', sec: 2.8, slow: .6 },
  full: { text: '網がいっぱい。緑の<b>ダストボックス</b>の横を通ると空になる', sec: 3, slow: 0 },
  burst: { text: '大暴走中は、まとめて飛んでくる。<b>傘を長押し</b>', focus: ['t-umbrella'], sec: 3, slow: 1.2 },
};
let tipId = '';
function hint(id, dir) {
  if (S.hints[id] || state !== 'play' || run.phase !== 'go' || (hintFor > .25 && !HINTS[id].now)) return false; // one at a time: the others wait for their next moment
  hideHint(); S.hints[id] = 1; tipId = id; save();
  const h = HINTS[id]; $('tip').innerHTML = h.text; $('tip').classList.add('is-show'); hintFor = h.sec; if (h.slow) { slowFor = h.slow; }
  const way = dir ?? h.go; if (way) { $('hand').dataset.go = way; $('hand').classList.add('is-show'); }
  h.focus?.forEach((f) => $(f).classList.add('is-call'));
  return true;
}
function hideHint() {
  if (tipId && hintFor > .25) { S.hints[tipId] = 0; save(); } // cut short: it will be shown again
  tipId = ''; hintFor = 0; $('tip').classList.remove('is-show'); $('hand').classList.remove('is-show'); document.querySelectorAll('.os-tool.is-call').forEach((e) => e.classList.remove('is-call'));
}
/** What is going on right now and may be new. The names of the shots are the names of their hints. */
function teach(g, o) { if (!o.on) hint('off'); else if (g.mode === 'balk') hint('balk'); else if (g.plan && g.heat < .6) hint(g.plan.kind); }

// ---------- fingers ----------
const stage = $('stage'), stick = $('stick');
let thumb = null;
const REACH = 46;
function moveThumb(e) {
  let dx = e.clientX - thumb.x, dy = e.clientY - thumb.y; const l = Math.hypot(dx, dy);
  if (l > REACH + 14) { thumb.x += dx * (1 - (REACH + 14) / l); thumb.y += dy * (1 - (REACH + 14) / l); dx = e.clientX - thumb.x; dy = e.clientY - thumb.y; } // the base follows a long drag
  const k = Math.min(1, REACH / Math.max(1, Math.hypot(dx, dy))), r = stage.getBoundingClientRect();
  stick.style.left = `${thumb.x - r.left}px`; stick.style.top = `${thumb.y - r.top}px`; stick.firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  const dead = (v) => { const a = Math.abs(v) / REACH; return a < .16 ? 0 : Math.sign(v) * Math.min(1, (a - .16) / .7); };
  thumb.sx = dead(dx); thumb.sy = -dead(dy);
}
const press = (e) => {
  if (state !== 'play' || thumb || (run.phase !== 'go' && run.phase !== 'ready')) return;
  e.preventDefault(); thumb = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: 0, sy: 0 };
  try { $('view').setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  stick.style.display = 'block'; moveThumb(e);
};
$('view').addEventListener('pointerdown', press);
// A finger that stayed on the glass through a restart, or that waited for the other one to leave, steers again.
$('view').addEventListener('pointermove', (e) => { if (!thumb && e.buttons) press(e); else if (thumb && e.pointerId === thumb.id) moveThumb(e); });
// Seen enough of the picture at the park. On click, not on touch: the result must not open under a finger.
$('view').addEventListener('click', () => { if (state === 'play' && run.phase === 'clear' && wait < 2.4) wait = 0; });
const lift = (e) => { if (thumb && (!e || e.pointerId === thumb.id)) { thumb = null; stick.style.display = 'none'; } };
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('view').addEventListener(type, lift);
const held = { umbrella: false, net: false };
function release() { lift(); held.umbrella = held.net = false; keys.clear(); input.treat = false; for (const id of ['t-umbrella', 't-net', 't-treat']) $(id).classList.remove('is-down'); }
for (const [id, name] of [['t-umbrella', 'umbrella'], ['t-net', 'net']]) {
  const b = $(id);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } held[name] = true; b.classList.add('is-down'); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, () => { held[name] = false; b.classList.remove('is-down'); });
}
$('t-treat').addEventListener('pointerdown', (e) => { e.preventDefault(); input.treat = true; $('t-treat').classList.add('is-down'); });
$('t-treat').addEventListener('click', (e) => { if (!e.detail) input.treat = true; }); // Enter, or a screen reader
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) $('t-treat').addEventListener(type, () => $('t-treat').classList.remove('is-down'));

// ---------- keys and pads ----------
const talking = () => document.querySelector('dialog[open]') || document.querySelector('.sheet.is-open');
const KEYS = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', ShiftLeft: 'down', Space: 'umbrella', Digit1: 'umbrella', KeyF: 'net', KeyJ: 'net', Digit2: 'net' };
addEventListener('keydown', (e) => {
  if (state !== 'play' || talking()) return;
  if (KEYS[e.code]) { keys.add(KEYS[e.code]); e.preventDefault(); } else if ((e.code === 'KeyE' || e.code === 'KeyK') && !e.repeat) input.treat = true;
});
addEventListener('keyup', (e) => { if (KEYS[e.code]) keys.delete(KEYS[e.code]); });
addEventListener('blur', release);
const padBefore = {};
function readPads() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  if (state === 'title') {
    let changed = false;
    for (const p of pads) { const down = p.buttons[0]?.pressed; if (down && !padBefore[p.index]) { if (!joined.includes(p.index) && joined.length < 4) { joined.push(p.index); changed = true; } else if (joined[0] === p.index) start(); } padBefore[p.index] = down; }
    for (const i of [...joined]) if (!pads.some((p) => p.index === i)) { joined.splice(joined.indexOf(i), 1); changed = true; }
    $('pads').hidden = !pads.length; $('pads').textContent = joined.length > 1 ? `${joined.length}人で行く（1人目の A ではじめる）` : joined.length ? 'もう一度 A ではじめる（ほかのパッドも A で参加）' : 'パッドの A ボタンで参加（4人まで）';
    if (changed && state === 'title') { prepare(); sound.unlock(); sound.play('grab'); }
  }
  if (state === 'over') for (const p of pads) { // the result: A walks again, B goes back to the roads
    const b = p.buttons[0]?.pressed ? 1 : p.buttons[1]?.pressed ? 2 : 0, fresh = b && !padBefore[p.index] && joined.includes(p.index);
    padBefore[p.index] = !!b;
    if (fresh && performance.now() - overAt > 700 && !document.querySelector('dialog[open]')) { if (b === 1) start(); else toTitle(); break; }
  }
  return joined.map((i) => pads.find((p) => p.index === i) ?? null);
}
function readPad(p) {
  if (!p) return { x: 0, y: 0 };
  const dead = (v) => (Math.abs(v) < .2 ? 0 : v), on = (...b) => b.some((i) => p.buttons[i]?.pressed), a = on(0), treat = a && !padBefore[`t${p.index}`];
  padBefore[`t${p.index}`] = a;
  return { x: dead(p.axes[0]), y: -dead(p.axes[1]), umbrella: on(4, 6), net: on(5, 7), treat };
}
function readAll() {
  const pads = readPads(), p0 = readPad(pads[0]), k = (n) => (keys.has(n) ? 1 : 0);
  const kx = k('right') - k('left'), ky = k('up') - k('down');
  const me = { x: thumb?.sx || kx || p0.x || 0, y: thumb?.sy || ky || p0.y || 0, umbrella: held.umbrella || !!k('umbrella') || !!p0.umbrella, net: held.net || !!k('net') || !!p0.net, treat: input.treat || !!p0.treat };
  input.treat = false;
  return [me, ...pads.slice(1).map(readPad)];
}

// ---------- the walk ----------
let inputs = [{ x: 0, y: 0 }];
const sideways = matchMedia('(orientation: landscape) and (max-height: 480px) and (pointer: coarse)'); // base.css covers the page then
const resting = () => talking() || sideways.matches;
function tick(dt) {
  if (resting() && state !== 'over') return;
  if (state === 'play' && run.phase === 'ready' && (wait -= dt) <= 0) { go(run); if (run.checkpoint < 0) hint('move'); }
  if (freeze > 0) { freeze -= dt; return; }
  slowFor = Math.max(0, slowFor - dt); slow = lerp(slow, slowFor > 0 ? .28 : 1, 1 - Math.exp(-14 * dt));
  if (run.phase === 'fail' || run.phase === 'clear') { slow = 1; if ((wait -= dt) <= 0 && state === 'play') { if (run.phase === 'clear' || run.stageId === 'endless') finish(); else again(); } }
  step(run, dt * slow, state === 'play' ? inputs : []);
  for (const i of inputs) i.treat = false;
  for (const e of run.events) react(e);
  run.events.length = 0;
}
function again() {
  run = retry(run); view.load(run); wait = .9; slowFor = 0; youFor = 3; hideHint(); callout('もういちど', 1); bubbles.forEach((b) => b.hide());
}
const me = () => run.owners[0], mate = () => run.owners.find((o) => o.kind === 'ai');
/** With two or more people at the pads there is no 'you' and no 'friend'. */
const nameOf = (i) => (mate() ? LOOKS[i].name : `${i + 1}人目`);
const mateSays = (text, sec, kind) => { const m = mate(); if (m && !m.hole) folk[m.i].say(text, sec, kind); };
const WHY = { hole: ['犬が穴に落ちた', '♪ が出たら、横に引いてそらす'], left: ['犬を置いていった', '止まった犬には、おやつ'], time: ['時間切れ', '公園はもう閉まりました'], away: ['犬に逃げられた', '白い輪まで走れば、つかみなおせる'] };

function react(e) {
  view.react(e, run);
  const mine = e.o === 0, voice = BREEDS[run.breed].voice, play = sound.play;
  switch (e.type) {
    case 'go': play('bark', voice, 2); dogBubble.say('ワン！', .8); sound.resetMusic(); break;
    case 'mode':
      if (e.mode === 'sprint') { play('bark', voice, 1); if (!run.dog.blind) dogBubble.say('！', .6); if (S.hints.move && !run.call.t && run.dog.gauge < .55) hint('brace'); } // not when a shot is due: that hint matters more
      if (e.mode === 'zoomies') { play('zoomies'); callout('大暴走！', 1.3); vibrate([40, 30, 40]); aim(4, 0, '大暴走、はじまる', .9); }
      if (e.mode === 'balk') { play('whine'); dogBubble.say('…イヤ', 2.4); }
      if (e.mode === 'dizzy') dogBubble.say('？？', 1);
      break;
    case 'cross': play('bark', voice, 1); dogBubble.say(e.why === 'treat' ? 'ワン！' : 'フンッ', .9); break;
    case 'warn': if (!run.dog.blind) dogBubble.say('ブルッ', .8); if (e.kind !== 'drop' && Math.random() < .5) mateSays('くるよ！', .9, 'is-alarm'); break;
    case 'drop': play('drop'); break;
    case 'launch': play('launch'); break;
    case 'burst': play('burst'); vibrate(30); aim(7, 0, '大暴走、最高潮', .45); break;
    case 'lump': play('splat'); break;
    case 'splat': play('splat'); break;
    case 'step': play('slip'); folk[e.o].say('ふんだ…', 1); if (mine) vibrate(30); break;
    case 'hit': play('hit'); freeze = mine ? .07 : 0; aim(mine ? 6 : 5, e.o, `${nameOf(e.o)}、浴びる`); if (mine) { vibrate([60, 30, 60]); folk[0].say('うわっ', .9); smear(); } else folk[e.o].say('ひゃっ', .9); break;
    case 'guard': play('guard'); if (mine) vibrate(18); break;
    case 'umbrellaBreak': play('umbrellaBreak'); folk[e.o].say('傘が…！', 1); break;
    case 'umbrellaBack': if (mine) play('grab'); break;
    case 'catch': play('catch', e.combo); if (mine) { vibrate(15); if (e.combo > 1) callout(`ナイスキャッチ ×${e.combo}`, .9); if (me().net >= TUNE.netCap) hint('full'); } break;
    case 'scoop': case 'wipe': play('scoop'); if (mine && me().net >= TUNE.netCap) hint('full'); break;
    case 'full': if (mine) { hint('full'); folk[0].say('いっぱい！', .9); } break;
    case 'dump': play('dust', e.n); if (mine) folk[0].say(`${e.n}個すてた`, 1); break;
    case 'bonk': play('bonk'); if (e.o < 0) dogBubble.say('ゴン', .7); else { if (mine) { vibrate(50); freeze = .05; } folk[e.o].say(mine ? 'いたっ' : 'ぶへっ', .8); } break;
    case 'clatter': play('clatter'); break;
    case 'splash': if (Math.random() < .5) play('splash'); break;
    case 'snag': if (mine) folk[0].say('からまった！', 1); play('grab'); break;
    case 'letGo': play('letGo'); folk[e.o].say('手が…！', 1); if (mine) vibrate(40); break;
    case 'snap': play('snap'); folk[e.o].say('切れた！', 1); if (mine) vibrate(60); break;
    case 'grab': play('grab'); if (mine) folk[0].say('つかんだ', .8); break;
    case 'runaway': callout('全員、手をはなした！', 1.6, 'リードの端を追いかけろ'); break;
    case 'ownerFell': play('fall'); aim(5, e.o, `${nameOf(e.o)}、穴に落ちる`, .5); folk[e.o].say('たすけて〜', 1.3); if (mine) vibrate(60); break;
    case 'popOut': play('popOut'); break;
    case 'call': play('callReady'); folk[e.o].say('せーの…', .85); hint('call'); break;
    case 'callGo': play('callGo'); folk[e.o].say('ソレッ！', .75, 'is-big'); break;
    case 'help': folk[e.o].say('ぐぬぬ…', .9); break;
    case 'rally': play('rally'); callout('ピタッ！', .9); vibrate([20, 20, 40]); break;
    case 'toss': play('toss'); break;
    case 'noTreat': if (mine) folk[0].say('もうない…', .8); break;
    case 'bite': play('bite'); dogBubble.say('モグモグ', .9); break;
    case 'pickup': play('pickup'); if (mine) folk[0].say('おやつ！', .8); break;
    case 'shoved': folk[e.o].say('まって〜', .9); break;
    case 'park': mateSays('公園だ！', 1.2); break;
    case 'checkpoint': play('checkpoint'); callout('チェックポイント', 1.1); break;
    case 'dogFell': play('fall'); break;
    case 'fail': { hideHint(); play('fail'); vibrate([80, 60, 120]); const endless = run.stageId === 'endless'; wait = endless ? 2.3 : 2.7; const [t, s] = WHY[e.why]; callout(t, 9, endless ? '' : s); lift(); break; }
    case 'goal': hideHint(); play('goal'); run.owners.forEach((o) => { o.dirt = Math.min(o.dirt, .5); }); $('tools').hidden = $('hud').hidden = true; callout('公園に、とうちゃく！', 2.6); vibrate([40, 40, 40, 40, 90]); wait = 3.9; lift(); aim(1, 0, '公園にて', 2.8); break;
  }
}

// ---------- the picture of the day: the worst moment, taken from the front ----------
const flying = [];
let snap = null, shutter = null; // snap: the picture kept so far; shutter: one about to be taken
function aim(worth, o, words, wait = .12) { worth += Math.random() * .9; if (worth > (snap?.worth ?? 0) && worth > (shutter?.worth ?? 0)) shutter = { worth, o, words, wait }; }
function click(dt) {
  run.owners.forEach((o) => { const flat = o.drag > .85; if (flat && !flying[o.i]) aim(3, o.i, `引きずられる、${nameOf(o.i)}`, .2); flying[o.i] = flat; });
  if (!shutter || (shutter.wait -= dt) > 0) return;
  try { snap = { ...shutter, pic: view.photo(run, shutter.o), at: `${STAGES[run.stageId].short} ${run.stageId === 'endless' ? `${Math.floor(run.dog.d)}m` : clockText(run.clock)}` }; } catch { /* no picture is better than no walk */ }
  shutter = null;
}
/** The print for sending: white edges, the picture, a line in pen. */
function print() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = getComputedStyle($('start-btn')).fontFamily; c.width = 600; c.height = 580;
  g.fillStyle = '#f7f3e8'; g.fillRect(0, 0, 600, 580); g.drawImage(snap.pic, 30, 30); g.textBaseline = 'middle';
  g.fillStyle = '#2b2438'; g.font = `36px ${font}`; g.fillText(snap.words, 30, 500, 540); g.fillStyle = '#6d6580'; g.font = `22px ${font}`; g.fillText(`${snap.at} ・ ${NAME}`, 30, 545, 540);
  return c;
}
function showPhoto() {
  $('head').classList.toggle('has-photo', !!snap); $('photo').hidden = !snap;
  if (snap) { $('photo').querySelector('img').src = snap.pic.toDataURL('image/jpeg', .85); $('photo').querySelector('span').textContent = snap.words; }
}
const canSend = () => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'osanpo.jpg', { type: 'image/jpeg' })] }); } catch { return false; } };
$('photo').onclick = () => { $('album-send').textContent = canSend() ? '写真を送る' : '写真を保存'; $('album').querySelector('img').src = print().toDataURL('image/jpeg', .9); $('album').showModal(); };
$('album-close').onclick = () => $('album').close();
$('album-send').onclick = () => print().toBlob(async (blob) => {
  const file = new File([blob], 'osanpo.jpg', { type: 'image/jpeg' });
  if (canSend()) { try { await navigator.share({ files: [file], text: `${shareHeader(NAME)} ${snap.words}\n${location.origin}${location.pathname}` }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}, 'image/jpeg', .9);

/** The endless road has no goal: the distance counts whenever the walk stops. */
let bestBefore = 0;
function keepDistance() {
  const m = Math.floor(run.dog.d);
  if (run.stageId === 'endless' && m > (S.metres[run.breed] ?? 0)) { S.metres[run.breed] = m; save(); }
}
function finish() {
  state = 'over'; overAt = Infinity; callout(''); release(); hideHint(); showPhoto(); set('grip', false, () => $('grip').classList.remove('is-show')); $('tools').hidden = true; $('hud').hidden = true; $('quit-btn').hidden = true;
  const st = STAGES[run.stageId], endless = run.stageId === 'endless';
  $('report').hidden = endless; $('award').textContent = ''; $('next-btn').textContent = endless ? '朝さんぽへ' : ROADS.indexOf(run.stageId) === 2 ? '∞ランへ' : 'つぎの道へ';
  if (endless) {
    const m = Math.floor(run.dog.d), before = bestBefore, best = Math.max(before, m), dog = BREEDS[run.breed].name;
    keepDistance(); recordPlay(ID, { mode: 'free', score: Math.floor(m / 10), detail: { metres: m, dog: run.breed } });
    showResult({ title: run.fail ? WHY[run.fail][0] : 'きょうは、ここまで', score: `${m}m`, sub: `${dog}と ${clockText(run.clock)}${m > before ? ' ・ 自己ベスト！' : ` ・ ベスト ${best}m`}`, shareText: `${shareHeader(NAME)}\n🐕 ∞ラン ${m}m（${dog}）\n大暴走 ${run.stats.fits}回 ／ 受け止めた ${run.stats.caught + run.stats.blocked}`, onRetry: start });
    return;
  }
  const c = tally(run), before = S.points[run.stageId] ?? 0;
  S.points[run.stageId] = Math.max(before, c.points); S.stars[run.stageId] = Math.max(S.stars[run.stageId] ?? 0, c.stars); save();
  recordPlay(ID, { mode: 'free', score: c.points, detail: { road: run.stageId, stars: c.stars } });
  $('report').replaceChildren(...c.rows.map((r) => { const li = document.createElement('li'), bar = document.createElement('span'), i = document.createElement('i'), em = document.createElement('em'); i.style.width = `${Math.round(r.rate * 100)}%`; bar.append(i); em.textContent = r.note; li.append(r.label, bar, em); return li; }));
  const who = (o) => nameOf(o.i);
  $('award').textContent = [c.mvp && `MVP ${who(c.mvp)}（${c.mvp.saves}回）`, c.soaked && `いちばん浴びた人 ${who(c.soaked)}（${c.soaked.hits}回）`].filter(Boolean).join(' ・ ');
  const stars = '★'.repeat(c.stars) + '☆'.repeat(3 - c.stars);
  for (let i = 0; i < c.stars; i++) setTimeout(() => sound.play('star', i), 260 + i * 240);
  showResult({ title: `${st.short}の通信簿`, score: `${stars}\n${c.points}点`, sub: c.points > before ? (before ? `自己ベスト（前 ${before}点）` : `${BREEDS[run.breed].name}も、おつかれさま`) : `ベスト ${before}点`, shareText: `${shareHeader(NAME)}\n🐕 ${st.name} ${stars} ${c.points}点\n${c.rows[0].note} ／ 受け止めた ${c.rows[1].note} ／ 大暴走 ${run.stats.fits}回`, onRetry: start });
}

// ---------- the dirty screen ----------
/** One splash: a round middle, fingers with round ends pointing away from it, loose drops, and long drips below the big ones. */
function blot(color, drips) {
  const r = Math.random, n = 9 + Math.floor(r() * 4), parts = [`<circle cx="50" cy="46" r="${(19 + r() * 5).toFixed(1)}"/>`], turn = r() * 6.28;
  const line = (x, y, w) => `<path d="M50 46L${x.toFixed(1)} ${y.toFixed(1)}" stroke="${color}" stroke-width="${w.toFixed(1)}" stroke-linecap="round"/>`;
  for (let i = 0; i < n; i++) {
    const a = turn + (i + (r() - .5) * .5) / n * 6.28, l = 25 + r() * 17, x = 50 + Math.cos(a) * l, y = 46 + Math.sin(a) * l * .94, w = 6 + r() * 6;
    parts.push(line(x, y, w), `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(w * .72).toFixed(1)}"/>`);
    if (r() < .5) parts.push(`<circle cx="${(50 + Math.cos(a) * (l + 11)).toFixed(1)}" cy="${(46 + Math.sin(a) * (l + 11)).toFixed(1)}" r="${(1.5 + r() * 2.2).toFixed(1)}"/>`);
  }
  for (let i = 0; i < drips; i++) { const x = 38 + i * 12 + r() * 5, y = 74 + r() * 44, w = 4.5 + r() * 3; parts.push(`<path d="M${x.toFixed(1)} 52V${y.toFixed(1)}" stroke="${color}" stroke-width="${w.toFixed(1)}" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(w * .8).toFixed(1)}"/>`); }
  return `<g fill="${color}">${parts.join('')}</g><path d="M38 41q3-9 12-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".32"/>`;
}
/** Round the edges, so that the dog and the people can still be seen. [left %, top %, size, drips] */
const SPOTS = [[-7, 12, 128, 3], [72, 17, 112, 2], [36, 15, 62, 1], [-9, 56, 116, 2], [80, 45, 92, 2], [12, 39, 48, 0]];
function smear() {
  dirty = 1;
  $('splat').replaceChildren(...SPOTS.map(([x, y, size, drips], i) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), s = size * (.88 + Math.random() * .24) * Math.max(1, stage.clientHeight / 560);
    el.setAttribute('viewBox', '0 0 100 130'); el.innerHTML = blot(i % 2 ? '#86562e' : '#6f4526', drips);
    Object.assign(el.style, { width: `${s}px`, height: `${s * 1.3}px`, left: `${x + Math.random() * 5}%`, top: `${y + Math.random() * 6}%` });
    return el;
  }));
}

// ---------- every picture ----------
const at = {}, shown = {};
let panel = 0; // how much of the picture the title window covers
addEventListener('resize', () => { panel = 0; });
const set = (key, value, fn) => { if (shown[key] !== value) { shown[key] = value; fn(value); } };
function draw(dt) {
  if (overAt === Infinity) overAt = performance.now(); // the first frame which shows the result
  if (!resting() || state === 'over') {
    const owed = inputs.map((i) => i.treat); // a fast screen draws more often than the walk steps
    inputs = window.__game.auto && state === 'play' ? [window.__game.auto(run)] : readAll();
    inputs.forEach((i, k) => { i.treat ||= owed[k]; });
  }
  const o = me(), g = run.dog, st = STAGES[run.stageId], live = state === 'play' && run.phase === 'go' && !resting();
  if (state === 'title' && !panel) panel = $('overlay').firstElementChild.offsetHeight / stage.clientHeight;
  view.frame(run, Math.min(dt, .04) * (live ? slow : 1), { front: state === 'title' ? 1 : 0, covered: panel });
  if (state === 'play' && run.phase !== 'ready') click(dt);
  dogBubble.place(view.project(view.dogHead(), at), dt); run.owners.forEach((_, i) => folk[i].place(view.project(view.headOf(i), at), dt));
  if (calloutT > 0 && (calloutT -= dt) <= 0) callout('');
  if (hintFor > 0 && !resting() && (hintFor -= dt) <= 0) hideHint();
  aboutYou(o, dt);
  if (live) {
    teach(g, o);
    sound.tickMusic(g.mode === 'zoomies' ? 2 : g.mode === 'sprint' || g.excite > .7 ? 1 : 0);
    if (g.blind && !shown.blind) { dogBubble.say('♪', 1.2); const h = run.items.find((i) => i.id === g.blind); if (h && h.d - g.d < 8.5) { shown.blind = g.blind; mateSays('あな！', 1.1, 'is-alarm'); hint('hole', h.x > 1.4 ? 'left' : h.x < -1.4 ? 'right' : g.x > h.x ? 'right' : 'left'); } }
    if (!g.blind) shown.blind = 0;
    // what is coming, and how far behind the dog is
    if (g.heat && (tremble -= dt) <= 0) { tremble = lerp(.34, .1, g.heat); sound.play('tremble', g.heat); }
    const danger = clamp(1 - (run.cam.margin - .6) / 3.2, 0, 1);
    set('edge', Math.round(danger * 20), (v) => { $('edge').style.opacity = v / 20; });
    if (danger > .05 && (beep -= dt) <= 0) { beep = lerp(.7, .13, danger); sound.play('danger', danger); }
    if (o.brace && o.grip < .3 && Math.floor(run.t * 9) !== lastTie) { lastTie = Math.floor(run.t * 9); sound.play('gripLow'); }
  } else set('edge', 0, () => { $('edge').style.opacity = 0; });
  if (state === 'play') hud(o, g, st, dt);
  set('rush', live && (g.mode === 'zoomies' || o.drag > .6), (v) => $('rush').classList.toggle('is-on', v));
  if (dirty > 0) { dirty = o.dirt > 0 ? Math.min(1, o.dirt / 2.4) : 0; $('splat').style.opacity = dirty; $('splat').style.transform = `translateY(${(1 - Math.min(1, o.dirt / 3.5)) * 46}px)`; }
}
/** Which one is you, for the first steps; and the buttons turn thin when you walk behind them. */
function aboutYou(o, dt) {
  const p = view.project(view.headOf(0), at), W = view.canvas.clientWidth, H = view.canvas.clientHeight, tag = state === 'play' && youFor > 0 && run.phase !== 'clear' && !o.hole && folk[0].t <= 0;
  if (state === 'play' && !resting()) youFor -= dt;
  set('you', tag, (v) => $('you').classList.toggle('is-show', v)); if (tag) $('you').style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
  set('thin', state === 'play' && p.x > W - 200 && p.y > H - 236, (v) => $('tools').classList.toggle('is-thin', v));
}
function hud(o, g, st, dt) {
  if (st.length < Infinity) set('gone', Math.round(clamp(g.d / st.length, 0, 1) * 400) / 4, (v) => { $('gone').style.width = `${v}%`; $('marker').style.left = `${v}%`; });
  const left = st.limit ? Math.max(0, st.limit - run.clock) : 0;
  set('clock', st.limit ? clockText(Math.ceil(left)) : `${Math.max(0, Math.floor(g.d))}m`, (v) => { $('clock').firstElementChild.textContent = v; $('clock').classList.toggle('is-hot', !!st.limit && left < 15); });
  set('excite', Math.round((g.mode === 'zoomies' ? 1 : g.excite) * 40), (v) => { $('excite').querySelector('i').style.width = `${v * 2.5}%`; $('excite').classList.toggle('is-hot', v >= 34); });
  set('poop', Math.round(clamp(g.gauge, 0, 1) * 40), (v) => { $('poop').querySelector('i').style.width = `${v * 2.5}%`; $('poop').classList.toggle('is-hot', v >= TUNE.warn * 40); });
  set('treats', o.treats, (v) => { $('treats').textContent = v; $('t-treat').classList.toggle('is-off', !v); });
  set('net', o.net, (v) => { $('net-load').textContent = v >= TUNE.netCap ? '満杯' : `${v}/${TUNE.netCap}`; });
  set('umbrella', Math.round((o.broken ? 1 - o.broken / TUNE.mendUmbrella : o.umbrella) * 30), (v) => { $('umbrella-left').style.transform = `scaleX(${v / 30})`; });
  set('broken', !!o.broken, (v) => { $('t-umbrella').classList.toggle('is-off', v); $('umbrella-left').style.background = v ? '#ff5a4a' : ''; });
  const need = o.grip < .985 || o.brace > 0 || o.tired, grip = $('grip');
  set('grip', need && !o.hole, (v) => grip.classList.toggle('is-show', v));
  if (need) { const p = view.project(view.headOf(0), at); grip.style.transform = `translate(${(p.x + 20).toFixed(1)}px, ${(p.y + 8).toFixed(1)}px)`; grip.style.setProperty('--v', o.grip.toFixed(3)); grip.style.setProperty('--grip', o.tired ? '#ff5a4a' : o.grip < .35 ? '#ffb13d' : '#8bff7a'); }
  set('brace', o.brace > 0, (v) => stick.classList.toggle('is-brace', v));
}

// ---------- sound switch, start ----------
function drawSound() { $('sound').setAttribute('aria-pressed', S.sound); $('sound').setAttribute('aria-label', S.sound ? '音を消す' : '音を出す'); $('sound').textContent = S.sound ? '♪' : '×'; }
$('sound').onclick = () => { S.sound = !S.sound; save(); sound.setSound(S.sound); if (S.sound) { sound.unlock(); sound.play('grab'); } drawSound(); };
sound.setSound(S.sound); drawSound();
document.addEventListener('visibilitychange', () => { sound.suspend(document.hidden); if (document.hidden) { release(); if (state === 'play') keepDistance(); } });

// The result opens while fingers are still busy: what was tapped before it could be read does not count.
const early = () => performance.now() - overAt < 600;
document.querySelector('.sheet').addEventListener('click', (e) => { if (early()) { e.preventDefault(); e.stopPropagation(); } }, true);
document.querySelector('.sheet-backdrop').addEventListener('click', (e) => { e.stopImmediatePropagation(); if (state === 'over' && !early()) toTitle(); }); // beside the result: back to the roads
initShell({ onModeChange: toTitle });
loop(tick, draw); $('load').remove();
registerSW();

window.__game = {
  get state() { return state; }, get run() { return run; }, view, start, toTitle,
  seed: null, auto: null, S,
  /** For the tools: plays on without drawing. think(run) returns the input of the first person. */
  sim(sec, think) { for (let i = 0; i < sec * 120; i++) { if (think) inputs = [think(run)]; tick(1 / 120); } },
  pick(road) { S.road = road; toTitle(); },
};
