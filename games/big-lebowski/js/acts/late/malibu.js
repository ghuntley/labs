// 18. Stay Out of Malibu
import lines from './lines/malibu.js';
import { K } from './tuning.js';
import { seatCam, roam, talk, pick, act, pose, look, named, ride, shot, cam, bed, fadeIn, fadeOut, hush, lerp, PI, panel, driving, key, react } from './lib.js';
import { soothe } from './play.js';
import * as art from './art.js';

const gfx = () => import('./gfx/malibu.js');

export default {
  lines,
  scenes: [
    {
      id: 'squad', title: 'In the back of the squad car', set: 'cabin', look: 'night', amb: 'car', tags: ['squad'],
      me: ['dude_cardigan', 'rear2', 'sitCar', { mood: 'dazed' }], cast: { cop2: ['driver', 'drive', { look: 'none' }] },
      *run(g) {
        const me = g.me; driving(g, 16, 'coast', { siren: true, fill: 1.6 });
        me.b.ry += 0.45; g.camera(seatCam('me')); fadeIn(g, 1.5); me.tilt[1] = 0.08; yield 1.5;
        g.mark('hum');
        const hums = ['hum1', 'hum2'];
        g.say(hums[0]);
        yield g.rhythm({ goal: 'Mumble along to an old western', verb: 'Hum', bpm: 72, n: K.humNotes, every: 2,
          onNote(g, i, q) { me.act(q ? 'nod' : 'shake', 0.6); if (i === 3) g.say(hums[1]); },
          each() { me.tilt[1] = Math.sin(g.time * 1.9) * 0.07; } });
        g.block('hum2');
        yield hush(g, 6);
        yield talk(g, 'hum3', { 0: [seatCam('me', true), () => { me.tilt[1] = 0; me.act('fist', 1.2); }] });
        yield talk(g, 'cop', { 0: seatCam('cop2') });
        g.camera(seatCam('me')); me.pose('slump'); yield 1.5; yield fadeOut(g);
      },
    },
    {
      id: 'chief', title: 'The chief’s office', set: 'chief', look: 'golden', inside: 'warm', amb: 'office', gfx,
      opts: { sun: [22, 255], ins: { sun: 0.9, bakeI: 1.1, lampI: 1.0, lamp: [1.0, 0.85, 0.65], con: 1.1, sat: 0.95 } },
      me: ['dude_cardigan', 'door', 'idle', { mood: 'dazed' }], cast: { chief: ['chief', 'sitRead', { mood: 'contempt' }], cop2: ['cop', 'push'] },
      props: { mug: ['late_mug', [0.4, 0.775, -0.7, 0.5]] }, need: ['late_card', 'sheet'],
      cams: {
        dude: { pos: [-0.5, 1.25, -1.3], at: [0.1, 1.08, 0.25], fov: 36, dof: 0.6 },
        chief: { pos: [-0.3, 1.3, -0.1], at: [0.05, 1.18, -1.55], fov: 38, dof: 0.6 },
        chiefclose: { pos: [-0.15, 1.25, -0.1], at: [0, 1.2, -1.55], fov: 28, dof: 0.8 },
      },
      *run(g) {
        const me = g.me, ch = g.a('chief'), cop = g.a('cop2'), mug = g.p('mug');
        key(g, 0.3, '#ffe4c4', { r: 5, dist: 1.8, up: 0.8 });
        me.v.top = 0.78;
        g.camera('wide'); g.sfx('door'); cop.place([-1.4, 2.5, 2.4]); cop.act('shove', 0.8);
        me.place([-1.1, 2.0, 2.5]); me.gait = 'stagger'; me.walk([-0.2, 0.8], { speed: 2.4, direct: true }); yield 0.7;
        me.sit('dude', 'sitDesk'); g.sfx('thud', 0.7); g.shake(0.2); cop.hide(); g.sfx('slam', 0.6); me.gait = 'walk';
        g.camera('dude'); yield 1.5;
        g.mark('up');
        yield g.mash({ goal: 'Peel yourself off the desk', verb: 'Sit up', sec: 1.5, done: 'Upright-ish', sfx: 'creak', onFill(g, v) { me.v.k = v; const p = v > 0.85 ? 'slump' : 'sitDesk'; if (me.anim !== p) me.pose(p); } });
        me.pose('sitSlouch'); me.v.k = 0;
        ch.pose('sit').hold('late_card').overlay('offer');
        g.mark('id');
        const B = g.block('id').filter(e => e.k === 'say');
        g.camera('chief');
        yield g.read('Identification', 'Sunny Acres Family Grocers Value Club. Double coupons on Tuesdays.', { art: art.idcard, say: [B[0]] });
        yield talk(g, [B[1], B[2]], { 0: ['dude', act('me', 'point')], 1: ['chief', () => { ch.hold('sheet').overlay('hands'); g.sfx('paper'); g.after(1.2, () => { g.hud.panel = panel('doodle', '', art.doodle); }); }] });
        g.hud.panel = panel('doodle', '', art.doodle); yield 1.2; g.hud.panel = null;
        ch.hold(null).overlay(null); g.camera('chief');
        yield pick(g, [['lawyer', 2, { 0: ['dude', act('me', 'point')] }], ['meek', 1, { 0: ['dude', act('me', 'offerUp')] }]], { who: 'chief' });
        g.mark('charge');
        yield talk(g, 'charge', { 0: ['chief', pose('chief', 'sitRead')], 1: ['dude', pose('me', 'sitAngry')] });
        ch.pose('sit'); me.pose('sitSlouch');
        g.mark('rant');
        g.camera(named(g, 'chief', { fov: [38, 30], sec: 20 }));
        yield g.abide({ say: 'rant', goal: 'Sit through the lecture', verb: 'Stay awake',
          onJab(g, i) { ch.act(i % 2 ? 'point' : 'slam', 1); if (i % 2 === 0) g.sfx('thud', 0.3); if (i === 4) g.camera('dude'); if (i === 6) g.camera(named(g, 'chiefclose', { fov: [28, 23], sec: 6 })); },
          onMove(g, v) { const p = v < 0.35 ? 'slump' : 'sitSlouch'; if (me.anim !== p) me.pose(p); me.shut(v < 0.4); g.grade.mem = (1 - v) * 0.5; } });
        me.shut(false).pose('sit'); g.grade.mem = 0;
        g.camera('chiefclose');
        yield pick(g, [['sorry', 2, { 0: ['dude', act('me', 'shrug')] }], ['yes', 1, { 0: ['dude', act('me', 'nod')] }]], { who: 'chief', sec: 7 });
        // the mug
        g.mark('mug');
        ch.feel('furious'); g.camera('side'); yield 0.8;
        mug.hide(); ch.hold('late_mug').overlay('raise'); g.sfx('warn', 0.5);
        const r = yield react(g, 'Duck', { sec: K.duckSec, goal: 'Here comes the coffee', good: 'Ducked. Sort of', bad: 'Scalded' });
        ch.overlay(null).act('throw', 0.6).hold(null);
        mug.place([0.2, 1.3, -1.1, 0]).show();
        g.slow(0.5, 0.5); yield mug.move([0.1, 1.25, 0.1], { sec: 0.3, arc: 0.15, spin: 8 });
        g.sfx('bonk'); g.sfx('splat'); g.sfx('smash', 0.5); g.shake(0.6); g.freeze(80); g.rumble(0.7, 150);
        g.burst('coffee', [0.1, 1.25, 0.2], { n: r.ok ? 20 : 40 }); g.cue('shatter', [0.1, 1.2, 0.15]); mug.hide();
        me.act('recoil', 0.8);
        yield talk(g, 'mug', { 0: 'dude' });
        me.stand([0.0, 1.1]); yield me.move('floor', { sec: 0.5, ease: 'in' }); me.place('floor', 'lie'); g.sfx('thud'); g.shake(0.3);
        ch.stand('chiefstand'); g.camera('down');
        ch.walk([[1.3, 0.3], 'loom'], { speed: 2.5 }); yield 1.3; ch.place('loom', 'lean');
        yield talk(g, 'out', { 0: [cam([-0.5, 0.4, 1.7], [0.7, 1.45, 1.2], 55, { dof: 0.3 }), act('chief', 'point', 2)] });
        g.camera('down'); yield 1.2; yield fadeOut(g, 0.5);
      },
    },
    {
      id: 'taxi', title: 'The cab ride', set: 'cabin', look: 'sodium', music: 'easy', amb: 'car', tags: ['taxi'],
      me: ['dude_cardigan', 'rear2', 'sitCar', { mood: 'pain' }], cast: { cabbie: ['driver', 'drive'] },
      *run(g) {
        const me = g.me, cb = g.a('cabbie'); driving(g, 18, 'city', { lights: 1.5, fill: 1.5 });
        me.b.ry += 0.45;
        const D = () => seatCam('me'), C = () => seatCam('cabbie');
        g.camera(D()); fadeIn(g, 1); yield 2;
        g.mark('radio');
        const B = g.block('cab').filter(e => e.k === 'say');
        yield soothe(g, { kind: 'endure', sec: 6, every: 1.8, goal: 'Endure the radio', verb: 'Breathe', label: 'The Desert Breezes', now: 'Here comes the chorus!', good: 'Let it go', bad: 'That harmony…',
          onSurge() { me.act('flinch', 0.8); }, onCalm() { me.act('no', 0.6); }, onBoil() { me.act('facepalm', 1); } });
        yield talk(g, B, { 0: [D(), act('me', 'facepalm')], 1: [C(), act('cabbie', 'no')], 2: D(), 3: [C(), act('cabbie', 'point')] });
        g.camera(C());
        yield pick(g, [['hate', 2, { 0: [seatCam('me', true), act('me', 'fist')] }], ['polite', 1, { 0: [D(), act('me', 'shrug')] }]], { who: 'cabbie', sec: 8 });
        yield talk(g, 'fine', { 0: [seatCam('cabbie', true), look('cabbie', 'none')] });
        g.sfx('skid'); g.shake(0.6); driving(g, 0, 'city'); cb.act('point'); me.tilt[0] = 0.2; yield 0.6; g.fadeV = 1; yield 0.4;
      },
    },
    {
      id: 'roadside', title: 'Out on the shoulder', set: 'roadside', look: 'night', amb: 'night', gfx,
      opts: { look: { exp: 1.25, sunI: 0.3, env: 0.35, fog: 0.004, fogCol: [0.03, 0.028, 0.03], city: [0.05, 0.032, 0.022], lightK: 2.2, moon: 0 } },
      me: ['dude_cardigan', 'drop'], cast: { cabbie: ['cabbie', 'grab'], bunny: [[-200, 5.6], 'drive', { model: 'bunny_dress', hidden: true }] },
      props: { taxi: ['taxi', 'taxi'], car: ['roadster', [-200, 5.6, PI / 2], { hidden: true }] }, need: ['late_footL', 'late_footR', 'late_footwell', 'sedan', 'sedan2'],
      *run(g) {
        const me = g.me, cb = g.a('cabbie'), taxi = g.p('taxi'), car = g.p('car'), bunny = g.a('bunny');
        key(g, 0.22, '#ffd0a0', { r: 8, dist: 2.5 });
        bed(g, 'traffic', 0.25);
        g.camera(cam([-4.2, 1.3, 12.6], [1, 1.1, 10.2], 45));
        yield talk(g, 'toss', { 0: act('cabbie', 'shove', 1), 1: [() => { cb.pose('idle'); me.act('stumble', 1.2); me.move([0, 12], { sec: 0.8, ease: 'out' }); }] });
        me.place([0, 12, 2.6], 'sitGround'); g.sfx('thud', 0.6); g.burst('dust', me, { n: 8 });
        cb.hide(); g.sfx('cardoor'); g.sfx('skid', 0.6); bed(g, 'engine', 0.4, 1.2);
        g.camera(cam([-3, 1.0, 13], [6, 1, 8], 45));
        g.over(5, u => { taxi.x = u * 120; taxi.z = lerp(8.6, 5.6, Math.min(1, u * 8)); taxi.v = 20; }, 'in');
        g.after(3, () => bed(g, 'engine', 0));
        yield 2.5;
        g.mark('alone');
        yield g.press('Get up');
        me.stand([0, 12, PI / 2]); me.act('brush', 1.2); taxi.hide();
        yield talk(g, 'alone', { 0: cam([3, 1.6, 10.5], [0, 1.55, 12], 40, { dof: 0.5 }) });
        g.mark('walk');
        yield roam(g, [
          { at: 'onward', label: 'Start the long walk home', r: 3 },
          { at: 'sign', label: 'Read the road sign', opt: true, line: 'find1', r: 3, *do() { g.camera(cam([8.5, 2.0, 10.2], [12, 2.4, 11.5], 45)); yield g.talk('find1'); g.camera(null); } },
          { at: [5, 11.5], label: 'Check your pockets', say: 'find2', opt: true, r: 3 },
        ], { goal: 'Walk home. It’s a long way' });
        // Bunny passes
        g.mark('bunny');
        me.place([22, 11.2, PI / 2]); me.look('none');
        car.place([-70, 5.6, PI / 2]).show(); bunny.show().board('car', 0);
        let v = 16; g.tick(dt => { car.x += v * dt; car.v = v; });
        g.setMusic('theme');
        car.x = -22; g.camera(shot(() => ({ pos: [27, 0.9, 9.5], at: [car.x, 0.7, 5.6], fov: 14 })));
        yield 2.5; g.sfx('passby');
        v = 6; bunny.v.wind = [-5, 0, 0]; bunny.feel('joy');
        g.camera(ride('car', [-0.9, 1.35, 1.5], [0.35, 1.0, -0.4], 30, { dof: 0.5 }));
        g.vars.key.i = 0;
        g.effect('dash', 'light', g.up(car, 0, 1.9, 1.2), { c: '#ffc890', i: 0.3, r: 5, kind: 'fill' });
        g.tick(() => { if (g.fx.dash) g.fx.dash.p = g.up(car, Math.sin(g.time) * 0.6, 1.9, 1.2); });
        yield talk(g, 'bunny', { 0: () => { bunny.act('nod', 1.2); g.after(2.2, () => { if (g.talking) g.camera(ride('car', [1.5, 1.25, 0.6], [0.35, 1.02, -0.4], 34, { dof: 0.5 })); }); } });
        // ten green toes, in a footwell of their own
        g.mark('toes');
        const F = [0, 60, 60];
        g.prop('well', 'late_footwell', [...F, 0]);
        g.prop('footL', 'late_footL', [F[0] + 0.075, F[1] + 0.12, F[2] + 0.17, 0.1], { rx: -0.75 });
        g.prop('footR', 'late_footR', [F[0] - 0.075, F[1] + 0.12, F[2] + 0.15, -0.1], { rx: -0.75 });
        g.effect('wellL', 'light', [F[0] + 0.3, F[1] + 0.7, F[2] - 0.2], { c: '#ffd0a0', i: 0.14, r: 2.5, kind: 'fill' });
        const toes = (dx, d) => cam([F[0] + dx + 0.12, F[1] + 0.2 + d * 0.95, F[2] + 0.2 - d * 0.3], [F[0] + dx * 0.6, F[1] + 0.2, F[2] + 0.22], 40, { dof: 0.4 });
        g.camera(toes(0, 0.5));
        yield 1;
        yield g.timing({ goal: 'Count the toes', verb: 'Count', n: 2, period: 1400, width: 1.3, sfx: 'chime', onHit(g, i) { g.vars.count = i; g.toast(i === 1 ? 'Five on the left…' : '…and five on the right.'); g.camera(toes(i === 1 ? -0.08 : 0.08, 0.42)); } });
        g.camera(toes(0, 0.46));
        yield talk(g, 'toes');
        for (const k of ['well', 'footL', 'footR']) g.drop(k);
        g.effect('wellL', null); g.vars.key.i = 0.22;
        g.effect('dash', null); v = 18; car.x = 0;
        me.walk([40, 11.2], { speed: 1.1 });
        g.camera(cam([15, 1.3, 12.8], [30, 1.2, 8], 45));
        yield 1.2; g.sfx('passby'); yield 3.5; yield fadeOut(g, 1.2);
      },
    },
  ],
};
