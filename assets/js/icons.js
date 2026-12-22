// Line icons drawn in the site's ink style (replaces emoji inside games).
// 24x24 viewBox, stroke = currentColor, so they follow the surrounding text color.
// Usage: el.innerHTML = icon('coin');  or  `${icon('fire')} 長押し`
//        drawIcon(ctx, 'heart', x, y, size, '#ff4f9a')  for canvas (default color: the theme's light text).

const P = {
  coin: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5.5"/><path d="M12 9.2v5.6"/>',
  gem: '<path d="M6.5 4.5h11l3.5 5-9 10-9-10z"/><path d="M3 9.5h18M9.5 4.5 8 9.5l4 10 4-10-1.5-5"/>',
  star: '<path d="m12 3.2 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z"/>',
  sparkle: '<path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z"/><path d="M19 15.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5z"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.9 3.3-5.8 3.8-10.3 2.6 1.5 4.1 4 4.3 6.4 1-.7 1.6-1.9 1.7-3.2 1.9 1.6 3.2 4.3 3.2 7.1 0 3.6-2.6 6.2-6.5 6.2z"/><path d="M12 21c-1.6 0-2.7-1.1-2.7-2.6 0-1.8 1.5-2.6 2.7-4.4 1.2 1.8 2.7 2.6 2.7 4.4 0 1.5-1.1 2.6-2.7 2.6z"/>',
  pencil: '<path d="M4 20l1-4.5L15.8 4.7a2 2 0 0 1 2.9 0l.6.6a2 2 0 0 1 0 2.9L8.5 19z"/><path d="M14 6.5l3.5 3.5M4 20l4.5-1"/>',
  bulb: '<path d="M9 17.5h6M9.8 20.5h4.4"/><path d="M8.6 14.5a6 6 0 1 1 6.8 0c-.6.5-.9 1.2-.9 2v1H9.5v-1c0-.8-.3-1.5-.9-2z"/>',
  clock: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M10 3h4"/>',
  spin: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M17.5 2.8 17.3 6l-3.2-.3"/><path d="M15.5 12a3.5 3.5 0 1 1-1.3-2.7"/>',
  dash: '<path d="M3 8h9M2 12h11M4 16h8"/><path d="M14 6l6 6-6 6"/>',
  sword: '<path d="M14.5 4H20v5.5L10 19.5 4.5 14z"/><path d="M7 11.5l5.5 5.5M3.5 20.5l3-3"/>',
  potion: '<path d="M9.5 3.5h5M10.5 3.5v4.2L5.8 15.5A3.6 3.6 0 0 0 9 21h6a3.6 3.6 0 0 0 3.2-5.5l-4.7-7.8V3.5"/><path d="M7.4 14h9.2"/>',
  trap: '<ellipse cx="12" cy="15" rx="8.5" ry="4"/><ellipse cx="12" cy="15.5" rx="4.5" ry="1.8"/><path d="M8 7l1.5 3M12 5.5V9M16 7l-1.5 3"/>',
  door: '<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17"/><path d="M14.5 12.5v1"/>',
  anger: '<path d="M9.5 3.5c0 3.5-2.5 6-6 6M14.5 3.5c0 3.5 2.5 6 6 6M9.5 20.5c0-3.5-2.5-6-6-6M14.5 20.5c0-3.5 2.5-6 6-6"/>',
  lantern: '<path d="M12 2v2M9 4h6M9 20h6M12 20v2"/><path d="M9 4.5C5.5 6 4.5 9 4.5 12s1 6 4.5 7.5h6c3.5-1.5 4.5-4.5 4.5-7.5s-1-6-4.5-7.5z"/><path d="M5 9.5h14M5 14.5h14"/>',
  person: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 21c0-4.4 3.1-7.5 7-7.5s7 3.1 7 7.5"/>',
  maru: '<circle cx="12" cy="12" r="8"/>',
  batsu: '<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>',
};

/** Inline SVG markup for an icon. `label` makes it announced; otherwise decorative. */
export function icon(name, { label, fill = false, cls = '' } = {}) {
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${P[name] ?? ''}</svg>`;
}

const cache = new Map();
/** Draw an icon on a 2D canvas, centered at (x, y). Returns false until the image has loaded. */
export function drawIcon(ctx, name, x, y, size, color = '#eeeaf6', fill = false) {
  const key = `${name}|${color}|${fill}`;
  let img = cache.get(key);
  if (!img) {
    img = new Image();
    const svg = icon(name, { fill }).replaceAll('currentColor', color)
      .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    cache.set(key, img);
  }
  if (!img.complete || !img.naturalWidth) return false;
  ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
  return true;
}
