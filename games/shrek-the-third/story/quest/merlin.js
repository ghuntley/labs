// 14. Merlin's Retreat
import lines from './lines/merlin.js';
import * as Q from './play/lib.js';
import { charge, timing } from './play/games.js';
import { TRAIL, HUT, DUSK } from './sets/wilds.js';
const { ctl, talk, scene, shot, chat, span, thing, up } = Q;

const along = (u, side = 0) => { const p = TRAIL.at(u); return [p[0] + Math.cos(p[3]) * side, p[2] - Math.sin(p[3]) * side]; };
const G = (x, z, yaw = 0) => [x, 16, z, yaw];
const BOX = [HUT[0] + 1.4, 17.6, HUT[2] + 1];

function camp(g, o = {}) {
  const shrek = g.hero('shrek', o.shrek || G(-1.2, -74.5, Q.N + 0.3));
  const artie = g.spawn('artie', o.artie || G(1.6, -75.2, Q.N - 0.4));
  const merlin = g.spawn('merlin', o.merlin || G(0.2, -78, 0));
  const donkey = g.spawn('donkey', o.donkey || G(-3.6, -72.5, Q.N + 0.5));
  const puss = g.spawn('puss', o.puss || G(-2.4, -71.8, Q.N + 0.3));
  return { shrek, artie, merlin, donkey, puss };
}
const openDoor = (g, on = true) => { g.sfx(on ? 'door_open' : 'door_close', { at: HUT }); return g.prop('hutdoor').to({ state: on ? 1 : 0 }, 0.6); };

