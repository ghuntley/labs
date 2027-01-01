// One silhouette per axis so that no dimension relies on colour alone.
// Paths live in a 24×24 box.
export const GLYPHS = {
  arrow: 'M4 12h16M14 6l6 6-6 6',
  circle: 'M12 3a9 9 0 1 0 .01 0z',
  triangle: 'M12 3l10 17H2z',
  square: 'M4 4h16v16H4z',
  diamond: 'M12 2l10 10-10 10L2 12z',
  star: 'M12 2l3 6.6 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.2l1.4-7L2 9.4l7-.8z',
  moon: 'M15 2.5A10 10 0 1 0 21.5 16 8 8 0 0 1 15 2.5z',
  cross: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  hex: 'M12 2l9 5v10l-9 5-9-5V7z',
  ring: 'M12 2a10 10 0 1 0 .01 0zM12 8a4 4 0 1 1-.01 0z',
  drop: 'M12 2c4 6 8 9.5 8 14a8 8 0 0 1-16 0c0-4.5 4-8 8-14z',
  wave: 'M2 8c3-5 7-5 10 0s7 5 10 0v8c-3 5-7 5-10 0s-7-5-10 0z',
  hourglass: 'M4 3h16l-6 9 6 9H4l6-9z',
  eye: 'M1 12C5 5 8 4 12 4s7 1 11 8c-4 7-7 8-11 8s-7-1-11-8zm11-3.5a3.5 3.5 0 1 0 .01 0z',
  bolt: 'M14 1L4 14h6l-2 9 12-14h-7z',
};
export const glyphSVG = (g, cls = 'glyph') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${GLYPHS[g]}"/></svg>`;
const p2 = {};
export function drawGlyph(ctx, g, x, y, size) {
  const path = p2[g] ??= new Path2D(GLYPHS[g]);
  ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24); ctx.fill(path, 'evenodd'); ctx.restore();
}
