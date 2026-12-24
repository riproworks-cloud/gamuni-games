// The two canvas pictures: the shop and the road where materials are gathered.
// Both are drawn at half the CSS size (1 art pixel = 2 CSS px) and laid out from W and H, so any phone width stays crisp.
import { sprite, shade, person } from './art.js';

export const KEEPER = { head: 'bandana', m: '#f7f4ff', M: '#c3c0d6', a: '#ff4f9a', A: '#b02a6a', h: '#5d3a22', H: '#3a2314' };

const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
function ramp(stops, t) {
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return stops[stops.length - 1][1];
}
const SKY = [[0, '#8fd0f4'], [0.45, '#f2b26a'], [0.75, '#8a4f8e'], [1, '#1b2350']];
// Repeatable noise, so planks and trees stay put between frames.
const noise = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const GLYPHS = {
  dots: ['.......', '.......', '.......', 'kk.kk.kk', 'kk.kk.kk'],
  what: ['.kkkk.', 'kk..kk', '...kk.', '..kk..', '......', '..kk..'],
  wow: ['kk', 'kk', 'kk', 'kk', '..', 'kk'],
  note: ['..kkkk', '..k..k', '..k..k', 'kkk.kk', 'kkk.kk'],
};

function box(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function flip(c, img, x, y, left) {
  if (!left) { c.drawImage(img, Math.round(x), Math.round(y)); return; }
  c.save(); c.translate(Math.round(x) + img.width, Math.round(y)); c.scale(-1, 1); c.drawImage(img, 0, 0); c.restore();
}
function glow(c, x, y, r, color, power) {
  const g = c.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = power; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
}
/** Speech bubble whose tail points at (x, y). `what` is a glyph name or the id of a picture in ART. */
function bubble(c, x, y, what, W) {
  const glyph = GLYPHS[what], img = glyph ? null : sprite(what);
  const w = (glyph ? glyph[0].length : img.width) + 6, h = (glyph ? 6 : img.height) + 5;
  const bx = Math.max(1, Math.min(W - w - 1, Math.round(x - w / 2))), by = Math.max(1, Math.round(y - h - 3));
  box(c, bx + 1, by, w - 2, h, '#120f1a'); box(c, bx, by + 1, w, h - 2, '#120f1a');
  box(c, bx + 1, by + 1, w - 2, h - 2, '#f7f4ff');
  box(c, x - 2, by + h - 1, 4, 1, '#f7f4ff'); box(c, x - 1, by + h, 2, 1, '#f7f4ff'); box(c, x - 2, by + h, 1, 1, '#120f1a'); box(c, x + 1, by + h, 1, 1, '#120f1a'); box(c, x - 1, by + h + 1, 2, 1, '#120f1a');
  if (img) { c.drawImage(img, bx + 3, by + 2); return; }
  c.fillStyle = '#120f1a';
  glyph.forEach((line, r) => [...line].forEach((ch, i) => { if (ch === 'k') c.fillRect(bx + 3 + i, by + 2 + r + (6 - glyph.length >> 1), 1, 1); }));
}

/** Where people stand: door, along the shelf, till. Shared with the walking code in index.html. */
export const spots = (W) => ({ door: 9, shelf: [44, 62, 80, 98, 114], till: W - 66 });

/**
 * @param {CanvasRenderingContext2D} c
 * @param {{t:number, light:number, slots:number, shelf:{id:string,n:number}[], people:{look:object,x:number,left:boolean,step:number,lift?:number,bubble?:string}[], deco:number, still?:boolean}} sc
 */
export function drawShop(c, W, H, sc) {
  const fy = H - 20, d = sc.deco || 0, flick = sc.still ? 0.9 : 0.85 + 0.1 * Math.sin(sc.t * 7) + 0.05 * Math.sin(sc.t * 13);
  // wall
  box(c, 0, 0, W, fy, ['#2a2238', '#2a2238', '#33254a', '#33254a', '#3b2a4e', '#432c4c', '#4c2f4a'][Math.min(6, d)]);
  for (let x = 0; x < W; x += 12) box(c, x, 0, 1, fy, 'rgba(0,0,0,.2)');
  box(c, 0, fy - 5, W, 5, 'rgba(0,0,0,.18)');
  if (d >= 2) for (let x = 6; x < W; x += 12) for (let y = 5 + (x / 12 % 2) * 6; y < fy - 8; y += 12) box(c, x, y, 1, 1, 'rgba(255,216,74,.35)');
  // floor
  box(c, 0, fy, W, H - fy, '#4d3427');
  for (let y = fy + 4, r = 0; y < H; y += 5, r++) { box(c, 0, y, W, 1, '#3d291f'); for (let x = 10 + noise(r) * 30; x < W; x += 38) box(c, x, y - 4, 1, 4, '#3d291f'); }
  if (d >= 1) { box(c, 26, H - 11, W - 80, 9, '#8f2a45'); box(c, 26, H - 10, W - 80, 1, '#ffd84a'); box(c, 26, H - 4, W - 80, 1, '#ffd84a'); }

  // door: the sky outside tells the time
  const sky = ramp(SKY, sc.light);
  box(c, 4, fy - 36, 24, 38, '#6b4429'); box(c, 5, fy - 37, 22, 1, '#94613a'); box(c, 7, fy - 33, 18, 35, sky);
  if (sc.light > 0.7) for (let i = 0; i < 5; i++) box(c, 8 + noise(i) * 15, fy - 31 + noise(i + 9) * 12, 1, 1, '#f7f4ff');
  box(c, 7, fy - 9, 18, 5, mix('#4f9a52', '#1a2438', sc.light)); box(c, 7, fy - 4, 18, 6, mix('#c9a26a', '#3a3040', sc.light));

  // shelf
  const x0 = 36, w = 94, top = fy - 45;
  box(c, x0 - 2, top - 2, w + 4, 45, d >= 6 ? '#d99a2b' : '#6b4429'); box(c, x0, top, w, 41, '#33201a');
  for (let r = 0; r < 2; r++) { const y = top + 19 + r * 21; box(c, x0, y, w, 2, '#a06a40'); box(c, x0, y + 2, w, 1, '#1f130f'); }
  for (let i = 0; i < Math.min(10, sc.slots); i++) {
    const x = x0 + 3 + (i % 5) * 18, y = top + 3 + Math.floor(i / 5) * 21, g = sc.shelf[i];
    if (!g) { box(c, x + 5, y + 15, 6, 1, '#6b4429'); continue; }
    c.drawImage(g.n > 0 ? sprite(g.id) : shade(g.id), x, y);
    for (let k = 0; k < Math.min(6, g.n); k++) box(c, x + 2 + k * 2, y + 17, 1, 1, '#ffd84a');
  }

  // sign: a sword and a bottle (no room for it next to the shelf on the narrowest phones)
  const sx = W - 41, sy = Math.max(1, fy - 50);
  if (sx > x0 + w + 2) {
    box(c, sx, sy, 36, 20, '#120f1a'); box(c, sx + 1, sy + 1, 34, 18, '#6b4429'); box(c, sx + 2, sy + 2, 32, 16, '#33201a');
    c.drawImage(sprite('ken'), sx + 2, sy + 2); c.drawImage(sprite('kizu'), sx + 18, sy + 1);
  }

  // lamps
  const lamp = (x) => { box(c, x, 0, 1, 4, '#120f1a'); box(c, x - 3, 4, 7, 1, '#d99a2b'); box(c, x - 2, 5, 5, 6, '#fff1a8'); box(c, x - 1, 6, 3, 4, '#ffd84a'); box(c, x - 3, 11, 7, 1, '#d99a2b'); glow(c, x, 9, 54, 'rgba(255,176,86,1)', 0.3 * flick); };
  lamp(31);
  if (d >= 3) lamp(W - 50);
  if (d >= 4) { const x = W - 10, y = fy - 28; box(c, x, y, 9, 16, '#5c3a9c'); box(c, x, y, 9, 2, '#ffd84a'); box(c, x + 3, y + 5, 3, 7, '#ffd84a'); box(c, x + 2, y + 7, 5, 2, '#ffd84a'); box(c, x, y + 16, 3, 3, '#5c3a9c'); box(c, x + 6, y + 16, 3, 3, '#5c3a9c'); }
  if (d >= 5) { const x = W - 57; box(c, x, fy - 6, 8, 8, '#b0532f'); box(c, x - 1, fy - 7, 10, 2, '#d0693c'); for (let i = 0; i < 9; i++) box(c, x - 2 + noise(i) * 10, fy - 18 + noise(i + 5) * 11, 3, 3, i % 2 ? '#7be36a' : '#2f8a4a'); }

  // keeper behind the counter
  const cx = W - 46;
  flip(c, person(KEEPER, 0), W - 30, fy - 27 + (sc.still ? 0 : Math.round(Math.sin(sc.t * 2) * 0.6)), true);
  box(c, cx, fy - 5, 46, H - fy + 5, '#6b4429'); box(c, cx - 2, fy - 7, 48, 3, '#b98350'); box(c, cx - 2, fy - 4, 48, 1, '#3a2618');
  for (let x = cx + 8; x < W; x += 13) box(c, x, fy - 2, 1, H - fy + 2, '#543420');
  box(c, cx + 4, fy - 9, 7, 2, '#d99a2b'); box(c, cx + 5, fy - 10, 2, 1, '#ffd84a'); box(c, cx + 8, fy - 10, 2, 1, '#ffd84a');

  // customers
  for (const p of sc.people) {
    const y = H - 26 - (p.lift || 0);
    box(c, p.x + 3, H - 3, 10, 1, 'rgba(0,0,0,.35)');
    flip(c, person(p.look, p.step), p.x, y, p.left);
  }
  for (const p of sc.people) if (p.bubble) bubble(c, Math.round(p.x) + 8, H - (p.look.small ? 24 : p.look.head === 'wizard' || p.look.head === 'feather' ? 27 : 23), p.bubble, W);
  // evening outside dims the room a little
  if (sc.light > 0.5) box(c, 0, 0, W, H, `rgba(12,8,30,${((sc.light - 0.5) * 0.3).toFixed(3)})`);
}

const LANDS = {
  hill: { sky: ['#5fb4e6', '#a6dcf4'], far: '#4f9a6a', near: '#2f7a4a', soil: '#8a6a3a', dark: '#6b4f2a', kind: 'tree' },
  mine: { sky: ['#1d1a2a', '#2c273c'], far: '#3a3450', near: '#4a4260', soil: '#5a4c48', dark: '#3f3533', kind: 'rock' },
  swamp: { sky: ['#4f6f78', '#8aa6a0'], far: '#4a6a62', near: '#33504a', soil: '#4a5a3a', dark: '#35432b', kind: 'reed' },
  moon: { sky: ['#141a3c', '#2a3470'], far: '#36407a', near: '#4a5494', soil: '#4a4a72', dark: '#363658', kind: 'rock', moon: true },
  valley: { sky: ['#7a3a3a', '#e08a4a'], far: '#8a4a3a', near: '#6a342c', soil: '#7a4a34', dark: '#58331f', kind: 'spire' },
  peak: { sky: ['#6a9ae0', '#d6ecff'], far: '#b8d2f0', near: '#8fb0dc', soil: '#dfeaf8', dark: '#b4c8e4', kind: 'spire' },
  maze: { sky: ['#0c0a16', '#1a1430'], far: '#241c40', near: '#33285a', soil: '#2c2440', dark: '#1f1930', kind: 'pillar' },
};

/**
 * @param {{t:number, land:string, step:number, walk:number, spots:{id:string,kind:string}[], foe?:string, hurt?:number, still?:boolean}} sc
 *   walk: 0..1 while moving on to the next step (the scenery slides), 1 when standing.
 */
export function drawTrail(c, W, H, sc) {
  c.imageSmoothingEnabled = false;
  const L = LANDS[sc.land] || LANDS.hill, fy = H - 18, off = (sc.step + sc.walk) * 46;
  for (let i = 0; i < 6; i++) box(c, 0, i * fy / 6, W, fy / 6 + 1, mix(L.sky[0], L.sky[1], i / 5));
  if (L.moon) { box(c, W - 40, 8, 12, 12, '#fff3b0'); box(c, W - 41, 10, 14, 8, '#fff3b0'); glow(c, W - 34, 14, 40, 'rgba(255,240,170,1)', 0.25); }
  const layer = (speed, color, height, seed) => {
    const o = off * speed;
    for (let i = Math.floor(o / 22) - 1; i * 22 - o < W + 22; i++) {
      const x = i * 22 - o + noise(i + seed) * 10, h = height * (0.6 + noise(i * 3 + seed) * 0.6), y = fy - h;
      if (L.kind === 'tree') { box(c, x + 6, y + h * 0.5, 3, h * 0.5, mix(color, '#3a2314', 0.6)); box(c, x + 1, y + 4, 13, h * 0.55, color); box(c, x + 3, y, 9, 6, color); }
      else if (L.kind === 'reed') { for (let k = 0; k < 4; k++) box(c, x + k * 5, y + noise(i + k) * 8, 2, h, color); }
      else if (L.kind === 'pillar') { box(c, x, 0, 9, fy, color); box(c, x - 2, fy - 4, 13, 4, color); box(c, x - 2, 0, 13, 4, color); }
      else if (L.kind === 'spire') { for (let k = 0; k < h; k += 2) box(c, x + 9 - k / h * 9, y + k, 2 + k / h * 18, 2, color); }
      else { box(c, x, y + h * 0.35, 20, h * 0.65, color); box(c, x + 4, y + h * 0.1, 12, h * 0.4, color); }
    }
  };
  layer(0.35, L.far, fy * 0.7, 3); layer(0.8, L.near, fy * 0.42, 17);
  box(c, 0, fy, W, H - fy, L.soil); box(c, 0, fy, W, 2, mix(L.soil, '#ffffff', 0.18));
  for (let i = Math.floor(off / 9) - 1; i * 9 - off < W; i++) box(c, i * 9 - off + noise(i) * 6, fy + 4 + noise(i + 50) * 11, 3, 1, L.dark);

  if (!sc.foe && sc.walk >= 1) sc.spots.forEach((s, i) => {
    const x = Math.round(W * (0.36 + i * 0.24)), y = fy + 3;
    if (s.kind === 'bush') { box(c, x - 9, y - 9, 19, 9, '#2f8a4a'); box(c, x - 6, y - 12, 13, 4, '#2f8a4a'); box(c, x - 6, y - 11, 5, 2, '#7be36a'); box(c, x + 2, y - 7, 5, 2, '#7be36a'); }
    else if (s.kind === 'rock') { box(c, x - 10, y - 7, 20, 7, '#6a6680'); box(c, x - 7, y - 10, 13, 4, '#85829e'); box(c, x - 5, y - 10, 5, 1, '#c3c0d6'); }
    else { box(c, x - 8, y - 5, 16, 5, '#4c3a7a'); glow(c, x, y - 8, 20, 'rgba(255,216,74,1)', sc.still ? 0.5 : 0.4 + 0.15 * Math.sin(sc.t * 4 + i)); }
    c.drawImage(sprite(s.id), x - 8, y - 27 + (sc.still ? 0 : Math.round(Math.sin(sc.t * 3 + i) * 1)));
  });
  if (sc.foe) {
    const big = sprite(sc.foe), s = sc.foe === 'dragon' ? 3 : 2;
    box(c, W * 0.62, fy + 4, big.width * s, 2, 'rgba(0,0,0,.35)');
    c.drawImage(big, Math.round(W * 0.62), Math.round(fy + 6 - big.height * s + (sc.still ? 0 : Math.sin(sc.t * 5) * 1.5)), big.width * s, big.height * s);
  }
  const moving = sc.walk < 1;
  box(c, 14 + 3, H - 5, 10, 1, 'rgba(0,0,0,.35)');
  c.drawImage(person(KEEPER, moving && !sc.still ? Math.floor(sc.t * 8) % 2 : 0), 14, H - 28);
  box(c, 12, H - 14, 5, 7, '#94613a'); box(c, 12, H - 15, 5, 1, '#d09a60');
  if (sc.hurt) box(c, 0, 0, W, H, `rgba(255,60,80,${(0.35 * sc.hurt).toFixed(3)})`);
  // the day goes by: each step is a little darker
  if (sc.dusk) box(c, 0, 0, W, H, `rgba(20,8,48,${(sc.dusk * 0.45).toFixed(3)})`);
}
