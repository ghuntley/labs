// Captured strikes, guards and evasions. Played by games/shrek-2/anim/brawl.js.
import * as P from './process.mjs';
import { V } from './rig.mjs';
import { custom as any } from './recipes.mjs';
const custom = (...a) => ({ ...any(...a), lib: 'fights.mjs' });
const { X, M, MG, MA0, MAN, MG0, MGN } = P;
const { clamp, lerp, gauss, wrap } = X;
const r3 = x => +x.toFixed(3);
const rough = mo => mo.kind === 'cmu' || mo.kind === 'accad';
const soft = (x, lo, hi) => (x < 0 ? lo * Math.tanh(x / lo) : hi * Math.tanh(x / hi));
const flat = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);

// Join a strike and its recovery into one run of frames.
async function joined(src) {
  const [first, ...rest] = src.split('+'), mo = await P.take(first);
  if (!rest.length) return mo;
  const frames = [...mo.frames];
  for (const r of rest) {
    const nx = await P.take(r), a = frames.at(-1).p.mid, b = nx.frames[0].p.mid, d = V(a.x - b.x, 0, a.z - b.z);
    for (const F of nx.frames.slice(1)) { const p = {}; for (const k in F.p) p[k] = F.p[k].clone().add(d); frames.push({ ...F, p }); }
  }
  return { ...mo, frames };
}

// Frame at which limb `j` lands.
function landing(F, j, o, floor) {
  const n = F.length, i0 = Math.max(1, Math.round((o.from || 0) * 30)), i1 = Math.min(n - 2, Math.round((o.until ?? 1e9) * 30));
  if (o.at !== undefined) return Math.round(o.at * 30);
  const sp = gauss(F.map((f, i) => (i ? f.p[j].distanceTo(F[i - 1].p[j]) : 0)), 1);
  let fast = i0; for (let i = i0; i <= i1; i++) if (sp[i] > sp[fast]) fast = i;
  const score = i => {
    const p = F[i].p[j], m = F[i].p.mid, d = Math.hypot(p.x - m.x, p.z - m.z);
    if (o.by === 'up') return p.y - floor + d * 0.3;
    return j.startsWith('foot') ? d + (p.y - floor) : d;
  };
  if (o.by === 'fast') return fast + (o.late ?? 1);
  let best = fast; for (let i = Math.max(1, fast - 3); i <= Math.min(n - 2, fast + 6); i++) if (score(i) > score(best)) best = i;
  return best;
}

// Turn a standing frame about the vertical through the origin.
function turn(v, d) {
  const c = Math.cos(d), s = Math.sin(d), rot = (i, ox = 0) => { const x = v[i] + ox, z = v[i + 2]; v[i] = x * c + z * s - ox; v[i + 2] = -x * s + z * c; };
  v[M.yaw] += d; rot(M.hx);
  for (let k = 0; k < 2; k++) { const g = MG0 + k * MGN; rot(g, k ? -0.12 : 0.12); rot(g + 3); v[g + MG.yaw] += d; }
}

