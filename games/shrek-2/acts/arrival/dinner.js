import lines from './lines/dinner.js';
import { chapter, fit, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, glide, cut, door, shut, opened, secret, pick, ids, N, S, E, W, lerp, mix, clamp } from './lib/kit.js';
import { choose3, duel, strike, nerve, crank, steady } from './lib/games.js';
import { TOP } from './stages/arr-dining.js';

function table(g, o = {}) {
  const seat = (a) => { a.mode = 'fixed'; return sit(a, null, 0.55, 'sit_table'); };
  const sh = seat(g.hero('shrek', 'shrek', { control: 'none' })), k = seat(npc(g, 'harold', 'harold')), fi = seat(npc(g, 'fiona', 'fiona')), q = seat(npc(g, 'lillian', 'lillian'));
  const d = o.donkey === false ? null : npc(g, 'donkey', 'donkey', { mode: 'fixed' });
  if (o.feast) g.prop('feast').show(true);
  return { sh, k, fi, q, d };
}
// Authored angles down and across the table.
const A = {
  shrek: [{ pos: [0.9, 1.85, -1.6], look: [0, 1.5, -4.9], fov: 36 }, { pos: [-1.2, 1.7, -2.6], look: [0, 1.45, -4.9], fov: 38 }],
  harold: [{ pos: [-0.8, 1.65, 2], look: [0, 1.35, 4.9], fov: 36 }, { pos: [1, 1.55, 2.9], look: [0, 1.4, 4.9], fov: 32 }],
  fiona: [{ pos: [0.9, 1.65, -1.4], look: [-1.8, 1.3, -2], fov: 38 }, { pos: [0.4, 1.6, -3.2], look: [-1.8, 1.3, -2], fov: 36 }],
  lillian: [{ pos: [-0.8, 1.65, 1.4], look: [1.8, 1.35, 2], fov: 36 }, { pos: [-0.3, 1.55, 3.2], look: [1.8, 1.35, 2], fov: 34 }],
  donkey: [{ pos: [-0.8, 1.9, -0.9], look: [1.4, 1.3, 0], fov: 40 }, { pos: [-0.6, 1.9, 1.2], look: [1.4, 1.3, 0], fov: 42 }],
  '*': { pos: [7, 2.4, 0], look: [0, 1.2, 0], fov: 55 },
};
const WIDE = { pos: [-6.8, 2.6, 3], look: [0, 1.2, -0.5], fov: 55 };
const talk = (g, l, o) => converse(g, l, A, { look: false, ...o });
const view = (g, who, i = 0) => g.cam.shot({ fov: 40, blend: 0.3, ...A[who][i] });

