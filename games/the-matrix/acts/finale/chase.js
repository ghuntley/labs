import lines from './lines/chase.js';
import * as S from './lib/stage.js';
import { pursuer, run, walkers, scatter } from './lib/chase.js';
import { seek, struggle } from './lib/play.js';
import { show, alert, code, scope } from './lib/screens.js';
const { begin, hold, q, hero, runner, npc, seat, stand, face, arm, go, shot, on, scene, talk, chatter, aside, duel, blow, hurl, qte, reply, fire, volley, morph, deck, deckShot, deckCover, shipSet, sfx, add, dist2, follow, anc, carry, use } = S;

const PI = Math.PI, Y = 0.12;
const phone = a => { a.hold('cellphone', 'handL'); return a; };

export default S.chapter({
  id: 'chase', lines, sets: ['neb-core', 'neb-cockpit', 'fin-street'], cast: ['neo:black', 'smith', 'brown', 'jones', 'civilian:suit', 'civilian:casual', 'civilianf:casual', 'civilianf:vendor', 'morpheus:ship', 'trinity:ship', 'tank', 'neo:ship'],
  clips: ['climb', 'kick_door', 'phone_talk'], fx: ['agent_morph', 'muzzle', 'splinters'],
  beats: [
    { id: 'alarm', title: 'Proximity', film: [7128, 7144], set: 'neb-core', async run(g) {
      begin(g); g.music('tension', { level: 0.5 });
      const C = deck(g, { trinity: 'watch', morpheus: false });
      const mo = hero(g, 'morpheus:ship', [-1.3, 0, -4.7, 2.3], { kit: [], speed: 1.4, cam: { dist: 2.8 } });
      await scene(g, async () => {
        show(g, code, { text: 'SIGNAL LOST', color: '#ff5a48', blink: true }); g.sfx('glitch'); await hold(g, 1.4); g.screen(null);
        await talk(g, ['lost.1', 'lost.2', 'lost.3'], deckCover(g), { pair: [C.trinity, mo] });
        g.ambience('ship_alarm'); S.alertDeck(g, 0.3); g.sfx('alarm');
        show(g, alert, { text: 'PROXIMITY ALERT' }); g.music('dread', { level: 0.8 });
        deckShot.wide(g, 4); await hold(g, 1.4); g.screen(null);
        await talk(g, ['alarm.1', 'alarm.2'], deckCover(g), { pair: [C.trinity, mo] });
      });
      const lad = anc(g, 'ladder_up', [6.2, 0, 6.2, 0.78]);
      C.trinity.walk(add(lad, [lad[0] < 0 ? 1.2 : -1.2, 0, 0.6]), { speed: 4 });
      g.bg(async () => { while (true) { await g.wait(2.5); g.sfx('alarm', { vol: 0.5 }); } });
      await use(g, lad, 'Climb to the cockpit', { text: 'Get to the cockpit ladder', r: 2.2 });
      await scene(g, async () => {
        mo.place(lad); mo.place(mo.at(0, 0, 0.5)); mo.mode = 'fixed'; mo.pose('climb');
        shot(g, mo.at(1.6, 1.0, -2.2), mo.at(0, 2.2, 0), { fov: 55, track: mo });
        await g.leap(mo, add(mo.pos, [0, 2.6, 0]), 1.6, { stay: true, face: false });
        await g.fadeOut(q(g, 0.3));
      }, { keep: true });
    } },

    { id: 'scope', title: 'Five minutes', film: [7144, 7164], set: 'neb-cockpit', stage: { variant: 'alarm' }, async run(g) {
      begin(g); g.music('dread', { level: 0.6 }); shipSet(g, { contact: 0.3 });
      const mo = hero(g, 'morpheus:ship', 'hatch', { kit: [], control: 'none' }), tr = npc(g, 'trinity', 'trinity:ship', [-0.6, 0, -2.1, 0]);
      await scene(g, async () => {
        shot(g, [0, 1.75, 1.75], [0, 1.35, -1.5], { fov: 60 });
        tr.walk([-0.6, 0, -0.8], { direct: true, speed: 2.5 }); await go(g, mo, [0.7, 0, 0.2], { direct: true, speed: 2.5 });
        seat(mo, 'pilot', 'sit'); seat(tr, 'copilot', 'sit');
        shot(g, [0.1, 2.05, -2.3], [0, 1.3, 2], { fov: 62, dur: 3, to: { pos: [0.1, 1.9, -1.6] }, keep: [mo, tr], fixed: true, margin: 0.3 }); await hold(g, 1.2);
      }, { keep: true });
      seat(mo, 'pilot', 'sit'); seat(tr, 'copilot', 'sit');
      shot(g, [0, 1.6, 0.4], [0, 1.2, 1.5], { fov: 50 });
      await seek(g, { text: 'Identify the contacts on the scope', btn: 'Scan', sub: 'Move the cursor onto each cluster', paint: scope, color: '#ff6050', all: true, r: 0.2,
        targets: [{ x: -0.45, y: 0.5 }, { x: 0.5, y: 0.35 }, { x: 0.1, y: 0.8 }], found: i => { shipSet(g, { contact: 0.5 + i * 0.25 }); g.sfx('sentinel', { vol: 0.4 }); } });
      const cov = { morpheus: (a, d) => shot(g, [1.25, 1.35, 1.5], a.eye, { fov: 38, dur: d, push: 0.08 }), trinity: (a, d) => shot(g, [-1.25, 1.35, 1.5], a.eye, { fov: 38, dur: d, push: 0.08 }), tank: (a, d) => shot(g, [0, 1.95, 1.9], [0, 1.15, 0.5], { fov: 62, dur: d, tall: { pos: [1.3, 1.75, -0.9], look: [-0.4, 1.15, 0.9], fov: 60 } }) };
      await scene(g, async () => { await talk(g, ['scope.1', 'scope.2', 'scope.3', 'scope.4', 'scope.5'], cov); shipSet(g, { emp: 0.5 }); g.sfx('lever'); await talk(g, ['scope.6'], cov, { pair: [mo, tr] }); }, { keep: true });
      cov.morpheus(mo, 5);
      const c = await reply(g, ['trust.1', 'trust.2'], { prompt: 'Answer Trinity' }); carry(g).faith = c;
      await scene(g, async () => { cov.trinity(tr, 2); tr.anim('nod'); await hold(g, 1.2); await g.fadeOut(q(g, 0.4)); }, { keep: true });
    } },

    { id: 'snatch', title: 'Borrowing a phone', film: [7164, 7181], set: 'fin-street', async run(g) {
      const F = begin(g); g.music('chase', { level: 0.6 });
      const neo = runner(g, [-58, Y, 8.6, PI / 2]); neo.effect('blood', 0.3);
      const suit = npc(g, 'suit', 'civilian:suit', 'suit', { base: 'phone_talk', held: { handR: 'cellphone' }, seed: 12, name: 'Businessman' });
      const kinds = ['civilian:suit', 'civilianf:suit', 'civilian:casual', 'civilianf:casual'];
      const peds = [...walkers(g, 3, [-20, -11, 6, -8.5, Y], { kinds }), ...walkers(g, 4, [-32, 8.4, -14, 11, Y], { kinds, id: 'ps', seed: 20 })];
      await scene(g, async () => {
        neo.run([-48, Y, 8.6], { direct: true, speed: 6 });
        shot(g, [-46.3, 1.7, 8.6], suit.eye, { fov: 36, dur: 3, push: 0.1 }); await g.say('snatch.1');
      });
      neo.stop();
      await use(g, suit, 'Grab the phone', { text: 'Take a phone from the man on the corner', r: 2.6, sfx: 'whoosh' });
      g.control('none');
      let sm;
      await scene(g, async () => {
        F.clear = [-43.2, 9, 3];
        neo.place([-44.8, Y, 10.1]); face(neo, suit); neo.anim('take'); await hold(g, 0.3);
        suit.hold(null); suit.pose(null); phone(neo); suit.anim('recoil');
        // Neo makes off along the wall, behind the man and well clear of the camera by the kerb.
        suit.turn([-36, Y, 10.2], true); shot(g, [-41.9, 1.65, 8.4], suit.eye, { fov: 38 });
        neo.stopAnim(); neo.turn([-44.3, Y, 11], true); neo.run([[-44.3, Y, 11], [-36, Y, 11]], { direct: true, speed: 5 });
        await g.say('snatch.2');
        F.clear = null;
        // the man at the corner turns
        const by = npc(g, 'by', 'civilian:suit', [-62, Y, 8.8, PI / 2], { seed: 5 });
        shot(g, [-59.8, 1.7, 8.3], by.eye, { fov: 36, dur: 2, push: 0.15 });
        chatter(g, 'snatch.3');
        sm = arm(await morph(g, by, 'smith'), 'deagle'); await hold(g, 0.5);
      });
      neo.place([-36, Y, 9.3, PI / 2]); follow(g, { yaw: PI / 2, snap: true });
      g.sfx('dial'); g.intensity(0.9);
      const ch = pursuer(g, sm, { via: [[-56, Y, 8.6], [-44, Y, 9.4]], grace: 4 });
            await run(g, [[-36, Y, 9.3], ...g.setDef.route.street.slice(1, 3)], { text: 'Get away down the street', chasers: [ch], r: 3 });
      g.control('none'); neo.turn(PI / 2, true); on(g, neo, [0.5, 0, 1.4], { fov: 38 }); neo.pose('phone_talk');
      await reply(g, ['call.1', 'call.2'], { limit: 5 }); neo.pose(null);
      chatter(g, 'found.1', 'found.2');
      await run(g, [[...neo.pos], ...g.setDef.route.street.slice(3, 5), [0, Y, -9.5]], { text: 'Cross to the market entrance', chasers: [ch], r: 3, events: { 1: () => { scatter(g, peds, neo.pos); g.sfx('skid'); } } });
      // another Agent steps out of the passage: shake him off in traffic
      g.control('none'); let jo;
      await scene(g, async () => {
        const by = npc(g, 'by2', 'civilianf:suit', [10, Y, -13, 0], { seed: 44 });
        shot(g, [7.5, 1.6, -8.5], by.eye, { fov: 38 });
        jo = arm(await morph(g, by, 'jones', 'jones', { dur: 1.0 }), 'deagle'); jo.turn(neo, true); jo.pose('pistol_aim');
        neo.turn(jo, true); on(g, neo, [-0.5, 0, 1.5], { fov: 38 }); neo.anim('stop'); await hold(g, 0.7);
      });
      const ch2 = pursuer(g, jo, { grace: 2.5, mul: 0.95, shoot: false }); jo.pose(null);
      ch.hold = 1.5; if (dist2(sm.pos, neo.pos) < 10) { sm.place([-22, Y, -9.5]); ch.trail = [[-10, Y, -9.5], [...neo.pos]]; }
      follow(g, { yaw: 0.6 });
      chatter(g, 'found.4', 'found.5');
      await run(g, [[...neo.pos], ...g.setDef.route.detour], { text: 'Lose them in the traffic', chasers: [ch, ch2], r: 3.5, events: { 2: () => g.sfx('car_pass'), 4: () => g.sfx('skid') } });
      chatter(g, 'found.3');
      await run(g, [[...neo.pos], ...g.setDef.route.back], { text: 'Double back into the market', chasers: [ch, ch2] });
      ch2.end();
      ch.end();
    } },

    { id: 'market', title: 'Through the market', film: [7181, 7201], set: 'fin-street', stage: { ambience: 'market' }, async run(g) {
      const F = begin(g); g.music('chase', { level: 0.9 });
      const neo = phone(runner(g, [10, Y, -22, PI])); neo.effect('blood', 0.3);
      const L = walkers(g, 3, [6.2, -54, 7.4, -34, Y], { id: 'pl' }), R = walkers(g, 3, [12.6, -74, 13.8, -56, Y], { id: 'pr', seed: 50 });
      const V = walkers(g, 2, [8, -90, 12, -78, Y], { id: 'pv', seed: 90, kinds: ['civilian:vendor', 'civilianf:vendor', 'civilian:old', 'civilianf:suit'] });
      const chasers = [];
      const turn = async (at, id, cast, o = {}) => {
        const by = npc(g, 'by_' + id, 'civilian:casual', at, { seed: id.length * 13 + at[2], solid: false });
        const a = arm(await morph(g, by, id, cast, { dur: 0.9 }), 'deagle'); a.turn(neo, true);
        if (o.shoot) { a.pose('pistol_aim'); volley(g, a, neo, 3, 0.25, { spread: 1.2, hit: true }); await g.wait(0.9); a.pose(null); }
        const c = pursuer(g, a, { grace: o.grace ?? 1.5, mul: 0.95, shoot: chasers.length < 2 }); if (o.hold) c.hold = o.hold; chasers.push(c); return a;
      };
      await scene(g, async () => {
        shot(g, [12.5, 4.6, -28], [8.5, 0.8, -44], { fov: 60, dur: 3, to: { pos: [12, 4.4, -30] } });
        neo.run([10, Y, -31], { direct: true, speed: 6 }); await hold(g, 1.6);
        neo.place([10, Y, -31, PI]);
        const by = npc(g, 'by0', 'civilianf:suit', [13, Y, -41, 0.3], { seed: 31 });
        shot(g, [11.8, 1.7, -37.5], by.eye, { fov: 34 });
        const br = arm(await morph(g, by, 'brown', 'brown'), 'deagle'); br.turn(neo, true); br.pose('pistol_aim');
        neo.turn(br, true); on(g, neo, [0.6, 0, 1.6], { fov: 38, yaw: 2.2 }); neo.anim('stop'); await g.say('market.1');
        br.pose(null); chasers.push(pursuer(g, br, { grace: 3, mul: 0.9 }));
      });
      neo.place([10, Y, -31, PI + 0.5]); follow(g, { yaw: PI + 0.5, snap: true });
      chatter(g, 'market.2');
      g.hint('Weave between the stalls. {jump} vaults low crates.', 5);
      const smash = i => { const p = g.prop('fruit' + i); if (p.broken) return; p.destroy({ dir: [0, 0.5, -1], force: 7 }); g.fx('splinters', { pos: add(p.pos, [0, 0.5, 0]) }); g.fx('debris', { pos: add(p.pos, [0, 0.7, 0]), color: i % 2 ? '#d07a18' : '#3a7a2a', count: 16 }); sfx(g, 'wood_break', { pos: p.pos }); };
      let bumped = 0;
      const off = g.every(() => {
        for (const a of [...L, ...R]) if (!a.removed && a.data.ped && dist2(a.pos, neo.pos) < 0.8) { a.anim('stumble'); if (!bumped && aside(g, 'market.3', F.room?.() ?? 0)) bumped++; scatter(g, [a], neo.pos); }
        for (let i = 0; i < 4; i++) { const p = g.prop('fruit' + i); if (!p.broken && dist2(p.pos, neo.pos) < 1.3) { smash(i); g.score(25); } }
      });
      await run(g, [[10, Y, -31], [7, Y, -38], [7, Y, -52]], { text: 'Weave through the market', chasers, r: 3.5, events: { 1: () => { F.panic = 0.4; } } });
      // cut off at the crossing
      F.clear = [9, -54.6, 4.5]; scatter(g, [...L, ...R].filter(a => dist2(a.pos, [9, Y, -54.6]) < 9), [9, Y, -54.6]);
      const jo = await turn([8, Y, -56, 0], 'jones', 'jones', { grace: 5 }); const jc = chasers.pop(); jc.end(); stand(jo); jo.solid = true;
      for (const c of chasers) c.hold = 99;
      smash(1); aside(g, 'market.4', 5); if (!bumped && aside(g, 'market.3', 5)) bumped++;
      // Smith closes in behind the fight
      const sm = turn([13.4, Y, -46, PI], 'smith', 'smith', { grace: 1, hold: 99 }).then(a => { chatter(g, 'market.7'); return a; });
      await duel(g, jo, { text: 'Fight past the Agent', type: 'agent', name: 'Agent Jones', sec: 10, max: 18, floor: 0.4, taken: 0.6, meter: 'Opening', bounds: [5.9, -58, 14.1, -51.5], linger: () => S.chatting(g) });
      await sm;
      g.control('none');
      // Pursuers wait strung out along the aisle, each in a place of their own.
      const lane = i => [i % 2 ? 7.2 : 6.5, i * 2.2];
      chasers.forEach((c, i) => { const [x, dz] = lane(i); c.a.place([x, Y, -42 + dz, PI]); });
      for (const a of [...L, ...R]) if (!a.removed && dist2(a.pos, [9, Y, -54.6]) < 6) a.remove();
      stand(neo, [7.2, Y, -54.6, PI / 2]); stand(jo, [8.3, Y, -54.6, -PI / 2]); neo.pose('fight_idle'); jo.pose('fight_idle_agent');
      shot(g, [8.6, 1.7, -57.8], [8.6, 1.0, -54.6], { fov: 62, keep: [neo, jo, [9.6, 1.0, -54.6]], margin: 0.3, lift: 0.3 });
      chatter(g, 'market.5');
      await qte(g, { action: 'heavy', label: 'Throw him into the stall', slow: 0.3 });
      await scene(g, async () => {
        await blow(g, neo, jo, 'kick_front', 'hit_heavy', { k: 0.5, wait: false });
        jo.pose(null); neo.pose(null); await hurl(g, jo, [10, Y, -54.6], { dur: 0.3, arc: 0.3 }); smash(0); jo.stopAnim(); jo.pose('down'); jo.solid = false; await hold(g, 0.5);
      });
      F.clear = null; g.abilities(['vault', 'slide'], { speed: S.T.marketSpeedMul }); phone(neo); follow(g, { yaw: 2.2 });
      chasers.forEach((c, i) => { const [x, dz] = lane(i); c.hold = 1.5; c.a.place([x, Y, -40 + dz, PI]); c.trail = [[x, Y, -52], [...neo.pos]]; });
      g.bg(async () => { await g.wait(3); stand(jo); chasers.push(pursuer(g, jo, { grace: 1, mul: 0.9, shoot: false })); });
      chatter(g, 'market.6');
      await run(g, [[...neo.pos], [10, Y, -56], [13.2, Y, -57.5], [13.2, Y, -66], [13.2, Y, -74], [11.5, Y, -80], [15.8, Y, -84], [23.5, Y, -84]], { text: 'Take the right-hand aisle', chasers, r: 3, events: {
        
        4: () => { F.panic = 1; scatter(g, V, [10, Y, -92]); smash(2); g.bg(() => turn([8, Y, -91, 0], 'agent4', 'brown', { shoot: true, grace: 2.5 })); },
      } });
      off(); chasers.forEach(c => c.end());
    } },

    { id: 'deadend', title: 'Dead end', film: [7201, 7216], set: 'fin-street', stage: { ambience: 'city_day' }, async run(g) {
      begin(g, { noCrowd: 1 }); g.music('chase', { level: 0.8 });
      const neo = phone(runner(g, [22, Y, -84, PI / 2])); neo.effect('blood', 0.3); const door = g.prop('door');
      await scene(g, async () => {
        shot(g, [30.5, 1.6, -90], [26, 1.4, -84], { fov: 50, track: neo });
        await go(g, neo, 'yard', { run: true, direct: true });
        neo.turn(PI, true); neo.anim('look_around'); shot(g, [27.2, 2.6, -81.5], [28.8, 1.3, -90], { fov: 55, dur: 3, to: { pos: [27.5, 2.3, -82.5] }, aperture: 0.2 });
        await g.say('dead.1');
        neo.turn(door, true); shot(g, [26.0, 1.9, -87.5], [31.5, 1.3, -78.5], { fov: 45, dur: 2.5, push: 0.15, tall: { pos: [26.6, 2.2, -89.5], look: [30.6, 1.3, -79] } }); await g.say('dead.2');
      });
      await use(g, 'door', 'Try the door', { text: 'Find a way out of the yard', r: 2.4, sfx: 'lock' });
      g.control('none');
      neo.place('door'); neo.turn(door, true);
      await scene(g, async () => { shot(g, [30.2, 1.7, -76.4], neo.eye, { fov: 40 }); neo.anim('shove'); g.sfx('knock'); await talk(g, ['dead.3', 'dead.4'], {}); }, { keep: true });
      const sm = arm(npc(g, 'smith', 'smith', [24.5, Y, -84, PI / 2], { team: 'foe' }), 'deagle'); sm.turn(neo, true); sm.pose('pistol_aim');
      shot(g, [30.8, 1.5, -75.5], [27, 1.4, -82], { fov: 50, keep: [neo, sm], behind: neo, margin: 0.4 });
      let t = 0.6;
      const off = g.every(dt => { if ((t -= dt) <= 0) { t = 0.7; fire(g, sm, add(door.pos, [0, g.rand.range(1, 2.4), g.rand.range(-1.2, 1.2)]), { hit: true, surface: 'brick' }); } });
      await struggle(g, { text: 'Kick the door in', btn: 'Kick', gain: 0.2, drain: 0.1, sfx: 'door_kick', onTap: () => { neo.anim('kick_door', { speed: 1.6 }); g.shake(0.3); g.fx('splinters', { pos: add(door.pos, [0, 1.2, 0]), dir: [-1, 0, 0] }); } });
      off();
      await scene(g, async () => {
        neo.anim('kick_door'); await hold(g, 0.35); g.sfx('wood_break'); g.shake(0.5); door.destroy({ dir: [1, 0, 0], force: 8 }); g.fx('dust', { pos: add(door.pos, [0, 1, 0]) });
        neo.mode = 'fixed'; neo.walk(add(door.pos, [1.5, 0, 0]), { direct: true, speed: 5 }); await hold(g, 0.25); await g.fadeOut(q(g, 0.3));
      }, { keep: true });
    } },
  ],
});
