// The inside of the Hail Mary: a round pressure hull lined with bays of fitted panels,
// framed by ribs, with a coved light, service runs overhead and a plated deck.
import * as THREE from 'three';
import { info } from './models.js';
import { rng, TAU } from '../util.js';

const PI = Math.PI;
// cells of the atlas made by tests/project-hail-mary/art/cabin.py
export const PANELS = ['plain', 'split', 'padded', 'locker', 'drawers', 'vent', 'utility', 'breakers', 'controls', 'pipes', 'cables', 'hatch', 'soft', 'ribbed', 'marked', 'gauges'];
const STYLES = {
  // per row: the panels that run along most bays, and the few that stand out
  dorm: { low: [['locker', 'locker', 'ribbed'], ['drawers', 'vent', 'soft']], mid: [['padded', 'plain', 'padded'], ['split', 'hatch', 'soft']], high: [['plain', 'padded'], ['vent', 'split']], top: ['plain', 'ribbed', 'plain', 'vent'], accent: '#4a6a90', trim: '#a4a8ac' },
  lab: { low: [['drawers', 'locker'], ['utility', 'vent', 'pipes']], mid: [['plain', 'split'], ['utility', 'gauges', 'controls', 'cables']], high: [['plain', 'plain', 'split'], ['vent', 'breakers', 'hatch']], top: ['plain', 'ribbed', 'vent', 'cables'], accent: '#3d6a78', trim: '#9aa0a6' },
  cockpit: { low: [['ribbed', 'vent'], ['breakers', 'cables']], mid: [['plain', 'split'], ['controls', 'breakers', 'gauges']], high: [['plain', 'ribbed'], ['controls', 'split']], top: ['plain', 'ribbed', 'cables', 'vent'], accent: '#8a5a3a', trim: '#6a7078' },
  airlock: { low: [['ribbed', 'locker'], ['pipes', 'marked']], mid: [['split', 'plain'], ['gauges', 'utility', 'pipes']], high: [['plain', 'ribbed'], ['marked', 'vent', 'cables']], top: ['plain', 'ribbed', 'pipes'], accent: '#b08a2a', trim: '#80868c' },
};

