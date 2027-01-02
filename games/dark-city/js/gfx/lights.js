// Practical lights. Any number may be declared. Each frame the most important are chosen:
// a few that ask for shadows take the fixed pool of shadow-casting lights, the rest go into a
// table read by every lit shader through a grid of clusters laid over the view.

export const GOBOS = { none: 0, blinds: 1, venetian: 1, window: 2, panes: 2, bars: 3, grille: 3, arch: 4, leaves: 5, dapple: 5, fan: 6, spiral: 7, slats: 1 };

// Pure helpers, kept free of three.js so that they can be tested in Node.

const h1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; };

// Brightness multiplier of a flickering lamp. `amount` 0..1 or a style name.
// Changes stay below `maxHz` so that nothing strobes.
export function flicker(amount, t, seed, depth = 0.35, maxHz = 3) {
  if (!amount) return 1;
  const style = typeof amount === 'string' ? amount : 'lamp', k = typeof amount === 'number' ? Math.min(1, amount) : amount === true ? 0.6 : 0.8;
  const s = seed * 17.31, hz = Math.min(maxHz, 3);
  if (style === 'fire' || style === 'candle') {
    const n = vn(t * hz * 0.9 + s) * 0.65 + vn(t * hz * 0.37 + s * 2) * 0.35;
    return 1 - depth * k * (style === 'fire' ? 1.3 : 0.7) * n;
  }
  if (style === 'pulse') return 1 - depth * k * (0.5 + 0.5 * Math.sin(t * 2.2 + s));
  if (style === 'buzz' || style === 'neon') return 1 - depth * 0.35 * k * vn(t * hz + s);
  // a failing lamp: mostly steady, now and then a stutter
  const gate = vn(t * 0.45 + s);
  const on = Math.min(1, Math.max(0, (gate - 0.55) / 0.15));
  const dip = vn(t * hz + s * 3.1);
  return 1 - Math.min(0.9, depth * 2 * k) * on * Math.min(1, Math.max(0, (dip - 0.35) * 2.5)) - 0.04 * k * vn(t * 1.3 + s);
}

// How much a light matters to this view.
export function importance(l, dist, inView, live, hyst = 1.25) {
  const reach = Math.max(0, dist - l.range * 0.5);
  let s = (l.intensity * Math.min(l.range, 40)) / (4 + reach * reach * 0.25 + reach);
  s *= 1 + (l.priority || 0) * 4;
  if (l.priority < 0) s = (l.intensity * Math.min(l.range, 40)) / (4 + reach * reach * 0.25 + reach) / (1 - l.priority * 4);
  if (!inView) s *= 0.05;
  if (l.flash) s *= 50;
  return live ? s * hyst : s;
}

// Envelope of a flash: instant rise, smooth fall.
export const flashK = (age, dur) => (age < 0 || age >= dur ? 0 : (1 - age / dur) ** 2);

// Limits full-screen flashes to `perS` a second. Returns a function (value, time) -> allowed value.
export function flashLimiter(perS = 3) {
  const starts = []; let prev = 0, held = false, out = 0;
  return (v, t) => {
    while (starts.length && (t - starts[0] > 1 || t < starts[0])) starts.shift();
    if (v > 0.1 && prev <= 0.1) {
      if (starts.length >= perS) held = true; else { held = false; starts.push(t); }
    }
    if (v <= 0.1) held = false;
    prev = v;
    out = held ? Math.min(v, 0.1) : v;
    return out;
  };
}

