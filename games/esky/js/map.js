// The backyard: a 9x14 lawn (portrait). In landscape it's drawn transposed.
import { GNOME, MOWER } from "./sprites.js";

export const T = 16; // Pixels per tile.
export const COLS = 9, ROWS = 14;

// Waypoints at tile centres; pests walk them in order to the Esky.
const WAY = [[1, -1.5], [1, 2], [7, 2], [7, 5], [1, 5], [1, 8], [7, 8], [7, 11], [4, 11], [4, 13]].map(([x, y]) => [x + 0.5, y + 0.5]);
export const ESKY_AT = WAY[WAY.length - 1];

const segs = [];
let total = 0;
for (let i = 1; i < WAY.length; i++) {
  const [ax, ay] = WAY[i - 1], [bx, by] = WAY[i], len = Math.hypot(bx - ax, by - ay);
  segs.push({ ax, ay, dx: (bx - ax) / len, dy: (by - ay) / len, len, at: total });
  total += len;
}
export const PATH_LEN = total;

export function pathAt(d, out) {
  let s = segs[segs.length - 1];
  for (const sg of segs) if (d < sg.at + sg.len) { s = sg; break; }
  const u = Math.min(d - s.at, s.len);
  out.x = s.ax + s.dx * u;
  out.y = s.ay + s.dy * u;
  out.dx = s.dx;
  out.dy = s.dy;
  return out;
}

// Tile kinds: 0 lawn, 1 path, 2 decor (no building).
export const tiles = new Uint8Array(COLS * ROWS);
for (const s of segs) {
  for (let u = 0; u <= s.len; u += 0.25) {
    const x = Math.floor(s.ax + s.dx * u), y = Math.floor(s.ay + s.dy * u);
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) tiles[y * COLS + x] = 1;
  }
}
export const DECOR = [
  { kind: "pool", x: 4, y: 0, w: 2, h: 2 },
  { kind: "gnome", x: 0, y: 10, w: 1, h: 1 },
  { kind: "mower", x: 8, y: 13, w: 1, h: 1 },
];
for (const d of DECOR) for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) tiles[y * COLS + x] = 2;

export const tileAt = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS ? 2 : tiles[y * COLS + x]);

// Seeded noise so the lawn doesn't shimmer between redraws.
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Paints the whole buffer: margins, lawn, path, decor. `scr(x, y)` maps tile
// coords to buffer pixels (and handles the landscape transpose).
export function paintBackground(g, bw, bh, scr, land) {
  // Margins: the neighbour's unmowed grass, darker.
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const h = hash(x, y);
    g.fillStyle = h < 0.08 ? "#1e5a3c" : h > 0.94 ? "#2f8a4f" : "#226b45";
    g.fillRect(x, y, 1, 1);
  }
  const [x0, y0] = scr(0, 0), [x1, y1] = scr(COLS, ROWS);
  const mx = Math.min(x0, x1), my = Math.min(y0, y1), mw = Math.abs(x1 - x0), mh = Math.abs(y1 - y0);
  // Paling fence around the yard.
  g.fillStyle = "#5d3a1a";
  g.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
  for (let i = -4; i < mw + 4; i += 3) {
    g.fillStyle = i % 2 ? "#8b5a2b" : "#a0693a";
    g.fillRect(mx + i, my - 4, 2, 3);
    g.fillRect(mx + i, my + mh + 1, 2, 3);
  }
  for (let i = -4; i < mh + 4; i += 3) {
    g.fillStyle = i % 2 ? "#8b5a2b" : "#a0693a";
    g.fillRect(mx - 4, my + i, 3, 2);
    g.fillRect(mx + mw + 1, my + i, 3, 2);
  }
  // Lawn with mowing stripes, the mark of a bloke who cares.
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const [px, py] = scr(tx, ty);
    const stripe = (Math.floor(ty / 2) % 2) === 0;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const h = hash(px + x + 999, py + y);
      let col = stripe ? "#4cbb5f" : "#3fa856";
      if (h < 0.1) col = stripe ? "#5fcf6c" : "#52bd63";
      else if (h > 0.95) col = "#2e8a48";
      g.fillStyle = col;
      g.fillRect(px + x, py + y, 1, 1);
    }
    const h = hash(tx, ty);
    if (tileAt(tx, ty) === 0 && h < 0.3) {
      g.fillStyle = h < 0.1 ? "#ffcd75" : h < 0.2 ? "#f4f4f4" : "#ffaacc";
      g.fillRect(px + 3 + Math.floor(h * 90) % 10, py + 4 + Math.floor(h * 300) % 9, 1, 1);
      g.fillStyle = "#a7f070";
      g.fillRect(px + 9 - Math.floor(h * 50) % 6, py + 11, 1, 1);
    }
  }
  // Path: a sandy track worn by generations of pests.
  const pathTile = (tx, ty) => (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS ? tiles[ty * COLS + tx] === 1 : tx === 1 && ty < 0);
  for (let ty = -12; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    if (!pathTile(tx, ty)) continue;
    const [px, py] = scr(tx, ty);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      // Edges in map space so the transposed view gets the same borders.
      const [mxp, myp] = land ? [y, x] : [x, y];
      const edge = (mxp < 2 && !pathTile(tx - 1, ty)) || (mxp > 13 && !pathTile(tx + 1, ty)) ||
        (myp < 2 && !pathTile(tx, ty - 1)) || (myp > 13 && !pathTile(tx, ty + 1));
      const h = hash(px + x, py + y + 77);
      g.fillStyle = edge ? (h < 0.5 ? "#8b5a2b" : "#9c6a38") : h < 0.07 ? "#b58a55" : h > 0.93 ? "#f2dcaa" : "#e0bf85";
      g.fillRect(px + x, py + y, 1, 1);
    }
    const h = hash(tx * 7, ty * 3);
    g.fillStyle = "#94b0c2";
    g.fillRect(px + 4 + Math.floor(h * 8), py + 5 + Math.floor(h * 70) % 7, 1, 1);
  }
  // Decor.
  for (const d of DECOR) {
    const [px, py] = scr(d.x, d.y);
    const w = (land ? d.h : d.w) * T, h = (land ? d.w : d.h) * T;
    if (d.kind === "pool") {
      // Clam-shell kiddie pool.
      const cx = px + w / 2, cy = py + h / 2;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const r = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2);
        if (r > 14.5) continue;
        g.fillStyle = r > 12.5 ? "#1a1c2c" : r > 10.5 ? "#41a6f6" : (hash(x, y) < 0.08 ? "#f4f4f4" : r < 5 ? "#73eff7" : "#5fc8f0");
        g.fillRect(px + x, py + y, 1, 1);
      }
      g.fillStyle = "#ffcd75";
      g.fillRect(cx + 3, cy - 5, 3, 2);
      g.fillRect(cx + 4, cy - 6, 1, 4);
    } else {
      const s = d.kind === "gnome" ? GNOME : MOWER;
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(px + (T - s.width) / 2, py + T - 3, s.width, 2);
      g.drawImage(s, px + Math.floor((T - s.width) / 2), py + T - 2 - s.height);
    }
  }
}
