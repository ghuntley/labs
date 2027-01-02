// Keeps faces where the camera expects them. Cameras aim at actor.eye, so in conversation, in seated poses and in
// framed shots the head stays near that point and the face does not bow or tip far from the lens.
import * as THREE from '../vendor/three.module.min.js';
import { C, G, MT, newPose, resetPose, clamp, lerp, sm, damp, usable } from './kit.js';
import { castOf } from './clips.js';
import { LIB, meta } from '../beasts/rt/clips.js';
import { Actor } from '../core/actor.js';
import { BODIES } from '../core/vocab.js';

const TAU = Math.PI * 2, PI = Math.PI;
const wrap = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion();
const e1 = new THREE.Euler(), q1 = Qn(), q2 = Qn(), t1 = V(), t2 = V(), t3 = V();

// Passes small values through and eases larger ones toward `lim`.
export function soft(x, lim, knee = 0.3) {
  const a = Math.abs(x), k = lim * knee; if (a <= k) return x;
  const r = lim - k; return Math.sign(x) * (k + r * (1 - Math.exp((k - a) / r)));
}
const soft2 = (x, down, up) => soft(x, x > 0 ? down : up);

// ------------------------------------------------------------------ where a pose puts the face
const CHAIN = ['hips', 'spine', 'chest', 'neck', 'head'];
function chainOf(fig) {
  const R = fig.rig; if (R._chain !== undefined) return R._chain;
  const S = fig.S, b = CHAIN.map(n => R[n]);
  if (b.some((i, j) => i < 0 || (j && S.par[i] !== b[j - 1])) || S.par[b[0]] >= 0) return (R._chain = null);
  return (R._chain = { off: b.map(i => S.off[i]), face: R.faceC.clone().sub(S.rest[R.head]), sh: R.sh.clone().sub(S.rest[R.chest]), torso: R.faceC.y - R.hipRest.y,
    // the same angle swings a big face much further
    calm: clamp(1.1 - R.wide * 0.3, 0.85, 1) });
}
export const newHead = () => ({ p: V(), q: Qn(), cp: V(), cq: Qn(), pitch: 0, yaw: 0, roll: 0 });

// The same forward kinematics as BipedRig.solve, for the trunk and head only. pitch > 0 looks down.
export function headOf(fig, P, out, ly = 0, lp = 0) {
  const R = fig.rig, ch = chainOf(fig), L = R.L, q = out.q, p = out.p;
  e1.set(P[C.grx], P[C.gry] + P[C.spin], P[C.grz], 'YZX'); q1.setFromEuler(e1);
  e1.set(P[C.hrx], P[C.hry], P[C.hrz], 'YXZ'); q.multiplyQuaternions(q1, q2.setFromEuler(e1));
  const piv = R.hipRest.y * (1 - P[C.pivY]);
  p.set(R.hipRest.x + P[C.hx] * L, R.hipRest.y + P[C.hy] * L - piv, R.hipRest.z + P[C.hz] * L).applyQuaternion(q1);
  p.x += P[C.gx] * L; p.y += piv + P[C.gy] * L; p.z += P[C.gz] * L;
  const step = (i, x, y, z) => { p.add(t1.copy(ch.off[i]).applyQuaternion(q)); e1.set(x, y, z, 'YXZ'); q.multiply(q2.setFromEuler(e1)); };
  const tw = ly * 0.18, nx = P[C.nx] + lp, ny = P[C.ny] + ly - tw, nz = P[C.nz];
  step(1, P[C.sx] * 0.55, P[C.sy] * 0.5 + tw * 0.4, P[C.sz] * 0.55);
  step(2, P[C.sx] * 0.45 + P[C.cx], P[C.sy] * 0.5 + P[C.cy] + tw * 0.6, P[C.sz] * 0.45 + P[C.cz]);
  out.cp.copy(p); out.cq.copy(q);
  step(3, nx * 0.4, ny * 0.4, nz * 0.4);
  step(4, nx * 0.6, ny * 0.6, nz * 0.6);
  p.add(t1.copy(ch.face).applyQuaternion(q));
  t1.set(0, 0, 1).applyQuaternion(q);
  out.pitch = -Math.asin(clamp(t1.y, -1, 1)); out.yaw = Math.atan2(t1.x, t1.z);
  t1.set(1, 0, 0).applyQuaternion(q); out.roll = Math.asin(clamp(t1.y, -1, 1));
  return out;
}

