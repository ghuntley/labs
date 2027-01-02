// Choose Life: a morning's shoplifting and the run down Princes Street.
import { chapter, scene } from '../../core/script.js';
import { Chase } from '../../play/run.js';
import lines from './lines/chase.js';
import { N, PI, ask, ride, over, cuts, camAt, camOn, traffic, end, cast, face, clamp, lerp, quiet, passers } from './kit.js';

const CARS = ['n_hatch', 'n_cab', 'n_hatch2', 'n_saloon', 'n_estate', 'n_cab'];
const LOOK = { look: 'overcast', lookMod: { sat: 1.05, con: 1.12, sunI: 1.6, fog: 0.0035, tint: [1.03, 1.0, 0.96] } };
const KIT = ['g_crates', 'g_barrier', 'g_bins', 'g_bench', 'g_stall', 'g_aboard', 'g_trolley', 'g_keg', 'cone', 'g_loot0', 'g_loot1', 'g_loot2', 'g_loot3', 'g_loot4'];
const FOLK = ['man', 'woman', 'woman2', 'oldman', 'woman3', 'oldwoman', 'man2', 'man3'];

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
    this.cutT = 0; this.cut = null; this.nextCut = o.firstCut ?? 6; this.cuts = (o.cuts || []).slice(); this.rush = 0;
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
    if (this.cut) { this.cutT -= dt; if (this.cutT <= 0) { this.cut = null; g.camN++; } }
    else if ((this.nextCut -= dt) <= 0 && this.cuts.length && left > 30 && !this.obs.some(b => !b.done && b.s > this.s - 1 && b.s < this.s + 18)) this.insert(this.cuts.shift(), N.chaseCutSec);
    super.tick(dt, this.cut ? { ...inp, altHeld: false } : inp);
    const rush = this.v > 7.4 * this.pace * 1.1 ? N.chaseRush : 0;
    if (rush !== this.rush) { this.rush = rush; g.grade({ rush }, 4); }
  }
  insert(c, sec) { this.cut = c; this.cutT = sec; this.nextCut = N.chaseCutEverySec; this.g.camN++; }
  hit(ob) { if (!this.cut) super.hit(ob); }
  camera(dt) {
    const base = super.camera(dt);
    if (!this.cut) { if (this.o.camUp) { base.pos[1] += this.o.camUp; base.fov += this.o.camFov || 0; } return base; }
    const c = this.cut, p = c.who ? this.g.who(c.who) : this.me, a = p.ry + c.a;
    return { pos: [p.x + Math.sin(a) * c.d, p.y + c.h + Math.sin(this.t * 14) * 0.02, p.z + Math.cos(a) * c.d], at: c.at || [p.x, p.y + c.ly, p.z], fov: c.fov || 55 };
  }
}

