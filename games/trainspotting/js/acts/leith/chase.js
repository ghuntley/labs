// Choose Life: a morning's shoplifting and the run down Princes Street.
import { chapter, scene } from '../../core/script.js';
import { Chase } from '../../play/run.js';
import lines from './lines/chase.js';
import { N, PI, ask, over, cuts, camAt, camOn, traffic, end, cast, face, clamp, lerp, quiet, single, fr } from './kit.js';
import { princes, chaseCam, handheld, underpass, SHOPPERS } from './street.js';
import { forms } from './forms.js';

const CARS = ['hatch', 'cab', 'hatch2', 'saloon', 'estate', 'hatch3', 'saloon2', 'whitevan'];
// A bright, heavy afternoon: warm grey light, deep shadows under the canopies, the colour of coats and shopfronts pushed.
const LOOK = { look: 'overcast', sun: [48, 235], exp: 1.05, lookMod: { aim: -3.1, sat: 1.04, con: 1.18, sunI: 1.8, sunCol: [1.0, 0.97, 0.92], env: 1.1, skyI: 1.15, skyTint: [1.0, 1.0, 0.98], fog: 0.0022, fogCol: [0.5, 0.5, 0.49],
  tint: [1.01, 1.01, 0.97], shade: [0.95, 1.01, 1.02], high: [1.02, 1.01, 0.97], toe: 0.025, vib: 0.25 } };
// Down in the cutting the light is colder.
const CUT = { ...LOOK, sun: [60, 330], exp: 1.0, lookMod: { ...LOOK.lookMod, aim: -3.6, sat: 0.92, con: 1.15, sunI: 1.2, sunCol: [0.94, 0.98, 1.0], tint: [0.96, 1.02, 1.0], shade: [0.9, 1.02, 1.04], high: [0.99, 1.01, 0.99] } };
const KIT = ['g_crates', 'g_barrier', 'g_bins', 'g_bench', 'g_stall', 'g_aboard', 'g_trolley', 'g_keg', 'cone', 'g_loot0', 'g_loot1', 'g_loot2', 'g_loot3', 'g_loot4'];
const FOLK = SHOPPERS;
// The angles the film keeps coming back to.
const CAMS = {
  feet: { side: 0.35, fwd: 1.5, h: 0.18, look: [0, 0.36, 0], fov: 48, shake: 0.8, dof: 0.25, rig: false },
  face: { side: -0.2, fwd: 1.0, h: 1.45, look: [0.18, 1.42, 0.2], fov: 42, shake: 0.8, dof: 0.5 },
  low: { side: -0.35, fwd: 1.35, h: 0.7, look: [0.1, 1.28, 0.15], fov: 52, shake: 1 },
  flank: { side: 1.5, fwd: 1.3, h: 1.0, look: [0, 1.25, 0], fov: 50, shake: 1 },
  back: { side: 0.5, fwd: -2.2, h: 1.5, look: [0, 1.3, 6], fov: 46, shake: 0.8 },
};

