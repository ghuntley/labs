// 12. Nice Marmot
import lines from './lines/marmot.js';
import { say, talk, pick, act, pose, look, idle, extra, single, pair, rel, named, cam, bed, fadeIn, fadeOut, hush, lerp, PI } from './lib.js';
import { stir, soothe, fend } from './play.js';

const gfx = () => import('./gfx/marmot.js');

export default {
  lines,
  scenes: [
    {
      id: 'counter', title: 'The coffee shop', set: 'diner', look: 'day', inside: 'day', amb: 'diner', gfx,
      opts: { ins: { bake: [1.05, 0.95, 0.85], bakeI: 1.2, lampI: 0.5, lamp: [1.0, 0.8, 0.6], sun: 1.1, amb: 0.16, con: 1.1, tint: [1.04, 1.0, 0.95] }, viewGain: 0.9 },
      me: ['dude_yellow', 'stool2', 'sit'],
      cast: {
        walter: ['stool1', 'sit'], waitress: ['serve3', 'work', { fixed: true }],
        x1: extra('patron', 'stool4', 'sit'), x2: extra('patron2', 'x1', 'sit'), x3: extra('bowler', 'x2', 'sit'), x4: extra('bowler2', 'x3', 'sit'), x5: extra('man2', 'x5', 'sitRead'),
      },
      props: { cup1: ['coffee', [0.4, 1.04, -1.78, 0]], cup2: ['coffee', [-0.36, 1.04, -1.7, 0]], spoon: ['late_spoon', [-0.36, 1.07, -1.7, 0]] },
      cam: 'counter',
      cams: {
        counter: { pos: [0.75, 1.6, -3.3], at: [0, 1.42, -1.25], fov: 30, dof: 0.35 },
        walter: { pos: [0.2, 1.6, -3.0], at: [0.45, 1.5, -1.25], fov: 25, dof: 0.6 },
        dude: { pos: [-0.2, 1.6, -3.0], at: [-0.45, 1.5, -1.25], fov: 25, dof: 0.6 },
        cups: { pos: [-0.05, 1.5, -2.35], at: [-0.38, 1.1, -1.68], fov: 40, dof: 0.6 },
      },
      *run(g) {
        const me = g.me, walter = g.a('walter'), wt = g.a('waitress'), spoon = g.p('spoon');
        const crowd = ['x1', 'x2', 'x3', 'x4', 'x5'];
        idle(g, crowd, ['drink', 'eat', 'nod'], 3);
        const stare = on => crowd.forEach(id => g.a(id).look(on ? 'walter' : null));
        g.camera(named(g, 'wide', { push: 0.12, sec: 5 }));
        yield 2.2;
        g.mark('stir');
        const c = g.p('cup2');
        // the cup in the Dude's own frame; he faces -Z
        me.v.at = [me.x - c.x, c.y - me.y, me.z - c.z]; me.v.a = 0;
        g.camera('cups'); me.overlay('late_stir');
        g.after(1, () => g.say('stir'));
        yield stir(g, { goal: 'Stir your coffee', label: 'Stir', onStir(g, a) { me.v.a = a; spoon.x = c.x - Math.cos(a) * 0.015; spoon.z = c.z - Math.sin(a) * 0.015; spoon.rz = -0.2 + Math.cos(a) * 0.1; spoon.rx = 0.3 + Math.sin(a) * 0.1; } });
        yield hush(g, 4);
        me.overlay(null); spoon.hide(); g.camera('counter');
        yield 1.2;
        g.mark('toe');
        yield talk(g, 'toe', {
          0: ['counter', act('walter', 'laughOnce')], 1: ['dude', look('me', 'walter')], 2: ['walter', act('walter', 'shrug')], 3: ['counter', act('me', 'point')],
          4: ['walter', act('walter', 'shrug')], 5: 'dude', 6: [named(g, 'counter', { fov: [30, 25], sec: 5 }), () => { walter.face(PI + 0.7); walter.look('me'); }],
        });
        yield pick(g, [['ask', 2, { 0: 'dude', 1: ['walter', act('walter', 'no')] }], ['pass', 1, { 0: ['counter', act('me', 'no')] }]], { who: 'walter' });
        g.mark('rant');
        g.camera('counter');
        const sootheWalter = (block, goal, plan) => soothe(g, {
          say: block, speak: g => say(g, block, plan, { now: true }), goal, verb: 'Shush', label: 'Walter’s volume', now: 'Shush him!', good: 'Easy, Walter', bad: 'People are staring', every: 2.4,
          onSurge() { walter.act(g.rand() < 0.5 ? 'fist' : 'point', 1.2); walter.pose('sitAngry'); },
          onCalm() { me.act('no', 0.8); walter.pose('sit'); stare(false); },
          onBoil() { stare(true); g.sfx('murmur', 0.5); g.shake(0.15); },
          onLevel(g, v) { g.vars.heat = v; },
        });
        yield sootheWalter('rant', 'Keep Walter’s voice down', { 0: 'counter', 1: 'dude', 2: cam([-1.9, 1.55, -2.9], [0.2, 1.45, -1.25], 30, { dof: 0.4 }) });
        walter.pose('sit');
        yield talk(g, 'victim', {
          0: ['dude', act('me', 'shrug')],
          slam() { walter.act('slam', 1); g.sfx('slam'); g.sfx('clink'); g.shake(0.5); g.burst('coffee', 'cup1', { n: 16, dy: 0.1, s: 0.6 }); stare(true); g.camera(named(g, 'walter', { fov: [24, 19], sec: 0.3 })); },
        });
        wt.pose('idle'); yield 0.6;
        g.camera('along');
        yield wt.walk([-0.2, -2.9, 0.2], { speed: 2.2, direct: true });
        wt.face(0.1).pose('hips'); walter.face(PI); walter.look('waitress'); me.look('waitress');
        g.mark('waitress');
        g.effect('wfill', 'light', [-1.0, 2.2, -1.6], { c: '#fff0dc', i: 0.3, r: 4, kind: 'fill' });
        const wcam = cam([-1.3, 1.65, -1.0], [-0.15, 1.55, -2.9], 22, { dof: 0.6 }), wrev = cam([-0.9, 1.7, -3.4], [0.4, 1.5, -1.2], 38, { dof: 0.5 });
        yield talk(g, 'waitress', { 0: wcam, 1: [wrev, act('walter', 'point')] });
        yield pick(g, [['calm1', 2, { 0: ['counter', act('me', 'shrug')] }], ['calm2', 1, { 0: ['dude', act('me', 'shrug')] }]], { who: 'walter', sec: 8 });
        g.camera('counter');
        yield sootheWalter('rant2', 'This is not working. Try anyway', { 0: wcam, 1: named(g, 'counter', { fov: [30, 25], sec: 8 }) });
        stare(true);
        g.mark('leave'); g.effect('wfill', null);
        yield talk(g, 'leave', {
          0: ['dude', act('me', 'headshake')],
          *leave() {
            me.look(null).stand('stool2@-0.3,-0.8'); g.camera(cam([-2.3, 1.6, -2.9], [2.5, 1.35, -0.6], 40));
            me.walk([[1.5, 0.3], 'exit', 'door'], { speed: 1.6 }); walter.face(2.2).look('me'); yield 1.3;
          },
          1: act('walter', 'wave', 2),
        });
        yield 1; me.hide(); g.sfx('door', 0.6); g.sfx('bell', 0.4);
        walter.face(PI).look('none'); stare(false); wt.walk('serve3', { then: 'work', direct: true });
        g.camera(cam([0.45, 1.6, -3.3], [0.3, 1.45, -1.2], 36, { fov: [38, 30], sec: 9 }));
        yield talk(g, 'stay', { 0: act('walter', 'fist'), 1: pose('walter', 'sitSlouch') });
        g.p('cup1').hide(); walter.hold('coffee').act('drink', 1.6); g.after(0.7, () => g.sfx('sip'));
        yield 2.2; yield fadeOut(g);
      },
    },
    {
      id: 'bath', title: 'A relaxing bath', set: 'bungalow', look: 'night', inside: 'candle', amb: 'bath', tags: ['candles', 'bubbles', 'holes'], gfx,
      opts: { ins: { bake: [0.3, 0.36, 0.6], bakeI: 0.15, lampI: 0.26, lamp: [1.0, 0.62, 0.36], amb: 0.03, exp: 0.85, con: 1.18, sat: 0.85 } },
      me: ['dude_bath', 'tub', 'bath', { eyes: true, fixed: true }],
      cast: { uli: ['mid', 'idle', { hidden: true }], kiefer: ['mid', 'idle', { hidden: true }], franz: ['mid', 'idle', { hidden: true }], ferret: ['mid', 'held', { hidden: true }] },
      need: ['late_deck', 'late_candles'],
      *run(g) {
        const me = g.me, uli = g.a('uli'), ki = g.a('kiefer'), fr = g.a('franz'), fe = g.a('ferret'), tub = g.pos('tub');
        const gang = [uli, ki, fr];
        // which side of the tub is open
        const side = g.pos('tubside'), cs = Math.cos(tub.ry), sn = Math.sin(tub.ry);
        const sd = Math.sign((side.x - tub.x) * cs - (side.z - tub.z) * sn) || 1;
        const T = (dx, dy, dz) => g.up(tub, dx * sd, dy, dz);
        const at = (dx, dz, ry = 0) => { const [x, y, z] = T(dx, 0, dz); return { x, y, z, ry: tub.ry + ry * sd }; };
        const real = g.has('entry'), L = real ? 1.3 : 0.8; // how far the tub runs ahead
        g.vars.tub = { ...tub, sd, L, real };
        if (real) g.prop('deck', 'late_deck', at(0.42, 0.95, PI / 2 + 0.2), { dy: 0.44 });
        else {
          g.prop('deck', 'late_deck', at(-0.1, 1.05, PI), { dy: 0.5 }); g.prop('candles', 'late_candles', at(-0.3, 1.0), { dy: 0.5 }); g.prop('candles2', 'late_candles', at(-0.42, -0.5, 1), { dy: 0.52 });
          g.effect('candle', 'light', T(0.2, 1.1, 0.7), { c: '#ffa850', i: 0.5, r: 4, kind: 'candle' });
        }
        g.effect('steam', 'steam', T(0, 0.5, 0.8), { s: 0.35 });
        bed(g, 'whale', 0.5);
        const face = cam(T(0.6, 1.0, 1.0), T(0, 0.7, -0.25), 32, { dof: 0.6 });
        const high = cam(T(0.75, 2.0, 1.25), T(0, 0.45, 0.1), 55);
        g.camera(real ? cam(T(0.95, 0.7, 1.2), T(0.42, 0.48, 0.95), 40, { dof: 0.7, to: T(1.0, 0.85, 1.0), sec: 4 }) : cam(T(0.25, 0.75, 0.45), T(-0.1, 0.55, 1.05), 40, { dof: 0.8, to: T(0.3, 0.8, 0.3), sec: 4 }));
        fadeIn(g, 1.5); yield 3;
        g.camera(cam(T(0.7, 1.0, 1.3), T(0, 0.68, -0.15), 34, { to: T(0.55, 0.95, 0.95), sec: 14, dof: 0.5 }));
        yield 1.5; g.sfx('beep', 0.5);
        g.mark('message');
        yield talk(g, 'message', { 1: () => { me.shut(false); }, 2: [face, act('me', 'nod')], 3: () => { me.shut(true); g.after(3.5, () => { if (g.talking) g.skipTalk = true; }); } });
        // the door goes in
        g.sfx('crash'); g.sfx('slam'); g.shake(0.6); bed(g, 'whale', 0); g.setMusic('tension'); me.shut(false).act('flinch', 1);
        const spots = ['tubside', 'tubside2', 'tubside3'];
        gang.forEach((a, i) => { a.place(`hall@${(i - 1) * 0.3},${-1.6 - i * 0.8}`).show(); a.fixed = false; });
        g.camera('doorway'); yield 0.8;
        const walks = gang.map((a, i) => a.walk(['hall', 'bathdoor', spots[i]], { speed: 1.7, face: 'me' }));
        yield 1.6;
        yield talk(g, 'intrude', { 0: face });
        g.camera('doorway');
        yield g.till(() => walks.every(w => w.done), 5);
        gang.forEach((a, i) => { a.place(spots[i]).face('me', true); });
        g.sfx('switch'); g.setInside({ bake: [0.9, 0.9, 1], bakeI: 0.9, lampI: 0.9, lamp: [1, 0.92, 0.8], amb: 0.14, exp: 0.95, con: 1.12 });
        g.effect('bulb', 'light', T(0.9, 2.3, 0.3), { c: '#fff0dc', i: 0.45, r: 6 });
        g.mark('ferret');
        // the ferret, held up
        const [hx, hy, hz] = g.up(ki, 0, 1.2, 0.45); fe.place({ x: hx, y: hy, z: hz, ry: ki.ry + 1.4 }, 'held').show();
        ki.pose('late_present'); g.vars.unseen = ['uli', 'franz'];
        g.camera(cam(g.up(ki, 0.4, 1.5, 1.5), g.up(ki, 0, 1.4, 0.3), 42, { dof: 0.6 }));
        g.sfx('squeal', 0.4, 1.3); yield 1.8;
        yield talk(g, 'marmot', { 0: face });
        ki.pose('idle').act('toss', 0.8); fe.pose('flail'); g.setMusic('brawl'); g.vars.unseen = null;
        g.camera(high);
        yield fe.move(at(0, 0.6, PI), { sec: 0.5, arc: 0.4, dy: 0.55 });
        g.sfx('splashbig'); g.sfx('squeal', 0.8, 1.2); g.burst('splash', T(0, 0.5, 0.4), { n: 30, s: 1 }); g.burst('bubbles', T(0, 0.5, 0.3), { n: 12, s: 1 }); g.shake(0.5);
        fe.pose('flail'); g.vars.foam = 1;
        g.say('splash');
        g.mark('fend');
        // From the open side, looking across the tub, its foot lies on screen left when sd > 0.
        const arena = cam(T(1.35, 1.9, 0.45), T(0.2, 0.4, 0.45), 54, { dof: 0 });
        const lr = sd > 0 ? -1 : 1, fy = 0.56;
        const home = at(0, L, PI), mid = 0.6;
        const from = d => (d === 'up' ? at(-0.28, mid + 0.1, PI / 2) : at(0.08, mid + (d === 'right' ? lr : -lr) * 0.6, (d === 'right' ? lr : -lr) > 0 ? PI : 0));
        const put = (p, dy = fy) => { fe.b.x = p.x; fe.b.y = tub.y + dy; fe.b.z = p.z; fe.b.ry = p.ry; };
        const lines3 = ['fend1', 'fend2', 'fend3'];
        let splashT = 0;
        g.camera(arena); gang.forEach(a => a.pose('menace')); g.vars.unseen = ['uli', 'kiefer', 'franz'];
        me.pose('bathFlail'); me.v.k = 0; me.v.s = 0; g.p('deck').hide();
        const r = yield fend(g, {
          goal: 'Fend off the marmot', label: 'Splash it away', what: 'marmot', verb: 'Splash', warnSfx: 'squeal', great: 'Splashed!', good: 'Back off', bad: 'Nibbled', any: false,
          onWarn(g, d, i) { if (i % 2 === 1 && lines3[(i - 1) / 2]) { g.say(lines3[(i - 1) / 2], { drop: true }); gang[(i >> 1) % 3].act('point', 1.2); } put(from(d)); g.burst('splash', [fe.x, fe.y, fe.z], { n: 8, s: 0.5 }); },
          onWind(g, d, u) { const a = from(d), b = at(0, 0.25); put({ x: lerp(a.x, b.x, u * 0.8), z: lerp(a.z, b.z, u * 0.8), ry: Math.atan2(b.x - a.x, b.z - a.z) }, fy + Math.abs(Math.sin(u * 12)) * 0.08); },
          onSwing(g, d) {
            const p = d === 'any' ? at(0, mid) : from(d); g.sfx('splash', 0.6, 0.9 + g.rand() * 0.3); g.burst('splash', [p.x, tub.y + 0.5, p.z], { n: 16, s: 0.7 });
            me.v.s = d === 'up' ? -sd : 0; g.over(0.4, u => { me.v.k = Math.sin(u * PI); }, 'linear');
          },
          onBlock(g, d) { g.sfx('squeal', 0.6, 1.5); g.freeze(50); fe.move(home, { sec: 0.35, arc: 0.35, dy: fy }); g.burst('bubbles', [fe.x, fe.y, fe.z], { n: 6, s: 0.8 }); },
          onStruck() { g.sfx('splashbig', 0.6); me.act('flinch', 0.8); g.burst('splash', T(0, 0.6, 0.1), { n: 24, s: 0.8 }); fe.move(home, { sec: 0.4, arc: 0.2, dy: fy }); },
          each(dt) { if ((splashT -= dt) <= 0) { splashT = 0.4; g.burst('splash', [fe.x, fe.y, fe.z], { n: 3, s: 0.4 }); } },
        });
        me.pose('bath'); g.flags.fended = r.hits; g.p('deck').show();
        for (const b of lines3) g.block(b);
        yield hush(g, 3);
        g.vars.unseen = null; g.camera(high); fr.act('pick', 0.8); yield 0.4; fe.hide(); g.vars.foam = 0.3; g.setMusic(null);
        g.mark('threat');
        gang.forEach(a => a.pose('idle')); uli.pose('menace');
        // seen from down in the water, one intruder at a time
        const low = (who, o = {}) => [() => { g.vars.unseen = gang.map(a => a.id).filter(i => i !== who).concat('me'); }, single(who, { from: 'me', a: 0.15, d: 1.4, h: -0.6, fov: 46, free: true, ...o })];
        yield talk(g, 'threat', {
          0: low('kiefer'), 1: [...low('franz'), pose('franz', 'menace')], 2: [...low('uli'), () => { uli.pose('lean'); g.shake(0.3); }], 3: [...low('uli', { a: -0.2, d: 1.15, h: -0.45, fov: 42, push: 0.25 }), pose('uli', 'menace')],
          4: [() => { g.vars.unseen = null; }, face], 5: [...low('uli'), act('uli', 'fist')],
        });
        // and out
        g.vars.unseen = null;
        gang.forEach((a, i) => { a.pose('idle'); a.walk(['bathdoor', 'hall', `mid@${i - 1},0`], { speed: 1.8 }); });
        yield 1.2; g.sfx('switch'); g.effect('bulb', null); g.setInside({});
        g.camera('doorway');
        yield talk(g, 'exit', { 1: () => { g.sfx('smash', 0.7); g.after(0.8, () => g.sfx('glass', 0.6)); } });
        g.sfx('slam', 0.7); gang.forEach(a => a.hide());
        g.effect('steam', null); g.camera(face); g.vars.foam = 0; yield 1.8; g.sfx('drip'); yield 1; yield fadeOut(g, 1);
      },
    },
    {
      id: 'impound', title: 'The impound lot', set: 'impound', look: 'haze', amb: 'city', music: null,
      opts: { look: { fog: 0.0026, smog: 0.6, sunI: 3.6 } },
      me: ['dude_shades', 'start'], cast: { lotcop: ['cop', 'idle', { hold: 'clipboard' }] },
      props: { car: ['torino_wreck', 'car', { solid: [1, 2.6, 1.3] }] }, need: ['late_mirror'],
      *run(g) {
        const me = g.me, cop = g.a('lotcop'), car = g.p('car');
        g.camera(cam([-6, 7, 10], [6, 0, -8], 45, { to: [-3, 5.5, 5], sec: 7 }));
        cop.walk([0, 12, PI], { speed: 1.3 }); me.walk([1.2, 13, PI], { speed: 1.3 });
        const t = g.say('lot');
        yield 5;
        g.camera((dt, g) => ({ pos: [g.me.x + 1.5, 1.6, g.me.z - 4.5], at: [g.me.x - 0.5, 1.4, g.me.z], fov: 40, dof: 0.4 }));
        cop.walk([0.5, -2, PI], { speed: 1.2 }); me.walk([1.6, -1, PI], { speed: 1.2 });
        yield g.till(() => t.done, 20);
        me.stop(); cop.walk('copside', { speed: 1.4 });
        g.mark('find');
        yield g.explore([
          { at: 'carside', label: 'Check on your car', r: 2.6 },
          { at: 'find1', label: 'Look at the flattened car', say: 'find1', opt: true },
          { at: 'find2', label: 'Peek under the cover', say: 'find2', opt: true },
        ], { goal: 'Go to your car' });
        me.place('carside'); cop.place('copside'); me.face(car, true); cop.face('me', true);
        g.mark('case');
        const two = pair('me', 'lotcop', { side: 1, d: 3 });
        yield talk(g, 'case', { 0: [single('me', { a: 0.9, d: 2.2 }), pose('me', 'lean')], 1: [() => { me.pose('idle').face('lotcop'); }, two] });
        cop.hold('late_mirror').act('offerUp', 1.2);
        yield talk(g, 'mirror', { 0: single('lotcop', { from: 'me' }) });
        cop.hold('clipboard'); me.act('shrug');
        yield g.press('Climb in', { cam: two });
        g.sfx('cardoor'); me.board('car', 0); cop.place(g.rel(car, 1.75, -0.3, -PI / 2 + 0.5));
        // the driver's side: look in through the window
        const inCar = rel(g, car, [1.7, 1.2, 0.75], [0.4, 1.1, -0.3], { fov: 40, dof: 0.5 });
        const upAt = rel(g, car, [1.02, 1.05, 0.75], [1.75, 1.52, -0.3], { fov: 34, dof: 0.5 });
        const screen = rel(g, car, [0.75, 1.3, 2.2], [0.42, 1.12, -0.3], { fov: 26, dof: 0.5 });
        g.camera(screen); yield 0.8;
        yield talk(g, 'smell', { 0: [screen, () => { me.act('recoil', 1); g.cue('stink'); }], 1: [upAt, act('lotcop', 'shrug')] });
        yield talk(g, 'leads', { 0: [() => cop.place(g.rel(car, 1.7, -1.0, -PI / 2 - 0.4)), inCar] });
        yield 0.6;
        yield talk(g, 'laugh', { 0: [() => cop.place(g.rel(car, 1.75, -0.3, -PI / 2 + 0.5)), upAt, act('lotcop', 'laughOnce', 2)], 1: [rel(g, car, [4.5, 1.5, 3.5], [0.8, 1.0, 0], { fov: 40, to: [7, 3.5, 6], sec: 8 }), () => { cop.pose('laugh'); g.setMusic('theme'); }] });
        yield 2.5; yield fadeOut(g, 1.2);
      },
    },
  ],
};
