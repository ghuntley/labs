import lines from './lines/deal.js';
import { chapter, narrow, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, face, hover, glide, cut, door, shut, opened, secret, pick, vehicle, travel, ids, N, S, E, W, lerp, mix, clamp } from './lib/kit.js';
import { fly, nerve, choose3, strike, crank } from './lib/games.js';
import { C } from './lib/hud.js';
import { FLIGHT, STOP } from './stages/arr-sky.js';
import { MENU } from './stages/arr-coach.js';

const CAM = { dist: 3.8, fov: 60 };
const LEAN = [0.55, 1.4, -0.3]; // seat at the middle window of the carriage
function chamber(g, where = 'start') {
  const k = g.hero('harold:nightshirt', where, { cam: CAM });
  const q = sit(npc(g, 'lillian:nightgown', [5.6, 0.6, 0.6, W], { mode: 'fixed', held: { hand_r: 'book' } }), null, 0.4);
  return { k, q };
}
function cabin(g) {
  const s = (a, seat = 0.5) => { a.mode = 'fixed'; return sit(a, null, seat); };
  const k = s(g.hero('harold:nightshirt', 'harold', { control: 'none' })), gm = s(npc(g, 'godmother', 'godmother', { held: { hand_r: 'wand' } })), ch = s(npc(g, 'charming', 'charming'));
  const h = [s(npc(g, 'h1', 'henchman', 'hench1')), s(npc(g, 'h2', 'henchman', 'hench2'))];
  return { k, gm, ch, h };
}
const A = {
  godmother: [{ pos: [-0.3, 1.4, 0.6], look: [0.8, 1.15, -2], fov: 38 }, { pos: [0.4, 1.3, -0.4], look: [0.8, 1.2, -2], fov: 36 }],
  charming: [{ pos: [0.2, 1.45, 0.5], look: [-0.8, 1.25, -2], fov: 38 }, { pos: [-0.5, 1.35, -0.4], look: [-0.8, 1.3, -2], fov: 36 }],
  harold: [{ pos: [0.3, 1.4, -0.6], look: [0, 1.2, 2], fov: 40 }, { pos: [-0.3, 1.35, 0.4], look: [0, 1.25, 2], fov: 36 }],
  priscilla: [{ pos: [1.0, 1.6, 0.7], look: [4.1, 1.4, 0], fov: 36 }, { pos: [1.6, 1.55, -0.5], look: [4.1, 1.4, 0], fov: 34 }],
  '*': { pos: [-2.1, 1.7, 0], look: [1, 1.1, 0], fov: 75 },
  'pact.5': { pos: [0, 1.5, 1.2], look: [0, 1.15, -2], fov: 55 },
  'threat.2': { pos: [0, 1.5, -1.2], look: [0, 1.2, 2], fov: 60 },
  'ride.8': { pos: [0.7, 1.2, -0.6], look: [0.8, 1.2, -2], fov: 32 },
};
const talk = (g, l) => converse(g, l, A, { look: false });