// model: [half width, half depth, can be vaulted]
const THINGS = { g_crates: [1.2, 0.3, 1], g_barrier: [1.1, 0.25, 1], g_bins: [1.25, 0.35, 1], g_bench: [0.9, 0.3, 1], g_stall: [1.1, 0.5, 0], g_aboard: [0.35, 0.3, 0], g_trolley: [0.35, 0.45, 0], g_keg: [0.3, 0.3, 0], cone: [0.25, 0.25, 0] };
// Each stretch of the run has its own clutter. A pattern is a list of [model, along, across], mirrored at random.
const STYLES = {
  market: { gap: [15, 12], pats: [[['g_crates', 0, 0], ['g_crates', 0.4, 2.4], ['g_crates', 0.4, -2.4]], [['g_stall', 0, 1.6]], [['g_aboard', 0, -1.3], ['g_trolley', 1, 1.3]], [['g_stall', 0, 1.7], ['g_crates', 0.5, -1.2]], [['g_bench', 0, -1], ['g_bench', 0, 1]]] },
  road: { gap: [17, 13], pats: [[['g_barrier', 0, -1.1], ['g_barrier', 0, 1.1]], [['cone', 0, -1.6], ['cone', 1.5, -0.8], ['cone', 3, 0]], [['g_barrier', 0, 1.2], ['cone', 0.5, -0.4]], [['cone', 0, 0], ['cone', 0, 0.8], ['cone', 0, -0.8]], [['g_barrier', 0, -1.1], ['g_barrier', 0.3, 1.1]]] },
  alley: { gap: [14, 11], pats: [[['g_bins', 0, 0]], [['g_keg', 0, -1.2], ['g_keg', 0.8, -0.5], ['g_keg', 1.5, 1.4]], [['g_crates', 0, -1.2], ['g_crates', 0, 1.2]], [['g_keg', 0, 0], ['g_keg', 0.6, 0.7], ['g_bins', 0, -2]], [['g_trolley', 0, 1], ['g_keg', 2, -0.6]]] },
  tunnel: { gap: [13, 11], pats: [[['g_barrier', 0, -1.1], ['g_barrier', 0, 1.1]], [['g_keg', 0, 1], ['g_keg', 0.5, 1.7], ['g_keg', 0.3, 0.3]], [['g_bins', 0, -1.2], ['g_bins', 0.3, 1.3]], [['g_crates', 0, 1.2], ['g_keg', 0, -0.8]]] },
};

// The shared chase, cut like the film: narration runs over it and the camera steals a glance from other angles.
// Whatever is still being said when the stretch ends carries on into the cutaway that follows.
class Leg extends Chase {
  static id = 'chase';
  start() {
    super.start();
    const g = this.g, o = this.o;
    this.cutT = 0; this.cut = null; this.nextCut = o.firstCut ?? 6; this.cuts = (o.cuts || []).slice();
    const all = g.lines(o.lines), heard = (g.flags[g.sc.id] ||= new Set()), rest = all.filter(l => !heard.has(l.id)), on = {};
    rest.forEach((l, i) => { on[i] = () => { heard.add(l.id); o.on?.[all.indexOf(l)]?.(this); }; });
    this.voice = g.over(rest, { on });
    this.own({ remove: () => { if (!this.result) g.hush(); } });
  }
  lay() {
    const S = STYLES[this.o.style]; if (!S) return super.lay();
    const o = this.o; this.o = { ...o, obstacles: false }; super.lay(); this.o = o;
    const R = this.R, span = R.len - this.s0, k = this.easier(1, 0.6);
    let s = this.s0 + Math.min(N.chaseFirstM, span * 0.25), i = 0;
    while (s < R.len - 12) {
      const [lo, hi] = this.room(s), u = (s - this.s0) / span, width = hi - lo, mid = (lo + hi) / 2, side = this.rand() < 0.5 ? -1 : 1;
      if (width > 2.4) {
        const fit = Math.min(1, width / 6);
        for (const [model, ds, dx] of S.pats[i % S.pats.length]) {
          const [hw, hd, low] = THINGS[model], off = mid + dx * side * fit, q = R.at(s + ds, off);
          this.obs.push({ s: s + ds, off, hw, hd, low: !!low, model, p: this.prop(model, [q.x, q.z, q.ry + (low ? 0 : this.r(-0.4, 0.4))]) });
        }
        if (i % 2 === 0) for (let j = 0; j < 2; j++) { const ls = s + 6 + j * 2.4, lo2 = clamp(mid - side * 1.2, lo + 0.3, hi - 0.3), q = R.at(ls, lo2); this.loot.push({ s: ls, off: lo2, p: this.prop(`g_loot${Math.floor(this.r(0, 5))}`, [q.x, q.z], { dy: 0.8, s: 1.8 }) }); }
        i++;
      }
      s += lerp(S.gap[0], S.gap[1], u) * k + this.r(0, 3);
    }
  }
  tick(dt, inp) {
    const g = this.g, left = this.R.len - this.s;
    // inserts: a second or two from another angle while the way ahead is clear
    if (this.cut) { this.cutT -= dt; if (this.cutT <= 0) { this.cut = null; g.camN++; if (this.buddy) this.buddy.want = undefined; } }
    else if ((this.nextCut -= dt) <= 0 && this.cuts.length && left > 30 && !this.obs.some(b => !b.done && b.s > this.s - 1 && b.s < this.s + 16)) this.insert(this.cuts.shift(), N.chaseCutSec);
    super.tick(dt, this.cut ? { ...inp, altHeld: false } : inp);
  }
  insert(c, sec) {
    this.cut = c; this.cutT = sec; this.nextCut = N.chaseCutEverySec; this.g.camN++;
    this.run = handheld(this.g, c.who || 'me', { ...CAMS[c.cam || 'face'], ...c });
    // for a look from the front Spud drops back alongside
    if (c.pair && this.buddy) { this.buddy.s = this.s - 0.9; this.buddy.off = clamp(this.off + (this.off > 0 ? -1.1 : 1.1), ...this.room(this.s)); this.buddy.want = this.buddy.off; }
  }
  crew(dt) { super.crew(dt); if (this.cut?.pair && this.buddy) { const b = this.buddy; b.s = this.s - 0.9; this.put(b.p, b.s, b.off); } }
  hit(ob) { if (!this.cut) super.hit(ob); }
  camera(dt) {
    const base = super.camera(dt);
    const crowd = this.o.folk;
    if (!this.cut) {
      if (crowd) crowd.keep = null;
      // lower and a little closer than the shared chase, so that the street towers over the runners
      const k = this.o.camIn ?? N.chaseCamIn;
      base.pos[0] = lerp(base.pos[0], this.me.x, k); base.pos[2] = lerp(base.pos[2], this.me.z, k);
      base.pos[1] += this.o.camUp ?? N.chaseCamDropM; base.at[1] += 0.2; base.fov += this.o.camFov ?? N.chaseCamFovDeg;
      return base;
    }
    if (crowd) crowd.keep = this.cut.who ? this.g.who(this.cut.who) : this.me;
    return this.run(dt);
  }
}

