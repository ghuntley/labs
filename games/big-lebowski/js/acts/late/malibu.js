// 18. Stay Out of Malibu
import lines from './lines/malibu.js';
import { K } from './tuning.js';
import { seatCam, cabCam, roam, talk, pick, act, pose, look, named, ride, shot, cam, bed, fadeIn, fadeOut, hush, lerp, PI, panel, driving, key, react } from './lib.js';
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
        const me = g.me; driving(g, 16, 'coast', { siren: true });
        g.camera(cabCam(g, 'rear')); fadeIn(g, 1.5); me.tilt[1] = 0.12; yield 1.5;
        g.mark('hum');
        const hums = ['hum1', 'hum2'];
        g.say(hums[0]);
        yield g.rhythm({ goal: 'Mumble along to an old western', verb: 'Hum', bpm: 72, n: K.humNotes, every: 2,
          onNote(g, i, q) { me.act(q ? 'nod' : 'shake', 0.6); if (i === 3) g.say(hums[1]); },
          each() { me.tilt[1] = Math.sin(g.time * 1.9) * 0.1; } });
        g.block('hum2');
        yield hush(g, 6);
        yield talk(g, 'hum3', { 0: [seatCam('me', true), () => { me.tilt[1] = 0; me.act('fist', 1.2); }] });
        yield talk(g, 'cop', { 0: seatCam('cop2') });
        g.camera(seatCam('me')); me.pose('slump'); yield 1.5; yield fadeOut(g);
      },
    },
    {
      id: 'chief', title: 'The chief’s office', set: 'chief', look: 'golden', inside: 'warm', amb: 'office', gfx,
      me: ['dude_cardigan', 'door', 'idle', { mood: 'dazed' }], cast: { chief: ['chief', 'sitRead', { mood: 'contempt' }], cop2: ['cop', 'push'] },
      props: { mug: ['late_mug', [0.45, 0.775, -0.75, 0.5]] }, need: ['late_card', 'sheet'],
      *run(g) {
        const me = g.me, ch = g.a('chief'), cop = g.a('cop2'), mug = g.p('mug');
        key(g, 0.35, '#ffdcb0', { r: 5, dist: 1.6 });
        g.camera('wide'); g.sfx('door'); cop.place([-1.5, 2.4, 2.4]); cop.act('shove', 0.8);
        me.gait = 'stagger'; me.walk([-0.6, 1.0], { speed: 2.2, direct: true }); yield 0.8;
        me.sit('dude', 'sitDesk'); g.sfx('thud', 0.7); g.shake(0.2); cop.hide(); g.sfx('slam', 0.6); me.gait = 'walk';
        g.camera('side'); yield 1.5;
        g.mark('up');
        yield g.mash({ goal: 'Peel yourself off the desk', verb: 'Sit up', sec: 1.5, done: 'Upright-ish', sfx: 'creak', onFill(g, v) { me.pose(v > 0.5 ? 'slump' : 'sitDesk'); } });
        me.pose('sitSlouch');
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
        g.camera(named(g, 'chief', { fov: [36, 26], sec: 20 }));
        yield g.abide({ say: 'rant', goal: 'Sit through the lecture', verb: 'Stay awake',
          onJab(g, i) { ch.act(i % 2 ? 'point' : 'slam', 1); if (i % 2 === 0) g.sfx('thud', 0.3); if (i === 4) g.camera('dude'); if (i === 6) g.camera(named(g, 'chiefclose', { fov: [30, 24], sec: 6 })); },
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
        yield mug.move([0.1, 1.25, 0.45], { sec: 0.3, arc: 0.15, spin: 8 });
        g.sfx('bonk'); g.sfx('splat'); g.sfx('smash', 0.5); g.shake(0.6); g.freeze(80); g.rumble(0.7, 150);
        g.burst('coffee', [0.1, 1.25, 0.45], { n: r.ok ? 20 : 40 }); g.cue('shatter', [0.1, 1.2, 0.4]); mug.hide();
        me.act('recoil', 0.8);
        yield talk(g, 'mug', { 0: 'dude' });
        me.stand([0.0, 1.1]); yield me.move('floor', { sec: 0.5, ease: 'in' }); me.place('floor', 'lie'); g.sfx('thud'); g.shake(0.3);
        ch.stand('chiefstand'); g.camera('down');
        ch.walk([[1.3, 0.3], 'loom'], { speed: 2.5 }); yield 1.3; ch.place('loom', 'lean');
        yield talk(g, 'out', { 0: [cam([-0.9, 0.3, 1.9], [0.8, 1.35, 1.0], 58, { dof: 0.3 }), act('chief', 'point', 2)] });
        g.camera('down'); yield 1.2; yield fadeOut(g, 0.5);
      },
    },
    {
      id: 'taxi', title: 'The cab ride', set: 'cabin', look: 'sodium', music: 'easy', amb: 'car', tags: ['taxi'],
      me: ['dude_cardigan', 'rear2', 'sitCar', { mood: 'pain' }], cast: { cabbie: ['driver', 'drive'] },
      *run(g) {
        const me = g.me, cb = g.a('cabbie'); driving(g, 18, 'city', { lights: 1.5 });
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
        g.sfx('skid'); g.shake(0.6); driving(g, 0, 'coast'); cb.act('point'); me.tilt[0] = 0.2; yield 0.6; g.fadeV = 1; yield 0.4;
      },
    },
    {
      id: 'roadside', title: 'Out on the shoulder', set: 'roadside', look: 'sodium', amb: 'night', gfx,
      me: ['dude_cardigan', 'drop'], cast: { cabbie: ['cabbie', 'grab'], bunny: [[-200, 5.6], 'drive', { model: 'bunny_dress', hidden: true }] },
      props: { taxi: ['taxi', 'taxi'], car: ['roadster', [-200, 5.6, PI / 2], { hidden: true }] }, need: ['late_feet', 'sedan', 'sedan2', 'car2'],
      *run(g) {
        const me = g.me, cb = g.a('cabbie'), taxi = g.p('taxi'), car = g.p('car'), bunny = g.a('bunny');
        key(g, 0.3, '#ffc890', { r: 8, dist: 2.5 });
        bed(g, 'traffic', 0.25);
        g.camera(cam([4.5, 1.4, 13], [0.5, 1.1, 10.5], 45));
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
        g.camera(shot(() => ({ pos: [26, 0.7, 10.5], at: [Math.max(car.x, -30), 0.8, 5.6], fov: 30 })));
        yield 2.5; g.sfx('passby');
        v = 6;
        const seat = bunny.ride;
        g.camera(ride('car', [seat.x + 0.5, 1.35, seat.z + 2.2], [seat.x, 1.0, seat.z], 38, { dof: 0.5 }));
        g.effect('dash', 'light', g.up(car, seat.x, 1.6, seat.z + 1.2), { c: '#ffd0a0', i: 0.5, r: 5, kind: 'fill' });
        g.tick(() => { if (g.fx.dash) g.fx.dash.p = g.up(car, seat.x + 0.3, 1.6, seat.z + 1.2); });
        yield talk(g, 'bunny', { 0: act('bunny', 'cheerOnce', 2) });
        // ten green toes
        g.mark('toes');
        const feet = g.prop('feet', 'late_feet', car); g.vars.feet = true;
        const at = () => g.up(car, -0.35, 0.95, seat.z + 0.75);
        g.tick(() => { const [x, y, z] = at(); Object.assign(feet, { x, y, z, ry: car.ry, rx: -0.5 }); });
        g.camera(ride('car', [-0.2, 1.45, seat.z + 1.25], [-0.35, 0.98, seat.z + 0.8], 38, { dof: 0.6 }));
        yield 1;
        yield g.timing({ goal: 'Count the toes', verb: 'Count', n: 2, period: 1400, width: 1.3, sfx: 'chime', onHit(g, i) { g.vars.count = i; g.toast(i === 1 ? 'Five on the left…' : '…and five on the right.'); } });
        g.camera(ride('car', [-0.3, 1.5, seat.z + 1.4], [-0.35, 0.98, seat.z + 0.8], 34, { dof: 0.6 }));
        yield talk(g, 'toes');
        g.effect('dash', null); v = 18; car.x = 0;
        me.walk([40, 11.2], { speed: 1.1 });
        g.camera(cam([14, 1.3, 13], [30, 1.2, 8], 45));
        yield 1.2; g.sfx('passby'); yield 3.5; yield fadeOut(g, 1.2);
      },
    },
  ],
};
