// 10. Crash Landing.
import { scene, cab, cabin, planet, jolt, flight, rideOf, setFx } from '../../core/blocking.js';
import { party, tag, halt, parked, along, lead } from './common.js';
import { v3, vadd } from '../../core/util.js';

const descent = scene('descent', 'Nose up!', 32, [1860, 1898], 'space', async g => {
  g.music('action');
  planet(g, 'vega', [0, -1300, 1200]);
  const e = g.ship('eagle', 'eagle5', [0, 0, 0], { pitch: -0.3, st: { damage: 1 } });
  g.emitter('smoke', e, { off: [0, 0, -4], scale: 2 });
  await g.cut(async () => { g.drift(e, 30); await g.shipShot(e, { a: 1.0, a2: 1.6, d: 1.5, d2: 1.2, h: 0.3, dur: 2.5 }); });
  await g.stage('desert', { cut: true }); setFx(g, 'wreck', 0);
  const L = g.mark('landing'), P = (d, y, x = 0) => { const px = L.x - Math.sin(L.yaw) * d + Math.cos(L.yaw) * x, pz = L.z - Math.cos(L.yaw) * d - Math.sin(L.yaw) * x; return [px, Math.max(L.y, g.world.ground(px, pz)) + y, pz]; };
  const ship = g.ship('eagle', 'eagle5', P(900, 70), { st: { damage: 1 } });
  g.emitter('smoke', ship, { off: [0, 0, -4], scale: 1.5 });
  await flight(g, { text: 'Bring Eagle 5 down in one piece', merch: 'Spaceballs: the emergency parachute', theme: 'descent', ship, path: [P(900, 70), P(650, 50, 60), P(420, 36, -40), P(220, 26, 20), P(90, 20)], speed: 60, rings: 9, hazards: 8, fire: false, soft: true, barks: { hit: 'descentBarks' },
    onAt: [{ at: 0.05, fn: () => g.bark('descent.1', { force: true }) }, { at: 0.5, fn: () => g.bark('descentBarks.3') }] });
  await g.cut(async () => {
    const h = rideOf(g), end = v3(L.x, L.y + h, L.z);
    g.cam.shot({ pos: vadd(end, v3(Math.cos(L.yaw) * 15 + Math.sin(L.yaw) * 8, 2.5, -Math.sin(L.yaw) * 15 + Math.cos(L.yaw) * 8)), at: ship, fov: 50 });
    const hit = P(60, h); await ship.move({ to: hit, pitch: 0 }, 0.8, 'in');
    g.sfx('crash'); g.shake(1); setFx(g, 'wreck', 1); g.fx('sand', { at: hit, scale: 8 }); const dust = g.emitter('sandBlow', ship, { scale: 5 }); g.sfx('skid');
    await ship.move({ to: end, roll: 0 }, 2.2, 'out'); dust.stop(); ship.set('thrust', 0);
    g.fx('dust', { at: end, scale: 6 }); g.fx('debris', { at: end, scale: 2 }); await g.wait(1.5);
  });
});