// Where the simulation expects the eyes, in model space.
const eyeOf = Object.getOwnPropertyDescriptor(Actor.prototype, 'eye').get;
const ghost = { body: 'human', base: 'idle', height: 1.8, data: {}, cast: '', frame: 1, sneak: false, pos: [0, 0, 0], yaw: 0 };
// Metres per unit of framing, as core/actor.js reckons it.
export function frameSize(a, fig) {
  if (a.frame) return a.frame;
  const B = BODIES[a.body] || BODIES.human, h = a.height || fig.height;
  return B.frame * (a.scale || 1) * (a.body === 'small' ? clamp(h / (a.scale || 1), 0.6, 1.2) : 1);
}
export function expected(fig, a, out) {
  const W = fig.root.scale.x || 1;
  ghost.body = BODIES[a.body] ? a.body : 'human'; ghost.base = a.base || 'idle'; ghost.height = a.height || fig.height * W; ghost.data = a.data || {};
  ghost.cast = a.cast || fig.id; ghost.frame = frameSize(a, fig); ghost.sneak = !!a.sneak;
  const e = eyeOf.call(ghost); return out.set(e[0] / W, e[1] / W, e[2] / W);
}

// ------------------------------------------------------------------ what is held, and how loosely
// base -> [room to move, room to turn the head, always held, how far its habitual pitch is levelled, authored pitch kept]
// Stances whose point is where the head points (a hung head, a parent looking at a baby) keep more of that pitch.
const BASES = Object.create(null);
const bases = (list, move, turn, always = 0, level = 1, own = 0) => list.split(' ').forEach(n => (BASES[n] = { move, turn, always, level, own }));
bases('idle listen talk talk_calm talk_excited talk_angry talk_sly arms_crossed hands_hips', 1, 1);
bases('idle_happy idle_nervous idle_angry', 1.2, 1.2);
bases('idle_proud', 1.2, 1.2, 0, 1, 0.22);
bases('idle_sad', 1.3, 1.4, 0, 1, 0.26);
bases('think', 1.2, 1.4);
bases('sit sit_talk sit_floor kneel', 1, 1, 0.85);
bases('sit_eat meditate', 1.3, 1.6, 0.7);
bases('sit_slump', 1.5, 1.8, 0.7, 1, 0.3);
bases('sneak_idle', 1.3, 1.3);
bases('bound chained carry hands_up clap beg', 1.4, 1.4);
bases('sing', 1.4, 1.4, 0, 1, 0.24);
bases('hold_baby rock_baby', 1.4, 1.8, 0, 1, 0.36);
bases('struggle flex conduct play_drum play_piano steer', 2, 2, 0, 0.5);
bases('laugh_loop cry', 2, 2, 0, 1, 0.3);
bases('cheer fight_idle guard', 2.5, 2, 0, 0.5);
const SEAT = /^(sit|kneel|meditate|play_piano)/;

// one-shot -> [room to move, room to turn, room to look aside, pitch the gesture is built around]
const ACTS = Object.create(null);
const acts = (list, move, turn, aside = turn, lean = 0) => list.split(' ').forEach(n => (ACTS[n] = { move, turn, aside, lean }));
acts('shrug point wave beckon gasp thumbs_up shush present plead think_tap blow_kiss eat _shift _unknown tongue', 1.4, 1.4);
acts('sigh nod fist_pump cheer_once disgusted sniff burp', 1.5, 1.6);
acts('laugh', 1.5, 2, 2, -0.1);
acts('roar', 1.6, 2.4);
acts('facepalm cough scratch hat_off hat_on lick', 1.6, 1.8);
acts('shake_head hair_flip', 1.5, 1.6, 3);
acts('look_around _look', 1.6, 1.5, 6);
acts('drink yawn sneeze _stretch cast_spell bray hiss', 2, 2.4);
acts('give take use reach catch draw sheathe', 2, 2);
acts('startle recoil tantrum stomp taunt shake_off celebrate', 2.2, 2);

