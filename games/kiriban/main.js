// Screens of `kiriban`. The rules live in rules.js, words in data.js, drawings in art.js.
import { initShell, showResult, recordPlay, vibrate, toast, registerSW } from '../../assets/js/core.js';
import '../../assets/js/ads.js';
import * as R from './rules.js';
import { JOBS, TRAITS, KIND, RARE, AFFIX, RELICS, BYE, HAHA } from './data.js';
import { figure, room, lookOf } from './art.js';

const ID = 'kiriban', NAME = 'キリ番踏んだら勇者でした', KEY = `gamuni:${ID}:save`;
const $ = (id) => document.getElementById(id), pick = (a) => a[Math.floor(Math.random() * a.length)];
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.v === 1 ? { ...R.newGame(), ...s } : null; } catch { return null; } };
let S = load() ?? R.newGame();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: play on without a save */ } };

let tab = 'fight', F = null, rep = null, wait = 0, chain = false, log = [];
const fx = { p: { x: 0, flash: 0, act: 0 }, e: { x: 0, flash: 0, act: 0 }, shake: 0, stop: 0, t: 0 };

// ---------- sound: short square beeps ----------
let ac;
function beep(list, vol = .04) {
  if (!S.sound || !navigator.userActivation?.hasBeenActive) return;
  try {
    ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume();
    let t = ac.currentTime;
    for (const [f, d] of list) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); t += d * .8; }
  } catch { /* no audio: play silently */ }
}

