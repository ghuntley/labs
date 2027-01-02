// Chapter 16: Back Inside (4028–4248 s).
import lines from './lines/back-in.js';
import { TUNE, talk, CREW, COAT, SHIP, castOf, chapter, hero, npc, crew, seat, walk, face, up, sec, pause, scene, shot, drift, frame, around, ask, say, sfx, glitch, award, secret, ring, notice, explore, optional, lead, deck, chair, beside, tankShot, hardline, clearSpot, caption, aim, isTall, mark } from './lib.js';
import { phoneDrop, lookAround } from './play.js';
import { D } from './draw.js';
import { LANDMARKS, landmarkPos } from './sets/drive.js';
import { UP } from './sets/tenement.js';
import { approach, yawTo } from '../../core/util.js';

const LINE = ['cypher', 'mouse', 'trinity', 'morpheus', 'neo', 'switch', 'apoc'];
/** The old man waiting in the lobby, both hands resting on his cane. */
function oldMan(g) {
  const a = seat(npc(g, 'oldman', 'civilian:old', 'blind', { name: 'Old Man', glasses: true, data: { vary: false } }), 'blind');
  const c = g.prop('cane').pos; a.ik = { handR: [c[0] - 0.02, 0.8, c[2] + 0.02], handL: [c[0] + 0.02, 0.74, c[2] + 0.02] }; a.hands = { L: 'grip', R: 'grip' };
  return a;
}

