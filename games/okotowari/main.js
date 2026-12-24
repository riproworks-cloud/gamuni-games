import { initShell, showResult, recordPlay, vibrate, registerSW } from '../../assets/js/core.js';
import '../../assets/js/ads.js';
import * as R from './rules.js';
import { LETTERS, NI, TOOLS, CARE, PAPERS, LOCKS, FOES } from './data.js';
import { asker } from './art.js';

const ID = 'okotowari', NAME = '折り入って、お断りします', KEY = `gamuni:${ID}:save`;
const $ = (id) => document.getElementById(id), cv = $('cv'), ctx = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.v === 1 && s.open ? { ...R.newGame(), ...s } : null; } catch { return null; } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: play on without a save */ } };
let S = load() ?? R.newGame();
let home = !S.run || !!S.home, rec = null, letGo = null, cur = null, panelKey = '', panelAt = -1e9, doKey = '', doAt = -1e9, refused = false, back = false, t = 0, drag = null, turnFx = null, show = null, sel = null, shake = 0, tipText = '', review = -1, mood = '';
const INK = { atk: '#c93a1e', def: '#0c7a70', sp: '#6a3fb0', bad: '#6b4a2a' };

// ---------- sound ----------
let ac;
function beep(list, type = 'square', vol = .03) {
  try {
    ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); let at = ac.currentTime;
    for (const [f, d] of list) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f * (.96 + Math.random() * .08); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + d); o.connect(g).connect(ac.destination); o.start(at); o.stop(at + d); at += d * .75; }
  } catch { /* no audio: play silently */ }
}
function rustle() {   // paper: a short burst of filtered noise
  try {
    ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume();
    const n = ac.sampleRate * .09, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2600 + Math.random() * 900; g.gain.value = .22; s.connect(f).connect(g).connect(ac.destination); s.start();
  } catch { /* no audio */ }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { ac?.suspend(); drag = null; } });

// ---------- small helpers ----------
function el(tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; if (tag === 'button') e.type = 'button'; return e; }
const tip = (s) => { tipText = s; $('tip').textContent = s; };
const meaning = (q) => (q.k === 'ni' ? NI.text : `${LETTERS[q.k].name}${q.v && q.v !== LETTERS[q.k].v ? `（いまの値${q.v}）` : ''}：${LETTERS[q.k].text}`);
const daypart = (n) => (n > R.T.cases ? `翌日 ${n - R.T.cases}件目` : `${['朝', '昼', '夜'][Math.floor((n - 1) / 4)]} ${n}/12件目`);
const trait = (r, k) => FOES[k].text.replace('{g}', R.grow(r)).replace('{c}', R.cap(r)).replace('{r}', R.less(r));
const plea = (f) => (f.k === 'maa' ? '「まあ、いいか」' : quote(f.ask));
const quote = (s) => (s[0] === '「' ? s : `「${s}」`);
const word = (k) => LETTERS[k] ?? TOOLS[k] ?? CARE[k];

// ---------- the view of a paper: now, during the hand-over, or in the review ----------
function live() { const r = S.run; return { w: r.w, h: r.h, ink: r.ink, wet: r.wet, holes: r.holes, flip: !!r.foe?.flip, folds: r.folds }; }
const viewNow = () => (show ? show.view : review >= 0 ? S.run.last[review] : live());
const shapeOf = (v, folds = v.folds) => R.listFolds(v.w, v.h, v.flip, v.holes, 4).get(folds.join());
function offset(folds) { let x = 0, y = 0; for (const c of folds) { if (c >> 1 === 0) x += (c & 1) + 1; if (c >> 1 === 2) y += (c & 1) + 1; } return { x, y }; }
let G = { c: 40, x: 0, y: 0 };
function fit(v) {
  const W = cv.clientWidth, H = cv.clientHeight, k = Math.min(devicePixelRatio || 1, 2.5), w = Math.round(W * k), h = Math.round(H * k);
  if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; }
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const c = Math.floor(Math.min((W - 52) / v.w, (H - 22) / v.h, 84)); G = { c, x: (W - c * v.w) / 2, y: (H - c * v.h) / 2, W, H };
}
function letter(q, x, y, c, o = {}) {
  const d = q.k === 'ni' ? NI : LETTERS[q.k];
  ctx.font = `${Math.round(c * (o.small ? .3 : .6))}px DotGothic16, "MS Gothic", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (o.wet) { ctx.strokeStyle = 'rgba(70,60,90,.55)'; ctx.lineWidth = 1; ctx.strokeText(d.ch, x, y); } else { ctx.fillStyle = o.color ?? INK[d.col]; ctx.fillText(d.ch, x, y); }
  if (q.v && !o.small && !o.plain) { ctx.font = `${Math.round(c * .22)}px DotGothic16, "MS Gothic", monospace`; ctx.fillStyle = o.wet ? 'rgba(70,60,90,.55)' : '#5b5068'; ctx.fillText(q.v, x + c * .36, y - c * .34); }
}
function sheet(x, y, c, n, isBack, hole) {
  // Thick piles show their edges.
  const e = Math.min(5, n - 1); for (let i = e; i > 0; i--) { ctx.fillStyle = i % 2 ? '#b8ab8e' : '#d8ccb0'; ctx.fillRect(x + i * .9, y + i * 1.1, c, c); }
  ctx.fillStyle = isBack ? '#dfe3ee' : '#f7f0de'; ctx.fillRect(x, y, c, c); ctx.strokeStyle = isBack ? '#b4bbd0' : '#d9cdb0'; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, c - 1, c - 1);
  if (hole) { ctx.fillStyle = '#100d18'; ctx.beginPath(); ctx.arc(x + c / 2, y + c / 2, c * .3, 0, 7); ctx.fill(); }
}
function cell(v, face, n, x, y, c, r) {
  const i = face >> 1, q = v.ink[face], other = v.ink[face ^ 1]; sheet(x, y, c, n, !!(face & 1), v.holes.includes(i));
  if (q) letter(q, x + c / 2, y + c / 2, c, { wet: v.wet[face] > 0 || (r && R.spilled(r, face)) });
  if (other && n === 1) letter(other, x + c * .84, y + c * .84, c, { small: true, color: 'rgba(90,80,130,.7)' });
}
function tag(s, x, y, px, col) { ctx.font = `${px}px DotGothic16, "MS Gothic", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = px * .28; ctx.strokeStyle = '#100d18'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); }
function out(q) {
  const add = (k) => q.out.reduce((v, e) => (e[k] == null ? v : (v ?? 0) + e[k]), null), a = add('dmg'), b = add('ma'), c = add('later'), list = [];
  if (a != null) list.push([`${a}`, '#ff9a7c']); if (b != null) list.push([`${b}`, '#6fe3d0']); if (c != null) list.push([`次${c}`, '#c9a6ff']);
  for (const w of new Set(q.out.map((e) => e.word).filter(Boolean))) list.push([w, '#ffd84a']); return list;
}

