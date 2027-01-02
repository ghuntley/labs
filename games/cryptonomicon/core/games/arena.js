// Third-person action on a set's floor plan: fighting, sneaking, escaping,
// searching. The simulation knows nothing about rendering.
import { Mission, pct } from '../mission.js';
import { T, FEEL } from '../tuning.js';
import { clamp, damp, dampAngle, wrapAngle } from '../util.js';
import { collide, blocked, Nav } from '../nav.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const RAD = Math.PI / 180;

// A plain walled yard, used when no set is supplied (tests).
export function yard(w = 24, d = 26) {
  const set = { bounds: { x0: -w, x1: w, z0: -d, z1: d }, cols: [], spawn: { x: 0, z: d - 3, yaw: Math.PI }, height: () => 0 };
  for (let i = 0; i < 10; i++) set.cols.push({ x: ((i * 37) % 40) - 20, z: ((i * 23) % 36) - 20, hw: 1.2, hd: 0.6, c: 1, s: 0, low: i % 2 === 0 });
  set.nav = new Nav(set); return set;
}

// Movement shared by exploring and fighting.
export function walker(x, z, yaw = 0) { return { x, z, yaw, vx: 0, vz: 0, speed: 0 }; }
export function walk(set, p, mx, mz, top, dt, face) {
  const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const tx = mx * top, tz = mz * top, moving = l > 0.05;
  const rate = top / (moving ? T.accelS : T.stopS) * dt * (moving && tx * p.vx + tz * p.vz < 0 ? 2 : 1);
  const dx = tx - p.vx, dz = tz - p.vz, dl = Math.hypot(dx, dz);
  if (dl <= rate) { p.vx = tx; p.vz = tz; } else { p.vx += dx / dl * rate; p.vz += dz / dl * rate; }
  const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; collide(set, p, T.bodyRadiusM);
  if (dt > 0) p.speed = damp(p.speed, Math.hypot(p.x - ox, p.z - oz) / dt, 20, dt);
  if (face !== undefined && face !== null) p.yaw = dampAngle(p.yaw, face, T.turnPerS * 1.5, dt);
  else if (moving) p.yaw = dampAngle(p.yaw, Math.atan2(mx, mz), T.turnPerS, dt);
}

