// Bakes the plateau: lit regolith, cliff walls dropping into the void, ore beds and old circuitry.
import { N, VOID, GROUND, ROCK, CORE, hash2, noise, rng } from './map.js';
import { ITEMS, I } from './data.js';
import { mk, fbm, rgb, spr, clamp } from './gfx.js';

export const MARGIN = 3, DEPTH = 7; // tiles of skirt around and below the map

const ORE_BED = { iron: '#5d6c8c', copper: '#6e4a3e', carbon: '#1c1a26', quartz: '#7fa6c4', star: '#6e5a3a' };

export function bakeTerrain(map, ppu) {
  const W = N + MARGIN * 2, H = N + MARGIN * 2 + DEPTH;
  const cv = mk(W * ppu, H * ppu), c = cv.getContext('2d');
  const solid = (x, y) => x >= 0 && y >= 0 && x < N && y < N && map.ground[y * N + x] !== VOID;

  // ---- smooth occupancy field
  const F = 4, FW = W * F, FH = (N + MARGIN * 2) * F;
  let field = new Float32Array(FW * FH);
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) field[j * FW + i] = solid(Math.floor(i / F) - MARGIN, Math.floor(j / F) - MARGIN) ? 1 : 0;
  for (let pass = 0; pass < 2; pass++) {
    const o = new Float32Array(field.length);
    for (let j = 1; j < FH - 1; j++) for (let i = 1; i < FW - 1; i++) {
      let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += field[(j + b) * FW + i + a];
      o[j * FW + i] = s / 9;
    }
    field = o;
  }
  const sample = (u, v) => { // u,v in field-space tiles (with margin)
    const x = clamp(u * F - 0.5, 0, FW - 1.001), y = clamp(v * F - 0.5, 0, FH - 1.001), i = x | 0, j = y | 0, tx = x - i, ty = y - j, k = j * FW + i;
    return (field[k] * (1 - tx) + field[k + 1] * tx) * (1 - ty) + (field[k + FW] * (1 - tx) + field[k + FW + 1] * tx) * ty;
  };

  // ---- low-res colour + height, then upsample
  const T = 256, n1 = fbm(11 + map.variant, T, 6, 4), n2 = fbm(31, T, 5, 8), n3 = fbm(57, T, 4, 16);
  const tex = (n, u, v, s) => {
    const x = u * s + 4096, y = v * s + 4096, i = x | 0, j = y | 0, fx = x - i, fy = y - j;
    const a = (j & 255) * T, b = ((j + 1) & 255) * T, i0 = i & 255, i1 = (i + 1) & 255;
    return (n[a + i0] * (1 - fx) + n[a + i1] * fx) * (1 - fy) + (n[b + i0] * (1 - fx) + n[b + i1] * fx) * fy;
  };
  const R = Math.min(ppu, 16); // texels per tile for the colour pass
  const cw = W * R, ch = (N + MARGIN * 2) * R;
  const col = mk(cw, ch), cc = col.getContext('2d'), im = cc.createImageData(cw, ch);
  const hgt = new Float32Array(cw * ch), msk = new Float32Array(cw * ch);
  const beds = ITEMS.slice(0, 5).map(it => rgb(ORE_BED[it.id]));
  // ore influence
  const oreAt = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? map.ore[y * N + x] : -1);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const u = (i + 0.5) / R, v = (j + 0.5) / R;
    let f = sample(u, v);
    if (f <= 0.01) continue;
    const e = tex(n3, u, v, 9) - 0.5;
    f = f + e * 0.35 * (1 - Math.abs(f - 0.5));
    msk[j * cw + i] = f;
    const big = tex(n1, u, v, 3.2), mid = tex(n2, u, v, 7), fine = tex(n3, u + 40, v, 22);
    const crack = Math.abs(tex(n2, u + 90, v + 30, 5) - 0.5);
    // broad terraces give the plain some geology without implying blocked ground
    const ter = big * 7, step = (Math.floor(ter) + clamp((ter % 1) * 3 - 1.6, 0, 1)) / 7;
    hgt[j * cw + i] = step * 2.2 + mid * 0.8 + fine * 0.22 - clamp(1 - crack / 0.02, 0, 1) * 0.12 + Math.min(f, 0.9) * 1.5;
  }
  const base1 = [50, 56, 80], base2 = [88, 80, 100], moss = [38, 88, 92], dust = [112, 88, 92];
  for (let j = 1; j < ch - 1; j++) for (let i = 1; i < cw - 1; i++) {
    const k = j * cw + i, f = msk[k];
    if (f < 0.42) continue;
    const u = (i + 0.5) / R, v = (j + 0.5) / R, x = u - MARGIN, y = v - MARGIN;
    const a = clamp((f - 0.45) * 10, 0, 1);
    const t1 = clamp((tex(n1, u + 100, v + 50, 3.5) - 0.3) * 2.5, 0, 1), t2 = clamp((tex(n1, u + 20, v + 160, 5) - 0.52) * 5, 0, 1) * 0.75;
    const t3 = clamp((tex(n2, u + 150, v + 150, 4) - 0.55) * 4, 0, 1) * 0.5;
    const shade = clamp(1 + ((hgt[k] - hgt[k - cw - 1]) * 4.2 * R) / 16, 0.68, 1.4);
    let r = base1[0] + (base2[0] - base1[0]) * t1, g = base1[1] + (base2[1] - base1[1]) * t1, b = base1[2] + (base2[2] - base1[2]) * t1;
    r += (moss[0] - r) * t2; g += (moss[1] - g) * t2; b += (moss[2] - b) * t2;
    r += (dust[0] - r) * t3; g += (dust[1] - g) * t3; b += (dust[2] - b) * t3;
    // ore staining
    const wob = (tex(n3, u, v, 30) - 0.5) * 1.1;
    const o = oreAt(Math.floor(x + wob), Math.floor(y - wob));
    if (o >= 0) {
      const bc = beds[o], s = 0.5 + (tex(n3, u, v + 99, 40) - 0.5) * 0.8;
      r += (bc[0] - r) * s; g += (bc[1] - g) * s; b += (bc[2] - b) * s;
    }
    const grain = 0.9 + tex(n3, u, v, 60) * 0.2;
    const rim = f < 0.62 ? 1.18 : 1;
    const dc = Math.hypot(x - 32, y - 32), vig = 1.08 - dc * 0.006;
    const m = shade * grain * rim * vig;
    im.data[k * 4] = r * m; im.data[k * 4 + 1] = g * m; im.data[k * 4 + 2] = b * m; im.data[k * 4 + 3] = a * 255;
  }
  cc.putImageData(im, 0, 0);

  // ---- cliff walls: extrude each column downward from its lowest solid texel runs
  c.setTransform(1, 0, 0, 1, 0, 0);
  const sc = ppu / R;
  const wall = mk(cw, H * R), wc = wall.getContext('2d'), wi = wc.createImageData(cw, H * R);
  // How far each land texel is from open void on either side, so the underside tapers inward.
  const span = new Float32Array(cw * ch), lim = 6 * R;
  for (let j = 0; j < ch; j++) {
    let d = 0;
    for (let i = 0; i < cw; i++) { const k = j * cw + i; d = msk[k] >= 0.5 ? Math.min(lim, d + 1) : 0; span[k] = d; }
    d = 0;
    for (let i = cw - 1; i >= 0; i--) { const k = j * cw + i; d = msk[k] >= 0.5 ? Math.min(lim, d + 1) : 0; if (d < span[k]) span[k] = d; }
  }
  for (let i = 0; i < cw; i++) {
    const u = i / R;
    const colN = noise(u * 1.3, 0.5, 5), cellW = u * 1.1 + noise(u * 0.5, 9, 1) * 2, colF = hash2(Math.floor(cellW), 1, 7), inCol = cellW % 1;
    const full = (1.8 + noise(u * 0.18, 3.5, 8) * 4.5 + colF * 1.1 - Math.abs(inCol - 0.5) * 1.0) * R;
    let run = -1, wide = 0, len = full;
    for (let j = 0; j < H * R; j++) {
      const inside = j < ch && msk[j * cw + i] >= 0.5;
      if (inside) { run = 0; wide = Math.max(wide * 0.995, span[j * cw + i]); continue; }
      if (run < 0) continue;
      if (run === 0) { len = Math.min(full, 0.7 * R + wide * 1.5 + colF * 0.3 * R); wide = 0; }
      run++;
      if (run > len) { run = -1; continue; }
      const t = run / len, k = (j * cw + i) * 4;
      const strata = 0.9 + 0.1 * Math.sin(run / R * 5 + colF * 9) + (tex(n3, u, j / R, 30) - 0.5) * 0.3;
      const facet = (inCol < 0.45 ? 1.12 : inCol < 0.92 ? 0.8 : 0.62) * (0.85 + colF * 0.3) * (0.85 + colN * 0.3);
      const lip = run < R * 0.25 ? 0.6 : 1;
      const l = facet * strata * lip * (1 - t * 0.7);
      wi.data[k] = 66 * l + 26 * t * t; wi.data[k + 1] = 60 * l + 14 * t * t; wi.data[k + 2] = 92 * l + 60 * t * t;
      wi.data[k + 3] = 255 * clamp((1 - t) * 3, 0, 1);
    }
  }
  wc.putImageData(wi, 0, 0);
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  c.drawImage(wall, 0, 0, cw * sc, H * R * sc);
  c.drawImage(col, 0, 0, cw * sc, ch * sc);

  // ---- vector detail in tile space
  c.setTransform(ppu, 0, 0, ppu, MARGIN * ppu, MARGIN * ppu);
  const r = rng(99 + map.variant);
  c.save();
  c.globalCompositeOperation = 'source-atop';
  // fine grain
  const gn = mk(128, 128), gc = gn.getContext('2d'), gi = gc.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) { const v = r() < 0.5 ? 0 : 255; gi.data.set([v, v, v, r() * 16], i * 4); }
  gc.putImageData(gi, 0, 0);
  const pat = c.createPattern(gn, 'repeat'); pat.setTransform(new DOMMatrix().scale(1 / 40));
  c.fillStyle = pat; c.fillRect(-MARGIN, -MARGIN, W, W);

  // ancient foundation rings around the Core
  const cx = CORE.x + 3, cy = CORE.y + 3;
  const g = c.createRadialGradient(cx, cy, 2, cx, cy, 13);
  g.addColorStop(0, 'rgba(150,150,190,.20)'); g.addColorStop(1, 'rgba(150,150,190,0)');
  c.fillStyle = g; c.fillRect(cx - 13, cy - 13, 26, 26);
  c.lineWidth = 0.06; c.strokeStyle = 'rgba(15,15,30,.35)';
  for (const rad of [5.2, 8.5, 12]) { c.beginPath(); for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } c.stroke(); }
  c.strokeStyle = 'rgba(200,200,255,.07)'; c.lineWidth = 0.04;
  for (const rad of [5.3, 8.6, 12.1]) { c.beginPath(); for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } c.stroke(); }
  // flagstones
  for (let i = 0; i < 260; i++) {
    const a = r() * 7, d = 4 + r() * 9, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    if (oreAt(x | 0, y | 0) >= 0) continue;
    c.fillStyle = `rgba(${r() < 0.5 ? '20,20,40' : '190,190,230'},${0.04 + r() * 0.05})`;
    c.save(); c.translate(x, y); c.rotate(Math.round(a / (Math.PI / 4)) * (Math.PI / 4)); c.fillRect(-0.5, -0.3, 0.6 + r(), 0.4 + r() * 0.5); c.restore();
  }
  // pebbles and cracks
  for (let i = 0; i < 2600; i++) {
    const x = r() * N, y = r() * N;
    if (!solid(x | 0, y | 0)) continue;
    const s = 0.03 + r() ** 3 * 0.13;
    c.fillStyle = 'rgba(10,10,25,.35)'; c.beginPath(); c.ellipse(x + s * 0.5, y + s * 0.5, s, s * 0.7, 0, 0, 7); c.fill();
    c.fillStyle = `rgba(170,170,210,${0.12 + r() * 0.2})`; c.beginPath(); c.ellipse(x, y, s, s * 0.7, 0, 0, 7); c.fill();
  }
  c.strokeStyle = 'rgba(12,12,26,.28)'; c.lineWidth = 0.045;
  for (let i = 0; i < 90; i++) {
    let x = r() * N, y = r() * N, a = r() * 7;
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 1.4; x += Math.cos(a) * 0.5; y += Math.sin(a) * 0.5; c.lineTo(x, y); }
    c.stroke();
  }
  // moss tufts
  for (let i = 0; i < 500; i++) {
    const x = r() * N, y = r() * N;
    if (tex(n1, x + MARGIN + 20 / 5, y + MARGIN + 32, 5) < 0.56 || oreAt(x | 0, y | 0) >= 0) continue;
    for (let k = 0; k < 5; k++) { c.fillStyle = `rgba(${60 + r() * 40},${150 + r() * 60},${150 + r() * 40},${0.1 + r() * 0.18})`; c.beginPath(); c.arc(x + r() - 0.5, y + r() - 0.5, 0.05 + r() * 0.12, 0, 7); c.fill(); }
  }
  c.restore();

  // ore bodies, back to front
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = map.ore[y * N + x];
    if (o < 0 || o === I.star) continue;
    let nb = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (oreAt(x + a, y + b) === o) nb++;
    const h = hash2(x, y, 21), id = ITEMS[o].id;
    const s = ((nb < 3 ? 0.75 : 1.05) + h * 0.35) * (o === I.copper ? 0.88 : 1);
    c.globalAlpha = o === I.copper ? 0.82 : 1;
    spr(c, `ore_${id}${(h * 3) | 0}`, x + 0.5 + (hash2(x, y, 5) - 0.5) * 0.4, y + 0.55 + (hash2(x, y, 6) - 0.5) * 0.4, s);
    if (nb >= 3 && h > 0.4) spr(c, `ore_${id}${(h * 7 | 0) % 3}`, x + 0.5 + (hash2(x, y, 8) - 0.5) * 0.9, y + 0.6 + (hash2(x, y, 9) - 0.5) * 0.8, s * 0.7);
  }
  c.globalAlpha = 1;
  // dormant wells: dark sockets
  for (const f of map.fields) if (f.ore === I.star) {
    const gg = c.createRadialGradient(f.x, f.y, 0.2, f.x, f.y, 3);
    gg.addColorStop(0, 'rgba(8,6,16,.95)'); gg.addColorStop(0.6, 'rgba(30,22,44,.8)'); gg.addColorStop(1, 'rgba(30,22,44,0)');
    c.fillStyle = gg; c.beginPath(); c.arc(f.x, f.y, 3, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,220,140,.22)'; c.lineWidth = 0.07;
    for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(f.x, f.y, 1.7, i * 1.047 + 0.15, i * 1.047 + 0.9); c.stroke(); }
  }
  return { cv, ppu };
}

