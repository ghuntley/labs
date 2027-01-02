// Outside: the ships among the stars, and the hull under Grace's boots.
import * as THREE from 'three';
import { model } from '../models.js';
import { planet, sun, stream, halo, hailMary, blipA, beetle, spot, prop } from '../scenery.js';
import { rng, TAU } from '../../util.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const put = (k, o, x, y, z, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.order = 'YXZ'; o.rotation.y = ry; o.scale.setScalar(s); k.root.add(o); return o; };
const SUN = V(-0.8, 0.45, 0.5);
function star(k, x, y, z, r = 6, col = '#ffc890') { const h = put(k, halo(r * 30, col, 1.6, { rays: 1, core: 1.5 }), x, y, z); return h; }
function chain(k, a, b, n = 40) { const A = V(...a), B = V(...b); for (let i = 0; i < n; i++) { const p = A.clone().lerp(B, i / n); k.beam('#a08a6a:steel', p.toArray(), A.clone().lerp(B, (i + 0.7) / n).toArray(), 0.12, { seg: 4, loose: true }); } }

function space(k, o) {
  k.reachOut = 2500; k.theme = 'none'; k.over = { sun: [-60, 28] };
  const W = (size, half, x = 0, y = 0, z = 0, yaw = 0, pitch = 0.12) => { k.wide = { x, y, z, size, half, yaw, pitch }; };
  if (o.sol) {
    const S = put(k, sun(14, '#ff9a40', { k: 1.5 }), -22, -4, -10); k.tick(dt => { S.userData.spin.rotation.y += dt * 0.02; });
    const v = put(k, planet(2.2, 'venus', V(-1, 0.1, 0.3)), 24, -8, 0);
    put(k, stream([[-22, 9, -10], [-21, 22, -9], [-8, 26, -6], [10, 14, -3], [23, -7, 0]], 0.5, 3.2, '#ff2a18', { a: 1.3 }), 0, 0, 0);
    put(k, stream([[-22, 9, -10], [-21, 22, -9], [-8, 26, -6], [10, 14, -3], [23, -7, 0]], 0.2, 1.0, '#ff7050', { a: 1.2, flow: 0.12 }), 0, 0, 0);
    put(k, model('probe'), 17, 2, 6, -0.6, 0.35);
    W(20, 36, 2, 6, 0, 0, 0.05); return;
  }
  if (o.erid) {
    const p = put(k, planet(16, 'erid', V(-1, 0.3, 0.5)), 6, 0, 0); p.rotation.z = 0.3; k.tick(dt => { p.userData.spin.rotation.y += dt * 0.06; });
    for (let i = 0; i < 5; i++) { // a fierce magnetic field
      const g = new THREE.Group(); g.rotation.y = i / 5 * PI;
      for (const s of [-1, 1]) for (const e of [26, 36]) g.add(stream([[s * 3, 15, 0], [s * e * 0.6, 20 + e * 0.2, 0], [s * e, 0, 0], [s * e * 0.6, -20 - e * 0.2, 0], [s * 3, -15, 0]], 0.18, 0.18, '#50d0a0', { a: 0.12 }));
      p.add(g);
    }
    star(k, -300, 80, -500, 8, '#ffb070');
    W(24, 40, 2, 0, 0, 0.2, 0.15); return;
  }
  if (o.blip) {
    const dock = o.dock;
    const hm = put(k, new THREE.Group(), dock ? -14 : -30, dock ? -8 : -12, dock ? 25 : 10);
    const ship = hailMary(); ship.position.z = 3; hm.add(ship); hm.rotation.y = dock ? PI / 2 + 0.2 : 1.2;
    const b = put(k, blipA(), dock ? 45 : 55, dock ? 14 : 16, dock ? -80 : -130, dock ? 1.3 : 1.9); b.rotation.z = 0.3;
    star(k, -500, 200, -700, 7);
    if (dock) {
      k.beam('#7a6650:xeno', [-8, -6, 20], [35, 10, -65], 1.8, { seg: 8 });
      for (let i = 0; i < 4; i++) k.beam('#5e5650:xeno', [-14 + i * 5, -5, 22], [20 + i * 8, 6 + i * 3, -62], 0.4, { seg: 5 });
      k.fxAt.clunk = [-8, -6, 20];
      W(40, 72, 10, 2, -20, -0.3, 0.15);
    } else W(40, 75, 5, 0, -40, -0.2, 0.1);
    k.shadow = 40; k.shadowAt = [hm.position.x, hm.position.z];
    const bot = put(k, model('hullbot'), b.position.x - 20, b.position.y + 14, b.position.z + 12, 0.5, 3);
    const cyl = model('canister'); cyl.scale.setScalar(8); const glow = halo(4, '#ffd0a0', 1); cyl.add(glow); glow.scale.setScalar(0.125);
    let t0 = 0; prop(k, 'robot', bot, on => { t0 = 0; cyl.visible = on; }); k.root.add(cyl); cyl.visible = false;
    let spinning = 0, spin = 0; prop(k, 'spin', null, (on, snap) => { spinning = on ? 1 : 0; if (snap) spin = spinning; });
    k.tick((dt, t) => {
      if (cyl.visible) { t0 += dt; cyl.position.lerpVectors(bot.position, hm.position, Math.min(0.9, 0.05 + t0 * 0.03)); cyl.rotation.x = t; }
      spin += (spinning - spin) * Math.min(1, dt * 1.5); if (spin > 0.01) { ship.userData.split(spin * 30, spin); ship.position.z = 3 - spin * 15; hm.rotation.x += dt * 0.8 * spin; b.rotation.z += dt * 0.5 * spin; }
      hm.position.y += Math.sin(t * 0.3) * 0.002;
    });
    return;
  }
  if (o.adrian) {
    const low = o.fish;
    const p = put(k, planet(400, 'adrian', V(-0.8, 0.6, 0.3), { hot: low ? 0.12 : 0 }), 0, low ? -470 : -520, low ? -250 : -420);
    k.tick(dt => { p.userData.spin.rotation.y += dt * 0.004; });
    star(k, -600, 260, -900, 8);
    k.over = { sun: [-70, 35], gnd: '#3a7a50', fill: 0.6 };
    const g = put(k, new THREE.Group(), 0, 0, 0);
    if (o.fish) {
      const ship = hailMary({ thrust: 1.2 }); g.add(ship); g.rotation.x = -PI / 2 + 0.5; g.rotation.y = 0.9;
      chain(k, [4, 12, 2], [10, -120, 6], 120);
      put(k, halo(120, '#ff4020', 0.7, { core: 0.3 }), -25, -60, -15);
      k.tick((dt, t) => { g.position.y = Math.sin(t * 0.7) * 0.8; ship.userData.thrust(1.1 + Math.sin(t * 20) * 0.08); });
      W(38, 50, 0, -6, 0, 0, 0.12);
    } else if (o.beetles) {
      const ship = hailMary({ gone: [1] }); g.add(ship); g.rotation.y = 1.1;
      for (let i = 0; i < 3; i++) { const b = beetle(1); const a = i * TAU / 3; b.position.set(Math.cos(a) * 9, Math.sin(a) * 9, -12); b.scale.setScalar(2.5); b.rotation.y = PI / 2; ship.add(b); }
      k.tick((dt, t) => { ship.rotation.z += dt * 1.2; g.rotation.x = Math.sin(t * 0.8) * 0.4; });
      W(26, 40, 0, 0, 0, 0, 0.15);
    } else {
      const ship = hailMary(); g.add(ship); g.rotation.y = 1.2; g.position.set(-18, 2, 0);
      k.tick(dt => { g.position.x += dt * 0.4; });
      W(40, 70, 0, -14, 0, 0, 0.12);
    }
    k.shadow = 40; return;
  }
  if (o.depart) {
    const hm = put(k, hailMary({ thrust: 0.8 }), -10, -12, 0, 1.75); const b = put(k, blipA({ thrust: 0.8 }), 60, 22, -260, 1.95);
    k.tick(dt => { b.position.x += dt * 2; b.position.z -= dt * 3; hm.position.x += dt * 0.5; });
    W(38, 70, 0, 0, -30, -0.3, 0.1); k.shadow = 40; return;
  }
  if (o.drive) {
    const hm = put(k, hailMary({ thrust: 1.3 }), 0, 0, 0, 2.3); hm.rotation.x = -0.1;
    star(k, 500, 100, -800, 4, '#ffe0b0');
    k.tick((dt, t) => hm.userData.thrust(1.2 + Math.sin(t * 25) * 0.06));
    W(22, 40, -5, 0, 5, 0.2, 0.15); k.shadow = 40; return;
  }
  if (o.launch) {
    const hm = put(k, hailMary(), -4, 0, 0, 1.3);
    const bs = [0, 1, 2, 3].map(i => { const b = put(k, beetle(1.5), 0, 0, 0, 1.3, 2.5); b.userData.o = V(18, (i - 1.5) * 3, -3 + (i % 2) * 4); return b; });
    k.tick((dt, t) => bs.forEach((b, i) => { const u = ((t * 0.12 + i * 0.08) % 1); b.position.copy(b.userData.o).add(V(u * u * 160, (i - 1.5) * u * 14, -u * u * 40)); b.rotation.x = -(i - 1.5) * 0.08; }));
    star(k, 700, 60, -300, 5, '#ffe0b0');
    W(28, 52, 16, 0, 0, -0.2, 0.12); k.shadow = 40; return;
  }
  if (o.sweep) {
    const g = put(k, new THREE.Group(), 0, 0, 0); const hm = hailMary({ thrust: 1.5 }); hm.position.z = 5; g.add(hm);
    for (const p of hm.userData.plumes) p.scale.set(1.3, 1.3, 5);
    k.tick(dt => { g.rotation.y += dt * 0.35; });
    W(45, 80, 0, 0, 0, 0, 0.6); k.shadow = 40; return;
  }
  // title: the two ships over Adrian
  const p = put(k, planet(500, 'adrian', V(-0.9, 0.55, 0.1)), 260, -640, -560); k.tick(dt => { p.userData.spin.rotation.y += dt * 0.004; });
  const hm = put(k, hailMary({ thrust: 0.7 }), 0, -6, 10, 1.2); hm.rotation.x = -0.08; hm.rotation.z = 0.15;
  for (const q of hm.userData.plumes) q.scale.set(1, 1, 0.7);
  const b = put(k, blipA({ thrust: 0.5 }), 75, 42, -230, 1.3); b.rotation.z = 0.4;
  star(k, -420, 300, -1100, 8);
  put(k, stream([[-420, 310, -1100], [-380, 560, -1100], [0, 600, -1000], [300, 300, -850], [330, -150, -700]], 6, 40, '#ff2a18', { a: 0.45 }), 0, 0, 0);
  k.tick((dt, t) => { hm.position.y = -6 + Math.sin(t * 0.4) * 0.6; hm.userData.thrust(0.7 + Math.sin(t * 20) * 0.04); });
  k.over = { sun: [-65, 30], gnd: '#2a5a40', fill: 0.5 };
  W(36, 58, 12, 8, -20, 0.1, 0.08); k.wide.tall = { x: 2, y: -6, z: 10, size: 40, half: 32, yaw: 0.35, pitch: 0.08 }; k.shadow = 40;
}

