// Moving things: craft, biots and the people aboard.
import * as THREE from './three.js';
import { spawn, part, holoMat, stdMat } from './mat.js';
import { person, POSES } from './people.js';
import { plume, glow } from './fx.js';
import { V } from './kit.js';
import { Decals, decalMesh } from './dress.js';

const ENGINES = { endeavour: [2.6, 40], sita: [0.5, 8], scooter: [0.16, 2.5], missile: [1.3, 16] };
const FINISH = { endeavour: { scale: 6, ground: false, age: 0.8 }, sita: { clad: true, scale: 0.6, ground: false }, scooter: { ground: false, age: 0.7 }, missile: { clad: true, ground: false, age: 0.6 },
  dragonfly: { ground: false, age: 0.3 }, raft: { ground: false }, starfish: { scale: 3, ground: false }, shark: { ground: false } };
// Markings painted on the hulls: [kind, centre, facing, width, height, options].
const LIVERY = {
  endeavour: [-1, 1].flatMap(s => [
    ['name', [s * 6.2, 0.2, -44.5], [s, 0, 0], 7.5, 5, { depth: 3, lift: 0.04 }],
    ['hazard', [s * 7.5, -0.32, -36.5], [s, 0, 0], 3, 2, { depth: 0.3, lift: 0.03 }],
    ['roundel', [s * 13.6, 0.06, 27], [0, 1, 0], 6, 6, { depth: 0.3, lift: 0.04, a: 0.85 }],
  ]),
  missile: [-1, 1].flatMap(s => [
    ['warn', [s * 1.8, 0, -7.5], [0, 0, -1], 0.9, 0.9, { depth: 0.6, lift: 0.02 }],
    ['warn', [s * 2.95, 1.5, -6], [0, 1, 0], 0.8, 0.8, { depth: 0.6, lift: 0.02 }],
    ['scorch', [s * 1.6, 0, 5.4], [s, 0, 0], 1.3, 1.3, { depth: 0.5, lift: 0.02, a: 0.55 }],
  ]).concat([['hazard', [0, 1.6, -0.6], [0, 1, 0], 1.2, 1.2, { depth: 0.4, lift: 0.02, rot: Math.PI / 2 }]]),
  raft: [
    ['roundel', [0, 0.6, -0.55], [0, 1, 0], 0.5, 0.5, { depth: 0.06, a: 0.8 }],
    ['oil', [0.6, 0.6, 1.2], [0, 1, 0], 0.8, 0.8, { depth: 0.06, a: 0.6 }],
    ['scuff', [0, 0.6, 0.6], [0, 1, 0], 1.6, 1.6, { depth: 0.06 }],
  ],
};
const painted = {};
export function livery(name) {
  if (!LIVERY[name]) return null;
  if (!(name in painted)) { const D = new Decals(); for (const l of LIVERY[name]) D.onto(name, ...l); painted[name] = D.geometry(); }
  return painted[name];
}

export function craft(name, o = {}) {
  const root = new THREE.Group(), body = spawn(name, { ...(FINISH[name] || {}), ...o });
  root.add(body);
  const paint = livery(name); if (paint) body.add(decalMesh(paint));
  const c = { root, body, plumes: [], t: 0, name };
  const e = ENGINES[name];
  if (e) for (const k in body.userData.marks) if (k.startsWith('eng')) {
    const p = plume(e[0], e[1], name === 'missile' ? [0.7, 0.4, 1] : [0.45, 0.65, 1]); p.position.fromArray(body.userData.marks[k]); body.add(p);
    const g = glow([0.5, 0.7, 1], e[0] * 8, 1); g.position.copy(p.position); body.add(g);
    c.plumes.push([p, g]);
  }
  c.thrust = k => { for (const [p, g] of c.plumes) { p.visible = g.visible = k > 0.02; p.material.uniforms.uK.value = k; p.scale.set(1, 1, 0.4 + k * 0.8); g.material.uniforms.uK.value = k * 0.8; } };
  c.thrust(0);
  const ringP = part(body, 'ring');
  c.update = dt => { c.t += dt; if (ringP) ringP.rotation.z += dt * 0.5; };
  return c;
}

// Seated rider. `sit` places the hips at the seat.
export async function rider(parent, id, outfit, at, clip = 'sit') {
  const p = await person(id, outfit);
  p.play(clip); p.fade = 1; p.pose(0.1);
  p.root.rotation.y = Math.PI;
  p.root.position.set(at[0], at[1] - p.bones[0].position.y + 0.08, at[2] + p.bones[0].position.z);
  parent.add(p.root);
  return p;
}

