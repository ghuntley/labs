// 9. Day of Rest
import lines from './script/shabbos.js';
import { crowd, PI, K, at, bench, cam, named, shot, track, cover, talk, part, choose, act, pose, look, sfx, after, wait, liven, gasp, fadeIn, fadeOut, dip, seat, rise, roam, watch, onTable, key, every } from './lib.js';
import { smother, along, stroll, poker, panel } from './games.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');

// Walter in front, the Dude behind his shoulder.
const WALT = [1.4, 7.3, -2.75], DUDE = bench(-0.2, { to: [1.8, 6.0] });

// The phone that will not stop. Returns { on, vol, stop }.
function ringer(g, vol = K.ringVolume) {
  const R = { on: true, vol, n: 0 };
  R.ring = (v = R.vol) => {
    g.sfx('cellphone', v); R.n++;
    const p = g.props.brick; if (p) p.data.buzz = 1; g.me.v.buzz = 1;
    g.after(1.3, () => { if (p) p.data.buzz = 0; g.me.v.buzz = 0; });
  };
  R.stop = every(g, K.ringEverySec, () => { if (R.on) R.ring(); }, 0.4);
  return R;
}

export default {
  lines,
  scenes: [
    {
      id: 'phone', title: 'The phone keeps ringing', set: 'alley', look: 'night', amb: 'alley', gfx, tags: ['noprojector'],
      me: ['dude', DUDE, 'sitLap', { mood: 'anxious' }],
      cast: {
        walter: ['lane0', 'idle'], donny: [[-2.55, 10, PI], 'idle', { hidden: true }],
        ...crowd({ lanes: [-3, 4], seats: ['x6', 'x10', 'x11', 'rival2'], seed: 5 }),
      },
      props: {
        brick: ['@brick', [0.1, 0.7, 8.3, 0], { data: { hold: 'me' } }],
        beer: ['beer', onTable(0.3, 0.15)], glass: ['drink', onTable(-0.25, 0.2)],
        easel: ['@easel', [-3.9, 5.3, 1.9], { data: { art: 'schedule' } }],
      },
      need: ['cellphone'],
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny'), brick = g.p('brick');
        liven(g, { vol: 0.1 });
        const R = ringer(g); R.on = false;
        const C = cover({
          wide: shot(['walter', 'me'], { eye: [2.1, 1.42, 5.5], size: 1.05, drop: 0.14, w: 1.5, solo: 'walter' }),
          walter: shot('walter', { eye: [2.05, 1.4, 5.7], size: 0.95, side: 0.24, drop: 0.12, clear: false }), 'walter!': shot('walter', { eye: [1.4, 1.3, 5.6], size: 0.62 }),
          dude: shot('me', { eye: [0.8, 1.35, 7.1], size: 0.9 }), 'dude!': shot('me', { eye: [0.8, 1.32, 7.2], size: 0.62 }),
          donny: shot('donny', { eye: [1.2, 1.3, 7.6], size: 1.0 }), 'donny!': shot('donny', { eye: [1.1, 1.35, 7.4], size: 0.65 }),
        });
        const lap = cam(g.up(me, 0.25, 1.05, 0.75), g.up(me, 0, 0.72, 0.3), 36, { dof: 0.7, w: 0.5 });

        g.camera(lap); fadeIn(g, 0.6);
        R.ring(0.7); yield 1.6;
        g.camera(shot('me', { eye: [0.9, 1.35, 7.1], size: 1.3, drop: 0.4 }));
        g.mark('ring');
        yield smother(g, {
          say: 'ring', goal: 'Ignore the call. Muffle the phone.',
          onRing: (g, i, held) => { g.sfx('cellphone', held ? 0.15 : 0.7, held ? 0.8 : 1); brick.data.buzz = 1; me.v.buzz = 1; },
          onHold: (g, held, ringing) => { me.v.cover = held ? 1 : 0; brick.data.buzz = ringing ? (held ? 0.3 : 1) : 0; me.v.buzz = ringing ? 1 : 0; },
          onEnd: (g, i, ok) => { if (!ok) { me.act('flinch', 0.8); g.a('sit1')?.look('me'); } },
        });
        g.a('sit1')?.look(null); g.quiet();
        R.on = true; R.vol = K.ringQuietVolume;

        // Walter comes back from the lane
        yield watch(g, 'walter', { lane: 0, force: 8, quick: true, style: 'power', hold: 0.3 });
        wal.gait = 'limp'; wal.place([-0.2, 3.8, 0], 'idle');
        g.mark('tree');
        yield talk(g, 'tree', {
          cover: C,
          0: [() => { wal.walk([[0.6, 5.6], [1.6, 6.6]], { speed: 0.9 }); }, shot('walter', { eye: [1.8, 1.4, 8.0], size: 1.7, drop: 0.45, follow: true }), look('me', 'walter')],
          1: [C.dude, pose('me', 'sitForward'), act('me', 'shrug'), () => { brick.hide(); me.hold('cellphone'); }],
          2: [() => { wal.gait = 'walk'; seat(wal, WALT, 'sitForward'); g.sfx('groan', 0.3); }, C.walter, look('walter', 'none')],
          3: [C['dude!'], pose('me', 'sitAngry')],
          4: [C.walter, act('walter', 'point'), look('walter', 'me')],
          5: [C.dude, pose('me', 'sitForward'), act('me', 'point')],
          end: look('walter', null),
        });

        g.mark('posted');
        const DON = at(0.3, 5.5, 1.3, 7.6);
        yield talk(g, part(g, 'posted', 0, 4), {
          cover: C,
          donny: function* () {
            don.show().place([-2.55, 8.5, PI]); don.gait = 'jog';
            don.walk([[-2.4, 5.5], DON], { speed: 2.8, face: DON[2] });
            g.camera(cam([2.2, 1.6, 5.0], [-1.5, 1.2, 6.0], 44, { w: 3 })); yield 1.2;
          },
          0: [shot('donny', { eye: [1.3, 1.4, 7.2], size: 1.2, follow: true }), look(['walter', 'me'], 'donny')],
          1: [() => { don.arrive(); don.gait = 'walk'; don.face(DON[2], true); }, C.walter, after(-0.5, C['walter!'])],
          2: [C.donny, after(-0.5, cam(g.up('easel', 0, 1.4, 2.0), g.up('easel', 0, 1.3, 0), 34, { w: 1.3, push: 0.1, sec: 2 }))],
          3: [C['walter!'], pose('walter', 'sitAngry'), sfx('dun', 0.4)],
        });
        g.camera(C.wide);
        yield along(g, {
          say: part(g, 'posted', 4), goal: 'Walter’s off again. Let it wash over you.', verb: 'Sigh', label: 'Ride it out', how: 'sigh along', every: 2, great: 'Deep sigh', good: 'Sigh', bad: 'Tensed up',
          plan: { 0: [C.walter, act('walter', 'point')], 1: [C.wide, look('walter', 'easel'), act('walter', 'fist'), () => gasp(g, 'flinch', 'walter')] },
          onBeat: (g, i, q) => { if (q) { me.act('headshake', 1.1); g.sfx('groan', 0.15, 1.1); } },
        });
        wal.look(null).pose('sit');
        yield talk(g, 'shomer', {
          cover: C,
          0: [C.donny, act('donny', 'shrug')],
          1: [C.walter, look('walter', 'donny')],
          2: [shot('walter', { eye: [2.05, 1.38, 5.7], size: 0.95, side: 0.22, drop: 0.12, push: 0.2, sec: 8, clear: false }), pose('walter', 'sitForward'), after(-0.6, pose('walter', 'sitAngry')), after(-0.8, C['walter!'])],
        });
        R.on = false; R.ring(0.5);
        yield talk(g, 'enough', { 0: [() => { rise(me, at(0.4, 8.0, 1.6, 7.0), 'angry'); me.hold('cellphone'); }, shot('me', { eye: [1.9, 1.5, 6.6], size: 1.2 }), sfx('thud', 0.4), look(['walter', 'donny'], 'me')] });

        // out along the concourse
        g.mark('walk');
        yield dip(g, () => {
          for (const a of [me, wal, don]) a.look(null);
          rise(me, [-7.5, 11.0, PI / 2]).overlay('phoneLow'); rise(wal, [-8.6, 11.6, PI / 2]); rise(don, [-8.8, 10.5, PI / 2]); wal.gait = 'limp';
        });
        const Y = PI / 2, lead = track('me', [0.2, 1.55, 3.6], [0.2, 1.4, -0.5], 40, { yaw: Y, k: 3, w: 2.6 });
        yield stroll(g, {
          path: [[-7.5, 11.0], [-1.0, 11.1]], with: [['walter', -0.75, -0.7], ['donny', 0.55, -1.5]], goal: 'Storm out', cam: lead,
          say: part(g, 'walk', 0, 3),
          plan: { 1: track('me', [-1.6, 1.55, 3.0], [0, 1.45, -0.6], 38, { yaw: Y, k: 3, w: 2.4 }), 2: lead },
        });
        wal.gait = 'walk';
        me.place(at(-0.6, 11.3, -2, 11.5), 'idle').overlay(null); wal.place(at(-2.0, 11.5, -0.6, 11.3), 'idle'); don.place(at(-2.3, 10.6, -0.6, 11.3), 'idle');
        const D1 = shot('me', { eye: [-2.2, 1.65, 12.2], size: 0.95 });
        yield talk(g, part(g, 'walk', 3), {
          0: [D1, act('me', 'point')],
          conduct: () => { wal.pose('conduct'); me.pose('idle').feel('exasperated'); },
          1: [shot('walter', { eye: [-0.4, 1.6, 12.3], size: 1.6, drop: 0.4 }), after(-0.75, D1)],
        });
        wal.pose('idle'); me.feel(null);
        g.camera(cam([0.8, 1.6, 11.4], [2, 1.4, 16.5], 46));
        me.walk([2, 16.5], { speed: 1.8 }); wal.walk([1.6, 15.5], { speed: 1.5 }); don.walk([2.4, 15], { speed: 1.5 });
        yield 1.6; yield fadeOut(g, 0.6);
      },
    },
    {
      id: 'spot', title: 'This exact spot', set: 'lot', look: 'night', amb: 'night', gfx,
      me: ['dude', [0, -11, 0], 'idle', { hold: 'cellphone', over: 'phoneLow' }],
      cast: { walter: [[1.1, -11.2, 0], 'idle', { hold: 'bag' }], donny: [[-1.1, -11.4, 0], 'idle'] },
      props: {
        c1: ['@parked', [1, 6, PI], { data: { car: 'sedan' }, solid: [0.9, 2.2, 1.4] }], c2: ['@parked', [7, 6.1, PI], { data: { car: 'sedan2' }, solid: [0.9, 2.2, 1.4] }],
        c3: ['@parked', [-2, 6, PI], { data: { car: 'sedan2' }, solid: [0.9, 2.2, 1.4] }],
        b1: ['@patch', [1, 0.015, 6, 0], { data: { art: 'bay', w: 3.1, h: 5.4, rough: 0.9 } }], b2: ['@patch', [7, 0.015, 6, 0], { data: { art: 'bay', w: 3.1, h: 5.4, rough: 0.9 } }],
        b3: ['@patch', [-2, 0.015, 6, 0], { data: { art: 'bay', w: 3.1, h: 5.4, rough: 0.9 } }],
        oil: ['@patch', [4.1, 0.02, 5.6, 0.4], { data: { art: 'oil', w: 1.6, h: 2, rough: 0.15 } }],
        sign: ['@sign', [4, 9.0, PI], { data: { art: 'tow', y: 1.9 } }],
      },
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny');
        key(g, 0.35, '#b8c8ff');
        g.effect('door', 'light', [1, 3, -8], { c: '#ffd0a0', i: 0.7, r: 10, kind: 'fill' });
        g.effect('moon', 'light', [4, 5, 1], { c: '#a8bcff', i: 1.6, r: 16, kind: 'fill' });
        g.effect('bay', 'light', [4.5, 4, 7], { c: '#c0ccff', i: 1.0, r: 9, kind: 'fill' });
        g.sfx('door', 0.6); fadeIn(g, 0.6);
        g.mark('ours');
        const Y = Math.atan2(4, 11), lead = track('me', [0.3, 1.5, 4.2], [0, 1.35, 0], 40, { yaw: Y, k: 3, w: 3.2 });
        yield stroll(g, {
          path: [[0, -10.8], [3.9, 1.2]], with: [['walter', 1.05, -0.1], ['donny', -1.0, -0.5]], goal: 'Walk out to the car', cam: lead,
          say: part(g, 'ours', 0, 2),
          plan: { 1: track('walter', [-0.6, 1.6, 2.6], [-0.3, 1.5, 0], 36, { yaw: Y, k: 3, w: 2 }) },
        });
        // the three of them in a row, the lit doorway behind
        const row = (z = 1.6) => { me.place([4, z, 0], 'idle'); wal.place([5.05, z - 0.1, 0], 'idle'); don.place([2.95, z - 0.2, 0], 'idle'); for (const a of [me, wal, don]) a.fixed = true; };
        row();
        const three = cam([4, 1.45, 6.4], [4, 1.3, 1.5], 28, { w: 3.1, dof: 0.3, tall: shot('me', { eye: [4.3, 1.6, 5], size: 1.2 }) });
        const C = cover({
          wide: three,
          dude: shot('me', { eye: [4.5, 1.6, 4.2], size: 0.95 }), 'dude!': shot('me', { eye: [4.3, 1.6, 4.0], size: 0.65 }),
          walter: shot('walter', { eye: [4.4, 1.62, 4.2], size: 1.0 }), 'walter!': shot('walter', { eye: [4.6, 1.62, 4.0], size: 0.65 }),
          donny: shot('donny', { eye: [3.5, 1.58, 4.2], size: 0.95 }),
        });
        yield talk(g, part(g, 'ours', 2), {
          0: [shot('me', { eye: [5.0, 1.6, 3.6], size: 0.7 }), look('me', 'walter')],
          1: [C.walter, act('walter', 'laughOnce')],
        });
        for (const a of [me, wal, don]) a.look(null);

        g.mark('gone');
        const empty = cam([4, 1.7, 2.1], [4, 0.4, 6.5], 50, { w: 4.6, push: 0.1, sec: 4, dof: 0.1 });
        yield talk(g, part(g, 'gone', 0, 3), {
          look: wait(function* () {
            g.camera(three); yield 0.8;
            g.camera(empty); g.sfx('wahwah', 0.25, 0.8); yield 2.2;
            wal.pose('look');
          }),
          0: [three, look('walter', [9, 1.4, 6, 0]), after(-0.5, look('walter', [-1, 1.4, 6, 0]))],
          1: [C.donny, look('donny', 'walter')],
          2: [() => { wal.pose('idle'); wal.look(null); don.look(null); me.look([4, 0, 6, 0]); }, C['dude!']],
        });
        me.look(null);
        // have a look around
        for (const a of [me, wal, don]) a.fixed = false;
        wal.place(at(5.6, 2.2, 4, 6), 'arms'); don.place(at(2.4, 2.0, 4, 6), 'idle');
        g.mark('search');
        g.camera(null);
        yield roam(g, [
          { at: [4, 7.6], label: 'Check behind the space', r: 1.5 },
          { at: [4.1, 5.4], label: 'Inspect the oil stain', opt: true, r: 1.3, line: 'find1', pre: () => { me.place(at(4.6, 4.4, 4.1, 5.6)); g.camera(cam([3.4, 1.3, 4.6], [4.1, 0, 5.7], 44, { push: 0.15, sec: 3, dof: 0.4 })); }, plan: { 0: after(-0.5, shot('me', { a: 0.5, d: 1.8, h: -0.3 })) } },
          { at: [6.0, 3.4], label: 'Peer into the next car', opt: true, r: 1.2, do: function* () { me.place(at(6.4, 3.2, 7, 6)); me.act('peek', 1.2); g.sfx('beep', 0.5); g.sfx('beep', 0.5, 1.2); g.toast('Not yours. Definitely alarmed.'); me.act('recoil', 1); yield 1.4; } },
          { at: '$donny', label: 'Ask Donny if he saw anything', opt: true, r: 1.6, do: function* () { g.camera(shot('donny', { from: 'me', a: 0.5, d: 1.8 })); don.act('shrug', 1.3); g.toast('Donny offers a supportive shrug'); yield 1.6; g.camera(null); } },
        ], { goal: 'Look for your car' });
        yield dip(g, () => { row(); g.camera(three); });
        yield talk(g, part(g, 'gone', 3), {
          cover: C,
          0: [C.walter, act('walter', 'point'), after(-0.55, cam([4.3, 1.8, 7.2], [4, 1.85, 9.0], 34, { w: 0.8, dof: 0.5 }))],
          1: [shot('me', { eye: [5.0, 1.6, 3.6], size: 0.7 }), look('me', 'walter'), act('me', 'point')],
          2: [C.walter, act('walter', 'nod')],
        });

        g.mark('home');
        const R = ringer(g, 0.5); R.on = false;
        const away = cam([7.5, 1.7, -1.8], [0, 1.1, 0.5], 42, { w: 4, dof: 0.2 });
        yield talk(g, 'home', {
          leave: wait(function* () {
            for (const a of [me, wal, don]) { a.fixed = false; a.look(null); }
            me.place([3.2, 0.2, -PI / 2]); don.place(at(3.4, 1.6, -10, 0)); wal.place(at(4.6, 1.2, -10, 0), 'idle');
            me.walk([-22, 0], { speed: 1.25, direct: true }); g.camera(away); yield 1.2;
          }),
          0: [away, look(['walter', 'donny'], 'me')],
          1: [look('me', 'none'), track('me', [0.8, 1.6, 2.6], [0, 1.5, 0], 36, { yaw: -PI / 2, k: 4 })],
          ring2: wait(function* () { g.camera(away); R.ring(0.6); R.on = true; yield 1.4; }),
          2: [shot('donny', { eye: [0.8, 1.6, 0.9], size: 1.1 }), act('donny', 'point')],
          3: track('me', [-0.5, 1.6, 2.2], [0, 1.55, 0], 32, { yaw: -PI / 2, k: 4 }),
        });
        g.camera(cam([6.5, 2.4, -2.0], [-6, 1.0, 0.8], 40, { dof: 0.1 }));
        yield 1.5; yield fadeOut(g, 1.2);
      },
    },
    {
      id: 'report', title: 'The police report', set: 'bungalow', look: 'day', inside: 'day', amb: 'room', gfx,
      me: ['dude', 'chair@0,0,0.25', 'sitSlouch', { hold: 'cellphone', mood: 'weary' }],
      cast: { cop: ['sofa2', 'sitRead', { hold: 'clipboard' }], cop2: ['sofa', 'sitForward'] },
      *run(g) {
        const me = g.me, cop = g.a('cop');
        const ch = g.pos('chair@0,0,0.25'), so = g.pos('sofa'), s2 = g.pos('sofa2');
        const mid = { x: (so.x + s2.x) / 2, y: so.y, z: (so.z + s2.z) / 2, ry: so.ry };
        const mach = g.has('machine') ? 'machine' : 'phone';
        const M = g.up(mach, 0.07, 0.87, 0.6);
        const C = cover({
          wide: shot(['cop', 'cop2'], { eye: g.up(mid, -0.6, 1.25, 3.0), size: 1.4, drop: 0.3 }),
          dude: shot('me', { eye: g.up(ch, 1.1, 1.15, 2.0), size: 1.0 }), 'dude!': shot('me', { eye: g.up(ch, 0.9, 1.1, 1.9), size: 0.65 }),
          cop: shot('cop', { eye: g.up(s2, -0.5, 1.25, 2.2), size: 0.85 }), 'cop!': shot('cop', { eye: g.up(s2, -0.5, 1.22, 2.0), size: 0.65 }),
          cop2: shot('cop2', { eye: g.up(mid, -0.3, 1.25, 2.4), size: 0.95 }), 'cop2!': shot('cop2', { eye: g.up(mid, -0.4, 1.2, 2.2), size: 0.65 }),
        });
        const sprawl = shot('me', { eye: g.up(ch, 1.0, 1.3, 2.5), size: 1.7, drop: 0.4 });
        const machine = cam(g.up(mach, -0.35, 1.35, -0.1), M, 36, { w: 0.6, push: 0.12, sec: 6, dof: 0.6 });
        let contents = 'Briefcase (papers)', shown;
        const hide = () => { shown?.stop(); g.hud.panel = null; };
        const form = (n, sec = 3) => () => {
          g.sfx('pen', 0.5); shown?.stop();
          if (g.ff) return;
          const c = contents; g.hud.panel = panel(`form${n}${c}`, 'Police report', (x, w, h) => art.report(x, w, h, n, { contents: c }));
          shown = g.after(sec, () => { g.hud.panel = null; });
        };
        let stopRing = () => {};

        g.camera(g.camNamed('wide') ? named(g, 'wide', { push: 0.1, sec: 3, dof: 0.1 }) : sprawl);
        fadeIn(g, 0.8); yield 2.2;
        g.mark('report');
        yield talk(g, 'report', {
          cover: C,
          0: [C.dude, after(-0.6, form(2), true)],
          1: [C.cop, hide],
          2: [C.dude, act('me', 'offerUp'), after(-0.4, form(3), true)],
        });
        hide(); g.camera(C.cop); cop.look('me');
        const i = yield choose(g, [['papers', 2, { 0: [C['dude!'], act('me', 'shrug')] }, 'Plausible-ish'], ['bricks', 0, { 0: [C.dude, act('me', 'shrug')] }, 'Forty pounds of what?']],
          { who: 'cop', prompt: 'And what was in the briefcase?' });
        if (i) contents = 'Briefcase (40 lb, sentimental)';
        cop.look(null);
        g.camera(C.dude); form(4)(); yield 1.6; hide();
        yield talk(g, 'job', { 0: C.wide, 1: [C['dude!'], after(0.8, form(5), true)] });

        g.mark('rug');
        yield talk(g, 'rug', {
          cover: C,
          phone: () => { stopRing = every(g, 2.6, () => g.sfx('phone', 0.35), 0.2); },
          0: [C.dude, act('me', 'point')],
          1: [C.cop, hide],
          2: [sprawl, act('me', 'offerUp'), after(-0.6, form(6), true)],
          3: [() => { hide(); stopRing(); g.sfx('tape', 0.6); me.look([...M, 0]); }, machine, after(-0.6, C.dude)],
        });
        me.look(null);

        g.mark('odds');
        g.camera(C.dude);
        yield poker(g, {
          say: part(g, 'odds', 0, 4), goal: 'Act natural in front of the officers', label: 'Act natural', slip: 'Suspicious twitch', good: 'Nothing to hide', ok: 'A bit sweaty',
          plan: { 0: [C.dude, act('me', 'shrug')], 1: C.cop, 2: C['cop2!'], 3: C['dude!'] },
          onMove: (g, x) => { me.tilt[1] = x * 0.04; },
        });
        yield talk(g, part(g, 'odds', 4), {
          beep: () => { g.sfx('beep', 0.6); g.camera(machine); },
          0: [machine, look(['me', 'cop', 'cop2'], [...M, 0]), after(-0.45, shot('me', { eye: g.up(ch, 1.9, 1.15, 0.9), size: 0.7 })), after(-0.75, C.wide)],
          1: [look(['me', 'cop', 'cop2'], null), C.cop, sfx('paper', 0.6)],
        });
        me.pose('sitSprawl').look('none');
        g.camera(shot('me', { eye: g.up(ch, 0.4, 1.5, 2.4), size: 1.6, drop: 0.35, push: 0.1, sec: 3 }));
        form(7, 5)(); g.sfx('beep', 0.4); yield 3; g.hud.panel = null;
        yield fadeOut(g, 1);
      },
    },
  ],
};