// Everyone runs under direction for a scripted stretch.
// `mate` places Spud: [across, behind].
function sprint(g, from, to, speed = 7, mate = [1.2, -5]) {
  const [me, spud, a, b] = cast(g, 'me', 'spud', 'guard', 'man2'), d = to[1] < from[1] ? 1 : -1;
  const put = (p, dx, dz) => { p.place([from[0] + dx, from[1] + dz * d, d > 0 ? PI : 0], 'idle').show(); p.gait = 'sprint'; return p.walk([to[0] + dx, to[1] + dz * d], { speed, direct: true }); };
  put(spud, mate[0], mate[1]); put(a, -1, 9); put(b, 1.3, 11); return put(me, 0, 0);
}
// Narration over cutaways between stretches. Lines left over from the stretch before are finished first.
function* cutaway(g, ref, cams) {
  if (g.voice || g.voiceQ.length) { const c = cams[0]; if (typeof c === 'function') { const r = c(); if (r?.mode) g.cam(r); } else g.cam(c); yield quiet(g, N.chaseCarrySec); }
  yield cuts(g, ref, cams, { keep: true });
}
// A camera gliding between two places.
const glideCam = (g, p0, p1, a0, a1, fov, sec) => { let t = 0; return g.cam({ mode: 'fn', fn: dt => { t = Math.min(sec, t + dt); const u = t / sec, L = (A, B) => A.map((v, i) => lerp(v, B[i], u)); return { pos: L(p0, p1), at: L(a0, a1), fov }; } }); };
const crew = { guard: ['guard', 'chase1', 'idle', { hidden: true }], man2: ['guard', 'chase2', 'idle', { hidden: true, voice: 'man2' }] };
const RUN = { chasers: ['guard', 'man2'], buddy: 'spud', lead: N.chaseLeadM, unit: 'saved' };

