// Picture the Scene: Begbie's version of a game of pool, Tommy's version, and one empty glass.
import { chapter, scene } from '../../core/script.js';
import { Pool } from '../../play/aim.js';
import lines from './lines/begbie.js';
import { M, PI, wrap, ask, over, cuts, cover, camAt, camOn, end, cast, lerp, quiet, roam, narrate, forms, Stare, Restrain, scuffle, DRINKERS, single, group } from './kit.js';
import { onBone } from '../leith/fx.js';
import { pintGlass } from './fx.js';

const Y = 3.5;
const GALLERY = { set: 'balcony', look: 'night', inside: 'pub', amb: 'pub', grade: { grain: 0.2, haze: 0.15 }, lookMod: { con: 1.1, sat: 1.05 } };
const GANG = { spud: ['spud', 't0', 'sit'], sickboy: ['sickboy', 't1', 'sit'], begbie: ['begbie', 't2', 'sit'], tommy: ['tommy', 't3', 'sit'], gail: ['gail', 't5', 'sit'], lizzy: ['lizzy', 't6', 'sit'] };
const FLAT = { set: 'tommyflat', look: 'overcast', inside: 'day', amb: 'flat', ins: { bake: [1.0, 0.92, 1.0], bakeI: 1.25 }, lookMod: { sat: 0.95, con: 1.08 } };
const HERO = { set: 'volley', look: 'golden', inside: 'pub', amb: 'pub', ins: { lamp: [1.0, 0.72, 0.42], lampI: 1.4, exp: 1.25 }, lookMod: { sat: 1.15, con: 1.12, tint: [1.04, 1.0, 0.95] }, grade: { haze: 0.2 } };
const TRUTH = { set: 'volley', look: 'overcast', inside: 'dim', amb: 'room', ins: { bake: [0.75, 0.9, 1.05], lamp: [0.8, 0.95, 1.0], lampI: 1.1, bakeI: 1.4 }, lookMod: { sat: 0.7, con: 1.05, tint: [0.94, 1.0, 1.06] }, grade: { grain: 0.25 } };

// Pub pool with a voice telling the story over it, and a frame that can be reduced to the black.
class Frame extends Pool {
  static id = 'pool';
  start() {
    super.start();
    if (this.o.black) {
      for (const b of this.T.balls) if (b !== this.cue) b.in = b.c !== 'black';
      const k = this.T.balls.find(b => b.c === 'black'); Object.assign(k, { x: 0.2, z: -0.55, in: false }); Object.assign(this.cue, { x: -0.15, z: 0.1 });
      this.next(true); this.camA = this.a; this.sync();
    }
    if (this.o.lines) narrate(this, this.o.lines);
  }
  // In Tommy's telling, one careful miss drops in anyway.
  contact(a, b) {
    const first = !this.touched; super.contact(a, b);
    if (first && this.touched && this.o.flukeAt === this.taken) { const o = this.touched; o.guide = [Math.sign(o.x || 1) * 0.5, Math.sign(o.z || 1)]; }
  }
  shoot(pow) {
    if (this.o.flukeAt === this.taken + 1) { const o = this.options().sort((m, n) => Math.abs(wrap(m.a - this.a)) - Math.abs(wrap(n.a - this.a)))[0]; if (o) this.a = o.a - 0.12; }
    super.shoot(pow);
  }
  next(first) {
    if (!this.o.black) return super.next(first);
    const k = this.T.balls.find(b => b.c === 'black'); const keep = this.T.balls.slice(1, 4).map(b => b.in);
    k.in = false; super.next(first);
    this.T.balls.slice(1, 4).forEach((b, i) => { b.in = keep[i]; });
    Object.assign(k, { x: 0.2, z: -0.55, in: false }); Object.assign(this.cue, { x: -0.15, z: 0.1, in: false });
    this.opts = this.options(); this.oi = 0; this.a = this.opts[0].a + 0.04;
  }
}

