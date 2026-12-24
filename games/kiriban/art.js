// Pixel drawings of `kiriban`: everything is made of small rectangles, no image files.
// A figure stands on (x, y) = middle of its feet and looks to the right; flip turns it.
const tmp = document.createElement('canvas'); tmp.width = 44; tmp.height = 40;
const tx = tmp.getContext('2d');
const INK = '#191524';

function human(r, L, a) {
  const skin = '#f2c9a0', b = a.bob, up = a.act ? -3 : 0;
  r(-4, -4 + 0, 3, 4, INK); r(1, -4, 3, 4, INK);                     // legs
  r(-5, -11 + b, 10, 8, L.cloth); r(-5, -5 + b, 10, 1, INK); r(3, -11 + b, 2, 6, 'rgba(0,0,0,.18)');
  r(-5, -20 + b, 10, 9, skin); r(1, -16 + b, 1, 2, INK); r(4, -16 + b, 1, 2, INK);   // head
  if (L.hat !== 'bald') { r(-6, -21 + b, 11, 4, L.hair); r(-6, -18 + b, 4, 5, L.hair); }
  if (L.hat === 'bald') r(-3, -19 + b, 2, 1, '#fff');
  if (L.hat === 'cone') { r(-8, -21 + b, 16, 2, L.cloth); r(-5, -24 + b, 9, 3, L.cloth); r(-4, -27 + b, 5, 3, L.cloth); r(-6, -28 + b, 3, 2, '#ffd84a'); }
  if (L.hat === 'band') { r(-6, -18 + b, 11, 2, '#eeeaf6'); r(-9, -17 + b, 3, 2, '#eeeaf6'); }
  if (L.hat === 'helm') { r(-6, -22 + b, 12, 5, L.cloth); r(-6, -17 + b, 4, 5, L.cloth); r(-1, -25 + b, 2, 3, '#e0563f'); }
  if (L.hat === 'wild') { r(-8, -23 + b, 3, 6, L.hair); r(-3, -24 + b, 3, 4, L.hair); r(2, -23 + b, 3, 3, L.hair); r(0, -14 + b, 5, 1, '#8a7a9a'); }
  if (L.hat === 'hood') { r(-7, -22 + b, 12, 5, L.cloth); r(-7, -18 + b, 4, 8, L.cloth); }
  if (L.hat === 'top') { r(-7, -21 + b, 14, 2, INK); r(-5, -27 + b, 10, 6, INK); r(-5, -23 + b, 10, 1, L.cloth); }
  if (L.hat === 'cap') { r(-6, -22 + b, 11, 4, L.cloth); r(4, -19 + b, 5, 1, L.cloth); }
  if (L.hat === 'crown') { r(-5, -23 + b, 10, 3, '#ffd84a'); r(-5, -25 + b, 2, 2, '#ffd84a'); r(-1, -25 + b, 2, 2, '#ffd84a'); r(3, -25 + b, 2, 2, '#ffd84a'); }
  const h = -9 + b + up;
  r(4, h, 4, 3, skin);
  if (L.arm === 'sword') { r(8, h + 1, 3, 1, '#ffd84a'); r(9, h - 10, 2, 11, '#dfe6f4'); r(10, h - 10, 1, 11, '#fff'); }
  if (L.arm === 'knife') { r(8, h, 5, 2, '#dfe6f4'); r(12, h, 2, 1, '#fff'); }
  if (L.arm === 'staff') { r(8, h - 10, 2, 18, '#9a6a3c'); r(7, h - 13, 4, 4, '#5ef0ff'); }
  if (L.arm === 'axe') { r(8, h - 9, 2, 16, '#9a6a3c'); r(10, h - 10, 5, 7, '#c4cce0'); r(13, h - 10, 2, 7, '#fff'); }
  if (L.arm === 'shield') { r(6, h - 4, 6, 10, '#5a78c8'); r(8, h - 2, 2, 6, '#ffd84a'); }
  if (L.arm === 'flask') { r(9, h - 4, 2, 3, '#dfe6f4'); r(7, h - 1, 6, 5, '#b6ff5a'); }
  if (L.arm === 'dice') { r(8, h - 3, 7, 7, '#fff'); r(9, h - 2, 1, 1, '#e0563f'); r(11, h, 1, 1, '#e0563f'); r(13, h + 2, 1, 1, '#e0563f'); }
  if (L.arm === 'key') { r(8, h, 8, 2, '#ffd84a'); r(13, h + 2, 1, 2, '#ffd84a'); r(15, h + 2, 1, 2, '#ffd84a'); }
}
const MON = {
  kinoko(r, a) { const b = a.bob; r(-4, -8, 8, 8, '#f3e6cf'); r(0, -6, 1, 2, INK); r(3, -6, 1, 2, INK); r(-9, -14 + b, 18, 6, '#d8504a'); r(-7, -17 + b, 14, 3, '#d8504a'); r(-6, -13 + b, 3, 3, '#fff'); r(2, -16 + b, 3, 3, '#fff'); r(6, -11 + b, 2, 2, '#fff'); },
  hako(r, a) { const o = a.act ? 4 : 1 + a.bob; r(-9, -9, 18, 9, '#a5713c'); r(-9, -9, 18, 1, '#6e4522'); r(-9, -14 - o, 18, 5, '#c08a4c'); r(-8, -9 - o, 16, o, INK); r(1, -8 - o, 2, 2, '#ffd84a'); r(5, -8 - o, 2, 2, '#ffd84a'); r(-1, -7, 4, 4, '#ffd84a'); },
  obake(r, a) { const b = a.bob * 2 - 2; r(-7, -17 + b, 14, 14, '#dcd8f4'); r(-5, -20 + b, 10, 3, '#dcd8f4'); r(-7, -3 + b, 3, 2, '#dcd8f4'); r(-1, -3 + b, 3, 2, '#dcd8f4'); r(5, -3 + b, 2, 2, '#dcd8f4'); r(0, -14 + b, 2, 3, INK); r(4, -14 + b, 2, 3, INK); r(1, -9 + b, 4, 2, '#ff7ad6'); },
  tanuki(r, a) { const b = a.bob; r(-12, -7, 5, 5, '#6b4a30'); r(-7, -9 + b, 13, 9, '#9a6f48'); r(-2, -7 + b, 7, 6, '#e8cfa6'); r(-5, -18 + b, 12, 9, '#9a6f48'); r(-5, -21 + b, 3, 3, '#6b4a30'); r(4, -21 + b, 3, 3, '#6b4a30'); r(-1, -15 + b, 8, 3, '#4a3222'); r(1, -14 + b, 1, 1, '#fff'); r(5, -14 + b, 1, 1, '#fff'); r(7, -12 + b, 2, 2, INK); },
  mochi(r, a) { const b = a.bob; r(-10, -6 + b, 20, 6 - b, '#f7f4ff'); r(-7, -10 + b, 14, 4, '#f7f4ff'); r(-10, -1, 20, 1, '#c9c3dc'); r(1, -6 + b, 1, 2, INK); r(5, -6 + b, 1, 2, INK); r(-3, -13 + b, 6, 3, '#ffa04d'); r(0, -14 + b, 2, 1, '#8bff7a'); },
  counter(r, a, n) {
    const b = a.bob; r(-8, -4, 4, 4, INK); r(4, -4, 4, 4, INK); r(-17, -25 + b, 34, 21, '#c9c3dc'); r(-16, -24 + b, 32, 19, '#6a6388'); r(-15, -15 + b, 30, 9, '#0c0b12');
    r(-2, -22 + b, 3, 4, a.act ? '#ff5a68' : '#ffd84a'); r(7, -22 + b, 3, 4, a.act ? '#ff5a68' : '#ffd84a');
    const s = String(n).padStart(6, '0').slice(-6); [...s].forEach((c, i) => digit(r, +c, -14 + i * 5, -14 + b));
  },
};
const SEG = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
function digit(r, d, x, y) {
  const s = SEG[d], c = '#ff5a68';
  if (+s[0]) r(x, y, 4, 1, c); if (+s[1]) r(x, y, 1, 4, c); if (+s[2]) r(x + 3, y, 1, 4, c); if (+s[3]) r(x, y + 3, 4, 1, c); if (+s[4]) r(x, y + 3, 1, 4, c); if (+s[5]) r(x + 3, y + 3, 1, 4, c); if (+s[6]) r(x, y + 6, 4, 1, c);
}
const HAIR = ['#8a5a34', '#d8b04a', '#3a3350', '#c8433a', '#e8e4f4', '#5a9a6a'], CLOTH = ['#4d86e8', '#e0563f', '#58b86a', '#a04fc0', '#e8a23c', '#22b894', '#d84f8a', '#6a7390'];
const HATS = ['', 'cone', 'band', 'helm', 'wild', 'hood', 'top', ''], ARMS = ['sword', 'staff', 'knife', 'axe', 'shield', 'flask'];
export const lookOf = (n) => ({ hair: HAIR[n % 6], cloth: CLOTH[(n >> 3) % 8], hat: HATS[(n >> 6) % 8], arm: ARMS[(n >> 9) % 6] });