export default chapter({ id: 'deal', lines, stages: ['arr-royal', 'arr-sky', 'arr-coach'], cast: ['harold:nightshirt', 'lillian:nightgown', 'godmother', 'charming', 'henchman', 'priscilla', 'kyle'], moves: ['sit', 'dance'], fx: ['magic_trail'],
  scenes: [
    { id: 'bedchamber', title: 'The Royal Bedchamber', film: [1424, 1474], stage: 'arr-royal', async run(g) {
      const { k, q } = chamber(g, 'balcony'); g.music('tension', { level: 0.3 });
      await g.cinema(async () => {
        g.light('moonlit');
        await g.cam.shot({ pos: [16, 8, -30], look: [-2, 2, -8], fov: 40, dur: 3, to: { pos: [4, 3, -18] } });
        g.light('palace_night'); k.walk('start'); await g.cam.shot({ pos: [2, 2.2, 3], look: [-2, 1.5, -5], fov: 50, dur: 2.5 });
      });
      k.place('start');
      secret(g, 'trophy', 'Admire the trophy', 'Croquet champion', 'secret.1');
      g.coins([[-4, 0, -3], [-4, 0, 3.5], [0, 0, 3]]);
      const F = { from: { harold: 'lillian', lillian: 'harold' } }, AN = { harold: ['medium', 'close'], lillian: [{ pos: [2.6, 2.0, -0.6], look: [5.6, 1.7, 0.6], fov: 38 }, { pos: [3.6, 1.9, 0.0], look: [5.6, 1.8, 0.6], fov: 34 }] };
      const stops = [['pace1', 'Pace and fume', ['bed.1', 'bed.2']], ['pace2', 'Pace the other way', ['bed.3', 'bed.4']], ['bedside', 'Plead your case', ['bed.5', 'bed.6']]];
      for (const [m, label, l] of stops) {
        await g.use(m, label, { text: 'Wear a groove in the royal carpet', r: 1.5 });
        await g.cinema(async () => { k.turn(q, true); await converse(g, l, AN, F); });
      }
      await g.cinema(async () => {
        q.hold(null); g.music('tender'); g.grade({ dream: 0.6 });
        await converse(g, ['pond.1', 'pond.2'], { harold: 'close', lillian: AN.lillian[1] }, F);
        g.grade({ dream: 0 }); g.music('comedy', { level: 0.4 }); g.sound('record_scratch', { vol: 0.5 });
        await converse(g, ['pond.3'], AN, F);
      });
    } },

    { id: 'visit', title: 'An Uninvited Guest', film: [1474, 1506], stage: 'arr-royal', async run(g) {
      const { k, q } = chamber(g, 'bedside'); g.music('comedy', { level: 0.5 });
      chat(g, ['pond.4']);
      await g.reach('balcony', { text: 'Flounce out onto the balcony', r: 1.3 });
      await g.until(() => !g.line, 3);
      k.place([-2, 0, -8, S]);
      g.cam.shot({ pos: [-1.2, 2.3, -4], look: [-2, 1.9, -11], fov: 50 });
      await strike(g, { n: 2, text: 'Sarcastic little dance! {act} on the beat', label: 'Prance', sound: 'boing', onHit: () => k.play('twirl', { dur: 0.6 }) });
      const coach = vehicle(g, 'coach', 'fairy', [-2, -8, -13, E]);
      const gm = npc(g, 'godmother', coach.pos); gm.ride(coach, LEAN, { yaw: -Math.PI / 2 });
      await g.cinema(async () => {
        g.music('scheme'); g.sound('shimmer');
        await coach.to({ pos: [-2, 0.2, -13] }, 2.5, 'out');
        await say(g, 'visit.1'); k.play('startle'); g.sound('sting_drama'); await g.wait(0.6);
        await say(g, 'visit.2', { vo: true });
        g.cam.frame(k, 'close', { angle: 0.2 }); await pick(g, 'excuse', { prompt: 'Make an excuse', frame: false });
        door(g, 'doors', 0); k.turn(N, true);
        g.cam.shot({ pos: [0.6, 2.0, -8.6], look: gm, fov: 40 }); await say(g, 'board.1');
        await line(g, 'board.2', 'close', { angle: 0.6 });
        gm.hold('wand'); gm.play('cast'); g.sound('wand'); g.fx('magic_burst', { pos: gm.chest, scale: 0.5 });
        await line(g, 'board.3', 'close', { angle: 0.6 });
      });
      await g.use(null, 'Climb aboard');
      await g.cinema(async () => { g.fx('sparkle', { actor: k }); await g.arc(k, coach.at(0, 1, 0.5), 1, { height: 1.5, stay: true }); k.ride(coach, 'c'); await coach.to({ pos: [-2, 15, -30] }, 1.5, 'in'); await g.fadeOut(0.4); });
    } },

    { id: 'flight', title: 'Midnight Flight', film: [1506, 1535], stage: 'arr-sky', async run(g) {
      const v = vehicle(g, 'coach', 'fairy', [...FLIGHT.at(0), N]);
      const k = g.hero('harold:nightshirt', v.pos, { kit: 'rider' }); k.ride(v, 'c');
      npc(g, 'godmother', v.pos).ride(v, 'a'); npc(g, 'charming', v.pos).ride(v, 'b'); npc(g, 'kyle', v.pos).ride(v, 'driver', { pose: 'sit_drive' });
      g.music('scheme', { level: 0.7 }); g.emit('magic_trail', { actor: k, color: '#ff8fc8' });
      const B = banter(g); let n = 0;
      await g.cinema(() => g.cam.shot({ pos: [14, 40, -30], look: v, fov: 50, dur: 2.2, to: { pos: [12, 46, -22] } }));
      await fly(g, v, { route: FLIGHT, to: 440, every: 50, tune: { speedMps: 20 }, text: 'Hold on through the night sky! Steer with {move}',
        makeRing: (p, yaw) => prop(g, 'r' + n++, 'hoop', [...p, yaw], { size: [8, 8, 0.5] }),
        marks: [[20, () => B(['ride.1', 'ride.2'])], [130, () => B(['ride.3', 'ride.4'])]] });
      await B.done(8);
      await g.cinema(async () => {
        g.cam.shot({ pos: [-13, 3.5, -460], look: [-1, 9, -486], fov: 60, dur: 3, to: { pos: [-11, 3, -463], look: [-1, 8, -487] } });
        await travel(g, v, [[2, 6, -455], [0, 1, -472], STOP], 20, { dur: 3, ease: 'out' });
        g.sound('carriage_stop'); await g.fadeOut(0.3);
      });
    } },

    { id: 'temper', title: 'Pull Over', film: [1535, 1566], stage: 'arr-coach', variant: 'fly', async run(g) {
      const { k, gm } = cabin(g); g.music('scheme'); g.cam.sway = 1;
      await g.cinema(() => talk(g, ['ride.5', 'ride.6']));
      g.cam.shot(A.harold[1]);
      await nerve(g, { dur: 6, text: "Don't crack under her glare. Hold {act} to steady yourself", label: 'Steady', gauge: 'Nerve', pokes: [[1.5, () => { g.sound('heartbeat'); g.shake(0.15); }], [3.5, () => { g.sound('heartbeat'); g.shake(0.2); }]] });
      await g.cinema(async () => {
        await talk(g, ['ride.7']); g.shake(0.6); g.fx('magic_burst', { pos: gm.chest, color: '#ff4060' }); await talk(g, ['ride.8']);
        g.sound('carriage_stop'); g.hook('halt', true); g.shake(0.8); g.cam.sway = 0; g.music('none', { fade: 0.1 });
        await g.wait(1); await talk(g, 'threat');
      });
    } },

    { id: 'drive', title: 'Friar Tuck-In', film: [1566, 1591], stage: 'arr-coach', variant: 'drive', async run(g) {
      const { k, gm, ch } = cabin(g); npc(g, 'priscilla', 'hatch'); g.music('comedy', { level: 0.4 });
      g.sound('intercom');
      await g.cinema(() => talk(g, ids(g, 'order', 1, 3)));
      // Charming picks his meal from the glowing menu.
      // On a tall screen the camera follows the chosen panel.
      const aim = (i, blend = 0.25) => g.cam.shot(narrow(g) ? { pos: [2.2, 1.9, MENU[i][2] * 0.6], look: [6.2, 2.2, MENU[i][2]], fov: 40, blend } : { pos: [1.6, 1.75, 0], look: [6.2, 2.05, 0], fov: 48, blend });
      aim(0, 0);
      const menu = ['Ogre-sized fries', "Squire's Meal", 'Dragon nuggets'].map((label, i) => ({ label, pos: MENU[i] }));
      g.hook('menu', 0);
      await choose3(g, { items: menu, start: 0, label: 'Order', tries: 3, onMove: (it, i) => { g.hook('menu', i); if (narrow(g)) aim(i); }, rounds: [{ want: 1, text: "What will Charming have? (He's a growing boy.)" }], onPick: (it, ok) => { if (!ok) { ch.play('shake_head'); g.toast('Charming pouts', 1); } } });
      g.hook('menu', null);
      await g.cinema(async () => {
        await talk(g, ['order.4', 'order.5']); g.cam.shot(A.harold[0]); await pick(g, 'pick', { prompt: 'Your order, sire?', frame: false });
        g.sound('cash'); await talk(g, ['axe.1']);
        const bag = prop(g, 'bag', 'burger', [3.4, 1.1, 0], { size: [0.4, 0.4, 0.3] }); await g.arc(bag, ch.chest, 0.7, { height: 0.4 }); bag.remove(); ch.hold('burger');
        await talk(g, ['axe.2']);
        const axe = prop(g, 'axe', 'axe', gm.chest, { size: [0.6, 0.6, 0.1] }); g.cam.shot({ pos: [0, 1.5, 0.9], look: [0, 1.2, -1.6], fov: 50 });
        await g.arc(axe, up(ch.chest, 0.1), 0.6, { height: 0.4 }); ch.emote('grin'); g.sound('boing'); await g.wait(1);
      });
    } },

    { id: 'pact', title: 'The Old Bargain', film: [1591, 1613], stage: 'arr-coach', variant: 'fly', async run(g) {
      const { k, gm, ch } = cabin(g); ch.hold('burger'); g.music('scheme', { level: 0.8 }); g.cam.sway = 1; g.grade({ vignette: 0.5 });
      await g.cinema(() => talk(g, ['pact.1']));
      g.cam.shot(A.harold[1]); gm.effect('glow', 0.6);
      await g.use(null, 'Give in');
      await g.cinema(() => talk(g, ['pact.2', 'pact.3']));
      g.cam.shot(A.harold[1]);
      await g.timing({ kind: 'hold', action: 'act', label: 'Nod reluctantly', hold: 1.2, window: 4 });
      k.play('nod');
      await g.cinema(async () => { await talk(g, ['pact.4', 'pact.5']); await g.fadeOut(0.4); });
    } },

    { id: 'drop', title: 'Be Creative', film: [1613, 1637], stage: 'arr-royal', async run(g) {
      const k = g.hero('harold:nightshirt', [-2, 0, -8.6, N], { cam: CAM }); shut(g, 'doors'); g.music('scheme', { level: 0.5 }); g.light('moonlit');
      const coach = vehicle(g, 'coach', 'fairy', [-2, 0.2, -13, E]); const gm = npc(g, 'godmother', coach.pos); gm.ride(coach, LEAN, { yaw: -Math.PI / 2 });
      g.cam.shot({ pos: [1.2, 2.3, -7.2], look: [-2.2, 1.9, -12], fov: 50 });
      await g.use(null, 'Ask how');
      await g.cinema(async () => {
        g.cam.frame(k, 'close', { angle: 0.7 }); await say(g, 'drop.1');
        g.cam.shot({ pos: [-1, 1.6, -9.5], look: gm, fov: 36 }); await say(g, 'drop.2');
        const axe = prop(g, 'axe', 'axe', gm.chest, { size: [0.6, 0.6, 0.1] }); await g.arc(axe, k.chest, 0.6, { height: 0.8 }); axe.remove(); k.hold('axe');
        g.cam.shot({ pos: [-4.5, 2, -6.8], look: [-2, 2, -11], fov: 55 });
        for (let i = 0; i < 4; i++) g.fx('smoke_puff', { pos: [-3 + i, 1.5, -11], color: '#ff9ad0', scale: 2 });
        g.sound('whoosh_cine'); await coach.to({ pos: [30, 30, -60] }, 2.2, 'in'); coach.show(false); gm.show(false);
        g.cam.frame(k, 'medium', { angle: 0.4 }); k.emote('fear'); await g.wait(1.5);
        g.music('noir'); await g.cam.shot({ pos: [-2, 2, -8], look: [-2, 10, -40], fov: 45, dur: 3, to: { look: [-30, 40, -80] } });
        await g.fadeOut(0.8);
      });
    } },
  ] });
