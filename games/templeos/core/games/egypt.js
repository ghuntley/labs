// AfterEgypt: lead the people through the wilderness.
import { Sim, inp, walk, drive, steer, steerDrive, dress, goTo, act, actStep, collide, orbit, bar, topCam } from '../sim.js';
import { G, T } from '../tuning.js';
import { clamp, damp, smooth, fbm, ridged, dist, yawTo, turnTo, TAU, rng, lerp } from '../util.js';
import { VERSES, COMICS } from '../data/words.js';
import { Oracle } from '../oracle.js';
import { INTRO, DISPUTES, ELDERS, EGYPT_HELP, dispute, comicLines, wordsKey } from '../lines.js';

const K = G.egypt;
export const DEEDS = [
  ['god', 'Talk with God', 'Climb Mt. Horeb and find the burning bush'],
  ['water', 'Make Water', 'Strike the rock so the people may drink'],
  ['quail', 'Beg for Meat', 'Gather the quail the wind brings in'],
  ['court', 'Hold Court', 'Judge the disputes of the camp'],
  ['battle', 'Battle', 'Keep your hands raised over the fight'],
  ['clouds', 'View Clouds', 'Follow the pillar of cloud'],
  ['map', 'View Map', 'Trace forty years of wandering'],
  ['comics', 'Moses Comics', 'Read the camp\'s lighter moments'],
];
const ROBES = ['#b08a5a', '#8a5a4a', '#6a7a8a', '#a89878', '#7a6a50', '#5f7f6a', '#c0a888'];
const LOOKS = ['pilgrim', 'woman', 'pilgrim2', 'woman2', 'elder', 'peasant'];
// Mountain.HC's switchback path, in its own pixels
const PATH = [[0, 0], [100, -20], [-90, -40], [70, -60], [-70, -60], [60, -80], [-50, -100], [30, -120], [-15, -140]];

const dunes = (seed, flat = 40, peak) => (x, z) => {
  const d = Math.hypot(x, z);
  let h = (fbm(x * .012, z * .012, 4, seed) - .4) * 26 * smooth((d - flat) / 90) + (fbm(x * .08, z * .08, 2, seed) - .5) * .5;
  h += smooth((d - 250) / 500) * ridged(x * .003, z * .003, 4, seed + 3) * 160;
  if (peak) { const q = Math.hypot(x - peak[0], z - peak[1]) / peak[2]; if (q < 1) h += peak[3] * (1 - q) ** 1.5 * (.65 + .7 * ridged(x * .012, z * .012, 4, seed + 9)); }
  return h;
};

export default class AfterEgypt extends Sim {
  constructor(o) {
    super(o);
    this.people = K.people; this.done = new Set(); this.day = 1; this.oracle = new Oracle(this.seed + 77); this.comic = this.r.int(0, COMICS.length - 1);
    this.need = this.n(6, 1); this.song = 'egypt'; this.calves = 0;
    // deeds from earlier visits count until the seal is won; after that a chosen scene is free play
    if (!this.quick) { this.free = !!o.free; for (const d of o.done || []) if (DEEDS.some(q => q[0] === d)) this.done.add(d); if (!this.free && this.done.size >= this.need) { if (o.kept) while (this.done.size >= this.need) this.done.delete([...this.done].pop()); else this.done.clear(); } this.progress = Math.min(.99, this.done.size / this.need); }
    const k = o.kept; if (k && !this.quick && this.done.size) { this.day = k.day; this.people = k.people; this.score = k.score; this.t = k.t; this.comic = k.comic % COMICS.length; }
    else if (k && !this.quick) this.comic = k.comic % COMICS.length;
    if (o.scene) this.go(o.scene); else if (this.quick || o.skipIntro) this.go('camp'); else this.go('intro');
  }
  /** Seconds a line takes to say, or 0 without voices. */
  secs(t) { return this.o.secs && t ? this.o.secs(t) : 0; }
  get left() { return DEEDS.filter(d => !this.done.has(d[0])); }
  verse(k) { const v = VERSES[k]; this.card = { ref: v[0], text: v[1], who: k === 'bush' || k === 'water' ? 'god' : '' }; }
  go(scene) {
    this.rebuild(); this.scene = scene; this.st = 0; this.card = null; this.me = null; this.setUI(null); this.hint = ''; this.song = scene === 'clouds' ? 'clouds' : 'egypt';
    this.ctl = { stick: true, a: '', b: '', c: '' }; this.obs = []; this.camYaw = Math.PI;
    this['make_' + scene]();
  }
  finish(deed, pts = 100) {
    if (this.ending) return;
    const first = !this.done.has(deed); this.done.add(deed); this.award(first ? pts : 10); this.fx('deed', 0, 0, 0, { id: deed });
    this.progress = Math.min(.99, this.done.size / this.need);
    this.sfx('chime'); this.ending = true;
    this.after(this.quick ? .1 : Math.max(2.2, Math.min(5, this.secs(this.banner) + .6)), () => {
      this.ending = false;
      if (this.done.size >= this.need && !this.free) { this.score += this.people; this.win(`${this.people} people reach the borders of Canaan in ${this.day} ${this.day === 1 ? 'day' : 'days'} of wandering.`, this.t < 300 ? 3 : this.t < 480 ? 2 : 1); }
      else this.turn();
    });
  }
  turn() {
    this.day++; this.people = Math.min(K.maxPeople, Math.round(this.people * (1 + .004 * (this.r.int(0, 99) - 30))));
    this.go('camp');
  }
  moses(x, z, ry = Math.PI) { return this.me = this.add({ p: 'moses', x, z, y: this.h(x, z), ry, hold: 'staff', holdY: -.95, over: 'hold' }); }
  desert(env = 'desert', o = {}) {
    this.world = { env, people: true, shadow: o.shadow || 40, ground: { h: o.h || dunes(this.seed, o.flat || 40, o.peak ?? [0, -420, 330, 230]), kind: 'desert', size: o.size || 500, mask: o.mask }, ...o.w };
  }
  scatter(n, r0, r1, o) { dress(this, ['drybush', 'scrub', 'rock1', 'rock2', 'pebble', 'drytuft', 'drytuft'], n, r0, r1, o); dress(this, ['acacia', 'boulder', 'rock3'], Math.round(n / 8), r0 + 10, r1 + 60, { ...o, s0: .8, s1: 2 }); }

