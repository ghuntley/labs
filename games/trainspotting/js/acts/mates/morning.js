// The Morning After: the wrong tape in Tommy's video and the worst breakfast in Leith.
import { chapter, scene } from '../../core/script.js';
import { Search } from '../../play/sneak.js';
import { Tug } from '../../play/small.js';
import lines from './lines/morning.js';
import { M, PI, ask, over, cuts, cover, camAt, camOn, end, cast, roam, quiet, forms, pair, twoShot, face, lerp, damp, clamp } from './kit.js';
import { crt, telly, pictures } from '../leith/fx.js';
import { sheet, splatter, closed } from './fx.js';

const FLAT = { set: 'tommyflat', look: 'overcast', inside: 'day', amb: 'flat', ins: { bake: [1.0, 0.92, 1.0], bakeI: 1.25 }, lookMod: { sat: 0.95, con: 1.08 }, tags: ['bar'], place: "Tommy's flat, Sunday morning" };
const HOUSE = { set: 'gail', look: 'overcast', inside: 'day', amb: 'room', ins: { bake: [0.92, 1.0, 1.0], bakeI: 1.3, lampI: 0.3 }, lookMod: { sat: 0.9, con: 1.08, tint: [0.97, 1.01, 1.0] }, place: "The Houstons' house" };

// A frantic search in which nothing is ever found. Each spot throws more tapes about; the last one ends it.
class Hunt extends Search {
  static id = 'search';
  start() {
    this.o = { ...this.o, spots: this.o.spots.map(s => ({ ...s, has: false, fn: it => this.turned(it) })) };
    super.start();
    this.list.forEach(i => { i.has = false; }); this.need = this.list.length; this.got = 0; this.nag = M.huntNagSec; this.ni = 0;
    this.g.count(0, this.need, 'searched'); this.help = 'Tear the place apart before Lizzy loses patience.';
  }
  turned(it) {
    const g = this.g; g.count(this.tried, this.need, 'searched'); g.shake(0.12);
    if (it.tapes) for (let i = 0; i < 4; i++) this.toss(g.prop('vhs', it.s, { dy: 0.6, ry: this.r(0, 6) }), this.r(-1.5, 2), this.r(1.5, 3), this.r(-1.5, 1.5), { rest: 0 });
    if (this.tried === 3) g.tag('mess');
    if (this.o.nags && this.tried > 1 && this.tried < this.need) { g.over(`${this.o.nags}.${this.ni++ % 4}`); this.nag = M.huntNagSec; }
    if (this.tried >= this.need) { this.say(this.o.last); g.sfx('bad', 0.6); this.finish(clamp(0.4 + this.left / this.sec, 0.4, 1), {}, 1.6); }
  }
  tick(dt, inp) {
    super.tick(dt, inp);
    if ((this.nag -= dt) <= 0 && !this.g.voice && this.o.nags) { this.nag = M.huntNagSec; this.say(`${this.o.nags}.${this.ni++ % 4}`); }
  }
}

// The tug of war over the sheets. Either way the sheets give.
class Wrangle extends Tug {
  static id = 'tug';
  start() {
    super.start(); const o = this.o; this.k = 0.4; this.said = 0; this.L = this.g.lines(o.barks); this.st = o.st;
    this.own({ remove: () => { for (const p of [this.g.me, this.g.who(o.who)]) p.form = null; } });
    this.g.me.form = 'haul'; this.g.who(o.who).form = 'haul';
  }
  update(dt, inp) {
    super.update(dt, inp);
    const g = this.g, o = this.o, me = g.me, her = g.who(o.who);
    this.k = damp(this.k, this.v, 6, dt);
    const [ax, az] = o.a, [bx, bz] = o.b, L = Math.hypot(bx - ax, bz - az), fx = (bx - ax) / L, fz = (bz - az) / L, ry = Math.atan2(fx, fz);
    const c = lerp(0.6, 0.4, this.k) * L, gap = 0.68 + (this.surge ? 0.05 : 0);
    me.b.x = ax + fx * (c - gap); me.b.z = az + fz * (c - gap); me.b.ry = ry; her.b.x = ax + fx * (c + gap); her.b.z = az + fz * (c + gap); her.b.ry = ry + PI;
    me.formK = inp.held ? 1 : 0.3; her.formK = this.surge ? 0.4 : 1; this.st.strain = inp.held ? 1 : 0.5;
    if (this.said < this.L.length && this.t > 0.3 + this.said * 2.6) g.over([this.L[this.said++]], { now: true });
    if (this.was !== this.surge) { this.was = this.surge; g.sfx('grab', 0.6, this.surge ? 1.1 : 0.8); }
    g.show({ k: 'power', v: this.v, lo: 0.95, hi: 1, label: this.surge ? 'Pull now!' : 'She pulls. Wait!' });
    if (this.t > M.wrangleMaxSec) this.win(0.4);
  }
}

