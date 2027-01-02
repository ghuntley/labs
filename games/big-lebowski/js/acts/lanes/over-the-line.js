// 4. Over the Line
import lines from './script/over-the-line.js';
import { crowd, PI, at, bench, cam, shot, track, cover, talk, say, part, heard, act, pose, look, feel, sfx, after, wait, liven, gasp, fadeIn, fadeOut, dip, seat, rise, roam, watch, forever, bed, unrack, onTable, decide, key, every } from './lib.js';
import { endure, work, tug, stroll } from './games.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');

// Around the scoring table: the Dude on the left of frame, Walter on the right.
const DUDE = 'seat2', WALT = 'score', DON = bench(0.62, { to: [0.8, 7.0] });
const SMOKE = at(2.35, 5.75, 0.8, 7.2), WSTAND = at(0.05, 6.15, 1.75, 5.75), SSTAND = at(1.75, 6.2, 0.05, 5.8);

function* yap(g, dog, n = 2) { dog.act('bark', 0.5 * n); for (let i = 0; i < n; i++) { g.sfx('bark', 0.45, 1.5 + i * 0.1); yield 0.35; } }

export default {
  lines,
  scenes: [
    {
      id: 'foul', title: 'League rules', set: 'alley', look: 'night', music: 'lounge', amb: 'alley', gfx, tags: ['noprojector'],
      me: ['dude', DUDE, 'sitTable'],
      cast: {
        walter: [[-2.4, 5.6, 1.4], 'idle', { hold: 'carrier', hidden: true }], donny: ['lane0', 'idle'],
        smokey: [bench(0.1, { to: [0.8, 6.5] }), 'sit'], mate: ['rivalscore', 'sit', { model: 'bowler3', extra: true }],
        dog: [[0.2, 6.0, 0], 'idle', { hidden: true }], clerk: ['counter', 'idle', { model: 'attendant', extra: true }],
        ...crowd({ lanes: [-3, 4], seats: ['x7', 'x10', 'x11', 'x13'], seed: 3 }),
      },
      props: { crate: ['carrier', [-0.3, 0.45, 7.6, 2.0], { hidden: true }], glass: ['drink', onTable(0.42, 0.2)] },
      need: ['pistol', 'pencil', 'handset'],
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny'), smk = g.a('smokey'), dog = g.a('dog');
        liven(g);
        yield watch(g, 'donny', { lane: 0, force: 'strike', quick: true, hold: 0.4 });
        don.face(0.3); don.act('fist', 1);
        g.camera(track('donny', [0.4, 1.5, 2.8], [0, 1.4, 0], 40, { yaw: 0.15, k: 3 }));
        say(g, 'donny'); yield 1.3;
        don.walk([[0.1, 4.8], [1.8, 5.8]], { speed: 1.6 });
        yield heard(g, 4);

        const C = cover({
          wide: shot(['me', 'walter'], { eye: [0.9, 1.35, 4.9], size: 1.35, drop: 0.3 }),
          dude: shot('me', { eye: [0.55, 1.28, 5.9], size: 0.95, side: 0.06 }), 'dude!': shot('me', { eye: [0.7, 1.25, 6.1], size: 0.62 }),
          walter: shot('walter', { eye: [1.15, 1.3, 5.9], size: 0.95, side: -0.06 }), 'walter!': shot('walter', { eye: [1.0, 1.27, 6.1], size: 0.62 }),
          smokey: shot('smokey', { eye: [1.0, 1.2, 6.6], size: 1.0 }), 'smokey!': shot('smokey', { eye: [1.2, 1.3, 6.5], size: 0.65 }),
        });

        g.mark('late');
        // mark Donny's strike
        g.camera(cam([1.5, 1.5, 6.0], [1.25, 0.95, 7.1], 40, { dof: 0.5 }));
        me.pose('sitWrite'); me.hold('pencil');
        yield work(g, { kind: 'mark', n: 6, verb: 'Mark', goal: 'Mark Donny’s strike', label: 'Score sheet', sfx: 'pen', art: art.strikeMark, done: 'X marks the spot',
          onFill: (g, v, s) => { me.v.pen = s * 0.5; me.v.scribble = !!s; } });
        me.v.scribble = false; me.v.pen = 0; me.pose('sitTable');
        don.walk([[1.85, 7.2], DON], { speed: 1.6, then: 'sit' });

        yield talk(g, 'late', {
          cover: C,
          arrive: () => { wal.show().place([-2.2, 5.3, 1.6]); wal.walk([[-0.6, 5.4], [0.0, 5.9]], { speed: 1.4, face: me }); },
          0: [shot('walter', { eye: [2.2, 1.4, 5.6], size: 1.9, follow: true, drop: 0.55 }), look('me', 'walter')],
          1: [C.dude, () => { wal.arrive(); }],
          2: [() => { seat(wal, WALT, 'sit').hold(null); g.p('crate').show(); g.sfx('thud', 0.4); }, C.walter, act('walter', 'point')],
          3: [C.dude, act('me', 'point')],
          4: [C.wide, after(-0.3, cam([0.3, 0.85, 6.9], [-0.3, 0.63, 7.6], 40, { dof: 0.6 })), after(-0.35, sfx('bark', 0.3, 1.6)), after(-0.6, C.walter)],
          5: C['dude!'],
          6: [C.walter, act('walter', 'shrug')],
          dog: wait(function* () {
            dog.show().place([-0.1, 6.1, 2.6]); g.sfx('click', 0.6);
            g.camera(track('dog', [0.5, 0.3, -1.0], [0, 0.18, 0], 40, { world: true, k: 4, dof: 0.6 }));
            yield yap(g, dog, 2);
            yield dog.walk([[0.8, 5.9], [1.6, 6.1]], { speed: 1.6, face: me });
            dog.act('hop', 0.8); g.sfx('bark', 0.4, 1.6); yield 0.8;
            me.look(null);
          }),
        });
        const roamDog = forever(g, function* () {
          const pts = [[1.6, 6.0], [0.6, 5.8], [-0.2, 6.1], [1.1, 5.9]];
          for (const p of pts) { yield 3 + g.rand() * 3; yield dog.walk(p, { speed: 1.2 }); dog.pose(g.rand() < 0.5 ? 'sniff' : 'sit'); }
        });
        yield talk(g, 'ex', { cover: C, 0: [C.dude, act('me', 'headshake')], 1: [C.walter, act('walter', 'point')] });

        // a frame of our own
        g.mark('frame');
        me.hold(null); rise(me, [1.9, 6.0, PI]);
        yield g.bowl({ lane: 0, frames: 1, goal: 'Bowl your frame', back: false, replay: false });
        yield dip(g, () => { seat(me, DUDE, 'sitTable').hold('pencil'); rise(smk, 'lane1'); });

        // the foul
        g.mark('foul');
        yield watch(g, 'smokey', { lane: 1, force: 8, foul: true, pace: 0.7, shots: { approach: 'profile' }, hold: 0.3, stay: true });
        smk.face(me);
        yield talk(g, part(g, 'foul', 0, 1), { foul: () => { wal.look('smokey'); }, 0: [C['walter!'], act('walter', 'point'), () => smk.walk(SMOKE, { speed: 1.8 })] });
        // a second look at the toe
        const run = g.state.lanes?.bowl1?.run;
        if (!g.ff && run?.out) {
          g.toast('One more look at that toe'); g.grade.sat = 0.5;
          smk.stop(); run.who = smk; run.o.foul = true; run.st.foul = 0; run.ready(run.out.launch.x); run.deliver({ rate: 0.25, foul: true });
          while (run.t < 1.2) run.tick(0.05);
          const x = run.out.launch.x - 0.34;
          g.camera(cam(run.P(x - 1.3, -0.25, 0.95), run.P(x, 0.0, 0.02), 30, { push: 0.2, sec: 3, dof: 0.5, w: 0.9 }));
          let t = 0; while (t < 2.8) { if (run.t < 1.75) run.tick(g.dt, 0.3); else run.rate = 0.001; if (run.released) run.st.ball.on = false; t += g.dt; yield; }
          run.loop(0); run.land(); run.who = null; delete smk.v.bowlT; g.grade.sat = 1;
        }
        unrack(g, 1); smk.place(SMOKE, 'idle');
        const S3 = cam([-0.2, 1.45, 5.0], [1.4, 1.2, 6.7], 46, { w: 2.7, tall: C.walter });
        yield talk(g, part(g, 'foul', 1), {
          cover: C,
          0: [S3, look('walter', 'smokey')],
          1: [C.smokey, act('smokey', 'point'), look('smokey', 'me')],
          2: [C.walter, act('walter', 'no')],
          3: shot('walter', { eye: [0.6, 0.85, 6.0], size: 0.9 }),
          4: [C.dude, act('me', 'shrug')],
          5: [C['walter!'], pose('walter', 'sitAngry')],
          6: [C.smokey, pose('smokey', 'reach')],
        });

        g.mark('choice');
        g.camera(shot(['me', 'walter'], { eye: [0.7, 1.45, 5.2], size: 1.3, drop: 0.35, solo: 'me', soloSize: 1.3 }));
        me.pose('sitWrite');
        const i = yield decide(g, ['eight', 'zero'], function* () {
          const r = yield tug(g, { goal: 'What goes on the sheet?', left: 'Give Smokey his 8', right: 'Mark it zero', l: '8', r: '0', draw: art.sheet, def: -1, onMove: (g, x) => { me.v.pen = x; } });
          return r.side < 0 ? 0 : 1;
        });
        g.flags.marked = i ? 0 : 8; g.judge(i ? 1 : 2, i ? 'By the book' : 'Easy does it');
        me.v.scribble = true;
        yield talk(g, i ? 'zero' : 'eight', i ? { 0: [C.dude, sfx('pen')], 1: [C['smokey!'], pose('smokey', 'plead'), () => { me.v.scribble = false; }] }
          : { 0: [C.dude, sfx('pen')], 1: [C['walter!'], pose('walter', 'sit'), () => { me.v.scribble = false; me.v.lift = 1; g.setMusic(null); }] });
        me.v.scribble = false; me.v.pen = 0; me.v.lift = 0; me.pose('sit');

        // the standoff
        g.mark('draw');
        // the standoff runs across the mouth of the settee, seen from the approach
        const W2 = shot('walter', { eye: [1.25, 1.6, 4.9], size: 1.1, side: -0.12, drop: 0.12 }), W2c = shot('walter', { eye: [1.2, 1.62, 5.0], size: 0.85, side: -0.1, drop: 0.06 });
        const S2 = shot('smokey', { eye: [0.55, 1.6, 4.9], size: 1.0, side: 0.1 }), S2c = shot('smokey', { eye: [0.4, 1.62, 5.25], size: 0.7, side: 0.06 });
        const OFF = cam([0.9, 1.5, 4.0], [0.9, 1.32, 6.3], 40, { w: 2.6, dof: 0.3, tall: W2 });
        yield talk(g, 'draw', {
          draw: wait(function* () {
            g.setMusic(null); g.vars.hush = true;
            rise(wal, WSTAND, 'idle'); smk.place(SSTAND, 'idle'); wal.fixed = true; smk.fixed = true; wal.look(null); smk.look(null);
            don.place(bench(-0.2, { to: [0.8, 6] }), 'sitForward');
            g.camera(cam(g.up(wal, -0.75, 1.1, 0.75), g.up(wal, -0.22, 0.95, 0.12), 36, { dof: 0.6 }));
            wal.hold('pistol'); g.sfx('cloth', 0.7); yield 0.9;
            wal.pose('brandish'); g.sfx('cock', 0.9); g.sfx('sting', 0.6); g.sfx('gasp', 0.5);
            smk.pose('handsUp').feel('fear'); gasp(g, 'gasp', 'walter'); me.feel('anxious'); don.feel('surprise');
            g.setMusic('tension');
            g.camera(OFF); yield 1.0;
          }),
          0: W2c,
          1: [S2, look('smokey', 'me')],
        });
        smk.look(null);
        roamDog.stop(); dog.stop(); dog.place(at(0.75, 5.7, 0.05, 6.15), 'idle');
        g.camera(OFF);
        const clerk = g.a('clerk');
        yield endure(g, {
          say: 'rant', goal: 'Stay calm. Very calm.', label: 'Nerves', verb: 'Breathe', good: 'Ice in your veins', ok: 'Sweating a little', every: 2,
          plan: {
            rant: [W2, pose('walter', 'brandish'), () => g.spawn(yap(g, dog, 3))],
            rant2: [cam([1.3, 0.4, 4.6], [0.75, 0.25, 5.7], 40, { dof: 0.5 }), () => { dog.act('hop', 1.2); g.sfx('bark', 0.5, 1.6); }, after(1.0, W2c)],
            2: [() => { clerk.hold('handset').pose('phone'); }, shot('clerk', { eye: [6.0, 1.7, 12.5], size: 1.4, dof: 0.4 }), after(1.2, C['dude!'])],
            3: [OFF, pose('walter', 'aim'), sfx('cock', 0.9)],
          },
          onJab: (g, i) => { if (i % 2) { dog.act('hop', 0.8); g.sfx('bark', 0.4, 1.6); } smk.act('flinch', 0.9); },
        });
        wal.pose('aim');
        yield talk(g, 'yield', {
          0: [S2c, pose('smokey', 'idle'), act('smokey', 'shrug'), feel('smokey', 'angry')],
          stow: () => { wal.hold(null).pose('idle').feel('calm'); g.setMusic(null); g.vars.hush = false; clerk.hold(null).pose('idle'); },
          1: [W2, act('walter', 'nod')],
        });
        g.camera(cam([1.5, 1.5, 6.0], [1.25, 0.95, 7.1], 40, { dof: 0.5 }));
        me.pose('sitWrite').feel('weary');
        yield work(g, { kind: 'mark', n: 8, verb: 'Mark', goal: 'Mark it zero', label: 'Smokey’s frame', sfx: 'pen', art: art.zero, done: 'Zero it is',
          onFill: (g, v, s) => { me.v.pen = s * 0.4; me.v.scribble = !!s; } });
        me.v.scribble = false; me.hold(null);
        yield dip(g, () => { seat(wal, WALT, 'sit'); smk.place([3.5, 5.2, 1.5], 'idle').walk([6, 5], { speed: 2 }); g.camera(C.wide); });
        me.pose('sit').look('walter'); wal.look('me');
        yield 1.6; g.sfx('siren', 0.25); yield fadeOut(g, 1);
      },
    },
    {
      id: 'lot', title: 'To the car', set: 'lot', look: 'night', amb: 'night', gfx,
      me: ['dude', [-0.6, -11, 0], 'idle', { hold: 'bag' }],
      cast: { walter: [[0.7, -11.3, 0], 'idle', { hold: 'carrier' }], dog: [[1.2, -12.2, 0], 'idle'] },
      props: { car: ['@parked', [-5, 11.5, PI], { data: { car: 'torino' }, solid: [1, 2.6, 1.4] }] },
      *run(g) {
        const me = g.me, wal = g.a('walter'), dog = g.a('dog');
        key(g, 0.35, '#c8d4ff');
        g.effect('door', 'light', [0, 3, -9], { c: '#ffd0a0', i: 0.8, r: 10, kind: 'fill' });
        g.effect('mid', 'light', [-2, 4.5, 3], { c: '#b8c8ff', i: 1.2, r: 14, kind: 'fill' });
        g.sfx('door', 0.6); fadeIn(g, 0.6);
        g.camera(cam([1.0, 1.4, -4.5], [-0.3, 1.7, -11], 45, { push: 0.1, sec: 3, w: 4 }));
        me.walk([-1.2, -9.5], { speed: 1.3 }); wal.walk([0.2, -9.8], { speed: 1.3 }); dog.walk([0.8, -10.4], { speed: 1.3 });
        yield 1.8;
        g.mark('out');
        const ringing = every(g, 2.5, () => g.sfx('phone', 0.35));
        yield roam(g, [
          { at: [-1.8, -6.5], label: 'Head for the car', r: 1.8 },
          { at: 'phone', label: 'The payphone is ringing', opt: true, r: 2.2, line: 'find1', pre: () => { ringing(); me.place('phone@0.4,-0.5,2.6'); g.sfx('click', 0.5); g.camera(shot('me', { a: 0.5, d: 2 })); } },
          { at: '$dog', label: 'Pet the Pomeranian', opt: true, r: 2, do: function* () { dog.face(me, true); g.camera(cam(g.up(dog, 0.5, 0.4, 1.0), g.up(dog, 0, 0.2, 0), 40)); dog.act('hop', 1); yield yap(g, dog, 2); yield 0.5; g.camera(null); } },
        ], { goal: 'Get out of here' });
        ringing();
        g.mark('walk');
        me.place([-1.8, -6.8, -0.2]); wal.place([-0.6, -6.9, -0.2]); dog.place([-0.3, -8, -0.2]);
        const Y = -0.2, lead = track('me', [0.7, 1.5, 3.6], [0.6, 1.4, 0], 40, { yaw: Y, k: 3, w: 2.4 });
        yield stroll(g, {
          path: [[-1.8, -6.8], [-4.6, 7]], with: [['walter', 1.2, -0.3], ['dog', 1.5, -1.3]], goal: 'Walk to the car', cam: lead,
          say: part(g, 'walk', 0, 4),
          plan: { 1: track('me', [-1.8, 1.5, 3.0], [0.6, 1.45, 0], 38, { yaw: Y, k: 3, w: 2.4 }), 3: track('walter', [0.8, 1.6, 2.2], [0, 1.55, 0], 34, { yaw: Y, k: 3 }) },
        });
        me.face(wal, true); wal.face(me, true);
        const C = cover({ wide: shot(['me', 'walter'], { yaw: -0.3, d: 3.4, size: 1.6 }), dude: shot('me', { from: 'walter', a: -0.7, d: 1.8 }), walter: shot('walter', { from: 'me', a: 0.7, d: 1.8 }) });
        yield talk(g, part(g, 'walk', 4), { cover: C, 1: act('me', 'headshake'), 2: [C.wide, act('walter', 'shrug')] });
        g.camera(cam([-9.5, 1.5, 7.5], [-5, 1.2, 10.5], 45, { w: 5 }));
        wal.walk([-3.4, 11], { speed: 1.6 }); dog.walk([-3.2, 12], { speed: 1.6 }); me.walk([-6.5, 11], { speed: 1.6 });
        yield 2; g.sfx('cardoor', 0.8); yield fadeOut(g, 0.6);
      },
    },
    {
      id: 'car', title: 'Who’s calmer', set: 'cabin', look: 'night', amb: 'car', gfx, vars: { drive: { speed: 0, road: 'city', traffic: 0.4, lights: 1.2, fill: 1.6 } },
      me: ['dude', 'driver', 'drive'], cast: { walter: ['rider', 'sitCar'] },
      *run(g) {
        const me = g.me, wal = g.a('walter');
        const two = cam([0, 1.08, -2.5], [0, 0.92, -0.3], 30, { w: 1.7, tall: shot('me', { eye: [-0.1, 1.05, -1.9], size: 0.6 }) });
        const C = cover({ wide: two, dude: shot('me', { eye: [0.05, 1.05, -1.9], size: 0.62 }), 'dude!': shot('me', { eye: [0.0, 1.03, -1.8], size: 0.45 }),
          walter: shot('walter', { eye: [-0.05, 1.05, -1.9], size: 0.62 }), 'walter!': shot('walter', { eye: [0.0, 1.03, -1.8], size: 0.45 }) });
        g.camera(two); fadeIn(g, 0.6);
        g.vars.drive.siren = true; g.sfx('siren', 0.5); g.sfx('skid', 0.4);
        me.look([3, 1, -6, 0]); wal.look([3, 1, -6, 0]);
        yield 2.6; g.vars.drive.siren = false; me.look(null); wal.look(null);
        g.mark('calm');
        yield talk(g, part(g, 'car', 0, 3), { cover: C, 0: [two, look('me', 'walter')], 1: [C.walter, act('walter', 'point')], 2: [C['dude!'], act('me', 'slam')] });
        g.camera(two);
        yield endure(g, { say: part(g, 'car', 3, 5), goal: 'Prove you’re the calm one', label: 'Serenity', verb: 'Ease off', how: 'ease off', good: 'Serene-ish', ok: 'Not serene', every: 1.6,
          plan: { 0: [C.walter, act('walter', 'nod')], 1: [C['dude!'], act('me', 'point')] }, onJab: () => g.sfx('jab', 0.3) });
        yield talk(g, part(g, 'car', 5), { cover: C, 0: C.walter, 1: [C['dude!'], act('me', 'slam'), sfx('horn', 0.5), () => g.shake(0.3)], 2: [shot('walter', { eye: [-0.05, 1.05, -1.9], size: 0.5, push: 0.1 }), look('walter', 'none')] });
        g.camera(two); g.sfx('ignition', 0.7); yield 1.2;
        g.vars.drive.speed = 12; bed(g, 'engine', 0.25, 0.9); g.setMusic('road');
        yield 2; yield fadeOut(g, 1);
      },
    },
  ],
};
