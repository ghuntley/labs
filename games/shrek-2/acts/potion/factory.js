// Chapter 15: The Potion Factory.
import lines from './lines/factory.js';
import { npc, chapter, cam, cover, N, E, W, rel, up, prop, banter, pals, cheer, extras, note, coinPath, patrol, crowd, fairy, glide, perch, mix, clamp } from './lib/kit.js';
import { eyes } from './lib/director.js';
import { survive, sweet, charge } from './lib/games.js';

function trio(g, at, o = {}) {
  const shrek = g.hero('shrek', at, o); const [donkey] = pals(g, shrek, ['donkey']);
  const puss = perch(g.spawn('puss', shrek.pos), shrek);
  return [shrek, donkey, puss];
}
function place3(g, [s, d, p], a, b, c) {
  [a, b, c] = [a, b, c].map(m => (typeof m === 'string' ? g.mark(m) : m));
  s.place(a); d.leader = p.leader = null; d.place(b); if (p.mount) p.dismount(c); p.place(c);
}

export function workers(g) {
  crowd(g, 40, { kind: 'elves', area: [-9, -30, -7.2, 28], mood: 'idle', face: E });
  crowd(g, 24, { kind: 'elves', area: [4.5, -18, 7.4, 18], mood: 'walk' });
  for (let i = 0; i < 5; i++) g.spawn('w' + i, 'elf', [-7.4, 0, -18 + i * 9, E], { pose: i % 2 ? 'work' : 'stir' });
  patrol(g, g.spawn('w8', 'elf', [3, 0, 20]), [[3, 0, 20], [3, 0, -20]], { speed: 1.8 });
  patrol(g, g.spawn('w9', 'elf', [-3, 0, -10]), [[-3, 0, -10], [-3, 0, 25]], { speed: 1.6 });
}

