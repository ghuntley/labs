// Chapter 20: Unplugged (5108–5488 s).
import lines from './lines/unplugged.js';
import { TUNE, SHED, SHIP, castOf, chapter, hero, npc, crew, seat, stand, walk, run, face, up, sec, pause, scene, shot, drift, frame, around, ask, say, call, radio, cut, sfx, impact, slow, caption, award, secret, ring, collapse, explore, optional, deck, chair, chairOf, beside, head, deckAt, inChair, headSide, tankShot, bodyShot, leanShot, kit, ease, CAM_IN } from './lib.js';
import { scan, arcRifle, haul, holdGaze } from './play.js';
import { D } from './draw.js';

const FOUR = ['trinity', 'neo', 'apoc', 'switch'];
const INSIDE = ['neo', 'morpheus', 'trinity', 'apoc', 'switch', 'mouse'];
const TANK_DOWN = [0.9, 0, -4.9, 2.6];

/** The deck after the ambush. o: {dead, cy, tank} */
function lair(g, o = {}) {
  const A = deck(g, { in: o.in || INSIDE, dead: ['mouse', ...(o.dead || [])], tank: false });
  A.dozer = seat(npc(g, 'dozer', SHIP.dozer, deckAt(g, 'body'), { fx: { blood: 0.7 } }), deckAt(g, 'body'), 'dead_back');
  A.tank = seat(npc(g, 'tank', 'tank:burned', TANK_DOWN, { fx: { blood: 0.4 }, team: 'hero' }), TANK_DOWN, 'dead_front');
  kit(g, 'btr_rifle', 'arcrifle', [1.9, 0, -4.3, 0.8], { size: [0.15, 0.2, 1.0], visible: o.rifle !== false });
  if (o.cy !== false) {
    A.cypher = o.play ? hero(g, SHIP.cypher, o.cy || 'e') : npc(g, 'cypher', SHIP.cypher, o.cy || 'e');
    A.cypher.data.wear = 'btr-headset';
  }
  return A;
}
/** The four in the shop. Trinity holds the phone. */
function shop(g, o = {}) {
  const at = { trinity: 't_call', neo: 'n2', apoc: 'ap2', switch: 'sw3', ...(o.at || {}) };
  const A = crew(g, SHED, at);
  for (const id of o.dead || []) { seat(A[id], o.deadAt?.[id] || at[id], 'dead_back'); A[id].data.jacked = true; }
  if (o.play) hero(g, SHED[o.play], null, { cam: CAM_IN, ...(o.hero || {}) });
  if (o.phone !== false) { A.trinity.hold('cellphone'); A.trinity.pose('phone_talk'); }
  return A;
}
/** Coverage that frames whoever is present and otherwise holds on a listener. */
const coverFor = (g, listener, kinds = ['close', 'medium', 'close', 'ots']) => { let n = 0; return (id, a) => { const s = a || listener; const other = [...g.actors.values()].find(x => x !== s && x.visible && x.mode !== 'fixed' && !x.data.jacked && x.distTo(s) < 4); frame(g, s, kinds[n++ % kinds.length], { from: other, side: 1 }); if (other) { s.look(other); other.look(s); } }; };
async function zap(g, from, to, o = {}) {
  const m = from.at(0.15, 1.35, 0.8);
  from.anim('rifle_fire', { upper: true });
  g.fx('electric', { pos: m, to: to.chest, kind: 'rifle', dur: o.dur || 1.1 }); g.fx('electric', { actor: to, kind: 'body', dur: o.dur || 1.2 }); g.fx('sparks', { pos: to.chest, scale: 1.5 });
  g.sfx('zap'); g.sfx('thunder', { vol: 0.6 }); g.flash(o.flash ?? 0.7); impact(g, true);
  to.effect('glow', 1); to.anim('electrocute'); const arc = g.emit('electric_arc', { pos: m, to: to.chest });
  await pause(g, o.dur || 1.1); arc.stop(); to.effect('glow', 0);
}
/** Over-the-shoulder framing for the rifle. */
function aimCam(g, a, t) { a.turn(t, true); const c = t.chest; shot(g, a.at(0.75, 1.75, -1.3), c, { fov: 50, aperture: 0.1 }); a.pose('rifle_aim'); a.aim = { to: c, w: 1 }; }
const pullPlug = (g, A, id, text) => { const i = chairOf(id); A.cypher.place(head(g, i)); A.cypher.turn(A[id].eye, true); A.cypher.ik = { handR: inChair(g, i, 0, 0.95, -0.75) }; bodyShot(g, i, { r: 0.9, u: 1.3, f: -0.1 }); return haul(g, { text, sub: 'Pull the plug', onStart: () => A.cypher.anim('pull_plug', { speed: 0.7 }) }).then(() => { A.cypher.ik = {}; g.sfx('cable_snap'); g.sfx('jack_out', { rate: 0.7 }); g.fx('sparks', { pos: inChair(g, i, 0, 0.95, -0.7) }); A[id].anim('spasm', { speed: 1.5 }); A[id].effect('blood', 0.5); g.shake(0.3); }); };

