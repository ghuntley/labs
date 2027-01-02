// Behaviour of the flyable craft.
import * as THREE from '../gfx/three.js';
import { rig } from './rig.js';
import { DECALS } from './marks.js';
import { F, ON, bank, seg } from './feel.js';

export const flick = (t, s = 0) => (ON.flicker ? 1 + F.engineFlickerK * (Math.sin(t * F.engineFlickerHz + s) * 0.6 + Math.sin(t * F.engineFlickerHz * 1.73 + s * 2) * 0.4) : 1);

// Height of a craft's underside above the floor, or Infinity in open space.
export function clearance(p, V) {
  const g = p.g || V?.g; if (!g?.set || g.set.floor === null || !g.world) return Infinity;
  return p.y - g.world.ground(p.x, p.z, p.y + 0.5) - (p.def?.ride || 0) * p.scale;
}
// A centred craft dropped straight onto a ground mark would be half buried; stand it on its wheels instead.
// Only craft that start exactly on the floor are lifted, so lifts and scripted moves are left alone.
export function settle(R, p, V) {
  const ride = (p.def?.ride || 0) * p.scale; if (!ride || p.o?.sink) return 0;
  if (R.lifted === undefined || R.cut !== p.cut) { R.cut = p.cut; R.lifted = p.o?.park || Math.abs(clearance(p, V) + ride) < 0.05; R.liftY = p.y; }
  const lift = R.lifted ? ride : 0;
  R.root.position.y = lift / p.scale;
  return lift;
}
export const opts = (id, p, o) => ({ decals: DECALS[id], own: true, lod: p?.o?.lod, ...o });

export async function eagle5(V, p) {
  const R = await rig('fleet/eagle5', opts('eagle5', p, { surf: { unit: 1, grime: 1.1 } }));
  const P = R.parts, S = bank({ thrust: F.thrustS, hyper: F.hyperS, door: [F.doorS, F.overshootK], hatch: F.hatchS, ladder: F.ladderS, married: 0, damage: 1, gear: F.gearS, lights: 0.3 });
  const rest = n => P[n].userData.rest;
  return {
    root: R.root, rig: R, dispose: R.dispose,
    update(dt, p, V) {
      const lift = settle(R, p, V), landed = lift > 0 || clearance(p, V) < 0.6;
      const st = p.st; S.step({ lights: 1, ...st, gear: landed && !st.gear ? 1 : st.gear, hatch: Math.max(st.hatch || 0, st.ladder > 0 ? 1 : 0) }, dt);
      const t = V.time;
      R.chan[1] = S.thrust * flick(t) * (1 + S.hyper * 0.6); R.chan[2] = seg(S.hyper, 0.6, 1) * flick(t, 2); R.chan[3] = S.lights; R.chan[4] = 1;
      R.glow(1, 0.7 + S.hyper * 1.2);
      P.door.rotation.y = -S.door * 1.75;
      P.step.visible = S.door > 0.3 && S.gear > 0.5; P.step.position.x = rest('step').x + (1 - seg(S.door, 0.3, 1)) * 0.6;
      P.hatch.rotation.x = S.hatch * 1.7;
      for (let i = 0; i < 3; i++) { const L = P['ladder' + i]; L.visible = S.ladder > 0.01; L.position.y = rest('ladder' + i).y + 1.5 - seg(S.ladder, i / 3 * 0.8, i / 3 * 0.8 + 0.47) * (1.5 + i * 1.45) ; }
      const open = seg(S.hyper, 0, 0.5), out = seg(S.hyper, 0.35, 0.9);
      P.cover.rotation.x = -open * 1.75;
      P.hyper.visible = S.hyper > 0.02; P.hyper.position.z = rest('hyper').z + (1 - out) * 0.6 - 0.1;
      P.gear.visible = S.gear > 0.02; P.gear.position.y = rest('gear').y + (1 - S.gear) * 0.55;
      P.wedding.visible = S.married > 0.5; R.group('married', S.married > 0.5);
      if (P.wedding.visible) P.wedding.rotation.x = Math.sin(t * 9) * 0.004;
      P.scorch.visible = S.damage > 0.3; R.u.uK2.value.x = S.damage * 0.4;
      R.lod(V, p);
    },
  };
}

