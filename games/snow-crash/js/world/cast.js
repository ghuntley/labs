// Who is who: maps story names to bodies, and builds riders, skaters and the Rat Thing.
import * as THREE from '../gfx/three.js';
import { createActor, loadActor, hasActor } from '../seam/actors.js';
import { plain } from '../seam/materials.js';
import { model, setGlow } from '../gfx/models.js';
import { damp, clamp } from '../../core/util.js';

export const META_SETS = new Set(['street', 'door', 'blacksun', 'office', 'babel', 'delta', 'ngoffice', 'void', 'rifeland', 'arena', 'flatland']);
// cast id -> [body, speaker names, options]
const C = {
  hiro: ['hiro', ['Hiro']], yt: ['yt', ['Y.T.']], raven: ['raven', ['Raven', 'Stranger']], juanita: ['juanita', ['Juanita']], librarian: ['librarian', ['Librarian']],
  enzo: ['enzo', ['Enzo']], fisheye: ['fisheye', ['Fisheye']], rife: ['rife', ['Rife']], da5id: ['da5id', ['Da5id']], vitaly: ['vitaly', ['Vitaly']],
  swordsman: ['swordsman', ['Swordsman']], squeaky: ['squeaky', ['Squeaky']], lagos: ['lagos', ['Lagos']], jason: ['jason', ['Jason']], mom: ['mom', ['Mom']],
  ng: ['ng', ['Ng']], lee: ['lee', ['Lee']], sushik: ['sushik', ['Sushi K']], clint: ['clint', []], priest: ['priest', ['Priest']], falabala: ['falabala', ['Falabala']],
  thorpe: ['thorpe', ['Thorpe']], nun: ['nun', ['Nun']], usher: ['usher', ['Usher']], brawler: ['brawler', ['Brawler']], eliot: ['eliot', ['Eliot']],
  manager: ['heavy', ['Manager']], pudgely: ['heavy', []], metacop: ['cop', ['MetaCop']], metacop2: ['cop', ['MetaCop 2']], cowboy: ['brawler', ['Cowboy']],
  guard: ['mafia', ['Guard']], yoma: ['suit', ['YoMa']], techie: ['civ3', ['Techie']], clem: ['soldier', ['Clem']], dealer: ['worker', ['Dealer']], ukod: ['heavy', ['UKOD']],
  lagerquist: ['clint', ['Lagerquist']], chuck: ['drifter', ['Chuck']], fed: ['fed', ['Fed']], fed2: ['suit', ['Fed 2']], proconsul: ['suit', ['Proconsul']],
  livio: ['mafia', ['Livio']], vic: ['soldier', ['Vic']], frost: ['fed', ['Frost']], tony: ['enforcer', ['Tony']], ritchie: ['suit', ['Ritchie']], lieutenant: ['mafia', ['Lieutenant', 'Ky']],
};
C.tony[2] = { tint: [0.25, 0.25, 0.3] }; C.pudgely[2] = { tint: [1.1, 1.05, 1] };
export const CAST = C;

export function who(id, set) {
  const meta = META_SETS.has(set); let o = {}, key = id;
  if (id.endsWith('bw')) { key = id.slice(0, -2); o.bw = true; }
  if (id === 'juanitaw') { key = 'juanita'; o.wire = true; }
  const e = C[key] || [id, []];
  let body = e[0];
  if (key === 'hiro' && meta) body = 'hirok';
  if (key === 'yt' && meta) o.bw = true;
  return { id: key, body, names: e[1], o: { ...o, ...(e[2] || {}) } };
}
// An extra who wears the body of that name.
export const extra = body => ({ id: body, body, names: [], o: {} });
export const speakerBody = (name, set) => { for (const k in C) if (C[k][1][0] === name) return who(k, set); return null; };

export async function loadCast(list) { await Promise.all([...new Set(list)].filter(Boolean).map(loadActor)); }
export { hasActor };
export function person(id, set, extra = {}) {
  const w = typeof id === 'string' ? who(id, set) : id;
  const a = createActor(hasActor(w.body) ? w.body : 'civ', { ...w.o, ...extra });
  a.who = w.id; a.names = w.names;
  if (w.o.wire) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.2, 6), plain(0x111111)); a.attach(m, 'head', [0.07, 0.2, -0.05], [0, 0, -0.15]); }
  return a;
}
// A sheathed katana worn across the back.
export function arm(a) {
  if (a.name !== 'hiro' && a.name !== 'hirok') return a;
  a.back = a.attach(model('sheath'), 'upper', [-0.2, 0.2, -0.16]);
  a.back.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.55, -0.83, 0).normalize());
  return a;
}
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
export function wield(a, w, s = 'R') {
  if (!w) return null;
  const m = model(w), k = s === 'R' ? -1 : 1;
  if (w === 'pistol' || w === 'rifle' || w === 'loogie') {
    // barrel along the fingers, top of the gun toward the thumb
    const g = a.hold(m, s); _z.set(k, 0, 0); _y.set(0, 0, 1); _x.crossVectors(_y, _z);
    g.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  } else if (w === 'pizzabox' || w === 'case' || w === 'tablet') {
    a.root.add(m); m.position.set(w === 'case' ? -0.3 : 0, w === 'case' ? a.def.leg * 0.95 : a.def.leg * 1.15, w === 'case' ? 0 : 0.32); a.carry = m;
  } else a.hold(m, s, { rot: [0, s === 'R' ? Math.PI / 2 : -Math.PI / 2, 0] });
  return m;
}

