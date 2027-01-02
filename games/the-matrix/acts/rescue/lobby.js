// Chapter 22: the lobby shootout and the cable ride.
import lines from './lines/lobby.js';
import { chapter, tallOr, TUNE, q, pause, heard, unheard, scene, cut, cam, push, seat, captive, gripHead, face, fall, corpse, shoot, burst, arm, chatter, ride, glide, hurt, slow, stop, squad, fresh,
  single, two, insert, place, track, sayCut, narrow, clipOr,
  LOADOUTS, EDGES, setLoadout, hasLoadout, loadout, remember, seatPilot, heliPoint, clamp, lerp, easeOut } from './common.js';
import { timing, cableRide, strain } from './mech.js';
import { assault, preWreck, wear, allyCartwheel } from './assault.js';
import { LOBBY as L, SHAFT as H, B212, N, S, E, W } from './layout.js';
import { sprinklers } from './sets/gov-office.js';

const HALLCAM = { dist: 3.3, shoulder: 0.55, height: 1.6 };
const POST = [-1.15, 0, 7.8];   // where the guard with the wand stops Neo
const CARCAM = { dist: 1.6, shoulder: 0.3, height: 1.6, fov: 65 };

function pair(g, a, b, o = {}) {
  const k = loadout(g);
  const neo = g.hero('neo:coat', a, { kit: 'hero', hp: k.hp, speed: k.speed, cam: HALLCAM, ...(o.armed === false ? {} : { weapon: k.weapon, ammo: k.ammo, weapons: ['dual_pistol'], perks: k.perks }) });
  const trinity = g.spawn('trinity', 'trinity:coat', b, { team: 'hero' });
  if (o.armed !== false) arm(trinity, 'dual_pistol');
  return { neo, trinity, k };
}
const ally = { type: 'ally_gunner', actor: 'trinity', weapon: 'dual_pistol', canKill: true, cover: 0, range: [3, 30] };
const fight = (g, k, spec, o) => assault(g, { allies: [ally], waveDelay: 1.5, focusDrain: k.stunt < 1 ? 0.7 : 1, focus: k.stunt < 1 ? 1 : undefined, ...spec }, { stunt: k.stunt, ...o });
const say = (g, id, o) => g.say(id, { wait: false, ...o });
const bodies = (g, list) => list.forEach((p, i) => corpse(g, 'body' + i, 'soldier', p, { front: i % 2, seed: 40 + i, data: { lod: 1 } }));
const BODIES = [[-2, 0, 1, 0.4], [2.5, 0, -2, 2], [-6.5, 0, -3, 1], [1, 0, -8, 4], [6.4, 0, -9, 0.3], [-1.5, 0, -12, 2.6], [2.4, 0, -16, 1.2], [-6.6, 0, -15, 5]];

// Both riders clipped to the cable.
function hang(clampP, neo, trinity, x, y, z) {
  const [cx, cz] = H.cable;
  clampP.pos = [cx + x, y + 2.0, cz + z];
  neo.pos = [cx + x + 0.3, y, cz + z]; neo.yaw = W;
  trinity.pos = [cx + x - 0.28, y - 0.12, cz + z]; trinity.yaw = E;
  neo.ik = { handR: [cx + x, y + 1.95, cz + z], handL: [cx + x, y + 1.82, cz + z] };
  trinity.ik = { handR: [cx + x, y + 1.74, cz + z], handL: [cx + x, y + 1.62, cz + z] };
}

// The office, just after the interruption.
function officeCast(g, o = {}) {
  const m = captive(g);
  const smith = g.spawn('smith', o.glasses ? 'smith' : 'smith:noglasses', o.smith || [0.3, 0, -0.9, S]);
  const brown = g.spawn('brown', 'brown', o.brown || [2.4, 0, 0.6, -1.9]);
  const jones = g.spawn('jones', 'jones', o.jones || [3.0, 0, 1.9, -2.0]);
  return { m, smith, brown, jones };
}