function draw() {
  if (!S.run) return; const v = viewNow(); fit(v); const r = S.run, { c } = G, placing = r.state === 'place' && !show && review < 0;
  ctx.clearRect(0, 0, G.W, G.H); ctx.save(); if (shake > 0 && !calm.matches) ctx.translate(Math.sin(t * 70) * shake, 0);
  // Folds shown: all, minus the one still moving.
  let folds = v.folds, moving = null, p = 0;
  if (show) { folds = v.folds; } else if (turnFx) { folds = turnFx.folds.slice(0, -1); moving = turnFx.folds.at(-1); p = turnFx.p; } else if (drag?.code != null) { moving = drag.code; p = .5 + .32 * Math.min(1, drag.ease); }
  const sh = shapeOf(v, folds), o = offset(folds), X = (x) => G.x + (x + o.x) * c, Y = (y) => G.y + (y + o.y) * c;
  // The desk mark of the open paper stays, so the player sees how much is folded away.
  ctx.strokeStyle = 'rgba(200,190,230,.18)'; ctx.setLineDash([4, 5]); ctx.strokeRect(G.x + .5, G.y + .5, c * v.w - 1, c * v.h - 1); ctx.setLineDash([]);
  const dir = moving == null ? -1 : moving >> 1, d = moving == null ? 0 : (moving & 1) + 1, isMove = (x, y) => (dir === 0 ? x < d : dir === 1 ? x >= sh.w - d : dir === 2 ? y < d : dir === 3 ? y >= sh.h - d : false);
  const showBack = back && !v.folds.length && !show && moving == null;
  for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.w; x++) { if (isMove(x, y)) continue; const s = sh.grid[y][x], q = s[s.length - 1]; cell(v, q.i * 2 + (showBack ? 1 - q.up : q.up), s.length, X(x), Y(y), c, show || review >= 0 ? null : r); }
  if (moving != null) {
    // The flap turns around the fold line: first its own face gets narrow, then the other side opens.
    const line = dir === 0 ? X(d) : dir === 1 ? X(sh.w - d) : dir === 2 ? Y(d) : Y(sh.h - d), k = Math.cos(Math.PI * p);
    ctx.save(); if (dir < 2) { ctx.translate(line, 0); ctx.scale(k || .01, 1); ctx.translate(-line, 0); } else { ctx.translate(0, line); ctx.scale(1, k || .01); ctx.translate(0, -line); }
    if (p > .5) ctx.globalAlpha = drag ? .82 : 1;
    for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.w; x++) if (isMove(x, y)) {
      const s = sh.grid[y][x], q = p < .5 ? s[s.length - 1] : s[0], face = q.i * 2 + (p < .5 ? q.up : 1 - q.up);
      if (p < .5) cell(v, face, s.length, X(x), Y(y), c, r); else { ctx.save(); if (dir < 2) { ctx.translate(X(x) * 2 + c, 0); ctx.scale(-1, 1); } else { ctx.translate(0, Y(y) * 2 + c); ctx.scale(1, -1); } cell(v, face, s.length, X(x), Y(y), c, r); ctx.restore(); }
    }
    ctx.restore(); ctx.strokeStyle = '#5ef0ff'; ctx.lineWidth = 2; ctx.beginPath(); if (dir < 2) { ctx.moveTo(line, Y(0) - 5); ctx.lineTo(line, Y(sh.h) + 5); } else { ctx.moveTo(X(0) - 5, line); ctx.lineTo(X(sh.w) + 5, line); } ctx.stroke();
  }
  if (r.state === 'turn' && !show && review < 0 && r.foe) warn(r, v);
  if (drag?.code != null && drag.res) meets(v, drag.res, v.folds.length, 1);
  else if (r.state === 'turn' && !show && !turnFx && v.folds.length && review < 0) meets(v, R.resolve(r, v.folds), v.folds.length - 1, .9);
  if (review >= 0 && v.folds.length) meets(v, S.run.last[review].res ??= null, v.folds.length - 1, 1);
  if (placing) places(r);
  if (show) hand(v);
  ctx.restore();
}
/** The pairs of letters that meet in fold `step`, written over the place where they lie. */
function meets(v, res, step, alpha) {
  if (!res) return; const o = offset(v.folds.slice(0, step)), { c } = G; ctx.globalAlpha = alpha;
  for (const q of res.hits) { if (q.step !== step) continue; const x = G.x + (q.x + o.x + .5) * c, y = G.y + (q.y + o.y + .5) * c;
    if (q.bad) { tag('荷', x, y, c * .34, '#ff8f7a'); continue; }
    ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2; ctx.strokeRect(x - c / 2 + 2, y - c / 2 + 2, c - 4, c - 4);
    const a = out(q); a.forEach(([s, col], i) => tag(s, x - (a.length > 1 ? c * .12 : 0), y - c * .28 + i * c * .29, Math.max(11, c * .27), col)); if (q.m > 1) tag(`×${q.m}`, x + c * .28, y + c * .32, Math.max(9, c * .2), '#fff'); }
  ctx.globalAlpha = 1;
}
/** What the asker is about to do to the paper. */
function warn(r, v) {
  const f = r.foe, { c } = G; if (v.folds.length || drag?.code != null || turnFx) return;
  if (R.isFoe(r, 'kado') && f.corner != null) { const x = G.x + (f.corner % r.w) * c, y = G.y + Math.floor(f.corner / r.w) * c; ctx.strokeStyle = '#ff9a8c'; ctx.lineWidth = 3; ctx.strokeRect(x + 2, y + 2, c - 4, c - 4); const l = f.corner % r.w === 0, X = l ? x - 14 : x + c - 6; ctx.fillStyle = '#100d18'; ctx.fillRect(X - 1, y + c * .3 - 1, 22, 16); ctx.fillStyle = '#f5cda6'; ctx.fillRect(X, y + c * .3, 20, 14); ctx.fillStyle = '#d99f78'; ctx.fillRect(l ? X + 13 : X + 2, y + c * .3 + 3, 5, 8); }
  if (R.isFoe(r, 'ocha') && f.spill != null) { const now = f.turn % 2 === 0; ctx.fillStyle = now ? 'rgba(110,170,80,.38)' : 'rgba(110,170,80,.14)'; ctx.fillRect(G.x + f.spill * c, G.y, c, c * r.h); tag(now ? 'ぬれた' : '次にぬれる', Math.max(34, Math.min(G.W - 34, G.x + (f.spill + .5) * c)), G.y - 3, 11, '#a9e08a'); }
  if (R.isFoe(r, 'tsuide') && f.load != null && !back) { const i = f.load >> 1, x = G.x + (i % r.w + .5) * c, y = G.y + (Math.floor(i / r.w) + .5) * c; ctx.globalAlpha = .5 + Math.sin(t * 4) * .2; tag('荷', x, y, c * .4, '#e0a060'); ctx.globalAlpha = 1; }
  if (R.isFoe(r, 'mae') && f.first != null) { const e = f.first >> 1, n = (f.first & 1) + 1, x = e === 0 ? G.x - 12 : e === 1 ? G.x + c * r.w + 12 : G.x + c * r.w / 2, y = e === 2 ? G.y - 3 : e === 3 ? G.y + c * r.h + 3 : G.y + c * r.h / 2; tag('×', x, y - (e < 2 ? 8 : 0), 18, '#ff8f7a'); tag(`${n}列`, x + (e < 2 ? 0 : 24), y + (e < 2 ? 10 : 0), 11, '#ff8f7a'); }
}
/** Writing and repairs: where may I, and what could it touch there? */
function places(r) {
  const k = r.offer.pick, { c } = G, box = (i, col, w = 3) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.strokeRect(G.x + (i % r.w) * c + 2, G.y + Math.floor(i / r.w) * c + 2, c - 4, c - 4); };
  if (sel?.edge != null) { const e = sel.edge, on = k === 'hasami' ? 0 : 1, n = c * (on ? .5 : 1); ctx.fillStyle = on ? 'rgba(94,240,255,.45)' : 'rgba(255,107,94,.5)'; if (e < 2) ctx.fillRect(e === 0 ? G.x - (on ? n : 0) : G.x + r.w * c - (on ? 0 : n), G.y, n, c * r.h); else ctx.fillRect(G.x, e === 2 ? G.y - (on ? n : 0) : G.y + r.h * c - (on ? 0 : n), c * r.w, n); }
  if (sel?.a != null) { box(sel.a >> 1, '#ffd84a', 4); if (sel.b != null) box(sel.b >> 1, '#ffd84a', 4); }
  if (cur != null) { ctx.setLineDash([5, 4]); box(cur, '#5ef0ff', 3); ctx.setLineDash([]); }
  if (LETTERS[k] && sel?.a != null) for (const [f, step] of sel.near) if ((f & 1) === (back ? 1 : 0)) { box(f >> 1, ['#ff9a7c', '#5ef0ff', '#c9a6ff'][step], 2); tag(`${step + 1}`, G.x + (f >> 1) % r.w * c + 10, G.y + Math.floor((f >> 1) / r.w) * c + 10, 11, ['#ff9a7c', '#5ef0ff', '#c9a6ff'][step]); }
}
/** The hand-over: pairs light up fold by fold, numbers fly to the asker or to the guard. */
function hand(v) {
  const { c } = G, h = show.hits; h.forEach((q, i) => {
    const u = show.t - i * show.gap; if (u < 0 || u > .75) return; const o = offset(v.folds.slice(0, q.step)), x = G.x + (q.x + o.x + .5) * c, y = G.y + (q.y + o.y + .5) * c;
    if (u < .25) { ctx.fillStyle = `rgba(255,216,74,${.7 - u * 2.6})`; ctx.fillRect(x - c / 2, y - c / 2, c, c); }
    out(q).forEach(([s, col], j) => { const e = Math.min(1, u / .7), up = col === '#ff9a7c' ? -1 : .35; ctx.globalAlpha = 1 - Math.max(0, e - .7) * 3; tag(s, x + (j ? 12 : -6), y + up * e * e * (y + 30), Math.max(14, c * .38) * (u < .1 ? .6 + u * 5 : 1), col); ctx.globalAlpha = 1; });
  });
  const u = show.t - show.hitEnd; if (u > .9 && show.late) { tag('検討が効いた', G.W / 2, G.H / 2 - 32, 18, '#c9a6ff'); tag('お断りしました', G.W / 2, G.H / 2, 28, '#ffd84a'); } else if (u > 0 && !show.win) { const s = show.loss ? `気力 -${show.loss}` : '防いだ！'; tag(s, G.W / 2, G.H / 2 - Math.min(1, u * 5) * 10, 26, show.loss ? '#ff6b5e' : '#6fe3d0'); }
  if (u > 0 && show.win) tag('お断りしました', G.W / 2, G.H / 2, 28 * Math.min(1, .5 + u * 5), '#ffd84a');
}

