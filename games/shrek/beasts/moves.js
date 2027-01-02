// Performances for four-legged creatures, written as pose channels, and the table mapping every clip onto one.
// f(p, u, t, c): p pose, u 0..1 through the clip, t seconds, c { hit, loop, k (style), side }.
const S = Math.sin, C = Math.cos, PI = Math.PI, TAU = PI * 2;
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// envelope: in, hold, out
const env = (u, i = 0.2, o = 0.25) => sm(0, i, u) * (1 - sm(1 - o, 1, u));
const bump = (u, a = 0, b = 1) => S(PI * cl((u - a) / (b - a)));
// anticipation then strike around the hit time
const strike = (u, h) => (u < h ? -0.5 * sm(0, h * 0.6, u) * (1 - sm(h * 0.6, h, u)) + sm(h * 0.6, h, u) : 1 - sm(h + (1 - h) * 0.25, 1, u));
const legs = (p, which, x = 0, y = 0, z = 0, c = 0) => { for (const l of which) { p[l + 'x'] += x; p[l + 'y'] += y; p[l + 'z'] += z; p[l + 'c'] += c; } };
const F = ['fL', 'fR'], B = ['bL', 'bR'], ALL = [...F, ...B];
const leg = (p, l, x, y, z, c = 0) => { p[l + 'x'] += x; p[l + 'y'] += y; p[l + 'z'] += z; p[l + 'c'] += c; };

// ---- held postures
const sit = (p, w = 1) => { p.y -= 0.42 * w; p.z -= 0.12 * w; p.pitch += 0.62 * w; p.np -= 0.25 * w; p.hp -= 0.05 * w; legs(p, B, 0.14 * w, 0, 0.5 * w, 0.2 * w); legs(p, F, 0.02 * w, 0, -0.12 * w); p.tp += 1.6 * w; p.ty += 0.8 * w; };
const lie = (p, w = 1) => { p.y -= 0.62 * w; p.pitch -= 0.03 * w; legs(p, F, 0.02 * w, 0.02, 0.12 * w, 1.3 * w); legs(p, B, 0.25 * w, 0.03 * w, 0.35 * w, 0.5 * w); p.ty += 1.0 * w; p.tp += 1.1 * w; p.np -= 0.1 * w; };
const side = (p, w = 1, s = 1) => { p.roll += 1.45 * s * w; p.y -= 0.68 * w; p.fFree = Math.max(p.fFree, w); p.bFree = Math.max(p.bFree, w); legs(p, F, 0, 0.12 * w, 0.15 * w, 0.3 * w); legs(p, B, 0, 0.1 * w, -0.1 * w, 0.2 * w); p.np -= 0.4 * w; p.ny -= 0.35 * s * w; p.look *= 1 - w; p.ears -= 0.6 * w; };
const rear = (p, w = 1) => { p.pitch += 0.95 * w; p.y += 0.28 * w; p.z -= 0.25 * w; p.fFree = Math.max(p.fFree, w); legs(p, F, 0.05 * w, 0.3 * w, 0.2 * w, 0.9 * w); legs(p, B, 0.05 * w, 0, 0.12 * w); p.np -= 0.45 * w; p.tp += 0.6 * w; };
const crouch = (p, w = 1) => { p.y -= 0.22 * w; p.np -= 0.45 * w; p.hp += 0.3 * w; legs(p, ALL, 0.06 * w); p.tp -= 0.3 * w; };
const air = (p, w = 1) => { p.fFree = Math.max(p.fFree, w); p.bFree = Math.max(p.bFree, w); p.plant *= 1 - w; };
const paw = (p, l, w, x = 0, y = 0.5, z = 0.45, c = 0.5) => leg(p, l, x * w, y * w, z * w, c * w);

export const H = { S, C, PI, TAU, cl, sm, env, bump, strike, legs, leg, F, B, ALL, sit, lie, side, rear, crouch, air, paw };

