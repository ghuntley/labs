// Clips authored for four legs. Anything not listed is reinterpreted from the biped library.
import { C, resetPose, sin, cos, abs, clamp, lerp, sm, PI, TAU, env, bump, hold_, keys, strike, E, wob } from '../clipkit.js';

export const QCLIPS = {};
const Q = (P, o) => { P[C.qRaw] = 1; for (const k in o) P[C[k]] = o[k]; return P; };
const A = (P, o, w = 1) => { for (const k in o) P[C[k]] += o[k] * w; return P; };
const def = (names, fn, o) => { if (o) Object.assign(fn, o); for (const n of names.split(' ')) QCLIPS[n] = fn; return fn; };
const legs4 = (y = 0, zf = 0, zb = 0, x = 0) => ({ qFyL: y, qFyR: y, qByL: y, qByR: y, qFzL: zf, qFzR: zf, qBzL: zb, qBzR: zb, qFxL: x, qFxR: x, qBxL: x, qBxR: x });
const face = (f, w = 1) => (P, t, c) => { c.face = f; c.faceW = w * (c.layer === 'act' ? env(c.u, 0.08, 0.25) : 1); };
const H = (fn, o = {}) => hold_((P, t, c, w) => { P[C.qRaw] = 1; fn(P, t, c, w); }, o);
const ST = (dur, hit, wind, hitP, o = {}) => strike(dur, hit, (P, R, c) => { Q(P, wind); o.w?.(P, R, c); }, (P, R, c) => { Q(P, hitP); o.h?.(P, R, c); }, { post: face(o.face || 'angry', 0.9), ...o, follow: o.fol ? P => Q(P, o.fol) : undefined });

// ---- idles
const idle = (P, t, c) => { Q(P, {}); const w = wob(t * 0.4, c.seed), st = c.R.style; P[C.qNeckY] = wob(t * 0.25, c.seed + 2) * 0.25; P[C.qNeck] = (st.neck || 0) + w * 0.04; P[C.qHead] = (st.head || 0) + sin(t * 0.7) * 0.03; P[C.qX] = sin(t * 0.5 + c.seed) * 0.015; P[C.qTilt] = (st.tilt || 0); P[C.wag] = st.wag ?? 0.2;
  if (st.swagger) { P[C.qNeck] -= 0.12; P[C.qHead] -= 0.05; P[C.qTilt] = 0.12; P[C.qFzL] = 0.12; P[C.qRoll] = 0.03; P[C.wag] = 0.35; P[C.tailUp] = 0.8; } };
def('idle listen talk talk_calm talk_sly talk_excited talk_angry arms_crossed hands_hips lean', idle);
def('idle_happy', (P, t, c) => { idle(P, t, c); const b = abs(sin(t * 5)); A(P, { qY: b * 0.05, qNeck: -0.15, qHead: -0.1 + b * 0.08, qTilt: sin(t * 2.5) * 0.15 }); P[C.wag] = 1; P[C.tailUp] = 0.8; P[C.ear] = 0.8; P[C.jaw] = 0.25; c.face = 'grin'; });
def('idle_sad', (P, t, c) => { idle(P, t, c); A(P, { qNeck: 0.55, qHead: 0.25, qY: -0.05 }); P[C.ear] = -1; P[C.tailUp] = -0.8; P[C.wag] = 0; P[C.look] = 0.4; c.face = 'sad'; });
def('idle_proud', (P, t, c) => { idle(P, t, c); A(P, { qNeck: -0.25, qHead: -0.12, qPitch: -0.06, qY: 0.02 }); P[C.tailUp] = 1; P[C.ear] = 0.7; P[C.qPawL] = 0.35; c.face = 'smirk'; });
def('idle_nervous', (P, t, c) => { idle(P, t, c); A(P, { qY: -0.12, qNeck: 0.15, qX: sin(t * 35) * 0.006, qNeckY: sin(t * 2.3) * 0.5 }); P[C.ear] = -1; P[C.tailUp] = -1; c.face = 'fear'; c.faceW = 0.6; });
def('idle_angry fight_idle guard', (P, t, c) => { Q(P, { qY: -0.12 + sin(t * 5) * 0.01, qPitch: 0.08, qNeck: 0.3, qHead: -0.3, ...legs4(0, 0.15, -0.12, 0.08) }); P[C.ear] = -1; P[C.tailUp] = 0.5; P[C.wag] = 0.6; P[C.qStamp] = c.name === 'guard' ? 0 : Math.max(0, sin(t * 3)) ** 4; if (c.name === 'guard') { P[C.qZ] = -0.1; P[C.qY] = -0.2; } c.face = 'angry'; });
def('sneak_idle sneak_wall', (P, t, c) => { Q(P, { qY: -0.3, qNeck: 0.45, qHead: -0.4, qNeckY: sin(t * 1.2) * 0.5, qPawR: 0.3 }); P[C.ear] = -0.6; });
def('_qshake', (P, t, c) => { const e = env(c.u, 0.15, 0.3); P[C.qTilt] += sin(t * 30) * 0.35 * e; P[C.qNeckY] += sin(t * 30 + 1) * 0.2 * e; P[C.qRoll] += sin(t * 30 + 2) * 0.04 * e; P[C.shut] = e; });
def('_qgraze', H((P, t, c) => { if (c.R.I.noGraze) { P[C.qNeckY] = 0.9; P[C.qHead] = 0.2; return; } P[C.qNeck] = c.R.I.graze ?? 1.1; P[C.qHead] = 0.1 + sin(t * 9) * 0.05; P[C.jaw] = 0.15 * abs(sin(t * 9)); P[C.look] = 0; P[C.qFzL] = 0.15; }, { in: 0.25, out: 0.25, ease: 'io' }));
def('_qstamp', (P, t, c) => { const e = env(c.u); P[C.qFyR] += abs(sin(c.u * PI * 2)) * 0.25 * e; P[C.qFzR] += sin(c.u * TAU * 2) * 0.12 * e; P[C.qHead] += 0.15 * e; });

