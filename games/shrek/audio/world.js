// Sound that follows from what the world is doing: footsteps, landings, wingbeats and noisy emitters.

const SURF = { grass: 'grass', dirt: 'dirt', mud: 'mud', stone: 'stone', wood: 'wood', metal: 'metal', water: 'water', leaves: 'leaves', straw: 'straw', cloth: 'cloth', flesh: 'flesh' };
const GUESS = [[/cobble|rock|stone|brick|marble|flag|basalt|cliff|tile|slate|concrete/, 'stone'], [/gravel|sand|path|earth|ash|scorch/, 'dirt'], [/plank|board|bridge|bark|log|timber/, 'wood'],
  [/iron|steel|grate|gold|chain/, 'metal'], [/swamp|bog|puddle|wet/, 'mud'], [/moss|forest/, 'leaves'], [/hay|thatch|wheat/, 'straw'], [/carpet|rug|velvet|linen/, 'cloth']];
export function surfaceOf(s) { if (SURF[s]) return s; for (const [re, v] of GUESS) if (re.test(s || '')) return v; return 'grass'; }

// Height of the water over (x, z), understanding every shape a set may give it.
export function waterOver(list, x, z) {
  for (const w of list || []) {
    if (w.kind === 'waterfall') continue;
    if (w.path) {
      const r = (w.width || 5) / 2, P = w.path;
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], az = a[a.length - 1], bz = b[b.length - 1], dx = b[0] - a[0], dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - a[0] - dx * t, z - az - dz * t) < r) { const y = a.length > 2 ? a[1] + (b[1] - a[1]) * t : w.y; if (y !== undefined) return { y, kind: w.kind }; }
      }
      continue;
    }
    if (w.y === undefined) continue;
    if (w.area && (x < w.area[0] || z < w.area[1] || x > w.area[2] || z > w.area[3])) continue;
    if (w.disc && Math.hypot(x - w.disc[0], z - w.disc[1]) > w.disc[2]) continue;
    if (w.ellipse && Math.hypot((x - w.ellipse[0]) / w.ellipse[2], (z - w.ellipse[1]) / w.ellipse[3]) > 1) continue;
    if (w.ring) { const d = Math.hypot(x - w.ring[0], z - w.ring[1]); if (d < w.ring[2] || d > w.ring[3]) continue; }
    if (w.poly) { let inside = false; for (let i = 0, j = w.poly.length - 1; i < w.poly.length; j = i++) { const [xi, zi] = w.poly[i], [xj, zj] = w.poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; } if (!inside) continue; }
    return w;
  }
  return null;
}

export function underfoot(a, world) {
  const w = world?.water?.length ? waterOver(world.water, a.pos[0], a.pos[2]) : null;
  if (w && w.y > a.pos[1] + 0.04 && !/lava/.test(w.kind || '')) return w.kind === 'mud' ? 'mud' : 'water';
  if (a.g?.guests?.has?.(a.id) && world?.ground) return surfaceOf(world.ground(a.pos[0], a.pos[1], a.pos[2], 0.5)?.surface);
  return surfaceOf(a.surface);
}

// How a body walks: { kind, stride, rate, gain }
export function gait(a) {
  const b = a.info?.build, h = (a.h || 1.8) * (a.size || 1);
  if (b === 'prop' || b === 'critter' || (a.who === 'fairy' && a.costume === 'pixie') || a.costume === 'legless') return null;
  if (b === 'dragon') return { kind: 'step_giant', stride: 5, rate: 1, gain: 1.6 };
  if (b === 'quad') return { kind: 'hoof', stride: h * 0.42, rate: a.who === 'horse' ? 0.9 : 1.08, gain: 0.9 };
  if (b === 'tiny') return { kind: 'step_tiny', stride: Math.max(0.08, h * 0.5), rate: 1, gain: 0.6 };
  if (a.who === 'pinocchio') return { kind: 'step', surface: 'wood', stride: 0.45, rate: 1.5, gain: 0.8 };
  if (b === 'ogre' || b === 'big') return { kind: 'step_heavy', stride: h * 0.45, rate: 1, gain: 1.25 };
  const armor = /knight|guard|captain/.test(a.who);
  return { kind: 'step', stride: h * 0.43, rate: Math.min(1.35, Math.max(0.85, Math.pow(1.8 / h, 0.35))), gain: h < 1.2 ? 0.7 : 1, armor };
}