// Glowing traces spread out from the Core as Vela grows. One layer per era, drawn additively.
export function bakeTraces(map, era, ppu = 12) {
  const cv = mk(N * ppu, N * ppu), c = cv.getContext('2d');
  c.scale(ppu, ppu);
  const r = rng(1234 + map.variant), cx = CORE.x + 3, cy = CORE.y + 3;
  const reach = [9, 17, 26, 40, 44][era], count = [10, 22, 34, 48, 48][era];
  c.lineCap = 'round'; c.lineJoin = 'round';
  const paths = [];
  for (let i = 0; i < 48; i++) {
    const side = i % 4, off = (r() - 0.5) * 5;
    const dx = [1, 0, -1, 0][side], dy = [0, 1, 0, -1][side];
    let x = cx + dx * 3 + (dy ? off : 0), y = cy + dy * 3 + (dx ? off : 0);
    const pts = [[x, y]]; let len = 3; const segs = [];
    for (let s = 0; s < 12; s++) segs.push([1 + r() * 3.5, r() < 0.5 ? 1 : -1, 0.7 + r() * 1.6]);
    for (const [a, turn, b] of segs) {
      if (len > reach) break;
      x += dx * a; y += dy * a; len += a; pts.push([x, y]);
      x += (dx - dy * turn) * b; y += (dy + dx * turn) * b; len += b * 1.4; pts.push([x, y]);
    }
    if (i < count) paths.push(pts);
  }
  for (const [lw, al] of [[0.5, 0.10], [0.22, 0.22], [0.07, 0.9]]) {
    c.lineWidth = lw; c.strokeStyle = `rgba(255,255,255,${al})`;
    c.beginPath(); for (const p of paths) p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
  }
  c.fillStyle = '#fff';
  for (const p of paths) { const [x, y] = p[p.length - 1]; c.beginPath(); c.arc(x, y, 0.16, 0, 7); c.fill(); }
  // clip to land
  c.globalCompositeOperation = 'destination-in';
  const m = mk(N, N), mc = m.getContext('2d'), id = mc.createImageData(N, N);
  for (let i = 0; i < N * N; i++) id.data[i * 4 + 3] = map.ground[i] === GROUND || map.ground[i] === ROCK ? 255 : 0;
  mc.putImageData(id, 0, 0);
  c.drawImage(m, 0, 0, N, N);
  return { cv, paths };
}
export function tint(src, color) {
  const cv = mk(src.width, src.height), c = cv.getContext('2d');
  c.drawImage(src, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, cv.width, cv.height);
  return cv;
}

// Decorative props that sit on open ground and vanish when built over.
export function scatter(map) {
  const out = [], r = rng(777 + map.variant);
  for (const k of map.rocks) out.push({ name: `rock${(r() * 3) | 0}`, x: k.x, y: k.y + 0.2, s: 0.75 + k.r * 0.28, rock: true });
  let tries = 0, n = 0;
  while (n < 70 && tries++ < 3000) {
    const x = 3 + r() * (N - 6), y = 3 + r() * (N - 6), i = (y | 0) * N + (x | 0);
    if (map.ground[i] !== GROUND || map.ore[i] >= 0 || Math.hypot(x - 32, y - 32) < 9) continue;
    if (noise(x / 6, y / 6, 44) < 0.5) continue;
    let nearOre = false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (map.ore[i + a + b * N] >= 0) nearOre = true;
    if (nearOre) continue;
    const kind = n % 17 === 5 ? 3 : ((noise(x / 10, y / 10, 3) * 7) | 0) % 3;
    out.push({ name: `flora${kind}`, x, y, s: kind === 3 ? 1 : 0.7 + r() * 0.6, cell: i, kind });
    n++;
  }
  return out;
}