// ---- rest
const sit = (P, t, c) => { Q(P, { qSit: 1, qNeckY: wob(t * 0.3, c.seed) * 0.2 }); P[C.wag] = 0.2; };
def('sit sit_talk sit_floor sit_slump meditate kneel ride carried', (P, t, c) => { sit(P, t, c); if (c.name === 'sit_slump') { P[C.qNeck] = 0.4; P[C.qHead] = 0.3; } if (c.name === 'meditate') P[C.shut] = 1; if (c.name === 'carried') { P[C.qSit] = 0.6; P[C.qY] = 0.1;
    const kind = c.fig?.carryKind; if (kind === 'front' || kind === 'side') { // belly resting in the arms, legs dangling
      const R = c.R, f = sin(t * 7) * 0.12; Q(P, { qAir: 1, qTuck: 0.8, qY: (R.depth * 0.8 - R.hipRest.y) / R.L, qPitch: kind === 'side' ? 0.1 : -0.15, qFzL: 0.15 + f, qFzR: 0.15 - f, qBzL: -0.1 - f, qBzR: -0.1 + f, qNeck: -0.1 }); P[C.ear] = -0.4; }
    if (c.a?.f?.state === 'held') { const f = sin(t * 16) * 0.3; Q(P, { qSit: 0, qLie: 1, qRoll: 1.5, qY: 0.1, qFzL: f, qFzR: -f, qBzL: -f, qBzR: f }); c.face = 'fear'; } } });
def('sit_eat', (P, t, c) => { sit(P, t, c); P[C.qNeck] = 0.5 + sin(t * 4) * 0.15; P[C.jaw] = 0.3 * abs(sin(t * 10)); });
def('lie lie_front', (P, t, c) => { const y = (c.seat ?? 0) / (c.R.scaleW || 1) / c.R.L; Q(P, { qLie: 1, qY: c.seat !== undefined ? y : 0, qNeck: 0.35, qHead: 0.1, qNeckY: 0.3 }); if (c.name === 'lie_front') { P[C.qNeck] = 0.7; P[C.qNeckY] = 0; } });
const ko = (P, k = 1) => Q(P, { qLie: k, qRoll: 1.4 * k, qY: 0.1 * k, qNeck: 0.5 * k, qTilt: 0.3 * k, qFzL: 0.25 * k, qFzR: 0.1 * k, qBzL: -0.25 * k, qBzR: -0.1 * k, qFyR: -0.1 * k, qByR: -0.1 * k, look: 0 });
def('down swoon', (P, t, c) => { ko(P); P[C.qArch] = sin(t * 3) * 0.03; P[C.tongue] = 0.6; c.face = c.name === 'swoon' ? 'sleep' : 'dizzy'; });
def('sleep_stand', (P, t, c) => { Q(P, { qNeck: 0.5 + sin(t * 1.5) * 0.06, qHead: 0.3, shut: 1, look: 0, qByL: 0.08 }); c.face = 'sleep'; });
def('cower', (P, t, c) => { Q(P, { qY: -0.4, qZ: -0.1, qNeck: 0.5, qHead: 0.2, qX: sin(t * 40) * 0.01, qTuck: 0.5 }); P[C.ear] = -1; P[C.tailUp] = -1; c.face = 'fear'; });

// ---- emotes
def('cheer dance dance2 dance_silly puppet_dance', (P, t, c) => { const n = c.name, f = n === 'cheer' ? 1.7 : n === 'dance2' ? 1.67 : 1.3, u = t * TAU * f / (n === 'cheer' ? 1 : 2) , b = abs(sin(u * (n === 'cheer' ? 0.5 * 2 : 1)));
  if (n === 'cheer' || n === 'dance2') { Q(P, { qRear: 0.35 + b * 0.25, qY: b * 0.12, qFyL: 0.3 + sin(u * 2) * 0.15, qFyR: 0.3 - sin(u * 2) * 0.15, qFzL: 0.3, qFzR: 0.3, qHead: -0.2 + b * 0.2, qNeckY: sin(u) * 0.3, jaw: 0.5 }); if (n === 'cheer') P[C.qRear] = 0.15 + b * 0.3; }
  else { const s = sin(u); Q(P, { qX: s * 0.12, qY: b * 0.1 - 0.05, qRoll: s * 0.12, qBend: s * 0.3, qNeckY: -s * 0.5, qTilt: s * 0.3, qHead: b * 0.2 - 0.1, qFyL: Math.max(0, s) * 0.3, qFyR: Math.max(0, -s) * 0.3, qByL: Math.max(0, -s) * 0.15, qByR: Math.max(0, s) * 0.15 }); if (n !== 'dance') { P[C.qRear] = 0.2 * b; P[C.jaw] = 0.5; P[C.qNeck] = -0.2 + sin(u * 2) * 0.3; } }
  P[C.wag] = 1; P[C.tailUp] = 1; P[C.ear] = 1; c.face = 'grin'; });