// Cluster grid over a view frustum.
export class Clusters {
  constructor(nx, ny, nz, per, max, extra = 0) {
    Object.assign(this, { nx, ny, nz, per, max });
    this.texels = Math.ceil(per / 4);
    this.cells = nx * ny * nz;
    this.W = 256;
    this.rows = Math.ceil(this.cells * this.texels / this.W);
    this.head = 4;
    this.ext = this.head + this.rows; // rows after the grid, for the renderer's own use
    this.total = this.ext + extra;
    this.data = new Float32Array(this.W * 4 * this.total);
    this.count = new Uint8Array(this.cells);
    this.near = 0.5; this.far = 160;
  }
  slice(z) { return Math.max(0, Math.min(this.nz - 1, Math.floor(Math.log(Math.max(z, this.near) / this.near) / Math.log(this.far / this.near) * this.nz))); }
  sliceZ(i) { return this.near * Math.pow(this.far / this.near, i / this.nz); }
  clear() { this.count.fill(0); this.data.fill(-1, this.W * 4 * this.head, this.W * 4 * this.ext); }
  put(cell, idx) {
    const c = this.count[cell]; if (c >= this.per) return;
    this.count[cell] = c + 1;
    this.data[this.W * 4 * this.head + cell * this.texels * 4 + c] = idx;
  }
  // Inserts light `idx` whose bounding sphere is at view-space (x, y, z<0 ahead) with radius r.
  // tx, ty: tangents of the half field of view.
  insert(idx, x, y, z, r, tx, ty) {
    const d = -z;
    if (d + r < 0) return;
    const s0 = this.slice(d - r), s1 = this.slice(d + r);
    for (let s = s0; s <= s1; s++) {
      const za = s === 0 ? 0.01 : this.sliceZ(s), zb = s === this.nz - 1 ? 1e5 : this.sliceZ(s + 1);
      // extent of the sphere inside this slab
      const zc = Math.min(zb, Math.max(za, d)), dz = zc - d, rr = Math.sqrt(Math.max(0, r * r - dz * dz));
      const zn = Math.max(0.01, Math.max(za, d - r)), zf = Math.min(zb, d + r);
      const span = (c, t, n) => {
        const lo = c - rr, hi = c + rr;
        const a = Math.min(lo / zn, lo / zf) / t, b = Math.max(hi / zn, hi / zf) / t;
        return [Math.floor((a * 0.5 + 0.5) * n), Math.floor((b * 0.5 + 0.5) * n)];
      };
      let [i0, i1] = span(x, tx, this.nx), [j0, j1] = span(y, ty, this.ny);
      if (i1 < 0 || j1 < 0 || i0 >= this.nx || j0 >= this.ny) continue;
      i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(this.nx - 1, i1); j1 = Math.min(this.ny - 1, j1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.put((s * this.ny + j) * this.nx + i, idx);
    }
  }
  fillAll(n) { for (let c = 0; c < this.cells; c++) for (let i = 0; i < Math.min(n, this.per); i++) this.put(c, i); }
}

// Recasts the colour of a practical lamp for a look, keeping its brightness.
// `cast` pulls incandescent colours (r > g > b, moderately saturated) toward `to`; pure neon hues are left alone.
// `tint` then multiplies everything.
// `cool` does the same for bluish and near-white lamps toward `coolTo`; `tame` drains some of the
// saturation from strongly coloured lamps, which the print never held at full strength.
export function castLamp(r, g, b, cast, to, tint, out = [0, 0, 0], cool = 0, coolTo = to, tame = 0) {
  const lum = (x, y, z) => x * 0.2126 + y * 0.7152 + z * 0.0722;
  const pull = (w, c) => { if (w <= 0) return; const l0 = lum(r, g, b), s = l0 / (lum(c[0], c[1], c[2]) || 1); r += (c[0] * s - r) * w; g += (c[1] * s - g) * w; b += (c[2] * s - b) * w; };
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx > 0) {
    const sat = 1 - mn / mx;
    if (tame > 0 && sat > 0.6) { const l = lum(r, g, b), w = tame * Math.min(1, (sat - 0.6) / 0.3); r += (l - r) * w; g += (l - g) * w; b += (l - b) * w; }
    if (cast > 0 && r > g && g >= b) pull(cast * Math.min(1, Math.max(0, (g / r - 0.15) / 0.2)) * Math.min(1, Math.max(0, (0.95 - b / r) / 0.3)), to);
    if (cool > 0) {
      const blue = Math.min(1, Math.max(0, (Math.max(g, b) - r) / mx / 0.15)) * Math.min(1, Math.max(0, (b / Math.max(g, 1e-4) - 0.5) / 0.3));
      const pale = Math.min(1, Math.max(0, (0.45 - sat) / 0.2));
      pull(cool * Math.max(blue, pale), coolTo);
    }
  }
  out[0] = r * tint[0]; out[1] = g * tint[1]; out[2] = b * tint[2];
  return out;
}

// A lamp an act hung beside the lens to light faces, from before the renderer did that itself.
// Such lamps follow the camera, cast no shadow and add nothing to the air or the bounce.
export function isFaceFill(o) {
  if (o.rig !== undefined) return !!o.rig;
  if (o.keep || o.shadow || o.gobo) return false;
  return !!o.dynamic && o.bounce === false && o.haze === 0 && (o.priority || 0) >= 2 && (o.range ?? o.distance ?? 10) <= 8;
}