export default chapter({
  id: 'unplugged', lines, sets: ['btr-streets', 'neb-core', 'btr-tvshop'],
  cast: [...castOf(SHED, [...FOUR, 'cypher']), ...castOf(SHIP), 'tank:burned'],
  clips: ['phone_talk', 'electrocute', 'pull_plug', 'collapse', 'embrace', 'rifle_aim', 'lie_chair'], fx: ['lightning', 'electric', 'sparks', 'jack_out'],
  beats: [
    { id: 'exit', title: 'Lucky Cypher', film: [5108, 5127], set: 'btr-streets', async run(g) {
      const C = hero(g, SHED.cypher, 'manhole', { control: 'none' }); C.effect('wet', 0.7);
      g.prop('cruiser').show(false);
      const mh = g.prop('manhole'); mh.set({ state: 0.5 });
      g.music('noir', { level: 0.35 });
      shot(g, [0.2, 0.35, 3.8], [2, 0.5, 1.5], { fov: 45 });
      C.mode = 'fixed'; C.pos[1] = -1.3;
      await haul(g, { text: 'Shove the manhole cover aside', sub: 'Push', sec: 0.8, col: '#ffc35a', sfx: 'impact_metal', tick: s => { mh.state = 0.5 + s.v * 0.5; } });
      await scene(g, async () => {
        mh.set({ state: 1 }); C.anim('climb_up'); await g.leap(C, [2.6, 0, 1.2], sec(g, 1), { arc: 0.4, stay: true }); stand(C);
        await shot(g, [8, 1.6, 2.5], [-6, 1.8, -4.5], { fov: 45, to: { pos: [7, 1.7, 2.2] }, dur: 1.8, aperture: 0.2 });
      });
      g.control('walk'); g.banner('Unplugged', '', 2.5);
      await g.interact('cy_call', 'Call the operator', { text: 'Get clear and call for an exit', r: 2.5 });
      g.control('none');
      await scene(g, async () => {
        C.hold('cellphone'); C.anim('phone_answer'); g.sfx('dial'); await pause(g, 0.8); C.pose('phone_talk');
        frame(g, C, 'close'); await call(g, ['cy.1', 'cy.2']);
        drift(g, [8.5, 1.6, -5.8], [-6, 1.8, -4.6], { fov: 40 }); await say(g, 'cy.3');
        frame(g, C, 'close', { side: -1 }); await say(g, 'cy.4');
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      const A = deck(g, { dead: ['mouse'] }); hero(g, SHIP.tank, null, { control: 'none' }); A.tank.pose('type');
      tankShot(g, A);
      await scan(g, 'map', 'Find the nearest hard line', [{ x: 0.44, y: 0.17, label: 'FRANKLIN & ERIE', ask: 'Locate an exit near Cypher' }]);
      await scene(g, async () => { tankShot(g, A); await say(g, 'cy.6'); }, { keepCamera: true });
    } },

    { id: 'call', title: 'Did he make it?', film: [5127, 5145], set: 'btr-streets', async run(g) {
      g.prop('cruiser').show(false);
      const A = crew(g, SHED, { trinity: 'crew0', neo: 'crew1', apoc: 'crew2', switch: 'crew3' });
      const T = hero(g, SHED.trinity, null, { control: 'none' });
      for (const id of FOUR) A[id].effect('wet', 0.5);
      g.music('tension', { level: 0.4 });
      drift(g, [18, 1.6, -12.5], [20.3, 1.4, -9], { fov: 45 });
      await g.interact(null, 'Call Tank');
      await scene(g, async () => {
        T.hold('cellphone'); T.anim('phone_answer'); g.sfx('dial'); await pause(g, 0.7); T.pose('phone_talk');
        g.cam.handheld = 1;
        const cv = coverFor(g, T, ['close', 'close', 'medium']);
        await call(g, ['tr.2', 'tr.3', 'tr.4', 'tr.5'], { cover: cv });
        A.neo.emote('sad');
        await call(g, ['tr.7', 'tr.8', 'tr.9', 'tr.10'], { cover: cv });
        T.hold(null); T.pose('idle'); g.sfx('phone_hangup');
      });
    } },

    { id: 'run', title: 'Franklin and Erie', film: [5145, 5147], set: 'btr-streets', async run(g) {
      const A = crew(g, SHED, { trinity: 'crew0', neo: 'crew1', apoc: 'crew2', switch: 'crew3' });
      const T = hero(g, SHED.trinity, null, { kit: ['sprint', 'vault', 'slide'], cam: { dist: 3.4, shoulder: 0.4 } });
      g.music('chase', { level: 0.7 });
      const cr = g.prop('cruiser'); cr.set({ pos: [-30, 0, 1.0], state: 1 }); cr.to({ pos: [16, 0, 1.0] }, sec(g, 6), t => 1 - (1 - t) ** 2);
      g.emit('police_lights', { pos: [16, 1.8, 1] }); caption(g, '[sirens approaching]'); g.sfx('alarm', { vol: 0.3, rate: 0.8 });
      g.say('run.1', { wait: false });
      A.neo.follow(T, { gap: 2, speed: 8 }); A.apoc.follow(T, { gap: 3, speed: 8 }); A.switch.follow(T, { gap: 4, speed: 8 });
      const lim = TUNE.runLimitSec * ease(g), t0 = g.time;
      const stop = g.countdown(g.quick ? 20 : lim, () => g.fail('The police cordon closed around the block.'), 'Cordon');
      g.hint('{sprint} to sprint, {jump} to vault barriers', 5);
      const opt = optional(g, [22, 0, -24], 'Grab the dropped newspaper', async () => secret(g, 'paper', 'Headline: manhunt downtown'));
      for (const cp of ['cp1', 'cp2', 'cp3']) await g.reach(cp, { text: 'Run for the TV repair shop', r: 3.5 });
      await g.reach('shop', { text: 'Run for the TV repair shop', r: 2.5 });
      stop(); opt();
      if (g.time - t0 < TUNE.runParSec) award(g, TUNE.scoreClean, 'Ahead of the sirens');
    } },

    { id: 'wake', title: 'First one out', film: [5147, 5173], set: 'btr-tvshop', async run(g) {
      const C = hero(g, SHED.cypher, 'enter', { cam: CAM_IN }); const ph = g.prop('phone');
      g.music('dread', { level: 0.4 });
      await scene(g, async () => {
        walk(g, C, 'start', { speed: 1.3 });
        await shot(g, [-1.5, 0.6, 3], [0, 1.4, -7], { fov: 45, to: { pos: [-1.2, 0.9, 2.4] }, dur: 2.4 });
      });
      const stop = ring(g, ph.pos); ph.set({ state: 1 });
      await g.interact('phone_at', 'Answer', { text: 'Answer the phone', r: 1.8 });
      stop(); g.control('none');
      await scene(g, async () => {
        C.place('phone_at'); drift(g, [1.0, 1.35, 3.9], up(ph.pos, 0.08), { fov: 35 });
        C.anim('phone_answer'); await pause(g, 0.5); g.sfx('phone_pickup'); ph.set({ state: 2 }); C.hold('handset');
        await pause(g, 0.5); g.fx('jack_out', { actor: C, dur: 0.8 }); g.sfx('jack_out'); await pause(g, 0.8); C.show(false);
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      const A = deck(g, { in: [...INSIDE, 'cypher'], dead: ['mouse'] });
      const cy = hero(g, SHIP.cypher, null, { control: 'none' }); seat(cy, chair(g, 3), 'lie_chair'); cy.data.jacked = false;
      A.tank.pose('idle').place(head(g, 3));
      await scene(g, async () => {
        leanShot(g, 3); A.tank.anim('pull_plug'); g.sfx('cable_snap', { vol: 0.5 }); await say(g, 'wake.1');
        walk(g, A.tank, 'operator').then(() => A.tank.pose('type'));
        bodyShot(g, 3, { push: 0.2 }); await pause(g, 1);
      }, { keepCamera: true });
      await g.interact(null, 'Open your eyes');
      cy.emote('neutral'); g.grade({ blur: 1 }, true); g.grade({ blur: 0 });
      await pause(g, 0.8);
      cy.anim('wake'); await pause(g, 1.2); stand(cy, beside(g, 3));
      A.tank.place('operator'); A.tank.pose('type');
      g.control('walk'); g.cam.follow({ ...CAM_IN, snap: true });
      await g.interact(A.tank, 'Check on the others', { text: 'See where the others are', r: 2.2 });
      await scene(g, async () => {
        cy.place([-0.7, 0, -5.0, Math.PI + 0.4]); cy.look([0, 1.8, -7]);
        drift(g, [1.0, 1.7, -6.6], [-0.4, 1.6, -5.3], { fov: 48 });
        await pause(g, 1); cy.emote('smirk'); await say(g, 'wake.5');
      }, { keepCamera: true });
    } },

    { id: 'strike', title: 'End of the line', film: [5173, 5200], set: 'neb-core', async run(g) {
      const A = deck(g, { in: INSIDE, dead: ['mouse'] });
      const cy = hero(g, SHIP.cypher, [-0.7, 0, -5.0, -0.6]);
      const st = deckAt(g, 'stash');
      const stash = kit(g, 'btr_stash', 'stash', st, { size: [1.2, 0.5, 0.7] });
      g.music('betrayal', { level: 0.5 });
      await g.interact(stash, 'Uncover the rifle', { text: 'Fetch what you hid', r: 2 });
      g.control('none');
      await scene(g, async () => {
        drift(g, [st[0] + 1.2, 1.2, st[2] - 0.4], up(st, 0.3), { fov: 40 });
        cy.anim('pickup'); stash.to({ state: 1 }, 0.5); sfx(g, 'cloth'); await pause(g, 0.8);
        stash.set({ state: 2 }); cy.hold('lightning_rifle'); g.sfx('cock', { rate: 0.7 }); g.sfx('servo');
        frame(g, cy, 'low'); await say(g, 'rifle.1');
      });
      g.control('walk');
      const perch = [-4.2, 0, -2.6, 2.2];
      await g.reach(perch, { text: 'Get a clear shot at Tank', r: 1.5 });
      g.control('none'); cy.place(perch);
      await scene(g, async () => { A.tank.pose('idle'); A.tank.turn(cy); frame(g, A.tank, 'medium', { from: cy }); A.tank.emote('surprise'); await pause(g, 1); }, { keepCamera: true });
      aimCam(g, cy, A.tank);
      await arcRifle(g, A.tank, { text: 'Fire at Tank' });
      await scene(g, async () => {
        shot(g, [-1.5, 1.8, -2.2], [-1.8, 1.2, -4.6], { fov: 60 });
        await zap(g, cy, A.tank, { dur: 0.7 });
        A.tank.anim('stagger'); g.sfx('dry_fire'); g.fx('sparks', { pos: cy.at(0.15, 1.35, 0.8) });
        frame(g, cy, 'close'); await say(g, 'zap.1');
      }, { keepCamera: true });
      aimCam(g, cy, A.tank);
      await g.qte({ kind: 'mash', action: 'attack', label: 'Jolt the rifle back to life', count: 6, window: 2 });
      await scene(g, async () => {
        shot(g, [-1.5, 1.8, -2.2], [-1.8, 1.2, -4.6], { fov: 60 });
        await zap(g, cy, A.tank); A.tank.wear('burned'); collapse(g, A.tank, 'death_front');
        const Z = A.dozer = npc(g, 'dozer', SHIP.dozer, [-6.5, 0, 1.5, 2.8]);
        frame(g, Z, 'close'); await say(g, 'zap.2');
        run(g, Z, [-5.2, 0, -1.2], { speed: 4 }); g.say('zap.3', { wait: false });
      }, { keepCamera: true });
      const Z = A.dozer; Z.stop(); Z.place([-5.3, 0, -0.9]); Z.turn(cy, true); Z.anim('windup_heavy', { hold: true });
      aimCam(g, cy, Z); slow(g, 3, 0.4);
      await arcRifle(g, Z, { text: 'Dozer!', x: 0.4, y: 0.2 });
      g.slowmo(1);
      await scene(g, async () => {
        around(g, cy, 1.8, -0.2, 0.8, { fov: 55, dy: -0.4 });
        await zap(g, cy, Z, { flash: 1 }); collapse(g, Z, 'death_back'); await pause(g, 1);
        await g.fadeOut(sec(g, 0.5));
      }, { keepCamera: true });
    } },

    { id: 'dead', title: 'Dead line', film: [5200, 5216], set: 'btr-tvshop', async run(g) {
      const A = shop(g, { at: { neo: 'n1', trinity: [0.9, 0, 2.4, -0.6], apoc: 'ap1', switch: 'sw1' }, play: 'neo', phone: false });
      const ph = g.prop('phone'); ph.set({ state: 1 });
      g.music('dread', { level: 0.4 });
      const stop = ring(g, ph.pos);
      await scene(g, async () => { face(A.neo, A.trinity); frame(g, A.trinity, 'medium', { from: A.neo }); await say(g, 'first.2', { to: A.neo }); A.neo.turn(null); });
      await g.interact('phone_at', 'Take the exit', { text: 'Answer the phone', r: 1.8 });
      stop(); g.control('none');
      await scene(g, async () => {
        A.neo.place('phone_at'); A.neo.anim('phone_answer'); await pause(g, 0.5);
        g.sfx('phone_pickup'); ph.set({ state: 2 }); A.neo.hold('handset'); A.neo.pose('phone_talk');
        frame(g, A.neo, 'medium', { angle: 2.2 });
        g.flash(0.25); g.sfx('zap', { vol: 0.25 }); await pause(g, 1.4);
        caption(g, '[silence on the line]'); g.music('none');
        await pause(g, 1); A.neo.turn(A.trinity);
        await say(g, 'dead.1', { to: A.trinity });
        A.neo.hold(null); A.neo.pose('idle'); ph.set({ state: 0 }); g.sfx('phone_hangup'); A.neo.turn(null); A.trinity.turn(null);
      });
      // The helpless wait.
      hero(g, SHED.trinity, null, { walkOnly: true, cam: CAM_IN });
      A.trinity.hold('cellphone'); g.music('sorrow', { level: 0.3 });
      g.bg(async () => { while (A.switch.data.pace !== false) { await walk(g, A.switch, [-1.2, 0, -2.5], { speed: 1.1 }); await g.wait(1); if (A.switch.data.pace === false) break; await walk(g, A.switch, 'sw1', { speed: 1.1 }); await g.wait(1); } });
      const look = (a, label, text, clip) => ({ at: a, label, r: 1.8, run: async () => { a.look(A.trinity); if (clip) a.anim(clip); g.toast(text, 3); g.score(TUNE.scoreStep); await pause(g, 1.5); a.look(null); } });
      await explore(g, { at: 't_call', label: 'Redial the operator', text: 'Call the ship again', r: 1.6 }, {
        neo: look(A.neo, 'Check on Neo', 'Neo stares at the dead receiver.', 'look_around'),
        apoc: look(A.apoc, 'Check on Apoc', 'Apoc keeps one eye on the door.', 'nod'),
      });
      A.switch.data.pace = false; A.switch.stop();
      g.control('none');
      await scene(g, async () => {
        A.trinity.place('t_call'); A.neo.place('n2'); A.apoc.place('ap2'); A.switch.place('sw3');
        A.trinity.pose('phone_talk'); g.sfx('dial');
        drift(g, [1.8, 1.7, 3.4], [-0.3, 1.2, -2.5], { fov: 50 });
        await say(g, 'dead.2'); await pause(g, 0.8);
      }, { keepCamera: true });
    } },

    { id: 'hello', title: 'Hello, Trinity', film: [5216, 5280], set: 'neb-core', async run(g) {
      const A = lair(g, { play: true, cy: 'd' }); const cy = A.cypher;
      g.music('betrayal', { level: 0.4 });
      await scene(g, async () => {
        drift(g, [-1.6, 0.3, -4.8], up(A.dozer.pos, 0.2), { fov: 45 }); await pause(g, 1.5);
        g.sfx('beep'); frame(g, cy, 'medium'); cy.anim('earpiece'); await say(g, 'hello.1');
        await radio(g, 'hello.2');
      });
      await g.reach(head(g, 2), { text: "Go to Trinity's chair", r: 1.3 });
      g.control('none');
      await scene(g, async () => {
        cy.place(head(g, 2)); cy.turn(A.trinity.eye, true); cy.look(A.trinity); cy.pose('search');
        leanShot(g, 2, { dur: 10 }); await say(g, 'love.1');
        await cut(g, 'btr-tvshop');
        const S = shop(g, { play: 'trinity', hero: { control: 'none' } });
        await call(g, ['love.3', 'love.5'], { cover: coverFor(g, S.trinity) });
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      const B = lair(g, { cy: head(g, 2) }); B.cypher.turn(B.trinity.eye, true); B.cypher.look(B.trinity);
      await scene(g, async () => {
        leanShot(g, 2, { dur: 12, push: 0.2 }); await say(g, 'tired.1');
        B.cypher.look(B.morpheus); bodyShot(g, 2, { r: 1.1, u: 1.0 }); await say(g, 'tired.2');
      }, { keepCamera: true });
    } },

    { id: 'taunt', title: 'More real than this', film: [5280, 5333], set: 'neb-core', async run(g) {
      const A = lair(g, { play: true, cy: head(g, 2) }); const cy = A.cypher;
      g.music('betrayal', { level: 0.5 });
      await g.interact(beside(g, 1), 'Gloat over Morpheus', { text: "Pay the captain a visit", r: 1.8 });
      g.control('none');
      await scene(g, async () => {
        cy.place(inChair(g, 1, 0.75, 0, 0.1)); cy.turn(A.morpheus.eye, true); cy.look(A.morpheus);
        cy.ik = { handL: inChair(g, 1, 0.2, 0.95, -0.1), handR: inChair(g, 1, 0.25, 0.9, 0.2) };
        drift(g, inChair(g, 1, -1.6, 0.7, 1.2), up(cy.eye, -0.4), { fov: 45 }); await say(g, 'gloat.1');
        drift(g, inChair(g, 1, -0.5, 1.05, -0.9), up(cy.eye, -0.1), { fov: 40, dur: 8 }); await say(g, 'gloat.2');
        cy.ik = {};
        await cut(g, 'btr-tvshop');
      }, { keepCamera: true });
      const S = shop(g, { play: 'trinity', hero: { control: 'none' } }); const cv = coverFor(g, S.trinity);
      await scene(g, async () => { await call(g, ['sold.1', 'sold.2'], { cover: cv }); }, { keepCamera: true });
      frame(g, S.trinity, 'close', { from: S.neo });
      await ask(g, ['sold.3'], { prompt: 'Answer him', limit: 8 });
      await scene(g, async () => { await call(g, ['sold.4'], { cover: cv }); }, { keepCamera: true });
      await ask(g, ['sold.5'], { prompt: 'Answer him', limit: 8 });
      await scene(g, async () => { drift(g, [2, 2.2, 3.5], [-0.4, 1.2, -3], { fov: 50 }); await radio(g, 'sold.6'); }, { keepCamera: true });
    } },

    { id: 'unplug', title: 'One tug', film: [5333, 5385], set: 'neb-core', async run(g) {
      let A = lair(g, { play: true, cy: [5.2, 0, 1.5, -2.5] });
      g.music('betrayal', { level: 0.7 });
      await g.reach(head(g, 4), { text: "Walk to Apoc's chair", r: 1.4 });
      g.control('none');
      await scene(g, async () => { A.cypher.place(head(g, 4)); A.cypher.turn(A.apoc.eye, true); drift(g, inChair(g, 4, -headSide(g, 4) * 0.6, 0.9, -1.3), up(A.cypher.eye, -0.3), { fov: 45 }); await say(g, 'apoc.1'); }, { keepCamera: true });
      await pullPlug(g, A, 'apoc', "Apoc's jack");
      await pause(g, 0.6);
      await cut(g, 'btr-tvshop');
      const S = shop(g, { play: 'trinity', hero: { control: 'none' } });
      await scene(g, async () => {
        shot(g, [-0.9, 1.65, -4.8], [0.4, 1.5, -1.5], { fov: 38, to: { look: up(S.apoc.eye, -0.1) }, dur: 2 });
        S.apoc.turn(S.trinity, true); await say(g, 'apoc.2', { to: S.trinity });
        slow(g, 1, 0.4); collapse(g, S.apoc); S.trinity.turn(S.apoc); await pause(g, 1.4);
        g.sfx('flatline', { vol: 0.4 });
        run(g, S.switch, [-0.2, 0, -0.4, 1.8]); run(g, S.neo, [1.3, 0, -1.2, -2.2]);
        await radio(g, 'apoc.3');
        seat(S.switch, [-0.2, 0, -0.5, 1.7], 'kneel'); seat(S.neo, [1.3, 0, -1.3, -2.4], 'kneel');
        const cv = coverFor(g, S.trinity, ['close', 'medium']);
        await call(g, ['deal.1', 'deal.2', 'deal.3'], { cover: cv });
      }, { keepCamera: true });
      frame(g, S.trinity, 'close');
      await ask(g, ['deal.4'], { prompt: 'He is standing over Switch', limit: 6 });
      await scene(g, async () => {
        around(g, S.switch, 0.3, 0.5, 0.9, { fov: 36 }); S.switch.look(S.trinity);
        await say(g, 'deal.5');
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      A = lair(g, { dead: ['apoc'], cy: head(g, 5) });
      await scene(g, async () => {
        A.cypher.turn(A.switch.eye, true); bodyShot(g, 5);
        A.cypher.anim('pull_plug'); await pause(g, 0.6); g.sfx('cable_snap'); g.fx('sparks', { pos: inChair(g, 5, 0, 0.95, -0.7) });
        A.switch.anim('spasm'); A.switch.effect('blood', 0.5); await pause(g, 1.2);
        g.screen({ kind: 'btr-vitals', paint: D.vitals, name: 'SWITCH', after: 0.3 }); g.sfx('flatline', { vol: 0.5 }); await pause(g, 1.3); g.screen(null);
      }, { keepCamera: true });
    } },

    { id: 'proof', title: 'Yes or no', film: [5385, 5438], set: 'neb-core', async run(g) {
      const A = lair(g, { dead: ['apoc', 'switch'], cy: head(g, 5) });
      g.music('betrayal', { level: 0.6 });
      await scene(g, async () => {
        walk(g, A.cypher, head(g, 0), { speed: 1.5 });
        g.cam.shot({ pos: [0, 3.5, 7.5], look: A.cypher, fov: 50, dur: 6, to: { pos: [3.5, 3, 7] } });
        await radio(g, 'deal.7'); await say(g, 'proof.1');
        A.cypher.place(head(g, 0)); A.cypher.turn(A.neo.eye, true); A.cypher.ik = { handR: inChair(g, 0, 0, 0.95, -0.75) };
        drift(g, inChair(g, 0, -headSide(g, 0) * 0.7, 1.15, 0.3), up(A.cypher.eye, -0.25), { fov: 40, dur: 8 });
        await say(g, 'proof.2');
        await cut(g, 'btr-tvshop');
      }, { keepCamera: true });
      const S = shop(g, { dead: ['apoc', 'switch'], deadAt: { apoc: 'ap2', switch: [-0.6, 0, 0.2, 2] }, at: { trinity: 't_look', neo: 'n_look' }, play: 'trinity', hero: { control: 'none' } });
      face(S.trinity, S.neo); S.neo.turn(S.trinity, true); S.trinity.turn(S.neo, true);
      await scene(g, async () => { await call(g, ['proof.4', 'proof.5'], { cover: coverFor(g, S.trinity, ['close', 'ots']) }); }, { keepCamera: true });
      g.music('resolve', { level: 0.4, fade: 2 });
      S.trinity.show(false); S.neo.look(S.trinity.eye);
      const e0 = S.trinity.eye, e1 = S.neo.eye; let gaze = 0;
      g.cam.drive(c => { c.pos = e0; c.look = e1; c.fov = 40 - gaze * 14; c.aperture = 0.8; });
      await holdGaze(g, S.neo, { tick: s => { gaze = s.v; g.grade({ vignette: 0.3 + s.v * 0.5 }); } });
      await ask(g, [{ text: 'Yes.', value: 'yes' }], { prompt: 'Do you believe?' });
      await scene(g, async () => {
        S.trinity.show(true); g.grade({ vignette: 0.3 });
        frame(g, S.trinity, 'ecu', { from: S.neo }); await say(g, 'yes.1'); await pause(g, 0.6);
      }, { keepCamera: true });
    } },

    { id: 'rise', title: 'Tank rises', film: [5438, 5452], set: 'neb-core', async run(g) {
      const A = lair(g, { dead: ['apoc', 'switch'], cy: head(g, 0), rifle: false });
      A.cypher.turn(A.neo.eye, true); A.cypher.ik = { handR: inChair(g, 0, 0, 0.95, -0.75) };
      const T = hero(g, 'tank:burned', null, { control: 'none' }); seat(T, TANK_DOWN, 'dead_front');
      g.music('none'); g.grade({ desat: 0.5, vignette: 0.7 }, true);
      shot(g, [2.2, 0.35, -3.6], up(TANK_DOWN, 0.3), { fov: 45 });
      g.sfx('heartbeat');
      await haul(g, { text: 'Get up, Tank', sub: 'Everything burns', sec: 2.2, col: '#8fd3ff', sfx: 'breath', tick: s => g.grade({ desat: 0.5 - s.v * 0.5, vignette: 0.7 - s.v * 0.4 }) });
      const spot = [4.6, 0, -2.6, -0.4];
      await scene(g, async () => {
        await g.fadeOut(sec(g, 0.3));
        stand(T, spot); T.turn(A.cypher, true); T.hold('lightning_rifle'); T.pose('rifle_aim'); T.effect('blood', 0.5);
        g.fadeIn(sec(g, 0.4)); g.music('resolve', { level: 0.8 });
        // The barrel rises into frame behind Cypher.
        const c = A.cypher.eye, back = [c[0] + (c[0] - spot[0]) * 0.25, c[1], c[2] + (c[2] - spot[2]) * 0.25];
        shot(g, [back[0] + 0.5, c[1] + 0.05, back[2] + 0.3], up(T.eye, -0.2), { fov: 35 });
        g.sfx('cock', { rate: 0.7 }); await pause(g, 1.2);
        A.cypher.ik = {}; A.cypher.turn(T); await pause(g, 0.5);
        frame(g, A.cypher, 'close', { from: T }); await say(g, 'rise.1', { to: T });
        frame(g, T, 'close', { from: A.cypher }); await say(g, 'rise.2', { to: A.cypher });
      }, { keepCamera: true });
      A.cypher.turn(T, true); aimCam(g, T, A.cypher);
      await arcRifle(g, A.cypher, { text: 'End it', sway: 1.5, x: 0.35, y: -0.35 });
      award(g, TUNE.scoreClean, 'Believe it or not');
      await scene(g, async () => {
        shot(g, [6.8, 2.2, 0.2], [3.4, 1.2, 0], { fov: 60 });
        slow(g, 1.2, 0.4);
        await zap(g, T, A.cypher, { dur: 1.6, flash: 1 });
        A.cypher.data.wear = null; collapse(g, A.cypher, 'death_back'); g.fx('smoke_puff', { pos: A.cypher.chest, scale: 2 });
        await pause(g, 0.8);
        T.aim = null; T.hold(null); T.pose('idle'); frame(g, T, 'close'); T.anim('kneel_down', { hold: true }); await pause(g, 1.2);
      }, { keepCamera: true });
    } },

    { id: 'home', title: 'Your turn', film: [5452, 5488], set: 'btr-tvshop', async run(g) {
      const S = shop(g, { dead: ['apoc', 'switch'], deadAt: { apoc: 'ap2', switch: [-0.6, 0, 0.2, 2] }, at: { trinity: 't_end', neo: 'n_end' }, play: 'trinity', phone: false, hero: { control: 'none' } });
      const ph = g.prop('phone');
      g.music('sorrow', { level: 0.35 });
      shot(g, [0, 1.6, 0.4], [0, 1.5, 3.4], { fov: 45, aperture: 0.4 });
      await pause(g, 1.2);
      const stop = ring(g, ph.pos); ph.set({ state: 1 });
      await scene(g, async () => { S.neo.look(ph.pos); S.trinity.look(ph.pos); await pause(g, 1.2); S.neo.look(S.trinity); S.trinity.look(S.neo); await say(g, 'home.1', { gesture: 'nod' }); }, { keepCamera: true });
      await g.interact(null, 'Go home');
      stop();
      await scene(g, async () => {
        S.trinity.turn(ph.pos); S.trinity.anim('phone_answer'); await pause(g, 0.5);
        g.sfx('phone_pickup'); ph.set({ state: 2 }); S.trinity.hold('handset');
        g.fx('jack_out', { actor: S.trinity }); g.sfx('jack_out'); await g.fadeOut(sec(g, 0.5), [1, 1, 1]);
        await cut(g, 'neb-core', { fadeIn: 0.8 });
      }, { keepCamera: true });
      const A = lair(g, { dead: ['apoc', 'switch'], in: ['neo', 'morpheus', 'trinity', 'apoc', 'switch', 'mouse'], cy: false });
      seat(npc(g, 'cypher', SHIP.cypher, [3.4, 0, 1.2, 2.5]), [3.4, 0, 1.2, 2.5], 'dead_back');
      const T = hero(g, SHIP.trinity, null, { control: 'none' }); seat(T, chair(g, 2), 'lie_chair'); T.data.jacked = false;
      seat(A.tank, inChair(g, 2, headSide(g, 2) * 0.9, 0, -0.2), 'sit_floor'); A.tank.turn(T.eye, true);
      await scene(g, async () => {
        bodyShot(g, 2); T.emote('neutral'); await pause(g, 1);
        T.look(A.tank); leanShot(g, 2); await say(g, 'home.2', { to: A.tank });
        around(g, A.tank, 0.4, 0.2, 1.0); await say(g, 'home.3', { to: T });
      }, { keepCamera: true });
      await ask(g, [{ line: 'home.4', value: 1 }], { cover: () => bodyShot(g, 2) });
      await scene(g, async () => {
        around(g, A.tank, 0.3, 0.15, 0.9, { fov: 32, dur: 5 }); A.tank.emote('grief'); A.tank.look(up(A.tank.at(0, 0, 1), 0)); await pause(g, 2.2);
        const p = beside(g, 2); stand(T, p); stand(A.tank, [p[0] + 0.55, 0, p[2] - 0.2]); T.turn(A.tank, true); A.tank.turn(T, true); A.tank.look(null);
        T.anim('embrace', { hold: true }); A.tank.anim('embrace', { hold: true });
        drift(g, [p[0] + 1.6, 1.6, p[2] + 1.8], [p[0] + 0.27, 1.5, p[2] - 0.1], { fov: 40, dur: 5 });
        await pause(g, 3); await g.fadeOut(sec(g, 1.5));
      }, { keepCamera: true });
    } },
  ],
});
