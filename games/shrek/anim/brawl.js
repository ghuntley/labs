// Fighting between two bodies: blows that land on the opponent and telegraphs that announce the coming move.
import * as THREE from '../vendor/three.module.min.js';
import { B, Pose, sample } from './pose.js';
import { clamp, sm, mix } from './poser.js';

export const BRAWL_FEEL = {
  warp: true,
  lungeMax: 0.75, backMax: 0.35,      // furthest the body shifts to meet a target, in leg lengths
  giveUp: 2.6,                        // beyond this many leg lengths short, don't try
  turnMaxRad: 0.6, liftMax: 0.5,      // how far a blow bends sideways and up or down (arm lengths)
  inShare: 0.85, holdShare: 0.08, outShare: 0.4,
  leanRad: 0.25,
  weaponM: { weapon: 0.75, pole: 1.1, two: 0.5, upright: 0.3 },
  findM: 3,
  giveRad: 0.12,                      // extra lean along the line of a blow taken
  riseSec: 0.12,
};

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const v1 = V(), v2 = V(), v3 = V(), fl = V(), fr = V(), pole = V(), q1 = Q(), inv = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const T = new Pose();

// Whom this blow is meant for.
export function foeOf(a) {
  const f = a.f;
  if (a.data?.opponent) return a.g?.actor?.(a.data.opponent) || a.data.opponent;
  if (f?.move) return f.move.clip === a.act?.clip ? f.move.on : null;
  if (f && f.st === 'swing' && f.on) return f.def?.ranged ? null : f.on;
  if (f?.foe && !f.def?.ranged) return f.foe;
  if (f) return null;
  // In a scene: whoever stands just ahead.
  let best = null, bd = BRAWL_FEEL.findM * (a.pace || 1);
  for (const b of a.g?.actors?.values?.() || []) {
    if (b === a || !b.visible || b.mount || b.info?.rig !== 'biped') continue;
    const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2], d = Math.hypot(dx, dz);
    if (d < bd && d > 0.2 && (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d > 0.85 && (b === a.gaze || b.stance === 'brawl_idle' || /hit|knock|launch|stagger|slip|block|dodge|windup|collapse|bonk/.test(b.act?.clip || ''))) { bd = d; best = b; }
  }
  return best;
}

// The move a telegraph announces.
export const coming = a => a.f?.clip || a.f?.def?.moves?.[0] || null;

function limbAt(out, S, k) {
  if (k === 'both') return out.addVectors(S.P[B.handL], S.P[B.handR]).multiplyScalar(0.5);
  if (k === 'head') return S.point(out, B.head, 0, S.headC.y + S.headR * 0.4, S.headC.z + S.headR);
  if (k === 'hips') return S.point(out, B.spine, 0, 0, S.front);
  return out.copy(S.P[B[k]]);
}

// Surface of the opponent facing us, in our model space.
function mark(out, a, o, PUPPETS, space, y) {
  const p = PUPPETS.get(o), dx = a.pos[0] - o.pos[0], dz = a.pos[2] - o.pos[2], d = Math.hypot(dx, dz) || 1;
  let depth = o.r * 0.6, lo = o.pos[1] + o.h * 0.45, hi = o.pos[1] + o.h * 0.8;
  if (p) {
    const O = p.S, os = p.bones[0].parent || p.fig.root, k = os.matrixWorld.getMaxScaleOnAxis() || 1;
    const c = p.fig.root.position; lo = c.y + O.hipY * k; hi = c.y + (O.J[B.head].y + O.headC.y) * k;
    depth = mix(O.front, O.wide, 0.3) * k;
  }
  v3.set(o.pos[0], 0, o.pos[2]);
  space.updateWorldMatrix(true, false); inv.copy(space.matrixWorld).invert();
  const wy = v2.set(0, y, 0).applyMatrix4(space.matrixWorld).y;
  out.set(o.pos[0] + dx / d * depth, clamp(wy, lo, hi), o.pos[2] + dz / d * depth);
  return out.applyMatrix4(inv);
}

