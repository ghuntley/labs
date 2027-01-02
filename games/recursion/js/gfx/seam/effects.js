// The one place the game asks for effects.
//
// createEffects(renderer) returns the live effects of a view:
//   drawn for this frame only   glow(x,y,z,size,c,a,e)  beam(ax,ay,az,bx,by,bz,w,c,a,e)
//                               ring(x,y,z,size,c,a,e)  disc(x,y,z,size,c,a,e)  shadow(x,y,z,size,a)
//   spawned and left to play    burst(x,y,z,c,o)  smoke(x,y,z,c,o)  wave(x,y,z,c,size,life)  emit(o)
//   upkeep                      update(dt)  clear()  reseed(n)  dispose()
// Everything else here returns an object to place in a set, or a material for one.
import * as THREE from '../three.js';
import { Fx, weather, shaft, sprite, holoMat, glowTexture } from '../fx.js';

export const createEffects = R => new Fx(R.scene, R.q.parts);

// Weather wrapped around the camera: rain, snow, motes, embers, ash.
export { weather };
// A soft cone of light in haze, opening downward from its origin.
export { shaft };
// A camera-facing glow.
export const halo = (color, size = 1, k = 1) => sprite(color, size, k);
export const dim = (o, a) => { o.material.opacity = a; };
// Translucent projected light. o: { wire, freq, fill }
export const hologram = (color, k = 1, o) => holoMat(color, k, o);

const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const bright = (color, k) => (Array.isArray(color) ? new THREE.Color(...color) : new THREE.Color(color).multiplyScalar(k));
// Unlit light. `color` is a css colour scaled by k, or linear [r,g,b].
// o: { add, opacity, fog, both }
export function glow(color, k = 1, { add = false, opacity, fog = true, both = false } = {}) {
  const p = { color: bright(color, k), ...(add ? ADD : {}) };
  if (opacity !== undefined) p.opacity = opacity;
  if (!fog) p.fog = false;
  if (both) p.side = THREE.DoubleSide;
  return new THREE.MeshBasicMaterial(p);
}
// Glowing lines and points.
export const lines = (color, opacity) => new THREE.LineBasicMaterial({ color, opacity, ...ADD });
export const points = size => new THREE.PointsMaterial({ size, vertexColors: true, ...ADD });
// Soft, unlit puffs for a bank of cloud.
export const cloud = (color, opacity) => new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false });

// A wedge on the ground showing what a guard can see. `half` is half its angle in radians.
const wedges = new Map();
export function cone(half, R) {
  const key = half + ':' + R; let g = wedges.get(key);
  if (!g) {
    const P = [], C = [], n = 12;
    for (let i = 0; i < n; i++) { const a = -half + 2 * half * i / n, b = -half + 2 * half * (i + 1) / n; P.push(0, 0, 0, Math.sin(a) * R, 0, Math.cos(a) * R, Math.sin(b) * R, 0, Math.cos(b) * R); const ea = i === 0 ? 0.5 : 0.12, eb = i === n - 1 ? 0.5 : 0.12; C.push(1, 1, 1, ea, ea, ea, eb, eb, eb); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); wedges.set(key, g);
  }
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, ...ADD, side: THREE.DoubleSide, fog: false }));
  return { root: o, tint: (c, k) => o.material.color.set(c).multiplyScalar(k), dispose: () => { o.removeFromParent(); o.material.dispose(); } };
}