// ---------- drawing ----------
const cv = $('cv'), ctx = cv.getContext('2d'), PX = 3;
function fit() { cv.width = Math.max(80, Math.round($('view').clientWidth / PX)); cv.height = 50; }
function draw() {
  const w = cv.width, h = cv.height, f = F ?? null, nx = R.next(S), foe = f ? f.foe : nx.kiri ?? S.champ;
  ctx.imageSmoothingEnabled = false;
  const sh = calm ? 0 : Math.round((Math.random() - .5) * fx.shake);
  ctx.setTransform(1, 0, 0, 1, sh, 0);
  room(ctx, w, h, S.room, { throne: f ? f.mode === 'throne' : !nx.kiri, kiri: foe.art === 'counter' });
  const bob = (o) => (calm ? 0 : Math.floor(fx.t * 2 + o) % 2), tilt = (k) => (f?.over === k ? Math.min(1, (rep ? 1.2 - wait : 0) * 4 + .2) : 0);
  const seat = !f && S.streak && !nx.kiri;
  const J = JOBS[f?.job ?? S.job].look, px = seat ? w / 2 : w * (f ? .27 : .2), ex = !f && !S.streak && !nx.kiri ? w / 2 : w * .75;
  if (f?.guard) { ctx.fillStyle = '#5ef0ff'; ctx.fillRect(px + 13, h - 34, 2, 24); }
  if (f?.shield > 0) { ctx.fillStyle = 'rgba(92,200,255,.3)'; ctx.fillRect(px - 13, h - 36, 28, 29); }
  figure(ctx, px + fx.p.x, h - 8, { art: 'human', look: J, bob: bob(0), act: fx.p.act > 0, flash: fx.p.flash > 0 ? '#ff5a68' : null, tilt: tilt('lose') });
  if (f?.charge && !calm) { ctx.fillStyle = '#ff5a68'; for (let i = 0; i < 6; i++) { const q = (fx.t * 1.5 + i / 6) % 1; ctx.fillRect(ex + Math.cos(i * 2.4) * 20 * (1 - q), h - 20 + Math.sin(i * 2.4) * 16 * (1 - q), 2, 2); } }
  const look = foe.art === 'human' ? { ...lookOf(foe.seed), ...(foe.run && !f ? { hat: 'crown' } : {}) } : null;
  figure(ctx, ex + fx.e.x, h - 8, { art: foe.art, look, n: foe.n, bob: bob(.5), act: fx.e.act > 0 || f?.charge, flash: fx.e.flash > 0 ? '#fff' : null, flip: foe.art !== 'counter', tilt: tilt('win') });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function pop(side, text, cls = '') {
  const el = document.createElement('span'), all = $('pops').children;
  el.className = `k-pop ${cls}`; el.textContent = text; el.style.left = `${(side === 'p' ? 27 : side === 'e' ? 75 : 50) + (cls.includes('word') ? 0 : Math.random() * 14 - 7)}%`;
  el.addEventListener('animationend', () => el.remove());
  if (all.length > 9) all[0].remove();
  $('pops').append(el);
}

// ---------- pieces of screens ----------
const bar = (id, c) => `<span class="k-bar" id="${id}" style="--b:${c}"><i></i></span>`;
const setP = (id, v) => $(id)?.style.setProperty('--p', Math.max(0, Math.min(1, v)).toFixed(3));
const btn = (act, label, sub = '', o = {}) => `<button class="btn ${o.cls ?? ''}" type="button" data-do="${act}" ${o.off ? 'disabled' : ''} ${o.on === undefined ? '' : `aria-pressed="${!!o.on}"`}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
const traits = (f) => f.tr.map((k) => `<span class="k-tr"><em>${TRAITS[k].name}</em>${TRAITS[k].note}</span>`).join('');
const up = (v) => { const p = Math.round(v * 100); return p > 0 ? `<span class="k-good">▲${p}%</span>` : p < 0 ? `<span class="k-bad">▼${-p}%</span>` : '<span class="k-mute">同じ</span>'; };
const affix = (it) => it.af.map(([k, v]) => `${AFFIX[k].name}+${Math.round(v * 100)}%`).join(' ');
const itemName = (it) => `<span style="color:${RARE[it.r].c}">【${RARE[it.r].name}】${it.n}</span>`;
const myPower = () => R.power(R.stats(S));

function drawStat() {
  $('stat').innerHTML = `<span>Lv <b class="num">${S.lv}</b></span><span class="k-bar" style="width:44px;--p:${(S.xp / R.need(S.lv)).toFixed(3)}" aria-hidden="true"><i></i></span><span>強さ <b class="num">${R.fmt(myPower())}</b></span><span><b class="num">${R.fmt(S.gold)}</b> 円</span>`;
}
function drawSides() {
  $('count').hidden = !!F; $('count').innerHTML = `あなたは <b class="num">${String(S.count + 1).padStart(6, '0')}</b> 人目の挑戦者です`;
  if (F) {
    $('sideP').innerHTML = `<p>${esc(S.name)}</p>${bar('hpP', '#8bff7a')}${bar('atP', '#5cc8ff')}<span class="k-num num" id="nP"></span>`;
    $('sideE').innerHTML = `<p>${esc(F.foe.name)}</p>${bar('hpE', '#ff7a86')}${bar('atE', '#ffa04d')}<span class="k-num num" id="nE"></span>`;
  } else { $('sideP').innerHTML = S.streak ? `<p class="k-gold">${S.streak}連勝中</p>${bar('hpP', '#8bff7a')}<span class="k-num">残りHP ${Math.round(S.hp * 100)}%</span>` : ''; $('sideE').innerHTML = ''; setP('hpP', S.hp); }
}
function live() {
  setP('hpP', F.php / F.p.hp); setP('hpE', F.ehp / F.e.hp); setP('atP', F.pg); setP('atE', F.eg);
  $('nP').textContent = R.fmt(F.php); $('nE').textContent = R.fmt(F.ehp);
  const sk = $('body').querySelector('.k-skill'), gd = $('body').querySelector('.k-guard'), can = R.canSkill(F), cg = R.canGuard(F);
  if (sk) { sk.style.setProperty('--p', (F.sp / 100).toFixed(2)); if (sk.disabled === can) sk.disabled = !can; sk.classList.toggle('is-now', F.charge && can); }
  if (gd) { if (gd.disabled === cg) gd.disabled = !cg; gd.classList.toggle('is-now', F.charge && cg && !can); }
  $('warn').hidden = !F.charge || !!F.over;
}

const TABS = [['fight', '戦う'], ['gear', '装備'], ['job', '職業'], ['book', '登録']];
function tabsHtml() {
  const lit = { gear: S.bag.some((b) => R.itemGain(S, b) > .005) };
  return `<nav class="k-tabs">${TABS.map(([k, n]) => `<button type="button" data-do="tab:${k}" aria-pressed="${tab === k}" class="${lit[k] ? 'is-new' : ''}">${n}</button>`).join('')}</nav>`;
}
function vs(foe, hp = 1) {
  const r = myPower() * Math.sqrt(hp) / R.foePower(foe);
  const [t, c] = r > 1.45 ? ['楽に勝てそう', 'k-good'] : r > 1.15 ? ['有利', 'k-good'] : r > .9 ? ['互角', 'k-gold'] : r > .65 ? ['不利', 'k-bad'] : ['無茶', 'k-bad'];
  return `強さ <span class="num">${R.fmt(R.foePower(foe))}</span> <span class="${c}">${t}</span>`;
}
function repHtml() {
  if (!rep) return '';
  const bits = [];
  if (rep.x) bits.push(`経験 +${R.fmt(rep.x)}`); if (rep.g) bits.push(`${R.fmt(rep.g)}円`);
  rep.items.forEach((it) => bits.push(itemName(it)));
  const t = rep.left ? `席をゆずった。${rep.n}連勝の分を全部もらった` : rep.win ? (rep.piled ? `${esc(rep.foe.name)}に勝った。もらえる物に追加` : `${esc(rep.foe.name)}に勝った`) : rep.mode === 'throne' ? (rep.had ? `${rep.had}連勝で席を取られた。たまった物は半分になった` : 'チャンプに負けた') : `${esc(rep.foe.name)}に負けた`;
  const more = [rep.up ? `レベルが ${S.lv} に上がった` : '', rep.job ? `${JOBS[S.job].name}の職レベルが ${rep.job} に` : ''].filter(Boolean).join('。');
  return `<div class="k-card ${rep.win || rep.left ? 'is-hot' : ''}"><p>${rep.zoro ? '<span class="k-gold">ゾロ目5倍！</span> ' : ''}${t}</p>${bits.length ? `<p class="k-gold">${bits.join('　')}</p>` : ''}${more ? `<p class="k-good">${more}</p>` : ''}${rep.say ? `<p class="k-mute">${esc(rep.foe.name)}「${rep.say}」</p>` : ''}</div>`;
}
function fightTab() {
  const nx = R.next(S);
  let h = '';
  if (S.relicPick) return `<div class="k-scroll">${h}${repHtml()}<h3>記念品を1つ選んでください（ずっと効きます）</h3>${S.relicPick.map((k) => `<div class="k-row"><p>${RELICS[k].name}<br><span class="k-mute">${RELICS[k].note} +${Math.round(RELICS[k].v * 100)}%　いま${S.relic[k] ?? 0}個</span></p>${btn(`relic:${k}`, 'もらう')}</div>`).join('')}</div>`;
  h += repHtml();
  if (nx.zoro) h += '<div class="k-card is-hot k-gold">ゾロ目！ この1戦は、もらえる物が5倍</div>';
  const foe = nx.kiri ?? S.champ;
  h += `<div class="k-card"><div class="k-line"><span>${nx.kiri ? '' : S.streak ? '次の挑戦者 ' : 'いまのチャンプ '}<b style="font-weight:400" class="k-gold">${esc(foe.name)}</b></span><span class="k-mute">Lv ${Math.round(foe.l)}</span></div>
    <p>${vs(foe, S.streak && !nx.kiri ? S.hp : 1)}</p>${foe.tr.length ? `<p>${traits(foe)}</p>` : ''}<p class="k-mute">「${foe.hello}」${foe.run && !S.streak ? ` ${foe.run}連勝中` : ''}</p></div>`;
  if (S.streak) h += `<div class="k-card">たまった物　<span class="k-gold">経験 ${R.fmt(S.pile.x)}　${R.fmt(S.pile.g)}円　装備 ${S.pile.items.length}個</span><p class="k-mute">${S.room === S.open && S.streak < R.T.promote ? `あと${R.T.promote - S.streak}勝で次の部屋が開きます` : S.room < S.open ? '次の部屋に進めます。席をゆずると移れます' : ''}</p></div>`;
  let acts;
  if (nx.kiri) acts = btn('go:kiri', 'キリ番の相手と戦う', '全快で戦えて、連勝には影響しません', { cls: 'btn--primary is-wide' });
  else if (S.streak) acts = btn('go:throne', '受けて立つ', `もらえる物 ×${R.mult(S.streak).toFixed(2)}`, { cls: 'btn--primary' }) + btn('leave', '席をゆずる', '全部もらって帰る');
  else acts = btn('go:train', '修行する', '安全に少しずつ') + btn('go:throne', 'チャンプに挑む', '勝てば席に座れる', { cls: 'btn--primary' });
  const rooms = S.streak || nx.kiri ? '' : `<div class="k-room">${btn('room:-1', '◀', '', { off: S.room === 0 })}<span>${R.roomName(S.room)}<br><small class="k-mute">${S.room + 1} / ${S.open + 1} 部屋</small></span>${btn('room:1', '▶', '', { off: S.room >= S.open })}</div>`;
  return `<div class="k-scroll">${h}</div>${rooms}<div class="k-acts">${acts}</div>`;
}
function gearTab() {
  const g = S.gear.map((it, i) => { const c = R.forgeCost(S, i);
    return `<div class="k-row"><p>${KIND[i]} ${S.forge[i] ? `<span class="k-good">+${S.forge[i]}</span>` : ''}<br>${it ? itemName(it) : '<span class="k-mute">なし</span>'}<br><span class="k-mute">${it ? `Lv ${Math.round(it.l)} ${affix(it)}` : '修行や対戦で拾えます'}</span></p>${btn(`forge:${i}`, '鍛える', `${R.fmt(c)}円`, { off: S.gold < c })}</div>`; }).join('');
  const bag = S.bag.slice().sort((a, b) => R.itemGain(S, b) - R.itemGain(S, a)).map((it) => `<div class="k-row"><p>${itemName(it)}<br><span class="k-mute">${KIND[it.k]} Lv ${Math.round(it.l)} ${affix(it)}</span><br>強さ ${up(R.itemGain(S, it))}</p><span class="k-btns">${btn(`wear:${it.id}`, '付ける')}${btn(`sell:${it.id}`, '売る', `${R.fmt(R.price(it))}円`)}</span></div>`).join('');
  return `<div class="k-scroll"><h3>付けている物（鍛えた分は、付け替えても残ります）</h3>${g}<h3>持ち物 ${S.bag.length} / ${R.T.bag}</h3>${S.bag.length ? btn('weak', '強くならない物をまとめて売る', '', { cls: 'btn--block' }) : '<p class="k-mute" style="margin:0">空です</p>'}${bag}</div>`;
}
const DMG = { p: '物理', m: '魔法', x: '物理と魔法' };
function jobTab() {
  const rows = Object.entries(JOBS).map(([k, j]) => {
    const l = R.jobLv(S, k), can = R.canJob(S, k), cur = S.job === k, r = R.rank(S, k), on = S.slots.includes(k);
    if (!can) return `<div class="k-row is-off"><p>？ ${j.name}<br>条件: ${Object.entries(j.need).map(([a, n]) => `${JOBS[a].name} ${R.jobLv(S, a)}/${n}`).join('、')}</p></div>`;
    const x = S.jl[k]?.x ?? 0, q = j.quirk, amt = Math.round(q.v * Math.max(1, r) * 1000) / 10;
    const b2 = cur ? '' : r ? btn(`quirk:${k}`, on ? '特技 外す' : '特技 使う', '', { on, off: !on && S.slots.length >= R.slotMax(S) }) : '';
    return `<div class="k-row ${cur ? 'is-on' : ''}"><p>${j.name} <span class="k-gold">Lv ${l}</span> <span class="k-mute">${x}/${R.jobNeed(l)}・${DMG[j.t]}</span><br><span class="k-mute">奥義</span> ${j.skill.name} <span class="k-mute">${j.skill.note}</span><br><span class="k-mute">特技</span> ${q.name} <span class="k-mute">${q.note} +${amt}%${r ? '' : '（Lv 5でほかの職でも使える）'}</span></p><span class="k-btns" style="flex-direction:column">${cur ? '<span class="k-gold">いまの職</span>' : btn(`job:${k}`, 'なる')}${b2}</span></div>`;
  }).join('');
  return `<div class="k-scroll"><h3>ほかの職の特技: ${S.slots.length} / ${R.slotMax(S)}${S.count < 100 ? '（100人を超えると3つ）' : ''}</h3>${rows}</div>`;
}
function bookTab() {
  const a = R.stats(S), rel = Object.entries(S.relic).map(([k, n]) => `${RELICS[k].name}×${n}`).join('、');
  return `<div class="k-scroll"><label class="k-in">名前（8文字まで）<input id="inName" maxlength="8" autocomplete="off" value="${esc(S.name)}"></label>
    <label class="k-in">奥義のときの一言（16文字まで）<input id="inWord" maxlength="16" autocomplete="off" value="${esc(S.word)}"></label>
    <h3>${JOBS[S.job].name} Lv ${S.lv}（次まで 経験 ${R.fmt(R.need(S.lv) - S.xp)}）</h3>
    <div class="k-card k-grid"><span>HP <b class="num">${R.fmt(a.hp)}</b></span><span>攻 <b class="num">${R.fmt(a.atk)}</b></span><span>守 <b class="num">${R.fmt(a.def)}</b></span><span>速 <b class="num">${a.spd.toFixed(2)}</b></span><span>会心 <b class="num">${Math.round(a.crit * 100)}%</b></span><span>戦績 <b class="num">${S.wins}勝${S.count - S.wins}敗</b></span></div>
    <div class="k-card"><p>最高 <span class="k-gold">${S.best}連勝</span>　開いた部屋 <span class="k-gold">${S.open + 1}</span></p><p>記念品 ${rel || 'まだありません'}</p><p class="k-mute">次のキリ番は ${R.nextKiri(S.count)} 人目</p></div>
    ${btn('sound', S.sound ? '音 あり' : '音 なし', '', { on: S.sound })}</div>`;
}
function battleHtml() {
  const sk = JOBS[F.job].skill;
  return `<ul class="k-log" id="log"></ul><div class="k-acts"><button class="btn k-skill" type="button" data-do="skill" disabled><i></i><span>奥義 ${sk.name}</span><small>${sk.note}</small></button><button class="btn k-guard" type="button" data-do="guard"><span>身を守る</span><small>次の1回を軽くする</small></button></div>
    <div class="k-opts">${btn('speed', `速さ ×${S.speed}`)}${btn('auto', '奥義おまかせ', '', { on: S.auto })}${F.mode === 'train' ? btn('chain', '修行を続ける', '', { on: chain }) : btn('none', F.mode === 'kiri' ? 'キリ番' : `${S.streak + 1}戦目`, '', { off: true })}</div>`;
}
function render() {
  drawStat(); drawSides(); $('warn').hidden = true;
  if (F) { $('body').innerHTML = battleHtml(); drawLog(); live(); return; }
  const old = $('body').querySelector('.k-scroll'), top = old?.dataset.tab === tab ? old.scrollTop : 0;
  $('body').innerHTML = { fight: fightTab, gear: gearTab, job: jobTab, book: bookTab }[tab]() + tabsHtml();
  const sc = $('body').querySelector('.k-scroll'); sc.dataset.tab = tab; if (tab !== 'fight') sc.scrollTop = top;
}
function drawLog() { const el = $('log'); if (el) el.innerHTML = log.slice(0, 12).map((t) => `<li>${t}</li>`).join(''); }
function say(t) { log.unshift(t); log.length = Math.min(log.length, 12); drawLog(); }

// ---------- fight on screen ----------
function start(mode) {
  if (F) return;
  F = R.begin(S, mode); rep = null; wait = 0; log = [];
  Object.assign(fx.p, { x: 0, flash: 0, act: 0 }); Object.assign(fx.e, { x: 0, flash: 0, act: 0 }); fx.stop = 0; $('pops').replaceChildren();
  $('warn').textContent = '大技が来る！ 奥義でつぶすか、身を守る';
  render(); say(`${esc(F.foe.name)}「${F.foe.hello}」`);
}
function show(ev) {
  for (const e of ev) {
    const me = esc(S.name), foe = esc(F.foe.name);
    if (e.k === 'hit') {
      const a = e.to === 'e' ? fx.p : fx.e, b = e.to === 'e' ? fx.e : fx.p;
      a.act = .18; if (!calm) a.x = e.to === 'e' ? 12 : -12; b.flash = .1;
      pop(e.to, R.fmt(e.d), `${e.crit || e.big ? 'is-crit' : ''} ${e.to === 'p' ? 'is-hurt' : ''}`);
      say(e.to === 'e' ? `${me}の${e.skill ? '奥義' : e.again ? '二度つき' : '攻撃'}！ ${e.crit ? '<span class="k-gold">会心</span> ' : ''}${R.fmt(e.d)}のダメージ` : `${foe}の${e.big ? '<span class="k-bad">大技</span>' : '攻撃'}！ ${e.guard ? '身を守って ' : e.block ? '盾で受けて ' : ''}${R.fmt(e.d)}のダメージ`);
      if (e.big || e.skill) { fx.shake = e.big && !e.guard ? 6 : 3; fx.stop = e.big && !e.guard ? .08 : .04; }
      if (e.big && !e.guard) vibrate(40);
      beep([[e.to === 'e' ? (e.crit ? 660 : 420) : e.big ? 90 : 170, e.big ? .16 : .06]]);
    } else if (e.k === 'dot') { pop(e.to, R.fmt(e.d), 'is-dot'); }
    else if (e.k === 'heal') { pop(e.to, `+${R.fmt(e.d)}`, 'is-heal'); say(`${e.to === 'p' ? me : foe}は ${R.fmt(e.d)} 回復した`); }
    else if (e.k === 'charge') { say(`<span class="k-bad">${foe}は力をためている</span>`); beep([[220, .08], [330, .1]]); }
    else if (e.k === 'stun') { say(`${foe}は動けない`); }
    else if (e.k === 'guard') { say(`${me}は身を守っている`); beep([[300, .05]]); }
    else if (e.k === 'skill') { pop('m', e.stop ? '大技をつぶした！' : e.die ? `サイコロの目は ${e.die}` : e.name, 'is-word'); say(`${me}「${esc(S.word)}」<span class="k-gold">${e.name}</span>${e.stop ? ' 大技をつぶした！' : ''}`); vibrate(15); beep([[520, .06], [780, .1]]); }
    else if (e.k === 'over') { wait = 1.2; $('warn').hidden = true; beep(e.win ? [[523, .09], [659, .09], [784, .16]] : [[260, .14], [196, .24]]); rep = { pending: true }; say(e.win ? `<span class="k-gold">${me}の勝ち</span>` : `<span class="k-bad">${me}の負け</span>`); }
  }
}
function finish() {
  const f = F, before = S.best; F = null;
  rep = R.settle(S, f); rep.say = f.foe.art === 'human' ? pick(rep.win ? BYE : HAHA) : '';
  save(); tab = 'fight';
  if (rep.opened) toast(`5連勝！「${R.roomName(rep.opened)}」が開きました`);
  else if (f.mode === 'throne' && rep.win && S.best > before && S.best > 5) toast(`最高記録 ${S.best}連勝`);
  if (chain && f.mode === 'train' && rep.win && !R.next(S).kiri && !R.next(S).zoro) { start('train'); return; }
  chain = false; render();
  if (f.mode === 'kiri') {
    recordPlay(ID, { mode: 'free', score: f.n });
    const line = `Lv ${S.lv}　最高${S.best}連勝　${R.roomName(S.open)}まで`;
    showResult({ title: rep.win ? 'キリ番おめでとうございます' : 'キリ番の相手に負けました', score: `${f.n}人目`, sub: `${line}。${rep.win ? '記念品を1つ選べます。' : ''}次のキリ番は${R.nextKiri(S.count)}人目です。`, retryLabel: rep.win ? '記念品を選ぶ' : '続ける', onRetry() {}, dismiss: true, shareText: `Gamuni ${NAME}\n${f.n}人目の挑戦者（${rep.win ? '勝ち' : '負け'}）\n${line}` });
  }
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (document.querySelector('dialog[open]')) return;
  fx.t += dt; fx.shake = Math.max(0, fx.shake - dt * 24);
  for (const a of [fx.p, fx.e]) { a.x *= Math.exp(-dt * 14); a.flash -= dt; a.act -= dt; }
  if (F && !F.over) {
    if (fx.stop > 0) fx.stop -= dt;
    else {
      if (S.auto && R.canSkill(F)) show(R.skill(F));
      if (!F.over) show(R.advance(F, dt * S.speed));
    }
    live();
  } else if (F) { wait -= dt * (S.speed > 1 ? 1.6 : 1); if (wait <= 0) finish(); }
  draw();
}

// ---------- buttons ----------
const DO = {
  tab(k) { tab = k; if (k !== 'fight') rep = null; },
  go(m) { chain = false; start(m); return true; },
  leave() { const r = R.leave(S); rep = { ...r, left: true }; beep([[523, .08], [784, .14]]); },
  room(d) { rep = null; R.setRoom(S, S.room + +d); },
  relic(k) { R.takeRelic(S, k); rep = null; toast(`${RELICS[k].name}をもらった`); },
  forge(i) { if (R.forge(S, +i)) { beep([[880, .05], [1175, .08]]); vibrate(8); } },
  wear(id) { R.wear(S, +id); }, sell(id) { R.sell(S, +id); },
  weak() { const r = R.sellWeak(S); toast(r.n ? `${r.n}個売って ${R.fmt(r.g)}円` : '売る物はありません'); },
  job(k) { R.setJob(S, k); }, quirk(k) { R.toggleQuirk(S, k); },
  sound() { S.sound = !S.sound; beep([[660, .08]]); },
  speed() { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 4 : 1; }, auto() { S.auto = !S.auto; }, chain() { chain = !chain; },
};
$('body').addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]'); if (!b || b.disabled) return;
  const [k, v] = b.dataset.do.split(':');
  if (k === 'skill' || k === 'guard') { if (F) { show(R[k](F)); live(); } return; }
  if (DO[k]?.(v)) return;
  save(); render();
});
$('body').addEventListener('input', (e) => {
  if (e.target.id === 'inName') S.name = e.target.value.trim() || '名無し';
  if (e.target.id === 'inWord') S.word = e.target.value.trim() || '……';
  save();
});
addEventListener('resize', fit);

initShell({ onModeChange() { fit(); render(); } });
registerSW();
requestAnimationFrame(frame);
window.__game = { get s() { return S; }, set s(v) { S = v; F = null; rep = null; render(); }, get f() { return F; }, R, render, start };