/** Collects quads that each show one cell of an atlas. */
export class Tiles {
  constructor(n = 4) { this.n = n; this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; }
  /** corners: bottom left, bottom right, top right, top left. */
  quad(c, cell, shade = [1, 1, 1, 1], nrm = null) {
    const n = this.n, e = 0.004, u0 = (cell % n) / n + e, u1 = (cell % n + 1) / n - e, v1 = 1 - Math.floor(cell / n) / n - e, v0 = 1 - (Math.floor(cell / n) + 1) / n + e;
    const a = new THREE.Vector3(...c[0]), f = new THREE.Vector3(...c[1]).sub(a).cross(new THREE.Vector3(...c[3]).sub(a)).normalize(), b = this.P.length / 3;
    [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach((uv, i) => { this.P.push(...c[i]); this.N.push(...(nrm ? nrm[i] : f.toArray())); this.U.push(...uv); const s = shade[i]; this.C.push(s, s, s); });
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  add(k, key, o = {}) {
    if (!this.I.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setIndex(this.I);
    k.add(key, g, { uv: 'keep', ao: false, loose: true, relief: 1, shape: { kind: 'sheet' }, ...o });
  }
}

/** A profile [[inset, y], ...] swept round the inside of a circle. Angles run from straight back (-z) toward +x. */
export function sweep(k, key, R, a0, a1, prof, o = {}) {
  const seg = o.seg || Math.max(2, Math.ceil((a1 - a0) * R / 0.35)), P = [], N = [], U = [], C = [], I = [];
  let run = 0;
  for (let j = 0; j < prof.length - 1; j++) {
    const [i0, y0] = prof[j], [i1, y1] = prof[j + 1], L = Math.hypot(i1 - i0, y1 - y0) || 1e-6;
    // the profile climbs the wall; its face looks inward
    const nr = (y1 - y0) / L, ny = -(i1 - i0) / L, b = P.length / 3, s0 = prof[j][2] ?? 1, s1 = prof[j + 1][2] ?? 1;
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (a1 - a0) * i / seg, sx = Math.sin(a), sz = -Math.cos(a);
      P.push(sx * (R - i0), y0, sz * (R - i0), sx * (R - i1), y1, sz * (R - i1)); N.push(-sx * nr, ny, -sz * nr, -sx * nr, ny, -sz * nr);
      U.push(a * R / 1.5, run / 1.5, a * R / 1.5, (run + L) / 1.5); C.push(s0, s0, s0, s1, s1, s1);
      if (i < seg) { const q = b + i * 2; I.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    }
    run += L;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  return k.add(key, g, { uv: 'keep', ao: false, loose: true, ...o });
}

const at = (a, r, y) => [Math.sin(a) * r, y, -Math.cos(a) * r];

/**
 * o: { style, wall, trim, floor, light, lightK, span, ribs, taper, seed, bare: [[angle, halfWidth, y0, y1]] }
 * `finish()` lays the panels once everything that stands against the wall is known.
 */
export function hullCabin(k, R, H, o, screen) {
  const S = STYLES[o.style] || STYLES.lab, span = o.span || 2.25, trim = o.trim || `${S.trim}:alloy`, dark = '#34373c:enamel', fine = k.detail > 0;
  const tint = o.tint || '#ffffff', key = `cabin:${tint}:${o.light === false ? 0 : 3}`;
  const taper = o.taper || 0, rAt = y => R - taper * Math.max(0, y - 1.0);
  // deck
  k.cyl(o.floor || 'flooring', 0, -0.3, 0, R + 0.3, 0.3, { seg: 64, ao: false });
  k.cyl(trim, 0, -0.9, 0, R + 0.32, 0.6, { seg: 48 });
  // the shell behind the panels, which also stops cameras
  const a0 = -PI / 2 - span, a1 = -PI / 2 + span;
  const shell = new THREE.CylinderGeometry(R + 0.08, R + 0.08, H, 24, 1, true, PI - span, span * 2);
  const idx = shell.index.array; for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 2]] = [idx[i + 2], idx[i]];
  const Nn = shell.attributes.normal; for (let i = 0; i < Nn.count; i++) Nn.setXYZ(i, -Nn.getX(i), 0, -Nn.getZ(i));
  k.add(dark, shell, { y: H / 2, ao: false, shape: { kind: 'arc', r: R, a0, a1, test: (px, _, pz) => { const d = Math.hypot(px, pz); if (d < R - 0.02 || d > R + 0.4) return false; let a = Math.atan2(pz, px); while (a < a0) a += TAU; return a <= a1; } } });

  // bays between ribs
  const nb = o.bays || Math.round(span * 2 * R / 1.6), bw = span * 2 / nb, cove = H - 0.62;
  const rows = [[0.22, 0.98, 'low'], [1.06, 1.06 + (cove - 1.06) / 2, 'mid'], [1.06 + (cove - 1.06) / 2, cove, 'high']];
  // kick plate, waist rail, cove
  sweep(k, dark, R, -span, span, [[0.1, 0, 0.6], [0.1, 0.16, 0.8], [0.06, 0.22, 1], [0, 0.22]]);
  sweep(k, trim, R, -span, span, [[0, 0.97], [0.05, 0.98], [0.06, 1.0], [0.06, 1.04], [0.05, 1.06], [0, 1.07]]);
  const rc = R - rAt(cove);
  sweep(k, trim, R, -span, span, [[rc, cove - 0.02], [rc + 0.16, cove + 0.04], [rc + 0.2, cove + 0.1], [rc + 0.2, cove + 0.16], [rc + 0.12, cove + 0.18]]);
  if (o.light !== false) sweep(k, `glow:${o.light || '#e8f0ff'}:${o.lightK || 2.2}`, R, -span + 0.03, span - 0.03, [[rc + 0.17, cove + 0.035], [rc + 0.205, cove + 0.1]]);
  else sweep(k, '#8a8e94:gloss', R, -span + 0.03, span - 0.03, [[rc + 0.17, cove + 0.035], [rc + 0.205, cove + 0.1]]);
  // ceiling
  k.add(o.ceil || '#b4b6b8:enamel', new THREE.CircleGeometry(R + 0.4, 48, a0, a1 - a0).rotateX(PI / 2), { y: H, cast: false, ao: false, shape: { kind: 'sheet' } });
  const top = 0.75;
  sweep(k, trim, R, -span, span, [[top, H - 0.1], [top + 0.08, H - 0.12], [top + 0.14, H - 0.08], [top + 0.14, H]], { cast: false });
  sweep(k, trim, R, -span, span, [[R - 1.0, H], [R - 1.0, H - 0.08], [R - 0.92, H - 0.1], [R - 0.86, H - 0.06], [R - 0.86, H]], { cast: false });
  for (let i = 0; i < nb; i++) {
    const [x, , z] = at(-span + (i + 0.5) * bw, R - top - 0.45, 0);
    k.at(x, 0, z, -(-span + (i + 0.5) * bw), () => { k.bit(dark, 0, H - 0.05, 0, 0.8, 0.05, 0.26); k.bit(o.light !== false ? `glow:${o.light || '#e8f0ff'}:${o.lightK || 2.2}` : '#8a8e94:gloss', 0, H - 0.06, 0, 0.7, 0.02, 0.16); });
  }

  // ribs
  for (let i = 0; i <= nb; i++) {
    const a = -span + i * bw;
    const [x, , z] = at(a, R, 0);
    k.at(x, 0, z, -a, () => {
      if (taper) { k.box(trim, 0, 0, 0.04, 0.12, 1.0, 0.14); k.beam(trim, [0, 1.0, 0.04], [0, cove, 0.04 + rc], 0.06, { square: true, loose: true }); }
      else { k.box(trim, 0, 0, 0.04, 0.13, cove, 0.14, { bev: 0.02 }); if (fine) { k.bit(dark, 0, 0.3, 0.112, 0.03, cove - 0.4, 0.01); for (let y = 0.4; y < cove - 0.2; y += 0.5) k.bit('#c0c4c8:steel', 0.04, y, 0.112, 0.02, 0.02, 0.012); } }
      k.beam(trim, [0, cove + 0.1, 0.1 + rc], [0, H - 0.06, top + 0.05], 0.055, { square: true, loose: true, cast: false });
      k.box(trim, 0, H - 0.1, (top + R - 0.95) / 2, 0.09, 0.1, Math.max(0.1, R - 0.95 - top), { cast: false, loose: true });
      if (i === 0 || i === nb) k.box(trim, 0, 0, -0.05, 0.16, H, 0.3); // close the cut edge
    });
  }
  // service runs tucked under the cove
  if (fine && o.runs !== false) {
    const cols = ['#b8bcc0:steel', '#a8683c:steel', '#2c3036:smooth', '#c8c8c0:smooth'];
    cols.forEach((c, j) => { const r = [0.035, 0.022, 0.03, 0.018][j], y = cove + 0.24 + (j % 2) * 0.07, ins = rc + 0.1 + j * 0.09; const pts = []; for (let i = 0; i <= 24; i++) pts.push(new THREE.Vector3(...at(-span + span * 2 * i / 24, R - ins, y))); k.add(c, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 6), { ao: false, loose: true, cast: false }); });
  }

  const taken = (o.bare || []).map(([a, w, y0, y1]) => ({ a, w, y0, y1 }));
  const C = {
    R, H, rAt,
    /** position on the wall: angle from straight back, inset from the wall */
    at: (ang, inset = 0) => [Math.sin(ang) * (R - inset), -Math.cos(ang) * (R - inset), -ang],
    put(name, ang, inset = 0.3, y = 0, s = 1, m) { const [x, z, ry] = C.at(ang, inset); const e = info(name); if (e) taken.push({ a: ang, w: (e.hi[0] - e.lo[0]) * s / 2, y0: y + e.lo[1] * s, y1: y + e.hi[1] * s }); return k.put(name, x, y, z, ry, s, m); },
    on(ang, inset, fn, w = 0.3) { const [x, z, ry] = C.at(ang, inset); taken.push({ a: ang, w, y0: 0, y1: H }); k.at(x, 0, z, ry, fn); },
    screen(name, ang, y, w, so = {}) { const ins = R - rAt(y), [x, z, ry] = C.at(ang, 0.1 + ins), h = so.h || w * 0.5625; taken.push({ a: ang, w: w / 2, y0: y - h / 2, y1: y + h / 2 }); screen(k, name, x, y, z, w, ry, so); },
    pic(name, ang, y, w, h, inset = 0.03) { const [x, z, ry] = C.at(ang, inset + 0.03 + R - rAt(y + h)); taken.push({ a: ang, w: w / 2, y0: y, y1: y + h }); k.pic(name, x, y, z, w, h, { ry }); },
    keep(ang, w, y0 = 0, y1 = H) { taken.push({ a: ang, w, y0, y1 }); },
    finish() {
      if (C.done) return; C.done = true;
      const r = rng(o.seed || 7), T = new Tiles(4), per = Math.max(1, Math.round(bw * R / 0.8)), cw = bw / per;
      const busy = (a, y0, y1) => taken.some(t => Math.abs(t.a - a) * R < t.w + cw * R * 0.3 && t.y1 > y0 + 0.15 && t.y0 < y1 - 0.15);
      const nrm = a => [-Math.sin(a), taper * 0.8, Math.cos(a)];
      for (let b = 0; b < nb; b++) {
        for (const [y0, y1, row] of rows) for (let c = 0, run = S[row][0][b % S[row][0].length], odd = r() < 0.55 ? r.i(per) : -1; c < per; c++) {
          // each bay keeps one main panel so the wall has rhythm, with one odd module here and there
          const l = -span + b * bw + c * cw, m = l + cw / 2;
          let p = c === odd ? r.pick(S[row][1]) : run;
          if (busy(m, y0, y1)) p = row === 'low' ? 'ribbed' : o.style === 'dorm' ? 'padded' : 'plain';
          const g = 0.004, s0 = y0 < 0.5 ? 0.72 : 0.95, s1 = row === 'high' ? 0.85 : 1, v = 0.96 + r() * 0.06;
          T.quad([at(l + g, rAt(y0), y0), at(l + cw - g, rAt(y0), y0), at(l + cw - g, rAt(y1), y1), at(l + g, rAt(y1), y1)], PANELS.indexOf(p), [s0 * v, s0 * v, s1 * v, s1 * v], [nrm(l), nrm(l + cw), nrm(l + cw), nrm(l)]);
        }
        for (let c = 0; c < per; c++) {
          const l = -span + b * bw + c * cw;
          T.quad([at(l, R - rc, cove + 0.15), at(l + cw, R - rc, cove + 0.15), at(l + cw, R - top, H - 0.04), at(l, R - top, H - 0.04)], PANELS.indexOf(r.pick(S.top)), [0.7, 0.7, 0.85, 0.85]);
        }
        // a grab handle on some bays
        const m = -span + (b + 0.5) * bw;
        if (fine && b % 3 === 1 && !busy(m, 1.1, 1.9) && !taper) { const [x, z, ry] = C.at(m - cw * 0.5 + 0.02, 0); k.at(x, 0, z, ry, () => { k.beam(`${S.accent}:enamel`, [0, 1.25, 0.1], [0, 1.75, 0.1], 0.018, { loose: true, seg: 10 }); for (const y of [1.25, 1.75]) k.beam(trim, [0, y, 0], [0, y, 0.1], 0.015, { loose: true }); }); }
      }
      T.add(k, key);
    },
  };
  (k.deferred ||= []).push(C.finish);
  k.height = () => 0; k.round = R; k.ceil = H;
  return C;
}
