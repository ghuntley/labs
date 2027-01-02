// Chapter 18: Déjà Vu (4666–4878 s).
import lines from './lines/ambush.js';
import { TUNE, lit, off, heard, talk, COAT, SHIP, castOf, chapter, hero, npc, crew, seat, walk, run, face, up, sec, pause, scene, shot, drift, frame, around, ask, say, radio, cut, sfx, impact, slow, glitch, caption, award, secret, ring, fire, optional, deck, tankShot, bodyShot, kit, clearSpot, spots, lastStand, revive, ease, aim, consoleShot, mark, isTall, cover, clearOf } from './lib.js';
import { wreck } from './wreck.js';
import { lookAround, scan, patrols, sneak } from './play.js';
import { D } from './draw.js';
import { local, mix3, yawTo } from '../../core/util.js';
import { MOOD } from './areas/index.js';

const lin = t => t;
/** The black cat crosses the doorway and shivers halfway. Identical every time. */
async function catPass(g, cat) {
  const a = g.anchor('cat_a'), b = g.anchor('cat_b'), mid = [0.1, a[1], a[2]], T = d => sec(g, Math.abs(d) / TUNE.catSpeedMps);
  cat.set({ pos: a.slice(0, 3), yaw: a[3], visible: true, state: 1 });
  await cat.to({ pos: mid }, T(mid[0] - a[0]), lin);
  cat.set({ state: 2 }); await pause(g, 0.7);
  cat.set({ state: 1 });
  await cat.to({ pos: b.slice(0, 3) }, T(b[0] - mid[0]), lin);
  cat.set({ visible: false, state: 0 });
}
const trooper = (g, id, at, o = {}) => npc(g, id, 'cop:tactical', at, { held: { handR: 'smg' }, base: 'rifle_aim', team: 'foe', ...o, data: { torch: 1, ...(o.data || {}) } });
const STAIR_CREW = { trinity: 'c_trin', morpheus: 'c_morph', cypher: 'c_cyph', apoc: 'c_apoc', switch: 'c_switch' };