// ---------------------------------------------------------------- scenarios
// set: where it plays when that differs from the scene. foe/ally: cast types.
const F = (o) => o;
export const FIELD = {
  'assault:raider': F({ title: 'The last headland', foe: 'jsoldier', ally: 'raider', waves: [3, 4], gun: 'tommy', goal: 'Take the cove' }),
  'assault:cove': F({ title: 'Across the mudflat', foe: 'jsoldier', ally: 'raider', waves: [3, 3, 4], gun: 'tommy', goal: 'Reach the cliff', blasts: 5 }),
  'assault:ledge': F({ title: 'Ambush on the ledge', foe: 'rival', ally: 'jsoldier', waves: [3, 4], gun: 'pistol', rushers: 0.6, goal: 'Clear the ledge' }),
  'assault:street': F({ title: 'Block by block', foe: 'jsoldier', ally: 'huk', waves: [3, 4, 4], gun: 'tommy', goal: 'Push on to Malate', blasts: 6 }),
  'assault:ruins': F({ title: 'Through Intramuros', foe: 'jsoldier', ally: 'soldier', waves: [4, 4, 5], gun: 'tommy', goal: 'Reach St. Agustin', blasts: 6 }),
  'hold:vickers': F({ title: 'The Vickers', foe: 'german', ally: 'raider', waves: [4, 5, 5], gun: 'tommy', heavy: true, goal: 'Hold the crossroads' }),
  'hold:ambush': F({ title: 'Ambush', foe: 'german', ally: 'huk', waves: [3, 4, 5], gun: 'tommy', goal: 'Hold your ground' }),
  'brawl:brawl': F({ title: 'Street brawl', set: ['shanghai'], foe: 'jsoldier', waves: [2, 3], melee: true, goal: 'Put them down' }),
  'brawl:duel': F({ title: 'Judo on deck', foe: 'marine', waves: [1], melee: true, boss: true, goal: 'Throw Sergeant Frick' }),
  'stealth:creep': F({ title: 'Unseen', foe: 'rival', guards: 3, tasks: 0, goal: 'Reach the village unseen', sneak: true }),
  'stealth:airfield': F({ title: 'Stowaway', set: ['road', { kind: 'airfield', night: true }], foe: 'soldier', guards: 4, tasks: 0, goal: 'Reach the bomber unseen', sneak: true }),
  'stealth:stickers': F({ title: 'I shall return', foe: 'jsoldier', guards: 3, tasks: 3, prop: 'truck', verb: 'Slap on a sticker', goal: 'Mark the trucks unseen', sneak: true }),
  'escape:bombard': F({ title: 'Battleship Row', set: ['deck', { look: 'smoke', burn: true }], tasks: 3, prop: 'hatch', verb: 'Open the hatch', blasts: 1.6, goal: 'Open the hatches and get clear' }),
  'escape:crawl': F({ title: 'Above the tide line', tasks: 1, prop: 'mcrate', verb: 'Take the kit', blasts: 2.6, slow: 0.6, goal: 'Get above the tide line' }),
  'escape:lizard': F({ title: 'The lizard', tasks: 3, prop: 'flag', verb: 'Reach the marker', chaser: 'lizard', goal: 'Outrun the lizard' }),
  'escape:ski': F({ title: 'East to Sweden', tasks: 4, prop: 'flag', verb: 'Checkpoint', blasts: 3, ally: 'raider', fast: 1.25, goal: 'Lead the detachment east' }),
  'escape:sub': F({ title: 'Back to the hatch', tasks: 2, prop: 'valve', verb: 'Shut the valve', blasts: 2.2, steam: true, goal: 'Get back to the hatch' }),
  'plant:stage': F({ title: 'A lived-in outpost', tasks: 5, prop: 'papers', verb: 'Scatter evidence', time: 75, goal: 'Dress the site' }),
  'plant:ransack': F({ title: 'A panicked crew', tasks: 5, prop: 'mcrate', verb: 'Break open the crate', time: 70, goal: 'Ransack the hold' }),
};
export const HUNT = {
  'search:glow': F({ title: 'A false sunrise', set: ['forest', { kind: 'night' }], n: 3, seq: true, sense: 'glow', prop: 'flag', last: 'campfire', verb: 'Follow the glow', goal: 'Follow the glow' }),
  'search:silver': F({ title: 'Alan\'s silver', n: 2, sense: 'metal', hidden: true, prop: 'cache', hold: 'detector', verb: 'Dig', goal: 'Find the buried silver' }),
  'search:crates': F({ title: 'Stencil numbers', n: 4, decoys: 5, sense: 'look', prop: 'mcrate', verb: 'Check the stencil', goal: 'Find the right crates' }),
  'search:bury': F({ title: 'Burying the codebooks', n: 1, sense: 'metal', hidden: true, prop: 'trunk', hold: 'shovel', verb: 'Bury the trunk', goal: 'Find firm, dry ground' }),
  'search:cabin': F({ title: 'The skipper\'s cabin', n: 4, sense: 'look', prop: 'papers', last: 'safe', verb: 'Bag the papers', goal: 'Gather the papers' }),
  'search:meteor': F({ title: 'Seven seconds of sound', n: 3, seq: true, sense: 'sound', prop: 'flag', verb: 'Take a bearing', goal: 'Fix the crash site' }),
  'search:hacksaw': F({ title: 'A hacksaw in the dark', n: 3, seq: true, sense: 'sound', hidden: true, prop: 'lantern', verb: 'Listen', goal: 'Follow the sound' }),
  'search:salvage': F({ title: 'Salvage', n: 5, sense: 'look', prop: 'case', verb: 'Salvage', goal: 'Salvage what is left' }),
  'search:mines': F({ title: 'Slowly now', n: 4, seq: true, sense: 'metal', mines: 14, prop: 'flag', hold: 'detector', verb: 'Mark safe ground', goal: 'Probe a safe path' }),
  'forage:forage': F({ title: 'Foraging', n: 6, decoys: 4, sense: 'look', prop: 'coconut', verb: 'Gather', time: 100, goal: 'Gather food, avoid the poisonous kind' }),
  'survey:gps': F({ title: 'GPS survey', n: 4, seq: true, sense: 'gps', prop: 'flag', hold: 'gps', verb: 'Record fix', goal: 'Record the fixes' }),
  'survey:hoard': F({ title: 'The coordinates', set: ['jungle', { kind: 'hoard', night: true }], n: 4, seq: true, sense: 'gps', prop: 'flag', last: 'goldcrate', hold: 'gps', verb: 'Check position', goal: 'Follow the GPS' }),
  'survey:transit': F({ title: 'Surveying Calvary', n: 3, seq: true, sense: 'gps', prop: 'tripod', verb: 'Sight the transit', goal: 'Fix the survey stations' }),
  'survey:spot': F({ title: 'Lines of position', n: 3, seq: true, sense: 'gps', prop: 'tripod', hold: 'gps', verb: 'Take a fix', goal: 'Take three fixes' }),
  'dive:rov': F({ title: 'Down the buoy line', set: ['dive'], n: 4, seq: true, sense: 'gps', prop: 'buoy', rov: true, verb: 'Scan', goal: 'Follow the line down' }),
  'dive:hatch': F({ title: 'Circling the hull', n: 4, sense: 'metal', hidden: true, prop: 'goldbar', last: 'hatch', verb: 'Inspect', goal: 'Find the hatch' }),
};
export const scenario = d => (d.mode === 'field' ? FIELD : HUNT)[`${d.kind}:${d.arg}`];
// Where a 3D mission is played.
export function arenaFor(d, scene, era) {
  const s = scenario(d) || {}; let [set, v = {}] = s.set || [scene.set, { ...scene.v }];
  if (set === 'deck' && v.kind === 'uboat') { set = 'beach'; v = {}; }
  if (d.mode === 'field' && d.kind === 'hold' && scene.set === 'ruins') return { set, v, era, seed: scene.seed, arena: true, over: { foe: 'jsoldier', ally: 'huk' } };
  if (d.mode === 'field' && d.arg === 'ambush') return { set, v: { ...v, look: 'dusk' }, era, seed: scene.seed, arena: true, over: { ally: 'tommy' } };
  if (d.arg === 'crates' && d.ch === 94) return { set, v, era, seed: scene.seed, arena: true, over: { n: 5, decoys: 0, prop: 'goldcrate', title: 'Gertrude\'s bilge', verb: 'Recover the crate', goal: 'Recover the five crates' } };
  if (d.arg === 'forage' && set === 'estate') { set = 'forest'; v = { kind: 'autumn' }; }
  return { set, v, era, seed: scene.seed, arena: true };
}

