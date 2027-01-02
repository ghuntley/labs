// 19. A Complicated Case
import lines from './lines/morning.js';
import { BAR, LATE, PI, act, cam, cover, cut, facing, fadeIn, fadeOut, heard, key, later, one, panel, part, pause, pour, roam, say, select, sip, talk, view } from './lib.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');
const GLASS = ['@tumbler', [-1.05, 1.05, -2.97, 3.14], { s: 1.25 }];

// String the three clues together in the order they fall into place.
function* deduce(g) {
  const order = [2, 0, 1], names = art.CLUES.map(c => c.join(' '));
  for (let n = 0; n < 3; n++) {
    const show = G => { g.hud.panel = panel(`b${n}.${G.i}.${G.tries}`, 'Piece it together', (c, w, h) => art.board(c, w, h, n, G.i, order, [...G.out]), { wide: true }); };
    yield select(g, {
      kind: 'deduce', n: 3, start: order.indexOf(n === 0 ? 2 : order.find(i => i >= n)), answer: order.indexOf(n), verb: 'Connect', sfx: 'paper',
      goal: ['Something doesn’t add up', 'Follow the thread', 'One more piece'][n], good: ['Go on…', 'Warmer', 'There it is'],
      label: i => (order[i] < n ? 'Already on the board' : names[order[i]]),
      onMove: (i, G) => show(G), onWrong: (i, G) => { show(G); g.me.act('headshake', 0.8); },
      check: i => (order[i] === n ? true : order[i] < n ? 'Got that one' : 'Not yet'),
    });
    g.sfx('reveal', 0.4 + n * 0.2, 1 + n * 0.1);
    g.grade.sat = 1 - (n + 1) * 0.12;
    yield talk(g, 'clue' + (n + 1), { 0: one('me', { a: 0.3 - n * 0.3, d: 1.7 - n * 0.25, fov: 32, push: 0.15, sec: 4 }), keep: true });
  }
  g.grade.sat = 1;
}