// ---------- words around the paper ----------
function render() {
  const r = S.run; panel(); if (!r) return;
  const old = review >= 0 && !show ? r.last[review] : null, hp = show ? show.hp : old ? old.hp : r.hp, f = foeNow();
  $('case').textContent = daypart(old ? old.n : r.n); $('hp').textContent = `気力${hp}`; $('hpBar').style.width = `${hp / R.T.hp * 100}%`; $('hpBox').classList.toggle('is-low', hp < 14);
  if (f) {
    const live = !show && review < 0 && r.state === 'turn', res = live ? drag?.res ?? R.resolve(r, r.folds) : null, sit = Math.max(0, f.sit);
    $('ask').textContent = `${f.ask}`; $('sit').textContent = `しつこさ${sit}`; $('sitGo').style.width = `${sit / f.max * 100}%`; $('sitBar').style.width = `${Math.max(0, sit - (res?.dmg ?? old?.dmg ?? 0)) / f.max * 100}%`;
    $('trait').textContent = `${FOES[f.k].name}：${trait(old ?? r, f.k)}${f.k2 ? `／${trait(old ?? r, f.k2)}` : ''}${old ? '' : f.k === 'anata' || f.k2 === 'anata' ? (f.fav ? `（いまは「${LETTERS[f.fav].ch}」）` : '') : ''}`;
    if (old) { $('push').textContent = `押し ${old.push}`; $('sum').classList.remove('is-win'); $('sum').replaceChildren(el('span', `折り${old.folds.length}回`), el('span', `断る力${old.dmg}`, 'is-atk'), el('span', `間${old.ma}`, 'is-def'), el('span', old.dmg >= old.sit ? '断りきった' : `気力-${old.loss}`, 'is-hurt')); }
    if (live) {
      const more = R.isFoe(r, 'maa') ? Math.min(20, (res.counts.dan ?? 0) * 3) : 0;
      $('push').textContent = `押し いま${R.pushNow(r)} → 次${R.pushAt(r, f.turn + 1) + more}${f.turn + 1 >= R.T.late ? '（しびれを切らした）' : ''}`;
      const s = $('sum'); s.classList.toggle('is-win', res.win);
      const a = el('span', `断る力${res.dmg}${res.again ? '（半分）' : ''}`, 'is-atk'), b = el('span', `間${res.ma}`, 'is-def'), c = el('span', res.win ? '断りきれる！' : `気力-${res.loss}`, !res.win && res.loss ? 'is-hurt' : ''), n = drag?.code != null ? r.folds.length + 1 : r.folds.length; s.replaceChildren(el('span', `折り${n}/${R.foldsMax(r)}`), a, b, ...(res.later ? [el('span', `次に${res.later}`)] : []), c);
    }
  }
  const tools = [...r.tools.map((k) => { const b = el('button', TOOLS[k].ch); b.setAttribute('aria-label', TOOLS[k].name); b.addEventListener('click', () => tip(`${TOOLS[k].name}：${TOOLS[k].text}`)); return b; })];
  while (tools.length < R.T.tools) { const b = el('button', '・', 'is-none'); b.setAttribute('aria-label', '道具の空き'); b.addEventListener('click', () => tip('道具は5つまで持てる')); tools.push(b); }
  const note = el('button', 'お断り帳', 'o-note'); note.addEventListener('click', openBook); $('tools').replaceChildren(...tools, note);
  const play = r.state === 'turn' && !show, place = r.state === 'place' && !show;
  $('side').textContent = back !== !!(r.state === 'turn' && r.foe?.flip) ? '表を見る' : '裏を見る'; $('side').setAttribute('aria-pressed', back);
  document.querySelector('.o-foe').style.display = place ? 'none' : '';
  if (place) {
    const k = r.offer.pick; $('sum').classList.remove('is-win'); $('sum').replaceChildren(el('span', `${word(k).name}${r.offer.left > 1 ? '（あと2つ）' : ''}`));
    $('undo').textContent = k === 'shusei' && sel ? '白紙に戻す' : r.offer.done.length || (k === 'irekae' && r.offer.left < 2) ? '終わる' : 'やめる'; $('go').textContent = LETTERS[k] ? 'ここに書く' : { hasami: '切る', tsugi: '足す', irekae: '入れ替える', shusei: '+3する', punch: 'あける' }[k];
    $('go').disabled = !ready(); $('undo').disabled = false; $('side').disabled = false;
  } else { $('undo').textContent = 'ひらく'; $('go').textContent = '差し出す'; $('undo').disabled = !play || !r.folds.length; $('go').disabled = !play; $('side').disabled = !play || !!r.folds.length; }
  guardButtons();
}
/** The three buttons change their meaning with the screen: remember when, so that a double tap cannot reach the next one. */
function guardButtons() { const r = S.run, key = [r.state, r.n, r.offer?.pick, r.offer?.done?.length].join(); if (key !== doKey) { doKey = key; doAt = performance.now(); } }
function card(k, small, on, cls) {
  const d = word(k), b = el('button', null, 'o-card'), i = el('i', d.ch, cls ?? d.col ?? 'is-tool'), s = el('div'); s.append(el('b', d.name), el('small', small)); b.append(i, s); b.dataset.card = k; b.addEventListener('click', on); return b;
}
function panel() {
  const p = $('panel'), r = S.run, st = home ? 'home' : r.state; p.hidden = !!show || !(['home', 'prize', 'choose', 'clear'].includes(st) || (st === 'over' && review < 0));
  const key = p.hidden ? '' : [st, r?.n, r?.offer?.kind, r?.offer?.extra, r?.tools.length, letGo].join(); if (key !== panelKey) { panelKey = key; panelAt = performance.now(); }
  if (p.hidden) return; const kids = [];
  if (st === 'home') {
    kids.push(el('h2', '今日は、どの紙で断りますか'), el('p', S.best ? `これまでの記録：${S.best}件・全部断った日 ${S.clears}回` : '頼みごとは12件。まずはコピー用紙で。'));
    for (const [k, q] of Object.entries(PAPERS)) { const ok = R.unlocked(S, q), b = el('button', null, 'o-card'), s = el('div'); s.append(el('b', ok ? q.name : '？？？'), el('small', ok ? q.text : `${LOCKS[q.lock].text}と使える`)); b.append(el('i', '紙'), s); b.disabled = !ok; b.dataset.paper = k; b.addEventListener('click', () => begin(k)); kids.push(b); }
    const n = el('button', 'お断り帳を見る', 'btn'); n.addEventListener('click', openBook); kids.push(n);
  }
  if (st === 'choose') {
    kids.push(el('h2', `${daypart(r.n)}：どちらの話を聞きますか`));
    r.choice.forEach((q, i) => { const b = el('button', null, 'o-card'), c = el('canvas'), s = el('div'); c.width = c.height = 34; asker(c, q.k); s.append(el('b', FOES[q.k].name), el('small', trait(r, q.k)), el('small', `断ると：${{ ji: '字', dogu: '道具', teire: '手入れ' }[q.prize]}`)); b.append(c, s); b.dataset.choice = i; b.addEventListener('click', () => { R.choose(S, i); enter(); }); kids.push(b); });
    kids.push(el('p', R.isBoss(r.n + 1) && r.n < R.T.cases ? '次の次は、大物が来る' : `気力 ${r.hp}/${R.T.hp}`));
  }
  if (st === 'prize') {
    const full = r.offer.kind === 'dogu' && r.tools.length >= R.T.tools;
    kids.push(el('h2', r.offer.extra ? '大物のお礼：道具を1つ' : { ji: '紙に書く字を1つ', dogu: '道具を1つ', teire: '紙の手入れを1つ' }[r.offer.kind]));
    const fresh = r.found.slice(r.told ?? 0); if (fresh.length) kids.push(el('p', `新しく出るようになった：${fresh.flatMap((q) => LOCKS[q].gives).map((k) => (word(k) ?? PAPERS[k]).name).join('、')}`));
    const plus = r.offer.kind === 'ji' ? R.plusNow(r) : 0;
    for (const k of r.offer.cards) { const b = card(k, word(k).text + (plus && word(k).v ? `（値+${plus}）` : ''), () => { if (R.take(S, k)) { r.told = r.found.length; sel = null; back = !!LETTERS[k]?.back; beep([[523, .06], [659, .1]]); step(); } }); b.disabled = full; kids.push(b); }
    if (full) { kids.push(el('p', letGo ? `${TOOLS[letGo].name}：${TOOLS[letGo].text}。もう一度押すと手放す` : '道具は5つまで。取るなら、1つ手放す')); const row = el('div', null, 'o-tools'); for (const k of r.tools) { const b = el('button', TOOLS[k].ch); b.disabled = k === 'punch'; b.setAttribute('aria-label', `${TOOLS[k].name}を手放す`); if (letGo === k) b.style.borderColor = 'var(--c-cursor)'; b.addEventListener('click', () => { if (letGo !== k) { letGo = k; render(); } else { R.drop(S, k); step(); } }); row.append(b); } kids.push(row); }
    const tea = el('button', `お茶にする（気力 ${r.hp} → ${Math.min(R.T.hp, r.hp + R.T.tea)}）`, 'btn'); tea.id = 'tea'; tea.addEventListener('click', () => { R.take(S, 'tea'); r.told = r.found.length; beep([[700, .06], [900, .1]], 'sine', .08); step(); }); kids.push(tea);
  }
  if (st === 'clear') {
    const go = el('button', '同じ紙で、翌日へ', 'btn btn--primary btn--block'), end = el('button', '結果を見る', 'btn btn--block'); go.id = 'tomorrow'; end.id = 'end';
    go.addEventListener('click', () => { S.home = false; R.nextDay(S); step(); }); end.addEventListener('click', () => finish(true));
    kids.push(el('h2', '12件、全部お断りしました'), el('p', '今日は、何も引き受けませんでした。夜が静かです。'), go, end);
  }
  if (st === 'over') {
    const see = el('button', '最後の3ターンを見返す', 'btn btn--block'), end = el('button', '結果を見る', 'btn btn--primary btn--block'); see.id = 'see'; end.id = 'end';
    see.addEventListener('click', () => { review = r.last.length - 1; reviewTip(); render(); }); end.addEventListener('click', () => finish(false));
    kids.push(el('h2', '引き受けてしまいました'), el('p', quote(r.foe.ask)), el('p', r.why), end, see);
  }
  p.classList.toggle('is-full', st === 'prize' && r.offer.kind === 'dogu' && r.tools.length >= R.T.tools); p.replaceChildren(...kids);
}
function openBook() {
  const list = [], add = (d, k) => { const ok = R.unlocked(S, d), p = el('p', null, ok ? '' : 'is-lock'); p.append(el('b', ok ? `${d.ch} ${d.name}` : '？'), ok ? d.text : `${LOCKS[d.lock].text}と出る`); list.push(p); };
  list.push(el('p', '新しく出るようになるのは、1回の挑戦で2つまで（大物・朝・昼の分は別）'), el('h2', '字')); Object.values(LETTERS).forEach(add); list.push(el('h2', '道具')); Object.values(TOOLS).forEach(add); list.push(el('h2', '手入れ')); Object.values(CARE).forEach(add);
  list.push(el('h2', '断った相手')); for (const k in FOES) { const n = S.book[k], p = el('p', null, n ? '' : 'is-lock'); p.append(el('b', n ? FOES[k].name : '？'), n ? `${n}回` : 'まだ断っていない'); list.push(p); }
  $('bookList').replaceChildren(...list); $('book').showModal();
}
$('bookClose').addEventListener('click', () => $('book').close());