const landed = scene('landed', 'Captain Moron', 33, [1898, 1990], 'rv', async g => {
  g.music('none');
  const { starr, barf } = cab(g), cover = cabin(g);
  const vespa = g.spawn('vespa', 'vespa', 'bunk', { pose: 'sit', solid: false }), dot = g.spawn('dot', 'dot', 'bunk2', { pose: 'sit', solid: false });
  await g.cut(async () => {
    jolt(g, 0.8); g.fx('dust', { at: 'aisle' }); await g.wait(0.8);
    await g.talk('landed', { turn: false, cover: (a, L, pre) => (a === starr || a === barf) && ['sit', 'drive'].includes(a.loop) ? cover(a, L, pre) : false,
      each: L => { if (L.id === 'landed.1') { vespa.pose('idle'); vespa.place(g.at('bunk', 0, 0.7)); vespa.face(dot, true); } if (L.id === 'landed.7') { starr.pose('idle'); starr.place([0.25, 0, 2.3]); starr.face(barf, true); } if (L.id === 'landed.11') starr.go('doorway', { speed: 2, face: vespa }); },
      belt: async () => { g.cam.frame(barf, 'medium'); barf.pose('idle'); barf.place(g.at('copilot', 0, -0.3)); await g.wait(0.25); g.sfx('boing'); barf.place('copilot'); barf.pose('sit'); barf.do('bump', { upper: true }); g.shake(0.2); } });
  });
  g.take(starr, { walk: true, at: g.free('aisle') });
  vespa.place(g.free('rear'));
  // The crash threw her luggage all over the aisle.
  const spill = [[0.2, 0.2], [-0.3, -0.6], [0.25, -1.4], [-0.2, -2.2]].map(([x, z], i) => ({ at: g.free([x, 0, z], 0.2), model: 'luggage', label: 'Shove aside' }));
  await g.play('stash', { text: 'Clear a path through her luggage and give that princess a piece of your mind', hint: 'Grab the spilled bags and toss them out of the way.', style: 'haul', label: 'Grab', goalLabel: 'Cleared', items: spill, to: g.free(g.at('galley', 0, -0.6), 0.3), hideLook: null, carry: 2, r: 1.1, time: 0,
    onDrop: () => g.sfx('thud', { vol: 0.5 }) });
  await g.reach(vespa, 'Now go and tell her off', { r: 1.8 });
  await g.cut(async () => {
    g.music('romance');
    starr.place('hatch'); vespa.place(g.at('hatch', 0, -1.3)); g.pair(starr, vespa, true); dot.pose('idle'); dot.place(g.free(g.at('hatch', 0.5, -2.6))); dot.face(starr, true);
    g.cam.frame(vespa, 'close', { from: starr }); g.emote(vespa, 'surprise'); g.fx('glitter', { at: vespa.head, scale: 0.5 }); await g.wait(1.3);
    g.cam.frame(starr, 'close', { from: vespa }); g.emote(starr, 'awe'); await g.wait(1.3);
    g.music('none'); g.sfx('scratch');
    barf.pose('idle'); barf.place('aisle'); barf.face(starr, true);
    await g.talk('face', { each: L => { if (L.id === 'face.5') { starr.place([-0.5, 0, -0.05]); vespa.place([-0.45, 0, -2.2]); barf.place([0.45, 0, -1.1]); barf.face([-1, -1.1], true); starr.face(barf, true); vespa.face(barf, true); barf.do('startle'); } if (L.id === 'face.6') { starr.face(barf); vespa.face(barf); } if (L.id === 'face.8') { barf.place([0.5, 0, 0.1]); barf.face(vespa, true); starr.place([-0.1, 0, -0.5]); vespa.place([0, 0, -1.9]); g.pair(starr, vespa, true); } } });
  });
}, { stage: { variant: 'desert' } });

