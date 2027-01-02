// 7. Radar, Jammed.
import { scene, bridge, cab, car, cabin, flight, jolt } from '../../core/blocking.js';
import { v3, vadd, vmix, lerp } from '../../core/util.js';

// The car hangs in the beam beneath Spaceball One.
function snared(g, drop = 120) {
  const big = g.ship('sb1', 'spaceball1', [0, 0, 0], { st: { bay: 1 } }), bay = big.mark(big.def.marks.beam ? 'beam' : 'bay');
  const c = g.ship('car', 'mercedes', [bay.x, bay.y - drop, bay.z + drop * 0.8], { yaw: 0.6 });
  const beam = g.emitter('tractor', bay, { to: c, scale: 3 });
  return { big, c, bay, beam };
}

const caught = scene('caught', 'Going in reverse', 20, [1189, 1206], 'space', async g => {
  g.music('tension');
  // Try to outrun the beam. Nobody outruns the beam.
  const { c, bay, beam } = snared(g);
  beam.stop(); c.place([bay.x + 150, bay.y - 10, bay.z - 700], 0);
  await g.play('fly', { text: 'Outrun Spaceball One', ship: c, path: [[c.x, c.y, c.z], [c.x + 10, c.y - 20, c.z + 300], [c.x - 10, c.y - 60, c.z + 600], [c.x - 60, c.y - 100, c.z + 850]], speed: 65, rings: 8, hazards: 0, chaser: 'fighter', chaserLabel: 'Lead', fire: false, soft: true, hpLabel: 'Paintwork', box: [12, 7] });
  c.place([bay.x, bay.y - 120, bay.z + 96], 0.6); c.pitch = c.roll = 0;
  g.emitter('tractor', bay, { to: c, scale: 3 });
  c.move({ to: vmix(c, bay, 0.3) }, 6, 'linear'); g.sfx('tractor');
  await g.cut(async () => {
    await g.shipShot(c, { a: 0.2, a2: 0.5, d: 5, d2: 4, h: -0.5, dur: 3.5, fov: 60, look: [0, 1, 0] });
    await g.stage('car', { cut: true, look: { base: 'car', sun: 0x80b0ff, hemiC: 0x6080ff } });
    const { vespa, dot } = car(g); jolt(g, 0.5); g.tremor(0.2); vespa.do('gasp');
    await g.talk('caught', { cover: cabin(g, 'est') }); dot.do('shrug'); await g.wait(0.5);
  });
});

const spotted = scene('spotted', 'Bad Barf', 21, [1206, 1250], 'rv', async g => {
  g.music('tension');
  const { starr, barf } = cab(g);
  g.outside('sb1', 'spaceball1', 1400, { x: 0.3, y: 0.05, yaw: 1.9 });
  await g.cut(async () => {
    g.cam.shot('wind'); await g.wait(1.5);
    await g.talk('spotted', { cover: cabin(g), grab: async () => { g.cam.shot('cab'); barf.do('reach'); await g.wait(0.35); starr.do('grab'); g.sfx('slap'); await g.wait(0.4); barf.set('ears', 0); } });
  });
  g.possess(starr, { control: 'none' }); g.cam.shot('cab');
  await g.play('steps', { text: 'Prepare the secret weapon', list: true, steps: [
    { label: 'Arm the launcher', fn: () => starr.do('press') },
    { label: 'Select raspberry', button: 'b', fn: () => { barf.do('press'); g.toast('Strawberry rejected'); } },
    { label: 'Lower the scope', button: 'c', kind: 'hold', dur: 0.8, sfx: 'servo', onK: (g, s, k) => g.props.get('scope')?.set('down', k), fn: () => { g.props.get('scope')?.set('down', 1); } },
  ] });
  await g.chat('scope', { cover: cabin(g) });
});

const scope = scene('scope', 'One jar of raspberry', 21, [1250, 1291], 'space', async g => {
  g.music('sneak');
  const { big } = snared(g), dish = big.mark('radar');
  const e = g.ship('eagle', 'eagle5', [dish.x + 300, dish.y + 80, dish.z + 900]);
  await flight(g, { text: 'Sneak up on Spaceball One', merch: 'Spaceballs: the jam jar', ship: e, path: [[dish.x + 300, dish.y + 80, dish.z + 900], [dish.x + 200, dish.y + 60, dish.z + 600], [dish.x + 120, dish.y + 40, dish.z + 300], [dish.x + 60, dish.y + 30, dish.z + 160]], speed: 60, rings: 7, hazards: 6, fire: false, soft: true });
  await g.cut(() => g.talk('fire', { upto: 1, nocam: true }));
  g.after(1, () => g.bark('scopeBarks.1'));
  e.hide();
  g.cam.shot({ pos: g.pos(e), at: dish, fov: 30 });
  const mark = g.prop('dish', { at: dish, shape: 'none' });
  await g.play('aim', { text: 'Jam the radar', hint: 'Hold the sight on the dish to lock on, then fire the jam.', preset: 'jam', targets: [{ thing: mark, r: 0.14 }], wobble: 0.08, single: true, gap: 1.2, color: 0xc01030, scale: 20, barks: { miss: 'scopeBarks' } });
  await g.cut(async () => {
    e.show(); e.face(dish);
    const jar = g.item('jam', e.mark('nose'), { scale: 6 });
    g.sfx('whoosh');
    g.cam.drive(c => { c.at = g.pos(jar); c.pos = vadd(jar, v3(4, 2, 8)); c.fov = 50; });
    await jar.move({ to: dish, roll: 12, pitch: 6 }, 1.8, 'linear');
    jar.remove(); big.set('jam', 1);
    g.cam.shot({ pos: vadd(dish, v3(40, 15, 50)), at: dish, fov: 45 });
    g.fx('splat', { at: dish, scale: 25, color: 0xc01030 }); g.fx('glass', { at: dish, scale: 10 }); g.sfx('splat'); g.sfx('glass'); g.shake(0.5);
    await g.wait(1.8);
  });
});

