// Wraps a body of the first cast in a canonical Body, so the same performer drives it until cast replaces it.
import * as THREE from '../three.js';
import { Body, mannequinJoints } from '../core/figure.js';
import { BONE, LEGACY } from '../core/rig.js';
import { Figure, legacyBody } from '../actors.js';
import { bind } from '../core/lighting.js';
import { personOf, isFemale } from './persona.js';

export const LEGACY_BODIES = ['susan', 'susanS', 'bates', 'batesS', 'ike', 'ikeS', 'sarasti', 'sarastiB', 'robert', 'robertS', 'chelsea', 'pag', 'jim', 'helen', 'helenbed', 'kpag', 'bully', 'bully2', 'bully3', 'vamp', 'civ1', 'civ2'];
const KIDS = new Set(['kpag', 'bully', 'bully2', 'bully3']);

function jointsOf(def) {
  const J = mannequinJoints(def.height);
  def.bones.forEach((n, i) => { const c = LEGACY[n]; if (c) { J.set(def.J.subarray(i * 3, i * 3 + 3), BONE[c] * 3); } });
  const g = n => new THREE.Vector3().fromArray(J, BONE[n] * 3), put = (n, v) => v.toArray(J, BONE[n] * 3);
  const [ex, ey, ez] = def.eye;
  put('eyeL', new THREE.Vector3(ex + 0.032, ey, ez)); put('eyeR', new THREE.Vector3(ex - 0.032, ey, ez)); put('jaw', new THREE.Vector3(0, ey - 0.05, ez - 0.07));
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const h = g('hand' + s), f = g('fing' + s), f2 = g('fing2' + s), i2 = g('idx2' + s), t2 = g('thumb2' + s);
    put('fing3' + s, f2.clone().add(new THREE.Vector3(k * 0.025, 0, 0))); put('idx3' + s, i2.clone().add(new THREE.Vector3(k * 0.025, 0, 0)));
    put('thumb3' + s, t2.clone().add(new THREE.Vector3(k * 0.02, 0, 0.01)));
    for (const [n, dz] of [['ring', -0.015], ['pinky', -0.03]]) { put(n + s, f.clone().setZ(f.z + dz)); put(n + '2' + s, f2.clone().setZ(f.z + dz)); put(n + '3' + s, f2.clone().add(new THREE.Vector3(k * 0.02, 0, dz))); }
    put('twist' + s, g('fa' + s).lerp(h, 0.5)); put('uatwist' + s, g('ua' + s).lerp(g('fa' + s), 0.5)); put('thtwist' + s, g('th' + s).lerp(g('sh' + s), 0.5));
  }
  return J;
}

class LegacyBody extends Body {
  constructor(def, o) {
    const name = def.name;
    super({ id: name, joints: def.cjoints ||= jointsOf(def), height: def.height, o,
      meta: { model: name, person: personOf(name), sex: isFemale(name) ? 'f' : 'm', minor: KIDS.has(name), eye: def.eye, legacy: true, suit: /S$/.test(name), shapes: ['aa', 'PP'] } });
    const f = this.fig = new Figure(def, { ...o, scale: 1 });
    this.root.add(f.root);
    this.map = def.bones.map((n, i) => [f.bones[i], this.bones[BONE[LEGACY[n]]]]).filter(m => m[1]);
    this.on('apply', (dt) => {
      for (const [a, b] of this.map) a.quaternion.copy(b.quaternion);
      f.bones[0].position.copy(this.bones[0].position);
      f.t += dt; const x = this.fx;
      f.u.uFx.value.set(x.ghost, x.meat, x.aura, f.t); f.u.uFx2.value.set(x.hit, x.dissolve, x.pulse, 0); f.u.uAura.value.copy(x.auraColor);
      if (def.expr) {
        const F = this.face, v = n => F[n] || 0, inf = f.mesh.morphTargetInfluences;
        const open = v('jawOpen') * 1.6 + v('aa') * 0.75 + v('E') * 0.45 + v('O') * 0.55 + v('I') * 0.3 + v('U') * 0.25 + (v('DD') + v('kk') + v('nn') + v('TH') + v('RR') + v('CH')) * 0.3 + (v('SS') + v('FF')) * 0.12;
        inf[0] = Math.max(v('eyeBlinkL'), v('eyeBlinkR'), (v('eyeSquintL') + v('eyeSquintR')) * 0.2);
        inf[1] = Math.min(1, open * (1 - v('PP')));
        inf[2] = Math.min(1, (v('mouthSmileL') + v('mouthSmileR')) * 0.7);
        inf[3] = Math.min(1, v('browInnerUp') * 0.9 + (v('eyeWideL') + v('browOuterUpL')) * 0.25);
        inf[4] = Math.min(1, (v('browDownL') + v('browDownR')) * 0.65 + (v('noseSneerL') + v('noseSneerR')) * 0.3);
      }
    });
    this.onDispose = () => f.dispose();
  }
  setLight(s) {
    this.light = s; const f = this.fig;
    if (!s?.on || f.o.ghost) { this.lamp?.set(s || { on: false }); return; }
    if (!this.lamp) { for (const m of f.mats) this.lamp = bind(m, { mode: 'object', kind: 'cloth', share: this.lamp }); f.mesh.receiveShadow = true; }
    this.lamp.set(s);
  }
}

export function registerLegacy(reg) {
  const entry = { owner: 'act', minLevel: 1, load: async name => ({ legacy: await legacyBody(name) }), create: (def, o) => new LegacyBody(def.legacy, o) };
  for (const n of LEGACY_BODIES) if (!reg.bodies[n]) reg.bodies[n] = entry;
}
