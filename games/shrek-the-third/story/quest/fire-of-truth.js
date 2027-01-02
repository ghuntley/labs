// 15. The Fire of Truth
import lines from './lines/fire-of-truth.js';
import * as Q from './play/lib.js';
import { trace, sustain, cursorToWorld, worldToCursor } from './play/games.js';
import { FIRE } from './sets/wilds.js';
const { ctl, talk, scene, shot, chat, span, thing, up } = Q;

const F = (x, y, z) => [FIRE[0] + x, FIRE[1] + y, FIRE[2] + z];
const VIS = F(0, 3.4, 0);
const NIGHT = { variant: 'night' };

function circle(g) {
  const shrek = Q.sit(g.hero('shrek', 'seat1'), 0, 'sit_floor');
  const artie = Q.sit(g.spawn('artie', 'seat2'), 0, 'sit_floor');
  const donkey = g.spawn('donkey', 'seat3'), puss = Q.sit(g.spawn('puss', 'seat4'), 0, 'sit_floor');
  const merlin = g.spawn('merlin', 'seat5');
  return { shrek, artie, donkey, puss, merlin };
}
const see = (g, vis, form = 1, o = {}) => ctl(g, { vis, form, visAt: VIS, visSize: 1.5, visCol: '#5ab0ff', ...o });
const wide = (g, o = {}) => shot(g, F(0, 2.6, 8.5), F(0, 2.2, 0), { fov: 50, aperture: 0.1, ...o });
function flare(g, merlin, col) { merlin.anim('throw'); g.after(0.4, () => { g.fx('flame_puff', { pos: F(0, 0.8, 0), scale: 1.2, color: col }); g.sfx('fire_whoosh'); ctl(g, { fire: 1.5, fireCol: col || '' }); g.after(1, () => ctl(g, { fire: 1 })); }); }

// Gather the drifting smoke into a picture by following its wisp.
async function shape(g, name, o = {}) {
  see(g, name, 0.1, o.look); wide(g, g.aspect < 1 ? { tall: 1 } : {});
  const R = g.aspect < 1 ? 0.35 : 0.3, ph = g.rand() * 6;
  await trace(g, { text: o.text || 'Draw the shape out of the smoke', label: o.label || 'Focus', hint: 'Follow the wisp with {move} or by dragging to shape the smoke', fill: o.fill || 3.5, col: 'rgba(110,180,255,0.6)', quiet: true,
    path: t => { const [cx, cy] = worldToCursor(g, VIS); return [cx + Math.cos(t * 1.1 + ph) * R, cy + Math.sin(t * 1.6 + ph) * (g.aspect < 1 ? 0.14 : 0.22)]; },
    onTick: (g, s) => { ctl(g).form = 0.1 + s.v * 0.9; }, onStep: () => g.fx('sparkle', { pos: VIS, color: '#80c0ff' }) });
  see(g, name, 1, o.look); g.sfx('harp', { vol: 0.6 });
}

