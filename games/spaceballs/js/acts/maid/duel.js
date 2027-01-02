// 26. The Schwartz Ring.
import { scene } from '../../core/blocking.js';
import { vmix } from '../../core/util.js';

function pair(g, armed, a = 'a', b = 'b') {
  const starr = g.spawn('starr', 'starr', a), helmet = g.spawn('helmet', 'helmet', b);
  g.pair(starr, helmet, true);
  if (armed) arm(starr, helmet);
  return { starr, helmet };
}
function arm(starr, helmet) { starr.hold('saberGold'); helmet.hold('saber'); for (const a of [starr, helmet]) { a.set('blade', 1); a.pose('guard'); } }
// Lower the blades to talk, so they stay clear of faces.
const ease = (...L) => { for (const a of L) if (a.loop === 'guard') a.pose('idle'); };
const ready = (...L) => { for (const a of L) if (a.st.blade) a.pose('guard'); };
function disarm(...L) { for (const a of L) { a.hold(null); a.set('blade', 0); a.pose('idle'); } }
// Square the two off in the middle of the room.
function square(g, starr, helmet, gap = 2, at = [0, 0]) { starr.place([at[0], 0, at[1] + gap / 2]); helmet.place([at[0], 0, at[1] - gap / 2]); g.pair(starr, helmet, true); }
const side = (g, a, b, d = 5) => { const m = vmix(a, b, 0.5); g.cam.shot({ pos: [m.x + d * 0.85, 1.35, m.z - d * 0.3], at: [m.x, 1.15, m.z], fov: 40, subject: a }); g.cam.s.auto = true; };
const FIGHT = { foe: 'helmet', foeHp: 120, barks: { hit: 'clash', parry: 'clash' }, lock: false, soft: true };

const meet = scene('meet', 'Complete strangers', 80, [4337, 4392], 'vault', async g => {
  g.music('tension');
  const { starr, helmet } = pair(g, false, 'button', 'door');
  await g.cut(async () => {
    g.prop('door').set('open', 1);
    await g.talk('meet', { upto: 1, each: () => { g.cam.shot({ pos: [0.7, 1.1, -5.6], at: [0, 1.05, -9.4], fov: 36, to: { pos: [0.6, 1.15, -3.6], at: [0, 1.1, -6] }, dur: 3, subject: helmet }); helmet.go('b', { speed: 2 }); }, cams: { 1: 'hold' } });
    square(g, starr, helmet, 1.9); g.door('door', 0);
    await g.talk('meet', { after: 1, house: 1.57 });
    await g.talk('blades', { upto: 1, house: 1.57 });
  });
  g.possess(starr, { control: 'none' }); side(g, starr, helmet, 6);
  await g.act('Ignite your Schwartz');
  await g.chat('blades', { after: 1, turn: false, house: 1.57, kind: 'mcu', blades: async () => {
    side(g, starr, helmet, 6); g.music('duel');
    for (const [a, k] of [[helmet, 'saber'], [starr, 'saberGold']]) { a.hold(k); a.set('blade', 0); a.pose('guard'); g.sfx('saberOn'); await a.tween({ blade: 1 }, 0.4); await g.wait(0.3); }
    ease(starr, helmet);
  } });
  ready(starr, helmet);
  g.take(starr);
  await g.play('duel', { ...FIGHT, text: 'Duel Dark Helmet', until: 0.65 });
});

