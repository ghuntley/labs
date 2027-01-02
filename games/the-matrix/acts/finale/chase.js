import lines from './lines/chase.js';
import * as S from './lib/stage.js';
import { pursuer, run, walkers, scatter } from './lib/chase.js';
import { seek, struggle } from './lib/play.js';
import { show, alert, code, scope } from './lib/screens.js';
const { begin, hold, q, hero, runner, npc, seat, stand, face, arm, go, shot, on, scene, talk, chatter, bark, duel, blow, hurl, qte, reply, fire, volley, morph, deck, deckShot, deckCover, shipSet, sfx, add, dist2, follow, anc, carry, use } = S;

const PI = Math.PI, Y = 0.12;
const phone = a => { a.hold('cellphone', 'handL'); return a; };

export default {
  id: 'chase', lines, sets: ['neb-core', 'neb-cockpit', 'fin-street'], cast: ['neo:black', 'smith', 'brown', 'jones', 'civilian:suit', 'civilian:casual', 'civilianf:casual', 'civilianf:vendor', 'morpheus:ship', 'trinity:ship', 'tank', 'neo:ship'],
  clips: ['climb', 'kick_door', 'phone_talk'], fx: ['agent_morph', 'muzzle', 'splinters'],
  beats: [
    { id: 'alarm', title: 'Proximity', film: [7128, 7144], set: 'neb-core', async run(g) {
      begin(g); g.music('tension', { level: 0.5 });
      const C = deck(g, { trinity: 'watch', morpheus: false });
      const mo = hero(g, 'morpheus:ship', [-1.15, 0, -5.0, 2.7], { kit: [], speed: 1.4, cam: { dist: 2.8 } });
      await scene(g, async () => {
        show(g, code, { text: 'SIGNAL LOST', color: '#ff5a48', blink: true }); g.sfx('glitch'); await hold(g, 1.4); g.screen(null);
        await talk(g, ['lost.1', 'lost.2', 'lost.3'], deckCover(g), { pair: [C.trinity, mo] });
        g.look('alarm', {}, 0.3); g.ambience('ship_alarm'); shipSet(g, { alarm: 1 }); g.sfx('alarm'); g.emit('alarm_light', { pos: [0, 4.5, -4] });
        show(g, alert, { text: 'PROXIMITY ALERT' }); g.music('dread', { level: 0.8 });
        deckShot.wide(g, 4); await hold(g, 0.8);
        await talk(g, ['alarm.1', 'alarm.2'], deckCover(g)); g.screen(null);
      });
      const lad = anc(g, 'ladder_up', [6.2, 0, 6.2, 0.78]);
      C.trinity.walk(add(lad, [lad[0] < 0 ? 1.2 : -1.2, 0, 0.6]), { speed: 4 });
      g.bg(async () => { while (true) { await g.wait(2.5); g.sfx('alarm', { vol: 0.5 }); } });
      await use(g, lad, 'Climb to the cockpit', { text: 'Get to the cockpit ladder', r: 2.2 });
      await scene(g, async () => {
        mo.place(lad); mo.mode = 'fixed'; mo.pose('climb');
        shot(g, mo.at(1.2, 1.2, -2.6), mo.at(0, 2.2, 0), { fov: 50, track: mo });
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
        shot(g, [0.1, 2.05, -2.3], [0, 1.3, 2], { fov: 62, dur: 3, to: { pos: [0.1, 1.9, -1.6] } }); await hold(g, 1.2);
      }, { keep: true });
      seat(mo, 'pilot', 'sit'); seat(tr, 'copilot', 'sit');
      shot(g, [0, 1.6, 0.4], [0, 1.2, 1.5], { fov: 50 });
      await seek(g, { text: 'Identify the contacts on the scope', sub: 'Move the cursor onto each cluster', paint: scope, color: '#ff6050', all: true, r: 0.2,
        targets: [{ x: -0.45, y: 0.5 }, { x: 0.5, y: 0.35 }, { x: 0.1, y: 0.8 }], found: i => { shipSet(g, { contact: 0.5 + i * 0.25 }); g.sfx('sentinel', { vol: 0.4 }); } });
      const cov = { morpheus: (a, d) => shot(g, [-0.15, 1.35, 1.45], a.eye, { fov: 38, dur: d, push: 0.08 }), trinity: (a, d) => shot(g, [0.15, 1.35, 1.45], a.eye, { fov: 38, dur: d, push: 0.08 }), tank: (a, d) => shot(g, [0, 1.75, 1.75], [0, 1.2, 0.4], { fov: 60, dur: d }) };
      await scene(g, async () => { await talk(g, ['scope.1', 'scope.2', 'scope.3', 'scope.4', 'scope.5'], cov); shipSet(g, { emp: 0.5 }); g.sfx('lever'); await talk(g, ['scope.6'], cov, { pair: [mo, tr] }); }, { keep: true });
      cov.morpheus(mo, 5);
      const c = await reply(g, ['trust.1', 'trust.2'], { prompt: 'Answer Trinity' }); carry(g).faith = c;
      await scene(g, async () => { cov.trinity(tr, 2); tr.anim('nod'); await hold(g, 1.2); await g.fadeOut(q(g, 0.4)); }, { keep: true });
    } },

    { id: 'snatch', title: 'Borrowing a phone', film: [7164, 7181], set: 'fin-street', async run(g) {
      begin(g); g.music('chase', { level: 0.6 });
      const neo = runner(g, [-58, Y, 8.6, PI / 2]); neo.effect('blood', 0.3);
      const suit = npc(g, 'suit', 'civilian:suit', 'suit', { base: 'phone_talk', held: { handR: 'cellphone' }, seed: 12, name: 'Businessman' });
      const peds = walkers(g, 6, [-60, -11, 20, -8.5, Y], { kinds: ['civilian:suit', 'civilianf:suit', 'civilian:casual'] });
      await scene(g, async () => {
        neo.run([-50, Y, 8.6], { direct: true, speed: 6 });
        shot(g, [-41.5, 1.7, 8.2], suit.eye, { fov: 38, dur: 3, push: 0.1 }); await g.say('snatch.1');
      });
      neo.stop();
      await use(g, suit, 'Grab the phone', { text: 'Take a phone from the man on the corner', r: 2.6, sfx: 'whoosh' });
      g.control('none');
      let sm;
      await scene(g, async () => {
        neo.place([-44.9, Y, 9.4]); face(neo, suit); neo.anim('take'); await hold(g, 0.3);
        suit.hold(null); suit.pose(null); phone(neo); suit.anim('recoil');
        shot(g, [-47, 1.6, 7.6], suit.eye, { fov: 40 }); neo.run([-36, Y, 9.3], { direct: true, speed: 5 });
        await g.say('snatch.2');
        // the man at the corner turns
        const by = npc(g, 'by', 'civilian:suit', [-62, Y, 8.8, PI / 2], { seed: 5 });
        shot(g, [-58.5, 1.7, 8.2], by.eye, { fov: 36 });
        sm = arm(await morph(g, by, 'smith'), 'deagle'); await hold(g, 0.5);
      });
      neo.place([-36, Y, 9.3, PI / 2]); follow(g, { yaw: PI / 2, snap: true });
      g.sfx('dial'); g.intensity(0.9);
      const ch = pursuer(g, sm, { via: [[-56, Y, 8.6], [-44, Y, 9.4]], grace: 4 });
      chatter(g, 'snatch.3', 'found.1');
      await run(g, [[-36, Y, 9.3], ...g.setDef.route.street.slice(1, 3)], { text: 'Get away down the street', chasers: [ch], r: 3 });
      g.control('none'); g.endLine(); on(g, neo, [0.5, 0, 1.4], { fov: 38 }); neo.pose('phone_talk');
      await reply(g, ['call.1', 'call.2'], { limit: 5 }); neo.pose(null);
      bark(g, 'found.2', 'found.4', 'found.5');
      await run(g, [[...neo.pos], ...g.setDef.route.street.slice(3)], { text: 'Cross to the market entrance', chasers: [ch], events: {
        1: () => { scatter(g, peds, neo.pos); g.sfx('skid'); },
        3: () => bark(g, 'found.3'),
      } });
      ch.end();
    } },

    { id: 'market', title: 'Through the market', film: [7181, 7201], set: 'fin-street', stage: { ambience: 'market' }, async run(g) {
      const F = begin(g); g.music('chase', { level: 0.9 });
      const neo = phone(runner(g, [10, Y, -22, PI])); neo.effect('blood', 0.3);
      const L = walkers(g, 7, [6.3, -74, 7.7, -36, Y], { id: 'pl' }), R = walkers(g, 7, [12.3, -74, 13.7, -36, Y], { id: 'pr', seed: 50 });
      const V = walkers(g, 4, [8, -92, 12, -78, Y], { id: 'pv', seed: 90, kinds: ['civilian:vendor', 'civilianf:vendor', 'civilian:old', 'civilianf:suit'] });
      const chasers = [];
      const turn = async (at, id, cast, o = {}) => {
        const by = npc(g, 'by_' + id, 'civilian:casual', at, { seed: id.length * 13 + at[2], solid: false });
        const a = arm(await morph(g, by, id, cast, { dur: 0.9 }), 'deagle'); a.turn(neo, true);
        if (o.shoot) { a.pose('pistol_aim'); volley(g, a, neo, 3, 0.25, { spread: 1.2, hit: true }); await g.wait(0.9); a.pose(null); }
        const c = pursuer(g, a, { grace: o.grace ?? 1.5, mul: 0.95, shoot: chasers.length < 2 }); chasers.push(c); return a;
      };
      await scene(g, async () => {
        shot(g, [15.5, 8.5, -30], [9, 0.5, -48], { fov: 55, dur: 3, to: { pos: [14.5, 7.5, -33] } });
        neo.run([10, Y, -31], { direct: true, speed: 6 }); await hold(g, 1.6);
        neo.place([10, Y, -31, PI]);
        const by = npc(g, 'by0', 'civilianf:suit', [13, Y, -41, 0.3], { seed: 31 });
        shot(g, [11.5, 1.7, -36.5], by.eye, { fov: 30 });
        const br = arm(await morph(g, by, 'brown', 'brown'), 'deagle'); br.turn(neo, true); br.pose('pistol_aim');
        on(g, neo, [0.3, 0, 1.2], { fov: 34 }); neo.anim('stop'); await g.say('market.1');
        br.pose(null); chasers.push(pursuer(g, br, { grace: 3, mul: 0.9 }));
      });
      neo.place([10, Y, -31, PI + 0.5]); follow(g, { yaw: PI + 0.5, snap: true });
      chatter(g, 'market.2');
      g.hint('Weave between the stalls. {jump} vaults low crates.', 5);
      const smash = (i, line) => { const p = g.prop('fruit' + i); if (p.broken) return; p.destroy({ dir: [0, 0.5, -1], force: 7 }); g.fx('splinters', { pos: add(p.pos, [0, 0.5, 0]) }); g.fx('debris', { pos: add(p.pos, [0, 0.7, 0]), color: i % 2 ? '#d07a18' : '#3a7a2a', count: 16 }); sfx(g, 'wood_break', { pos: p.pos }); if (line) bark(g, line); };
      let bumped = 0;
      const off = g.every(() => {
        for (const a of [...L, ...R]) if (!a.removed && a.data.ped && dist2(a.pos, neo.pos) < 0.8) { a.anim('stumble'); if (!bumped++) bark(g, 'market.3'); scatter(g, [a], neo.pos); }
        for (let i = 0; i < 4; i++) { const p = g.prop('fruit' + i); if (!p.broken && dist2(p.pos, neo.pos) < 1.3) { smash(i, i === 1 ? 'market.4' : null); g.score(25); } }
      });
      await run(g, [[10, Y, -31], [7, Y, -38], [7, Y, -50]], { text: 'Weave through the market', chasers, r: 3.5, events: { 1: () => { F.panic = 0.4; g.after(1.5, () => smash(1, 'market.4')); } } });
      // cut off at the crossing
      const jo = await turn([7, Y, -58, 0], 'jones', 'jones', { grace: 5 }); const jc = chasers.pop(); jc.end(); stand(jo); jo.solid = true;
      for (const c of chasers) c.hold = 99;
      bark(g, 'market.5');
      await duel(g, jo, { text: 'Fight past the Agent', type: 'agent', name: 'Agent Jones', sec: 10, max: 18, floor: 0.4, taken: 0.6, meter: 'Opening', bounds: [5.8, -60, 14.2, -40] });
      g.control('none');
      await qte(g, { action: 'heavy', label: 'Throw him into the stall', slow: 0.3 });
      await scene(g, async () => {
        neo.place([8, Y, -54.6, PI / 2]); jo.place([9, Y, -54.6, -PI / 2]);
        shot(g, [6.5, 2.2, -50.5], [10, 1, -54.6], { fov: 50 });
        await blow(g, neo, jo, 'kick_front', 'hit_heavy', { k: 0.5, wait: false });
        await hurl(g, jo, [10, Y, -54.6], { dur: 0.3, arc: 0.3 }); smash(0); jo.stopAnim(); jo.pose('down'); jo.solid = false; await hold(g, 0.5);
      });
      g.abilities(['vault', 'slide'], { speed: S.T.chaseSpeedMul }); phone(neo); follow(g, { yaw: PI / 2 + 0.6 });
      for (const c of chasers) { c.hold = 1.5; c.a.place([7, Y, -40]); c.trail = [[7, Y, -52], [...neo.pos]]; }
      g.bg(async () => { await g.wait(3); stand(jo); chasers.push(pursuer(g, jo, { grace: 1, mul: 0.9, shoot: false })); });
      await run(g, [[...neo.pos], [13, Y, -57], [13, Y, -66], [13, Y, -74], [11, Y, -80], [15.8, Y, -84], [23.5, Y, -84]], { text: 'Take the right-hand aisle', chasers, r: 3, events: {
        1: () => { g.bg(() => turn([13.4, Y, -46, PI], 'smith', 'smith', { grace: 1 })); bark(g, 'market.7'); },
        3: () => { F.panic = 1; scatter(g, V, [10, Y, -92]); smash(2); bark(g, 'market.6'); g.bg(() => turn([8, Y, -91, 0], 'agent4', 'brown', { shoot: true, grace: 2.5 })); },
      } });
      off(); chasers.forEach(c => c.end());
    } },

    { id: 'deadend', title: 'Dead end', film: [7201, 7216], set: 'fin-street', stage: { ambience: 'city_day' }, async run(g) {
      begin(g, { noCrowd: 1 }); g.music('chase', { level: 0.8 });
      const neo = phone(runner(g, [22, Y, -84, PI / 2])); neo.effect('blood', 0.3);
      await scene(g, async () => {
        shot(g, [30.5, 1.6, -90], [26, 1.4, -84], { fov: 50, track: neo });
        await go(g, neo, 'yard', { run: true, direct: true });
        neo.anim('look_around'); shot(g, [28.5, 16, -85], [28.5, 0, -85.5], { fov: 60, dur: 3, to: { pos: [28.5, 13, -85] } });
        await g.say('dead.1');
      });
      chatter(g, 1.5, 'dead.2');
      const door = g.prop('door');
      await use(g, 'door', 'Try the door', { text: 'Find a way out of the yard', r: 2.4, sfx: 'lock' });
      g.control('none'); g.endLine();
      neo.place('door'); neo.turn(door, true);
      await scene(g, async () => { shot(g, [28.5, 1.7, -80.5], neo.eye, { fov: 40 }); neo.anim('shove'); g.sfx('knock'); await talk(g, ['dead.3', 'dead.4'], {}); }, { keep: true });
      const sm = arm(npc(g, 'smith', 'smith', [24.5, Y, -84, PI / 2], { team: 'foe' }), 'deagle'); sm.turn(neo, true); sm.pose('pistol_aim');
      shot(g, [30.8, 1.5, -75.5], [27, 1.4, -82], { fov: 50 });
      let t = 0.6;
      const off = g.every(dt => { if ((t -= dt) <= 0) { t = 0.7; fire(g, sm, add(door.pos, [0, g.rand.range(1, 2.4), g.rand.range(-1.2, 1.2)]), { hit: true, surface: 'brick' }); } });
      await struggle(g, { text: 'Kick the door in', gain: 0.2, drain: 0.1, sfx: 'door_kick', onTap: () => { neo.anim('kick_door', { speed: 1.6 }); g.shake(0.3); g.fx('splinters', { pos: add(door.pos, [0, 1.2, 0]), dir: [-1, 0, 0] }); } });
      off();
      await scene(g, async () => {
        neo.anim('kick_door'); await hold(g, 0.35); g.sfx('wood_break'); g.shake(0.5); door.destroy({ dir: [1, 0, 0], force: 8 }); g.fx('dust', { pos: add(door.pos, [0, 1, 0]) });
        neo.mode = 'fixed'; neo.walk(add(door.pos, [1.5, 0, 0]), { direct: true, speed: 5 }); await hold(g, 0.25); await g.fadeOut(q(g, 0.3));
      }, { keep: true });
    } },
  ],
};
