// How each self-animating creature turns the shared channels into motion.
const { sin, cos, abs, max, min, PI } = Math;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
const TAU = PI * 2;

// Resting bat wing, half open and swept back: [direction, normal] per segment of the left wing.
const BAT_FOLD = [[[0.7, 0.6, -0.4], [0.6, 0.3, 0.7]], [[0.5, 0.6, -0.3], [0.8, 0.2, 0.5]], [[0.3, -0.25, -1], [1, 0.3, 0.2]]];
const FROG_KICK = [[0.5, -0.35, -0.8], [0.15, -0.3, -1], [0.1, -0.2, -1]];
const BIRD_FOLD = [[[0.4, 0.2, -0.9], [1, 0.5, 0]], [[0.3, 0.1, -0.95], [1, 0.5, 0]], [[0.2, 0, -1], [1, 0.5, 0]]];

function body(r, c, hop = 0.3) {
  r.move3(c.side, c.lift * hop - c.crouch * 0.06, c.fwd);
  r.rot('hips', c.pitch, c.yaw, c.roll);
  if (c.down > 0.01) { r.rot('hips', 0, 0, 1.4 * c.down); r.move3(0.3 * c.down, -0.15 * c.down, 0); }
}

function gait(r, dt, amp = 0.4) {
  const K = r.K, w = r.move * (1 - r.fly);
  r.phase += dt * TAU * clamp(r.rel / K.strideBodies, 0.6, 4) * (w > 0.01 ? 1 : 0);
  if (w < 0.01) return 0;
  const A = amp * w;
  for (const [n, s, o, f] of [['fleg', 1, 0, 1], ['fleg', -1, PI, 1], ['bleg', 1, PI * 1.5, 0], ['bleg', -1, PI * 0.5, 0]]) {
    const p = r.phase + o, sw = sin(p), up = max(0, cos(p));
    r.side(n + '1', s, -sw * A - up * 0.15 * w); r.side(n + '2', s, (f ? 0.5 : -0.4) * up * w); r.side(n + '3', s, (f ? 0.4 : 0.3) * up * w);
  }
  r.move3(0, abs(cos(r.phase)) * 0.012 * w, 0); r.rot('hips', 0, sin(r.phase) * 0.03 * w, sin(r.phase) * 0.03 * w);
  return w;
}

function limbs(r, c) {
  for (const s of [1, -1]) {
    const a = clamp(s > 0 ? c.armL : c.armR, 0, 1.2), re = c.reach;
    r.side('fleg1', s, -1.3 * a - 0.9 * re, 0, 0.4 * a); r.side('fleg2', s, -0.4 * a);
    r.side('bleg1', s, 0.6 * c.kick - 0.3 * c.crouch); r.side('bleg2', s, 0.4 * c.crouch);
  }
}

function flier(r, c, dt, a) {
  const K = r.K, f = r.fly, fast = clamp(r.rel / 4);
  body(r, c, K.hop ?? 0.25);
  const w = gait(r, dt);
  limbs(r, c);
  // breathing
  r.rot('chest', -0.015 * r.breath * (1 - f)); r.move3(0, 0.004 * r.breath, 0);
  // wings
  r.flap += dt * TAU * K.flapHz * (0.85 + 0.3 * fast);
  const ph = r.flap, open = max(f, clamp(c.spread) * 0.8, K.restOpen || 0);
  const idleBeat = sin(r.t * 1.3) * 0.06 + (c.spread > 0.1 ? sin(ph) * 0.4 * c.spread : 0);
  r.wing(open, f > 0.05 ? K.flapRad * f + (1 - f) * idleBeat : idleBeat, K.fold || BAT_FOLD, { wave: l => sin(ph - l), dihedral: K.dihedral ?? 0.1, sweep: 0.3 * fast });
  if (f > 0.01) {
    const pitch = (K.hoverPitchRad || -0.15) * (1 - fast) + 0.1 * fast - clamp(r.vy / r.H * 0.1, -0.3, 0.3);
    r.rot('hips', pitch * f, 0, clamp(-r.turnV * 0.25, -0.5, 0.5) * f);
    r.head(-pitch * 0.7 * f);
    r.move3(0, -sin(ph) * K.bobBodies * f, 0);
    r.pair('fleg1', 0.5 * f * (0.4 + fast), 0, 0.15 * f); r.pair('fleg2', 0.5 * f); r.pair('fleg3', 0.5 * f);
    r.pair('bleg1', (0.2 + 0.7 * fast) * f); r.pair('bleg3', 0.4 * f);
  }
  r.sway(K.tailRad * (1 + c.wag + w * 0.5), K.tailHz * (1 + c.wag * 0.5), (K.tailLift || 0) * f);
  r.rot('tail1', 0, clamp(r.turnV * 0.15, -0.4, 0.4) * -1);
}

