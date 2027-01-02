// 2. Going to the Chapel.
import { scene, wedding, pulpit, holdWalk, rideOf, setFx } from '../../core/blocking.js';
import { v3, vmix } from '../../core/util.js';

const outside = scene('outside', 'Tomorrow, bingo', 4, [433, 447], 'grounds', async g => {
  g.music('royal'); setFx(g, 'petals', 0.6);
  const folk = g.crowd(['guest', 'guestf', 'guest:b', 'guestf:b'], [-8, 8, 8, 20], { n: 8, face: 'door' });
  folk.forEach((f, i) => f.go(g.free(g.at('door', (i % 4 - 1.5) * 1.2, 3 + (i >> 2) * 2)), { speed: 1.2 }));
  await g.cut(async () => {
    g.push('sky', 4, 0.3); g.title('Planet Druidia', 'A fairy tale, more or less', 3.5); await g.wait(3.5);
    g.push('sign', 6, 0.2); await g.talk('outside', { nocam: true }); await g.wait(0.5);
  });
});

const aisle = scene('aisle', 'Left foot first', 5, [447, 545], 'chapel', async g => {
  g.music('royal');
  const { guests, minister, valium, organist } = wedding(g);
  const vespa = g.spawn('vespa', 'vespa', 'vestry', { held: 'bouquet' }), roland = g.spawn('roland', 'roland', 'vestry2'), usher = g.spawn('usher', 'usher', 'usher');
  const dot = g.spawn('dot', 'dot', g.at('door', 0, -0.5), { visible: false });
  g.pair(vespa, roland, true); usher.face(roland, true);
  await g.cut(async () => {
    g.push('back', 2.5, 0.1); await g.wait(2);
    await g.talk('vestry', {
      dot: async () => { await g.door('door', 1, 0.5); dot.show(); g.cam.frame(dot, 'medium'); const come = dot.hurry(g.free(g.at('vestry3', 0.8, 0.3)), { face: vespa }); await g.wait(0.8); g.group([vespa, roland, dot], { yaw: g.mark('vestry').yaw }); await come; g.door('door', 0); },
      foot: async () => { vespa.face(g.mark('vestry').yaw); roland.face(g.mark('vestry2').yaw); g.insert(roland, { lift: -1.0, d: 1.8, up: 0.2 }); roland.do('stomp', { speed: 0.8 }); g.sfx('squeak'); await g.wait(1); },
    });
  });
  g.possess(vespa, { control: 'none' });
  const escort = [[roland, 0.9, 0], [dot, -0.3, -1.8]];
  const walk = to => {
    g.cam.drive(c => { c.at = v3(vespa.x, vespa.y + 1.2, vespa.z); c.pos = g.cam.pull(c.at, vespa.rel(0.6, 1.7, 4.2)); c.fov = 45; }, 0.6);
    return g.play(holdWalk, { text: 'Walk down the aisle', label: 'Walk', to, escort, speed: 1.8, goalLabel: 'Aisle', barks: { idle: 'dawdle' },
      onToggle: (g, s, on) => { if (on) { g.music('wedding', { now: true, fade: 0.05 }); organist.pose('organ'); } else { g.music('none', { now: true, fade: 0.05 }); g.sfx('organStop'); } } });
  };
  const halt = async (grp, cues) => { g.music('none', { now: true, fade: 0.05 }); g.sfx('organStop'); g.react(guests, null, { look: vespa }); await g.chat(grp, { turn: false, ...cues }); };
  const start = g.mark('vestry'), mid = g.mark('aisle'), half = g.mark('halfway');
  await walk(vmix(start, mid, 0.6)); await halt('stop1');
  await walk(mid); await halt('stop2', { yawn: async () => { g.cam.frame(valium, 'close'); g.sfx('yawn'); await valium.do('yawn'); } });
  await walk(g.at('bride', 0, -3.2));
  g.music('none');
  await g.cut(async () => {
    vespa.place('bride'); roland.place('father'); dot.place('maid'); valium.face(vespa, true); vespa.face(valium, true);
    g.cam.shot('altar'); await g.wait(1);
    await g.talk('altar', { cover: pulpit(g),
      bolt: async () => {
        g.cam.frame(vespa, 'close'); g.emote(vespa, 'resolve'); await g.wait(0.6);
        g.toss(null, vespa, minister, { color: 0xff8090, shape: 'ball', size: [0.3, 0.3, 0.3] }); vespa.hold(null);
        g.music('chase'); g.sfx('gasp'); g.react(guests, 'gasp', { pose: 'idle', face: vespa });
        g.door('door', 1, 0.6); g.cam.shot({ pos: [1.6, 2.2, -9], at: [0, 1.3, 10], fov: 50 }); vespa.run(['door', 'outside']).then(() => vespa.hide()); dot.run(['door', 'outside']).then(() => dot.hide());
        await g.wait(2.2);
      },
    });
    g.cam.frame(roland, 'medium'); await g.wait(0.4);
  });
});