export default chapter({ id: 'chase', lines, games: { leg: Leg }, scenes: [
  scene({ id: 'cold', title: 'Choose Life', place: 'Princes Street, Edinburgh', set: 'princes', ...LOOK, music: 'chase', amb: 'traffic',
    me: ['renton', 'south'], cast: { spud: ['spud', 'south2'], ...crew }, extra: FOLK, need: CARS,
    *run(g) {
      // straight into the middle of it: feet hammering the slabs
      g.intensity = 1; g.grade({ rush: N.chaseRush }, 0);
      traffic(g, { x: -2.6, z0: 60, z1: 300, dir: -1, n: 4, models: CARS });
      traffic(g, { x: -6, z0: 60, z1: 300, dir: 1, n: 2, models: ['bus', 'cab'], speed: 7 });
      sprint(g, [6.2, 150], [6.2, 300], 7, [-1.1, 1.0]);
      const folk = princes(g, 130); folk.lane = { x: 5.8, half: 1.1 }; folk.keep = g.me;
      chaseCam(g, 'me', { ...CAMS.feet, side: -0.45, look: [0.1, 0.36, 0] });
      g.sfx('whoosh');
      const v = g.over('open.0');
      yield N.coldFeetSec;
      chaseCam(g, 'me', { ...CAMS.low, side: 0.4, look: [-0.2, 1.28, 0.15], to: { fwd: 1.2 }, sec: 4 });
      yield v;
      // and back to where it started
      g.music(null); g.ungrade(0); g.grade({ vhs: 0.8 }, 0);
      yield g.freeze('EARLIER', 'That same afternoon.', { sec: 1.6 });
    } }),

  scene({ id: 'lift', title: 'Five-finger discount', place: 'Macallan & Ross, Princes Street', set: 'shop', look: 'day', inside: 'day', music: 'sneaky', amb: 'room',
    me: ['renton', 'mid'], cast: { spud: ['spud', 'mid2', 'nervous'], guard: ['guard', 'a3', 'arms'], man2: ['guard', 'guard', 'arms', { voice: 'man2', hidden: true }], woman: ['woman', 'a7', 'look'], clerk: ['woman2', 'clerk', 'idle', { extra: true }] },
    *run(g) {
      const [spud, guard, g2, shopper] = cast(g, 'spud', 'guard', 'man2', 'woman');
      yield over(g, 'open.1', camAt([-1.5, 2.6, 5.0], [-1.5, 1.2, -1], 55, { to: [-1.5, 2.2, 3.6], dur: 4, dof: 0.2 }));
      yield over(g, 'plan.0', camOn(g, spud, { a: 0.5, d: 1.6, fov: 38 }));
      yield g.say('plan.1');
      spud.follow('me', 1.6);
      g.over('plan.2-3');
      const item = (at, label, prop, i) => ({ at, label, prop, propAt: g.near(at, 0.55), dy: 1.05, over: `lift.${i}`, propOpts: { s: 1.6 } });
      yield g.play('sneak', { goal: 'Fill your pockets', verb: 'Pocket', need: 3, unit: 'lifted', why: 'The store detective had you',
        items: [item('a9', 'Lift the sunglasses', 'g_loot0', 0), item('a5', 'Lift the cufflinks', 'g_wallet', 1), item('a4', 'Lift the tie', 'g_loot3', 2), item('a6', 'Lift the aftershave', 'g_loot2', 3), item('a8', 'Lift the radio', 'g_stereo', 4)],
        guards: [{ id: 'guard', route: [[4.2, -5.5], [1.5, -5.5], [1.5, 2.5], [4.2, 2.5]], sight: 5, speed: 0.9 }], barks: { huh: 'slip' } });
      g.hush();
      yield g.cut(() => { spud.unfollow(); g.me.place([-1.5, 3.2, PI]); spud.place([-1.2, 2.2, 0], 'idle'); shopper.place([-0.6, 4.3, PI + 0.6]); }, 0.2);
      yield g.say('haul.1-3', { on: { 1: () => spud.hold('g_loot4') } });
      spud.hold(null); g.me.face(shopper, true);
      yield g.say('browse');
      // rumbled
      guard.place([1.5, -1, 0]).show(); guard.face(g.me, true); g.music(null); g.sfx('sting');
      g.frame(guard, 'close', { side: 0.2, fov: 40 });
      yield g.say('spotted.0', { cam: false }); g.autoCam();
      g2.place([-3.5, 4.5, 1.9]).show(); g2.face(g.me, true); guard.walk([1.5, 2.6], { speed: 2.5, face: g.me });
      face(g.me, spud, false);
      yield g.say('spotted.1-2');
      g.frame(g2, 'mid', { side: -0.3 }); yield g.say('spotted.3', { cam: false });
      g.frame([g.me, spud], 'two', { side: 1.4 }); yield g.say('spotted.4', { cam: false });
      g.music('chase'); g.intensity = 1; g.frame(g.me, 'close', { side: 0.3 });
      yield g.say('spotted.5', { cam: false });
      g.me.run('door'); spud.run('door'); g.sfx('alarm'); g.shake(0.3); yield 0.7;
    } }),

  scene({ id: 'street', title: 'Leg it', place: 'Princes Street', set: 'princes', ...LOOK, music: 'chase', amb: 'traffic', card: false,
    me: ['renton', 'south'], cast: { spud: ['spud', 'south2'], ...crew },
    extra: FOLK, need: [...CARS, ...KIT],
    *run(g) {
      g.intensity = 1;
      const barks = { trip: 'stumble', close: 'guardbarks', all: ['spudbarks', 'bystanders'] };
      sprint(g, [5.6, 262], [5.6, 340], 7, [0.85, 0.8]);
      const folk = princes(g, 130); folk.lane = { x: 6, half: 1.1 }; folk.keep = g.me;
      chaseCam(g, 'me', CAMS.face);
      const t0 = g.time;
      yield g.over('litany1.0');
      const z = 325 - 7 * (g.time - t0);
      folk.lane = { x: 5, half: N.chaseLaneM }; folk.keep = null; g.me.place([5, z, PI]);
      // through the Saturday shoppers on the pavement
      yield g.play('leg', { ...RUN, goal: 'Outrun the store detectives', route: [[5, z], [5, 196]], style: 'market', pace: N.chasePace, quiet: true, weight: 0.6,
        traffic: { off: -7.6, n: 5, models: CARS }, crowd: 10, lines: ['litany1.1-3'], folk, firstCut: 0.3,
        cuts: [{ cam: 'face', pair: true, side: 0, look: [0, 1.4, 0.2], fwd: 1.5, fov: 46 }, { cam: 'feet' }, { cam: 'low', who: 'spud' }], barks });
      folk.lane = null;

      // up over the gardens to the castle
      const T = traffic(g, { x: -2.6, z0: 60, z1: 260, dir: -1, n: 4, models: CARS });
      sprint(g, [5, 196], [5, 100], 6.5);
      yield cutaway(g, 'castle', [
        () => glideCam(g, [4, 5, 160], [-6, 12, 146], [-165, 52, 110], [-165, 58, 112], 34, 9),
      ]);
      T.remove();

      // off the kerb and down the roadworks in the near lane
      g.me.place([-3.2, 190, PI]); g.sfx('horn', 0.7);
      yield g.play('leg', { ...RUN, goal: 'Take to the road', route: [[-3.2, 190], [-3.2, 74], [3.5, 63]], style: 'road', width: 2.6, pace: N.chaseRoadPace, crowd: false, camUp: -0.4, camFov: 0,
        traffic: { road: [[-8.2, 40], [-8.2, 230]], n: 8, speed: 12, models: CARS }, lines: ['mid', 'litany2.0-1'], firstCut: 0.3,
        cuts: [{ cam: 'low', who: 'spud', side: 0.6 }, { cam: 'face', who: 'guard', fwd: 1.6, look: [0, 1.4, 0.2] }, { cam: 'flank', side: -1.4 }], barks });
      sprint(g, [5, 110], [5, 62], 6);
      yield cutaway(g, 'litany2.2-3', [
        () => glideCam(g, [-11, 9, 150], [-12, 12, 140], [12, 9, 112], [12, 10, 104], 42, 7),
        () => { sprint(g, [6.5, 96], [6.5, 60], 6, [-1.1, 0.6]); folk.lane = { x: 6, half: 1.4 }; folk.keep = g.me; return chaseCam(g, 'me', { side: -0.4, fwd: 2.6, h: 1.3, look: [0.5, 1.35, 0], fov: 40 }); },
      ]);
      g.who('spud').run([8.5, 58]); g.me.run([8.3, 60]); yield 0.5;
    } }),

  scene({ id: 'arches', title: 'Under the arches', place: 'Calton Road', set: 'princes', ...LOOK, music: null, amb: 'traffic',
    me: ['renton', [9.9, 59.6, -PI / 2], 'lean'], cast: { spud: ['spud', [9.7, 60.5, -PI / 2 - 0.5], 'lean'], ...crew },
    extra: FOLK, need: KIT,
    *run(g) {
      const [spud, a, b] = cast(g, 'spud', 'guard', 'man2');
      const T1 = traffic(g, { x: -2.6, z0: -10, z1: 200, dir: -1, n: 4 }), T2 = traffic(g, { x: -6, z0: -10, z1: 200, dir: 1, n: 4, models: CARS.slice().reverse() });
      const folk = princes(g, 90, { clear: [[8.5, 60, 4.5], [6.5, 63, 4]] }); folk.lane = { x: 5.8, half: 1.7, z0: 55, z1: 95 };
      underpass(g, -90, -62);
      g.sfx('breath');
      yield over(g, 'breather.0-2', camAt([6.9, 1.45, 58.9], [9.8, 1.4, 60.05], 40, { to: [7.5, 1.45, 59.2], dur: 8, dof: 0.6, handheld: 0.3, rig: { on: [g.me, spud], key: 1.2, fill: 1.3 } }), { on: { 2: () => spud.pose('idle') } });
      a.place([5, 82, PI]).show(); b.place([6.5, 84, PI]).show(); g.me.pose('idle'); g.sfx('sting');
      folk.keep = a; g.shot([6.5, 1.6, 62], [5.5, 1.5, 82], { fov: 22, dof: 0.8, focus: a, handheld: 0.6 }); a.run([5, 70]); b.run([6.5, 72]);
      yield g.say('breather.3', { cam: false });
      g.me.place([8.4, 59.4, 0.3]); spud.place([8.0, 60.7, 0.6]);
      folk.keep = null; a.halt(); b.halt(); face(g.me, spud);
      g.cam(fr(spud, 'mcu', undefined, { abs: -0.45, fixed: true, handheld: 0.5, rig: { key: 1.2, fill: 1.3 } })); yield g.say('breather.4', { cam: false });
      g.frame([g.me, spud], 'two', { abs: -1.5, handheld: 0.4, rig: { key: 1.2, fill: 1.3 } });
      const i = yield ask(g, 'Which way?', 'choice', 'ABC', { limit: N.choiceSec, cam: false });
      g.music('chase'); g.intensity = 1;
      yield g.say('go', { cam: false });
      const barks = { trip: 'stumble', close: 'guardbarks', all: ['archbarks', 'spudbarks'] };
      g.me.place([5.5, 58, PI]); folk.clear = []; folk.lane = { x: 5.2, half: N.chaseLaneM };
      yield g.play('leg', { ...RUN, goal: i === 0 ? 'Make for the steps' : i === 1 ? 'Lose them under the bridge' : 'Jog for your life', route: [[5.5, 58], [5, -8], [4, -20], [1.9, -32], [1, -44], [1, -60]],
        style: 'alley', pace: N.chasePace, lead: i === 2 ? 9 : N.chaseLeadM, crowd: 8, quiet: true, weight: 0.6, lines: 'litany3', folk, firstCut: 0.3,
        cuts: [{ cam: 'low', pair: true }], barks });
      T1.remove(); T2.remove();

      // waiting in the dark of the tunnel
      yield cutaway(g, 'litany4.0', [
        () => { sprint(g, [1.6, -78], [1.6, -130], 3.5, [-1.3, -1.2]); return glideCam(g, [1.3, 1.4, -69], [1.2, 1.5, -74], [1, 3.2, -95], [1, 3.0, -95], 46, 8); },
      ]);

      // the last dash through the tunnel
      g.me.place([1, -38, PI]);
      yield g.play('leg', { ...RUN, goal: 'Make for the daylight', route: [[1, -38], [1, -96], [0.3, -104]], style: 'tunnel', pace: N.chasePace + 0.05, lead: 10, crowd: false, firstCut: 3,
        lines: 'litany4.1', cuts: [{ cam: 'feet', side: 0.2 }], barks, camUp: -0.3, camFov: -6 });
      if (g.voice || g.voiceQ.length) { sprint(g, [1, -80], [1, -130], 5, [-1.1, 0.8]); chaseCam(g, 'me', { ...CAMS.low, fwd: 2.2, rig: { key: 0.5, fill: 0.6 } }); yield quiet(g, N.chaseCarrySec); }
    } }),

  scene({ id: 'bonnet', title: 'Horizontal', place: 'Calton Road', set: 'princes', ...CUT, music: 'chase', amb: 'street', card: false,
    me: ['renton', [1, -96, PI]], cast: { spud: ['spud', [2, -100, PI]], ...crew, driver: ['man', [8, -111.5, -PI / 2], 'angry', { hidden: true }] },
    props: { car: ['n_motor', [24, -111, -PI / 2]] },
    *run(g) {
      const [spud, a, b, driver] = cast(g, 'spud', 'guard', 'man2', 'driver'), car = g.props.car, me = g.me;
      forms(g);
      // out of the tunnel mouth, seen from across the junction
      sprint(g, [1, -88], [0.5, -130], 7, [-1.2, -3]);
      g.shot([-1.2, 1.0, -113], [1, 2.0, -95], { fov: 32, to: [-1.0, 1.1, -112], dur: 3, dof: 0.3, handheld: 0.4 });
      yield 1.6;
      g.over('car', { now: true }); g.sfx('horn'); g.sfx('brakes');
      // the car slews to a stop across the junction, its nose toward the long wall
      const X = -5, Z = -110.6, RY = -0.68, fx = Math.sin(RY), fz = Math.cos(RY);
      const at = (f, s = 0, y) => y === undefined ? [X + fx * f + fz * s, Z + fz * f - fx * s] : [X + fx * f + fz * s, y, Z + fz * f - fx * s];
      me.place([...at(2.8, 2.4), RY + PI + 1.3]); me.walk(at(2.3, 0.2), { speed: 5, direct: true });
      spud.place([...at(3, -4), PI]); spud.walk([-4, -120], { speed: 6, direct: true });
      a.place([0.5, -100, PI]); b.place([2, -98, PI]);
      a.walk([-1, -106], { speed: 4, direct: true }); b.walk([1.5, -105], { speed: 4, direct: true });
      // low and close, the car bearing down behind him
      g.shot(at(4.2, -0.9, 1.05), at(1.5, 0.6, 1.15), { fov: 52, dof: 0.3, roll: 0.07, handheld: 0.8 });
      car.x = X + 10; car.z = Z - 0.8; car.ry = -PI / 2; car.v = 14; g.slowmo(0.45, 1.2);
      yield g.glide(car, { x: X, z: Z, ry: RY }, 0.75, { ease: 'out' }); car.v = 0;
      // impact
      g.sfx('thud'); g.sfx('bump'); g.shake(0.7); g.hitstop(120); g.music(null);
      g.tween(0.5, u => { car.rx = Math.sin(u * PI) * 0.035; });
      const [hx, hz] = at(2.08, 0.05);
      me.halt(); me.b.free = true; me.place([hx, 0.76, hz, RY + PI], 'bonnet'); me.form = 'bonnet'; me.formK = 1;
      a.halt(); b.halt();
      for (let i = 0; i < 5; i++) { const p = g.prop(`g_loot${i}`, at(2.2, 0, 1.2).concat(i), { s: 1.3 }), [lx, lz] = at(2.6 + g.rand() * 1.2, -1.2 - i * 0.35); g.glide(p, { x: lx, y: 0.02, z: lz }, 0.6, { arc: 0.6 }); }
      g.burst('dust', at(0, 0, 0.2), 10, 1);
      g.shot(at(3.4, -2.0, 1.5), at(1.5, 0, 1.0), { fov: 48, dof: 0.4, roll: -0.05, handheld: 0.6 });
      yield 1.0;
      me.formK = 0;
      driver.place([...at(0.1, -1.35), RY], 'angry').show(); g.sfx('slam'); driver.face(me, true);
      g.cam(single(g, driver, { a: -0.2, d: 1.6, h: -0.25, size: 0.9, dof: 0.6, handheld: 0.5 }));
      yield g.say('driver', { cam: false });
      // seen through the windscreen, from where the driver sat
      const eye = at(0.35, 0.05, 1.22);
      const grin = single(g, me, { from: eye, size: 0.72, drop: 0.16, dof: 0.45, push: 0.03, hide: ['driver', 'guard', 'man2', 'spud'], handheld: 0.25, rig: { key: 0.8, rim: 1.2 } });
      g.cam(grin); me.mood('amused'); me.look(eye);
      yield ask(g, 'Anything to say?', 'grin', 'ABC', { cam: false, limit: N.choiceSec });
      me.mood('joy'); me.react('laugh'); me.formK = 1;
      yield 0.3;
      yield g.freeze('RENTON', 'Unemployed. Horizontal.', { say: 'freeze' });
      g.music('title'); me.look(null); me.formK = 0;
      spud.place([-2.5, -118, -0.9]); spud.face(me, true); spud.act('wave', 1.2);
      a.place([0.5, -104, PI], 'idle'); b.place([2, -102.5, PI], 'idle'); a.face(me, true); b.face(me, true);
      yield over(g, 'after.0', single(g, spud, { a: 0.2, d: 2.6, size: 1.2, dof: 0.6, handheld: 0.5 }));
      g.cam(single(g, me, { a: 0.6, d: 2.2, h: 0.35, size: 1.5, drop: 0.2, dof: 0.4, push: -0.2, dur: 7 }));
      yield g.say('after.1', { cam: false });
      me.form = null; me.b.free = false; me.place([...at(2.6, -1.0), PI], 'idle'); g.sfx('land');
      me.gait = 'sprint'; me.walk([[-2.5, -115], [-2, -138]], { speed: 6.5 }); spud.gait = 'sprint'; spud.walk([[-1, -120], [-1, -139]], { speed: 5.5 });
      a.walk([[-1, -110], [0, -125]], { speed: 5 }); b.walk([[1, -110], [1.5, -124]], { speed: 5 });
      g.shot([3.5, 2.6, -106.5], [-3, 1, -116], { fov: 45, to: [2.5, 5.5, -109], atTo: [-1, 1, -126], dur: 7, dof: 0 });
      yield g.say('after.2', { cam: false });
      yield end(g, 0.6);
    } }),
] });
