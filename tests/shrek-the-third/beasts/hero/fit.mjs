// Fits every baked hero look to our animation solver and writes games/shrek-the-third/beasts/hero/fit.js.
//   node tests/shrek-the-third/beasts/hero/fit.mjs [--report]
// Measurements come from the hero skeleton and meshes. Mannerisms (style, fidgets, held scale) carry over from
// the generated figure each look replaces. --report lists landmarks that moved by more than 5% of height.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from '../../../../games/shrek-the-third/vendor/three.module.min.js';
import { CAST } from '../../../../games/shrek-the-third/core/vocab.js';
import { buildModel } from '../../../../games/shrek-the-third/beasts/build/index.js';
import { readPack } from '../../../../games/shrek-the-third/beasts/hero/pack.js';
import { SKELS, LOOKS } from '../../../../games/shrek-the-third/beasts/hero/looks.js';
import { TWEAKS } from './tweaks.mjs';
import { measure, owners, tableFor } from '../../../../games/shrek-the-third/beasts/rt/proxy.js';
import { BACK } from '../../../../games/shrek-the-third/beasts/hero/index.js';

const G = fileURLToPath(new URL('../../../../games/shrek-the-third/', import.meta.url));
const r3 = v => Math.round(v * 1000) / 1000, R = a => Array.from(a, r3);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const packs = new Map();
async function pack(path) { if (!packs.has(path)) { const b = readFileSync(G + path); packs.set(path, await readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } return packs.get(path); }

// Generator rest channels -> hero shapes.
function restFace(rest, w = 1) {
  if (!rest || typeof rest !== 'object') return null;
  const o = {}, add = (k, v) => { if (Math.abs(v) > 0.01) o[k] = r3((o[k] || 0) + v * w); };
  for (const s of ['L', 'R']) {
    const g = k => rest[k + s] ?? rest[k] ?? 0, sm = g('sm'), bi = g('bi'), bo = g('bo'), lid = g('lid');
    if (sm > 0) { add('smile' + s, sm * 0.9); add('cheek' + s, sm * 0.4); } else add('frown' + s, -sm * 0.9);
    if (bi < 0) add('browDn' + s, -bi); else if (bi > bo + 0.15) add('browIn' + s, (bi - Math.max(0, bo)) * 0.9);
    if (bo > 0 || (bi > 0 && bi <= bo + 0.15)) add('browUp' + s, Math.max(bo, bi > 0 && bi <= bo + 0.15 ? bi : 0) * 0.8);
    if (lid > 0) add('blink' + s, lid * 0.8);
    add('lipUp' + s, (rest.sneer || 0) * 0.8);
  }
  add('jawOpen', (rest.jaw || 0) * 0.7); if (rest.mw > 0) add('wide', rest.mw * 0.8);
  return o;
}
const quat = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).toArray().map(v => Math.round(v * 1e4) / 1e4);
const KEEP = ['style', 'fidgets', 'heldK', 'fem', 'fx', 'glow', 'breath', 'wag', 'tailK', 'tailUpK', 'frizzK', 'graze', 'sitA', 'sitDrop', 'sitZ', 'hat', 'seatOff', 'pawK', 'tuckK', 'sideLie'];

