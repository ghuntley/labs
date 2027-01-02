// 22. Without a Hostage
import lines from './script/nihilists.js';
import { crowd, PI, at, bench, cam, shot, track, cover, talk, part, choose, act, pose, look, feel, sfx, sip, after, liven, fadeIn, fadeOut, dip, seat, rise, roam, watch, rack, unrack, onTable, key, forever, bed } from './lib.js';
import { SPOTS } from '../../bowl/lane.js';
import { stroll, gather, along, endure, poker } from './games.js';
import { brawl } from './brawl.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');
const fight = () => import('./gfx/brawl.js');

// Seen from the lanes: the Dude, Walter, then Donny on the wing.
const DUDE = 'seat2', WALT = 'score', DON = bench(-0.55, { to: [0.6, 6.6] });

// The standoff in the lot. Friends face +Z; the car burns behind the nihilists, to the left of frame.
const FIRE = [6.6, 10.6, PI / 2 + 0.3];
const OURS = { walter: [1.6, -0.6, 0], dude: [2.6, -0.9, 0], donny: [0.6, -0.9, 0] };
const THEIRS = { uli: [1.6, 3.0, PI], kiefer: [2.6, 3.3, PI], franz: [0.6, 3.3, PI] };
const RING = [0.6, 1.8], RINGYAW = 0.8;

function blaze(g) {
  const p = { x: FIRE[0], y: 0, z: FIRE[1], ry: FIRE[2] };
  g.vars.fire = FIRE;
  // few lights are drawn at once, so one warm and one cool source do the work
  g.effect('blaze', 'blaze', p, { light: false });
  g.effect('f1', 'bonfire', g.up(p, 0, 1.0, -0.3), { s: 1.4, light: false });
  g.effect('f2', 'fire', g.up(p, 0, 0.9, 1.5), { s: 1.4, light: false });
  g.effect('f3', 'fire', g.up(p, 0, 0.95, -1.8), { s: 1.2, light: false });
  g.effect('glow', 'light', [3.6, 2.4, 6.2], { c: '#ff8a3a', i: 3.2, r: 18, kind: 'fire' });
  g.effect('moon', 'light', [0.5, 3.6, -3.5], { c: '#c8b8c8', i: 1.3, r: 14, kind: 'fill' });
  key(g, 0.3, '#ffc8a0');
  return bed(g, 'fire', 0.35);
}
const CAR = { car: ['@parked', FIRE, { data: { car: 'torino_burnt' }, solid: [1, 2.6, 1.4] }] };

