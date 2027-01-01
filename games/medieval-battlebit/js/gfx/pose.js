// Procedural posing for soldiers and engines.
import { M, mTRS, mChild, mMul, mSpan, tp } from './mesh.js';
import { CLASSES, WEAPONS, VEHICLES } from '../../core/data.js';
import { clamp, lerp } from '../../core/util.js';

export const TEAM_LIN = [[0.05, 0.2, 0.85], [0.8, 0.07, 0.04]];
const root = M(), body = M(), a = M(), b = M(), w = M(), wl = M(), S = M();
const ease = t => 1 - (1 - t) * (1 - t);
const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const L3 = (o, p, q, t) => { const x = lerp(p[0], q[0], t), y = lerp(p[1], q[1], t), z = lerp(p[2], q[2], t); o[0] = x; o[1] = y; o[2] = z; return o; };
const set = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };

// Limb from a shoulder toward a hand, in body space. Limb meshes hang 0.6 along -y.
function limb(o, parent, sx, sy, sz, h) {
  const dx = h[0] - sx, dy = h[1] - sy, dz = h[2] - sz, d = Math.hypot(dx, dy, dz) || 1e-3, k = clamp(d / 0.6, 0.7, 1.3);
  mSpan(S, sx, sy, sz, sx - dx / d, sy - dy / d, sz - dz / d, 1, 1, 0.2, 0.3, -1);
  S[1] *= k; S[5] *= k; S[9] *= k;
  return mMul(o, parent, S);
}

const R = [0, 0, 0], L = [0, 0, 0], H = [0, 0, 0], E = [0, 0, 0], tmp = [0, 0, 0];
// Hand position and weapon euler (ry, rx, rz). Blades run along +y; negative rx tips forward.
const KEYS = {
  one: { idle: [[0.38, 0.15, -0.3], [0, -0.75, -0.15]], wind: [[0.45, 0.9, 0.15], [0, 0.9, -0.5]], hit: [[-0.1, 0.2, -0.55], [0.5, -1.9, 0.9]],
    wind2: [[-0.15, 0.75, -0.3], [0, 0.3, 1.0]], hit2: [[0.55, 0.25, -0.45], [-0.6, -1.7, -1.0]] },
  hammer: { idle: [[0.22, 0.12, -0.35], [0, -0.5, 0.45]], wind: [[0.12, 0.95, 0.05], [0, 1.0, 0]], hit: [[0.05, 0.2, -0.6], [0, -1.9, 0]], grip: 0.32 },
  halberd: { idle: [[0.3, 0.1, -0.1], [0.3, -1.05, 0]], wind: [[0.38, 0.5, 0.35], [0.15, -1.5, 0]], hit: [[0.15, 0.42, -0.55], [0.12, -1.6, 0]], grip: 0.42 },
};