export default {
  id: 'merlin', lines, sets: ['q-wilds'], cast: ['shrek', 'artie', 'merlin', 'donkey', 'puss'], fx: ['zap', 'leaves', 'magic_burst'],
  beats: [
    { id: 'trail', title: 'Talking his language', film: [2590, 2630], set: 'q-wilds', async run(g) {
      const shrek = g.hero('shrek', 'trailhead', { cam: { dist: 6.5 } });
      const { donkey, puss } = Q.party(g, shrek);
      const artie = g.spawn('artie', TRAIL.at(0.1));
      g.music('woods');
      await Q.opening(g, 'intro.1', up(TRAIL.at(0.035), 2.3, 2.2, 0), up(TRAIL.at(0.12), 2.2), up(TRAIL.at(0.055), 2.1, 1.8, 0), { fov: 40, look2: up(TRAIL.at(0.13), 2.0) });
      Q.trail(g, [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95].map(u => along(u)), 3);
      Q.smashables(g, [along(0.22, 2.6), along(0.48, -2.6), along(0.7, 2.6)], ['leafpile', 'pot']);
      g.secret('lookout', along(0.36, -9));
      Q.extra(g, along(0.45, 3.2), 'Admire the cairn', async () => { g.sfx('chime'); g.toast('Someone stacked these very calmly.', 2.5); });

      // Leg one: keep pace and try out the slang.
      const legs = [[0.1, 0.3], [0.3, 0.5], [0.5, 0.68]];
      for (const [i, [a, b]] of legs.entries()) {
        const path = [0.25, 0.5, 0.75, 1].map(k => TRAIL.at(a + (b - a) * k));
        await g.game('chase', { target: artie, path, speed: 4.6, r: 7, text: i ? 'Keep up with Artie' : 'Follow Artie up the trail', quiet: true, lose: 28 });
        artie.turn(shrek); shrek.turn(artie);
        await Q.mustQte(g, ['Be groovy', 'Zing zang!', 'Talk to the hand'][i], { action: 'use' });
        shrek.anim(['thumbs_up', 'celebrate', 'present'][i]); g.sfx(['kazoo', 'slide_up', 'rimshot'][i], { vol: 0.5 });
        chat(g, `slang.${i + 1}`); artie.anim(i === 2 ? 'facepalm' : 'disgusted'); donkey.look(puss); puss.look(donkey);
        await Q.pause(g, 1.2); donkey.look(null); puss.look(null);
      }
      await Q.spoken(g);
      // The branch gag.
      await scene(g, async () => {
        const p = TRAIL.at(0.72); Q.arrange(g, { artie: TRAIL.at(0.75), shrek: TRAIL.at(0.71) });
        const br = thing(g, 'branch', [p[0], p[1], p[2], p[3]]); br.rot[1] = p[3] + 1.2;
        shot(g, Q.local(p, p[3], 5, 2.2, 1), up(p, 1.6), { fov: 45 });
        artie.run(TRAIL.at(0.8)); await br.to({ yaw: p[3] - 0.6 }, 0.18);
        Q.bonk(g, shrek, { stars: true }); g.fx('leaves', { pos: shrek.top, color: '#d0601e' }); g.shake(0.4);
        await Q.pause(g, 1); br.remove();
      });
      g.intensity(0.9);
      await g.game('chase', { target: artie, path: [0.85, 0.92, 1].map(u => TRAIL.at(u)).concat(['gate']), speed: 6.2, r: 9, text: 'Catch up with Artie!', label: 'Keeping up' });
    } },

    { id: 'door', title: 'The circle of calm', film: [2630, 2686], set: 'q-wilds', async run(g) {
      const { shrek, artie, merlin, donkey, puss } = camp(g, { shrek: 'gate', artie: G(0, -70, Q.N), donkey: G(-3.5, -46, Q.N), puss: G(-0.8, -46.5, Q.N) });
      merlin.show(false); g.music('mystic');
      Q.heel([donkey, puss], shrek);
      artie.run(G(0, -78.8, Q.N));
      g.coinRing(G(0, -60), 5, 10);
      await g.reach(G(0, -70), { text: 'Follow Artie to the stone hut', r: 3 });
      await scene(g, async () => {
        Q.gather(g, [donkey, puss]); Q.arrange(g, { artie: G(0.3, -78.8, Q.N), shrek: G(-1.5, -73.5, Q.N), donkey: G(-3.5, -73, Q.N + 0.3), puss: G(1.5, -73, Q.N) });
        shot(g, [3.5, 18, -74], [0, 17.4, -79.5], { fov: 45 });
        for (let i = 0; i < 3; i++) { artie.anim('jab'); g.sfx('knock', { at: HUT, delay: i * 0.2 }); }
        await talk(g, 'door', { 1: { cam: 'keep', post: () => Q.go(artie, G(2, -75.5, Q.N - 0.4), { run: true }) } });
        g.sfx('magic', { at: BOX }); g.fx('magic_burst', { pos: BOX, color: '#60ffc0' }); g.flash(0.4, [0.5, 1, 0.8]);
        ctl(g, { vis: 'face', visAt: [0, 20.4, -77.5], visFrom: BOX, visSize: 2, visCol: '#50e0a0', lamp: 4 });
        Q.startle(g, [donkey, puss, shrek, artie]); donkey.pose('cower');
        shot(g, [0.4, 17.0, -70.5], [-0.3, 19.4, -78], { fov: 52, to: [0.2, 17.1, -71.8], dur: 6 });
        await g.say('vision.1');
        g.sfx('fizzle'); g.sfx('zap'); g.fx('sparks', { pos: BOX }); ctl(g, { vis: null, lamp: 0.3 });
        await Q.pause(g, 0.8); donkey.pose('idle');
        await openDoor(g); merlin.place(G(0, -80.8, 0)); merlin.show(true);
        shot(g, [1.8, 17.5, -75], [0, 17.2, -79.5], { fov: 42 });
        await Q.go(merlin, G(0.3, -78.6, 0.6), { direct: true });
        await talk(g, 'out', { 1: { cam: 'medium', front: true, anim: 'shrug' }, 2: { shot: [[1.2, 17.25, -76.3], [0.6, 17.15, -78.8], { fov: 38, subject: merlin }], pre: async () => { merlin.turn(BOX, true); await merlin.anim('jab'); g.fx('zap', { pos: merlin.top }); g.fx('sparks', { pos: BOX }); g.sfx('zap'); g.flash(0.5, [0.6, 0.9, 1]); merlin.effect('soot', 0.6); merlin.turn(0); ctl(g, { lamp: 1 }); }, anim: 'stagger' } });
        merlin.effect('soot', 0);
      });
      await Q.act(g, merlin, 'Ask the wizard for help', { text: 'Approach the wizard', r: 3, anim: 'wave' });
      await scene(g, async () => {
        Q.arrange(g, { shrek: G(-1.2, -76, Q.N + 0.3), artie: G(1.6, -76.4, Q.N - 0.6) });
        await talk(g, 'know', { 1: { cam: 'close', to: merlin, anim: 'gasp', angle: 0.9 }, 2: { cam: 'medium', to: artie, anim: 'shrug' }, 3: { cam: 'medium', to: shrek, anim: 'scratch' }, 4: { cam: 'medium', to: shrek, anim: 'present', with: async () => { await g.wait(2); merlin.anim('slap'); g.sfx('slap'); } } });
      });
    } },

    { id: 'chores', title: 'Tidy the sanctuary', film: [2686, 2700], set: 'q-wilds', async run(g) {
      const { shrek, artie, merlin, donkey, puss } = camp(g);
      g.music('mischief', { level: 0.5 }); artie.pose('arms_crossed');
      await scene(g, async () => {
        const dish = thing(g, 'wilds/casserole', merlin.at(0, 0.9, 0.4), { data: { s: 1.3 } });
        await talk(g, 'snack', { 1: { cam: 'medium', anim: 'present', to: shrek, post: () => { merlin.anim('eat'); g.sfx('crumble', { vol: 0.5 }); g.fx('crumbs', { pos: merlin.eye }); } }, 2: { cam: 'close', anim: 'disgusted' } });
        dish.remove();
        await talk(g, 'chores', { 1: { cam: 'full', anim: 'beckon' } });
      });
      Q.fidget(g, [merlin, donkey, puss], ['yawn', 'look_around', 'scratch', 'sniff']);
      Q.smashables(g, [[-13, -58], [13, -59], [5, -50]], ['leafpile', 'pot', 'leafpile']);
      g.coinLine(G(-6, -70), G(-9, -58), 6); g.coinLine(G(6, -70), G(10, -56), 6);
      Q.extra(g, 'scopeAt', "Look through Merlin's telescope", async () => { g.screen({ kind: 'scope' }); shot(g, [12, 19, -53], [16, 4, 104], { fov: 14, lift: 0, aperture: 0 }); g.control('none'); await Q.pause(g, 2.5); g.screen(null); g.control('walk'); Q.unfollow(g); g.toast('Yep. Still wrecked.', 2); });
      Q.extra(g, donkey, 'Check on Donkey', async () => { donkey.anim('sniff_ground'); g.toast('Donkey is considering the pebble casserole.', 2.5); });
      Q.extra(g, artie, 'Try Artie again', async () => { artie.anim('sigh'); g.sfx('raspberry', { vol: 0.3 }); g.toast('He is not in the mood.', 2); });

      const chores = {
        stew: { at: 'cauldronAt', label: 'Stir the stew' }, gong: { at: 'gongAt', label: 'Sound the gong' },
        garden: { at: 'gardenAt', label: 'Rake the sand garden' }, shrooms: { at: 'chimeAt', label: 'Gather glowing toadstools' },
      };
      await g.useAll(chores, { text: "Help tidy Merlin's sanctuary", count: 'Chores', each: async k => {
        shrek.turn(chores[k].at, true);
        if (k === 'stew') { const pot = [-5.2, 17, -76.5]; shrek.place('cauldronAt'); shot(g, [-7.5, 18.8, -72.5], pot, { fov: 45, also: shrek }); shrek.pose('stir');
          await g.game('mash', { text: 'Stir the stew', label: 'Stir', count: 16, sfx: 'bubble', onStep: (g, i) => { if (i % 4 === 0) g.fx('goo', { pos: pot, color: '#90c040' }); } }); shrek.pose('idle'); g.fx('stink', { pos: pot }); }
        if (k === 'gong') { shrek.place('gongAt'); shot(g, [9, 18.2, -72], [6.2, 17.2, -75.5], { fov: 45, also: shrek });
          await charge(g, { text: 'Sound the gong. Gently.', label: 'Gong', good: 'BONNNG!', onStep: (g, i, ok) => { if (ok) { shrek.anim('hook'); g.sfx('gong'); g.fx('shockwave', { pos: [6.5, 17.2, -76] }); g.fx('birds_burst', { pos: [8, 22, -80] }); g.shake(0.4); Q.startle(g, [donkey, puss, artie]); } } }); }
        if (k === 'garden') { shot(g, [-7.5, 20, -58.5], [-11, 16, -55], { fov: 45 }); shrek.pose('scrub');
          await g.game('rhythm', { text: 'Rake in calm, even strokes', label: 'Rake', bpm: 90, beats: 10, pattern: [1, 0, 1, 0, 1, 1, 1, 0], onStep: (g, i, ok) => { g.fx('dust', { pos: [-11, 16.1, -55], scale: ok ? 0.6 : 1.5 }); g.sfx('scrub', { vol: 0.4 }); } }); shrek.pose('idle'); }
        if (k === 'shrooms') await Q.gatherAll(g, 'toadstool', [[-13, -70], [-6, -80], [7, -80], [14, -68], [-14, -62]], { kind: 'gourd', text: 'Gather glowing toadstools', label: 'Toadstools' });
        Q.unfollow(g); merlin.anim('cheer_once');
      } });
    } },

    { id: 'argue', title: 'Nice Shrek', film: [2700, 2736], set: 'q-wilds', async run(g) {
      const { shrek, artie, merlin } = camp(g, { shrek: G(-1.3, -75, 1.2), artie: G(1.5, -75, -1.2), merlin: G(0, -77.8, 0) });
      g.music('mischief', { level: 0.4 });
      await scene(g, async () => {
        await talk(g, span(g, 'argue', 1, 4), { 1: { cam: 'medium', to: merlin, turn: true }, 2: { cam: 'medium', to: shrek, turn: true, with: () => shrek.turn(artie) }, 3: { cam: 'ots', anim: 'point' }, 4: { cam: 'close', anim: 'shrug' } });
      });
      // Hold your temper. It will not hold.
      shot(g, [0, 17.8, -70.5], [0, 17.4, -75], { fov: 45 });
      shrek.emote('angry'); artie.pose('arms_crossed');
      await g.game('balance', { text: 'Keep your temper in check', label: 'Patience', dur: 7, drift: 0.9, quiet: true, hint: 'Breathe. Use {move} to stay calm',
        onTick: (g, s) => { g.grade({ vignette: s.prog * 0.5 }); },
        onStep: (g, i, ok) => { if (ok) shrek.anim('sigh'); else { g.fx('anger', { pos: shrek.top, actor: shrek }); g.sfx('growl', { vol: 0.4 }); artie.anim('taunt'); } } });
      g.grade({ vignette: 0 });
      await scene(g, async () => {
        await talk(g, span(g, 'argue', 5), { 5: { cam: 'low', push: 0.12 }, 6: { cam: 'close' }, 7: { cam: 'close', anim: 'sigh' }, 8: { cam: 'medium', anim: 'point' },
          9: { cam: 'full', anim: 'roar', with: async () => { await g.wait(2.5); shrek.turn(merlin); } } });
      });
    } },

    { id: 'therapy', title: 'Screaming therapy', film: [2736, 2765], set: 'q-wilds', async run(g) {
      const { shrek, artie, merlin, donkey, puss } = camp(g, { shrek: G(-1.2, -75.5, Q.N + 0.5), artie: G(2, -75, Q.N - 0.6), merlin: G(0.2, -77.8, 0) });
      await scene(g, async () => {
        await talk(g, span(g, 'refuse', 1, 5), { 1: { cam: 'medium', to: shrek, anim: 'shake_head' }, 2: { cam: 'ots', anim: 'shrug' }, 3: { cam: 'low', anim: 'cast_spell', with: () => g.fx('sparkle', { pos: merlin.top }) }, 4: { cam: 'close' }, 5: { cam: 'close', anim: 'cheer_once', push: 0.15 } });
      });
      shot(g, [2.5, 17.6, -72], [0, 17.3, -77], { fov: 48 });
      merlin.pose('cheer'); g.music('chaos', { level: 0.5 });
      await timing(g, { text: 'Stop Merlin before the screaming starts', label: 'Hush him', rounds: 2, speed: 1.1, good: 'Mmf!', bad: 'AAAAH!', quiet: true,
        onStep: (g, i, ok) => { if (ok) { shrek.anim('grab'); merlin.anim('recoil'); g.sfx('squeaky'); } else { merlin.anim('roar'); g.fx('roar', { pos: merlin.eye, scale: 0.6 }); g.sfx('scream', { vol: 0.5 }); g.shake(0.3); Q.startle(g, [donkey, puss]); } } });
      merlin.pose('idle'); g.music('none', { fade: 1 });
      await scene(g, async () => {
        await talk(g, 'refuse.6', { 6: { cam: 'close', anim: 'facepalm' } });
        merlin.anim('celebrate'); g.look('dusk', DUSK, 4);
        shot(g, [6, 19, -66], [0, 17, -76], { fov: 50, to: [9, 22, -60], dur: 4 });
        Q.go(merlin, G(0, -63, 0)); await Q.pause(g, 2.5); await Q.outro(g);
      });
    } },
  ],
};