// ------------------------------------------------------------------ reference
const LEAN = Int16Array.from([C.hx, C.hz, ...G.hipR, ...G.torso]);
const ALL = Int16Array.from([...G.core, C.gy]);
const h0 = newHead(), h1 = newHead(), h2 = newHead(), h3 = newHead(), eye = V(), anc = V();
const W0 = newPose(), W1 = newPose(), W2 = newPose();

// The keyed pose for this base, which is what staging and cameras were built around.
function refOf(fig, F, a, base, u) {
  const D = a.data || {}, seat = D.seat, L = F.last;
  if (L && L.base === base && L.seat === seat && L.sneak === !!a.sneak && L.ab === a.base && L.k === fig.root.scale.x) return L.r;
  const key = `${base}|${seat ?? ''}|${a.sneak ? 1 : 0}|${a.base}|${D.both ? 1 : 0}${D.stand ? 1 : 0}${D.overhead ? 1 : 0}|${fig.root.scale.x}`;
  const keep = r => { F.last = { base, seat, sneak: !!a.sneak, ab: a.base, k: fig.root.scale.x, r }; return r; };
  let r = F.refs.get(key); if (r) return keep(r);
  const R = fig.rig, own = R.clip?.(base) || LIB[base] || LIB.idle, m = meta(base), P = newPose(), acc = new Float32Array(P.length), n = 4;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * (m.dur || 2), c = { ...fig.ctx, R, t, u: i / n, dur: m.dur, hits: m.hits, a, name: base, layer: 'base', seat, style: R.style, data: D, cache: null, base: null, warp: 1, face: null };
    resetPose(P); R.neutral?.(P, c); (own.fn || own)(P, t, c);
    for (let k = 0; k < P.length; k++) acc[k] += P[k] / n;
  }
  P.set(acc);
  headOf(fig, P, h0); expected(fig, a, eye);
  // Bodies whose keyed face sits well below the expected eyes stand a little taller while held.
  let up = 0, back = 0, want = Math.min(eye.y - MT.frameSlackM * u - h0.p.y, MT.frameLiftM * u);
  if (want > 0 && Math.abs(P[C.gy]) < 0.01) {
    if (!SEAT.test(base) && P[C.seatK] < 0.5) { up = clamp(-0.01 - P[C.hy], 0, want / R.L); want -= up * R.L; }
    const lean = P[C.hrx] + P[C.sx] + P[C.cx];
    if (want > 0.002 * u && lean > 0.06) back = Math.min(lean * 0.5, 0.12, want / (chainOf(fig).torso * Math.max(0.15, lean)));
  }
  r = { P, up, back, pitch: h0.pitch, yaw: h0.yaw, at: h0.p.clone() };
  if (F.refs.size > 24) F.refs.clear();
  F.refs.set(key, r); return keep(r);
}
const raise = (P, r, k) => { P[C.hy] += r.up * k; P[C.sx] -= r.back * k; P[C.nx] += r.back * 0.8 * k; };