def('clap', (P, t, c) => { const k = abs(sin(t * 12)); Q(P, { qRear: 0.5, qSit: 0.5, qFyL: 0.5, qFyR: 0.5, qFzL: 0.4, qFzR: 0.4, qFxL: -0.12 + k * 0.15, qFxR: -0.12 + k * 0.15 }); c.face = 'grin'; });
const laugh = (P, t) => { const b = sin(t * 24); Q(P, { qNeck: -0.3 + sin(t * 2.5) * 0.2, qHead: -0.35 + b * 0.06, qY: b * 0.012 - 0.03, qArch: b * 0.03, qTilt: sin(t * 2) * 0.15 }); P[C.wag] = 1; };
def('laugh_loop', (P, t, c) => { laugh(P, t); c.face = 'laugh'; });
def('laugh', H((P, t) => laugh(P, t), { face: 'laugh' }));
def('beg plead', (P, t, c) => { const w = c.layer === 'act' ? env(c.u, 0.2, 0.2) : 1; Q(P, {}); A(P, { qSit: 1, qRear: 0.12, qFyL: 0.6 + sin(t * 8) * 0.05, qFyR: 0.6 + sin(t * 8) * 0.05, qFzL: 0.3, qFzR: 0.3, qFxL: -0.08, qFxR: -0.08, qHead: -0.2 }, w); P[C.qRaw] = w; c.face = 'pleading'; c.faceW = w; });
def('cry', (P, t, c) => { Q(P, { qSit: 1, qNeck: -0.3, qHead: -0.5 + sin(t * 14) * 0.04, jaw: 0.5 }); c.face = 'cry'; });
def('sing', (P, t, c) => { Q(P, { qNeck: -0.25, qHead: -0.35, qNeckY: sin(t * 2) * 0.3, qTilt: sin(t * 2) * 0.2, qRoll: sin(t * 2) * 0.04 }); if (!c.a?.speaking) P[C.jaw] = 0.4 + 0.3 * sin(t * 5); });
def('bow curtsy', H(P => A(P, { qPitch: 0.3, qY: -0.15, qFzL: 0.55, qFzR: -0.1, qFyR: 0.25, qNeck: 0.5, qHead: 0.2, look: -1 }), { in: 0.3, out: 0.3, ease: 'io' }));
def('shrug', H(P => { A(P, { qTilt: 0.35, qNeck: -0.1, qY: 0.03, qPawR: 0.5 }); P[C.ear] = 1; }, { face: 'confused', faceW: 0.6 }));
def('point present', H((P, t, c) => A(P, { qFyR: 0.5, qFzR: 0.6, qFxR: c.name === 'present' ? 0.4 : 0, qNeck: -0.1, qZ: -0.05 })));
def('wave high_five handshake beckon', H((P, t, c) => A(P, { qFyR: 0.6 + sin(t * 14) * 0.1, qFzR: 0.45, qFxR: 0.15 + sin(t * 14) * 0.12, qRear: 0.15, qTilt: 0.15 }), { face: 'grin', faceW: 0.7 }));
def('facepalm', H(P => A(P, { qSit: 0.8, qFyR: 0.9, qFzR: 0.5, qNeck: 0.6, qHead: 0.4 }), { face: 'pain', faceW: 0.5 }));
def('think think_tap', (P, t, c) => { const w = c.layer === 'act' ? env(c.u) : 1; Q(P, { qTilt: 0.3 * w, qHead: -0.2 * w, qNeckY: 0.3 * w, qPawR: 0.4 * w }); });
def('roar breathe_fire', H((P, t, c) => { const fire = c.name === 'breathe_fire'; Q(P, { qZ: 0.12, qY: -0.08, qPitch: 0.05, qNeck: fire ? 0.35 : 0.05, qHead: fire ? -0.35 : -0.4 + sin(t * 40) * 0.02, qNeckY: fire ? sin(t * 2.5) * 0.3 : 0, jaw: 1.2, ...legs4(0, 0.2, -0.15, 0.1), wing: fire ? 0.7 : 1, flap: 0.2, tailUp: 0.6, ear: -1 }); },
  { in: 0.1, anticT: 0.22, out: 0.2, face: 'rage', antic: P => Q(P, { qZ: -0.15, qRear: 0.3, qNeck: -0.5, qHead: -0.3, jaw: 0.3, wing: 0.6 }), flags: { forceFace: 1 } }));
def('bray', H((P, t) => { const s = sin(t * 11); Q(P, { qNeck: -0.35 + s * 0.08, qHead: -0.45 + s * 0.12, jaw: 0.55 + s * 0.45, qY: s * 0.015, ear: 0.6 + s * 0.4, qArch: s * 0.04 }); }, { face: 'grin', faceW: 0.6, in: 0.12 }));
def('hiss', H(P => Q(P, { qArch: -0.5, qY: 0.05, qZ: -0.1, qNeck: 0.2, qHead: -0.3, jaw: 0.9, ear: -1, tailUp: 1, ...legs4(0, -0.1, 0.15, 0.05), spin: 0.5 }), { face: 'rage', in: 0.12 }));
def('rear_up', H((P, t) => Q(P, { qRear: 0.85, qY: 0.05, qFyL: 0.35 + sin(t * 16) * 0.15, qFyR: 0.35 - sin(t * 16) * 0.15, qFzL: 0.35, qFzR: 0.35, qNeck: 0.1, qHead: 0.1, jaw: 0.6, tailUp: 0.5 }), { in: 0.25, out: 0.3, ease: 'o', antic: P => Q(P, { qY: -0.15, qNeck: 0.3 }) }));
def('lick eat drink', H((P, t, c) => Q(P, { qNeck: c.name === 'lick' ? 0.3 : 0.8, qHead: sin(t * 12) * 0.1 - (c.name === 'lick' ? 0.3 : 0), tongue: c.name === 'lick' ? 0.6 + sin(t * 14) * 0.4 : 0, jaw: 0.25 + 0.2 * sin(t * 12), qPawR: c.name === 'lick' ? 0.9 : 0 })));
def('sniff_ground pickup sniff', H((P, t, c) => Q(P, { qNeck: c.name === 'sniff' ? 0.1 : (c.R.I.graze ?? 1.1) * 0.9, qHead: (c.name === 'sniff' ? -0.3 : 0) + Math.max(0, sin(t * 20)) * 0.07, qNeckY: sin(t * 4) * 0.3, qPitch: c.name === 'sniff' ? 0 : 0.1, look: 0.2 }), { ease: 'io' }));
def('shake_off', (P, t, c) => { const e = env(c.u, 0.1, 0.3), s = sin(t * 36) * e; P[C.qRoll] += s * 0.18; P[C.qTilt] += sin(t * 36 - 1) * 0.5 * e; P[C.qBend] += s * 0.15; P[C.shut] = e; P[C.wag] = e; });
def('startle', (P, t, c) => { const e = env(c.u, 0.08, 0.4), j = bump(c.u, 0, 0.45); Q(P, {}); A(P, { qY: j * 0.45 - 0.1 * e * (1 - j), qZ: -0.2 * e, qArch: -0.3 * j, qNeck: -0.3 * e, qAir: j > 0.05 ? 1 : 0, ...legs4(0.2 * j, 0.1, -0.1, 0.1) }); P[C.ear] = e; P[C.tailUp] = e; P[C.sq] = j * 0.6; c.face = 'surprise'; c.faceW = e; });
def('celebrate cheer_once', (P, t, c) => { const e = env(c.u, 0.1, 0.2), j = abs(sin(c.u * PI * (c.name === 'celebrate' ? 3 : 1))); Q(P, { qY: j * 0.35 * e, qRear: (0.2 + 0.3 * j) * e, qFyL: 0.4 * e, qFyR: 0.3 * e, qFzL: 0.3 * e, qFzR: 0.3 * e, qHead: -0.3 * e, jaw: 0.6 * e, wag: e, tailUp: e, ear: e }); if (c.name === 'celebrate') P[C.spin] = E.io(clamp((c.u - 0.33) / 0.33)) * TAU * (c.R.H < 3 ? 1 : 0); c.face = 'laugh'; c.faceW = e; });
def('tantrum', (P, t, c) => { const e = env(c.u, 0.1, 0.15), s = sin(c.u * TAU * 5); Q(P, { qFyL: Math.max(0, s) * 0.35 * e, qFyR: Math.max(0, -s) * 0.35 * e, qRoll: s * 0.06 * e, qNeckY: s * 0.3 * e, qNeck: 0.2 * e, ear: -e }); c.face = 'rage'; c.faceW = e; });
def('stomp', ST(0.9, 0.4, { qRear: 0.45, qFyL: 0.4, qFyR: 0.4, qFzL: 0.2, qFzR: 0.2 }, { qY: -0.15, qPitch: 0.1, qFzL: 0.25, qFzR: 0.25, qNeck: 0.3, sq: -0.4 }, { face: 'rage' }));