  // ------------------------------------------------------------ intro
  make_intro() {
    this.desert('golden', { peak: [150, -600, 400, 200], w: { envOver: { az: 160, el: 14, look: { fog: [.0011, .02, 0, 1500], fogC: [.62, .48, .4], fogS: [1.2, .65, .3], shaft: .15, shaftC: [1, .7, .4], sat: 1.15, con: .25 } } } });
    this.prop('pyramid', -110, -190, { ry: .4, s: 1.5 }); this.prop('pyramid', -20, -260, { ry: .5, s: 1.2 }); this.prop('pyramid', -190, -250, { s: 1 });
    for (let i = 0; i < 4; i++) this.prop('obelisk', -70 + i * 9, -150 - i * 6);
    dress(this, ['palm'], 24, 60, 140, { cx: -90, cz: -150 });
    this.crowd = [];
    for (let i = 0; i < 90; i++) this.crowd.push(this.add({ m: 'robed', x: this.r.range(-30, 30), z: this.r.sym(7) - 10, ry: Math.PI / 2, tint: this.r.pick(ROBES), gait: 5, speed: 1.4, ph: this.r() * 6 }));
    for (let i = 0; i < 8; i++) this.crowd.push(this.add({ p: LOOKS[i % 6], x: 30 - i * 2.2, z: -4 - (i % 3) * 2, ry: Math.PI / 2, speed: 1.4, lo: i > 3 }));
    for (let i = 0; i < 12; i++) this.crowd.push(this.add({ m: i % 3 ? 'sheep' : 'ox', x: this.r.range(-35, 25), z: this.r.sym(9) - 10, ry: Math.PI / 2, gait: 5, speed: 1.4 }));
    this.lead = this.add({ p: 'moses', x: 32, z: -10, ry: Math.PI / 2, speed: 1.4, hold: 'staff', holdY: -.95, over: 'hold' }); this.crowd.push(this.lead);
    for (const c of this.crowd) c.y = this.h(c.x, c.z);
    this.cam = { mode: 'fixed', pos: [48, 4, 8], at: [10, 6, -30], fov: 50, k: 1 };
    this.ctl = { stick: false, a: 'Skip' };
  }
  step_intro(dt, I) {
    for (const c of this.crowd) { c.x += 1.4 * dt; c.y = this.h(c.x, c.z); }
    let i = 0, end = 0; while (i < 4 && this.st >= (end += clamp(this.secs(INTRO[i]) + .5, 2.6, 4.5))) i++;
    const c = this.st * Math.min(1, 10.4 / (this.introLen ||= INTRO.reduce((a, t) => a + clamp(this.secs(t) + .5, 2.6, 4.5), 0)));
    this.cam.pos = [40 + c * 1.2, 2.2 + c * .45, 4 + c * .3]; this.cam.at = [22 + c, 4, -16];
    if (i < 4) this.card = { text: INTRO[i], big: true, who: i === 3 ? 'god' : '' };
    if (i === 3 && !this.flashed) { this.flashed = true; this.fx('white', 0, 0, 0, { v: .35, c: [1, .9, .7] }); this.sfx('holy'); }
    if (i >= 4 || (I.pa && this.st > .3) || I.cmd) { this.go('camp'); this.say('Walk to the elders, or open the camp menu', 4); }
  }

