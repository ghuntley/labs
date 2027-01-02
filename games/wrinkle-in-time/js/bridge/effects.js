// The effects seam over the game's own particles and living shapes.
import * as THREE from '../gfx/three.js';
import { FX } from '../gfx/fx.js';
import { beamMaterial, glowMat, cu } from '../gfx/scenery.js';
import { makeLight, makeShadow, makeVeil, makeWave, makeStrike, makeGate } from '../gfx/spells.js';
import { materials } from './materials.js';

const owned = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent?.add(m); return m; };
let orbGeo, blobGeo, blobMat;

const SHAPES = {
  light: o => makeLight(o.color, o.r, o.seed, o.beam ?? true),
  shadow: o => makeShadow(o.r, o.color, o.seed),
  veil: o => makeVeil(o.r, o.color, o.seed),
  wave: o => makeWave(o.color),
  strike: o => makeStrike(o.color, o.r),
  gate: o => makeGate(o.color, o.r),
  beacon: o => owned(new THREE.CylinderGeometry(0.2, 0.45, 6, 12, 1, true), beamMaterial(o.color, 0.4)),
  wisp: ({ color, r }) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(orbGeo ||= new THREE.IcosahedronGeometry(1, 2), materials.glow(color, 3)); m.userData.ownMat = true; m.scale.setScalar(r * 0.28); g.add(m);
    owned(new THREE.SphereGeometry(r * 1.6, 16, 12), glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,2.5)*uA,1.); }', cu(color, 0.8), { side: THREE.FrontSide }), g);
    return g;
  },
};

export class LegacyEffects {
  constructor(R) { this.host = new FX(R.host); }
  get k() { return this.host.k; }
  set k(v) { this.host.k = v; }
  setQuality(q) { this.host.k = q.fx; }

  // Particles. emit(x, y, z, { color, i, s0, s1, vx, vy, vz, life, a, drag, grav, spin, soft, k, fin })
  emit(x, y, z, o) { this.host.emit(x, y, z, o); }
  burst(p, o) { this.host.burst(p, o); }
  puff(p, o) { this.host.puff(p, o); }
  glowAt(p, color, size, life, i) { this.host.glowAt(p, color, size, life, i); }
  wave(p, color, size, life, i) { this.host.wave(p, color, size, life, i); }
  explode(p, s, color) { this.host.explode(p, s, color); }
  beam(a, b, color, w, life, i) { this.host.beam(a, b, color, w, life, i); }
  bolt(a, b, color, w, life, jag) { this.host.bolt(a, b, color, w, life, jag); }
  // A mark on the ground that lasts while it is renewed each frame. shape: 0 danger, 1 lane, 2 goal, 4 boundary.
  decal(id, x, y, z, r, fill, color, shape, yaw, len) { this.host.decal(id, x, y, z, r, fill, color, shape, yaw, len); }
  emitter(kind, x, y, z, s, color) { this.host.emitter(kind, x, y, z, s, color); }
  setWeather(kind, o) { this.host.setWeather(kind, o); }
  clear() { this.host.clear(); }
  update(dt) { this.host.update(dt); }

  // Lasting shapes of play: light, shadow, veil, wave, strike, gate, beacon, wisp. o: { color, r, seed, beam }
  shape(kind, o = {}, parent) { const s = SHAPES[kind](o); s.userData.kind = kind; parent?.add(s); return s; }
  alpha(s, a) {
    s.traverse(c => { const u = c.material?.uniforms?.uA; if (u) u.value = a; });
  }
  spin(s, angle) { if (s.userData.spin) s.userData.spin.rotation.y = angle; }
  // A soft shadow on the ground beneath someone.
  contact(r, parent) {
    blobMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP; void main(){ gl_FragColor=vec4(0.,0.,0.,(1.-smoothstep(.1,1.,length(vP)))*.45); }' });
    blobGeo ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(blobGeo, blobMat); m.scale.setScalar(r); parent?.add(m); return m;
  }
  release(s) { materials.release(s); }
}
