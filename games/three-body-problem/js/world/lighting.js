// The light baked for a set once it is built: bounce off the floor, occlusion at the foot of things, and lit air.
import * as THREE from '../gfx/three.js';
import { U } from '../gfx/mats.js';
import { BOUNDS } from '../gfx/modelindex.js';
import { albedoOf, applyBake } from '../gfx/bake.js';
import { ageOf, SCORCHED } from './dress.js';
import { clamp } from '../util.js';
import { lightRoom } from './light-room.js';
import { LU, RIG, KEY_LAYER } from '../gfx/light-rig.js';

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
  if (R.stage) {
    R.stage(S, look => lightRoom(S, R, look));
    if (R.rig) { U.uOccP.value.y *= 0.8; S.after(() => R.warmRig()); }
  }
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

// Keys the face in shot from the side the room's own light comes from, in that light's colour,
// and only as strongly as the light already there leaves wanting.
export function faceKey(V, g, S, R) {
  const M = R.mood || S.M, G = R.rig;
  if (R.post && R.r) {
    const now = V.cine ? 'cine' : V.shot || V.form;
    if (now !== V.litShot || V.litSet !== S) { R.post.cut = true; V.litShot = now; V.litSet = S; }
    R.fast = g.form !== 'foot';
  }
  S.litPeople = V.root;
  if (G) { G.people = V.root; bodies(V, G, R.focus); }
  LU.uFaceC.value.w = 0; LU.uKick.value.w = 0; LU.uFaceK.value = 0;
  const dark = S.inside || (M.night ?? 0) > 0.6 || M.sunK < 2;
  const shot = V.shot && !V.cine ? V.shot : null, subj = shot?.subj;
  const f = subj ? V.head(subj, KB) : shot ? KB.copy(V.camLook) : KB.set(g.p.x, g.p.y + 1.5, g.p.z);
  if (G) {
    G.probe(f.x, f.y, f.z, PR);
    G.keyDir = PR.key ? (G.keyDir || new THREE.Vector3()).set(PR.key.x - f.x, PR.key.y - f.y, PR.key.z - f.z).normalize() : null;
  }
  if (!R.r) return; // headless
  R.post?.meter?.uniforms.uSubj.value.set(0, 0, 1, 0);
  if (g.form !== 'foot' || shot?.still) return;
  // in daylight only faces turned from the sun get a touch of bounce
  if (!dark && !(subj && !G)) return;
  KC.subVectors(V.camPos, f); KC.y = 0; if (KC.lengthSq() < 1e-4) return; KC.normalize();
  const camA = Math.atan2(KC.x, KC.z);
  // which way the face points
  const act = subj ? V.actors?.get(subj.id) : V.actors?.get(g.p.id);
  const faceA = act ? act.root.rotation.y : camA;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  let have, want, col = KA, dirA, dirK;
  const look = R.look || { key: 1, target: 0.15 };
  if (G) {
    // irradiance that puts skin near middle grey at this room's exposure
    want = look.target * 22 / Math.max(0.5, M.exp);
    have = PR.amb + PR.dir * 0.6;
    const l = Math.max(lum(PR.r, PR.g, PR.b), 1e-4);
    col.set(PR.r / l, PR.g / l, PR.b / l).lerp(KD.set(1, 0.97, 0.93), 0.45);
    dirA = Math.atan2(PR.dx, PR.dz); dirK = Math.hypot(PR.dx, PR.dz) / Math.max(have, 1e-3);
  } else {
    const night = (M.night ?? 0) > 0.6;
    want = night ? 0.75 : dark ? 0.6 : 0.5; have = dark ? 0.15 : 0;
    const c = R.sun.color, l = Math.max(lum(c.r, c.g, c.b), 1e-3);
    col.set(c.r / l, c.g / l, c.b / l).lerp(KD.set(1, 1, 1), 0.4);
    dirA = Math.atan2(R.lightDir.x, R.lightDir.z); dirK = 1;
    if (!dark) { const facing = Math.sin(faceA) * R.lightDir.x + Math.cos(faceA) * R.lightDir.z; want = 0.55 * clamp(0.4 - facing, 0, 1); if (want <= 0.02) return; }
  }
  // hold one side for the length of a shot
  const st = V.faceLit ||= { shot: undefined, side: 1, k: 0 };
  const rel = wrap(dirA - camA);
  let side = rel >= 0 ? 1 : -1;
  if (dirK < 0.15) side = wrap(faceA - camA) >= 0 ? 1 : -1; // short side: the side the face turns toward
  if (st.shot === shot && st.S === S && (shot || Math.abs(Math.sin(rel)) < 0.5)) side = st.side;
  const fresh = st.shot !== shot || st.S !== S; st.shot = shot; st.S = S; st.side = side;

  // 50 to 75 degrees off the lens, leaning toward where the light really is
  const off = clamp(Math.abs(rel), 0.95, 1.35) * side;
  let a = camA + off;
  // keep some of it on the lit cheek when the face is in profile
  const toFace = wrap(a - faceA); if (subj && Math.abs(toFace) > 1.6) a = faceA + Math.sign(toFace) * 1.6;
  const el = 0.5;
  KD.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
  let k = clamp(want * 1.35 - have * 0.5, want * 0.6, want * 1.35) * (look.key ?? 1) * (subj ? 1 : shot ? 0.5 : 0.55);
  if (!G && !dark) k = want;
  st.k = fresh ? k : st.k + (k - st.k) * 0.1;
  LU.uFace.value.set(f.x, f.y - 0.2, f.z, subj ? 1.5 : 1.8);
  LU.uFaceD.value.set(KD.x, KD.y, KD.z, 0.12);
  LU.uFaceC.value.set(col.x, col.y, col.z, st.k);
  // a kicker from behind the far shoulder separates hair and shoulders from the wall
  if (subj && dark) {
    const b = camA - side * 2.3;
    LU.uKick.value.set(Math.sin(b) * 0.9, 0.42, Math.cos(b) * 0.9, want * 0.7 * (look.key ?? 1));
    LU.uKickC.value.set(col.x * 0.9 + 0.1 * 0.8, col.y * 0.9 + 0.1, col.z * 0.9 + 0.1 * 1.3);
  }
  if (G && subj) {
    LU.uFaceK.value = 1;
    const ks = R.keyShadow;
    if (ks.visible && act) {
      if (V.keyAct !== act) { V.keyAct?.root.traverse(o => o.layers.disable(KEY_LAYER)); V.keyAct = act; }
      act.root.traverse(o => { if (o.isMesh) o.layers.enable(KEY_LAYER); });
      ks.target.position.set(f.x, f.y - 0.15, f.z); ks.position.copy(ks.target.position).addScaledVector(KD, 3);
      ks.updateMatrixWorld(); ks.target.updateMatrixWorld(); ks.shadow.needsUpdate = true;
    }
  }
  if (subj && R.post?.meter) {
    const p = KF.copy(f).project(R.cam), d = V.camPos.distanceTo(f);
    R.post.meter.uniforms.uSubj.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, clamp(0.35 / d / Math.tan(R.cam.fov * Math.PI / 360), 0.05, 0.4), p.z < 1 ? 3 : 0);
  }
}