export default chapter({
  id: 'factory', lines, stages: ['pot-works', 'pot-reception', 'pot-factory', 'pot-study'], cast: ['shrek', 'donkey', 'puss', 'jerome', 'elf', 'godmother'], fx: ['chimney', 'cauldron', 'paper_burst', 'smoke_heart', 'magic_burst'],
  scenes: [
    { id: 'arrive', title: 'A Quaint Little Cottage', film: [2400, 2447], stage: 'pot-works', async run(g) {
      const [shrek, donkey, puss] = trio(g, 'start');
      g.music('travel', { level: 0.4 }); g.hook('reveal', false);
      const B = banter(g); B.add(1.5, 'reveal.1', 'reveal.2');
      coinPath(g, [[1.5, 0, 50], 'bend', [0.5, 0, 28]], 6);
      await g.reach('edge', { text: 'Follow the trail to the Godmother\'s workshop', r: 3 });
      B.stop();
      await g.cinema(async () => {
        shrek.place([1.0, 0, 21, N]); donkey.leader = null; donkey.place([2.7, 0, 22.0, N]);
        const c0 = { pos: [7.5, 2.5, 16.5], look: [-2.5, 3.6, -12], fov: 40 };
        // Facing the travellers, with the redwoods behind them.
        const back = (o = {}) => cam(g, { pos: [1.3, 1.8, 17.4], look: [1.6, 1.75, 21.2], fov: 40, on: g.aspect < 1 ? [shrek, donkey] : shrek, ...o });
        cam(g, c0); await g.wait(1.3);
        cover(g, donkey, 'medium', { angle: -0.5, zoom: 1.1 }); donkey.play('shake_head'); await g.say('reveal.3');
        cam(g, c0); await g.wait(0.4);
        g.music('wonder', { level: 0.8 }); g.sound('riser');
        g.hook('reveal', true);
        const cr = cam(g, { ...c0, to: { pos: [11, 11, 25], look: [-2, 28, -60], fov: 64 }, dur: 5, blur: 0, ease: 'out' });
        await g.wait(0.6); await g.say('reveal.4'); await cr;
        shrek.turn(N + 0.25, true); donkey.turn(N - 0.35, true); donkey.lookAt(shrek);
        back({ dur: 2.5, to: { fov: 37 } }); await g.say('reveal.5', { move: 'thumbs_up' });
        cover(g, puss, 'close', { angle: -0.45 }); await g.say('reveal.6', { move: 'laugh' });
        cover(g, donkey, 'close', { from: shrek }); await g.say('reveal.7', { move: 'shake_head' });
        donkey.lookAt(null); shrek.turn(N, true);
      });
      donkey.follow(shrek, { gap: 2 }); g.music('factory', { level: 0.3 });
      coinPath(g, [[0, 0, 18], [0, 0.25, 12], [0, 0.25, 4], [0, 0, -6]], 4);
      const off = extras(g, [
        ['wheel', 'Inspect the water wheel', g => note(g, 'Water wheel', 'It turns briskly. There is no water anywhere near it.', 3.5), 'Self-powered wheel'],
        ['willow', 'Peek under the willow', async g => { g.fx('leaves', { pos: [-11, 3, -8] }); g.coins([[-9, 0, -6], [-8.5, 0, -7], [-9.5, 0, -5]], { value: 3 }); await note(g, 'Under the willow', 'A forgotten tip jar. "For the elves." It is nearly empty.', 3); }],
      ]);
      await g.use('door', 'Knock', { text: 'Cross the bridge to the cottage', r: 2.5 });
      off(); g.sound('knock'); await g.wait(0.5); g.sound('door_creak'); g.prop('door').to({ state: 1 }, 0.8); await g.fadeOut(0.7);
    } },

    { id: 'reception', title: 'Union Business', film: [2447, 2501], stage: 'pot-reception', async run(g) {
      const shrek = g.hero('shrek', 'start', { cam: { dist: 3 } }), donkey = g.spawn('donkey', [-1.5, 0, 3.9, 2.9]), puss = g.spawn('puss', [1.3, 0, 4.2, N]);
      const jer = npc(g, 'jerome', rel(g, 'jerome', 0, 0.2), { pose: 'idle_bored', held: { hand_r: 'quill' } });
      g.music('awkward', { level: 0.3 });
      const off = extras(g, [
        ['magazines', 'Flip through a magazine', g => note(g, 'Godmother Weekly', 'This month: "Ten curses that double as compliments" and "Is your pumpkin road-legal?"', 4), 'Waiting-room reading'],
        ['portrait', 'Study the portrait', g => note(g, 'Employee of the Month', 'The Fairy Godmother. Again. For the 400th month running.', 3.5)],
      ]);
      await g.use('desk', 'Ask for the Fairy Godmother', { text: 'Talk to the receptionist', r: 1.8 });
      off();
      // The desk sits between them, so each side gets its own angle over it.
      const desk = () => { const e = eyes(jer); return cam(g, { pos: [e[0] + 0.95, e[1] + 0.25, e[2] + 2.0], look: up(e, -0.06), fov: 34, on: jer }); };
      const rev = () => { const e = eyes(shrek); return cam(g, { pos: [e[0] - 1.5, e[1] - 0.05, e[2] - 2.8], look: up(e, -0.3), fov: 38, on: shrek }); };
      const both = () => cam(g, { pos: [3.9, 1.75, -1.9], look: [-0.5, 1.4, -1.5], fov: 50 });
      await g.cinema(async () => {
        place3(g, [shrek, donkey, puss], rel(g, 'desk', 0, -0.15), [-2.0, 0, -1.0, 2.2], [1.3, 0, -0.2, -2.6]);
        jer.lookAt(shrek); shrek.lookAt(jer); donkey.lookAt(jer); puss.lookAt(jer);
        both(); await g.say('jerome.1'); desk(); await g.say('jerome.2');
        const ic = g.prop('intercom'); ic.set({ state: 1 }); g.sound('intercom'); g.fx('sound_rings', { pos: up(ic.pos, 0.4) });
        jer.lookAt(up(ic.pos, 0.4)); jer.play('startle');
        await g.say('jerome.3'); ic.set({ state: 0 }); jer.lookAt(shrek); jer.play('sigh'); await g.say('jerome.4');
        rev();
      }, { keepCamera: true });
      const pick = await g.choose([{ line: 'jerome.5', value: 'union' }, { line: 'xopt.1', value: 'safety' }], { prompt: 'Bluff your way in' });
      await g.cinema(async () => {
        if (pick === 'safety') { desk(); await g.say('xopt.2'); rev(); await g.say('jerome.5'); }
        desk(); await g.say('jerome.6'); rev(); await g.say('jerome.7', { move: 'present' });
      }, { keepCamera: true });
      both();
      await sweet(g, { text: 'Sell the story. Press {act} in the zone', label: 'Bluff', bar: 'Convincing', need: 3, onHit: n => { shrek.play(['point', 'shrug', 'present'][n - 1]); g.meter('Jerome buys it', n / 3); }, onMiss: () => { jer.play('shake_head'); } });
      g.meter(null);
      await g.cinema(async () => {
        rev(); await g.say('jerome.8', { move: 'whisper' }); desk(); await g.say('jerome.9');
        rev(); await g.say('jerome.10', { move: 'gasp' });
        cam(g, { pos: [1.1, 1.9, -3.9], look: [-1.0, 1.5, 0], fov: 52, on: [shrek, donkey] });
        await g.say('jerome.11', { move: 'wink' });
      }, { keepCamera: true });
      cover(g, donkey, 'close', { from: jer });
      await g.timing({ kind: 'mash', label: 'Wink along with Donkey', count: 6, window: 2 });
      await g.cinema(async () => {
        await g.say('jerome.12', { move: 'wink' }); shrek.lookAt(donkey); rev(); await g.say('jerome.13'); shrek.lookAt(jer);
        desk(); await g.say('jerome.14', { move: 'point' });
        g.sound('door_open'); g.prop('staff').to({ state: 1 }, 0.8);
        for (const a of [shrek, donkey, puss, jer]) a.lookAt(null);
      });
      cheer(g, 150, 'Smooth talking');
      donkey.follow(shrek, { gap: 1.6 }); puss.follow(shrek, { gap: 1.2 });
      await g.reach('beyond', { text: 'Head into the works', r: 1.2 });
      await g.fadeOut(0.5);
    } },

    { id: 'catwalk', title: 'The Works', film: [2501, 2527], stage: 'pot-factory', async run(g) {
      const [shrek, donkey, puss] = trio(g, 'start', { cam: { dist: 3.6 } });
      workers(g); g.music('factory', { level: 0.7 });
      await g.cinema(async () => {
        g.prop('staff_door').set({ state: 1 });
        shrek.walk([-23.3, 8, 25.5, 2.0]); donkey.leader = null; donkey.walk([-23.5, 8, 27.8, 1.8]);
        await cam(g, { pos: [-23, 10.5, 30], look: [-12, 2, 18], fov: 55, path: [[-23, 10.5, 30], [-14, 13, 26], [-4, 9, 14]], to: { look: [-10, 2, -10] }, dur: 6, blur: 0 });
        cam(g, { pos: [-2, 2.2, 6], look: [-7, 1.2, -6], fov: 45, dur: 3, to: { pos: [-2, 2.2, 0], look: [-7, 1.2, -12] } });
        shrek.place([-23.0, 8, 23.8, 1.9]); donkey.place([-23.2, 8, 26.0, 2.75]); donkey.lookAt([-12, 6, 21]); await g.wait(2.2);
        // Over their shoulders at the rail, with the works spread out below.
        if (g.aspect >= 1) cam(g, { pos: [-25.5, 10.7, 27.6], look: [-12, 6.0, 21.5], fov: 56, dur: 3, blur: 0.15, to: { pos: [-25.3, 10.8, 27.5] }, subject: donkey });
        else cam(g, { pos: [-19.4, 10.1, 27.4], look: [-23.1, 9.5, 25.2], fov: 44, on: [donkey, shrek], dur: 3, to: { fov: 42 } });
        donkey.emote('awe'); await g.say('catwalk.1'); donkey.emote('neutral'); donkey.lookAt(null); shrek.turn(N, true);
      });
      donkey.follow(shrek, { gap: 2 });
      coinPath(g, [[-24, 8, 28], [-24, 8, -36]], 8);
      const off = extras(g, [
        ['walk1', 'Watch the vats', g => note(g, 'Vat 7: Liquid Courage', 'Do not stir anticlockwise. Do not compliment. Do not ask about Vat 6.', 4)],
        [[-24, 8, -20], 'Read the safety board', g => note(g, 'Days since last transformation', '0. (Previous record: 0.)', 3.5), 'Safety first'],
      ]);
      await g.reach('walk2', { text: 'Follow the catwalk', r: 2.5, keep: true });
      await g.reach('walk3', { text: 'Follow the catwalk', r: 2.5 });
      await g.cinema(async () => {
        shrek.place([-23.2, 8, -40.5]); shrek.turn([0, 0, -42.5], true); donkey.leader = null; donkey.place([-24.3, 8, -37.6, 2.4]);
        cam(g, { pos: [-21.5, 11, -38.5], look: [0, 4.5, -42.5], fov: 45, dur: 2.6, to: { pos: [-9, 7, -30], fov: 36 } });
        await g.wait(2.2);
        // Shrek at the corner rail with the long hall falling away behind him.
        shrek.place([-23.0, 8, -41.0, -1.75]); donkey.place([-24.3, 8, -38.6, 2.6]); donkey.lookAt(shrek);
        cam(g, { pos: [-25.4, 10.0, -43.2], look: [-22.4, 9.4, -40.3], fov: 44, on: shrek, dur: 2.5, to: { fov: 41 } }); await g.say('catwalk.2', { move: 'present' });
        donkey.lookAt(null);
      });
      coinPath(g, [[-23, 8, -42], [-15, 8, -42]], 6);
      donkey.follow(shrek, { gap: 2 });
      await g.reach([-15, 8, -42], { text: 'Keep looking for the Godmother', r: 2 });
      off(); g.sound('magic', { pos: [-11, 9, -44] }); g.fx('magic_burst', { pos: [-11, 9.5, -43.5], color: '#ff60c0' });
      await g.say('catwalk.3', { move: 'look_around' });
      await g.use('study', 'Peek inside', { text: 'Follow the strange glow', r: 2.2 });
      g.prop('study_door').to({ state: 1 }, 0.6); g.sound('door_creak'); g.flash(0.6, [1, 0.5, 0.9]); await g.fadeOut(0.5, [0.3, 0.05, 0.25]);
    } },

    { id: 'brew', title: 'Something Wicked', film: [2527, 2568], stage: 'pot-study', async run(g) {
      const [shrek, donkey, puss] = trio(g, 'start');
      // Beside the cauldron, so her face shows past the steam.
      const gm = fairy(g, [-1.9, 1.1, -10.4, 0.9]); const brew = g.prop('brew');
      g.music('scheme', { level: 0.5 });
      g.light({ sun: { intensity: 0.8, color: '#e0c8e8' }, ambient: { intensity: 0.24, color: '#a098c8' }, grade: { target: 50 } });
      const under = { preset: 'under', key: { from: [0, 1.6, -11.2], color: '#ff4a90' } };
      await g.cinema(async () => {
        cam(g, { pos: shrek.at(0.5, 1.9, 2.6), look: shrek.at(-0.15, 1.85, 0.2), fov: 40, on: [shrek, puss] });
        g.flash(0.5, [0.4, 0.7, 1]); g.sound('shimmer'); await g.wait(0.8); g.flash(0.5, [1, 0.4, 0.9]); await g.wait(0.6);
      });
      g.abilities('stroll');
      await g.reach([1, 0, -1.5], { text: 'Creep toward the glow', r: 2 });
      await g.cinema(async () => {
        place3(g, [shrek, donkey, puss], 'guest', 'guest_d', 'guest_p');
        cam(g, { pos: [0.2, 2.5, -3.9], look: [-0.3, 2.7, -11], fov: 54, dur: 5, to: { pos: [0.1, 2.3, -5.2] }, blur: 0.1, light: under });
        brew.set({ state: 0.4 }); brew.to({ state: 1 }, 2.5); gm.play('cast'); g.sound('bubbling');
        g.after(1.8, () => gm.play('cast'));
        await g.say('cauldron.1');
        cam(g, { pos: [0.6, 2.2, -8.4], look: mix(eyes(gm), [0, 2.5, -11.2], 0.42), fov: 44, light: under });
        g.fx('smoke_heart', { pos: [0, 2.2, -11.2], color: '#ff2050' }); g.sound('magic'); await g.say('cauldron.2');
      });
      g.abilities('walk');
      await g.use(null, 'Clear your throat');
      await g.cinema(async () => {
        shrek.play('cough'); g.sound('grunt'); g.music('none', { fade: 0.1 }); brew.to({ state: 0 }, 1); g.light({}, 1.5);
        gm.place('hover'); gm.turn(shrek, true); gm.play('startle'); cover(g, gm, 'close', { from: shrek, zoom: 1.15 }); await g.say('cauldron.3');
        g.music('awkward', { level: 0.4 });
        await g.talk(['cauldron.4', 'cauldron.5'], { shots: ['high', 'low'] });
      });
    } },

    { id: 'books', title: 'No Ogres Allowed', film: [2568, 2594], stage: 'pot-study', async run(g) {
      const shrek = g.hero('shrek', 'reader', { control: 'none', cam: { dist: 5.2, pitch: -0.3, fixedYaw: -1.2 } }), donkey = g.spawn('donkey', [-0.6, 0, 1.0, -1.9]), puss = g.spawn('puss', [-1.3, 0, -3.3, -1.3]);
      const gm = fairy(g, 'shelves'); g.music('comedy', { level: 0.6 });
      let n = 0; const book = (at, i) => prop(g, 'book' + n++, 'storybook', at, { size: [0.4, 0.1, 0.5], data: { hue: i } });
      const pile = () => [-3 + g.rand.range(-0.3, 0.3), 0.95 + Math.min(n, 14) * 0.07, -1.5 + g.rand.range(-0.8, 0.8)];
      const toss = async (i, dur = 0.6) => { const b = book([-7, g.rand.range(2, 5), g.rand.range(-6, 6)], i); g.sound('whoosh', { vol: 0.5 }); g.fx('fairy_dust', { pos: b.pos }); await g.arc(b, pile(), dur, { height: 1.2 }); g.sound('thud', { vol: 0.5, pos: b.pos }); g.fx('paper_burst', { pos: b.pos, scale: 0.5 }); };
      await g.cinema(async () => {
        cam(g, { pos: gm.at(1.2, 1.6, 1.9), look: gm.at(0.1, 1.35, 0), fov: 36, on: gm, dur: 3, to: { fov: 33 } }); gm.hold('book', 'hand_l'); gm.lookAt(gm.at(-0.2, 1.0, 0.5)); g.sound('page_turn');
        await g.say('books.1'); gm.lookAt(null); gm.hold(null, 'hand_l'); gm.play('toss');
        cam(g, { pos: [3.2, 1.6, 1.4], look: [-5.5, 3.0, -1.8], fov: 56, blur: 0.1 });
        toss(0); await g.say('books.2');
      });
      // Books come flying.
      shrek.place([1.5, 0, 0.5, W]); donkey.place([-4.6, 0, 5.0, 2.4]); puss.place([-3.6, 0, 5.8, 2.6]); g.setControl('free'); g.abilities(['dodge', 'sprint']); g.cam.follow({ dist: 5.2, pitch: -0.3, yaw: -1.2, fixedYaw: -1.2 });
      const B = banter(g); B.add('books.3', 1.5, 'books.4', 1.5, 'books.5');
      const spots = ['shelves', 'shelves2', 'shelves3']; let k = 0;
      await survive(g, 13, { text: 'Dodge the flying storybooks!', bar: 'Fairy tales checked', gap: 0.8, r: 1.4, lives: 4, color: '#ff70c8', fill: 'rgba(255,100,200,0.35)', failText: 'Buried under happy endings.',
        clampTo: p => { p[0] = clamp(p[0], -1.8, 4); p[2] = clamp(p[2], -5, 5); },
        onWarn: h => { h.b = book(gm.at(0.4, 1.1, 0.4), k); h.from = [...h.b.pos]; gm.play('flick'); g.sound('wand', { vol: 0.3, rate: 1 + (k % 5) * 0.1 }); if (k++ % 4 === 3) glide(gm, spots[(k >> 2) % 3], 6); },
        onFly: (h, u) => { h.b.pos = mix(h.from, h.pos, u); h.b.pos[1] += Math.sin(u * Math.PI) * 2; h.b.rot[0] = u * 9; h.b.rot[2] = u * 5; },
        onLand: (h, hit) => { h.b.rot = [0, k, 0]; h.b.pos = [...h.pos]; g.fx('paper_burst', { pos: up(h.pos, 0.2), scale: 0.7 }); g.sound(hit ? 'bonk' : 'thud', { pos: h.pos, vol: 0.7 }); if (n > 30) h.b.remove(); } });
      for (const p of [...g.props.values()]) if (p.id.startsWith('book') && p.pos[1] > 0.1 && p.pos[0] > -2) p.remove();
      await B.flush(8); cheer(g, 200);
    } },

    { id: 'verdict', title: 'No Happy Endings', film: [2594, 2624], stage: 'pot-study', async run(g) {
      const shrek = g.hero('shrek', 'face_s', { control: 'none' }), donkey = g.spawn('donkey', [-0.6, 0, 5.4, -2.2]), puss = g.spawn('puss', [-1.0, 0, 3.9, -2.0]);
      const gm = fairy(g, 'face'); g.music('tension', { level: 0.4 });
      for (let i = 0; i < 10; i++) prop(g, 'b' + i, 'storybook', [-3 + (i % 3) * 0.1, 0.95 + i * 0.08, -2 + (i % 4) * 0.3, i], { size: [0.4, 0.1, 0.5], data: { hue: i } });
      await g.cinema(async () => {
        g.cam.frame(gm, 'ots', { from: shrek, side: -1, dur: 4, push: 0.15 }); await g.say('books.6');
      }, { keepCamera: true });
      cover(g, shrek, 'close', { from: gm });
      await charge(g, { text: 'Hold {act} to stand up to her', label: 'Object', bar: 'Ogre temper', color: '#8fd14f', rate: 0.8, sound: 'grunt' });
      await g.cinema(async () => {
        await g.say('standoff.1', { move: 'point' });
        g.cam.frame(gm, 'close', { from: shrek }); await g.say('standoff.2');
        g.music('none', { fade: 0.1 });
        const elf = g.spawn('elf2', 'elf:worker', 'outside', { held: { hand_r: 'tray' } });
        g.sound('door_open'); g.prop('door').to({ state: 1 }, 0.5);
        cam(g, { pos: [1.6, 1.5, 2.6], look: [3.2, 1.3, 6.4], fov: 46 });
        await elf.go('waiter', { speed: 2.2 }); elf.turn(shrek, true); shrek.turn(elf); elf.play('startle');
        cover(g, elf, 'medium', { from: shrek, zoom: 1.2 }); await g.say('standoff.3');
        shrek.emote('sly'); g.music('scheme', { level: 0.4 });
        await g.talk(['standoff.4'], { shots: ['medium'], turn: true });
        g.cam.frame(gm, 'close', { from: shrek }); await g.say('standoff.5', { move: 'point' });
      });
      g.setControl('free'); donkey.follow(shrek, { gap: 1.5 }); puss.follow(shrek, { gap: 1 });
      g.say('standoff.6', { wait: false, move: 'beckon' });
      await g.reach('outside', { text: 'Leave. You have an idea.', r: 1.2 });
      await g.fadeOut(0.5);
    } },
  ],
});