// ---- traversal
def('jump _rise leap double_jump vault', (P, t, c) => { const u = c.name === '_rise' ? 0.4 : c.u, e = c.name === '_rise' ? 1 : env(u, 0.15, 0.2); Q(P, { qAir: e > 0.3 ? 1 : 0, qPitch: lerp(-0.3, 0.25, u) * e, qY: (c.a?.mode === 'fixed' || c.a?.grounded === false || c.name === '_rise' || c.name === 'jump' ? 0.1 : 0.6) * sin(u * PI) * e, qFyL: 0.35 * e, qFyR: 0.3 * e, qFzL: 0.4 * e, qFzR: 0.3 * e, qBzL: -0.5 * e, qBzR: -0.45 * e, qByL: 0.2 * e, qByR: 0.2 * e, qNeck: 0.1 }); if (c.name === 'double_jump') P[C.qPitch] = E.io(u) * TAU; });
def('fall', (P, t) => Q(P, { qAir: 1, qPitch: 0.15, qFyL: 0.2 + sin(t * 14) * 0.15, qFyR: 0.2 - sin(t * 14) * 0.15, qFzL: 0.3, qFzR: 0.3, qBzL: -0.3 + sin(t * 13) * 0.15, qBzR: -0.3, qFxL: 0.2, qFxR: 0.2, ear: 1, jaw: 0.5 }));
def('land land_hard', (P, t, c) => { const e = bump(c.u, 0, 1) ; Q(P, { qY: -(c.name === 'land' ? 0.2 : 0.4) * e, qNeck: 0.3 * e, sq: -0.4 * e }); });
const GAL = { speed: 0, dt: 0, dx: 0, dz: 1, G: { run: 1 } };
// A mount gallops; with no ground speed it gallops in place.
def('ride_gallop', (P, t, c) => { Q(P, {}); const R = c.R; GAL.speed = c.speed > 0.5 ? c.speed : 7 * R.L * (R.scaleW || 1); GAL.dt = c.dt || 0; R.locomote(P, GAL, c.fig.st, c); }, { fixed: 1 });
const flyC = (P, t, c, hov) => { if (!c.R.flies) { QCLIPS.fall(P, t, c); P[C.jaw] = 0; return; } Q(P, { wing: 1, flap: hov ? 1.2 : 0.8, qAir: 1, qPitch: hov ? -0.35 : 0.05 + sin(t) * 0.04, qNeck: hov ? -0.1 : 0.45, qHead: hov ? 0 : -0.4, qY: c.R.I.lift ?? 0.3, qRoll: sin(t * 0.8) * 0.06 }); };
def('fly', (P, t, c) => flyC(P, t, c, false)); def('hover broom_ride', (P, t, c) => flyC(P, t, c, true));
def('takeoff', (P, t, c) => { const u = c.u; Q(P, { wing: sm(0, 0.3, u), flap: 1.3, qY: -0.25 * bump(u, 0, 0.35) + sm(0.3, 1, u) * (c.R.I.lift ?? 0.3), qAir: sm(0.3, 0.45, u), qPitch: -0.35 * sm(0.25, 0.6, u) }); }, { full: 1 });
def('swim tread', (P, t, c) => { const u = t * 7; Q(P, { qAir: 1, qY: -0.5 + sin(t * 3) * 0.03, qNeck: -0.3, qHead: -0.2, qPitch: -0.15, qFzL: sin(u) * 0.3, qFzR: -sin(u) * 0.3, qFyL: 0.3 + cos(u) * 0.1, qFyR: 0.3 - cos(u) * 0.1, qBzL: -sin(u) * 0.3, qBzR: sin(u) * 0.3, qByL: 0.2, qByR: 0.2 }); });
def('crawl', (P, t, c) => { Q(P, { qY: -0.4, qNeck: 0.5, qHead: -0.4 }); });

