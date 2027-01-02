// The light baked for a set once it is built: bounce off the floor, occlusion at the foot of things, and lit air.
import * as THREE from '../gfx/three.js';
import { U } from '../gfx/mats.js';
import { BOUNDS } from '../gfx/modelindex.js';
import { albedoOf, applyBake } from '../gfx/bake.js';
import { ageOf, SCORCHED } from './dress.js';
import { clamp } from '../util.js';
import { lightRoom } from './light-room.js';
import { LU, RIG, KEY_LAYER, facing, balance } from '../gfx/light-rig.js';

const rect = s => ({ x: s.c[0], z: s.c[2], hw: s.h[0], hd: s.h[2], a: Math.atan2(s.ax[2][0], s.ax[2][2]) });
const AIRY = new Set(['rug', 'canopy', 'fence', 'lamp', 'bollard', 'keypad', 'door', 'bicycle', 'telescope', 'oldscope', 'floorlamp', 'wheat', 'banner', 'redflag', 'loudspeaker', 'ironpost', 'candles', 'sapling', 'soldier', 'bigdish', 'midish', 'watchtower', 'pillar', 'swing', 'monument', 'blackboard', 'weaponrack', 'trunk', 'cart', 'groundcab', 'stove']);
const LEGGY = new Set(['desk', 'table', 'longtable', 'trestle', 'chair', 'officechair', 'gardenchair', 'parkbench', 'bench3', 'gurney', 'cot', 'plant', 'workbench', 'woodtable', 'wooddesk', 'stool', 'woodchair', 'plankbed', 'bunk', 'roundtable', 'darkbench', 'brazier', 'lowtable', 'pooltable']);

export function lightSet(S, R) {
  const M = S.M, k = S.k, sc = S.L.scale, Z = S.L.zones;
  const age = ageOf(S);
  const moss = S.inside ? 0 : ['rain', 'gloom', 'overcast', 'crater'].includes(S.mood) ? 0.6 : SCORCHED.includes(S.mood) || S.barren ? 0 : S.moss ?? 0.25;
  U.uAgeW.value.set(age * (S.inside ? 0.8 : 0.9), moss, S.inside ? 0 : 1, 0);

  const boxes = k.built || k.boxes, floors = [];
  let base = [0.2, 0.2, 0.2], big = 0;
  for (const l of k.lands) { base = albedoOf(l.mat, l.col); big = Infinity; }
  const y0 = Z.length ? Math.min(...Z.map(q => Math.min(q.y0, q.y1))) : 0, y1 = Z.length ? Math.max(...Z.map(q => Math.max(q.y0, q.y1))) : 0;
  for (const s of [...k.slabs, ...boxes]) {
    if (!s.col || s.slab === -1 || s.ax[1][1] < 0.99) continue;
    const top = s.hi[1]; if (Math.abs(top - y0) > 0.3 * sc || (!s.slab && s.h[0] * s.h[2] < 4)) continue;
    const alb = albedoOf(s.top || s.mat, s.topC || s.col), area = s.h[0] * s.h[2];
    floors.push({ ...rect(s), alb, area, top });
    if (area > big) { big = area; base = alb; }
  }
  floors.sort((a, b) => a.top - b.top || b.area - a.area);
  const sun = new THREE.Color(M.sun).multiplyScalar(M.sunK * Math.max(0.2, Math.sin(M.el * Math.PI / 180)));
  const pad = 10 * sc; let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of Z) b = [Math.min(b[0], q.x0 - pad), Math.min(b[1], q.z0 - pad), Math.max(b[2], q.x1 + pad), Math.max(b[3], q.z1 + pad)];
  const level = Z.length && y1 - y0 < 1.5 * sc && !S.L.boat && Math.max(b[2] - b[0], b[3] - b[1]) < 400 * sc;
  if (!level) {
    applyBake(null); U.uOccP.value.z = y0; U.uOccP.value.w = sc;
    U.uBounce.value.set(sun.r * base[0], sun.g * base[1], sun.b * base[2]).multiplyScalar(Z.length ? 0.8 : 0);
  } else {
    U.uBounce.value.set(0, 0, 0);
    const ground = (x, z) => S.L.ground(x, z);
    const blocks = [];
    for (const s of [...boxes, ...k.slabs]) {
      if (s.slab || s.ax[1][1] < 0.9) continue;
      const g = ground(s.c[0], s.c[2]), h = s.hi[1] - g;
      if (s.lo[1] > g + 0.25 * sc || h < 0.12 * sc) continue;
      blocks.push({ ...rect(s), h, k: Math.min(1, 0.4 + h / sc) });
    }
    for (const c of k.rounds) { const g = ground(c.x, c.z); if (c.y < g + 0.3 && c.h > 0.5 && c.r > 0.08) blocks.push({ x: c.x, z: c.z, hw: c.r * 0.8, hd: c.r * 0.8, h: c.h, k: 0.8 }); }
    for (const p of S.props) {
      if (p.layer || p.live || AIRY.has(p.name) || p.rx || p.rz) continue;
      const B = BOUNDS[p.name], s = p.s, h = B[4] * s, g = ground(p.x, p.z);
      if (h < 0.25 || p.y > g + 0.3 * sc + 0.2 || p.y < g - 3 * s) continue;
      const cx = (B[0] + B[3]) / 2 * s, cz = (B[2] + B[5]) / 2 * s, co = Math.cos(p.ry), si = Math.sin(p.ry), leg = LEGGY.has(p.name), f = leg ? 0.8 : 0.92;
      blocks.push({ x: p.x + cx * co + cz * si, z: p.z - cx * si + cz * co, hw: (B[3] - B[0]) / 2 * s * f, hd: (B[5] - B[2]) / 2 * s * f, a: p.ry, h, k: leg ? 0.55 : 0.95 });
    }
    const sunIn = S.inside ? 0.5 : 0.8;
    applyBake({ bounds: b, y: y0, scale: sc, floors, blocks, lights: k.lights, base, gain: (S.over.field ?? M.field) * 1.6, sun: [sun.r * sunIn, sun.g * sunIn, sun.b * sunIn], res: R.q.detail ? 512 : 256 }, 1, 0.75);
  }
  // how much the air shows the light passing through it
  const fog = M.fog;
  R.air = S.inside
    ? { lamps: 0.0007 * Math.min(1.6, 0.6 + fog * 30) * (S.haze ?? 1), gi: 0.6, y: y0 }
    : { sun: (M.sunK > 1.5 && (M.disc ?? 1) > 0.3 || S.L.sky) && sc === 1 ? Math.min(0.0009, 0.0004 + fog * 0.1) : 0, lamps: S.night || S.L.sky ? 0.0005 : 0, gi: 0.4, y: y0, outside: 1 };
  // after every other hook, so that what they add is lit and casts light too
  if (R.stage) S.after(() => {
    R.stage(S, look => lightRoom(S, R, look));
    if (R.rig) { U.uOccP.value.y *= 0.8; R.warmRig(); }
  });
}