  // ------------------------------------------------------------ camp
  make_camp() {
    this.desert(this.day % 3 === 0 ? 'golden' : 'desert', { flat: 45, w: { lamps: [] } });
    this.scatter(160, 34, 130);
    const tents = Math.max(8, Math.ceil(this.people / K.perTent) + 5);
    for (let i = 0; i < tents; i++) {
      const a = i / tents * TAU + .3, d = 24 + (i % 2) * 7, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (Math.abs(x) < 6 && z < 0) continue;
      this.prop('tent', x, z, { ry: a + Math.PI, tint: ROBES[i % 7] }); this.obs.push({ x, z, r: 2.4 });
      this.prop('jar', x + 2.6, z + 1); this.prop('jar', x + 2.9, z + 1.5, { s: .8 });
    }
    this.prop('campfire', 0, 0); this.add({ x: 0, y: .4, z: 0, emit: { k: 'burn', s: .8, rate: 18 } }); this.obs.push({ x: 0, z: 0, r: .8 });
    this.world.lamps.push({ x: 0, y: 1.5, z: 0, I: 30, d: 18 });
    this.calf = this.add({ m: 'calf', x: 0, z: -6, hide: true, s: 1.2 }); this.calfOn = false; this.calfSlot = -1;
    this.crowd = [];
    const n = Math.min(this.people, 70);
    for (let i = 0; i < n; i++) {
      const a = this.r() * TAU, d = this.r.range(i < 10 ? 5 : 15, i < 10 ? 20 : 32), e = { x: Math.sin(a) * d, z: Math.cos(a) * d, ry: this.r() * TAU, i, tx: 0, tz: 0, wait: this.r() * 3 };
      if (i < 10) Object.assign(e, { p: LOOKS[i % 6], lo: true }); else Object.assign(e, { m: 'robed', tint: this.r.pick(ROBES), gait: 5, s: this.r.range(.85, 1.05) });
      e.tx = e.x; e.tz = e.z; this.crowd.push(this.add(e));
    }
    // one elder for each deed
    this.spots = DEEDS.map((d, i) => {
      const a = Math.PI + (i - 3.5) * .62, x = Math.sin(a) * 13, z = Math.cos(a) * 13;
      const e = this.add({ p: ['elder', 'woman', 'pilgrim2', 'priest', 'warrior', 'woman2', 'pilgrim', 'pilgrim2'][i], x, z, ry: a + Math.PI, deed: d[0], idle: i % 2 ? 'idle2' : 'talk', label: d[1], labelY: 2.3, labelK: this.done.has(d[0]) ? 'done' : 'deed' });
      if (!this.done.has(d[0])) this.add({ m: 'ring', x, y: .12, z, s: 1, sy: .4, tint: '#c89a40', glow: .5, noShadow: true });
      if (d[0] === 'battle') e.hold = 'spear';
      if (d[0] === 'water') this.prop('jar', x + .8, z);
      this.obs.push({ x, z, r: .5 });
      return e;
    });
    this.prop('flag', -3, -30, { tint: '#c8a040' }); this.prop('flag', 3, -30, { tint: '#c8a040' });
    this.moses(0, 9);
    this.cam = { mode: 'follow', e: this.me, yaw: Math.PI, dist: 6.5, pitch: .28, h: 1.6, fov: 55 };
    this.ctl = { stick: true, a: 'Speak', b: 'Menu', look: true };
    this.hint = 'Walk up to an elder and speak, or open the camp menu.';
  }
  menu() {
    this.setUI({ kind: 'menu', title: `Day ${this.day} · ${this.people} people`, text: `${Math.min(this.done.size, this.need)} of ${this.need} deeds on the road to Canaan.`,
      items: [{ id: 'break', label: 'Break Camp', sub: 'Move on and let the people grow' }, ...DEEDS.map(d => ({ id: d[0], label: (this.done.has(d[0]) ? '✓ ' : '') + d[1], sub: d[2] })), { id: 'help', label: 'Help' }, { id: 'close', label: 'Back to camp' }] });
  }
  step_camp(dt, I) {
    if (I.cmd) {
      if (I.cmd === 'close') this.setUI(null);
      else if (I.cmd === 'help') this.setUI({ kind: 'dialog', title: 'AfterEgypt', text: EGYPT_HELP, items: [{ id: 'close', label: 'OKAY' }] });
      else if (I.cmd === 'break') { this.sfx('horn'); this.turn(); this.say(`The camp moves on. Day ${this.day}.`); return; }
      else if (DEEDS.some(d => d[0] === I.cmd)) return this.begin(I.cmd);
    }
    if (I.pb) { this.ui ? this.setUI(null) : this.menu(); this.sfx('click'); }
    const m = this.me;
    if (!this.ui) { walk(m, dt, I, { speed: 6, camYaw: orbit(this, I, dt) }); collide(m, this.obs); const d = Math.hypot(m.x, m.z); if (d > 40) { m.x *= 40 / d; m.z *= 40 / d; } m.y = this.h(m.x, m.z); }
    else m.speed = 0;
    // the golden calf: every ten seconds, half the time
    const slot = Math.floor(this.st / (K.calfEverySec / 2));
    if (slot !== this.calfSlot) { this.calfSlot = slot; const on = slot % 2 === 1 && this.r() < K.calfChance; if (on) { this.say('!!Golden Calf!!', 3); this.sfx('alarm'); this.verse('calf'); } else if (this.calfOn) this.card = null; this.calfOn = on; this.calf.hide = !on; }
    for (const e of this.crowd) {
      if (this.calfOn) { const a = e.i / this.crowd.length * TAU + this.st * .4, r = 5 + (e.i % 3) * 1.5; goTo(e, { x: Math.sin(a) * r, z: -6 + Math.cos(a) * r }, 3.5, dt); if (e.p) e.over = 'cheer'; }
      else {
        e.over = undefined;
        if ((e.wait -= dt) < 0) { const a = this.r() * TAU, d = e.p ? this.r.range(4, 20) : this.r.range(15, 32); e.tx = Math.sin(a) * d; e.tz = Math.cos(a) * d; e.wait = this.r.range(4, 12); }
        goTo(e, { x: e.tx, z: e.tz }, 1.3, dt, .2);
      }
      e.y = this.h(e.x, e.z);
    }
    let near = null, close = null, cd = T.elderHearM;
    for (const s of this.spots) { const d = dist(s, m); s.look = d < 8 ? clamp(((yawTo(s, m) - s.ry + 9.42) % TAU) - Math.PI, -1, 1) : 0; if (d < 3.2) near = s; if (d < cd) { cd = d; close = s; } }
    if (close && close !== this.greeted && !this.ui) this.fx('talk', 0, 0, 0, { text: ELDERS[close.deed] }); this.greeted = close;
    const atCalf = this.calfOn && dist(m, this.calf) < 4;
    this.ctl.a = atCalf ? 'Cast down' : near ? DEEDS.find(d => d[0] === near.deed)[1] : '';
    this.prompt = atCalf ? 'Cast down the golden calf' : near ? DEEDS.find(d => d[0] === near.deed)[1] : '';
    if (I.pa && !this.ui) {
      if (atCalf) { this.calfOn = false; this.calf.hide = true; this.card = null; this.calves++; this.award(50, this.calf); this.fx('burst', 0, 1.5, -6, { c: '#ffc040', s: 2, n: 40 }); this.fx('dust', 0, 0, -6, { s: 3, n: 12 }); this.sfx('smash'); this.shake(.4); this.say('The calf is ground to powder.'); }
      else if (near) this.begin(near.deed);
      else this.sfx('no');
    }
  }
  begin(d) { this.prompt = ''; this.sfx('confirm'); this.go(d === 'god' ? (this.quick ? 'horeb' : 'climb') : d); }

