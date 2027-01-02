// Volcano: a shouted night out, a forgotten birthday, and the odd one out.
import { chapter, scene } from '../../core/script.js';
import { Dance } from '../../play/games.js';
import lines from './lines/volcano.js';
import { PI, ask, over, cuts, cover, camAt, camOn, end, cast, roam, quiet, forms, pair, twoShot, face, ride, traffic, Heard, single, group } from './kit.js';
import { disco } from './fx.js';

const CLUB = { set: 'club', look: 'night', inside: 'club', amb: 'club', music: 'club', loud: true, place: 'The Volcano, Leith Walk',
  ins: { bake: [0.22, 0.38, 1.0], bakeI: 1.1, lamp: [1.0, 0.6, 0.3], lampI: 1.0, amb: 0.12, exp: 1.5 }, lookMod: { sat: 1.1, con: 1.1 }, grade: { grain: 0.2, haze: 0.12 } };
const CROWD = ['clubber', 'clubber2', 'man3', 'clubber4', 'clubber3', 'woman3', 'man', 'woman'];
const GIRLS = { gail: ['gail_club', 'w1', 'idle'], lizzy: ['lizzy_club', 'w2', 'idle'] };

// Dancing, with the friends taking turns to comment and the lights following how it goes.
class Groove extends Dance {
  static id = 'dance';
  start() {
    super.start(); this.said = 0; this.o = { ...this.o, barks: null };
    this.own({ remove: () => { if (this.o.show) this.o.show.k = 1; } });
  }
  tick(dt, inp) {
    super.tick(dt, inp);
    const L = this.o.comments ? this.g.lines(this.o.comments) : [];
    if (this.said < L.length && this.t > 4 + this.said * 5.5) this.g.over([L[this.said++]]);
    if (this.o.show) this.o.show.k = 0.7 + this.vibe * 0.6;
  }
}

function crowd(g, n = 48, area = [-3.6, -4.6, 4.2, 4.2]) {
  const out = g.crowd(n, area, { models: CROWD, anims: ['dance', 'dance', 'dance2', 'dance3', 'dance'], gap: 0.85 });
  g.add('dj', 'clubber3', 'dj', { anim: 'work', extra: true, fixed: true });
  ['l0', 'l1', 'l2', 'l3'].forEach((a, i) => g.add('lg' + i, CROWD[(i + 1) % 8], a, { anim: i % 2 ? 'sitTalk' : 'sit', extra: true }));
  ['bar2', 'bar3', 'h0'].forEach((a, i) => g.add('br' + i, CROWD[(i + 4) % 8], a, { anim: 'drink', extra: true }));
  return out;
}
const clear = (L, x, z, r) => { for (const p of L) if (Math.hypot(p.x - x, p.z - z) < r) p.hide(); };

// The blue lounge. Tommy sits at z=0.35 facing +X, Spud at z=-0.35.
const BLUE = { p: [-6.6, 2.0, 0.6], c: '#6088ff', i: 0.7, r: 6 }, BLUE2 = { p: [-7.4, 1.6, -1.6], c: '#ffb080', i: 0.25, r: 4 };
function lounge(g, show) {
  const [tom, spud] = cast(g, 'tommy', 'spud'), me = g.me;
  show.key = BLUE; show.key2 = BLUE2;
  tom.place('seat1', 'sit'); spud.place('seat2', 'sit'); me.place('seat3', 'sit');
  tom.form = 'ear'; tom.formK = 1; spud.form = 'ear'; spud.formK = -1; me.form = 'ear'; me.formK = 1;
  tom.look(spud); spud.look(tom); me.look(tom);
  const C = camAt;
  return {
    wide: C([-4.4, 1.45, 0.3], [-8.4, 1.5, 0.2], 50, { to: [-5.6, 1.3, 0.2], atTo: [-8.4, 1.3, 0.2], dur: 4, dof: 0.1 }),
    two: C([-6.3, 1.2, 0.1], [-8.3, 1.15, 0], 40),
    cv: {
      tommy: [C([-6.9, 1.2, -0.5], [-8.2, 1.15, 0.3], 34), C([-7.9, 1.15, -1.3], [-8.2, 1.15, 0.2], 40, { dof: 0.7 })],
      spud: [C([-6.9, 1.2, 0.5], [-8.2, 1.15, -0.3], 34), C([-7.9, 1.15, 1.0], [-8.2, 1.15, -0.25], 40, { dof: 0.7 })],
      renton: [C([-6.9, 1.2, 0.9], [-8.2, 1.15, 1.25], 34)],
      '*': C([-6.0, 1.25, 0.6], [-8.3, 1.1, 0.5], 45),
    },
  };
}
const unlean = (...L) => { for (const p of L) { p.form = null; p.formOn = null; p.formK = 0; p.look(null); } };