// ---- fighting
const lunge = { qZ: 0.35, qY: -0.05, qPitch: 0.06, qNeck: 0.4, qHead: -0.5, qFzL: 0.3, qFzR: 0.2 };
const coil = { qZ: -0.2, qY: -0.15, qNeck: -0.3, qHead: 0.1, qPitch: -0.08 };
def('bite', ST(0.5, 0.2, { ...coil, jaw: 1 }, { ...lunge, jaw: 0.05 }, { stick: 0.08, fol: { ...lunge, qZ: 0.25, qTilt: 0.4, qNeckY: 0.3 } }));
for (const [n, d, h] of [['jab', 0.34, 0.11], ['jab2', 0.34, 0.11], ['headbutt', 0.8, 0.35], ['thrust', 0.5, 0.2], ['shove', 0.7, 0.3], ['belly_bump', 0.6, 0.25], ['grab', 0.5, 0.2]]) def(n, ST(d, h, coil, { ...lunge, jaw: n.startsWith('jab') ? 0.3 : 0, qNeckY: n === 'jab2' ? 0.3 : 0 }));
const swipe = (s, d, h) => ST(d, h, { qRear: 0.3, ['qFy' + s]: 0.6, ['qFx' + s]: 0.4, ['qFz' + s]: 0.1, qBend: s === 'R' ? -0.2 : 0.2 }, { qRear: 0.15, qZ: 0.25, ['qFy' + s]: 0.45, ['qFx' + s]: -0.25, ['qFz' + s]: 0.75, qBend: s === 'R' ? 0.25 : -0.25, jaw: 0.5 });
def('claw', swipe('R', 0.4, 0.14)); def('hook', swipe('R', 0.45, 0.18)); def('slash', swipe('R', 0.45, 0.17)); def('slash2', swipe('L', 0.45, 0.17)); def('slap', swipe('L', 0.6, 0.25)); def('uppercut', swipe('R', 0.55, 0.22));
const buck = (d, h) => ST(d, h, { qY: -0.12, qPitch: -0.1, qZ: 0.1, qNeck: -0.2 }, { qRear: -0.5, qY: 0.12, qByL: 0.55, qByR: 0.5, qBzL: -0.85, qBzR: -0.8, qNeck: 0.5, qHead: 0.2, tailUp: 1, ear: -1 }, { stick: 0.1 });
// A buck lands behind; fighters face their target, so spin round for it.
const buckAround = (d, h) => { const f = buck(d, h); return Object.assign((P, t, c) => { f(P, t, c); if (c.data?.forward === false || c.R.I.buckBack) return; P[C.spin] = PI * (t < h ? E.o(clamp(t / (h * 0.8))) : 1 + E.io(clamp((t - h - 0.1) / (d - h - 0.1)))); }, { keyed: true }); };
def('buck', buckAround(0.7, 0.3)); def('kick', buckAround(0.5, 0.2)); def('kick_high', buckAround(0.6, 0.25));
const slam = (d, h) => ST(d, h, { qRear: 0.8, qFyL: 0.5, qFyR: 0.5, qFzL: 0.3, qFzR: 0.3, jaw: 0.7, wing: 0.8 }, { qY: -0.2, qZ: 0.25, qPitch: 0.12, qFzL: 0.4, qFzR: 0.4, qNeck: 0.4, sq: -0.5, jaw: 0.4 }, { windAt: h * 0.65, stick: 0.12, face: 'rage' });
def('ground_slam', slam(0.9, 0.45)); def('hammer', slam(0.65, 0.3)); def('overhead', slam(0.75, 0.35)); def('body_slam', slam(1.1, 0.6));
const whirl = (d) => (P, t, c) => { const e = env(c.u, 0.1, 0.2); Q(P, { qY: -0.1 * e + 0.15 * bump(c.u, 0.15, 0.7), qBend: 0.5 * e, qNeckY: 0.6 * e, qRoll: -0.15 * e, wag: 1, tailUp: 0.3 }); P[C.spin] = -E.io(clamp((c.u - 0.1) / 0.65)) * TAU; c.face = 'angry'; c.faceW = e; };
def('tail_swipe spin_attack kick_spin sweep twirl', whirl());
def('special', QCLIPS.roar);
def('windup windup_heavy', (P, t, c) => { const e = E.o(clamp(c.u * 1.8)); Q(P, {}); A(P, c.name === 'windup' ? { ...coil, qFyR: 0.3, qFzR: -0.1 + sin(t * 20) * 0.1 } : { qRear: 0.7, qFyL: 0.5, qFyR: 0.5 + sin(t * 15) * 0.1, qFzL: 0.3, qFzR: 0.3, jaw: 0.6 }, e); c.face = 'angry'; });
const hitQ = (k, d = 1) => (P, t, c) => { const u = c.u, e = (u < 0.15 ? u / 0.15 : 1 - E.io((u - 0.15) / 0.85)) * k; Q(P, { qZ: -0.2 * e * d, qPitch: -0.12 * e * d, qNeck: -0.3 * e * d, qHead: -0.3 * e, qNeckY: 0.4 * e, qRoll: 0.1 * e, qY: -0.08 * e, jaw: 0.5 * e, ear: -e }); c.face = 'pain'; c.faceW = Math.min(1, e * 1.5); };
def('hit', hitQ(1)); def('hit_heavy stagger', hitQ(1.6)); def('hit_back', hitQ(1, -1)); def('recoil dodge dodge_l dodge_r block parry', (P, t, c) => { const e = env(c.u, 0.2, 0.5), s = c.name === 'dodge_l' ? 1 : c.name === 'dodge_r' ? -1 : 0; Q(P, { qX: s * 0.5 * e, qZ: s ? 0 : -0.35 * e, qY: (s ? 0.15 * bump(c.u, 0.1, 0.6) : -0.15) * e, qRoll: -s * 0.2 * e, qNeck: -0.2 * e }); });
const fallQ = (h = 0, turns = 0) => Object.assign((P, t, c) => { const u = c.u, k = E.i2(clamp((u - 0.25) / 0.4)); ko(P, k); const r = bump(u, 0, 0.4); P[C.qRear] = 0.4 * r; P[C.qNeck] -= 0.4 * r; P[C.qY] += h * bump(u, 0, 0.65) * (c.a?.mode === 'fixed' || c.a?.f ? 0.2 : 1) + 0.1 * bump(u, 0.65, 0.85); if (u < 0.65 && h) P[C.qAir] = 1; if (turns) P[C.spin] = E.o(clamp(u / 0.65)) * TAU * turns; P[C.tongue] = sm(0.7, 1, u) * 0.6; c.face = u < 0.6 ? 'pain' : 'sleep'; }, { full: 1, forceFace: 1 });
def('knockdown ko faint', fallQ()); def('ko_spin', fallQ(0.2, 1)); def('launched', fallQ(1.8, 1)); def('thrown crash_land', fallQ(1, 1));
def('get_up', Object.assign((P, t, c) => { ko(P, 1 - E.io(clamp(c.u / 0.8))); }, { full: 1 }));
def('sit_down', Object.assign((P, t, c) => Q(P, { qSit: E.io(c.u) }), { full: 1 }));
def('stand_up', Object.assign((P, t, c) => Q(P, { qSit: 1 - E.io(c.u) }), { full: 1 }));
def('lie_down', Object.assign((P, t, c) => { const y = (c.seat ?? 0) / (c.R.scaleW || 1) / c.R.L, k = E.io(c.u); Q(P, { qLie: k, qY: y * k, qNeck: 0.35 * k, qHead: 0.1 * k, qNeckY: 0.3 * k }); }, { full: 1 }));
def('wake', Object.assign((P, t, c) => { const k = 1 - E.io(clamp((c.u - 0.3) / 0.6)); Q(P, { qLie: k, qNeck: 0.35 * k, shut: 1 - sm(0.1, 0.3, c.u), jaw: bump(c.u, 0.2, 0.6) * 0.8 }); }, { full: 1 }));
def('trip', (P, t, c) => { const k = env(c.u, 0.25, 0.4); Q(P, { qPitch: 0.3 * k, qY: -0.35 * k, qFzL: -0.3 * k, qFzR: 0.4 * k, qNeck: 0.5 * k, qHead: -0.3 * k }); c.face = 'pain'; c.faceW = k; });
def('skid', (P, t, c) => { const k = env(c.u, 0.15, 0.4); Q(P, { qPitch: -0.2 * k, qY: -0.15 * k, ...legs4(0, 0.5 * k, 0.3 * k) }); });
def('stumble', (P, t, c) => { const k = env(c.u); Q(P, { qPitch: 0.2 * k, qY: -0.1 * k, qFzL: 0.4 * k, qFyR: 0.2 * k, qNeck: 0.3 * k }); });
def('roll flip', (P, t, c) => { const k = env(c.u, 0.15, 0.15); Q(P, { qPitch: E.io(c.u) * TAU, qAir: k > 0.1 ? 1 : 0, qTuck: k, qY: (c.name === 'flip' ? 0.8 : -0.3) * sin(c.u * PI), qNeck: 0.6 * k }); });
def('flying_kick', (P, t, c) => { const k = env(c.u, 0.15, 0.3); Q(P, { qAir: k > 0.2 ? 1 : 0, qY: 0.7 * sin(c.u * PI) * (c.a?.mode === 'fixed' ? 0.2 : 1), qZ: 0.4 * k, qPitch: -0.2 * k, ...legs4(0.3 * k, 0.5 * k, 0.7 * k), jaw: 0.6 * k }); c.face = 'rage'; c.faceW = k; });
def('flurry', (P, t, c) => { const k = env(c.u, 0.1, 0.15), s = sin((t - 0.15) / 0.3 * TAU + PI / 2); Q(P, { qRear: 0.3 * k, qZ: 0.2 * k, qFyL: 0.5 * k, qFyR: 0.5 * k, qFzL: (0.4 + s * 0.35) * k, qFzR: (0.4 - s * 0.35) * k, qBend: s * 0.15 * k, jaw: 0.5 * k }); c.face = 'angry'; c.faceW = k; });
def('throw toss_up hurl shoot', ST(0.8, 0.4, { qRear: 0.3, qNeck: -0.5, qHead: -0.3 }, { qZ: 0.2, qNeck: 0.5, qHead: 0.2, jaw: 0.6 }));
def('toss_up', ST(1.0, 0.5, { qNeck: 0.7, qY: -0.15 }, { qRear: 0.3, qNeck: -0.6, qHead: -0.4 }));
def('hurl', ST(0.9, 0.45, { qNeckY: 1.0, qBend: 0.3, qZ: -0.1 }, { qNeckY: -1.0, qBend: -0.3, qZ: 0.2, jaw: 0.6 }));
def('shoot', ST(0.6, 0.3, { qZ: -0.1, qNeck: -0.3, jaw: 0.2 }, { qZ: 0.15, qNeck: 0.4, qHead: -0.4, jaw: 1 }));
def('tongue', ST(0.8, 0.3, { qNeck: -0.2, jaw: 0.4 }, { qNeck: 0.3, qHead: -0.3, jaw: 0.9, tongue: 1.5 }, { stick: 0.15, face: 'determined' }));
def('bonk', (P, t, c) => { const k = env(c.u, 0.08, 0.6); Q(P, { qY: -0.3 * k, sq: -0.6 * k, qNeck: 0.4 * k, qNeckY: sin(t * 20) * 0.3 * k, ...legs4(0, 0, 0, 0.2 * k) }); c.face = 'dizzy'; c.faceW = k; });
def('flatten', Object.assign((P, t, c) => { const k = sm(0, 0.1, c.u); Q(P, { qLie: k, sq: -2.2 * k, qNeck: 0.6 * k, ...legs4(0, 0.5 * k, -0.5 * k, 0.5 * k), tongue: 0.7 * k, look: 0 }); c.face = 'dizzy'; }, { full: 1, forceFace: 1 }));
def('stunned dizzy', (P, t, c) => { Q(P, { qX: sin(t * 4) * 0.08, qZ: cos(t * 4) * 0.06, qRoll: sin(t * 4) * 0.1, qNeckY: sin(t * 5) * 0.4, qNeck: 0.2 + cos(t * 5) * 0.2, qTilt: sin(t * 4) * 0.3, tongue: 0.5 }); c.face = 'dizzy'; });
def('taunt pose_hero', H((P, t, c) => Q(P, c.name === 'taunt' ? { qRear: 0.3, qFyR: 0.4 + sin(t * 12) * 0.15, qFzR: 0.4, qNeckY: sin(t * 8) * 0.3, tongue: 0.8, jaw: 0.4, wag: 1 } : { qPitch: -0.1, qNeck: -0.3, qHead: -0.2, qPawL: 0.6, tailUp: 1, ear: 1, wing: 1 }), { face: (u, c) => c.name === 'taunt' ? 'smirk' : 'determined', stay: false }));
QCLIPS.pose_hero = H(P => Q(P, { qPitch: -0.1, qNeck: -0.3, qHead: -0.2, qPawL: 0.6, tailUp: 1, ear: 1, wing: 1, flap: 0.3 }), { face: 'determined', stay: true });
def('bound chained struggle', (P, t, c) => { const s = c.name === 'struggle' ? sin(t * 16) : sin(t * 2) * 0.3; Q(P, { qY: -0.15, qRoll: s * 0.08, qNeckY: s * 0.4, qNeck: 0.2, ...legs4(0, -0.12, 0.12, -0.05) }); c.face = c.name === 'struggle' ? 'effort' : 'determined'; });
def('break_free', ST(1.4, 0.8, { qY: -0.25, qNeck: 0.5, ...legs4(0, -0.1, 0.1) }, { qRear: 0.5, qFxL: 0.4, qFxR: 0.4, qFyL: 0.4, qFyR: 0.4, qNeck: -0.4, jaw: 1, wing: 1 }, { face: 'rage', stick: 0.2 }));
def('tug', (P, t) => Q(P, { qZ: -0.25 + sin(t * 6) * 0.04, qY: -0.15, qPitch: -0.15, qNeck: 0.4, qHead: -0.3, ...legs4(0, 0.4, 0.2), jaw: 0.1 }));
def('push', (P, t) => Q(P, { qZ: 0.1, qY: -0.1, qPitch: 0.12, qNeck: 0.6, qHead: 0.1, ...legs4(0, -0.1, -0.4) }));
def('vomit', H((P, t) => Q(P, { qNeck: 0.8 + sin(t * 12) * 0.1, qHead: 0.2, qArch: -0.3, qY: -0.1, jaw: 0.8, tongue: 0.6 }), { face: 'disgust' }));
def('hug kiss', H((P, t, c) => Q(P, c.name === 'hug' ? { qZ: 0.25, qNeck: 0.2, qNeckY: 0.6, qTilt: -0.3, qPawR: 0.8, shut: 1 } : { qZ: 0.2, qNeck: 0.4, qTilt: 0.25, shut: 1 }), { face: 'love' }));
def('carry hold_baby rock_baby', (P, t, c) => Q(P, { qNeck: 0.2, qHead: 0.1, qRoll: c.name === 'rock_baby' ? sin(t * 2) * 0.05 : 0 }));
def('hands_up', (P, t, c) => { Q(P, { qRear: 0.7, qFyL: 0.7, qFyR: 0.7, qFxL: 0.3, qFxR: 0.3, qFzL: 0.2, qFzR: 0.2 }); c.face = 'fear'; });
def('hang climb', (P, t, c) => { const s = c.name === 'climb' ? sin(t * 6) : sin(t * 2) * 0.2; Q(P, { qAir: 1, qPitch: -1.1, qFyL: 0.3 + s * 0.2, qFyR: 0.3 - s * 0.2, qFzL: 0.6, qFzR: 0.6, qByL: 0.3 - s * 0.15, qByR: 0.3 + s * 0.15, qBzL: 0.3, qBzR: 0.3 }); });
def('slide', (P, t) => Q(P, { qY: -0.4, qPitch: -0.15, ...legs4(0, 0.5, 0.3) }));
def('balance', (P, t) => Q(P, { qRoll: sin(t * 3) * 0.15, qX: sin(t * 3) * 0.05, wag: 1, tailUp: 0.6 }));
def('flex', (P, t, c) => { Q(P, { qRear: 0.5, qFyL: 0.5, qFyR: 0.5, qFxL: 0.5, qFxR: 0.5, qFzL: 0.2, qFzR: 0.2, wing: 1 }); c.face = 'smirk'; });
def('gasp', H(P => Q(P, { qNeck: -0.3, qHead: -0.2, qZ: -0.1, ear: 1 }), { face: 'surprise', in: 0.12 }));
def('disgusted', H(P => Q(P, { qNeck: -0.3, qNeckY: 0.6, qZ: -0.1, tongue: 0.4 }), { face: 'disgust' }));
def('yawn', H(P => Q(P, { qNeck: -0.2, qHead: -0.4, jaw: 1.2, shut: 1 }), { ease: 'io', in: 0.3 }));
def('sneeze', ST(1.2, 0.6, { qNeck: -0.4, qHead: -0.4, jaw: 0.4, shut: 0.7 }, { qNeck: 0.6, qHead: 0.3, jaw: 0.5, shut: 1 }, { face: 'effort' }));
def('cough', (P, t, c) => { const k = env(c.u), s = Math.max(0, sin(c.u * TAU * 3)); A(P, { qNeck: 0.3 * k, qHead: 0.3 * s * k, jaw: 0.5 * s * k }); c.face = 'pain'; c.faceW = k * 0.6; });
def('burp', H(P => Q(P, { qNeck: -0.1, qHead: -0.2, jaw: 0.6, qArch: 0.1 }), { face: 'bored', faceW: 0.6 }));
def('sigh', H(P => Q(P, { qNeck: 0.35, qHead: 0.2, qY: -0.05, ear: -0.7 }), { face: 'sad', faceW: 0.6, ease: 'io' }));
def('scratch', H((P, t) => Q(P, { qSit: 0.8, qByR: 0.7 + sin(t * 40) * 0.08, qBzR: 0.7, qBxR: 0.25, qNeckY: -0.7, qNeck: 0.4, qTilt: 0.4 }), { face: 'smile' }));
def('cast_spell', H((P, t) => Q(P, { qRear: 0.35, qFyL: 0.6, qFyR: 0.6, qFzL: 0.5, qFzR: 0.5, glow: 1, qHead: -0.2, wing: 1, flap: 0.5 }), { face: 'determined' }));
def('hair_flip', (P, t, c) => { const k = env(c.u); A(P, { qNeckY: sin(c.u * TAU) * 0.6 * k, qHead: -0.3 * k, qTilt: 0.3 * k }); });
for (const [n, f, r, fc] of [['talk', 'calm', 1.5], ['talk_calm', 'calm', 1], ['talk_excited', 'open', 2.5, 'grin'], ['talk_angry', 'angry', 2.4, 'angry'], ['talk_sly', 'sly', 0.9, 'smirk'], ['sit_talk', 'calm', 1.5]])
  def(n, (P, t, c) => { (n === 'sit_talk' ? sit : idle)(P, t, c); if (c.a?.speaking) return; const b = Math.exp(-((t * r) % 1) * 4); c.R.talk?.(P, f, 1.2, b, t, i => 0.5 + 0.5 * wob(t * 0.9, i)); P[C.jaw] = Math.max(0, sin(t * 13) * sin(t * 4.8)) * 0.5; if (fc) { c.face = fc; c.faceW = 0.7; } });