// Bend the blow in pose P so that its limb meets the opponent at the moment of contact.
export function warpBlow(pup, P, a, act, src, u, space, PUPPETS) {
  const F = BRAWL_FEEL, c = pup.c, S = pup.S, k = src.k;
  let W = pup.warp;
  if (!W || W.act !== act) W = pup.warp = { act, on: foeOf(a), at: V(), hit: V(), ok: false };
  const o = W.on; if (!F.warp || !o || o.gone || !o.visible || !k || o.mount) return;
  if (!W.ok && (o.f?.st === 'down' || o.f?.st === 'flying')) { W.on = null; return; }
  const h = c.h, w = sm(h * (1 - F.inShare), h, u) * (1 - sm(h + F.holdShare, Math.min(1, h + F.outShare), u));
  if (!W.ok) {
    S.fk(S.adapt(sample(null, src, src.h ?? src.d * h, T, S)));
    limbAt(W.hit, S, k);
    const ext = (k === 'handR' || k === 'both') && F.weaponM[c.grip] ? F.weaponM[c.grip] * (c.grip === 'two' ? 1 : clamp(S.arm / 0.55, 0.5, 1.5)) : k[0] === 'h' && k !== 'head' && k !== 'hips' ? S.palm * 1.5 : 0;
    W.hit.z += ext; W.ext = ext; W.ok = true;
  }
  if (u <= h || !W.set) { mark(W.at, a, o, PUPPETS, space, W.hit.y); W.set = true; }
  if (w <= 0.001) return;
  const L = S.leg, reach = Math.hypot(W.hit.x, W.hit.z), far = Math.hypot(W.at.x, W.at.z), gap = far - reach;
  if (gap > F.giveUp * L) return;
  const fade = 1 - sm(F.giveUp * 0.7 * L, F.giveUp * L, gap), s = w * fade;
  const turn = clamp(Math.atan2(W.at.x, W.at.z) - Math.atan2(W.hit.x, W.hit.z), -F.turnMaxRad, F.turnMaxRad) * s;
  const push = clamp(gap, -F.backMax * L, F.lungeMax * L) * s;
  const dx = W.at.x / (far || 1), dz = W.at.z / (far || 1);
  S.fk(P); fl.copy(S.P[B.footL]); fr.copy(S.P[B.footR]);
  if (Math.abs(turn) > 1e-3) { q1.setFromAxisAngle(UP, turn); P.q[0].premultiply(q1); P.h.applyQuaternion(q1); fl.applyQuaternion(q1); fr.applyQuaternion(q1); }
  P.h.x += dx * push; P.h.z += dz * push;
  const lean = clamp(push / L, -0.3, 0.8) * F.leanRad;
  P.add(B.spine, lean * 0.5).add(B.chest, lean * 0.5).add(B.head, -lean * 0.6);
  S.fk(P);
  // The leading foot goes with the body; the trailing one drags only as far as it must.
  const lead = fl.z > fr.z ? 'L' : 'R';
  for (const sd of 'LR') {
    const f = sd === 'L' ? fl : fr, m = sd === lead ? 1 : clamp((Math.abs(push) / L - 0.25) / 0.5) * 0.8;
    f.x += dx * push * m; f.z += dz * push * m;
    S.bend(pole, 'leg' + sd); pole.z += 0.3; S.reach(P, 'leg' + sd, f, pole, 1, true, true);
  }
  // Close what's left with the limb itself.
  if (k === 'head' || k === 'hips') return;
  const limb = limbAt(v1, S, k); limb.z += W.ext;
  v2.subVectors(W.at, limb); const len = (k[0] === 'f' ? L : S.arm) * F.liftMax, n = v2.length();
  if (n > len) v2.multiplyScalar(len / n);
  v2.multiplyScalar(s * (W.ext > S.palm * 2 ? 0.5 : 0.9));
  for (const b of k === 'both' ? ['handL', 'handR'] : [k]) {
    const name = (b[0] === 'f' ? 'leg' : 'arm') + b[4];
    v3.copy(S.P[B[b]]).add(v2); S.bend(pole, name); S.reach(P, name, v3, pole, 1, true, true);
  }
}

// ------------------------------------------------------------------ taking a blow
const takes = (n, k) => [n, ...Array.from({ length: k - 1 }, (_, i) => `${n}_${i + 2}`)];
const LOW = /^(kick|shove|sweep|belly_bump|grab|thrust|body)/, SIDEWAYS = /^(punch2|swing_prop|chop|kick_high|spin_kick|swat|clothesline)/;

// Remember which way the last blow travelled and what dealt it. Read once, when the reaction starts.
export function sense(pup, a) {
  const c = pup.c, f = a.f, b = f?.blow;
  let x = 0, z = -1, by = '';
  if (b) { x = b[0]; z = b[1]; by = b[2] || ''; }
  else if (!f) {
    // In a scene: from whoever just struck nearby.
    for (const o of a.g?.actors?.values?.() || []) {
      if (o === a || !o.act || o.act.t > o.act.dur) continue;
      const dx = a.pos[0] - o.pos[0], dz = a.pos[2] - o.pos[2], d = Math.hypot(dx, dz);
      if (d < 4 && d > 0.1 && STRIKES.test(o.act.clip)) { x = dx / d; z = dz / d; by = o.act.clip; break; }
    }
    if (!by) { c.from = 'front'; c.by = ''; c.bx = 0; c.bz = -1; return; }
  }
  const cs = Math.cos(a.yaw), sn = Math.sin(a.yaw);
  c.bx = x * cs - z * sn; c.bz = x * sn + z * cs; c.by = by;
  c.from = Math.abs(c.bz) > Math.abs(c.bx) * 0.8 ? (c.bz < 0 ? 'front' : 'back') : c.bx > 0 ? 'left' : 'right';
}
const STRIKES = /punch|haymaker|shove|kick|chop|swing_prop|smash|thrust|headbutt|belly_bump|clothesline|uppercut|sweep|swat|buck|tail_swipe|bonk|hurl|toss/;

export function reaction(c, big) {
  if (c.from === 'back') return takes('hit_back', 2);
  if (c.from === 'left') return 'hit_left';
  if (c.from === 'right') return 'hit_right';
  if (big) return takes('hit_big', 4);
  if (LOW.test(c.by)) return [...takes('hit_gut', 2), 'hit_chest'];
  if (SIDEWAYS.test(c.by)) return takes('hit_side', 3);
  return c.by ? takes('hit_head', 3) : ['hit_head', 'hit_gut', 'hit_side', 'hit_head_2', 'hit_chest', 'hit_side_2', 'hit_gut_2', 'hit_head_3'];
}

// A little extra give along the exact line of the blow.
export function give(pup, P, u, k = 1) {
  const c = pup.c, e = sm(0, 0.15, u) * (1 - sm(0.2, 0.9, u)) * k * BRAWL_FEEL.giveRad; if (e < 1e-3 || c.bx === undefined) return;
  P.add(B.spine, c.bz * e * 0.5, 0, -c.bx * e * 0.5).add(B.chest, c.bz * e * 0.5, 0, -c.bx * e * 0.5);
}

export const felling = c => (c.from === 'back' ? takes('knockdown_front', 2) : takes('knockdown', 6));
export const rising = c => (c.down === 'front' ? takes('get_up_front', 2) : takes('get_up', 5));