const KA = new THREE.Vector3(), KB = new THREE.Vector3(), KC = new THREE.Vector3(), KD = new THREE.Vector3(), KH = new THREE.Vector3(), KF = new THREE.Vector3();
const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;
const PR = {};

// The people nearest the subject throw soft shadows from every lamp.
function bodies(V, G, f) {
  const out = G.bodies; out.length = 0; if (!RIG.bodies) return;
  const near = [];
  const one = a => { if (!a.root.visible || a.u?.uFx?.value.y > 0.2) return; const p = a.root.position, d = (p.x - f.x) ** 2 + (p.z - f.z) ** 2; if (d < 144) near.push([d, a]); };
  if (V.actors) for (const a of V.actors.values()) one(a);
  for (const a of V.extras || []) one(a);
  near.sort((a, b) => a[0] - b[0]);
  const T = V.S.table;
  if (T) { const c = Math.cos(T.a), s = Math.sin(T.a); out.push([T.x - c * 0.7, 0.62, T.z + s * 0.7, T.x + c * 0.7, 0.62, T.z - s * 0.7, 0.5, 0.7]); }
  for (const [, a] of near) {
    if (out.length >= RIG.bodies) break;
    a.root.updateMatrixWorld();
    const H = a.bone('head').getWorldPosition(KH), P = a.bone('hips').getWorldPosition(KF), y = a.root.position.y;
    const low = H.y - y < 0.7;
    out.push([P.x, low ? P.y : Math.max(y + 0.25, P.y - 0.55), P.z, H.x, H.y + 0.02, H.z, 0.18, 0.75]);
  }
}