// ---------- flow ----------
// A panel that has just changed ignores the second tap of a double tap.
$('panel').addEventListener('click', (e) => { if (performance.now() - panelAt < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
document.querySelector('.o-do').addEventListener('click', (e) => { if (performance.now() - doAt < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
const foeNow = () => { const q = S.run; if (show) return show.foe; if (review < 0) return q.foe; const o = q.last[review]; return { ...q.foe, k: o.foe, k2: o.k2, ask: o.ask, sit: o.sit, max: o.max }; };
function begin(paper) { home = false; S.home = false; review = -1; show = null; rec = null; R.start(S, paper); enter(); }
function enter() { back = !!S.run.foe?.flip && false; sel = null; mood = ''; beep([[392, .08], [330, .12]], 'triangle', .06); say(); save(); render(); }
function say() {
  const r = S.run, f = r?.foe; if (!f) return;
  if (!S.taught && r.n === 1) return tip(f.turn === 1 ? '紙の上で、指を右へ引いて離す。触れた字の数字が出る' : f.turn === 2 ? '薄い字は、使ったばかりで働かない。残りの字を触れさせよう' : '重ねて3枚になった所は、力が2倍になる');
  if (f.flip) return tip('紙が裏返された。1回目の折りでは、裏の字が触れる');
  if (R.isFoe(r, 'kado')) return tip('おさえられた角は、1回目に動かせない。反対側から折ろう');
  if (R.isFoe(r, 'toriaezu') && f.turn % 2 === 0) return tip('このターンは、2回までしか折れない');
  if (R.isFoe(r, 'nagai') && f.turn < 5) return tip(f.turn < 4 ? `あと${4 - f.turn}ターンで、まとめて押してくる` : '長い話の、本題が来る');
  tip('指を引いた向きに折れる。長く引くと2列');
}
/** After any choice: show whatever state the rules are in now. */
function step() {
  const r = S.run; sel = null; cur = null; letGo = null; save(); if (r.state === 'turn') { enter(); return; }
  if (r.state === 'place') { if (!LETTERS[r.offer.pick]) back = false; placeTip(); }
  render();
}
function placeTip() {
  const k = S.run.offer.pick; tip(LETTERS[k] ? '書くマスを選ぶ。番号は、何回目の折りで触れられるか' : { hasami: '切り落とす端を押す', tsugi: '白紙を足す端を押す', irekae: '入れ替える2マスを押す', shusei: '字を選んで、白紙に戻すか、値を+3する', punch: '穴をあけるマスを押す' }[k]);
}
function submit() {
  const r = S.run; if (r.state !== 'turn' || show || turnFx) return; const foe = { ...r.foe }, hp = r.hp, res = R.commit(S, r.folds.slice()); if (!res) return;
  const o = res.o, snap = r.last.at(-1); snap.res = { hits: o.hits };
  const gap = calm.matches ? 0 : Math.min(.12, 1.1 / Math.max(1, o.hits.length)), hitEnd = calm.matches ? .15 : o.hits.length * gap + .35;
  show = { view: snap, hits: o.hits, t: 0, gap, hitEnd, end: hitEnd + (calm.matches ? .7 : .85), foe, hp, loss: Math.min(hp, o.loss), win: o.win, later: res.later, late: !o.win && !!res.later && !['turn', 'over'].includes(r.state), beat: -1, struck: false, r: res };
  if (show.late) show.end += 1;   // the delayed words finish the request: say so
  back = false; r.folds = []; drag = null; save(); render();
}
function endShow() {
  const q = show, r = S.run; show = null; mood = '';
  if (r.state === 'over') { rec = recordPlay(ID, { mode: 'free', score: r.n - 1 }); r.newBest ||= rec.isNewBest; save(); render(); return; }
  if (r.state === 'clear') { rec = recordPlay(ID, { mode: 'free', score: r.n }); r.newBest ||= rec.isNewBest; save(); beep([[523, .1], [659, .1], [784, .1], [1047, .3]]); render(); return; }
  if (r.state === 'turn') { say(); if (q.later) tip(`「検討」が効いた。しつこさ-${q.later}`); render(); return; }
  step();
}
function finish(clear) {
  const r = S.run, n = clear ? r.n : r.n - 1, idle = r.ink.filter((q, i) => q && q.k !== 'ni' && !r.work.includes(i)).length;
  const news = r.found.flatMap((q) => LOCKS[q].gives).map((k) => (word(k) ?? PAPERS[k]).name);
  rec ??= recordPlay(ID, { mode: 'free', score: n });   // after a reload the first record is no longer at hand
  S.home = true; save();   // a finished run is not shown again on the next visit
  showResult({
    title: clear ? '今日は、何も引き受けませんでした' : `「${FOES[r.foe.k].name}」に負けました`, score: `${n}件`,
    sub: `${r.newBest || rec.isNewBest ? '自己ベスト・' : ''}1ターンの最高の断る力 ${r.top?.dmg ?? 0}・一度も働かなかった字 ${idle}つ${news.length ? `。次から出る：${news.join('、')}` : ''}`,
    shareText: `Gamuni ${NAME}\n${clear ? '全部お断りしました' : `${n}件断って、最後は${plea(r.foe)}に負けました`}\n${PAPERS[r.paper].name}・最高の断る力 ${r.top?.dmg ?? 0}`,
    retryLabel: 'もう一度、断る', onRetry: () => { home = true; S.home = true; review = -1; save(); render(); },
  });
}
function reviewTip() { const q = S.run.last[review]; tip(`${S.run.last.length - review === 1 ? '最後の' : `${S.run.last.length - 1 - review}つ前の`}ターン：断る力${q.dmg}・間${q.ma}・押し${q.push}・気力-${q.loss}（紙を押すと前へ）`); }

// ---------- fingers ----------
const pos = (e) => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
const cellAt = (p, v) => { const x = Math.floor((p.x - G.x) / G.c), y = Math.floor((p.y - G.y) / G.c); return x < 0 || y < 0 || x >= v.w || y >= v.h ? -1 : y * v.w + x; };
function aim() {
  const r = S.run, dx = drag.x - drag.x0, dy = drag.y - drag.y0, far = Math.max(Math.abs(dx), Math.abs(dy)), u = Math.min(G.c, 58), dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 1) : dy > 0 ? 2 : 3;
  let code = null; if (far > u * .55) { code = dir * 2 + (far > u * 1.6 ? 1 : 0); if (!R.allowed(r, [...r.folds, code])) code = R.allowed(r, [...r.folds, dir * 2]) ? dir * 2 : null; if (code == null && !drag.told) { drag.told = refused = true; tip(r.folds.length >= R.foldsMax(r) ? 'もう折れない。「ひらく」か「差し出す」' : !r.folds.length && R.isFoe(r, 'kado') ? 'おさえられた角は動かせない' : 'この向きには、もう折れない'); } }
  if (code !== drag.code) { drag.code = code; drag.res = code == null ? null : R.resolve(r, [...r.folds, code]); drag.ease = 0; if (code != null) { vibrate(5); beep([[260 + r.folds.length * 60, .03]], 'triangle', .04); } render(); }
}
cv.addEventListener('pointerdown', (e) => {
  const r = S.run; if (!r || home) return;
  if (show) { show.t = Math.max(show.t, show.hitEnd); return; }
  if (review >= 0) { if (review === 0) { review = -1; say(); } else { review--; reviewTip(); } render(); return; }
  if (drag || turnFx) return; const p = pos(e);
  if (r.state === 'place') { place(p); return; }
  if (r.state !== 'turn') return;
  drag = { id: e.pointerId, ...p, x0: p.x, y0: p.y, code: null, res: null, ease: 0 }; try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
});
cv.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; Object.assign(drag, pos(e)); aim(); });
cv.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return; Object.assign(drag, pos(e)); aim(); const d = drag, r = S.run; drag = null;
  if (d.code != null) { turnFx = { folds: [...r.folds, d.code], p: calm.matches ? 1 : .5 + .32 * d.ease }; r.folds = turnFx.folds; rustle(); vibrate(12); back = false; if (refused) { refused = false; say(); } save(); render(); return; }
  if (Math.hypot(d.x - d.x0, d.y - d.y0) < 9) { const v = live(), o = offset(v.folds), sh = shapeOf(v), i = cellAt(d, v); if (i >= 0) { const x = i % v.w - o.x, y = Math.floor(i / v.w) - o.y, s = sh.grid[y]?.[x]; if (s) { const q = s.at(-1), f = q.i * 2 + (back ? 1 - q.up : q.up), k = v.ink[f], z = v.ink[f ^ 1]; tip(k ? meaning(k) + (v.wet[f] ? '（まだ乾いていない）' : '') : z && s.length === 1 ? `${f & 1 ? '表' : '裏'}に「${z.k === 'ni' ? '荷' : LETTERS[z.k].name}」` : `白紙${s.length > 1 ? `・${s.length}枚重ね` : ''}`); } } }
  render();
});
const drop = (e) => { if (drag && (!e || e.pointerId === drag.id)) { drag = null; render(); } };
cv.addEventListener('pointercancel', drop); cv.addEventListener('lostpointercapture', drop);

function ready() { const r = S.run, k = r.offer?.pick; if (!sel) return false; if (LETTERS[k]) return sel.a != null && R.canWrite(r, sel.a); if (k === 'hasami' || k === 'tsugi') return sel.edge != null; if (k === 'irekae') return sel.a != null && sel.b != null; if (k === 'shusei') return !!r.ink[sel.a]; return sel.a != null; }
function place(p) {
  const r = S.run, k = r.offer.pick, i = cellAt(p, r); vibrate(5);
  if (k === 'hasami' || k === 'tsugi') { const u = (p.x - G.x) / (G.c * r.w) - .5, v = (p.y - G.y) / (G.c * r.h) - .5, e = Math.abs(u) > Math.abs(v) ? (u < 0 ? 0 : 1) : v < 0 ? 2 : 3, n = e < 2 ? r.w : r.h; if (k === 'hasami' ? n <= 3 : n >= 5) { sel = null; tip(k === 'hasami' ? 'この向きは、もう切れない' : 'この向きには、もう足せない'); } else sel = { edge: e }; render(); return; }
  if (i < 0) return; const f = i * 2 + (back ? 1 : 0);
  if (k === 'irekae') { sel = sel?.a != null && sel.b == null && sel.a >> 1 !== i ? { a: sel.a, b: f } : { a: f }; render(); return; }
  sel = { a: f }; if (k === 'shusei' && !r.ink[f]) { sel = null; placeTip(); render(); return; }
  if (LETTERS[k]) {
    const near = new Map(); for (const q of R.listFolds(r.w, r.h, false, r.holes, 3).values()) for (const z of q.touch) { const g = z.a === f ? z.b : z.b === f ? z.a : -1; if (g >= 0 && (near.get(g) ?? 9) > z.step) near.set(g, z.step); } sel.near = near;
    tip(!R.canWrite(r, f) ? (LETTERS[k].back ? '裏にだけ書ける。「裏を見る」を押す' : 'ここには書けない') : r.ink[f] ? `「${LETTERS[r.ink[f].k].name}」に上書きする` : back ? '裏の字は、2回目からの折りで触れやすい' : '番号のマスの字と触れ合える（番号は何回目の折りか）');
  } else if (r.ink[f]) tip(meaning(r.ink[f]));
  render();
}
$('go').addEventListener('click', () => {
  const r = S.run; if (r.state === 'turn') return submit(); if (r.state !== 'place' || !ready()) return; const k = r.offer.pick, s = sel;
  const ok = LETTERS[k] ? R.write(S, s.a) : k === 'hasami' || k === 'tsugi' ? R.mend(S, s.edge) : k === 'irekae' ? R.mend(S, s.a >> 1, s.b >> 1) : k === 'shusei' ? R.mend(S, s.a) : R.mend(S, s.a >> 1);
  if (!ok) { tip('この字には使えない'); return; } rustle(); vibrate(10); step();
});
$('undo').addEventListener('click', () => {
  const r = S.run; if (r.state === 'place') { if (r.offer.pick === 'shusei' && sel) { if (R.mend(S, sel.a, 'erase')) { rustle(); sel = null; save(); render(); } else tip('これ以上は消せない'); } else { if (!R.putBack(S)) R.skip(S); step(); } return; }
  if (r.state !== 'turn' || !r.folds.length || show) return; turnFx = null; r.folds = r.folds.slice(0, -1); rustle(); save(); say(); render();
});
$('side').addEventListener('click', () => { back = !back; if (S.run.state === 'place') { sel = null; placeTip(); } rustle(); render(); });
document.addEventListener('keydown', (e) => {
  const r = S.run; if (!r || home || show || !['turn', 'place'].includes(r.state) || document.querySelector('dialog[open]') || (e.key === 'Enter' && e.target.closest?.('button, a'))) return; const i = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].indexOf(e.key); if (i >= 0) e.target.closest?.('button, a')?.blur();
  if (r.state === 'place') {   // arrows move a dashed frame (or pick an edge); Enter picks the cell, Enter again confirms
    const k = r.offer.pick, { c } = G, at = (x, y) => place({ x: G.x + x * c, y: G.y + y * c });
    if (k === 'hasami' || k === 'tsugi') { if (i >= 0) { e.preventDefault(); at(...[[r.w - .3, r.h / 2], [.3, r.h / 2], [r.w / 2, r.h - .3], [r.w / 2, .3]][i]); } else if (e.key === 'Enter') $('go').click(); return; }
    if (i >= 0) { e.preventDefault(); const x = cur == null ? 0 : (cur % r.w) + [1, -1, 0, 0][i], y = cur == null ? 0 : Math.floor(cur / r.w) + [0, 0, 1, -1][i]; if (x >= 0 && y >= 0 && x < r.w && y < r.h) cur = y * r.w + x; } else if (e.key === 'Enter' && cur != null) { if (ready() && (sel.b ?? sel.a) >> 1 === cur) $('go').click(); else at(cur % r.w + .5, Math.floor(cur / r.w) + .5); }
    return;
  }
  if (i >= 0) { const code = i * 2 + (e.shiftKey ? 1 : 0); e.preventDefault(); if (R.allowed(r, [...r.folds, code])) { turnFx = { folds: [...r.folds, code], p: 0 }; r.folds = turnFx.folds; back = false; rustle(); save(); render(); } } else if (e.key === 'z') $('undo').click(); else if (e.key === 'Enter') submit();
});

