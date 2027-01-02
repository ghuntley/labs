// 2. Tied the Room Together
import lines from './script/tied.js';
import { crowd, PI, at, bench, cam, shot, track, cover, talk, say, heard, choose, act, pose, look, sfx, sip, after, liven, fadeIn, fadeOut, dip, seat, rise, roam, staged, watch, unrack, forever, onBone } from './lib.js';
import { endure } from './games.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');
const D = 18.288;

// An insert in the opening montage. Skipped when resuming.
function* insert(g, o, body) {
  if (g.ff) return;
  // one bowler at a time in these frames
  g.me.hide(); for (const id of ['m1', 'm2', 'm3']) if (id !== o.who) g.a(id).hide(); else g.a(id).show();
  const R = staged(g, o); yield body(R); R.done();
}
const credit = (g, kicker, title) => g.banner(title, '', kicker);

// Seats for the conversation: the Dude on the left of frame, Walter between, Donny on the right.
const SEATS = { dude: bench(0.33, { to: [0.6, 7.6] }), walter: bench(0.02, { to: [1.3, 7.2] }), donny: bench(-0.3, { to: [1.5, 7.8] }) };

export default {
  lines,
  spare: ['meh', 'good'],
  scenes: [
    {
      id: 'credits', title: 'Opening credits', set: 'alley', look: 'night', music: 'theme', amb: 'alley', gfx, quiet: true,
      me: ['dude_jacket', 'lane0', 'idle', { hidden: true }],
      cast: {
        m1: ['lane2', 'idle', { model: 'bowler', extra: true }], m2: ['lane4', 'idle', { model: 'bowler2', extra: true }], m3: ['lane3', 'idle', { model: 'bowler3', extra: true }],

        ...crowd({ lanes: [-4, 5], seats: ['x6', 'x7', 'x11', 'x13', 'x2'], seed: 4 }),
      },
      props: { rb: ['@ball', [0.85, 0.5, 3.3, 0], { data: { c: '#2f6a3a' } }], rb2: ['@ball', [0.85, 0.5, 3.52, 0], { data: { c: '#8e2c48', turn: 2 } }], rb3: ['@ball', [4.25, 0.5, 3.52, 0], { data: { c: '#c77d1a', turn: 1 } }] },
      *run(g) {
        const me = g.me; liven(g, { vol: 0.1, delay: 6 });
        g.grade.bars = 0.08;
        // ten pins against the house lights, then the hit
        yield insert(g, { lane: 1, ball: '#2f6a3a' }, function* (R) {
          R.seek(R.hit - 1.3);
          g.camera(R.cam((R, t) => ({ pos: [0, 0.3, D + 1.7 - t * 0.08], at: [0, 0.22, D - 2], fov: 46, w: 1.4, dof: 0.2 })));
          yield R.roll(0.8, R.hit - 0.3);
          g.camera(R.cam((R, t) => ({ pos: [0.3 - t * 0.05, 0.24, D - 1.9], at: [0, 0.2, D + 0.35], fov: 34, w: 1.4, dof: 0.3 })));
          yield R.roll(u => (u > -0.1 ? 0.35 : 0.8), R.hit + 0.7);
        });
        credit(g, 'A game after the film', 'The Big Lebowski');
        const narr = say(g, 'open');
        // a bowler sizes up the lane
        yield insert(g, { lane: 2, who: 'm1', ball: '#1f6f8b' }, function* (R) {
          R.ready();
          g.camera(onBone('m1', 'head', [-0.55, -0.12, 1.6], 0.8, { off: [0, -0.2, 0.1], to: [-0.4, -0.12, 1.4], sec: 3, k: 3 }));
          yield 1.8; yield R.approach(0.8, 0.4);
          g.camera(R.cam(R => ({ pos: [R.out.launch.x - 1.5, 0.22, R.body + 1.2], at: [R.out.launch.x - 0.28, 0.3, R.body + 0.1], fov: 44, w: 1.2, dof: 0.5, k: 10 })));
          yield R.approach(0.8);
          g.camera(R.cam((R, t, b) => ({ pos: [b.x + 0.2, 0.14, b.d + 1.3], at: [b.x, 0.13, b.d], fov: 40, w: 0.8, dof: 0.6 })));
          yield R.roll(0.6, 1.5);
        });
        g.a('m1').place('lane2', 'idle');

        // first lesson
        g.mark('roll');
        g.grade.bars = 0; me.show(); g.p('rb').hide(); g.p('rb2').hide();
        g.spawn((function* () { yield g.till(() => narr.done, 8); g.say('tip1'); })());
        const r1 = yield g.bowl({ lane: 0, rolls: 1, teach: 'easy', coach: true, least: 7, goal: 'Roll your first ball', back: false, replay: false });
        g.quiet();

        g.grade.bars = 0.08; credit(g, 'Chapter 2', 'Tied the Room Together');
        yield insert(g, { lane: -1, who: 'm2', ball: '#c77d1a' }, function* (R) {
          R.ready();
          g.camera(R.cam(R => ({ pos: [3.4, 0.6, R.body + 1.4], at: [R.out.launch.x - 0.28, 0.9, R.body + 0.2], fov: 40, w: 2.4, dof: 0.5, k: 8 })));
          yield R.approach(0.75);
          g.camera(R.cam((R, t, b) => ({ pos: [b.x - 1.4, 0.18, b.d + 0.9], at: [b.x, 0.12, b.d + 0.2], fov: 36, dof: 0.6 })));
          yield R.roll(0.6, 1.3);
        });
        g.a('m2').place('lane4', 'idle');

        g.mark('power');
        g.grade.bars = 0; me.show();
        g.say('tip2');
        const r2 = yield g.bowl({ lane: 0, rolls: 1, teach: 'hook', hook: 0.8, coach: true, least: 6, goal: 'Put some hook on it', back: false, shots: { roll: 'track' }, replay: false });
        g.quiet();
        g.say(r1.strikes + r2.strikes ? 'good' : 'meh');

        g.grade.bars = 0.08; credit(g, 'Tonight at', 'Starlite Lanes');
        // the ball comes home
        if (!g.ff) {
          const b = g.p('rb'); b.show(); b.z = 2.3; g.p('rb2').show();
          me.hide(); g.camera(cam([1.55, 0.72, 3.75], [0.85, 0.52, 3.0], 34, { to: [1.45, 0.68, 3.65], sec: 2.5, dof: 0.7, w: 0.8 }));
          g.sfx('ballreturn', 0.8);
          yield g.over(1.8, u => { b.z = 2.3 + u; b.data.spin = b.z / 0.109; }, 'out3');
          g.sfx('knock', 0.5, 1.3); yield 0.5;
          b.hide(); g.p('rb2').hide();
        }
        yield insert(g, { lane: 3, who: 'm3', ball: '#5b3a8c', style: 'power' }, function* (R) {
          R.ready();
          g.camera(R.cam((R, t) => ({ pos: [0.6, 0.5, 2.6 - t * 0.3], at: [R.out.launch.x - 0.28, 1.0, R.body], fov: 38, w: 2.2, dof: 0.4, k: 6 })));
          yield R.approach(0.9);
          R.seek(R.hit - 0.5);
          g.camera(R.cam((R, t) => ({ pos: [-0.5, 0.2, D - 1.6], at: [0, 0.2, D + 0.4], fov: 40, w: 1.5, dof: 0.35 })));
          yield R.roll(0.4, R.hit + 0.6);
        });
        g.a('m3').place('lane3', 'idle');

        g.mark('frame');
        me.show(); g.grade.bars = 0; g.quiet();
        yield g.bowl({ lane: 0, frames: 2, coach: true, target: 14, goal: 'Two frames, all yours', back: false, name: 'Dude' });
        // pull away over the house
        g.grade.bars = 0.08;
        for (const id of ['m1', 'm2', 'm3']) g.a(id).show();
        g.camera(cam([0.5, 1.2, 6.5], [0, 0.6, -10], 50, { to: [5, 3.0, 11], at2: [-2, 0.6, -8], sec: 4, dof: 0 }));
        yield 3; yield fadeOut(g, 1);
      },
    },
    {
      id: 'rug', title: 'Who owes for the rug', set: 'alley', look: 'night', music: 'lounge', amb: 'alley', gfx, tags: ['nochairs', 'noprojector'],
      me: ['dude_jacket', [-3.2, 12.3, -2.6], 'idle', { hold: 'drink' }],
      cast: {
        walter: [SEATS.walter, 'sit', { hold: 'beer', mood: 'solemn' }], donny: ['lane1', 'idle'], gary: ['tender', 'polish'],
        ...crowd({ lanes: [-3, 4], seats: ['x6', 'x10', 'rival2', 'x12', 'bar5'], stand: [[[-9.0, 11.6, -2.2], 'talk'], [[-10.2, 11.5, 2.3], 'listen']] }),
      },
      props: { bag: ['bag', [2.05, 0.45, 7.2, -1.6]], easel: ['@easel', [-0.6, 11.2, -1.2], { data: { art: 'standings' }, solid: [0.4, 0.2, 1.5] }] },
      need: ['drink', 'beer'],
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny'), gary = g.a('gary');
        liven(g);
        const warm = forever(g, function* () { yield 1; yield g.bowl({ who: 'donny', lane: 1, cpu: 0.9, bg: true, rolls: 1, vol: 0.2 }); yield 5; });
        g.camera(cam([-1.2, 1.7, 10.6], [-4.6, 1.3, 13.5], 48, { push: 0.1, sec: 4 }));
        fadeIn(g); yield 1.6; g.camera(null);
        g.mark('arrive');
        yield roam(g, [
          { at: [-1.6, 6.2], label: 'Join Walter', r: 1.8 },
          { at: [-5.6, 12.5], label: 'Ask Gary about your tab', opt: true, r: 1.3, line: 'find3',
            pre: () => { me.place([-5.0, 12.7, 0]); gary.face(me); g.camera(shot('gary', { eye: [-4.3, 1.65, 12.0], size: 1.0 })); },
            do: function* () { yield g.read('Your tab', 'Gary keeps a careful record.', { art: art.tab, kind: 'hand' }); } },
          { at: [-1.6, 11.6], label: 'Check the league standings', opt: true, r: 1.3, line: 'find1',
            pre: function* () { me.place(at(-1.7, 11.6, -0.6, 11.2)); yield g.read('League standings', 'Team Sobchak holds firm at the bottom.', { art: art.standings }); g.camera(shot('me', { eye: [-0.9, 1.6, 10.6], size: 1.0 })); } },
          { at: [-3.7, 10.4], label: 'Heft a house ball', opt: true, r: 1.2, do: function* () { me.face([-3.7, 9.7]); me.act('offerUp', 1.2); g.sfx('knock', 0.6, 0.7); g.toast('Sixteen pounds of somebody else’s luck'); yield 1.2; } },
        ], { goal: 'Take your drink down to lane 20' });

        // Donny's strike
        yield dip(g, () => { warm.stop(); unrack(g, 1); don.once = null; seat(me, SEATS.dude, 'sitSlouch'); don.place('lane1', 'idle'); g.camera(null); });
        yield watch(g, 'donny', { lane: 1, force: 'strike', quick: true, shots: { deck: 'pit' }, hold: 0.5 });
        don.face(0.2); don.act('cheerOnce', 1.2);
        g.camera(track('donny', [0.3, 1.5, 2.6], [0, 1.45, 0], 38, { yaw: 0.1, k: 3 }));
        say(g, 'donny');
        yield 1.2; don.walk([[1.6, 4.6], [1.75, 5.6]], { speed: 1.5 });
        yield heard(g, 4);

        // coverage
        const C = cover({
          wide: shot(['me', 'walter', 'donny'], { eye: [0.8, 1.3, 6.1], size: 1.3, drop: 0.2, w: 2.5, dof: 0.35 }),
          dude: shot('me', { eye: [0.35, 1.22, 7.5], size: 0.95, side: 0.06 }), 'dude!': shot('me', { eye: [0.45, 1.2, 7.6], size: 0.62 }),
          walter: shot('walter', { eye: [1.45, 1.28, 7.1], size: 0.95, side: -0.05 }), 'walter!': shot('walter', { eye: [1.4, 1.24, 7.2], size: 0.62 }),
          donny: shot('donny', { eye: [1.35, 1.26, 7.4], size: 0.95, side: -0.06 }), 'donny!': shot('donny', { eye: [1.3, 1.24, 7.5], size: 0.65 }),
        });
        const pair = shot(['me', 'walter'], { eye: [0.1, 1.28, 6.9], size: 1.15 }), pair2 = shot(['walter', 'donny'], { eye: [1.7, 1.28, 6.8], size: 1.15 });
        g.mark('rug');
        don.place([1.75, 5.6, 0]);
        yield talk(g, 'rug', {
          cover: C,
          settle: () => { don.walk([[1.7, 7.4], [0.9, 8.0], SEATS.donny], { speed: 1.1, then: 'sitForward' }); },
          0: [shot(['me', 'walter'], { eye: [0.6, 1.5, 5.2], to: [0.7, 1.3, 6.3], sec: 6, size: 1.4 }), look('walter', 'me')],
          1: [C.dude, look('me', [1.5, 1.3, 3, 0]), () => g.toast('Land your line as the ring closes'), after(-0.6, sip('me'))],
          donny: () => { if (don.walker) don.arrive(); seat(don, SEATS.donny, 'sitForward'); me.look(null); },
          2: [C.wide, look('donny', 'me')],
          3: [C.wide, look('me', [1.5, 0.6, 6, 0])],
          turn: () => { wal.look('donny'); me.look(null); },
          4: [pair2, act('walter', 'point')],
          5: act('donny', 'shrug'),
          6: [C.walter, () => g.toast('Cut in when the moment comes'), after(2, act('me', 'facepalm'))],
          7: [C.dude, look('walter', 'me'), act('me', 'offerUp')],
          8: [pair, act('walter', 'fist'), look('donny', 'walter')],
          9: [C.wide, act('donny', 'nod')],
        });
        don.look(null);
        g.mark('fault');
        yield talk(g, 'fault', {
          cover: C,
          0: [C.dude, act('me', 'shrug')],
          jab: () => { wal.pose('sitAngry'); },
          1: [C.walter, after(-0.6, C['walter!'])],
          2: [pair, pose('walter', 'sit'), act('walter', 'point')],
          3: C['dude!'],
          4: [C.wide, look('donny', 'walter')],
          5: [pair2, look('walter', 'donny'), act('walter', 'point'), after(0.3, act('donny', 'flinch'))],
          end: [look('walter', null), look('donny', null)],
        });
        yield talk(g, 'blame', { 0: [C.dude, act('me', 'shrug')], 1: [shot('walter', { eye: [1.4, 1.15, 7.1], size: 0.7, push: 0.25, sec: 4 }), pose('walter', 'sitForward'), sfx('reveal', 0.5)] });
        g.camera(C.dude);
        yield choose(g, [['intrigued', 2, { 0: [C.dude, act('me', 'nod')] }, 'Now we’re talking'], ['doubt', 0, { 0: [C.dude, act('me', 'headshake')], 1: [C['walter!'], pose('walter', 'sitAngry')] }, 'Very un-Dude']], { who: 'walter', prompt: 'The other Lebowski?' });

        g.mark('rant');
        g.camera(shot(['me', 'walter'], { eye: [0.2, 1.28, 6.8], size: 1.25, push: 0.15, sec: 12 }));
        yield endure(g, {
          say: 'rant', goal: 'Ride out Walter’s sermon', label: 'Mellow', verb: 'Sip', how: 'sip and stay mellow', good: 'Perfectly mellow', ok: 'Slightly stirred',
          plan: { rant: pose('walter', 'sitAngry'), jab3: [C['walter!'], act('walter', 'point')], 2: [C.dude, act('me', 'nod')] },
          onJab: (g, i) => { wal.act(i % 2 ? 'fist' : 'point', 1); },
          onLevel: (g, v, on) => { if (on && !me.once && g.rand() < 0.02) sip('me')(g); },
        });
        wal.pose('sitForward');
        yield talk(g, 'again', {
          cover: C,
          0: [shot('walter', { eye: [1.45, 1.15, 7.3], size: 0.7, push: 0.15 }), look('walter', 'me')],
          1: [C['dude!'], pose('me', 'sitForward'), act('me', 'fist')],
          2: [C.wide, look('donny', 'walter')],
          3: [C.walter, act('walter', 'facepalm'), look('donny', null)],
        });

        g.mark('turn');
        g.camera(C.wide);
        yield talk(g, 'turn', { 0: [C.donny, act('donny', 'point'), look('donny', 'me')] });
        don.look(null); wal.look(null);
        me.hold(null); rise(me, [1.5, 7.6, PI]);
        g.prop('glass', 'drink', [1.3, 0.762, 6.85, 0]);
        yield g.bowl({ lane: 0, frames: 1, goal: 'Your turn, Dude', back: false, quick: false, replay: false });
        yield dip(g, () => { g.drop('glass'); seat(me, SEATS.dude, 'sitForward').hold('drink'); wal.pose('sit'); g.camera(C.wide); });

        yield talk(g, 'decide', {
          cover: C,
          rise: () => { me.pose('sitForward'); },
          0: [C.dude, act('me', 'point')],
          1: [C.donny, act('donny', 'gasp')],
          2: [() => { rise(me, at(1.6, 7.8, 0.6, 8.4)); }, shot('me', { eye: [0.3, 1.25, 7.6], size: 1.1 }), act('me', 'fist'), look(['walter', 'donny'], 'me')],
          3: [C.walter, act('walter', 'point')],
          4: [shot('me', { eye: [0.4, 1.3, 7.7], size: 0.8 }), act('me', 'toast')],
          5: [shot(['walter', 'donny'], { eye: [1.5, 1.55, 7.3], size: 1.2 }), pose('walter', 'sitLaugh'), act('donny', 'clap')],
        });
        g.setMusic('theme');
        yield 1; yield fadeOut(g, 1.2);
      },
    },
  ],
};