export default chapter({
  id: 'lobby', lines, sets: ['gov-lobby', 'gov-office', 'gov-shaft', 'gov-roof'],
  cast: ['neo:coat', 'trinity:coat', 'trinity:assault', 'guard', 'soldier', 'cop:tactical', 'civilian', 'civilianf', 'smith', 'smith:noglasses', 'brown', 'jones', 'morpheus:captive', 'pilot'],
  clips: ['coat_open', 'cartwheel', 'wall_run_l', 'wall_run_r', 'slide', 'dive_shoot', 'flying_kick', 'hang', 'climb_up'],
  fx: ['debris', 'dust', 'brass_rain', 'explosion', 'muzzle', 'shell'],

  beats: [
    // ------------------------------------------------------------------ 1
    { id: 'checkpoint', title: 'The Checkpoint', film: [6064, 6121], set: 'gov-lobby', async run(g) {
      const { neo, trinity } = pair(g, 'start', 'start2', { armed: false });
      const guards = ['g1', 'g2', 'g3', 'g4', 'g5'].map((a, i) => g.spawn('guard' + (i + 1), 'guard', a, { seed: 11 + i, base: i === 2 ? 'arms_crossed' : 'idle' }));
      guards[0].hold('wand');
      const civs = [['civilian', 'civ1'], ['civilianf', 'civ2'], ['civilian:old', 'civ3']].map(([c, a], i) => g.spawn('civ' + i, c, a, { seed: 70 + i }));
      trinity.hold('duffel');
      g.music('tension', { level: 0.3 });
      g.grade({ fade: 1 }, true); g.fadeIn(1);
      await scene(g, async () => {
        // Boots on marble, backing away low in front of him as he leaves the revolving door.
        g.prop('revdoor').to({ state: 1 }, q(g, 3));
        neo.walk([0.6, 0, 17.5, N], { speed: 1.5 }); trinity.walk([-0.8, 0, 18, N], { speed: 1.5 });
        track(g, neo, [0.25, 0.12, -1.25], 0.5, { up: 0.2, drift: [-0.1, 0, -0.2], dur: 2.6, aperture: 0.6, light: false });
        await pause(g, 2.6);
        // Over his shoulder toward the checkpoint.
        const her = () => track(g, trinity, [0.9, -0.05, -1.9], 0.5, { x: -0.25, y: 0.25, aperture: 0.7 });
        if (narrow(g) > 0.4) { her(); await g.say('enter.1'); }
        else { track(g, neo, [0.42, 0.02, 1.5], 1.1, { x: -0.3, y: 0.3, aperture: 0.4, light: false, keep: [neo] }); await sayCut(g, 'enter.1', 0.5, her); }
        neo.stop(); trinity.stop();
      });
      neo.stop(); trinity.stop();
      if (!hasLoadout(g)) {
        // Cold start: choose here what would have been chosen in the Construct.
        const pick = await g.choose(Object.keys(LOADOUTS).map(k => ({ text: `${LOADOUTS[k].label}: ${LOADOUTS[k].blurb}`, value: k })), { prompt: 'What is under the coat?' });
        const edge = await g.choose(Object.keys(EDGES).map(k => ({ text: `${EDGES[k].label}: ${EDGES[k].blurb}`, value: k })), { prompt: 'And one more edge.' });
        setLoadout(g, pick, edge);
        const k = loadout(g); neo.hp = neo.maxHp = k.hp; g.combat.speedMul = k.speed; if (neo.f) neo.f.speedMul = k.speed;
      } else { const k = loadout(g); setLoadout(g, k.id, k.edgeId); g.toast(`${k.label} · ${k.edge.label}`, 3.5); }
      const k = loadout(g);
      g.combat.walkOnly = true; if (neo.f) neo.f.walkOnly = true;
      chatter(g, [0.6, 'enter.2']);
      trinity.walk('xray_in', { speed: 1.8 });
      await g.reach('approach', { text: 'Walk up to the security checkpoint', r: 1.6 });

      const g1 = guards[0];
      await scene(g, async () => {
        trinity.place('xray_in'); trinity.hold(null);
        const bag = g.prop('bag').show(true);
        insert(g, [L.xray.x, 0.95, L.gate + 1.05], 0.55, 1.25, { el: 0.08, fov: 26, dur: 2, k: 0.05 });
        g.sfx('servo', { pos: bag.pos, vol: 0.5 });
        await bag.to({ pos: [L.xray.x, 0.78, L.gate + 0.2] }, q(g, 1.6), t => t);
        bag.set({ pos: [L.xray.x, 0.78, L.gate - 1.2] });
        // Tight on the lamp bar as it runs red, his brow rising into the frame beneath it; then his face against the bright glazing.
        neo.place([0, 0, L.gate + 0.1, N]); neo.walk([0, 0, 8.4, N], { speed: 1.1, direct: true });
        place(g, [-0.1, 1.6, L.gate - 4.6], [0, L.detector.h + 0.03, L.gate - 0.33], { h: 0.5, x: -0.08, y: 0.78, dur: 2, k: 0.05, aperture: 0.4, subject: neo, light: { side: 'right', angle: 55, key: 1.2 } });
        await pause(g, 0.5);
        g.prop('detector').set({ state: 1 }); g.sfx('metal_detector', { pos: [0, 2, L.gate] });
        await pause(g, 1.1);
        neo.place([0, 0, 8.4, N]);
        single(g, neo, 'cu', { ang: 0.08, x: 0, y: 0.15, k: 0.05, dur: 1.5 });
        await pause(g, 1.0);
        // The two of them in profile, the scanner and the other guards beyond.
        g1.place(POST); g1.turn(neo, true); neo.turn(g1, true);
        guards[1].place([-3.0, 0, 7.9]); guards[1].turn([-3.2, 0, 9.4], true);
        guards[3].place([-4.8, 0, 8.6]); guards[3].turn(neo, true);
        if (narrow(g) > 0.4) two(g, g1, neo, { lead: g1 });
        else place(g, [0.9, 1.5, 4.4], [-0.55, 1.62, 8.1], { h: 1.35, y: 0.55, x: 0.15, dur: 5, k: 0.05, aperture: 0.5, subject: g1, keep: [g1, neo], light: { with: neo, wide: [1.6, 3] } });
        await heard(g);
        g1.anim('point');
        await g.say('guard.1', { to: neo });
      }, { keepCamera: true });
      g.prop('detector').set({ state: 1 }); g.prop('bag').set({ visible: true, pos: [L.xray.x, 0.78, L.gate - 1.2] });
      neo.place([0, 0, 8.4]); g1.place(POST); g1.turn(neo, true); neo.turn(g1, true);
      g.control('none'); g.music('none', { fade: 0.5 });
      single(g, neo, 'ms', { from: g1, ang: -0.6, lift: 0.1, dur: 4 });
      await g.interact(null, 'Open your coat', { sfx: 'cloth' });

      await scene(g, async () => {
        // The guard steps back out of the lens.
        g1.place([-1.3, 0, 7.6]); g1.turn(neo, true);
        neo.anim('coat_open', { hold: true }); neo.hold('rig', 'chest'); g.tween(q(g, 0.8), u => neo.effect('coatOpen', u));
        g.sfx('boom_low');
        await cam(g, neo.at(0.2, 1.0, 2.2), neo.at(0, 1.05, 0.1), { fov: 28, dur: q(g, 1.8), to: { pos: neo.at(0.2, 1.4, 2.2), look: neo.at(0, 1.45, 0.1) }, aperture: 0.5, fixed: true, subject: neo });
        single(g, g1, 'mcu', { over: neo, side: 1, x: 0.35, up: 0.08, dur: 2 }); g1.emote('fear', 1);
        await g.say('guard.2');
      }, { keepCamera: true });
      neo.stopAnim(); neo.hold(null, 'chest'); neo.effect('coatOpen', 0); g1.hold(null); g1.look(null);
      g.arm(neo, k.weapon, k.ammo); if (neo.f && k.perks) neo.f.perks = k.perks; g.combat.give?.(neo, 'dual_pistol', undefined, { equip: false });
      g.combat.walkOnly = false; if (neo.f) neo.f.walkOnly = false;
      g.control('walk'); g.cam.follow({ ...HALLCAM, yaw: N + 0.3, snap: true });
      g.sfx('cock'); g.music('lobby', { level: 0.8 }); slow(g, 0.35, 1.2);
      for (const c of civs) { c.emote('fear'); c.run([c.pos[0] * 0.3, 0, 23.2], { speed: 5 }).then(() => c.remove()); }
      guards.forEach(a => a.pose('idle'));
      g.hint('{attack} to fire. {focus} slows time.', 5);
      await g.fight({ text: 'Take down the checkpoint guards', foes: guards.slice(0, 3).map(a => ({ type: 'guard', actor: a.id, wait: 1.2 })), drops: false, barks: false });
      g.prop('detector').set({ state: 0 });

      const g4 = guards[3], g5 = guards[4];
      await scene(g, async () => {
        g4.hold('remote'); g4.anim('phone_answer', { upper: true }); g4.emote('fear');
        g4.place([-3.3, 0, 5.6]); g4.turn([0, 0, 8], true);
        single(g, g4, 'ms', { ang: -0.45, up: -0.25, dur: 3 });
        await g.say('backup.1');
        g.sfx('alarm', { vol: 0.5 });
        // Trinity steps through the detector.
        trinity.place([0, 0, L.gate + 1.5, N]); arm(trinity, 'dual_pistol'); trinity.walk([0.4, 0, 8.2, N], { speed: 1.8, direct: true });
        neo.place([1.8, 0, 6.8, N]);
        place(g, [0.9, 0.7, 5.6], [0.1, 1.5, 9.8], { h: 1.6, y: 0.5, dur: 2, k: 0.05, subject: trinity, aperture: 0.5 });
        await pause(g, 1.4);
        trinity.place([0.4, 0, 8.2]); trinity.turn(g4, true); trinity.pose('dual_aim');
        single(g, trinity, 'ms', { ang: 0.45, up: -0.15, fov: 26, dur: 2 });
        await burst(g, trinity, g4, 4, 0.12, { spread: 0.1 });
        fall(g, g4, 'death_back');
        trinity.turn(g5, true); await burst(g, trinity, g5, 3, 0.12, { spread: 0.1 }); fall(g, g5, 'death_spin');
        const bag = g.prop('bag');
        insert(g, [L.xray.x, 0.25, 8.2], 0.7, N - 0.6, { el: 0.05, fov: 28, k: 0.03, dur: 1 });
        await g.leap(bag, [L.xray.x, 0, 8.2], q(g, 0.4), { arc: 0.15 });
        bag.set({ state: 1 }); g.sfx('body_fall', { pos: bag.pos });
        await pause(g, 0.6);
        // Side by side into the hall.
        trinity.pose('idle'); neo.place([0.9, 0, 7.5, N]); trinity.place([-0.9, 0, 7.8, N]);
        neo.anim('draw'); g.sfx('cock'); g.intensity(1);
        neo.walk([0.9, 0, 3.5, N], { speed: 1.7 }); trinity.walk([-0.9, 0, 3.8, N], { speed: 1.7 });
        await cam(g, [0, 1.35, 2.6], [0, 1.3, 7.6], { fov: tallOr(g, 50, 24), dur: q(g, 2.4), linear: true, to: { pos: [0, 1.35, -0.8], look: [0, 1.3, 4.1] }, aperture: 0.5, keep: [neo, trinity], light: { with: trinity } });
      });
    } },

    // ------------------------------------------------------------------ 2
    { id: 'assault', title: 'Freeze', film: [6121, 6163], set: 'gov-lobby', async run(g) {
      const { neo, trinity, k } = pair(g, [1.2, 0, 4, N], [-1.2, 0, 3.8, N]);
      g.music('lobby', { level: 0.8 });
      const spots = ['cw1', 'ce1', 'cw2', 'ce2', 'ow1', 'oe2'];
      const foes = spots.map((a, i) => { const p = g.anchor(a); const f = g.spawn('sol' + i, 'soldier', [p[0] * 0.5, 0, -26 - i, S], { seed: 20 + i }); arm(f, 'rifle'); return f; });
      const deploy = () => foes.forEach((f, i) => { const p = g.anchor(spots[i]); f.place([p[0] - Math.sign(p[0]) * 1.1, 0, p[2] + 0.4, S]); });
      await scene(g, async () => {
        foes.forEach((f, i) => f.run(spots[i], { speed: 7 }));
        push(g, [0.4, 0.35, -1], [0, 1.2, -24], { fov: 24, dur: 3, k: 0.05, aperture: 0.4 });
        await pause(g, 2.2);
        deploy(); foes.forEach(f => f.pose('rifle_aim'));
        // The squad leader shouts over his rifle, the rest of the line behind him.
        const lead = foes[1];
        single(g, lead, 'ms', { ang: -0.3, fov: 22, dur: 2.5, k: 0.08 });
        await g.say('freeze.1', { actor: lead });
        // Low three-quarter on the pair as they open up.
        neo.pose(k.weapon === 'dual_smg' ? 'dual_aim' : 'rifle_aim'); trinity.pose('dual_aim');
        two(g, neo, trinity, { yaw: N + 0.45, up: -0.5, h: 1.3, fov: 30, dur: 1.2, k: 0.06, light: { key: 0.9 } });
        burst(g, trinity, foes[0], 6, 0.12);
        await burst(g, neo, foes[1], 6, 0.1);
      }, { blend: 0 });
      neo.pose('idle'); trinity.pose('idle');
      deploy();
      g.hint('Fight from pillar to pillar. {dodge} while firing to dive.', 5);
      await fight(g, k, {
        text: 'Break through the first squad',
        waves: [
          { foes: foes.map(f => ({ type: 'soldier', actor: f.id })), start: () => g.after(q(g, 6), () => g.bg(() => allyCartwheel(g, trinity))) },
          { text: 'More soldiers from the side doors', foes: squad('soldier', ['dw0', 'de0', 'cw3', 'ce3', 'ow2']), stagger: 0.5, maxAlive: 4,
            start: () => { say(g, 'wave.1'); g.sfx('door_kick', { at: 'dw0' }); } },
          { text: 'Hold the colonnade', foes: [...squad('soldier', ['n4', 'n5', 'cw4', 'ce4']), ...squad('cop_melee', ['dw0', 'de0'], { cast: 'soldier', prop: null })], stagger: 0.6, maxAlive: 4 },
        ],
      }, { lo: 0, hi: 0.35, heat: 0.9 });
    } },

    // ------------------------------------------------------------------ 3
    { id: 'push', title: 'Storm of Stone', film: [6163, 6221], set: 'gov-lobby', async run(g) {
      preWreck(g, 0.35, ['pw0', 'pe0', 'pw1', 'pe1']);
      const { neo, trinity, k } = pair(g, [3.3, 0, 0.4, N - 0.35], [-3.3, 0, 0.4, N + 0.35]);
      bodies(g, BODIES.slice(0, 3));
      g.music('lobby', { level: 1 });
      await scene(g, async () => {
        g.sfx('reload', { pos: trinity.pos });
        const chips = (s, n, z = -1.2) => { for (let i = 0; i < n; i++) g.after(i * 0.25, () => { const p = [s * (L.pillarX - 0.6), 1.3 + (i % 3) * 0.4, z + (i % 2) * 0.4]; g.fx('debris', { pos: p, normal: [-s, 0, 0], dir: [-s, 0, 0], surface: 'stone', scale: 0.6, quiet: true }); g.sfx('impact_concrete', { pos: p, vol: 0.6 }); }); };
        const cloud = (pos, k, data = {}) => g.prop('cloud').set({ pos, state: k, data });
        // Side-on: she reloads in profile beside the chewed face of her pillar, light raking down the broken core.
        trinity.place([-3.4, 0, 0.05, S + 0.7]); trinity.anim(clipOr(g, 'dual_reload', 'reload'), { dur: q(g, 3.2) });
        place(g, [-0.3, 1.5, -0.5], trinity, { h: 0.95, x: -0.4, y: 0.5, dur: 2, k: 0.06, aperture: 0.5, light: { side: 'left', angle: 60, elevation: 40, key: 1.4, pool: 0.7, poolAt: [-3.65, 1.7, -0.8], poolSize: 1.2 } });
        cloud([-4.8, 1.6, -2.8], 1, { size: 3, glow: 0.3 });
        chips(-1, 4, -1.5);
        await pause(g, 1.6);
        // He leans out past the broken edge of his pillar, a lit bank of dust rolling behind him.
        trinity.stopAnim();
        neo.place([3.35, 0, 0.1]); neo.turn([1.5, 0, -4], true); neo.pose('idle'); neo.look([1.4, 1.3, -3.6]);
        place(g, [1.8, 1.72, -3.7], neo, { h: 0.55, x: 0.3, y: 0.15, dur: 3, k: 0.08, light: { side: 'left', angle: 60, elevation: 30, key: 2.2, rim: 1.5, pool: 0.6, poolAt: [3.65, 1.7, -1.4], poolSize: 1, grade: { ev: 0.4 } } });
        cloud([5.9, 2.0, 2.1], 1, { size: 3.2, spread: [0.9, 1, 0.9], alpha: 0.9, glow: 1.1, lean: [0.8, 0.5, -0.5] });
        chips(1, 4, -1.4);
        await g.say('wave.3');
        cloud([0, 0, 0], 0);
        neo.look(null); neo.pose('idle'); neo.turn(N, true); trinity.turn(N + 0.35, true);
        // Over his shoulder, down the length of the hall.
        push(g, [1.9, 1.75, 3.2], [0.6, 1.4, -16], { fov: 40, dur: 1.2, k: 0.05, aperture: 0.2 });
        await pause(g, 0.9);
      }, { cam: { yaw: N }, blend: 0.5 });
      neo.pose('idle'); neo.look(null); trinity.turn(N + 0.35, true); g.prop('cloud').set({ state: 0 });
      await fight(g, k, {
        text: 'Push down the hall',
        waves: [
          { foes: [...squad('swat', ['dw1', 'ow3', 'cw3']), ...squad('soldier', ['ce3', 'oe3', 'de1'])], stagger: 0.6, maxAlive: 4, start: () => say(g, 'wave.2') },
          { text: 'Reinforcements from the elevators', foes: squad('soldier', ['n1', 'n2', 'n3', 'n4', 'n5', 'ow3', 'oe3']), stagger: 0.7, maxAlive: 4 },
          { text: 'An armoured squad is advancing', foes: [{ type: 'heavy', at: [0, 0, -22, S], cast: 'soldier' }, ...squad('soldier', ['cw4', 'ce4', 'dw1', 'de1', 'ow4', 'oe4'])], stagger: 0.7, maxAlive: 4,
            start: () => { g.intensity(1); for (const id of ['pw2', 'pe2']) { wear(g, id, 1); const p = g.prop(id).pos; g.fx('debris', { pos: [p[0], 2, p[2] + 0.7], dir: [0, 0, 1], surface: 'stone', scale: 1.6 }); } g.sfx('wall_break'); g.shake(0.4); } },
        ],
      }, { lo: 0.35, hi: 0.75, seed: 1, heat: 0.7 });
    } },

    // ------------------------------------------------------------------ 4
    { id: 'last-stand', title: 'Last Stand', film: [6221, 6261], set: 'gov-lobby', async run(g) {
      preWreck(g, 0.75, ['pw0', 'pe0', 'pw1', 'pe1', 'pw2', 'pe2', 'ww1', 'we2']);
      const { neo, trinity, k } = pair(g, 'mid', 'mid2');
      bodies(g, BODIES.slice(0, 5));
      g.music('lobby', { level: 1 });
      say(g, 'wave.4');
      await fight(g, k, {
        text: 'Clear the way to the elevators',
        waves: [
          { foes: [...squad('soldier', ['n1', 'n2', 'cw4', 'ce4']), ...squad('swat', ['dw1', 'de1']), ...squad('soldier', ['ow3', 'oe3'])], stagger: 0.7, maxAlive: 5 },
          { text: 'Finish the last squad', foes: [{ type: 'heavy', at: 'n3', cast: 'soldier' }, ...squad('soldier', ['n4', 'n5', 'ow4', 'oe4', 'n1', 'n2'])], stagger: 0.6, maxAlive: 5 },
        ],
      }, { lo: 0.75, hi: 1, seed: 2, heat: 0.85 });

      // One last soldier for the finishing kick.
      const last = g.spawn('last', 'soldier', [0.5, 0, -25, S], { seed: 99 }); arm(last, 'rifle'); last.pose('rifle_aim');
      await scene(g, async () => {
        neo.place([0.5, 0, -18.5, N]); trinity.place([-1.8, 0, -17, N]);
        cam(g, tallOr(g, [2.2, 1.9, -15.6], [6.5, 1.2, -21.5]), tallOr(g, [0.5, 1.2, -23], [0.5, 1.3, -21.5]), { fov: 50, aperture: 0.2, keep: [neo, last] });
        burst(g, last, [0.5, 1.4, -15], 5, 0.12, { spread: 0.8 });
        await pause(g, 0.5);
      }, { keepCamera: true });
      neo.place([0.5, 0, -18.5, N]); trinity.place([-1.8, 0, -17, N]);
      g.control('none');
      await g.qte({ action: 'attack', label: 'Flying kick', slow: 0.3, window: 1.8 });
      await scene(g, async () => {
        last.stopAnim();
        neo.anim('flying_kick', { dur: 1.2, root: false }); g.sfx('whoosh_heavy');
        slow(g, 0.4, 1.0);
        await glide(g, neo, u => { neo.pos = [0.5, 0.9 * Math.sin(Math.PI * u * 0.75), lerp(-18.5, -24, u)]; }, 0.6);
        g.fx('hit_heavy', { pos: last.chest, dir: [0, 0, -1] }); g.sfx('kick_heavy'); g.shake(TUNE.shakeHeavy); stop(g, TUNE.hitStopHeavyMs);
        fall(g, last, 'launched'); g.leap(last, [0.6, 0, -28.5], q(g, 0.6), { arc: 0.4, face: false });
        await glide(g, neo, u => { neo.pos = [0.5, lerp(0.63, 0, u), lerp(-24, -24.6, u)]; }, 0.25);
        neo.anim('land_hero', { root: false }); g.fx('land_dust', { pos: neo.pos }); g.sfx('land_hard');
        g.music('tension', { level: 0.3, fade: 2 });
        await pause(g, 1.2);
        g.arm(neo, 'fists'); arm(trinity, null);
        single(g, neo, 'cu', { ang: 0.7, up: -0.03, dur: 2 }); neo.look(neo.at(0, 0, 1.2));
        await pause(g, 1.2);
        // Boots crossing the brass, side-on, with the rubble banked along the pillars behind.
        for (const a of g.actors.values()) if (!a.alive && a !== last && a.pos[2] < -12 && a.pos[2] > -23 && a.pos[0] > -8.5 && a.pos[0] < 1) a.show(false);
        neo.look(null); neo.place([-2.1, 0, -13.6, N]); trinity.place([-2.6, 0, -15.0, N]);
        neo.walk([-2.0, 0, -23, N], { speed: 1.5, direct: true }); trinity.walk([-2.6, 0, -23.5, N], { speed: 1.5, direct: true });
        g.sfx('shell', { pos: neo.pos }); g.after(0.5, () => g.sfx('shell', { pos: neo.pos, rate: 0.9 })); g.after(1.1, () => g.sfx('shell', { pos: neo.pos, rate: 1.1 }));
        track(g, trinity, [2.4, -0.05, -0.3], 0.7, { up: 0.3, drift: [0, 0, 0.5], dur: 4, aperture: 0.6, light: { off: true, grade: { ev: 0.3, sat: 0.8 } } });
        await pause(g, 1.6);
        await g.say('clear.1');
        // The length of the ruined hall behind them.
        cam(g, [0.4, 0.8, 7.5], [0, 1.5, -20], { fov: tallOr(g, 55, 34), dur: q(g, 1.8), linear: true, to: { pos: [0.4, 0.85, 6.5] }, aperture: 0.1, light: false });
        await pause(g, 1.8);
      });
      g.arm(neo, 'fists'); arm(trinity, null); neo.look(null); neo.mode = 'ground';
      if (last.alive) { last.place([0.6, 0, -28.5]); fall(g, last); }
      g.control('walk');
      trinity.follow(neo);
      await g.interact('liftcall', 'Call the elevator', { text: 'Call the elevator', r: 2 });
      await scene(g, async () => {
        neo.place('liftcall'); neo.anim('press');
        const c = g.prop('liftcall'); c.set({ state: 1 });
        insert(g, [c.pos[0], c.pos[1] + 0.02, c.pos[2]], 0.3, -0.5, { el: 0.1, fov: 24, dur: 1 });
        await pause(g, 0.8);
        g.sfx('elevator_ding', { pos: c.pos });
        const lift = g.prop('lift');
        push(g, [0, 1.5, L.bank.z0 + 8.5], [0, 1.35, L.bank.z0], { fov: 26, dur: 5, k: 0.08, aperture: 0.2, light: false });
        trinity.place([-0.6, 0, L.bank.z0 + 1.6, N]);
        await lift.to({ state: 1 }, q(g, 1.2));
        neo.walk('lift_in', { direct: true }); trinity.walk('lift_in2', { direct: true });
        await pause(g, 2);
        neo.place('lift_in'); trinity.place('lift_in2');
        await lift.to({ state: 0 }, q(g, 1.4));
        g.sfx('door_close', { pos: lift.pos });
        await pause(g, 1.6);
      }, { keepCamera: true });
      remember(g, 'stunts', g.vars.stunts || 0);
    } },

    // ------------------------------------------------------------------ 5
    { id: 'elevator', title: 'The Charge', film: [6261, 6306], set: 'gov-office', stage: { variant: 'seated' }, async run(g) {
      let c = officeCast(g, { brown: 'door_out', jones: [6, 0, 2.2, W] });
      g.prop('mood').set({ state: 0.6 });
      g.music('tension', { level: 0.5 });
      await scene(g, async () => {
        gripHead(c.smith, c.m);
        g.prop('door').to({ state: 1 }, 0.25); g.sfx('door_kick', { pos: c.brown.pos });
        place(g, [0.6, 1.55, -0.6], [4.4, 1.6, 1.2], { h: 1.8, y: 0.5, dur: 1.2, k: 0.03, aperture: 0.4 });
        c.brown.walk([2.6, 0, 0.8, -1.9], { speed: 3 }); c.jones.walk([3.3, 0, 1.9, -2.0], { speed: 3 });
        await pause(g, 1.1);
        c.brown.place([2.6, 0, 0.8]); c.jones.place([3.3, 0, 1.9]); c.brown.turn(c.smith, true); c.jones.turn(c.smith, true);
        gripHead(c.smith); c.smith.turn(c.brown, true);
        single(g, c.brown, 'mcu', { over: c.smith, side: 1, dur: 3 });
        await g.say('caught.1');
        c.smith.anim('earpiece'); g.sfx('click');
        two(g, c.brown, c.jones, { yaw: W + 0.5, h: 0.7, lead: c.jones, dur: 3 });
        await g.say('caught.2');
        single(g, c.smith, 'cu', { from: c.jones, ang: 0.35, dur: 3 });
        await g.say('caught.3');
      }, { keepCamera: true });
      gripHead(c.smith);

      await cut(g, 'gov-shaft');
      const neo = g.hero('neo:coat', 'start', { walkOnly: true, cam: CARCAM });
      const trinity = g.spawn('trinity', 'trinity:coat', 'start2');
      const charge = g.prop('charge');
      await scene(g, async () => {
        push(g, [0.9, 1.6, -0.9], [-0.55, 1.5, -0.3], { fov: 44, dur: 2 });
        g.sfx('cloth'); await pause(g, 0.5);
        trinity.wear('assault');
        trinity.place('kneel'); trinity.pose('kneel');
        charge.show(true);
        cam(g, [0.05, 0.95, -0.25], [charge.pos[0], 0.15, charge.pos[2]], { fov: 42, aperture: 0.5 });
        g.sfx('lock', { pos: charge.pos }); await charge.to({ state: 0.2 }, q(g, 0.8));
        push(g, [1.0, 1.9, 1.0], [-0.4, 1.0, -0.3], { fov: 55, dur: 4 });
        await g.say('lift.1', { to: neo });
      });
      trinity.wear('assault'); trinity.place('kneel'); trinity.pose('kneel'); charge.set({ visible: true, state: 0.2 });
      await g.interact('panel', 'Hit the emergency stop', { text: 'Stop the elevator', r: 1.3, sfx: 'click' });
      await scene(g, async () => {
        const p = g.prop('stop'); neo.place('panel'); neo.anim('press');
        cam(g, [p.pos[0] + 0.14, p.pos[1] + 0.03, p.pos[2] - 0.42], p.pos, { fov: 32, aperture: 0.6 });   // on the side away from Neo
        await pause(g, 0.4);
        p.set({ state: 1 }); g.sfx('train_brake', { vol: 0.5, rate: 1.3 }); g.shake(0.5);
        await pause(g, 0.9);
      }, { keepCamera: true });
      g.prop('stop').set({ state: 1 });
      // Take over the arming sequence alongside Trinity.
      g.control('none');
      neo.place([0.25, 0, -0.45]); neo.turn(charge.pos, true); neo.crouch = true;
      push(g, [-0.45, 1.25, -0.5], [charge.pos[0], 0.1, charge.pos[2] + 0.04], { fov: 46, dur: 10, aperture: 0.3, k: 0.05 });
      await timing(g, ['PRIME DETONATOR', 'LEVEL MERCURY SWITCH', 'ARM IMPACT FUSE'], { onStep: i => { charge.set({ state: 0.4 + i * 0.3 }); g.sfx('click', { pos: charge.pos }); } });
      charge.set({ state: 1 }); g.sfx('beep', { rate: 0.7 });
      neo.crouch = false; g.control('walk'); g.cam.follow({ ...CARCAM, snap: true });
      say(g, 'lift.2');
      await g.interact('hatch', 'Open the hatch', { text: 'Open the ceiling hatch', r: 1.4 });
      await scene(g, async () => {
        // Give Trinity the floor for whatever part of her line the climb will not cover.
        if (unheard(g) > 1.6) { face(g, trinity, { d: 1.3, ang: 0.5, up: 0.1, dur: 3 }); await heard(g, 1.5); }
        neo.place('hatch'); neo.anim('reach');
        cam(g, [-0.6, 0.9, 0.9], [H.hatch[0], 2.2, H.hatch[1]], { fov: 55 });
        g.sfx('lever'); await g.prop('hatch').to({ state: 1 }, q(g, 0.6));
        neo.anim('climb_up', { root: false });
        await g.leap(neo, [H.hatch[0], 2.6, H.hatch[1]], q(g, 0.9), { stay: true, face: false });
        await heard(g);
      }, { keepCamera: true });

      await cut(g, 'gov-office', { variant: 'seated' });
      c = officeCast(g, { glasses: true, smith: [1.2, 0, -1.2, 1.2] });
      c.brown.turn(c.smith, true); c.jones.turn(c.smith, true);
      await scene(g, async () => {
        single(g, c.brown, 'cu', { from: c.smith, ang: 0.4, dur: 3 });
        await g.say('save.1');
        single(g, c.smith, 'cu', { ang: -0.4, dur: 2 }); c.smith.look(c.m);
        await pause(g, 1.0);
        c.m.emote('focus', 1); single(g, c.m, 'cu', { ang: 0.35, k: 0.12, dur: 2 }); c.m.look(c.smith);
        g.sfx('boom_low', { vol: 0.6 });
        await pause(g, 1.4);
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 6
    { id: 'cables', title: 'There Is No Spoon', film: [6306, 6331], set: 'gov-shaft', async run(g) {
      g.world.enable('car', true);
      const y0 = H.car.roof, [cx, cz] = H.cable;
      g.prop('hatch').set({ state: 1 }); g.prop('charge').set({ visible: true, state: 1 });
      const neo = g.hero('neo:coat', 'roof', { walkOnly: true, cam: { dist: 1.8, shoulder: 0.3, height: 1.5, fov: 65 } });
      const trinity = g.spawn('trinity', 'trinity:assault', 'roof2');
      g.music('tension', { level: 0.7 });
      await scene(g, async () => {
        trinity.place([-0.6, y0, -0.55, 1.2]); neo.place([0.55, y0, -0.6, -1.2]);
        push(g, [0.1, y0 + 0.9, 1.3], [0, y0 + 1.45, -0.6], { fov: 64, dur: 3, k: 0.05, keep: [neo, trinity] });
        await g.say('cable.1', { to: neo });
      });
      await g.interact([cx, y0, cz], 'Clip onto the cable', { text: 'Clip onto the cable', r: 1.5, sfx: 'lock' });
      const clampP = g.prop('clamp'), rig = (x, y, z) => hang(clampP, neo, trinity, x, y, z);
      await scene(g, async () => {
        neo.place('clip'); trinity.place('clip2'); clampP.show(true);
        cam(g, [cx + 0.5, y0 + 1.7, cz + 0.6], clampP.pos, { fov: 34, aperture: 0.8 });
        g.sfx('click'); await pause(g, 0.8);
        // Straight up the converging strips of light.
        await g.cam.shot({ pos: [0.9, y0 + 0.4, 1.0], look: [0.2, y0 + 60, 0.1], fov: 62, dur: q(g, 2), to: { roll: 0.25, fov: 56 }, aperture: 0 });
      }, { keepCamera: true });
      neo.place('clip'); trinity.place('clip2'); clampP.show(true); g.control('none');
      face(g, neo, { d: 0.9, ang: 0.7, noclip: true });
      g.music('none', { fade: 0.4 });
      await g.choose([{ line: 'spoon.1' }], { prompt: 'Forty floors of open shaft.' });

      await scene(g, async () => {
        arm(neo, 'pistol');
        cam(g, [1.3, y0 + 1.0, 1.2], [0, y0 + 1.0, cz], { fov: 50 });
        shoot(g, neo, [cx, y0 + 0.4, cz]); g.fx('sparks', { pos: [cx, y0 + 0.4, cz], scale: 1.5 }); g.sfx('cable_snap');
        arm(neo, null);
        neo.mode = trinity.mode = 'fixed'; neo.pose('hang'); trinity.pose('hang');
        g.world.enable('car', false);
        g.prop('car').to({ pos: [0, H.y0, 0] }, q(g, 3), t => t * t); g.prop('hatch').show(false); g.prop('charge').show(false);
        g.prop('cable').set({ state: 1 });
        g.music('action', { level: 1 }); g.sfx('whoosh_cine'); g.shake(0.5);
        ride(g, () => ({ pos: [1.1, neo.pos[1] + 4.2, 1.1], look: [0, neo.pos[1] + 0.8, -0.1], fov: 58 }));
        await g.tween(q(g, 0.8), u => rig(0, y0 + u * 4, 0), t => t * t);
      }, { keepCamera: true });
      arm(neo, null); neo.mode = trinity.mode = 'fixed'; neo.pose('hang'); trinity.pose('hang');
      g.world.enable('car', false); g.prop('car').set({ pos: [0, H.y0, 0] }); g.prop('hatch').show(false); g.prop('charge').show(false); g.prop('cable').set({ state: 1 });
      g.music('action', { level: 1 });
      say(g, 'ride.1');
      // Camera below and beside, looking up past the riders. Screen right = +X, stick up = -Z.
      const debris = fresh(g, 'debris');
      let st = null;
      ride(g, () => {
        const y = neo.pos[1], sp = clamp((st?.speed || 0) / 20, 0, 1);
        return { pos: [0.15 + (st?.x || 0) * 0.5, y - 2.1, 1.0], look: [(st?.x || 0) * 0.6, y + 6, -0.5], fov: 64 + sp * 10, roll: -(st?.vx || 0) * 0.04 };
      }, { fixed: true });
      g.cam.handheld = 1.5;
      const weight = g.prop('weight');
      let passed = false;
      const r = await cableRide(g, {
        y0: y0 + 4, y1: H.exitY, ox: cx, oz: cz,
        move: (s) => {
          st = s; rig(s.x, s.y, -s.z);
          neo.roll = -s.vx * 0.08; trinity.roll = s.vx * 0.08;
          debris.data.list = s.obs; debris.data.ox = cx; debris.data.oz = cz;
          weight.pos[1] = lerp(H.exitY, H.y0, s.prog);
          if (!passed && weight.pos[1] < s.y) { passed = true; g.sfx('whoosh_heavy'); g.shake(0.4); }
        },
        onHit: (s) => { hurt(g, 0.6); g.sfx('impact_metal'); g.fx('sparks', { pos: neo.chest, scale: 1.5 }); g.score(-50); },
      });
      g.cam.handheld = 0; debris.data.list = null; neo.roll = trinity.roll = 0;
      if (!r.hits) { g.score(300, 'clean ride'); g.toast('Clean ride'); }
      await scene(g, async () => {
        cam(g, [-1.4, H.exitY + 0.5, 1.3], [0, H.exitY + 1.5, 0], { fov: 55 });
        g.sfx('skid', { vol: 0.5 }); g.fx('sparks', { pos: clampP.pos, scale: 1.5 });
        await g.tween(q(g, 0.8), u => rig(0, H.exitY + u * 1.5, 0), easeOut);
        await pause(g, 0.4);
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 7
    { id: 'blast', title: 'Detonation', film: [6331, 6355], set: 'gov-shaft', async run(g) {
      g.world.enable('car', false);
      const car = g.prop('car').set({ pos: [0, 10, 0] });
      g.prop('hatch').show(false); g.prop('cable').set({ state: 1 }); g.prop('weight').set({ pos: [H.weight[0], H.y0, H.weight[1]] });
      g.music('action', { level: 0.8 });
      const Y = H.landingY, clampP = g.prop('clamp').show(true), fire = fresh(g, 'fire'), door = g.prop('landing').show(true);
      const neo = g.hero('neo:coat', 'top', { control: 'none', mode: 'fixed' });
      const trinity = g.spawn('trinity', 'trinity:assault', 'top2', { mode: 'fixed' });
      for (const a of [neo, trinity]) { a.mode = 'fixed'; a.pose('hang'); }
      hang(clampP, neo, trinity, 0, Y, 0);
      await scene(g, async () => {
        cam(g, [0.8, 40, 0.8], [0, 0, -0.2], { fov: 60, aperture: 0 });
        g.sfx('riser');
        await car.to({ pos: [0, H.y0, 0] }, q(g, 1.6), t => t * t);
        g.fx('explosion', { pos: [0, H.y0 + 3, 0], scale: 3, kind: 'default' }); g.sfx('explosion_big'); g.shake(TUNE.shakeBlast); g.flash(0.15);
        car.show(false);
        await fire.to({ state: 1 }, q(g, 1.4), t => t * t * 0.6 + t * 0.4);
        g.flash(0.15);
      }, { keepCamera: true });
      car.show(false);

      // The shockwave reaches the top of the shaft.
      fire.data.y = Y - 30; fire.data.k = 0.8; fire.set({ state: 1 });
      g.sfx('rumble'); g.sfx('whoosh_cine'); g.shake(0.6); g.cam.handheld = 2;
      const smoke = g.emit('embers', { pos: [0, Y - 2, 0], size: [3, 8, 3] });
      let sway = 0;
      ride(g, () => ({ pos: [1.3, Y + 2.6, 1.3], look: [-0.3, Y + 1.1, -0.5], fov: 70, roll: sway * 0.15 }), { aperture: 0.2, keep: [neo, trinity] });
      await strain(g, { dur: TUNE.blastHoldSec, lean: true, drain: 0.3, label: 'Ride out the shockwave', side: 0.72,
        update: (s, dt) => {
          const k = Math.sin(Math.min(1, s.prog) * Math.PI);
          sway += ((s.pull * 0.35) - sway) * Math.min(1, dt * 4);
          hang(clampP, neo, trinity, sway + Math.sin(s.t * 9) * 0.05 * k, Y + k * 0.5 + (s.grip - 0.8) * 0.6, Math.sin(s.t * 5) * 0.12 * k);
          neo.roll = -sway * 0.5; trinity.roll = sway * 0.5;
          fire.data.y = lerp(Y - 30, Y - 12, k); fire.data.k = 0.35 + k * 0.35;
          g.cam.trauma = Math.max(g.cam.trauma || 0, 0.15 + k * 0.25);
        } });
      g.cam.handheld = 0; neo.roll = trinity.roll = 0;
      fire.data.y = Y - 24; fire.data.k = 0.4;

      // Swing across to the landing and force the doors.
      const pry = (gap) => { neo.ik = { handL: [0.04 + gap, Y + 1.3, H.z1 - 0.14], handR: [-0.04 - gap, Y + 1.3, H.z1 - 0.14] }; };
      const atDoor = () => { neo.pose('idle'); neo.pos = [0, Y - 0.05, H.z1 - 0.62]; neo.yaw = S; trinity.pos = [-0.9, Y - 0.2, -0.9]; trinity.yaw = 1.3; trinity.ik = { handR: [clampP.pos[0], Y + 1.7, clampP.pos[2]], handL: [clampP.pos[0], Y + 1.58, clampP.pos[2]] }; pry(0); };
      await scene(g, async () => {
        cam(g, [1.4, Y + 1.2, -1.2], [0, Y + 1.2, 0.8], { fov: 58, aperture: 0.2, focus: neo });
        g.sfx('whoosh');
        const p0 = [...neo.pos]; neo.ik = {}; neo.anim('leap', { dur: 0.6, root: false });
        await g.tween(q(g, 0.6), u => { neo.pos = [lerp(p0[0], 0, u), lerp(p0[1], Y - 0.05, u) + Math.sin(u * Math.PI) * 0.3, lerp(p0[2], H.z1 - 0.62, u)]; neo.yaw = lerp(W, 0, u); });
        g.sfx('impact_metal', { vol: 0.6 });
      }, { keepCamera: true });
      neo.stopAnim(); clampP.pos = [-0.6, Y + 2, -1.0]; atDoor();
      ride(g, () => ({ pos: [1.4, Y + 1.5, 0.15], look: [-0.1, Y + 1.25, H.z1 - 0.35], fov: 60 - door.state * 6 }), { aperture: 0.3, fixed: true });
      await strain(g, { fill: true, presses: TUNE.pryPresses, drain: 0.15, limit: TUNE.pryLimitSec, label: 'Force the doors', verb: 'Pry', gripLabel: 'DOORS', side: 0.3,
        onPull: s => { if (s.n % 2) g.sfx('skid', { pos: door.pos, vol: 0.35, rate: 0.6 + s.grip * 0.3 }); },
        update: s => { door.state = Math.max(door.state, s.grip * 0.45); pry(door.state * 0.55); } });
      await scene(g, async () => {
        g.sfx('door_kick'); g.sfx('impact_metal');
        const d0 = door.state;
        await g.tween(q(g, 0.4), u => { door.state = lerp(d0, 1, u); pry(Math.min(0.4, door.state * 0.55)); }, easeOut);
        neo.ik = {}; neo.anim('climb_up', { root: false });
        g.tween(q(g, 0.7), u => { neo.pos = [0, Y - 0.05 + u * 0.1, lerp(H.z1 - 0.62, H.z1 - 0.1, u)]; });
        await g.fadeOut(q(g, 0.7), [1, 0.95, 0.85]);
      }, { keepCamera: true });
      smoke.stop();

      await cut(g, 'gov-lobby', { variant: 'wrecked' });
      g.post.fadeColor = [0, 0, 0];
      preWreck(g, 1, ['pw4', 'pe4']);
      g.prop('blackout').set({ state: 1 });
      await scene(g, async () => {
        // High and a little off axis, looking down the darkened bank at the one door.
        cam(g, [1.5, 3.0, L.bank.z0 + 13.5], [-0.3, 1.2, L.bank.z0 + 3], { fov: tallOr(g, 55, 36), dur: q(g, 3.6), linear: true, to: { pos: [1.4, 2.9, L.bank.z0 + 14.5] }, aperture: 0.1, light: { off: true, grade: { ev: -0.3, contrast: 1.1 } } });
        await pause(g, 0.6);
        const b = g.prop('blast'), at = [0, 1.3, L.bank.z0 + 0.3];
        g.fx('explosion', { pos: at, dir: [0, 0, 1], kind: 'elevator', scale: 2.5, reach: 9, size: [1.8, 2.6, 1], dur: 3, heat: 0.85 }); g.fx('fireball', { pos: [0, 1.5, L.bank.z0 + 4], dir: [0, 0, 1], scale: 2.5 });
        g.fx('debris', { pos: at, dir: [0, 0.2, 1], surface: 'metal', scale: 2 });
        g.sfx('explosion_big', { pos: at }); g.sfx('crash', { pos: at }); g.shake(TUNE.shakeBlast); g.flash(0.12);
        g.prop('lift').show(false);
        g.emit('fire', { pos: [0, 0.2, L.bank.z0 + 0.8], scale: 2.5 }); g.emit('smoke', { pos: [0, 2, L.bank.z0 + 3], scale: 3 });
        await b.to({ state: 1 }, q(g, 3), t => t);
      }, { keepCamera: true });

      await cut(g, 'gov-office', { variant: 'seated' });
      // Smith on one side of the prisoner, the other two facing him, the back wall behind them all.
      const c = officeCast(g, { glasses: true, smith: [1.15, 0, -0.9, W - 0.3], brown: [-0.75, 0, -0.4, E + 0.5], jones: [-1.3, 0, -1.1, E + 0.4] });
      g.prop('chair2').show(false);
      await scene(g, async () => {
        if (narrow(g) > 0.4) place(g, [0.2, 1.5, -6.8], [0.1, 1.4, -0.5], { fov: 50, k: 0.03, dur: 3, aperture: 0.2 });
        else place(g, [-0.1, 1.4, -6.9], [-0.08, 1.7, -0.8], { h: 1.8, y: 0.55, k: 0.03, dur: 3, aperture: 0.3, subject: c.smith, light: { group: true, with: c.brown, key: 1.1, angle: 55, grade: { sat: 0.7, tint: [1.15, 1, 1.08] } } });
        g.shake(0.4); g.sfx('rumble'); g.sfx('alarm', { vol: 0.5 });
        await pause(g, 0.8);
        // Only the heads around the prisoner: spray near the lens would read as streaks.
        for (const e of sprinklers()) if (e.pos[0] < 4 && e.pos[2] > -2) g.emit(e.fx, { ...e, rate: 0.12 });
        g.ambience('sprinklers'); g.prop('wet').to({ state: 0.7 }, q(g, 2));
        for (const a of Object.values(c)) { a.look([a.pos[0], 2.3, a.pos[2] - 1.5]); g.tween(q(g, 2), u => a.effect('wet', u * 0.8)); }
        await pause(g, 2);
        for (const a of Object.values(c)) a.look(null);
        c.smith.look(c.brown); await pause(g, 0.5);
        single(g, c.smith, 0.36, { from: c.brown, ang: -0.5, x: 0.3, y: 0.25, fov: 18, k: 0.08, dur: 3, light: { side: 'right', angle: 55, elevation: 25, key: 1.2, color: '#f0ece0', grade: { sat: 0.75, tint: [1.15, 1, 1.05] } } });
        g.after(q(g, 1.6), () => c.smith.anim('earpiece'));
        await g.say('destroy.1');
      }, { keepCamera: true });

      await cut(g, 'gov-roof');
      const h = fresh(g, 'heli', { rotor: 0.6 });
      const pilot = seat(g, 'pilot', 'pilot', h.pos, 'sit_drive'); seatPilot(g, pilot, h);
      g.music('action', { level: 0.9 });
      await scene(g, async () => {
        const [px, py, pz] = B212.pilot;
        push(g, heliPoint(h, [px - 1.9, py + 1.3, pz + 2.6]), heliPoint(h, [px, py + 1.22, pz]), { fov: 20, dur: 3, k: 0.1, subject: pilot });
        for (let i = 0; i < 5; i++) g.after(i * 0.4, () => g.sfx('rifle', { pos: [-4, 1, 0], vol: 0.4 }));
        pilot.emote('fear');
        await g.say('attack.1');
      }, { keepCamera: true });
    } },
  ],
});