const knot = scene('knot', 'Schwartzes in a knot', 80, [4392, 4500], 'vault', async g => {
  g.music('duel');
  const { starr, helmet } = pair(g, true);
  await g.cut(async () => {
    square(g, starr, helmet, 2, [-4, 3]);
    await g.talk('crew', { crewman: async () => {
      const man = g.spawn('crewman', 'crewman', 'ledge', { held: 'boom', fixed: true, solid: false });
      g.cam.shot({ pos: [0, 2.2, -0.5], at: [-5.5, 2.4, 3.8], fov: 52 });
      helmet.do('slash3'); g.sfx('clash'); await g.wait(0.3); g.fx('sparks', { at: man }); g.sfx('zap'); man.do('knock');
      await g.leap(man, [-6, 0, 5.5], 0.7, 0.5); g.sfx('crash'); g.music('none'); man.hide();
      starr.look(man); helmet.look(man); await g.wait(0.5); starr.look(null); helmet.look(null); ease(starr, helmet);
    } });
  });
  ready(starr, helmet);
  g.music('duel'); g.take(starr);
  await g.play('duel', { ...FIGHT, text: 'Keep dueling. Mind the crew.', start: 0.65, until: 0.35 });
  await g.cut(async () => {
    square(g, starr, helmet, 1.6);
    await g.talk('twist', { upto: 4, turn: false, cover: (a, L, pre) => { if (!a || a.loop !== 'strain') return false; if (g.cam.s?.kind !== 'two' || g.cam.s.t > 5) g.cam.frame(a, 'two', { from: a === starr ? helmet : starr, angle: 0.25, side: a === starr ? -1 : 1, size: 1.15 }); return true; }, twist: async () => { side(g, starr, helmet, 4); starr.do('slash'); helmet.do('slash2'); await g.wait(0.3); g.sfx('clash'); g.sfx('boing'); g.fx('sparks', { at: [0, 1.4, 0], scale: 1.5 }); starr.pose('strain'); helmet.pose('strain'); await g.wait(0.6); } });
  });
  g.perform(starr, { with: helmet, angle: 1.35, side: -1, span: 3.0, above: 0.8, below: 1.6, room: 1.0, hold: true });
  await g.play('tug', { text: 'Pull your Schwartzes apart', foe: helmet, preset: 'knot', keepCam: true });
  await g.cut(async () => {
    await g.talk('twist', { after: 4, apart: async () => { side(g, starr, helmet, 6); g.sfx('saberOff'); g.sfx('pop'); disarm(starr, helmet); starr.do('bump'); helmet.do('bump'); await g.all(g.slide(starr, [0, 2.5], 0.4), g.slide(helmet, [0, -2.5], 0.4)); } });
    arm(starr, helmet); g.sfx('saberOn');
  });
  square(g, starr, helmet, 1.5);
  g.perform(starr, { with: helmet, angle: 1.3, side: -1, span: 3.0, above: 0.8, below: 1.6, room: 1.0, hold: true });
  await g.play('tug', { text: 'Overpower his blade', foe: helmet, preset: 'lock', keepCam: true });
  await g.cut(async () => {
    square(g, starr, helmet, 1.3); disarm(helmet);
    await g.talk('bonk', { upto: 1, turn: false, clank: async () => { side(g, starr, helmet, 4); for (let i = 0; i < 2; i++) { starr.do('slash'); await g.wait(0.25); g.sfx('clang'); g.fx('clang', { at: helmet.head }); g.shake(0.15); await g.wait(0.45); } } });
  });
  side(g, starr, helmet, 4);
  await g.act('Punch him in the face', null, { kind: 'tap', quiet: false });
  await g.cut(() => g.talk('bonk', { after: 1, turn: false,
    punch: async () => { disarm(starr); side(g, starr, helmet, 4); await g.smack(starr, helmet, 'punch'); },
    charge: async () => { square(g, starr, helmet, 3, [3.5, 3]); starr.place([2, 0, 3]); helmet.place([4.5, 0, 3]); g.pair(starr, helmet, true); g.cam.shot({ pos: [2, 2, -3], at: [5, 1.2, 3], fov: 50 }); starr.do('shove'); await g.slide(starr, [4.6, 3], 0.4); },
    locker: async () => { await g.slide(helmet, [6.7, 3], 0.25); g.prop('locker').set('dent', 1); g.sfx('crash'); g.sfx('clang'); g.shake(0.6); g.hitStop(0.1); g.fx('stars', { at: helmet.head }); g.fx('debris', { at: helmet }); helmet.pose('stagger'); await g.wait(1); helmet.pose('idle'); } }));
});

