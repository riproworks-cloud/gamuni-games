// Shared runtime for the portal and every game.
// No dependencies. All data stays on the device (localStorage).

const NS = 'gamuni:';
const LAUNCH_DATE = '2026-12-19'; // Day #1
const PAGE_URL = (location.origin + location.pathname).replace(/index\.html$/, ''); // a shared result links to the game itself

// ---------- date (JST so everyone in Japan shares the same "today") ----------
export function todayKey(d = new Date()) {
  const jst = new Date(d.getTime() + 9 * 3600 * 1000);
  return jst.toISOString().slice(0, 10);
}
function keyToDays(key) {
  return Math.floor(Date.parse(key + 'T00:00:00Z') / 86400000);
}
export function dayNumber(key = todayKey()) {
  return keyToDays(key) - keyToDays(LAUNCH_DATE) + 1;
}
export function addDays(key, n) {
  return new Date((keyToDays(key) + n) * 86400000).toISOString().slice(0, 10);
}

// ---------- seeded random ----------
function hashString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return (h >>> 0);
}
export function rng(seed) {
  let a = typeof seed === 'number' ? seed : hashString(String(seed));
  return function mulberry32() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function dailyRng(gameId, key = todayKey()) {
  return rng(`${gameId}|${key}`);
}
export function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- storage ----------
function load(key, fallback) {
  try {
    const v = localStorage.getItem(NS + key);
    return v == null ? fallback : JSON.parse(v);
  } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(NS + key, JSON.stringify(value)); } catch { /* private mode etc. */ }
}

export const settings = {
  get vibration() { return load('settings', {}).vibration !== false; },
  set vibration(on) { const s = load('settings', {}); s.vibration = on; save('settings', s); },
};

/** Daily result for a game, or null if not played today. */
export function getDaily(gameId, key = todayKey()) {
  return load(`daily:${gameId}`, {})[key] ?? null;
}
export function getBest(gameId) {
  return load(`best:${gameId}`, null);
}
/** Set of date keys on which any daily was played. */
export function playedDays() {
  return new Set(load('days', []));
}
export function streak(key = todayKey()) {
  const days = playedDays();
  let n = 0;
  let k = days.has(key) ? key : addDays(key, -1); // today not played yet keeps yesterday's streak
  while (days.has(k)) { n++; k = addDays(k, -1); }
  return n;
}

/**
 * Record one finished play.
 * @param {string} gameId
 * @param {{mode:'daily'|'free', score:number, lowerIsBetter?:boolean, detail?:any}} r
 * @returns {{isNewBest:boolean, best:number, firstDaily:boolean}}
 */
export function recordPlay(gameId, r) {
  const key = todayKey();
  let firstDaily = false;
  // Daily mode was removed: every play now counts toward "played today" (top page marks and stamps).
  {
    const all = load(`daily:${gameId}`, {});
    if (!all[key]) {
      all[key] = { score: r.score, detail: r.detail ?? null };
      save(`daily:${gameId}`, all);
      firstDaily = true;
      const days = load('days', []);
      if (!days.includes(key)) { days.push(key); save('days', days.slice(-400)); }
    }
  }
  const best = getBest(gameId);
  const better = best == null || (r.lowerIsBetter ? r.score < best : r.score > best);
  if (better) save(`best:${gameId}`, r.score);
  return { isNewBest: better, best: better ? r.score : best, firstDaily };
}

// ---------- favorites ----------
export function getFavorites() {
  return new Set(load('favorites', []));
}
/** Toggle a game in the favorites. Returns true if it is now a favorite. */
export function toggleFavorite(gameId) {
  const favs = getFavorites();
  const on = !favs.has(gameId);
  on ? favs.add(gameId) : favs.delete(gameId);
  save('favorites', [...favs]);
  return on;
}

// ---------- feedback ----------
export function vibrate(pattern = 10) {
  if (!settings.vibration || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // avoid console errors
  navigator.vibrate(pattern);
}
let toastTimer;
export function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = msg;
  el.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-show'), Math.min(4500, Math.max(1800, msg.length * 60)));
}

