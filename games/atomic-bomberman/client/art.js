// Loads baked atlases and recolours the bomber sheet per player.
import { ATLAS } from './atlas.js';

export const COLORS = [
  { name: 'White', hex: '#e6e8f2', ui: '#f4f4ff', mark: '●' },
  { name: 'Black', hex: '#3a3a48', ui: '#9a9ab0', mark: '■' },
  { name: 'Red', hex: '#f0302c', ui: '#ff5a50', mark: '▲' },
  { name: 'Blue', hex: '#2f6cff', ui: '#5c94ff', mark: '◆' },
  { name: 'Green', hex: '#2ec24a', ui: '#4ee06a', mark: '★' },
  { name: 'Yellow', hex: '#ffd21e', ui: '#ffdc40', mark: '✚' },
  { name: 'Cyan', hex: '#22d0e8', ui: '#4ae0f4', mark: '♥' },
  { name: 'Pink', hex: '#ff6ec0', ui: '#ff8ad0', mark: '☾' },
  { name: 'Orange', hex: '#ff8a1c', ui: '#ffa040', mark: '♠' },
  { name: 'Purple', hex: '#9a4cf0', ui: '#b880ff', mark: '♣' },
];

export const ITEM_INFO = {
  bomb: { name: 'Extra Bomb', tip: 'Drop one more bomb at a time.', bg: '#3d7bff' },
  flame: { name: 'Flame', tip: 'Blasts reach one cell further.', bg: '#ffcf3a' },
  gold: { name: 'Golden Flame', tip: 'Blasts reach across the whole arena.', bg: '#c8321e' },
  skate: { name: 'Skates', tip: 'Run faster.', bg: '#3ad0c0' },
  kick: { name: 'Kick', tip: 'Walk into a bomb to kick it. Action stops it.', bg: '#8ee04a' },
  punch: { name: 'Boxing Glove', tip: 'Action punches the bomb ahead three cells.', bg: '#ffd84a' },
  glove: { name: 'Power Glove', tip: 'Hold Bomb on your own bomb to lift it. Release to throw.', bg: '#ffb0d8' },
  line: { name: 'Line Bomb', tip: 'Press Bomb again on your bomb to lay a whole row.', bg: '#ff9a3a' },
  jelly: { name: 'Jelly Bomb', tip: 'Kicked and thrown bombs bounce around.', bg: '#c8a0ff' },
  trigger: { name: 'Detonator', tip: 'Action sets off your oldest bomb.', bg: '#7ad8ff' },
  random: { name: 'Mystery', tip: 'Any power-up at all.', bg: '#b05cff' },
  disease: { name: 'Disease', tip: 'A curse. Touch rivals to pass it on.', bg: '#6a3aa8' },
  plague: { name: 'Super Disease', tip: 'Three curses at once.', bg: '#3a1a4a' },
};
export const SICK_INFO = {
  slow: 'Sluggish', fast: 'Zoomies', blocked: 'No bombs', leak: 'Leaky bombs', fizzle: 'Tiny flame',
  hyper: 'Hyper leak', shortfuse: 'Short fuse', swap: 'Swapped!', reverse: 'Reversed',
};

export const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
};
const load = src => new Promise((ok, no) => {
  const i = new Image();
  i.onload = () => ok(i); i.onerror = () => no(new Error(`Could not load ${src}`));
  i.src = new URL(`../assets/${src}`, import.meta.url).href;
});
const index = sheet => Object.fromEntries(sheet.frames.map((n, i) => [n, [(i % sheet.cols) * sheet.w, Math.floor(i / sheet.cols) * sheet.h]]));

export const art = { ready: false, sheets: {}, bgs: {}, bomberAt: index(ATLAS.bomber), propAt: index(ATLAS.props), tileAt: ATLAS.tiles ? index(ATLAS.tiles) : {} };
let base = null;

