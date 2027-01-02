// 13. Sometimes the Bear
import lines from './script/stranger.js';
import { crowd, PI, at, cam, shot, cover, talk, part, choose, act, look, feel, sfx, sip, after, liven, gasp, fadeIn, fadeOut, dip, seat, rise, roam, onBar, key, every, grade } from './lib.js';
import { swirl, breathe, holdFor } from './games.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');

// Seen from behind the bar: the Dude on the left, then Donny, then Walter.
const DX = -7.3, NX = -6.45, WX = -5.6;
const stool = (x, turn = 0) => [x, 13, turn];
const GLOOM = { r: 0.85, g: 0.92, b: 1.15, k: 0.8 }, WARM = { r: 1.35, g: 0.92, b: 0.6, k: 0.55 };

// A camera behind the bar, looking at the stool at x. `off` moves the eye sideways.
const across = (who, x, off = 0, size = 0.85, o = {}) => shot(who, { eye: [x + off, 1.55, 14.9], size, ...o });
const row = (x, w = 2.6, o = {}) => cam([x, 1.55, 15.9], [x, o.y || 1.45, 13], 24, { w, dof: 0.4, ...o });

export default {
  lines,
  scenes: [
    {
      id: 'low', title: 'Rock bottom', set: 'alley', look: 'night', amb: 'bar', gfx,
      me: ['dude_stripe', [1.6, 15.6, PI], 'idle', { mood: 'weary' }],
      cast: {
        walter: [stool(WX, -0.2), 'sitStool', { hold: 'beer' }], donny: [stool(NX), 'sitStool', { hold: 'soda' }], gary: [[-3.4, 14.6, PI], 'polish'],
        ...crowd({ lanes: [-3, 3], seats: ['x2', 'x7', 'x11', 'bar6'], seed: 2 }),
      },
      props: { glass: ['drink', onBar(DX - 0.1)], easel: ['@easel', [-1.0, 13.6, 0.9], { data: { art: 'banned' }, solid: [0.4, 0.2, 1.5] }] },
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny'), gary = g.a('gary');
        liven(g, { vol: 0.1 });
        g.vars.room = { ...GLOOM }; g.grade.sat = 0.85;
        g.camera(cam([-1.5, 1.7, 11.2], [1.8, 1.4, 16], 44, { push: 0.08, sec: 3 }));
        fadeIn(g, 0.8); me.walk([1.0, 14.2], { speed: 1.0 }); yield 1.8;
        g.mark('arrive');
        yield roam(g, [
          { at: [DX, 12.4], label: 'Take your stool', r: 1.4 },
          { at: [-0.4, 14.3], label: 'Read the league notice', opt: true, r: 1.3, do: function* () { yield g.read('Notice to all leagues', 'Somebody has underlined “sandbagger” twice.', { art: art.banned }); } },
          { at: [-3.4, 12.5], label: 'Nod to Gary', opt: true, r: 1.2, do: function* () { me.place([-3.4, 12.9, 0]); gary.pose('idle').look('me'); g.camera(shot('gary', { eye: [-2.8, 1.65, 12.6], size: 0.9 })); yield 0.6; gary.act('nod', 1); g.toast('Gary has already started pouring'); g.sfx('ice', 0.5); yield 1.4; gary.look(null).pose('polish'); g.camera(null); } },
          { at: [-4.6, 10.9], label: 'Check the ashtray stand', opt: true, r: 1.1, do: function* () { me.act('pick', 0.9); g.sfx('clink', 0.4, 1.5); g.toast('A dime. Your luck is turning. Slightly.'); yield 1.2; } },
        ], { goal: 'Drag yourself to the bar' });

        const three = row(NX, 2.5, { tall: across('me', DX, 0.3, 1.0) });
        const C = cover({
          wide: three,
          dude: across('me', DX, 0.35, 0.85), 'dude!': across('me', DX, 0.25, 0.58),
          donny: across('donny', NX, 0.1, 0.85),
          walter: across('walter', WX, -0.4, 0.9), 'walter!': across('walter', WX, -0.3, 0.6),
        }, { every: 2 });
        const pair = shot(['me', 'donny'], { eye: [(DX + NX) / 2, 1.52, 15.4], size: 1.0 });
        const down = [DX, 1.1, 13.7, 0];
        yield dip(g, () => { seat(me, stool(DX), 'sitHunch'); g.drop('glass'); me.hold('drink').look(down); gary.place([-9.0, 14.7, PI]); g.camera(three); });

        g.mark('low');
        yield talk(g, part(g, 'low', 0, 3), {
          cover: C,
          0: [row(NX, 2.7, { push: 0.08, sec: 6, tall: C.dude }), look('me', down)],
          1: [C.walter, look('walter', 'me'), act('walter', 'point')],
          2: [C['dude!'], after(-0.8, sip('me'))],
        });
        g.camera(three);
        yield swirl(g, {
          say: part(g, 'low', 3, 7), goal: 'Stare into your drink while Walter holds forth', label: 'Swirl the ice', good: 'Thoroughly brooded', ok: 'Lightly brooded',
          plan: {
            0: [C.dude, look('me', down)],
            1: [C.walter, act('walter', 'headshake')],
            2: [pair, look('donny', 'me')],
            3: [three, look('walter', 'donny'), act('walter', 'point')],
          },
          onSwirl: (g, a, w) => { me.v.swirl = a; me.v.stir = w > 1; },
        });
        don.look(null); wal.look(null);
        yield talk(g, part(g, 'low', 7), {
          0: [C['dude!'], look('me', down)],
          1: [shot('walter', { eye: [WX - 0.3, 1.55, 14.9], size: 0.62, push: 0.25, sec: 3 }), look('walter', 'me'), sfx('sting', 0.3)],
          2: [C.walter, after(-0.7, three)],
        });
        wal.look(null);

        g.mark('marmot');
        yield talk(g, 'marmot', {
          cover: C,
          0: [C.walter, act('walter', 'point')],
          1: [() => { me.pose('sitStool').look('walter'); }, shot('me', { eye: [DX + 0.9, 1.55, 14.7], size: 0.7 })],
          2: [C.walter, act('walter', 'shrug')],
          3: [three, act('me', 'fist')],
          4: [C.donny, look('donny', 'me')],
        });
        don.look(null);
        yield talk(g, 'buck', {
          0: [C.walter, act('walter', 'fist')],
          1: [() => { me.hold(null); g.prop('glass', 'drink', onBar(DX - 0.1)); }, C['dude!'], act('me', 'slam'), after(0.3, () => { g.sfx('slam', 0.6); g.sfx('clink', 0.6); g.shake(0.3); g.vars.hush = true; gasp(g, 'gasp', 'me'); }, true)],
          2: [() => { don.feel('surprise'); wal.feel('surprise'); }, shot('walter', { eye: [WX - 0.2, 1.55, 14.9], size: 0.6, push: 0.15, sec: 3 }), look('walter', 'me')],
          go: () => { wal.hold(null); g.prop('beer', 'beer', onBar(WX + 0.1)); rise(wal, at(WX + 0.1, 12.4, DX, 13)); g.camera(three); },
          3: [three, look('walter', 'me'), after(-0.6, () => { don.hold(null); g.prop('soda', 'soda', onBar(NX)); rise(don, [NX, 12.3, PI]); wal.walk([-2.5, 10.5], { speed: 1.3 }); don.walk([-2.6, 10], { speed: 1.3 }); }, true)],
        });
        me.look(down).pose('sitDespair');
        g.camera(row(DX + 0.5, 2.2, { push: 0.1, sec: 4 }));
        yield 2.2; yield fadeOut(g, 1);
      },
    },
    {
      id: 'bear', title: 'The Stranger', set: 'alley', look: 'night', amb: 'bar', gfx, tags: ['nosnacks'],
      me: ['dude_stripe', stool(DX), 'sitDespair', { mood: 'sad' }],
      cast: {
        gary: [[-8.6, 14.6, PI], 'polish'], stranger: [stool(NX, -0.15), 'sitStool', { hidden: true }],
        ...crowd({ lanes: [-3, 3], seats: ['x2', 'x11'], seed: 2 }),
      },
      props: {
        glass: ['drink', onBar(DX - 0.1)], beer: ['beer', onBar(WX + 0.1)],
        nut: ['@peanut', [-5.15, 1.105, 13.88, 0.5]],
        bottle: ['sarsaparilla', onBar(NX + 0.1), { hidden: true }],
        phone: ['@phone', onBar(DX + 0.3, 0.1, PI), { hidden: true, data: { c: '#1c1c1e' } }],
      },
      need: ['drink', 'sarsaparilla', 'handset'],
      *run(g) {
        const me = g.me, gary = g.a('gary'), st = g.a('stranger');
        liven(g, { vol: 0.06 });
        g.vars.room = { ...GLOOM }; g.grade.sat = 0.85;
        const alone = row(DX + 0.3, 1.7, { y: 1.42 }), D1 = across('me', DX, 0.2, 0.8), G1 = shot('gary', { eye: [DX + 0.7, 1.6, 12.7], size: 0.95 });
        const down = [DX, 1.1, 13.7, 0];
        g.camera(alone); fadeIn(g, 0.8); yield 1.2;

        g.mark('gary');
        me.pose('sitHunch').look(down); g.camera(cam([DX + 0.5, 1.5, 14.6], [DX - 0.05, 1.33, 13.4], 38, { w: 0.9, dof: 0.5 }));
        yield holdFor(g, { kind: 'nudge', sec: 1.2, verb: 'Nudge', goal: 'Nudge your empty glass forward', label: 'One more', sfx: 'ice', done: 'Another',
          onFill: (g, v) => { g.p('glass').z = 13.62 + v * 0.25; } });
        yield talk(g, 'gary', {
          0: [D1, () => { gary.pose('idle'); gary.walk([DX - 0.2, 14.5, PI], { speed: 1.2, face: PI }); }],
          1: [() => { gary.arrive(); gary.face(PI, true); g.p('glass').z = 13.62; g.sfx('ice', 0.5); }, D1],
          2: [G1, () => gary.place([DX - 0.3, 14.5, PI])],
        });
        // the last peanut
        g.camera(cam([-5.0, 1.5, 13.5], [-5.15, 1.1, 13.88], 34, { w: 0.45, dof: 0.7, push: 0.1, sec: 3 }));
        me.look([-5.15, 1.1, 13.88, 0]);
        yield g.press('Peer into the snack bowl', { verb: 'Look', sec: 6 });
        yield talk(g, 'find1', { 0: after(-0.6, D1) });
        me.act('eat', 1.2); g.p('nut').hide(); g.after(0.5, () => g.sfx('munch', 0.4));

        // the Stranger is simply there
        g.mark('stranger');
        gary.place([-9.2, 14.7, PI], 'polish');
        me.look(down);
        g.camera(shot('me', { eye: [DX - 0.1, 1.5, 14.8], size: 0.6, push: 0.12, sec: 5 }));
        yield 1.2;
        st.show();
        const warm = g.effect('warm', 'light', [NX + 0.6, 2.1, 14.0], { c: '#ffb060', i: 0.001, r: 6, kind: 'fill' });
        g.effect('rim', 'light', [NX + 0.4, 2.3, 11.6], { c: '#ff9a50', i: 0.5, r: 6, kind: 'fill' });
        g.effect('motes', 'motes', [NX, 0.8, 13.2], { r: 1.6 });
        const glow = (on, sec = 3) => {
          g.tween(g.vars.room, on ? WARM : GLOOM, sec); g.tween(warm, { i: on ? 0.6 : 0.001 }, sec);
          grade(g, on ? { sat: 1.08, exp: 1.05, mem: 0.25 } : { sat: 0.9, exp: 1, mem: 0 }, sec);
          g.vars.tint = on ? [1.1, 1.0, 0.86] : [1, 1, 1];
          key(g, on ? 0.18 : 0, '#ffc890');
        };
        glow(true); g.setMusic('western'); g.vars.hush = true;

        // two-hander coverage, from either end of the bar
        const two = row((DX + NX) / 2, 1.6, { y: 1.47, tall: across('stranger', NX, -0.3, 0.9) });
        const DE = [NX + 0.7, 1.5, 14.1], SE = [DX - 0.7, 1.5, 14.1];
        const C = cover({
          wide: two,
          dude: shot('me', { eye: DE, size: 0.62, drop: 0.08, side: 0.08, dof: 0.8 }), 'dude!': shot('me', { eye: DE, size: 0.48, drop: 0.05, side: 0.05, dof: 0.8 }),
          stranger: shot('stranger', { eye: SE, size: 0.72, drop: 0.06, side: -0.08, dof: 0.8 }), 'stranger!': shot('stranger', { eye: SE, size: 0.58, drop: 0.03, side: -0.05, dof: 0.8 }),
        }, { every: 3 });
        yield talk(g, 'order', {
          0: [g.cam, look('me', down)],
          1: [() => gary.place([NX + 0.6, 14.6, PI], 'idle'), shot('gary', { eye: [NX - 0.6, 1.6, 12.6], size: 0.9 })],
          2: [() => gary.place([-9.4, 15.5, 0], 'search'), two],
          notice: () => { st.v.turn = -0.8; st.pose('sitTurned').look('me'); },
          3: C.stranger,
          4: [() => { me.v.turn = 0.5; me.pose('sitTurned').look('stranger'); g.drop('glass'); me.hold('drink'); }, C.dude],
        });

        g.mark('bear');
        g.camera(C.stranger);
        yield breathe(g, {
          say: part(g, 'bear', 0, 1), goal: 'Settle down and hear him out', good: 'Settled',
          plan: { 0: shot('stranger', { eye: SE, size: 0.8, drop: 0.12, side: -0.06, dof: 0.8, push: 0.15, sec: 8 }) },
          onBreath: (g, v) => { g.grade.exp = 1.05 + v * 0.06; },
        });
        yield talk(g, part(g, 'bear', 1), {
          bottle: () => { g.p('bottle').show(); g.sfx('clink', 0.5); g.sfx('fizz', 0.3); },
          0: [() => st.look([NX + 0.1, 1.2, 14.5, 0]), two, act('stranger', 'nod')],
          1: [() => { g.p('bottle').hide(); st.hold('sarsaparilla').look('me'); }, C['stranger!']],
        });
        g.camera(C.dude);
        yield choose(g, [['eastern', 2, { 0: C['dude!'], 1: C.stranger }, 'Close enough'], ['nod', 1, { 0: [C.dude, act('me', 'nod')] }, 'Felt that']], { who: 'stranger', prompt: 'The bear, huh?' });
        g.camera(two); sip('stranger')(g); yield 1.8;

        g.mark('style');
        yield talk(g, 'style', {
          cover: C,
          0: C.stranger,
          1: [C.dude, feel('me', 'mellow'), act('me', 'toast')],
          2: C.stranger,
          3: C['stranger!'],
          4: C['dude!'],
          5: [C.stranger, act('stranger', 'laughOnce')],
          rise: () => { st.hold(null); g.p('bottle').show(); rise(st, at(NX + 0.2, 12.4, DX, 13)); },
          6: [shot('stranger', { eye: [DX - 0.2, 1.5, 14.2], size: 1.0 }), act('stranger', 'tip')],
          7: [C.dude, act('me', 'nod')],
        });
        st.look(null); st.walk([[-4, 11.6], [0, 12.5]], { speed: 1.1 });
        g.camera(alone); yield 1.5;
        glow(false, 2.5); g.setMusic(null); g.vars.hush = false; g.effect('motes', null); g.effect('rim', null);
        me.pose('sitHunch').look(down); sip('me')(g);
        yield 2; st.hide();

        g.mark('call');
        const ring = every(g, 2.4, () => g.sfx('phone', 0.4));
        yield 1.2;
        yield talk(g, part(g, 'call', 0, 1), {
          phone: () => { ring(); gary.place([DX + 0.5, 14.5, PI], 'idle'); g.p('phone').show(); g.sfx('thud', 0.3); me.hold(null); g.prop('glass', 'drink', onBar(DX - 0.2)); },
          0: [shot('gary', { eye: [DX - 0.5, 1.6, 12.7], size: 1.0 }), look('me', 'gary')],
        });
        gary.place([-9.2, 14.7, PI], 'polish'); me.look(null);
        g.camera(D1);
        yield g.press('Pick up the phone', { verb: 'Answer' });
        g.p('phone').data.off = true; me.hold('handset').pose('sitStoolPhone'); g.sfx('click', 0.6);
        yield talk(g, part(g, 'call', 1), {
          0: D1,
          1: across('me', DX, 0.3, 0.7),
          2: [across('me', DX, 0.3, 0.7), act('me', 'shrug')],
          3: [across('me', DX, 0.3, 0.62), after(-0.97, sfx('hangup', 0.6))],
          4: shot('me', { eye: [DX + 0.1, 1.55, 14.9], size: 0.6, push: 0.15, sec: 3 }),
        });
        yield 0.8; yield fadeOut(g, 1);
      },
    },
  ],
};