async function fit(key) {
  const [id, costume] = key.split(':'), L = LOOKS[key], H = CAST[id][1], base = `assets/${CAST[id][4]}/`;
  const at = {}; for (const [n, , x, y, z] of SKELS[L.b]) at[n] = [x, y, z];
  const sock = n => { const s = L.sockets[n]; return s && s.pos.map((v, i) => v + at[s.bone][i]); };
  const parts = []; for (const p of L.parts) { const [pk, pt] = p.split('/'); parts.push((await pack(base + pk + '.glb')).parts[pt]); }
  const old = buildModel(id, costume, { detail: 0.6 }), O = old.info;
  const info = {}; for (const k of KEEP) if (O[k] !== undefined) info[k] = O[k];
  const eye = at.eye_l, top = sock('head'), mouth = sock('mouth');
  Object.assign(info, { height: H, eyeY: r3(eye[1]), eyeZ: r3(eye[2]) });
  const out = { info, sockets: {} }, S = out.sockets, B = L.body || {};
  // vertices of solid parts, with their main bone
  const each = fn => { for (const p of parts) { if (/cards$|hat/.test(p.ex.group || '') || (p.kind && p.kind !== 'body' && p.kind !== 'face')) continue; for (let i = 0; i < p.n; i++) fn(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2], p.bones[p.joints[i * 4]], p.surf[i * 4], p); } };

  if (L.rig === 'biped') {
    const sh = at.upperarm_l, th = at.thigh_l, ft = at.foot_l, hand = at.hand_l;
    const armLen = dist(sh, at.forearm_l) + dist(at.forearm_l, hand), legLen = dist(th, at.shin_l) + dist(at.shin_l, ft);
    let tip = hand[0], toe = ft[2], heel = ft[2];
    each((x, y, z, b) => { if (/^(hand|fingers|index)/.test(b) && x > tip) tip = x; if (/^(foot|toe)_l/.test(b)) { toe = Math.max(toe, z); heel = Math.min(heel, z); } });
    const rows = B.girth, girth = Math.max(...rows.map(r => r[1])), depth = Math.max(...rows.map(r => r[2])), backD = -Math.min(...rows.map(r => r[3]));
    const headR = Math.max(O.headR * 0.8, Math.min(O.headR * 1.2, (top[1] - mouth[1]) / 1.56));
    Object.assign(info, { rig: 'biped', legLen: r3(legLen), hipY: r3(th[1]), ankY: r3(ft[1]), armLen: r3(armLen), shX: r3(sh[0]), shY: r3(sh[1]), hipX: r3(th[0]),
      footLen: r3(toe > ft[2] ? toe - heel : H * 0.14), handLen: r3(tip > hand[0] ? tip - hand[0] : O.handLen), girth: r3(girth), depth: r3(depth), backD: r3(backD), headR: r3(headR),
      faceC: R([0, eye[1] + (O.faceC[1] - O.eyeY) * headR / O.headR, eye[2] + (O.faceC[2] - O.eyeZ) * headR / O.headR]) });
    for (const [s, t, k] of [['L', 'l', 1], ['R', 'r', -1]]) {
      // same grip as the generated hands: handle along the thumb, tilted toward the fingers
      const d = new THREE.Vector3(k, 0, 0), z = new THREE.Vector3(0, 0, 1).addScaledVector(d, 0.45).normalize(), x = new THREE.Vector3().crossVectors(d, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      S['hand' + s] = ['hand' + s, R(sock('hand_' + t)), quat(x, y, z)];
    }
    S.head = ['head', R(top)]; S.mouth = ['head', R(mouth)];
    // torso sockets keep the height the scenes were staged around, moved onto this body's surface
    const surf = (y, dir) => { let best = null; each((x, yy, z, b) => { if (Math.abs(x) < H * 0.04 && Math.abs(yy - y) < H * 0.03 && /^(hips|spine|chest|upperchest|neck|belly)$/.test(b)) best = best === null ? z : dir > 0 ? Math.max(best, z) : Math.min(best, z); }); return best ?? (dir > 0 ? depth : -backD); };
    const oc = old.sockets.chest.p, ob = old.sockets.back.p, os = old.sockets.seat.p, oy = old.sockets.carry.p;
    const near = (v, o) => Math.max(o - 0.045 * H, Math.min(o + 0.045 * H, v));
    S.chest = ['chest', R([0, oc[1], near(surf(oc[1], 1) + 0.005 * H, oc[2])])];
    S.back = ['chest', R([0, ob[1], near(surf(ob[1], -1) - 0.01 * H, ob[2])]), [0, 1, 0, 0]];
    const shoulderTop = sock('shoulder_l')?.[1] ?? sh[1] + 0.05 * H;
    S.seat = ['chest', R([0, Math.max(os[1] - 0.04 * H, Math.min(os[1] + 0.04 * H, shoulderTop)), os[2]])];
    S.carry = ['chest', R([0, oy[1], Math.max(oy[2] - 0.04 * H, depth + armLen * 0.4)])];
  } else {
    const fu = at.fleg1_l, bu = at.bleg1_l, ff = at.fhoof_l, seat = sock('saddle');
    let lo = 1e9, hi = -1e9, z0 = 1e9, z1 = -1e9, wide = 0;
    each((x, y, z, b) => { if (/^(hips|spine|chest|upperchest|belly)$/.test(b)) { if (Math.abs(z - seat[2]) < 0.1) { lo = Math.min(lo, y); hi = Math.max(hi, y); wide = Math.max(wide, Math.abs(x)); } z0 = Math.min(z0, z); z1 = Math.max(z1, z); } });
    const bodyLen = fu[2] - bu[2], depth = (hi - lo) / 2;
    Object.assign(info, { rig: 'quad', legLen: r3(dist(fu, at.fleg3_l) + dist(at.fleg3_l, ff)), bodyLen: r3(bodyLen), girth: r3(wide), girthC: R([0, (hi + lo) / 2, seat[2]]), depth: r3(depth), backY: r3(hi),
      headR: O.headR, faceSize: O.faceSize, extent: r3(O.extent), faceC: R([0, eye[1] + (O.faceC[1] - O.eyeY), eye[2] + (O.faceC[2] - O.eyeZ)]), bend: [[0, 0, 1], [0, 0, -1]] });
    for (const n of ['handR', 'handL', 'mouth']) S[n] = ['head', R(mouth)];
    S.head = ['head', R(top)]; S.seat = ['spine', R(seat)]; S.carry = ['spine', R(seat)]; S.back = ['chest', R([0, hi, at.chest[2] + 0.05])]; S.chest = ['chest', R([0, (hi + lo) / 2, z1])];
    const n = 16, b0 = seat[2] - bodyLen * 1.6, dz = bodyLen * 2.4 / n, tp = Array(n).fill(-1e9), bone = Array(n).fill('spine');
    const ours = { hips: 'hips', spine: 'spine', chest: 'chest', upperchest: 'chest', neck: 'neck' };
    each((x, y, z, b, cls) => { if (Math.abs(x) > wide * 0.35 || !ours[b] || cls === 6 || cls === 19) return; const k = Math.floor((z - b0) / dz); if (k >= 0 && k < n && y > tp[k]) { tp[k] = r3(y); bone[k] = ours[b]; } });
    out.back = { z0: r3(b0), dz: r3(dz), bone, n, top: tp };
  }
  // body proxy for contact solving
  const mine = {}; for (const [n, p, x, y, z] of SKELS[L.b]) if (BACK[n]) mine[BACK[n]] = [x, y, z];
  const own = owners(SKELS[L.b].map(b => [b[0], b[1]]), tableFor(L.rig), n => BACK[n] || n);
  out.proxy = measure(L.rig, mine, fn => each((x, y, z, b, cls) => { if (cls !== 17 && cls !== 24 && cls !== 25) fn(x, y, z, own[b]); }), H);
  const T = { ...(TWEAKS[id] || {}), ...(TWEAKS[key] || {}) };
  const rest = T.rest ?? restFace(O.rest, O.restW ?? 1);
  if (rest) out.face = { rest: { ...(T.keepRest === false ? {} : L.face?.rest || {}), ...rest } };
  if (T.face) out.face = { ...(out.face || {}), ...T.face };
  if (T.eyes) out.eyes = T.eyes; if (T.def) out.def = T.def;
  Object.assign(info, TWEAKS[id]?.info, TWEAKS[key]?.info);
  Object.assign(S, T.sockets);
  // how far landmarks moved from the generated figure
  const moved = []; const cmp = (n, a, b) => { const d = dist(a, b); if (d > H * 0.05) moved.push(`${n} ${(d / H * 100).toFixed(0)}% (${R(a)} -> ${R(b)})`); };
  cmp('eyes', [0, O.eyeY, O.eyeZ], [0, info.eyeY, info.eyeZ]);
  for (const n of ['head', 'mouth', 'seat', 'carry', 'chest', 'back']) cmp(n, old.sockets[n].p, S[n][1]);
  return { out, moved };
}

const FIT = {}, report = process.argv.includes('--report');
for (const key of Object.keys(LOOKS)) {
  const [id, c] = key.split(':'); if (!CAST[id]?.[3].includes(c)) { console.warn('skipping unknown look', key); continue; }
  const { out, moved } = await fit(key); FIT[key] = out;
  if (report) console.log(key.padEnd(22), moved.join('; ') || 'within 5%');
}
const file = G + 'beasts/hero/fit.js', js = '// Generated by tests/shrek-the-third/beasts/hero/fit.mjs. Solver measurements and sockets for every hero look.\nexport const FIT = {\n' + Object.entries(FIT).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)},\n`).join('') + '};\n';
if (!existsSync(file) || readFileSync(file, 'utf8') !== js) writeFileSync(file, js);
console.log(`${Object.keys(FIT).length} looks fitted`);
