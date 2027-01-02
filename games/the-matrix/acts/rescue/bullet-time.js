// Chapter 23: the rooftop, the dodge and the flight program.
import lines from './lines/bullet-time.js';
import { chapter, tallOr, narrow, markShot, TUNE, q, pause, scene, cut, cam, push, seat, captive, face, fall, corpse, shoot, arm, morph, ship, TANK, seatPilot, heliPoint, reclined, sub, norm, madd, mix3, hurt, slow, stop, squad, fresh, release, loadout, remember, local, lerp } from './common.js';
import { dodge, volley, search } from './mech.js';
import { ROOF as R, duelAt as D, B212, N, S, E, W } from './layout.js';
import { ROOF_SUN } from './looks.js';

const CAM = { dist: 3.6, shoulder: 0.5, height: 1.6 };
const bodies = g => { g.prop('debris').set({ state: 1 }); R.bodies.forEach((p, i) => corpse(g, 'body' + i, 'soldier', p, { front: i % 2, seed: 60 + i, data: { lod: 1 } })); };
const [PX, PY, PZ] = B212.pilot;
const cockpit = (g, h, o = {}) => push(g, heliPoint(h, [PX - 1.5, PY + 1.3, PZ + 2.0]), heliPoint(h, [PX, PY + 1.15, PZ]), { fov: 30, dur: 3, k: 0.12, ...o });
const lyingUp = (g, a) => { a.mode = 'fixed'; a.stopAnim(); a.pose('down'); };