// Dragons carry their necks high and breathe from above.
def('dragon:breathe_fire', H((P, t) => Q(P, { qZ: 0.1, qNeck: 0.35, qHead: -0.4, qNeckY: sin(t * 2.5) * 0.25, jaw: 1.2, wing: 0.8, flap: 0.3, ...legs4(0, 0.2, -0.1, 0.1) }), { in: 0.1, anticT: 0.22, out: 0.2, face: 'rage', antic: P => Q(P, { qZ: -0.15, qRear: 0.25, qNeck: -0.4, qHead: -0.3, jaw: 0.3, wing: 0.6 }), flags: { forceFace: 1 } }));
def('dragon:roar dragon:special', H((P, t) => Q(P, { qRear: 0.2, qNeck: 0.15, qHead: -0.35 + sin(t * 40) * 0.02, jaw: 1.2, wing: 1, flap: 0.3, qFyL: 0.3, qFyR: 0.3, qFxL: 0.3, qFxR: 0.3, qFzL: 0.3, qFzR: 0.3 }), { in: 0.1, anticT: 0.2, out: 0.2, face: 'rage', antic: P => Q(P, { qY: -0.15, qNeck: 0.4, qHead: 0.2 }), flags: { forceFace: 1 } }));
def('dragon:bite dragon:jab dragon:jab2 dragon:headbutt', ST(0.5, 0.2, { qZ: -0.15, qNeck: -0.3, jaw: 1 }, { qZ: 0.25, qNeck: 0.8, qHead: -0.7, jaw: 0.05 }));
def('dragon:tail_swipe dragon:sweep dragon:spin_attack dragon:kick dragon:kick_high dragon:buck dragon:kick_spin', (P, t, c) => { const e = env(c.u, 0.15, 0.3); Q(P, { qY: -0.1 * e, qBend: -0.4 * e, qNeckY: -0.8 * e, tailUp: 1.5 * e, wag: e }); P[C.spin] = 2.2 * sin(clamp(c.u) * PI); c.face = 'angry'; c.faceW = e; });
def('dragon:down dragon:swoon', (P, t, c) => { Q(P, { qLie: 1, qNeck: 1.0, qHead: -0.6, qNeckY: 0.5, qTilt: 0.3, look: 0 }); c.face = 'sleep'; });
for (const n of ['knockdown', 'ko', 'faint', 'ko_spin', 'launched', 'thrown', 'crash_land']) def('dragon:' + n, Object.assign((P, t, c) => { const k = E.i2(clamp((c.u - 0.2) / 0.5)); Q(P, { qLie: k, qNeck: k - 0.3 * bump(c.u, 0, 0.3), qHead: -0.6 * k, qNeckY: 0.5 * k, qTilt: 0.3 * k, look: 0 }); c.face = c.u < 0.6 ? 'pain' : 'sleep'; }, { full: 1, forceFace: 1 }));
def('dragon:get_up', Object.assign((P, t, c) => { const k = 1 - E.io(c.u); Q(P, { qLie: k, qNeck: k, qHead: -0.6 * k }); }, { full: 1 }));
def('dragon:lie dragon:lie_front', (P, t, c) => Q(P, { qLie: 1, qNeck: 0.7, qHead: -0.5, qNeckY: 0.6 }));
// Birds and frogs
def('bird:sit bird:sit_talk bird:sit_floor bird:ride bird:carried bird:kneel bird:lie bird:lie_front', (P, t, c) => Q(P, { qY: -0.5 + (c.seat && c.name.startsWith('lie') ? c.seat / (c.R.scaleW || 1) / c.R.L : 0), qTuck: 1, qAir: 1 }));
def('bird:cheer bird:dance bird:dance2 bird:dance_silly bird:clap bird:sing', (P, t, c) => { const b = abs(sin(t * 8)); Q(P, { qY: b * 0.4, wing: 0.8, flap: 1, qRoll: sin(t * 4) * 0.2, qHead: -0.3, jaw: b * 0.7 }); });
def('bird:wave bird:point bird:present bird:shrug bird:claw bird:high_five', H((P, t) => Q(P, { wing: 0.7 + sin(t * 12) * 0.2, flap: 0.5, qTilt: 0.3 })));
def('frog:cheer frog:dance frog:dance2 frog:dance_silly', (P, t, c) => { const b = abs(sin(t * 6)); Q(P, { qY: b * 0.8, qFyL: 0.6, qFyR: 0.6, qFxL: 0.4, qFxR: 0.4, qFzL: 0.3, qFzR: 0.3, jaw: 0.5, sq: (b - 0.3) * 0.5 }); c.face = 'grin'; });
def('frog:sit frog:sit_talk frog:sit_floor frog:kneel frog:ride frog:carried frog:meditate', (P, t, c) => { idle(P, t, c); if (c.name === 'meditate') P[C.shut] = 1; });