export default chapter({
  id: 'ambush', lines, sets: ['lafayette', 'btr-alley', 'neb-core', 'btr-stairs', 'btr-eighth'],
  cast: [...castOf(COAT), ...castOf(SHIP, ['tank', 'mouse', 'cypher']), 'cop:tactical', 'smith'],
  clips: ['dual_aim', 'dual_fire', 'rifle_aim', 'phone_talk', 'earpiece', 'spasm'], fx: ['muzzle', 'debris', 'glitch', 'sparks', 'dust', 'splinters'],
  beats: [
    { id: 'watch', title: 'On watch', film: [4666, 4684], set: 'lafayette', stage: { variant: 'day' }, async run(g) {
      const M = seat(hero(g, COAT.mouse, 'chair_a', { control: 'none' }), 'chair_a', 'sit');
      // A creased fold-out held open in front of him.
      // Point on the sheet: `x` across, `v` up from its lower edge.
      const on = (x, v) => M.at(x, 0.8 + v * Math.cos(0.5), 0.38 + v * Math.sin(0.5));
      const fold = kit(g, 'btr_poster', 'poster', [...on(0, 0), M.yaw + Math.PI], { size: [0.35, 0.5, 0.02], rot: [-0.5, M.yaw + Math.PI, 0], data: { scale: 0.5, grip: 0.4 } });
      M.ik = { handL: on(-0.19, 0.2), handR: on(0.19, 0.2) }; M.hands = { L: 'pinch', R: 'pinch' }; M.look(on(0, 0.3));
      g.music('noir', { level: 0.25 });
      await scene(g, async () => {
        M.show(false);
        await shot(g, M.at(0.04, 1.25, 0.0), on(0, 0.2), { fov: 44, to: { pos: M.at(0.02, 1.32, 0.1), look: on(0, 0.32) }, dur: 2.4, aperture: 0.2 });
        M.show(true); fold.data.by = M.id;
        drift(g, M.at(1.5, 1.3, 1.1), M.at(0, 1.0, 0.2), { fov: 34, fit: 1.1 });
        await pause(g, 1.4);
      }, { keepCamera: true });
      g.banner('Mouse', 'Room 1313, Hotel Lafayette', 2.5);
      const stop = ring(g, M.pos, 2, 'cell_ring');
      fold.data.by = M.id;
      await g.interact(null, 'Answer the phone');
      stop(); g.sfx('phone_pickup'); fold.data.by = null; M.ik = {}; M.hands = { L: null, R: null }; M.look(null); fold.set({ pos: M.at(0.75, 0.01, 0.5), rot: [-Math.PI / 2, 0.4, 0] }); sfx(g, 'cloth', { vol: 0.5 }); M.hold('cellphone');
      await scene(g, async () => {
        M.anim('phone_answer', { upper: true }); M.pose('phone_talk'); frame(g, M, 'medium', { angle: 0.6, zoom: 0.8 });
        await say(g, 'watch.1'); frame(g, M, 'close', { angle: 0.5 }); await say(g, 'watch.2');
        M.emote('smirk'); await pause(g, 0.6);
      }, { keepCamera: true });
    } },

    { id: 'return', title: 'Back at the Lafayette', film: [4684, 4715], set: 'btr-alley', async run(g) {
      const car = g.prop('car'), home = [...car.pos];
      const neo = hero(g, COAT.neo, 'car_rear', { visible: false, control: 'none' });
      const A = crew(g, COAT, { apoc: 'guard1', switch: 'dock3', morpheus: 'car_front', cypher: 'car_driver', trinity: 'car_rear2' });
      for (const id of ['morpheus', 'cypher', 'trinity']) A[id].show(false);
      g.music('tension', { level: 0.2 });
      await scene(g, async () => {
        car.set({ pos: [22, 0, home[2]], yaw: -Math.PI / 2 }); g.sfx('engine', { pos: home });
        shot(g, [0.5, 1.0, -1.6], [8, 1, 1.3], { fov: 45, aperture: 0.2 });
        await car.to({ pos: home }, sec(g, 3), t => 1 - (1 - t) ** 3);
        g.sfx('car_door', { pos: home });
        neo.show(true); neo.place('meet2'); A.morpheus.show(true).place('meet'); A.cypher.show(true).place('meet3'); A.trinity.show(true).place([2.2, 0, -2.2, 2.4]);
        face(neo, A.morpheus); neo.turn(A.morpheus, true); A.morpheus.turn(neo, true);
        frame(g, A.morpheus, 'ots', { from: neo }); await pause(g, 1.6);
        neo.look(up(neo.at(0.3, 0, 1), 0.5)); frame(g, neo, 'close', { from: A.morpheus }); await pause(g, 1.3);
        A.cypher.emote('smirk'); A.cypher.look(neo); frame(g, A.cypher, 'close', { from: neo }); await pause(g, 1.2);
        neo.look(null); neo.turn(null); A.morpheus.turn(null);
      });
      g.control('walk');
      ['morpheus', 'trinity', 'cypher', 'apoc', 'switch'].forEach((id, i) => g.after(i * 0.5, () => run(g, A[id], ['stair_foot', 'stair_top', 'door'], { speed: 3 }).then(() => A[id].show(false))));
      await g.reach('door', { text: 'Go back inside', r: 1.2 });
      await cut(g, 'neb-core');
      const B = deck(g); hero(g, SHIP.tank, null, { control: 'none' });
      await scene(g, async () => {
        B.cypher.emote('smirk'); bodyShot(g, 3); await pause(g, 1.3);
        consoleShot(g); await pause(g, 0.8);
        glitch(g, 0.6); g.music('tension', { level: 0.5 });
      }, { keepCamera: true });
      await scan(g, 'code', 'Something changed in the code', [{ x: 0.55, y: -0.35, label: 'ANOMALY', ask: 'Isolate the anomaly' }]);
      await scene(g, async () => { tankShot(g, B); await say(g, 'glitch.1'); }, { keepCamera: true });
    } },

    { id: 'deja-vu', title: 'The black cat', film: [4715, 4768], set: 'btr-stairs', async run(g) {
      const neo = hero(g, COAT.neo, 's1', { cam: { dist: 2.6, shoulder: 0.3 } }), cat = g.prop('cat');
      const A = crew(g, COAT, { morpheus: 's0', trinity: [-3.4, 0, 3.8, Math.PI], apoc: 's2', switch: 's3', cypher: 's4' });
      g.music('tension', { level: 0.3 });
      ['apoc', 'switch', 'morpheus', 'trinity'].forEach((id, i) => g.after(i * 0.6, () => walk(g, A[id], ['foot', 'top', STAIR_CREW[id]], { speed: 2.2 })));
      A.cypher.follow(neo, { gap: 2.2 });
      await g.reach('foot', { text: 'Climb the stairs with the crew', r: 1.5 });
      await g.reach('top', { text: 'Climb the stairs with the crew', r: 1.5 });
      g.control('none');
      for (const id in STAIR_CREW) A[id].follow(null).place(STAIR_CREW[id]);
      neo.place('cat_watch');
      // The whole doorway, with the chequered tiles before it and the tangle of cables at its jamb.
      const pov = () => { shot(g, [-0.05, 3.0, -3.1], [0.05, 2.3, -6.6], { fov: 28, aperture: 0.3, focus: 3.55, tall: { pos: [-0.1, 2.85, -3.8], look: [0.1, 2.25, -6.6] }, fit: 1.2 }); clearOf(g, ...Object.values(A)); };
      // Tight, uneasy singles on long lenses.
      const T = A.trinity;
      const onT = (o = {}) => cover(g, T, { size: 0.36, mm: 85, from: neo, ang: 0.5, x: -0.3, y: 0.3, max: 2.6, push: 0.07, aperture: 0.7, ...o });
      const onN = (o = {}) => { cover(g, neo, { size: 0.38, mm: 85, from: T, ang: -0.45, x: 0.25, y: 0.3, el: 0.08, max: 2.6, push: 0.07, aperture: 0.7, ...o }); lit(g, { who: 'neo', solo: true, k: 1.0, pool: 0.5, poolW: 1.8, poolC: '#c8d0a0' }); };
      const onM = (o = {}) => cover(g, A.morpheus, { size: 0.5, mm: 60, ang: 0.4, el: -0.35, max: 2.6, push: 0.06, ...o });
      neo.show(false);
      await scene(g, async () => { pov(); await catPass(g, cat); });
      // Look away, then back.
      g.control('none');
      const eye = neo.eye, door = [0, 2.4, -6], y0 = yawTo(eye, door);
      neo.show(false);
      const ahead = { pos: [3, 3.6, -1.5], label: 'Follow the others', must: true, live: true, r: 0.35 };
      await lookAround(g, eye, { yaw: y0 < 0 ? y0 + Math.PI * 2 : y0, yawRange: [0.8, 4.2], targets: [ahead], text: 'Keep moving', sub: 'Turn back toward the stairs', need: 0.3, fov: 55 });
      const back = { pos: door, label: '?', must: true, live: false, r: 0.4 };
      await lookAround(g, eye, { yaw: yawTo(eye, g.cam.look), yawRange: [0.8, 4.2], targets: [back], need: 0.15, blend: 0, fov: 55, guide: true, hint: 'Did something move behind you?', touchHint: 'Did something move behind you?',
        tick: s => { if (!back.live && s.t > sec(g, 1.2)) { back.live = true; s.text = 'Look again'; sfx(g, 'glitch', { vol: 0.3 }); } },
        until: s => back.done || s.t > TUNE.catTimeoutSec });
      await scene(g, async () => {
        pov(); g.grade({ aberration: 0.5 }, true); g.grade({ aberration: 0 });
        g.after(sec(g, 1.5), () => glitch(g, 0.35, 'dejavu'));
        await catPass(g, cat);
        neo.show(true).place('c_neo');
        cover(g, neo, { size: 0.42, mm: 70, ang: 0.35, max: 2.6 }); await say(g, 'cat.1');
        g.sfx('sting'); g.music('dread', { level: 0.5 });
        for (const id in A) { A[id].turn(neo); A[id].look(neo); }
        await talk(g, ['deja.1', 'deja.2', 'deja.4'], { cover: { 'deja.1': () => onT({ size: 0.45 }), 'deja.2': () => onN({ size: 0.45 }), 'deja.4': () => onT() } });
      }, { keepCamera: true });
      g.control('none'); onT({ size: 0.45, over: neo, x: undefined });
      await ask(g, ['saw_cat.1', 'saw_odd.1'], { prompt: 'What did you see?', limit: TUNE.choiceLimitSec, cover: () => onN() });
      await scene(g, async () => {
        shot(g, [1.2, 5.0, 1.2], [0.3, 3.1, -4], { fov: 38, to: { pos: [0.8, 4.8, 0.5] }, dur: 5, aperture: 0.3 });
        await say(g, 'deja.5', { to: neo });
        onM({ from: neo }); await say(g, 'deja.7');
        run(g, A.apoc, ['up_top', [-2.9, 4, 3.5], [-2.9, 6, -3.5]]); g.after(0.4, () => run(g, A.switch, ['up_top', [-2.9, 4, 3.5], [-2.4, 6, -4.5]]));
        // She answers with the flight rising behind her.
        const glitchShot = () => {
          T.place([-0.4, 2, -3.4]); T.turn(-1.4, true); T.look([-3.35, 4.1, -2.9]);
          A.morpheus.place([1.6, 2, -4.6]).turn(T, true); A.morpheus.look(T);
          cover(g, T, { size: 0.32, mm: 85, yaw: -1.95, x: -0.28, y: 0.25, el: 0.3, max: 2.1, free: true, push: 0.05, aperture: 0.7 }); clearOf(g, neo, A.morpheus, A.cypher);
          lit(g, { who: 'trinity', solo: true, side: 1, ang: 72, k: 1.0, pool: 0.3, poolW: 1.8, poolC: '#c8d0a0' });
        };
        await talk(g, ['deja.8', 'deja.9'], { cover: { 'deja.8': () => onN({ size: 0.34 }), 'deja.9': glitchShot } });
        glitch(g, 0.7); g.sfx('boom_low');
        await radio(g, 'trap.1');
        g.music('action', { level: 0.8 });
        A.apoc.place([2.9, 3.4, 1.2]); A.switch.place([3.3, 3.7, 2.1]);
        run(g, A.apoc, 'up_foot'); run(g, A.switch, off(g, 'up_foot', 0, 0, 1.1));
        shot(g, [0.3, 11, 0.4], [0, 0, 0], { fov: 60, aperture: 0.1 }); caption(g, '[boots pounding down the stairs]');
        await pause(g, 1.3);
        onM(); await say(g, 'trap.2');
      }, { keepCamera: true });
    } },

    { id: 'mouse', title: "Mouse's last stand", film: [4768, 4807], set: 'lafayette', stage: { variant: 'bricked' }, async run(g) {
      const M = hero(g, COAT.mouse, clearSpot(g, [0.5, 0, 1.5, Math.PI]), { kit: 'fighter', hp: TUNE.mouseHp, cam: { dist: 2.6, shoulder: 0.5 } });
      M.hold('cellphone');
      // The finished shared set bricks up its own windows; the stand-in needs dressing.
      const own = !!g.setDef.view, cur = own ? g.props.get('curtains') : null;
      if (cur) cur.set({ state: 1 });
      const brick = own ? null : kit(g, 'btr_brick', 'brickfill', [0, 0.5, -3.8, 0], { size: [2.6, 3, 0.1], visible: false });
      const drape = own ? null : kit(g, 'btr_drape', 'drape', [0, 0, -3.65, 0], { size: [3.2, 3.8, 0.15] });
      g.props.get('door')?.set({ state: 0 }); g.props.get('sidedoor')?.set({ state: 0 });
      const box = clearSpot(g, [2.6, 0, -1.2, -1.57], 0.5);
      const guncase = kit(g, 'btr_case', 'guncase', box, { size: [1.1, 0.35, 0.5] });
      g.music('dread', { level: 0.6 });
      await scene(g, async () => { M.pose('phone_talk'); frame(g, M, 'medium'); g.cam.handheld = 1; await say(g, 'cut.1'); M.pose('idle'); M.hold(null); }, {});
      await g.interact('window', 'Tear open the curtains', { text: 'Get to the window', r: 1.8 });
      g.control('none');
      await scene(g, async () => {
        M.place(clearSpot(g, [0.2, 0, -3.1, Math.PI])); brick?.show(true);
        shot(g, [-0.9, 1.75, -1.6], [0, 1.7, -4], { fov: 48 });
        M.anim('shove'); sfx(g, 'cloth'); await (cur ? cur.to({ state: 0 }, sec(g, 0.5)) : drape ? drape.to({ state: 1 }, sec(g, 0.4)) : pause(g, 0.4));
        g.sfx('sting'); g.grade({ exposure: -0.25 });
        M.place([0.2, 0, -2.7, Math.PI + 0.5]);
        shot(g, [-0.5, 1.6, -3.6], up(M.eye, -0.08), { fov: 40 });
        await say(g, 'cut.2');
      });
      g.control('walk');
      await g.interact(guncase, 'Grab the guns', { text: 'Arm yourself', r: 2 });
      await scene(g, async () => {
        guncase.to({ state: 1 }, 0.3); g.sfx('lock');
        drift(g, [box[0] - 1.0, 1.3, box[2] + 0.8], up(box, 0.3), { fov: 40 });
        M.anim('pickup'); await pause(g, 0.7);
        guncase.set({ state: 2 }); g.arm(M, 'dual_smg', 999); g.sfx('cock');
        // Step out from between the armchairs so the low angle has open floor.
        M.place(clearSpot(g, [2.7, 0, -0.6, -0.6])); M.pose('dual_aim'); M.turn('door', true); frame(g, M, 'low', { angle: 0.5, zoom: 0.9 });
        await say(g, 'stand.1');
        g.music('none'); await pause(g, 0.6);
      });
      M.pose('idle');
      const doors = spots(g, [[-3, 0, 3.4, Math.PI], [4.3, 0, 1, -1.57], [-2.2, 0, 3.3, Math.PI], [4.2, 0, 0.3, -1.57], [-3.8, 0, 3.2, Math.PI]]);
      g.props.get('door')?.to({ state: 1 }, 0.2); g.props.get('sidedoor')?.to({ state: 1 }, 0.3);
      g.sfx('door_kick', { at: 'door' }); g.fx('splinters', { pos: up(doors[0], 1.2), dir: [0, 0, -1] }); impact(g, true);
      const smoke = g.emit('smoke', { pos: up(doors[0], 1), scale: 0.8, opacity: 0.25, color: '#b8c0b8', life: 3 }); g.after(4, () => smoke.stop());
      let taunted = false; const k0 = g.stats.kills;
      g.after(0.3, () => g.say('stand.2', { wait: false }));
      const K = TUNE;
      // Keep the fight camera out of the curtains.
      const guard = g.world.add({ min: [-5, 0, -4.2], max: [5, 4.2, -3.55], shot: false, id: 'btr_camguard' });
      // Stray fire tears the room apart around him.
      const W = wreck(g, { lift: 0.06, kind: h => (h.pos[1] < 1.25 ? 'wood' : 'plaster'),
        ok: ({ pos: [x, y, z] }) => y > 0.35 && y < 3.3 && Math.abs(x) < 5.05 && z < 4.05 && (Math.abs(Math.abs(x) - 5) < 0.05 || Math.abs(Math.abs(z) - 4) < 0.05) && !(z < -3.9 && Math.abs(x) < 4.2) && !(z > 3.9 && Math.abs(x + 3) < 1.0) && !(x > 4.9 && Math.abs(z - 1) < 0.95) && !(y > 1.4 && ((x > 4.9 && Math.abs(z + 2.1) < 0.9) || (z > 3.9 && Math.abs(x - 1.6) < 0.8))) });
      let nextHit = 0.1, nextFall = 1.2; g.btr.siege = 0;
      if (own) g.look(g.lookId, { ...MOOD.lafayette, key: 0.055, exposure: -0.2, vol: { density: 0.004, lights: 0.4 } }, 1);
      // The first volley through the doors rakes the walls facing them.
      for (const [x, y, z, nx, nz] of [[-1.7, 1.7, 4, 0, -1], [-4.3, 1.5, 4, 0, -1], [5, 1.8, -0.3, -1, 0], [5, 1.4, 2.3, -1, 0], [5, 0.8, 2.9, -1, 0], [-0.6, 0.8, 4, 0, -1], [5, 0.75, -1.0, -1, 0], [5, 0.9, -2.8, -1, 0], [2.6, 0.8, 4, 0, -1], [1.2, 0.7, 4, 0, -1], [5, 2.6, -0.8, -1, 0], [0.2, 2.1, 4, 0, -1], [5, 1.2, -1.6, -1, 0], [-5, 1.6, 2.2, 1, 0], [3.4, 1.9, 4, 0, -1]])
        g.after(W.r.range(0, 2.5), () => W.hit([x, y, z], [nx, 0, nz], W.r.range(1.05, 1.6), y < 1.25 ? 'wood' : 'plaster'));
      const deaf = W.listen(0.3, 1.05);
      const res = await lastStand(g, {
        sec: K.mouseSurviveSec, hp: K.mouseHp, weapon: 'dual_smg', text: 'Hold them off', music: 'action_big', meter: 'Last stand',
        spots: doors, firstId: 'swat0', prefix: 'swat', first: 3, max: K.mouseFoesMax, every: K.mouseSpawnSec,
        foe: i => ({ type: 'swat', cast: 'cop:tactical', weapon: i % 4 === 3 ? 'pistol' : 'smg', hp: K.mouseFoeHp, acc: K.mouseFoeAcc, dmgMul: K.mouseFoeDmgMul[g.difficulty] ?? 1, gap: K.mouseFoeGapSec, cover: 0.25, range: [2.5, 8], drop: false, data: { torch: 1 } }),
        spec: { barks: false, rangedTokens: K.mouseShooters[g.difficulty] ?? 3 },
        update: (enc, dt, u) => {
          if (!taunted && u > 0.4) { taunted = true; g.say('stand.3', { wait: false }); }
          g.btr.siege = u;
          if (!g.quick && (nextHit -= dt) <= 0) {
            nextHit = W.r.range(0.3, 0.6);
            const foes = g.combat.enemies, f = foes.length ? W.r.pick(foes) : null, from = f ? up(f.pos, 1.4) : up(W.r.pick(doors), 1.4);
            const pick = W.r(), seen = pick > 0.2 && pick < 0.9 ? W.inView() : null;
            if (f && pick <= 0.2) W.burst(up(M.pos, 1.4), up(f.pos, 1.3), 3, 1.0);
            else if (seen) W.burst([M.pos[0], seen.pos[1], M.pos[2]], seen.pos, W.r.int(3, 5), 1.4);
            else W.burst(from, up(M.pos, 1.3), W.r.int(2, 4), 1.1);
          }
          if (!g.quick && (nextFall -= dt) <= 0) {
            // Plaster shaken loose from the ceiling, stuffing torn from the armchairs.
            nextFall = W.r.range(1.4, 2.6);
            const h = W.inView(), c = g.props.get(W.r() < 0.5 ? 'chair_a' : 'chair_b');
            if (h && W.r() < 0.6) { const p = [h.pos[0] + h.normal[0] * 1.2, 4.1, h.pos[2] + h.normal[2] * 1.2]; W.hit(p, [0, -1, 0], 1.4, 'plaster', { scar: false }); }
            else if (c?.visible) g.fx('feathers', { pos: up(c.pos, 1.0), dir: [0, 1, 0], count: 20 });
          }
          enc.spec.damageTaken = (1 + K.mouseRampMul * (u - 0.5)) * (K.on.mercy && M.hp < M.maxHp * K.mouseEaseBelow ? K.mouseEaseMul : 1);
        },
      });
      g.world.remove(guard); deaf();
      g.vars.mouseKills = g.stats.kills - k0;
      if (!res.down) award(g, TUNE.scoreClean, 'Held the line');
      revive(g, M); g.control('none');
      await scene(g, async () => {
        const T = doors.slice(0, 3).map((d, i) => trooper(g, 'end' + i, d));
        for (const t of T) t.turn(M, true);
        M.turn(T[0], true); g.cam.handheld = 1.5;
        around(g, M, 1.2, -0.2, 1.8, { fov: 45 });
        slow(g, 1.4, 0.35);
        for (let i = 0; i < 6; i++) { fire(g, T[i % 3], M.chest, { sfx: 'smg', weapon: 'smg', anim: 'rifle_fire', surface: 'flesh' }); g.fx('blood', { actor: M }); W.shoot(up(T[i % 3].pos, 1.4), M.chest, 1.3, 0.8); M.anim('hit_shot'); await g.wait(0.08); }
        M.anim('death_back', { hold: true }); await pause(g, 1);
        g.flash(0.6);
        await cut(g, 'neb-core');
        const B = deck(g, { dead: ['mouse'] });
        bodyShot(g, 6); B.mouse.anim('spasm'); g.music('death', { level: 0.5 }); await pause(g, 1.5);
        g.screen({ kind: 'btr-vitals', paint: D.vitals, name: 'MOUSE', after: 0.8 }); g.sfx('flatline'); caption(g, '[heart monitor flatlines]');
        await pause(g, 2.2); g.screen(null);
        tankShot(g, B, { fov: 28 }); await say(g, 'fall.1');
      }, { keepCamera: true });
    } },

    { id: 'retreat', title: 'Boxed in', film: [4807, 4830], set: 'btr-stairs', stage: { variant: 'dark' }, async run(g) {
      let neo = hero(g, COAT.neo, 'l4c');
      let A = crew(g, COAT, { trinity: 'l4', morpheus: 'l4b', apoc: 'l4d', switch: 'l4e', cypher: 'l4f' });
      g.music('chase', { level: 0.6 });
      // Troopers climb the flight one storey below, beams raking ahead of them.
      const below = [[-2.4, 2.8], [-3.2, 2.0], [-2.5, 1.0]].map(([x, z], i) => {
        const at = zz => [x, (3 - zz) / 3, zz];
        const t = trooper(g, 'up' + i, [...at(z), Math.PI], { mode: 'fixed', data: { sweep: -0.25 - i * 0.15, pitch: 0.05 } });
        t.walk(at(-3), { speed: 0.5, direct: true }); return t;
      });
      below.push(trooper(g, 'up3', [-1.8, 2, -4.2, Math.PI / 2], { mode: 'fixed', data: { sweep: -0.4, pitch: 0.1 } }));
      below[3].walk([2.4, 2, -4.0], { speed: 0.5, direct: true });
      await scene(g, async () => {
        for (const a of [neo, A.trinity, A.morpheus]) a.look([0, -6, 0]);
        shot(g, [1.3, 3.6, 0.6], [0, 5.3, 3.5], { fov: 46, fit: [A.trinity, A.morpheus, neo] }); await pause(g, 1.4);
        drift(g, [1.3, 5.7, 1.6], [-2.4, 1.4, -1.8], { fov: 58, aperture: 0.1, tall: { pos: [0.6, 6.0, 2.7], look: [-2.5, 1.8, -1.2], fov: 50 } });
        await say(g, 'down.1');
        frame(g, A.morpheus, 'close'); await say(g, 'down.2');
        for (const a of [neo, A.trinity, A.morpheus]) a.look(null);
      });
      for (const t of below) t.remove();
      Object.values(A).forEach((a, i) => g.after(i * 0.25, () => run(g, a, 'exit8b').then(() => a.show(false))));
      const stopT = g.countdown(sec(g, 20) * ease(g) + (g.quick ? 5 : 0), () => g.fail('The troopers reached your landing.'), 'Troopers');
      await g.reach('exit8', { text: 'Get off the stairs', r: 1.4 });
      stopT();
      await cut(g, 'btr-eighth', { fade: 0.2 });
      neo = hero(g, COAT.neo, 'a4', { control: 'none' });
      A = crew(g, COAT, { cypher: 'a_win', morpheus: 'a1', trinity: 'a2', apoc: 'a3', switch: 'a5' });
      g.music('tension', { level: 0.6 });
      await scene(g, async () => {
        A.cypher.place([-8.7, 0, 8.6, -1.57]); A.switch.place([-5.2, 0, 6.6, -1.3]);
        drift(g, [-7.3, 1.7, 6.6], [-9.4, 1.7, 8.2], { fov: 50, fit: 1.8 });
        A.cypher.anim('shove'); sfx(g, 'cloth'); await g.prop('drape').to({ state: 1 }, sec(g, 0.5));
        g.sfx('boom_low'); await pause(g, 0.6);
        // Bunched in the corner before the panelling and the old drapes, with shoulders crossing both edges of the frame.
        const gc = [-6.5, 1.5, 6.9], gy = yawTo(gc, [-7.7, 0, 12]), wide = isTall(g) ? 0.7 : 1, F = 27;
        const at = (d, sx) => mark(g, gc, gy, F, d, sx * wide);
        const cy = at(3.1, 0.3); A.cypher.place(cy, gy + Math.PI - 0.5);
        for (const [a, d, sx, turn] of [[A.morpheus, 3.6, -0.12, 0.35], [A.trinity, 3.2, -0.55, 1.0], [neo, 4.0, 0.68, 0.5], [A.apoc, 2.2, 1.02, 1.0], [A.switch, 2.1, -1.05, 0.8]]) { const p = at(d, sx), y = yawTo(p, cy); a.place(p, gy + Math.PI + Math.atan2(Math.sin(y - gy - Math.PI), Math.cos(y - gy - Math.PI)) * turn); a.look(A.cypher); }
        A.cypher.look(A.morpheus); A.apoc.look(local(gc, gy, 3, 0, 2.5));
        drift(g, gc, local(gc, gy, 0, -0.08, 3.3), { fov: F, push: 0.06, aperture: 0.45, focus: 3.3 }); lit(g, { side: -1, k: 1.2, ang: 65, el: 36, r: 1.5, pool: 0.7, poolW: 2.6, poolC: '#d8ccb0' });
        await say(g, 'bricked.1');
        for (const id of ['apoc', 'switch', 'trinity']) { A[id].hold('pistol'); A[id].anim('draw'); }
        g.sfx('cock');
        for (const a of [neo, A.apoc, A.switch]) a.look(null);
        await talk(g, ['bricked.2', 'bricked.3'], { cover: { 'bricked.2': { size: 'ms', mm: 55, ang: 0.5 }, 'bricked.3': { size: 'mcu', mm: 70, ang: 0.45 } } });
      });
      g.control('walk');
      await g.interact(A.morpheus, 'Listen in', { text: 'Stay close to Morpheus', r: 2.5 });
      A.morpheus.hold('cellphone'); A.morpheus.pose('phone_talk'); g.sfx('dial'); await pause(g, 1);
    } },

    { id: 'plans', title: 'Operator', film: [4830, 4851], set: 'neb-core', async run(g) {
      const B = deck(g, { dead: ['mouse'] }); const T = hero(g, SHIP.tank, null, { control: 'none' }); T.pose('type');
      g.music('tension', { level: 0.7 });
      await scene(g, async () => { consoleShot(g); g.banner('Tank', 'Operator', 1.8); await say(g, 'plans.1'); tankShot(g, B); await say(g, 'plans.2'); }, { keepCamera: true });
      const stopT = g.countdown(g.quick ? 10 : 45 * ease(g), () => g.fail('The call was traced before you found a way out.'), 'Trace');
      g.sfx('typing');
      const r = await scan(g, 'blueprint', 'Structural blueprints', [
        { x: -0.62, y: -0.5, label: 'LOAD PLANS', ask: 'Find the main load-bearing plans' },
        { x: -0.52, y: 0.62, label: 'WET WALL', ask: 'Locate the main wet wall' },
      ], { onLock: (t, n) => { if (n === 1) g.bg(async () => { await say(g, 'plans.4'); await say(g, 'plans.5'); }); } });
      stopT(); if (r.t < 15) award(g, TUNE.scoreClean, 'Fast hands');
      await g.until(() => !g.line, 6); await pause(g, 0.3); await g.until(() => !g.line, 6);
      await scene(g, async () => {
        tankShot(g, B, { fov: 30 }); await say(g, 'plans.6');
        await cut(g, 'btr-stairs', { variant: 'dark' });
        [[-2.9, 0.4, 1.8], [-3.3, 0.9, 0.3], [2.9, 2.3, -2.1], [0.5, 2, -4]].forEach((p, i) => { const t = trooper(g, 'c' + i, p, { mode: 'fixed' }); t.walk(i < 2 ? [p[0], 2, -3.6] : i === 2 ? [2.9, 4, 3.4] : [2.5, 2, -3.6], { speed: 1.5, direct: true }); });
        const S = npc(g, 'smith', 'smith', [-0.8, 2, -4.2, 0.3]);
        await shot(g, [0.2, 12, 0.3], [0, 0, 0], { fov: 55, to: { pos: [-0.2, 11, -0.3] }, dur: 2, aperture: 0.1 });
        around(g, S, 0.5, -0.5, 1.4, { fov: 36 });
        await say(g, 'smith.1');
      }, { keepCamera: true });
    } },

    { id: 'hide', title: 'Out of the light', film: [4851, 4878], set: 'btr-eighth', async run(g) {
      g.prop('drape').set({ state: 1 });
      const neo = hero(g, COAT.neo, 'a4', { cam: { dist: 2.4, shoulder: 0.4 } });
      const A = crew(g, COAT, { morpheus: 'a1', trinity: 'a2', apoc: [-4.6, 0, 8.6, -2], switch: 'a_out', cypher: 'a5' });
      for (const id of ['apoc', 'switch', 'trinity', 'cypher']) A[id].hold('pistol');
      g.music('stealth', { level: 0.4 });
      await scene(g, async () => {
        frame(g, A.morpheus, 'medium'); await say(g, 'guide.1');
        A.switch.pose('pistol_aim'); drift(g, [-4.6, 1.6, 6.4], [-6, 1.3, 4.2], { fov: 45 });
        walk(g, A.switch, 'b1'); await pause(g, 1.2);
        face(neo, A.apoc); neo.turn(A.apoc, true); A.apoc.turn(neo, true);
        frame(g, A.apoc, 'ots', { from: neo }); A.apoc.anim('give', { hold: true });
        await say(g, 'gun.1', { to: neo });
      }, { keepCamera: true });
      g.control('none');
      await g.interact(null, 'Take the pistol');
      // Side on, and the offer is held until Neo's hand reaches it.
      const mid = mix3(neo.pos, A.apoc.pos, 0.5);
      aim(g, local(mid, yawTo(neo.pos, A.apoc.pos), 2.2, 1.5, 0), up(mid, 1.3), { fov: 40, skip: [neo, A.apoc], fit: [neo, A.apoc] });
      neo.anim('take'); await pause(g, 0.5); A.apoc.stopAnim(); neo.hold('pistol'); g.sfx('cock'); await pause(g, 0.3);
      await scene(g, async () => { await talk(g, ['gun.2'], { kinds: ['close'] }); }, { keepCamera: true });
      frame(g, neo, 'close', { from: A.apoc });
      await ask(g, [{ line: 'gun_a.1', value: 1 }, { text: 'Say nothing', value: 0 }], { limit: 6 });
      neo.turn(null); neo.look(null); A.apoc.turn(null); A.apoc.look(null);
      g.control('walk'); g.cam.follow({ dist: 2.4, shoulder: 0.4, blend: 0.5, yaw: Math.PI });

      const route = ['a_out', [-6.6, 0, 2.6], [-6.8, 0, -0.6], [-5.6, 0, -3.4], 'b3', 'c1', 'c2'];
      const hideAt = { switch: 'w2', morpheus: 'wall_at', trinity: 'w1', apoc: 'w3', cypher: 'w4' };
      // The crew slip ahead one leg at a time.
      const ids = Object.keys(hideAt);
      // Each keeps a lane of their own and sets off a beat after the one ahead.
      const lane = [[0, 0], [0.55, 0.35], [-0.55, 0.35], [0.3, 0.9], [-0.3, 0.9]];
      const advance = leg => ids.forEach((id, i) => { const a = A[id], k = Math.min(route.length - 1, leg + 2 - (i > 2 ? 1 : 0)), [ox, oz] = lane[i]; a.crouch = true; const by = w => { const p = g.where(w).pos; return clearSpot(g, [p[0] + ox, 0, p[2] + oz], 0.3).slice(0, 3); }; g.after(i * 0.55, () => walk(g, a, leg >= route.length - 2 ? [by('c2'), hideAt[id]] : route.slice(Math.max(0, leg), k + 1).map(by), { speed: 2.4 })); });
      const g1 = trooper(g, 'sweep0', [-2.6, 0, -1.2, -1.57]), g2 = trooper(g, 'sweep1', [-2.8, 0, -12, -1.57]), g3 = trooper(g, 'sweep2', 'p1a');
      const S = patrols(g, [
        { actor: g1, route: [[-2.6, 0, -1.2], [-4.6, 0, -1.6], [-2.4, 0, 1.5]], delay: 2.5 },
        { actor: g2, route: [[-2.8, 0, -12], [-4.8, 0, -12.6], [-2.6, 0, -10.5]], delay: 1 },
        { actor: g3, route: ['p1a', 'p1b'], delay: 0.5 },
      ], { why: 'A trooper caught you in his flashlight.' });
      g.say('sweep.1', { wait: false });
      g.after(sec(g, 2.5), () => heard(g).then(() => g.say('sweep.3', { wait: false })));
      advance(1);
      const opt = optional(g, [-8.4, 0, -0.2], 'Check the old register', async () => secret(g, 'register', 'Room 815, guest departed 1962'));
      await sneak(g, S, route, 'Slip through to the wet wall', { onLeg: advance, tip: 'Stay out of the flashlight beams. {crouch} to crouch. Wait behind cover.', hint: 'Wait for the beams to sweep away, then cross.' });
      opt(); S.stop(); neo.crouch = false;
      if (S.peak < 0.3) award(g, TUNE.scoreClean, 'Ghost');
      for (const t of [g1, g2, g3]) t.remove();
      for (const id of ids) { A[id].crouch = false; A[id].place(hideAt[id]); }
      await radio(g, 'guide.2', { wait: false });
      await g.reach('bath_in', { text: 'Into the bathroom', r: 1.2 });
      g.control('none');
      await scene(g, async () => {
        neo.place('w5'); neo.turn(g.prop('hole').pos, true);
        A.apoc.place([-11.0, 0, -10.6, -1.57]); A.switch.place([-11.6, 0, -13.2, -1.57]); A.cypher.place([-10.4, 0, -13.2, -1.57]);
        drift(g, [-8.3, 1.7, -12.6], [-13, 1.2, -11.8], { fov: 42, aperture: 0.2 });   // through the doorway, as in the film
        await g.until(() => !g.line, 4);
        await say(g, 'guide.3');
        walk(g, A.morpheus, [-12.6, 0, -11.0]); await walk(g, neo, 'wall_at');
      }, { keepCamera: true });
      A.switch.place([-11.0, 0, -13.0, -1.57]); A.morpheus.place([-12.2, 0, -10.4, -1.9]);
      shot(g, [-11.6, 1.9, -13.3], [-13.6, 0.9, -12], { fov: 55 });
      const hole = g.prop('hole');
      await g.qte({ kind: 'mash', action: 'attack', label: 'Break through the wall', count: 8, window: 2.5 });
      await scene(g, async () => {
        neo.anim('kick_front'); await pause(g, 0.25);
        hole.set({ state: 1 }); g.fx('debris', { pos: [-13.9, 0.7, -12], dir: [1, 0.3, 0], surface: 'tile' }); g.fx('dust', { pos: [-13.6, 0.8, -12], scale: 2 });
        g.sfx('wall_break'); impact(g, true); await pause(g, 1);
        g.prop('coats').show(true); sfx(g, 'cloth');
        await shot(g, [-6.2, 0.35, -12.3], [-7.2, 0.15, -13.2], { fov: 40, to: { pos: [-6.4, 0.3, -12.5] }, dur: 1.8 });
      }, { keepCamera: true });
    } },
  ],
});
