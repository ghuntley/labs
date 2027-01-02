// Finding the car or boat a seated figure rides in. The stage sets riders down beside their vehicle rather than inside it,
// so a rider looks among its neighbours for one whose seat lies under its hips.
import * as THREE from '../vendor/three.js';

const v = new THREE.Vector3(), box = new THREE.Box3(), inv = new THREE.Matrix4();
// How far below the hip each kind keeps its floor, in metres.
const FLOOR = { sedan: 0.24, cab: 0.24, police: 0.24, boat: 0.16 };

const isVehicle = (o) => o.userData && typeof o.userData.kind === 'string' && Array.isArray(o.userData.seats) && o.userData.seats.length > 0;

// Vehicles hung from the moving things beside `root`.
function near(root) {
  const host = root.parent; if (!host) return [];
  const list = [];
  const walk = (o, d) => {
    if (isVehicle(o)) { list.push(o); return; }
    if (d > 0 && !o.isMesh) for (const c of o.children) walk(c, d - 1);
  };
  for (const c of host.children) if (!c.userData.figure && !c.isMesh) walk(c, c.userData.dynamic ? 3 : 0);
  return list;
}

// The vehicle and seat under a sitter whose root is at `root`, or null.
export function findRide(root) {
  const list = near(root); if (!list.length) return null;
  root.updateWorldMatrix(true, false);
  for (const car of list) {
    let shown = true; for (let o = car; o && o !== root.parent; o = o.parent) if (!o.visible) shown = false;
    if (!shown) continue;
    car.updateWorldMatrix(true, false);
    v.setFromMatrixPosition(root.matrixWorld); car.worldToLocal(v);
    const ud = car.userData, size = ud.size || [2, 1.7, 5];
    if (Math.abs(v.x) > size[0] / 2 || Math.abs(v.z) > size[2] / 2) continue;
    let best = -1, bd = 0.6;
    ud.seats.forEach((s, i) => { const d = Math.hypot(s[0] - v.x, s[2] - v.z); if (d < bd && Math.abs(s[1] - 0.5 - v.y) < 0.35) { bd = d; best = i; } });
    if (best < 0) continue;
    const s = ud.seats[best], kind = ud.kind, closed = kind === 'sedan' || kind === 'cab' || kind === 'police';
    const r = { car, kind, closed, seat: s, index: best, floor: FLOOR[kind] ? s[1] - FLOOR[kind] : null, roof: closed ? size[1] - 0.1 : null, oars: null };
    if (closed && best === 0) r.wheel = [s[0], s[1] + 0.44, s[2] + 0.42];
    if (kind === 'boat' && best === 0 && ud.parts) {
      const oars = Object.values(ud.parts).filter((p) => p.userData.part?.kind === 'oar').map((p) => ({ o: p, grip: inboard(p) }));
      if (oars.length === 2) r.oars = oars;
    }
    return r;
  }
  return null;
}

// Where a hand takes an oar, in the oar's own frame: just short of its inboard end.
function inboard(o) {
  const sd = o.userData.part.side || Math.sign(o.position.x) || 1;
  o.updateWorldMatrix(true, true); inv.copy(o.matrixWorld).invert();
  let end = 0;
  o.traverse((m) => {
    if (!m.isMesh || !m.geometry) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
    end = Math.max(end, sd > 0 ? -box.min.x : box.max.x);
  });
  return new THREE.Vector3(-sd * Math.max(0.1, (end || 0.55) - 0.07), 0, 0);
}

// A point of the vehicle in the body space of figure f.
export function toBody(f, obj, p, out) {
  if (Array.isArray(p)) out.set(p[0], p[1], p[2]); else out.copy(p);
  obj.updateWorldMatrix(true, false);
  return f.root.worldToLocal(out.applyMatrix4(obj.matrixWorld)).divideScalar(f.scale);
}
