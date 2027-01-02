// 3. A Million Spacebucks.
import { scene, cab, car, cabin, planet } from '../../core/blocking.js';

const cruise = scene('cruise', 'Our hero', 7, [578, 608], 'space', async g => {
  g.music('cruise');
  planet(g, 'druidia', [2500, -1500, 5000]);
  const s = g.ship('eagle', 'eagle5', [0, 0, 0]);
  g.drift(s, 12);
  await g.cut(async () => {
    g.shipShot(s, { a: 0.45, a2: 1.2, d: 1.25, d2: 0.85, h: 0.1, h2: 0.04, dur: 7, wait: 0 }); g.sfx('flyby');
    await g.wait(1.2); await g.talk('cruise', { nocam: true });
    await g.shipShot(s, { a: 2.6, a2: 3.0, d: 1.0, d2: 1.8, h: 0.08, dur: 3 });
  });
});

const ring = scene('ring', 'Phone for you', 7, [608, 690], 'rv', async g => {
  g.music('funk');
  const { starr } = cab(g, { barf: false });
  starr.feel('sleepy', 3); g.props.get('autopilot')?.set('on', 1);
  const barf = g.spawn('barf', 'barf', 'rear', { pose: 'dance', held: 'icecream', st: { wag: 1 } });
  await g.cut(async () => {
    g.cam.shot('rear'); await g.wait(2.2);
    g.cam.frame(starr, 'close'); g.fx('zzz', { at: starr.head }); g.sfx('snore'); await g.wait(1.2);
    g.sfx('phone'); await g.wait(0.8); starr.do('startle', { upper: true }); starr.feel(null);
    await g.talk('ring', { each: L => { if (L.id === 'ring.3') g.music('none'); } });
  });
  barf.pose('idle'); barf.hold(null); g.take(barf, { walk: true });
  g.merch('m', g.free(g.at('rear', 0.6, -0.6)), 'Spaceballs: the chew toy');
  let t = 2; const stop = g.every(dt => { if ((t -= dt) <= 0) { t = 3; g.sfx('phone', { vol: 0.5 }); } });
  const late = g.after(6, () => g.bark('snack.2'));
  await g.use('galley', 'Grab a biscuit', { text: 'Answer the phone. After a snack.', act: 'pickup', r: 1.4 });
  late(); barf.hold('bone'); g.sfx('munch'); g.bark('snack.1', { force: true });
  await g.use('copilot', 'Sit down', { text: 'Join Lone Starr up front', r: 1.6 });
  g.bark('snack.3', { force: true }); stop();
  await g.cut(async () => {
    await g.sitDown(barf, 'copilot');
    await g.talk('cab', { cover: cabin(g),
      tail: async () => { g.cam.shot('cab'); barf.set('wag', 1); barf.do('spin', { upper: true }); g.sfx('whoosh'); await g.wait(0.3); g.sfx('slap'); barf.hold(null); },
      wrong: async () => { barf.do('press'); g.sfx('switch'); await g.wait(0.4); g.sfx('tvOn'); g.feed('main', 'lair', { vinnie: 'host' }).close('vinnie', 1.8); g.cam.shot('feed'); await g.wait(0.8); },
    });
  });
});

const call = scene('call', 'Pizza the Hutt', 7, [690, 765], 'rv', async g => {
  g.music('mob');
  const { starr, barf } = cab(g);
  const f = g.feed('main', 'lair', { vinnie: 'host' }).close('vinnie', 1.8);
  const cover = cabin(g);
  await g.chat('call', { cover, pizza: async () => {
    g.cam.shot('feed'); g.sfx('sting'); const v = f.actors.vinnie; v.place(f.at('side'));
    const p = f.add('pizza', 'pizza', 'host'); f.wide(); g.emote(starr, 'fear'); g.emote(barf, 'fear'); p.do('laugh'); await g.wait(1.5);
  } });
  g.possess(starr, { control: 'none' });
  await g.cut(async () => {
    g.cam.shot('cab');
    await g.pick('excuse', { prompt: 'Stall Pizza the Hutt', limit: 12 });
    await g.talk('debt', { cover, laugh: async () => { g.cam.shot('feed'); f.wide(); f.actors.pizza.do('laugh'); f.actors.vinnie.do('laugh'); g.sfx('laugh', { vol: 0.4 }); await g.wait(1.6); f.actors.vinnie.do('reach'); g.sfx('munch'); await g.wait(0.5); } });
    f.end(); g.sfx('tvOff');
  });
  // Scrape together what they have.
  g.music('cruise');
  g.take(barf, { walk: true, at: g.free('aisle') });
  const dig = (n, what) => async () => { await barf.do('pickup'); g.sfx('coins'); g.award(n, 'change'); g.toast(`${what}: ${n} spacebucks`); g.vars.found = (g.vars.found || 0) + n; g.bar('debt', `Owed: $${(1000000 - g.vars.found).toLocaleString('en-US')}`, 1, { color: '#e04848' }); };
  g.vars.found = 0; g.bar('debt', 'Owed: $1,000,000', 1, { color: '#e04848' });
  await g.errands({
    a: { at: 'galley', label: 'Shake the biscuit tin', r: 1.4, fn: dig(3, 'Biscuit tin') },
    b: { at: g.at('bunk', 0, 0.8), label: 'Search the cushions', r: 1.4, fn: dig(12, 'Under the cushions') },
    c: { at: 'rear', label: 'Check the laundry', r: 1.4, fn: dig(1, 'Old sock') },
  }, { text: 'Scrape together a million spacebucks' });
  await g.cut(() => g.reactTo(barf, 'facepalm', 1.4, 'medium', 'weary'));
});

const glad = scene('glad', 'Delighted', 8, [765, 826], 'space', async g => {
  g.music('royal');
  planet(g, 'druidia', [0, -1500, 600]);
  const c = g.ship('car', 'mercedes', [0, 0, 0]); g.drift(c, 20);
  await g.cut(() => g.shipShot(c, { a: 1.2, a2: 2.0, d: 3, d2: 2.2, h: 1.2, dur: 3 }));
  await g.stage('car');
  const { vespa, dot } = car(g), cover = cabin(g, 'est');
  vespa.o.attend = false; vespa.do('nod', { loop: true, upper: true, speed: 1.5 });
  g.music('funk');
  let t = 0; const notes = g.every(dt => { if ((t -= dt) <= 0) { t = 0.8; g.fx('notes', { at: vespa.head, scale: 0.6 }); } });
  await g.chat('lecture', { cover });
  g.possess(dot, { control: 'none' }); g.cam.shot('est');
  await g.play('mash', { text: 'Get the princess’s attention', label: 'Yoo-hoo!', goalLabel: 'Attention', need: 16, decay: 0.12,
    onPress: (g, s, n) => { if (n % 4 === 1) { dot.do(['wave', 'point', 'tantrum'][(n >> 2) % 3], { upper: true }); g.bark('lectureBarks'); } g.sfx('honk', { vol: 0.15, rate: 1.5 }); } });
  notes(); g.music('none'); vespa.act = null; vespa.o.attend = true; g.sfx('scratch');
  await g.chat('glad', { cover, phones: async () => { vespa.look(null); vespa.o.attend = false; vespa.do('nod', { loop: true, upper: true, speed: 1.5 }); g.music('funk'); g.fx('notes', { at: vespa.head }); await g.wait(0.8); } });
});

export default { id: 'debt', cast: ['starr', 'barf', 'vinnie', 'pizza', 'vespa', 'dot'], models: ['eagle5', 'mercedes', 'druidia'], optional: ['snack'], scenes: [cruise, ring, call, glad] };