// p: { x,y,z,yaw, cls, team, phase, move, sprint, act, actT, alt, alt2, guard, crouch, flash, lie, fallDir, limp, air, seat, pitch, lod, time, flinch, look }
export function drawSoldier(Bt, p) {
  const cls = p.cls, C = CLASSES[cls], col = TEAM_LIN[p.team], f = p.flash || 0;
  const put = (k, m) => Bt[k].put(m, col[0], col[1], col[2], f);
  const mv = p.move || 0, ph = p.phase || 0, sw = Math.sin(ph) * mv, time = p.time || 0;
  const lie = p.lie || 0, down = lie > 0.5 || p.limp;
  mTRS(root, p.x, p.y + lie * 0.2, p.z, p.yaw, lie * 1.52 * (p.fallDir || 1), 0);
  const W = WEAPONS[p.wid ?? C.w[p.alt ? 1 : 0]];
  const t = p.actT || 0, act = down ? 0 : p.act || 0, crouch = p.crouch || 0, pitch = clamp(p.pitch || 0, -0.8, 0.8);
  let hip = 0.82 - crouch * 0.28 + (Math.abs(Math.cos(ph)) - 0.6) * 0.08 * mv;
  let lean = -(p.sprint ? 0.28 : 0.1) * mv - crouch * 0.3 + Math.sin(time * 2.1 + p.x) * 0.015 + (p.flinch || 0) * 0.35, twist = 0, tilt = 0;
  let wkey = 'w_' + W.id, showW = !down && !p.noWeapon, shield = cls === 0 && W.id === 'sword' && showW;
  set(R, 0.4, 0.02 + Math.abs(sw) * 0.08, -sw * 0.35); set(L, -0.4, 0.02 + Math.abs(sw) * 0.08, sw * 0.35);

  if (down) {
    lean = 0; hip = 0.82;
    const wave = Math.sin(time * 5) * 0.15;
    if (p.limp) { set(R, 0.8, 0.95, 0.05); set(L, -0.85, 0.4, 0.05); } else { set(R, 0.45, 0.75, -0.5 + wave); set(L, -0.8, 0.3, 0.05); }
  } else if (p.seat) {
    const k = act === 2 ? Math.sin(clamp(t / 0.4, 0, 1) * Math.PI) : 0, couch = p.sprint || k > 0;
    hip = 0.82; lean = couch ? -0.3 : -0.08; wkey = 'w_lance'; shield = showW = true;
    set(R, 0.42, 0.2 + k * 0.15, -0.25 - k * 0.4);
    mTRS(wl, R[0], R[1], R[2] - k * 0.5, 0.1, couch ? 0.3 : 1.0, 0);
    set(L, -0.3, 0.25, -0.4);
  } else if (W.kind === 'melee') {
    const K = KEYS[W.id] || KEYS.one, two = p.alt2 && K.wind2, sg = two ? -1 : 1;
    const wind = two ? K.wind2 : K.wind, hit = two ? K.hit2 : K.hit;
    let A = K.idle, Bk = K.idle, k = 0;
    if (act === 1) { Bk = wind; k = ease(clamp(t / 0.22, 0, 1)); twist = -0.55 * sg * k; lean += 0.18 * k; }
    else if (act === 2) {
      if (t < 0.2) { A = wind; Bk = hit; k = ease(clamp(t / 0.1, 0, 1)); twist = lerp(-0.55, 0.55, k) * sg; lean -= 0.3 * k; }
      else { A = hit; k = sm((t - 0.2) / 0.25); twist = 0.55 * sg * (1 - k); lean -= 0.3 * (1 - k); }
    }
    L3(H, A[0], Bk[0], k); L3(E, A[1], Bk[1], k); H[1] += Math.abs(sw) * 0.05;
    if (p.sprint && act === 0 && W.id === 'sword') { H[1] = 0.45; E[1] = -0.3; }
    if ((p.guard || act === 5) && !shield) { set(H, 0.28, 0.42, -0.42); set(E, 0, -0.3, 1.35); }
    set(R, H[0], H[1], H[2]);
    mTRS(wl, H[0], H[1], H[2], E[0], E[1], E[2], 1.15);
    if (K.grip) tp(wl, 0, K.grip, 0, L);
    if (shield) {
      if (p.guard || act === 5 || act === 9) { set(L, -0.12, 0.42, -0.45); twist = -0.35; if (act === 9) lean = -0.5; }
      else set(L, -0.36, 0.25, -0.36);
    }
  } else if (W.id === 'longbow') {
    if (act === 4 || (act === 3 && t < 0.35) || p.draw > 0) {
      twist = -1.2;
      const pull = act === 3 ? 1.35 : act === 4 ? ease(clamp(t / 0.6, 0, 1)) : p.draw;
      const dx = -Math.sin(1.2), dz = -Math.cos(1.2), up = 0.58 + pitch * 0.5; // forward, seen from the turned body
      set(L, -0.3 + dx * 0.55, up, dz * 0.55);
      const back = 0.15 + pull * 0.5;
      set(R, L[0] - dx * back, up, L[2] - dz * back);
      mTRS(wl, L[0], L[1], L[2], 1.2, pitch, 0, 1.1);
    } else { set(L, -0.42, 0.1, -0.2 + sw * 0.15); mTRS(wl, L[0], L[1], L[2], 0, -1.1, 0.2, 1.05); }
  } else if (W.id === 'axes') {
    set(R, 0.4, 0.3, -0.3); mTRS(wl, R[0], R[1], R[2], 0, -0.4, 0, 1.2);
  } else {
    const kick = act === 3 ? Math.max(0, 1 - t / 0.18) : 0;
    let ap = pitch + kick * (W.kind === 'lob' ? 0.5 : 0.15), off = 0.3;
    if (p.sprint && mv > 0.5) { ap = -0.45; off = 0.9; }
    if (act === 10) ap = -0.7 + Math.sin(t * 12) * 0.08;
    twist = -0.3;
    mTRS(wl, 0.16, 0.36 + Math.max(0, pitch) * 0.2 - (W.kind === 'lob' ? 0.14 : 0), -0.25 + kick * 0.1, off, ap, 0, 1.25);
    tp(wl, 0, -0.06, 0.05, R); tp(wl, 0, -0.05, act === 10 ? -0.2 - Math.sin(t * 10) * 0.1 : -0.34, L);
  }

  if (!down && !p.seat) {
    if (act === 6 || (act === 3 && W.id === 'axes')) {
      const k = ease(clamp(t / 0.16, 0, 1));
      L3(R, [0.4, 0.95, 0.3], [0.15, 0.5, -0.6], k); twist = lerp(-0.6, 0.5, k) * (1 - sm((t - 0.2) / 0.2)); lean -= 0.25 * k;
      showW = showW && W.id === 'axes' && t > 0.3;
      if (t > 0.16) L3(R, R, [0.4, 0.3, -0.3], sm((t - 0.16) / 0.25));
      mTRS(wl, R[0], R[1], R[2], 0, -0.4, 0, 1.2);
    } else if (act === 7) { hip = 0.48; lean = -0.75; twist = 0; showW = shield = false; const o = Math.sin(t * 14) * 0.08; set(R, 0.15, 0.25 + o, -0.5); set(L, -0.15, 0.25 - o, -0.5); }
    else if (act === 8) { lean = 0.4; tilt = Math.sin(t * 18) * 0.1; twist = 0.3; set(R, 0.8, 0.6, 0.1); set(L, -0.8, 0.5, 0.1); mTRS(wl, R[0], R[1], R[2], 0, 0.5, -0.8, 1.1); }
    else if (act === 11) { twist = 0; lean = -0.2; showW = false; set(R, 0.08, 0.35, -0.35); set(L, -0.08 + Math.sin(t * 16) * 0.08, 0.38, -0.38); }
    else if (act === 12) {
      const k = Math.sin(clamp(t / 0.6, 0, 1) * Math.PI); twist = 0;
      if (cls === 4) { set(R, 0.1, 0.78, -0.35); lean = 0.2; }
      else { lean = -0.7 * k; hip -= 0.2 * k; showW = false; set(R, 0.2, 0.1, -0.5); set(L, -0.2, 0.1, -0.5); }
    } else if (act === 13) {
      const j = Math.sin(time * 9 + p.x); twist = 0; lean = 0.05; hip += Math.abs(j) * 0.18;
      set(R, 0.45, 1.15 + j * 0.08, -0.1); set(L, -0.5, 1.1 - j * 0.08, -0.1);
      mTRS(wl, R[0], R[1], R[2], 0, W.kind === 'melee' ? 0 : 1.4, -0.2, 1.15);
    }
  }

  const legK = 'leg' + cls;
  if (p.seat) for (const s of [-1, 1]) put(legK, mChild(a, root, s * 0.2, hip, 0, 0, 0.75, s * 0.6));
  else if (act === 7) { put(legK, mChild(a, root, 0.14, hip, 0, 0, 1.2, 0.1, 1, 0.75, 1)); put(legK, mChild(a, root, -0.14, hip, 0, 0, -1.0, 0, 1, 0.8, 1)); }
  else {
    const amp = p.sprint ? 0.95 : 0.7;
    let l1 = sw * amp + crouch * 0.8, l2 = -sw * amp - crouch * 0.6, splay = 0.03;
    if (p.air) { l1 = 0.8; l2 = -0.4; }
    if (down) { l1 = p.limp ? 0.05 : 0.5; l2 = 0; splay = 0.18; }
    const sq = 1 - crouch * 0.15;
    put(legK, mChild(a, root, 0.13, hip, 0, 0, l1, splay, 1, sq, 1));
    put(legK, mChild(a, root, -0.13, hip, 0, 0, l2, -splay, 1, sq, 1));
  }
  mChild(body, root, 0, hip, 0, twist, lean, tilt);
  put('torso' + cls, body);
  put('head' + cls, mChild(a, body, 0, 0.64, 0, clamp(-twist * 0.85 + (p.look || 0), -1.25, 1.25), -lean * 0.6 + pitch * 0.5 + (down && !p.limp ? -0.5 : 0), 0));
  if ((cls === 0 || p.hero) && !p.lod && !down) put('cape', mChild(a, body, 0, 0.6, cls >= 2 ? 0.42 : 0.2, 0, -(0.1 + mv * (p.sprint ? 0.75 : 0.45) + Math.sin(time * 7 + p.x * 3) * 0.06 + (p.seat ? 0.9 : 0)), 0, 1, p.seat ? 0.8 : 1, 1));
  const sx = cls === 3 ? 0.37 : 0.33;
  put('arm' + cls, limb(b, body, sx, 0.56, 0, R));
  put('arm' + cls, limb(b, body, -sx, 0.56, 0, L));
  if (p.lod > 1) return;
  if (shield) put(p.team ? 'w_shield2' : 'w_shield', mChild(w, body, L[0] - 0.04, L[1] + 0.02, L[2] - 0.1, -twist + (L[0] < -0.25 ? 0.5 : 0.1), -lean, 0, 1.1));
  if (showW) put(wkey, mMul(w, body, wl));
}