const STILL = /^(sit|lie|sleep|swim|fly|hover|glide|carried|ride|hang|dangle|swing|slide|knocked|float|perch|lounge|stargaze|hoisted|climb|bathe|fall)/;

export class Steps {
  constructor(T, play) { this.T = T; this.play = play; this.m = new Map(); this.manual = new Map(); this.t = 0; }
  clear() { this.m.clear(); this.manual.clear(); }
  hold(a) { this.manual.set(a || 'player', this.t + this.T.manualStepHoldSec); }
  update(dt, g, ear, phaseOf) {
    if (dt <= 0) return;
    this.t += dt; const T = this.T, live = [];
    const visit = a => {
      if (!a.visible || a.gone || a.mount || a.data?.silent) return;
      let s = this.m.get(a);
      if (!s) { s = { x: a.pos[0], z: a.pos[2], acc: 0, warps: a.warps, air: 0, g: gait(a), costume: a.costume, ph: -1, wing: 0, seen: 0 }; s.acc = (s.g?.stride || 1) * 0.6; this.m.set(a, s); }
      s.seen = this.t;
      if (s.costume !== a.costume) { s.costume = a.costume; s.g = gait(a); }
      const d = Math.hypot(a.pos[0] - s.x, a.pos[2] - s.z); s.x = a.pos[0]; s.z = a.pos[2];
      if (s.warps !== a.warps || d > 4) { s.warps = a.warps; return; }
      const G = s.g; if (!G) return;
      const me = a === g.player, far = Math.hypot(a.pos[0] - ear[0], a.pos[2] - ear[2]);
      if (G.kind === 'step_giant' && (a.mode === 'fly' || /hover|fly/.test(a.stance))) {
        if ((s.wing -= dt) <= 0 && far < 90 && !/glide/.test(a.stance)) { s.wing = 1.5; this.play('wings', { pos: a.pos, vol: 0.7, auto: true }); }
        return;
      }
      if (!me && far > T.stepRangeM * (G.kind === 'step_giant' ? 4 : 1)) return;
      if (a.mode !== 'walk' || STILL.test(a.stance) || a.goal?.direct || (a.act && !a.act.upper && a.act.hold)) { s.air = 0; return; }
      if (!a.grounded) { s.air += dt; return; }
      if (s.air > 0.3 && !me) this.play(G.gain > 1.2 ? 'land_heavy' : 'land', { pos: a.pos, vol: 0.4, surface: underfoot(a, g.world), auto: true, actor: a });
      s.air = 0;
      const v = d / dt; if (v < T.minStepMps * Math.min(1, a.pace || 1)) return;
      if ((this.manual.get(a) || 0) > this.t || (me && (this.manual.get('player') || 0) > this.t)) return;
      live.push({ a, s, d, v, me, far });
    };
    for (const a of g.actors.values()) visit(a);
    if (g.guests) for (const a of g.guests.values()) visit(a);
    live.sort((p, q) => q.me - p.me || p.far - q.far);
    for (const { a, s, d, v, me } of live.slice(0, T.maxSteppers)) {
      const G = s.g, run = Math.min(1, Math.max(0, (v / (a.pace || 1) - 2.2) / 3));
      const stride = G.stride * (1 + (T.runStrideM / T.strideM - 1) * run);
      s.acc += d;
      const ph = G.kind === 'step' || G.kind === 'step_heavy' ? phaseOf?.(a) : undefined;
      let hit;
      if (typeof ph === 'number' && ph >= 0) { const half = ph < 0.5 ? 0 : 1; hit = s.ph >= 0 && half !== s.ph && s.acc > stride * 0.3; s.ph = half; if (s.acc > stride * 2.2) hit = true; }
      else hit = s.acc >= stride;
      if (!hit) continue;
      s.acc = 0;
      const sneak = a.sneaking || /sneak|tiptoe/.test(a.stance), stomp = /stomp|march/.test(a.stance);
      const vol = (me ? T.stepGain : T.otherStepGain) * G.gain * (0.75 + 0.45 * run) * (sneak ? T.sneakStepGain : 1) * (stomp ? 1.3 : 1);
      this.play(G.kind === 'step' && run > 0.5 ? 'step_run' : G.kind, { pos: me ? undefined : a.pos, vol, rate: G.rate, surface: G.surface || underfoot(a, g.world), auto: true, actor: a });
      if (G.armor && Math.random() < 0.5) this.play('armor', { pos: a.pos, vol: vol * 0.5, auto: true });
    }
    if (this.m.size > g.actors.size + (g.guests?.size || 0) + 8) for (const [a, s] of this.m) if (s.seen < this.t) this.m.delete(a);
  }
}

