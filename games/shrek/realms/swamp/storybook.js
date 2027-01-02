import lines from './lines/storybook.js';
import { BOOK, bookShot, onBook, readSpread } from './sets/book.js';
import { G, act, around, beat, burst, chapter, cheer, chores, cover, crowd, dip, each, film, fry, gag, glide, go, heard, here, impact, mash, offset, open, paintOn, pourIn, press, prop, quip, reveal, scene, scrub, sit, stand, swing, talkLen, wind } from './kit/index.js';

export default chapter('storybook', lines, 'shrek villager villagerf', [
  scene('book', 'Once Upon a Time', [62, 117], 'swamp-book', async g => {
    const s = g.hero('shrek', [0, 0, -6, 0], { control: 'none' }); s.show(false);
    const page = g.prop('page'), cover = g.prop('cover'), hand = g.prop('hand'), torn = g.prop('torn'), { w, h } = BOOK;
    cover.set({ state: 1 });
    g.music('fairytale');
    bookShot(g, [w / 2, 0, w * 1.5, h * 1.7, { lean: 0.5, side: -0.3 }], [w / 2, 0, w * 1.25, h * 1.3, { lean: 0.38, side: -0.12 }], { dur: 3.5, ease: 'out' });
    await beat(g, 1.2);
    await g.use(null, 'Open the book');
    g.sound('creak'); g.sound('page');
    readSpread(g, 0, talkLen(g, 'book.1') + 1.8, { blend: 1.8 });
    await cover.to({ state: 0 }, 1.8);
    g.sound('thud', { vol: 0.3 });
    for (let i = 0; i < 5; i++) {
      await g.say('book.' + (i + 1));
      if (i < 4) {
        await g.use(null, 'Turn the page', { sound: 'page_turn' });
        readSpread(g, i + 1, talkLen(g, 'book.' + (i + 2)) + 1.4, { blend: 1.4 });
        await page.to({ state: i + 1 }, 1.4, 'inOut');
      }
    }
    g.music('none', { fade: 0.3 });
    const said = g.say('rip.1');
    const tall = g.aspect < 1.1, tx = tall ? w * 0.55 : w * 0.42, tw = tall ? w * 1.2 : w * 1.5;
    bookShot(g, [tx, -0.04, tw, h * 1.2, { lean: 0.3, side: -0.12 }], [tx + 0.03, -0.03, tw * 0.95, h * 1.14, { lean: 0.3, side: -0.05 }], { dur: 3, blend: 0.6 });
    await hand.to({ state: 1 }, 0.8, 'out'); g.sound('page');
    let k = 0;
    await mash(g, 'Tear out the page', { count: 5, during: v => { torn.state = Math.max(torn.state, v * 0.45); const n = Math.floor(torn.state / 0.11); if (n > k) { k = n; g.sound('paper_rip', { vol: 0.5, rate: 1 + n * 0.06 }); g.shake(0.12); } } });
    g.sound('paper_rip'); g.fx('paper', { pos: onBook(0.1, 0.1, 0), scale: 0.5 }); g.shake(0.25);
    await torn.to({ state: 0.5 }, 0.2, 'linear');
    await torn.to({ state: 1 }, 0.55, 'in');
    await said; await beat(g, 0.3); g.sound('flush'); await g.fadeOut(0.7);
  }),

  scene('morning', 'A Filthy Morning', [117, 160], 'swamp-home', async g => {
    const s = g.hero('shrek', 'outIn');
    g.music('romp', { energy: 0.4 });
    g.cam.shot({ from: [-8, 1.6, 3.5], at: [-16.5, 1.6, 0], fov: 45 });
    g.control = 'none';
    await press(g, 'Kick the door open', { action: 'hit', window: 4 });
    await film(g, async () => {
      g.energy(0.8); swing(g, 'outdoor', 1, 0.25, 'door_burst'); impact(g, 'outhouse', { sound: 'wood_crack' });
      await go(g, s, 'outFront', { direct: true }); s.play('stretch');
      g.cam.frame(s, 'medium');
      await g.say('out.1');
      open(g); await reveal(g, [10, 3, 22], [4, 5, 14], [0, 5, -12], 3.2);
    });
    g.control = 'walk';
    g.secret('snail', 'secret3', 'A prize-winning swamp snail');
    gag(g, [-6.6, -5.3], 'Taste the brew', 'gag.1', { anim: 'drink', sound: 'slurp' });
    await chores(g, 'Enjoy your morning routine', {
      mud: ['showerLever', 'Take a mud shower', async () => {
        quip(g, 'mud.1'); s.emote('grin');
        await pourIn(g, [-14.8, 3.4, 15.1], [-14.8, 2.0, 15.1], { text: 'Hold {use} to pour the mud', label: 'Mud', button: 'Pour', rounds: 2, sound: 'mud_squelch', color: '#8a6440', r: 0.22, body: false,
          onUpdate: st => { g.prop('bucket').state = 0.3 + st.flow * 0.6; s.fx('mud', Math.min(1, (st.r + st.v) / 2)); if (st.flow > 0.4 && Math.floor(st.t * 4) !== st.k) { st.k = Math.floor(st.t * 4); g.fx('mud_splash', { pos: [-15, 2.1, 15], scale: 0.7 }); } },
          onRound: () => burst(g, 'mud_splash', s, 'splash', { up: 1.8 }) });
        g.prop('bucket').to({ state: 0 }, 0.4); s.play('shake_off'); s.emote('neutral'); await heard(g);
      }, { stand: 'shower' }],
      teeth: ['basin', 'Brush your teeth', async () => {
        s.hold('toothbrush'); quip(g, 'teeth.1');
        s.emote('grin');
        await scrub(g, { text: 'Scrub those teeth with {move}', label: 'Sparkle', color: '#9ac040', world: true, body: false, reach: s.at(0.1, 1.62, 0.62), span: 0.12, onStroke: (g, n) => { if (n % 2 === 0) g.fx('goo', { pos: s.at(0, 1.8, 0.45), scale: 0.4 }); } });
        s.hold(null); s.reach = {}; await heard(g);
        await go(g, s, 'mirror'); s.turn(g.spot('mirror').yaw, true); g.cam.frame(s, 'close', { angle: 0.5 }); s.emote('grin');
        await g.say('teeth.2'); burst(g, 'glass_break', [-12.5, 1.9, 20.1], 'glass_break', { up: 0 }); s.play('laugh'); await beat(g, 1); s.emote('neutral');
      }, { stand: 'basin' }],
      burp: [[-8, 8], 'Let out a mighty burp', async () => {
        await g.games.charge({ text: 'Hold {use} and release for a mighty burp', label: 'Burp', button: 'Burp', rounds: 2, onUpdate: st => { s.fx('inflate', st.v * 0.6); s.emote(st.v > 0.3 ? 'effort' : 'neutral'); }, onRound: () => { s.play('burp'); g.sound('burp'); g.fx('stink', { pos: s.at(0, 1.9, 0.6) }); g.shake(0.3); } });
        s.fx('inflate', 0); s.emote('neutral');
      }, { zoom: 0.8, ang: 0.5 }],
    }, { label: 'Chores' });
  }),

  scene('fishing', 'Ogre-Style Fishing', [160, 192], 'swamp-home', async g => {
    const s = g.hero('shrek', [6, 8, 0, 1.57]);
    g.music('romp');
    g.secret('boot', 'secret2', 'A very old left boot');
    await g.use('shore', 'Go fishing', { text: 'Catch some supper in the pond' });
    await hop(g, s);
    await here(g, async () => {
      await g.say('fish.1');
      await g.games.charge({ text: 'Build up pressure with {use}, then let go', label: 'Pressure', button: 'Squeeze', zone: [0.7, 0.95], rate: 0.5, onUpdate: st => s.fx('inflate', st.v * 0.5) });
      s.fx('inflate', 0); g.sound('fart'); g.sound('splash_big'); g.shake(0.5);
      for (let i = 0; i < 5; i++) g.fx('bubbles_pop', { pos: [19 + Math.sin(i * 1.3) * 3, -0.7, 6 + Math.cos(i * 1.3) * 3], scale: 2 });
      g.fx('stink', { pos: [19, 0, 6], scale: 2 });
      const fish = [0, 1, 2, 3, 4].map(i => prop(g, 'fish' + i, 'sw_fish', [17 + (i % 3) * 2, -0.8, 3 + i * 1.6], [0.5, 0.3, 0.8], { scale: 2.5, yaw: i }));
      fish.forEach((f, i) => g.arc(f, [f.pos[0], -0.78, f.pos[2]], 0.8 + i * 0.1, { height: 2.5 }));
      await g.say('fish.2');
      await g.games.aim({ targets: fish.map(f => ({ at: f })), text: 'Scoop up the fish with {hit}', button: 'Grab', label: 'Fish', projectile: null, fx: 'splash', hitSound: 'plop', anim: 'grab', onHit: (g, i) => fish[i].show(false) });
    }, { cam: { from: [15, 2.2, 10.5], at: [19, -0.3, 6], fov: 52 } });
    await g.arc(s, 'shore', 0.8, { height: 1.2, walk: true });
    await g.use('slide', 'Climb into the hollow log', { text: 'Take the shortcut home' });
    await dip(g, () => { s.place('slideTop'); g.cam.shot({ from: [-11, 2.5, 0], at: s, fov: 50 }); }, 0.2);
    await here(g, async () => {
      s.pose('slide'); quip(g, 'slide.1', { now: true }); g.sound('whoosh_big');
      await glide(g, s, [[-27, 3.6, -12], [-23, 2.0, -10], [-18.5, 0.1, -7.8], [-14, 0, -5]], 2.2, { ease: 'in', mode: 'walk' });
      s.pose(null); impact(g, s, { sound: 'land_heavy', fx: 'leaves', scale: 2 }); s.play('celebrate'); await heard(g);
    }, { cam: { from: [-11, 2.5, 0], at: s, fov: 50, blend: 0 } });
    const ey = 2.6 + Math.PI, board = offset([11.5, 1.05, 19], ey, 0, 0, 0.32);
    await act(g, 'easel', 'Paint a warning sign', async () => {
      s.hold('sw_brush'); quip(g, 'sign.1');
      await paintOn(g, board, ey, [[0.12, 0.92], [0.3, 0.72], [0.5, 0.8], [0.7, 0.72], [0.88, 0.92], [0.8, 0.3], [0.5, 0.12], [0.2, 0.3], [0.26, 0.7]], { text: 'Paint a fearsome ogre face', label: 'Menace', size: [1.15, 1.05], color: '#5a8a2a', fill: 'rgba(120,170,60,0.85)', face: true, ang: 0.45 });
      s.hold(null); await heard(g); g.cam.frame(s, 'medium'); await g.say('sign.2');
    }, { text: 'Paint a fresh warning sign', stand: [...offset([11.5, 0, 19], ey, 1.35, 0, 0.75), ey + Math.PI + 0.8], face: [11.5, 19] });
    await g.fadeOut(0.6);
  }),

  scene('village', 'The Mob Gathers', [192, 214], 'swamp-village', async g => {
    const v = g.hero('villager:farmer', 'start', { id: 'v1', name: 'Farmer', kit: 'stroll' });
    const mob = crowd(g, ['villager', 'villager:old', 'villagerf', 'villager:farmer'], around(g, 'map', 3, 5, 0.6, 5), { held: ['torch', 'pitchfork'], ids: ['man2'] });
    g.music('mischief');
    await film(g, () => reveal(g, [4, 9, 32], [2, 4, 26], [0, 1, 0], 3));
    g.secret('pitchfork', 'secret', 'A bent pitchfork tine');
    await g.tasks({
      torch: { at: 'torch', label: 'Grab a torch', anim: 'pick_up', do: () => { v.hold('torch'); g.sound('ignite'); } },
      fork: { at: 'fork', label: 'Grab a pitchfork', anim: 'pick_up', do: () => { v.hold('pitchfork', 'handL'); } },
      board: { at: 'board', label: 'Read the reward notice', do: () => { g.toast('Reward: one sack of turnips for the ogre.'); } },
    }, { text: 'Get ready for the ogre hunt', label: 'Ready' });
    await g.use(G(g, 'map', 0, 3), 'Join the mob', { text: 'Join the mob' });
    await film(g, async () => {
      g.cam.shot({ from: [5, 2.5, 7], at: [0, 1.3, 0], fov: 45 });
      await g.say('village.1'); cheer(g, mob, { sound: 'boo' }); await g.say('village.2');
      each(mob, (a, i) => { a.pose('march'); a.walk(G(g, 'map', (i - 2) * 1.5, 25)); });
      await reveal(g, [3, 1.5, 12], [5, 6, 16], [0, 1.5, 4], 2.5);
      await g.fadeOut(0.5);
    });
  }),

  scene('evening', 'Supper for One', [214, 233], 'swamp-hut', async g => {
    const s = g.hero('shrek', 'start', { kit: 'stroll', cam: { dist: 3.6 } });
    g.music('swamp', { energy: 0.3 });
    await act(g, 'hearth', 'Fry the fish', () => fry(g, [1.0, 1.0, -4.6], { legs: 1.0, n: 3, sides: 1, kind: 'fish', size: 0.3, text: 'Flip each fish while it is golden', ang: 1.9 }), { text: 'Cook your supper', pose: 'cook', stand: 'hearth' });
    await act(g, 'tableBy', 'Make an earwax candle', async () => {
      const c = prop(g, 'candle', 'sw_candle', [2.9, 1.0, 0.8], [0.2, 0.4, 0.2], { scale: 0.3 });
      await wind(g, c, { spin: true, text: 'Twist the earwax into a candle', label: 'Candle', turns: 3, sound: 'mud_squelch', button: 'Twist', onUpdate: st => { c.scale = 0.3 + st.p * 0.7; } });
      c.scale = 1; g.sound('ignite'); g.emit('candle', { pos: [2.9, 1.36, 0.8] });
      await g.say('wax.1');
    }, { text: 'Make a candle from earwax', face: 'table', pose: 'work' });
    await g.use('chairBy', 'Settle into your chair', { text: 'Put your feet up' });
    await film(g, async () => {
      sit(s, 'chair', 0.58); g.cam.frame(s, 'medium', { push: 0.12, dur: 5 });
      await g.say('supper.1');
      g.music('none'); g.sound('boo', { vol: 0.5 }); g.sound('knock'); await beat(g, 0.8);
      s.look('door'); await g.say('supper.2'); stand(s, 'chairBy'); s.turn('door', true); g.cam.frame(s, 'close');
    });
  }),
], { sets: ['swamp-village'] });

async function hop(g, s) {
  s.play('jump'); await g.arc(s, 'pond', 0.9, { height: 1.5, stay: true }); s.place('pond');
  g.fx('splash', { pos: [19, -0.7, 6], scale: 2.5 }); g.sound('splash_big');
}