export default chapter({
  id: 'back-in', lines,
  sets: ['neb-core', 'lafayette', 'btr-alley', 'btr-drive', 'btr-tenement'],
  cast: [...castOf(SHIP), ...castOf(COAT), 'civilian:old', 'priestess'],
  clips: ['lie_chair', 'type', 'sit_drive', 'sit', 'phone_answer', 'arms_crossed'],
  fx: ['jack_in', 'code_burst'],
  beats: [
    { id: 'jack-in', title: 'Buckle up', film: [4028, 4042], set: 'neb-core', async run(g) {
      const A = deck(g, { in: ['apoc', 'switch'] });
      const neo = hero(g, SHIP.neo, 'start');
      const M = npc(g, 'morpheus', SHIP.morpheus, beside(g, 1), { team: 'hero' });
      const T = npc(g, 'trinity', SHIP.trinity, beside(g, 2), { team: 'hero' });
      const C = npc(g, 'cypher', SHIP.cypher, beside(g, 3), { team: 'hero', base: 'arms_crossed' });
      const Mo = npc(g, 'mouse', SHIP.mouse, beside(g, 6), { team: 'hero' });
      g.music('ship', { level: 0.3 });
      await scene(g, async () => {
        g.grade({ code: 1 }, true); g.grade({ code: 0 }); g.sfx('code');
        await shot(g, [0.7, 1.95, -6.0], [0.3, 1.9, -7.2], { fov: 50, to: { pos: [1.0, 2.15, -3.4], look: [0, 1.6, -6.6] }, dur: TUNE.revealSec });
        M.turn(neo, true); frame(g, M, 'medium', { from: neo });
        await say(g, 'deck.1', { to: neo });
      });
      g.banner('Back Inside', 'Nebuchadnezzar');
      const stop = notice(g, [M, T, C, Mo]);
      const chat = (a, id) => ({ at: a, label: `Talk to ${a.name}`, r: 1.7, run: async () => { a.turn(neo); await say(g, id, { to: neo }); a.turn(null); a.look(null); secret(g, id, 'Word with the crew'); } });
      await explore(g, { at: beside(g, 0), label: 'Jack in', text: 'Take your chair', r: 1.6 }, { mouse: chat(Mo, 'opt_mouse.1'), trinity: chat(T, 'opt_trinity.1'), cypher: chat(C, 'opt_cypher.1') });
      stop();
      g.control('none');
      await g.qte({ kind: 'hold', action: 'interact', label: 'Brace for the jack', holdSec: 0.8, window: 3 });
      await scene(g, async () => {
        for (const id of ['neo', 'morpheus', 'trinity', 'cypher', 'mouse']) { const a = g.actor(id); seat(a, chair(g, CREW.indexOf(id)), 'lie_chair'); a.look(null); a.turn(null); a.data.jacked = true; a.emote('sleep'); A[id] = a; }
        g.sfx('lock');
        tankShot(g, A, { fov: 30 });
        await g.talk('flight', { cam: false });
        A.tank.anim('press'); g.sfx('jack_in');
        g.cam.orbit([0, 0, 0], { abs: true, from: 2.3, to: 1.2, radius: 6.0, height: 2.9, up: 0.6, dur: sec(g, 3), fov: 60 });
        for (const id of CREW) { const a = A[id]; a.anim('spasm'); g.fx('jack_in', { actor: a }); a.effect('code', 0.6); }
        g.shake(0.3); await pause(g, 2.2);
        g.fx('jack_in', { screen: true, dur: 1 }); g.grade({ code: 1, whiteout: 0.4 }); await pause(g, 0.8);
      }, { keepCamera: true });
    } },

    { id: 'arrive', title: 'We are inside', film: [4042, 4067], set: 'lafayette', stage: { variant: 'day' }, async run(g) {
      const ph = hardline(g), [x, y, z] = ph.pos;
      const row = LINE.map((id, i) => clearSpot(g, [x + (i - 3) * 0.72, 0, z - 2.0 - (i % 2) * 0.35, (3 - i) * 0.08], 0.25));
      const A = crew(g, COAT, Object.fromEntries(LINE.map((id, i) => [id, row[i]])), { visible: false });
      hero(g, COAT.neo, null, { control: 'none' });
      g.music('mystery', { level: 0.35 });
      await scene(g, async () => {
        g.grade({ code: 0.8 }, true); g.grade({ code: 0 });
        const stop = ring(g, ph.pos);
        await g.cam.orbit(ph.pos, { abs: true, from: -1.6, to: 0.1, radius: 0.8, radiusTo: 1.2, height: 0.12, heightTo: 0.2, up: 0.1, dur: sec(g, 3.2), fov: 45 });
        for (const id of LINE) { A[id].show(true); g.fx('jack_in', { actor: A[id], dur: 1.2 }); }
        glitch(g, 0.5);
        drift(g, [x + 0.15, y + 0.22, z + 1.5], [x, 1.15, z - 2], { fov: 52, aperture: 0.25, fit: 3 });
        await pause(g, 1.6);
        await walk(g, A.morpheus, [x + 0.1, 0, z - 0.7, 0]);
        A.morpheus.turn(ph.pos, true);
        drift(g, [x - 0.5, y + 0.12, z + 1.1], up(A.morpheus.eye, -0.35), { fov: 46 });
        stop(); g.sfx('phone_pickup', { pos: ph.pos }); ph.set({ state: 1 });
        A.morpheus.hold('handset'); A.morpheus.anim('phone_answer'); await pause(g, 0.6); A.morpheus.pose('phone_talk');
        await say(g, 'arrive.1');
        g.sfx('phone_hangup'); A.morpheus.hold(null); A.morpheus.pose('idle'); ph.set({ state: 0 });
      });
      g.control('walk');
      LINE.forEach((id, i) => { if (id !== 'neo') g.after(i * 0.35, () => walk(g, A[id], 'door').then(() => A[id].show(false))); });
      await g.reach('door', { text: 'Follow the crew out', r: 1.4 });
      await g.fadeOut(sec(g, 0.5), [1, 1, 1]);
    } },

    { id: 'daylight', title: 'Daylight', film: [4067, 4084], set: 'btr-alley', stage: { fadeIn: 1.2 }, async run(g) {
      const neo = hero(g, COAT.neo, 'start');
      const A = crew(g, COAT, { trinity: 'stair_foot', cypher: 'car_driver', mouse: 'car_nose', morpheus: 'meet', apoc: 'guard1', switch: 'dock4' });
      A.morpheus.turn(A.apoc, true); A.apoc.turn(A.morpheus, true); A.switch.turn(A.morpheus, true);
      g.music('wonder', { level: 0.3 });
      await scene(g, async () => {
        g.grade({ exposure: 1.2, whiteout: 0.5 }, true); g.grade({ exposure: 0, whiteout: 0 });
        walk(g, A.trinity, 'car_rear');
        walk(g, neo, 'dock');
        await shot(g, [1.8, 1.1, 2.2], [-1.2, 2.4, -3.8], { fov: 38, to: { pos: [1.2, 1.2, 1.6] }, dur: 2.4, aperture: 0.2 });
        neo.place([-0.6, 1.1, -3.2, 0.7]); A.switch.place([-2.4, 1.1, -3.9, 0.6]);
        neo.look(neo.at(0.6, 3.2, 3)); neo.emote('awe', 0.7);
        g.cam.handheld = 0.6; around(g, neo, 0.1, -0.25, 1.4, { fov: 36, dy: -0.06 });
        await say(g, 'day.1');
        neo.look(null); neo.emote('neutral');
        A.trinity.stop(); A.trinity.turn(neo); frame(g, A.trinity, 'medium', { from: neo });
        await say(g, 'day.2', { to: neo });
        A.trinity.turn(null); walk(g, A.trinity, 'car_rear');
      });
      let told = false;
      g.bg(async () => { await pause(g, 0.5); await say(g, 'hour.1', { to: A.apoc }); await say(g, 'hour.2', { to: A.morpheus }); told = true; walk(g, A.morpheus, [8.9, 0, -0.2]); });
      const opt = optional(g, 'poster', 'Read the old playbill', async () => { g.toast('Hotel Lafayette Grand Ballroom. Closed since 1971.', 4); secret(g, 'playbill', 'Curious'); });
      await g.reach('stair_foot', { text: 'Head down to the car', r: 1.5 });
      await g.interact('car_rear', 'Get in', { text: 'Get in the car' });
      opt(); g.sfx('car_door', { at: 'car_rear' });
      if (!told) { g.control('none'); await g.until(() => told, 6); }
    } },

    { id: 'drop', title: 'A dropped call', film: [4084, 4091], set: 'btr-alley', async run(g) {
      const cy = hero(g, COAT.cypher, 'cypher_start');
      cy.hold('cellphone'); cy.data.phone = false;
      const A = crew(g, COAT, { apoc: 'guard1', switch: 'dock3', morpheus: [8.9, 0, 0.0, -1.57] });
      A.apoc.turn(A.switch, true); A.switch.turn(A.apoc, true);
      g.music('noir', { level: 0.4 });
      await scene(g, async () => {
        cy.place([9.3, 0, -1.6, -1.9]);
        await shot(g, [5.6, 0.75, -0.25], up(cy.pos, 1.0), { fov: 38, to: { pos: [6.2, 0.8, -0.3] }, dur: 1.8 });
        cy.look(cy.at(1.5, 1.6, 2)); frame(g, cy, 'close', { angle: 0.35 }); g.after(sec(g, 0.5), () => cy.look(cy.at(-0.6, 1.6, 2)));
        await say(g, 'drop.1'); cy.look(null);
      });
      g.banner('Cypher', 'Nobody can see this', 2.2);
      await g.interact('bin_at', 'Lean over the bin', { text: 'Get rid of the phone', r: 1.4 });
      g.control('none'); cy.place('bin_at');
      // Morpheus stays in view on any screen; a narrow one lines him up behind Cypher.
      const dc = [12.6, 2.3, -1.2], dl = [7.5, 1.0, -3.2];
      A.morpheus.place(isTall(g) ? [7.4, 0, -1.5] : mark(g, dc, yawTo(dc, dl), 55, 3.0, -0.72), -1.57);
      shot(g, dc, dl, { fov: 55, aperture: 0.1, tall: { pos: [13.2, 2.5, -3.9], look: [8.2, 1.1, -2.1], fov: 50 } });
      const r = await phoneDrop(g, [A.apoc, A.morpheus], cy);
      if (!r.caught) award(g, TUNE.scoreClean, 'Unseen');
      const ph = g.prop('phone');
      await scene(g, async () => {
        // From inside the bin, looking up past the rim.
        cy.mode = 'fixed'; cy.place([9.95, 0, -2.98, Math.PI]); cy.look([9.95, 0.3, -3.6]);
        shot(g, [9.95, 0.62, -3.8], [9.95, 1.75, -3.05], { fov: 66, aperture: 0.1 });
        cy.ik = { handR: [10.12, 1.08, -3.5] }; await pause(g, 0.8);
        cy.hold(null); ph.set({ pos: [10.12, 1.05, -3.5], visible: true, state: 1 });
        await ph.to({ pos: [9.95, 0.497, -3.6], rot: [0, 1.1, 0] }, 0.35, t => t * t);
        cy.ik = {}; cy.look(null);
        sfx(g, 'impact_metal', { vol: 0.4, pos: ph.pos });
        drift(g, [10.0, 0.86, -3.48], [9.95, 0.5, -3.6], { fov: 40, aperture: 0.3, fit: 0.26 });
        g.sfx('dial'); g.screen({ kind: 'btr-dial', paint: D.dial });
        await say(g, 'drop.2', { vo: true });
        g.screen(null);
      }, { keepCamera: true });
    } },

    { id: 'drive', title: 'Memories in the glass', film: [4091, 4159], set: 'btr-drive', async run(g) {
      const road = g.prop('drive');
      const sit = (a, at, pose = 'sit') => seat(a, at, pose, 0.42);
      const neo = sit(hero(g, COAT.neo, 'seat_neo', { control: 'none' }), 'seat_neo');
      const T = sit(npc(g, 'trinity', COAT.trinity, 'seat_trinity'), 'seat_trinity');
      const M = sit(npc(g, 'morpheus', COAT.morpheus, 'seat_front'), 'seat_front');
      sit(npc(g, 'cypher', COAT.cypher, 'seat_driver'), 'seat_driver', 'sit_drive');
      let v = TUNE.driveSpeedMps, want = v, limit = Infinity;
      g.every(dt => {
        const room = limit - road.state; const tgt = Math.min(want, Math.max(0, room * 0.6));
        v = approach(v, tgt, (tgt < v ? 6 : 3) * dt); road.state += v * dt * (g.quick ? 4 : 1); road.data.v = v;
      });
      g.music('mystery', { level: 0.3 }); g.sfx('engine');
      const eye = [neo.eye[0] - 0.12, neo.eye[1] + 0.04, neo.eye[2] + 0.05];
      // Singles from across the cabin, the face to one side and the passing city behind it.
      const single = (a, pos, off, fov = 36) => { const e = a.eye; return drift(g, pos, [e[0], e[1] - 0.05, e[2] + (isTall(g) ? 0 : off)], { fov, push: 0.04, aperture: 1 }); };
      const onNeo = () => single(neo, [0.3, 1.16, -0.3], 0.1);
      const onT = () => single(T, [-0.3, 1.13, -0.3], 0.1);
      const onM = () => single(M, [0.2, 1.2, 0.95], -0.04, 38);
      const cover = id => ({ neo: onNeo, trinity: onT, morpheus: onM })[g.lineDef(id).who]();
      // Morpheus glances back over his inboard shoulder.
      const back = [0.8, 1.25, -0.5];
      const talk = async (...ids) => { for (const id of ids) { cover(id); const w = g.lineDef(id).who; await say(g, id, { to: w === 'neo' ? T : w === 'morpheus' ? back : neo }); } };
      g.cam.handheld = 0.25;
      await scene(g, async () => {
        neo.look([-8, 1.5, -0.5]);
        await shot(g, [0.25, 1.16, -0.95], [-6, 1.3, -0.2], { fov: 40, to: { pos: [0.3, 1.16, -0.5], look: [-6, 1.4, -1.6] }, dur: 2.4, aperture: 0.5, focus: 0.8 });
        g.sfx('car_pass');
        onM(); await say(g, 'drive.1', { to: back });
      }, { keepCamera: true });

      // Spot the places Neo remembers.
      let found = 0; limit = LANDMARKS[2].at + 30;
      const targets = LANDMARKS.map((L, i) => ({ ...L, pos: landmarkPos(L, road.state), must: i === 0, live: false, r: i === 2 ? 0.3 : 0.22,
        onSpot: s => { found++; g.score(TUNE.scoreSecret, 'memory'); g.stats.secrets++; g.grade({ desat: 0.5 }, true); g.grade({ desat: 0 }); say(g, i ? L.line : 'drive.2'); if (!i) s.got = s.t; } }));
      neo.show(false);
      await lookAround(g, eye, { yaw: -1.2, yawRange: [-TUNE.driveYawMax - 0.4, 1.2], pitchRange: [-0.4, 0.8], targets, guide: true, botAll: true, fov: 60,
        text: 'Watch the city go by', sub: 'Find the places you remember', hint: 'Look out of the window with {move} and hold on anything familiar', touchHint: 'Drag to look out of the window and hold on anything familiar',
        tick: s => {
          for (const t of targets) { t.pos = landmarkPos(t, road.state); const dz = t.at - road.state; t.live = dz < 45 && dz > -14; }
          const first = targets[0];
          want = first.done ? TUNE.driveSpeedMps : road.state > first.at - 25 ? 3 : TUNE.driveSpeedMps;
          if (!first.done && road.state > first.at + 4) want = 0.01;
          if (first.done) { s.text = ''; s.sub = ''; }
        },
        until: s => targets[0].done && (road.state > LANDMARKS[2].at + 14 || (targets.every(t => t.done) && !g.line)) });
      g.carry.btrMemories = found;
      if (found === 3) award(g, TUNE.scoreClean, 'Every memory');
      neo.show(true); want = TUNE.driveSpeedMps; limit = Infinity; neo.look(T);
      await scene(g, async () => { await talk('drive.3', 'drive.4', 'memory.1', 'memory.2'); }, { keepCamera: true });
      onT();
      const q = await ask(g, ['ask_mean.1', 'ask_oracle.1'], { prompt: 'Trinity is listening', cover });
      await scene(g, async () => { await talk(q.replace('.1', '.2')); }, { keepCamera: true });
      onNeo();
      await ask(g, ['ask_you.1'], { cover });
      await scene(g, async () => { await talk('ask_you.2'); }, { keepCamera: true });
      onT();
      await ask(g, ['ask_what.1'], { cover, limit: TUNE.choiceLimitSec });
      await scene(g, async () => {
        limit = road.state + 40;
        await talk('ask_what.2'); T.look(null);
        await talk('ask_what.3');
        v = Math.min(v, 2); want = 0; g.sfx('skid', { vol: 0.2 });
        await talk('here.1');
      }, { keepCamera: true });
    } },

    { id: 'lobby', title: 'The tenement', film: [4159, 4168], set: 'btr-tenement', async run(g) {
      const neo = hero(g, COAT.neo, 'start', { walkOnly: true });
      const M = npc(g, 'morpheus', COAT.morpheus, 'start2', { team: 'hero' });
      const old = oldMan(g);
      g.music('mystery', { level: 0.25 });
      await scene(g, async () => {
        walk(g, M, 'lobby', { speed: 1.5 }); walk(g, neo, [-6.5, 0, 3.1], { speed: 1.4 });
        await shot(g, [1.6, 1.25, 2.6], [0.2, 1.0, 5.1], { fov: 42, to: { pos: [2.8, 1.45, 1.6], look: [-3, 1.25, 3.9] }, dur: 3.2, aperture: 0.25 });
      });
      walk(g, M, 'lift_out', { speed: 1.5 });
      await explore(g, { at: [0.75, 0, 1.3], label: 'Call the elevator', text: 'Follow Morpheus to the elevator', r: 1.8 },
        { old: { at: 'blind_at', label: 'Greet the old man', r: 1.4, run: async () => { neo.turn(old); await say(g, 'opt_blind.1'); secret(g, 'oldman', 'Expected'); } } });
      neo.anim('press'); g.sfx('click'); await pause(g, 0.6);
      g.sfx('elevator_ding', { at: 'lift0' }); caption(g, '[elevator chime]');
      await g.prop('lift0').to({ state: 1 }, sec(g, 1.2));
    } },

    { id: 'elevator', title: 'Going up', film: [4168, 4222], set: 'btr-tenement', async run(g) {
      const L0 = g.prop('lift0'), L1 = g.prop('lift1'); L0.set({ state: 1 });
      const neo = hero(g, COAT.neo, 'lift_out2', { walkOnly: true, cam: { dist: 1.6, shoulder: 0.3 } });
      const M = npc(g, 'morpheus', COAT.morpheus, 'lift_out', { team: 'hero' });
      oldMan(g);
      g.control('none');
      await scene(g, async () => {
        shot(g, [0, 1.6, -1.7], [0, 1.35, 3], { fov: 52, aperture: 0.2 });
        walk(g, M, [[0, 0, 1.2], 'lift_a']); await pause(g, 0.5); await walk(g, neo, [[0, 0, 1.2], 'lift_b']);
        M.place([-0.45, 0, 0.1, 0]); neo.place([0.45, 0, 0.15, 0]);
        shot(g, [0, 1.6, -1.7], [0, 1.35, 3], { fov: 52, aperture: 0.2 });
        g.sfx('door_close'); await L0.to({ state: 0 }, sec(g, 1.4));
        g.sfx('rumble', { vol: 0.4 }); g.shake(0.12);
        neo.pose('arms_crossed');
      }, { keepCamera: true });
      // Move to the upper car while the doors are shut.
      neo.place('up_a'); M.place('up_b');
      const hum = g.every(() => { L1.data.ride = 1; });
      // Inside the cramped car a narrow screen holds on Morpheus.
      const two = () => drift(g, [0, UP + 1.62, 0.92], [0, UP + 1.55, -0.5], { fov: 40, push: 0.06, tall: { pos: [-0.1, UP + 1.62, 0.9], look: up(M.eye, -0.15), fov: 40 } });
      const cN = () => drift(g, [0.4, UP + 1.68, 0.7], up(neo.eye, -0.08), { fov: 30, push: 0.05 });
      const cM = () => drift(g, [-0.4, UP + 1.7, 0.7], up(M.eye, -0.08), { fov: 30, push: 0.05 });
      const cover = id => (g.lineDef(id).who === 'neo' ? cN() : cM());
      const talk = async (...ids) => { for (const id of ids) { cover(id); await say(g, id, { to: g.lineDef(id).who === 'neo' ? M : neo }); } };
      await scene(g, async () => { if (isTall(g)) cN(); else two(); await say(g, 'lift.1', { to: M }); await talk('lift.2'); }, { keepCamera: true });
      const left = ['q_know', 'q_wrong'];
      for (let n = 0; n < 2 && left.length; n++) {
        two();
        const opts = left.map(k => ({ line: k + '.1', value: k })); if (n) opts.push({ text: 'Ride on in silence', value: 'quiet' });
        const k = await ask(g, opts, { cover, prompt: 'Ask Morpheus' });
        if (k === 'quiet') break;
        left.splice(left.indexOf(k), 1); g.score(TUNE.scoreStep);
        await scene(g, async () => { await talk(k + '.2'); }, { keepCamera: true });
      }
      await scene(g, async () => {
        await talk('q_you.3');
        drift(g, [-0.85, UP + 1.6, 0.2], up(M.eye, -0.08), { fov: 32, to: { pos: [0.1, UP + 1.68, 0.8] }, dur: 5 });
        await say(g, 'q_you.4', { to: neo });
        hum(); L1.data.ride = 0; neo.pose('idle'); neo.look(null); M.look(null);
        g.sfx('elevator_ding');
        neo.place([-0.45, UP, 0.1, 0]); M.place([0.45, UP, 0.15, 0]);
        shot(g, [0, UP + 1.6, -1.7], [0, UP + 1.35, 6], { fov: 52, aperture: 0.2 });
        await L1.to({ state: 1 }, sec(g, 1.3));
        walk(g, M, 'up_out'); await pause(g, 1.2);
      });
    } },

    { id: 'door', title: 'The green door', film: [4222, 4248], set: 'btr-tenement', async run(g) {
      const L1 = g.prop('lift1'), door = g.prop('greendoor'); L1.set({ state: 1 });
      const neo = hero(g, COAT.neo, 'up_out2', { cam: { dist: 2.2, shoulder: 0.3 } });
      const M = npc(g, 'morpheus', COAT.morpheus, 'up_out', { team: 'hero' });
      const P = npc(g, 'priestess', 'priestess', 'inside', { visible: false });
      g.music('oracle', { level: 0.25 });
      await scene(g, async () => {
        walk(g, M, [0.3, UP, 9], { speed: 2.4 }); walk(g, neo, [-0.35, UP, 8], { speed: 2.4 });
        L1.to({ state: 0 }, 1.5); g.sfx('door_close', { vol: 0.5 });
        await shot(g, [0, UP + 1.5, 22], [0, UP + 1.3, 4], { fov: 30, to: { pos: [0, UP + 1.5, 21] }, dur: 2.4, aperture: 0.2 });
      });
      const opt = optional(g, 'tag_at', 'Look at the graffiti', async () => { g.toast('Among the tags, a small white rabbit.', 3.5); secret(g, 'rabbit', 'Follow the white rabbit'); });
      await lead(g, M, ['hall_mid', 'hall_end', 'door_m'], 'Walk with Morpheus', { speed: 2.8, gap: 8 });
      opt();
      await scene(g, async () => {
        await walk(g, neo, 'door_n'); face(neo, M); await pause(g, 0.4);
        await talk(g, ['door.1'], { kinds: ['ots'] });
      }, { keepCamera: true });
      g.control('none');
      const c = await ask(g, [{ line: 'door_doubt.1', value: 'doubt' }, { text: 'Reach for the door', value: 'go' }], { cover: () => frame(g, neo, 'close', { from: M }) });
      if (c === 'doubt') await scene(g, async () => { await talk(g, ['door_doubt.2'], { kinds: ['close'] }); }, { keepCamera: true });
      neo.turn('door_at'); neo.look(null); M.look(null);
      aim(g, [1.2, UP + 1.75, 27.6], [-0.5, UP + 1.3, 29.8], { fov: 45, skip: [neo] });
      await g.interact(null, 'Reach for the knob');
      await scene(g, async () => {
        neo.place('door_at'); neo.anim('reach');
        const k = g.prop('knob').pos;
        await shot(g, [k[0] + 0.12, k[1] + 0.06, k[2] - 0.4], k, { fov: 30, to: { pos: [k[0] + 0.06, k[1] + 0.03, k[2] - 0.25] }, dur: 1.0, aperture: 0.8 });
        P.show(true); g.sfx('door_open', { pos: k });
        // Between their shoulders, so the priestess is seen in the doorway.
        neo.stopAnim(); neo.place([-0.95, UP, 29.0, 0.4]); M.place([0.15, UP, 28.6, -0.4]); neo.look(P); M.look(P);
        drift(g, [-0.45, UP + 1.65, 26.8], [-0.5, UP + 1.45, 30.8], { fov: 36, push: 0.08 });
        await door.to({ state: 1 }, sec(g, 1.1));
        await say(g, 'door.2', { to: neo });
        await g.fadeOut(sec(g, 0.6));
      }, { keepCamera: true });
    } },
  ],
});
