// 10. Strongly Expressed
import lines from './lines/loft.js';
import { Buffer, EASE, K, PI, act, bed, cam, clamp, cover, cut, damp, facing, fadeIn, fadeOut, game, help, key, later, lerp, one, part, pose, rel, roam, say,
  sfx, shot, talk, view } from './lib.js';
import * as art from './art.js';

const gfx = () => import('./gfx/paint.js');
const PAINTS = ['#d8201a', '#f0b020', '#1a50c0', '#f4f0e8', '#20a070'];

// Maude sweeps down the rig flinging paint. Sidestep the lane she aims for, or duck under a high pass.
function swoop(g) {
  const me = g.me, m = g.a('maude'), Z = 3.5, X = l => (l - 1) * K.swoopLaneM;
  const put = (x, y, z) => { m.b.x = x; m.b.y = y; m.b.z = z; };
  return game(g, {
    kind: 'swoop', mode: 'move', buttons: { act: 'Duck' }, goal: 'Keep out of the paint',
    help: help('A / D to sidestep, Space to duck', 'Swipe to sidestep, tap Duck', 'Stick to sidestep, A to duck'),
    cam: shot((dt, g) => ({ pos: [me.x * 0.5 + 1.6, 3.0, Z + 4.6], at: [me.x * 0.4, 1.0, Z - 4], fov: 58, k: 5 })),
    start(g, G) {
      Object.assign(G, { at: 1, x: 0, i: 0, wait: 1.0, pass: null, duck: 0, since: 9, buf: new Buffer(), mercy: 0, splats: [] });
      g.vars.splats = G.splats; g.vars.warn = null; me.place([0, Z, PI]); m.show().pose('sling'); m.b.ry = 0; put(0, 3.2, -12); g.vars.sling = 'maude';
    },
    update(dt, inp, g, G) {
      const d = inp.dir === 'left' ? -1 : inp.dir === 'right' ? 1 : 0;
      if (d) { const to = clamp(G.at + d, 0, 2); if (to !== G.at) { G.at = to; g.sfx('whoosh', 0.35, 1.3); } }
      if (inp.press || inp.dir === 'down') G.buf.press();
      G.buf.step(dt);
      if (G.duck <= 0 && G.buf.take()) { G.duck = K.duckSec; me.pose('crouch'); g.sfx('cloth', 0.5); }
      if (G.duck > 0) { G.since = 0; if ((G.duck -= dt) <= 0) me.pose('idle'); } else G.since += dt;
      const px = G.x; G.x = damp(G.x, X(G.at), 3 / K.swoopMoveSec, dt); me.b.x = G.x; me.tilt[1] = clamp((px - G.x) / dt * 0.03, -0.25, 0.25);
      G.mercy -= dt;
      if (!G.pass) {
        G.wait -= dt; put(damp(m.x, 0, 3, dt), damp(m.y, 3.2, 3, dt), damp(m.z, -12, 2.5, dt));
        if (G.wait <= 0) {
          if (G.i >= K.swoopPasses) return G.result();
          const high = G.i === 2 || G.i === 4, lane = G.i === 0 || g.rand() < 0.75 ? G.at : Math.floor(g.rand() * 3);
          G.pass = { lane, high, t: 0, len: (K.swoopWarnSec + K.swoopSec * 0.5) * g.ease * (G.i === 0 ? 1.3 : 1), c: PAINTS[G.i % PAINTS.length], hit: false };
          g.sfx('warn', 0.5); g.sfx('creak', 0.6); g.loop('motor', 0.5, 1.2);
          if (G.i === 0) say(g, 'swoop');
          g.hint(high ? help('She’s coming in high and wide: duck with Space!', 'High and wide: tap Duck!', 'High and wide: duck with A!') : '');
        }
      } else {
        const P = G.pass; P.t += dt; const u = P.t / P.len, tx = P.high ? 0 : X(P.lane);
        const z = lerp(-12, Z, EASE.in(Math.min(u, 1))) + Math.max(0, u - 1) * 14;
        put(damp(m.x, tx, 6, dt), lerp(3.2, P.high ? 1.75 : 1.35, EASE.out(Math.min(1, u))), Math.min(z, 8));
        m.tilt[1] = (tx - m.x) * 0.2;
        g.vars.warn = { x: tx, z: Z, w: P.high ? 5 : 1.4, u: Math.min(1, u), c: P.c };
        if (u > 0.3 && Math.floor(P.t * 8) !== P.k) { P.k = Math.floor(P.t * 8); g.burst('paint', [m.x, m.y, m.z + 0.6], { n: 6, s: 1.2 }); if (P.k % 2) G.splats.push({ x: m.x + (g.rand() - 0.5) * 1.2, z: m.z + 0.5, c: P.c, s: 0.4 + g.rand() * 0.6 }); }
        if (!P.hit && u >= 1) {
          P.hit = true; g.sfx('whoosh', 0.9, 0.8); g.vars.warn = null;
          const struck = P.high ? G.duck <= 0 && G.since > K.duckGraceMs / 1000 : Math.abs(G.x - tx) < K.swoopLaneM * 0.5 * K.hurtMul;
          if (struck && G.mercy <= 0) {
            G.miss('Splattered'); G.mercy = K.mercySec; g.sfx('splat', 0.9); g.shake(0.35); g.rumble(0.5); me.v.paint = Math.min(0.8, (me.v.paint || 0) + 0.3);
            g.burst('paint', [me.x, 1.4, me.z], { n: 24, s: 1.5 }); if (G.duck <= 0) me.act('recoil', 0.8);
          } else G.hit(P.high ? 2 : 1, P.high ? 'Ducked it' : 'Clean');
          G.splats.push({ x: tx, z: Z, c: P.c, s: 1.3 });
        }
        if (u > 1.35) { G.pass = null; G.i++; G.wait = 1.3; g.loop('motor', 0.2); g.hint(''); m.b.z = -12; m.b.y = 3.4; m.jumped = true; }
      }
      const P = G.pass;
      g.hud.track = P?.high ? { kind: 'bar', label: 'Duck!', v: 1 - Math.min(1, P.t / P.len), pips: [G.i, K.swoopPasses] } : { kind: 'dodge', label: 'Sidestep', lanes: 3, at: G.at, warn: P && !P.hit ? P.lane : -1, u: P ? P.t / P.len : 0, pips: [G.i, K.swoopPasses] };
    },
    auto(g, G) {
      const P = G.pass; if (!P || P.hit) return {};
      if (P.high) return { press: P.len - P.t < 0.4 && G.duck <= 0 };
      return P.lane === G.at && P.t > 0.4 ? { dir: G.at > 0 ? 'left' : 'right' } : {};
    },
    end(g, r, G) { me.tilt[1] = 0; m.tilt[1] = 0; me.pose('idle'); g.vars.warn = null; g.flags.paint = me.v.paint || 0; },
  });
}

