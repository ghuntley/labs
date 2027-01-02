import lines from './lines/dinner.js';
import { chapter, fit, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, glide, cut, door, shut, opened, secret, pick, ids, N, S, E, W, lerp, mix, clamp, aim } from './lib/kit.js';
import { choose3, duel, strike, nerve, crank, steady } from './lib/games.js';
import { TOP } from './stages/arr-dining.js';

function table(g, o = {}) {
  const seat = (a) => { a.mode = 'fixed'; return sit(a, null, 0.52, 'sit_table'); };
  const sh = seat(g.hero('shrek', 'shrek', { control: 'none' })), k = seat(npc(g, 'harold', 'harold')), fi = seat(npc(g, 'fiona', 'fiona')), q = seat(npc(g, 'lillian', 'lillian'));
  const d = o.donkey === false ? null : npc(g, 'donkey', 'donkey', { mode: 'fixed' });
  if (o.feast) g.prop('feast').show(true);
  return { sh, k, fi, q, d };
}
// Authored angles down and across the table.
const A = {
  shrek: [{ pos: [0.9, 1.9, -1.5], on: 'shrek', fov: 34 }, { pos: [-1.0, 1.8, -2.3], on: 'shrek', fov: 38 }],
  harold: [{ pos: [-0.8, 1.65, 1.8], on: 'harold', fov: 30 }, { pos: [0.9, 1.6, 2.6], on: 'harold', fov: 32 }],
  fiona: [{ pos: [1.0, 1.7, -1.5], on: 'fiona', fov: 32 }, { pos: [0.6, 1.65, -3.0], on: 'fiona', fov: 32 }],
  lillian: [{ pos: [-0.9, 1.65, 1.5], on: 'lillian', fov: 30 }, { pos: [-0.4, 1.6, 3.0], on: 'lillian', fov: 30 }],
  donkey: [{ pos: [-1.0, 1.85, -0.5], on: 'donkey', fov: 40 }, { pos: [-0.9, 1.9, 0.6], on: 'donkey', fov: 42 }],
  '*': { pos: [7, 2.4, 0], look: [0, 1.2, 0], fov: 55 },
};
const WIDE = { pos: [-6.8, 2.6, 3], look: [0, 1.2, -0.5], fov: 55 };
const talk = (g, l, o) => converse(g, l, A, { look: false, ...o });
const view = (g, who, i = 0, o = { blend: 0.3 }) => aim(g, who, A[who][i].pos, { fov: A[who][i].fov * 1.1, ...o });

