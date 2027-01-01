// Perk and HUD glyphs as SVG path data on a 24×24 grid, shared by the DOM
// and the canvas-painted signs in the world.
export const ICONS = {
  wind: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5',
  spring: 'M7 3h10M6 21h12M8 6l8 2-8 3 8 3-8 3 8 2',
  magnet: 'M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z M8.5 12l2.5 2.5 4.5-5',
  bubble: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 10a4 4 0 0 1 4-3.5M15.5 14.5h.01',
  horn: 'M4 10v4h3l9 5V5l-9 5zM19 9a4 4 0 0 1 0 6M8 14l1 5h3l-1-4',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  feather: 'M20 4C11 4 6 9 6 18c9 0 14-5 14-14zM4 20L15 9',
  bolt: 'M13 2L5 13h6l-1 9 9-12h-6z',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  pause: 'M8 5v14M16 5v14',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  mute: 'M4 9h4l5-4v14l-5-4H4zM16.5 9.5l5 5M21.5 9.5l-5 5',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  flag: 'M5 21V4M5 4h12l-2.5 4L17 12H5',
  up: 'M12 20V5M5 11l7-7 7 7',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  smash: 'M12 2l2 6 5-3-2 6 5 1-5 2 3 5-6-2-2 5-2-5-6 2 3-5-5-2 5-1-2-6 5 3z',
  door: 'M6 21V3h12v18zM3 21h18M14.5 12h.01',
  wheel: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3.5 10.5L10 12M20.5 10.5L14 12M12 14v7',
  cheer: 'M4 20l4-12 8 8zM13 4v2M20 11h-2M18 6l-3 3M14 10l.01 0',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  cloud: 'M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 10a4 4 0 0 1 0 8z',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
export function drawIcon(g, n, x, y, size, color, lw = 2.4) {
  g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24);
  g.strokeStyle = color; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(ICONS[n])); g.restore();
}