// Widen the sun's shadow box so capital ships shade themselves. The nearest large hull to the focus wins.
const _v = new THREE.Vector3();
export function shade(R, p, V) {
  if (!ON.autoShadow || !V?.R || V.g?.set?.floor !== null) return;
  const r = R.md.radius * p.scale, Rn = V.R;
  const st = (Rn.userShadow ||= { base: Rn.shadowR, want: 0, t: -1 });
  if (st.t !== V.time) { if (st.t >= 0) Rn.shadowR = st.want || st.base; st.want = 0; st.t = V.time; }
  if (r < 60) return;
  R.root.getWorldPosition(_v);
  const d = _v.distanceTo(V.focus);
  if (d > r * 1.5) return;
  // cover what the lens sees of the hull, in coarse steps so the map does not swim
  const camD = V.R.cam.position.distanceTo(V.focus);
  let want = Math.min(F.shadowMaxM, Math.max(F.shadowMinM * 2, Math.min(r, camD * 1.2)));
  want = 2 ** Math.ceil(Math.log2(want));
  st.want = Math.max(st.want, Math.min(want, 2048));
}

export async function spaceball1(V, p) {
  const R = await rig('fleet/spaceball1', opts('spaceball1', p, { surf: { unit: 25, grime: 1, dao: 0.6, dust: 0, amb: 0.75 }, lodK: 5, cell: 400, cellFar: 1100 }));
  const P = R.parts, S = bank({ thrust: F.thrustS, jam: F.jamS, bay: F.bayS, hyper: F.hyperS, lights: 0.5 });
  let spin = 0.5;
  return {
    root: R.root, rig: R, dispose: R.dispose,
    update(dt, p, V) {
      S.step({ lights: 1, ...p.st }, dt); const t = V.time;
      R.chan[1] = S.thrust * (0.97 + 0.03 * Math.sin(t * 7)) * (1 + S.hyper); R.chan[3] = S.lights * (S.jam > 0.5 && ON.flicker ? 0.85 + 0.15 * Math.sin(t * 13) : 1); R.chan[4] = 0.15 + S.bay;
      R.glow(1, 0.8 + S.hyper * 3);
      if (ON.idle) spin += dt * F.radarTurnRadS * (1 - S.jam);
      const wob = S.jam > 0.05 && ON.idle ? Math.sin(t * 17) * 0.05 * S.jam : 0;
      P.radar.rotation.y = Math.sin(spin) * 1.1 + wob;
      P.dish.rotation.x = S.jam * 0.25 + wob;
      P.jam.visible = S.jam > 0.02; P.jam.scale.setScalar(0.2 + 0.8 * S.jam);
      P.jaw.rotation.x = S.bay * 0.6;
      R.lod(V, p); shade(R, p, V);
    },
  };
}

export async function mercedes(V, p) {
  const R = await rig('fleet/mercedes', opts('mercedes', p, { surf: { unit: 0.6, grime: 0.6, dust: 0 } }));
  const P = R.parts, S = bank({ thrust: F.thrustS, door: [F.doorS, F.overshootK], doorR: [F.doorS, F.overshootK], roof: F.hatchS, lights: 0.3, hyper: F.hyperS });
  return {
    root: R.root, rig: R, dispose: R.dispose,
    update(dt, p, V) {
      const lift = settle(R, p, V); S.step({ lights: 1, ...p.st }, dt); const t = V.time;
      R.chan[1] = S.thrust * flick(t, 1); R.chan[3] = S.lights; R.chan[4] = 0.4 + 0.6 * Math.max(S.door, S.roof, p.st.doorOff ? 1 : 0);
      R.glow(1, 0.8 + S.hyper * 1.5);
      P.doorL.visible = !p.st.doorOff; P.doorL.rotation.z = S.door * 1.25; P.doorR.rotation.z = -S.doorR * 1.25;
      const r = P.roof.userData.rest; P.roof.position.set(r.x, r.y + seg(S.roof, 0, 0.3) * 0.06, r.z - seg(S.roof, 0.2, 1) * 0.85);
      if (ON.idle) R.root.position.y = lift / p.scale + Math.sin(t * F.hoverBobHz * 6.28) * F.hoverBobM * S.thrust;
      R.lod(V, p);
    },
  };
}

