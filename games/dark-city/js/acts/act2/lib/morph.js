// Machinery for places that rebuild themselves: a timeline of moving pieces and surfaces that
// consume one another.
import * as THREE from '../../../vendor/three.js';
import { clamp, lerp, smooth } from '../../../core/util.js';
import { outBack, outCubic, inOut } from './scene.js';

export const EASES = { lin: t => t, smooth, inOut, out: outCubic, back: outBack, in: t => t * t, grind: t => { const s = smooth(t); return clamp(s + Math.sin(t * 50) * 0.006 * Math.sin(t * Math.PI), 0, 1); },
  // moves in a few heavy steps
  steps: (n = 3) => t => { const i = Math.min(n - 1, Math.floor(t * n)); return (i + inOut((t * n - i) * 1.25)) / n; } };
const ease = e => (typeof e === 'function' ? e : EASES[e || 'inOut']);

// A timeline over u = 0..1. When `fixed` is given, everything is laid down at that moment and
// pieces drawn by `piece` are merged into the static geometry.
export class Timeline {
  constructor(S, o = {}) { this.S = S; this.items = []; this.cues = []; this.u = o.u ?? 0; this.fixed = o.fixed; this.root = o.parent || S.root; }
  // fn(t, u) with t running 0..1 between a and b.
  add(a, b, fn, e) { const f = ease(e); const it = { a, b, fn: u => fn(f(clamp((u - a) / (b - a || 1e-6), 0, 1)), u) }; this.items.push(it); it.fn(this.fixed ?? this.u); return it; }
  cue(at, fn) { this.cues.push({ at, fn }); }
  // A movable piece. o: at, yaw, parent, from/to windows handled by `move(g, u)`.
  // `show`: [a, b] range of u in which it exists.
  piece(draw, o = {}) {
    const S = this.S, at = o.at || [0, 0, 0];
    if (this.fixed !== undefined && !o.live) {
      const g = new THREE.Object3D(); g.position.set(...at); g.rotation.y = o.yaw || 0;
      o.move?.(g, this.fixed);
      if (o.show && (this.fixed < o.show[0] || this.fixed > o.show[1])) return null;
      if (!g.visible) return null;
      g.updateMatrix();
      const b = S.b; b.pushM(g.matrix); draw(b, null); b.pop();
      return null;
    }
    const g = S.part(draw, { at, yaw: o.yaw, parent: o.parent || this.root, shadow: o.shadow });
    g.userData.home = at;
    this.items.push({ fn: u => { if (o.show) g.visible = u >= o.show[0] && u <= o.show[1]; if (g.visible) o.move?.(g, u); } });
    this.items[this.items.length - 1].fn(this.fixed ?? this.u);
    return g;
  }
  // An empty carrier for pieces and props.
  carrier(o = {}) {
    const at = o.at || [0, 0, 0], g = this.S.group(at, o.parent || this.root, o.yaw || 0);
    if (this.fixed === undefined) g.userData.dynamic = true;
    const fn = u => { if (o.show) g.visible = u >= o.show[0] && u <= o.show[1]; o.move?.(g, u); };
    this.items.push({ fn }); fn(this.fixed ?? this.u);
    return g;
  }
  set(u, quiet) {
    const was = this.u; if (u === was && !this.dirty) return; this.u = u; this.dirty = false;
    for (const it of this.items) it.fn(u);
    if (!quiet && u > was && u - was < 0.2) for (const c of this.cues) if (was < c.at && u >= c.at) c.fn();
  }
}
// Shorthand for use inside `move`.
export const ph = (u, a, b, e) => ease(e)(clamp((u - a) / (b - a), 0, 1));
export const mix = lerp;

const NOISE = `
float a2h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float a2n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(a2h(i), a2h(i + vec3(1,0,0)), f.x), mix(a2h(i + vec3(0,1,0)), a2h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(a2h(i + vec3(0,0,1)), a2h(i + vec3(1,0,1)), f.x), mix(a2h(i + vec3(0,1,1)), a2h(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// A front that sweeps through the world. `field` is GLSL giving f in 0..1 from world position P
// (and local position L). Surfaces made with grow() exist where f < k; those made with fade() where f > k.
export function front(S, key, field, o = {}) {
  const u = { uK: { value: -0.2 }, uEdge: { value: new THREE.Color(o.color ?? 0xffc070).multiplyScalar(o.glow ?? 2.5) } };
  const w = (o.width ?? 0.04).toFixed(4), rough = (o.rough ?? 0.08).toFixed(3), freq = (o.freq ?? 3).toFixed(2);
  const make = (name, src, sign) => {
    let m = typeof src === 'string' ? S.getMat(src) : src;
    if (m.isMeshBasicMaterial) { const c = m.color, k = Math.max(1, c.r, c.g, c.b); m = S.paint(m.map, { color: 0x000000, vc: m.vertexColors }); m.emissive.copy(c).multiplyScalar(1 / k); m.emissiveMap = m.map; m.emissiveIntensity = k; }
    const out = S.ext(m, `f${key}${sign > 0 ? 'g' : 'd'}`, {
      u, vp: 'varying vec3 vFP; varying vec3 vFL;', v: 'vFL = transformed; vFP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      fp: `uniform float uK; uniform vec3 uEdge; varying vec3 vFP; varying vec3 vFL; ${NOISE}
        float a2f(vec3 P, vec3 L){ ${field} }`,
      color: `float a2d = (uK - (a2f(vFP, vFL) + (a2n(vFP * ${freq}) - 0.5) * ${rough} + (a2n(vFP * ${freq} * 4.0) - 0.5) * ${rough} * 0.4)) * ${sign > 0 ? '1.0' : '-1.0'};
        if (a2d < 0.0) discard; float a2e = 1.0 - smoothstep(0.0, ${w}, a2d); diffuseColor.rgb *= 1.0 - a2e * 0.6;`,
      emit: 'totalEmissiveRadiance += uEdge * a2e * a2e;',
      clip: !!o.clip,
    }, {});
    S.def(name, out); if (typeof src === 'string' && S.tiles[src]) S.tiles[name] = S.tiles[src];
    return name;
  };
  return {
    u: u.uK,
    set(k) { u.uK.value = lerp(-0.15, 1.15, clamp(k, 0, 1)); },
    grow: (name, src) => make(name, src, 1),
    fade: (name, src) => make(name, src, -1),
  };
}
// Fields for front().
export const FIELD = {
  radial: (c, R, twist = 0) => `vec3 d = P - vec3(${c.map(v => v.toFixed(3)).join(',')}); float a = atan(d.z, d.x) / 6.2832; return clamp(length(d) / ${R.toFixed(2)} * ${(1 - twist).toFixed(2)} + ${twist.toFixed(2)} * fract(a + length(d) * 0.15), 0.0, 1.0);`,
  axis: (ax, a, b) => `return clamp((P.${ax} - (${a.toFixed(3)})) / (${(b - a).toFixed(3)}), 0.0, 1.0);`,
  local: (ax, a, b) => `return clamp((L.${ax} - (${a.toFixed(3)})) / (${(b - a).toFixed(3)}), 0.0, 1.0);`,
};
