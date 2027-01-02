// 18. Side Effects
import lines from './lines/body-swap.js';
import * as Q from './play/lib.js';
import { carry, sustain } from './play/games.js';
import { LANE } from './sets/orchard.js';
const { ctl, talk, scene, shot, chat, span, thing, up } = Q;

const G = (x, z, yaw = 0) => [x, 16, z, yaw];
const AM = { variant: 'morning' };
const RING = G(2, -58.5);

function friends(g) {
  return { shrek: g.spawn('shrek', G(-2.2, -58.5, -2)), donkey: g.spawn('donkey', G(1.5, -63.5, -1.6)), puss: g.spawn('puss', G(-0.6, -63, -1.7)) };
}

export default {
  id: 'body-swap', lines, sets: ['q-wilds', 'q-cave', 'q-orchard'], cast: ['artie', 'merlin', 'shrek', 'donkey', 'puss', 'donkey:swapped', 'puss:swapped'], fx: ['magic_burst', 'zap', 'lightning'],
  beats: [
    { id: 'meditate', title: 'A gentle bumblebee', film: [3266, 3334], set: 'q-wilds', stage: AM, async run(g) {
      const artie = g.hero('artie', G(6, -54, -2));
      const { shrek, donkey, puss } = friends(g);
      const merlin = Q.sit(g.spawn('merlin', 'meditate'), 0.15, 'meditate'); merlin.emote('sleep');
      g.music('woods', { level: 0.4 });
      await Q.opening(g, 'intro.1', [-1.5, 17.3, -63.8], [-7, 17.4, -66.2], [-3.6, 17.0, -64.6], { fov: 38, look2: [-7, 16.9, -66] });
      g.coinLine(G(4, -56), G(-4, -63), 6);
      Q.smashables(g, [[10, -60], [-10, -52], [8, -70]], ['pot', 'leafpile', 'barrel']);
      Q.extra(g, donkey, 'Check on Donkey', async () => { donkey.anim('bray'); g.sfx('bray', { vol: 0.5 }); g.toast('Donkey is pacing. Loudly.', 2); });
      Q.extra(g, puss, 'Check on Puss', async () => { puss.anim('draw'); g.sfx('sword_draw', { vol: 0.5 }); });
      await g.use(merlin, 'Interrupt Merlin', { text: 'Ask Merlin for help', r: 2.8 });
      await scene(g, async () => {
        artie.place(Q.rel(g, merlin, 0, 2.2, Math.PI));
        await talk(g, 'meditate', { 1: { cam: 'close', front: true, look: false }, 2: { cam: 'medium', to: merlin, anim: 'plead' }, 3: { cam: 'close', to: artie, pre: () => { merlin.emote('neutral'); Q.stand(merlin); } } });
        await Q.persuade(g, merlin, [
          { n: 1, onYes: () => { artie.pose('cry'); g.fx('tears', { pos: artie.eye }); } },
          { n: 2, before: async () => { artie.pose('idle'); Q.go(shrek, G(-2.6, -59.6, -2.4)); await Q.go(merlin, G(-6, -62.5, 1.3)); await Q.go(artie, G(-4, -62.2)); Q.face(artie, merlin); }, onYes: () => { artie.pose('beg'); g.fx('tears', { pos: artie.eye }); } },
        ], { label: 'Melting Merlin' });
        artie.pose('idle');
        await talk(g, 'cave', { 1: { cam: 'medium', anim: 'sigh', post: () => { Q.go(merlin, 'door', { speed: 2.5 }); } }, 2: { cam: 'close', front: true, anim: 'thumbs_up' }, 3: { cam: 'medium', to: artie, pre: async () => { await Q.go(shrek, G(-2.4, -63.2), { timeout: 2 }); Q.face(shrek, artie); }, anim: 'laugh' } });
      });
      g.toast('Merlin has been in there a while...', 3);
      g.prop('hutdoor').to({ state: 1 }, 0.5); merlin.remove();
      await g.reach('door', { text: 'Go and help Merlin find his spellbook', r: 2 });
    } },

    { id: 'cave', title: "Merlin's cave", film: [3334, 3346], set: 'q-cave', async run(g) {
      const artie = g.hero('artie', [0, 0, 9, Q.N], { cam: { dist: 3.6 } });
      const merlin = g.spawn('merlin', [-1.5, 0, 4, 0.5]);
      g.music('mystic', { level: 0.5 });
      g.secret('geode', [-0.5, 0, -28.5]);
      g.coinLine([0, 0, 4], [-1.5, 0, -2], 5); g.coinLine([0, 0, -14], [3, 0, -19], 5);
      Q.smashables(g, [[3, 0, 3], [-6, 0, -12], [8.5, 0, -20.5], [1, 0, -24]], ['urn', 'crate', 'pot', 'urn']);
      Q.extra(g, merlin, 'Ask where the book is', async () => { merlin.anim('shrug'); g.toast('"Under something. Or inside something. Possibly beside."', 3.5); });
      Q.extra(g, [-3.4, 0, 6], 'Inspect the bed', async () => { g.sfx('snore', { vol: 0.5 }); g.toast('The pillow is embroidered "Do Not Disturb My Aura".', 3); });
      Q.extra(g, [0.6, 0, -9], 'Peer into the pool', async () => { g.fx('ripple', { pos: [2.5, 0.4, -9] }); g.sfx('drip'); g.toast('Your reflection winks. You did not wink.', 3); });
      Q.extra(g, [4.4, 0, 5], 'Read the spines', async () => Q.note(g, 'Shelf of retired magic', 'Hexes for Exes\nCalm in 400 Easy Steps\nSide Effects, Vol. XII'));

      const cols = ['#ff80c0', '#50d0ff', '#70ffa0'];
      await Q.gatherAll(g, 'crystal', ['spot1', 'spot2', 'spot3', 'spot5', 'spot6', 'spot7'], { kind: 'gourd', v: { col: '#ffd070' }, text: 'Find six glowstones to wake the altar', label: 'Glowstones', onStep: () => g.sfx('sparkle', { vol: 0.5 }) });
      const runes = ['rune1', 'rune2', 'rune3'].map((m, i) => thing(g, 'crystal', m, { v: { col: cols[i] }, data: { s: 2.2 } }));
      await Q.act(g, [-3, 0, -6.2], 'Wake the cauldron', { text: 'Drop the glowstones in the cauldron', anim: 'give' });
      g.fx('magic_burst', { pos: [-3, 1.6, -8], color: '#60e0a0' }); g.sfx('spell_cast');
      shot(g, [-2.5, 4.6, -2.5], [-3, 0.5, -9.5], { fov: 70, aperture: 0, tall: 1 });
      const order = ['attack', 'jump', 'heavy', 'jump', 'attack', 'heavy'], idx = { attack: 0, jump: 1, heavy: 2 };
      await g.game('sequence', { text: 'Repeat the rune pattern', show: true, rounds: 2, steps: order, labels: { attack: 'Rose', jump: 'Sky', heavy: 'Moss' },
        onStep: (g, i, ok) => { if (ok) { const p = runes[idx[order[i]]]; g.fx('sparkle', { pos: up(p.pos, 1), color: cols[idx[order[i]]], scale: 1.5 }); } else g.fx('smoke_puff', { pos: [-3, 1.5, -8] }); } });
      Q.unfollow(g);
      const book = thing(g, 'tome', [4, 1.2, -28], { data: { s: 1.4, spin: 1.5, bob: 0.1 } }); g.emit('magic_aura', { pos: [4, 1.3, -28] });
      g.sfx('chime');
      await Q.act(g, 'altar', 'Take the spellbook', { text: 'Take the spellbook from the altar', anim: 'take', r: 2.5 });
      book.remove(); artie.hold('book'); g.fx('magic_burst', { pos: artie.chest }); g.sfx('magic');
      merlin.place([1, 0, 8, Q.N]);
      await g.use(merlin, 'Hand over the spellbook', { text: 'Bring the spellbook to Merlin', anim: 'give', r: 2.6 });
      artie.hold(null); merlin.hold('book'); merlin.anim('cheer_once'); await Q.pause(g, 0.8);
    } },

    { id: 'spell', title: 'Side effects', film: [3346, 3386], set: 'q-wilds', stage: AM, async run(g) {
      const artie = g.hero('artie', G(2, -57.5, Q.N));
      const shrek = g.spawn('shrek', G(0.6, -58, 2.8)), donkey = g.spawn('donkey', G(3.8, -59, -2.8)), puss = g.spawn('puss', G(2.6, -60.4, -2.9));
      const merlin = g.spawn('merlin', G(2, -64.5, 0), { held: 'book' });
      const rock = thing(g, 'boulder', G(6.5, -60));
      g.music('mystic', { level: 0.6 }); g.control('none');
      await scene(g, async () => {
        await talk(g, span(g, 'warn', 1, 3), { 1: { cam: 'medium', to: shrek }, 2: { cam: 'close', to: merlin, anim: 'startle' }, 3: { cam: 'medium', anim: 'shrug' } });
        shot(g, [9.5, 17.6, -54.5], [4.2, 17.2, -61], { fov: 46 });
        merlin.anim('cast_spell'); await Q.pause(g, 0.5); g.fx('magic_bolt', { pos: merlin.chest, to: up(rock.pos, 0.6) }); g.fx('lightning', { pos: rock.pos }); g.sfx('zap'); g.sfx('explosion', { vol: 0.6 });
        rock.remove(); g.fx('debris', { pos: up(rock.pos, 0.5), scale: 2 }); g.shake(0.5); Q.startle(g, [donkey, puss]); donkey.effect('soot', 0.7); await Q.pause(g, 1);
        await talk(g, span(g, 'warn', 4), { 4: { cam: 'close', anim: 'scratch' }, 5: { cam: 'medium', to: shrek }, 6: { cam: 'medium', to: artie, anim: 'nod' } });
        donkey.effect('soot', 0);
      });
      ctl(g, { vortex: 0.2, vortexAt: RING });
      g.cam.orbit(RING, { abs: true, from: 0.6, to: 1.6, radius: 9, height: 3, up: 1.8, dur: 14 });
      chat(g, 'spell.1'); merlin.pose('cheer');
      await sustain(g, { text: 'Hold the spell steady', label: 'Magic', dur: 6, sfx: 'sparkle', good: 'Zap!', hint: 'Tap {attack} to keep the magic in the green',
        onTick: (g, s) => { ctl(g, { vortex: 0.3 + s.fill * 1.2 }); for (const a of [artie, shrek, donkey, puss]) a.effect('magic', s.fill); },
        onStep: () => { g.fx('magic_burst', { pos: up(RING, 1.5), scale: 1.5 }); g.shake(0.2); } });
      await scene(g, async () => {
        shot(g, [8, 18, -54], [2, 17.5, -60], { fov: 50 });
        g.sfx('spell_cast'); g.fx('magic_burst', { pos: up(RING, 1), scale: 3 }); g.flash(1, [0.9, 0.8, 1]);
        for (const a of [artie, shrek, donkey, puss]) a.show(false);
        ctl(g, { vortex: 0 }); merlin.pose('idle'); await Q.pause(g, 0.8);
        await talk(g, 'spell.2', { 2: { cam: 'medium', front: true, anim: 'gasp' } });
        await g.fadeOut(0.4, [1, 1, 1]);
      });
    } },

    { id: 'fall', title: 'A bumpy landing', film: [3386, 3426], set: 'q-orchard', async run(g) {
      const artie = g.hero('artie', 'land3');
      const shrek = g.spawn('shrek', 'land4');
      const donkey = Q.swapped(g, 'donkey', 'land1'), puss = Q.swapped(g, 'puss', [0, 6, 2], { mode: 'fixed', visible: false });
      g.music('mischief', { level: 0.5 });
      await scene(g, async () => {
        const all = [shrek, artie, donkey], homes = all.map(a => [...a.pos, a.yaw]);
        all.forEach((a, i) => Q.hold(a, [i * 1.5 - 1.5, 16 + i, 1], 'fall'));
        shot(g, [9, 3, 15], [0, 9, 0], { fov: 55, to: [8, 2, 13], look2: [1, 2, 3], dur: 4 });
        g.fx('magic_burst', { pos: [0, 16, 1], scale: 3 }); g.sfx('poof'); g.sfx('slide_down');
        await g.all(all.map(async (a, i) => {
          await g.wait(i * 0.25);
          for (const [k, p] of [[i - 1, 10, 1.5], [2 - i * 2, 7.5, 3], [i - 1, 5, 4]].entries()) { await g.leap(a, p, 0.55, { arc: k ? 1.2 : 0, stay: true }); g.fx('leaves', { pos: [...a.pos], scale: 1.5 }); g.sfx('boing', { rate: 0.8 + k * 0.2, vol: 0.6 }); }
          await g.leap(a, homes[i], 0.5, { arc: 0.5 }); Q.free(a); a.place(homes[i]); a.anim('knockdown'); g.fx('land_dust', { pos: [...a.pos] }); g.sfx('body_fall');
        }));
        await Q.pause(g, 0.8); for (const a of all) { a.stopAnim(); a.anim('get_up', { dur: 0.8 }); }
        await Q.pause(g, 0.8);
        await talk(g, span(g, 'fall', 1, 4), { 1: { cam: 'medium', front: true, anim: 'shake_off' }, 2: { cam: 'close', to: donkey }, 3: { cam: 'close', to: shrek, turn: true }, 4: { cam: 'full', anim: 'tantrum', push: 0.1 } });
        puss.show(true); await g.leap(puss, 'land2', 0.6, { arc: 0.5 }); Q.free(puss); puss.place('land2'); g.fx('land_dust', { pos: [...puss.pos] }); g.sfx('thud'); g.fx('leaves', { pos: puss.top });
        await talk(g, span(g, 'fall', 5), { 5: { cam: 'medium', to: donkey, anim: 'disgusted', turn: true }, 6: { cam: 'medium', to: puss, anim: 'shrug', turn: true, zoom: 1.5 } });
        shrek.pose('laugh_loop'); artie.pose('laugh_loop');
      });
      // Shake the last of the luggage (and lunch) out of the tree.
      shrek.pose('idle'); artie.pose('idle');
      await Q.become(g, donkey, { banner: 'Donkey', sub: 'Now in a much smaller body', follow: false, cam: { dist: 4 } });
      await Q.act(g, [0.5, 0, 2.2], 'Kick the tree', { text: 'Try out those boots on the apple tree', anim: 'kick', r: 2.5 });
      g.fx('leaves', { pos: [0, 6, 2], scale: 2 }); g.sfx('thud');
      Q.arrange(g, { shrek: [-6, 0, 4, 1.2], artie: [6, 0, 4, -1.2], puss: [-5, 0, 7, 1.5] });
      const tall = g.aspect < 1;
      if (tall) shot(g, [0, 2.6, 16], [0, 1.6, 7], { fov: 55, aperture: 0, tall: 1 }); else shot(g, [0, 2.4, 15], [0, 1.8, 7], { fov: 55, aperture: 0 });
      await g.game('catch', { text: 'Catch the falling apples', at: [0, 0, 7], yaw: Q.N, width: tall ? 2.6 : 3.2, n: 12, need: 8, kind: 'apple', bad: 'log', height: 5, label: 'Apples', cam: false });
      await scene(g, async () => {
        Q.arrange(g, { donkey: 'land1', puss: 'land2', artie: 'land3', shrek: 'land4' }); Q.turnAll([donkey, puss], artie, true); Q.turnAll([artie, shrek], donkey, true);
        await talk(g, 'laugh.1', { 1: { cam: 'medium', to: artie, anim: 'stomp' } });
      });
      await Q.become(g, artie, { banner: false, follow: false });
    } },

    { id: 'walk', title: 'Breaking in new legs', film: [3426, 3458], set: 'q-orchard', async run(g) {
      const artie = g.hero('artie', 'land3'), shrek = g.spawn('shrek', 'land4');
      const donkey = Q.swapped(g, 'donkey', 'land1'), puss = Q.swapped(g, 'puss', 'land2');
      g.music('fairytale', { level: 0.5 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: [5.5, 0, 8, -1.6], artie: [3.4, 0, 8.4, 1.4] }); Q.turnAll([donkey, puss], artie, true);
        await talk(g, span(g, 'laugh', 2), { 2: { cam: 'medium', to: donkey, turn: true }, 3: { cam: 'medium', to: artie, anim: 'present', pre: () => artie.turn(shrek) } });
      });
      await Q.become(g, donkey, { banner: 'Donkey', sub: 'Walk in boots', follow: false, cam: { dist: 4.5 } });
      Q.arrange(g, { donkey: LANE.at(0.36), puss: LANE.at(0.42), shrek: LANE.at(0.45), artie: LANE.at(0.47) }); Q.unfollow(g, { blend: 0, snap: true });
      // The others stroll ahead so nobody stands between the camera and the cat.
      Q.go(puss, LANE.at(0.53), { speed: 2.2, timeout: 40 }); Q.go(shrek, LANE.at(0.56), { speed: 2.2, timeout: 40 }); Q.go(artie, LANE.at(0.58), { speed: 2.2, timeout: 40 });
      const lane = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map(u => LANE.at(u));
      Q.trail(g, lane, 4);
      Q.extra(g, [7.5, -13], 'Read the sign', async () => Q.note(g, 'Far Far Away: 3 leagues', 'Someone has scrawled underneath:\n"Under new management."'));
      Q.extra(g, [-11, -24], 'Make a wish at the well', async () => { g.sfx('splash', { vol: 0.4 }); g.fx('sparkle', { pos: donkey.top }); g.toast('You wish for hooves. Nothing happens.', 2.5); });
      Q.smashables(g, [[9, -12], [-10, -30], [1, -52]], ['hay', 'crate', 'pumpkin']);
      chat(g, 'walk.1');
      await carry(g, { goal: 'lane2', text: 'Wobble down the lane in borrowed boots', label: 'Balance', warn: 'Wobble!', good: 'Got it!', bad: 'Timber!', hint: 'Keep walking. Press {attack} when the boots wobble', r: 3, onTug: () => { donkey.anim('stumble', { dur: 0.5 }); g.sfx('squeaky', { vol: 0.4 }); } });
      // Swap to the other half for a gallop.
      await Q.become(g, puss, { banner: 'Puss in Boots', sub: 'Four legs, no sword', cam: { dist: 5.5 } });
      shrek.stop(); artie.stop(); donkey.follow(null);
      chat(g, 'walk.2');
      await g.game('ride', { text: 'Gallop ahead on four unfamiliar legs', path: [0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 0.97].map(u => LANE.at(u)), speed: 8, width: 2.5, gates: 7, obstacles: 4, obstacle: 'haybale', lowObstacle: 'haybale', anim: 'run', camDist: 6 });
      await scene(g, async () => {
        const p = LANE.at(0.95); puss.place(p); Q.arrange(g, { donkey: Q.rel(g, puss, 1.3, 0.5, -1.5), shrek: Q.rel(g, puss, -1.5, -3), artie: Q.rel(g, puss, 1.5, -3.5) });
        await talk(g, 'walk.3', { 3: { shot: [puss.at(0.6, 1.4, 4.2), puss.at(0.6, 0.8, 0.3), { fov: 45 }], to: puss, anim: 'laugh', pre: () => puss.turn(donkey, true) } });
        for (const a of [donkey, puss, shrek, artie]) a.walk(up(a.pos, 0, 0, -30), { direct: true, speed: 2 });
        g.cam.shot({ pos: up(p, 2.5, 0, 6), look: up(p, 2, 0, -10), fov: 50, to: { pos: up(p, 8, 0, 10), look: [0, 50, -560] }, dur: 5, aperture: 0 });
        await Q.pause(g, 3.5); await Q.outro(g);
      });
    } },
  ],
};
