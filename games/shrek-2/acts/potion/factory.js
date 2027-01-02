// Chapter 15: The Potion Factory.
import lines from './lines/factory.js';
import { npc, chapter, cam, L, T, N, S, E, W, rel, pos, up, face, faceAll, clear, prop, banter, pals, gatherAt, settle, hop, bonk, poof, zap, cheer, shotOn, twoShot, extras, note, coinPath, coinRing, patrol, crowd, fairy, glide, perch, offset, yawTo, mix, flatDist, clamp, lerp } from './lib/kit.js';
import { survive, sweet, charge } from './lib/games.js';

function trio(g, at, o = {}) {
  const shrek = g.hero('shrek', at, o); const [donkey] = pals(g, shrek, ['donkey']);
  const puss = perch(g.spawn('puss', shrek.pos), shrek);
  return [shrek, donkey, puss];
}
function place3(g, [s, d, p], a, b, c) { s.place(a); d.leader = null; d.place(b); if (p.mount) p.dismount(c); p.place(c); }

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
        shrek.place([1, 0, 22, N]); donkey.leader = null; donkey.place([-1, 0, 22.5, N]);
        const c0 = { pos: [3.5, 2.2, 15], look: [-1.5, 3.2, -12], fov: 36 };
        cam(g, c0);
        await g.say('reveal.3');
        g.music('wonder', { level: 0.8 }); g.sound('riser');
        g.hook('reveal', true);
        const cr = cam(g, { ...c0, to: { pos: [8, 22, 36], look: [-4, 17, -60], fov: 62 }, dur: 6.5, blur: 0 });
        await g.wait(1.5); await g.say('reveal.4'); await cr;
        puss.dismount([2.3, 0, 21.2]); puss.turn(shrek, true); donkey.turn(shrek, true); shrek.turn(donkey, true);
        g.cam.frame(shrek, 'medium', { from: donkey }); await g.say('reveal.5', { move: 'thumbs_up' });
        await g.talk(['reveal.6', 'reveal.7'], { shots: ['close', 'close'] });
        perch(puss, shrek); shrek.turn(N, true);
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
      const shrek = g.hero('shrek', 'start', { cam: { dist: 3 } }), donkey = g.spawn('donkey', [-1.2, 0, 3.8, N]), puss = g.spawn('puss', [1.2, 0, 3.6, N]);
      const jer = npc(g, 'jerome', 'jerome', { pose: 'idle_bored', held: { hand_r: 'quill' } });
      g.music('awkward', { level: 0.3 });
      const off = extras(g, [
        ['magazines', 'Flip through a magazine', g => note(g, 'Godmother Weekly', 'This month: "Ten curses that double as compliments" and "Is your pumpkin road-legal?"', 4), 'Waiting-room reading'],
        ['portrait', 'Study the portrait', g => note(g, 'Employee of the Month', 'The Fairy Godmother. Again. For the 400th month running.', 3.5)],
      ]);
      await g.use('desk', 'Ask for the Fairy Godmother', { text: 'Talk to the receptionist', r: 1.8 });
      off();
      const desk = () => cam(g, { pos: [-0.7, 1.6, -1.0], look: [0.1, 1.1, -2.9], fov: 40 });
      const rev = () => cam(g, { pos: [-1.1, 1.6, -3.5], look: [0, 1.65, -0.4], fov: 42 });
      const both = () => cam(g, { pos: [3.6, 1.8, -1.2], look: [0, 1.3, -1.6], fov: 48 });
      await g.cinema(async () => {
        place3(g, [shrek, donkey, puss], 'desk', 'donkey', 'puss');
        both(); await g.say('jerome.1'); desk(); await g.say('jerome.2');
        const ic = g.prop('intercom'); ic.set({ state: 1 }); g.sound('intercom'); g.fx('sound_rings', { pos: up(ic.pos, 0.4) });
        await g.say('jerome.3'); ic.set({ state: 0 }); jer.play('sigh'); await g.say('jerome.4');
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
        cam(g, { pos: [1.6, 1.6, -3.3], look: [-0.6, 1.5, -0.5], fov: 50 });
        await g.say('jerome.11', { move: 'wink' });
      }, { keepCamera: true });
      g.cam.frame(donkey, 'close', { from: jer });
      await g.timing({ kind: 'mash', label: 'Wink along with Donkey', count: 6, window: 2 });
      await g.cinema(async () => {
        await g.say('jerome.12', { move: 'wink' }); rev(); await g.say('jerome.13');
        desk(); await g.say('jerome.14', { move: 'point' });
        g.sound('door_open'); g.prop('staff').to({ state: 1 }, 0.8);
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
        shrek.walk([-24, 8, 30]); donkey.leader = null; donkey.walk([-24.5, 8, 32]);
        await cam(g, { pos: [-23, 10.5, 30], look: [-12, 2, 18], fov: 55, path: [[-23, 10.5, 30], [-14, 13, 26], [-4, 9, 14]], to: { look: [-10, 2, -10] }, dur: 6, blur: 0 });
        cam(g, { pos: [-2, 2.2, 6], look: [-7, 1.2, -6], fov: 45, dur: 3, to: { pos: [-2, 2.2, 0], look: [-7, 1.2, -12] } });
        await g.say('catwalk.1'); await g.wait(0.5);
      });
      donkey.follow(shrek, { gap: 2 });
      coinPath(g, [[-24, 8, 28], [-24, 8, -40], [-13, 8, -42]], 8);
      const off = extras(g, [
        ['walk1', 'Watch the vats', g => note(g, 'Vat 7: Liquid Courage', 'Do not stir anticlockwise. Do not compliment. Do not ask about Vat 6.', 4)],
        [[-24, 8, -20], 'Read the safety board', g => note(g, 'Days since last transformation', '0. (Previous record: 0.)', 3.5), 'Safety first'],
      ]);
      await g.reach('walk2', { text: 'Follow the catwalk', r: 2.5, keep: true });
      await g.reach('walk3', { text: 'Follow the catwalk', r: 2.5 });
      await g.cinema(async () => {
        shrek.place([-23, 8, -39]); shrek.turn([0, 0, -44], true);
        cam(g, { pos: [-21.5, 11, -38.5], look: [0, 3.5, -43], fov: 45, dur: 3, to: { pos: [-9, 7, -30], fov: 36 } });
        await g.say('catwalk.2', { move: 'point' });
      });
      await g.reach([-15, 8, -42], { text: 'Keep looking for the Godmother', r: 2 });
      off(); g.sound('magic', { pos: [-11, 9, -44] }); g.fx('magic_burst', { pos: [-11, 9.5, -43.5], color: '#ff60c0' });
      await g.say('catwalk.3', { move: 'look_around' });
      await g.use('study', 'Peek inside', { text: 'Follow the strange glow', r: 2.2 });
      g.prop('study_door').to({ state: 1 }, 0.6); g.sound('door_creak'); g.flash(0.6, [1, 0.5, 0.9]); await g.fadeOut(0.5, [0.3, 0.05, 0.25]);
    } },

    { id: 'brew', title: 'Something Wicked', film: [2527, 2568], stage: 'pot-study', async run(g) {
      const [shrek, donkey, puss] = trio(g, 'start');
      const gm = fairy(g, 'brewer'); const brew = g.prop('brew');
      g.music('scheme', { level: 0.5 });
      await g.cinema(async () => {
        cam(g, { pos: shrek.at(0.4, 1.9, 2.0), look: shrek.at(0, 1.85, 0.2), fov: 38 });
        g.flash(0.5, [0.4, 0.7, 1]); g.sound('shimmer'); await g.wait(0.8); g.flash(0.5, [1, 0.4, 0.9]); await g.wait(0.6);
      });
      g.abilities('stroll');
      await g.reach([1, 0, -1.5], { text: 'Creep toward the glow', r: 2 });
      await g.cinema(async () => {
        place3(g, [shrek, donkey, puss], 'guest', 'guest_d', 'guest_p');
        cam(g, { pos: [0, 2.6, -4.6], look: [0, 2.2, -11], fov: 50, dur: 5, to: { pos: [0, 2.4, -6.2] } });
        brew.to({ state: 1 }, 3); gm.play('cast'); g.sound('bubbling');
        await g.say('cauldron.1');
        cam(g, { pos: [1.8, 1.6, -12.8], look: gm.eye, fov: 40 });
        g.fx('smoke_heart', { pos: [0, 2.2, -11.2], color: '#ff2050' }); g.sound('magic'); await g.say('cauldron.2');
      });
      g.abilities('walk');
      await g.use(null, 'Clear your throat');
      await g.cinema(async () => {
        shrek.play('cough'); g.sound('grunt'); gm.turn(shrek, true); gm.play('startle'); g.music('none', { fade: 0.1 }); brew.to({ state: 0 }, 1);
        gm.place('hover'); gm.turn(shrek, true); g.cam.frame(gm, 'close', { from: shrek }); await g.say('cauldron.3');
        g.music('awkward', { level: 0.4 });
        await g.talk(['cauldron.4', 'cauldron.5'], { shots: ['high', 'low'] });
      });
    } },

    { id: 'books', title: 'No Ogres Allowed', film: [2568, 2594], stage: 'pot-study', async run(g) {
      const shrek = g.hero('shrek', 'reader', { control: 'none', cam: { dist: 5, pitch: -0.45 } }), donkey = g.spawn('donkey', [4.5, 0, 4.5, -2]), puss = g.spawn('puss', [5.5, 0, 3, -2]);
      const gm = fairy(g, 'shelves'); g.music('comedy', { level: 0.6 });
      let n = 0; const book = (at, i) => prop(g, 'book' + n++, 'storybook', at, { size: [0.4, 0.1, 0.5], data: { hue: i } });
      const pile = () => [-3 + g.rand.range(-0.3, 0.3), 0.95 + Math.min(n, 14) * 0.07, -1.5 + g.rand.range(-0.8, 0.8)];
      const toss = async (i, dur = 0.6) => { const b = book([-7, g.rand.range(2, 5), g.rand.range(-6, 6)], i); g.sound('whoosh', { vol: 0.5 }); g.fx('fairy_dust', { pos: b.pos }); await g.arc(b, pile(), dur, { height: 1.2 }); g.sound('thud', { vol: 0.5, pos: b.pos }); g.fx('paper_burst', { pos: b.pos, scale: 0.5 }); };
      await g.cinema(async () => {
        g.cam.frame(gm, 'full', { angle: 0.5 }); gm.hold('book', 'hand_l'); g.sound('page_turn');
        await g.say('books.1'); gm.hold(null, 'hand_l'); toss(0);
        await g.say('books.2');
      });
      // Books come flying.
      shrek.place([1.5, 0, 0.5, W]); g.setControl('free'); g.abilities(['dodge', 'sprint']);
      const B = banter(g); B.add('books.3', 1.5, 'books.4', 1.5, 'books.5');
      const spots = ['shelves', 'shelves2', 'shelves3']; let k = 0;
      await survive(g, 13, { text: 'Dodge the flying storybooks!', bar: 'Fairy tales checked', gap: 0.8, r: 1.4, lives: 4, color: '#ff70c8', fill: 'rgba(255,100,200,0.35)', failText: 'Buried under happy endings.',
        clampTo: p => { p[0] = clamp(p[0], -1.8, 5.5); p[2] = clamp(p[2], -6, 6); },
        onWarn: h => { h.b = book(up(gm.pos, 1.2), k); h.from = [...h.b.pos]; gm.play('flick'); g.sound('wand', { vol: 0.3, rate: 1 + (k % 5) * 0.1 }); if (k++ % 4 === 3) glide(gm, spots[(k >> 2) % 3], 6); },
        onFly: (h, u) => { h.b.pos = mix(h.from, h.pos, u); h.b.pos[1] += Math.sin(u * Math.PI) * 2; h.b.rot[0] = u * 9; h.b.rot[2] = u * 5; },
        onLand: (h, hit) => { h.b.rot = [0, k, 0]; h.b.pos = [...h.pos]; g.fx('paper_burst', { pos: up(h.pos, 0.2), scale: 0.7 }); g.sound(hit ? 'bonk' : 'thud', { pos: h.pos, vol: 0.7 }); if (n > 30) h.b.remove(); } });
      for (const p of [...g.props.values()]) if (p.id.startsWith('book') && p.pos[1] > 0.1 && p.pos[0] > -2) p.remove();
      await B.flush(8); cheer(g, 200);
    } },

    { id: 'verdict', title: 'No Happy Endings', film: [2594, 2624], stage: 'pot-study', async run(g) {
      const shrek = g.hero('shrek', 'face_s', { control: 'none' }), donkey = g.spawn('donkey', [2.6, 0, 3.2, N]), puss = g.spawn('puss', [-1, 0, 3, N]);
      const gm = fairy(g, 'face'); g.music('tension', { level: 0.4 });
      for (let i = 0; i < 10; i++) prop(g, 'b' + i, 'storybook', [-3 + (i % 3) * 0.1, 0.95 + i * 0.08, -2 + (i % 4) * 0.3, i], { size: [0.4, 0.1, 0.5], data: { hue: i } });
      await g.cinema(async () => {
        g.cam.frame(gm, 'ots', { from: shrek, dur: 4, push: 0.15 }); await g.say('books.6');
      }, { keepCamera: true });
      g.cam.frame(shrek, 'close', { from: gm });
      await charge(g, { text: 'Hold {act} to stand up to her', label: 'Object', bar: 'Ogre temper', color: '#8fd14f', rate: 0.8, sound: 'grunt' });
      await g.cinema(async () => {
        await g.say('standoff.1', { move: 'point' });
        g.cam.frame(gm, 'close', { from: shrek }); await g.say('standoff.2');
        g.music('none', { fade: 0.1 });
        const elf = g.spawn('elf2', 'elf:worker', 'outside', { held: { hand_r: 'tray' } });
        g.sound('door_open'); g.prop('door').to({ state: 1 }, 0.5);
        donkey.place([1.2, 0, 4.2, 0.8]); cam(g, { pos: [4.6, 1.6, 2.6], look: [3, 1, 6.5], fov: 42 });
        await elf.walk('waiter'); elf.turn(shrek, true); await g.say('standoff.3');
        shrek.emote('sly'); g.music('scheme', { level: 0.4 });
        await g.talk(['standoff.4'], { shots: ['medium'] });
        g.cam.frame(gm, 'close', { from: shrek }); await g.say('standoff.5', { move: 'point' });
      });
      g.setControl('free'); donkey.follow(shrek, { gap: 1.5 }); puss.follow(shrek, { gap: 1 });
      g.say('standoff.6', { wait: false, move: 'beckon' });
      await g.reach('outside', { text: 'Leave. You have an idea.', r: 1.2 });
      await g.fadeOut(0.5);
    } },
  ],
});
