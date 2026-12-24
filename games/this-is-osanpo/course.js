// Where the walks go. x: metres right of the middle of the road (the walkable half width is 4.2), d: metres walked.
// Each course shows one new thing at a time, on an empty piece of road first.
const hole = (d, x, blind = false, r = .82) => ({ type: 'hole', d, x, r, blind });
const pole = (d, x) => ({ type: 'pole', d, x });
const post = (d, x) => ({ type: 'post', d, x });
const barricade = (d, x) => ({ type: 'barricade', d, x });
const bin = (d, x) => ({ type: 'bin', d, x });
const hurdle = (d, x) => ({ type: 'hurdle', d, x });
const cones = (d, xs) => xs.map((x, i) => ({ type: 'cone', d: d + (i % 2) * .5, x }));
const puddle = (d, len = 3) => ({ type: 'puddle', d, len });
const grate = (d) => ({ type: 'grate', d, len: 1.4 });
const treat = (d, x) => ({ type: 'treat', d, x });
const dustbox = (d, x) => ({ type: 'dustbox', d, x });

export const STAGES = {
  morning: {
    no: 1, name: '住宅街の朝さんぽ', short: '朝さんぽ', blurb: '公園まで、まっすぐな道。柴犬は、水たまりの前でがんこになる。',
    breed: 'shiba', length: 232, limit: 130, par: 84, march: .8, firstSprint: 12, sight: 206,
    checkpoints: [66, 146],
    shots: ['drop', 'lob', 'lob', 'drop', 'lob', 'lob', 'drop', 'lob', 'lob'],
    items: [
      ...cones(15, [2.2, 2.9]), pole(23, -2.7), treat(30, 1.4),
      hole(39, 2.3), dustbox(45, 3.8), post(51, -1), puddle(61),
      hole(80, -.9, true), treat(90, -1.8), pole(97, 2.5), barricade(103, -2.1), dustbox(110, -3.8),
      hole(118, 3.2, true), ...cones(126, [-1.6, -.8, 0]), puddle(136, 3.4),
      pole(154, -1.2), post(159, 2), hole(167, -3.2, true), treat(174, 2.2), bin(179, -1.6), bin(181, -.6),
      hole(189, -2.4), hole(190, 2.4), dustbox(198, 3.8),
      ...cones(213, [-2.4, -1.2, 0, 1.2, 2.4]), hurdle(219, 1.4), bin(222, -1.4),
    ],
  },
  evening: {
    no: 2, name: 'いそぎ足の夕方', short: '夕方', blurb: '相手はセントバーナード。ふんばっても、ほとんど止まらない。',
    breed: 'bernard', length: 246, limit: 130, par: 98, march: 1.05, firstSprint: 7, sight: 222, poop: .043,
    checkpoints: [84, 164],
    items: [
      pole(16, 1.4), ...cones(21, [-2.6, -1.8, -1]), hole(30, -1.4), hurdle(36, 1.6), treat(40, -2.4), grate(47),
      dustbox(53, -3.8), hole(60, .8, true), post(67, -1.8), post(68, 1.8), bin(75, .2),
      barricade(92, 1.9), hole(98, -3.2, true), treat(105, 2.6), pole(110, -.4), puddle(119, 3.6), dustbox(126, 3.8),
      hole(134, 2.2), hole(139, -.8, true), hurdle(147, -1.6), hurdle(148, 1.2), treat(155, 0),
      pole(172, 2.1), pole(176, -2.1), hole(184, 3.2, true), grate(193), bin(199, 1.8), bin(200, 2.6), dustbox(204, -3.8),
      hole(210, -2.3), barricade(214, 1.8), ...cones(230, [-2, -1, 0, 1, 2]), hurdle(235, -1.4), bin(238, 1.2),
    ],
  },
  rain: {
    no: 3, name: '雨あがりの通学路', short: '雨あがり', blurb: 'サモエドは、すぐに走りだす。水たまりのたびに、立ち止まる。',
    breed: 'samoyed', length: 250, limit: 130, par: 94, march: 1, firstSprint: 5, sight: 226, poop: .045,
    checkpoints: [82, 163],
    items: [
      puddle(20, 2.6), pole(28, -1.6), hole(36, 1.6), treat(42, -1.2), ...cones(48, [1, 1.8, 2.6]), hole(56, -.6, true), dustbox(62, 3.8),
      puddle(70, 3.4), post(90, .8), hole(97, 3.2, true), hole(98, -2.6), treat(105, .2), pole(111, 2.4), barricade(116, -1.6),
      puddle(125, 3), dustbox(131, -3.8), hole(139, .4, true), bin(146, -2), post(151, 1.6), treat(157, -2.2),
      hole(176, -3.2, true), pole(182, 1.2), puddle(191, 4), hurdle(200, -1.2), hole(207, 1.8), hole(208, -1.8), dustbox(214, 3.8),
      ...cones(233, [-2.2, -1.1, 0, 1.1, 2.2]), bin(238, 1.4), bin(240, -1.2),
    ],
  },
  endless: {
    no: '', name: '∞ラン', short: '∞ラン', blurb: '終わりのない道。進むほど、せかされる。',
    breed: 'golden', length: Infinity, limit: 0, par: 0, march: .8, firstSprint: 8,
  },
};
export const TILE = 24;

/** One 24 m piece of the endless road. The dog always has a way through at least two lanes wide. `dogX`: where the dog is while it is laid. */
export function endlessTile(index, r, dogX = 0) {
  const out = [], d0 = index * TILE, hard = Math.min(1, d0 / 700);
  if (index % 2 === 1) out.push(dustbox(d0 + 3 + r() * 16, r() < .5 ? -3.8 : 3.8));
  if (index === 0) return out;
  const lanes = [-3, -1.5, 0, 1.5, 3];
  const step = 9.5 - hard * 3.6; // metres between rows
  for (let d = d0 + 1.5 + r() * 2; d < d0 + TILE - 1.5; d += step * (.85 + r() * .3)) {
    const k = r(); let at = Math.floor(r() * 5), x = lanes[at] + (r() - .5) * .5;
    if (k < .3 + hard * .1) {
      const blind = r() < .4 * Math.min(1, (index - 1) / 3) + hard * .25; // the first ones are seen by the dog
      if (blind && r() < .4) { x = Math.max(-3.3, Math.min(3.3, dogX)); at = Math.round(x / 1.5) + 2; } // on the line of the dog: staying on one side is no way through
      out.push(hole(d, x, blind));
      if (hard > .3 && r() < hard * .55) { const other = (at + 2 + Math.floor(r() * 2)) % 5; if (Math.abs(other - at) > 1) out.push(r() < .5 ? pole(d + .4, lanes[other]) : hole(d + .6, lanes[other])); }
    } else if (k < .42) out.push(r() < .5 ? puddle(d, 2.6 + r()) : grate(d));
    else if (k < .55) out.push(...cones(d, lanes.slice(Math.min(2, at), Math.min(2, at) + 3).map((v) => v * .8)));
    else if (k < .68) out.push(pole(d, x));
    else if (k < .76) out.push(post(d, x));
    else if (k < .84) out.push(barricade(d, x * .8));
    else if (k < .92) out.push(bin(d, x), ...(r() < .5 ? [bin(d + .9, x * .6)] : []));
    else out.push(hurdle(d, x * .8));
  }
  if (r() < .62) { // somewhere free of obstacles
    const x = (r() - .5) * 5, d = d0 + 4 + r() * 16;
    if (!out.some((o) => Math.abs(o.d - d) < 2 && Math.abs(o.x - x) < 1.6)) out.push(treat(d, x));
  }
  return out;
}
