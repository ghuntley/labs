// What the places of the opening share: a frame of their own, glows, and the city round about.
import * as THREE from '../../vendor/three.js';
import { rng } from '../../core/util.js';
import { City } from '../../core/city.js';
import { createCityView } from '../../city/view.js';
import { lin } from '../act3/geo.js';
import { PLACES, world } from './reel.js';

export const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const U = value => ({ value });
export const v3 = (a, k = 1) => new THREE.Vector3(a[0] * k, a[1] * k, a[2] * k);

// One place of the set. Everything added through it is in the place's own frame.
export function place(D, id) {
  const root = D.group(D.root, PLACES[id]); root.name = 'act6:' + id;
  const P = {
    id, D, root, r: rng('act6' + id), ticks: [],
    w: p => world(id, p),
    geo: () => D.geo(Math.floor(P.r() * 1e6)),
    out: (g, o = {}) => D.out(g, o.parent || root, o),
    part: (fn, o = {}) => D.part(fn, o.parent || root, o),
    group: (at, yaw) => D.group(root, at, yaw),
    mesh: (geo, mat, o = {}) => D.mesh(geo, mat, o.parent || root, o),
    light: (pos, o = {}) => { const h = D.light(pos, { parent: root, ...o }); h.k ||= () => {}; return h; },
    shaft: (pos, o = {}) => D.shaft(pos, { parent: root, ...o }),
    decal(kind, pos, normal, size, o = {}) { if (!D.min) (P.decals ||= []).push({ kind, pos, normal, size, ...o }); },
    tick(fn) { P.ticks.push(fn); },
    done() { if (P.decals) try { D.R.decals?.(P.decals, { parent: root }); } catch (e) { console.warn('act6 decals', e.message); } return P; },
  };
  return P;
}

// A shader of our own. `OUT` ends a fragment shader.
const fin = o => ({ ...o, fragmentShader: o.fragmentShader.replace(/OUT;/g, OUT) });
export const shader = (D, o) => D.shader(fin(o));

// Tileable noise: r broad cloud, g finer, b billows.
export const noise = D => D.air.noise;

// Quads that face the camera, one per entry. attrs: { name: [size, flat array] }.
export function sprites(n, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(attrs[k][1]), attrs[k][0]));
  g.instanceCount = n;
  return g;
}