// Stand the player in front of someone and return coverage for the pair.
function chat(g, who, { d = 1.2, side = 1, at } = {}) {
  const p = g.who(who), me = g.me;
  me.place(at || g.w.free(g.near(p, d)), 'idle'); face(me, p);
  return { ...pair(g, p, me, { side, d: 1.3 }), '*': twoShot(g, p, me, { side, d: 2.6 }) };
}

// Two people swaying together.
function couple(g, a, b, x, z, ry = 0) {
  const D = 0.2, dx = Math.sin(ry) * D, dz = Math.cos(ry) * D;
  a.place([x - dx, z - dz, ry], 'idle'); b.place([x + dx, z + dz, ry + PI], 'idle'); a.show(); b.show();
  const c = { a, b, x, z, ry, ph: g.rand() * 6 };
  a.form = 'hold'; b.form = 'holdUp'; a.formOn = b; b.formOn = a; a.formK = b.formK = c.ph; a.look(null); b.look(null);
  // they turn slowly and shift their weight from foot to foot together
  const lay = () => {
    const q = ry + Math.sin(g.time * 0.5 + c.ph) * 0.5, s = Math.sin(q), k = Math.cos(q), sw = Math.sin(g.time * 2.2 + c.ph) * 0.035, mx = x + k * sw, mz = z - s * sw;
    a.b.x = mx - s * D; a.b.z = mz - k * D; a.b.ry = q; b.b.x = mx + s * D; b.b.z = mz + k * D; b.b.ry = q + PI;
  };
  lay(); c.h = g.every(lay);
  return c;
}