// ---------------------------------------------------------------- riders
const _v = new THREE.Vector3();
export class Skater {
  constructor(id = 'yt', extra) {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt);
    this.board = model('plank'); this.tilt.add(this.board);
    const a = this.a = person(id, '', extra); a.setPose('skate', 0); a.root.rotation.y = -Math.PI / 2; a.root.position.y = 0.17; this.tilt.add(a.root);
    // the figure's left (+x) points along travel (+z)
    this.hand = new THREE.Object3D(); a.bone('handL').add(this.hand);
    this.push = 0;
  }
  update(dt, { v = 10, lean = 0, air = false, tow = false, reel = false, crouch = 0, pushing = false }) {
    const p = this.a.pa;
    p.lean = lean; p.air = damp(p.air || 0, air ? 1 : 0, 10, dt); p.tow = tow; p.reel = damp(p.reel || 0, reel ? 1 : 0, 6, dt);
    p.crouch = damp(p.crouch || 0, clamp(crouch + v / 40 + (air ? 0.4 : 0), 0, 1), 6, dt);
    if (pushing && !tow && !air) { this.push = (this.push + dt * 1.6) % 1; p.push = this.push; } else { p.push = 0; this.push = 0; }
    this.tilt.rotation.z = damp(this.tilt.rotation.z, lean * 0.3, 8, dt);
    this.board.rotation.x = damp(this.board.rotation.x, air ? -0.2 : 0, 8, dt);
    this.a.update(dt);
  }
  handPos(out = _v) { return this.hand.getWorldPosition(out); }
}

export class Rider {
  constructor(bike, id = 'hiro', paint, extra) {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt);
    this.bike = model(bike, paint); this.tilt.add(this.bike);
    const seat = this.bike.userData.def.marks.seat, a = this.a = person(id, bike === 'metabike' ? 'street' : '', extra);
    a.setPose('ride', 0); a.pa.fwd = bike === 'chopper' ? 0.15 : 0.75;
    a.root.position.set(seat[0], seat[1] - a.def.leg + 0.08, seat[2]); this.tilt.add(a.root);
    const hog = bike === 'chopper', gy = (hog ? 1.3 : 0.98) - a.root.position.y, gz = (hog ? 0.32 : 0.38) - seat[2], gx = hog ? 0.38 : 0.32;
    a.ikTo('L', gx, gy, gz); this.grip = a.ikTo('R', -gx, gy, gz);
    a.ikTo('fL', 0.24, 0.42 - a.root.position.y, hog ? 0.55 : 0.05, 1, [0.4, 0.2, 1]); a.ikTo('fR', -0.24, 0.42 - a.root.position.y, hog ? 0.55 : 0.05, 1, [-0.4, 0.2, 1]);
    this.wheels = Object.entries(this.bike.userData.parts).filter(([n]) => n[0] === 'w').map(([, m]) => m);
    this.swingT = 0;
  }
  update(dt, { v = 0, lean = 0 }) {
    this.tilt.rotation.z = damp(this.tilt.rotation.z, lean * 0.5, 7, dt);
    for (const w of this.wheels) w.rotation.x += v * dt / 0.34;
    this.a.pa.lean = lean;
    if (this.swingT > 0) { this.swingT -= dt; this.a.pa.swing = 1 - this.swingT / 0.4 + 0.01; this.grip.w = 0; } else { this.a.pa.swing = 0; this.grip.w = 1; }
    this.a.update(dt);
  }
}

// The Rat Thing: a rigid-part quadruped with a gallop cycle.
export class Hound {
  constructor(s = 1) {
    this.root = new THREE.Group(); const m = this.m = model('rathing', 0x808080, { own: true }); m.scale.setScalar(s); this.root.add(m);
    const P = this.P = m.userData.parts;
    const nest = (c, p) => { c.position.sub(P[p].userData.home); P[p].add(c); };
    for (const n in P) P[n].userData.home = P[n].position.clone();
    nest(P.head, 'torso');
    for (let i = 0; i < 4; i++) { nest(P['k' + i], 'l' + i); nest(P['l' + i], 'torso'); }
    for (let i = 5; i > 0; i--) nest(P['t' + i], 't' + (i - 1)); nest(P.t0, 'torso');
    this.ph = 0; this.t = 0; this.amp = 0;
  }
  update(dt, v, { air = false, heat = 0, lean = 0 } = {}) {
    const P = this.P; this.t += dt; this.amp = damp(this.amp, clamp(v / 6, 0, 1), 8, dt);
    this.ph += dt * Math.min(22, 4 + v * 0.9) * (this.amp > 0.02 ? 1 : 0);
    const A = this.amp, g = this.ph;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, ph = g + (front ? 0 : 2.6) + (i % 2) * 0.5;
      let sw = Math.sin(ph) * 0.75 * A, kn = (front ? 1 : -1) * Math.max(0, Math.cos(ph)) * 0.9 * A;
      if (air) { sw = front ? -1.0 : 0.9; kn = front ? 0.5 : -0.3; }
      P['l' + i].rotation.x = sw; P['k' + i].rotation.x = kn * (front ? 1 : 0.6);
    }
    P.torso.position.y = 0.75 + Math.abs(Math.sin(g)) * 0.08 * A - (1 - A) * 0.02 * Math.sin(this.t * 3);
    P.torso.rotation.x = Math.sin(g + 1) * 0.1 * A; P.torso.rotation.z = lean * 0.3;
    P.head.rotation.x = -Math.sin(g + 1) * 0.1 * A + 0.05;
    for (let i = 0; i < 6; i++) { P['t' + i].rotation.y = Math.sin(this.t * (3 + A * 6) - i * 0.7) * 0.18 - lean * 0.1; P['t' + i].rotation.x = 0.06 * (1 - A) + Math.sin(g - i) * 0.06 * A; }
    setGlow(this.m, 3 + heat * 8);
  }
}