function channels(mo, fr, heading, o) {
  const floor = X.floorOf(mo, fr), xs = fr.map(F => F.p.mid.x), zs = fr.map(F => F.p.mid.z);
  const origin = o.follow ? (() => { const a = gauss(xs, o.follow * 30), b = gauss(zs, o.follow * 30); return fr.map((_, i) => [a[i], b[i]]); })() : [xs[0], zs[0]];
  const out = X.extract(mo, fr, { heading, origin, floor, root: 'lean', lean: o.lean ?? 0.5, grip: o.grip ?? 1, ...(rough(mo) ? { even: true, hands: 'loose' } : {}) });
  X.smoothAll(out, o.smooth ?? (rough(mo) ? 0.8 : 0.3));
  // Keep the feet under the hips and the travel short.
  const tr = o.travel ?? 0.6, lim = o.lim ?? 0.35;
  for (const v of out) for (const [h, f] of [[M.hx, MG.x], [M.hz, MG.z]]) {
    const want = lim * Math.tanh((v[h] * tr) / lim), d = want - v[h]; v[h] = want;
    for (let k = 0; k < 2; k++) v[MG0 + k * MGN + f] += d;
  }
  // Square the stance up for the camera while the hands keep reaching the same way.
  const y0 = out[0][M.yaw], sq = -y0 * (o.square ?? 0.35);
  if (sq) for (const v of out) {
    turn(v, sq);
    const c = Math.cos(-sq), s = Math.sin(-sq);
    for (let k = 0; k < 2; k++) for (const i of [0, 3, 6, 9]) { const a = MA0 + k * MAN + i, x = v[a], z = v[a + 2]; v[a] = x * c + z * s; v[a + 2] = -x * s + z * c; }
    v[M.turn] -= sq;
  }
  const body = o.body ?? 1.1;
  const base = out[0].slice();
  for (const v of out) {
    for (const c of [M.bend, M.twist, M.lean]) v[c] = base[c] * 0.8 + (v[c] - base[c]) * body;
    v[M.bend] = soft(v[M.bend], -0.5, 0.9); v[M.twist] = soft(v[M.twist], -1.1, 1.1); v[M.lean] = soft(v[M.lean], -0.6, 0.6);
    v[M.pitch] = soft(v[M.pitch], -0.5, 0.5); v[M.roll] = soft(v[M.roll], -0.5, 0.5);
    v[M.nod] = soft(v[M.nod], -0.5, 0.5); v[M.turn] = soft(v[M.turn], -1.1, 1.1); v[M.tilt] = soft(v[M.tilt], -0.4, 0.4);
    v[M.hipPitch] = clamp(v[M.hipPitch], -0.4, 0.4); v[M.hipTilt] = clamp(v[M.hipTilt], -0.4, 0.4); v[M.hipTwist] = clamp(v[M.hipTwist], -0.6, 0.6);
    v[M.hy] = soft(v[M.hy], -(o.low ?? 0.4), 0.5);
    for (const c of [M.shL, M.shR, M.fwdL, M.fwdR]) v[c] = clamp(v[c] * 0.7, -0.3, 0.35);
    for (let k = 0; k < 2; k++) {
      const g = MG0 + k * MGN, x = v[g] - v[M.hx], z = v[g + 2] - v[M.hz], d = Math.hypot(x, z), far = lerp(o.far ?? 0.6, 1.05, clamp(v[g + 1] / 0.5)), knee = far * 0.7;
      if (d > knee) { const s = (knee + (far - knee) * Math.tanh((d - knee) / (far - knee))) / d; v[g] = v[M.hx] + x * s; v[g + 2] = v[M.hz] + z * s; }
      v[g + 1] = Math.max(0, v[g + 1]); v[g + MG.pitch] = clamp(v[g + MG.pitch], -1, 1.6);
      v[g + MG.yaw] = v[M.yaw] + clamp(wrap(v[g + MG.yaw] - v[M.yaw]), -1.3, 1.3);
    }
  }
  return out;
}
const pack = (fr, meta, o = {}) => {
  const fps = o.fps || 30, dur = (fr.length - 1) / 30, n = Math.max(3, Math.round(dur * fps) + (meta.loop ? 0 : 1));
  let out = X.resample(fr, n, !!meta.loop);
  if (o.mirror) out = out.map(X.mirrorF);
  return P.finish(out, meta.loop ? n / dur : (n - 1) / dur, meta);
};

// One strike with limb `j` ('handR', 'footR' ...). `hit` marks the contact; the strike travels toward +Z.
const Strike = (src, j, o = {}) => custom(src.split('+'), ['Strike', j, o], async () => {
  const mo = await joined(src), F = mo.frames, floor = X.floorOf(mo);
  const h = landing(F, j, o, floor);
  const i = Math.max(0, h - Math.round((o.pre ?? 0.4) * 30)), k = Math.min(F.length - 1, h + Math.round((o.post ?? 0.55) * 30));
  const fr = F.slice(i, k + 1);
  const look = X.meanAngle(fr.slice(0, Math.max(2, h - i)).map(f => X.headingOf(f.q.head)));
  const aim = flat(F[h].p[j], F[h].p.mid);
  const heading = (o.face === 0 ? 0 : look + wrap(aim - look) * (o.aim ?? 1)) + (o.turn || 0);
  const out = channels(mo, fr, heading, o);
  // Straight punches finish at full stretch.
  if (o.stretch) {
    const a = MA0 + (j.endsWith('L') ? 0 : MAN);
    out.forEach((v, q) => { const w = Math.exp(-(((q - (h - i)) / 4) ** 2)), l = Math.hypot(v[a], v[a + 1], v[a + 2]) || 1, g = lerp(1, Math.max(1, o.stretch / l), w); for (let c = 0; c < 3; c++) v[a + c] *= g; });
  }
  const hand = (j.endsWith('L') ? 1 : -1) * (o.mirror ? -1 : 1);
  return pack(out, { hit: r3((h - i) / (k - i)), hand }, o);
});

// A defensive move, peaking where the head is furthest from where it began.
const Evade = (src, o = {}) => custom(src.split('+'), ['Evade', o], async () => {
  const mo = await joined(src), F = mo.frames;
  const i0 = Math.round((o.from || 0) * 30), i1 = Math.min(F.length - 1, Math.round((o.until ?? 1e9) * 30));
  let h = i0, best = 0;
  for (let i = i0; i <= i1; i++) { const d = F[i].p[o.j || 'head'].distanceTo(F[i0].p[o.j || 'head']); if (d > best) { best = d; h = i; } }
  if (o.at !== undefined) h = Math.round(o.at * 30);
  const i = Math.max(i0, h - Math.round((o.pre ?? 0.35) * 30)), k = Math.min(i1, h + Math.round((o.post ?? 0.6) * 30));
  const fr = F.slice(i, k + 1), heading = (o.face === 0 ? 0 : X.headingOf(fr[0].q.head)) + (o.turn || 0);
  return pack(channels(mo, fr, heading, o), { hit: r3((h - i) / (k - i)) }, o);
});

