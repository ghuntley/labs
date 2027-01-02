import lines from './lines/everafter.js';
import { BOOK, bookShot, onBook, readSpread } from './sets/book.js';
import { P, act, around, beat, catchHere, chapter, chat, cheer, crowd, during, each, face, film, fixed, gag, heard, kiss, open, perform, prop, quip, scene, talk, talkLen } from './kit/index.js';

const GUESTS = ['dwarf', 'bear:papa', 'mouse', 'fairy', 'piper', 'pig:sticks', 'thelonius', 'gingy:mended'];
function party(g) {
  const car = prop(g, 'carriage', 'sw_carriage', [-8, 0, 14, 0.9], [3.6, 4.5, 4], { solid: true });
  const folk = crowd(g, GUESTS.slice(0, 7), around(g, 'dance', 6, 7, 0.5, 4.5), { pose: ['dance', 'dance2', 'dance3'], prefix: 'guest' });
  folk[2].remove();
  return { car, folk: folk.filter(a => !a.gone) };
}

export default chapter('everafter', lines, 'donkey:party shrek:groom fiona:ogrebride dragon:party cinderella snowwhite gingy:mended pinocchio wolf pig', [
  scene('vows', 'Just Married', [4885, 4905], 'swamp-home/party', async g => {
    party(g);
    const s = g.add('shrek:groom', 'altarL'), f = g.add('fiona:ogrebride', 'altarR'), d = g.hero('donkey:party', [3, 5]); d.turn(s, true);
    open(g, 'tender');
    await film(g, async () => { g.cam.shot({ from: [0, 2, 6], at: [0, 1.7, 0.8], fov: 40 }); await kiss(g, s, f); g.sound('cheer'); g.fx('confetti', { pos: [0, 3, 1], scale: 2 }); await talk(g, 'vows:1-2'); });
    await g.use(null, 'Start the party!');
    g.music('party'); g.cue('crowd', { mood: 'cheer' });
    await chat(g, 'vows.3', { before: () => d.play('rear') });
    await catchHere(g, 'k_heart', { need: 8, text: 'Catch the falling hearts', label: 'Joy' });
  }),

  scene('bouquet', 'The Bouquet', [4905, 4932], 'swamp-home/party', async g => {
    const { car } = party(g);
    const d = g.hero('donkey:party', [0, 8]), s = g.add('shrek:groom', [-3.5, 11.5]), f = g.add('fiona:ogrebride', [-4.5, 13.2]); f.hold('bouquet'); face(s, f);
    const cin = g.add('cinderella', [1, 15]), snow = g.add('snowwhite', [2, 16.5]); face(cin, snow);
    const dr = g.add('dragon:party', [14, 0, 28], { mode: 'fixed', h: 6 }); dr.turn(d, true);
    const gin = fixed(g, 'gingy:mended', 'cake', { h: 0.4 });
    g.music('party');
    await g.reach(s, { text: 'See the newlyweds off', r: 3.5 });
    await chat(g, 'carriage');
    quip(g, 'bouquet.1');
    const bq = prop(g, 'bq', 'sw_bouquet', f.at(0, 1.5, 0.4), [0.3, 0.4, 0.3], { scale: 1.5 }); f.hold(null); f.play('toss');
    g.arc(bq, [1.5, 1.6, 15.7], 2.6, { height: 6 });
    await g.reach([0, 15], { text: 'Get under the bouquet!', r: 3 });
    await heard(g);
    await film(g, async () => {
      g.cam.frame(cin, 'two', { with: snow }); bq.set({ pos: [1.5, 1.6, 15.7] }); cin.pose('struggle'); snow.pose('struggle');
      await talk(g, 'bouquet:2-3');
      g.cam.shot({ from: [-6, 4, 10], at: [8, 4, 22], fov: 55 });
      await g.arc(bq, dr.eye, 1.2, { height: 4 }); bq.show(false); dr.hold('bouquet'); g.sound('dragon_purr');
      await talk(g, 'bouquet.4');
      s.show(false); f.show(false); car.to({ pos: [0, 0, 40], yaw: 0.3 }, 5, 'in'); g.sound('cheer'); await beat(g, 2);
    });
    await g.use('cakeBy', 'Admire the cake', { text: 'Visit the wedding cake' });
    await film(g, async () => { g.cam.frame(gin, 'medium'); await g.say('gingy.1'); });
  }),

  scene('dance', 'Dance Party', [4932, 4990], 'swamp-home/party', async g => {
    const { car, folk } = party(g); car.show(false);
    const d = g.hero('donkey:party', 'dance');
    const pin = g.add('pinocchio', [-5, 10]), wolf = g.add('wolf', [-9, 8]), pig = g.add('pig', [6, 15]);
    const dr = g.add('dragon:party', [14, 0, 28], { mode: 'fixed', h: 6, pose: 'dance' }); dr.turn('dance', true);
    each([pin, wolf, pig], a => a.turn('dance', true));
    g.music('party'); g.cue('crowd', { mood: 'dance' });
    g.secret('topper', [-12, 24], 'A runaway cake topper');
    gag(g, dr.pos.map((v, i) => i === 2 ? v - 6 : v), 'Dance with Dragon', () => { g.sound('dragon_purr'); g.fx('heart_smoke', { pos: dr.eye, scale: 2 }); d.play('hop'); }, { r: 4, toast: 'She saved this dance for you.' });
    const hi = (a, id) => ({ at: a, label: 'Dance with ' + a.name, do: async () => { face(d, a, false); a.pose('dance2'); await during(g, id, () => g.games.rhythm({ bpm: 120, beats: 8, text: 'Dance along!', sound: 'drum', onBeat: (g, i, hit) => { if (hit) { d.play('hop', { dur: 0.4 }); g.fx('notes', { pos: d.eye }); } } })); } });
    await g.tasks({ pin: hi(pin, 'guests.1'), wolf: hi(wolf, 'guests.2'), pig: hi(pig, 'guests.3') }, { text: 'Mingle with the guests', label: 'Guests' });
    await act(g, 'dance', 'Take the floor', async () => {
      g.music('party', { sync: true, energy: 1 });
      let n = 0;
      await perform(g, 'song', { music: 'party', max: 36, text: 'Dance to the beat!', onBeat: (g, i, hit) => { if (hit) { g.fx('notes', { pos: d.eye }); if (++n % 8 === 0) { g.fx('confetti', { pos: P(g, d, 0, 3, 0), scale: 2 }); g.cam.orbit(d, { from: n * 0.1, to: n * 0.1 + 1, radius: 4, height: 1.8, dur: 4 }); } } } });
    }, { text: 'Lead the big dance number', stand: 'dance', pose: 'dance', cam: () => g.cam.orbit(d, { from: 0, to: 1, radius: 4, height: 1.8, dur: 4 }) });
    cheer(g, folk);
  }),

  scene('end', 'The End', [4990, 5007], 'swamp-book/end', async g => {
    const d = g.hero('donkey', [0, 0, -4, 0], { control: 'none' }); d.show(false);
    g.music('title');
    readSpread(g, 1, talkLen(g, 'end.1') + 1);
    await g.say('end.1');
    await g.use(null, 'Close the book');
    const { w, h } = BOOK;
    bookShot(g, [w / 2, 0, w * 1.3, h * 1.35, { lean: 0.4, side: -0.15 }], [w / 2, 0, w * 1.6, h * 1.8, { lean: 0.5, side: -0.3 }], { dur: 6, blend: 1.4 });
    g.sound('page'); await g.prop('cover').to({ state: 1 }, 1.4, 'in'); g.sound('thud'); g.fx('dust', { pos: onBook(w, 0, 0), scale: 0.6 });
    await g.say('end.2', { vo: true }); await g.fadeOut(1.2);
  }),
]);