export const MOVES = {
  // ------------------------------------------------------------ locomotion styles (layered on the gait)
  idle: { loop: 1, f() {} },
  walk: { loop: 1, gait: 'walk', f() {} },
  run: { loop: 1, gait: 'gallop', f(p) { p.ears -= 0.4; p.np -= 0.15; } },
  gallop: { loop: 1, gait: 'gallop', f(p) { p.ears -= 0.5; p.np -= 0.2; p.tp += 0.5; } },
  trot: { loop: 1, gait: 'trot', f() {} },
  prance: { loop: 1, gait: 'prance', f(p, u, t) { p.np += 0.25; p.hp -= 0.2; p.tp += 0.7; p.ears += 0.6; p.tw += 0.3; } },
  sneak: { loop: 1, gait: 'sneak', f(p) { crouch(p, 0.8); p.ears -= 0.5; p.reach += 0.3; } },
  strut: { loop: 1, gait: 'prance', f(p, u, t) { p.np += 0.3; p.hp += 0.15; p.roll += 0.05 * S(t * 6); p.tw += 0.3; } },
  stomp: { loop: 1, gait: 'stomp', f(p) { p.np -= 0.25; p.ears -= 0.5; } },
  sadwalk: { loop: 1, gait: 'walk', f(p) { p.np -= 0.6; p.hp -= 0.2; p.ears -= 1; p.tp -= 0.3; } },
  carry: { loop: 1, f(p) { p.np += 0.15; p.hp += 0.1; } },

  // ------------------------------------------------------------ in the air or held
  fall: { loop: 1, face: 'fear', f(p, u, t) { air(p); p.pitch -= 0.2; ALL.forEach((l, i) => leg(p, l, 0.15, 0.15 + 0.1 * S(t * 14 + i * 1.7), 0.25 * S(t * 14 + i * 2), 0.3)); p.np += 0.3; p.ears += 1; p.jaw = 0.6; } },
  hover: { loop: 1, face: 'grin', f(p, u, t) { air(p); p.y += 0.25 + 0.08 * S(t * 3); p.pitch += 0.25 + 0.05 * S(t * 3 + 1); p.roll += 0.08 * S(t * 1.7);
    ALL.forEach((l, i) => leg(p, l, 0.12, 0.18 + 0.08 * S(t * 9 + i * 1.6), 0.18 * S(t * 9 + i * 1.6 + (i > 1 ? 2 : 0)), 0.5)); p.tw += 0.6; p.tp += 0.5; p.ears += 0.5 + 0.4 * S(t * 9); } },
  fly: { loop: 1, f(p, u, t) { air(p); legs(p, F, 0, 0.35, 0.35, 0.8); legs(p, B, 0, 0.2, -0.45, 0.6); p.np -= 0.3; p.hp += 0.3; p.y += 0.05 * S(t * 4); p.tp += 0.8; } },
  swim: { loop: 1, f(p, u, t) { air(p); p.y -= 0.3; p.pitch += 0.15; p.np += 0.4; p.hp += 0.2; ALL.forEach((l, i) => leg(p, l, 0, 0.3 + 0.1 * C(t * 7 + i * 1.6), 0.25 * S(t * 7 + i * 1.6), 0.4)); } },
  carried: { loop: 1, face: 'worried', f(p, u, t) { air(p); p.y -= 0.55; p.arch -= 0.25; ALL.forEach((l, i) => leg(p, l, 0.1, 0.1, 0.12 * S(t * 5 + i * 2), 0.3)); p.np += 0.1; p.ears -= 0.3; } },
  dangle: { loop: 1, face: 'fear', f(p, u, t) { air(p); p.pitch += 1.0; p.y += 0.5; p.roll += 0.1 * S(t * 5); ALL.forEach((l, i) => leg(p, l, 0.15, 0.15, 0.25 * S(t * 11 + i * 1.7), 0.3)); p.np -= 0.5; p.tw += 0.5; } },
  hang: { loop: 1, face: 'effort', f(p, u, t) { air(p); p.pitch += 1.2; p.y += 0.6; legs(p, F, 0, -0.1, 0.5, -0.3); legs(p, B, 0.1, 0.1, 0.2 * S(t * 6), 0.2); p.np -= 0.6; } },
  climb: { loop: 1, f(p, u, t) { air(p); p.pitch += 1.1; p.y += 0.5; ALL.forEach((l, i) => leg(p, l, 0.1, 0.25 + 0.15 * S(t * 6 + (i % 3 ? 0 : PI)), 0.25 * C(t * 6 + (i % 3 ? 0 : PI)), 0.3)); p.np -= 0.6; } },
  ride: { loop: 1, f(p, u, t) { lie(p, 0.85); p.plant = 0; legs(p, F, 0.25, 0, 0.3, -0.9); legs(p, B, 0.25, -0.1, 0, 0); p.np += 0.15 + 0.05 * S(t * 3); p.ears -= 0.2; } },
  slide: { loop: 1, face: 'shock', f(p, u, t) { p.y -= 0.35; p.pitch += 0.3; legs(p, F, 0.1, 0, 0.45); legs(p, B, 0.15, 0, 0.5, -0.3); p.gait = 0; p.ears -= 0.8; p.roll += 0.06 * S(t * 9); } },
  balance: { loop: 1, face: 'worried', f(p, u, t) { p.roll += 0.12 * S(t * 3.2); p.x += 0.05 * S(t * 3.2); p.y -= 0.1; legs(p, ALL, -0.08); p.tw += 0.6; p.tp += 0.6; p.nr -= 0.2 * S(t * 3.2); } },
  jump: { f(p, u) { const w = env(u, 0.15, 0.3); air(p, w); p.pitch += 0.35 * (1 - u * 1.6) * w; legs(p, F, 0, 0.4 * w, 0.3 * w, 1 * w); legs(p, B, 0, 0.15 * w, -0.4 * w, 0.5 * w); p.ears -= 0.3 * w; } },
  leap: { f(p, u) { const w = env(u, 0.15, 0.25); air(p, w); p.pitch += 0.4 * (0.6 - u * 1.2) * w; p.y += 0.2 * bump(u); legs(p, F, 0, 0.3 * w, 0.55 * w, 0.3 * w); legs(p, B, 0, 0.25 * w, -0.6 * w, 0.6 * w); p.np -= 0.3 * w; p.tp += 0.8 * w; } },
  hop: { f(p, u) { const w = bump(u); p.y += 0.35 * w - 0.1 * bump(u, 0, 0.2); air(p, w); legs(p, ALL, 0, 0.25 * w, 0, 0.7 * w); p.ears += w; } },
  land: { f(p, u) { const w = bump(u, 0, 1) * (1 - u * 0.5); p.y -= 0.25 * w; p.np -= 0.4 * w; p.squash += 0.5 * w; } },
  land_hard: { face: 'pain', f(p, u) { const w = env(u, 0.1, 0.6); p.y -= 0.5 * w; legs(p, ALL, 0.3 * w); p.np -= 0.6 * w; p.squash += w; p.ears -= w; } },
  skid: { face: 'shock', f(p, u) { const w = env(u, 0.15, 0.35); p.pitch += 0.28 * w; p.y -= 0.2 * w; p.z -= 0.15 * w; legs(p, F, 0.08 * w, 0, 0.5 * w, -0.2 * w); legs(p, B, 0.1 * w, 0, 0.45 * w); p.gait = 1 - w; p.ears += 0.5 * w; p.np += 0.2 * w; } },
  trip: { face: 'shock', f(p, u) { const w = env(u, 0.25, 0.35); p.pitch -= 0.4 * w; p.y -= 0.3 * w; p.z += 0.2 * w; legs(p, F, 0.1, 0.1 * w, -0.2 * w, 1.2 * w); p.np -= 0.5 * w; p.gait = 0; } },
  tumble: { face: 'shock', f(p, u) { const w = env(u, 0.1, 0.15); air(p, w); p.pitch -= TAU * sm(0.05, 0.85, u); p.y += 0.3 * bump(u); legs(p, ALL, 0, 0.35 * w, 0, 1 * w); p.look = 0; } },
  roll: { f(p, u) { const w = env(u, 0.1, 0.15); air(p, w); p.pitch -= TAU * sm(0, 0.9, u); p.y -= 0.3 * w; legs(p, ALL, 0, 0.45 * w, 0, 1.2 * w); p.np -= 0.8 * w; p.look = 0; } },

  // ------------------------------------------------------------ standing and resting
  talk: { loop: 1, f(p, u, t) { p.hp += 0.06 * S(t * 5.1) + 0.04 * S(t * 3.3); p.hy += 0.12 * S(t * 1.3); p.hr += 0.08 * S(t * 0.9); p.np += 0.05 * S(t * 2.1); p.tw += 0.15; } },
  talk_big: { loop: 1, f(p, u, t) { p.hp += 0.14 * S(t * 6); p.ny += 0.25 * S(t * 1.9); p.hr += 0.15 * S(t * 2.3); p.y += 0.04 * Math.abs(S(t * 4)); p.pitch += 0.06 * S(t * 4); paw(p, 'fR', 0.6 + 0.4 * S(t * 3), 0.1, 0.45, 0.4, 0.6); p.tw += 0.4; p.ears += 0.4; } },
  listen: { loop: 1, f(p, u, t) { p.hr += 0.12; p.hp += 0.05 * Math.max(0, S(t * 1.5)) * S(t * 9); p.ears += 0.5; } },
  proud: { loop: 1, f(p) { p.np += 0.3; p.hp += 0.12; p.pitch += 0.06; p.z -= 0.03; legs(p, F, 0.06); } },
  sit: { loop: 1, f(p, u, t) { sit(p); p.tw += 0.1; } },
  sit_table: { loop: 1, f(p) { sit(p); legs(p, F, 0.05, 0.55, 0.35, 0.2); p.fFree = 0.3; } },
  lie: { loop: 1, f(p) { lie(p); } },
  lie_front: { loop: 1, f(p) { lie(p); legs(p, F, 0, 0, 0.4, -1.2); p.np -= 0.55; p.hp += 0.35; } },
  lounge: { loop: 1, f(p, u, t) { lie(p); p.roll += 0.25; p.bend += 0.3; p.ny += 0.3; p.tw += 0.2; } },
  sleep: { loop: 1, face: 'sleep', f(p, u, t) { lie(p); p.bend += 0.3; p.ny += 0.7; p.np -= 0.85; p.hp += 0.45; p.hr += 0.15; p.look = 0; p.ears -= 0.7; p.breathe = 2.2; p.ty += 0.6; } },
  stargaze: { loop: 1, f(p, u, t) { air(p); p.roll += 2.75; p.y -= 0.62; legs(p, F, 0.2, 0.35, 0.1, 0.9); legs(p, B, 0.25, 0.25 + 0.03 * S(t * 2), -0.1, 0.4); p.np -= 1.5; p.hp -= 0.3; p.look = 0.3; p.ears -= 0.3; } },
  knocked_out: { loop: 1, face: 'sleep', f(p, u, t) { side(p); leg(p, 'bL', 0, 0, 0.05 * S(t * 7) * (S(t) > 0.7 ? 1 : 0)); p.jaw = 0.25; } },
  kneel: { loop: 1, f(p) { p.pitch -= 0.3; p.y -= 0.15; legs(p, F, 0, 0.05, -0.15, 1.4); p.np -= 0.2; } },
  cower: { loop: 1, face: 'fear', f(p, u, t) { crouch(p, 1.3); p.pitch -= 0.12; p.z -= 0.15; p.x += 0.012 * S(t * 45); p.np += 0.1; p.reach -= 0.6; p.ears -= 1; p.tp -= 0.8; legs(p, ALL, -0.05); } },
  cower_low: { loop: 1, face: 'fear', f(p, u, t) { lie(p, 0.9); p.np -= 0.6; p.hp += 0.4; p.x += 0.012 * S(t * 45); p.ears -= 1; p.tp -= 0.6; } },
  shiver: { loop: 1, face: 'worried', f(p, u, t) { crouch(p, 0.5); p.x += 0.015 * S(t * 50); p.roll += 0.02 * S(t * 43); p.jaw = 0.1 + 0.1 * S(t * 40); p.ears -= 0.6; } },
  cheer: { loop: 1, face: 'laugh', f(p, u, t) { const h = Math.abs(S(t * 5)); p.y += 0.22 * h; p.pitch += 0.25 * h; legs(p, F, 0.1, 0.3 * h, 0.15, 0.6 * h); p.np += 0.3; p.jaw = 0.5; p.tw += 0.7; p.ears += 0.8; } },
  dance: { loop: 1, face: 'grin', f(p, u, t) { const b = t * TAU / 1.2; p.roll += 0.14 * S(b); p.x += 0.12 * S(b); p.y += 0.06 * Math.abs(C(b)) - 0.05; p.yaw += 0.2 * S(b * 0.5); p.ny -= 0.35 * S(b); p.hr += 0.25 * S(b); p.hp += 0.15 * S(b * 2);
    leg(p, 'fL', 0.1, 0.25 * Math.max(0, S(b)), 0.1, 0.5); leg(p, 'fR', 0.1, 0.25 * Math.max(0, -S(b)), 0.1, 0.5); leg(p, 'bR', 0, 0.12 * Math.max(0, S(b)), 0, 0.3); leg(p, 'bL', 0, 0.12 * Math.max(0, -S(b)), 0, 0.3); p.tw += 0.8; p.tp += 0.6; p.earL = 0.6 * S(b); p.earR = -0.6 * S(b); } },
  dance2: { loop: 1, face: 'grin', f(p, u, t) { const b = t * TAU; rear(p, 0.75); p.yaw += 0.5 * S(b * 0.5); p.roll += 0.12 * S(b); leg(p, 'fL', 0.2, 0.2 * S(b * 2), 0.2 * C(b * 2)); leg(p, 'fR', 0.2, -0.2 * S(b * 2), -0.2 * C(b * 2)); p.hp += 0.2 * S(b * 2); p.bend += 0.3 * S(b); p.tw += 0.8; } },
  dance3: { loop: 1, face: 'smug', f(p, u, t) { const b = t * TAU / 1.4; p.z += 0.12 * S(b); p.pitch += 0.12 * C(b); p.arch += 0.25 * S(b); p.np += 0.35 * S(b + 1); p.reach += 0.6 * S(b * 2); p.yaw += 0.35 * S(b * 0.5); p.x += 0.1 * S(b * 0.5); paw(p, 'fL', Math.max(0, S(b)), 0.2, 0.35, 0.4); paw(p, 'fR', Math.max(0, -S(b)), 0.2, 0.35, 0.4); p.tw += 0.6; p.tp += 0.8; } },
  clap: { loop: 1, face: 'grin', f(p, u, t) { sit(p); p.fFree = 1; const c = Math.abs(S(t * 9)); legs(p, F, -0.12 + 0.2 * c, 0.35, 0.35, 0.3); } },
  cry: { loop: 1, face: 'cry', f(p, u, t) { p.np -= 0.55 + 0.08 * S(t * 11) * Math.max(0, S(t * 2)); p.y -= 0.06; p.arch -= 0.1; p.ears -= 1; p.pitch += 0.02 * S(t * 11); } },
  laugh_loop: { loop: 1, face: 'laugh', f(p, u, t) { p.np += 0.3 + 0.12 * S(t * 13); p.hp += 0.25; p.y += 0.025 * S(t * 13); p.pitch += 0.08; p.jaw = 0.4 + 0.2 * S(t * 13); p.tw += 0.4; } },
  beg: { loop: 1, face: 'worried', f(p, u, t) { sit(p); p.pitch += 0.35; p.y += 0.12; p.fFree = 1; legs(p, F, -0.08, 0.5 + 0.06 * S(t * 8), 0.3, 1.2); p.np -= 0.2; p.hp += 0.25; p.hr += 0.15 * S(t * 2); p.tw += 0.6; p.ears -= 0.4; } },
  struggle: { loop: 1, face: 'effort', f(p, u, t) { p.roll += 0.15 * S(t * 12); p.yaw += 0.2 * S(t * 9); p.bend += 0.3 * S(t * 10); p.ny += 0.5 * S(t * 8); ALL.forEach((l, i) => leg(p, l, 0.05, 0.2 * Math.max(0, S(t * 13 + i * 1.6)), 0.25 * C(t * 13 + i * 1.6), 0.4)); } },
  held_back: { loop: 1, face: 'angry', f(p, u, t) { rear(p, 0.45); leg(p, 'fL', 0, 0.1, 0.3 * S(t * 14)); leg(p, 'fR', 0, 0.1, -0.3 * S(t * 14)); p.reach += 0.6; p.jaw = 0.4; } },
  push: { loop: 1, face: 'effort', f(p, u, t) { p.pitch -= 0.15; p.y -= 0.12; p.z += 0.15 + 0.03 * S(t * 5); p.np -= 0.5; p.hp -= 0.3; legs(p, B, 0.05, 0, -0.4); legs(p, F, 0, 0, -0.15); } },
  pull: { loop: 1, face: 'effort', f(p, u, t) { p.pitch += 0.15; p.y -= 0.2; p.z -= 0.25 + 0.05 * S(t * 6); p.np -= 0.35; p.reach += 0.5; legs(p, F, 0.05, 0, 0.4); legs(p, B, 0.1, 0, 0.2); p.hy += 0.1 * S(t * 9); } },
  hold_up: { loop: 1, f(p) { p.np += 0.5; p.hp += 0.5; p.pitch += 0.1; } },
  work: { loop: 1, f(p, u, t) { p.np -= 0.7 + 0.1 * S(t * 5); p.ny += 0.2 * S(t * 2.5); paw(p, 'fR', 1, 0, 0.2 + 0.1 * C(t * 6), 0.3 + 0.12 * S(t * 6), 0.4); } },
  dig: { loop: 1, f(p, u, t) { p.pitch -= 0.2; p.y -= 0.1; p.np -= 0.6; leg(p, 'fL', 0, 0.15 + 0.15 * C(t * 12), 0.3 * S(t * 12), 0.5); leg(p, 'fR', 0, 0.15 - 0.15 * C(t * 12), -0.3 * S(t * 12), 0.5); p.tw += 0.5; } },
  hammer: { loop: 1, f(p, u, t) { const k = Math.max(0, S(t * 7)); paw(p, 'fR', k, 0, 0.5, 0.3, 0.6); p.np -= 0.3 * (1 - k); } },
  conduct: { loop: 1, f(p, u, t) { sit(p); p.fFree = 1; leg(p, 'fL', 0.2 + 0.15 * S(t * 5), 0.5 + 0.2 * C(t * 10), 0.4, 0.3); leg(p, 'fR', 0.2 + 0.15 * S(t * 5), 0.5 + 0.2 * C(t * 10), 0.4, 0.3); p.hr += 0.2 * S(t * 2.5); } },
  sing: { loop: 1, face: 'grin', f(p, u, t) { p.np += 0.35; p.hp += 0.3 + 0.08 * S(t * 3); p.hr += 0.15 * S(t * 1.5); p.roll += 0.05 * S(t * 3); p.jaw = 0.35 + 0.25 * S(t * 4); p.tw += 0.3; } },
  look_up: { loop: 1, f(p) { p.np += 0.45; p.hp += 0.45; } },
  lean: { loop: 1, f(p) { p.roll += 0.12; p.x += 0.1; leg(p, 'fL', -0.15, 0, 0.1); leg(p, 'bR', 0, 0.08, 0.05, 0.6); } },
  lurk: { loop: 1, face: 'sly', f(p, u, t) { crouch(p, 0.9); p.ny += 0.3 * S(t * 0.8); p.tw += 0.2; } },
  bound: { loop: 1, face: 'annoyed', f(p, u, t) { legs(p, ALL, -0.1); p.roll += 0.05 * S(t * 6); p.ears -= 0.5; } },
  think: { loop: 1, face: 'confused', f(p, u, t) { p.hr += 0.25; p.hp += 0.2; p.hy += 0.2; paw(p, 'fR', 1, -0.05, 0.6, 0.35, 1.2); } },
  swoon: { loop: 1, face: 'dreamy', f(p, u, t) { p.roll += 0.1 * S(t * 1.8); p.hr += 0.3 * S(t * 1.8); p.np += 0.2; p.y -= 0.08; p.ears -= 0.5; p.tw += 0.3; } },
  dizzy: { loop: 1, face: 'confused', f(p, u, t) { p.roll += 0.13 * S(t * 3); p.pitch += 0.06 * C(t * 3); p.ny += 0.35 * C(t * 4); p.np += 0.25 * S(t * 4); p.y -= 0.1; legs(p, ALL, 0.12); p.earL = 0.8; p.earR = -0.8; } },
  guard: { loop: 1, face: 'determined', f(p, u, t) { crouch(p, 0.5); p.y += 0.03 * S(t * 7); legs(p, F, 0.1, 0, 0.15); p.ears -= 0.5; p.tp += 0.4; } },
  offer: { loop: 1, f(p) { p.np -= 0.15; p.reach += 0.8; p.hp += 0.15; } },
  bathe: { loop: 1, face: 'dreamy', f(p, u, t) { lie(p); p.roll += 0.3 * S(t); p.np += 0.2; } },
  peek: { loop: 1, f(p, u, t) { crouch(p, 0.5); p.ny += 0.6; p.reach += 0.8; p.hr -= 0.3; p.ears += 0.7; } },
  search: { loop: 1, f(p, u, t) { p.np -= 0.8; p.ny += 0.6 * S(t * 1.6); p.hp += 0.1 * S(t * 12); p.tw += 0.3; } },
  wave_loop: { loop: 1, face: 'grin', f(p, u, t) { paw(p, 'fR', 1, 0.25 + 0.15 * S(t * 10), 0.75, 0.35, 0.2); p.roll -= 0.06; p.hr += 0.1; } },
  sad: { loop: 1, face: 'sad', f(p) { p.np -= 0.65; p.hp -= 0.25; p.ears -= 1; p.y -= 0.05; p.tp -= 0.4; } },
  angry: { loop: 1, face: 'angry', f(p, u, t) { p.np -= 0.3; p.ears -= 1; paw(p, 'fR', Math.max(0, S(t * 5)), 0, 0.2, 0.2 * C(t * 5), 0.5); p.tw += 0.5; } },
  nervous: { loop: 1, face: 'worried', f(p, u, t) { p.x += 0.05 * S(t * 3); p.ny += 0.3 * S(t * 1.3); p.ears -= 0.5; leg(p, 'fL', 0, 0.1 * Math.max(0, S(t * 6)), 0, 0.3); } },

  // ------------------------------------------------------------ gestures (upper body)
  nod: { up: 1, f(p, u) { const w = env(u); p.hp -= 0.35 * w * (0.5 + 0.5 * S(u * TAU * 2 - 1.5)); p.np -= 0.12 * w; } },
  shake_head: { up: 1, f(p, u) { const w = env(u); p.hy += 0.45 * w * S(u * TAU * 2.5); p.ny += 0.15 * w * S(u * TAU * 2.5); } },
  shrug: { up: 1, face: 'confused', f(p, u) { const w = env(u); p.hr += 0.3 * w; p.np -= 0.15 * w; p.hp += 0.25 * w; p.reach -= 0.6 * w; p.earL += 0.8 * w; p.earR -= 0.8 * w; } },
  point: { up: 1, f(p, u) { const w = env(u); p.reach += w; p.np -= 0.1 * w; paw(p, 'fR', w, 0.1, 0.55, 0.6, -0.2); } },
  wave: { up: 1, face: 'smile', f(p, u, t) { const w = env(u); paw(p, 'fR', w, 0.25 + 0.15 * S(t * 12), 0.75, 0.35, 0.2); } },
  beckon: { up: 1, f(p, u, t) { const w = env(u); p.hy += 0.4 * w * Math.max(0, S(t * 8)); p.hr += 0.2 * w; p.np += 0.15 * w; } },
  facepalm: { up: 1, face: 'annoyed', f(p, u) { const w = env(u); p.np -= 0.55 * w; p.hp -= 0.3 * w; paw(p, 'fR', w, -0.1, 0.75, 0.5, 0.8); p.ears -= 0.6 * w; } },
  gasp: { up: 1, face: 'shock', f(p, u) { const w = env(u, 0.1, 0.4); p.np += 0.3 * w; p.reach -= 0.8 * w; p.hp += 0.2 * w; p.jaw = 0.6 * w; p.ears += w; } },
  laugh: { up: 1, face: 'laugh', f(p, u, t) { const w = env(u); p.np += (0.3 + 0.12 * S(t * 14)) * w; p.hp += 0.3 * w; p.jaw = (0.45 + 0.2 * S(t * 14)) * w; p.y += 0.02 * S(t * 14) * w; } },
  sigh: { up: 1, face: 'bored', f(p, u) { p.np += 0.2 * bump(u, 0, 0.4) - 0.45 * bump(u, 0.3, 1); p.y += 0.04 * bump(u, 0, 0.4) - 0.06 * bump(u, 0.3, 1); p.ears -= bump(u, 0.3, 1); p.jaw = 0.2 * bump(u, 0.3, 0.8); } },
  scoff: { up: 1, face: 'annoyed', f(p, u) { const w = env(u); p.hy += 0.5 * w; p.hp += 0.3 * w; p.hr -= 0.15 * w; } },
  eat: { up: 1, f(p, u, t) { const w = env(u); p.np -= 0.5 * bump(u, 0, 0.5); p.jaw = w * (0.25 + 0.25 * S(t * 16)); p.hp += 0.08 * S(t * 16) * w; } },
  drink: { up: 1, f(p, u, t) { const w = env(u); p.np += 0.3 * w; p.hp += 0.6 * w + 0.04 * S(t * 12) * w; } },
  sniff: { up: 1, f(p, u, t) { const w = env(u); p.reach += 0.8 * w; p.np -= 0.25 * w; p.hp += (0.15 + 0.06 * S(t * 25)) * w; } },
  wipe_face: { up: 1, f(p, u, t) { const w = env(u); p.np -= 0.5 * w; p.ny -= 0.3 * w; p.hr += 0.3 * S(t * 10) * w; paw(p, 'fR', w, 0, 0.55, 0.4, 0.8); } },
  flex: { up: 1, face: 'smug', f(p, u) { const w = env(u); p.np += 0.35 * w; p.pitch += 0.12 * w; p.squash -= 0.5 * w; paw(p, 'fL', w, 0.2, 0.5, 0.3, 1.2); } },
  fist_pump: { up: 1, face: 'grin', f(p, u) { const w = env(u); p.np += 0.4 * w * (1 - u); p.hp -= 0.3 * bump(u, 0.3, 0.7); paw(p, 'fR', w, 0, 0.7 - 0.3 * u, 0.3, 1); } },
  shush: { up: 1, f(p, u) { const w = env(u); p.reach += 0.5 * w; paw(p, 'fR', w, -0.12, 0.8, 0.55, 0.6); p.np -= 0.3 * w; } },
  scratch: { up: 1, f(p, u, t) { const w = env(u); p.ny += 0.9 * w; p.hr += 0.4 * w; p.np -= 0.3 * w; leg(p, 'bL', 0.15 * w, (0.6 + 0.06 * S(t * 30)) * w, 0.6 * w, 0.3); } },
  present: { up: 1, face: 'smile', f(p, u) { const w = env(u); p.ny += 0.5 * w; p.np += 0.1 * w; paw(p, 'fL', w, 0.35, 0.45, 0.4, 0); } },
  dismiss: { up: 1, face: 'annoyed', f(p, u) { const w = env(u); p.hy -= 0.5 * w; p.hp += 0.2 * w; paw(p, 'fR', w, 0.3 * u, 0.4, 0.4); } },
  kiss_blow: { up: 1, face: 'pucker', f(p, u) { const w = env(u); p.reach += w; p.hr += 0.25 * w; p.hp += 0.15 * w; } },
  groom: { up: 1, face: 'smug', f(p, u, t) { const w = env(u); p.hr += 0.3 * S(u * PI * 2) * w; p.hp += 0.2 * w; p.hy += 0.3 * S(u * TAU) * w; } },
  cover_ears: { up: 1, face: 'pain', f(p, u) { const w = env(u); p.ears -= 1.2 * w; p.np -= 0.4 * w; p.reach -= w; } },
  yawn: { up: 1, face: 'sleep', f(p, u) { const w = env(u, 0.3, 0.3); p.np += 0.35 * w; p.hp += 0.4 * w; p.jaw = w; } },
  stretch: { face: 'effort', f(p, u) { const w = env(u, 0.3, 0.3); p.pitch -= 0.3 * w; p.y -= 0.15 * w; p.z -= 0.2 * w; legs(p, F, 0, 0, 0.55 * w); p.np += 0.5 * w; p.arch += 0.3 * w; p.jaw = 0.6 * w; } },
  burp: { up: 1, f(p, u) { const w = bump(u, 0.2, 0.8); p.np += 0.2 * w; p.hp += 0.3 * w; p.jaw = 0.7 * w; p.squash -= 0.6 * bump(u, 0, 0.4); } },
  look_around: { up: 1, f(p, u) { const w = env(u); p.ny += 0.9 * S(u * TAU) * w; p.ears += 0.6 * w; } },
  clutch: { up: 1, face: 'worried', f(p, u) { const w = env(u); p.np -= 0.4 * w; p.reach -= w; paw(p, 'fR', w, -0.1, 0.45, 0.1, 1.2); } },

  // ------------------------------------------------------------ actions
  use: { f(p, u, t, c) { const k = strike(u, c.hit); p.np -= 0.45 * Math.max(k, 0); p.reach += k; p.z += 0.08 * k; } },
  pick_up: { f(p, u) { const w = env(u, 0.35, 0.4); p.np -= 1.0 * w; p.pitch -= 0.15 * w; p.y -= 0.1 * w; legs(p, F, 0.12 * w); p.jaw = 0.4 * bump(u, 0.2, 0.55); } },
  give: { f(p, u) { const w = env(u, 0.3, 0.3); p.reach += w; p.np -= 0.2 * w; p.z += 0.1 * w; p.jaw = 0.3 * bump(u, 0.45, 0.8); } },
  sit_down: { hold: 1, f(p, u) { sit(p, sm(0, 0.8, u)); } },
  stand_up: { f(p, u) { sit(p, 1 - sm(0.1, 0.9, u)); } },
  lie_down: { hold: 1, f(p, u) { lie(p, sm(0, 0.85, u)); p.pitch -= 0.15 * bump(u, 0, 0.6); } },
  get_up: { f(p, u) { lie(p, 1 - sm(0.1, 0.9, u)); p.pitch += 0.15 * bump(u, 0.2, 0.8); } },
  wake: { f(p, u, t) { MOVES.sleep.f(p, u, t); const w = sm(0.2, 0.8, u); for (const k of ['bend', 'ny', 'np', 'hp', 'hr', 'ears']) p[k] *= 1 - w; p.look = w; p.jaw = 0.8 * bump(u, 0.5, 1); } },
  startle: { face: 'shock', f(p, u) { const w = bump(u, 0, 0.7); p.y += 0.35 * w; air(p, w); legs(p, ALL, 0.2 * w, 0.2 * w, 0, 0.5 * w); p.np += 0.3 * env(u, 0.1); p.ears += env(u, 0.1); p.jaw = 0.6 * w; } },
  recoil: { face: 'fear', f(p, u) { const w = env(u, 0.15, 0.5); p.z -= 0.25 * w; p.pitch += 0.2 * w; p.np += 0.2 * w; p.reach -= w; legs(p, F, 0, 0.25 * w, 0, 0.8 * w); } },
  double_take: { face: 'surprise', f(p, u) { p.ny += 0.7 * bump(u, 0, 0.35) + 0.8 * env(cl((u - 0.45) / 0.55), 0.15, 0.3) * (u > 0.45 ? 1 : 0); p.reach += u > 0.45 ? -0.8 * bump(u, 0.45, 1) : 0; p.y += 0.1 * bump(u, 0.45, 0.7); } },
  bow: { f(p, u) { const w = env(u, 0.3, 0.3); p.pitch -= 0.25 * w; p.y -= 0.12 * w; leg(p, 'fL', 0, 0, 0.5 * w); leg(p, 'fR', 0, 0.05 * w, -0.2 * w, 1.4 * w); p.np -= 0.6 * w; } },
  hug: { face: 'love', f(p, u) { const w = env(u); rear(p, 0.6 * w); legs(p, F, 0.25 * w, 0, 0.3 * w, -0.4 * w); p.hr += 0.3 * w; } },
  nuzzle: { face: 'love', f(p, u, t) { const w = env(u); p.reach += w; p.np -= 0.15 * w; p.hr += 0.35 * S(t * 5) * w; p.ny += 0.15 * S(t * 5) * w; } },
  lick: { face: 'smile', f(p, u, t) { const w = env(u); p.reach += w; p.hp += 0.3 * S(u * TAU * 2) * w; p.jaw = 0.5 * w; p.lick = w; } },
  toss: { f(p, u, t, c) { const k = strike(u, c.hit); p.np += 0.7 * k - 0.3 * env(u); p.hp += 0.5 * k; p.jaw = 0.6 * bump(u, c.hit - 0.1, c.hit + 0.3); } },
  roar: { face: 'roar', f(p, u, t, c) { const k = Math.max(0, strike(u, c.hit)), a = bump(u, 0, c.hit); p.np += 0.3 * a - 0.25 * k; p.reach += k - a * 0.5; p.hp += 0.35 * k; p.z += 0.12 * k; p.jaw = k; p.hr += 0.05 * S(t * 40) * k; legs(p, F, 0.12 * k, 0, 0.15 * k); p.ears -= k; } },
  bray: { face: 'shout', f(p, u, t) { const w = env(u, 0.12, 0.25), s = S(t * 11); p.np += (0.35 + 0.1 * s) * w; p.hp += (0.45 + 0.1 * s) * w; p.reach += 0.6 * w; p.jaw = (0.6 + 0.35 * s) * w; p.pitch += 0.08 * w; p.y += 0.02 * s * w; p.ears -= 0.5 * w; } },
  celebrate: { face: 'laugh', f(p, u, t) { const w = env(u, 0.1, 0.2); rear(p, 0.7 * w * (0.7 + 0.3 * S(t * 8))); p.yaw += 0.4 * S(t * 5) * w; p.jaw = 0.6 * w; p.tw += w; } },
  tantrum: { face: 'shout', f(p, u, t) { const w = env(u, 0.1, 0.2); ALL.forEach((l, i) => leg(p, l, 0, 0.3 * w * Math.max(0, S(t * 16 + i * 1.6)), 0, 0.5 * w)); p.ny += 0.5 * S(t * 10) * w; p.roll += 0.1 * S(t * 16) * w; p.jaw = 0.6 * w; } },
  faint: { hold: 1, face: 'sleep', f(p, u) { p.hr += 0.4 * bump(u, 0, 0.4); p.np += 0.3 * bump(u, 0, 0.4); side(p, sm(0.3, 0.75, u)); } },
  spin: { f(p, u) { p.yaw += TAU * sm(0, 1, u); const w = bump(u); p.y += 0.2 * w; air(p, w); legs(p, ALL, 0, 0.2 * w, 0, 0.6 * w); } },
  stomp_once: { face: 'angry', f(p, u, t, c) { const up = bump(u, 0, c.hit); paw(p, 'fR', up, 0, 0.45, 0.15, 0.6); p.np -= 0.3 * bump(u, c.hit * 0.8, 1); p.pitch += 0.08 * up; } },
  shake_off: { f(p, u, t) { const w = env(u); p.twist += 0.5 * S(t * 32) * w; p.roll += 0.12 * S(t * 32) * w; p.hr += 0.5 * S(t * 32 + 1) * w; p.nr += 0.4 * S(t * 32) * w; p.tw += w; } },
  shake_ears: { up: 1, f(p, u, t) { const w = env(u); p.hr += 0.45 * S(t * 26) * w; p.earL += S(t * 26) * w; p.earR -= S(t * 26) * w; } },
  neck_twist: { up: 1, face: 'confused', f(p, u) { const w = env(u, 0.3, 0.3); p.hr += 1.1 * w; p.nr += 0.4 * w; p.ny += 0.2 * w; p.np -= 0.2 * w; } },
  transform: { f(p, u, t) { const w = env(u); air(p, w); p.y += 0.5 * w; p.yaw += TAU * 2 * sm(0.1, 0.9, u); p.pitch += 0.3 * w; legs(p, ALL, 0.2 * w, 0.2 * w); } },
  blow: { face: 'pucker', f(p, u, t, c) { const k = Math.max(0, strike(u, c.hit)); p.reach += k; p.np += 0.2 * bump(u, 0, c.hit) - 0.1 * k; p.squash -= 0.6 * bump(u, 0, c.hit); } },
  propose: { hold: 1, face: 'love', f(p, u) { const w = sm(0, 0.5, u); p.pitch -= 0.25 * w; p.y -= 0.12 * w; leg(p, 'fR', 0, 0.05 * w, -0.2 * w, 1.4 * w); p.np += 0.2 * w; p.hp += 0.3 * w; } },

  // ------------------------------------------------------------ fighting
  headbutt: { face: 'effort', f(p, u, t, c) { const k = strike(u, c.hit); p.z += 0.45 * k; p.np -= 0.5 * Math.abs(k) + 0.2 * k; p.hp -= 0.4 * Math.max(k, 0); p.pitch -= 0.1 * k; p.reach += 0.6 * k; } },
  buck: { face: 'determined', f(p, u, t, c) { const k = Math.max(0, strike(u, c.hit)); p.yaw += PI * env(u, c.hit * 0.7, 0.3) * (c.turn ?? 1); p.pitch -= 0.5 * k; p.y += 0.12 * k; p.bFree = k; legs(p, B, 0.05 * k, 0.45 * k, -0.75 * k, -0.3 * k); p.np -= 0.5 * k; p.tp += k; } },
  kick: { f(p, u, t, c) { const k = strike(u, c.hit); const m = Math.max(k, 0); p.pitch -= 0.3 * m; p.y += 0.05 * m; leg(p, 'bR', 0.1 * m, 0.75 * m, -0.9 * k, 0); } },
  swipe: { f(p, u, t, c) { const k = strike(u, c.hit), w = env(u, 0.15, 0.3); p.pitch += 0.25 * w; paw(p, c.n % 2 ? 'fL' : 'fR', w, 0.3 - 0.5 * k, 0.6, 0.5 + 0.3 * k, 0.1); p.z += 0.15 * k; } },
  rear: { face: 'shout', f(p, u, t) { const w = env(u, 0.25, 0.3); rear(p, w); leg(p, 'fL', 0, 0.1 * S(t * 12) * w, 0.2 * C(t * 12) * w); leg(p, 'fR', 0, -0.1 * S(t * 12) * w, -0.2 * C(t * 12) * w); p.jaw = 0.6 * w; } },
  slam: { face: 'effort', f(p, u, t, c) { const up = sm(0, c.hit * 0.7, u) * (1 - sm(c.hit * 0.8, c.hit, u)); rear(p, up); const d = bump(u, c.hit, 1); p.y -= 0.25 * d; p.squash += d; } },
  charge: { face: 'determined', f(p, u, t, c) { const k = strike(u, c.hit); p.z += 0.7 * Math.max(k, 0); p.y += 0.15 * bump(u, 0.1, c.hit + 0.2); p.np -= 0.4 * Math.abs(k); p.roll += 0.3 * Math.max(k, 0); } },
  bite: { face: 'angry', f(p, u, t, c) { const k = strike(u, c.hit); p.reach += 1.2 * k; p.z += 0.2 * k; p.np -= 0.2 * k; p.jaw = u < c.hit ? sm(0, c.hit * 0.7, u) : 0.6 * (1 - sm(c.hit, c.hit + 0.08, u)); } },
  tail_swipe: { f(p, u, t, c) { const k = strike(u, c.hit); p.yaw += k > 0 ? 2.2 * k : k; p.bend -= 0.6 * k; p.ty += 1.5 * k; p.tp += 0.6 * Math.abs(k); } },
  windup: { face: 'angry', f(p, u, t) { const w = sm(0, 0.6, u); p.z -= 0.2 * w; crouch(p, 0.7 * w); p.x += 0.01 * S(t * 50) * w; paw(p, 'fR', w, 0, 0.15, 0.2 * S(t * 14), 0.4); } },
  taunt: { face: 'smirk', f(p, u, t) { const w = env(u); p.yaw += 2.4 * w; p.roll += 0.15 * S(t * 14) * w; p.ny += 1.2 * w; p.tp += w; p.tw += w; } },
  block: { face: 'effort', f(p, u) { const w = env(u, 0.15, 0.3); crouch(p, w); p.yaw += 0.5 * w; p.ny -= 0.5 * w; } },
  dodge: { f(p, u) { const w = bump(u); p.x += 0.5 * w; p.y += 0.15 * w; p.roll -= 0.25 * w; air(p, w * 0.8); } },
  hit: { face: 'pain', f(p, u) { const w = bump(u) * (1 - u) * 1.6; p.z -= 0.15 * w; p.np += 0.4 * w; p.hy += 0.4 * w; p.pitch += 0.12 * w; p.squash += 0.5 * w; } },
  hit_big: { face: 'pain', f(p, u, t) { const w = env(u, 0.1, 0.6); p.z -= 0.35 * w; p.pitch += 0.3 * w; p.roll += 0.2 * w; legs(p, F, 0.1, 0.3 * w, 0.2 * w, 0.5); p.np += 0.4 * w; p.hy += 0.5 * S(t * 12) * w; } },
  knockdown: { hold: 1, face: 'pain', f(p, u) { const w = sm(0.1, 0.6, u); p.y += 0.25 * bump(u, 0, 0.45); side(p, w); p.y += 0.06 * bump(u, 0.6, 0.8); } },
  launched: { hold: 1, face: 'shock', f(p, u) { const w = sm(0, 0.3, u); air(p, w); p.y += 0.9 * bump(u, 0, 0.7); side(p, sm(0.2, 0.75, u)); } },
  flattened: { hold: 1, face: 'pain', f(p, u) { const w = sm(0, 0.2, u); p.y -= 0.72 * w; p.squash += 2.5 * w; air(p, w); legs(p, F, 0.7 * w, 0.75 * w, 0.4 * w); legs(p, B, 0.7 * w, 0.75 * w, -0.4 * w); p.np -= 0.7 * w; p.look = 0; } },
  slip: { face: 'shock', f(p, u) { const w = env(u, 0.2, 0.35); legs(p, F, 0.2 * w, 0.4 * w, 0.5 * w); p.pitch += 0.5 * w; p.y -= 0.4 * w; p.fFree = w * 0.5; } },

  // ------------------------------------------------------------ creature specials (dragons override several)
  gulp: { f(p, u, t, c) { p.np += 0.5 * bump(u, 0, 0.6); p.hp += 0.6 * bump(u, 0, 0.6); p.jaw = bump(u, 0, c.hit); p.squash -= bump(u, c.hit, 0.9); } },
  inhale: { f(p, u) { const w = sm(0, 0.8, u) * (1 - sm(0.9, 1, u) * 0.3); p.np += 0.4 * w; p.reach -= w; p.pitch += 0.1 * w; p.squash -= w; p.puff = w; } },
  breathe: { face: 'roar', f(p, u, t, c) { const a = c.loop ? 0 : bump(u, 0, c.hit), k = c.loop ? 1 : sm(c.hit * 0.7, c.hit, u) * (1 - sm(0.8, 1, u)); p.np += 0.4 * a - 0.3 * k; p.reach += k - a; p.hp += 0.2 * k; p.jaw = k; p.ny += 0.25 * S(t * 2) * k; p.glow = k; } },
  flutter: { up: 1, face: 'love', f(p, u, t) { const w = env(u); p.hr += 0.3 * w; p.np -= 0.15 * w; p.hp -= 0.1 * w; } },
  purr: { up: 1, face: 'dreamy', f(p, u, t) { const w = env(u); p.hr += 0.25 * S(t * 3) * w; p.arch += 0.15 * w; p.y += 0.006 * S(t * 60) * w; p.tw += 0.4 * w; } },
  whimper: { up: 1, face: 'sad', f(p, u, t) { const w = env(u); p.np -= 0.5 * w; p.hp += 0.25 * w + 0.04 * S(t * 10) * w; p.ears -= w; p.jaw = 0.15 * w; } },
  gust: { f(p, u, t, c) { const k = strike(u, c.hit); rear(p, 0.5 * Math.abs(k)); } },
};