// The crowd on a Saturday night.
function punters(g, n = 40) {
  const out = g.crowd(n, [-4.4, -5.2, 4.8, 2.4], { models: DRINKERS, anims: ['talk', 'listen', 'drink', 'laugh', 'talk2', 'idle2'], gap: 0.75 });
  for (const p of out) if (Math.hypot(p.x + 0.5, p.z - 1.5) < 1.1) p.place([p.x + 1.6, p.z - 1.2, p.ry]);
  ['d0', 'd1', 'd3', 'd4'].forEach((a, i) => out.push(g.add('dn' + i, DRINKERS[(i + 2) % 8], a, { anim: i % 2 ? 'sitTalk' : 'sit', extra: true })));
  ['u0', 'u1', 'u3', 'u4', 'u5'].forEach((a, i) => g.add('up' + i, DRINKERS[(i + 1) % 7], a, { anim: i % 2 ? 'sitTalk' : 'sit', extra: true }));
  g.add('keep', 'man', 'keeper', { anim: 'work', extra: true });
  return out;
}
// Angles round the gang's tables.
function tables(g) {
  const C = (x, y, z, ax, ay, az, fov, o) => camAt([x, Y + y, z], [ax, Y + ay, az], fov, o);
  // clean singles from across the table, each neighbour left out of the frame
  const seated = ['renton', ...Object.keys(GANG)].map(id => g.who(id));
  const one = (id, s = 1) => { const p = g.who(id), f = p.z < 4.3 ? 1 : -1, hide = seated.filter(o => o !== p);
    return [single(g, p, { from: [p.x + 0.4 * s, Y + 1.3, p.z + f * 1.6], size: 0.85, hide }), single(g, p, { from: [p.x - 0.25 * s, Y + 1.28, p.z + f * 1.3], size: 0.7, drop: 0.12, hide })]; };
  const cv = { begbie: one('begbie'), tommy: one('tommy', -1), sickboy: one('sickboy'), spud: one('spud'), renton: one('renton', -1), gail: one('gail', -1), lizzy: one('lizzy') };
  return { C, cv, wide: C(-0.5, 1.45, 6.5, -0.55, 1.05, 3.5, 48, { dof: 0.2 }), girls: group(g, ['gail', 'lizzy'], { from: [-1.2, Y + 1.35, 3.9], pad: 0.45, min: 1.0 }) };
}
// Where the glass is, u 0..1 along its flight.
const G0 = [-0.9, Y + 1.75, 3.3], G1 = [-0.5, 1.75, 1.5];
function flight(p, u) {
  p.x = lerp(G0[0], G1[0], u); p.z = lerp(G0[2], G1[2], 1 - (1 - u) ** 1.5); p.y = lerp(G0[1], G1[1], u * u) + M.glassArcM * 4 * u * (1 - u) * (1 - u);
  // tumbling, but side-on to the cameras while it hangs
  p.rx = 0.35 * Math.sin(u * 5); p.rz = (u - 0.5) * M.glassSpin + 0.9; p.ry = u * 4;
}
function glass(g, o = {}) { const p = { x: G0[0], y: G0[1], z: G0[2], s: 1.5, ...o }; const h = pintGlass(g, p); p.remove = () => { p.off = true; h.remove(); }; flight(p, 0); return p; }
const glassCam = (p, a = 0.8, d = 0.9) => ({ mode: 'fn', fn: () => ({ pos: [p.x + Math.sin(a) * d, p.y + 0.1, p.z - Math.cos(a) * d], at: [p.x, p.y, p.z], fov: 45 }) });

// Tommy on the bench.
function lifting(g, tom) {
  tom.place('weights', 'lie'); tom.dy = 0.46; tom.form = 'press';
  const st = { along: 0.08 };
  onBone(g, tom.id, ['handL', 'handR'], [{ prop: 'n_barbell', off: [0, 0.0, 0] }], st);
  let t = 0; const h = g.every(dt => { const was = t; t += dt * 2.4 / (2 * PI); if (!tom.formStill && Math.floor(was) !== Math.floor(t)) g.sfx('weights', 0.35); });
  return { stop() { h.remove(); st.off = true; tom.form = null; tom.dy = 0; g.tag('bar'); } };
}
const LIFT = [camAt([0.9, 1.5, 0.3], [1.6, 0.8, -1.3], 42), camAt([2.5, 1.6, 0.0], [1.6, 0.8, -1.35], 40), camAt([1.6, 2.2, -0.7], [1.6, 0.7, -1.4], 45, { dof: 0.2 })];

// Balls left lying for the cut scenes.
function balls(g, list) { return list.map(([c, x, z]) => g.prop('g_pool_' + c, [2.5 + x, 0.83, 1 + z, 0], { s: 1.18 })); }
const RACK = [['white', 0.05, 0.55], ['red', -0.2, -0.3], ['yellow', 0.25, -0.5], ['red', 0.1, -0.1], ['yellow', -0.3, 0.1], ['black', 0, -0.6], ['red', -0.1, -0.75]];
const clear = L => L.forEach(p => p.remove());

