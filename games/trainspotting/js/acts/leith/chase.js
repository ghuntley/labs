// Choose Life: a morning's shoplifting and the run down Princes Street.
import { chapter, scene } from '../../core/script.js';
import { Chase } from '../../play/run.js';
import lines from './lines/chase.js';
import { N, PI, ask, ride, over, camAt, camOn, traffic, end, cast, face } from './kit.js';

const CARS = ['n_hatch', 'n_cab', 'n_hatch2', 'n_saloon', 'n_estate', 'n_cab'];
const LOOK = { look: 'overcast', lookMod: { sat: 1.05, con: 1.12, sunI: 1.6, fog: 0.0035, tint: [1.03, 1.0, 0.96] } };

// The shared chase, cut like the film: narration runs over it, and while there is more to say
// the run jump-cuts back up the street instead of ending.
class Leg extends Chase {
  static id = 'chase';
  start() {
    super.start();
    const g = this.g, o = this.o;
    this.laps = 0; this.cutT = 0; this.cut = null; this.nextCut = o.firstCut ?? 9; this.cuts = (o.cuts || []).slice();
    g.hush();
    const all = g.lines(o.lines), heard = (g.flags[g.sc.id] ||= new Set()), rest = all.filter(l => !heard.has(l.id)), on = {};
    rest.forEach((l, i) => { on[i] = () => { heard.add(l.id); o.on?.[all.indexOf(l)]?.(this); }; });
    this.voice = g.over(rest, { on });
    this.own({ remove: () => { if (!this.result) g.hush(); } });
  }
  get talking() { return !this.voice.done; }
  tick(dt, inp) {
    const o = this.o, g = this.g, left = this.R.len - this.s;
    const remain = (g.voice ? g.voice.dur - g.voice.t : 0) + g.voiceQ.reduce((s, q) => s + g.durOf(q.line) + 0.35, 0);
    if (o.loop && this.talking && !this.cut && this.s > o.loop[1] && remain > left / 7.5 + 3 && this.laps < 2) this.lap(o.loop[0]);
    // inserts: a second or two from another angle while the way ahead is clear
    if (this.cut) { this.cutT -= dt; if (this.cutT <= 0) { this.cut = null; g.camN++; } }
    else if ((this.nextCut -= dt) <= 0 && this.cuts.length && left > 40 && !this.obs.some(b => !b.done && b.s > this.s - 1 && b.s < this.s + 22)) this.insert(this.cuts.shift(), N.chaseCutSec);
    super.tick(dt, this.cut ? { ...inp, altHeld: false } : inp);
  }
  insert(c, sec) { this.cut = c; this.cutT = sec; this.nextCut = 10; this.g.camN++; }
  hit(ob) { if (!this.cut) super.hit(ob); }
  lap(to) {
    const g = this.g, d = to - this.s; this.laps++;
    this.s = to; this.s0 = to;
    for (const b of this.obs) b.p.remove(); for (const l of this.loot) l.p.remove(); for (const f of this.folk) f.p.remove(); for (const c of this.cars) c.p.remove();
    const got = this.got; this.lay(); this.got = got;
    if (this.buddy) this.buddy.s += d;
    this.put(this.me, this.s, this.off); this.me.jumped = (this.me.jumped || 0) + 1;
    this.crew(0.016); g.flash(0.2); g.sfx('whoosh'); g.camN++;
    this.cut = this.o.lapCut || { a: 0.3, d: 3.2, h: 1.2, ly: 1.3, fov: 55 }; this.cutT = 1.8;
  }
  camera(dt) {
    const base = super.camera(dt); if (!this.cut) return base;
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
const crew = { guard: ['guard', 'chase1', 'idle', { hidden: true }], man2: ['guard', 'chase2', 'idle', { hidden: true, voice: 'man2' }] };

export default chapter({ id: 'chase', lines, games: { leg: Leg }, scenes: [
  scene({ id: 'lift', title: 'Choose Life', place: 'Princes Street, Edinburgh', set: 'shop', look: 'day', inside: 'day', music: 'sneaky', amb: 'room',
    me: ['renton', 'mid'], cast: { spud: ['spud', 'mid2', 'nervous'], guard: ['guard', 'a3', 'arms'], man2: ['guard', 'guard', 'arms', { voice: 'man2', hidden: true }], woman: ['woman', 'a7', 'look'], clerk: ['woman2', 'clerk', 'idle', { extra: true }] },
    *run(g) {
      const [spud, guard, g2, shopper] = cast(g, 'spud', 'guard', 'man2', 'woman');
      yield over(g, 'open.0', camAt([-1.5, 2.7, 5.5], [-1.5, 1.2, -1], 55, { to: [-1.5, 2.2, 3.6], dur: 6, dof: 0.2 }));
      yield over(g, 'open.1', camOn(g, spud, { a: 0.5, d: 1.6, fov: 38 }));
      yield g.say('plan');
      spud.follow('me', 1.6);
      const item = (at, label, prop, i) => ({ at, label, prop, propAt: g.near(at, 0.55), dy: 1.05, over: `lift.${i}`, propOpts: { s: 1.6 } });
      yield g.play('sneak', { goal: 'Fill your pockets', verb: 'Pocket', need: 4, unit: 'lifted', why: 'The store detective had you',
        items: [item('a9', 'Lift the sunglasses', 'g_loot0', 0), item('a5', 'Lift the cufflinks', 'g_wallet', 1), item('a4', 'Lift the tie', 'g_loot3', 2), item('a6', 'Lift the aftershave', 'g_loot2', 3), item('a8', 'Lift the radio', 'g_stereo', 4)],
        guards: [{ id: 'guard', route: [[4.2, -5.5], [1.5, -5.5], [1.5, 2.5], [4.2, 2.5]], sight: 5, speed: 0.9 }], barks: { huh: 'slip' } });
      yield g.cut(() => { spud.unfollow(); place2(g, spud); shopper.place([1.5, 0.5, PI]); });
      yield g.say('haul', { on: { 2: () => spud.hold('g_loot4') } });
      spud.hold(null);
      yield g.cut(() => { g.me.place([-1.5, 3.2, 0]); spud.place([-1.2, 2.2, 0]); shopper.place([-0.6, 4.3, PI + 0.6]); });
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
    me: ['renton', 'south'], cast: { spud: ['spud', 'south2'], ...crew, busker: ['man3', 'busker', 'dance2', { voice: 'man3' }] },
    extra: ['man', 'woman', 'woman2', 'oldman', 'woman3', 'oldwoman'], need: [...CARS, 'g_crates', 'g_barrier', 'g_bins', 'g_bench', 'g_stall', 'g_aboard', 'g_trolley', 'g_loot0', 'g_loot1', 'g_loot2', 'g_loot3', 'g_loot4'],
    *run(g) {
      g.intensity = 1;
      // feet on the slabs, then up to the face
      sprint(g, [5, 325], [5, 200]);
      ride(g, 'me', { a: 0.25, d: 1.3, h: 0.22, ly: 0.25, fov: 50, sway: 0.04 });
      const v = g.over('litany1.0'); yield 1.8;
      ride(g, 'me', { a: -0.35, d: 2.6, h: 1.0, ly: 1.45, fov: 55 });
      yield v; yield 0.3;
      const z = g.me.z;
      yield g.play('leg', { goal: 'Outrun the store detectives', route: [[5, z], [5, 62]], chasers: ['guard', 'man2'], buddy: 'spud', pace: N.chasePace, lead: N.chaseLeadM,
        traffic: { off: -7.6, n: 5, models: CARS }, crowd: 12, unit: 'saved', loop: [60, 170],
        lines: ['litany1.1-3', 'guardbarks.0', 'castle', 'mid', 'bystanders.0', 'litany2'],
        on: { 4: G => G.insert({ a: 1.57, d: 3.0, h: 0.5, at: [-165, 40, 110], fov: 62 }, 3.4) },
        cuts: [{ a: 0.2, d: 1.4, h: 0.25, ly: 0.3, fov: 55 }, { who: 'spud', a: -0.4, d: 2.4, h: 1.3, ly: 1.4 }, { who: 'guard', a: 0.3, d: 3, h: 1.1, ly: 1.4 }, { a: 1.4, d: 3.5, h: 1.2, ly: 1.2 }],
        beats: [{ at: 0.55, fn: G => { if (!G.laps) g.voiceQ.unshift({ line: g.lines('busker')[0] }); } }],
        barks: { trip: 'stumble', close: 'guardbarks', all: ['spudbarks', 'bystanders'] } });
      g.who('spud').run([8.5, 58]); g.me.run([8.3, 60]); yield 0.6;
    } }),

  scene({ id: 'arches', title: 'Under the arches', place: 'Calton Road', set: 'princes', ...LOOK, music: null, amb: 'traffic',
    me: ['renton', [9.9, 59.6, -PI / 2], 'lean'], cast: { spud: ['spud', [9.7, 60.5, -PI / 2 - 0.5], 'lean'], ...crew },
    extra: ['man', 'woman', 'woman2', 'oldman', 'man3', 'woman3'], need: ['g_crates', 'g_barrier', 'g_bins', 'g_bench', 'g_stall', 'g_aboard', 'g_trolley', 'g_keg', 'g_loot0', 'g_loot1', 'g_loot2', 'g_loot3', 'g_loot4'],
    *run(g) {
      const [spud, a, b] = cast(g, 'spud', 'guard', 'man2');
      traffic(g, { x: -2.6, z0: -10, z1: 200, dir: -1, n: 4 }); traffic(g, { x: -6, z0: -10, z1: 200, dir: 1, n: 4, models: CARS.slice().reverse() });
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
      g.me.place([5.5, 58, PI]);
      yield g.play('leg', { goal: i === 0 ? 'Make for the steps' : i === 1 ? 'Lose them under the bridge' : 'Jog for your life', route: [[5.5, 58], [5, -8], [4, -20], [1.9, -32], [1, -44], [1, -96], [0.3, -104]],
        chasers: ['guard', 'man2'], buddy: 'spud', pace: N.chasePace + 0.05, lead: i === 2 ? 9 : N.chaseLeadM, crowd: 8, loop: [0, 75],
        lines: ['litany3', 'archbarks.0', 'litany4', 'archbarks.3'],
        cuts: [{ a: -0.3, d: 2.8, h: 0.9, ly: 1.4 }, { a: 0.1, d: 1.6, h: 0.3, ly: 0.4, fov: 62 }, { who: 'spud', a: 0.5, d: 2.5, h: 1.2, ly: 1.4 }],
        barks: { trip: 'stumble', close: 'guardbarks', all: ['archbarks', 'spudbarks'] } });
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

function place2(g, spud) { g.me.place('mid'); spud.place('mid2', 'idle'); }