export class Arena extends Mission {
  constructor(d, o = {}) {
    super(d, o); this.view = 'arena';
    this.S = { ...(o.scenario || scenario(d)), ...(o.over || {}) }; const S = this.S;
    this.set = o.set || yard(); this.nav = this.set.nav || (this.set.nav = new Nav(this.set));
    this.title = S.title; this.goal = S.goal; this.hunt = d.mode === 'hunt';
    const sp = this.set.spawn; this.p = Object.assign(walker(sp.x, sp.z, sp.yaw ?? Math.PI), { hp: T.hp, mercy: 1, roll: 0, rollCd: 0, fireCd: 0, ammo: T.magSize, reload: 0, nade: 0, combo: 0, comboT: 0, calm: 0, buf: null, use: 0, sneak: false, aim: 0 });
    this.melee = !!S.melee; this.armed = !!(S.gun || S.melee); this.gun = S.gun;
    if (S.heavy) { this.mag = 60; this.p.ammo = 60; } else this.mag = T.magSize;
    this.foes = []; this.allies = []; this.items = []; this.blasts = []; this.nades = []; this.mines = [];
    this.kills = 0; this.wave = -1; this.waveT = 1.5; this.blastT = 3; this.alert = 0; this.done = 0; this.uid = 1; this.stop = 0; this.exit = null;
    this.pressure = (this.easy ? 0.55 : 1) * (FEEL.adaptive ? Math.max(0.7, 1 - (o.attempt || 0) * 0.1) : 1);
    this.time = S.time ? S.time * (this.easy ? 1.5 : 1) : 0;
    const B = this.set.bounds; this.small = (B.x1 - B.x0) < 12; this.far = { x: (B.x0 + B.x1) / 2, z: B.z0 + 3 };
    this.setup();
  }
  get scale() { const B = this.set.bounds; return clamp(Math.min(B.x1 - B.x0, B.z1 - B.z0) / 40, 0.35, 1); }

  setup() {
    const S = this.S, r = this.r, B = this.set.bounds;
    const n = S.n || S.tasks || 0;
    if (n) {
      let pts = this.nav.spread(n + (S.decoys || 0), r, { maxD: 30, margin: 1.2, filter: p => D(p, this.p) > 8 * this.scale });
      if (S.seq || S.chaser || S.fast) pts.sort((a, b) => b.z - a.z);
      pts.forEach((p, i) => { const decoy = i >= n; this.items.push({ id: this.uid++, ...p, decoy, prop: !decoy && i === n - 1 && S.last ? S.last : S.prop, hidden: !!S.hidden, done: false, tag: decoy ? r.int(100, 999) : 0 }); });
      r.shuffle(this.items); if (S.seq || S.chaser || S.fast) this.items.sort((a, b) => b.z - a.z);
      this.items.forEach((it, i) => { it.n = i; if (!it.decoy) it.tag = 2700 + r.int(1, 99); });
      if (S.last) { const real = this.items.filter(i => !i.decoy); real.forEach((it, i) => it.prop = i === real.length - 1 ? S.last : S.prop); }
    }
    this.need = n;
    if (S.mines) for (const p of this.nav.spread(S.mines, r, { avoid: this.items, maxD: 12, filter: p => D(p, this.p) > 6 })) this.mines.push({ ...p, seen: false });
    if (!this.hunt && !S.waves && !(S.sneak && n)) this.exit = { ...this.nav.snap(this.far.x, this.far.z), open: !n };
    if (S.chaser) { const q = this.nav.snap(B.x0 + 4, B.z0 + 6); this.chaser = { ...walker(q.x, q.z), kind: S.chaser, st: 'stalk', t: 3 }; }
    this.flip = r.int(0, 1); this.strikes = T.strikes + (this.easy ? 2 : 0);
    for (let i = 0; i < (S.guards || 0); i++) {
      // each guard walks one half of the ground, leaving the other half open
      const z = B.z1 - (B.z1 - B.z0) * (0.35 + 0.45 * i / Math.max(1, S.guards - 1)), side = (i + this.flip) % 2 ? 1 : -1, W = (B.x1 - B.x0) / 2, cx = (B.x0 + B.x1) / 2;
      const a = this.nav.snap(cx + side * W * 0.15, z + r.range(-3, 3)), b = this.nav.snap(cx + side * W * 0.8, z + r.range(-5, 5));
      const f = this.spawnFoe(i % 2 ? b : a, 'guard'); f.route = [a, b]; f.leg = i % 2 ? 0 : 1;
    }
    if (S.guards && n) { // keep objectives clear of the patrol lines
      const clear = q => Math.min(...this.foes.map(({ route: [a, b] }) => { const vx = b.x - a.x, vz = b.z - a.z, k = clamp(((q.x - a.x) * vx + (q.z - a.z) * vz) / (vx * vx + vz * vz || 1), 0, 1); return Math.hypot(q.x - a.x - vx * k, q.z - a.z - vz * k); }));
      this.nav.spread(n, r, { maxD: 30, margin: 1.2, filter: p => D(p, this.p) > 8 * this.scale && clear(p) > 8 }).forEach((q, i) => Object.assign(this.items[i], q));
    }
    if (S.ally) for (let i = 0; i < 2; i++) { const q = this.nav.snap(this.p.x + (i ? 3.5 : -3.5), this.p.z - 2); this.allies.push({ ...walker(q.x, q.z, this.p.yaw), id: this.uid++, look: S.ally, cd: r.range(1, 2), side: i ? 1 : -1 }); }
    this.help = this.hunt ? ({ metal: 'Watch the signal meter and listen for the tone. It climbs as you close in.', gps: 'Follow the bearing and distance on your receiver.', sound: 'Turn until the sound is loudest, then follow it.', glow: 'Head toward the glow.', look: S.decoys ? (S.prop === 'mcrate' ? 'Read the stencils. Only crates numbered in the 2700s are yours.' : 'Gather the tall green fruit. The flat red kind is poisonous.') : 'Search the area for everything that glints.' })[S.sense]
      : S.melee ? 'Strike to attack and roll clear when an opponent winds up. The third blow in a chain staggers them.'
      : S.sneak ? 'Stay out of the guards\' cones of sight. Sneak to be harder to spot. Being seen three times raises the alarm.'
      : S.waves ? (this.kind === 'hold' ? 'Hold your ground against every wave.' : 'Clear each group, then push forward to the exit.')
      : S.chaser ? 'Keep moving. Roll aside when the lizard charges.' : S.blasts ? 'Keep clear of the marked ground before it is hit.' : 'Work quickly before time runs out.';
    if (S.mines) this.help = 'The detector warns of buried mines. Give them a wide berth and mark each safe point.';
  }