/** Draw one figure. o: {art, look, n, bob, act, flash, flip, tilt (0..1 fallen)} */
export function figure(ctx, x, y, o) {
  const a = { bob: o.bob ?? 0, act: o.act };
  tx.clearRect(0, 0, 44, 40);
  const r = (px, py, w, h, c) => { tx.fillStyle = c; tx.fillRect(px + 20, py + 38, w, h); };
  if (o.art === 'human') human(r, o.look, a); else MON[o.art](r, a, o.n);
  if (o.flash) { tx.globalCompositeOperation = 'source-atop'; tx.fillStyle = o.flash; tx.fillRect(0, 0, 44, 40); tx.globalCompositeOperation = 'source-over'; }
  ctx.save(); ctx.translate(Math.round(x), Math.round(y));
  if (o.flip) ctx.scale(-1, 1);
  if (o.tilt) { ctx.globalAlpha = 1 - o.tilt * .5; ctx.rotate(-Math.PI / 2 * o.tilt); }
  ctx.drawImage(tmp, -20, -38); ctx.restore();
}

export function room(ctx, w, h, r, { throne, kiri }) {
  const hue = kiri ? 330 : (250 + r * 47) % 360, f = h - 17;
  ctx.fillStyle = `hsl(${hue} 30% 13%)`; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = `hsl(${hue} 30% 17%)`; for (let x = 4; x < w; x += 18) ctx.fillRect(x, 6, 10, f - 14);   // wall panels
  ctx.fillStyle = `hsl(${hue} 40% 26%)`; ctx.fillRect(0, f - 5, w, 1);
  ctx.fillStyle = `hsl(${hue} 22% 22%)`; ctx.fillRect(0, f, w, h - f);
  ctx.fillStyle = `hsl(${hue} 22% 27%)`; for (let i = 0; i < w; i += 16) ctx.fillRect(i, f + 5, 8, 1), ctx.fillRect(i + 8, f + 10, 8, 1);
  if (throne) {   // the champion's seat
    const c = Math.round(w / 2);
    ctx.fillStyle = '#7a2440'; ctx.fillRect(c - 16, f + 2, 32, h - f - 2);
    ctx.fillStyle = '#ffd84a'; ctx.fillRect(c - 9, f - 24, 18, 26); ctx.fillRect(c - 11, f - 27, 3, 4); ctx.fillRect(c - 1, f - 28, 3, 4); ctx.fillRect(c + 8, f - 27, 3, 4);
    ctx.fillStyle = '#b8325a'; ctx.fillRect(c - 7, f - 22, 14, 15); ctx.fillStyle = '#d84a74'; ctx.fillRect(c - 9, f - 7, 18, 5);
  }
}