  // ------------------------------------------------------------ climb
  make_climb() {
    // the switchbacks of Mountain.HC laid over a real slope
    const slope = z => Math.max(0, -z) * .62;
    this.path = PATH.map(([x, y]) => ({ x: x * .35, z: y * .75 }));
    const h = (x, z) => slope(z) * (1 - smooth((Math.abs(x) - 40) / 120) * .7) + (fbm(x * .05, z * .05, 4, 3) - .5) * 5 * smooth(Math.abs(x) / 60 + .15) + Math.max(0, -z - 110) * .8 + smooth((Math.abs(x) - 80) / 200) * ridged(x * .01, z * .01) * 90;
    const near = (x, z) => { let b = 1e9; for (let i = 1; i < this.path.length; i++) { const a = this.path[i - 1], c = this.path[i], dx = c.x - a.x, dz = c.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); b = Math.min(b, Math.hypot(x - a.x - dx * t, z - a.z - dz * t)); } return b; };
    this.desert('golden', { h, size: 700, mask: (x, z) => 1 - smooth((near(x, z) - 1) / 2), w: { envOver: { az: 120 } } });
    this.world.ground.cz = -50;
    dress(this, ['rock1', 'rock2', 'drybush', 'scrub', 'boulder', 'olive', 'rock3'], 220, 5, 110, { cz: -50, s0: .8, s1: 2.2, avoid: (x, z) => near(x, z) < 7 });
    this.add({ m: 'burnbush', x: this.path[8].x, z: this.path[8].z - 6, y: h(this.path[8].x, this.path[8].z - 6), s: 2, halo: { c: '#ffb050', s: 16, k: 1.5, y: 3 } });
    this.moses(0, 0); this.leg = 1;
    this.cam = { mode: 'fixed', pos: [0, 14, 40], at: [0, 6, -10], fov: 50, k: 2 };
    this.ctl = { stick: false, a: 'Hurry' }; this.verse('horeb'); this.say('Mt. Horeb', 3);
  }
  step_climb(dt, I) {
    const m = this.me, p = this.path[this.leg];
    if (goTo(m, p, I.a || I.down ? 40 : 16, dt) < .1) this.leg++;
    m.speed = 3; m.y = this.h(m.x, m.z);
    this.cam.pos = [m.x * .8 + 5, m.y + 5, m.z + 13]; this.cam.at = [m.x, m.y + 3, m.z - 8];
    for (let i = this.leg; i < this.path.length; i++) { const a = i === this.leg ? m : this.path[i - 1], b = this.path[i]; for (let k = 0; k < 8; k++) { const P = u => { const x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u); return [x, this.h(x, z) + .4, z]; }; this.line(P(k / 8), P((k + .6) / 8), '#ffc860', .08); } }
    if (this.leg >= this.path.length || I.cmd) this.go('horeb');
  }

  // ------------------------------------------------------------ horeb
  make_horeb() {
    const h = (x, z) => (fbm(x * .02, z * .02, 4, this.seed) - .5) * 14 + smooth((Math.hypot(x, z) - 90) / 150) * 80 * (.5 + ridged(x * .01, z * .01));
    this.desert('dusk', { h, size: 500, w: { envOver: { az: 250 } } });
    const a = this.r.range(-1.2, 1.2) + Math.PI, d = this.quick ? 14 : this.r.range(55, 75);
    const bx = Math.sin(a) * d, bz = Math.cos(a) * d;
    this.bush = this.add({ m: 'burnbush', x: bx, z: bz, y: h(bx, bz), s: 1.3, emit: { k: 'holy', s: 2, y: .2, rate: 70 }, halo: { c: '#ff9030', s: 9, k: .35, y: 2 } });
    this.world.lamps = [{ x: bx, y: h(bx, bz) + 4.5, z: bz + 1.5, I: 45, d: 40, c: 0xffa040 }]; this.world.minLamps = 1;
    // HorebBMP's mix: bushes, logs, trees and a few sheep and goats
    const kinds = [['scrub', 30], ['drybush', 30], ['log', 15], ['olive', 30], ['acacia', 12], ['sheep', 5], ['goat', 5], ['goat', 5]], tot = kinds.reduce((s, k) => s + k[1], 0);
    this.flock = [];
    for (let i = 0; i < K.horebObjs; i++) {
      let k = this.r() * tot, m = kinds[0][0]; for (const [n, w] of kinds) { if ((k -= w) < 0) { m = n; break; } }
      const x = this.r.sym(100), z = this.r.sym(100);
      if (Math.hypot(x - bx, z - bz) < 8 || Math.hypot(x, z) < 5) continue;
      if (m === 'sheep' || m === 'goat') this.flock.push(this.add({ m, x, z, y: h(x, z), gait: 6, ph0: this.r() * TAU }));
      else this.prop(m, x, z, { ry: this.r() * TAU, s: this.r.range(.8, 1.4) });
    }
    dress(this, ['pebble', 'pebble', 'drytuft', 'drytuft'], 500, 2, 110, { s0: .3, s1: 1.2 });
    this.me = this.add({ x: 0, z: 0, y: h(0, 0), ry: Math.PI, pitch: -.05 });
    this.cam = { mode: 'fps', e: this.me, h: 1.7, fov: 65 };
    this.ctl = { stick: true, a: '', look: true }; this.verse('horeb'); this.say('Find the bush that burns and is not consumed', 4);
    this.hint = 'Look for the glow. The flock drifts toward it.';
    this.talking = false;
  }
  step_horeb(dt, I) {
    const m = this.me, b = this.bush;
    for (const f of this.flock) { const a = .5 * this.st + f.ph0; f.x += Math.cos(a) * .8 * dt; f.z += Math.sin(a) * .8 * dt; f.ry = Math.atan2(Math.cos(a), Math.sin(a)); f.speed = .8; f.y = this.h(f.x, f.z); }
    // the flickering strokes of GodTalking.HC
    const cols = ['#a04028', '#a07a28', '#a05a20', '#a09060', '#a02850', '#3c78a0'], c = cols[Math.floor(this.st * 12) % 6];
    for (let i = 0; i < 8; i++) { const q = () => [b.x + this.r.sym(1) * this.r() * 2.4, b.y + 2.4 + this.r.sym(1) * this.r() * 2, b.z + this.r.sym(2.2)]; this.line(q(), q(), c, .022); }
    if (!this.talking) {
      drive(m, dt, I, { speed: 9, turn: 2 }); m.pitch = clamp(m.pitch - I.ly, -.6, .6);
      const d0 = Math.hypot(m.x, m.z); if (d0 > 110) { m.x *= 110 / d0; m.z *= 110 / d0; }
      m.y = damp(m.y, this.h(m.x, m.z), 12, dt);
      if (this.st > 8 && this.card) this.card = null;
      const d = dist(m, b); this.glowNear = 1 - clamp(d / 80, 0, 1);
      if (this.st > 20) this.tag('✦', b.x, b.y + 5, b.z, 'deed');
      if (d < K.bushFindM) {
        this.talking = true; this.talkT = 0; this.sfx('holy'); this.fx('white', 0, 0, 0, { v: .3, c: [1, .8, .5] });
        const pass = !this.oracle.bits(1) ? this.oracle.passage() : null;
        if (pass) this.said = { ref: pass[0], text: pass[1] }; else { const ws = this.oracle.words(16); this.said = { text: ws.join(' '), say: wordsKey(ws) }; }
        this.verse('bush');
        this.cam = { mode: 'fixed', pos: [b.x + 3, b.y + 2.4, b.z + 9], at: [b.x, b.y + 1.6, b.z + 2], fov: 50, k: 1.5 };
        this.seer = this.add({ p: 'moses', x: b.x - 1.5, z: b.z + 4.5, y: this.h(b.x - 1.5, b.z + 4.5), ry: Math.PI - .3, clip: 'crouch' });
        this.snake = this.add({ m: 'serpent', x: b.x + 1, z: b.z + 4, y: this.h(b.x + 1, b.z + 4) + .05, s: 1.4, ry: 1.2 });
        this.ctl = { stick: false, a: 'Descend' };
      }
    } else {
      this.talkT += dt; this.snake.rz = Math.sin(this.st * 3) * .2; this.snake.ry = 1.2 + Math.sin(this.st * 2) * .4;
      const lead = clamp(this.secs(VERSES.bush[1]) + .4, 2.5, 14), stay = Math.max(16, this.secs(this.said.say || this.said.text) + 3);
      if (this.talkT > lead || this.quick) this.card = { who: 'god', title: 'God says…', ...this.said };
      if ((this.talkT > 4 && (I.pa || I.cmd)) || this.talkT > (this.quick ? .2 : stay + (lead > 2.5 ? lead : 0))) this.finish('god', 150);
    }
  }

  // ------------------------------------------------------------ water
  make_water() {
    const base = dunes(this.seed, 25, [0, -300, 300, 200]), h = (x, z) => { const d = Math.hypot(x + 1, z - 6); return -.9 * (1 - smooth((d - 2) / 5)) + .3 * smooth((d - 6) / 2) * (1 - smooth((d - 12) / 3)) + base(x, z); };
    this.desert('desert', { h, w: { water: { y: -1.2, size: 30, follow: false, scale: .3, deep: [.02, .12, .14], shallow: [.1, .3, .3] } } });
    this.world.water.z = 6; this.world.water.x = -1;
    this.scatter(120, 18, 100);
    this.prop('boulder', 0, -3, { s: 1.8, y: -.5 }); this.prop('rock3', -4, -5, { s: 2.5 }); this.prop('rock2', 4.5, -4, { s: 2.5 }); this.prop('boulder', 1, -8, { s: 3 });
    this.moses(5.2, 1.5, -2.2); this.me.holdY = -.6;
    this.spring = this.add({ x: 0, y: 2.6, z: 1.4 });
    this.pool = -1.2; this.strikes = 0; this.flow = 0;
    this.drinkers = [];
    for (let i = 0; i < 8; i++) { const a = -1.6 + i * .45; const e = this.add({ p: LOOKS[i % 6], lo: true, x: Math.sin(a) * 16, z: 4 + Math.cos(a) * 14, goal: { x: -1 + Math.sin(a) * 7, z: 6 + Math.cos(a) * 7 } }); e.y = h(e.x, e.z); e.ry = yawTo(e, { x: 0, z: 4 }); this.drinkers.push(e); }
    this.cam = { mode: 'fixed', pos: [8, 5, 17], at: [0, 1.5, 2], fov: 50 };
    this.ctl = { stick: false, a: 'Strike' }; this.verse('water'); this.cool = 0;
  }
  step_water(dt, I) {
    const m = this.me; actStep(m, dt); this.cool -= dt;
    if ((I.pa || I.click) && this.cool <= 0 && !this.ending) {
      this.cool = .5; this.strikes++; act(m, 'heavy', .9); m.over = undefined; m.holdRx = .6;
      this.after(.25, () => { this.sfx('smash'); this.shake(.35); this.fx('dust', .5, 2, .3, { s: 1.5, n: 10 }); this.fx('spark', .5, 2, .3); this.fx('splash', .5, 2, .5, { s: 1.2 }); this.flow = Math.min(1, this.flow + .36); this.card = null; });
      this.after(.9, () => { m.over = 'hold'; m.holdRx = 0; });
    }
    if (this.flow > 0) {
      this.spring.emit = { k: 'spray', rate: 160 * this.flow, s: 2.2, vy: 2, vz: 5, vx: -.5 };
      this.pool = Math.min(-.25, this.pool + dt * .22 * this.flow); this.world.water.y = this.pool;
      for (const e of this.drinkers) { if (goTo(e, e.goal, 3, dt) < .1) { e.clip = 'crouch'; e.ry = turnTo(e.ry, yawTo(e, { x: 0, z: 4 }), 3 * dt); } e.y = this.h(e.x, e.z); }
      if (this.pool > -.4 || (this.quick && this.strikes)) { if (!this.ending) { this.say('Water gushes from the rock'); this.sfx('splash'); } this.finish('water'); }
    }
  }

  // ------------------------------------------------------------ quail
  make_quail() {
    this.desert('golden', { flat: 40 }); this.scatter(120, 30, 110);
    for (let i = 0; i < 6; i++) this.prop('tent', -30 + i * 12, -32 - (i % 2) * 6, { ry: i });
    this.moses(0, 8); this.got = 0; this.goal = this.n(20, 2);
    this.birds = [];
    for (let i = 0; i < K.quail; i++) this.birds.push(this.add({ m: 'quail', x: this.r.range(-90, 10), y: this.r.range(3, 16), z: this.r.sym(22), vx: this.r.range(3, 8), vy: this.r.sym(1.5), s: 2.2, ry: Math.PI / 2, spin: 22, ph: this.r() * 6, drop: this.r.range(.5, 14) }));
    this.cam = { mode: 'follow', e: this.me, yaw: Math.PI, dist: 11, pitch: .5, h: 1, fov: 55 };
    this.verse('quail'); this.say('Gather the quail that fall by the camp', 3.5); this.ctl = { stick: true, a: '' };
  }
  step_quail(dt, I) {
    const m = this.me; walk(m, dt, I, { speed: 8, camYaw: Math.PI, bounds: [-30, 30, -22, 22] }); m.y = this.h(m.x, m.z);
    if (this.st > 6) this.card = null;
    for (const b of this.birds) {
      if (b.dead) continue;
      if (!b.down) {
        b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < 2.5 || b.y > 18) b.vy = -b.vy;
        if (b.x > 60) b.x = -60;
        if ((b.drop -= dt) < 0 && Math.abs(b.x) < 26) { b.down = 1; b.spin = 6; }
      } else if (b.down === 1) {
        b.x += b.vx * .4 * dt; b.y -= 6 * dt; const g = this.h(b.x, b.z) + .25;
        if (b.y <= g) { b.y = g; b.down = 2; b.spin = 0; b.amp = 0; b.halo = { c: '#ffd890', s: 1.6, k: 1, y: .2 }; }
      } else {
        const d = dist(b, m);
        if (d < 4) { b.x = damp(b.x, m.x, 8, dt); b.z = damp(b.z, m.z, 8, dt); b.y = damp(b.y, m.y + 1, 8, dt); }
        if (d < .9) { b.dead = true; this.got++; this.award(5); this.sfx('pick'); this.fx('burst', b.x, b.y, b.z, { s: .5, n: 8 }); if (this.got >= this.goal) { this.say('The people have meat'); this.finish('quail'); } }
      }
    }
  }

  // ------------------------------------------------------------ court
  make_court() {
    this.desert('warm', { flat: 30 }); this.scatter(80, 20, 90);
    this.prop('tent', 0, -7, { s: 1.6, tint: '#7a3a5a' }); this.prop('acacia', -7, -6, { s: 1.3 });
    this.box(0, .15, -1, 4, .3, 3, 'ashlar');
    this.moses(0, -1, 0); this.me.y = .3;
    this.aaron = this.add({ p: 'priest', x: -2.6, z: -.5, ry: .4 });
    this.cases = 0; this.goal = this.n(3, 1); this.pair = [];
    for (let i = 0; i < 6; i++) this.add({ p: LOOKS[i], lo: true, x: (i < 3 ? -1 : 1) * (5 + (i % 3) * 1.3), z: 3 + (i % 3) * 1.5, ry: i < 3 ? 2.2 : -2.2, idle: 'idle2' });
    this.cam = { mode: 'fixed', pos: [4.5, 3.2, 9], at: [0, 1.3, 1], fov: 50 };
    this.ctl = { stick: false }; this.verse('court'); this.nextCase();
  }
  nextCase() {
    for (const e of this.pair) e.dead = true;
    const di = (this.r.int(0, 99) + this.cases) % DISPUTES.length, again = this.r() < .2;
    this.pair = [this.add({ p: this.r.pick(LOOKS), x: -1.3, z: 3, ry: Math.PI - .4, clip: 'talk' }), this.add({ p: this.r.pick(LOOKS), x: 1.3, z: 3.2, ry: Math.PI + .4, idle: 'idle3' })];
    this.setUI({ kind: 'dialog', title: `Case ${this.cases + 1} of ${this.goal}`, text: dispute(di, again),
      items: [{ id: '0', label: 'Show mercy' }, { id: '1', label: 'Order restitution' }, { id: '2', label: 'Judge sternly' }] });
  }
  step_court(dt, I) {
    for (const e of this.pair) actStep(e, dt);
    if (this.ui && /^[012]$/.test(I.cmd)) {
      const v = +I.cmd; this.setUI(null); this.card = null; this.cases++;
      const said = ['Mercy is shown. The camp is glad.', 'Restitution is ordered. Both sides agree.', 'A stern judgment. The camp murmurs.'][v], beat = clamp(this.secs(said) + .3, 1.8, 4.5);
      this.say(said, beat + .2);
      this.people = Math.max(20, this.people + [6, 10, -4][v]); this.award([10, 20, 5][v]);
      this.sfx(v === 2 ? 'gavel' : 'confirm'); act(this.me, 'cast', .6);
      if (v < 2) this.pair[0].over = 'cheer'; else this.pair[0].over = 'kneel';
      if (this.cases >= this.goal) this.finish('court'); else this.after(beat, () => this.nextCase());
    }
  }

  // ------------------------------------------------------------ battle
  make_battle() {
    const base = dunes(this.seed, 60, [100, -400, 300, 200]);
    const h = (x, z) => base(x, z) + 6 * (1 - smooth((Math.hypot(x, z - 22) - 4) / 10));
    this.desert('warm', { h, shadow: 45 }); this.scatter(100, 40, 120);
    this.moses(0, 22); this.me.hold = null; this.me.over = 'raise'; this.me.ow = 0;
    this.prop('rock2', 0, 23.2, { s: .7 });
    this.helpers = [this.add({ p: 'priest', x: -1.1, z: 22, ry: Math.PI }), this.add({ p: 'elder', x: 1.1, z: 22, ry: Math.PI })];
    for (const e of this.helpers) e.y = h(e.x, e.z);
    this.front = 0; this.arms = 0; this.stam = 1; this.helping = 0; this.dropT = 0; this.goal = this.quick ? 1.5 : K.battleSec;
    this.army = [];
    for (let i = 0; i < 7; i++) for (const side of [0, 1]) {
      const e = this.add({ p: side ? 'foe' : 'warrior', lo: i > 2, z: -8 + i * 2.6 + this.r.sym(.5), side, off: this.r.sym(1), ry: side ? -Math.PI / 2 : Math.PI / 2, hold: 'sword', holdRx: .8, ph: this.r() });
      this.army.push(e);
    }
    for (let i = 0; i < 40; i++) { const side = i % 2; this.army.push(this.add({ m: 'fig', side, z: this.r.range(-22, 8), off: this.r.range(3, 14), ry: side ? -Math.PI / 2 : Math.PI / 2, tint: side ? '#6a2a3a' : '#c8b088', gait: 8, speed: 1 })); }
    this.cam = { mode: 'fixed', pos: [4, 10, 29], at: [0, 3.5, 6], fov: 55 };
    this.ctl = { stick: false, a: 'Hold up hands', b: 'Call Aaron & Hur' }; this.verse('battle');
    this.hint = 'Hold to keep Moses\' hands raised. When his arms tire, call Aaron and Hur.';
    this.placeArmy(0);
  }
  placeArmy(dt) {
    for (const e of this.army) {
      const x = this.front * 14 + (e.side ? 1 : -1) * (.8 + Math.abs(e.off));
      e.speed = dt ? Math.abs(x - e.x) / dt : 0; e.x = x; e.y = this.h(e.x, e.z);
      if (e.p) { e.clip = (e.ph * 10 | 0) % 2 ? 'slash' : 'slash2'; e.ct = ((this.st * 1.6 + e.ph) % 1) * .9; }
      else e.speed = 1.5;
    }
  }
  step_battle(dt, I) {
    if (this.st > 6) this.card = null;
    if (I.pb && !this.helping) { this.helping = 6; this.sfx('confirm'); this.say('Aaron and Hur hold up his hands'); }
    this.helping = Math.max(0, this.helping - dt);
    const up = (I.a || I.down || this.helping > 0) && this.stam > 0;
    if (up) { this.arms = damp(this.arms, 1, 12, dt); this.dropT = 0; this.stam = this.helping > 0 ? Math.min(1, this.stam + dt * .3) : Math.max(0, this.stam - dt / 9); if (this.stam <= 0) { this.tired = true; this.say('Moses\' hands are heavy. Call Aaron and Hur!'); this.sfx('no'); } }
    else { this.dropT += dt / K.armDropSec; this.arms = Math.min(this.arms, 1 - Math.min(1, this.dropT ** 4)); this.stam = Math.min(1, this.stam + dt / 4); }
    this.me.ow = this.arms; for (const e of this.helpers) e.over = this.helping > 0 ? 'raise' : undefined;
    if (!this.ending) this.front = clamp(this.front + (this.arms > .5 ? 1 : -1) * dt / this.goal, -.8, 1);
    this.placeArmy(dt);
    if (this.r() < dt * 5) { this.sfx('clash', .5); this.fx('spark', this.front * 14, 1.3, this.r.range(-8, 8), { n: 6 }); }
    if (this.r() < dt * 4) this.fx('dust', this.front * 14 + this.r.sym(4), 0, this.r.range(-15, 8), { s: 2.5 });
    if (this.front >= 1 && !this.ending) { this.say('Israel prevails!'); this.sfx('horn'); this.finish('battle', 150); }
  }

  // ------------------------------------------------------------ clouds
  make_clouds() {
    this.desert('day', { flat: 60, peak: [0, -380, 320, 220] }); this.scatter(100, 20, 120);
    for (let i = 0; i < 7; i++) this.prop('tent', this.r.sym(30), this.r.range(-40, -15), { ry: this.r() * 6 });
    this.moses(0, 10); this.me.over = undefined;
    this.clouds = Array.from({ length: 16 }, (_, i) => ({ x: this.r.sym(160), y: this.r.range(45, 90), z: this.r.range(-260, -120), s: this.r.range(25, 50), vx: this.r.sym(3), i }));
    this.world.set = 'clouds';
    this.pillar = { x: -40, z: -60 }; this.follow = 0; this.goal = this.quick ? .5 : 8;
    this.cam = { mode: 'fixed', pos: [0, 3, 18], at: [0, 22, -60], fov: 60 };
    this.ctl = { stick: true, a: '' }; this.verse('clouds'); this.say('Keep your gaze on the pillar of cloud', 3.5); this.gaze = 0;
  }
  step_clouds(dt, I) {
    for (const c of this.clouds) { c.x += (c.vx + 2) * dt; if (c.x > 220) c.x = -220; }
    this.pillar.x = Math.sin(this.st * .35) * 45 - 10;
    const want = Math.atan2(this.pillar.x, 78);
    if (I.has && I.down) this.gaze = damp(this.gaze, this.gaze + I.px * .8, 3, dt);
    this.gaze = clamp(this.gaze + I.x * .7 * dt - I.lx, -.9, .9);
    this.cam.at = [Math.sin(this.gaze) * 78, 22, 18 - Math.cos(this.gaze) * 78];
    const on = Math.abs(want - this.gaze) < .13;
    if (on) this.follow += dt;
    this.pillar.on = on;
    this.tag(on ? '◉' : '○', this.pillar.x, 30, this.pillar.z, on ? 'done' : 'deed');
    if (this.st > 6) this.card = null;
    if (this.follow >= this.goal && !this.ending) { this.say('The pillar of cloud goes before the camp'); this.finish('clouds'); }
  }

  // ------------------------------------------------------------ map
  make_map() {
    const h = (x, z) => (fbm(x * .03, z * .03, 4, 5) - .5) * 6 - 8 * (1 - smooth((Math.hypot(x + 75, z - 30) - 10) / 25)) - 8 * (1 - smooth((Math.abs(x + 20 + z * .3) - 4) / 10)) * smooth((z - 10) / 20);
    this.desert('warm', { h, size: 400, shadow: 80, w: { water: { y: -2.5 } } });
    this.prop('pyramid', -62, -10, { s: .25 }); this.prop('pyramid', -55, 2, { s: .18 });
    dress(this, ['palm'], 30, 5, 30, { cx: -60, cz: 0 }); dress(this, ['olive', 'oak'], 50, 3, 25, { cx: 50, cz: -45 });
    // Map.HC's wandering walk
    const r = rng(this.seed + this.day); let x = 0, y = 0, a1 = .035, a2 = .225, tot = a2; const raw = [];
    const fix = (a, lo) => (a >= 0 && a <= lo ? lo : a <= 0 && a >= -lo ? -lo : a);
    for (let i = 0; i < 160; i++) {
      a1 = clamp(a1 + .07 / 5 * (r() - .5), -.05, .05); const a = fix(a1, .02), c = Math.cos(a), s = Math.sin(a); [x, y] = [x * c - y * s, x * s + y * c];
      a2 = clamp(a2 + .45 / 5 * (r() - .5), -.3, .3); tot += fix(a2, .15);
      x = clamp(x + 6 * Math.cos(tot), -200, 200); y = clamp(y + 6 * Math.sin(tot), -200, 200); raw.push([x, y]);
    }
    this.route = raw.map(([px, pz], i) => { const t = i / 159, X = lerp(-45, 45, t) + px * .12, Z = lerp(5, -40, t) + 30 * Math.sin(t * Math.PI) + pz * .12; return [X, Math.max(h(X, Z), -2) + .8, Z]; });
    this.walker = this.add({ p: 'moses', s: 4, x: this.route[0][0], y: this.route[0][1], z: this.route[0][2], speed: 6 });
    this.cam = { ...topCam(130, 90, 1.0, [0, 0, -5]) }; this.k = 0;
    this.ctl = { stick: false, a: 'Hurry' }; this.verse('map');
  }
  step_map(dt, I) {
    this.k = Math.min(159, this.k + dt * (this.quick ? 400 : I.a || I.down ? 60 : Math.min(18, 159 / Math.max(1, this.secs(VERSES.map[1]) - 1))));
    const i = Math.floor(this.k), p = this.route[i], q = this.route[Math.min(159, i + 1)];
    Object.assign(this.walker, { x: p[0], y: p[1] - .8, z: p[2] }); if (i < 159) this.walker.ry = Math.atan2(q[0] - p[0], q[2] - p[2]);
    for (let j = 1; j <= i; j++) this.line(this.route[j - 1], this.route[j], '#ffcf60', .5);
    this.tag('Egypt, in the west', -60, 14, -10, '', '▲'); this.tag('Sinai, in the south', 0, 6, 30, '', '✦'); this.tag('Canaan, in the north-east', 50, 10, -45, 'goal');
    this.years = Math.round(this.k / 159 * 40);
    if (i >= 159) this.finish('map', 60);
  }

  // ------------------------------------------------------------ comics
  make_comics() {
    this.desert('golden', { flat: 20 }); this.scatter(60, 12, 80);
    this.moses(-1.6, 0, .9); this.me.clip = 'talk';
    this.flame = this.add({ m: 'burnbush', x: 2.2, z: -1.5, emit: { k: 'holy', s: 1.5, y: .1, rate: 50 }, halo: { c: '#ff9030', s: 6, k: .35, y: 1.6 } });
    this.cam = { mode: 'fixed', pos: [0, 2.2, 7.5], at: [.3, 1.5, 0], fov: 45 };
    this.ctl = { stick: false }; this.read = 0; this.showComic();
  }
  showComic() {
    const [n, lines, ref] = COMICS[this.comic]; this.read++;
    this.setUI({ kind: 'comic', title: `Moses Comics #${n}`, sub: `${this.comic + 1} / ${COMICS.length}${ref ? ' · ' + ref : ''}`, lines: comicLines(lines), items: [{ id: 'prev', label: '◀ Prev' }, { id: 'next', label: 'Next ▶' }, ...(this.o.secs ? [{ id: 'again', label: '♪ Again' }] : []), { id: 'done', label: 'Done' }] });
  }
  step_comics(dt, I) {
    const c = I.cmd || (I.pa ? 'next' : '');
    if (this.ending) return;
    if (c === 'next' || c === 'prev') { this.comic = (this.comic + (c === 'next' ? 1 : COMICS.length - 1)) % COMICS.length; this.sfx('page'); this.showComic(); }
    if (c === 'again') { this.read--; this.showComic(); }
    if (c === 'done') { this.setUI(null); this.finish('comics', 40); }
  }

  /** Let whoever is speaking move with their line. who: a cast id or ''; k: loudness 0-1. */
  perform(who, text, k, dt) {
    const s = this.scene, on = !!who;
    if (s === 'comics') {
      this.me.clip = who === 'moses' || !this.o.secs ? 'talk' : undefined;
      this.flame.pulse = damp(this.flame.pulse || 0, who === 'god' ? .3 + k : 0, 10, dt);
    } else if (s === 'horeb') this.bush.pulse = damp(this.bush.pulse || 0, who === 'god' ? .3 + k : 0, 10, dt);
    else if (s === 'court') { this.aaron.clip = who === 'aaron' ? 'talk' : undefined; if (this.pair[0] && this.o.secs) this.pair[0].clip = undefined; }
    else if (s === 'camp') for (const e of this.spots) { e.idle0 ||= e.idle; e.idle = on && ELDERS[e.deed] === text ? 'talk' : this.o.secs ? 'idle2' : e.idle0; }
  }
  step(dt, I) { this.st += dt; this['step_' + this.scene](dt, I); }
  idle(dt) { this.st += dt; if (this.me?.p) { this.me.speed = 0; this.me.over = 'cheer'; this.me.ow = 1; } }
  hud() {
    const h = [['Day', this.day], ['People', this.people], ['Deeds', `${this.done.size}/${this.need}`]];
    if (this.scene === 'water') h.push(bar('Water', (this.pool + 1.2) / .8, '#4ab0ff'));
    if (this.scene === 'quail') h.push(['Quail', `${this.got}/${this.goal}`]);
    if (this.scene === 'battle') h.push(bar('Israel', (this.front + .8) / 1.8, '#e8c060'), bar('Strength', this.stam, '#80d080'));
    if (this.scene === 'clouds') h.push(bar('Following', this.follow / this.goal, '#c0d8ff'));
    if (this.scene === 'map') h.push(['Years', this.years || 0]);
    if (this.scene === 'horeb' && !this.talking) h.push(bar('Glow', this.glowNear || 0, '#ffa040'));
    return h;
  }
  bot() {
    const s = this.scene, tap = Math.floor(this.st * 4) !== Math.floor((this.st - 1 / 60) * 4);
    if (this.ending) return inp();
    switch (s) {
      case 'intro': return inp({ pa: this.st > (this.o.introSec ?? 1) });
      case 'camp': {
        const next = this.left.find(d => d[0] === (this.o.first || (this.quick ? 'court' : ''))) || this.left[0] || DEEDS[0];
        if (this.quick) return inp({ cmd: next[0] });
        const sp = this.spots.find(e => e.deed === next[0]);
        return inp({ ...steer(this.me, sp, this.camYaw, 2), pa: dist(this.me, sp) < 3 });
      }
      case 'climb': return inp({ a: true });
      case 'horeb': return this.talking ? inp({ pa: this.talkT > 7 }) : inp(steerDrive(this.me, this.bush));
      case 'water': return inp({ pa: tap && this.st > 1 });
      case 'quail': { let b = null, bd = 1e9; for (const q of this.birds) if (q.down && !q.dead) { const d = dist(q, this.me); if (d < bd) { bd = d; b = q; } } return b ? inp(steer(this.me, b)) : inp(); }
      case 'court': return inp({ cmd: this.ui && (this.quick || Math.floor(this.st) % 3 === 2) ? '1' : '' });
      case 'battle': return inp({ a: true, pb: this.stam < .3 });
      case 'clouds': return inp({ x: clamp((Math.atan2(this.pillar.x, 78) - this.gaze) * 6, -1, 1) });
      case 'map': return inp({ a: true });
      case 'comics': return inp({ cmd: tap && this.st > 1 ? (this.read > 2 ? 'done' : 'next') : '' });
    }
    return inp();
  }
}