export default chapter({
  id: 'bullet-time', lines, sets: ['gov-roof', 'neb-core', 'gov-office'],
  cast: ['neo:coat', 'trinity:assault', 'soldier', 'pilot', 'jones', 'smith', 'brown', 'morpheus:captive', TANK, 'neo:ship', 'trinity:ship', 'morpheus:ship'],
  clips: ['matrix_dodge', 'agent_dodge', 'dual_fire', 'standoff', 'get_up', 'glasses_off', 'phone_talk'],
  fx: ['agent_morph', 'muzzle_big', 'code_burst'],

  beats: [
    // ------------------------------------------------------------------ 1
    { id: 'rooftop', title: 'On the Roof', film: [6355, 6367], set: 'gov-roof', async run(g) {
      const k = loadout(g);
      const h = fresh(g, 'heli', { rotor: 0.5 });
      let pilot = seat(g, 'pilot', 'pilot', h.pos, 'sit_drive'); const off = seatPilot(g, pilot, h);
      g.hero('neo:coat', 'start', { kit: 'hero', remove: ['guns'], hp: k.hp, speed: k.speed, cam: CAM, perks: { melee: 1.3 } });
      const trinity = g.spawn('trinity', 'trinity:assault', 'start2', { team: 'hero' });
      g.music('action', { level: 0.9 });
      const melee = (at) => squad('cop_melee', at, { cast: 'soldier', prop: null, dmgMul: 1.2, gap: 1.3 });
      const first = g.spawn('sol0', 'soldier', 's1'); arm(first, 'rifle'); first.pose('rifle_aim');
      await scene(g, async () => {
        g.cam.handheld = 2;
        push(g, [-1.2, 1.2, 6.2], [-5.8, 1.3, 9.6], { fov: 46, dur: 2.5 });
        await g.say('roof.1');
        g.say('roof.2', { wait: false });
        await pause(g, 0.8);
      });
      g.hint('Close in and fight hand to hand. {counter} parries, {heavy} disarms.', 5);
      await g.fight({
        text: 'Take the roof', allies: [{ type: 'ally', actor: 'trinity', canKill: true }], alliesKill: true, foeHp: 1.3, drops: false, disarmEquip: false, meleeTokens: [1, 2, 3][g.difficulty] ?? 2, maxCorpses: 8, waveDelay: 1, healOnWave: 0.4, checkpoint: true,
        waves: [
          { foes: [{ type: 'soldier', actor: 'sol0' }, ...melee(['s2', 's3', 's4'])] },
          { text: 'More guards from the helipad', foes: [...melee(['s6', 's8', 's7']), ...squad('soldier', ['s5', 'steps_l'], { acc: 0.4, dmgMul: 1.3 })], stagger: 0.5, maxAlive: 4 },
        ],
      });
      release(g, trinity);
      await scene(g, async () => {
        cockpit(g, h);
        pilot.look(heliPoint(h, [-3, 1.5, 6])); pilot.emote('fear');
        await pause(g, 0.8);
        off();
        pilot = await morph(g, pilot, 'jones', 'jones', { dur: 1.6 }); seatPilot(g, pilot, h);
        pilot.look(heliPoint(h, [-3, 1.8, 6]));
        g.sfx('sting');
        await pause(g, 1.0);
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 2
    { id: 'dodge', title: 'Dodge This', film: [6367, 6421], set: 'gov-roof', async run(g) {
      fresh(g, 'heli', { rotor: 0.25 }); bodies(g);
      const neo = g.hero('neo:coat', [...D(0, 0, 0), -1.2], { kit: 'hero', control: 'none', cam: CAM });
      const trinity = g.spawn('trinity', 'trinity:assault', 'wait', { team: 'hero' });
      let jones = g.spawn('jones', 'jones', 'pad_edge');
      g.music('tension', { level: 0.6 });
      await scene(g, async () => {
        // Over his shoulder, then low on the stride.
        cam(g, jones.at(0.7, 2.0, -1.8), mix3(trinity.chest, neo.chest, 0.5), { fov: 40, aperture: 0.2 });
        await g.leap(jones, 'pad_foot', q(g, 0.7), { arc: 0.3 });
        g.sfx('land', { pos: jones.pos });
        jones.walk('agent', { speed: 1.5 });
        await pause(g, 0.3);
        const jp = [...jones.pos], jy = jones.yaw;
        await g.cam.shot({ pos: local(jp, jy, 0.5, 0.22, -1.5), look: local(jp, jy, -0.6, 0.75, 12), fov: 46, dur: q(g, 2), linear: true, to: { pos: local(jp, jy, 0.5, 0.22, 0.6) }, aperture: 0.4 });
        face(g, trinity, { d: 1.0, ang: 0.2 }); trinity.emote('surprise');
        await pause(g, 0.8);
        face(g, neo, { yaw: E, d: 1.3, ang: 0.5 }); neo.turn(jones);
        await pause(g, 0.9);
      }, { keepCamera: true });
      jones.place('agent'); neo.place('duel'); neo.turn(jones, true); jones.turn(neo, true);
      arm(neo, 'dual_pistol'); neo.pose('dual_aim'); neo.anim('quickdraw', { upper: true }); g.sfx('cock');
      g.music('action_big', { level: 0.8 });
      // Long lens past Neo onto the Agent, the glass tower behind him.
      cam(g, tallOr(g, D(-0.75, 1.95, -3.6), D(-1.0, 1.55, -3.0)), tallOr(g, D(0.3, 1.3, 10), D(0.5, 1.35, 10)), { fov: 32, aperture: 0.3, keep: [jones, neo] });
      const home = [...jones.pos]; let sway = 0, swayT = 0;
      await volley(g, {
        label: 'Fire on the Agent',
        onShot: n => {
          const miss = [home[0] + 6, g.rand.range(0.9, 1.7), home[2] + g.rand.range(-0.5, 0.5)];
          shoot(g, neo, miss, { up: 1.48 });
          if (n % 3 === 0) g.fx('impact', { pos: [R.x, 0.6, home[2] + g.rand.range(-1, 1)], normal: [-1, 0, 0], surface: 'concrete' });
          g.shake(0.08);
          if (n === 8) cam(g, D(-0.8, 1.15, 5.2), D(0.3, 1.15, 10), { fov: 36, aperture: 0.2 });
          if (n === 20) cam(g, tallOr(g, D(1.5, 1.0, -5.5), D(7.5, 1.0, 4.5)), tallOr(g, D(0.45, 1.4, 8), D(0, 1.4, 5)), { fov: tallOr(g, 40, 62), aperture: 0.1, keep: [neo, jones] });
          if (n === 28) cam(g, D(1.2, 1.5, 1.6), D(0, 1.5, 0.2), { fov: 38, aperture: 0.4 });
          if (n % 5 === 0) { jones.anim('agent_dodge'); swayT = (n / 5) % 2 ? 0.7 : -0.7; g.sfx('whoosh', { pos: jones.pos, vol: 0.6 }); }
          jones.effect('ghost', 0.8);
        },
        update: (s, dt, on) => {
          sway = lerp(sway, on ? swayT : 0, 1 - Math.exp(-14 * dt)); jones.pos[2] = home[2] + sway;
          if (!on) jones.effect('ghost', Math.max(0, (jones.fx.ghost || 0) - dt * 3));
        },
      });
      jones.effect('ghost', 0); jones.pos = [...home]; jones.stopAnim();
      g.sfx('dry_fire'); g.after(0.25, () => g.sfx('dry_fire'));
      await scene(g, async () => {
        face(g, neo, { d: 1.3, ang: 0.75, dy: -0.1 }); neo.emote('fear', 0.8);
        await g.say('help.1');
        arm(jones, 'deagle'); jones.pose('pistol_aim'); jones.anim('quickdraw', { upper: true }); g.sfx('cock', { pos: jones.pos });
        push(g, jones.at(-0.9, 1.45, 2.6), jones.at(0.1, 1.45, 0.2), { fov: 34, dur: 1.5 });
        await pause(g, 1.0);
      }, { keepCamera: true });
      arm(jones, 'deagle'); jones.pose('pistol_aim');
      g.music('bullet_time', { level: 0.8 });

      // The first rounds: lean away from each.
      cam(g, tallOr(g, D(0.6, 2.3, -4.2), D(1.1, 1.75, -3.4)), tallOr(g, D(0.2, 1.0, 8), D(0.2, 1.3, 8)), { fov: 42, aperture: 0.2, keep: [neo, jones] });
      if (!g.quick) g.slowmo(0.5);
      const muzzle = () => jones.at(0.1, 1.5, 0.65);
      const got = await dodge(g, {
        label: 'Dodge', cues: [[-1, 0], [1, 0], [0, -1]], tele: 0.6, window: 0.9, gap: 0.45,
        onCue: () => { g.fx('flash', { pos: muzzle(), scale: 0.5 }); },
        onDodge: ([dx, dy], ok) => {
          const tgt = neo.at(0, 1.4, 0);
          shoot(g, jones, ok ? neo.at(-dx * 0.5, 1.4, -6) : tgt, { weapon: 'deagle', up: 1.5 });
          g.combat.fireBullet(muzzle(), neo.at(0, 1.35, 0), { speed: 30, harmless: true, trail: true, life: 0.6 });
          // Screen right is Neo's right, since the camera sits behind him.
          if (ok) { neo.anim(dy < 0 ? 'duck' : dx < 0 ? 'dodge_l' : 'dodge_r', { root: false }); g.sfx('bullet_by'); }
          else { neo.anim('hit_shot'); hurt(g, 0.6); }
        },
      });
      g.slowmo(1); remember(g, 'dodges', got);
      arm(neo, null); neo.pose('idle_tense'); neo.stopAnim();

      // Along the barrel, then the orbit.
      cam(g, jones.at(tallOr(g, 0.6, 1.1), 1.75, -1.6), neo.at(tallOr(g, 0, 0.6), 1.0, 0), { fov: 34, aperture: 0.3, keep: [neo] });
      // His body leans back from where he stands; a tall screen needs that centred and more room around it.
      const n = narrow(g), off = g.on('bulletTime', e => { if (e.phase === 'orbit') markShot(g, { focus: D(0, 0.75, -0.3), span: 1.3 }); });
      await g.combat.bulletTime({ actor: neo, from: jones, count: 6, dur: TUNE.orbitSec + 1, scale: TUNE.orbitScale, clip: 'matrix_dodge',
        qte: { action: 'dodge', label: 'Bend away', window: 2, slow: 0.2 }, a0: 0.5, a1: -2.3, radius: 3.0 + n * 0.8, radiusTo: 2.4 + n * 1.0, height: 1.25, heightTo: 0.85, up: 0.85, fov: 46, keepCamera: true, holdPose: true });
      off();
      g.control('none'); g.slowmo(1);

      await scene(g, async () => {
        // Grazed.
        cam(g, D(2.2, 1.1, 0.6), D(0.1, 0.75, -0.4), { fov: 40, aperture: 0.5 });
        g.fx('blood_mist', { pos: D(0.15, 0.65, -0.2) }); g.sfx('impact_flesh'); g.sfx('hurt'); hurt(g, 0.7);
        neo.effect('blood', 0.3);
        await pause(g, 0.5);
        neo.anim('knockdown', { hold: true }); neo.data.ragdoll = false;
        g.after(0.6, () => g.sfx('body_fall', { pos: neo.pos }));
        await g.cam.shot({ pos: D(0.2, 3.4, 0.3), look: D(0, 0.2, -0.5), fov: 44, dur: q(g, 1.8), to: { pos: D(0.15, 2.8, 0.2) } });
        jones.place('agent_near'); jones.turn(neo, true); jones.look(D(0, 0.2, -0.6));
        jones.aim = { to: D(0, 0.3, -0.5), w: 1 };
        // Up past him into the sun.
        const sd = norm([ROOF_SUN[0], 0, ROOF_SUN[2]]), eye = madd([jones.pos[0], 0.35, jones.pos[2]], sd, -1.5);
        push(g, eye, madd(jones.at(0, 1.5, 0), norm(ROOF_SUN), 0.5), { fov: 58, dur: 2, k: 0.05, aperture: 0.2 });
        await pause(g, 1.3);
        face(g, jones, { d: 1.4, ang: -0.75, up: -0.3 });
        await g.say('human.1');
      }, { keepCamera: true });
      neo.stopAnim(); lyingUp(g, neo); neo.place('duel'); neo.effect('blood', 0.3);
      jones.place('agent_near'); jones.turn(neo, true); jones.aim = { to: D(0, 0.3, -0.5), w: 1 };

      // Hand over to Trinity for the finish.
      g.possess(trinity, { control: 'none', cam: CAM });
      trinity.place('flank'); arm(trinity, 'pistol'); trinity.pose('pistol_aim');
      trinity.aim = { to: jones.eye, w: 1 };
      g.sfx('cock'); g.music('none', { fade: 0.2 });
      jones.look(trinity);
      push(g, tallOr(g, D(0.1, 1.65, -0.6), D(0.7, 1.6, -0.3)), D(0.68, 1.55, 1.7), { fov: 42, dur: 4, k: 0.06, aperture: 0.5, keep: [trinity, jones] });
      await pause(g, 0.6);
      await g.say('dodge.1');
      await g.qte({ action: 'attack', label: 'Fire', window: 2.2 });
      await scene(g, async () => {
        // Wide profile against the helicopter.
        trinity.place([...D(0.9, 0, 2.6), -2.2]); trinity.turn(jones, true);
        cam(g, tallOr(g, D(3.4, 0.9, -1.6), D(4.6, 0.75, 0.9)), tallOr(g, D(0.3, 1.25, 1.8), D(0, 1.25, 1.0)), { fov: 46, aperture: 0.15, keep: [trinity, jones] });
        await pause(g, 0.25);
        const dir = norm(sub(jones.eye, trinity.at(0.1, 1.55, 0.6)));
        shoot(g, trinity, jones.eye, { weapon: 'pistol' });
        g.fx('muzzle_big', { pos: trinity.at(0.1, 1.55, 0.65), dir }); g.fx('hit_heavy', { pos: jones.eye, dir });
        g.shake(TUNE.shakeHeavy); g.flash(0.3); stop(g, TUNE.hitStopHeavyMs); slow(g, 0.3, 1.0);
        jones.aim = null; jones.turn(trinity, true); arm(jones, null);
        fall(g, jones, 'death_back'); jones.data.ragdoll = false;
        g.leap(jones, D(-0.9, 0, 1.5), q(g, 0.7), { face: false, arc: 0.3 });
        await pause(g, 1.5);
        trinity.aim = null; trinity.pose('idle');
        cam(g, jones.at(1.5, 1.7, 0.6), jones.at(0, 0.2, -0.1), { fov: 42 });
        jones.stopAnim(); jones.pose('dead_back');
        const p = await morph(g, jones, 'pilot', 'pilot', { dur: 1.2, spawn: { solid: false } });
        p.alive = false; p.hp = 0;
        await pause(g, 0.8);
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 3
    { id: 'upload', title: 'Flight Program', film: [6421, 6467], set: 'gov-roof', stage: { variant: 'calm' }, async run(g) {
      let h = fresh(g, 'heli', { rotor: 0 }); bodies(g);
      corpse(g, 'pilot', 'pilot', [...D(-0.9, 0, 1.5), 0.6]);
      let neo = g.hero('neo:coat', 'duel', { kit: 'runner', control: 'none', cam: CAM });
      let trinity = g.spawn('trinity', 'trinity:assault', [...D(0.9, 0, -0.2), N]);
      lyingUp(g, neo); neo.effect('blood', 0.2);
      g.music('resolve', { level: 0.3 });
      await scene(g, async () => {
        push(g, D(-2.2, 3.0, -2.0), D(0.3, 0.6, 0), { fov: 42, dur: 3 });
        trinity.anim('reach'); await pause(g, 0.6);
        neo.mode = 'ground'; neo.pose('idle'); await neo.anim('get_up', { dur: q(g, 1.6) });
        neo.place([...D(0, 0, -0.6), E]); trinity.place([...D(0, 0, 0.8), W]);
        await g.talk(['how.1'], { kinds: ['close'] });
      }, { keepCamera: true });
      neo.stopAnim(); neo.mode = 'ground'; neo.pose('idle'); neo.place([...D(0, 0, -0.6), E]); trinity.place([...D(0, 0, 0.8), W]);
      face(g, neo, { d: 1.5, ang: 0.6, dy: -0.12, fov: 36, lift: 0.07, k: 0.05, dur: 8 });
      await g.choose([{ line: 'how_a.1' }, { line: 'how_b.1' }], { prompt: 'She saw what you did.' });
      await scene(g, async () => {
        await g.talk(['how2.1', 'how2.2'], { kinds: ['close', 'ots'] });
        neo.look(h.pos); neo.turn(h.pos);
        push(g, [-5, 1.0, -6], heliPoint(h, [0, 2.2, -1.8]), { fov: 40, dur: 4, k: 0.08, aperture: 0.1 });
        await g.say('fly.1');
        trinity.turn(neo, true); face(g, trinity, { d: 1.0, ang: 0.3 });
        trinity.anim('glasses_off'); await pause(g, 0.6); trinity.glasses = false;
        await g.say('fly.2');
        trinity.hold('cellphone'); trinity.anim('phone_answer', { upper: true }); g.sfx('dial');
        await pause(g, 0.8);
      }, { keepCamera: true });

      await cut(g, 'neb-core');
      const c = ship(g, { jacked: true });
      const tank = g.hero(TANK, 'operator', { control: 'none' }); tank.pose('operate');
      const o = g.anchor('operator');
      await scene(g, async () => {
        face(g, tank, { d: 1.15, ang: 1.0 });
        await g.say('call.1');
        push(g, local(o, o[3], 1.6, 2.0, -2.8), local(o, o[3], 0, 1.5, 1), { fov: 46, dur: 5 });
        await g.say('call.2');
        await g.say('call.3');
      }, { keepCamera: true });
      cam(g, local(o, o[3], 0.7, 1.9, -1.4), local(o, o[3], 0, 1.7, 1.4), { fov: 46 });
      g.sfx('typing');
      await search(g, { onFound: () => g.say('call.4', { wait: false }) });
      await g.until(() => !g.line, 3);
      await scene(g, async () => {
        reclined(g, c.trinity, { d: 0.75, dur: 1.5 });
        c.trinity.effect('code', 0.6); c.trinity.anim('spasm', { dur: 1, upper: true });
        await pause(g, 1.2);
      }, { keepCamera: true });

      await cut(g, 'gov-roof', { variant: 'calm' });
      h = fresh(g, 'heli', { rotor: 0 }); bodies(g);
      corpse(g, 'pilot', 'pilot', [...D(-0.9, 0, 1.5), 0.6]);
      neo = g.hero('neo:coat', [...D(0, 0, -0.6), E], { kit: 'runner', cam: CAM });
      trinity = g.spawn('trinity', 'trinity:assault', [...D(0, 0, 0.8), W], { glasses: false });
      await scene(g, async () => {
        face(g, trinity, { d: 0.95, ang: 0.25, fov: 30 });
        trinity.emote('sleep'); trinity.effect('code', 0.5); g.sfx('code', { vol: 0.6 });
        await g.tween(q(g, 1.0), u => trinity.effect('code', 0.5 * (1 - u)));
        trinity.emote('focus');
        await g.say('go.1');
      }, { cam: { yaw: N } });
      trinity.effect('code', 0);
      g.music('rescue', { level: 0.6 });
      trinity.run(['steps', 'steps_top', 'board2'], { speed: 6 });
      await g.reach('steps', { text: 'Run to the helicopter', r: 2.5, keep: true });
      await g.reach('board', { r: 2.2 });
      await scene(g, async () => {
        neo.place([5, 0, -6, N]); trinity.place([6.5, 0, -7, N]);
        neo.run(['steps', 'steps_top', 'board']); trinity.run(['steps', 'steps_top', 'board2']);
        await g.cam.shot({ pos: [3, 1.1, 1], look: [2, 2.4, -20], fov: 46, dur: q(g, 2.2), to: { pos: [3.5, 1.5, -2] }, aperture: 0.1 });
      }, { keepCamera: true });

      await cut(g, 'gov-office', { variant: 'wet' });
      captive(g).effect('wet', 1);
      const smith = g.spawn('smith', 'smith', [1.6, 0, -0.6, 1.0], { fx: { wet: 1 } });
      g.spawn('brown', 'brown', [1.3, 0, 1.9, 1.6], { fx: { wet: 1 } });
      const jones = g.spawn('jones', 'jones', 'door_out', { fx: { wet: 1 } });
      g.music('tension', { level: 0.6 });
      await scene(g, async () => {
        g.prop('door').to({ state: 1 }, 0.4); g.sfx('door_open');
        push(g, [-0.6, 1.65, -2.6], [3.6, 1.5, 1.2], { fov: 44, dur: 3, keep: [jones, smith] });
        jones.walk('door_in'); smith.look(jones);
        await pause(g, 2);
      }, { keepCamera: true });
    } },
  ],
});
