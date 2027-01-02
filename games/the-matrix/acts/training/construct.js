import lines from './lines/construct.js';
import { fieldPath, opening, lookAhead, SPAN, FOV } from './fields.js';
import { TUNE, ch, ramp, A, W, D, WHITE, npc, hero, posed, seat, stand, sit, shot, cut, talk, cover, topics, reply, chatter, finish, heard, aside, explore, go, use, to, black, shake, crew, blur, orbit } from './lib.js';
import { struggle, glide, lookAround, balance } from './play.js';

const NEO = 'neo:black', MOR = 'morpheus:suit';
const seated = g => [posed(g, NEO, 'chair_a', 'sit'), sit(g, MOR, 'chair_b', 'sit_talk')];
const tune = (g, state, tvShot) => { g.prop('tv').set({ state }); ch(g, { tvShot, tvAt: g.time }); };
const bolt = (g, x = 0) => { ch(g, { bolt: g.time, boltX: x }); g.sfx('thunder'); };

export default {
  id: 'construct', lines, sets: ['construct', 'tr-desert', 'tr-fields', 'neb-core', 'neb-quarters'], cast: [NEO, MOR, 'neo:ship', 'morpheus:ship', 'trinity:ship', 'dozer:ship', 'cypher:ship'],
  beats: [
    { id: 'void', title: 'The Construct', film: [2366, 2416], set: 'construct', async run(g) {
      const neo = hero(g, NEO, [0, 0, -4, 0.4]); const mor = npc(g, MOR, 'far');
      g.music('mystery', { level: 0.4 }); black(g, WHITE); g.fadeIn(1.5);
      await cut(g, async () => {
        neo.anim('look_around');
        await g.cam.orbit(neo, { from: 0.3, to: 2.6, radius: 1.6, radiusTo: 4, height: 1.6, up: 1.4, dur: D(g, 4), fov: 45 });
        mor.walk([0.5, 0, 6, Math.PI]);
        shot(g, [-0.8, 1.7, -6], [0, 1.5, 10], 6, [-0.6, 1.7, -5.5], 35, { tall: { pos: [-0.9, 2.0, -8.2], look: [-0.3, 1.3, 6], fov: 42 } });
        await talk(g, 'void.1', { cam: false });
      });
      const c = chatter(g, 'void.2');
      await go(g, mor, 'Walk to Morpheus', 2.5); await finish(g, c);
      mor.stop(); mor.turn(neo); neo.turn(mor);
      await topics(g, [{ line: 'void.3', then: ['void.4', () => neo.anim('look_hands'), 'void.5'] }], { kinds: ['close', 'medium', 'ots'] });
    } },

    { id: 'real', title: 'What is real', film: [2416, 2461], set: 'construct', stage: { variant: 'chairs' }, async run(g) {
      const neo = hero(g, NEO, [-2.5, 0, -2.5, 0.6]); const mor = npc(g, MOR, [2.4, 0, -0.6, -1.2]);
      ch(g, { appear: 0 });
      await cut(g, async () => {
        shot(g, [-4, 1.6, 5], [0, 0.8, 0.8], 3, [-3.5, 1.5, 4.5], 45, { tall: { pos: [-4.6, 2.4, 2.6], look: [0.3, 0.9, 0.6], fov: 52 } });
        g.sfx('code');
        // A brief fall of code over each piece. No burst light: in the white void it floods every face green.
        const rain = [[-1.1, 0], [1.1, 0], [0, 3]].map(([x, z]) => g.emit('code_rain', { pos: [x, 0.9, z], size: [1.1, 1.8, 1.1], columns: 30, cell: 0.06, fade: 0.4 }));
        await ramp(g, 'appear', 0, 1, D(g, 1.2));
        for (const e of rain) e.stop();
      });
      await use(g, [-1.1, 0, 0.9], 'Touch the leather', 'Examine the armchair');
      neo.anim('interact');
      await reply(g, [['real.1', ['real.2']]], { kinds: ['close', 'ots'] });
      await use(g, [-1.1, 0, 0.9], 'Sit down', 'Take a seat');
      g.control('none'); seat(neo, A(g, 'chair_a')); seat(mor, A(g, 'chair_b'), 'sit_talk'); mor.hold('remote');
            shot(g, [0, 1.5, -2.6], [0, 0.9, 3], 0, null, 45, { tall: { pos: [0, 2.6, -4.6], look: [0, 0.8, 2.2], fov: 50 } });
      await g.interact(null, 'Watch the screen');
      await cut(g, async () => {
        g.sfx('click'); tune(g, 1, 0);
        shot(g, [0.3, 1.1, 1.2], [0, 0.86, 3], 5, [0.2, 1.0, 1.6], 35);
        g.after(g.lineDur(g.lineDef('tv.1')) * 0.55, () => { if (ch(g).tvShot === 0) tune(g, 1, 1); });
        await talk(g, 'tv.1', { cam: false });
        // Night traffic on the screen dissolves into code as he names it.
        tune(g, 1, 2); shot(g, [-0.15, 0.95, 1.5], [0, 0.86, 3], 5, [-0.05, 0.9, 1.8], 35);
        await talk(g, 'tv.2', { cam: false });
        g.sfx('click'); g.sfx('glitch'); tune(g, 3);
        shot(g, [0, 1.2, -1.5], [0, 0.86, 3], 3, [0, 1.1, -0.8], 40); await talk(g, 'tv.3', { cam: false });
        tune(g, 2); g.music('wasteland', { level: 0.6 });
        const p = shot(g, [0, 1.0, 0.5], [0, 0.86, 3], D(g, 4), [0, 0.86, 2.2], 40, { linear: true });
        await talk(g, 'tv.4', { cam: false }); await p;
        g.flash(0.6); await g.fadeOut(0.2);
      }, { keepCamera: true });
    } },

    { id: 'desert', title: 'Desert of the real', film: [2461, 2539], set: 'tr-desert', async run(g) {
      const [neo, mor] = seated(g); g.music('wasteland', { level: 0.7 });
      await cut(g, async () => {
        g.after(0.8, () => bolt(g, -80));
        await shot(g, [-6, 26, -10], [10, 40, 300], D(g, 3.2), { pos: [-3, 12, -8], look: [10, 30, 300] }, 55, { aperture: 0 });
        // Crane down out of the sky onto the two chairs.
        orbit(g, [0, 0, 0.2], { from: 1.2, to: 0.15, radius: 7, radiusTo: 4.8, height: 9, heightTo: 2.8, up: 0.7, dur: D(g, 5), abs: true, fov: 45, aperture: 0.1, tall: { keep: [neo, mor], swing: 0, pull: 3 } });
        await W(g, 1); await talk(g, 'desert.1', { cam: false }); await W(g, 1.2);
      }, { keepCamera: true });
      await g.interact(null, 'Stand up');
      stand(neo, [-1.4, 0, 1.3, 0]); g.control('walk'); g.cam.follow({ snap: true, dist: 4 });
      stand(mor, [1.5, 0, 1.3, 0]); mor.walk(A(g, 'morpheus_edge'));
      const c = chatter(g, 'hist.1');
      await explore(g, {
        relic: { at: 'relic', label: 'Examine the scorched sign', fn: () => g.toast('A street sign, fused into glass by heat.', 3) },
        left: { at: 'edge_l', label: 'Look east over the ruins', fn: () => cut(g, async () => { bolt(g, 150); await shot(g, [5, 2, 9], [200, 50, 250], D(g, 3), { look: [150, 60, 280] }, 50); }) },
        right: { at: 'edge_r', label: 'Look into the chasm', fn: () => cut(g, async () => { await shot(g, [-6, 2.5, 11], [-20, -40, 60], D(g, 3), [-7, 3, 13], 55); }) },
        edge: { at: 'edge', label: 'Join Morpheus at the edge', exit: true, r: 2.5 },
      }, { text: 'Walk to the edge of the ruins', bot: 1 });
      await finish(g, c);
      mor.place(A(g, 'morpheus_edge')); neo.place([-0.4, 0, 9.4, 0.3]);
      await topics(g, [{ line: 'hist.2', then: ['hist.3'] }, { line: 'war.1', then: ['war.2', async () => { shot(g, [0, 2, 8], [20, 120, 250], 4, { look: [0, 140, 250] }, 60); g.sfx('boom_low'); g.sfx('rumble'); await ramp(g, 'burn', 0, 1, D(g, 1.5)); await W(g, 1.5); bolt(g, 60); await ramp(g, 'burn', 1, 0, D(g, 1)); }] }], { kinds: ['close', 'low', 'two'] });
      g.control('none');
      await lookAround(g, { eye: [0, 1.7, 10], yaw: 0, pitch: 0.15, fov: 60, title: 'Look up at the scorched sky', guide: true, targets: [
        { at: [30, 43, 250], label: 'Where the sun used to be', fn: () => { bolt(g, -100); aside(g, 'sun.1'); } },
        { at: [-110, 60, 250], label: 'The dead city', fn: () => { g.vars.city = 1; } },
      ] });
      await heard(g);
      await cut(g, async () => {
        await talk(g, 'sun.2', { kind: 'low', with: 'neo' });
        const e = mor.eye; bolt(g, 0);
        await shot(g, mor.at(0, 1.75, 1.0), e, D(g, 1.5), mor.at(0.03, 1.75, 0.25), 30, { tall: false });
        g.flash(1); await g.fadeOut(0.3, WHITE);
      }, { keepCamera: true });
    } },

    { id: 'fields', title: 'The fields', film: [2539, 2599], set: 'tr-fields', async run(g) {
      const neo = posed(g, NEO, 'start', 'idle', { visible: false });
      g.music('wasteland', { level: 0.9 });
      let next = 9;
      g.every(dt => { next -= dt; if (next < 0) { next = g.rand.range(4, 7); bolt(g, g.rand.range(-150, 150)); } });
      // Open an arm's length from one sac and draw back through the thicket.
      await cut(g, async () => {
        let t = 0;
        g.cam.focusOverride = undefined;
        g.cam.drive(cm => { const o = opening(t); cm.pos = o.pos; cm.look = o.look; cm.fov = o.fov; cm.roll = 0; cm.aperture = 0.7 * (1 - t); });
        g.sfx('heartbeat', { vol: 0.6 });
        await g.all(g.say('fields.1'), g.tween(D(g, 6.5), u => { t = u; }, u => u));
      }, { keepCamera: true });
      const c = chatter(g, [0.5, 'fields.2', 'fields.3', 1.5, 'fields.4']);
      neo.pos = fieldPath(0); g.cam.ahead = lookAhead(fieldPath(0.04), 0); g.cam.rl = 0;
      g.cam.drive(cm => { cm.pos = [...neo.pos]; cm.look = cm.ahead; cm.fov = FOV; cm.roll = cm.rl || 0; cm.aperture = 0; });
      await glide(g, { title: 'Drift over the fields', label: 'The harvest', sec: 18, gates: 6, span: SPAN, path: fieldPath, hitText: 'Witnessed', marks: false,
        init: s => ch(g, { gates: s.gates }),
        onGate: (q, ok) => { if (ok) g.fx('ripple', { pos: [q.pos[0], q.pos[1], q.pos[2] + 3], kind: 'air', scale: 1.2 }); },
        update: s => { neo.pos = s.pos; g.cam.ahead = lookAhead(s.ahead, s.u); g.cam.rl = -s.x * 0.12; } });
      await finish(g, c);
      await cut(g, async () => {
        await to(g, 'tr-pods', { out: 0.3, setup: () => { posed(g, NEO, 'pod', 'idle', { visible: false }); ch(g, { skin: 1, infant: 1 }); } });
        const p = shot(g, [1.6, 2.4, 3.2], [0, 0.5, 0], D(g, 7), { pos: [10, 8, 30], look: [0, 0, -10] }, 55);
        await talk(g, 'fields.5', { cam: false }); await p;
        await g.fadeOut(0.3);
      }, { keepCamera: true });
    } },

    { id: 'battery', title: 'Control', film: [2599, 2637], set: 'construct', stage: { variant: 'chairs' }, async run(g) {
      const neo = posed(g, NEO, 'chair_a', 'sit'); const mor = npc(g, MOR, [0.9, 0, 2.2, -2.6]);
      const tv = g.prop('tv'); tune(g, 4); g.music('tension', { level: 0.5 });
      await cut(g, async () => {
        await shot(g, [0, 0.86, 2.25], [0, 0.86, 3], D(g, 2), [0, 1.2, 0.6], 40);
        g.sfx('click'); tv.set({ state: 0 });
        await talk(g, 'control.1', { kind: 'medium', with: 'neo' });
        // Hold the cell up beside his face, where the lens can find it.
        mor.hold('battery'); mor.ik = { handR: mor.at(0.26, 1.42, 0.45) };
        shot(g, mor.at(0.42, 1.58, 1.45), mor.at(0.1, 1.55, 0.25), 6, mor.at(0.36, 1.57, 1.2), 34, { tall: false });
        await talk(g, 'control.2', { cam: false });
        mor.ik = {};
      }, { keepCamera: true });
      cover(g, neo, mor, 'close');
      await reply(g, [['deny.1', ['deny.2']]], { keepCamera: true, kind: 'close' });
      stand(neo, [-1.0, 0, 1.0, 0.8]); neo.pose('hands_head'); neo.mode = 'fixed'; mor.hold(null);
      g.intensity(1); g.cam.handheld = 2; g.grade({ aberration: 0.6, vignette: 0.6 });
      g.cam.orbit(neo, { from: -0.3, to: -3, radius: 2.2, height: 1.5, up: 1.5, dur: 8 });   // away from Morpheus
      g.say('deny.3', { wait: false });
      await struggle(g, { title: 'Tear yourself out', during: 'deny.3', onPress: () => { shake(g, 0.15); g.grade({ glitch: 0.5 }); }, update: s => g.grade({ glitch: s.p * 0.6 }) });
      await heard(g);
      g.sfx('jack_out'); await g.fadeOut(0.2, WHITE);
    } },

    { id: 'panic', title: 'Rejection', film: [2637, 2664], set: 'neb-core', async run(g) {
      const neo = posed(g, 'neo:ship', 'chair0', 'lie_chair'); neo.emote('fear');
      const C = crew(g, [['trinity', 'beside0'], ['dozer', 'head0'], ['cypher', [4.5, 0, 5.5, -2.4]], ['morpheus', [0.2, 0, 6.2, 2.6]]]);
      g.music('dread', { level: 0.8 }); g.cam.handheld = 1.5;
      shot(g, neo.at(0.3, 1.9, 1.3), neo.at(0, 0.95, -0.5), 0, null, 48, { tall: { keep: [neo], pull: 0 } });
      g.say('panic.1', { wait: false });
      await g.qte({ kind: 'mash', label: 'Rip the cable free', count: 8 });
      await heard(g); await g.say('panic.2'); g.sfx('jack_out');
      stand(neo, [3.6, 0, 5.2, 0.8]); neo.anim('stumble');
      g.control('walk'); g.combat.walkOnly = true; g.cam.follow({ ...TUNE.deckCam, snap: true });
      g.grade({ blur: blur(0.2), aberration: 0.5, vignette: 0.7 });
      const c = chatter(g, ['panic.3', 'panic.4', 'panic.5'], { look: false });
      C.morpheus.walk([4.5, 0, 1.5]);
      await go(g, [6, 0, -1], 'Get away from them', 2); await finish(g, c);
      g.control('none'); neo.mode = 'fixed'; neo.pose('kneel');
      neo.place([5.6, 0, -1, -1.57]); C.morpheus.place(neo.at(0, 0, 1.3)); C.morpheus.turn(neo, true); C.morpheus.pose('kneel'); C.morpheus.mode = 'fixed';
      cover(g, C.morpheus, neo, 'close');
      await g.say('panic.6');
      await balance(g, { title: 'Hold on to his voice', label: 'Fading', noiseLabel: 'Panic', sec: 6, drift: 0.8, update: s => g.grade({ blur: blur(0.15 + s.p * 0.6), vignette: 0.5 + s.p * 0.4 }) });
      neo.anim('vomit', { hold: true }); await W(g, 1); g.sfx('body_fall'); await g.fadeOut(1);
    } },

    { id: 'prophecy', title: 'The prophecy', film: [2664, 2798], set: 'neb-quarters', stage: { variant: 'night' }, async run(g) {
      const neo = posed(g, 'neo:ship', 'bed_edge', 'sit_slump', { seat: 0.5 });
      const mor = sit(g, 'morpheus:ship', 'chair', 'sit'); mor.turn(neo, true);
      g.music('sorrow', { level: 0.4 }); black(g); g.fadeIn(2);
      shot(g, [0.4, 1.3, 1.8], [0.1, 1.05, -0.8], 6, [0.35, 1.28, 1.6], 46, { tall: { keep: [neo, mor], swing: 0.7, widen: 1.3 } });
      await W(g, 1.5);
      await cut(g, () => talk(g, 'back', { kinds: ['close', 'mcu'] }), { keepCamera: true });
      neo.pose('sit');
      await reply(g, [['stay.1', [], 'no'], ['go.1', ['go.2'], 'yes']], { key: 'back', keepCamera: true, kind: 'close' });
      await cut(g, () => talk(g, 'sorry', { kinds: ['close', 'mcu'] }), { keepCamera: true });
      const ask = (text, then) => reply(g, [[null, then, 0, text]], { keepCamera: true, kinds: ['close', 'ots'], with: 'neo' });
      await ask('Why break the rule for me?', ['one.1', 'one.2']);
      await ask('What became of him?', ['one.3', 'one.4']);
      await cut(g, async () => {
        await talk(g, 'one.5', { kind: 'close', with: 'neo' });
        stand(mor, [0.8, 0, -0.6]); mor.walk(A(g, 'door'));
        await talk(g, ['rest.1', 'rest.2'], { kinds: ['medium', 'close'] });
        mor.place([0.8, 0, 1.5]); mor.turn(neo, true);
        await talk(g, 'rest.3', { kind: 'close' });
        await g.fadeOut(1.2);
      }, { keepCamera: true });
    } },
  ],
};