/** A stretch of hull to stand on, running along x. */
export function hullDeck(k, len = 16, R = 3.4, o = {}) {
  const key = o.key || '#d8d6d0:hull';
  k.add(key, new THREE.CylinderGeometry(R, R, len, 48, 1, true).rotateZ(PI / 2), { y: -R, ao: false, shape: { kind: 'shell', max: 0.3 } });
  for (let x = -len / 2 + 1; x < len / 2; x += 3) k.torus('#8c9298:hull', x, -R, 0, R + 0.01, 0.05, { upright: true, ry: PI / 2, seg: 48 });
  for (const z of [-1.1, 1.1]) { const y = Math.sqrt(R * R - z * z) - R; k.beam('#d8a818:smooth', [-len / 2, y + 0.12, z], [len / 2, y + 0.12, z], 0.025); for (let x = -len / 2; x <= len / 2; x += 1.5) k.box('#8c9298:steel', x, y - 0.02, z, 0.06, 0.14, 0.06); }
  const r = rng(o.seed || 3);
  for (let i = 0; i < len * 1.2; i++) {
    const x = r.r(-len / 2, len / 2), a = r.r(-1.3, 1.3); if (Math.abs(a) < 0.4 || (o.clear && a > 0)) continue;
    const w = r.r(0.3, 1.2), h = r.r(0.08, 0.35), d = r.r(0.3, 0.8);
    k.add(r.pick(['#c8a040:gold', '#b0b4b8:steel', '#8c9298:hull', '#30343a:smooth', '#c8c8c4:hull']), new THREE.BoxGeometry(w, h, d), { x, y: -R + Math.cos(a) * (R + h / 2 - 0.03), z: Math.sin(a) * (R + h / 2 - 0.03), rx: a, ao: false });
  }
}