// emitter (or `stream`) -> [loop, gain, range]
export const EMITTER_SOUNDS = {
  fire: ['loop_fire', 0.5, 1], campfire: ['loop_fire', 0.55, 1], hearth: ['loop_fire', 0.45, 0.8], torch: ['loop_torch', 0.25, 0.5],
  waterfall_mist: ['loop_falls', 0.7, 2.5], fountain: ['loop_fountain', 0.45, 1], ale_gush: ['loop_fountain', 0.6, 1], rain: ['loop_rain', 0.6, 3],
  flies: ['loop_flies', 0.3, 0.4], gnats: ['loop_flies', 0.15, 0.3], dragon_fire: ['loop_roarfire', 0.9, 3], lava_spatter: ['loop_lava', 0.5, 1.5],
  steam: ['loop_steam', 0.3, 0.8], magic_swirl: ['loop_magic', 0.5, 1.5], bubbles: ['loop_bubbles', 0.3, 0.6], drips: ['loop_drips', 0.3, 0.7],
  stream: ['loop_fountain', 0.5, 1.6],
};

// Running water and lava in a set sound from the nearest point of each body: [{ id, name, o }].
const WATER_SOUNDS = { stream: 'stream', river: 'stream', waterfall: 'waterfall_mist', lava: 'lava_spatter' };
export function waterSounds(list, ear) {
  const out = [];
  (list || []).forEach((w, i) => {
    const name = WATER_SOUNDS[w.kind]; if (!name || w.quiet) return;
    let pos;
    if (w.kind === 'waterfall') { if (w.to) pos = w.from ? w.to.map((v, k) => (v + w.from[k]) / 2) : w.to; }
    else if (w.path?.length > 1) {
      let best = Infinity; const P = w.path;
      for (let k = 1; k < P.length; k++) {
        const a = P[k - 1], b = P[k], az = a[a.length - 1], bz = b[b.length - 1], dx = b[0] - a[0], dz = bz - az;
        const t = Math.max(0, Math.min(1, ((ear[0] - a[0]) * dx + (ear[2] - az) * dz) / (dx * dx + dz * dz || 1)));
        const x = a[0] + dx * t, z = az + dz * t, d = Math.hypot(x - ear[0], z - ear[2]);
        if (d < best) { best = d; pos = [x, a.length > 2 ? a[1] + (b[1] - a[1]) * t : w.y ?? ear[1], z]; }
      }
    } else if (w.kind === 'lava' && w.y !== undefined) {
      let x = ear[0], z = ear[2];
      if (w.area) { x = Math.max(w.area[0], Math.min(w.area[2], x)); z = Math.max(w.area[1], Math.min(w.area[3], z)); }
      else if (w.disc) { const dx = x - w.disc[0], dz = z - w.disc[1], d = Math.hypot(dx, dz); if (d > w.disc[2]) { x = w.disc[0] + dx / d * w.disc[2]; z = w.disc[1] + dz / d * w.disc[2]; } }
      else if (!waterOver([w], x, z)) return;
      pos = [x, w.y, z];
    }
    if (pos) out.push({ id: 'w' + i, name, o: { pos, scale: 1 } });
  });
  return out;
}