// Everyone runs under direction for a scripted stretch.
function sprint(g, from, to, speed = 7) {
  const [me, spud, a, b] = cast(g, 'me', 'spud', 'guard', 'man2');
  const put = (p, dx, dz) => { p.place([from[0] + dx, from[1] + dz, PI], 'idle').show(); p.gait = 'sprint'; return p.walk([to[0] + dx, to[1] + dz], { speed, direct: true }); };
  put(spud, 1.2, -5); put(a, -1, 9); put(b, 1.3, 11); return put(me, 0, 0);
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
      traffic(g, { x: -2.6, z0: 150, z1: 340, dir: -1, n: 3, models: CARS });
      passers(g, 8, [7.8, 230, 9.2, 320]);
      sprint(g, [5, 318], [5, 200]);
      ride(g, 'me', { a: 0.45, d: 1.9, h: 0.3, ly: 0.35, fov: 52, sway: 0.04, ahead: 0.3 });
      g.sfx('whoosh');
      const v = g.over('open.0');
      yield N.coldFeetSec;
      ride(g, 'me', { a: -0.5, d: 3.0, h: 1.1, ly: 1.4, fov: 58, sway: 0.04 });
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
      yield g.cut(() => { spud.unfollow(); g.me.place([-1.5, 3.2, 0]); spud.place([-1.2, 2.2, 0], 'idle'); shopper.place([-0.6, 4.3, PI + 0.6]); }, 0.2);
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
      sprint(g, [5, 325], [5, 200]);
      ride(g, 'me', { a: -0.35, d: 2.6, h: 1.0, ly: 1.45, fov: 55 });
      yield g.over('litany1.0');
      const z = g.me.z;
      // through the Saturday shoppers on the pavement
      yield g.play('leg', { ...RUN, goal: 'Outrun the store detectives', route: [[5, z], [5, 196]], style: 'market', pace: N.chasePace, quiet: true, weight: 0.6,
        traffic: { off: -7.6, n: 5, models: CARS }, crowd: 14, lines: ['litany1.1-3'],
        cuts: [{ a: 0.2, d: 1.4, h: 0.25, ly: 0.3, fov: 55 }, { who: 'spud', a: -0.4, d: 2.4, h: 1.3, ly: 1.4 }], barks });

      // up over the gardens to the castle
      const T = traffic(g, { x: -2.6, z0: 60, z1: 260, dir: -1, n: 4, models: CARS });
      sprint(g, [5, 196], [5, 100], 6.5);
      yield cutaway(g, 'castle', [
        () => glideCam(g, [2, 8, 150], [-8, 18, 140], [-165, 58, 110], [-165, 64, 110], 44, 9),
      ]);
      T.remove();

      // off the kerb and down the roadworks in the near lane
      g.me.place([-3.2, 190, PI]); g.sfx('horn', 0.7);
      yield g.play('leg', { ...RUN, goal: 'Take to the road', route: [[-3.2, 190], [-3.2, 74], [3.5, 63]], style: 'road', width: 2.6, pace: N.chaseRoadPace, crowd: false, camUp: -0.35, camFov: 4,
        traffic: { road: [[-8.2, 40], [-8.2, 230]], n: 8, speed: 12, models: CARS }, lines: ['mid', 'litany2.0-1'],
        cuts: [{ who: 'guard', a: 0.3, d: 3, h: 1.1, ly: 1.4 }, { a: 1.3, d: 3.5, h: 0.8, ly: 1.2 }], barks });
      sprint(g, [5, 110], [5, 62], 6);
      yield cutaway(g, 'litany2.2-3', [
        () => glideCam(g, [-6, 14, 120], [-10, 18, 112], [60, 22, 150], [60, 24, 170], 45, 7),
        () => { sprint(g, [5, 96], [5, 60], 6); g.who('spud').place([6.2, 95.5, PI]); g.who('spud').walk([6.2, 59.5], { speed: 6, direct: true }); return g.cam({ mode: 'fn', fn: () => ({ pos: [5.6, 1.5, g.me.z - 3.6], at: [5.6, 1.4, g.me.z], fov: 50 }) }); },
      ]);
      g.who('spud').run([8.5, 58]); g.me.run([8.3, 60]); yield 0.5;
    } }),

  scene({ id: 'arches', title: 'Under the arches', place: 'Calton Road', set: 'princes', ...LOOK, music: null, amb: 'traffic',
    me: ['renton', [9.9, 59.6, -PI / 2], 'lean'], cast: { spud: ['spud', [9.7, 60.5, -PI / 2 - 0.5], 'lean'], ...crew },
    extra: FOLK, need: KIT,
    *run(g) {
      const [spud, a, b] = cast(g, 'spud', 'guard', 'man2');
      const T1 = traffic(g, { x: -2.6, z0: -10, z1: 200, dir: -1, n: 4 }), T2 = traffic(g, { x: -6, z0: -10, z1: 200, dir: 1, n: 4, models: CARS.slice().reverse() });
      g.sfx('breath');
      yield over(g, 'breather.0-2', camAt([6.6, 1.5, 58.6], [9.8, 1.3, 60], 42, { to: [7.3, 1.5, 59], dur: 8 }), { on: { 2: () => spud.pose('idle') } });
      a.place([5, 82, PI]).show(); b.place([6.5, 84, PI]).show(); g.me.pose('idle'); g.sfx('sting');
      g.shot([6.5, 1.6, 62], [5.5, 1.5, 82], { fov: 22 }); a.run([5, 70]); b.run([6.5, 72]);
      yield g.say('breather.3', { cam: false });
      g.me.place([8.2, 59.5, 0.3]); spud.place([8.4, 60.8, 0.6]);
      g.cam(camOn(g, spud, { a: -1.6, d: 1.8 })); yield g.say('breather.4', { cam: false });
      a.halt(); b.halt(); face(g.me, spud);
      g.frame([g.me, spud], 'two', { side: 1.5 });
      const i = yield ask(g, 'Which way?', 'choice', 'ABC', { limit: N.choiceSec, cam: false });
      g.music('chase'); g.intensity = 1;
      yield g.say('go', { cam: false });
      const barks = { trip: 'stumble', close: 'guardbarks', all: ['archbarks', 'spudbarks'] };
      g.me.place([5.5, 58, PI]);
      yield g.play('leg', { ...RUN, goal: i === 0 ? 'Make for the steps' : i === 1 ? 'Lose them under the bridge' : 'Jog for your life', route: [[5.5, 58], [5, -8], [4, -20], [1.9, -32], [1, -44], [1, -60]],
        style: 'alley', pace: N.chasePace, lead: i === 2 ? 9 : N.chaseLeadM, crowd: 8, quiet: true, weight: 0.6, lines: 'litany3',
        cuts: [{ a: -0.3, d: 2.8, h: 0.9, ly: 1.4 }], barks });
      T1.remove(); T2.remove();

      // waiting in the dark of the tunnel
      yield cutaway(g, 'litany4.0', [
        () => { sprint(g, [1, -50], [1, -100], 4); return glideCam(g, [1.5, 1.2, -96], [1.2, 2.2, -94], [1, 2.2, -60], [1, 1.5, -70], 40, 8); },
      ]);

      // the last dash through the tunnel
      g.me.place([1, -38, PI]);
      yield g.play('leg', { ...RUN, goal: 'Make for the daylight', route: [[1, -38], [1, -96], [0.3, -104]], style: 'tunnel', pace: N.chasePace + 0.05, lead: 10, crowd: false, firstCut: 3,
        lines: 'litany4.1', cuts: [{ a: 0.1, d: 1.6, h: 0.3, ly: 0.4, fov: 62 }], barks });
      if (g.voice || g.voiceQ.length) { sprint(g, [1, -80], [1, -130], 5); ride(g, 'me', { a: 0.2, d: 3, h: 1.2, ly: 1.4, fov: 55 }); yield quiet(g, N.chaseCarrySec); }
    } }),

  scene({ id: 'bonnet', title: 'Horizontal', place: 'Calton Road', set: 'princes', ...LOOK, music: 'chase', amb: 'street', card: false,
    me: ['renton', [1, -96, PI]], cast: { spud: ['spud', [2, -100, PI]], ...crew, driver: ['man', [8, -111.5, -PI / 2], 'angry', { hidden: true }] },
    props: { car: ['n_hatch', [30, -110, -PI / 2]] },
    *run(g) {
      const [spud, a, b, driver] = cast(g, 'spud', 'guard', 'man2', 'driver'), car = g.props.car, me = g.me;
      // out of the tunnel mouth, seen from across the junction
      sprint(g, [1, -88], [0.5, -130]);
      g.shot([-1.5, 1.1, -113], [1, 1.8, -95], { fov: 34, to: [-1.2, 1.2, -112], dur: 3 });
      yield 1.6;
      g.over('car', { now: true }); g.sfx('horn'); g.sfx('brakes');
      g.shot([6, 1.3, -104.5], [1, 1.0, -110], { fov: 50 });
      me.place([0.8, -106.5, PI]); me.walk([0.6, -110], { speed: 6, direct: true });
      spud.place([-1.5, -112, PI]); spud.walk([-3, -122], { speed: 6, direct: true });
      a.place([0, -92, PI]); b.place([2, -90, PI]);
      car.x = 14; car.v = 14; g.slowmo(0.45, 1.2);
      yield g.glide(car, { x: 2.6, z: -110 }, 0.75, { ease: 'out' }); car.v = 0;
      // impact
      g.sfx('thud'); g.sfx('bump'); g.shake(0.7); g.hitstop(120); g.music(null);
      me.halt(); me.b.free = true; me.place([1.3, 0.7, -110, -PI / 2], 'recline');
      for (let i = 0; i < 5; i++) { const p = g.prop(`g_loot${i}`, [0.5, 1.2, -110, i], { s: 1.3 }); g.glide(p, { x: -0.6 - g.rand() * 1.5, y: 0.02, z: -113 + i * 0.5 }, 0.6, { arc: 0.6 }); }
      g.shot([-1.6, 1.9, -111.6], [1.5, 1.3, -110], { fov: 45 });
      yield 1.0;
      driver.place([3.0, -111.4, -PI / 2 - 0.4], 'angry').show(); g.sfx('slam'); driver.face(me, true);
      g.shot([0.6, 1.7, -112.2], [3.0, 1.55, -111.4], { fov: 38 });
      yield g.say('driver', { cam: false });
      const grin = camAt([-0.3, 1.75, -110.6], [1.6, 1.55, -110], 38, { dof: 0.7 });
      g.cam(grin); me.mood('amused');
      yield ask(g, 'Anything to say?', 'grin', 'ABC', { cam: false, limit: N.choiceSec });
      me.mood('joy');
      yield 0.3;
      yield g.freeze('RENTON', 'Unemployed. Horizontal.', { say: 'freeze' });
      g.music('title');
      spud.place([-2.5, -118, 0.4]); spud.act('wave', 1.2);
      a.place([0.5, -99, PI], 'idle'); b.place([2, -97, PI], 'idle');
      yield over(g, 'after.0', camAt([0, 1.5, -112], [-2.5, 1.5, -118], 35));
      g.shot([-1.0, 2.0, -108.6], [1.6, 1.4, -110], { fov: 40, to: [-2.6, 2.6, -107.5], dur: 7 });
      yield g.say('after.1', { cam: false });
      me.b.free = false; me.place([-0.4, -110.5, PI], 'idle'); g.sfx('land');
      me.gait = 'sprint'; me.walk([-3, -138], { speed: 6.5, direct: true }); spud.gait = 'sprint'; spud.walk([-2, -139], { speed: 5.5, direct: true });
      a.walk([0, -125], { speed: 5, direct: true }); b.walk([1.5, -124], { speed: 5, direct: true });
      g.shot([4, 3.5, -104], [-2, 1, -125], { fov: 45, to: [3, 6, -106], dur: 7, dof: 0 });
      yield g.say('after.2', { cam: false });
      yield end(g, 0.6);
    } }),
] });
