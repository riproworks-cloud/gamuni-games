// Every sound is synthesised here with WebAudio, so there is nothing to download and it works offline.
let ctx = null, out = null, noiseBuf = null, enabled = true;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  out = ctx.createGain();
  out.gain.value = enabled ? 0.8 : 0;
  const comp = ctx.createDynamicsCompressor();
  out.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Call inside a tap: browsers keep audio silent until the first one. */
export function unlock() {
  try { ensure()?.resume?.(); } catch { /* no audio on this device */ }
}
export function setSound(on) {
  enabled = on;
  if (out) out.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.02);
}
/** Stop the sound while the page is hidden or the game is paused. */
export function suspend(yes) {
  if (!ctx) return;
  try { yes ? ctx.suspend() : ctx.resume(); } catch { /* already closed */ }
}

const ready = () => enabled && ctx && ctx.state === 'running';

function tone(f, dur, { at = 0, to = f, type = 'sine', vol = 0.2, attack = 0.005, vib = 0 } = {}) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  if (vib) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 22; lg.gain.value = vib;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { at = 0, type = 'lowpass', f = 900, to = f, q = 0.8, vol = 0.2 } = {}) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, t);
  if (to !== f) b.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b).connect(g).connect(out);
  s.start(t, Math.random() * 0.5, dur + 0.02);
}
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

const FX = {
  /** size: 1 = Shiba, above 1 = bigger and lower. */
  bark(size = 1, n = 1) {
    for (let i = 0; i < n; i++) {
      const at = i * 0.17;
      tone(560 / size, 0.1, { at, to: 240 / size, type: 'sawtooth', vol: 0.13 });
      tone(840 / size, 0.07, { at, to: 420 / size, type: 'square', vol: 0.05 });
      noise(0.05, { at, type: 'bandpass', f: 1400 / size, vol: 0.12 });
    }
  },
  whine() { tone(720, 0.42, { to: 980, vol: 0.07, vib: 26 }); tone(980, 0.3, { at: 0.42, to: 620, vol: 0.06, vib: 20 }); },
  tremble(heat = 0) { tone(150 + heat * 170, 0.09, { type: 'square', vol: 0.05 + heat * 0.04, vib: 40 }); },
  drop() { tone(330, 0.12, { to: 110, vol: 0.2 }); },
  launch() { noise(0.14, { type: 'bandpass', f: 260, to: 560, q: 2.2, vol: 1.5 }); tone(130, 0.12, { to: 210, type: 'sawtooth', vol: 0.09 }); tone(480, 0.5, { at: 0.06, to: 1250, vol: 0.09 }); tone(1250, 0.5, { at: 0.56, to: 520, vol: 0.09 }); },
  burst() { for (let i = 0; i < 5; i++) { noise(0.1, { at: i * 0.055, type: 'bandpass', f: 240 + i * 60, to: 560, q: 2.2, vol: 1.3 }); tone(120 + i * 22, 0.09, { at: i * 0.055, to: 200, type: 'sawtooth', vol: 0.07 }); } },
  catch(combo = 1) {
    const k = Math.min(combo - 1, 6) * 2;
    noise(0.05, { type: 'bandpass', f: 2200, vol: 0.2 });
    [72, 76, 79].forEach((n, i) => tone(midi(n + k), 0.16, { at: 0.03 + i * 0.05, type: 'triangle', vol: 0.15 }));
  },
  guard() { noise(0.16, { f: 1100, to: 260, vol: 0.5 }); tone(190, 0.14, { to: 80, vol: 0.25 }); },
  umbrellaBreak() { noise(0.25, { type: 'highpass', f: 1800, vol: 0.2 }); [67, 63, 58].forEach((n, i) => tone(midi(n), 0.12, { at: i * 0.07, type: 'triangle', vol: 0.12 })); },
  hit() { noise(0.26, { f: 2200, to: 180, vol: 0.65 }); tone(240, 0.22, { to: 55, vol: 0.3 }); },
  splat() { noise(0.18, { f: 1300, to: 200, vol: 0.5 }); tone(170, 0.1, { to: 70, vol: 0.12 }); },
  slip() { tone(500, 0.28, { to: 1150, type: 'triangle', vol: 0.07 }); },
  scoop() { tone(420, 0.12, { to: 880, type: 'triangle', vol: 0.16 }); },
  dust(n = 1) { noise(0.05, { type: 'bandpass', f: 700, q: 4, vol: 0.4 }); for (let i = 0; i < Math.min(5, n + 2); i++) tone(midi(76 + [0, 3, 7, 12, 15][i]), 0.14, { at: 0.05 + i * 0.07, type: 'triangle', vol: 0.14 }); },
  bonk() { tone(430, 0.2, { to: 95, vol: 0.3 }); tone(1250, 0.12, { type: 'triangle', vol: 0.08 }); },
  clatter() { for (let i = 0; i < 4; i++) noise(0.05, { at: i * 0.06, type: 'bandpass', f: 900 + i * 260, q: 3, vol: 0.7 }); },
  fall() { tone(1050, 0.75, { to: 170, type: 'triangle', vol: 0.16 }); noise(0.2, { at: 0.72, f: 700, to: 120, vol: 0.4 }); },
  popOut() { tone(190, 0.16, { to: 920, type: 'triangle', vol: 0.2 }); noise(0.05, { at: 0.13, type: 'bandpass', f: 1500, vol: 0.3 }); },
  callReady() { tone(392, 0.34, { type: 'triangle', vol: 0.17, attack: 0.03 }); },
  callGo() { tone(587, 0.14, { type: 'triangle', vol: 0.22 }); },
  rally() { noise(0.2, { f: 500, to: 90, vol: 0.55 }); [60, 64, 67, 72].forEach((n) => tone(midi(n), 0.42, { type: 'triangle', vol: 0.1 })); },
  gripLow() { tone(880, 0.05, { type: 'square', vol: 0.065 }); },
  letGo() { tone(700, 0.35, { to: 210, type: 'triangle', vol: 0.16 }); },
  snap() { noise(0.06, { type: 'highpass', f: 2600, vol: 0.4 }); tone(980, 0.3, { to: 140, type: 'sawtooth', vol: 0.09 }); },
  grab() { noise(0.045, { type: 'bandpass', f: 2600, vol: 0.4 }); tone(660, 0.1, { at: 0.03, to: 990, type: 'triangle', vol: 0.13 }); },
  toss() { noise(0.2, { type: 'bandpass', f: 900, to: 2400, vol: 0.4 }); },
  bite() { [0, 0.13, 0.26].forEach((at) => noise(0.05, { at, type: 'bandpass', f: 1700, q: 2, vol: 0.32 })); tone(660, 0.2, { at: 0.34, to: 990, vol: 0.09 }); },
  pickup() { [79, 84].forEach((n, i) => tone(midi(n), 0.12, { at: i * 0.07, type: 'triangle', vol: 0.13 })); },
  splash() { noise(0.35, { type: 'bandpass', f: 1500, to: 500, q: 0.7, vol: 0.32 }); },
  zoomies() { tone(220, 0.55, { to: 880, type: 'sawtooth', vol: 0.08 }); this.bark(1, 3); },
  danger(level = 0) { tone(620 + level * 420, 0.07, { type: 'square', vol: 0.06 }); },
  checkpoint() { [72, 79, 84].forEach((n, i) => tone(midi(n), 0.18, { at: i * 0.08, type: 'triangle', vol: 0.13 })); },
  start() { [67, 67, 67].forEach((n, i) => tone(midi(n), 0.14, { at: i * 0.45, type: 'triangle', vol: 0.15 })); tone(midi(79), 0.4, { at: 1.35, type: 'triangle', vol: 0.17 }); },
  goal() { [[67, 0], [72, 0.12], [76, 0.24], [79, 0.36], [76, 0.54], [79, 0.66], [84, 0.78]].forEach(([n, at]) => { tone(midi(n), 0.3, { at, type: 'triangle', vol: 0.17 }); tone(midi(n - 12), 0.3, { at, vol: 0.1 }); }); },
  star(i = 0) { tone(midi(79 + i * 4), 0.5, { type: 'triangle', vol: 0.17 }); tone(midi(91 + i * 4), 0.35, { at: 0.02, vol: 0.06 }); },
  fail() { [[64, 0], [63, 0.22], [62, 0.44], [55, 0.72]].forEach(([n, at]) => tone(midi(n), 0.3, { at, type: 'triangle', vol: 0.15, vib: at > 0.5 ? 9 : 0 })); },
};

