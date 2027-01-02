// 23. The Dude Abides
import lines from './lines/abides.js';
import { K } from './tuning.js';
import { roam, talk, say, act, pose, sip, single, named, cam, bed, fadeIn, fadeOut, cutaway, clamp, PI, game, help, HELP, bar, dot, extra, spot, toward } from './lib.js';
import { soothe } from './play.js';
import * as art from './art.js';

const gfx = () => import('./gfx/abides.js');
const said = (g, id) => g.block(id).filter(e => e.k === 'say');

// Keep your composure while Walter speaks. Breathe out as each wave of feeling passes.
function composure(g, block, plan, o = {}) {
  return game(g, {
    kind: 'composure', mode: 'hold', buttons: { act: 'Breathe' }, goal: o.goal || 'Hold it together',
    help: HELP.hold('breathe slowly and keep your composure'), points: 0,
    skip() { say(g, block, plan); },
    start(g, G) { G.talk = say(g, block, plan, { now: true }); G.v = 0.6; G.sum = 0; G.wave = 0; },
    update(dt, inp, g, G) {
      const breath = 0.5 + 0.5 * Math.sin(G.t * 2 * PI / K.gustPeriodSec);
      G.wave = 0.5 + 0.5 * Math.sin(G.t * 0.7 + 1);
      // holding in time with the swell steadies you; holding through the ebb does less
      G.v = clamp(G.v + (inp.held ? (breath > 0.4 ? 0.22 : 0.04) : -0.07 - G.wave * 0.05) * dt * (inp.held ? g.ease : 1 / g.ease), 0, 1);
      G.sum += G.v * dt;
      g.me.feel(G.v < 0.35 ? 'grief' : 'sad');
      if (G.v < 0.2 && !G.sniff) { G.sniff = true; g.me.act('wipe', 1.4); }
      if (G.v > 0.5) G.sniff = false;
      g.hud.track = { kind: 'bar', label: breath > 0.5 ? 'Breathe in' : 'Let it out', v: G.v, calm: true, breath, kick: 0 };
      if (G.talk.done) { const avg = G.sum / Math.max(G.t, 0.1); g.award(Math.round(avg * 60)); g.chill((avg - 0.4) * 0.3); return G.result({ q: avg }); }
    },
    auto: (g, G) => ({ held: Math.sin(G.t * 2 * PI / K.gustPeriodSec) > -0.2 }),
  });
}

// Wait for a lull in the wind. There isn't one.
function scatter(g) {
  return game(g, {
    kind: 'scatter', mode: 'hold', buttons: { act: 'Scatter' }, goal: 'Wait for the wind to drop, then scatter',
    help: help('Hold Space when the wind eases', 'Hold Scatter when the wind eases', 'Hold A when the wind eases'), points: 0,
    start(g, G) { G.v = 0; },
    update(dt, inp, g, G) {
      const gust = 0.55 + 0.4 * Math.sin(G.t * 2 * PI / K.gustPeriodSec) + 0.1 * Math.sin(G.t * 5);
      g.vars.gust = gust; bed(g, 'wind', 0.3 + gust * 0.4, 0.9 + gust * 0.3);
      if (inp.held || inp.press || G.t > 12) G.v += dt / K.scatterSec; else G.v = Math.max(0, G.v - dt * 0.5);
      g.vars.tip = G.v; g.a('walter').v.k = G.v;
      g.hud.track = { label: gust < 0.4 ? 'Now, while it’s calm' : 'Gusting', draw(c, w, h, C) {
        bar(c, 0, h * 0.2, w, h * 0.3, C.dim); bar(c, 0, h * 0.2, w * 0.4, h * 0.3, 'rgba(154,168,58,.6)'); dot(c, w * clamp(gust, 0, 1), h * 0.35, h * 0.18, C.cream);
        bar(c, 0, h * 0.7, w, h * 0.2, C.dim); bar(c, 0, h * 0.7, w * Math.min(1, G.v), h * 0.2, '#b8b4ac');
      } };
      if (G.v >= 1) { g.award(20); return G.result(); }
    },
    auto: (g, G) => ({ held: G.t > 1.5 }),
  });
}