export default chapter({ id: 'dinner', lines, stages: ['arr-dining'], cast: ['shrek', 'fiona', 'harold', 'lillian', 'donkey', 'chef', 'servant'], moves: ['sit_table', 'sit_eat', 'throw', 'tug', 'burp'], fx: ['food_splat'],
  scenes: [
    { id: 'manners', title: 'Mind Your Manners', film: [901, 945], stage: 'arr-dining', async run(g) {
      const { sh, k, fi, q } = table(g, { donkey: false }); g.music('awkward', { level: 0.3 });
      await g.cinema(async () => {
        await g.cam.shot({ pos: [0, 1.8, -2.5], look: [0, 1.7, -5], fov: 40, dur: 3.5, to: { pos: [0, 2.2, 6.5], look: [0, 1.6, -5] } });
        g.cam.shot(A.lillian[0]); await g.wait(1); g.cam.shot(A.harold[0]); await g.wait(1);
      });
      // Place setting seen from above Shrek's end. Looking toward -z, screen right is +x.
      const z = -3.6, names = ['Tiny fork', 'Soup spoon', 'Fish knife', 'Butter knife', 'Your hands'];
      const items = names.map((label, i) => { const x = (i - 2) * 0.38, p = [x, TOP, z]; if (i < 4) prop(g, 'cut' + i, 'cutlery', p, { size: [0.08, 0.03, 0.3], data: { v: i } }); return { label, pos: up(p, 0.05) }; });
      const esc = prop(g, 'esc', 'escargot', [0, TOP, -3.1], { size: [0.4, 0.1, 0.4] });
      g.cam.shot({ pos: [0, 3.3, -2.2], look: [0, TOP, -3.5], fov: fit(g, 45, 2.1, 2.7) });
      await choose3(g, { items, any: true, label: 'Use', pause: 1, rounds: [
        { want: 0, text: 'Which utensil for escargot?' }, { want: 1, text: 'And for the soup?' }, { want: 3, text: 'Now butter the roll.' }],
        onPick: (it, ok, r, i) => { if (ok) { g.toast('Fiona nods approvingly', 1.2); g.sound('glass_clink'); } else { g.toast(i === 4 ? 'Classic ogre technique' : 'The king winces', 1.2); g.sound(i === 4 ? 'munch' : 'sting_comic', { vol: 0.5 }); } } });
      await g.cinema(async () => {
        sh.play('eat'); g.sound('munch'); g.sound('crumble', { vol: 0.5 }); esc.remove();
        await talk(g, ['manners.1']);
        k.emote('disgust'); q.emote('disgust'); g.cam.shot(A.harold[1]); await g.wait(1.2); k.emote('neutral'); q.emote('neutral');
        view(g, 'fiona'); g.sound('burp'); await g.wait(0.6); await talk(g, ['manners.2']);
      });
      view(g, 'shrek');
      await g.timing({ action: 'act', label: 'Laugh it off', window: 2.5 });
      await g.cinema(async () => {
        await talk(g, ['manners.3']); g.music('none', { fade: 0.1 });
        g.cam.shot(WIDE); g.sound('tick', { vol: 0.4 }); await g.wait(1.5);
        await talk(g, ['manners.4']);
      });
    } },

    { id: 'gatecrash', title: 'Not on the List', film: [945, 966], stage: 'arr-dining', async run(g) {
      const { sh, k, fi } = table(g, { donkey: false }); shut(g, 'doors');
      const d = g.hero('donkey', 'hall', { control: 'none' });
      g.cam.shot({ pos: [-3, 2.2, 3], look: [-8, 2, 0], fov: 50 });
      await say(g, 'donkey.1', { vo: true });
      await crank(g, { dur: 1.5, text: 'You are Donkey. Barge in! Tap {act}', label: 'Barge', gauge: 'Door', sound: 'knock', update: v => { g.prop('doors').state = Math.abs(Math.sin(v * 30)) * 0.06; } });
      g.possess(sh, { control: 'none' });
      await g.cinema(async () => {
        g.music('comedy'); g.sound('door_kick'); g.prop('doors').to({ state: 1 }, 0.25, 'out');
        g.cam.shot({ pos: [4, 3.5, 6], look: [-2, 1.2, 0], fov: 55 });
        await d.run([-3, 0, 0]); d.mode = 'fixed'; await g.arc(d, [0, TOP, 0.5], 0.6, { height: 1, stay: true }); d.yaw = S;
        g.sound('glass_clink'); g.sound('crash', { vol: 0.5 });
        await say(g, 'donkey.2');
        await talk(g, ['donkey.3', 'donkey.4']);
        await g.arc(d, g.stageDef.marks.donkey, 0.6, { height: 0.6, stay: true }); d.yaw = W;
        await talk(g, ['donkey.5']);
      });
    } },

    { id: 'soup', title: 'Lovely Broth', film: [966, 1009], stage: 'arr-dining', async run(g) {
      const { sh, fi, k } = table(g); g.music('awkward', { level: 0.4 });
      const bowl = prop(g, 'bowl', 'bowl', [0, TOP, -3.5], { size: [0.3, 0.15, 0.3] });
      view(g, 'shrek');
      await g.use(null, 'Sip the lovely broth');
      await g.cinema(async () => {
        bowl.show(false); sh.hold('goblet'); sh.play('drink'); g.sound('slurp'); await g.wait(1); sh.hold(null); bowl.show(true);
        await talk(g, ['soup.1', 'soup.2', 'soup.3', 'home.1', 'home.2']);
        view(g, 'shrek'); await pick(g, 'pick', { prompt: 'Describe your estate', frame: false });
        await talk(g, 'swamp');
      });
    } },

    { id: 'children', title: 'Touchy Subjects', film: [1009, 1036], stage: 'arr-dining', async run(g) {
      const { sh, k } = table(g); g.music('tension', { level: 0.3 });
      await g.cinema(async () => {
        await talk(g, ['children.1']);
        g.cam.shot(WIDE); sh.play('cough'); k.play('cough'); g.sound('gulp'); g.sound('splash', { vol: 0.4 }); g.fx('splash', { pos: sh.eye, scale: 0.4 }); g.fx('splash', { pos: k.eye, scale: 0.4 }); await g.wait(1);
        await talk(g, ids(g, 'children', 2, 4));
      });
      view(g, 'shrek', 1);
      await nerve(g, { dur: 6, text: 'Keep your temper. Hold {act} to breathe', label: 'Breathe', gauge: 'Temper', pokes: [[1, () => g.say('children.5', { wait: false })], [3, () => { view(g, 'harold', 1); g.say('children.6', { wait: false }); }]] });
      await g.until(() => !g.line, 4);
      await g.cinema(() => talk(g, ['children.7', 'children.8']));
    } },

    { id: 'feast', title: 'Dinner Is Served', film: [1036, 1055], stage: 'arr-dining', async run(g) {
      const { sh, d } = table(g); shut(g, 'kdoors');
      const chef = npc(g, 'chef', 'kitchen'), crew = [0, 1, 2].map(i => npc(g, 'crew' + i, 'servant', [11.5, 0, -1.2 + i * 1.2, W], { held: { hand_r: 'tray' } }));
      await g.cinema(async () => {
        g.cam.shot({ pos: [-2, 2.2, 0.5], look: [8, 2, 0], fov: 50 });
        g.music('fanfare', { level: 0.6 }); door(g, 'kdoors', 1, 0.4);
        chef.walk([4.5, 0, -1.5, W]); crew.forEach((c, i) => c.run([3.2, 0, -3 + i * 3.2, W]));
        await say(g, 'feast.1'); await talk(g, ['feast.2']);
        g.prop('feast').show(true); g.sound('glass_clink');
        await g.cam.orbit([0, 0, 0], { abs: true, from: 0.3, to: 1.2, radius: 2.5, height: 8.5, up: 1, dur: 3, fov: 55 });
      });
      // Donkey samples the spread.
      g.possess(d, { control: 'none' }); g.music('comedy', { level: 0.5 });
      g.cam.shot({ pos: [-1.6, 3.2, 0], look: [0.8, TOP, 0], fov: fit(g, 50, 3.1, 3.3) });
      // Looking toward +x: screen right = +z.
      const dishes = [['Oysters', 'food'], ['Lobster', 'lobster'], ['Mystery jelly', 'pie'], ['Fancy tacos', 'food'], ['Roast', 'roast']].map(([label, m], i) => { const p = [0.6, TOP + 0.05, (i - 2) * 0.6]; prop(g, 'dish' + i, m, p, { size: [0.35, 0.25, 0.35], data: { v: i } }); return { label, pos: up(p, 0.2) }; });
      let found = false;
      await choose3(g, { items: dishes, label: 'Sniff', tries: 3, pause: 0.9, rounds: [{ want: 3, text: "Help Donkey find his favourite dish" }],
        onPick: (it, ok) => { found ||= ok; d.play(ok ? 'eat' : 'shake_head'); g.sound(ok ? 'munch' : 'sniff'); if (!ok) g.toast('Not that one', 1); } });
      if (found) g.secret('Fancy tacos');
      view(g, 'donkey'); await say(g, 'secret.1');
      g.possess(sh, { control: 'none' });
    } },

    { id: 'duel', title: 'Food Fight', film: [1055, 1103], stage: 'arr-dining', async run(g) {
      const { sh, k, fi, q, d } = table(g, { feast: true }); g.music('argument', { level: 0.8 });
      await g.cinema(async () => {
        k.hold('knife'); k.play('carve', { upper: true }); await talk(g, ids(g, 'fight', 1, 5));
        sh.hold('drumstick'); await talk(g, ['fight.6', 'fight.7']); k.hold(null); sh.hold(null);
      });
      stand(sh); stand(k); sh.idle('fight_idle'); k.idle('fight_idle'); g.music('fight', { level: 0.9 });
      // Seen from behind Shrek looking +z: screen right = -x.
      const X = l => -(l - 1) * 1.1;
      g.cam.shot({ pos: [0, 4.4, -9.3], look: [0, 1.0, 1], fov: 52, blend: 0.5 });
      const B = banter(g); let n = 0;
      const beats = { 2: 'fight.8', 4: 'hit.2', 5: 'fight.9', 7: 'fight.10', 9: 'fight.11' };
      await duel(g, { me: sh, foe: k, hp: 10, foeName: "Harold's dignity", meName: "Shrek's shirt", kinds: ['food', 'pie', 'lobster', 'food'],
        text: 'Food fight! {move} to sidestep, {act} to throw',
        stand: (l, w) => [X(l), 0, w === 'me' ? -5.2 : 5.2], lane: (l, w) => [X(l), 1.5, w === 'me' ? -4.8 : 4.8],
        make: kind => prop(g, 'ammo' + n++, kind, [0, -5, 0], { size: [0.35, 0.3, 0.35], data: { v: n % 4 } }),
        onHit: h => { if (h === 1) B('hit.1'); if (beats[h]) B(beats[h]); g.prop('feast').set({ state: h / 10 }); },
        onHurt: h => { if (h === 1 && B.idle()) B('miss.2'); }, onDodge: () => { if (B.idle() && !g.vars.dear) { g.vars.dear = 1; B('miss.1'); } } });
      await B.done(8);
      await g.cinema(async () => {
        g.flash(0.3); sh.place([-2.4, 0, 0.4, S]); k.place([-2.4, 0, 2.6, N]); fi.place([-2.6, 0, -2.6, E]);
      });
      const pig = prop(g, 'pig', 'roast', [-2.4, 1.1, 1.5], { size: [0.5, 0.5, 1] });
      sh.idle('tug'); k.idle('tug');
      g.cam.shot({ pos: [-6.5, 2.2, 1.5], look: [-2.4, 1.4, 1.5], fov: 50 });
      await g.challenge('tug', { text: 'Tug of war over the roast! Tap {act}', label: 'Pull', update: v => { pig.pos = [-2.4, 1.1 + Math.sin(g.time * 20) * 0.03, lerp(2, 1, v)]; } });
      await g.cinema(async () => {
        g.sound('splat'); g.fx('food_splat', { pos: pig.pos, scale: 2 }); pig.remove(); sh.idle('idle'); k.idle('idle'); sh.play('stagger'); k.play('stagger');
        g.music('none', { fade: 0.1 });
        for (const id of g.group('names')) { const a = g.speaker(g.lineDef(id)); g.cam.frame(a, 'close', { angle: 0.3, zoom: 1.35 }); await g.say(id, { gap: 0.05 }); }
        await g.wait(0.8);
      });
    } },

    { id: 'fallout', title: 'Dessert Is Cancelled', film: [1103, 1114], stage: 'arr-dining', async run(g) {
      const { sh, k, fi } = table(g, { feast: true }); g.prop('feast').set({ state: 1 }); g.music('sorrow');
      stand(fi); fi.mode = 'ground'; fi.place([-2.8, 0, -2, W]);
      g.possess(fi, { cam: { dist: 3.5 } });
      g.coins([[-4, 0, -1.5], [-5.5, 0, -0.8], [-7, 0, 0]]);
      await g.reach('door', { text: 'Storm out of the dining hall', r: 1.5 });
      await g.cinema(async () => {
        await door(g, 'doors', 1, 0.4); g.cam.shot({ pos: [-11.5, 1.8, 1], look: [-6, 1.6, 0], fov: 45 });
        await fi.go([-10, 0, 0], { speed: 3 }); fi.show(false); await door(g, 'doors', 0, 0.3); g.sound('thud');
        g.cam.shot(A.harold[0]); await g.wait(1.5); g.cam.shot({ ...A.shrek[0], dur: 2.5, to: { pos: [0.6, 1.9, -2.4] } }); sh.emote('sad'); await g.wait(2.5);
        await g.fadeOut(0.6);
      });
    } },
  ] });