const truce = scene('truce', 'The handshake swipe', 80, [4500, 4545], 'vault', async g => {
  g.music('tension');
  const { starr, helmet } = pair(g, false); square(g, starr, helmet, 2);
  g.prop('locker').set('dent', 1);
  await g.chat('truce', { upto: 2, house: 1.57 });
  g.possess(starr, { control: 'none' }); side(g, starr, helmet, 4);
  await g.act('Shake on it (what could go wrong?)');
  await g.chat('truce', { after: 2, upto: 4, house: 1.57, steal: async () => {
    await starr.go(helmet, { near: 0.85, face: helmet }); side(g, starr, helmet, 3.2);
    starr.do('handshake'); helmet.do('handshake'); await g.wait(0.7); helmet.do('grab'); g.sfx('zip'); helmet.hold('ring'); g.fx('glitter', { at: helmet.chest, color: 0xffc040, scale: 0.5 });
    starr.do('gasp'); g.slide(helmet, g.by(helmet, 0, -1.5), 0.4); await g.wait(0.5);
  } });
  side(g, starr, helmet, 4.5);
  await g.act('Take the ring back (surely not twice)');
  await g.cut(async () => {
    await g.talk('truce', { after: 4, toss: async () => {
      helmet.do('give'); await starr.go(helmet, { near: 1.2 });
      g.cam.shot({ pos: [-1, 3, -4], at: [2, 0.5, 0.5], fov: 50 });
      await g.toss('ring', helmet, [3, 0.05, 1], { arc: 1.2, dur: 0.8 }); g.sfx('clang', { rate: 2, vol: 0.5 }); g.sfx('slideDown', { vol: 0.5 });
      starr.do('dive'); await g.leap(starr, [2.4, 0, 0.8], 0.5, 0.3); starr.pose('lie'); g.sfx('thud'); await g.wait(0.4);
    } });
    await g.getUp(starr); starr.run([-4, -3]); helmet.go([2, 3], { speed: 2 }); await g.wait(1.2);
    starr.stop(); helmet.stop(); g.pair(starr, helmet, true); g.music('duel');
    await g.talk('cornered');
  });
  g.take(starr);
  g.faceThreat(starr, helmet, { toward: 0.4, dist: 4.6, up: 2.8 });
  await g.play('dodge', { keepCam: true, text: 'Dodge Dark Helmet’s blasts', from: helmet, n: 8, barks: { dodged: 'dodgeBarks' }, soft: true });
  await g.chat('cornered2');
});

const within = scene('within', 'The Schwartz within', 80, [4545, 4590], 'vault', async g => {
  g.music('mystery');
  const { starr, helmet } = pair(g, false, 'corner', [3, 0, -1]);
  g.prop('locker').set('dent', 1);
  const mirror = g.item('mirror', 'shelf2', { scale: 1.5 });
  await g.chat('within', { upto: 3, away: () => { g.cam.frame(starr, 'close', { angle: 0.3 }); starr.look(starr.rel(0, 4, 2)); g.fx('glitter', { at: starr.head, color: 0xffc040, scale: 0.6 }); } });
  starr.look(null);
  g.possess(starr, { control: 'none' });
  await g.act('Reach for the Schwartz within', async () => { starr.tween({ glow: 1 }); g.fx('appear', { at: starr, color: 0xffc040 }); g.sfx('magic'); });
  await g.cut(async () => { await g.talk('within', { after: 3 }); await g.merchChance('Spaceballs: the cereal box prize ring', 'Fish a spare ring from the grate'); });
  g.music('duel');
  await g.chat('mirror', { upto: 1 });
  starr.place([5.0, 0, -6.8]); starr.face(mirror, true);
  g.perform(starr, { with: mirror, angle: 0.7, side: -1, span: 2.1, below: 1.2, room: 0.7, fov: 42 });
  await g.play('focus', { text: 'Summon the mirror', style: 'schwartz', dur: 3.5, stages: 1, slide: { thing: mirror, to: starr.rel(0.1, 1, 0.5) }, button: 'Summon' });
  await g.cut(async () => {
    await g.talk('mirror', { after: 1, turn: false, away: () => g.cam.shot('button'),
      mirror: async () => { mirror.remove(); starr.hold('mirror'); starr.do('catch'); g.sfx('clang', { vol: 0.4 }); },
      reflect: async () => {
        g.cam.shot({ pos: [-0.5, 1.8, -6.5], at: [4.5, 1.1, -3.5], fov: 55 }); g.slowmo(0.5, 1);
        const m = starr.rel(0, 0.9, 0.5);
        await g.bolt(helmet, m, { fx: 'zap', act: 'cast', hit: 'flash', wait: 0.4 }); g.sfx('ricochet');
        await g.bolt(m, helmet, { fx: 'zap', low: true, wait: 0.3 }); helmet.do('groin'); g.shake(0.4);
      },
      press: async () => {
        g.cam.shot('bars'); helmet.pose('stagger'); await g.slide(helmet, [0, 0, 11.3], 0.9, 'in');
        g.prop('button').set('on', 1); g.sfx('button'); g.sfx('klaxon'); g.setLook('alarm'); g.ambience('alarm'); g.music('escape'); g.emitter('alarmLight', [0, 4, 8]); g.shake(0.5);
        helmet.pose('faint'); await g.wait(0.6);
      } });
    g.door('door', 1); starr.hold(null); g.cam.shot('est'); starr.run('door'); await g.wait(1.8);
  });
});

export default { id: 'duel', cast: ['starr', 'helmet', 'crewman'], scenes: [meet, knot, truce, within] };