export const DRIVERS = {
  dragon: { flies: true, watches: true, gaze: 0.7, pose: flier, init(r) { r.K = { ...r.K, restOpen: 0, dihedral: 0.2, tailLift: 0.5, hop: 0.1, hoverPitchRad: -0.2 }; } },
  dronkey: {
    flies: true, flyWhenMoved: true, gaze: 0.8, init(r) { r.K = { ...r.K, restOpen: 0.5, dihedral: 0.3, tailLift: 0.2 }; },
    pose(r, c, dt, a) {
      flier(r, c, dt, a);
      // playful bouncing on the ground
      const g = 1 - r.fly, b = max(0, sin(r.t * 5 + r.seed)) ** 3 * g * (1 - r.move) * (r.fig.faceRig.auto ? 1 : 0);
      r.move3(0, b * 0.04, 0); r.rot('head', 0, 0, sin(r.t * 1.7) * 0.12);
      if (r.puff > 0) r.head(-0.25 * sin(PI * r.puff / 1.1));
    },
  },
  dove: {
    flies: true, flyWhenMoved: true, gaze: 1,
    pose(r, c, dt, a) {
      const K = r.K, f = r.fly, fast = clamp(r.rel / 8), w = r.move * (1 - f);
      body(r, c, 0.4);
      r.phase += dt * TAU * clamp(r.rel / K.strideBodies, 1, 5);
      r.side('bleg1', 1, sin(r.phase) * 0.6 * w); r.side('bleg1', -1, -sin(r.phase) * 0.6 * w);
      r.rot('hips', 0, 0, sin(r.phase) * 0.08 * w); r.rot('neck1', sin(r.phase * 2) * 0.2 * w); r.rot('head', -sin(r.phase * 2) * 0.2 * w);
      r.rot('chest', -0.02 * r.breath);
      r.flap += dt * TAU * K.flapHz;
      const ph = r.flap, open = max(f, clamp(c.spread + (c.armL + c.armR) * 0.4));
      r.wing(max(open, 0.3), K.flapRad * open, BIRD_FOLD, { wave: l => sin(ph - l), lag: 0.6, dihedral: 0.15 });
      // swap the folded wings for the spread ones
      const out = clamp(open * 2.5);
      for (const s of ['_l', '_r']) { r.B['wing1' + s].scale.setScalar(max(0.001, out)); r.B['fold' + s].scale.setScalar(max(0.001, 1 - out)); }
      if (f > 0.01) {
        const pitch = K.hoverPitchRad * (1 - fast) + 0.45 * fast;
        r.rot('hips', pitch * f, 0, clamp(-r.turnV * 0.2, -0.6, 0.6) * f); r.head(-pitch * 0.8 * f);
        r.move3(0, -sin(ph) * K.bobBodies * f, 0);
        r.pair('bleg1', (a.held?.hand_r ? -0.6 : 0.3 + 0.8 * fast) * f);
      }
      r.sway(K.tailRad * (1 + c.wag * 2), K.tailHz, -0.2 * f + 0.05 * sin(r.t * 2));
    },
  },
  frog: {
    gaze: 0.7, init(r) { r.croakT = 2 + r.rand() * 4; r.croak = 0; r.ext = [0, 0]; },
    after(r) { for (const s of [1, -1]) r.aim('bleg', s, FROG_KICK, r.ext[s > 0 ? 0 : 1], r.def.dims.foot); },
    pose(r, c, dt, a) {
      const K = r.K, w = r.move;
      // hopping gait
      if (w > 0.02 || r.hop > 0.02) { r.phase = (r.phase || 0) + dt / K.hopSec; if (r.phase >= 1) r.phase = w > 0.02 ? r.phase % 1 : 0; } else r.phase = 0;
      r.hop = w > 0.02 ? 1 : max(0, (r.hop || 0) - dt * 3);
      const u = r.phase, arc = u < 0.8 ? sin(PI * u / 0.8) : 0, hw = max(w, r.hop * (u > 0 ? 1 : 0));
      const hop = arc * hw, pre = (u >= 0.8 ? sin(PI * (u - 0.8) / 0.2) : 0) * hw;
      const air = max(hop, r.air, clamp(c.lift));
      const ext = clamp(max(air, c.kick));
      r.move3(c.side, hop * K.hopBodies + c.lift * K.jumpBodies - (c.crouch + pre * 0.6) * 0.08, c.fwd);
      const hp = hop > 0 ? (u / 0.8 - 0.6) * 0.7 * hw : 0;
      r.rot('hips', c.pitch + hp - clamp(r.vy / r.H * 0.08, -0.35, 0.35) * r.air + c.crouch * 0.12 - ext * 0.1, c.yaw, c.roll);
      if (c.down > 0.01) { r.rot('hips', 0, 0, 2.6 * c.down); r.move3(0, 0.3 * c.down, 0); }
      // squash and stretch
      const st = clamp(c.stretch * 0.12 + r.sq + ext * 0.06 - pre * 0.1, -0.25, 0.25) + r.breath * 0.012;
      r.scale[1] = 1 + st; r.scale[0] = r.scale[2] = 1 - st * 0.5;
      // hind legs unfold behind
      for (const s of [1, -1]) {
        const dance = r.poseKind === 'dance' || r.poseKind === 'party' ? max(0, sin(r.t * TAU * 1.25) * s) * 0.5 : 0;
        const e = clamp(ext + dance);
        r.ext[s > 0 ? 0 : 1] = e;
        const up = clamp(s > 0 ? c.armL : c.armR, 0, 1.2), re = c.reach;
        const talkG = s < 0 ? r.talk * (0.35 + 0.15 * sin(r.t * 4)) : 0;
        const g = max(up, talkG);
        r.side('fleg1', s, -1.5 * g - 0.8 * re + 0.5 * hop, 0, 0.9 * g + 0.2 * hop); r.side('fleg2', s, -0.5 * g - 0.3 * re); r.side('fleg3', s, 0.4 * g);
      }
      // throat sac: breathing, speech and the odd croak
      r.croakT -= dt;
      if (r.croakT < 0) { r.croakT = K.croakEverySec[0] + r.rand() * (K.croakEverySec[1] - K.croakEverySec[0]); if (r.talk < 0.1 && r.fig.faceRig.auto) r.croak = K.croakSec; }
      r.croak = max(0, r.croak - dt);
      const cr = r.croak > 0 ? sin(PI * r.croak / K.croakSec) : 0;
      r.sac = 1 + 0.08 * (0.5 + 0.5 * sin(r.t * 9)) * (1 - r.talk) + 0.35 * (a.mouth || 0) + 0.7 * cr + 0.4 * c.jaw;
    },
  },
  mermaid: {
    gaze: 1,
    pose(r, c, dt, a) {
      const K = r.K;
      // dragged by the tail, swung or thrown: she lies back and flails
      const held = r.rel > 0.25 || abs(r.vy) > r.H * 0.5 || abs(r.turnV) > 3 ? 1 : 0;
      r.drag = r.fresh ? held : r.drag + (held - (r.drag || 0)) * (1 - Math.exp(-(held ? 8 : 2.5) * dt));
      const d = r.drag || 0, t = r.t;
      r.move3(c.side * 0.5, c.lift * 0.15, c.fwd * 0.5);
      r.rot('hips', -0.55 * d + c.pitch * 0.5, c.yaw, c.roll * 0.5);
      r.rot('spine', -0.02 * r.breath + c.crouch * 0.2 - 0.45 * d, sin(t * 0.8) * 0.04, sin(t * 0.6) * 0.03);
      r.rot('chest', -0.02 * r.breath - 0.2 * d);
      r.head(0.5 * d);
      for (const s of [1, -1]) {
        const up = clamp(s > 0 ? c.armL : c.armR, 0, 1.2), fl = sin(t * 12 + s) * d;
        r.side('fleg1', s, -1.2 * up - 0.8 * c.reach - 1.8 * d + fl * 0.4, 0, 0.5 * up + 0.5 * d + (s > 0 ? r.talk * 0.2 : 0));
        r.side('fleg2', s, -0.8 * up - 0.4 * r.talk * (s > 0 ? 1 : 0) - 0.3 * d + fl * 0.3);
      }
      const n = r.tail.length;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) / n;
        r.rot(r.tail[i], (sin(t * TAU * K.tailHz - i) * 0.06 + (i === n - 1 ? 0.15 * sin(t * 3) : 0)) * (1 - d) + sin(t * 10 - i) * 0.12 * d, sin(t * 1.3 - i * 0.8) * K.tailRad * k * (1 + c.wag) * (1 - d), 0);
      }
    },
  },
};