function hull(k, o) {
  k.reachOut = 2500; k.theme = 'none'; k.over = { sun: [-55, 32] };
  hullDeck(k, 24, 3.4);
  const tail = put(k, model('hm_tail', { glow: o.fish ? 1 : 0.1 }), -12, -3.4, 0, PI / 2);
  if (o.bays) tail.userData.parts[1].visible = false;
  k.cyl('#d8d6d0:hull', 12, -3.4, 0, 3.4, 6, { r1: 0.4, rz: -PI / 2, seg: 40 });
  const h = k.put('hatch', -4, 0.02, 0, 0, 1.2); h.rotation.x = -PI / 2;
  spot(k, 'start', -1.5, 0.1, 0.9, { stand: true });
  if (o.blip) {
    const b = put(k, blipA(), 10, 22, -190, 1.9); b.rotation.z = 0.35; star(k, -500, 250, -700, 8);
    if (o.bays) { k.beam('#7a6650:xeno', [-9, -3, -3], [-5, 15, -165], 1.5, { seg: 8 }); }
  }
  if (o.adrian) {
    const p = put(k, planet(500, 'adrian', V(-0.8, 0.7, 0.4), { hot: o.fish ? 0.12 : 0 }), 100, -540, -650);
    k.over = { sun: [-55, 35], gnd: '#3a7a50', fill: 0.7, rim: [0.4, 0.8, 0.55] };
    if (o.spin) { k.roll = 0.12; k.tick(dt => { p.userData.spin.rotation.y += dt * 0.05; }); for (let i = 0; i < 4; i++) put(k, beetle(), 6 + i * 1.3, 0.25, (i % 2 ? 0.5 : -0.5), PI / 2, 0.8); }
    else if (!o.fish) k.put('sampler', 2.5, 0, -0.6, 0, 1.5);
    if (o.fish) {
      const w = k.put('winch', 3, 0, -0.3, 0.3, 1.4); k.tick(dt => { w.userData.parts[1].rotation.x += dt * 4; });
      k.beam('#a08a6a:steel', [3, 0.7, -0.3], [4, -60, -30], 0.03, { seg: 4 });
      put(k, halo(500, '#ff4020', 1.0, { core: 0.4 }), -150, -150, -400); put(k, halo(200, '#ff7040', 0.8), -60, -20, -60);
      k.over = { sun: [-70, 20], sunC: '#ffb090', gnd: '#a03020', fill: 0.8, rim: [1, 0.4, 0.25] };
      k.lamp(-6, 1, -2, '#ff5020', 30, 20, true);
      k.fx = fx => fx.stream(40, () => fx.add.add(-10 + Math.random() * 20, -3, -4 - Math.random() * 10, 0.5, 4 + Math.random() * 4, 0, 3, 0.06, 0.02, 5, 1.5, 0.4, 1, 0));
    }
  }
  if (o.dark) {
    // the Blip-A's dark flank, fifty metres off
    const r = rng(5);
    k.box('#6a5c50:xeno', 16, -0.5, -2, 14, 0.5, 12);
    for (let i = 0; i < 30; i++) k.box(r.pick(['#7a6650:xeno', '#5e5650:xeno', '#8a7a66:xeno']), r.r(10, 23), 0, r.r(-8, 4), r.r(0.5, 2.5), r.r(0.05, 0.5), r.r(0.5, 2), { ry: r.r(-0.5, 0.5) });
    k.beam('#4e463e:xeno', [13.5, 0, -1], [13.8, 4, -1.2], 0.12, { r1: 0.04, seg: 5 }); k.beam('#4e463e:xeno', [12.8, 3.2, -1.15], [14.8, 3.2, -1.15], 0.05, { seg: 4 });
    put(k, blipA(), 60, -30, -120, 1.2);
    spot(k, 'target', 12.5, -0.5, 0.8, { stand: true });
    k.lamp(12, 2.5, 1.5, '#c0d0ff', 8, 10); k.lamp(-1, 2.5, 1.5, '#c0d0ff', 6, 10);
    k.fxAt.bang = [13, 0.1, -0.5]; k.over = { sun: [-40, 40] };
  }
  k.fxAt.throw = [-1, 1.6, 0];
  k.wide = { x: 0, y: 2, z: -2, size: 4, half: 7, yaw: 0.3, pitch: 0.12 }; k.shotK = 1.9; k.pitch = 0.06; k.yaw = 0.25; k.keyI = 4; k.shadow = 10;
  if (o.dark) k.shadowAt = [6, 0];
}

export const SPACE = {
  space: { mood: 'space', r: 40, open: true, vista: true, amb: 'hum', build: space, moodFor: o => (o.launch || o.sweep || o.depart ? 'void' : 'space') },
  hull: { mood: 'space', r: 10, open: true, amb: 'air', build: hull, moodFor: o => (o.dark ? 'void' : 'space') },
};