// ------------------------------------------------------------------ the lens
const lens = { on: 0, pitch: 0, yaw: 0, star: false };
function lensOf(fig, a, ctx, at, u) {
  lens.on = 0; lens.star = false;
  const g = ctx.g, cam = g?.cam;
  if (!cam?.pos || !cam.look || cam.mode === 'follow' || (!g.cine && cam.mode !== 'shot')) return lens;
  const pos = cam.pos, look = cam.look, fov = cam.fov || 40, W = fig.root.scale.x || 1;
  lens.star = cam.subject === a;
  const w = fig.root.localToWorld(t2.copy(at));
  const dx = pos[0] - w.x, dy = pos[1] - w.y, dz = pos[2] - w.z, d = Math.hypot(dx, dy, dz) || 1;
  const fx = look[0] - pos[0], fy = look[1] - pos[1], fz = look[2] - pos[2], fl = Math.hypot(fx, fy, fz) || 1;
  const z = -(dx * fx + dy * fy + dz * fz) / fl; if (z < 0.1) return lens;
  const half = z * Math.tan((fov * PI) / 360), off = Math.sqrt(Math.max(0, d * d - z * z)) / half;
  // visible height of the shot in frame metres: only tight shots mind a wandering head
  const size = (2 * half) / (u * W);
  lens.on = lens.star ? 1 - sm(MT.frameWideM, MT.frameWideM * 1.6, size) : (1 - sm(MT.frameTightM, MT.frameWideM, size)) * (1 - sm(1.6, 2.2, off));
  if (lens.on <= 0) return lens;
  const l = fig.root.worldToLocal(t3.set(pos[0], pos[1], pos[2])).sub(at);
  lens.pitch = -Math.atan2(l.y, Math.hypot(l.x, l.z)); lens.yaw = Math.atan2(l.x, l.z);
  return lens;
}

// ------------------------------------------------------------------ solving
// Turn the head so the face points along the wanted angles.
function aim(fig, P, h, pitch, yaw, roll, ly, lp) {
  for (let i = 0; i < 3; i++) {
    const dp = pitch - h.pitch, dy = wrap(yaw - h.yaw), dr = roll - h.roll;
    if (Math.abs(dp) + Math.abs(dy) + Math.abs(dr) < 0.003) break;
    P[C.nx] += dp; P[C.ny] += dy; P[C.nz] += dr;
    headOf(fig, P, h, ly, lp);
  }
}

const stateF = S => (S.fr ||= { refs: new Map(), ref: null, w: 0, tight: 0, move: 1, turn: 1, aside: 1, lensW: 0, lp: 0, lyaw: 0, cuts: -1, base: null, seq: null, gazeY: 0, gazeX: 0, focus: 0, cy: 0, mood: 0, lean: 0, own: 0, held: 0, talk: 0, busy: 0 });
const hand = [V(), V()], near = [0, 0], hq = Qn(), hp = V(), ld3 = V();
// A hand target in model space, as the solver places it.
function handAt(R, ch, P, h, d, out) {
  const k = d.ch;
  return out.set(ch.sh.x * d.k + P[k.ax] * d.k * R.A, ch.sh.y + P[k.ay] * R.A, ch.sh.z + P[k.az] * R.A).applyQuaternion(h.cq).add(h.cp);
}