// ---------- loop ----------
let last = 0;
function tick(dt) {
  t += dt; shake = Math.max(0, shake - dt * 12); if (drag?.code != null) drag.ease = Math.min(1, drag.ease + dt * 8);
  if (turnFx && (turnFx.p += dt * 4.5) >= 1) { turnFx = null; }
  if (show) {
    show.t += dt; const i = Math.min(show.hits.length - 1, Math.floor(show.t / (show.gap || 1)));
    if (i > show.beat && show.t < show.hitEnd) { show.beat = i; const a = show.hits[i].out[0]; beep([[a?.dmg != null ? 330 + i * 28 : a?.ma != null ? 220 + i * 20 : 520, .05]], a?.ma != null ? 'triangle' : 'square', .035); }
    if (!show.struck && show.t >= show.hitEnd) { show.struck = true; show.foe.sit = Math.max(0, show.foe.sit - show.r.o.dmg); if (show.win) { mood = 'sad'; beep([[523, .07], [784, .16]]); vibrate(20); } else { show.hp -= show.loss; if (show.loss) { shake = 5; beep([[150, .1], [98, .22]], 'sawtooth', .06); vibrate([30, 30, 40]); } else beep([[660, .05], [880, .09]], 'triangle', .06); } render(); }
    if (show.late && !show.done && show.t >= show.hitEnd + .9) { show.done = true; show.foe.sit = 0; mood = 'sad'; beep([[523, .07], [784, .16]]); vibrate(20); render(); }
    if (show.t >= show.end) endShow();
  }
}
let faceT = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (document.querySelector('dialog[open]')) { if (drag) drop(); return; }
  tick(dt); if (!S.run || home) return; draw(); if ((faceT -= dt) < 0) { faceT = .12; const f = foeNow(); if (f) asker($('face'), f.k, calm.matches ? 0 : t, mood); }
}
initShell({ onModeChange: () => { if (S.run && ['over', 'clear'].includes(S.run.state) === false) { const st = S.run.state; if (st === 'place') step(); else say(); } if (!S.run) { R.start(S, 'copy'); home = false; say(); save(); } render(); } });
registerSW(); requestAnimationFrame(frame);
window.__game = { get s() { return S; }, wake() { panelAt = doAt = -1e9; }, set s(v) { S = v; home = !v.run || !!v.home; rec = null; letGo = null; cur = null; show = null; turnFx = null; drag = null; review = -1; sel = null; render(); say(); }, R, tick, render, draw, cv, get G() { return G; }, get show() { return show; }, skipShow() { if (show) { show.t = show.end; tick(.001); } } };