const LEGS = [[0.24, -0.7, 0], [-0.24, -0.7, 0.7], [0.24, 0.72, 2.6], [-0.24, 0.72, 3.3]];
// v: {type, team, x,y,z,yaw,tyaw,pitch,tpitch,roll,speed,spin,fireT,time,flash,rider,air}
export function drawVehicle(Bt, v) {
  const V = VEHICLES[v.type], col = v.burnt ? [0.03, 0.03, 0.03] : TEAM_LIN[v.team], f = v.burnt ? -0.8 : v.flash || 0;
  const put = (k, m) => Bt[k].put(m, col[0], col[1], col[2], f);
  const sp = Math.abs(v.speed || 0), spin = v.spin || 0, ft = v.fireT ?? 9;
  if (V.id === 'horse') {
    const g = clamp(sp / 10, 0, 1), ph = spin * 1.1, bob = Math.abs(Math.sin(ph)) * 0.18 * g, rock = Math.sin(ph) * 0.07 * g;
    mTRS(root, v.x, v.y + bob, v.z, v.yaw, (v.pitch || 0) + rock, v.roll || 0);
    put('horse', root);
    for (const [x, z, o] of LEGS) put('horseLeg', mChild(a, root, x, 1.1, z, 0, Math.sin(ph + o) * 0.75 * g, 0));
    if (v.rider) {
      tp(root, 0, 1.12, 0.1, tmp);
      drawSoldier(Bt, { ...v.rider, x: tmp[0], y: tmp[1], z: tmp[2], yaw: v.yaw, seat: true, sprint: sp > 9, act: ft < 0.4 ? 2 : 0, actT: ft, move: g * 0.6, lie: 0 });
    }
    return;
  }
  mTRS(root, v.x, v.y, v.z, v.yaw, v.pitch || 0, v.roll || 0);
  if (V.id === 'ram') {
    const rec = Math.max(0, 1 - ft / 0.4);
    put('ram', mChild(body, root, 0, Math.sin(spin * 3) * 0.03 * Math.min(1, sp), 0));
    for (const s of [-1, 1]) for (const z of [-1.8, 0, 1.8]) put('wheel', mChild(a, root, s * 1.75, 0.8, z, 0, -spin / 0.8, 0));
    put('ballista', mChild(a, root, 0, 3.5, 0, (v.tyaw ?? v.yaw) - v.yaw, (v.tpitch || 0) * 0.5 + rec * 0.12, 0));
  } else if (V.id === 'mangonel') {
    put('mangonel', root);
    for (const s of [-1, 1]) for (const z of [-1.7, 1.7]) put('wheel2', mChild(a, root, s * 1.6, 0.75, z, 0, -spin / 0.75, 0));
    // the arm rests laid back, snaps upright on release, then is winched down
    const rest = 1.45, up = 0.25;
    const ang = ft < 0.18 ? lerp(rest, up, ease(ft / 0.18)) : ft < 0.8 ? up + Math.sin(ft * 40) * 0.05 * (0.8 - ft) : lerp(up, rest, sm((ft - 0.8) / 2.5));
    put('marm', mChild(a, root, 0, 1.3, 0.4, 0, ang, 0));
    if (ft > 3.3 && !v.burnt) put('p_boulder', mChild(b, a, 0, 4.1, 0, 0, 0, 0, 0.6));
  } else {
    mChild(body, root, 0, 1.0, 0);
    put('sky', body);
    const air = v.air ?? 1, fl = Math.sin((v.time || 0) * (air ? 7 : 1.5)) * (air ? 0.42 : 0.05) + 0.12;
    put('wingR', mChild(a, body, 0.4, 0.3, -0.2, 0, 0, fl));
    put('wingL', mChild(a, body, -0.4, 0.3, -0.2, 0, 0, -fl));
  }
}