// clip -> move
const MAP = {
  idle: 'idle perch wait', walk: 'walk limp', run: 'run scamper', gallop: 'gallop', trot: 'skip', prance: 'prance march', sneak: 'sneak tiptoe', strut: 'strut', stomp: 'stomp', sadwalk: 'trudge', carry: 'carry_walk carry',
  fall: 'fall', hover: 'hover hover_flap', fly: 'fly glide swing', swim: 'swim', carried: 'carried hoisted', dangle: 'dangle', hang: 'hang', climb: 'climb', ride: 'ride', slide: 'slide', balance: 'balance',
  jump: 'jump takeoff', leap: 'leap flip_kick dash', hop: 'hop', land: 'land touchdown', land_hard: 'land_hard', skid: 'skid', trip: 'trip', tumble: 'tumble', roll: 'roll',
  talk: 'talk', talk_big: 'talk_big', listen: 'listen read', proud: 'arms_crossed hands_hips', sit: 'sit sit_ground sit_edge', sit_table: 'sit_table', lie: 'lie', lie_front: 'lie_front', lounge: 'lounge', sleep: 'sleep', stargaze: 'stargaze',
  knocked_out: 'knocked_out', kneel: 'kneel squat', cower: 'cower', cower_low: 'cower_low', shiver: 'shiver', cheer: 'cheer', dance: 'dance', dance2: 'dance2', dance3: 'dance3', clap: 'clap', cry: 'cry', laugh_loop: 'laugh_loop',
  beg: 'beg plead', struggle: 'struggle', held_back: 'held_back', push: 'push', pull: 'pull tug', hold_up: 'hold_up carry_shoulder', work: 'cook stir scrub work', dig: 'dig', hammer: 'hammer chop_wood', conduct: 'conduct play_music juggle cast',
  sing: 'sing', look_up: 'look_up', lean: 'lean', lurk: 'lurk', bound: 'bound', think: 'think', swoon: 'swoon', dizzy: 'dizzy reel', guard: 'guard_pose brawl_idle', offer: 'offer', bathe: 'bathe', peek: 'peek eavesdrop', search: 'search', wave_loop: 'wave_loop',
  sad: 'sad', angry: 'angry', nervous: 'nervous',
  nod: 'nod', shake_head: 'shake_head', shrug: 'shrug hands_out', point: 'point', wave: 'wave', beckon: 'beckon', facepalm: 'facepalm', gasp: 'gasp', laugh: 'laugh', sigh: 'sigh', scoff: 'scoff', eat: 'eat', drink: 'drink', sniff: 'sniff',
  wipe_face: 'wipe_face brush_off', flex: 'flex', fist_pump: 'fist_pump', shush: 'shush cover_mouth', scratch: 'scratch', present: 'present cross_heart toast', dismiss: 'dismiss', kiss_blow: 'blow_kiss whistle', groom: 'fix_hair flourish',
  cover_ears: 'cover_ears helmet_off helmet_on', yawn: 'yawn', stretch: 'stretch', burp: 'burp cough smoke_ring', look_around: 'look_around', clutch: 'clutch',
  use: 'use open pull_lever tag high_five', pick_up: 'pick_up put_down pluck lift', give: 'give take', sit_down: 'sit_down', stand_up: 'stand_up', lie_down: 'lie_down', get_up: 'get_up', wake: 'wake',
  startle: 'startle', recoil: 'recoil', double_take: 'double_take', bow: 'bow curtsy', hug: 'hug', nuzzle: 'nuzzle kiss', lick: 'lick', toss: 'toss throw hurl', roar: 'roar', bray: 'bray', celebrate: 'celebrate', tantrum: 'tantrum',
  faint: 'faint collapse', spin: 'spin spin_kick', stomp_once: 'stomp_once snap', shake_off: 'shake_off', shake_ears: 'shake_ears', neck_twist: 'neck_twist', transform: 'transform', blow: 'blow', propose: 'propose',
  headbutt: 'headbutt shove slam_door thrust', buck: 'buck kick_door', kick: 'kick kick_high axe_kick', swipe: 'punch punch2 chop swat swing_prop flurry noogie tear uppercut', rear: 'rear', slam: 'haymaker body_slam elbow_drop smash_prop ground_pound',
  charge: 'belly_bump clothesline', bite: 'bite grab snatch yank', tail_swipe: 'tail_swipe sweep', windup: 'windup', taunt: 'taunt', block: 'block', dodge: 'dodge', hit: 'hit bonk', hit_big: 'hit_big stagger', knockdown: 'knockdown slammed',
  launched: 'launched', flattened: 'flattened', slip: 'slip', gulp: 'gulp', inhale: 'inhale', breathe: 'breathe_fire fire_breath', flutter: 'flutter', purr: 'purr', whimper: 'whimper', gust: 'wing_gust',
};
export const CLIP_MOVE = {};
for (const m in MAP) for (const c of MAP[m].split(' ')) CLIP_MOVE[c] = m;
export const moveFor = clip => CLIP_MOVE[clip] || (MOVES[clip] ? clip : /walk/.test(clip) ? 'walk' : /run/.test(clip) ? 'run' : /sit/.test(clip) ? 'sit' : /lie|sleep/.test(clip) ? 'lie' : /dance/.test(clip) ? 'dance' : null);