// Ground speed of a prop in metres per second, smoothed.
export function odometer() {
  let x, z, cut;
  const o = { v: 0, d: 0 };
  o.step = (p, dt) => {
    o.d = 0;
    if (x !== undefined && cut === p.cut && dt > 0) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < F.wheelMaxM * 4) { o.d = (p.x - x) * Math.sin(p.yaw) + (p.z - z) * Math.cos(p.yaw); o.v += (d / dt - o.v) * Math.min(1, dt * 8); }
    } else if (cut !== p.cut) o.v = 0;
    if (dt > 0 || x === undefined) { x = p.x; z = p.z; cut = p.cut; }
    return o;
  };
  return o;
}

export async function cruiser(V, p) {
  const R = await rig('fleet/cruiser', opts('cruiser', p, { surf: { unit: 0.8, grime: 1, dust: 0.7, dustC: 0xc8a880, low: 0.6 } }));
  const P = R.parts, S = bank({ thrust: F.thrustS, lights: 0.3 }), od = odometer();
  return {
    root: R.root, rig: R, dispose: R.dispose,
    update(dt, p, V) {
      S.step({ lights: 1, ...p.st }, dt); const t = V.time; od.step(p, dt);
      R.u.uK3.value.x = p.y;
      R.chan[1] = S.thrust * flick(t, 3); R.chan[3] = S.lights;
      R.glow(1, 0.6 + Math.min(1, od.v / 20));
      // riders are attached to the prop itself, so the hull stays put and only the pennant moves
      if (ON.idle) P.flag.rotation.y = Math.sin(t * F.flagHz * (0.4 + S.thrust)) * F.flagRad * (0.4 + S.thrust);
      R.lod(V, p);
    },
  };
}

export async function pod(V, p) {
  const R = await rig('fleet/pod', opts('pod', p, { surf: { unit: 0.8, grime: 1, dust: 0 } }));
  const P = R.parts, S = bank({ thrust: F.thrustS, door: [F.doorS, F.overshootK], lights: 0.3 });
  return {
    root: R.root, rig: R, dispose: R.dispose,
    update(dt, p, V) {
      settle(R, p, V); S.step({ lights: 1, ...p.st }, dt);
      R.chan[1] = S.thrust * flick(V.time, 4); R.chan[3] = S.lights; R.chan[4] = S.door;
      P.door.rotation.y = -S.door * F.hatchOpenRad;
      R.lod(V, p);
    },
  };
}

export async function fighter(V, p) {
  const R = await rig('fleet/fighter', opts('fighter', p, { surf: { unit: 1.5, grime: 1, dust: 0, dao: 0.5 }, lodK: 10 }));
  const S = bank({ thrust: F.thrustS, lights: 0.3, hyper: F.hyperS }), seed = (p?.x || 0) * 0.37;
  return {
    root: R.root, rig: R, dispose: R.dispose,
    update(dt, p, V) {
      settle(R, p, V); S.step({ lights: 1, ...p.st }, dt);
      R.chan[1] = S.thrust * flick(V.time, seed) * (1 + S.hyper * 0.6); R.chan[3] = S.lights;
      R.glow(1, 0.8 + S.hyper * 1.5);
      R.lod(V, p);
    },
  };
}