export default chapter({ id: 'dinner', lines, stages: ['arr-dining'], cast: ['shrek', 'fiona', 'harold', 'lillian', 'donkey', 'chef', 'servant'], moves: ['sit_table', 'sit_eat', 'throw', 'tug', 'burp'], fx: ['food_splat'],
  scenes: [
    { id: 'manners', title: 'Mind Your Manners', film: [901, 945], stage: 'arr-dining', async run(g) {
      const { sh, k, fi, q } = table(g, { donkey: false }); g.music('awkward', { level: 0.3 });
      await g.cinema(async () => {
        await g.cam.shot({ pos: [0, 1.8, -2.3], look: [0, 1.6, -4.5], fov: 40, dur: 3.5, to: { pos: [1.6, 2.6, 6.8], look: [0, 1.3, -3] } });
        view(g, 'lillian', 0, {}); await g.wait(1); view(g, 'harold', 0, {}); await g.wait(1);
      });
      // Place setting seen from above Shrek's end. Looking toward -z, screen right is +x.
      const z = -3.5, names = ['Tiny fork', 'Soup spoon', 'Fish knife', 'Butter knife', 'Your hands'];
      const items = names.map((label, i) => { const x = (i - 2) * 0.38, p = [x, TOP, z]; if (i < 4) prop(g, 'cut' + i, 'cutlery', p, { size: [0.08, 0.03, 0.3], scale: 1.5, data: { v: i } }); return { label, pos: up(p, 0.05) }; });
      const esc = prop(g, 'esc', 'escargot', [0, TOP, -3.0], { size: [0.4, 0.1, 0.4] });
      g.cam.shot({ pos: [0, 3.1, -2.2], look: [0, TOP, -3.6], fov: fit(g, 44, 2.2, 2.6) });
      await choose3(g, { items, any: true, label: 'Use', pause: 1, rounds: [
        { want: 0, text: 'Which utensil for escargot?' }, { want: 1, text: 'And for the soup?' }, { want: 3, text: 'Now butter the roll.' }],
        onPick: (it, ok, r, i) => { if (ok) { g.toast('Fiona nods approvingly', 1.2); g.sound('glass_clink'); } else { g.toast(i === 4 ? 'Classic ogre technique' : 'The king winces', 1.2); g.sound(i === 4 ? 'munch' : 'sting_comic', { vol: 0.5 }); } } });
      await g.cinema(async () => {
        sh.play('eat'); g.sound('munch'); g.sound('crumble', { vol: 0.5 }); esc.remove(); g.after(0.7, () => g.fx('crumbs', { actor: sh, scale: 0.5 }));
        await talk(g, ['manners.1']);
        k.emote('disgust'); q.emote('disgust'); view(g, 'harold', 1, {}); await g.wait(1.2); k.emote('neutral'); q.emote('neutral');
        view(g, 'fiona', 0, {}); fi.play('burp'); g.sound('burp'); await g.wait(0.9); await talk(g, ['manners.2']);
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
        await d.run([-2.6, 0, 0.3]); d.mode = 'fixed'; d.play('leap', { dur: 0.6 }); await g.arc(d, [0, TOP, 0.5], 0.6, { height: 1, stay: true }); d.yaw = S;
        g.sound('glass_clink'); g.sound('crash', { vol: 0.5 });
        aim(g, d, [1.4, 2.5, 3.4], { fov: 42, dur: 3 }); d.play('wave'); await say(g, 'donkey.2');
        await talk(g, ['donkey.3', 'donkey.4']);
        g.cam.shot({ pos: [-3, 3, 4.5], look: [0.8, 1.2, 0.3], fov: 50 });
        await g.arc(d, g.stageDef.marks.donkey, 0.6, { height: 0.6, stay: true }); d.yaw = W;
        await talk(g, ['donkey.5']);
      });
    } },

    { id: 'soup', title: 'Lovely Broth', film: [966, 1009], stage: 'arr-dining', async run(g) {
      const { sh, fi, k } = table(g); g.music('awkward', { level: 0.4 });
      const bowl = prop(g, 'bowl', 'bowl', [0, TOP, -3.75], { size: [0.3, 0.15, 0.3] });
      view(g, 'shrek');
      await g.use(null, 'Sip the lovely broth');
      await g.cinema(async () => {
        view(g, 'shrek', 0, {}); sh.play('drink'); await bowl.to({ pos: sh.at(0.12, 1.6, 0.5), rot: [-0.7, 0, 0] }, 0.5); g.sound('slurp'); await g.wait(0.6); await bowl.to({ pos: [0, TOP, -3.75], rot: [0, 0, 0] }, 0.5);
        await talk(g, ['soup.1', 'soup.2', 'soup.3', 'home.1', 'home.2']);
        view(g, 'shrek'); await pick(g, 'pick', { prompt: 'Describe your estate', frame: false });
        await talk(g, 'swamp');
      });
    } },

    { id: 'children', title: 'Touchy Subjects', film: [1009, 1036], stage: 'arr-dining', async run(g) {
      const { sh, k } = table(g); g.music('tension', { level: 0.3 });
      await g.cinema(async () => {
        await talk(g, ['children.1']);
        g.cam.shot(WIDE); sh.play('cough'); k.play('cough'); g.sound('gulp'); g.sound('splash', { vol: 0.4 }); g.fx('sneeze', { actor: sh, color: '#c8e0ff' }); g.fx('sneeze', { actor: k, color: '#c8e0ff' }); await g.wait(1);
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
        g.cam.shot({ pos: [-1.5, 2.6, -3.6], look: [8, 1.8, 0], fov: 46 });
        g.music('fanfare', { level: 0.6 }); door(g, 'kdoors', 1, 0.4);
        chef.go([5, 0, -1.6, W], { speed: 3 }); crew.forEach((c, i) => c.run([[2.4, 0, -3.4, W], [2.3, 0, 3.4, W], [3.4, 0, 0.9, W]][i]));
        await g.wait(0.8); await say(g, 'feast.1'); await talk(g, ['feast.2']);
        g.prop('feast').show(true); g.sound('glass_clink'); for (const c of crew) c.hold(null);
        await g.cam.orbit([0, 0, 0], { abs: true, from: 0.3, to: 1.2, radius: 2.5, height: 8.5, up: 1, dur: 3, fov: 55 });
      });
      // Donkey samples the spread.
      g.possess(d, { control: 'none' }); g.music('comedy', { level: 0.5 });
      g.cam.shot({ pos: [0.1, 4.4, 0], look: [1.1, TOP + 0.1, 0], fov: fit(g, 52, 3.4, 3.5) });
      // Looking toward +x: screen right = +z.
      const dishes = [['Oysters', 'food'], ['Lobster', 'lobster'], ['Mystery jelly', 'pie'], ['Fancy tacos', 'food'], ['Roast', 'roast']].map(([label, m], i) => { const p = [0.7, TOP, (i - 2) * 0.6]; prop(g, 'dish' + i, m, p, { size: [0.35, 0.25, 0.35], data: { v: i } }); return { label, pos: up(p, 0.2) }; });
      let found = false;
      await choose3(g, { items: dishes, label: 'Sniff', tries: 3, pause: 0.9, rounds: [{ want: 3, text: "Help Donkey find his favourite dish" }],
        onMove: it => d.lookAt(it.pos), onPick: (it, ok) => { found ||= ok; d.play(ok ? 'eat' : 'shake_head'); g.sound(ok ? 'munch' : 'sniff'); if (!ok) g.toast('Not that one', 1); } });
      if (found) g.secret('Fancy tacos');
      d.lookAt(null); view(g, 'donkey', 0, {}); await say(g, 'secret.1');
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
      g.cam.shot({ pos: [0, 5.6, -9.6], look: [0, 0.2, -1.2], fov: fit(g, 58, 5, 7), blend: 0.5 });
      const B = banter(g); let n = 0;
      const beats = { 2: 'fight.8', 4: 'hit.2', 5: 'fight.9', 7: 'fight.10', 9: 'fight.11' };
      await duel(g, { me: sh, foe: k, hp: 10, foeName: "Harold's dignity", meName: "Shrek's shirt", kinds: ['food', 'pie', 'lobster', 'food'],
        text: 'Food fight! {move} to sidestep, {act} to throw',
        stand: (l, w) => [X(l), 0, w === 'me' ? -5.0 : 5.0], lane: (l, w) => [X(l), w === 'me' ? 1.6 : 1.35, w === 'me' ? -4.5 : 4.6],
        make: kind => prop(g, 'ammo' + n++, kind, [0, -5, 0], { size: [0.35, 0.3, 0.35], data: { v: n % 4 } }),
        onHit: h => { if (h === 1) B('hit.1'); if (beats[h]) B(beats[h]); g.prop('feast').set({ state: h / 10 }); },
        onHurt: h => { if (h === 1 && B.idle()) B('miss.2'); }, onDodge: () => { if (B.idle() && !g.vars.dear) { g.vars.dear = 1; B('miss.1'); } } });
      await B.done(8);
      await g.cinema(async () => {
        g.flash(0.3); sh.place([-3.2, 0, 0.6, S]); k.place([-3.2, 0, 2.4, N]);
      });
      const pig = prop(g, 'pig', 'roast', [-3.2, 1.0, 1.5], { size: [0.5, 0.5, 1] });
      sh.idle('tug'); k.idle('tug');
      g.cam.shot({ pos: [-7.2, 2.2, 1.5], look: [-3.2, 0.9, 1.5], fov: fit(g, 52, 4.8, 4) });
      await g.challenge('tug', { text: 'Tug of war over the roast! Tap {act}', label: 'Pull', update: v => { const z = lerp(2.1, 0.9, v); sh.pos = [-3.2, 0, z - 0.9]; k.pos = [-3.2, 0, z + 0.9]; pig.pos = [-3.2, 1.0 + Math.sin(g.time * 20) * 0.03, z]; } });
      await g.cinema(async () => {
        g.sound('splat'); g.fx('food_splat', { pos: pig.pos, scale: 2 }); pig.remove(); sh.idle('idle'); k.idle('idle'); sh.play('stagger'); k.play('stagger');
        g.music('none', { fade: 0.1 });
        await g.wait(0.6);
        for (const id of g.group('names')) { const a = g.speaker(g.lineDef(id)); if (a.data.seat || a === d) view(g, a.id, 1, { zoom: 0.9 }); else g.cam.frame(a, 'close', { angle: a === sh ? -0.6 : 0.6, zoom: 1.2 }); await g.say(id, { gap: 0.05 }); }
        await g.wait(0.8);
      });
    } },

    { id: 'fallout', title: 'Dessert Is Cancelled', film: [1103, 1114], stage: 'arr-dining', async run(g) {
      const { sh, k, fi } = table(g, { feast: true }); g.prop('feast').set({ state: 1 }); g.music('sorrow');
      stand(fi); fi.mode = 'ground'; fi.place([-2.6, 0, -2, W]);
      g.possess(fi, { cam: { dist: 3.5 } });
      g.coins([[-4, 0, -1.5], [-5.5, 0, -0.8], [-7, 0, 0]]);
      await g.reach('door', { text: 'Storm out of the dining hall', r: 1.5 });
      await g.cinema(async () => {
        await door(g, 'doors', 1, 0.4); g.cam.shot({ pos: [-11.5, 1.8, 1], look: [-6, 1.6, 0], fov: 45 });
        await fi.go([-9.8, 0, 0], { speed: 3 }); g.cam.shot({ pos: [-3.5, 2, 1.5], look: [-8, 1.8, 0], fov: 45 }); fi.show(false); await door(g, 'doors', 0, 0.3); g.sound('thud');
        view(g, 'harold', 0, {}); await g.wait(1.5); view(g, 'shrek', 0, { dur: 2.5, push: 0.2 }); sh.emote('sad'); await g.wait(2.5);
        await g.fadeOut(0.6);
      });
    } },
  ] });