export async function loadArt() {
  const [bomber, props, tiles] = await Promise.all([load('bomber.webp'), load('props.webp'), load('tiles.webp')]);
  art.props = props; art.tiles = tiles;
  const B = ATLAS.bomber, h = B.rows * B.h;
  const c = canvas(bomber.width, h * 2), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bomber, 0, 0);
  base = { w: bomber.width, h, col: x.getImageData(0, 0, bomber.width, h).data, mask: x.getImageData(0, h, bomber.width, h).data };
  art.icons = {};
  for (const k of Object.keys(ITEM_INFO)) art.icons[k] = makeIcon(k);
  art.ready = true;
}
export function loadBg(id) {
  return (art.bgs[id] ??= Object.assign(load(`${id}.webp`).then(img => (art.bgs[id].img = img)), {}));
}

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// Recoloured copy of the bomber sheet. mode: 'color' | 'char' | 'flash' | 'ice' | 'sick'
export function bomberSheet(hex, mode = 'color') {
  const key = mode === 'color' ? hex : mode;
  if (art.sheets[key]) return art.sheets[key];
  const { w, h, col, mask } = base;
  const c = canvas(w, h), x = c.getContext('2d'), out = x.createImageData(w, h), o = out.data;
  const [r, g, b] = rgb(hex);
  const dark = (r + g + b) / 3 < 80;
  for (let i = 0; i < col.length; i += 4) {
    const a = col[i + 3];
    if (!a) continue;
    o[i + 3] = a;
    const l = col[i] / 255;
    if (mode === 'color') {
      const m = mask[i] / 255;
      if (m < 0.02) { o[i] = col[i]; o[i + 1] = col[i + 1]; o[i + 2] = col[i + 2]; continue; }
      const sh = (l / 0.8) ** 1.25, spec = Math.max(0, l - 0.86) * (dark ? 900 : 1100);
      const lift = dark ? 18 * sh : 0;
      o[i] = col[i] * (1 - m) + Math.min(255, r * sh + spec + lift) * m;
      o[i + 1] = col[i + 1] * (1 - m) + Math.min(255, g * sh + spec + lift) * m;
      o[i + 2] = col[i + 2] * (1 - m) + Math.min(255, b * sh + spec + lift) * m;
    } else {
      const L = (col[i] * 0.3 + col[i + 1] * 0.59 + col[i + 2] * 0.11) / 255;
      if (mode === 'flash') { o[i] = o[i + 1] = o[i + 2] = 255; }
      else if (mode === 'char') { o[i] = 20 + L * 60; o[i + 1] = 16 + L * 48; o[i + 2] = 16 + L * 44; }
      else if (mode === 'ice') { o[i] = 90 + L * 150; o[i + 1] = 170 + L * 85; o[i + 2] = 230 + L * 25; }
      else if (mode === 'sick') { o[i] = L * 150; o[i + 1] = 80 + L * 175; o[i + 2] = L * 90; }
    }
  }
  x.putImageData(out, 0, 0);
  return (art.sheets[key] = c);
}

export function drawFrame(ctx, sheet, name, x, y, scale) {
  const B = ATLAS.bomber, f = art.bomberAt[name] ?? art.bomberAt.idle_d;
  ctx.drawImage(sheet, f[0], f[1], B.w, B.h, x - B.ax * scale, y - B.ay * scale, B.w * scale, B.h * scale);
}
export function drawProp(ctx, name, x, y, size) {
  const f = art.propAt[name], P = ATLAS.props;
  if (f) ctx.drawImage(art.props, f[0], f[1], P.w, P.h, x - size / 2, y - size / 2, size, size);
}
export function drawTile(ctx, name, x, y, cell) {
  const T = ATLAS.tiles, f = art.tileAt[name];
  if (!f) return;
  const s = cell / T.unit;
  ctx.drawImage(art.tiles, f[0], f[1], T.w, T.h, x - T.ax * s, y - T.ay * s, T.w * s, T.h * s);
}

export function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function shade(hex, k) {
  const [r, g, b] = rgb(hex).map(v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))));
  return `rgb(${r},${g},${b})`;
}
export { shade };

// Glossy bevelled power-up panel.
function makeIcon(k) {
  const S = 96, c = canvas(S, S), x = c.getContext('2d'), bg = ITEM_INFO[k].bg;
  const curse = k === 'disease' || k === 'plague';
  rrect(x, 4, 4, 88, 88, curse ? 30 : 16);
  x.fillStyle = '#1a1030'; x.fill();
  const g = x.createLinearGradient(0, 8, 0, 88);
  g.addColorStop(0, shade(bg, 0.55)); g.addColorStop(0.5, bg); g.addColorStop(1, shade(bg, -0.45));
  rrect(x, 8, 8, 80, 80, curse ? 26 : 12); x.fillStyle = g; x.fill();
  const g2 = x.createRadialGradient(48, 44, 4, 48, 48, 44);
  g2.addColorStop(0, shade(bg, 0.7)); g2.addColorStop(1, shade(bg, -0.1));
  rrect(x, 14, 14, 68, 68, curse ? 22 : 8); x.fillStyle = g2; x.fill();
  x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 4; x.shadowOffsetY = 3;
  drawProp(x, 'i_' + k, 48, 48, 74); x.restore();
  x.fillStyle = 'rgba(255,255,255,.35)';
  rrect(x, 14, 11, 68, 12, 6); x.fill();
  return c;
}

const urls = new Map();
export function iconURL(k) {
  if (!art.ready) return '';
  if (!urls.has(k)) urls.set(k, art.icons[k].toDataURL());
  return urls.get(k);
}
export function portraitURL(color, frame = 'idle_d') {
  if (!art.ready) return '';
  const key = `p${color}${frame}`;
  if (!urls.has(key)) {
    const c = canvas(96, 96), x = c.getContext('2d');
    drawFrame(x, bomberSheet(COLORS[color].hex), frame, 48, 128, 1.45);
    urls.set(key, c.toDataURL());
  }
  return urls.get(key);
}
export function propURL(name) {
  if (!art.ready) return '';
  if (!urls.has(name)) { const c = canvas(96, 96); drawProp(c.getContext('2d'), name, 48, 48, 96); urls.set(name, c.toDataURL()); }
  return urls.get(name);
}