export async function skybike(id = 'jimmy', { broken = false, pilot = true } = {}) {
  const c = craft('dragonfly');
  const wl = part(c.body, 'wingL'), wr = part(c.body, 'wingR'), pr = part(c.body, 'prop'), tl = part(c.body, 'tail');
  c.ph = { v: 0 }; c.flex = 0; c.parts = { wl, wr, pr, tl };
  if (broken) { wl.scale.set(0.5, 1, 1); wl.rotation.z = 0.25; wr.rotation.set(0.3, -0.7, -0.2); tl.rotation.set(0.3, 0.4, 0.5); }
  if (pilot) {
    const p = c.pilot = await person(id, 'civil');
    p.over = POSES.pedal(c.ph); p.root.rotation.y = Math.PI; p.root.position.set(0, 0.02, -0.05); c.body.add(p.root);
  }
  c.update = (dt, cad = 0, bank = 0, shake = 0) => {
    c.t += dt; c.ph.v += cad * dt; pr.rotation.z += (cad * 0.8 + 0.2) * dt;
    if (!broken) {
      const f = 0.03 + Math.sin(c.t * 2.1) * 0.012 + Math.sin(c.t * 23) * shake * 0.05;
      wl.rotation.z = -f; wr.rotation.z = f; wl.rotation.x = bank * 0.04; wr.rotation.x = -bank * 0.04; tl.rotation.y = bank * 0.3;
    } else { wl.rotation.z = 0.25 + Math.sin(c.t * 17) * 0.08; wr.rotation.x = 0.3 + Math.sin(c.t * 13) * 0.1; }
    c.pilot?.pose(dt);
  };
  return c;
}

export async function raft(crew = ['barnes', 'norton', 'rodrigo', 'jimmy', 'rousseau']) {
  const c = craft('raft'); c.crew = []; c.ids = crew;
  const seats = ['seat4', 'seat0', 'seat1', 'seat2', 'seat3'];
  for (let i = 0; i < crew.length; i++) { const s = c.body.userData.marks[seats[i]]; const p = await rider(c.body, crew[i], crew[i] === 'jimmy' ? 'civil' : 'field', [s[0], s[1] + 0.05, s[2]]); p.over = POSES.seated(i * 0.37, i ? 1 : 0.4); c.crew.push(p); }
  c.update = dt => { for (const p of c.crew) p.pose(dt); };
  return c;
}

export async function scooter(id = 'rodrigo') {
  const c = craft('scooter');
  c.pilot = await rider(c.body, id, 'eva', [0, 0.02, 0.1]);
  const up = c.update; c.update = dt => { up(dt); c.pilot.pose(dt); };
  return c;
}

export function crab() {
  const c = craft('crab'); const P = c.body.userData.parts; c.ph = 0; c.work = 0;
  c.update = (dt, speed = 0, work = 0) => {
    c.t += dt; c.ph += dt * speed * 4;
    const a = Math.min(1, speed);
    for (let i = 0; i < 3; i++) for (const [s, k] of [['L', -1], ['R', 1]]) {
      const ph = c.ph + i * 2.1 + (k > 0 ? Math.PI : 0), l = P[`leg${s}${i}`];
      l.rotation.y = Math.sin(ph) * 0.35 * a; l.rotation.z = k * Math.max(0, Math.cos(ph)) * 0.25 * a;
    }
    P.body.position.y = Math.sin(c.ph * 2) * 0.02 * a;
    P.clawL.rotation.x = Math.sin(c.t * 9) * 0.25 * work; P.clawR.rotation.x = Math.sin(c.t * 9 + 2) * 0.25 * work;
    P.clawL.rotation.y = Math.sin(c.t * 5) * 0.2 * work; P.clawR.rotation.y = -Math.sin(c.t * 5) * 0.2 * work;
  };
  return c;
}

export function spider(o) {
  const c = craft('spider', o); const P = c.body.userData.parts; c.t = Math.random() * 10; c.dir = 1; c.flip = 2;
  c.update = (dt, speed = 0) => {
    c.t += dt; c.flip -= dt; if (c.flip < 0) { c.flip = 1 + Math.random() * 2; c.dir = -c.dir; }
    c.body.rotation.y += dt * (0.4 + speed * 1.6) * c.dir;
    const a = Math.min(1, speed / 3);
    c.body.position.y = Math.abs(Math.sin(c.t * 8)) * 0.12 * a;
    for (let i = 0; i < 3; i++) {
      P['leg' + i].rotation.x = Math.sin(c.t * 10 + i * 2.1) * 0.18 * a;
      P['whip' + i].rotation.x = Math.sin(c.t * 3 + i * 2) * 0.35; P['whip' + i].rotation.z = Math.cos(c.t * 2.3 + i) * 0.3;
    }
  };
  return c;
}

