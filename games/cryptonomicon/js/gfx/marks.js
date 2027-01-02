// Markers laid over the world: where to go, where danger will land, what a guard can see.
// They are drawn softly onto the ground so that they guide without hiding the scene.
import * as THREE from './three.js';
import { patch, quality } from './materials.js';

const VS = 'varying vec2 vMk; varying float vMkF;\n';
const FS = 'varying vec2 vMk; varying float vMkF; uniform float uTime; uniform sampler2D uNoise;\n';
// kind: GLSL that sets `float a` from vMk
function mat(kind, color, glsl, { add = true, o = 1, gain = 1.3 } = {}) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(quality().lite ? 1 : gain), transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, fog: false,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return patch(m, 'mark' + kind, sh => {
    sh.vertexShader = VS + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvMk = uv; vMkF = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));');
    sh.fragmentShader = FS + sh.fragmentShader.replace('#include <map_fragment>', `float a = 0.0; vec2 p = vMk * 2.0 - 1.0; float r = length(p), an = atan(p.y, p.x);\n${glsl}\ndiffuseColor.a *= clamp(a, 0.0, 1.0);`);
  });
}

// a disc draped over the ground around (x, z)
function drape(x, z, r, ground, y0, seg = 40, rings = 6) {
  const g = new THREE.RingGeometry(0.001, r, seg, rings).rotateX(-Math.PI / 2), P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { uv.setXY(i, P.getX(i) / r * 0.5 + 0.5, P.getZ(i) / r * 0.5 + 0.5); if (ground) P.setY(i, THREE.MathUtils.clamp(ground(x + P.getX(i), z + P.getZ(i)) - y0, -1.5, 1.5)); }
  return g;
}
const part = (g, geo, m, order = 6) => { const o = new THREE.Mesh(geo, m); o.userData.own = true; o.renderOrder = order; g.add(o); return o; };

const RING = `float edge = exp(-pow(abs(r - 0.86) * 45.0, 2.0)); float dash = 0.55 + 0.45 * smoothstep(0.3, 0.5, abs(fract(an / 6.2832 * 12.0 + uTime * 0.04) - 0.5) * 2.0);
float pool = smoothstep(0.3, 0.86, r) * (1.0 - smoothstep(0.86, 0.9, r)) * 0.1 + (1.0 - smoothstep(0.86, 1.0, r)) * step(0.86, r) * 0.06;
float wave = fract(uTime * 0.45); a = edge * dash * 0.8 + pool + exp(-pow(abs(r - wave * 0.86) * 14.0, 2.0)) * (1.0 - wave) * 0.35;`;
const BEAM = `float h = vMk.y; float n = texture2D(uNoise, vec2(vMk.x * 2.0, h * 0.8 - uTime * 0.12)).r; float f = vMkF * vMkF; a = f * f * (1.0 - h) * (1.0 - h) * smoothstep(0.0, 0.08, h) * (0.5 + n) * 1.6;`;
const GEM = `vec2 q = abs(p); float d = q.x + q.y; a = (1.0 - smoothstep(0.42, 0.48, d)) * (0.35 + 0.65 * smoothstep(0.26, 0.32, d)) + exp(-r * 5.0) * 0.5 * (1.0 - smoothstep(0.7, 1.0, r));`;
const DANGER = `float edge = smoothstep(0.9, 0.95, r) * (1.0 - smoothstep(0.97, 1.0, r)); float tick = step(0.5, fract(an / 6.2832 * 24.0)); a = edge * (0.65 + 0.35 * tick) + smoothstep(0.4, 0.97, r) * step(r, 0.97) * 0.25;`;
const FILL = `float hatch = 0.75 + 0.25 * step(0.5, fract((p.x + p.y) * 6.0 - uTime)); a = (0.3 + 0.7 * smoothstep(0.3, 1.0, r)) * hatch * (1.0 - smoothstep(0.95, 1.0, r));`;
const CONE = `float s = abs(vMk.x * 2.0 - 1.0), d = vMk.y; a = (1.0 - d * 0.85) * (0.7 + 0.3 * step(0.5, fract(d * 8.0 - uTime * 0.5))) * (1.0 - smoothstep(0.85, 1.0, d)) + smoothstep(0.93, 0.98, s) * (1.0 - d) * 0.8; a *= 1.0 - smoothstep(0.98, 1.0, s);`;

export function beacon(x, y, z, color, { r = 1, h = 6, k = 1 }, ground) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const ring = part(g, drape(x, z, r * 1.15, ground, y), mat('ring', color, RING, { o: 0.6, gain: 1.1 }));
  const beam = part(g, new THREE.CylinderGeometry(r * 0.25, r * 0.55, h, 20, 1, true).translate(0, h / 2, 0), mat('beam', color, BEAM, { o: 0.16 * k }));
  const gem = part(g, new THREE.PlaneGeometry(0.5, 0.7), mat('gem', color, GEM, { o: 0.95, gain: 1.8 }), 7); gem.position.y = 2.4;
  g.userData = { ring, beam, gem, ph: x };
  return g;
}
export function tickBeacon(g, t, cam) {
  const u = g.userData; u.gem.position.y = (u.gy || 2.4) + Math.sin(t * 2.5 + u.ph) * 0.08; u.gem.lookAt(cam);
  const d = Math.hypot(g.position.x - cam.x, g.position.z - cam.z); u.gem.scale.setScalar(THREE.MathUtils.clamp(d / 14, 0.7, 2.5));
  u.k0 ??= u.beam.material.opacity; u.beam.material.opacity = u.k0 * THREE.MathUtils.clamp((d - 3) / 8, 0.1, 1);
}
export function disc(x, y, z, r, color, ground) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  part(g, drape(x, z, r, ground, y), mat('danger', color, DANGER, { add: false, o: 0.9, gain: 1.6 }));
  g.userData.fill = part(g, drape(x, z, r, ground, y), mat('fill', color, FILL, { add: false, o: 0.3, gain: 1.2 }));
  return g;
}
export function cone(r, deg, color) {
  const a = deg * Math.PI / 180, g = new THREE.RingGeometry(0.01, r, 24, 4, -Math.PI / 2 - a / 2, a), P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) uv.setXY(i, (Math.atan2(P.getY(i), P.getX(i)) + Math.PI / 2) / a + 0.5, Math.hypot(P.getX(i), P.getY(i)) / r);
  const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), mat('cone', color, CONE, { add: false, o: 0.3, gain: 1 })); m.userData.own = true; m.renderOrder = 5; return m;
}
// a faint pool of light under something worth picking up
export function glint(g, color = 0x9ac8ff, r = 0.7) {
  return part(g, drape(0, 0, r, null, 0, 24, 2), mat('glint', color, 'a = (1.0 - smoothstep(0.0, 1.0, r)) * 0.35 * (0.75 + 0.25 * sin(uTime * 2.5)) + exp(-pow(abs(r - 0.7) * 30.0, 2.0)) * 0.3;', { o: 0.8 }));
}