export function framePose(fig, P, a, ctx, dt, fresh) {
  if (!MT.on.frame || !usable(fig)) return;
  const S = castOf(fig), F = stateF(S), st = fig.st, R = fig.rig, base = st.baseName || 'idle';
  F.gazeY = F.gazeX = F.held = 0;
  const cam = ctx.g?.cam, cuts = cam?.cuts ?? 0, snap = fresh || (cuts !== F.cuts && !!cam && !cam.blend); F.cuts = cuts;
  const B = BASES[base], act = a.act, fid = act ? null : st.fidget, clip = act ? act.clip : fid?.clip, A = clip ? ACTS[clip] : null;
  const ch = B && chainOf(fig);
  const ok = !!ch && fig.curLod < 2 && !a.mount && a.data?.frame !== false && a.grounded !== false && st.airW < 0.05 && Math.abs(a.pitch || 0) < 0.1 && Math.abs(a.roll || 0) < 0.1
    && (!clip || !!A) && Math.abs(P[C.grx]) < 0.3 && Math.abs(P[C.grz]) < 0.3 && Math.abs(wrap(P[C.gry] + P[C.spin])) < 0.3 && Math.abs(P[C.gx]) + Math.abs(P[C.gz]) < 0.2;
  const seq = act ? act.seq : null, blends = !!S.bl?.own;
  // a change of clip or base is smoothed by the inertial blend that follows
  const jump = snap || (blends && (F.base !== base || F.seq !== seq));
  // a clip that ran its course leaves no blend behind, so ask for one when the hold comes back
  if (jump && !snap && ok && F.w < 0.5 && F.seq !== seq) S.bl.again = MT.blendOutSec;
  F.base = base; F.seq = seq;
  const W = fig.root.scale.x || 1, u = frameSize(a, fig) / W, ly = st.lookYaw || 0, lp = st.lookPitch || 0;

  if (!ok) {
    F.w = jump || !F.ref || !chainOf(fig) || fig.curLod > 1 ? 0 : damp(F.w, 0, 14, dt);
    if (F.w < 0.01) { F.w = 0; return; }
  } else {
    const ref = F.ref = refOf(fig, F, a, base, u), sp = a.speaking;
    const L = lensOf(fig, a, ctx, ref.at, u);
    const social = Math.max(sp ? (sp.bark ? 0.5 : 1) : 0, st.talkW || 0, S.moreW || 0, S.hearW || 0, S.mood ? S.moodW || 0 : 0);
    const tight = Math.max(B.always, social, L.on, ctx.g?.cine ? MT.frameCine : 0);
    // distant figures nobody is attending to are left alone
    const idle = fig.curLod > 0 && tight < 0.02 && F.tight < 0.02;
    const want = idle ? 0 : (1 - sm(0.1, 0.5, st.moveW || 0)) * (st.fade < 1 && !blends ? st.fade : 1);
    F.w = jump ? want : damp(F.w, want, want > F.w ? MT.frameInK : MT.frameOutK, dt);
    F.tight = jump ? tight : damp(F.tight, tight, tight > F.tight ? MT.frameInK : MT.frameOutK, dt);
    // idle fidgets have no place in a framed shot
    if (L.star && L.on > 0.3 && ctx.g?.cine) { if (fid) fid.stop = true; st.fidgetT = Math.max(st.fidgetT, 1.5); }
    // gestures get more room, eased in and out with the clip
    let e = 0;
    if (A) { const x = act || fid, v = clamp(x.t / (x.dur || 1)); e = act?.hold || act?.loop ? sm(0, 0.1, v) : Math.min(sm(0, 0.12, v), 1 - sm(0.75, 1, v)); if (fid) e *= fid.w ?? 1; }
    const ease = (k, v) => (F[k] = jump ? v : Math.max(v, damp(F[k], v, 8, dt)));
    F.own = B.own;
    const ln = A ? A.lean * e : 0; F.lean = jump || Math.abs(ln) > Math.abs(F.lean) ? ln : damp(F.lean, ln, 8, dt);
    ease('move', B.move * lerp(1, A ? A.move : 1, e)); ease('turn', B.turn * lerp(1, A ? A.turn : 1, e)); ease('aside', B.turn * lerp(1, A ? A.aside : 1, e));
    // the lens counts while it can see the face
    const lw = L.on * (1 - sm(1.3, 2.0, Math.abs(L.yaw)));
    if (snap || F.lensW < 0.02) { if (L.on > 0) { F.lp = L.pitch; F.lyaw = L.yaw; } F.lensW = snap ? lw : damp(F.lensW, lw, 5, dt); }
    else { F.lensW = damp(F.lensW, lw, 5, dt); if (L.on > 0) { F.lp = damp(F.lp, L.pitch, 6, dt); F.lyaw += wrap(L.yaw - F.lyaw) * (1 - Math.exp(-6 * dt)); } }
    // low moods may hang the head a little further and grand ones lift the chin
    const fam = (sp || st.talkW > 0.3 || S.moreW > 0.3) && S.pl ? S.pl.E.fam : S.moodW > 0.2 ? S.mood : '';
    const low = fam === 'sad' ? 1 : fam === 'meek' ? 0.6 : fam === 'grand' ? -1 : 0;
    F.mood = jump ? low : damp(F.mood, low, 4, dt);
    F.talk = clamp(st.talkW || 0); F.busy = clip ? 1 : 0;
  }
  const w = F.w, ref = F.ref; if (w < 0.01) return;
  F.held = w * F.tight;
  const C_ = chainOf(fig), loose = lerp(MT.frameLooseMul, 1, F.tight), mv = F.move * loose, tn = F.turn * loose * C_.calm, as = F.aside * loose * C_.calm;
  const Q = W0, Rf = W2; Q.set(P); Rf.set(ref.P); raise(Q, ref, F.tight); raise(Rf, ref, F.tight);

  // ---- the direction the face is meant to point
  const lookW = clamp(P[C.look]), focus = st.focused ? lookW : 0;
  // the runtime took most of the body's twist out of its gaze; put it back to find where the gaze points
  const aimYaw = ly + (P[C.hry] + P[C.sy] + P[C.cy] + (P[C.ny] * 0.5) / Math.max(0.4, 1 - 0.6 * lookW)) * 0.8 * lookW;
  if (focus > 0) F.cy = snap || F.focus < 0.02 ? aimYaw : damp(F.cy, aimYaw, 14, dt);
  F.focus = snap ? focus : damp(F.focus, focus, 8, dt);
  const own = F.own, habit = own ? clamp(ref.pitch, -own, own) * (1 - 0.25 * F.focus) : clamp(ref.pitch, -MT.frameOwnRad, MT.frameOwnRad) * (1 - 0.5 * F.focus);
  // in a framed shot the head follows a steep gaze only part of the way and the eyes do the rest
  let gaze = lerp(lp, soft2(lp, MT.frameLookDownRad, MT.frameLookUpRad), F.lensW);
  // a gaze the way the stance already points mostly overlaps it
  if (own && gaze * habit > 0) gaze -= Math.sign(gaze) * Math.min(Math.abs(gaze), Math.abs(habit)) * 0.7;
  const sad = Math.max(0, F.mood), grand = Math.max(0, -F.mood) * C_.calm * C_.calm;
  const meant = (own ? habit : 0) + F.lean * C_.calm;
  let cp = gaze + habit + F.lean * C_.calm + MT.frameSadRad * 0.5 * sad * C_.calm - MT.frameGrandRad * 0.5 * grand, cy = lerp(ref.yaw * 0.6, F.cy, F.focus);
  if (F.lensW > 0.01) {
    cp += clamp(F.lp - cp, -0.5, 0.5) * F.lensW * MT.frameLensPull * (1 - 0.5 * F.focus) * (own ? 0.5 : 1);
    cy += clamp(wrap(F.lyaw - cy), -0.6, 0.6) * MT.frameLensYawPull * F.lensW * (1 - F.focus);
  }
  const down = (MT.frameBowRad + MT.frameSadRad * 0.5 * sad) * tn, up = (MT.frameTipRad + MT.frameGrandRad * 0.5 * grand) * tn * C_.calm;
  // what the stance itself carries beyond that is taken off, so every mood reads from near level
  const level = (habit - ref.pitch) * F.tight * (B?.level ?? 1);
  const aside = lerp(MT.frameTurnRad, MT.frameGazeRad, F.focus) * as, tilt = MT.frameTiltRad * tn;

  headOf(fig, Q, h1, ly, lp);
  // remember hands that rest against the head
  const hr = R.headR;
  for (let i = 0; i < 2; i++) {
    const d = R.sides[i]; near[i] = 0;
    if (Q[d.ch.ay] < -0.5 || Q[d.ch.aw] < 0.05) continue;
    handAt(R, C_, Q, h1, d, t3).sub(h1.p);
    near[i] = (1 - sm(hr * 1.6 + R.A * 0.15, hr * 2.4 + R.A * 0.3, t3.length())) * clamp(Q[d.ch.aw] * 1.5);
    if (near[i] > 0) hand[i].copy(t3).applyQuaternion(hq.copy(h1.q).invert());
  }
  const p0 = h1.pitch, y0 = h1.yaw;
  // an authored carriage that capture underplays is given back
  const owed = own ? Math.sign(habit) * Math.max(0, (cp - (p0 + level + (gaze - lp))) * Math.sign(habit)) * 0.6 * F.tight : 0;
  let tp = cp + soft2(p0 + level + owed + (gaze - lp) - cp, down, up);
  // however far down or up the gaze goes, the lens still sees the face
  if (F.lensW > 0.01) { const k = Math.sqrt(tn) * (1 + 0.25 * F.focus); tp = lerp(tp, F.lp + soft2(tp - F.lp, MT.frameLensBowRad * k + Math.max(0, meant) * 0.6, MT.frameLensTipRad * k + Math.max(0, -meant) * 0.6), F.lensW); }
  const ty = cy + soft(wrap(y0 - cy), aside), tr = soft(h1.roll, tilt);
  aim(fig, Q, h1, tp, ty, tr, ly, lp);

  // ---- position, around where the reference pose puts the face when it looks the same way
  headOf(fig, Rf, h2, ly, lp); aim(fig, Rf, h2, cp, cy, 0, ly, lp);
  anc.copy(h2.p);
  const lx = MT.frameSideM * u * mv, lz = MT.frameDeepM * u * mv, ld = MT.frameDropM * u * mv, lr = MT.frameRiseM * u * mv;
  const dx = h1.p.x - anc.x, dy = h1.p.y - anc.y, dz = h1.p.z - anc.z;
  const gx = soft(dx, lx), gy = soft2(dy, lr, ld), gz = soft(dz, lz);
  if (Math.abs(dx - gx) + Math.abs(dy - gy) + Math.abs(dz - gz) > 0.0003 * u) {
    const seated = Rf[C.seatK] > 0.5 || Rf[C.plant] <= 0.5;
    // height lost or gained at the hips is given back there first
    const ey = gy - dy, toward = (have, need) => (need > 0 ? clamp(have, 0, need) : clamp(have, need, 0));
    const fy = toward((Rf[C.hy] - Q[C.hy]) * R.L, ey); Q[C.hy] += fy / R.L;
    const fg = toward((Rf[C.gy] - Q[C.gy]) * R.L, ey - fy); Q[C.gy] += fg / R.L;
    const y1 = dy + fy + fg;
    // then the lean and shift of the body ease back toward the reference until the face is inside
    const over = (x, y, z) => Math.max((x - gx) * Math.sign(dx - gx) / lx, (y - gy) * Math.sign(dy - gy) / (dy > 0 ? lr : ld), (z - gz) * Math.sign(dz - gz) / lz, 0);
    const o1 = over(dx, y1, dz);
    if (o1 > 0.005) {
      W1.set(Q);
      const at = s => {
        for (let i = 0; i < LEAN.length; i++) { const k = LEAN[i]; Q[k] = Rf[k] + (W1[k] - Rf[k]) * s; }
        Q[C.nx] = W1[C.nx]; Q[C.ny] = W1[C.ny]; Q[C.nz] = W1[C.nz];
        headOf(fig, Q, h3, ly, lp); aim(fig, Q, h3, tp, ty, tr, ly, lp);
        return over(h3.p.x - anc.x, h3.p.y - anc.y, h3.p.z - anc.z);
      };
      // signed progress along the correction, which stays smooth where `over` clips at zero
      const cx = gx - dx, cyy = gy - y1, cz = gz - dz, cl = cx * cx + cyy * cyy + cz * cz;
      const done = () => ((h3.p.x - anc.x - dx) * cx + (h3.p.y - anc.y - y1) * cyy + (h3.p.z - anc.z - dz) * cz) / cl;
      at(0); const full = done();
      if (full <= 0.02) Q.set(W1);
      else if (full > 1) {
        let lo = 0, flo = full, hi = 1, fhi = 0, s = 1 - 1 / full;
        for (let i = 0; i < 3; i++) {
          at(s); const f = done();
          if (Math.abs(f - 1) < 0.03) break;
          if (f > 1) { lo = s; flo = f; } else { hi = s; fhi = f; }
          s = lo + ((hi - lo) * (flo - 1)) / Math.max(1e-4, flo - fhi);
          if (i === 2) at(s);
        }
      }
    }
    headOf(fig, Q, h1, ly, lp);
    // what is left of a vertical miss is taken at the hips, within reason
    const ry = gy - (h1.p.y - anc.y);
    if (Math.abs(ry) > 0.0005 * u && Math.sign(ry) === Math.sign(ey)) {
      const cap = seated ? 0.02 : 0.08; let f = clamp(ry / R.L, -cap, cap);
      if (!seated && f > 0) f = Math.min(f, Math.max(0, -Q[C.hy]));
      Q[C.hy] += f; h1.p.y += f * R.L; h1.cp.y += f * R.L;
    }
  }

  // ---- hands on the head come along
  for (let i = 0; i < 2; i++) {
    if (near[i] <= 0) continue;
    const d = R.sides[i], k = d.ch;
    hp.copy(hand[i]).applyQuaternion(h1.q).add(h1.p).sub(h1.cp).applyQuaternion(hq.copy(h1.cq).invert());
    Q[k.ax] = lerp(Q[k.ax], ((hp.x - C_.sh.x * d.k) * d.k) / R.A, near[i]); Q[k.ay] = lerp(Q[k.ay], (hp.y - C_.sh.y) / R.A, near[i]); Q[k.az] = lerp(Q[k.az], (hp.z - C_.sh.z) / R.A, near[i]);
  }
  // ---- gesturing hands keep out of the line between lens and face
  let moved = near[0] > 0 || near[1] > 0;
  const guard = F.lensW * F.talk * (1 - F.busy);
  if (guard > 0.01) {
    ld3.set(Math.sin(F.lyaw) * Math.cos(F.lp), -Math.sin(F.lp), Math.cos(F.lyaw) * Math.cos(F.lp));
    for (let i = 0; i < 2; i++) {
      const d = R.sides[i], k = d.ch, free = guard * (1 - clamp(Q[k.aw] * 1.5));
      if (free < 0.01 || Q[k.ay] < -0.6 || a.held?.['hand' + d.s]) continue;
      handAt(R, C_, Q, h1, d, hp).sub(h1.p);
      const along = hp.dot(ld3); if (along <= 0) continue;
      t3.copy(hp).addScaledVector(ld3, -along);
      const r = hr * 1.5 + R.A * 0.12, l = t3.length(); if (l >= r) continue;
      // ease outward and down, away from the face
      t3.y -= r * 0.5; t3.addScaledVector(ld3, -t3.dot(ld3)); if (t3.lengthSq() < 1e-8) t3.set(d.k, 0, 0);
      const push = (r - l) * free * sm(0, hr, along);
      hp.addScaledVector(t3.normalize(), push).add(h1.p).sub(h1.cp).applyQuaternion(hq.copy(h1.cq).invert());
      Q[k.ax] = ((hp.x - C_.sh.x * d.k) * d.k) / R.A; Q[k.ay] = (hp.y - C_.sh.y) / R.A; Q[k.az] = (hp.z - C_.sh.z) / R.A; moved = true;
    }
  }
  // the eyes carry on part of the way the head was held back from
  F.gazeY = clamp((tp - p0 - level - owed) * 0.7, -0.3, 0.3) * w; F.gazeX = clamp(wrap(y0 - ty) * 0.5, -0.3, 0.3) * w;
  for (let i = 0; i < ALL.length; i++) { const k = ALL[i]; P[k] += (Q[k] - P[k]) * w; }
  if (moved) for (let i = 0; i < G.hands.length; i++) { const k = G.hands[i]; P[k] += (Q[k] - P[k]) * w; }
}

export function frameFace(fig, fs) {
  const F = fig.mo?.fr; if (!F || !MT.on.frame) return;
  fs.gazeY = (fs.gazeY || 0) + F.gazeY; fs.gazeX = (fs.gazeX || 0) + F.gazeX;
}
