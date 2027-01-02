import lines from './lines/baby-shower.js';
import { chapter, sit, stand, pin, fly, react, idle, circle, prop, pop, wobble, holdProp, chat, hush, shot, move, frame, line, intro, fix, unfix, beat, mustQte, act, extra, trail, end, pick, facing, N, S, E, W } from './lib/kit.js';
import { lanes, micro, herd, fling } from './lib/games.js';
import { PARTY_CAST, seated, critters, inCarrier, tell } from './lib/party.js';

const CAM = { cam: { dist: 4.6 } };
const onSofa = g => shot(g, [-2.6, 1.8, 2.2], [-3, 1.1, -3.1], { fov: 50 });
const aww = (g, L) => { react(L.all, 'gasp', 'awe'); g.sfx('aww', { vol: 0.7 }); };

export default chapter({
  id: 'baby-shower', lines, cast: [...PARTY_CAST, 'dwarf:nanny', 'bird:bluebird', 'critter:rabbit', 'critter:squirrel', 'dragon'],
  beats: [
    { id: 'cravings', title: 'No Cravings Whatsoever', film: [1960, 1977], set: 'c-library', async run(g) {
      const fi = g.hero('fiona:flowers', [-1, 0, 2, N], CAM), L = seated(g), F = critters(g, [-6, 0, 3], [-1, 0, 2]);
      const birds = [0, 1, 2].map(i => fly(g, 'bird' + i, 'bird:bluebird', [-1 + i * 0.4, 4.5, 2]));
      const wreath = prop(g, 'wreath', 'c-wreath', [-1, 4.3, 2], { scale: 1.1 });
      g.music('princess', { level: 0.5 });
      await intro(g, 'intro.1', { pos: [7, 4.6, 6.5], look: [-4, 2, -3], to: { pos: [3, 2.6, 5], look: [-1.5, 1.5, 0] } });
      await g.scene(async () => {
        shot(g, [0.5, 2.4, -1], [-1, 2.2, 2], { fov: 45 }); g.sfx('tweet');
        birds.forEach((b, i) => b.go([-1.3 + i * 0.3, 2.2, 2], { speed: 2 }));
        await wreath.to({ pos: [-1, 1.95, 2] }, 1.4); wreath.remove(); g.fx('petals', { pos: fi.top });
        birds.forEach((b, i) => circle(g, b, [-1, 0, 2], 1.2, { up: 2.8, phase: i * 2, speed: 2 }));
        onSofa(g); aww(g, L); await beat(g, 0.8);
        await tell(g, 'arrive.1', 'medium', { to: fi }); await tell(g, 'arrive.2', 'close', { to: fi });
      });
      birds.forEach(b => b.remove()); wreath.remove();
      g.secret('nook', 'secret');
      extra(g, [7.2, 0, -5.6], 'Spin the globe', async () => { g.sfx('whoosh'); g.toast('You find three kingdoms you have never heard of.'); });
      extra(g, F.pig3, 'Hug a pig', async () => { g.sfx('oink'); F.pig3.anim('cheer_once'); g.toast('Heimie has already eaten six cupcakes.'); });
      extra(g, [-7, 0, -7.2], 'Browse the shelves', async () => { g.sfx('page'); g.toast('"What to Expect When You\'re Expecting an Ogre." Every page is blank.'); });
      trail(g, [[-0.5, 0, 3], [2, 0, 5.5]], 4);
      await act(g, 'buffet', 'Have just one little nibble', 'Visit the buffet');
      fi.place([2, 0, 6.2, N]); L.rapunzel.place([-0.8, 0, 5, 1.2]);
      await g.scene(async () => { await tell(g, 'arrive.3', 'medium', { to: fi }); });
      fix(g, [1.5, 3.4, 0.2], [1.5, 2, 6], { fov: 55, tall: 1 });
      await lanes(g, { text: 'Catch the treats. Discreetly.', at: [1.5, 0, 5.6, S], width: 3, count: 12, kinds: ['c-cupcake', 'c-donut', 'c-pie', 'c-drumstick', 'c-cake'], bad: 'c-cabbage', dropScale: 2.2, scales: { 'c-cake': 1.3 }, height: 6, every: 0.85, sfx: 'chomp', anim: 'catch', counter: 'Treats',
        onCatch(g, d, n) { g.fx('crumbs', { pos: fi.eye }); if (n === 5) g.toast('Just a nibble.'); }, onHit() { g.toast('Cabbage?! At a party?'); } });
      await g.scene(async () => {
        fi.place([1.5, 0, 5.6, -1.9]); fi.hold('cake');
        await tell(g, 'arrive.4', 'medium', { to: L.rapunzel, anim: 'eat' });
        fi.hold(null); fi.anim('sniff'); await beat(g, 0.8);
        await line(g, 'arrive.5', 'close', { from: L.rapunzel });
      });
      fi.hold(null);
      // Follow the scent of ham.
      const route = [[0, 0, 4], [-4, 0, 2.5], [-7.5, 0, 0], [-6, 0, -5.5], [-1, 0, -6], [4, 0, -5]];
      const ham = prop(g, 'ham', 'c-ham', [5.5, 0, -5.5], { scale: 2.2 });
      g.emit('stink_cloud', { pos: [5.5, 0.6, -5.5], color: '#ffb080', scale: 0.6 });
      await g.game('collect', { text: 'Follow that delicious smell', items: route, kind: 'c-scent', count: 'Sniffs', onStep() { g.sfx('gulp', { vol: 0.3, rate: 1.5 }); } });
      await act(g, ham, 'Devour the ham', 'Claim the ham', { anim: 'pickup' });
      ham.remove(); g.sfx('chomp'); g.fx('crumbs', { pos: fi.eye }); await beat(g, 0.5); fi.anim('burp'); g.sfx('burp'); g.fx('burp', { actor: fi });
      react(L.all, 'gasp', 'surprise'); g.toast('The princesses pretend not to notice.'); await beat(g, 1.5);
    } },

    { id: 'games', title: 'Party Games', film: [1977, 1984], set: 'c-library', async run(g) {
      const fi = g.hero('fiona:flowers', [3, 0, 3, E], CAM), L = seated(g), F = critters(g, [6, 0, -3], [3, 0, 3]);
      g.music('party', { level: 0.5 });
      g.banner('Party games', 'Win them all. Politely.');
      const balloons = [[9.5, 1.5, -1.5], [9.5, 2.8, 0.5], [9.5, 1.8, 2], [9.5, 3.4, -1], [9.5, 3.2, 2.4], [9.5, 1.4, 0.4]].map((p, i) => prop(g, 'bl' + i, 'c-balloon', p, { scale: 1.3, size: [0.7, 0.8, 0.7], data: { color: ['#f05a8a', '#5aa0f0', '#f0c040'][i % 3] } }));
      let done = 0;
      await g.useAll({
        pop: { at: [4, 0, 0.5], label: 'Play balloon pop' },
        tea: { at: [-5, 0, 4.6], label: 'Pour the perfect cup of tea' },
        guess: { at: F.pig1, label: 'Guess the baby food' },
      }, { text: 'Win the baby shower games', count: 'Games', r: 2.4, each: async k => {
        if (k === 'pop') {
          fi.place([3.5, 0, 0.5, E]); fix(g, [0.5, 3, 2], [9.5, 2.6, 0.5], { fov: 55, tall: 1 });
          await fling(g, { text: 'Pop the balloons with cupcakes', targets: balloons, kind: 'c-cupcake', scale: 1.5, fx: 'confetti', sfx: 'pop', count: 'Popped', onHit(g, i) { balloons[i].show(false); } });
          balloons.forEach(b => b.remove());
        } else if (k === 'tea') {
          fi.place([-5.0, 0, 6.5, W]); const pot = prop(g, 'tp', 'c-teapot', [-5.72, 1.35, 6.5, Math.PI], { scale: 1.4 }); prop(g, 'tc', 'c-teacup', [-6.12, 0.87, 6.5], { scale: 1.8 });
          const tea = prop(g, 'tea', 'c-stream', [-6.12, 1.0, 6.5]);
          fi.ik.handR = [-5.5, 1.62, 6.5]; fi.ik.handL = [-5.62, 1.4, 6.68]; fi.look([-6.1, 1.1, 6.5]);
          fix(g, [-6.3, 2.1, 3.9], [-5.6, 1.4, 6.5], { fov: 46, keep: [fi, [-6.1, 1.2, 6.5]], swing: false });
          await g.game('balance', { text: 'Pour without spilling a drop', label: 'Steady pour', dur: 6, drift: 0.6, quiet: true, onTick(g, s) { pot.rot[2] = -0.7 - (s.v - 0.5) * 0.8; tea.pos[2] = 6.5 + (s.v - 0.5) * 0.5; }, onStep(g, i, ok) { if (ok) g.sfx('pour', { vol: 0.4 }); else g.fx('splash', { pos: [-6.12, 1, 6.5], scale: 0.4 }); } });
          pot.remove(); tea.remove(); fi.ik = {}; fi.look(null);
        } else {
          fi.place(facing([5, 0, -1.5], F.pig1.pos)); F.pig1.turn(fi, true); fix(g, [2.4, 2.0, -1.6], [5.0, 1.0, -2.2], { fov: 55, keep: [fi, F.pig1] });
          await pick(g, 'Blind taste test. What flavour is this?', [{ text: 'Mashed peas', then: () => { F.pig1.anim('shake_head'); g.sfx('oink'); } }, { text: 'Creamed slug with a hint of onion', good: true, then: () => { fi.anim('eat'); g.sfx('gulp'); react(F.all, 'cheer_once'); } }, { text: 'Wallpaper paste', then: () => { fi.anim('disgusted'); } }]);
        }
        unfix(g); done++; g.toast(['One down!', 'Two for two!', 'Undisputed champion of the shower!'][done - 1]); react(L.all, 'cheer_once');
      } });
      await beat(g, 1);
    } },

    { id: 'gifts', title: 'Present Time', film: [1984, 2017], set: 'c-library', async run(g) {
      const fi = g.hero('fiona:flowers', 'host', CAM), L = seated(g), F = critters(g, [-6.5, 0, 2.5], [0, 0, 0]);
      g.music('princess', { level: 0.5 });
      const gift = prop(g, 'pink', 'c-gift', [3.4, 0, 0.6, 0.3], { data: { s: 0.7, color: '#f08ab0' }, size: [0.7, 0.7, 0.7] });
      let pets = [];
      await g.scene(async () => {
        stand(L.snow); L.snow.place([-3.8, 0, -1.8, 0.8]); L.snow.pose('sing');
        await tell(g, 'gifts.1', 'medium', { to: fi }); g.fx('music_notes', { actor: L.snow });
        pets = ['rabbit', 'squirrel', 'rabbit', 'squirrel', 'rabbit'].map((c, i) => g.spawn('pet' + i, 'critter:' + c, [-10, 0, -2 + i, E], { scale: 1.3 }));
        pets.forEach((p, i) => p.run([-5.5 + Math.sin(i * 1.3) * 1.2, 0, -0.5 + Math.cos(i * 1.3) * 1.2], { speed: 6 }));
        g.sfx('tweet'); g.sfx('squeak', { delay: 0.4 }); shot(g, [-1, 2, 1.5], [-4.5, 0.8, -1.5], { fov: 50 }); await beat(g, 1.6);
        L.snow.pose('arms_crossed'); L.snow.emote('angry'); frame(g, L.snow, 'close'); await beat(g, 1);
      });
      stand(L.snow); L.snow.place([-3.8, 0, -1.8, 0.8]);
      [[-8, 0, -5], [-8, 0, 3], [-1, 0, -6.5], [6, 0, -4], [6, 0, 2]].forEach((p, i) => pets[i]?.run(p, { speed: 6 }));
      if (!pets.length) pets = ['rabbit', 'squirrel', 'rabbit', 'squirrel', 'rabbit'].map((c, i) => g.spawn('pet' + i, 'critter:' + c, [-3.8 + Math.sin(i * 1.3), 0, -1.8 + Math.cos(i * 1.3)], { scale: 1.3 }));
      await herd(g, { text: 'Shoo Snow White\'s woodland admirers', actors: pets, swat: 'Shoo', anim: 'wave', sfx: 'squeak', count: 'Shooed', flee: 3, fleeR: 4, reach: 1, area: [-9, -6, 8, 5],
        onGet(g, p) { g.leap(p, [-14, 1, g.rand.range(-2, 2)], 0.9, { arc: 1.5 }).then(() => p.remove()); } });
      pets.forEach(p => p.remove()); L.snow.place('sofa1'); sit(L.snow, 0.5); L.snow.emote('smile');
      await g.scene(async () => { fi.place('host'); await tell(g, 'cindy.1', 'medium', { to: fi, anim: 'point' }); });
      await act(g, gift, 'Open Cinderella\'s present', 'Open the pink present');
      fi.place([2.4, 0, 0.8, 1.7]);
      fix(g, [4.6, 2.2, 3.4], [2.9, 1, 0.7], { fov: 50, keep: [fi, gift] });
      chat(g, 'cindy.2');
      await micro(g, { verb: 'Unwrap!', text: 'Tear off the wrapping', kind: 'mash', n: 10, sfx: 'rip', button: 'Rip', dur: 8, onStep() { wobble(g, gift, 0.15, 0.2); fi.anim('use', { dur: 0.3 }); g.fx('confetti', { pos: gift.center, scale: 0.4, color: '#f08ab0' }); } });
      await hush(g);
      const scoop = prop(g, 'scoop', 'c-scoop', fi.at(0.3, 1.1, 0.6), { scale: 1.1 });
      await g.scene(async () => {
        gift.remove(); g.fx('confetti', { pos: [3.4, 0.6, 0.6] }); g.sfx('tada');
        fi.place([0.5, 0, 2.5, -2.4]); fi.pose('carry'); const stop = holdProp(g, scoop, fi, [0.2, 1.0, 0.6]);
        shot(g, [-1, 1.8, 0.4], fi, { fov: 45 }); await beat(g, 0.8);
        onSofa(g); aww(g, L); await beat(g, 0.8);
        await tell(g, 'cindy.3', 'close', { to: fi }); await tell(g, 'cindy.4', 'medium', { to: L.beauty }); await tell(g, 'cindy.5', 'close', { to: L.cinderella });
        stop();
      });
      gift.remove(); scoop.remove(); fi.pose('idle');
      await g.scene(async () => { F.all.forEach(a => a.run(a.at(0, 0, 3))); shot(g, [-1, 1.3, 3.5], [-5, 0.7, 2], { fov: 50 }); await line(g, 'carrier.1', null, { to: fi, anim: 'wave' }); });
      await act(g, F.pin, 'See what your friends brought', 'Go to your friends', { r: 2.5 });
      await g.scene(async () => {
        F.all.forEach((a, i) => a.place([[-3, 0, 2.5], [-3, 0, 2.5], [-3.6, 0, 1.4], [-4.4, 0, 2.2], [-3.8, 0, 3.6]][i].concat(E)));
        fi.place([-0.8, 0, 2.5, W]);
        inCarrier(g, F); F.pin.turn(W, true);
        shot(g, [-0.6, 1.1, 4.2], [-3.2, 0.7, 2.5], { fov: 45 });
        await g.tween(0.6, u => { F.pin.yaw = W + u * Math.PI; }); g.sfx('tada'); g.fx('sparkle', { pos: F.gingy.chest });
        await line(g, 'carrier.2', null, { anim: 'present' });
        shot(g, [-1.9, 0.9, 2.8], F.gingy, { fov: 40 }); await line(g, 'carrier.3', null, { anim: 'thumbs_up' });
        onSofa(g); aww(g, L); await beat(g, 0.7);
        await tell(g, 'carrier.4', 'medium', { to: F.pin });
      });
    } },

    { id: 'nanny', title: 'The Biggest Present', film: [2017, 2050], set: 'c-library', async run(g) {
      const fi = g.hero('fiona:flowers', [0.5, 0, 2.5, 1.8], CAM), L = seated(g), F = critters(g, [-4, 0, 3.5], [2, 0, 1]); inCarrier(g, F);
      const big = prop(g, 'big', 'c-biggift', [4, 0, 0.5, -1.2], { data: { s: 1.5 }, size: [1.5, 1.5, 1.5] });
      const nanny = g.spawn('nanny', 'dwarf:nanny', [4, 0, 0.5, -1.2], { name: 'Nanny Dwarf', visible: false, held: 'rattle' });
      g.music('princess', { level: 0.5 });
      await g.scene(async () => {
        move(g, [0.5, 1.2, 3.5], [1.2, 1.6, 3], [4, 0.9, 0.5], 2, { fov: 45 }); wobble(g, big, 0.05, 1); g.sfx('thud', { vol: 0.4 }); await beat(g, 1.2);
        await tell(g, 'nanny.1', 'medium', { to: fi });
        onSofa(g); react([L.cinderella, L.beauty, L.rapunzel], null, 'angry'); await beat(g, 1);
      });
      await act(g, big, 'Pull the ribbon', 'Open Snow White\'s enormous present', { r: 2.4 });
      fi.place([2, 0, 1.3, 1.95]);
      fix(g, [1.6, 2.6, 5.2], [3.1, 1.1, 0.9], { fov: 50, keep: [fi, big] });
      await g.game('tug', { text: 'Tug that stubborn ribbon', label: 'Tug', dur: 6, pull: 0.1, quiet: true, onTick(g, s) { big.rot[2] = Math.sin(s.t * 20) * 0.04 * s.v; } });
      big.rot[2] = 0;
      await g.scene(async () => {
        fi.place([2.2, 0, 0.2, 1.4]); shot(g, [3.4, 1.8, 4.2], [3.4, 0.9, 0.5], { fov: 50 });
        nanny.show(true); g.sfx('pop'); g.fx('confetti', { pos: [4, 1.5, 0.5], scale: 1.5 }); await big.to({ state: 1 }, 0.8);
        await tell(g, 'nanny.2', 'medium', { to: fi, anim: 'look_around' });
        await tell(g, 'nanny.3', 'medium', { to: fi });
        await tell(g, 'nanny.4', 'medium', { to: L.snow });
        await tell(g, 'nanny.5', 'close', { to: fi });
      });
      nanny.show(true); big.set({ state: 1 });
      fix(g, [3.2, 2.2, 4.6], [3.2, 1.1, 0.6], { fov: 50, keep: [fi, nanny] });
      await pick(g, 'What exactly does a live-in nanny do?', [
        { text: 'Ask about the cleaning.', then: () => { L.cinderella.anim('cheer_once'); nanny.hold('mop'); nanny.anim('present'); g.toast('Cinderella: "The cleaning!"'); } },
        { text: 'Ask about the feeding.', good: true, then: () => { L.snow.anim('cheer_once'); nanny.hold('gourd'); nanny.anim('present'); g.toast('Snow White: "The feeding!"'); } },
        { text: 'Ask about the burping.', then: () => { nanny.anim('burp'); g.sfx('burp'); g.fx('burp', { actor: nanny }); g.toast('The nanny demonstrates.'); } },
      ], { any: true });
      await beat(g, 1.2);
      await g.scene(async () => {
        await tell(g, 'nanny.6', 'medium', { to: L.snow, anim: 'shrug' });
        await tell(g, 'nanny.7', 'close', { to: fi });
        frame(g, fi, 'close', { from: L.rapunzel }); fi.emote('angry'); g.sfx('record_scratch'); await beat(g, 1);
      });
    } },

    { id: 'advice', title: 'Unsolicited Advice', film: [2050, 2088], set: 'c-library', async run(g) {
      const fi = sit(g.hero('fiona:flowers', 'chair', CAM), 0.62), L = seated(g), F = critters(g, [-6.5, 0, 1.5], [0, 0, -1]); inCarrier(g, F);
      L.doris.place([6, 0, 5, -2.4]);
      g.music('mischief', { level: 0.45 });
      await g.scene(async () => { await tell(g, 'advice.1', 'close', { to: L.rapunzel }); });
      const round = async (ask, good, bad, who) => {
        await g.scene(async () => { if (who === L.beauty) { L.cinderella.anim('point'); await beat(g, 0.3); who.anim('startle'); } await tell(g, ask, 'medium', { to: fi }); });
        fix(g, [-0.5, 2.8, 4.8], [-1, 1.1, -2], { fov: 55, tall: 1 });
        await pick(g, 'Your comeback?', [{ line: good, good: true, then: () => { who.emote('sheepish'); react(F.all, 'cheer_once'); } }, ...bad.map(t => ({ text: t, then: async () => { fi.anim('shrug'); who.emote('smirk'); g.toast('Weak. Try again.'); await beat(g, 1); } }))], { to: who });
      };
      await round('advice.2', 'advice.3', ['Oh no. Never? Not even once?', 'I suppose I could nap standing up.'], L.beauty);
      await round('advice.4', 'advice.5', ['You might be right, Snow.', 'What is romance, anyway?'], L.snow);
      await g.scene(async () => {
        shot(g, F.gingy.at(0.2, 0.35, 1.0), F.gingy, { fov: 40 }); await line(g, 'advice.6', null, { anim: 'cheer_once' });
        const dr = pin(g.spawn('dragon', [-17, -1.2, 0, E]));
        shot(g, [-3, 2.5, 3], [-13, 3.5, 0], { fov: 55 }); g.sfx('growl', { rate: 0.6 }); dr.anim('nod'); await beat(g, 1.6);
      });
      fix(g, [-0.5, 2.8, 4.8], [-1, 1.1, -2], { fov: 55, tall: 1 });
      await mustQte(g, 'Ask the obvious question', { action: 'attack' });
      await g.scene(async () => {
        await tell(g, 'advice.7', 'medium', { to: L.snow });
        onSofa(g); react(L.all, 'look_around', 'sheepish'); g.sfx('rimshot'); await beat(g, 1.6);
        L.doris.place([-1, 0, -1.5, -2.2]); await L.doris.walk([-2.6, 0, -2.2], { speed: 3, timeout: 1.5 });
        L.snow.place([-4.4, 0, -3.0, 0.2]); L.cinderella.place([-3.6, 0, -3.1]); L.beauty.place([-1.6, 0, -3.0, -0.2]); L.doris.place([-2.6, 0, -3.0, S]); sit(L.doris, 0.5);
        g.sfx('creak'); g.sfx('boing'); g.shake(0.2); onSofa(g); await beat(g, 0.6);
        await tell(g, 'doris.1', 'medium', { to: fi });
        g.music('tender', { level: 0.5 });
        await tell(g, 'doris.2', 'close', { to: L.doris });
        g.music('none'); g.sfx('dragon_roar'); g.shake(0.6); g.flash(0.5, [1, 0.5, 0.3]);
        shot(g, [2, 2.4, 3], [-12, 3.5, 0], { fov: 55 }); react([fi, ...L.all], 'startle', 'fear'); await beat(g, 1);
        await end(g, 0.3);
      });
    } },
  ],
});