export default chapter({ id: 'begbie', lines, games: { frame: Frame, stare: Stare, restrain: Restrain }, scenes: [
  scene({ id: 'saturday', title: 'Picture the scene', place: 'Saturday night in town', ...GALLERY, music: 'swagger', me: ['renton', 't7', 'sit'], cast: GANG, extra: DRINKERS,
    *run(g) {
      forms(g); punters(g); const { C, cv, wide } = tables(g), beg = g.who('begbie'); g.intensity = 0.3;
      yield cuts(g, 'open', [camAt([3.5, 6.6, -5], [-0.5, 2.5, 2.5], 62, { to: [1.5, 5.6, 0.5], atTo: [-0.6, 4.4, 3.6], dur: 8, dof: 0 }), wide, cv.spud[0]]);
      yield over(g, 'tell1.0', C(-0.4, 1.25, 5.4, -0.55, 1.15, 3.5, 34, { to: [-0.5, 1.25, 4.6], fovTo: 26, dur: 5 }));
      g.sfx('whoosh', 0.6, 0.7); g.flash(0.3);
    } }),

  scene({ id: 'hero', title: "Begbie's version", place: 'The Volley, Wednesday morning', ...HERO, music: 'swagger', me: ['begbie', 'cue1', 'idle', { hold: 'cue' }],
    cast: { tommy: ['tommy', [1.2, 1.2, PI / 2], 'arms', { hold: 'cue' }], man2: ['hardman', 'start', 'angry', { voice: 'man2', hidden: true, scale: 1.1 }],
      f0: ['man', [-0.2, 1.5, PI / 2], 'arms', { extra: true }], f1: ['man3', [0.2, 0.2, 1.3], 'listen', { extra: true }], f2: ['oldman', [0.6, 3.0, 2.2], 'arms', { extra: true }], f3: ['woman', [1.6, -2.2, -0.6], 'listen', { extra: true }], f4: ['punter', [0.8, -1.6, 0.6], 'drink', { extra: true }] },
    *run(g) {
      forms(g); const me = g.me, [tom, hard] = cast(g, 'tommy', 'man2'), fans = cast(g, 'f0', 'f1', 'f2', 'f3', 'f4');
      for (const f of fans) f.face('pool', true);
      let B = balls(g, RACK);
      me.place([2.5, 2.8, PI], 'cue');
      yield over(g, 'tell1.1', camAt([2.9, 0.95, -0.3], [2.5, 1.05, 2.6], 40, { to: [2.7, 0.95, 0.3], dur: 5, dof: 0.6 }), { on: { 0: () => g.after(2.5, () => { if (g.talk) { me.act('pot', 0.7); g.sfx('cue'); } }) } });
      clear(B); me.hold(null);
      let n = 0;
      yield g.play('frame', { goal: "In Begbie's story, Begbie never misses. Pot three", mode: 'pot', shots: 3, assist: 2.2, limit: 8, rival: 'tommy', lines: 'tell1.2', soft: true,
        onShot: r => { if (r.good) { g.over(`heroPots.${n++ % 5}`, { now: true }); for (const f of fans) f.pose('clap'); g.sfx('applause', 0.4); g.after(1.5, () => fans.forEach(f => f.pose('arms'))); } else g.over('heroMiss', { now: true }); } });
      yield quiet(g, 3);
      for (const f of fans) f.pose('arms');
      B = balls(g, [['white', -0.15, 0.1], ['black', 0.2, -0.55]]);
      me.place([2.3, 2.8, PI], 'cue'); me.hold('cue'); tom.place([1.2, 0.6, PI / 2], 'idle');
      g.music('tense');
      yield cuts(g, 'tell2', [camAt([3.1, 0.95, -0.2], [2.6, 0.85, 0.6], 36, { dof: 0.7 }), () => { hard.show(); hard.gait = 'swagger'; hard.walk([3.6, 3.6], { speed: 0.8, face: me }); g.sfx('door'); g.cam(camAt([3.3, 0.7, 2.5], [3.55, 1.5, 4.8], 55)); }]);
      hard.place([3.7, 3.1, 0], 'angry'); me.place([2.4, 3.1, 0], 'angry'); me.face(hard, true); hard.face(me, true); hard.look(me); me.look(hard);
      const cv = { man2: [camOn(g, hard, { a: 0.45, d: 1.3, h: -0.25, fov: 40 }), camOn(g, hard, { a: 0.3, d: 1.0, h: -0.1, ly: -0.05, fov: 34 })], begbie: [camOn(g, me, { a: -0.45, d: 1.3, h: -0.2, fov: 40 }), camOn(g, me, { a: -0.3, d: 1.0, ly: -0.05, fov: 34 })], vo: camAt([3.0, 1.5, 0.9], [3.15, 1.55, 3.1], 45) };
      yield cover(g, 'stare', cv, { keep: true });
      yield over(g, 'tell3', camAt([3.1, 1.6, 1.3], [3.15, 1.6, 3.1], 45, { to: [3.1, 1.6, 1.8], dur: 7 }), { keep: true });
      yield ask(g, 'The hard man is staring.', 'stare', 'ABC', { cover: cv, hold: cv.man2[0], keep: true, limit: 8 });
      const eye = camOn(g, hard, { a: 0.1, d: 1.05, ly: -0.06, fov: 38 });
      yield g.play('stare', { goal: 'Stare the hard man down', eye: { ...eye, sway: 0.3 }, meter: 'Menace', weight: 0.5, soft: true, onFill: (v) => { hard.mood(v > 0.6 ? 'fear' : v > 0.3 ? 'anxious' : 'menace'); } });
      hard.pose('nervous'); hard.look(null); me.look(null);
      yield cover(g, 'backs', cv, { keep: true, at: { 1: () => { hard.mood(''); hard.run('door'); return camAt([1.5, 1.8, 1.5], [3.5, 1.2, 4.5], 50); }, 2: () => { hard.hide(); g.sfx('slam'); me.place([2.5, 2.8, PI], 'proud'); me.hold('pint'); me.pose('drink'); return camOn(g, me, { a: 0.4, d: 1.6, h: -0.3, fov: 42 }); } } });
      hard.hide(); clear(B); me.hold(null); g.music('swagger'); g.intensity = 0.9;
      yield g.play('frame', { goal: 'Put the black away. One-handed, obviously', mode: 'pot', shots: 1, black: true, assist: 3, limit: 5, rival: 'tommy', soft: true, weight: 0.4 });
      me.place([2.5, 2.9, 0.5], 'cheer'); tom.place([1.3, 2.6, 1.2], 'cheer2'); for (const f of fans) { f.face(me, true); f.pose(f.id < 'f2' ? 'cheer' : 'clap'); }
      g.sfx('cheer'); g.sfx('applause');
      yield cuts(g, 'heroWin', [camAt([4.2, 1.0, 4.6], [2.0, 1.5, 2.6], 55, { dof: 0.2 }), camOn(g, me, { a: 0.3, d: 1.5, h: -0.5, fov: 45, push: 0.15 })]);
    } }),

  scene({ id: 'glass', title: "Now I'm finished", place: 'Saturday night in town', ...GALLERY, music: null, card: false, me: ['renton', 't7', 'sit'], cast: GANG, extra: DRINKERS,
    *run(g) {
      forms(g); punters(g); const { C, cv, girls } = tables(g), beg = g.who('begbie');
      yield cover(g, 'table', cv, { at: { 1: girls, 2: single(g, beg, { from: [-0.55, Y + 1.28, 4.7], size: 0.72, drop: 0.1, push: 0.12, hide: Object.keys(GANG).filter(k => k !== 'begbie').concat('renton') }) }, keep: true });
      beg.form = 'flick'; beg.formK = 0;
      const p = glass(g, { hand: 'begbie' });
      g.amb('quiet');
      yield over(g, 'toss', C(0.2, 1.3, 5.3, -0.6, 1.25, 3.4, 38), { keep: true });
      yield g.tween(0.35, u => { beg.formK = u; }, 'in');
      p.hand = null; p.drops = true; flight(p, 0); g.sfx('whoosh', 0.8, 0.6);
      g.cam(glassCam(p, 1.2, 1.1));
      yield g.tween(M.glassFallSec * 0.6, u => flight(p, u * 0.45), 'linear');
      g.cam(camAt([p.x + 0.2, p.y + 0.1, p.z - 0.7], [p.x - 0.12, p.y, p.z - 0.03], 45, { dof: 0.5 }));
      yield g.freeze('ONE EMPTY GLASS', 'Saturday night, suspended.', { say: 'frozen.0', sec: 3 });
      g.frozen = true; g.grade({ freeze: 1 }, 0);
      yield over(g, 'frozen.1', camAt([p.x - 0.5, p.y + 1.0, p.z - 0.5], [p.x, p.y - 1.5, p.z + 0.2], 60, { to: [p.x - 0.8, p.y + 1.3, p.z - 0.7], dur: 5, dof: 0.2 }), { keep: true });
      yield end(g, 0.5); g.frozen = false;
    } }),

  scene({ id: 'tommy', title: 'An honest man', place: "Tommy's flat, a few days later", ...FLAT, music: null, me: ['renton', 'start'], cast: { tommy: ['tommy', 'weights', 'lie'] }, need: ['n_barbell'],
    *run(g) {
      forms(g); const me = g.me, tom = g.who('tommy'), L = lifting(g, tom);
      me.place([0.2, 0.6, 2.4]);
      yield cuts(g, 'honest', [LIFT[0], camAt([-2.4, 1.3, 0.6], [1.4, 0.9, -0.8], 50, { to: [-2.1, 1.3, 0.5], dur: 7, dof: 0.2 })]);
      yield cuts(g, 'flat', [LIFT[1], camOn(g, me, { a: 0.5, d: 1.5, fov: 38 }), LIFT[0]]);
      const shelf = z => camAt([-2.3, 0.4, z + 0.2], [-2.85, 0.12, z - 0.5], 45, { dof: 0.6 });
      yield roam(g, "Have a look through Tommy's tapes", [
        { at: 'videos2', label: 'The boxing section', h: 0.5, r: 1.1, sfx: 'click', run: function* () { me.place([-2.2, 0.2, -PI / 2], 'crouch'); yield over(g, 'tape1', shelf(-0.6)); } },
        { at: 'videos3', label: 'The kung fu section', h: 0.5, r: 1.1, sfx: 'click', run: function* () { me.place([-2.0, 3.0, -PI / 2], 'crouch'); yield over(g, 'tape2', camAt([-2.45, 0.3, 2.5], [-2.85, 0.12, 1.0], 40, { to: [-2.45, 0.3, 1.9], dur: 5, dof: 0.6 })); } },
        { at: [0.7, -1.3], label: 'Look at the poster', h: 1.9, r: 1.2, opt: true, run: function* () { me.place([0.6, -0.6, 2.5]); yield cuts(g, 'poster', [camAt([1.2, 1.6, 0.2], [1.6, 1.75, -1.95], 45), LIFT[1]]); } },
      ], { quiet: true, unit: 'browsed' });
      yield g.use('videos', 'Something tucked in the middle', { goal: 'Check the middle of the row', quiet: true, h: 0.5, sfx: 'click' });

      // the swap, seen close
      const F = 0.02, box = g.prop('n_goals', [-2.55, F, 1.15, 0]), tape = g.prop('n_private', [-2.55, F, 1.4, 0]), other = g.prop('n_cassette', [-2.62, F, 1.66, 0.3], { hidden: true });
      me.place([-1.9, 2.3, -2.0], 'sitGround');
      const close = camAt([-2.1, 0.6, 1.3], [-2.55, 0, 1.28], 40, { dof: 0.5 });
      const face = camAt([-2.7, 1.0, 1.5], [-1.98, 0.85, 2.2], 40);
      g.music('sneaky'); g.intensity = 0.3;
      yield cuts(g, ['found', 'found2'], [camAt([-2.2, 0.35, 1.42], [-2.57, 0.02, 1.4], 36, { to: [-2.28, 0.28, 1.41], dur: 7, dof: 0.6 }), face], { keep: true });
      yield ask(g, 'A private tape.', 'swap', 'AB', { cover: { vo: face }, hold: close, keep: true });
      other.hidden = false; me.hide();
      g.over('swap');
      let s = 0;
      yield g.play('steady', { goal: "Swap the tapes while Tommy isn't looking", verb: 'Slide', sec: 6, meter: 'Swapped', alarm: 'Tommy', warn: 'weights', cam: camAt([-2.1, 0.6, 1.4], [-2.55, 0, 1.38], 45), why: 'Tommy saw everything', weight: 0.6,
        hint: 'Hold to slide the tape in. Let go when Tommy stirs.',
        onFill: v => { tape.z = lerp(1.42, 1.16, v); tape.hidden = v > 0.97; },
        onStir: () => { tom.formStill = true; g.over(`stir.${s++ % 3}`, { now: true }); g.after(1.3, () => { tom.formStill = false; }); } });
      tom.formStill = false; me.show(); me.place([-1.9, 2.3, -2.0], 'sitGround'); tape.remove(); other.remove(); g.sfx('click');
      yield over(g, 'swapped', camAt([-2.25, 0.32, 1.15], [-2.55, 0.02, 1.15], 38, { dof: 0.6 }));
      box.remove(); g.music(null);
      yield cover(g, 'ask', { renton: face, tommy: [LIFT[2], LIFT[0]] }, { at: { 2: camAt([1.7, 1.6, -1.2], [1.6, 0.7, -1.5], 40, { to: [1.65, 1.25, -1.35], dur: 5 }) } });
      L.stop();
    } }),

  scene({ id: 'truth', title: "Tommy's version", place: 'The Volley, Wednesday morning', ...TRUTH, music: 'comic', me: ['tommy', 'cue1', 'idle', { hold: 'cue' }],
    cast: { begbie: ['begbie', [1.3, 1.0, PI / 2], 'angry', { hold: 'cue', mood: 'irritated' }], man3: ['punter', [3.3, -3.1, -1.9], 'idle', { voice: 'man3', hold: 'crisps' }],
      k: ['man', 'keeper', 'work', { extra: true }], o: ['oldman', 'bench2', 'sit', { extra: true }] },
    *run(g) {
      forms(g); const me = g.me, [beg, pun] = cast(g, 'begbie', 'man3'); g.intensity = 0.25;
      let B = balls(g, RACK);
      beg.place([2.6, 2.8, PI], 'cue'); me.place([1.3, 1.4, PI / 2], 'nervous');
      yield over(g, 'truth1.0', camAt([2.2, 0.95, -0.3], [2.6, 1.05, 2.6], 40, { dof: 0.6 }), { on: { 0: () => g.after(2, () => { if (g.talk) { beg.act('pot', 0.7); g.sfx('cue'); } }) } });
      clear(B); me.hold(null); beg.place([1.2, 0.4, PI / 2], 'angry'); me.place('cue1', 'idle');
      let a = 0, b = 0;
      // Begbie takes his turn between shots, and misses.
      const begbieMisses = function* (r) {
        if (!r.good) { g.over(`truthPots.${a++ % 4}`, { now: true }); return; }
        if (r.done >= 3) return;
        const cam = g.camState; me.place([1.2, 2.2, PI / 2], 'idle'); beg.place([2.6, 2.8, PI], 'cue');
        g.cam(camAt([2.9, 1.0, -0.2], [2.6, 1.05, 2.6], 40, { dof: 0.5 }));
        yield 0.5; beg.act('pot', 0.7); g.sfx('cue'); yield 0.5; g.sfx('thud', 0.5);
        beg.place([2.6, 2.9, PI], 'angry');
        yield over(g, `truthMiss.${b++ % 3}`, b % 2 ? camOn(g, beg, { a: 0.4, d: 1.6, fov: 42 }) : camOn(g, me, { a: 0.5, d: 1.4, fov: 38 }), { keep: true });
        beg.place([1.2, 0.4, PI / 2], 'angry'); g.cam(cam);
      };
      yield g.play('frame', { goal: 'Let Begbie win. Miss on purpose', mode: 'miss', shots: 3, flukeAt: 2, rival: 'begbie', lines: 'truth1.1', soft: true, onShot: begbieMisses });
      yield quiet(g, 3);
      B = balls(g, [['white', 0.1, -0.5], ['black', 0.4, -0.88]]);
      beg.place([1.45, 0.9, 2.6], 'cue'); beg.face([2.9, 0.1], true); me.place([3.9, 1.6, -2.2], 'idle'); me.face(beg, true);
      g.music('tense');
      yield cuts(g, 'truth2', [camAt([3.25, 1.0, -0.25], [2.85, 0.84, 0.15], 36, { dof: 0.7 }), camOn(g, me, { a: 0.5, d: 1.5, fov: 38 })]);
      yield over(g, 'crisp', camAt([2.0, 1.5, -2.6], [3.3, 1.4, -3.1], 40, { push: 0.15 }));
      g.music(null); g.amb('quiet');
      g.cam(camAt([2.5, 1.3, -2.8], [3.1, 1.2, -3.05], 32));
      yield 0.5; g.sfx('rip', 1, 1.3); g.sfx('crunch'); yield 0.7;
      beg.place([1.6, -1.2, 2.6], 'angry'); beg.face(pun, true); beg.look(pun); g.music('tense'); g.intensity = 1; g.amb('room');
      pun.face(beg, true); pun.pose('nervous');
      const cv = { begbie: [camOn(g, beg, { a: 0.4, d: 1.3, h: -0.2, fov: 40 }), camOn(g, beg, { a: 0.25, d: 1.0, ly: -0.05, fov: 36 })], man3: camOn(g, pun, { a: -0.5, d: 1.3, fov: 40 }) };
      yield cover(g, 'rip', cv, { keep: true, on: { 0: () => { g.sfx('sting', 0.6); g.shake(0.3); }, 1: () => { beg.form = 'point'; } } });
      beg.form = null;
      yield over(g, 'truth3', camAt([1.0, 1.7, 0.2], [3.2, 1.4, -2.9], 40), { keep: true });
      me.place([1.1, -0.6, 2.6], 'nervous'); beg.look(null); me.face(beg, true);
      yield ask(g, 'Begbie is going for him.', 'stop', 'AB', { cover: { tommy: camOn(g, me, { a: -0.6, d: 1.4, fov: 40 }) }, hold: cv.begbie[0], keep: true, limit: 6 });
      beg.hold(null); me.hold(null);
      yield g.play('restrain', { goal: 'Hold Begbie back', who: 'begbie', from: [1.5, -1.1], to: [2.5, -2.2], cam: camAt([0.3, 1.55, -3.3], [1.5, 1.0, -1.35], 50), soft: true, weight: 0.6 });
      beg.place([1.8, -1.0, 0], 'angry'); me.place([1.0, -0.4, 0], 'nervous'); beg.face(me, true); me.face(beg, true);
      g.music('dread'); g.intensity = 0.5;
      yield cover(g, 'hold', { begbie: camOn(g, beg, { a: 0.35, d: 1.1, ly: -0.08, fov: 38 }), tommy: camOn(g, me, { a: -0.4, d: 1.2, fov: 38 }) }, { keep: true });
      yield over(g, 'truth4', camOn(g, beg, { a: 0.2, d: 1.2, ly: -0.03, fov: 34, push: 0.35 }), { keep: true });
      yield end(g, 0.4);
    } }),

  scene({ id: 'borrow', title: 'One of us', place: "Tommy's flat", ...FLAT, music: null, card: false, tags: ['bar'], me: ['renton', [-1.9, 1.0, PI / 2], 'sitGround'], cast: { tommy: ['tommy', 'benchseat', 'sit'] },
    *run(g) {
      const me = g.me, tom = g.who('tommy');
      tom.place([0.0, 0.9, -PI / 2], 'sitGround'); me.place([-1.7, 1.0, PI / 2], 'sitGround');
      const cv = { tommy: [camAt([-1.2, 0.95, 1.6], [-0.1, 0.85, 0.9], 34), camAt([-1.0, 0.9, 1.3], [-0.1, 0.88, 0.9], 30)], renton: [camAt([-0.5, 0.95, 1.7], [-1.6, 0.85, 1.0], 34), camAt([-0.7, 0.9, 1.4], [-1.6, 0.88, 1.0], 30)] };
      yield cover(g, 'mate', cv, { at: { 0: camAt([-0.85, 1.2, 3.2], [-0.85, 0.6, 0.9], 58, { dof: 0.2 }), 2: cv.renton[1] }, keep: true });
      me.hold('n_goals');
      yield cover(g, 'borrow', cv, { keep: true });
      me.hold(null); me.place([-1.2, 1.8, 1.2], 'idle'); me.walk('door');
      g.cam(camAt([-1.2, 0.95, 1.0], [-0.1, 0.85, 0.9], 36, { push: 0.1 }));
      yield 1.6; g.sfx('door');
    } }),

  scene({ id: 'brawl', title: 'Nobody leaves', place: 'Saturday night in town', ...GALLERY, music: null, amb: 'quiet', me: ['renton', 't7', 'sit'],
    cast: { ...GANG, woman: ['woman', 'below', 'talk'], man: ['man', [0.3, 1.2, -1.9], 'listen'], man2: ['hardman', [1.5, -1.5, 0], 'arms', { voice: 'man2', scale: 1.08 }] }, extra: [...DRINKERS, 'skinhead', 'clubber', 'guard'],
    *run(g) {
      forms(g); const crowd = punters(g, 32); const { C, cv } = tables(g);
      const [beg, tom, sb, spud, gail, liz, wom, man, hard] = cast(g, 'begbie', 'tommy', 'sickboy', 'spud', 'gail', 'lizzy', 'woman', 'man', 'man2'), me = g.me;
      const p = glass(g, { drops: true }); flight(p, 0.45);
      // the glass hangs while Renton considers his friend
      const drift = g.tween(22, u => flight(p, 0.45 + u * 0.12), 'linear');
      g.grade({ drain: 0.5 }, 0);
      let t = 0; const orb = { mode: 'fn', fn: dt => { t += dt; const a = 0.6 + t * 0.08; return { pos: [p.x + Math.sin(a) * 0.8, p.y + 0.15, p.z - Math.cos(a) * 0.8], at: [p.x, p.y, p.z], fov: 50 }; } };
      yield cuts(g, 'whatdo', [() => g.cam(orb), camAt([-0.2, 2.2, -1.5], [-0.5, Y + 1.0, 3.5], 40, { to: [-0.3, 2.6, -0.8], dur: 6, dof: 0.2 }), { ...cv.begbie[1] }]);
      drift.remove(); g.ungrade(0);
      g.cam(glassCam(p, 1.0, 1.2));
      yield g.tween(0.7, u => flight(p, lerp(0.57, 1, u)), 'in');
      p.remove(); g.sfx('smash'); g.sfx('glass'); g.shake(0.5); g.burst('glass', { x: G1[0], y: G1[1], z: G1[2] }, 30, 1.2); g.amb('crowd');
      wom.form = 'despair'; wom.pose('sad'); man.pose('angry'); man.face([-0.5, 4]);
      for (const c of crowd) if (c.dist(wom) < 4 && !/sit/.test(c.anim)) { c.face(wom); c.pose('look'); }
      yield cuts(g, 'smash', [camAt([0.6, 1.7, 0.0], [-0.5, 1.5, 1.5], 42), camAt([-0.6, 1.3, -0.6], [0.3, 1.8, 1.4], 50)]);
      beg.place([-0.5, Y, 5.8, PI / 2], 'idle'); beg.gait = 'swagger'; beg.walk([[6.25, 5.0], [6.25, 3.2], [6.25, -3.0]], { speed: 2.6 });
      yield cover(g, 'descend', { lizzy: cv.lizzy[0], sickboy: cv.sickboy[0] });

      // downstairs
      yield g.cut(() => {
        for (const c of crowd) { if (c.dist({ x: 1, z: -2.5 }) < 3.6) c.hide(); }
        wom.hide(); man.hide();
        beg.place([3.6, -5.6, -2.4], 'angry'); beg.face([0, -1], true); hard.place([1.6, -3.4, 0], 'arms'); hard.face(beg, true);
        [spud, sb, me, tom, gail, liz].forEach((q, i) => q.place(`w${i}`, 'rail'));
        g.control('begbie'); g.cam(camAt([1.2, 1.5, -2.6], [3.6, 1.5, -5.6], 45));
      });
      const cv2 = { begbie: [camOn(g, beg, { a: 0.3, d: 2.0, h: -0.3, fov: 42 }), camOn(g, beg, { a: 0.15, d: 1.1, ly: -0.05, fov: 34, push: 0.2 })], man2: camOn(g, hard, { a: -0.4, d: 1.6, fov: 40 }) };
      yield cover(g, 'nobody', cv2, { on: { 0: () => { beg.form = 'wide'; }, 1: () => { beg.form = null; }, 2: () => { beg.form = null; g.music('chase'); g.intensity = 1; } } });
      beg.form = null; g.music('chase'); g.intensity = 1;
      beg.place([1.5, -3.0, -0.8], 'guard'); hard.place([0.6, -2.0, 2.3], 'guard');
      for (const c of crowd) if (!c.hidden && !/sit/.test(c.anim)) { if (c.dist(beg) < 5) c.hide(); else c.pose('cheer'); }
      const S = scuffle(g, [[-3.6, -3.8], [-3.4, 0.8], [3.8, 1.2], [-1.5, 1.8]], ['man', 'man2', 'man3', 'punter', 'skinhead']);
      yield g.play('brawl', { goal: 'Find the animal responsible. Start with everyone', foes: ['man2', { id: 'guard', at: [-1.5, -3] }, { id: 'man', at: [3.5, -1] }, { id: 'man3', at: [-1, 0] }, { id: 'punter', at: [0, -4.5], throws: true },
        { id: 'skinhead', at: [-2, -1] }, { id: 'hardman', at: [3, -4] }, { id: 'clubber', at: [-0.5, 0.5] }, { id: 'man3', at: [3.5, -2.5], throws: true }],
        onKo: (f, n) => { if (n === 5) { g.toast('Here come their pals', 'bad'); g.over('brawlBarks.1', { now: true }); g.sfx('cheer', 0.5); } },
        foeHp: M.brawlFoeHp, hp: M.brawlHp, leave: true, barks: 'brawlBarks', props: [{ prop: 'g_stool', at: [2.8, -3.8] }, { prop: 'g_pint', at: [-0.5, -3.5] }, { prop: 'g_chair', at: [2.5, 0] }], why: 'Begbie? Flattened? Never.' });
      yield quiet(g, 2);

      // back upstairs
      const S2 = scuffle(g, [[0.5, -2], [2, -3.5], [-1, -3]], ['man3', 'man', 'hardman', 'man2']);
      yield g.cut(() => { g.control('renton'); beg.place([1.0, -1.0, 0.5], 'cheer'); g.intensity = 0.5; g.cam(camAt([-0.5, 3.6, -1.5], [-0.5, Y + 1.4, 3.5], 50)); });
      const up = id => { const q = g.who(id); return single(g, q, { from: [q.x + 0.15, Y + 1.75, 1.9], size: 0.85, drop: 0.1, clear: 0 }); };
      const cv3 = { spud: up('spud'), sickboy: up('sickboy'), tommy: up('tommy'), renton: up('renton'), gail: up('gail') };
      const row = camAt([-0.4, Y + 0.6, -0.5], [-0.5, Y + 1.3, 3.5], 50, { dof: 0.2 });
      yield cover(g, 'watch', cv3, { at: { 0: row }, keep: true });
      yield ask(g, 'Do something?', 'watch', 'AB', { cover: cv3, hold: row, keep: true });
      yield over(g, 'end', camAt([0.5, 6.8, 2.6], [0.5, 0, -1.8], 65, { to: [-0.3, 6.2, 2.2], dur: 8, dof: 0 }), { keep: true });
      S.remove(); S2.remove();
      yield end(g, 0.6);
    } }),
] });