const LIT = [0, 0, 0], SHADE = [0, 0, 0], BAL = {}, KO = new THREE.Vector3(), KCEN = new THREE.Vector3();
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Keys the face in shot from the side the room's own light comes from, in that light's colour.
// The room's light on the subject is measured on both cheeks and balanced to a clear ratio of key to fill.
export function faceKey(V, g, S, R) {
  const M = R.mood || S.M, G = R.rig;
  if (!R.r) return; // headless
  const now = V.cine ? 'cine' : V.shot || V.form;
  if (now !== V.litShot || V.litSet !== S) { R.post.cut = true; V.litShot = now; V.litSet = S; }
  R.fast = g.form !== 'foot';
  S.litPeople = V.root;
  if (R.post.hist && V.actors) {
    const mv = R.post.movers; mv.length = 0;
    for (const a of V.actors.values()) if (a.root.visible) mv.push(a.root);
    if (mv.length > 4) mv.sort((a, b) => a.position.distanceToSquared(V.camPos) - b.position.distanceToSquared(V.camPos));
  }
  if (G) {
    G.people = V.root; bodies(V, G, R.focus);
    // people in the wider shot catch a little light from over the camera's shoulder
    KC.subVectors(V.camPos, V.camLook); const a = Math.atan2(KC.x, KC.z) + 0.6; LU.uBodyD.value.set(Math.sin(a) * 0.8, 0.6, Math.cos(a) * 0.8);
  }
  LU.uFaceC.value.w = 0; LU.uKick.value.w = 0; LU.uFillC.value.w = 0; LU.uEye.value.w = 0; LU.uFaceK.value.set(1, 1, 0, 0);
  R.post.meter.uniforms.uSubj.value.set(0, 0, 1, 0);
  const dark = S.inside || (M.night ?? 0) > 0.6 || M.sunK < 2;
  const shot = V.shot && !V.cine ? V.shot : null, subj = shot?.subj && !shot.subj.gone ? shot.subj : null;
  const f = subj ? V.head(subj, KB) : shot ? KB.copy(V.camLook) : KB.set(g.p.x, g.p.y + 1.5, g.p.z);
  if (G) {
    G.probe(f.x, f.y, f.z, PR);
    G.keyDir = PR.key ? (G.keyDir || new THREE.Vector3()).set(PR.key.x - f.x, PR.key.y - f.y, PR.key.z - f.z).normalize() : null;
  }
  if (g.form !== 'foot' || shot?.still) return;
  // in daylight only faces turned from the sun get a touch of bounce
  if (!dark && !(subj && !G)) return;
  KC.subVectors(V.camPos, f); KC.y = 0; if (KC.lengthSq() < 1e-4) return; KC.normalize();
  const camA = Math.atan2(KC.x, KC.z);
  const act = V.actors?.get((subj || g.p).id);
  const faceA = act ? act.root.rotation.y + (act.look || 0) : camA;

  // a two-shot lights both people
  let other = null, reach = subj ? 1.1 : 1.6; KCEN.copy(f);
  if (subj && shot.dof === 0.5) {
    const o = subj.me ? (g.partner && !g.partner.gone ? g.partner : g.nearestPerson?.()) : g.p;
    if (o && o !== subj && Math.hypot(o.x - subj.x, o.z - subj.z) < 5) { other = V.actors?.get(o.id); V.head(o, KO); reach = f.distanceTo(KO) * 0.5 + 1.1; KCEN.lerp(KO, 0.5); }
  }

  const look = R.look || { key: 1, target: 0.12 }, col = KA;
  let want, dirA, dirK;
  if (G) {
    // irradiance that puts skin a little above middle grey at this room's exposure
    want = clamp(look.target, 0.085, 0.15) * (look.face ?? 32) / Math.max(0.5, M.exp) * (look.key ?? 1);
    const l = Math.max(lum(PR.r, PR.g, PR.b), 1e-4);
    col.set(PR.r / l, PR.g / l, PR.b / l).lerp(KD.set(1.08, 0.99, 0.88), 0.65);
    dirA = Math.atan2(PR.dx, PR.dz); dirK = Math.hypot(PR.dx, PR.dz) / Math.max(PR.amb + PR.dir * 0.6, 1e-3);
  } else {
    const night = (M.night ?? 0) > 0.6;
    want = night ? 0.9 : dark ? 0.7 : 0.6;
    const c = R.sun.color, l = Math.max(lum(c.r, c.g, c.b), 1e-3);
    col.set(c.r / l, c.g / l, c.b / l).lerp(KD.set(1.05, 1, 0.93), 0.5);
    dirA = Math.atan2(R.lightDir.x, R.lightDir.z); dirK = 1;
    if (!dark) { const toSun = Math.sin(faceA) * R.lightDir.x + Math.cos(faceA) * R.lightDir.z; want = 0.7 * clamp(0.4 - toSun, 0, 1); }
  }
  // hold one side for the length of a shot
  const st = V.faceLit ||= { shot: undefined, side: 1, k: 0, fill: 0, gl: 1, ga: 1 };
  const rel = wrap(dirA - camA), turn = wrap(faceA - camA);
  // short lighting: the key falls on the cheek turned away from the lens
  let side = Math.abs(turn) > 0.2 && !other ? Math.sign(turn) : dirK > 0.15 ? (rel >= 0 ? 1 : -1) : 1;
  if (Math.abs(turn) <= 0.2 && dirK > 0.3) side = rel >= 0 ? 1 : -1;
  const fresh = st.shot !== shot || st.S !== S;
  if (!fresh && (shot || Math.abs(Math.sin(rel)) < 0.5)) side = st.side;
  st.shot = shot; st.S = S; st.side = side;

  // about 60 degrees off the nose, on the side away from the lens, so that the near cheek falls into shade
  let a = camA + side * clamp(Math.abs(rel), 1.0, 1.3);
  if (subj && !other) { a = faceA + side * clamp(wrap(a - faceA) * side, 0.8, 1.0); if (Math.abs(wrap(a - camA)) > 1.75) a = camA + side * 1.75; }
  const el = 0.45;
  KD.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
  const fa = camA - side * 0.7; LU.uFillD.value.set(Math.sin(fa), 0.15, Math.cos(fa)).normalize();

  let k = want, fill = 0, gl = 1, ga = 1;
  if (G) {
    const body = LU.uBody.value.x;
    // the two cheeks as the lens sees them
    const c1 = faceA + side * 0.6, c2 = faceA - side * 0.7; facing(PR, Math.sin(c1), 0.1, Math.cos(c1), LIT); facing(PR, Math.sin(c2), 0.1, Math.cos(c2), SHADE);
    LIT[2] *= body; SHADE[2] *= body;
    if (subj) { balance(LIT, SHADE, want, other ? 3 : look.ratio ?? 3.8, BAL, other ? 0.6 : 0.22); k = BAL.key; fill = BAL.fill; gl = BAL.lamps; ga = BAL.amb; }
    else k = clamp(want * 0.6 - (LIT[0] + LIT[1] + LIT[2]) * 0.7, want * 0.12, want * 0.4);
  } else if (!subj) k *= 0.55;
  const e = fresh ? 1 : 0.08;
  st.k += (k - st.k) * e; st.fill += (fill - st.fill) * e; st.gl += (gl - st.gl) * e; st.ga += (ga - st.ga) * e;

  if (subj) {
    const p = KF.copy(f).project(R.cam), d = V.camPos.distanceTo(f);
    R.post.meter.uniforms.uSubj.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, clamp(0.3 / d / Math.tan(R.cam.fov * Math.PI / 360), 0.05, 0.4), p.z < 1 ? 2 : 0);
  }
  if (st.k < 0.02) return;
  LU.uFace.value.set(KCEN.x, KCEN.y - 0.25, KCEN.z, reach);
  LU.uFaceD.value.set(KD.x, KD.y, KD.z, 0.1);
  LU.uFaceC.value.set(col.x, col.y, col.z, st.k);
  LU.uFaceK.value.set(st.gl, st.ga, 0, 0);
  LU.uFillC.value.set(col.x * 0.5 + 0.47, col.y * 0.5 + 0.5, col.z * 0.5 + 0.54, st.fill);
  if (!subj) return;
  const ea = camA + side * 0.6; LU.uEye.value.set(Math.sin(ea) * 0.94, 0.34, Math.cos(ea) * 0.94, Math.max(want, 1) * 0.9);
  // a kicker from behind the far shoulder separates hair and shoulders from the wall
  if (dark) {
    const b = camA - side * 2.35;
    LU.uKick.value.set(Math.sin(b) * 0.88, 0.47, Math.cos(b) * 0.88, want * 0.6);
    LU.uKickC.value.set(col.x * 0.8 + 0.18, col.y * 0.8 + 0.2, col.z * 0.8 + 0.24);
  }
  const ks = R.keyShadow;
  if (G && ks.visible && act) {
    if (V.keyAct !== act || V.keyOther !== other) {
      for (const o of [V.keyAct, V.keyOther]) o?.root.traverse(m => m.layers.disable(KEY_LAYER));
      V.keyAct = act; V.keyOther = other;
    }
    for (const o of [act, other]) if (o) { o.root.traverse(m => m.layers.enable(KEY_LAYER)); for (let p = o.root.parent; p; p = p.parent) p.layers.enable(KEY_LAYER); }
    const dist = other ? 6 : 3, ang = other ? Math.atan(reach / dist) : 0.26;
    if (ks.angle !== ang) { ks.angle = ang; ks.distance = dist * 2; ks.shadow.camera.far = dist * 2; ks.shadow.camera.updateProjectionMatrix(); }
    ks.target.position.set(KCEN.x, KCEN.y - 0.2, KCEN.z); ks.position.copy(ks.target.position).addScaledVector(KD, dist);
    ks.updateMatrixWorld(); ks.target.updateMatrixWorld(); ks.shadow.needsUpdate = true;
  }
}
