// Shared helpers for building static scenery into spatial chunks.
import * as THREE from 'three';
import { Geo, rgb, mulc, mixc } from './geo.js';
import { L, LS } from './textures.js';
import { uvs } from './signs.js';

export class Chunks {
  constructor(size = 80) { this.size = size; this.map = new Map(); }
  at(x, z, kind = 'w') {
    const k = `${kind}:${Math.floor(x / this.size)}:${Math.floor(z / this.size)}`;
    let g = this.map.get(k);
    if (!g) { g = new Geo(); g.kind = kind; this.map.set(k, g); }
    g.shade = 0; g.ao = null;
    return g;
  }
}
// material shorthand
export function M(g, col, layer = 'plain', o) { const l = L[layer]; g.set(col, l, o); g.uvs = (o && o.uvs) || LS[l]; return g; }

// A textured sign quad centred at (x,y,z), facing direction rot (0 => +z).
export function sign(g, r, x, y, z, w, h, rot = 0, o = {}) {
  g.set(o.col || [1, 1, 1], 0, { emit: o.emit || 0 });
  const c = Math.cos(rot), s = Math.sin(rot), hx = (c * w) / 2, hz = (-s * w) / 2;
  const t = o.tilt || 0, tx = -s * t, tz = -c * t;
  g.quad([x - hx, y - h / 2, z - hz], [x + hx, y - h / 2, z + hz], [x + hx + tx, y + h / 2, z + hz + tz], [x - hx + tx, y + h / 2, z - hz + tz], uvs(r));
}
export const FACE = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };

// Frame on one face of a box footprint: local x runs along the face (left to right seen from outside), local +z points out.
export function faceFrame(b, f) {
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
  switch (f) {
    case 's': return { x: cx, z: b.z1, rot: 0, len: w, depth: d };
    case 'n': return { x: cx, z: b.z0, rot: Math.PI, len: w, depth: d };
    case 'e': return { x: b.x1, z: cz, rot: Math.PI / 2, len: d, depth: w };
    default: return { x: b.x0, z: cz, rot: -Math.PI / 2, len: d, depth: w };
  }
}
// wall quad in the current frame on plane z, from x0..x1, y0..y1
export function wall(g, x0, y0, x1, y1, z = 0, uv, cols) {
  const s = 1 / g.uvs;
  g.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], uv || [x0 * s, y0 * s, x1 * s, y0 * s, x1 * s, y1 * s, x0 * s, y1 * s], cols);
}
export { Geo, rgb, mulc, mixc, THREE };