// A fighting stance on the spot.
const Guard = (src, from, to, o = {}) => custom([src], ['Guard', from, to, o], async () => {
  const mo = await P.take(src), fr = mo.frames.slice(Math.round(from * 30), Math.round(to * 30));
  const heading = (o.face === 0 ? 0 : X.meanAngle(fr.map(f => X.headingOf(f.q.head)))) + (o.turn || 0);
  let out = channels(mo, fr, heading, { follow: 1, ...o });
  for (const c of [M.hx, M.hz]) { const m = X.meanCol(out, c); for (const v of out) { v[c] -= m; for (let k = 0; k < 2; k++) v[MG0 + k * MGN + (c === M.hx ? 0 : 2)] -= m; } }
  if (o.bob) X.amplify(out, [M.hy], o.bob);
  out = X.fadeLoop(out, 15);
  return pack(out, { loop: 1 }, { fps: 20, ...o });
});

const A = n => 'accad:Male2_' + n, U = { face: 0, square: 0, pre: 1, post: 1.2, travel: 0.4, lim: 0.3, body: 1 };
const K = { pre: 0.45, post: 0.6, square: 0, lean: 0.6 };
export const FIGHTS = {
  blow_cross1: Strike(A('E4_CrossRight'), 'handR', { pre: 0.3, post: 0.5, stretch: 1 }),
  blow_cross2: Strike(A('E14_BodyCrossRight'), 'handR', { pre: 0.3, post: 0.5, stretch: 1 }),
  blow_cross3: Strike('ual:1_Punch_Cross', 'handR', U),
  blow_jab1: Strike(A('E1_JabLeft'), 'handL', { pre: 0.25, post: 0.45, stretch: 1, square: 0.5 }),
  blow_jab2: Strike('ual:1_Punch_Jab', 'handL', U),
  blow_hook1: Strike(A('E6_HookRight'), 'handR', { mirror: 1, by: 'fast', aim: 0.6, pre: 0.35, post: 0.5 }),
  blow_hook2: Strike(A('E5_HookLeft'), 'handL', { by: 'fast', aim: 0.6, pre: 0.35, post: 0.5 }),
  blow_upper1: Strike(A('E8_UppercutRight'), 'handR', { by: 'fast', late: 2, aim: 0.6, pre: 0.4, post: 0.55 }),
  blow_upper2: Strike(A('E7_UppercutLeft'), 'handL', { mirror: 1, by: 'fast', late: 2, aim: 0.6, pre: 0.4, post: 0.55 }),
  blow_hay1: Strike('ual:2_Melee_Hook+ual:2_Melee_Hook_Rec', 'handR', { ...U, by: 'fast' }),
  blow_throw1: Strike('ual:2_OverhandThrow', 'handR', { ...U, by: 'fast', late: 0, grip: 0.5, post: 0.7 }),
  blow_kick1: Strike(A('G2_FrontKick'), 'footR', K),
  blow_kick2: Strike(A('G18_PushKickRight'), 'footR', { ...K, follow: 0.5 }),
  blow_round1: Strike(A('G9_RoundhouseRight'), 'footR', { ...K, pre: 0.4, post: 0.65 }),
  blow_round2: Strike(A('G15_RoundhouseBodyRight'), 'footR', { ...K, pre: 0.4, post: 0.65 }),
  blow_cut1: Strike('ual:2_Sword_Regular_A+ual:2_Sword_Regular_A_Rec', 'handR', { ...U, by: 'fast', post: 0.8, follow: 0.4 }),
  blow_cut2: Strike('ual:2_Sword_Regular_B+ual:2_Sword_Regular_B_Rec', 'handR', { ...U, by: 'fast', post: 0.8, follow: 0.4 }),
  blow_cut3: Strike('ual:1_Sword_Attack', 'handR', { ...U, by: 'fast', post: 0.8 }),
  blow_chop1: Strike('ual:2_Sword_Regular_C', 'handR', { ...U, by: 'fast', post: 0.8, follow: 0.4, pre: 0.6 }),
  blow_parry1: Evade('ual:2_Sword_Block', { ...U, j: 'handR', post: 0.7 }),
  blow_taunt1: Evade(A('D11_ReadyToTaunt1ToReady'), { j: 'handR', pre: 0.8, post: 1.4, grip: 0.4, body: 1.4, square: 0.6 }),
  blow_taunt2: Evade(A('D12_ReadyToTaunt1ToReady'), { j: 'handL', pre: 0.8, post: 1.4, grip: 0.4, body: 1.4, square: 0.6 }),
  guard_m1: Guard(A('E8_Bounce'), 1, 5.5, { bob: 1.6, square: 0.6 }),
  guard_m2: Guard('cmu:14_01', 1, 6, { bob: 1.4, square: 0.6 }),
};