  spawnFoe(q, kind) {
    const S = this.S, r = this.r;
    kind ||= this.melee ? 'brawler' : r() < (S.rushers ?? 0.2) ? 'rusher' : r() < 0.2 ? 'heavy' : 'rifle';
    const hp = (S.boss ? 420 : { brawler: 80, rusher: 60, heavy: 180, rifle: T.foeHp, guard: 60 }[kind]) * (this.easy ? 0.75 : 1);
    const f = { ...walker(q.x, q.z, ang(q, this.p)), id: this.uid++, kind, look: S.foe, hp, max: hp, st: 'move', t: 0, cd: r.range(1, 2.5), shots: 0, seen: 0, strafe: r.pick([-1, 1]), boss: !!S.boss, aware: 0, kx: 0, kz: 0 };
    this.foes.push(f); return f;
  }
  nextWave() {
    const S = this.S; this.wave++;
    if (this.wave >= S.waves.length) { if (this.kind === 'assault') { this.exit = { ...this.nav.snap(this.far.x, this.far.z + 2), open: true }; this.emit('objective', { text: S.goal }); } else this.finish(); return; }
    const n = Math.max(1, Math.round(S.waves[this.wave] * (this.easy ? 0.7 : 1))), B = this.set.bounds;
    const hold = this.kind === 'hold', depth = hold || this.melee ? 0.3 : 0.45 - this.wave * 0.12;
    const pts = this.nav.spread(n, this.r, { from: this.p, maxD: 8, filter: p => D(p, this.p) > (this.melee ? 7 : 14) * this.scale && (this.melee || hold || p.z < B.z0 + (B.z1 - B.z0) * (depth + 0.25)) });
    for (const q of pts) this.spawnFoe(q);
    this.emit('wave', { n: this.wave + 1, of: S.waves.length });
  }
  finish() { this.bonus += Math.round(this.p.hp * 2) + Math.round(this.time * 3); this.win(); }

  get live() { return this.foes.filter(f => f.hp > 0); }
  get active() { const l = this.items.filter(i => !i.done); return this.S.seq || this.S.chaser || this.S.fast ? l.slice(0, 1) : l; }
  get progress() {
    if (this.status === 'won') return 1;
    if (this.S.waves) { const tot = this.S.waves.reduce((a, b) => a + b, 0); return Math.min(0.99, pct(this.kills, tot)); }
    if (this.need) return pct(this.done, this.need + (this.exit ? 1 : 0));
    return this.exit ? clamp(1 - D(this.p, this.exit) / (this.d0 ||= D(this.p, this.exit) || 1), 0, 1) : 0;
  }
  // nearest thing worth heading for
  get target() {
    let best = null, bd = 1e9;
    for (const i of this.active) { if (i.decoy) continue; const d = D(i, this.p); if (d < bd) { bd = d; best = i; } }
    return best || (this.exit?.open ? this.exit : null);
  }
  get signal() {
    if (this.mines.length) { let d = 1e9; for (const m of this.mines) d = Math.min(d, D(m, this.p)); return clamp(1 - d / 7, 0, 1); }
    const t = this.target; return t ? clamp(1 - D(t, this.p) / (T.senseM * Math.max(0.5, this.scale)), 0, 1) : 0;
  }
  get near() { let best = null, bd = T.findM; for (const i of this.active) { const d = D(i, this.p); if (d < bd) { bd = d; best = i; } } return best; }

  hurt(n, why, from) {
    const p = this.p; if (this.over || this.o.god) return false;
    if ((FEEL.mercy && p.mercy > 0) || (p.roll > T.rollS - T.rollSafeS)) { if (p.roll > 0 && !p.dodged) { p.dodged = true; this.bonus += 20; this.emit('dodge'); } return false; }
    n *= this.pressure; if (FEEL.lastStand && p.hp < T.hp * T.lastStandFrac) n *= T.lastStandMul;
    if (p.hp > 30 && n >= p.hp) n = p.hp - 5; // never from healthy to dead in one blow
    p.hp = Math.max(0, p.hp - n); p.mercy = T.mercyS; p.calm = 0; p.use = 0;
    this.emit('hurt', { n, x: from?.x, z: from?.z });
    if (p.hp <= 0) this.lose(why);
    return true;
  }
  damage(f, n, from = this.p, mine = true) {
    if (f.hp <= 0) return;
    f.hp -= n; const a = ang(from, f), k = (f.boss || f.kind === 'heavy' ? 0.3 : 1) * T.knockM * 6; f.kx = Math.sin(a) * k; f.kz = Math.cos(a) * k;
    if (f.st === 'wind' && !f.boss && f.kind !== 'heavy' && this.melee) { f.st = 'stun'; f.t = 0.35; }
    this.emit('hit', { id: f.id, x: f.x, z: f.z, n, mine });
    if (f.hp <= 0) { f.hp = 0; f.st = 'down'; f.t = 0; this.kills++; if (mine) this.bonus += T.ptsKill; this.emit('kill', { id: f.id, x: f.x, z: f.z, last: !this.live.length && this.wave === (this.S.waves?.length ?? 0) - 1 }); this.onKill?.(f); }
  }