const trouble = scene('trouble', 'Bleeps, sweeps and creeps', 22, [1291, 1361], 'bridge', async g => {
  g.music('none');
  const { helmet, sandurz } = bridge(g, { visor: 1, helmet: g.at('mid', 0.8, 6), sandurz: g.at('mid', -0.8, 6) });
  const radar = g.spawn('radar', 'radar', 'radarTech', { held: 'mic' }), rd = g.prop('radar');
  const S = { kind: 'radar', mode: 'static', jam: 0 };
  await g.cut(async () => {
    g.cam.shot('radar'); g.screen(S); g.sfx('static'); radar.do('press'); await g.wait(1.5); g.screen(null);
    g.sfx('bleeps'); radar.do('shrug'); await g.wait(0.8);
    await g.talk('trouble', {
      arrive: async () => { g.cam.shot('radar'); await g.block({ helmet: [3.1, 9.7], sandurz: [2.1, 8.9], radar: [4.5, 10.0] }, { speed: 3.5 }); g.pair(radar, helmet, true); sandurz.face(radar, true); },
      rip: async () => { await g.smack(helmet, radar, 'grab', { sfx: 'rip', fx: 'sparks', wait: 0.3 }); radar.hold(null); helmet.hold('mic'); },
    });
    helmet.hold(null);
  });
  // The player performs the radar noises.
  g.possess(radar, { control: 'none' });
  const noise = { bleeps: 'bleeps', sweeps: 'sweeps', creeps: 'creeps' };
  const demo = k => async () => { g.cam.frame(radar, 'close'); g.sfx(noise[k]); radar.do(k === 'creeps' ? 'twirl' : 'point'); g.fx('notes', { at: radar.head, scale: 0.5 }); await g.wait(1); };
  await g.chat('bleeps', { upto: 8, bleeps: demo('bleeps'), sweeps: demo('sweeps') });
  await demo('creeps')();
  // an open arc, so the performer and his audience all face the house
  const marks = [radar, helmet, sandurz].map(a => [a, [a.x, a.y, a.z, a.yaw]]);
  radar.place([4.3, 0, 9.6]); helmet.place([2.9, 0, 9.3]); sandurz.place([2.0, 0, 10.0]);
  radar.face(Math.PI + 0.75, true); helmet.face(2.3, true); sandurz.face(2.2, true); helmet.look(radar); sandurz.look(radar);
  g.perform(radar, { with: [helmet, sandurz], yaw: 3.0, span: 2.0, below: 1.3, room: 0.55 });
  await g.play('rhythm', { text: 'Demonstrate the bleeps, the sweeps and the creeps', style: 'radar', act: ['point', 'wave', 'twirl'],
    onBeat: (g, s, i, r) => { if (i % 4 === 3) helmet.do('facepalm'); } });
  helmet.look(null); sandurz.look(null); for (const [a, m] of marks) a.place(m); g.cam.frame(radar, 'medium');
  await g.cut(async () => {
    await g.say('bleeps.9');
    await g.wait(0.4);
    await g.talk('taste', {
      drip: async () => { g.screen(S); S.jam = 1; rd.set('jam', 1); g.cam.shot('radar'); g.emitter('drip', v3(rd.x, rd.y + 1, rd.z), { color: 0xc01030 }); g.sfx('splat'); await g.wait(1.6); g.screen(null); },
      taste: async () => { helmet.face(rd); g.cam.frame(helmet, 'close'); helmet.do('reach'); await g.wait(0.6); helmet.do('drink', { speed: 1.5 }); g.sfx('slurp'); await g.wait(0.8); },
      bonk: async () => {
        // He storms straight into the lens.
        g.cam.frame(helmet, 'medium', { angle: 0, push: 0 }); const c = g.pos(g.cam.pos);
        await helmet.run([lerp(helmet.x, c.x, 0.8), lerp(helmet.z, c.z, 0.8)], { direct: true });
        g.sfx('bonk'); g.sfx('glass', { vol: 0.5 }); g.shake(1); g.flash(0.4); g.screen({ kind: 'crack' }); helmet.do('bonk'); g.fx('stars', { at: helmet.head });
        await g.wait(1.6); g.screen(null);
      },
    });
  });
});

export default { id: 'jam', cast: ['starr', 'barf', 'vespa', 'dot', 'helmet', 'sandurz', 'radar', 'trooper:crew'], models: ['spaceball1', 'mercedes', 'eagle5', 'fighter'], optional: ['scopeBarks'], scenes: [caught, spotted, scope, trouble] };