export default chapter({ id: 'volcano', lines, games: { groove: Groove, heard: Heard }, scenes: [
  scene({ id: 'arrive', title: 'Volcano', ...CLUB, me: ['renton', 'start'], extra: CROWD,
    cast: { tommy: ['tommy', [-4.2, 3.6, 0.8], 'idle'], spud: ['spud', 'seat2', 'sit'] },
    *run(g) {
      forms(g); const show = disco(g), L = crowd(g), me = g.me, [tom, spud] = cast(g, 'tommy', 'spud');
      g.intensity = 0.8;
      yield cuts(g, 'open', [camAt([4.2, 3.4, 5.5], [0, 1.2, -2], 60, { to: [2.5, 1.8, 4.6], atTo: [0, 1.6, -4], dur: 7, dof: 0 }), () => { me.walk([0, 5.6], { speed: 0.8 }); ride(g, me, { a: 0.3, d: 2.4, h: 1.6, ly: 1.5, fov: 45 }); }]);
      g.autoCam(); me.place([0, 5.6, -2.0]); clear(L, -3.5, 3.6, 1.6); clear(L, -1.5, 4.6, 1.2);
      tom.face(me, true); tom.act('wave', 1.2);
      yield g.goto([-3.2, 4.2], 'Find Tommy', { r: 1.3 });
      tom.place([-4.0, 3.8, 0]); const cv = chat(g, tom, { d: 0.9, at: [-3.2, 4.3] });
      yield cover(g, 'arrive', cv, { at: { 3: cv['*'] }, on: { 1: () => { me.form = 'listen'; }, 2: () => { tom.form = 'shout'; }, 3: () => { me.form = 'shout'; tom.form = null; } } });
      unlean(me, tom);
      tom.walk([-6.5, 0.6]); me.walk([-6.3, 1.6]);
      yield over(g, 'intro', camAt([-2.5, 2.0, 1.0], [-7, 1.5, 0.5], 50, { to: [-3.8, 1.7, 0.5], atTo: [-8, 1.5, 0], dur: 5, dof: 0.1 }));

      let S; yield g.cut(() => { S = lounge(g, show); g.intensity = 0.4; g.cam(S.wide); });
      yield cover(g, 'wait1', S.cv, { keep: true, at: { 0: S.wide, 3: S.two } });
      yield cover(g, 'wait2', S.cv, { keep: true, at: { 0: S.two } });
      yield cover(g, 'wait3', S.cv, { keep: true });
      tom.look(me); spud.look(me);
      yield ask(g, 'Any advice for Spud?', 'wait', 'AB', { cover: { ...S.cv, spud: S.cv.spud[0] }, hold: camAt([-6.0, 1.25, 0.6], [-8.3, 1.1, 0.5], 45), keep: true });
    } }),

  scene({ id: 'birthday', title: 'The birthday', ...CLUB, card: false, me: ['renton', 'seat3', 'sit', { hidden: true }], extra: CROWD,
    cast: { ...GIRLS, tommy: ['tommy', 'seat1', 'sit'], spud: ['spud', 'seat2', 'sit'] },
    *run(g) {
      forms(g); const show = disco(g), L = crowd(g, 24), me = g.me, [gail, liz, tom, spud] = cast(g, 'gail', 'lizzy', 'tommy', 'spud');
      // the ladies', where you can hear yourself think
      g.intensity = 0.05; g.amb('room');
      show.key = { p: [-6.4, 2.3, -11.0], c: '#ffd0b0', i: 0.6, r: 5 }; show.key2 = { p: [-5.2, 1.8, -12.2], c: '#c080c0', i: 0.3, r: 4 };
      liz.hold('cigarette');
      const back = camAt([-6.6, 1.6, -10.2], [-6.65, 1.4, -12.8], 48);
      yield over(g, 'g1.0', { ...back, to: [-6.6, 1.6, -10.6], dur: 5 }, { keep: true });
      gail.place([-7.25, -11.7, 0]); liz.place([-6.05, -11.6, 0]); face(gail, liz);
      const cv = { ...pair(g, gail, liz, { side: -1, d: 1.25 }), '*': twoShot(g, gail, liz, { side: -1, d: 2.2 }) };
      yield cover(g, ['g1.1-2', 'g2', 'g3', 'g4'], cv, { keep: true, at: { 2: cv['*'], 5: cv['*'] }, on: { 5: () => liz.pose('angry'), 8: () => gail.pose('arms') } });

      // straight back into the noise
      g.intensity = 0.6; g.amb('club'); g.sfx('whoosh', 0.5);
      gail.hide(); liz.hide(); liz.hold(null); me.show();
      const S = lounge(g, show);
      yield cover(g, ['b1', 'b2', 'b3'], S.cv, { keep: true, at: { 0: S.cv.tommy[1], 3: S.two, 7: S.cv.spud[0] } });
      tom.look(me); tom.formK = -1;
      yield ask(g, 'Lizzy or the gig?', 'b', 'AB', { cover: { renton: S.cv.renton[0] }, hold: S.cv.tommy[0], keep: true });
      tom.look(spud); tom.formK = 1;
      yield cover(g, 'b4', S.cv, { keep: true, at: { 1: S.two } });

      // caught
      clear(L, -5, 0, 2.5);
      gail.place([-6.7, 0.45, -PI / 2], 'arms'); liz.place([-6.7, -0.35, -PI / 2], 'arms'); gail.show(); liz.show();
      unlean(tom, spud, me); tom.look(liz); spud.look(gail); me.look(gail); liz.look(tom); gail.look(spud);
      const men = [tom, spud, me], women = [gail, liz];
      const girls = group(g, women, { from: [-8.0, 1.35, 0.9], pad: 0.5, min: 1.1, hide: men }), boys = group(g, [tom, spud], { from: [-6.3, 1.45, -0.7], pad: 0.5, min: 1.1, hide: [...women, me] });
      yield cuts(g, 'caught', [girls, boys, single(g, spud, { from: [-6.9, 1.4, -1.1], size: 0.9, hide: [...women, me] }), single(g, gail, { from: [-7.9, 1.5, 0.4], size: 0.8, hide: [...men, liz] })], { keep: true, gap: 0.2 });
      yield g.freeze('FOOTBALL', 'And shopping.', { sec: 1.8 });
      unlean(tom, spud, me, gail, liz);
    } }),

  scene({ id: 'room', title: 'Working the room', ...CLUB, me: ['renton', [-5.6, 1.0, PI / 2]], extra: CROWD, need: ['whisky', 'halfpint'],
    cast: { man: ['man', 'keeper', 'work', { fixed: true }], sickboy: ['sickboy', [2.6, -3.4, -0.6], 'proud'], begbie: ['begbie', [4.6, 2.6, -1.9], 'angry', { hold: 'pint' }],
      man2: ['man2', 'loners', 'arms'], woman2: ['woman2', 'cloak', 'arms', { fixed: true }], man3: ['man3', [-1.8, 1.8, 1.0], 'dance2'], woman: ['woman', [1.2, 1.2, -2.4], 'dance'],
      fan1: ['clubber2', [3.5, -2.7, -2.2], 'laugh', { extra: true }], fan2: ['woman3', [3.3, -4.2, -0.8], 'listen', { extra: true }] },
    *run(g) {
      forms(g); const show = disco(g), L = crowd(g, 40), me = g.me, [barman, sb, beg, loner, d1, d2] = cast(g, 'man', 'sickboy', 'begbie', 'man2', 'man3', 'woman');
      clear(L, 3, -3.4, 1.8); clear(L, 4.6, 2.6, 1.6); clear(L, -1.8, 1.8, 1.4); clear(L, 1.2, 1.2, 1.4);
      const key = (p, c = '#ffc090', i = 0.5) => { show.key = { p: [p.x + 0.8, 2.4, p.z + 0.8], c, i, r: 6 }; };
      const done = () => { show.key = null; };
      const home = p => { const at = g.pos(p), an = p.anim; return () => { p.place(at, an); done(); }; };
      g.intensity = 0.6;
      yield roam(g, 'Work the room', [
        { at: 'bar', label: 'Get a drink', h: 1.6, run: function* () {
          me.place('bar', 'idle'); barman.place('keeper', 'idle'); key(me);
          const cv = { man: camAt([6.2, 1.65, -0.4], [8.15, 1.55, -1.0], 36), renton: camAt([8.0, 1.65, -1.7], [6.7, 1.55, -1.0], 38), '*': camAt([6.0, 1.7, 1.0], [7.4, 1.45, -1.0], 42) };
          yield cover(g, 'barman', cv, { keep: true, at: { 0: cv['*'] }, on: { 2: () => { barman.form = 'listen'; }, 3: () => { barman.form = null; } } });
          barman.form = null;
          yield g.play('heard', { goal: 'Make the barman hear you', cam: cv['*'], soft: true, weight: 0.5, onHeard: () => barman.act('yes', 0.8), onFluff: () => barman.act('shrug', 0.8) });
          const i = yield ask(g, 'What will it be?', 'bar', 'AB', { cover: cv, hold: cv.man, keep: true, flags: ['vodka', 'juice'] });
          g.sfx('till'); g.sfx('clink'); me.hold(i ? 'halfpint' : 'whisky'); barman.pose('work'); done();
        } },
        { at: sb, label: 'Sick Boy', run: function* () {
          const back = home(sb); key(sb, '#c0a0ff'); const cv = chat(g, sb, { at: [1.5, -3.0] });
          yield cover(g, 'sick', cv, { keep: true, at: { 2: cv['*'] } });
          sb.place([2.6, -3.4, 1.6], 'dance'); me.place([0.6, -2.2, 2.0], 'arms');
          yield over(g, 'sick2', camAt([0.2, 1.6, -1.6], [2.9, 1.4, -3.4], 40, { push: 0.15 }), { keep: true });
          back();
        } },
        { at: beg, label: 'Begbie', run: function* () {
          const back = home(beg); key(beg, '#ff9070'); const cv = chat(g, beg, { at: [3.6, 2.0] });
          yield cover(g, 'beg', cv, { keep: true, at: { 2: camAt([beg.x + 0.1, 0.45, beg.z - 1.2], [beg.x, 0.15, beg.z], 40) } });
          const i = yield ask(g, "Begbie's new shoes.", 'beg', 'AB', { cover: cv, hold: cv.begbie[0], keep: true, limit: 8 });
          if (i === 0 && me.held) { me.hold(null); g.sfx('clink'); }
          back();
        } },
        { at: loner, label: 'The man by the speaker', opt: true, run: function* () { const back = home(loner); key(loner, '#ff8060'); const cv = chat(g, loner, { at: [4.6, -6.2], side: -1 }); yield cover(g, 'loner', cv, { keep: true }); back(); } },
        { at: 'cloakq', label: 'Cloakroom', opt: true, h: 1.7, run: function* () {
          me.place('cloakq', 'idle'); key(me);
          yield cover(g, 'cloak', { woman2: camAt([2.2, 1.6, 6.4], [2.7, 1.5, 8.1], 38), renton: camAt([3.3, 1.65, 7.9], [2.7, 1.55, 6.9], 42) }, { keep: true }); done();
        } },
        { at: d1, label: 'Enthusiastic dancer', opt: true, r: 1.4, run: function* () { me.place(g.near(d1, 1.6, 1.2)); me.face(d1, true); d1.face(me, true); yield over(g, 'dancer', camOn(g, d1, { a: 0.5, d: 2.2, ly: -0.4, fov: 45 }), { keep: true }); } },
        { at: d2, label: 'Dancer in the smoke', opt: true, r: 1.4, run: function* () { const back = home(d2); const cv = chat(g, d2); d2.pose('arms'); yield cover(g, 'dancer2', cv, { keep: true }); back(); } },
      ], { unit: 'met', cam: { dist: 3.2 } });
    } }),

  scene({ id: 'dance', title: 'Have a dance', ...CLUB, me: ['renton', [0.3, 1.0, PI], 'idle', { hold: 'halfpint' }], extra: CROWD,
    cast: { tommy: ['tommy', [0.3, -0.3, 0], 'idle'], spud: ['spud', [-1.3, 0.2, 1.4], 'dance2'], gail: ['gail_club', [-1.2, -1.0, 0.8], 'dance'], lizzy: ['lizzy_club', [1.8, -0.8, -1.0], 'dance'],
      sickboy: ['sickboy', [2.0, 1.2, -1.8], 'dance'], begbie: ['begbie', [-2.2, 3.2, 2.4], 'arms', { hidden: true }], pal: ['clubber4', [-2.8, 2.8, 1], 'idle', { extra: true, hidden: true }] },
    *run(g) {
      forms(g); const show = disco(g), L = crowd(g, 44), me = g.me, [tom, spud, gail, liz, sb, beg, pal] = cast(g, 'tommy', 'spud', 'gail', 'lizzy', 'sickboy', 'begbie', 'pal');
      if (g.flags.vodka) me.hold('whisky');
      clear(L, 0.3, 0.3, 3.2);
      const cv = { ...pair(g, tom, me, { d: 1.4 }), '*': twoShot(g, tom, me, { d: 3 }) };
      yield cover(g, 'danceIntro', cv);
      me.hold(null);
      const r = yield g.play('groove', { goal: 'Have a dance. Try to look like you mean it', partner: 'tommy', style: ['dance3', 'dance', 'dance3', 'dance2'], n: 24, bpm: 120, pass: 0.6, soft: true, comments: 'danceBarks', show, meter: 'Passing for normal' });
      yield quiet(g, 2);
      me.place([0.3, 1.0, PI], r.won ? 'dance' : 'idle2'); tom.place([1.9, -0.6, -2.2], 'dance');
      yield over(g, r.won ? 'danceGood' : 'danceBad', single(g, me, { a: -0.35, d: 2.6, h: -0.25, size: 2.0, drop: 0.27, push: 0.12, k: 1.2, alone: true, dof: 0.3, hide: [tom, spud, gail, liz, sb] }));

      // the slow ones
      let C1, C2;
      yield g.cut(() => {
        show.slow = 1; show.k = 0.8; g.intensity = 0.15; g.music('drift');
        for (const p of L) p.remove();
        C1 = couple(g, tom, liz, 1.0, -0.5, 1.2); C2 = couple(g, spud, gail, -1.2, 1.2, 0.4); couple(g, sb, g.add('sbp', 'woman3', [0, 0], { extra: true }), -0.6, -2.6, 2.0);
        [[2.8, 1.6], [-2.6, -1.0], [2.4, -3.0], [0.6, 3.0], [-2.8, -3.6]].slice(0, Math.max(2, Math.round(5 * (g.crowdK ?? 1)))).forEach(([x, z], i) => couple(g, g.add('ca' + i, ['clubber', 'man3', 'clubber3', 'man', 'clubber'][i], [x, z], { extra: true }), g.add('cb' + i, ['clubber2', 'woman', 'clubber4', 'woman3', 'clubber2'][i], [x, z], { extra: true }), x, z, i * 1.3));
        beg.show(); pal.show(); beg.place([-2.4, 3.4, 0], 'arms'); pal.place([-1.6, 3.2, 0], 'listen'); face(beg, pal);
        me.place('edge', 'idle'); me.hold(g.flags.vodka ? 'whisky' : 'halfpint'); me.mood('wistful');
        g.cam(camAt([5.6, 1.8, 6.2], [0, 1.2, 0], 50));
      }, 0.6);
      const onC = (c, a = 0.6) => camAt([c.x + Math.sin(a) * 2.2, 1.55, c.z + Math.cos(a) * 2.2], [c.x, 1.4, c.z], 40, { to: [c.x + Math.sin(a + 0.4) * 2.0, 1.55, c.z + Math.cos(a + 0.4) * 2.0], dur: 6, dof: 0.6 });
      const amber = { p: [4.6, 2.3, 5.0], c: '#ffa050', i: 0.6, r: 5 };
      const face_ = camOn(g, me, { a: 0.35, d: 1.4, ly: -0.1, fov: 36, push: 0.15, dof: 0.7 });
      yield cuts(g, ['alone1', 'alone2', 'alone3'], [
        camAt([6.2, 2.0, 5.4], [0, 1.2, 0.4], 50, { to: [5.8, 1.9, 4.8], dur: 6, dof: 0.1 }),
        () => { g.cam(onC(C1, 0.3)); g.after(3, () => { if (g.talk?.line?.id === 'alone1.1') g.cam(onC(C2, 1.4)); }); },
        camAt([-0.4, 1.6, 4.6], [-2.0, 1.45, 3.3], 40),
        () => { show.key = amber; g.cam(face_); },
        camAt([3.4, 1.5, 3.2], [5.2, 1.3, 5.6], 42, { push: 0.1 }),
      ], { keep: true });
      const i = yield g.choose('Time to go?', [{ text: g.lines('leaveA')[0].text }, { text: 'Slip out without a word.' }, { text: g.lines('leaveC')[0].text }], { cam: false });
      show.key = null;
      if (i === 1) { me.walk([0.5, 7.5], { speed: 1.2 }); yield over(g, 'leaveB', camAt([3.5, 1.7, 4.5], me, 45), { keep: true }); }
      else {
        C1.h.remove(); unlean(tom, liz); tom.place([1.2, -0.2, 0], 'idle'); liz.place([0.6, -0.7, 0], 'idle'); me.place([2.0, 0.8, 0], 'idle');
        const who = i ? liz : tom; me.place(g.near(who, 1.1)); face(me, who); (i ? tom : liz).place(g.near(who, -0.3, 0.8, 0));
        const cv2 = pair(g, who, me, { d: 1.3 });
        yield cover(g, i ? ['leaveC', 'leaveCr'] : ['leaveA', 'leaveAr'], cv2, { keep: true });
        me.walk([0.5, 7.5], { speed: 1.3 }); g.cam(camAt([3.5, 1.7, 3.5], me, 45)); yield 1.5;
      }
      yield end(g, 0.6);
    } }),

  scene({ id: 'outside', title: 'Freedom', place: 'Leith Walk, late', set: 'leith', look: 'night', amb: 'night', music: 'wistful', weather: 'rain', lookMod: { wet: 1, sat: 0.8, exp: 1.5 }, grade: { grain: 0.25 },
    me: ['renton', [-7.2, -55, 0]],
    *run(g) {
      const me = g.me; g.intensity = 0.3;
      traffic(g, { x: -1.8, z0: -110, z1: 110, dir: 1, n: 2, models: ['cab', 'hatch2'], speed: 11 });
      me.walk([-7, 20], { speed: 1.1, direct: true });
      yield cuts(g, 'outside.0-1', [camAt([-3.0, 1.3, -62], [-8.5, 2.0, -54], 50, { to: [-3.5, 1.5, -60], dur: 6, dof: 0.1 }), () => ride(g, me, { a: 0.35, d: 3.2, h: 1.5, ly: 1.45, fov: 42, sway: 0.01 })]);
      g.autoCam();
      g.over('outside.2');
      yield g.goto([-7, me.z + 22], 'Walk home', { r: 2.5, speed: 1.6, cam: { dist: 4.5 } });
      yield quiet(g, 6);
      yield end(g, 1.2);
    } }),
] });