export default {
  id: 'fire-of-truth', lines, sets: ['q-wilds'], cast: ['shrek', 'artie', 'donkey', 'puss', 'merlin'], fx: ['flame_puff', 'sparkle'],
  beats: [
    { id: 'kindling', title: 'Kindling', film: [2765, 2770], set: 'q-wilds', stage: NIGHT, async run(g) {
      const shrek = g.hero('shrek', F(-3, 0, 4).concat(2.6), { cam: { dist: 6 } });
      const merlin = g.spawn('merlin', 'seat5'), artie = g.spawn('artie', 'seat2', { base: 'arms_crossed' });
      const donkey = g.spawn('donkey', 'seat3'), puss = g.spawn('puss', 'seat4');
      ctl(g, { fire: 0 }); g.music('campfire', { level: 0.4 });
      await Q.opening(g, 'intro.1', F(0.8, 1.3, 3.4), F(0.2, 0.9, -2), F(2.4, 2.3, 6.2), { fov: 42, look2: F(0, 1.0, -1.5) });
      g.secret('embers', [-15.5, -70]);
      Q.smashables(g, [[12, -58], [-12, -57]], ['pot', 'leafpile']);
      Q.extra(g, puss, 'Warm up with Puss', async () => { puss.anim('yawn'); g.sfx('purr'); });
      Q.extra(g, 'gongAt', 'Tap the gong', async () => { g.sfx('gong', { vol: 0.3 }); Q.startle(g, [donkey]); g.toast('Too late at night for that.', 2); });
      Q.trail(g, [F(-3, 0, 4), [4, -76]], 6);
      await Q.gatherAll(g, 'firewood', [[4, -77.5], [-10, -68], [10, -54], [-8, -52]], { kind: 'log', text: 'Gather firewood for Merlin', label: 'Firewood' });
      await Q.act(g, F(0, 0, 1.6), 'Stack the wood', { text: 'Bring the wood to the fire pit', anim: 'pickup' });
      await scene(g, async () => {
        Q.arrange(g, { shrek: 'seat1' }); Q.sit(shrek, 0, 'sit_floor'); Q.sit(artie, 0, 'sit_floor'); Q.sit(puss, 0, 'sit_floor');
        shot(g, F(1.5, 0.8, 3), F(0, 0.8, 0), { fov: 45, to: F(0.5, 2.4, 8), look2: F(0, 2, 0), dur: 4 });
        merlin.anim('cast_spell'); await Q.pause(g, 0.6); g.sfx('fire_ignite'); g.fx('flame_puff', { pos: F(0, 0.5, 0), scale: 2 }); ctl(g, { fire: 1 });
        await Q.pause(g, 2.5);
      });
    } },

    { id: 'smoke', title: 'Shapes in the smoke', film: [2770, 2800], set: 'q-wilds', stage: NIGHT, async run(g) {
      const { shrek, artie, donkey, puss, merlin } = circle(g);
      g.music('mystic', { level: 0.5 }); g.control('none');
      await scene(g, async () => { flare(g, merlin, '#4060ff'); see(g, 'spiral', 0.3); await talk(g, 'fire.1', { 1: { shot: [F(0, 2.6, 8.5), F(0, 2.2, 0), { fov: 50 }], anim: 'present' } }); }, { keepCamera: true });
      await shape(g, 'waffle', { text: 'What does Donkey see?', look: { visCol: '#c090ff' } });
      await scene(g, async () => {
        await talk(g, 'fire.2', { 2: { cam: 'keep', anim: 'cheer_once' } }); ctl(g, { vis: null, fireCol: '' });
        await talk(g, 'fire.3', { 3: { cam: 'medium', to: shrek } }); flare(g, merlin, '#8040ff');
      });
      await shape(g, 'pram', { text: 'What does Shrek see?', look: { visCol: '#b080ff' } });
      await scene(g, async () => { await Q.pause(g, 1.2); Q.frame(g, shrek, 'close', { push: 0.15 }); shrek.emote('fear'); g.sfx('heartbeat'); await Q.pause(g, 1); });
      shot(g, F(-5, 2.2, 4), F(-0.5, 2.4, -0.5), { fov: 50 });
      await g.game('mash', { text: 'Blow it away before anyone notices!', label: 'Blow', count: 14, sfx: 'wind_gust', quiet: true, onTick: (g, s) => { ctl(g, { form: 1 - s.v, visAt: F(s.v * 2, 3.4 + s.v, 0) }); }, onStep: (g, i) => { if (i % 5 === 0) shrek.boing(0.3); } });
      ctl(g, { vis: null, fireCol: '' }); shrek.emote('neutral');
      // A hasty cover story.
      await shape(g, 'unicorn', { text: 'Quick, think of something else', label: 'Improvise', fill: 2.5, look: { visCol: '#f0a0e0' } });
      await scene(g, async () => {
        await talk(g, 'pram', { 1: { cam: 'close', anim: 'shrug' }, 2: { cam: 'medium', pre: () => ctl(g, { vis: null }) }, 3: { cam: 'close', anim: 'sigh' },
          4: { shot: [F(-0.8, 2.3, 5.4), F(0.7, 1.0, -1.0), { fov: 44, also: merlin }], pre: async () => { await Q.go(merlin, Q.rel(g, artie, 0.6, -0.9)); }, with: async () => { await g.wait(0.5); Q.bonk(g, artie, { clip: 'hit' }); merlin.anim('slap'); } } });
        Q.go(merlin, 'seat5');
      });
    } },

    { id: 'birds', title: 'Two birds in a nest', film: [2800, 2836], set: 'q-wilds', stage: NIGHT, async run(g) {
      const { shrek, artie, donkey, puss, merlin } = circle(g);
      g.control('none'); g.music('mystic', { level: 0.6 });
      const drum = thing(g, 'wilds/framedrum', merlin.at(0.05, 0.7, 0.4), { data: { rot: [0.6, 0, 0.15], s: 0.75 } }); drum.rot[1] = merlin.yaw;
      flare(g, merlin, '#3060ff'); see(g, 'spiral', 0.2); merlin.pose('play_drum');
      shot(g, F(1.5, 1.5, 0.6), F(0.05, 0.95, -2.9), { fov: 40, subject: merlin });
      await g.game('rhythm', { text: "Keep Merlin's drum beating", label: 'Drum', bpm: 84, beats: 14, pattern: [1, 0, 1, 1, 1, 0, 1, 0], quiet: true,
        onStep: (g, i, ok) => { if (ok) { g.sfx('thud', { vol: 0.6, rate: 0.8 + (i % 2) * 0.2 }); ctl(g, { fire: 1.5, form: 0.2 + i / 20 }); g.after(0.2, () => ctl(g, { fire: 1 })); } } });
      await shape(g, 'nest', { text: 'Help Artie see what is in the smoke' });
      await scene(g, async () => {
        await talk(g, span(g, 'birds', 1, 2), { 1: { shot: [F(1, 2.4, 7), F(0.5, 2.6, 0), { fov: 48, to: F(0.5, 2.6, 5.5) }] }, 2: { cam: 'medium' } });
        see(g, 'bird', 1); wide(g);
        g.tween(4, u => ctl(g, { visAt: F(u * 3, 3.4 + u * 2.5, 0), form: 1 - u * 0.6 }));
        await talk(g, 'birds.3', { 3: { cam: 'keep' } });
      });
      // Try to keep the chick aloft. It cannot be saved, only watched.
      see(g, 'chick', 1, { visSize: 1.1 }); wide(g); chat(g, 'birds.4'); g.intensity(0.9);
      await sustain(g, { text: 'Will the little bird to keep flying', label: 'Flap', dur: 5, sfx: 'wings', good: 'Up!', quiet: true, hint: 'Tap {attack} to keep the chick in the air',
        onTick: (g, s) => ctl(g, { visAt: F(Math.sin(s.t * 3) * 0.3, 2.2 + s.v * 2 - s.fill * 0.6, 0), form: 1 - s.fill * 0.5 }) });
      await Q.spoken(g);
      merlin.pose('idle'); drum.remove(); g.music('none', { fade: 1.5 });
      await g.tween(g.dur(1.2, 0.1), u => ctl(g, { visAt: F(0, 2.6 - u * 1.6, 0), form: 0.5 - u * 0.5 })); ctl(g, { vis: null, fireCol: '' });
      await scene(g, async () => {
        Q.lookAll([shrek, donkey, puss, merlin], artie); shrek.emote('surprise'); donkey.emote('surprise');
        g.cam.frameAll([shrek, donkey, puss, merlin], { yaw: 0.3, dur: 2 }); await Q.pause(g, 1.6);
        await talk(g, 'after', { 1: { cam: 'medium', to: artie, side: -1, anim: 'scratch' }, 2: { cam: 'close', anim: 'shrug', post: () => { Q.stand(artie); Q.go(artie, 'nook'); } } });
        Q.go(merlin, 'door'); await Q.pause(g, 1.5);
      });
    } },

    { id: 'nudge', title: 'Go talk to him', film: [2836, 2872], set: 'q-wilds', stage: NIGHT, async run(g) {
      const shrek = g.hero('shrek', 'seat1', { walkOnly: true, speed: 1.3 });
      const artie = Q.sit(g.spawn('artie', 'nook'), 0, 'sit_floor'), donkey = g.spawn('donkey', 'seat3'), puss = g.spawn('puss', 'seat4');
      const merlin = g.spawn('merlin', [0, 16, -80.8, 0], { visible: false });
      g.music('tender', { level: 0.3 });
      // a smaller fire by the log
      const small = [9.4, 16, -65.6]; thing(g, 'campfire', small, { v: { light: 0 } }); g.emit('fire', { pos: up(small, 0.2), scale: 0.6 });
      shrek.place([...F(-3.2, 0, 1.6), 0.9]); donkey.place([...F(-1.6, 0, -0.6), 0]);
      await scene(g, async () => { await Q.go(donkey, [...F(-1.7, 0, 2.4), -2.1]); donkey.turn(shrek); shrek.turn(donkey); await talk(g, 'nudge', { 1: { shot: [F(-2.2, 1.6, 6.6), F(-2.5, 1.2, 2), { fov: 45 }], from: shrek, anim: 'shove' } }); shrek.anim('sigh'); });
      await g.reach([8, -64.5], { text: 'Go and talk to Artie', r: 2 });
      await scene(g, async () => {
        shrek.turn(artie); await talk(g, 'mood.1', { 1: { cam: 'medium', to: artie, anim: 'scratch' } });
        g.music('party', { level: 1, fade: 0.1 }); ctl(g, { lamp: 6 });
        g.prop('hutdoor').to({ state: 0.6 }, 0.4); merlin.show(true); merlin.place([0, 16, -79.6, 0.5]); merlin.pose('dance');
        Q.lookAll([shrek, artie, donkey, puss], merlin);
        await talk(g, 'mood.2', { 2: { shot: [[4, 17.8, -72], [0.5, 17.2, -79.6], { fov: 40 }] } });
      });
      g.fx('music_notes', { pos: [1.4, 18, -79] });
      await Q.act(g, [1.4, -78.2], 'Switch off the music', { text: "Switch off Merlin's mood music", anim: 'use', r: 2.5 });
      g.sfx('record_scratch'); g.music('none', { fade: 0.1 }); ctl(g, { lamp: 0.5 });
      await scene(g, async () => {
        shot(g, [3.5, 17.6, -75.5], [0.3, 17.2, -79.6], { fov: 42 });
        merlin.pose('idle'); merlin.emote('sheepish'); await merlin.anim('shrug');
        await Q.go(merlin, [0, 16, -81, 0], { direct: true }); merlin.show(false); g.sfx('door_close'); await g.prop('hutdoor').to({ state: 0 }, 0.5);
      });
    } },

    { id: 'talk', title: 'Heart to heart', film: [2872, 2974], set: 'q-wilds', stage: NIGHT, async run(g) {
      // The pair sit together at the main fire.
      const A = (a, r) => [...F(Math.sin(a) * r, 0, Math.cos(a) * r), a + Math.PI];
      const shrek = Q.sit(g.hero('shrek', A(Math.PI + 0.5, 2.8)), 0, 'sit_floor'), artie = Q.sit(g.spawn('artie', A(Math.PI - 0.5, 2.7)), 0, 'sit_floor');
      shrek.turn(artie, true); artie.turn(shrek, true); shrek.yaw -= 0.6; artie.yaw += 0.6;
      const donkey = Q.lie(g.spawn('donkey', A(-1.5, 4.2))), puss = Q.lie(g.spawn('puss', A(-1.1, 4)));
      donkey.emote('sleep'); puss.emote('sleep');
      g.control('none'); g.music('tender', { level: 0.5 });
      const two = [F(3.3, 1.5, 0.2), F(-0.1, 0.85, -2.5), { fov: 42, tall: 1.7 }];
      const stick = thing(g, 'marshmallow', artie.at(0.3, 0.35, 0.3)); stick.rot[1] = Q.yawTo(artie.pos, FIRE);
      await scene(g, async () => {
        await talk(g, 'talk', { 1: { shot: two, to: artie } });
        await Q.win(g, 1, { side: 1, yesAnim: 'sigh' });
        await talk(g, 'dad', { 1: { cam: 'close', to: shrek, push: 0.1 } });
      }, { keepCamera: true });
      // Poke the embers while the silence settles.
      shot(g, F(2.6, 2.2, 3.4), F(0, 0.6, -1.2), { fov: 45, tall: 1.5 });
      await sustain(g, { text: 'Tend the fire while you find the words', label: 'Warmth', dur: 3.5, half: 0.22, wander: false, sfx: 'fire_ignite', quiet: true, hint: 'Tap {attack} gently to keep the fire warm', onTick: (g, s) => ctl(g, { fire: 0.5 + s.v }), onPuff: () => g.fx('sparks', { pos: F(0, 0.5, 0), scale: 0.4 }) });
      ctl(g, { fire: 1 });
      await scene(g, async () => {
        await Q.win(g, 2, { ask: null, who: artie, side: 1 });
        await talk(g, 'worse', { 1: { cam: 'medium' }, 2: { cam: 'medium', anim: 'present' }, 3: { cam: 'close', anim: 'laugh', react: [[shrek, 'laugh', 'laugh', 0.3]] } });
      }, { keepCamera: true });
      // Toast a marshmallow together.
      stick.remove(); const mine = thing(g, 'marshmallow', shrek.at(-0.3, 0.5, 0.4)); mine.rot[1] = Q.yawTo(shrek.pos, FIRE);
      shot(g, F(2.2, 2, 2.6), F(-0.6, 0.7, -1.3), { fov: 45, tall: 1.5 });
      await sustain(g, { text: 'Toast a marshmallow for Artie', label: 'Golden brown', dur: 4, sfx: 'sizzle', good: 'Toasty!', quiet: true, hint: 'Tap {attack} to hold it at just the right height', onTick: (g, s) => { mine.rot[0] = 0.3 - s.v * 0.5; } });
      mine.remove(); g.fx('sparkle', { pos: artie.chest });
      await scene(g, async () => {
        artie.anim('eat');
        await talk(g, 'lesson', { 1: { shot: two }, 2: { cam: 'close', push: 0.12 } });
        await talk(g, 'end', { 1: { cam: 'medium' }, 2: { cam: 'close', anim: 'nod' }, 3: { cam: 'close', anim: 'disgusted', with: () => { g.fx('sparks', { pos: F(0, 0.5, 0) }); } }, 4: { cam: 'close', anim: 'sigh' } });
        g.cam.shot({ pos: F(2, 2.2, 4.5), look: F(0, 1, -1.5), fov: 50, to: { pos: F(5, 11, 12), look: F(0, 0, -1) }, dur: 6, aperture: 0 });
        await Q.pause(g, 4); await Q.outro(g, 1.5);
      });
    } },
  ],
};