// ---------- share ----------
export function shareHeader(gameName) {
  return `Gamuni ${gameName}`;
}
export async function share(text, url = PAGE_URL) {
  const full = `${text}\n${url}`;
  if (navigator.share) {
    try { await navigator.share({ text: full }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(full);
    toast('結果をコピーしました');
  } catch {
    toast('コピーできませんでした');
  }
}

// ---------- game shell ----------
/**
 * Wire the common game UI (mode switch, help, result sheet).
 * Expects the markup produced by games/_template (see meburyo/index.html).
 * @param {{onModeChange:(mode:'daily'|'free')=>void}} opts
 */
export function initShell({ onModeChange }) {
  const help = document.querySelector('dialog.help');
  let byPointer = false;
  document.querySelector('[data-action="help"]')?.addEventListener('click', (e) => { byPointer = e.detail > 0; help?.showModal(); });
  // Closing hands the focus back to the help button. After a click or tap drop it, or the next Space opens the help again instead of playing.
  help?.addEventListener('close', () => { if (byPointer && !help.open) document.activeElement?.blur(); }); // open: a late event of the last closing
  help?.querySelector('[data-action="close-help"]')?.addEventListener('click', () => help.close());
  // Several games listen for Space / Enter on the document: keys pressed in the help belong to the help.
  help?.addEventListener('keydown', (e) => e.stopPropagation());

  // Daily mode was removed: every game is a one-off play. Drop any leftover mode tabs.
  document.querySelectorAll('.mode-switch').forEach((el) => el.remove());
  const setMode = () => {
    closeResult();
    onModeChange('free');
  };

  // Beside the result: look at the finished board. The backdrop stays and the next tap brings the result back,
  // because most games can only be restarted from the sheet.
  document.querySelector('.sheet-backdrop')?.addEventListener('click', (e) => {
    if (e.currentTarget.dataset.dismiss) { closeResult(); return; }
    const peek = e.currentTarget.classList.toggle('is-peek');
    document.querySelector('.sheet')?.classList.toggle('is-open', !peek);
  });
  // showModal() focuses the closing button at the end of a long text and scrolls there: start from the top instead.
  document.querySelectorAll('dialog').forEach((d) => new MutationObserver(() => { if (d.open) d.scrollTop = 0; }).observe(d, { attributeFilter: ['open'] }));
  // A long press is a play action here, never a request for the browser's context menu.
  document.querySelector('.game-stage')?.addEventListener('contextmenu', (e) => e.preventDefault());

  // Show the help on the very first visit to each game.
  const seenKey = `seen:${location.pathname}`;
  if (!load(seenKey, false)) { save(seenKey, true); help?.showModal(); }

  watchLogs();
  addTitleSeal();
  setMode();
  return { setMode };
}

// Put the game's kanji seal (registry `mark`) in front of the bar title. Decorative only.
async function addTitleSeal() {
  const title = document.querySelector('.game-bar__title');
  const id = location.pathname.match(/.*\/games\/([^/]+)\//)?.[1];
  if (!title || !id || title.querySelector('.game-bar__seal')) return;
  try {
    const { GAMES } = await import(new URL('../../games/registry.js', import.meta.url).href);
    const mark = GAMES.find((g) => g.id === id)?.mark;
    if (!mark) return;
    const seal = document.createElement('span');
    seal.className = 'game-bar__seal';
    seal.setAttribute('aria-hidden', 'true');
    seal.textContent = mark;
    title.prepend(seal);
  } catch { /* offline without the registry cached: keep the plain title */ }
}

// Make every update of a game's `.log` line noticeable: flash it, and if it is scrolled
// out of view (tall layouts), repeat the message as a toast so feedback is never missed.
function watchLogs() {
  const logs = document.querySelectorAll('.game-stage .log');
  if (!logs.length || !('MutationObserver' in window)) return;
  const last = new WeakMap();
  let lastToast = 0;
  const obs = new MutationObserver((records) => {
    const t = records[0].target;
    const el = (t.nodeType === 1 ? t : t.parentElement)?.closest('.log');
    const text = el?.textContent.trim();
    if (!text || last.get(el) === text) return;
    last.set(el, text);
    el.classList.remove('log--flash');
    void el.offsetWidth; // restart the animation
    el.classList.add('log--flash');
    if (!el.offsetParent) return;
    const r = el.getBoundingClientRect();
    const st = el.closest('.game-stage').getBoundingClientRect();
    const hidden = r.bottom > Math.min(st.bottom, innerHeight) + 2 || r.top < Math.max(st.top, 0) - 2;
    if (hidden && Date.now() - lastToast > 1200) { lastToast = Date.now(); toast(text.length > 90 ? `${text.slice(0, 89)}…` : text); }
  });
  logs.forEach((el) => obs.observe(el, { childList: true, characterData: true, subtree: true }));
}

/**
 * @param {{title:string, score:string, sub?:string, shareText?:string, retryLabel?:string, onRetry?:()=>void, dismiss?:boolean}} r
 *   dismiss: a tap beside the sheet closes it for good (for games that go on after the result).
 */
export function showResult(r) {
  const sheet = document.querySelector('.sheet');
  sheet.querySelector('h2').textContent = r.title;
  const score = sheet.querySelector('.sheet__score');
  score.textContent = r.score;
  // Keep long scores on one line: about 6.5 full-width characters fit at the normal size.
  const width = [...String(r.score)].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? .5 : 1), 0);
  score.style.fontSize = width > 6.5 ? `${Math.max(1.5, 2.9 * 6.5 / width).toFixed(2)}rem` : '';
  sheet.querySelector('.sheet__sub').textContent = r.sub ?? '';
  const shareBox = sheet.querySelector('.sheet__share');
  shareBox.textContent = r.shareText ?? '';
  shareBox.hidden = !r.shareText;

  const shareBtn = sheet.querySelector('[data-action="share"]');
  shareBtn.hidden = !r.shareText;
  shareBtn.onclick = () => share(r.shareText);

  const retryBtn = sheet.querySelector('[data-action="retry"]');
  retryBtn.textContent = r.retryLabel ?? 'もう一回';
  retryBtn.onclick = () => { closeResult(); r.onRetry?.(); };

  sheet.classList.add('is-open');
  const backdrop = document.querySelector('.sheet-backdrop');
  backdrop.dataset.dismiss = r.dismiss ? '1' : '';
  backdrop.classList.remove('is-peek');
  backdrop.classList.add('is-open');
  window.dispatchEvent(new CustomEvent('gamuni:result')); // hook for ads.js
}
export function closeResult() {
  document.querySelector('.sheet')?.classList.remove('is-open');
  document.querySelector('.sheet-backdrop')?.classList.remove('is-open', 'is-peek');
}

// ---------- PWA ----------
export function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  // A game opened from a shared link loads before the worker exists. Ask for its files once more so that it works offline too.
  if (!navigator.serviceWorker.controller && location.pathname.includes('/games/')) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      new Set([location.href, ...performance.getEntriesByType('resource').map((r) => r.name)]).forEach((u) => fetch(u, { mode: 'no-cors' }).catch(() => {}));
    }, { once: true });
  }
  navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url)).catch(() => {});
}