export default {
  lines,
  scenes: [
    {
      id: 'wednesday', title: 'Wednesday, sweetheart', set: 'alley', look: 'night', music: 'lounge', amb: 'alley', gfx, tags: ['noprojector'],
      me: ['dude_final', DUDE, 'sitTable', { hold: 'drink' }],
      cast: {
        walter: [WALT, 'sitTable', { hold: 'beer' }], donny: ['lane1', 'idle'],
        quintana: [[-3.4, 3.6, PI], 'idle', { model: 'quintana_blue' }], liam: [[-4.6, 5.2, 1.2], 'arms', { model: 'liam_blue' }],
        ...crowd({ lanes: [4, -5], seats: ['x11', 'x13', 'x2'], seed: 4 }),
      },
      props: {
        easel: ['@easel', [3.2, 10.6, 0.4], { data: { art: 'schedule', more: { moved: true } }, solid: [0.4, 0.2, 1.5] }],
        bag: ['bag', [1.9, 0.45, 7.9, -2.2]],
      },
      need: ['bag'],
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny'), q = g.a('quintana'), liam = g.a('liam');
        liven(g, { vol: 0.1 });
        // an omen: one pin left standing
        g.mark('pin');
        yield watch(g, 'donny', { lane: 1, force: [10], hold: 0.6, stay: true, shots: { deck: 'pit' } });
        let R = g.state.lanes?.bowl1?.run; if (!R) R = rack(g, 1, [10]);
        const [px, pd] = SPOTS[9], pin = R.P(px, pd, 0.2);
        g.camera(cam(R.P(px - 0.5, pd - 1.8, 0.35), pin, 32, { push: 0.2, sec: 3, dof: 0.6, w: 0.8 }));
        yield 1.6;
        don.place([1.5, 1.2, PI], 'idle');
        yield talk(g, 'pin', { 0: [shot('donny', { a: 0.25, d: 2.6, h: -0.2, size: 1.3, push: 0.12, sec: 3 }), look('donny', [...pin, 0])] });
        don.look(null);

        const C = cover({
          wide: shot(['me', 'walter', 'donny'], { eye: [0.7, 1.4, 4.6], size: 1.5, drop: 0.3 }),
          dude: shot('me', { eye: [0.9, 1.3, 5.8], size: 0.95 }), 'dude!': shot('me', { eye: [1.0, 1.28, 6.0], size: 0.62 }),
          walter: shot('walter', { eye: [0.8, 1.32, 5.8], size: 0.95 }), 'walter!': shot('walter', { eye: [0.7, 1.3, 6.0], size: 0.62 }),
          donny: shot('donny', { eye: [0.9, 1.3, 6.2], size: 0.9 }),
        });
        const two = shot(['me', 'walter'], { eye: [0.85, 1.35, 5.0], size: 1.3, drop: 0.28 });
        unrack(g, 1);
        don.place([1.6, 4.2, 0], 'idle');
        g.mark('war');
        g.camera(two);
        yield poker(g, {
          say: part(g, 'war', 0, 2), goal: 'Look interested in Walter’s war stories', label: 'Look interested', slip: 'Eyes glazed over', good: 'Rapt attention', ok: 'Seemed to listen',
          plan: { 0: [two, () => don.walk([[1.9, 5.6], [1.6, 6.0]], { speed: 0.5 }), act('walter', 'point')], 1: [C.walter, act('walter', 'nod')] },
          onMove: (g, x) => { me.tilt[1] = x * 0.03; },
        });
        yield talk(g, part(g, 'war', 2), {
          0: [() => { seat(don, DON, 'sitForward'); }, C.wide, look('donny', 'walter')],
          1: [C.walter, look('walter', 'none')],
        });
        wal.look(null); don.look(null);

        // one last frame
        g.mark('frame');
        me.hold(null); g.prop('glass', 'drink', onTable(0.3, 0.2));
        rise(me, [1.9, 6.0, PI]);
        yield g.bowl({ lane: 0, frames: 1, goal: 'Finish off the game', back: false, replay: false });
        yield dip(g, () => { g.drop('glass'); seat(me, DUDE, 'sitTable').hold('drink'); g.camera(C.wide); });

        g.mark('rage');
        const QS = at(-1.0, 4.8, 0.8, 7.3), behind = p => at(p[0] + 0.55, p[1] - 0.3, p[0] + 0.1, p[1] + 0.2);
        const Q = shot(['quintana', 'liam'], { eye: [-0.4, 1.4, 7.4], size: 1.5, drop: 0.3, solo: 'quintana' }), Qc = shot('quintana', { eye: [-0.5, 1.45, 6.8], size: 0.8 });
        yield talk(g, part(g, 'rage', 0, 2), {
          rage: () => { q.place(QS, 'strain'); liam.place(behind(QS), 'restrain'); q.fixed = liam.fixed = true; g.setMusic(null); for (const a of [me, wal, don]) a.look('quintana'); },
          0: [Q, sfx('sting', 0.3)],
          1: [Qc, after(-0.6, Q)],
        });
        g.camera(Q);
        yield endure(g, {
          say: part(g, 'rage', 2, 3), goal: 'Sip calmly through the tirade', label: 'Unbothered', verb: 'Sip', how: 'sip calmly', good: 'Utterly unbothered', ok: 'Mildly bothered', every: 1.8,
          plan: { 0: [Q, after(-0.55, two)] },
          onLevel: (g, v, on) => { if (on && !me.once && g.rand() < 0.03) sip('me')(g); },
        });
        yield talk(g, part(g, 'rage', 3), {
          drag: () => {
            const to = [-7, 4.4, QS[2]];
            q.move(to, { sec: 4, ease: 'in' }); liam.move(behind(to), { sec: 4, ease: 'in' });
          },
          0: [cam([-0.4, 1.5, 6.6], [-1.5, 1.3, 4.7], 44, { at2: [-5.5, 1.3, 4.5], sec: 3.5, w: 3 }), after(-0.95, C.wide)],
          1: [() => { q.hide(); liam.hide(); for (const a of [me, wal, don]) a.look(null); }, C['walter!'], after(1.2, sip('walter'))],
        });

        // pack up
        g.mark('pack');
        me.hold(null); rise(me, [-1.6, 6.0, 0]); rise(wal, [0.6, 12.4, -1.8]); rise(don, [1.4, 11.4, -1.8]); wal.hold('bag'); don.hold(null);
        g.setMusic('lounge'); g.camera(null);
        yield roam(g, [
          { at: [0.2, 13.4], label: 'Head out with the guys', r: 1.5, do: () => { me.hold('bag'); } },
          { at: [3.5, 11.5], label: 'Read the revised schedule', opt: true, r: 1.3, do: function* () { yield g.read('Tournament schedule', 'The league office has made an exception. In pen.', { art: (x, w, h) => art.schedule(x, w, h, 1, { moved: true }) }); } },
          { at: [4.25, 4.4], label: 'Admire Jesus’s abandoned ball', opt: true, r: 1.4, do: function* () { me.act('sniff', 1.2); g.toast('Still smells of cologne. And menace.'); yield 1.4; } },
          { at: '$donny', label: 'Check on Donny', opt: true, r: 1.5, do: function* () { g.camera(shot('donny', { from: 'me', a: 0.5, d: 1.8 })); don.feel('warm').act('nod', 1); g.toast('Donny gives you a thumbs up. He seems a little winded.'); yield 2; g.camera(null); } },
        ], { goal: 'Call it a night' });
        yield fadeOut(g, 0.7);
      },
    },
    {
      id: 'fire', title: 'No hostage, no ransom', set: 'lot', look: 'night', amb: 'night', gfx: fight,
      me: ['dude_final', [1.0, -11, 0], 'idle', { hold: 'bag' }],
      cast: {
        walter: [[0, -11, 0], 'idle', { hold: 'bag' }], donny: [[-1.0, -11.2, 0], 'idle'],
        uli: [THEIRS.uli, 'menace', { fixed: true }], kiefer: [THEIRS.kiefer, 'arms', { fixed: true }], franz: [THEIRS.franz, 'idle', { fixed: true }],
      },
      props: { ...CAR, box: ['boombox', [3.6, 3.6, PI + 0.4]] },
      need: ['sword', 'wallet', 'bag', 'cash'],
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny'), uli = g.a('uli'), kie = g.a('kiefer'), fr = g.a('franz');
        const ours = [me, wal, don], theirs = [uli, kie, fr];
        const roar = blaze(g); roar.v = 0.15;
        g.sfx('door', 0.6); fadeIn(g, 0.6);
        g.mark('exit');
        yield stroll(g, {
          path: [[1.0, -10.8], [2.4, -5.5]], with: [['walter', -1.0, 0.1], ['donny', -2.0, -0.3]], goal: 'Head out to the lot', say: 'exit',
          cam: track('me', [-0.6, 1.5, 4.5], [-1.0, 1.4, 0], 40, { yaw: 0.25, k: 3, w: 3.4 }),
          plan: { stop: () => { roar.v = 0.4; g.sfx('fire', 0.8); } },
        });
        const line = () => { me.place(OURS.dude, 'idle'); wal.place(OURS.walter, 'idle'); don.place(OURS.donny, 'idle'); for (const a of ours) { a.fixed = true; a.look(null); } };
        const foes = () => { uli.place(THEIRS.uli, 'menace'); kie.place(THEIRS.kiefer, 'arms'); fr.place(THEIRS.franz, 'idle'); for (const a of theirs) a.look(null); };
        line(); roar.v = 0.35;

        // coverage across the gap
        const WIDE = cam([0.6, 1.6, -5], [2.8, 1.3, 5], 44, { w: 6, dof: 0.15 });
        const FOES = cam([1.0, 1.45, -0.2], [2.0, 1.35, 3.2], 40, { w: 3.6, dof: 0.3, tall: shot('uli', { eye: [1.4, 1.6, 0.8], size: 1.2 }) });
        const PALS = cam([1.7, 1.45, 2.6], [1.6, 1.35, -0.8], 40, { w: 3.4, dof: 0.3, tall: shot('walter', { eye: [1.7, 1.6, 1.6], size: 1.2 }) });
        const o1 = (id, x, s = 0.95) => shot(id, { eye: [x + (1.6 - x) * 0.5, 1.62, 1.6], size: s });
        const t1 = (id, x, s = 0.95) => shot(id, { eye: [x + (1.6 - x) * 0.5 - 0.2, 1.6, 1.0], size: s });
        const C = cover({
          wide: PALS,
          dude: o1('me', 2.6), 'dude!': o1('me', 2.6, 0.65), walter: o1('walter', 1.6), 'walter!': o1('walter', 1.6, 0.65), donny: o1('donny', 0.6),
          uli: t1('uli', 1.6), 'uli!': t1('uli', 1.6, 0.65), kiefer: t1('kiefer', 2.6), 'kiefer!': t1('kiefer', 2.6, 0.65), franz: t1('franz', 0.6), 'franz!': t1('franz', 0.6, 0.65),
        }, { noOpen: true, every: 99 });
        const hush = shot(['walter', 'donny'], { eye: [1.3, 1.62, 1.6], size: 1.0, drop: 0.12 });
        const huddle = () => { const c = [1.6, 4.0]; uli.walk(at(1.6, 4.5, ...c), { speed: 1.4, face: c }); kie.walk(at(2.1, 3.8, ...c), { speed: 1.4, face: c }); fr.walk(at(1.1, 3.8, ...c), { speed: 1.4, face: c }); for (const a of theirs) a.pose('idle'); };
        const unhuddle = function* () { g.camera(FOES); uli.walk(THEIRS.uli, { speed: 1.6, face: PI, then: 'menace' }); kie.walk(THEIRS.kiefer, { speed: 1.6, face: PI }); yield fr.walk(THEIRS.franz, { speed: 1.6, face: PI }); foes(); };

        g.camera(cam([1.0, 1.6, -3.5], [3.5, 1.4, 8], 40, { to: [0.6, 1.6, -5], at2: [2.8, 1.3, 5], sec: 4, w: 6, dof: 0.15 }));
        g.setMusic('techno');
        yield 2.2;
        yield talk(g, 'fire', { 0: [C.dude, feel('me', 'weary')] });

        g.mark('demand');
        yield talk(g, 'demand', {
          cover: C,
          0: [FOES, act('uli', 'point')],
          1: C.kiefer, 2: C.franz,
          3: [C.dude, act('me', 'shrug')],
          huddle: function* () { huddle(); g.camera(FOES); yield 1.2; },
          4: [hush, pose('donny', 'whisper'), look('donny', 'walter')],
          5: [hush, pose('donny', 'idle'), look('walter', 'none')],
          end: look(['donny', 'walter'], null),
        });
        yield unhuddle();

        g.mark('rules');
        yield talk(g, part(g, 'rules', 0, 2), {
          cover: C,
          0: [C.uli, act('uli', 'fist')],
          1: [() => { wal.hold(null); g.prop('wbag', 'bag', [2.0, -0.5, 0.3]); wal.walk([1.6, 0.2, 0], { speed: 1.5, face: 0 }); }, shot('walter', { eye: [1.8, 1.5, 2.4], size: 1.2, follow: true }), act('walter', 'point')],
        });
        wal.arrive();
        g.camera(FOES);
        yield along(g, {
          kind: 'steady', say: part(g, 'rules', 2), goal: 'Keep Donny steady while they bicker', verb: 'Steady', label: 'Reassure Donny', how: 'reassure Donny', every: 2.2, great: 'Hang in there', good: 'It’s okay', bad: 'Donny gulps',
          plan: { 0: [C.kiefer, act('kiefer', 'shrug')], 1: C.franz, 2: [C['uli!'], act('uli', 'jump')], 3: [shot('walter', { eye: [1.9, 1.4, 2.3], size: 0.8 }), pose('walter', 'rant')] },
          onBeat: (g, i, q) => { if (q) { me.act('nod', 0.9); don.feel('anxious'); } },
          onMiss: () => { don.act('flinch', 0.8); don.feel('fear'); },
        });
        don.feel(null);
        wal.pose('idle');
        yield talk(g, 'empty', {
          cover: C,
          0: [() => { me.hold(null); g.prop('mbag', 'bag', [3.0, -0.8, -0.4]); }, C.dude, pose('me', 'easy')],
          1: [pose('me', 'idle'), shot('walter', { eye: [1.8, 1.6, 2.4], size: 0.95 }), act('walter', 'point')],
          2: [C.donny, pose('donny', 'nervous'), look('donny', 'walter')],
          3: [() => wal.place(OURS.walter, 'idle'), hush, look('walter', 'donny')],
          end: [look(['donny', 'walter'], null), pose('donny', 'idle')],
        });

        g.mark('offer');
        yield talk(g, 'offer', {
          huddle2: function* () { huddle(); g.camera(FOES); g.sfx('murmur', 0.4); yield 2.2; yield unhuddle(); },
          0: FOES, 1: [C['walter!'], pose('walter', 'arms')],
        });
        g.camera(PALS);
        yield choose(g, [['pay', 2, { 0: [C.dude, look('me', 'walter'), act('me', 'shrug')] }, 'Worth every penny'], ['refuse', 0, { 0: [C.dude, act('me', 'fist')] }, 'Backbone, briefly']], { who: 'walter', prompt: 'Pay them off?' });
        me.look(null);
        yield talk(g, part(g, 'count', 0, 2), { 0: C.walter, 1: [C.kiefer, act('kiefer', 'point')] });

        // four dollars and change
        me.hold('wallet').pose('count');
        g.camera(shot('me', { eye: [2.2, 1.7, 1.2], size: 1.1, drop: 0.3 }));
        const items = ['Two singles', 'Two more singles', 'A quarter', 'Another quarter', 'Thirty cents'];
        const purse = (x, w, h, v) => art.wallet(x, w, h, v);
        g.hud.panel = { kind: 'reveal', art: purse, v: 0 };
        yield gather(g, { kind: 'count', items, verb: 'Count', goal: 'Scrape together what you’ve got', how: 'fish out each bit of cash', bad: 'Dropped it',
          onPick: (g, i) => { g.hud.panel = { kind: 'reveal', art: purse, v: [2, 4, 5, 6, 7][i] / 7 }; } });
        yield talk(g, part(g, 'count', 2), {
          0: [() => me.hold('cash').pose('offer'), C.dude],
          1: [C.donny, act('donny', 'offerUp')],
          2: C['walter!'],
        });

        g.mark('charge');
        me.pose('idle').hold(null);
        yield talk(g, 'charge', {
          0: [C['uli!'], () => g.setMusic(null), act('uli', 'fist')],
          1: [C['walter!'], pose('walter', 'idle'), () => { wal.hold('bag'); g.drop('wbag'); }],
          sword: function* () { kie.hold('sword').pose('blade'); g.sfx('clang', 0.6, 1.3); g.camera(shot('kiefer', { eye: [3.6, 1.5, 1.0], size: 1.8, drop: 0.15 })); g.burst('glint', g.up(kie, -0.4, 2.0, 0.4), { n: 6 }); yield 1.0; },
          2: [shot('me', { eye: [3.3, 1.62, 1.3], size: 0.75 }), act('me', 'point'), feel('donny', 'fear'), pose('donny', 'cower')],
          3: [C.walter, act('walter', 'beckon'), () => g.setMusic('brawl')],
        });
        for (const a of [...ours, ...theirs]) a.fixed = false;
        g.camera(WIDE);
        uli.run([1.4, 0.4]); kie.run([2.2, 0.6]); fr.run([3.2, 0.2]); wal.run([1.6, 0.3]);
        yield 0.7; g.sfx('thud', 0.8);

        // the brawl
        g.mark('brawl');
        const [rx, rz] = RING, R = { x: rx, y: 0, z: rz, ry: RINGYAW }, inRing = (dx, dz) => { const q = g.rel(R, dx, dz); return [q.x, q.z]; };
        const w1 = inRing(-3.4, 5.0), w2 = inRing(-4.1, 5.3), k1 = inRing(3.4, 5.4), d1 = inRing(-5.0, 2.6);
        yield dip(g, () => {
          g.setMusic('brawl'); g.drop('mbag'); g.drop('wbag'); g.p('box').hide();
          me.place([...inRing(-1.3, 0), RINGYAW + PI / 2], 'idle').hold(null);
          fr.place([...inRing(1.3, 0), RINGYAW - PI / 2], 'karate');
          wal.place(at(...w1, ...w2), 'grapple').hold(null); uli.place(at(...w2, ...w1), 'grapple');
          kie.hold(null).place([...k1, -2], 'lie');
          don.place(at(...d1, rx, rz), 'cower').feel('fear');
          // firelight from behind on one side, a softer bounce from the camera side
          Object.assign(g.fx.glow, { p: g.up(R, 1.8, 2.6, 3.2), i: 3.4, r: 14 });
          Object.assign(g.fx.moon, { p: g.up(R, -2.6, 3.0, -3.0), i: 1.5, r: 12 });
          key(g, 0);
        }, 0.2);
        const scuffle = forever(g, function* () {
          yield 1.2 + g.rand(); wal.act('punch', 0.8); g.sfx('punch', 0.2, 0.9);
          yield 1.0; uli.act('shove', 0.9); g.sfx('thud', 0.2);
          yield 1.5;
        });
        let bit = false;
        yield brawl(g, {
          foe: 'franz', at: RING, arena: 3.8, yaw: RINGYAW, goal: 'Fend off Franz with your ball bag',
          lines: { start: 'b1', hurt: 'b2', swing: 'b3', dodge: 'b4', ally: 'b5', tired: 'b6' },
          each: (dt, g, S) => {
            // somewhere off to the side, Walter bites an ear
            if (!bit && (S.heat > 0.3 || S.t > 14)) { bit = true; g.sfx('squeal', 0.5, 0.9); g.sfx('crunch', 0.3); g.toast('Somewhere behind you, Walter has found an ear'); }
            if (S.t > 20 && don.anim === 'cower') { don.pose('clutch').feel('pain'); }
          },
        });
        scuffle.stop();
        g.quiet();

        // and then, suddenly, quiet
        g.setMusic(null); roar.v = 0.12; g.setAmb('none');
        me.pose('winded'); fr.pose('doubled');
        me.face(RINGYAW + PI + 0.9, true);
        g.camera(shot('me', { yaw: RINGYAW + PI + 0.4, d: 2.6, h: 0.0, size: 1.4, push: 0.12, sec: 3 }));
        yield 2.0;
        yield fadeOut(g, 0.5);
      },
    },
    {
      id: 'down', title: 'Casualty', set: 'lot', look: 'night', amb: 'night', gfx: fight,
      me: ['dude_final', [-1.0, -4.5, -1.6], 'winded'],
      cast: {
        walter: [at(-5.5, -2.5, -10.0, -5.5), 'idle'], donny: [[-10.0, -5.5, -PI / 2 + 0.3], 'lie', { eyes: true }],
        uli: [[14, 12, 1.6], 'idle', { hidden: true }], kiefer: [[15, 12.5, 1.6], 'idle', { hidden: true }], franz: [[13, 13, 1.6], 'idle', { hidden: true }],
      },
      props: { ...CAR, bag: ['bag', [-0.2, -3.8, 1.0]], wbag: ['bag', [-5.0, -1.6, 2.0]] }, need: ['handset'],
      *run(g) {
        const me = g.me, wal = g.a('walter'), don = g.a('donny');
        const roar = blaze(g); roar.v = 0.1; g.vars.fireK = 0.6;
        g.fx.glow.i = 2.0; g.fx.glow.p = [4, 2.4, 8];
        g.grade.sat = 0.85;
        Object.assign(g.fx.moon, { p: [-10.5, 3.0, -2.5], i: 1.2, r: 11 });
        g.effect('soft', 'light', [-8.5, 2.4, -8.5], { c: '#ffb0d0', i: 0.8, r: 9, kind: 'fill' });
        key(g, 0.25, '#e0d8e8');
        // the nihilists limp away
        const off = ['uli', 'kiefer', 'franz'].map((id, i) => { const a = g.a(id); a.show().place([8 + i, 6 - i * 0.8, 1.6]); a.gait = i ? 'limp' : 'stagger'; a.walk([22, 14 + i * 0.3], { speed: 1.6 }); return a; });

        // Donny lies with his head to the east. Walter kneels on the wall side (Donny's right), the Dude beyond his head.
        const D = g.pos(don), W0 = g.rel(D, -0.42, -0.12, PI / 2);
        const kneelAt = g.rel(D, -0.7, -0.35, PI / 2), meAt = g.rel(D, -0.45, -1.2, 0.45);
        g.camera(cam([-6.5, 1.7, -0.5], [-9.5, 1.1, -7], 46, { w: 6, dof: 0.2, push: 0.08, sec: 3 }));
        fadeIn(g, 1.0); yield 1.5;
        g.mark('down');
        yield talk(g, part(g, 'down', 0, 1), { 0: [() => wal.face(-2.6, true), shot('walter', { yaw: -2.3, d: 2.2, h: -0.1, size: 1.0 })] });

        // get to him
        me.pose('idle'); wal.walk(kneelAt, { speed: 2.4, then: 'kneelBy' }); wal.v.reach = 1;
        g.camera(null);
        yield g.go(meAt, 'Get to Donny', { r: 1.8 });
        const pair = shot(['walter', 'me'], { eye: g.up(D, 1.4, 1.05, -0.5), size: 0.85, drop: 0.1, w: 1.2, solo: 'walter' });
        const W = shot('walter', { eye: g.up(D, 1.6, 1.0, 0.2), size: 0.7 }), M = shot('me', { eye: g.up(D, 0.8, 1.0, 0.3), size: 0.7 });
        const over = cam(g.up(D, 0.9, 1.9, 1.3), g.up(D, -0.1, 0.3, -0.6), 46, { w: 2.4, dof: 0.3 });
        yield talk(g, part(g, 'down', 1, 4), {
          run: () => { for (const a of off) a.hide(); seat(wal, kneelAt, 'kneelBy'); seat(me, meAt, 'kneelBy'); me.feel('fear'); },
          0: [over, look('me', 'donny')],
          1: [W, look('walter', 'donny')],
          2: [() => { wal.v.up = 1; wal.v.reach = 0; me.v.up = 1; wal.look('me'); me.look('walter'); }, pair, after(-0.75, M)],
        });

        g.mark('call');
        me.v = {}; rise(me, g.rel(D, 0.3, -2.0, 0)); me.face('phone', true); me.look(null);
        wal.v.up = 0; wal.v.reach = 1; wal.look('donny');
        g.setMusic('sorrow');
        yield g.go('phone', 'Call an ambulance from the payphone', { r: 2.2 });
        me.place('phone@0.1,-0.3,-1.2', 'idle'); me.hold('handset').pose('phone'); g.sfx('click', 0.5);
        g.camera(shot('me', { a: -0.5, d: 2.0, size: 1.0 }));
        yield g.press('Dial for help', { verb: 'Dial', sfx: 'dial' });
        yield 1.2;

        // Walter stays with him
        yield dip(g, () => {
          seat(don, D, 'lieHeld'); don.shut(); wal.v = {}; seat(wal, W0, 'kneelCradle'); g.vars.cradle = ['walter', 'donny']; wal.look('donny').feel('grief');
          me.hide(); g.camera(cam(g.up(W0, -0.6, 1.2, 2.2), g.up(W0, -0.05, 0.5, 0.3), 38, { w: 1.9, push: 0.1, sec: 8, dof: 0.5 }));
        }, 0.5);
        yield talk(g, part(g, 'down', 4), { go: () => {}, 0: after(-0.5, cam(g.up(W0, -0.4, 1.05, 1.5), g.up(W0, 0.15, 0.6, 0.25), 36, { w: 1.2, dof: 0.6 })) });
        // rise away over the lot, the starbursts beyond
        g.camera(cam([-9.5, 3.0, -1.5], [-10, 0.6, -6], 46, { to: [-8, 7.5, 7], at2: [-11, 2.0, -10], sec: 8, dof: 0 }));
        g.loop('siren', 0.08); yield 5;
        yield fadeOut(g, 2.5);
      },
    },
  ],
};
