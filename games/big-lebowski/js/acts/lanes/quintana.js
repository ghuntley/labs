// 6. Nobody Messes with Jesus
import lines from './script/quintana.js';
import { PI, BALLS, at, bench, cam, shot, cover, talk, say, part, choose, act, pose, look, feel, sfx, after, wait,
  crowd, liven, fadeIn, fadeOut, dip, seat, rise, roam, staged, clamp, lerp, key, unrack } from './lib.js';
import { work, along, panel } from './games.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');
const D = 18.288, PINK = BALLS.quintana;

// Side by side on the back of the bench, Donny squeezed in behind and between.
const SEATS = { dude: bench(0.2, { to: [1.2, 6.5] }), walter: bench(-0.08, { to: [0.9, 6.5] }), donny: bench(-0.36, { to: [1.6, 7.6] }) };

export default {
  lines,
  scenes: [
    {
      id: 'entrance', title: 'The entrance', set: 'alley', look: 'night', music: 'swagger', amb: 'alley', gfx, tags: ['nochairs', 'noprojector'],
      me: ['dude_raglan', SEATS.dude, 'sitSlouch'],
      cast: {
        quintana: [[4.75, 2.3, -PI / 2], 'idle'], liam: ['rival2', 'sit'], walter: [SEATS.walter, 'sitArms'], donny: [SEATS.donny, 'sit'],
        ...crowd({ lanes: [-3, 6], seats: ['x6', 'x10', 'x11', 'x13'], seed: 1 }),
      },
      props: { pink: ['@ball', [4.25, 0.5, 3.3, 0], { data: { c: PINK } }], other: ['@ball', [4.25, 0.5, 3.52, 0], { data: { c: '#2c8c7c' } }] },
      *run(g) {
        const q = g.a('quintana'), liam = g.a('liam'), pink = g.p('pink');
        liven(g, { vol: 0.06, delay: 20 });
        for (const id of ['me', 'walter', 'donny']) g.a(id).look('quintana');
        g.grade.bars = 0.08; g.grade.sat = 1.15; g.vars.tint = [1.06, 0.97, 1.04];
        key(g, 0.25, '#ffd0e8');
        q.feel('smug'); q.rate = 0.6;

        if (!g.ff) {
          // the wrist, then the dryer
          q.pose('hands');
          g.camera(cam([4.3, 1.25, 1.75], [4.5, 1.15, 2.3], 30, { to: [4.35, 1.22, 1.85], sec: 3, dof: 0.8 }));
          fadeIn(g, 0.8); g.sfx('cloth', 0.5, 0.8);
          yield 1.0; say(g, 'intro'); yield 1.4;
          q.pose('dryer');
          g.camera(cam([3.75, 1.15, 1.75], [4.3, 0.82, 2.2], 34, { to: [3.85, 1.1, 1.85], sec: 3, dof: 0.8 }));
          g.loop('fan', 0.5, 1.4); yield 2.0; g.loop('fan', 0);

          // takes the ball and his place
          q.place([4.7, 3.3, -PI / 2], 'idle');
          pink.data.hold = 'quintana'; q.pose('bowlHold');
          g.camera(cam([7.6, 0.9, 2.2], [4.8, 1.05, 3.2], 38, { to: [7.3, 1.0, 2.6], sec: 3, w: 2.4, dof: 0.4 }));
          q.walk([5.0, 3.4], { speed: 0.6, face: PI }); yield 1.6;

          const R = staged(g, { lane: 3, who: 'quintana', ball: PINK, style: 'showboat', force: 'strike' });
          pink.hide(); R.ready(); q.rate = 0.55;
          const bx = R.out.launch.x - 0.28, d0 = R.run.stanceD;
          // the lick, in profile
          g.camera(R.cam((R, t) => ({ pos: [bx + 1.0 - t * 0.05, 1.5, d0 + 0.35], at: [bx, 1.45, d0 + 0.22], fov: 30, w: 0.6, dof: 0.8 })));
          q.act('lick', 2.6); yield 2.6;
          // eyes over the ball
          g.camera(R.cam((R, t) => ({ pos: [bx, 1.48, d0 + 1.5 - t * 0.15], at: [bx, 1.42, d0 + 0.2], fov: 28, w: 0.6, dof: 0.8 })));
          yield 1.8;
          // from behind
          g.camera(R.cam((R, t) => ({ pos: [bx + 0.1, 1.75, d0 - 1.1 + t * 0.1], at: [bx, 1.2, d0 + 6], fov: 36, dof: 0.5 })));
          yield R.approach(0.4, 0.55);
          // feet
          g.camera(R.cam(R => { const d = lerp(d0, -0.5, clamp(R.run.t / 1.5, 0, 1)); return { pos: [bx + 1.1, 0.18, d + 0.8], at: [bx, 0.3, d + 0.1], fov: 44, dof: 0.5, k: 10 }; }));
          yield R.approach(0.4, 1.5);
          // the ball bears down on the lens
          g.camera(R.cam((R, t, b) => ({ pos: [b.x * 0.6, 0.12, Math.min(D - 0.4, 4 + t * 3.2)], at: [b.x, 0.12, b.d], fov: 34, w: 0.9, dof: 0.6 })));
          yield R.roll(0.55, 0.9);
          g.camera(R.cam((R, t, b) => ({ pos: [b.x * 0.8, 0.13, b.d - 0.9], at: [b.x * 0.5, 0.15, D], fov: 36, w: 1.2, dof: 0.4 })));
          yield R.roll(u => (u > -0.25 ? 0.3 : 0.7), R.hit + 0.25);
          g.camera(R.cam((R, t) => ({ pos: [0.5, 0.2, D - 1.4 + t * 0.1], at: [0, 0.2, D + 0.4], fov: 44, w: 1.5, dof: 0.35 })));
          g.sfx('strike', 0.5, 0.7);
          yield R.roll(0.3, R.hit + 0.8);
          R.done();
        }
        pink.hide(); q.rate = 1; q.once = null;
        q.place([5.0, 0.9, 0], 'idle');

        // the victory dance is the player's to perform
        g.mark('dance');
        g.grade.bars = 0;
        q.pose('strut');
        const moves = ['spin', 'fist', 'cheerOnce', 'point', 'spin', 'salute'];
        const cams = [
          cam([5.0, 1.1, 4.6], [5.0, 1.05, 0.9], 42, { w: 2.2, dof: 0.4 }),
          cam([6.6, 0.5, 3.4], [5.0, 1.2, 0.9], 44, { w: 2.2, dof: 0.4 }),
          cam([3.6, 1.6, 3.2], [5.0, 1.3, 0.9], 40, { w: 1.8, dof: 0.5 }),
          cam([5.3, 2.6, 4.2], [5.0, 1.0, 0.9], 44, { w: 2.2, dof: 0.3 }),
        ];
        g.camera(cams[0]);
        const beats = [0, 2, 4, 5, 6, 8, 10, 11, 12, 14, 16, 18].map((b, i) => [b, [0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1][i]]);
        yield g.rhythm({
          goal: 'Work the crowd as Jesus', verb: 'Strut', lanes: 2, beats, bpm: 104,
          onNote: (g, i, qd, lane) => {
            if (i % 3 === 0) g.camera(cams[(i / 3) % cams.length]);
            if (!qd) { q.act('stumble', 0.6); return; }
            q.act(moves[i % moves.length], 1.0); g.sfx('whoosh', 0.3, 1 + lane * 0.2);
            if (qd === 2) { g.burst('glint', g.up(q, lane ? 0.7 : -0.7, 1.3, -0.3), { n: 4 }); if (i % 4 === 0) g.sfx('ooh', 0.3); }
          },
        });
        g.grade.bars = 0.08;
        // reactions
        q.pose('strut'); q.rate = 0.6;
        g.camera(shot('quintana', { eye: [5.6, 1.6, 2.6], size: 0.8, push: 0.1, sec: 2 })); yield 1.6;
        g.camera(shot('me', { eye: [2.4, 1.3, 6.6], size: 0.6, push: 0.1, sec: 2 })); g.me.feel('awe'); yield 1.6;
        g.camera(shot('donny', { eye: [1.3, 1.3, 7.2], size: 0.6, push: 0.1, sec: 2 })); g.a('donny').feel('awe'); yield 1.5;
        // one finger to the sky
        q.pose('oneUp');
        g.camera(cam(g.up(q, 0.5, 1.2, 2.8), g.up(q, -0.15, 1.65, 0.1), 36, { push: 0.1, sec: 2, dof: 0.4, w: 1.2 })); g.sfx('chime', 0.5);
        yield 1.8;
        q.rate = 1; q.pose('idle');
        yield fadeOut(g, 0.6);
      },
    },
    {
      id: 'beeper', title: 'Twenty grand', set: 'alley', look: 'night', music: 'lounge', amb: 'alley', gfx, tags: ['nochairs', 'noprojector'],
      me: ['dude_raglan', SEATS.dude, 'sitSlouch'],
      cast: {
        walter: [SEATS.walter, 'sitArms'], donny: [SEATS.donny, 'sitForward'],
        quintana: [bench(-0.15, { cx: 4.25, to: [2.5, 6.5] }), 'sitPolish'], liam: [bench(0.2, { cx: 4.25, to: [3.5, 6.5] }), 'sitPolish'],
        ...crowd({ lanes: [-3, 5], seats: ['x6', 'x10', 'x11', 'x13'], seed: 1 }),
      },
      models: ['quintana_jacket'], need: ['beeper', 'bag', 'drink'],
      props: {
        qb: ['@ball', [3.7, 0.9, 7.0, 0], { data: { c: PINK, hold: 'quintana' } }], lb: ['@ball', [4.8, 0.9, 7.0, 0], { data: { c: BALLS.liam, hold: 'liam' } }],
        mine: ['@ball', [1.4, 0.7, 8.3, 0], { hidden: true, data: { c: BALLS.dude, hold: 'me' } }],
        spare: ['@ball', [4.25, 0.5, 3.52, 0], { data: { c: PINK } }], lost: ['@ball', [-2.55, 0.5, 3.52, 0], { data: { c: BALLS.dude } }],
        easel: ['@easel', [-1.2, 5.9, 1.2], { data: { art: 'bracket' }, solid: [0.4, 0.2, 1.5] }],
      },
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny'), q = g.a('quintana'), liam = g.a('liam');
        liven(g);
        const C = cover({
          wide: shot(['me', 'walter', 'donny'], { eye: [1.2, 1.3, 6.2], size: 1.35, drop: 0.28 }),
          dude: shot('me', { eye: [0.75, 1.22, 7.1], size: 0.9, side: 0.05 }), 'dude!': shot('me', { eye: [0.85, 1.2, 7.2], size: 0.6 }),
          walter: shot('walter', { eye: [1.25, 1.28, 7.1], size: 0.9, side: -0.05 }), 'walter!': shot('walter', { eye: [1.15, 1.26, 7.2], size: 0.6 }),
          donny: shot('donny', { eye: [1.1, 1.25, 7.5], size: 0.85 }), 'donny!': shot('donny', { eye: [1.0, 1.25, 7.6], size: 0.6 }),
        }, { every: 2 });
        const two = shot(['me', 'walter'], { eye: [1.05, 1.28, 6.6], size: 1.1 });
        for (const a of [me, wal, don]) a.look('quintana');
        g.camera(shot(['me', 'walter', 'donny'], { eye: [1.6, 1.6, 4.6], to: [1.2, 1.3, 6.2], sec: 1.6, size: 1.35, drop: 0.28 }));
        fadeIn(g, 0.5); g.sfx('whoosh', 0.5); yield 1.4;

        g.mark('creep');
        yield talk(g, 'creep', {
          cover: C,
          0: [two, act('me', 'headshake')],
          1: [C.walter, look(['me', 'walter', 'donny'], null)],
          2: [C.walter, after(-0.45, shot('quintana', { eye: [2.6, 1.5, 6.0], size: 1.2, drop: 0.3, push: 0.15, sec: 4 }))],
          3: [C.donny, look('donny', 'walter')],
          4: [C.walter, look('walter', 'none')],
          5: [C.donny, act('donny', 'shrug')],
          6: [two, look('walter', null), look('donny', null)],
        });

        // stretch the legs
        g.mark('stretch');
        rise(me, [1.5, 7.6, PI]); g.camera(null);
        yield roam(g, [
          { at: [-2.55, 4.3], label: 'Fetch your ball', r: 1.3, do: () => { g.p('lost').hide(); } },
          { at: [4.25, 4.3], label: 'Inspect the pink ball', opt: true, r: 1.4, line: 'find1', pre: () => { me.place([4.25, 4.3, PI]); g.camera(cam([4.75, 0.8, 3.0], [4.25, 0.52, 3.5], 34, { dof: 0.7, push: 0.15 })); }, plan: { 0: after(-0.5, shot('me', { eye: [5.2, 1.6, 3.2], size: 0.9 })) } },
          { at: [-0.3, 5.4], label: 'Read the tournament bracket', opt: true, r: 1.2, line: 'find2', pre: function* () { me.place(at(-0.2, 5.2, -1.2, 5.9)); yield g.read('Tournament bracket', 'Semifinals. Your team against Quintana and O’Brien.', { art: art.bracket }); g.camera(shot('me', { eye: [-0.6, 1.6, 6.3], size: 0.9 })); } },
          { at: '$liam', label: 'Nod at Liam', opt: true, r: 2.4, do: function* () { liam.look('me'); g.camera(shot('liam', { eye: [4.2, 1.4, 5.6], size: 0.9 })); liam.feel('contempt'); yield 1.4; liam.look(null).feel(null); g.camera(null); } },
        ], { goal: 'Find your ball. It wandered off to the next return' });
        yield dip(g, () => { seat(me, SEATS.dude, 'sitPolish'); g.p('mine').show(); g.camera(shot('me', { eye: [0.6, 1.3, 7.2], size: 1.2, drop: 0.35 })); });
        me.v.ph = 0;
        yield work(g, { kind: 'polish', n: 12, verb: 'Polish', goal: 'Put a shine on your ball', label: 'Shine', done: 'Gleaming',
          onStroke: g => { me.v.ph += 1.6; }, onFill: (g, v) => { g.p('mine').data.turn = v * 6; } });
        g.burst('glint', g.up(me, 0, 0.8, 0.4), { n: 5 }); g.sfx('sparkle', 0.5);
        me.pose('sitBall');

        g.mark('money');
        yield talk(g, 'money', {
          cover: C,
          shift: () => { wal.pose('sit').look('me'); },
          0: two,
          1: [C.dude, act('me', 'shrug')],
          2: [C['walter!'], pose('walter', 'sitForward')],
          beeper: () => { g.p('mine').hide(); me.pose('sit').hold('beeper').overlay('inspect'); g.sfx('beeper', 0.5); },
          3: [C.dude, () => { g.hud.panel = panel('beeper', 'Issued equipment', art.beeper); }, after(-0.5, () => { g.hud.panel = null; }, true)],
          4: [C['walter!'], act('walter', 'point')],
          5: [C.dude, () => me.hold(null).overlay(null), act('me', 'shrug')],
          6: [C.wide, look('donny', 'me')],
          7: [C.walter, pose('walter', 'sitArms'), look('walter', 'none')],
          8: [shot(['me', 'donny'], { eye: [1.3, 1.3, 7.0], size: 1.0 }), look('donny', 'me')],
          end: [look('walter', null), look('donny', null)],
        });
        me.hold(null).overlay(null); g.hud.panel = null;

        yield talk(g, 'theory', { 0: [C.dude, pose('me', 'sitSlouch')], 1: [C.donny, look('donny', 'me')] });
        g.camera(C.dude);
        yield choose(g, [['explain', 2, { 0: [C.dude, pose('me', 'sitForward')], 1: [C['walter!'], pose('walter', 'sitForward')] }, 'Follow the money'],
          ['vague', 0, { 0: [C.dude, act('me', 'shrug')], 1: [C.walter, pose('walter', 'sitForward'), act('walter', 'point')] }, 'Mostly vibes']], { who: 'donny', prompt: 'How do you figure?' });
        don.look(null);

        g.mark('lenin');
        yield talk(g, 'lenin', {
          cover: C,
          0: [C.dude, act('me', 'point')],
          1: [C.donny, act('donny', 'nod')],
          2: [C.dude, act('me', 'shrug')],
          3: [C['donny!'], act('donny', 'point')],
          4: [C['walter!'], pose('walter', 'sitAngry'), look('walter', 'donny'), after(-0.5, C.wide)],
          5: [C.donny, look('donny', 'me')],
          end: [look('walter', null), look('donny', null), pose('walter', 'sit')],
        });

        g.mark('nam');
        g.camera(two);
        yield along(g, { say: part(g, 'nam', 0, 2), goal: 'Humour Walter', verb: 'Nod', label: 'Nod along', every: 1.8, plan: { 0: [C.walter, pose('walter', 'sitForward')], 1: two },
          onBeat: (g, i, qd) => { if (qd) me.act('nod', 0.9); } });
        yield talk(g, part(g, 'nam', 2), {
          cover: C,
          nam: () => wal.pose('sitAngry'),
          0: C.walter,
          1: [C['dude!'], act('me', 'shrug')],
          2: [C.walter, pose('walter', 'sit')],
          3: [C['dude!'], act('me', 'point')],
          4: [C.walter, act('walter', 'point')],
          5: [two, act('me', 'point')],
        });
        // Walter goes to roll; the player takes one too
        rise(wal, [0.4, 7.8, PI]);
        const warm = g.spawn(g.bowl({ who: 'walter', lane: 1, cpu: 0.8, bg: true, rolls: 1, style: 'power', vol: 0.4 }));
        rise(me, [1.5, 7.6, PI]);
        yield g.bowl({ lane: 0, frames: 1, goal: 'Warm up for the semifinal', back: false, replay: false });

        // the warning
        g.mark('warn');
        const QS = at(0.95, 6.0, 1.0, 8.6), LS = at(1.9, 5.6, 1.0, 8.6);
        yield dip(g, () => {
          warm.stop(); unrack(g, 1); wal.once = null;
          seat(me, SEATS.dude, 'sitSlouch'); seat(wal, SEATS.walter, 'sit');
          g.drop('qb'); g.drop('lb');
          q.wear('quintana_jacket').hold('bag'); rise(q, [3.2, 5.2, -1.5]); rise(liam, [4.0, 5.0, -1.5]);
          g.camera(two);
        });
        const Q = shot('quintana', { eye: [1.0, 1.05, 7.9], size: 1.2, drop: 0.25 }), Qc = shot('quintana', { eye: [1.0, 1.15, 7.6], size: 0.7 });
        const down = shot(['me', 'walter'], { eye: [1.0, 1.75, 6.5], size: 1.15 });
        yield talk(g, 'warn', {
          warn: wait(function* () {
            g.setMusic(null);
            g.camera(cam([1.0, 1.1, 8.0], [1.6, 1.3, 5.6], 44, { w: 2.6 }));
            liam.walk(LS, { speed: 1.3 }); yield q.walk(QS, { speed: 1.3 });
            q.face(QS[2], true); liam.face(LS[2], true); q.fixed = liam.fixed = true;
            for (const a of [me, wal, don]) a.look('quintana');
          }),
          0: [Q, sfx('sting', 0.4)],
          1: [cam([1.3, 1.0, 7.9], [1.4, 1.35, 5.8], 44, { w: 2.4, push: 0.1, tall: Q }), act('quintana', 'point')],
        });
        g.camera(down);
        yield choose(g, [['opinion', 2, { 0: [C['dude!'], act('me', 'shrug')] }, 'Unbothered'], ['comeback', 0, { 0: [C.dude, act('me', 'point')], 1: Qc }, 'Weak sauce']], { who: 'quintana', prompt: 'Your move, Dude' });
        yield talk(g, 'threat', {
          walter: () => { q.look('walter'); },
          0: [shot('quintana', { eye: [0.7, 1.15, 7.7], size: 0.8, push: 0.2, sec: 6 }), act('quintana', 'point'), after(-0.7, shot('walter', { eye: [0.9, 1.6, 7.0], size: 0.6 }))],
          1: [down, feel('me', 'dazed'), feel('walter', 'surprise')],
          2: [Qc, look('quintana', null), pose('quintana', 'spread'), () => g.setMusic('swagger'), after(-0.6, Q)],
          leave: () => { q.pose('idle'); q.fixed = liam.fixed = false; q.walk([[-2.5, 5.4], [-2.5, 11]], { speed: 1.3 }); liam.walk([[-2.2, 5.2], [-2.3, 11]], { speed: 1.3 }); },
        });
        g.camera(cam([1.0, 1.3, 8.0], [-1.5, 1.2, 5.6], 46)); yield 2.2;
        for (const a of [me, wal, don]) a.look(null).feel(null);
        g.setMusic(null);
        yield talk(g, 'mutter', { 0: [two, look('walter', 'none')] });
        yield 0.8; yield fadeOut(g, 1);
      },
    },
  ],
};
