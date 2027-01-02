import lines from './lines/secret.js';
import { G, P, act, approach, banter, beat, chapter, chat, cut, dip, during, face, film, go, here, hold, lie, open, prop, pursue, rel, remember, reveal, run, scene, scrub, sit, sneakUp, stand, steadyOn, steps, talk, trace, walkTalk } from '../swamp/kit/index.js';
import { at, cam, comeOut, heldFlower, shape } from './common.js';

const PI = Math.PI, IN = { kit: 'roam', cam: { dist: 3.4 } };
const FLOOR = [at(-2, -1.5), at(1.5, 0), at(-1.5, 2.5), at(0.5, -2.5), at(2.5, 2.5)];
const pairIn = g => { const d = g.hero('donkey', 'donkey', IN), f = g.add('fiona:ogre', 'fiona'); face(d, f); return { d, f }; };
// A pale shaft of moonlight on the floor.
const moon = g => g.emit('motes_blue', { pos: [-0.5, 2, -1.5], size: [4, 4, 4] });

export default chapter('secret', lines, 'donkey fiona:ogre shrek', [
  scene('enter', 'Hide and Seek', [3670, 3712], 'duloc-millin', async g => {
    const d = g.hero('donkey', 'start', IN), f = g.add('fiona:ogre', 'shadow', { fx: { shadow: 1 } });
    f.show(false); moon(g);
    open(g, 'suspense');
    g.secret('flour', 'secret', 'A pinch of the miller\'s finest flour');
    await film(g, () => reveal(g, [2, 4.5, 4], [1.5, 2.5, 4.5], [-0.5, 1.5, -2], 2.5, { fov: 55 }));
    await steps(g, [
      { at: at(3, 2), label: 'Sniff behind the sacks', lines: 'enter.1', anim: 'sniff', sound: 'sniff', fx: 'dust', r: 1.6 },
      { at: at(-3, 2), label: 'Peek behind the crates', lines: 'enter.2', anim: 'look_around', sound: 'creak', fx: 'dust', r: 1.6, do: () => { d.play('startle'); } },
    ], { text: 'Look for Fiona in the dark mill' });
    await film(g, async () => {
      f.show(true); f.turn(at(0, -6), true);
      g.sound('creak'); cam(g, [1.5, 1.6, 3], [-1, 1.4, -3.6], 45);
      await beat(g, 1.2);
    });
    await g.reach(at(0.5, 2.5), { text: 'Something is moving in the shadows', r: 1.5 });
    await sneakUp(g, [at(0.5, 2.5), at(0, 0.5), at(-0.3, -1)], f, { dur: 4, text: 'Creep closer. Hold {use}, and freeze when the shadow stirs', label: 'Closer', warnSound: 'creak', seenSound: 'squeak',
      cam: () => cam(g, [2.6, 2.2, 3.6], [-0.5, 1.2, -1.5], 52, { blend: 0.5 }) });
  }),

  scene('reveal', 'This Is Me', [3712, 3742], 'duloc-millin', async g => {
    const d = g.hero('donkey', at(-0.3, -1, PI), IN), f = g.add('fiona:ogre', 'shadow', { fx: { shadow: 1 } });
    moon(g); g.music('peril', { energy: 0.6 });
    await film(g, async () => {
      cam(g, [1.2, 1.3, 1.5], [-1, 1.5, -3.4], 45);
      await go(g, f, at(-0.8, -2.6), { max: 2 });
      f.turn(d, true); f.fx('shadow', 0); g.sound('sting_shock');
      g.cam.frame(f, 'medium', { with: d }); await beat(g, 0.8);
      g.cam.frame(d, 'close', { with: f }); d.play('rear'); await g.say('reveal.1');
    });
    // Donkey bolts for the door.
    f.run(at(0, 1), { speed: 3 }); g.cam.watch(f);
    await during(g, 'reveal.2', () => g.reach(at(0, 4.3), { text: 'Run for the door!', r: 1.3 }));
    g.cam.watch(null);
    await film(g, async () => {
      cam(g, [3, 1.8, 2], [0, 1.3, 3.5], 50);
      await run(g, f, at(0.8, 2.8), { max: 2 }); face(d, f);
      g.cam.frame(d, 'two', { with: f });
      await talk(g, 'reveal:3-4', { turn: true });
    });
    await here(g, () => during(g, 'reveal.5', () => scrub(g, { strokes: 12, text: 'Shout into her belly to rescue the princess! Shake with {move}', label: 'Rescue', button: 'Shout', sound: 'thud', body: false, world: true,
      onStroke: (g, n) => { if (n % 3 === 1) { d.play('headbutt', { dur: 0.5 }); f.play('facepalm', { dur: 0.8 }); } } })), { with: f });
    g.music('none');
    await chat(g, 'reveal.6', { shots: ['close'] });
  }),

  scene('spell', 'The Curse', [3742, 3818], 'duloc-millin', async g => {
    const { d, f } = pairIn(g); moon(g);
    g.music('longing', { energy: 0.3 });
    await chat(g, 'know:1-2', { turn: true });
    await pursue(g, f, FLOOR, 'know:3-5', { text: 'Follow Fiona and hear her out', speed: 1.8, r: 3, rest: 2.5 });
    await approach(g, d, f, 2.4);
    // The spell, told in moonlight.
    await film(g, async () => {
      f.look([3, 7.5, -3]); await talk(g, 'spell.1');
      g.music('stars', { energy: 0.4 });
    });
    const c = [0, 2.3, -1.6], R = 0.9;
    const orb = shape(g, 'ball', [c[0] + R, c[1], c[2]], [0.35, 0.35, 0.35], { color: '#ffc860', glow: 2, mid: true });
    const motes = g.emit('magic_motes', { pos: c, size: [3, 3, 1] });
    const pts = Array.from({ length: 7 }, (_, i) => { const a = i / 6 * PI * 2; return [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R * 0.7, c[2]]; });
    const stars = prop(g, 'cycle', 'k_stars', c, [2, 2, 2], { data: { pts: pts.map(p => [p[0] - c[0], p[1] - c[1], 0]), s: 0.5 } });
    await dip(g, () => { f.place(at(-1.5, -1.2, 0.5)); d.place(at(1.5, -1.0, -0.6)); face(d, f); }, 0.25);
    await here(g, () => during(g, 'spell.2', () => trace(g, { world: pts, radius: 0.2, text: 'Follow the turning of sun and moon with {move}', label: 'The curse', sound: 'twinkle',
      onPoint: (g, k) => { stars.state = k + 1; orb.to({ pos: pts[k] }, 0.6); g.fx('sparkle', { pos: pts[k], scale: 0.6 }); f.fx('magic', k % 2 ? 0.5 : 0.1); } })),
      { cam: { from: [0, 2.0, 3.4], at: [0, 1.9, -1.4], fov: 50 } });
    f.fx('magic', 0); motes.stop(); g.removeProp(orb); g.removeProp(stars);
    g.music('longing', { energy: 0.3 });
    await chat(g, 'spell:3-4', { turn: true });
    await pursue(g, f, [at(1.5, 1.5), at(-2, 1.5), at(-1, -2)], 'spell:5-6', { text: 'Stay close while Fiona explains', speed: 1.8, r: 3, rest: 3 });
  }),

  scene('comfort', 'Round the Clock', [3818, 3854], 'duloc-millin', async g => {
    const { d, f } = pairIn(g); moon(g);
    sit(f, 'fiona', 0, 'sit_ground'); f.emote('sad');
    g.music('sorrow', { energy: 0.3 });
    await act(g, f, 'Comfort Fiona', () => during(g, 'comfort.1', () => steadyOn(g, { actor: f, dur: 6, text: 'Nuzzle Fiona gently. Hold {use} to lean in', label: 'Comfort', goalLabel: 'Cheered up', button: 'Nuzzle', good: 'smile', bad: 'sad',
      onUpdate: st => { if (st.inside && !d.act) d.play('nuzzle', { dur: 1.5 }); } })), { text: 'Go and comfort Fiona', r: 2.2, stand: rel(g, f, 0.6, 1.6), with: f });
    await chat(g, 'comfort.2');
    await film(g, async () => { stand(f); f.emote('neutral'); face(d, f); await talk(g, 'comfort.3', { turn: true }); });
    await pursue(g, f, [at(1.5, -1), at(-1.5, 2), at(1, 2.5)], 'comfort:4-5', { text: 'Keep trying to talk her round', speed: 1.8, r: 3, rest: 2 });
    await approach(g, d, f, 2.4);
    await chat(g, 'comfort:6-7', { turn: true, shots: ['medium', 'close'], on: { 'comfort.7': () => { g.music('tender'); } } });
  }),

  scene('flower', 'A Flower for Fiona', [3854, 3880], 'duloc-mill/night', async g => {
    const s = g.hero('shrek', [22, 22]); s.turn([16, 14], true);
    g.music('tender', { energy: 0.4 });
    g.secret('petal', [26, 12], 'A sunflower petal Shrek dropped');
    const picks = { a: [18, 18], b: [21, 15], c: [16, 21] };
    const fl = Object.fromEntries(Object.entries(picks).map(([k, p], i) => [k, prop(g, 'pick' + k, 'dl_tallflower', p, [0.6, 2, 0.6], { scale: [1, 0.8, 1.15][i], yaw: 0.8 })]));
    const k = await g.pick({ a: { at: picks.a, label: 'Pick the bright one' }, b: { at: picks.b, label: 'Pick the little one' }, c: { at: picks.c, label: 'Pick the tall one' } }, { text: 'Pick a sunflower for Fiona' });
    s.play('pluck'); g.sound('pop'); g.fx('petals', { at: picks[k], up: 1.6 }); g.score(50);
    g.removeProp(fl[k]);
    heldFlower(g, s); remember(g, 'flower', k);
    g.toast({ a: 'Bright and cheerful. Just right.', b: 'Small, but sweet.', c: 'A flower fit for a princess.' }[k], 2.5);
    await walkTalk(g, [[10, 10]], 'flower.1', { text: 'Rehearse on the way to the mill' });
    await walkTalk(g, [[6, 0], [-1, 1]], 'flower.2', { text: 'Keep rehearsing' });
    await g.reach(G(g, 'door', 1.2, 0.5), { text: 'Go to the mill door', r: 1.8 });
    s.turn('door', true);
    await chat(g, 'flower.3', { before: () => { s.play('facepalm'); }, shots: ['medium'] });
  }),

  scene('overhear', 'The Wrong Half', [3880, 3910], 'duloc-mill/night', async g => {
    const s = g.hero('shrek', G(g, 'door', 0.6, 0.3)); s.turn('door', true);
    const fl = heldFlower(g, s);
    // Voices behind the door.
    for (const w of ['fiona:ogre', 'donkey']) g.add(w, [-10, -4], { mode: 'fixed', visible: false, solid: false });
    g.music('none');
    await g.use('door', 'Reach for the door', { text: 'Knock on the mill door', r: 2.5 });
    s.play('use');
    await film(g, async () => { g.cam.frame(s, 'medium', { angle: 0.9 }); s.emote('surprise'); await g.say('overhear.1'); });
    g.music('sorrow', { energy: 0.4 });
    await here(g, async () => {
      const b = banter(g, ['overhear.2'], { on: { 'overhear.2': () => { s.emote('sad'); } } });
      await g.games.steady({ dur: 6, fit: false, text: 'Listen at the door. Hold {use} to lean closer', label: 'Listen', goalLabel: 'Overheard', button: 'Lean in',
        onUpdate: st => { s.pitch = st.v * 0.12; } });
      await b.wait(10);
    }, { face: 'door', pose: 'eavesdrop', cam: () => g.cam.frame(s, 'medium', { angle: 1.1 }) });
    s.pitch = 0;
    await film(g, async () => {
      g.cam.frame(s, 'close', { angle: 0.9 });
      await g.say('overhear.3');
      fl.drop(); g.sound('cloth');
      cam(g, P(g, s, 3, 0.6, 3), P(g, s, 0.3, 0.3, 0.3), 45); await beat(g, 1.2);
      s.turn(null); s.pose('trudge'); s.walk([8, 14], { speed: 1.4 });
      await reveal(g, [-1, 16, 6], [0, 17, 8], [-2, 13, 2], 3, { fov: 50 });
    });
  }),

  scene('promise', 'Swear It', [3910, 3941], 'duloc-millin', async g => {
    const { d, f } = pairIn(g); moon(g);
    g.music('longing', { energy: 0.3 });
    await chat(g, 'promise:1-2', { turn: true });
    await pursue(g, f, [at(1.5, 0.5), at(-1.5, 2)], 'promise.3', { text: 'Plead with Fiona', speed: 2, r: 3 });
    await approach(g, d, f, 2.2);
    await chat(g, 'promise.4', { turn: true });
    await here(g, () => hold(g, 'Give Fiona your word', { hold: 1.2 }), { with: f });
    await chat(g, 'promise.5', { turn: true });
    await cut(g, 'duloc-mill/night');
    const d2 = g.hero('donkey', 'door'); d2.show(false);
    prop(g, 'dropped', 'dl_sunflower', G(g, 'door', 1, 1.2), [0.3, 0.7, 0.3], { rot: [1.5, 0.6, 0] });
    await film(g, async () => {
      cam(g, [0.5, 13.6, -4.5], [-3.6, 13.2, -1.2], 48, { on: d2 });
      await comeOut(g, d2, G(g, 'door', 1.5, 0.6));
    });
    await walkTalk(g, [[3, 5]], 'promise.6', { text: 'Trudge back to the campfire' });
    await film(g, async () => { lie(d2, null, 0, 'lie'); d2.play('sigh'); await reveal(g, [10, 15, 14], [14, 18, 20], [-2, 14, 0], 3, { fov: 50 }); });
  }),
], { sets: ['duloc-mill'] });