const getaway = scene('getaway', 'The getaway', 6, [545, 578], 'grounds', async g => {
  g.music('chase');
  const cm = g.mark('car'), car = g.ship('car', 'mercedes', [cm.x, cm.y + rideOf(g, 'mercedes'), cm.z], { yaw: cm.yaw, st: { thrust: 0 } });
  const vespa = g.hero('vespa', g.at('door', 0, 1)), dot = g.spawn('dot', 'dot', g.at('door', 1.5, 0));
  dot.follow(vespa, 3);
  g.merch('m', g.free(g.at('sign', 0, 1.5)), 'Spaceballs: the commemorative plate');
  await g.chat('flee');
  const stop = g.nag('fleeBarks', 5, 1);
  const a = g.pos(vespa), b = g.mark('steps'), c = g.mark('carDoor');
  await g.play('run', { text: 'Run for the car!', path: [a, b, vmix(b, c, 0.5), c], style: 'wedding', crew: [dot], speed: 6, obstacles: 5, width: 1.6, label: 'Getaway' });
  stop();
  const crowd = [];
  await g.cut(async () => {
    vespa.place('carDoor'); dot.follow(null); dot.place(g.at('carDoor', 1.4, -0.6)); g.pair(vespa, dot, true);
    await g.talk('car', {
      launch: async () => {
        g.shipShot(car, { a: 1.0, a2: 1.3, d: 2.2, dur: 2, wait: 0 });
        g.sfx('door'); await car.tween({ door: 1 }, 0.5); vespa.hide(); dot.hide(); await car.tween({ door: 0 }, 0.4); g.sfx('doorSlam');
        car.set('thrust', 1); g.sfx('ignite'); g.fx('smoke', { at: car.mark('tail'), scale: 2 }); g.shake(0.3);
        g.sfx('gears'); g.prop('ramp').tween({ tilt: 1 }, 1);
        await car.move({ pitch: 0.35, y: car.y + 1 }, 1);
        const roland = g.spawn('roland', 'roland', g.at('steps', 0, -2)), valium = g.spawn('valium', 'valium', g.at('steps', 1.2, -2.3), { mood: 'sleepy' });
        g.spawn('minister', 'minister', g.at('steps', -1.4, -3));
        crowd.push(...g.crowd(['guest', 'guestf', 'guest:b', 'guestf:b'], [0, 1, 2, 3, 4, 5].map(i => g.at('steps', (i - 2.5) * 1.3, -4 - (i % 2))), {}));
        for (const p of g.actors.values()) if (p.visible) p.face(car, true);
        roland.do('point');
      },
    });
  });
  // Fly the sedan out of the atmosphere.
  const from = g.pos(car), f = car.fwd, P = (d, y, x = 0) => [from.x + f.x * d - f.z * x, from.y + y, from.z + f.z * d + f.x * x];
  g.sfx('whoosh');
  await g.play('fly', { text: 'Floor it into space', ship: car, theme: 'sky', path: [P(0, 2), P(150, 60, 20), P(400, 200, -30), P(700, 420, 20), P(1000, 700)], speed: 70, rings: 10, hazards: 5, fire: false, box: [12, 7], soft: true });
  await g.cut(async () => {
    const roland = g.actor('roland'), valium = g.actor('valium');
    g.cam.frame(valium, 'two', { from: roland }); valium.do('yawn'); g.fx('zzz', { at: valium.head }); roland.do('facepalm'); await g.wait(2);
  });
});

export default { id: 'runaway', cast: ['vespa', 'roland', 'dot', 'usher', 'minister', 'valium', 'organist', 'guest', 'guestf'], models: ['mercedes'], optional: ['dawdle', 'fleeBarks'], scenes: [outside, aisle, getaway] };