export default {
  lines,
  scenes: [
    {
      id: 'mortuary', title: 'The price of an urn', set: 'mortuary', look: 'day', inside: 'lit', music: 'manor', amb: 'hall', gfx,
      opts: { ins: { bake: [0.85, 0.9, 1.0], lamp: [1.0, 0.9, 0.8], lampI: 0.8, sat: 0.8, tint: [0.97, 1.0, 1.05] } },
      cams: { behind: { pos: [0, 1.45, 1.7], at: [0, 1.4, -3], fov: 46 } },
      me: ['dude_final', 'dude', 'sit', { mood: 'sad' }], cast: { walter: ['walter', 'sit', { mood: 'solemn' }], donnelly: ['donnelly', 'sit'] }, need: ['sheet'],
      *run(g) {
        const me = g.me, w = g.a('walter'), d = g.a('donnelly');
        g.camera(named(g, 'behind', { push: 0.2, sec: 8 })); fadeIn(g, 1.5); yield 3;
        g.setMusic(null);
        yield talk(g, 'greet', { 0: 'behind', 1: ['two', act('me', 'nod')], 2: 'donnelly', 3: 'two' });
        g.mark('urn');
        const U = said(g, 'urn');
        yield talk(g, [U[0]], { 0: ['donnelly', act('donnelly', 'offerUp')] });
        g.camera('urn');
        yield g.read('Statement of services', 'The vessel is extra.', { art: art.bill });
        w.hold('sheet').pose('sitRead');
        yield talk(g, U.slice(1, 4), { 0: ['walter', act('walter', 'point')], 1: ['two', () => w.pose('sit')], 2: 'donnelly' });
        g.mark('price');
        yield talk(g, U.slice(4), { 0: [named(g, 'walter', { fov: [32, 26], sec: 0.4 }), pose('walter', 'sitAngry')], 1: 'urn', 2: ['dude', act('me', 'offerUp')], 3: 'donnelly' });
        g.camera('two');
        yield soothe(g, { kind: 'temper', sec: 6, every: 1.7, goal: 'Keep Walter from boiling over', verb: 'Steady him', label: 'Walter’s patience', now: 'He’s about to blow', good: 'Easy', bad: 'Here it comes',
          onSurge() { w.act('fist', 1); }, onCalm() { me.act('no', 0.7); }, onBoil() { g.sfx('thud', 0.4); g.shake(0.1); } });
        g.mark('blow');
        w.hold(null).stand('walterstand').pose('angry');
        yield talk(g, 'blow', {
          0: [cam([0.1, 1.25, -1.9], [0.7, 1.6, -0.45], 45, { dof: 0.5 }), () => { w.act('slam', 1); g.sfx('slam'); g.shake(0.4); g.cue('slam'); }],
          1: ['donnelly', act('donnelly', 'flinch')], 2: 'dude', 3: 'donnelly',
          4: [cam([0, 1.3, -1.9], [0.2, 1.4, -0.3], 55), act('walter', 'shrug')],
        });
        d.feel('contempt'); g.camera('donnelly'); yield 1.2; yield fadeOut(g, 0.8);
      },
    },
    {
      id: 'cliff', title: 'Into the wind', set: 'cliff', look: 'day', music: 'sorrow', amb: 'wind', gfx, models: ['dude_ash'],
      opts: { sun: [40, 250], look: { sky: 'clear', skyI: 0.85, skyTint: [0.95, 1.0, 1.1], fog: 0.0008, smog: 0.5, smogH: 0.06, smogCol: [0.45, 0.55, 0.7], fogCol: [0.5, 0.6, 0.74], fogOwn: 1, desat: 0, sat: 1.12, con: 1.1, exp: 0.9 } },
      cams: { walter: { pos: [0.6, 23.45, -19.4], at: [0.25, 23.62, -17], fov: 22, dof: 0.5 }, dude: { pos: [-0.72, 23.5, -17.6], at: [-0.75, 23.58, -15.5], fov: 24, dof: 0.5 } },
      me: ['dude_final', 'start', 'idle', { mood: 'sad' }], cast: { walter: ['walter0', 'idle', { hold: 'coffeecan', mood: 'solemn' }] },
      *run(g) {
        const me = g.me, w = g.a('walter');
        bed(g, 'wind', 0.35); bed(g, 'waves', 0.3); g.vars.gust = 0.4;
        me.v.wind = [0.6, 0, 3]; w.v.wind = [0.6, 0, 3];
        // out along the path
        w.place([-8.5, 15.5, PI]); me.place([-8.2, 17.5, PI]);
        g.camera(named(g, 'path', { push: 0.12, sec: 8, dof: 0 }));
        w.walk('bend', { speed: 1.1, direct: true }); me.walk([-8.4, 4], { speed: 1.1, direct: true });
        fadeIn(g, 2); yield 6;
        // the point, from up the hill
        w.place([-5.2, -11.4, 2.3]); me.place([-6.6, -9.8, 2.5]);
        w.walk([[-3.5, -13], 'walter'], { speed: 1.0, direct: true }); me.walk([[-4.5, -12.2], 'dude'], { speed: 1.0, direct: true });
        g.camera(named(g, 'headland', { push: 0.1, sec: 8, dof: 0 })); yield 5;
        yield cutaway(g, () => { w.place([-8.6, 6, PI]); me.place([-8.4, 10, PI]); g.camera(null); }, 0.6);
        g.mark('walk');
        w.walk([[-8.2, -4], [-6.8, -9.5], [-4, -12.6], 'walter'], { speed: 1.3, direct: true });
        yield g.go('arrive', 'Follow Walter out to the point', { r: 2.5, mul: 0.7 });
        yield cutaway(g, () => { w.place('walter', 'idle'); me.place('dude', 'clasped'); w.look([...g.up('walter', 0.3, 1.9, 30), 0]); me.look([...g.up('dude', 0, 1.2, 30), 0]); g.camera('behind'); });
        g.setMusic(null); bed(g, 'wind', 0.45);
        yield 2;
        // the eulogy
        g.mark('eulogy');
        g.camera('low');
        yield composure(g, 'eulogy1', { 0: 'low', 1: ['walter', act('walter', 'point', 2)] });
        g.camera('dude'); yield 1.8;
        yield composure(g, 'eulogy2', { 0: named(g, 'walter', { fov: [22, 20], sec: 8 }), 1: ['dude', () => { me.look('walter'); me.feel('confused'); }], 2: 'behind' }, { goal: 'Hold it together. Even through this' });
        me.look([...g.up('dude', 0, 1.2, 30), 0]).feel('sad');
        g.mark('farewell');
        yield talk(g, 'eulogy3', { 0: ['low', () => { w.pose('late_scatter').overlay('late_scatter'); w.v.k = 0.3; }], 1: 'behind', 2: [named(g, 'walter', { fov: [24, 20], sec: 5 }), () => { g.sfx('click', 0.6); w.v.k = 0; }] });
        g.mark('scatter');
        g.camera('scatter');
        yield scatter(g);
        // the wind takes it straight back
        w.v.k = 1; g.vars.gust = 1.2; bed(g, 'wind', 0.9, 1.2); g.sfx('whoosh', 1, 0.6);
        me.v.wind = [0.6, 0, 7]; w.v.wind = [0.6, 0, 7];
        g.vars.ash = 1; g.cue('ash');
        g.over(K.ashCloudSec, u => { g.vars.ash = 1 - u; me.v.ash = Math.min(0.45, u * 1.5); }, 'linear');
        yield 1.1; g.camera(cam([-1.9, 23.55, -18.0], [-0.72, 23.5, -15.5], 26, { dof: 0 }));
        yield 0.5; me.wear('dude_ash').pose('idle').act('cough', 1.5); g.sfx('cough', 0.7);
        yield 2; me.act('spit', 1); g.sfx('cough', 0.5); yield 1.5;
        g.vars.gust = 0.5; bed(g, 'wind', 0.4); w.pose('idle').overlay(null); w.v.k = 0; w.v.dust = 0.4; me.v.wind = [0.6, 0, 3]; w.v.wind = [0.6, 0, 3];
        yield talk(g, 'ash', { 0: ['behind', act('walter', 'brush')], 1: [() => { w.place('face2'); me.place('face1'); w.look(null); me.look(null); w.hold(null); g.prop('can', 'coffeecan', 'can'); }, 'two', act('walter', 'shrug')] });
        g.mark('burst');
        const D = () => single('me', { from: 'walter', a: 0.7, d: 1.7, fov: 32, free: true }), W = () => single('walter', { from: 'me', a: -0.7, d: 1.8, fov: 34, free: true });
        yield g.mash({ goal: 'Let it out', verb: 'Let it out', sec: 1.2, done: 'Enough', cam: D() });
        yield talk(g, 'burst', { 0: [D(), pose('me', 'angry')], 1: [W(), pose('walter', 'plead')], 2: ['two', () => { me.act('shove', 1); w.act('stumble', 1); g.sfx('thud', 0.4); }], 3: [W(), pose('walter', 'sad')] });
        me.pose('sad'); g.camera('two'); yield 1.5;
        // the embrace
        g.mark('hug');
        yield g.press('Let him hold you');
        const h = g.pos('hug'), r = toward(g.pos('face1'), g.pos('face2'));
        me.place({ ...g.rel({ ...h, ry: r }, 0.05, -0.19), ry: r }, 'late_hug'); w.place({ ...g.rel({ ...h, ry: r }, -0.05, 0.19), ry: r + PI }, 'late_hug'); w.v.pat = 1;
        g.setMusic('sorrow');
        g.camera(cam([-0.5, 23.3, -11.8], [0.1, 23.2, -16.2], 34, { fov: [28, 42], sec: 16, dof: 0 }));
        yield 2.5;
        yield talk(g, 'hug');
        yield 4; yield fadeOut(g, 2);
      },
    },
    {
      id: 'alley', title: 'The Dude abides', set: 'alley', look: 'day', inside: 'lounge', music: 'mellow', amb: 'alley', tags: ['closed', 'nosnacks'], gfx,
      me: ['dude_final', 'lip'],
      cast: { walter: ['score', 'sit'], gary: ['tender', 'polish'], stranger: ['bar1', 'sitStool', { hold: 'sarsaparilla' }], att: extra('attendant', 'clean', 'sweep'), b1: extra('bowler2', 'lane3', 'idle') },
      need: ['beer'],
      *run(g) {
        const me = g.me, w = g.a('walter'), gary = g.a('gary'), st = g.a('stranger');
        // behind the pinsetter
        g.camera('back'); fadeIn(g, 1.5);
        g.spawn(g.bowl({ who: 'b1', lane: 3, cpu: 0.8, bg: true, rolls: 1 }), true);
        yield 2; g.sfx('sweep', 0.6); g.cue('sweep'); yield 2.5;
        g.camera('lane'); yield 2.5;
        g.camera('wide'); yield 2;
        // one last frame
        g.mark('frame');
        g.camera(null);
        yield g.use('ret', 'Pick up your ball', { goal: 'Roll one for Donny', r: 2 });
        const r = yield g.bowl({ who: 'me', lane: 0, frames: 1, goal: 'One for Donny' });
        g.flags.last = r.pins;
        g.camera(null);
        if (r.pins >= 7 || r.strikes) yield talk(g, 'good', { 0: [() => { w.look('cam'); }, single('walter', { a: 0.75, d: 2.0, h: 0.35, free: true }), act('walter', 'fist')] });
        else { g.block('good'); w.act('nod'); }
        g.mark('bar');
        yield roam(g, [
          { at: 'barstand', label: 'Order a couple of beers', r: 1.8 },
          { at: spot(g, 'board', 0, -0.6), label: 'Read the league board', say: 'find1', opt: true, r: 2 },
          { at: spot(g, 'seat3', 0, -0.9), label: 'Donny’s seat', say: 'find2', opt: true, r: 1.6 },
        ], { goal: 'Fetch a couple of beers from the bar' });
        me.place('barstand'); gary.place(spot(g, 'tender', -1.3, 0)).pose('idle');
        // The bar runs along X and its patrons face +Z. `bar` films them from behind the counter.
        const bs = g.pos('barstand'), seat = g.pos('bar1');
        const front = cam([bs.x - 0.4, 1.6, bs.z + 1.7], [bs.x - 0.4, 1.45, bs.z], 40, { dof: 0.4 });
        const D = (o = {}) => single('me', { a: -0.35, d: 1.8, free: true, ...o }), G = () => single('gary', { from: 'me', a: -0.55, d: 2.1, h: 0.1, drop: 0.08, fov: 30, free: true }), Sx = (o = {}) => single('stranger', { a: 0.35, d: 1.8, free: true, ...o });
        // coverage of the two of them from behind the bar
        const Dm = () => single('me', { from: [bs.x - 1, bs.z + 1.3], a: 0, d: 1.6, fov: 32, free: true }), Sm = () => single('stranger', { from: [seat.x + 1, seat.z + 1.3], a: 0, d: 1.6, fov: 34, free: true });
        yield talk(g, 'bar', { 0: front, 1: [G(), act('gary', 'nod')], 2: G(), 3: [() => { me.hold('beer'); g.sfx('clink'); }, D()] });
        g.mark('stranger');
        me.face(bs.ry - 0.8); st.look('me').face(seat.ry + 0.6);
        yield talk(g, 'meet', { 0: [Dm(), act('me', 'doubletake')], 1: [Sm(), act('stranger', 'tip')], 2: front, 3: [Sm(), sip('stranger')] });
        yield talk(g, 'strikes', { 0: [Dm(), act('me', 'shrug')] });
        yield talk(g, 'bye', {
          0: [Sm(), act('stranger', 'nod')], 1: [front, act('me', 'wave')],
          2: [() => { me.place(spot(g, 'barstand', 0.8, -1.4)); me.face(st, true); st.face(seat.ry + 1.5, true); }, Sx({ a: -0.2, d: 1.6 })],
          3: [single('me', { from: 'stranger', a: -0.3, d: 1.6, fov: 32, push: 0.2, free: true }), act('me', 'nod')],
        });
        g.camera(front); me.walk(spot(g, 'mid', 0, 0), { speed: 1.3 }); yield 2.5; me.hide();
        // to the audience
        g.mark('close');
        st.face(seat.ry, true).look('cam');
        const toCam = (d = 1.7, fov = 34, push = 0.1) => single('stranger', { a: 0.12, d, fov: fov * 0.8, push, sec: 12, dof: 0.8, drop: 0.02, free: true });
        g.camera(toCam(2.0, 36));
        yield 0.8;
        yield talk(g, 'close1', { 0: act('stranger', 'laughOnce'), 1: toCam() });
        yield talk(g, 'close2', { 0: toCam(1.9, 36), 1: act('stranger', 'laughOnce') });
        yield g.press('Hear him out', { sec: 8 });
        yield talk(g, 'close3', { 0: toCam(1.5, 30), 1: [toCam(1.6, 32), act('stranger', 'nod')] });
        yield talk(g, 'close4', { 0: [toCam(1.8, 34, 0.4), () => st.look(null)], 1: [() => st.look('cam'), toCam(1.8, 36), act('stranger', 'headshake')] });
        yield talk(g, 'close5', { 0: [toCam(1.6, 32), act('stranger', 'tip')] });
        yield 1;
        // pull away to the lanes
        const c0 = g.up(seat, 0.3, 1.6, 1.6), c1 = g.up(spot(g, seat, 1.5, -2.5), 0, 2.3, 0), lanes = g.up('pins', 0, 0.5, 0);
        st.look('gary');
        g.camera(cam(c0, g.up(seat, 0, 1.5, 0), 40, { to: c1, at2: lanes, sec: 9, fov: [40, 55], dof: 0 }));
        g.say('last');
        yield 6; g.setMusic('credits'); yield 2.5; yield fadeOut(g, 2.5);
      },
    },
  ],
};