// A famous goal, in the colours of the day.
function famous(c, W, H, t) {
  pictures.goal(c, W, H, t + 0.8);
  c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(6, 6, 120, 20); c.fillStyle = '#fff'; c.font = 'bold 13px Arial'; c.textAlign = 'left'; c.fillText('SCO 3 - 1 HOL', 12, 21);
}

export default chapter({ id: 'morning', lines, games: { hunt: Hunt, wrangle: Wrangle }, scenes: [
  scene({ id: 'tape', title: 'The wrong tape', ...FLAT, music: null, me: ['tommy', 'bedfoot', 'sit'], cast: { lizzy: ['lizzy', [1.25, 0.85, -1.2], 'sit'] },
    *run(g) {
      forms(g); const me = g.me, liz = g.who('lizzy');
      me.place([1.1, 1.6, -1.2], 'sit'); liz.place([1.1, 0.85, -0.9], 'sit');
      const tv = g.pos('tv'), scr = crt(tv.x, tv.y, tv.z, tv.ry, 0.66), st = { on: false };
      telly(g, scr, famous, { st });
      const fx = Math.sin(tv.ry), fz = Math.cos(tv.ry);
      const screen = camAt([scr.x + fx * 1.0, scr.y + 0.05, scr.z + fz * 1.0], [scr.x, scr.y, scr.z], 34, { dof: 0.5 });
      const both = camAt([-0.7, 1.2, 2.4], [1.2, 1.05, 1.2], 42);
      const cv = { tommy: [camAt([0.0, 1.25, 2.0], [1.2, 1.18, 1.6], 32), camAt([0.3, 1.2, 1.5], [1.2, 1.2, 1.6], 30)], lizzy: [camAt([0.1, 1.25, 1.5], [1.1, 1.15, 0.85], 32), camAt([0.3, 1.2, 1.25], [1.1, 1.18, 0.85], 30)] };
      yield over(g, 'open', camAt([-2.5, 2.2, -1.5], [1.0, 0.9, 1.2], 50, { to: [-2.0, 1.8, -1.0], dur: 7, dof: 0.1 }));
      yield cover(g, ['t1', 't2'], cv, { at: { 0: both, 6: both } });
      yield g.use('vcr', 'Put the tape on', { goal: 'Put the tape in the video', quiet: true, act: 'reach', sfx: 'vcr', h: 0.5 });
      yield 0.6; st.on = true; g.sfx('static', 0.4); g.light([scr.x + fx * 0.6, 1, scr.z + fz * 0.6], '#80c0a0', 0.3, 4);
      me.place([1.1, 1.6, -1.2], 'sit');
      g.sfx('cheer', 0.5);
      yield cuts(g, 'goal', [{ ...screen, push: 0.2 }, cv.lizzy[1]], { keep: true });
      yield cover(g, 't3', cv, { keep: true, at: { 2: () => { me.place([0.4, 1.8, -1.8], 'nervous'); return camOn(g, me, { a: 0.5, d: 1.6 }); } } });

      g.music('tense'); g.intensity = 0.6;
      liz.place([0.6, -0.3, -1.8], 'arms'); liz.fixed = true;
      me.place([0.2, 1.2, -PI / 2], 'idle');
      const S = (at, label, o, x = {}) => ({ at, label, over: o, r: 1.1, h: 0.6, act: 'pick', sfx: 'rattle', ...x });
      yield g.play('hunt', { goal: "Find the tape. It isn't here", watcher: 'lizzy', meter: "Lizzy's patience", sec: 60, time: 0.9, soft: true, last: 's8', nags: 'pressure', why: 'Lizzy ran out of patience',
        spots: [S('videos2', 'Boxing tapes', 's1', { tapes: 1 }), S('videos', 'More boxing tapes', 's2', { tapes: 1 }), S([-2.3, 2.2], 'War films', 's3', { tapes: 1 }),
          S('underbed', 'Under the bed', ['s4', 's5']), S([-1.3, 2.5], 'Under the telly', 's6', { tapes: 1 }), S('bag', 'Sports bag', 's7', { tapes: 1 })] });
      g.tag('mess'); yield quiet(g, 4);
      for (const id in g.props) g.props[id].remove();

      g.music(null);
      me.place([-1.8, 1.0, -PI / 2], 'kneelUp');
      yield cuts(g, 'realise', [camAt([-2.4, 0.5, 1.6], [-2.85, 0.12, 1.1], 40, { dof: 0.6 }), () => { me.place([-1.6, 1.2, 1.9], 'idle'); return camOn(g, me, { a: 0.3, d: 1.1, ly: -0.05, fov: 34, push: 0.3 }); }], { keep: true });
      g.sfx('sting', 0.7);
      me.place([-0.9, 1.2, 0], 'nervous'); liz.fixed = false; liz.place([0.3, 1.4, 0], 'angry'); face(me, liz);
      const cv2 = { ...pair(g, me, liz, { side: -1, d: 1.3 }), vo: twoShot(g, me, liz, { side: -1, d: 2.4 }) };
      yield ask(g, 'Break it to Lizzy.', 'r', 'ABC', { cover: cv2, hold: cv2.lizzy[0], keep: true });
      yield cover(g, 't4', cv2, { keep: true, at: { 0: cv2.vo, 3: camOn(g, liz, { a: 0.3, d: 1.0, ly: -0.05, fov: 32 }) }, on: { 0: () => { liz.form = 'point'; }, 1: () => { liz.form = null; } } });
      liz.form = null; liz.walk('door', { speed: 1.8 }); me.pose('sad');
      yield over(g, 't5', camAt([-1.8, 1.7, -0.6], [0.2, 1.0, 2.2], 50, { dof: 0.2 }), { keep: true });
      g.sfx('slam');
    } }),

  scene({ id: 'wake', title: 'Where am I?', ...HOUSE, music: null, tags: ['bedding'], me: ['spud_morning', [-3.4, -1.75, 0], 'lie', { dy: 0.52, eyes: true }],
    *run(g) {
      forms(g); const me = g.me; g.grade({ drunk: 0.5 }, 0);
      const top = camAt([-3.3, 2.3, -1.7], [-3.4, 0.7, -2.3], 45, { to: [-3.35, 1.8, -1.9], dur: 6 });
      g.cam(top); g.sfx('groan', 0.6); yield 1.0; me.eyes = false;
      yield cuts(g, 'w1', [top, () => { me.dy = 0; me.place('bedside', 'sit'); me.form = 'hunch'; return camAt([-1.9, 1.3, 0.2], [-2.8, 1.0, -1.25], 42); }]);
      g.grade({ drunk: 0.15 }, 1);
      const side = camAt([-1.5, 1.25, -0.7], [-2.75, 1.15, -1.25], 36);
      yield cuts(g, 'w2', [() => { me.form = null; g.cam(side); }, camAt([-3.0, 1.7, -0.2], [-3.5, 0.6, -1.6], 45), () => { me.place([-2.3, -0.6, -2.2], 'nervous'); g.sfx('sting', 0.6); g.music('comic'); g.intensity = 0.3; g.cam(camOn(g, me, { a: 0.4, d: 1.2, fov: 36 })); }]);
      g.ungrade();
      yield over(g, 'w3', camOn(g, me, { a: -0.4, d: 1.8, fov: 42 }));
      const inspect = (at, ref, cam) => function* () { me.place(at, 'idle'); me.form = 'inspect'; yield over(g, ref, cam); me.form = null; };
      yield roam(g, 'Assess the damage', [
        { at: 'bedfoot', label: 'The sheets', h: 0.8, r: 1.0, run: inspect([-4.4, -0.3, 2.6], 'look1', camAt([-2.8, 1.7, 0.4], [-3.5, 0.7, -1.4], 45)) },
        { at: 'pillow', label: 'The pillow', h: 0.8, r: 1.0, run: inspect([-2.35, -1.8, -1.9], 'look2', camAt([-3.0, 1.1, -2.1], [-3.07, 0.62, -2.38], 36, { dof: 0.6 })) },
        { at: [-4.5, -0.6], label: 'The headboard', h: 1.0, r: 1.1, run: inspect([-4.5, -1.2, 2.6], 'look3', camAt([-3.6, 1.5, -1.0], [-3.6, 0.95, -2.7], 42)) },
      ], { quiet: true, unit: 'checked', cam: { dist: 2.2 } });
      me.place([-2.4, 0.2, PI / 2], 'idle');
      yield cuts(g, 'w4', [camAt([-3.0, 1.6, 0.6], [-1, 1.3, 0.8], 45), camOn(g, me, { a: 0.5, d: 1.3, fov: 38 })]);
      me.place([-3.4, -0.25, PI], 'idle');
      const bc = camAt([-2.1, 1.7, -1.9], [-3.4, 0.9, -0.7], 48);
      yield over(g, 'bundle', bc, { keep: true });
      me.form = 'rummage'; let b = 0;
      const bun = g.prop('n_sheets', [-3.4, 0.5, -0.95, 0], { s: 0.3 });
      yield g.play('timing', { goal: 'Bundle up the sheets', verb: 'Tuck', label: 'Tuck and knot', n: 4, sfx: 'grab', cam: bc, soft: true, weight: 0.5,
        onHit: n => { bun.s = 0.3 + n * 0.175; g.over(`bundleBarks.${b++ % 3}`, { now: true }); if (n === 2) g.tag('bedding', false); } });
      g.tag('bedding', false); bun.remove(); me.form = null; me.hold('n_sheets'); me.haul = 1;
      yield quiet(g, 2);
      me.place([-2.6, 0.6, 1.2], 'idle');
      const pc = camOn(g, me, { a: 0.4, d: 1.8, ly: -0.3, fov: 42 });
      g.cam(pc);
      const i = yield g.choose('How do you get this out?', [{ text: g.lines('planA')[0].text }, { text: g.lines('planB')[0].text }], { cam: false });
      if (i === 0) {
        yield cuts(g, ['planA', 'planAr'], [pc, () => { me.place([-4.5, 0.9, -PI / 2], 'idle'); g.sfx('rattle'); g.cam(camAt([-3.2, 1.6, 1.9], [-4.8, 1.4, 0.9], 45)); }]);
        me.place([-3.0, 0.6, PI / 2], 'idle');
      } else yield cuts(g, ['planB', 'planBr'], [pc, () => { me.place([-1.8, 0.8, PI / 2], 'idle'); g.cam(camAt([-2.8, 1.7, 1.3], [2, 1.1, 0.6], 45)); }]);
      yield g.goto('hall', 'Smuggle the sheets out', { r: 0.8, gait: 'sneak', speed: 1.4 });
    } }),

  scene({ id: 'breakfast', title: 'Breakfast', ...HOUSE, music: null, me: ['spud_morning', 'spud', 'nervous', { hold: 'n_sheets' }],
    cast: { gail: ['gail', 't2', 'sitTable'], mrhouston: ['mrhouston', 't1', 'sitTable'], mrshouston: ['mrshouston', 't0', 'sitTable'] },
    *run(g) {
      forms(g); const me = g.me, [gail, dad, mum] = cast(g, 'gail', 'mrhouston', 'mrshouston'); me.haul = 1;
      const sh = { on: false, strain: 0 }, boom = {};
      sheet(g, me.id, 'mrshouston', sh); splatter(g, boom, { table: [3.0, 0.79, 0.6, 0.6] });
      const high = camAt([1.5, 2.2, 1.9], [3.0, 0.9, 0.5], 50, { dof: 0.2 });
      const low = camAt([3.6, 1.05, 0.0], [0.6, 1.3, 0.6], 45);
      const cv = { gail: [camAt([2.2, 1.3, 0.8], [3.0, 1.15, -0.3], 32), camAt([2.3, 1.25, 0.4], [3.0, 1.18, -0.3], 32)], mrhouston: [camAt([2.4, 1.3, 0.9], [3.9, 1.18, 0.6], 30), camAt([2.8, 1.25, 0.1], [3.9, 1.2, 0.6], 32)],
        mrshouston: [camAt([2.3, 1.3, 0.4], [3.0, 1.15, 1.5], 32), camAt([2.2, 1.25, 0.8], [3.0, 1.18, 1.5], 32)], spud: [camAt([1.9, 1.55, 1.0], [0.5, 1.5, 0.5], 38), camAt([1.6, 1.6, 0.1], [0.5, 1.55, 0.5], 34)] };
      yield cover(g, 'k1', cv, { at: { 0: high, 1: low }, keep: true });
      g.cam(camAt([2.95, 1.15, 0.85], [2.62, 0.78, 0.6], 36, { dof: 0.8, push: 0.2 })); yield 1.6;
      yield cover(g, ['k2', 'k3'], cv, { at: { 3: high, 6: cv.mrshouston[1] }, keep: true });
      yield ask(g, 'Breakfast?', 'offer', 'AB', { cover: cv, hold: high, keep: true });

      mum.place([1.7, 0.9, -PI / 2], 'idle'); me.place([0.5, 0.8, PI / 2], 'nervous'); face(me, mum);
      const cv2 = { ...pair(g, me, mum, { side: 1, d: 1.25 }), '*': twoShot(g, me, mum, { side: 1, d: 2.4 }) };
      g.music('comic'); g.intensity = 0.5;
      yield cover(g, 'k4', cv2, { at: { 0: cv2['*'] }, keep: true, on: { 2: () => { mum.act('reach', 0.8); }, 4: () => { me.hold(null); me.haul = 0; sh.on = true; me.form = mum.form = 'haul'; me.formK = mum.formK = 0.5; g.sfx('grab'); } } });
      g.intensity = 0.9;
      const tc = camAt([0.9, 1.4, -1.7], [0.9, 0.95, 1.2], 52);
      yield g.play('wrangle', { goal: 'Do not let go of those sheets', who: 'mrshouston', a: [-0.4, 1.2], b: [2.2, 1.2], st: sh, sec: 8, barks: 'tugBarks', cam: tc, soft: true, weight: 0.6, why: 'Mrs Houston won', hint: 'Hold to pull when the gauge says so. Let go while she pulls.' });
      g.hush(); me.form = mum.form = 'haul';
      yield over(g, 'k5', camOn(g, mum, { a: -0.5, d: 1.1, ly: -0.05, fov: 36 }), { keep: true });

      // eruption
      g.music(null); g.cam(camAt([1.0, 1.9, -1.9], [1.8, 1.1, 0.9], 58, { dof: 0 }));
      yield 0.3; sh.on = false; me.form = mum.form = null;
      boom.go((me.x + mum.x) / 2, 1.3, 1.2); g.sfx('rip'); g.sfx('squelch'); g.sfx('splash', 1, 0.7); g.shake(0.6); g.burst('earth', { x: 0.9, y: 1.4, z: 1.2 }, 30, 1.5);
      me.act('stumble', 0.7); mum.act('stumble', 0.7); gail.form = dad.form = 'recoil'; gail.formK = dad.formK = 1;
      g.slowmo(0.25, 1.4); yield 1.5;
      g.tag('mess'); g.sfx('squelch', 0.7, 0.8);
      mum.place([1.6, 1.3, 0], 'angry'); me.place([0.4, 0.7, 0], 'nervous'); face(me, mum);
      yield cuts(g, 'boom', [cv.gail[1], cv.mrhouston[1], () => { mum.act('no', 1); return camOn(g, mum, { a: 0.4, d: 1.5, fov: 40 }); }], { keep: true });
      mum.form = gail.form = dad.form = null;
      const cv3 = { spud: camOn(g, me, { a: -0.4, d: 1.3, fov: 38 }), gail: cv.gail[1] };
      yield ask(g, 'Say something.', 'sorry', 'ABC', { cover: cv3, hold: high, keep: true });
      yield cuts(g, 'k6', [cv.gail[1], () => { me.walk([[-0.2, 1.6], [0.1, 2.4]], { speed: 1.0 }); g.cam(camAt([4.6, 2.3, 2.3], [1.2, 0.8, 0.8], 55, { dof: 0 })); }], { keep: true });
      g.sfx('door'); yield end(g, 0.5);
    } }),

  scene({ id: 'video', title: 'Opens at eleven', place: 'Outside the video shop', set: 'leith', look: 'overcast', amb: 'street', music: null, lookMod: { sat: 0.8 }, grade: { grain: 0.2 },
    me: ['tommy', [-8.3, 19.1, PI / 2], 'sad'], cast: { lizzy: ['lizzy', [-8.3, 20.9, PI / 2], 'arms', { fixed: true }] },
    *run(g) {
      closed(g); const me = g.me, liz = g.who('lizzy'); me.fixed = true; liz.look([-3, 1.6, 20.9]); me.look([-3, 1.2, 19.1]);
      const wide = camAt([-4.6, 1.5, 20], [-8.5, 1.6, 20], 45, { dof: 0.1 });
      yield over(g, 'v1', { ...wide, pos: [-2.5, 1.8, 20], to: [-4.6, 1.5, 20], dur: 5 });
      yield 1.0;
      const cv = { tommy: camAt([-6.6, 1.7, 19.6], [-8.3, 1.65, 19.1], 34), lizzy: camAt([-6.6, 1.65, 20.5], [-8.3, 1.6, 20.9], 34) };
      yield cover(g, 'v2', cv, { keep: true, on: { 0: () => me.look(liz), 1: () => me.look([-3, 1.2, 19.1]) } });
      g.cam(wide); yield 1.5;
      yield cover(g, 'v3', cv, { keep: true, at: { 1: wide } });
      yield over(g, 'v4', { ...wide, to: [-1.5, 2.2, 20], dur: 8 }, { keep: true });
      yield end(g, 1.0);
    } }),
] });