  // input: {mx, mz (world), aim (yaw), fire, fireP, rollP, use, useP, altP, sprint, sneak}
  tick(dt, I) {
    const p = this.p, S = this.S;
    if (this.time) { this.time -= dt; if (this.time <= 0) { this.time = 0; return this.lose('Time ran out.'); } }
    p.mercy -= dt; p.rollCd -= dt; p.fireCd -= dt; p.nade -= dt; p.comboT -= dt; p.calm += dt; p.aim -= dt;
    if (FEEL.regen && p.calm > T.regenDelayS && p.hp < T.hp) p.hp = Math.min(T.hp, p.hp + T.regenPerS * dt * (this.easy ? 2 : 1));
    if (p.buf && (p.buf.t -= dt) <= 0) p.buf = null;
    const press = (k, on) => { if (on) p.buf = { k, t: FEEL.buffer ? T.bufferS : 1e-4 }; return p.buf?.k === k; };
    const wantRoll = press('roll', I.rollP), wantFire = press('fire', I.fireP), wantAlt = press('alt', I.altP);
    if (I.altP && FEEL.buffer && p.roll > 0) p.buf.t = Math.max(p.buf.t, p.roll + 0.05); // a throw asked for mid-roll leaves as the roll ends
    const mx = I.mx || 0, mz = I.mz || 0; p.sneak = !!I.sneak && !!S.sneak;

    // rolling
    if (wantRoll && p.rollCd <= 0 && p.roll <= 0) {
      p.buf = null; p.roll = T.rollS; p.rollCd = T.rollCooldownS; p.dodged = false; p.use = 0;
      p.ra = Math.hypot(mx, mz) > 0.1 ? Math.atan2(mx, mz) : p.yaw; p.yaw = p.ra; this.emit('roll');
    }
    let top = (S.slow || 1) * (S.fast || 1) * (this.set.swim ? T.swimMps : p.sneak ? T.sneakMps : I.sprint ? T.sprintMps : T.runMps);
    if (p.carry) top *= 0.8;
    if (p.roll > 0) { p.roll -= dt; p.vx = Math.sin(p.ra) * T.rollMps; p.vz = Math.cos(p.ra) * T.rollMps; p.x += p.vx * dt; p.z += p.vz * dt; collide(this.set, p, T.bodyRadiusM); p.speed = T.rollMps; if (p.roll <= 0) { p.vx *= 0.5; p.vz *= 0.5; } }
    else {
      const using = p.use > 0 && Math.hypot(mx, mz) < 0.3;
      const face = this.armed && p.aim > 0 ? (p.faceA ?? I.aim) : null;
      walk(this.set, p, mx, mz, using ? 0 : top * (p.aim > 0 && !this.melee ? 0.7 : 1), dt, face);
    }

    // attacking
    if (this.armed && p.roll <= 0) {
      const aim = I.aim ?? p.yaw;
      if (this.melee) { if ((wantFire || I.fire) && p.fireCd <= 0) { p.buf = null; this.strike(Math.hypot(mx, mz) > 0.1 ? Math.atan2(mx, mz) : aim); } }
      else {
        if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) { p.ammo = this.mag; this.emit('reloaded'); } }
        else if ((I.fire || wantFire) && p.fireCd <= 0) { if (p.buf?.k === 'fire') p.buf = null; this.shoot(aim, I.assist); }
        if (I.reloadP && p.reload <= 0 && p.ammo < this.mag) this.startReload();
      }
      if (wantAlt) { p.buf = null; if (p.nade <= 0) this.special(aim); else this.deny(); }
    }

    // using things
    const it = this.near;
    if (it && (I.use || I.useP || (I.fireP && !this.armed) || (I.fire && !this.armed) || it.touch)) {
      if (p.using !== it) { p.using = it; p.use = 0; this.emit('use', { id: it.id }); }
      p.use += dt / (it.hold ?? (this.hunt ? (S.hidden || S.sense === 'gps' ? T.digS : 0.35) : S.chaser || S.fast ? 0.05 : T.useS));
      p.yaw = dampAngle(p.yaw, ang(p, it), 10, dt);
      if (p.use >= 1) { p.use = 0; p.using = null; this.collect(it); }
    } else { if (I.useP && !it && !this.armed) this.deny(); p.use = Math.max(0, p.use - dt * 2); if (!p.use) p.using = null; }
    if (this.over) return;

    for (const i of this.items) if (i.hidden && !i.done && D(i, p) < T.revealM && this.active.includes(i)) { i.hidden = false; this.emit('reveal', { id: i.id, x: i.x, z: i.z }); }
    for (const m of this.mines) {
      const d = D(m, p); if (d < 5 && !m.seen) { m.seen = true; this.emit('mine', { x: m.x, z: m.z }); }
      if (d < 0.9 && !m.gone) { m.gone = true; this.emit('blast', { x: m.x, z: m.z, r: 3 }); p.mercy = 0; this.hurt(45, 'You stepped on a buried mine.', m); }
    }
    if (this.mines.length) this.mines = this.mines.filter(m => !m.gone);

    this.tickFoes(dt, I); this.tickAllies(dt); this.tickHazards(dt); this.extra?.(dt, I);
    if (this.over) return;

    if (S.waves && !this.live.length && this.wave < S.waves.length) { this.waveT -= dt; if (this.waveT <= 0) { this.waveT = 2; this.nextWave(); } }
    if (this.exit?.open && D(p, this.exit) < 2.5) this.finish();
  }
  collect(it) {
    it.done = true;
    if (it.decoy) { this.mistakes++; this.emit('decoy', { id: it.id, x: it.x, z: it.z }); if (this.time) this.time = Math.max(1, this.time - 5); return; }
    this.done++; this.bonus += 25; this.safe = { x: this.p.x, z: this.p.z }; this.idle = 0; this.emit('collect', { id: it.id, x: it.x, z: it.z, n: this.done, of: this.need });
    if (this.done >= this.need) { if (this.exit) { this.exit.open = true; this.emit('objective', { text: 'Get clear' }); } else this.finish(); }
  }
  startReload() { this.p.reload = T.reloadS; this.emit('reload'); }
  pick(aim, cone, range) {
    let best = null, bs = 1e9;
    for (const f of this.foes) {
      if (f.hp <= 0) continue; const d = D(f, this.p); if (d > range) continue;
      const off = Math.abs(wrapAngle(ang(this.p, f) - aim)); if (off > cone && d > 1.5) continue;
      if (!this.melee && blocked(this.set, this.p.x, this.p.z, f.x, f.z)) continue;
      const s = off * 20 + d * 0.5; if (s < bs) { bs = s; best = f; }
    }
    return best;
  }
  shoot(aim, assist) {
    const p = this.p, cone = (FEEL.aimAssist ? (assist ? 40 : T.aimAssistDeg) : T.aimConeDeg * 0.5) * RAD;
    const f = this.pick(aim, cone, T.shotRangeM), a = f ? ang(p, f) : aim;
    p.faceA = a; p.aim = 0.6; p.yaw = dampAngle(p.yaw, a, 40, 0.05); p.fireCd = T.fireGapS * (this.gun === 'tommy' ? (this.S.heavy ? 0.6 : 0.75) : 1.8); p.ammo--;
    const d = f ? D(p, f) : T.shotRangeM;
    this.emit('shot', { x: p.x, z: p.z, tx: p.x + Math.sin(a) * d, tz: p.z + Math.cos(a) * d, mine: true, hit: !!f });
    if (f) this.damage(f, T.shotDamage * (this.gun === 'tommy' ? 0.8 : 1.5));
    if (p.ammo <= 0) this.startReload();
  }
  strike(aim) {
    const p = this.p, f = this.pick(aim, (FEEL.magnet ? 100 : T.magnetDeg) * RAD, FEEL.magnet ? T.magnetM : T.strikeReachM);
    p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0; p.comboT = T.comboWindowS; p.fireCd = T.strikeGapS * (p.combo === 2 ? 1.5 : 1);
    if (f) { const a = ang(p, f), d = D(p, f); p.faceA = a; p.yaw = a; p.aim = 0.4; if (d > 1.2) { const s = Math.min(d - 1.1, 1.6); p.x += Math.sin(a) * s; p.z += Math.cos(a) * s; collide(this.set, p); } }
    this.emit('strike', { n: p.combo, hit: !!f });
    if (f) { this.damage(f, T.strikeDamage * (p.combo === 2 ? 1.8 : 1)); if (p.combo === 2 && f.hp > 0) { f.st = 'stun'; f.t = f.boss ? 0.5 : 0.9; } }
  }
  special(aim) {
    const p = this.p; p.nade = T.grenadeGapS;
    if (this.melee) { // judo throw
      const f = this.pick(aim, Math.PI, 3.5); if (!f) { p.nade = 0; return this.deny(); }
      p.yaw = p.faceA = ang(p, f); p.aim = 0.5; this.emit('throw', { id: f.id }); this.damage(f, 50); if (f.hp > 0) { f.st = 'stun'; f.t = 1.4; } p.nade = 3; return;
    }
    const f = this.pick(aim, 0.6, 25), d = f ? D(p, f) : 14, a = f ? ang(p, f) : aim;
    this.nades.push({ x: p.x, z: p.z, tx: p.x + Math.sin(a) * d, tz: p.z + Math.cos(a) * d, t: 0 }); this.emit('lob');
  }

  tickFoes(dt, I) {
    const p = this.p;
    let tokens = this.foes.filter(f => f.hp > 0 && f.st === 'wind').length;
    const maxTok = FEEL.tokens ? (p.hp < 35 || this.easy ? 1 : T.attackTokens) : 99;
    for (const f of this.foes) {
      f.t -= dt;
      if (f.kx || f.kz) { f.x += f.kx * dt; f.z += f.kz * dt; collide(this.set, f); f.kx = damp(f.kx, 0, 10, dt); f.kz = damp(f.kz, 0, 10, dt); }
      if (f.hp <= 0) { f.gone = (f.gone || 0) + dt; continue; }
      const d = D(f, p), a = ang(f, p);
      if (f.kind === 'guard') { this.guard(f, dt, d, a); continue; }
      const close = f.kind === 'brawler' || f.kind === 'rusher';
      const onScreen = I.aim === undefined || Math.abs(wrapAngle(ang(p, f) - (I.cam ?? I.aim))) < 1.1 || d < 6;
      f.seen = onScreen ? f.seen + dt : 0;
      if (f.st === 'stun') { walk(this.set, f, 0, 0, 1, dt); if (f.t <= 0) { f.st = 'move'; f.cd = 0.6; } continue; }
      if (f.st === 'wind') {
        walk(this.set, f, 0, 0, 1, dt, a);
        if (f.t <= 0) {
          f.st = 'move'; f.cd = T.foeGapS * this.r.range(0.7, 1.4) * (f.boss ? 0.6 : 1) / Math.max(0.6, this.pressure); f.shots++;
          if (close) { this.emit('swing', { id: f.id }); if (d < T.meleeReachM + 0.5) this.hurt(T.meleeDamage * (f.boss ? 1.4 : 1), f.boss ? 'Sergeant Frick got the better of you.' : 'You were overwhelmed.', f); }
          else {
            const grace = FEEL.graceShots && f.shots <= (this.kills ? 1 : T.foeGraceShots);
            const moving = p.speed > 3 ? 0.6 : 1, hit = !grace && !blocked(this.set, f.x, f.z, p.x, p.z) && this.r() < T.foeAccuracy * moving;
            const miss = hit ? 0 : this.r.range(1, 2.5) * this.r.pick([-1, 1]);
            this.emit('shot', { id: f.id, x: f.x, z: f.z, tx: p.x + Math.cos(a) * miss, tz: p.z - Math.sin(a) * miss, hit });
            if (hit) this.hurt(T.foeDamage * (f.kind === 'heavy' ? 1.5 : 1), 'Enemy fire cut you down.', f);
          }
        }
        continue;
      }
      f.cd -= dt;
      const los = close || !blocked(this.set, f.x, f.z, p.x, p.z), want = close ? 1.5 : (f.kind === 'heavy' ? 10 : 13) * Math.max(0.6, this.scale);
      let mx = 0, mz = 0, sp = T.foeMps * (close ? 1.25 : 1) * (f.kind === 'heavy' ? 0.7 : 1);
      if (d > want || !los) { const w = this.toward(f, p, dt); mx = w.x; mz = w.z; }
      else if (!close) { mx = Math.cos(a) * f.strafe; mz = -Math.sin(a) * f.strafe; sp *= 0.4; if (this.r() < dt * 0.5) f.strafe *= -1; if (d < 5) { mx -= Math.sin(a); mz -= Math.cos(a); } }
      for (const o of this.foes) if (o !== f && o.hp > 0) { const e = D(o, f); if (e < 1.2 && e > 0.01) { mx += (f.x - o.x) / e; mz += (f.z - o.z) / e; } }
      walk(this.set, f, mx, mz, sp, dt, d < want * 1.5 ? a : null);
      if (f.cd <= 0 && tokens < maxTok && los && d < (close ? T.meleeReachM : T.foeRangeM) && (f.seen > T.onScreenGraceS || close || f.cd < -3)) {
        f.st = 'wind'; f.t = f.wind = (close ? T.meleeWindupS : T.foeWindupS) * (this.easy ? 1.3 : 1); tokens++; this.emit('wind', { id: f.id, x: f.x, z: f.z });
      }
    }
    if (this.foes.length > 24) this.foes = this.foes.filter(f => !(f.gone > 8));
  }
  toward(f, t, dt) {
    f.navT = (f.navT || 0) - dt;
    if (f.navT <= 0 || !f.path) { f.navT = 0.8 + this.r() * 0.4; f.path = this.nav.path(f, t); }
    while (f.path.length > 1 && D(f, f.path[0]) < 0.6) f.path.shift();
    const w = f.path.length > 1 ? f.path[0] : t, a = ang(f, w); return { x: Math.sin(a), z: Math.cos(a) };
  }
  sees(f, d, a) {
    const p = this.p, range = T.sightM * (p.sneak ? T.sneakSightMul : 1) * (this.easy ? 0.8 : 1);
    if (d < (p.sneak ? 1.5 : T.hearM) * (p.speed > 0.5 || d < 1.5 ? 1 : 0.5)) return !blocked(this.set, f.x, f.z, p.x, p.z);
    return d < range && Math.abs(wrapAngle(a - f.yaw)) < T.sightDeg * RAD / 2 && !blocked(this.set, f.x, f.z, p.x, p.z);
  }
  guard(f, dt, d, a) {
    const see = this.sees(f, d, a);
    if (see) { f.aware = Math.min(1, f.aware + dt * T.alertPerS * (1.6 - d / T.sightM) * this.pressure + (d < 2 ? dt * 2 : 0)); f.last = { x: this.p.x, z: this.p.z }; }
    else f.aware = Math.max(0, f.aware - dt * T.calmPerS);
    if (f.aware > 0.25 && f.last) {
      if (!f.sus) { f.sus = true; this.emit('suspect', { id: f.id }); }
      const w = D(f, f.last) > 1.5 && f.aware > 0.6 ? this.toward(f, f.last, dt) : { x: 0, z: 0 };
      walk(this.set, f, w.x, w.z, 2.2, dt, ang(f, f.last));
    } else {
      f.sus = false; const t = f.route[f.leg];
      if (f.wait > 0) { f.wait -= dt; walk(this.set, f, 0, 0, 1, dt); f.yaw += Math.sin(this.t + f.id) * dt * 0.8; }
      else if (D(f, t) < 1 || (f.legT = (f.legT || 0) + dt) > 20) { f.leg ^= 1; f.wait = 2; f.legT = 0; f.path = null; }
      else { const w = this.toward(f, t, dt); walk(this.set, f, w.x, w.z, 1.7, dt); }
    }
    this.alert = Math.max(0, ...this.foes.map(g => g.aware));
    if (f.aware >= 1 && !this.o.god) {
      this.strikes--; this.mistakes++; this.emit('spotted', { id: f.id, left: this.strikes });
      if (this.strikes <= 0) return this.lose('The guards raised the alarm.');
      // fall back to the last safe point
      const back = this.safe || this.set.spawn; Object.assign(this.p, { x: back.x, z: back.z, vx: 0, vz: 0, use: 0 });
      for (const g of this.foes) { g.aware = 0; g.sus = false; g.last = null; } this.alert = 0; if (this.bot) this.bot.path = null;
    }
  }
  tickAllies(dt) {
    for (const m of this.allies) {
      const p = this.p, home = { x: p.x + m.side * 4, z: p.z - 2.5 }, d = D(m, home);
      let tgt = null, td = 28; if (this.armed) for (const f of this.foes) if (f.hp > 0) { const e = D(f, m); if (e < td && !blocked(this.set, m.x, m.z, f.x, f.z)) { td = e; tgt = f; } }
      if (d > 2.5) { const w = this.toward(m, home, dt); walk(this.set, m, w.x, w.z, d > 8 ? 6 : 3.5, dt); } else walk(this.set, m, 0, 0, 3, dt, tgt ? ang(m, tgt) : null);
      m.cd -= dt; m.engaged = !!tgt;
      if (tgt && m.cd <= 0) { m.cd = this.r.range(1.2, 2.4); m.yaw = ang(m, tgt); this.emit('shot', { id: m.id, x: m.x, z: m.z, tx: tgt.x, tz: tgt.z, ally: true, hit: true }); this.damage(tgt, 12, m, false); }
    }
  }
  tickHazards(dt) {
    const S = this.S, p = this.p;
    for (const n of this.nades) { n.t += dt / T.grenadeFuseS; if (n.t >= 1) { this.emit('blast', { x: n.tx, z: n.tz, r: T.grenadeRadiusM, mine: true }); for (const f of this.foes) if (f.hp > 0 && Math.hypot(f.x - n.tx, f.z - n.tz) < T.grenadeRadiusM) this.damage(f, T.grenadeDamage, { x: n.tx, z: n.tz }); } }
    this.nades = this.nades.filter(n => n.t < 1);
    if (S.blasts && (!S.waves || this.live.length)) {
      this.blastT -= dt * (this.easy ? 0.7 : 1);
      if (this.blastT <= 0) {
        this.blastT = S.blasts * this.r.range(0.7, 1.3);
        const lead = this.r() < 0.6 ? 0.8 : 0, x = p.x + p.vx * lead + this.r.range(-2, 2) * (lead ? 0.5 : 3), z = p.z + p.vz * lead + this.r.range(-2, 2) * (lead ? 0.5 : 3);
        const b = { x, z, r: T.blastRadiusM * (this.small ? 0.6 : 1), t: T.blastWarnS, T: T.blastWarnS, id: this.uid++ }; this.blasts.push(b); this.emit('warn', b);
      }
    }
    for (const b of this.blasts) { b.t -= dt; if (b.t <= 0) { this.emit('blast', { x: b.x, z: b.z, r: b.r, steam: S.steam }); if (D(b, p) < b.r * 0.85) this.hurt(T.blastDamage, S.steam ? 'Scalding steam filled the compartment.' : 'You were caught in the blast.', b); } }
    this.blasts = this.blasts.filter(b => b.t > 0);
    const c = this.chaser;
    if (c) {
      c.t -= dt; const d = D(c, p), a = ang(c, p);
      if (c.st === 'stalk') { const w = this.toward(c, p, dt); walk(this.set, c, w.x, w.z, d > 16 ? 6 : 3.4, dt); if (c.t <= 0 && d < 14) { c.st = 'wind'; c.t = 0.8; this.emit('roar', { x: c.x, z: c.z }); } }
      else if (c.st === 'wind') { walk(this.set, c, 0, 0, 3, dt, a); if (c.t <= 0) { c.st = 'charge'; c.t = 1.1; c.dir = c.yaw; } }
      else if (c.st === 'charge') { walk(this.set, c, Math.sin(c.dir), Math.cos(c.dir), 12, dt, c.dir); if (d < 1.6 && this.hurt(25, 'The lizard ran you down.', c)) { c.st = 'rest'; c.t = 1.5; } else if (c.t <= 0) { c.st = 'rest'; c.t = 1.6; } }
      else { walk(this.set, c, 0, 0, 3, dt); if (c.t <= 0) { c.st = 'stalk'; c.t = this.r.range(1, 2.5); } }
    }
  }

  // ------------------------------------------------------------ autopilot
  auto(dt) {
    const p = this.p, I = { mx: 0, mz: 0, aim: p.yaw, cam: p.yaw, auto: true, assist: true };
    const b = this.bot ||= { x: 0, z: 0 }; b.x = p.x; b.z = p.z;
    const move = (t, stop = 0.4) => { if (!t || D(p, t) <= stop) return false; if (b.goal !== t && (!b.goal || D(b.goal, t) > 1)) { b.goal = t; b.path = null; } const w = this.toward(b, t, dt); I.mx = w.x; I.mz = w.z; return true; };
    for (const h of this.blasts) if (D(h, p) < h.r + 0.8) { const a = ang(h, p) + 0.3; I.mx = Math.sin(a); I.mz = Math.cos(a); I.sprint = true; if (h.t < 0.3) I.rollP = true; return I; }
    if (this.chaser && (this.chaser.st === 'charge' || (this.chaser.st === 'wind' && this.chaser.t < 0.15)) && D(this.chaser, p) < 8) { const a = this.chaser.yaw + Math.PI / 2; I.mx = Math.sin(a); I.mz = Math.cos(a); I.rollP = this.chaser.st === 'charge'; return I; }
    if (this.armed) {
      let f = null, fd = 1e9; for (const e of this.foes) if (e.hp > 0 && D(e, p) < fd) { fd = D(e, p); f = e; }
      if (f) {
        I.aim = I.cam = ang(p, f);
        const los = this.melee || !blocked(this.set, p.x, p.z, f.x, f.z);
        if (this.melee) { if (f.st === 'wind' && f.t < 0.15 && p.rollCd <= 0 && f.boss) { I.mx = Math.cos(I.aim); I.mz = -Math.sin(I.aim); I.rollP = true; return I; } if (!move(f, 1.8)) { I.fire = true; if (p.nade <= 0) I.altP = true; } }
        else { if (!los || fd > 20) move(f, 3); else { I.fire = true; const s = Math.sin(this.t * 0.8) > 0 ? 1 : -1; I.mx = Math.cos(I.aim) * s * 0.6; I.mz = -Math.sin(I.aim) * s * 0.6; if (p.nade <= 0 && fd > 6) I.altP = true; } }
        return I;
      }
    }
    const t = this.botTarget ? this.botTarget() : this.target;
    if (this.S.sneak && t) {
      I.sneak = true;
      // prefer an objective no guard is watching
      const watched = i => this.foes.some(g => D(g, i) < 9);
      if (this.items.includes(t) && watched(t)) { const o = this.active.find(i => !watched(i)); if (o) { move(o, 0.3); return I; } }
      move(t, 0.3);
      // sidestep away from any guard that is looking this way
      for (const g of this.foes) {
        const d = D(g, p), look = Math.abs(wrapAngle(ang(g, p) - g.yaw));
        if (d < 10 && (look < 1.0 || g.aware > 0.1 || d < 4)) {
          const k = (10 - d) / 4, ax = (p.x - g.x) / d, az = (p.z - g.z) / d, s = ax * I.mz - az * I.mx > 0 ? 1 : -1;
          I.mx += (ax - az * s * 0.8) * k; I.mz += (az + ax * s * 0.8) * k;
        }
      }
      if (this.items.includes(t) && D(p, t) < T.findM * 0.8) { I.mx = I.mz = 0; I.use = true; }
      return I;
    }
    if (t) {
      if (!t.touch && this.items.includes(t) && D(p, t) < T.findM * 0.8) { I.use = true; return I; }
      move(t, 0.3); if (!this.S.sneak && !this.mines.length) I.sprint = true;
      for (const m of this.mines) { const d = D(m, p); if (d < 2.5) { I.mx += (p.x - m.x) / d * 1.5; I.mz += (p.z - m.z) / d * 1.5; } }
    }
    return I;
  }
}