export default {
  lines,
  scenes: [
    {
      id: 'flight', title: 'The flying painter', set: 'loft', look: 'dusk', tags: ['canvas'], music: 'avant', amb: 'gallery', gfx,
      me: ['dude', 'start'], cast: { maude: ['track0', 'sling', { model: 'maude_art', fixed: true }], man2: ['winch', 'work', { model: 'helper', name: 'Elfranco', fixed: true }] },
      *run(g) {
        const me = g.me, m = g.a('maude'), h = g.a('man2');
        key(g, 0.15, '#ffe0c0'); g.vars.sling = 'maude';
        m.place({ x: 0, y: 3.2, z: -12, ry: 0 });
        g.camera(cam([0, 1.7, 9.5], [0, 1.6, 14], 45, { to: [0, 1.7, 8.5], sec: 5 }));
        fadeIn(g, 1); g.sfx('clang', 0.5, 0.7);
        me.walk([0, 10.5, PI], { speed: 1.1 });
        yield 1.2;
        yield talk(g, 'arrive', { 0: [null, act('me', 'wave')] });
        g.camera(view(g, 'corridor', 0.05, 4)); yield 1.6; g.camera(null);
        g.mark('in');
        yield g.go('duck', 'Look for Maude', { r: 1.8 });
        g.mark('swoop');
        yield swoop(g);
        // she comes to rest overhead
        m.place({ x: 0, y: 2.2, z: -6, ry: 0 }, 'sling'); me.place([1.2, 5.2, PI + 0.3]);
        g.camera(cam([2.6, 1.2, 6.8], g => [m.x, m.y + 0.2, m.z], 50));
        bed(g, 'motor', 0.3); yield m.move({ x: 0, y: 1.9, z: 3.2 }, { sec: 2.2, ease: 'out' }); bed(g, 'motor', 0);
        me.face(m, true); me.look('maude');
        yield talk(g, 'down', {
          0: [cam([1.3, 1.5, 5.0], [0, 2.2, 3.7], 40), () => { h.act('nod'); bed(g, 'motor', 0.35, 0.8); g.after(1.5, () => { g.camera(cam([3.4, 1.8, 7.5], [0, 1.4, 3.4], 50)); m.pose('dangle'); m.b.y = 1.0; m.jumped = true; m.move({ x: 0, y: -0.3, z: 3.4 }, { sec: 2.2 }); }); }],
          1: [() => { bed(g, 'motor', 0); g.vars.sling = null; m.place([0, 3.4, 0.2], 'idle'); g.sfx('click', 0.6); g.camera(one('maude', { a: 0.5, d: 2.2 })); }], keep: true });
        m.walk([[-2, 0], [-3.5, -9]], { speed: 1.6 });
        me.look(null); g.camera(one('me', { a: 0.4, d: 2.2 })); me.act('brush', 1.2); yield 1.4;
        yield fadeOut(g, 0.8);
      },
    },
    {
      id: 'art', title: 'Aggressively abstract', set: 'loft', look: 'dusk', music: 'avant', amb: 'gallery', gfx,
      me: ['dude', [1.5, 3.5, -1.2]], cast: { maude: [[-4.6, 8.6, 0.4], 'arms', { model: 'maude_robe' }] },
      *run(g) {
        const me = g.me, m = g.a('maude'); key(g, 0.15, '#ffe0c0'); me.v.paint = (g.flags.paint || 0) * 0.6;
        g.camera(view(g, 'wide', 0.1, 5)); fadeIn(g, 0.8); yield 1.5; g.camera(null);
        g.mark('look');
        yield roam(g, [
          { at: '$maude', label: 'Join Maude', r: 2.2 },
          { at: [2.2, 7.9], label: 'Inspect the sculpture', opt: true, r: 1.5, line: 'find1', pre: () => { me.place(facing(g, [2.0, 7.8], [3, 8.8])); }, plan: { 0: [cam([1.2, 1.6, 9.6], [2.6, 1.3, 8.3], 45), act('me', 'peek')] } },
          { at: 'winch', label: 'Eye the winch', opt: true, r: 1.5, line: 'find2', pre: () => me.place('winch'), plan: { 0: [cam([-0.6, 1.2, 9.8], [-1.5, 3.5, 5], 60, { at2: [0, 4.8, 0], sec: 3 }), sfx('creak', 0.5)] } },
          { at: 'bin', label: 'Flip through the records', opt: true, r: 1.5, *do() { me.place('bin'); me.act('pick', 0.8); g.camera(rel(g, 'bin', [0.6, 1.7, -0.4], [0, 0.8, 1.4], 50)); g.sfx('paper', 0.6); g.toast('Twelve copies of the same German synth record.'); yield 2.2; g.camera(null); } },
        ], { goal: 'Find Maude' });
        yield cut(g, () => { me.place(facing(g, [-6.4, 7.6], [-6, 10.4])); m.place(facing(g, [-4.9, 8.2], me), 'arms'); });
        let C = cover(g, 'me', 'maude', { d: 2.0 });
        const art = cam([-5.2, 1.7, 5.2], [-6, 1.8, 10.4], 50, { to: [-5.4, 1.7, 6.0], sec: 6 });
        yield talk(g, 'abstract', { by: C.by, 0: art, 1: [C.ta, () => me.look([-6, 2, 10.4, 0])], end: () => me.look(null), keep: true });
        yield talk(g, 'critique', { by: C.by, 0: [C.B({ push: 0.15 }), act('maude', 'offerUp')], 1: [C.ta, act('me', 'shrug')], keep: true });
        g.mark('cases');
        // she leads him across the floor
        m.walk([[-2.5, 5], 'talk'], { speed: 1.5 }); me.walk([[-2.2, 6.4], 'talk2'], { speed: 1.5 });
        g.camera(cam([1.5, 1.7, 3], g => [m.x, 1.4, m.z], 45, { k: 4 }));
        yield talk(g, part(g, 'cases', 0, 1), { keep: true });
        yield cut(g, () => { m.place('talk', 'idle'); me.place('talk2'); });
        C = cover(g, 'me', 'maude', { side: 1, d: 2.0 });
        yield talk(g, part(g, 'cases', 1), { by: C.by, 0: [C.w, act('maude', 'no')], keep: true });
        g.setMusic(null);
        yield talk(g, 'rug', { by: C.by, 0: act('me', 'point'), 1: C.tb, 2: act('me', 'doubletake'), 3: act('maude', 'shrug'), 4: [C.ta, act('me', 'point')], keep: true });
        g.mark('flattery');
        yield talk(g, 'flattery', { by: C.by, 0: [C.B({ push: 0.2, sec: 10 }), later(6, () => g.camera(C.w))], 1: C.ta, 2: [C.tb, act('maude', 'nod')], keep: true });
        yield talk(g, 'kahlua', { by: C.by, 0: [view(g, 'bar'), () => { me.walk('bar', { speed: 1.2 }); m.walk('tv2', { speed: 1.3 }); }],
          1: [() => { m.place('tv2'); m.hold('remote'); g.camera(one('maude', { a: 0.7, d: 2.0 })); m.act('point', 1.2); }, later(0.6, () => g.sfx('click', 0.7), true)], keep: true });
        yield fadeOut(g, 0.5);
      },
    },
    {
      id: 'tape', title: 'The tape', set: 'loft', look: 'dusk', amb: 'gallery', gfx, onscreen: ['uli', 'bunny', 'woman'], names: { woman: 'Helga', uli: 'Karl Hungus' },
      me: ['dude', 'tv'], cast: { maude: ['tv2', 'arms', { model: 'maude_robe', hold: 'remote' }],
        uli: ['tape1', 'idle', { model: 'uli_cable', fixed: true }], bunny: ['tape2', 'idle', { model: 'bunny_dress', fixed: true }], woman: ['tape3', 'idle', { model: 'helga', fixed: true, hidden: true }] },
      *run(g) {
        const me = g.me, m = g.a('maude'), uli = g.a('uli'), bun = g.a('bunny'), hel = g.a('woman');
        key(g, 0.15, '#ffe0c0'); me.v.paint = (g.flags.paint || 0) * 0.6;
        const [sx, sy, sz, sr] = g.x.screen, S = { x: sx, y: 0, z: sz, ry: sr };
        const scr = rel(g, S, [0, sy, 1.75], [0, sy, 0], 40, { dof: 0 });
        const wide = rel(g, S, [0.1, 1.9, 5.2], [0, 1.3, 1], 48);
        const D = one('me', { a: 0.35, d: 1.8 }), M = one('maude', { a: -0.4, d: 1.8 });
        const by = { dude: D, maude: M, uli: scr, bunny: scr, woman: scr };
        const card = t => () => { g.vars.tv = 'card'; g.vars.tvText = t; };
        const tc = (who, o = {}) => () => { const p = g.pos(who); g.vars.tvCam = { pos: [p.x + (o.x || 0), 1.55, p.z + (o.d || 1.7)], at: [p.x, 1.45, p.z], fov: o.fov || 34 }; };
        uli.b.ry = 0.6; bun.b.ry = -0.6; hel.b.ry = -0.4; g.vars.tvGain = 1.0;
        g.vars.tv = 'static'; g.sfx('tape', 0.7); bed(g, 'static', 0.25); g.camera(wide); fadeIn(g, 0.4);
        yield 0.8; bed(g, 'static', 0); g.setMusic('techno');
        g.mark('tape');
        card('JACKIE TREEHORN\npresents')(); g.camera(scr); yield 1.8;
        // the credits roll over Uli's face
        g.vars.tv = 'tape'; tc('uli', { d: 1.5 })(); g.vars.credit = 'ULI KUNKEL';
        yield 1.2;
        yield talk(g, 'tape', { 0: [D, act('me', 'point')], 1: [scr, card('KARL HUNGUS\nstarring as himself'), () => { g.vars.credit = ''; }, later(1.3, () => g.camera(D))], keep: true });
        card('LOGJAMMIN’\nLumberjack Aerobics')(); g.camera(scr); g.sfx('tada', 0.4, 0.8); yield 2.2;
        g.vars.tv = 'tape'; g.vars.tvCam = null; g.setMusic('exotica'); g.sfx('knock', 0.5);
        yield talk(g, 'cable', { by, 0: [scr, tc('bunny', { x: -0.5 }), act('bunny', 'wave')], 1: [tc('uli', { x: 0.5 }), act('uli', 'nod')], 2: [() => { g.vars.tvCam = null; }, act('uli', 'salute')], keep: true });
        yield talk(g, 'helga', { by,
          0: [() => { hel.show(); g.vars.tvCam = { pos: [16.1, 1.45, 1.6], at: [16.1, 1.25, -1.2], fov: 44 }; }, act('bunny', 'offerUp'), act('woman', 'wave')],
          1: act('maude', 'headshake'), 2: [tc('woman', { x: -0.6, d: 2 }), act('woman', 'point')],
          3: [wide, () => { g.vars.tvCam = null; for (const a of [uli, bun, hel]) a.pose('dance'); }, act('maude', 'facepalm')],
          4: [one('me', { a: 0.35, d: 1.4, fov: 30 }), act('me', 'shrug')],
          5: [M, () => { m.act('point', 1); g.vars.tv = null; g.setMusic(null); g.sfx('click', 0.8); }], keep: true });
        for (const a of [uli, bun, hel]) a.hide();
        m.hold(null);
        yield g.press('Turn away from the screen', { goal: 'That was a lot of television' });
        yield fadeOut(g, 0.5);
      },
    },
    {
      id: 'deal', title: 'Ten percent', set: 'loft', look: 'dusk', music: 'noir', amb: 'gallery', gfx,
      me: ['dude', 'tv'], cast: { maude: ['tv2', 'idle', { model: 'maude_robe' }] }, need: ['early_card'],
      *run(g) {
        const me = g.me, m = g.a('maude'); key(g, 0.15, '#ffe0c0'); me.v.paint = (g.flags.paint || 0) * 0.6;
        me.place([2.6, -3.2, 0]); m.place([2.4, -1.4, 0]); me.face(m, true); m.face(me, true);
        fadeIn(g, 0.5);
        let C = cover(g, 'me', 'maude', { d: 2.0 });
        yield talk(g, 'found', { by: C.by, 0: [cam([-1.5, 1.6, -2.5], g => [m.x, 1.4, m.z], 42, { k: 3 }), () => m.walk([[1.6, -0.2], [2.2, -1.6]], { speed: 0.8, face: me })],
          1: [() => { m.place(facing(g, [2.3, -1.5], me)); me.face(m, true); g.camera(C.B()); }], 2: [C.A(), act('me', 'point')], 3: [C.B({ d: 1.5, fov: 30 }), act('maude', 'nod')], keep: true });
        C = cover(g, 'me', 'maude', { d: 2.0 });
        yield talk(g, 'million', { by: C.by, 0: C.B({ push: 0.2, sec: 9 }), 1: act('me', 'point'), 2: [C.tb, act('maude', 'no')], keep: true });
        g.mark('chairs');
        m.walk([-3.8, -3.6], { speed: 1.3 }); g.camera(null);
        yield g.go([-3.6, -4.2], 'Follow Maude to the chairs', { r: 2 });
        yield cut(g, () => { m.sit('seat1', 'sit'); me.sit('seat2', 'sitSlouch'); g.camera('seats'); });
        C = cover(g, 'me', 'maude', { side: 1, swing: 0.2, d: 1.9, B: { a: -0.1 } });
        yield talk(g, 'offer', { by: C.by, 0: view(g, 'seats', 0.1, 8), 1: [C.B({ push: 0.15 }), pose('maude', 'sitForward')], keep: true });
        // keep a straight face about where the money went
        g.camera(C.A({ d: 1.5, fov: 30, push: 0.2, sec: 5 }));
        yield g.balance({ verb: 'Poker face', goal: 'Don’t let on that you lost it yourself', sec: 3.5, drift: 1.1, slip: 'Twitch', onMove: (g, p, ok) => { me.feel(ok ? 'sly' : 'guilty'); me.tilt[1] = p * 0.04; }, onMiss: () => me.act('cough', 0.7) });
        me.tilt[1] = 0; me.feel(null);
        yield talk(g, 'could', { by: C.by, 0: [C.ta, act('me', 'nod')], keep: true });
        yield talk(g, 'ten', { by: C.by, 0: act('maude', 'offerUp'), 1: [C.A({ d: 1.6, fov: 30, push: 0.3, sec: 2 }), pose('me', 'sitForward')], 2: C.tb, keep: true });
        g.mark('card');
        yield talk(g, 'card', { by: C.by, 0: act('me', 'point'), 1: [C.w, pose('maude', 'sit')], 2: [C.cb, () => { m.hold('early_card'); m.act('offerUp', 1.4); }],
          3: [C.ca, () => { m.hold(null); me.hold('early_card'); }, act('me', 'no')], 4: C.tb, 5: [C.ta, act('me', 'shrug')], keep: true });
        yield g.read('A doctor’s card', 'Dr. M. Goodman, family practice. Thorough examinations. Maude is paying.', { art: art.docCard });
        me.hold(null); g.sfx('paper', 0.4);
        yield fadeOut(g, 0.9);
      },
    },
  ],
};