const dryer = scene('dryer', 'Survival gear only', 34, [1990, 2095], 'desert', async g => {
  g.music('desert');
  parked(g, 'landing', { st: { thrust: 0, gear: 1, damage: 1, door: 1 } });
  const P = party(g, 'shipDoor'), { starr, barf, vespa, dot } = P;
  const stop = along(g, 'shipDoor', 'trek1', 1);
  g.possess(starr, { control: 'none' });
  const trunk = g.prop('trunk', { model: 'trunk', at: [0, 0, 0] }); trunk.ride(starr, 0.9, 0.5, 0, Math.PI / 2);
  barf.ride(starr, 1.8, 0, 0); barf.pose('carryHeavy'); starr.pose('carryHeavy');
  vespa.hold('parasol'); tag(g, [vespa, dot]);
  g.prop('cart', { model: 'cart', at: g.at('shipDoor', -4.2, -1.2, 0.5) });
  const legs = [0.25, 0.5, 0.75, 1].map(u => along(g, 'shipDoor', stop, u));
  starr.face(stop, true); barf.syncRide(); trunk.step();
  lead(g, starr, { ahead: 5.2, side: -0.2, up: 0.8, look: 1.15, shift: -0.9, fov: 36 });
  const nag = g.every(() => { barf.speed = starr.speed; });
  await g.play('balance', { text: 'Haul the princess’s “bare necessities” across the dunes', style: 'trunk', pose: null, load: null, keepCam: true, path: legs, speed: 1.7, label: 'Trunk', barks: { drop: 'haul' }, onLeg: (g, s, i) => { if (i < 4) g.bark('haul.' + i); } });
  nag(); halt([vespa, dot]);
  await g.cut(async () => {
    barf.ride(null); trunk.ride(null); starr.pose('idle'); barf.pose('idle');
    starr.place(g.by(stop, -1.3, 0.2)); barf.place(g.by(stop, 1.2, -0.2)); trunk.place(g.by(stop, 0.2, 1.0, -Math.PI / 2));
    vespa.place(g.by(stop, -1.0, 2.4, Math.PI)); dot.place(g.by(stop, 0.6, 3.0, Math.PI)); g.pair(starr, vespa, true); barf.face(vespa, true); dot.face(starr, true); g.sfx('thud');
    let dryerP;
    await g.talk('dryer', {
      open: async () => { g.cam.shot({ pos: g.by(stop, 3.4, 0.2, 0, 2.0), at: g.by(stop, 0, 0.9, 0, 1.0), fov: 45 }); g.cam.s.auto = true; starr.do('reach'); g.sfx('unlock'); await trunk.tween({ open: 1 }, 0.6); dryerP = g.prop('dryer', { model: 'bigdryer', at: [trunk.x, trunk.y + 0.5, trunk.z], yaw: trunk.yaw + 1.2 }); g.sfx('sting', { vol: 0.5 }); await dryerP.move({ y: trunk.y + 0.9 }, 0.5, 'back'); await g.wait(0.8); },
      drop: async () => { g.group([starr, vespa]); starr.do('throw'); const to = g.by(trunk, 0, 1.8); await dryerP.move({ to: [to[0], to[1] + 0.25, to[2]], arc: 0.8, roll: 1.4 }, 0.6, 'linear'); g.sfx('thud'); g.fx('sand', { at: to, scale: 1.5 }); vespa.do('gasp'); await g.wait(0.6); },
      echo: async () => { g.cam.shot({ pos: vadd(vespa, v3(30, 12, 30)), at: vespa, fov: 50, to: { pos: vadd(vespa, v3(45, 18, 45)) }, dur: 2.5 }); g.fx('shockwave', { at: vespa, scale: 3 }); await g.wait(2.2); },
    });
    await g.talk('angry', { each: L => { if (L.id === 'angry.1') { starr.place(g.by(stop, -1.5, 1.0)); g.pair(starr, vespa, true); } },
      lift: async () => { vespa.hold(null); vespa.go(along(g, stop, 'camp', 0.5)); dot.follow(vespa, 1.5); trunk.set('open', 0); starr.place(g.by(stop, -0.9, 0.9)); barf.place(g.by(stop, 0.9, 0.9)); starr.do('pickup'); barf.do('pickup'); await g.wait(0.5); starr.pose('carry'); barf.pose('carry'); trunk.move({ y: trunk.y + 0.6 }, 0.3); } });
  });
  g.setLook('golden');
  await g.cut(async () => { g.cam.shot({ pos: vadd(g.pos(stop), v3(-14, 5, -14)), at: g.pos(along(g, stop, 'camp', 0.4)), fov: 50 }); for (const a of [starr, barf]) a.go(along(g, stop, 'camp', 0.6)); await g.wait(2.5); });
});

export default { id: 'crash', cast: ['starr', 'barf', 'vespa', 'dot'], models: ['eagle5', 'vega', 'trunk', 'bigdryer', 'luggage', 'cart'], scenes: [descent, landed, dryer] };