// ---------------------------------------------------------------- glows
// Points of light that keep a least size on screen. list: [[x, y, z, r, [cr, cg, cb]], ...]
export function glows(P, list, o = {}) {
  const D = P.D, a = [], c = [];
  for (const [x, y, z, r, col] of list) { a.push(x, y, z, r); c.push(...col); }
  const u = { uGain: U(o.gain ?? 1), uFogK: U(o.fog ?? 0.01), uMin: U(o.min ?? 0.004) };
  const m = shader(D, {
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `uniform float uGain, uFogK, uMin; attribute vec4 pa; attribute vec3 pc; varying vec2 vQ; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(pa.xyz, 1.0); float d = max(-mv.z, 0.01); float r = max(pa.w, d * uMin);
        vC = pc * uGain * exp(-d * uFogK) * min(1.0, pa.w / r * 1.6); vQ = position.xy;
        mv.xyz += normalize(-mv.xyz) * min(r * 0.5, d * 0.5); mv.xy += position.xy * r; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ); float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a * 0.5 + exp(-r * 7.0) * 0.8), 1.0); OUT; }',
  });
  P.mesh(sprites(list.length, { pa: [4, a], pc: [3, c] }), m, { always: true, order: 6 });
  return u;
}
export const lit = (hex, k = 1) => lin(hex).map(v => v * k);

// ---------------------------------------------------------------- the city round about
// Buildings drawn by the city's own generator. Each entry is a building in the place's frame;
// `near` 0, 1 or 2 pins its detail so that nothing changes while the camera moves.
export async function quarter(P, list, o = {}) {
  const D = P.D, [ox, , oz] = PLACES[P.id], { seed = 6, eye = [0, 40, 40], skyline, lamps, ground = null, ...rest } = o;
  const cap = [2, 1, 0, 0, 0][D.lv];
  const buildings = list.map((b, i) => {
    const { near = 1, ...q } = b;
    return { id: `${P.id}${i}`, seed: seed * 100 + i * 7, fixed: true, lit: 0.12, flood: 0, max: 400, form: 'building', ...q, x: b.x + ox, z: b.z + oz, lod: Math.max(cap, near), arch: { blade: false, ...(b.arch || {}) } };
  });
  const city = new City({ seed, buildings, ground, frozen: true });
  const sk = skyline && { ...skyline, center: [(skyline.center?.[0] || 0) + ox, (skyline.center?.[1] || 0) + oz],
    hole: skyline.hole && [skyline.hole[0] + ox, skyline.hole[1] + oz, skyline.hole[2] + ox, skyline.hole[3] + oz],
    extra: skyline.extra?.map(t => ({ ...t, x: t.x + ox, z: t.z + oz })),
    peaks: skyline.peaks?.map(([x, z, ...k]) => [x + ox, z + oz, ...k]), shape: skyline.shape && ((x, z, h, r) => skyline.shape(x - ox, z - oz, h, r)) };
  const cam = new THREE.PerspectiveCamera(60, 1.78, 0.1, 3000); cam.position.set(...P.w(eye)); cam.lookAt(...P.w([0, 20, -60])); cam.updateMatrixWorld();
  try {
    const v = await createCityView(D.R, city, { parent: P.root, streets: false, traffic: false, lights: false, skyline: sk || false, lamps: lamps?.map(l => ({ ...l, x: l.x + ox, z: l.z + oz })), ...rest });
    v.root.position.set(-ox, 0, -oz); v.root.updateMatrixWorld(true);
    v.update(0, cam);
    D.end(() => v.dispose());
    P.tick((t, u, s, dt) => v.update(dt || 0, D.R.camera));
    return v;
  } catch (e) { console.warn('act6 city', e?.message || e); return null; }
}

// Lays out a quarter. `side(s, gap, z0, z1, deep, h, style, o)` stands a block beside a street running along Z,
// its front `gap` metres from the middle. `fill` scatters cheaper blocks wherever there is room.
export function blocks(seed) {
  const r = rng(seed), list = [], taken = [];
  const add = (o, fw = o.w, fd = o.d) => { taken.push([o.x, o.z, fw, fd]); list.push(o); return o; };
  const free = (x, z, w, d, pad = 2) => taken.every(t => Math.abs(t[0] - x) > (t[2] + w) / 2 + pad || Math.abs(t[1] - z) > (t[3] + d) / 2 + pad);
  return {
    list, r, add, keep: (x, z, w, d) => taken.push([x, z, w, d]),
    side(s, gap, z0, z1, deep, h, style, o = {}) { return add({ x: s * (gap + deep / 2), z: (z0 + z1) / 2, w: z1 - z0, d: deep, h, yaw: -s * Math.PI / 2, style, ...o }, deep, z1 - z0); },
    fill(n, [x0, z0, x1, z1], height, o = {}) {
      const styles = o.styles || ['tenement', 'office', 'warehouse', 'deco', 'victorian', 'hotel', 'gothic'];
      for (let i = 0, made = 0; i < n * 6 && made < n; i++) {
        const w = r.range(14, 24), d = r.range(14, 24), x = r.range(x0, x1), z = r.range(z0, z1);
        if (!free(x, z, w, d, 4)) continue;
        const h = height(x, z, r); if (!(h > 0)) continue;
        const style = r.pick(styles);
        add({ x, z, w, d, h, style, near: 2, solid: false, lit: r.range(...(o.lit || [0.05, 0.2])), seed: Math.floor(r() * 1e5), yaw: r() < 0.5 ? 0 : Math.PI / 2,
          crown: r.pick(style === 'deco' ? ['deco', 'pyramid', 'lantern'] : style === 'gothic' ? ['gothic', 'pinnacles'] : style === 'victorian' ? ['mansard', 'gable', 'turret'] : ['tank', 'clutter', 'chimneys', 'none']),
          flood: r() < (o.flood ?? 0) ? r.range(0.4, 1) : 0, floodC: o.floodC, arch: o.col ? { col: r.pick(o.col) } : {} });
        made++;
      }
      return list;
    },
  };
}

// A piece of street furniture or a vehicle from the city's models.
export async function furn(P, kind, at, yaw = 0, o = {}) {
  try {
    const m = await (o.vehicle ? P.D.ctx.vehicle(kind, o) : P.D.ctx.streetProp(kind, { light: false, ...o }));
    if (!m) return null;
    m.position.set(...at); m.rotation.y = yaw; if (o.s) m.scale.setScalar(o.s);
    (o.parent || P.root).add(m); P.D.end(() => m.userData.dispose?.());
    return m;
  } catch (e) { console.warn('act6', kind, e?.message || e); return null; }
}

// A dome of haze behind everything, so that no horizon shows a seam.
export function backdrop(P, low, high, o = {}) {
  const m = shader(P.D, {
    side: THREE.BackSide, depthWrite: false, uniforms: { uA: U(v3(low)), uB: U(v3(high)), uG: U(v3(o.glow || [0, 0, 0])), tN: U(noise(P.D)), uClock: P.D.clock },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uA, uB, uG; uniform sampler2D tN; uniform float uClock; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
        vec2 q = d.xz / (h + 0.15); float n = texture2D(tN, q * 0.12 + uClock * 0.004).r * 0.7 + texture2D(tN, q * 0.3 - uClock * 0.003).g * 0.4;
        vec3 c = mix(uA, uB, smoothstep(0.0, 0.7, h)) * mix(1.0, 0.6 + 0.8 * n, smoothstep(0.02, 0.3, h));
        c += uG * exp(-h * 6.0) * smoothstep(-0.3, 0.0, d.y);
        gl_FragColor = vec4(c, 1.0); OUT; }`,
  });
  return P.mesh(new THREE.SphereGeometry(10, 16, 8), m, { always: true, order: 900 });
}
