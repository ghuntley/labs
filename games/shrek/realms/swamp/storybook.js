import lines from './lines/storybook.js';
import { G, act, around, beat, burst, camOn, chapter, cheer, chores, cook, crank, crowd, each, film, gag, glide, go, heard, here, impact, mash, open, pour, press, prop, quip, reveal, scene, scrub, sit, stand, swing, trace } from './kit/index.js';

export default chapter('storybook', lines, 'shrek villager villagerf', [
  scene('book', 'Once Upon a Time', [62, 117], 'swamp-book', async g => {
    const s = g.hero('shrek', [0, 0, -4, 0], { control: 'none' }); s.show(false);
    const page = g.prop('page'), cover = g.prop('cover');
    cover.set({ state: 1 });
    g.music('fairytale');
    g.cam.shot({ from: [0.4, 3.6, 3.4], at: [0.3, 1.2, 0], fov: 42, to: { from: [0, 2.9, 2.1], at: [0, 1.2, 0] }, dur: 3 });
    await g.use(null, 'Open the book');
    g.sound('creak'); await cover.to({ state: 0 }, 1.4);
    for (let i = 0; i < 5; i++) {
      g.cam.shot({ from: [i % 2 ? -0.5 : 0.5, 2.75, 1.9], at: [0.1, 1.2, 0], fov: 42, to: { from: [i % 2 ? -0.3 : 0.3, 2.5, 1.6] }, dur: 8, ease: 'linear' });
      await g.say('book.' + (i + 1));
      if (i < 4) { await g.use(null, 'Turn the page'); g.sound('page_turn'); g.fx('sparkle', { pos: [0, 1.5, 0] }); await page.to({ state: i + 1 }, 1.1); }
    }
    g.music('none', { fade: 0.3 });
    const said = g.say('rip.1');
    await g.wait(1.2);
    await mash(g, 'Tear out the page', { count: 5, during: v => g.prop('torn').set({ state: v * 0.3 }) });
    g.sound('paper_rip'); g.fx('paper', { pos: [0.4, 1.5, 0] }); g.prop('torn').to({ state: 1 }, 0.4, 'out');
    await said; g.sound('flush'); await g.fadeOut(0.6);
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
      camOn(g, s, { ang: 0.4, d: 4.5, up: 1.2 });
      await g.say('out.1');
      open(g); await reveal(g, [10, 3, 22], [4, 5, 14], [0, 5, -12], 3.2);
    });
    g.control = 'walk';
    g.secret('snail', 'secret3', 'A prize-winning swamp snail');
    gag(g, [-6.6, -5.3], 'Taste the brew', 'gag.1', { anim: 'drink', sound: 'slurp' });
    await chores(g, 'Enjoy your morning routine', {
      mud: ['showerLever', 'Take a mud shower', async () => {
        await g.say('mud.1');
        await pour(g, { text: 'Hold {use} to pour the mud', button: 'Pour', rounds: 2, sound: 'mud_squelch', onUpdate: st => { g.prop('bucket').state = st.flow * 0.7; s.fx('mud', Math.min(1, (st.r + st.v) / 2)); }, onRound: () => burst(g, 'mud_splash', s, 'splash', { up: 1.8 }) });
        g.prop('bucket').to({ state: 0 }, 0.4); s.play('shake_off');
      }, { stand: 'shower', face: [-10, 18], ang: 0.5, d: 6 }],
      teeth: ['basin', 'Brush your teeth', async () => {
        s.hold('toothbrush'); quip(g, 'teeth.1');
        await scrub(g, { text: 'Scrub those teeth with {move}', label: 'Sparkle', color: '#9ac040', onStroke: (g, n) => { if (n % 3 === 0) { s.play('wipe_face', { dur: 0.5 }); g.fx('goo', { pos: s.at(0, 1.8, 0.4), scale: 0.5 }); } } });
        s.hold(null); await heard(g);
        await go(g, s, 'mirror'); camOn(g, s, { ang: 2.3, d: 3.5 }); s.emote('grin');
        await g.say('teeth.2'); burst(g, 'glass_break', [-12.5, 1.9, 20.1], 'glass_break', { up: 0 }); s.play('laugh'); await beat(g, 1); s.emote('neutral');
      }, { stand: 'basin' }],
      burp: [[-8, 8], 'Let out a mighty burp', async () => {
        await g.games.charge({ text: 'Hold {use} and release for a mighty burp', label: 'Burp', button: 'Burp', rounds: 2, onRound: () => { s.play('burp'); g.sound('burp'); g.fx('stink', { pos: s.at(0, 1.9, 0.6) }); g.shake(0.3); } });
      }],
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
    }, { cam: { from: [13, 4, 12], at: [19, -0.5, 6], fov: 55 } });
    stand(s, 'shore');
    await act(g, 'slide', 'Climb into the hollow log', async () => {
      s.place('slideTop'); s.pose('slide'); quip(g, 'slide.1', { now: true }); g.sound('whoosh_big');
      await glide(g, s, [[-27, 3.6, -12], [-23, 2.0, -10], [-18.5, 0.1, -7.8], [-14, 0, -5]], 2.2, { ease: 'in', mode: 'walk' });
      s.pose(null); impact(g, s, { sound: 'land_heavy', fx: 'leaves', scale: 2 }); s.play('celebrate'); await heard(g);
    }, { text: 'Take the shortcut home', cam: { from: [-11, 2.5, 0], at: s, fov: 55 } });
    await act(g, 'easel', 'Paint a warning sign', async () => {
      s.hold('sw_brush'); quip(g, 'sign.1');
      await trace(g, { text: 'Paint a fearsome ogre face', label: 'Menace', color: '#8ac040', sound: 'scrub', points: [[-0.3, 0.3], [-0.2, 0.15], [0, 0.25], [0.2, 0.15], [0.3, 0.3], [0.2, -0.25], [0, -0.35], [-0.2, -0.25], [-0.22, 0.1]], onPoint: () => s.play('use', { dur: 0.4, upper: true }) });
      s.hold(null); await heard(g); g.fx('goo', { pos: [11.4, 1.6, 19.2] }); await g.say('sign.2');
    }, { text: 'Paint a fresh warning sign', stand: 'easel', face: [11.5, 19], ang: 2.2 });
    await g.fadeOut(0.6);
  }),

  scene('village', 'The Mob Gathers', [192, 214], 'swamp-village', async g => {
    const v = g.hero('villager:farmer', 'start', { id: 'v1', name: 'Farmer', kit: 'stroll' });
    const mob = crowd(g, ['villager', 'villager:old', 'villagerf', 'villager:farmer'], around(g, 'map', 3, 5, 0.6, 5), { held: ['torch', 'pitchfork'] });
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
    await act(g, 'hearth', 'Fry the fish', () => cook(g, { n: 3, sides: 1, text: 'Flip the fish while golden', raw: '#8a9a70', done: '#c08040', onFlip: () => g.fx('smoke_puff', { pos: [0.6, 1.2, -5.4] }) }), { text: 'Cook your supper', pose: 'cook', ang: 2.2 });
    await act(g, 'tableBy', 'Make an earwax candle', async () => {
      await crank(g, { text: 'Twist the earwax into a candle', label: 'Candle', turns: 3, sound: 'mud_squelch', button: 'Twist' });
      prop(g, 'candle', 'sw_candle', [2.6, 1.0, 0.8], [0.2, 0.4, 0.2]); g.sound('ignite'); g.emit('candle', { pos: [2.6, 1.35, 0.8] });
      await g.say('wax.1');
    }, { text: 'Make a candle from earwax', face: 'table', pose: 'work' });
    await g.use('chairBy', 'Settle into your chair', { text: 'Put your feet up' });
    await film(g, async () => {
      sit(s, 'chair', 0.58); camOn(g, s, { ang: 0.3, d: 3.6, up: 1.4, look: 1.2, push: 0.15, dur: 5 });
      await g.say('supper.1');
      g.music('none'); g.sound('boo', { vol: 0.5 }); g.sound('knock'); await beat(g, 0.8);
      s.look('door'); await g.say('supper.2'); stand(s, 'chairBy'); s.turn('door', true);
    });
  }),
], { sets: ['swamp-village'] });

async function hop(g, s) {
  s.play('jump'); await g.arc(s, 'pond', 0.9, { height: 1.5, stay: true }); s.place('pond');
  g.fx('splash', { pos: [19, -0.7, 6], scale: 2.5 }); g.sound('splash_big');
}