export function starfish() {
  const c = craft('starfish'); const P = c.body.userData.parts;
  P.arm2.scale.setScalar(0.4); P.arm6.scale.setScalar(0.5);
  c.update = dt => {
    c.t += dt;
    for (let i = 0; i < 9; i++) { const a = P['arm' + i], d = V(a.position.x, 0, a.position.z).normalize(); a.quaternion.setFromAxisAngle(V(-d.z, 0, d.x), Math.sin(c.t * 1.5 + i * 0.9) * 0.25); }
  };
  return c;
}

export function walker(name) {
  const c = craft(name, { scale: 4 }); const legs = Object.entries(c.body.userData.parts).filter(([k]) => k.startsWith('leg')).map(([, v]) => v);
  c.update = (dt, sp = 1) => { c.t += dt * sp; legs.forEach((l, i) => { l.rotation.x = Math.sin(c.t * 2 + i * 1.7) * 0.2; }); };
  return c;
}

export function holo(name, color = 0x7fd0ff) {
  const m = holoMat(color);
  const o = spawn(name, { mat: m, holo: m, shadow: false });
  o.traverse(q => { if (q.isMesh) { q.material = m; q.castShadow = false; q.renderOrder = 8; } });
  o.userData.holo = m; return o;
}

// A hologram of Rama itself.
export function holoRama(len = 2, color = 0x7fd0ff) {
  const g = new THREE.Group(), m = holoMat(color), r = len * 0.2;
  const add = (geo, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.userData.own = true; q.renderOrder = 8; g.add(q); return q; };
  add(new THREE.CylinderGeometry(r, r, len, 40, 1, true).rotateZ(Math.PI / 2));
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateZ(-s * Math.PI / 2), s * len / 2);
  add(new THREE.CylinderGeometry(r * 1.01, r * 1.01, len * 0.2, 40, 1, true).rotateZ(Math.PI / 2));
  add(new THREE.ConeGeometry(r * 0.12, len * 0.14, 12).rotateZ(Math.PI / 2), len * 0.45);
  g.userData.holo = m; return g;
}

// A seated simp that looks about and sways its tail.
export function simp(name) {
  const root = spawn(name), head = part(root, 'head'), tail = part(root, 'tail'), ph = Math.random() * 10;
  return { root, update(t, look = 0) { head.rotation.set(Math.sin(t * 0.7 + ph) * 0.12, look + Math.sin(t * 0.4 + ph) * 0.35, Math.sin(t * 0.9 + ph) * 0.08, 'YXZ'); tail.rotation.y = Math.sin(t * 1.1 + ph) * 0.25; root.scale.y = root.scale.x * (1 + Math.sin(t * 2 + ph) * 0.012); } };
}

// Jimmy's shirt, blown into a hollow tube by the rush of air. Held at y = 0.
export function shirt() {
  const g = new THREE.Group();
  const m = stdMat({ color: 0x9a3430, roughness: 0.9, side: THREE.DoubleSide }, { key: 'shirt',
    vbegin: 'float fl = clamp(position.y, 0., 1.2); transformed.x += sin(uTime * 17. + position.y * 7.) * .05 * fl; transformed.z += sin(uTime * 13. + position.x * 6. + position.y * 5.) * .06 * fl; transformed.xz *= 1. + .08 * sin(uTime * 9. + position.y * 8. + atan(position.z, position.x + 1e-4) * 3.) * fl;',
    vhead: 'uniform float uTime;\n', color: 'float fold = sin(atan(vOP.z, vOP.x + 1e-4) * 9. + vOP.y * 5. + sin(vOP.y * 11.) ); diffuseColor.rgb *= .78 + .22 * fold; gSSS = vec3(.5, .3, .3); gThru = .8;' });
  const add = (geo) => { const o = new THREE.Mesh(geo, m); o.userData.own = true; o.castShadow = true; g.add(o); return o; };
  const prof = [[0.24, 0], [0.3, 0.1], [0.36, 0.25], [0.39, 0.4], [0.38, 0.55], [0.32, 0.68], [0.2, 0.77], [0.1, 0.8], [0.09, 0.86]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(prof, 28).scale(1, 1, 0.85));
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.07, 0.1, 0.32, 10, 4, true).translate(0, 0.16, 0).rotateZ(-s * 0.7).translate(s * 0.3, 0.58, 0));
  return g;
}