/** Play one effect by name. Does nothing until the first tap, or while the sound is off. */
export function play(name, ...args) {
  if (!ready()) return;
  try { FX[name](...args); } catch { /* one lost sound is not worth an error */ }
}

// ---------- music: a small strolling tune that hurries when the dog does ----------
const CHORDS = [[48, 64, 67, 72], [45, 60, 64, 69], [41, 60, 65, 69], [43, 59, 62, 67], [48, 64, 67, 72], [45, 60, 64, 69], [41, 60, 65, 69], [48, 64, 67, 72]];
const TUNE = [
  79, 0, 76, 79, 0, 84, 0, 0, 83, 0, 81, 0, 76, 0, 0, 0, 81, 0, 77, 81, 0, 84, 0, 81, 79, 0, 0, 0, 74, 0, 79, 0,
  79, 0, 76, 79, 0, 84, 0, 88, 86, 0, 84, 0, 81, 0, 0, 0, 81, 0, 84, 0, 83, 0, 86, 0, 84, 0, 0, 0, 79, 0, 72, 0,
];
let step = 0, nextAt = 0;
export function resetMusic() { step = 0; nextAt = 0; }
/** Call every frame. hurry: 0 = stroll, 1 = sprint, 2 = zoomies. */
export function tickMusic(hurry = 0) {
  if (!ready()) { nextAt = 0; return; }
  const now = ctx.currentTime;
  if (nextAt < now - 0.2) nextAt = now + 0.05;
  const eighth = [0.27, 0.215, 0.165][hurry], up = hurry === 2 ? 3 : 0;
  while (nextAt < now + 0.12) {
    const at = nextAt - now, s = step % 64, bar = CHORDS[s >> 3], beat = s % 8;
    if (beat === 0) tone(midi(bar[0] + up), 0.3, { at, type: 'triangle', vol: 0.16 });
    if (beat === 4) tone(midi(bar[0] + up - 5), 0.26, { at, type: 'triangle', vol: 0.13 });
    if (beat === 2 || beat === 6) for (let i = 1; i < 4; i++) tone(midi(bar[i] + up), 0.13, { at, type: 'triangle', vol: 0.035 });
    if (hurry && beat % 2 === 0) noise(0.03, { at, type: 'highpass', f: 5200, vol: 0.05 });
    if (hurry === 2 && (beat === 2 || beat === 6)) noise(0.08, { at, type: 'bandpass', f: 1800, vol: 0.09 });
    if (TUNE[s]) tone(midi(TUNE[s] - 12 + up), 0.2, { at, type: 'square', vol: 0.022, attack: 0.012 });
    nextAt += eighth * (beat % 2 ? 0.86 : 1.14); // a light swing
    step++;
  }
}