export default {
  lines,
  scenes: [
    {
      id: 'wreck', title: 'Home again', set: 'bungalow', look: 'night', inside: 'night', opts: LATE, tags: ['wreck', 'brace'], amb: 'room', gfx,
      me: ['dude_cardigan', 'outside'], cast: { maude: ['entry', 'idle', { model: 'maude_robe', hidden: true }] },
      props: { pot: ['early_potdown', [-1.3, -1.9, 0.6]] },
      *run(g) {
        const me = g.me, m = g.a('maude'); key(g, 0.16, '#ffc890');
        g.camera(cam([0.9, 1.5, -0.6], [-0.4, 1.3, 2.8], 50)); fadeIn(g, 1);
        g.vars.door = 1; g.sfx('door', 0.7); yield 0.6;
        yield me.walk([-0.4, 2.85, PI], { speed: 1.1, direct: true });
        // the famous brace
        g.camera('brace'); yield 0.7;
        me.act('stumble', 1); g.sfx('thud', 0.7); g.shake(0.3);
        me.move([-0.3, 1.7], { sec: 0.5, arc: 0.08 });
        yield talk(g, 'trip', { 0: one('me', { a: 0.5, d: 1.8 }) });
        g.vars.door = 0; g.sfx('door', 0.5); g.sfx('switch', 0.6);
        yield talk(g, 'wreck', { 0: [cam([1.4, 2.3, 2.4], [-0.6, 0.4, -1.2], 62, { at2: [-1.4, 0.5, -1.2], sec: 5 }), act('me', 'facepalm')] });
        g.mark('look');
        yield roam(g, [
          { at: [-0.2, -0.6], label: 'Take stock of the damage', r: 1.2 },
          { at: [-1.2, -1.6], label: 'Right the houseplant', opt: true, r: 1.1, line: 'find1', pre: () => { me.place(facing(g, [-0.8, -1.4], [-1.3, -1.9]), 'kneelReach'); }, plan: { 0: cam([0.2, 1.0, -0.6], [-1.1, 0.5, -1.7], 45) }, do: () => { g.drop('pot'); me.stand(); } },
          { at: [1.2, -1.9], label: 'Check the emptied drawer', opt: true, r: 1.1, line: 'find2', pre: () => me.place([1.2, -1.7, PI]), plan: { 0: [cam([0.2, 1.9, -1.2], [1.3, 0.2, -2.3], 50), act('me', 'shrug')] } },
        ], { goal: 'See what’s left of the place' });
        me.place([-0.6, -0.4, -1.2]);
        g.mark('maude');
        g.camera(one('me', { a: 0.4, d: 1.8 })); yield 0.8;
        m.show().place([3.4, -0.75, -PI / 2]);
        yield talk(g, part(g, 'robe', 0, 1), { 0: [null, () => m.walk([2.3, -0.75, -PI / 2], { speed: 1, direct: true })], keep: true });
        me.face(m, true); g.setMusic('noir');
        m.place(facing(g, [1.6, -0.6], me)); me.face(m, true);
        const C = cover(g, 'me', 'maude', { d: 1.8 });
        yield talk(g, part(g, 'robe', 1), { by: C.by, 0: [C.ta, act('me', 'recoil')], 1: [cam([-0.4, 1.5, 0.5], [1.6, 1.3, -0.6], 40, { to: [0.0, 1.5, 0.3], sec: 6 }), act('maude', 'brush')], 2: [C.ta, act('me', 'point')], end: [C.B({ d: 1.4, fov: 30 }), () => m.feel('amused'), pause(1.4)], keep: true });
        yield fadeOut(g, 1.6);
        yield 0.8;
      },
    },
    {
      id: 'past', title: 'Who you are', set: 'bungalow', look: 'night', inside: 'candle', opts: { ins: { ...LATE.ins, lampI: 0.9, lamp: [1.0, 0.58, 0.3] } }, tags: ['wreck'], music: 'mellow', amb: 'room', gfx,
      me: ['dude', 'sofa2', 'sitSlouch'], cast: { maude: ['sofa', 'sit', { model: 'maude_night' }] },
      *run(g) {
        const me = g.me, m = g.a('maude'); key(g, 0.16, '#ffb880');
        me.b.ry = -PI / 2 - 0.45; m.b.ry = -PI / 2 + 0.45; me.look('maude'); m.look('me');
        const W = cam([0.2, 1.25, 1.35], [2.4, 1.0, 1.35], 46, { to: [0.6, 1.2, 1.35], sec: 10 });
        const D = (o = {}) => cam([1.0 + (o.in || 0), 1.25, 0.75], [2.4, 1.15, 1.8], o.fov || 32, { dof: 0.6, ...(o.push ? { to: [1.4, 1.22, 1.05], sec: 8 } : {}) });
        const M = (o = {}) => cam([1.0 + (o.in || 0), 1.2, 1.95], [2.4, 1.12, 0.9], o.fov || 32, { dof: 0.6 });
        const by = { dude: D(), maude: M() };
        g.camera(W); fadeIn(g, 1.4); yield 1.2;
        g.mark('past');
        yield talk(g, 'past', { by, 0: W, 1: [D({ push: 1 }), act('me', 'shrug')], 2: act('me', 'point'), keep: true });
        // the résumé, in whichever order it comes back
        const tales = { seattle: { by, 1: [D({ fov: 26 }), act('me', 'point')], keep: true }, roadie: { by, 0: D({ push: 1 }), 1: [D({ fov: 24 }), () => me.look('cam'), later(1.2, () => me.look('maude'), true)], 2: [W, act('me', 'shrug')], keep: true } };
        const ask = { seattle: 'The Seattle Seven', roadie: 'The heavy metal years' };
        const left = ['seattle', 'roadie'], i = yield g.choose(left.map(k => ({ text: ask[k] })), { who: 'maude', prompt: 'And after that?' });
        for (const k of [left[i], left[1 - i]]) { yield talk(g, k, tales[k]); }
        yield talk(g, 'hobby', { by, 1: [W, act('me', 'shrug')], keep: true });
        yield fadeOut(g, 0.8);
      },
    },
    {
      id: 'fortune', title: 'Whose money', set: 'bungalow', look: 'night', inside: 'night', opts: LATE, tags: ['wreck'], music: 'noir', amb: 'room', gfx,
      me: ['dude', 'sofa2', 'sit'], cast: { maude: ['sofa', 'sit', { model: 'maude_night' }] },
      props: { glass: GLASS }, need: [...BAR, 'handset'],
      *run(g) {
        const me = g.me, m = g.a('maude'); key(g, 0.18, '#ffc890');
        g.camera(cam([0.2, 1.3, 1.6], [2.4, 1.0, 1.3], 46)); fadeIn(g, 0.8);
        yield talk(g, part(g, 'house', 0, 2), { 0: [null, act('maude', 'shrug')], 1: [() => { me.stand([1.6, 1.9]); me.walk([0.2, -1.2, PI], { speed: 1.1 }); g.camera(one('me', { a: 0.6, d: 2.2, fov: 40, follow: true, turn: false })); }], keep: true });
        g.camera(null); g.mark('mix');
        yield g.go('bar', 'Fix yourself a drink', { r: 1.2 });
        me.place('bar');
        yield talk(g, part(g, 'house', 2), { 0: [one('maude', { from: 'me', a: 0.3, d: 2.0 }), () => me.face(m, true)] });
        me.place('bar');
        say(g, part(g, 'larry', 0, 1));
        yield pour(g, 'glass', { goal: 'Hydrate. For the old noodle.' });
        yield heard(g, 8);
        me.place(facing(g, [-0.6, -1.3], m));
        let C = cover(g, 'me', 'maude', { d: 2.0, swing: 0.4 });
        yield talk(g, part(g, 'larry', 1), { by: C.by, 0: [C.A({ push: 0.15, sec: 8 }), act('me', 'toast'), later(5, sip('me'))], keep: true });
        g.mark('fortune');
        yield talk(g, 'fortune', { by: C.by, 0: C.B({ d: 2.4, fov: 40 }), 1: act('me', 'laughOnce'), 2: C.tb, 3: act('me', 'shrug'), 4: [C.cb, act('maude', 'headshake')], keep: true });
        yield talk(g, 'allowance', { by: C.by, 0: [C.B({ push: 0.15, sec: 7 }), () => me.walk(facing(g, [0.6, 0.2], m), { speed: 0.8 })], 1: [() => { me.place(facing(g, [0.7, 0.1], m)); g.camera(one('maude', { from: 'me', a: 0.4, d: 1.8 })); }], keep: true });
        // feet up along the sofa
        yield cut(g, () => { m.place([2.5, 1.15, 0], 'lounge'); m.v.seat = 0.45; m.look('me'); me.sit('chair', 'sit'); });
        C = cover(g, 'me', 'maude', { d: 1.9, swing: 0.35, B: { bear: -1.0, a: 0, h: 0.25 } });
        yield talk(g, 'feet', { by: C.by, 0: [cam([0.5, 1.4, 1.9], [2.4, 0.75, 1.3], 48), later(2.2, () => g.camera(C.ca))], keep: true });
        g.setMusic(null);
        yield talk(g, 'plan', { by: C.by, 0: C.B({ push: 0.2, sec: 8 }), 1: [C.ta, () => { me.act('cough', 1.2); g.sfx('cough', 0.8); g.burst('milk', g.up(me, 0, 1.15, 0.3), { n: 5, s: 0.25 }); }], 2: C.tb, keep: true });
        g.mark('eureka');
        yield talk(g, 'face', { by: C.by, 0: act('maude', 'point'), 1: [C.A({ push: 0.25, sec: 5 }), () => me.look('none')], keep: true });
        g.setMusic('tension'); g.sfx('heartbeat', 0.6);
        yield deduce(g);
        me.look(null); g.setMusic('caper'); g.sfx('sting', 0.6);
        yield talk(g, 'eureka', { by: C.by,
          0: [() => { me.stand([-1.3, -1.0]); me.face(m, true); g.camera(one('me', { from: 'maude', a: 0.4, d: 2.0, fov: 40 })); me.act('cheerOnce', 1.2); }],
          1: act('maude', 'gasp'),
          2: [view(g, 'high'), () => me.walk([[0.2, -0.6], [-0.6, 0.6], [0.3, -1.2]], { speed: 1.8 })], 3: C.B(), keep: true });
        g.camera(null); g.mark('phone');
        yield g.use('phone', 'Call Walter', { goal: 'Get Walter on the phone', r: 1.3 });
        me.place('phone'); me.hold('handset');
        const digits = 7; let done = 0;
        const show = () => { g.hud.panel = panel('d' + done, 'Dialling Walter', (c, w, h) => art.dial(c, w, h, done, digits)); };
        yield g.mash({ verb: 'Dial', goal: 'Dial Walter. Fast.', sec: 2.2, sfx: 'dial', done: 'Ringing', cam: cam([1.3, 1.6, -1.6], [0.1, 1.3, -2.6], 48), onFill: (g, v) => { const d = Math.round(v * digits); if (d !== done || !g.hud.panel) { done = d; show(); if (d) g.sfx('dial', 0.4, 0.9 + d * 0.05); } } });
        me.place([0.2, -2.3, 0.5], 'phone');
        const P = (o = {}) => one('me', { a: 0.35, d: 1.8, turn: false, ...o });
        const by = { dude: P(), walter: P({ a: -0.4, d: 2.2, fov: 38 }) };
        yield talk(g, 'phone', { by, 0: P({ push: 0.15 }), 2: act('me', 'point'), 4: P({ d: 1.4, fov: 30 }), 5: () => me.act('facepalm', 1), keep: true });
        yield talk(g, 'emerg', { by, 1: [P({ d: 1.4, fov: 30 }), () => g.shake(0.2)], 2: [P({ a: 0.1, d: 1.6, fov: 30 }), () => me.feel('exasperated')], keep: true });
        yield talk(g, 'quit', { 0: [P({ a: 0.5, d: 2.0, h: -0.4, fov: 40 }), () => { me.feel(null); g.shake(0.3); }], keep: true });
        g.sfx('hangup', 0.8); me.hold(null).pose('idle');
        yield 0.5; yield fadeOut(g, 0.8);
      },
    },
  ],
};
