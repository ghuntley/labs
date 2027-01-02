import lines from './lines/wedding.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo, PHOTOS } from '../afternoon/photos.js';
import { seatAt } from './places.js';

const FOUR = ['phil', 'stu', 'alan', 'doug'];
const PARTY = { variant: 'party' };
const guest = i => (i % 2 ? 'woman:guest' : 'man:guest');
const EXTRA = { extra: true, rooted: true };
// Down the aisle between the two great drapes.
const AISLE = [[0.15, 2.0, 16.5], [0, 2.0, -6], 31];
// The couple in profile with the minister between them.
const COUPLE = [[0, 1.6, -2.5], [0, 1.42, -5.4], 40];

function altar(g) {
  const f = k.crew(g, ['doug', 'phil', 'stu', 'alan'], 'groom', 'tux', { spots: ['gm1', 'gm2', 'gm3'], swap: false, still: true });
  f.min = g.add('minister', 'minister', { hold: 'book', data: { rooted: true } });
  f.maids = ['bm1', 'bm2'].map((m, i) => k.npc(g, 'bm' + i, 'woman:bridesmaid', m, { hold: 'bouquet', data: EXTRA }));
  f.linda = k.sit(g.add('linda', 'linda:gown', 'linda'), 'linda');
  for (const a of [f.phil, f.alan]) a.data.rooted = true;
  return f;
}
const flashbulbs = (g, n = 4) => { for (let i = 0; i < n; i++) g.after(0.2 + i * 0.45, () => { const p = seatAt(i % 2 ? 1 : -1, 1 + (i % 3), 1 + (i % 2)); g.effect('flash', { pos: [p[0], 1.4, p[2] - 0.3], scale: 0.7 }); g.sound('flashbulb', { vol: 0.3 }); }); };

// A few full figures on the floor and cheaper extras around them.
function party(g, more = []) {
  const out = ['fl1', 'fl2'].map((m, i) => k.npc(g, 'dancer' + i, guest(i), m, { pose: i % 2 ? 'dance' : 'dance_silly', solid: false, data: EXTRA }));
  const s = k.npc(g, 'singer', 'man:guest', 'singer', { pose: 'sing', fixed: true, data: EXTRA }); s.place(g.spot('singer'));
  const spots = [[33.8, 5.2, -1.1, 'dance'], [28.9, 0.6, 0.4, 'dance_silly'], [31.0, 0.4, -0.3, 'dance'], [34.2, 2.6, -1.3, 'dance'], [26.2, 3.0, 1.3, 'dance_slow'], [26.9, 3.3, -1.8, 'dance_slow']];
  out.fans = k.extras(g, { kind: 'wedding', spots: [...spots, ...(more.length ? more : [[27.4, 6.8, 2.2, 'dance'], [31.6, 6.6, -2.4, 'dance_silly']])], seed: 12 });
  out.singer = s;
  return out;
}
const pop = (g, pos, dir = [0, 1, 0]) => { g.sound('cork'); g.effect('cork', { pos, dir }); g.effect('fizz', { pos, dir }); };

// Cut between composed angles on the dance floor.
function danceCam(g) {
  const shots = [
    [[30.6, 1.6, 8.8], [29.6, 1.55, 8.4], [30.2, 1.05, 3.9], 44],
    [[28.0, 1.3, 7.4], [28.6, 1.4, 7.6], [30, 1.1, 4.4], 44],
    [[32.6, 2.3, 8.4], [32.0, 2.1, 8.6], [30.2, 0.95, 3.9], 44],
    [[30.8, 1.5, 7.3], [29.6, 1.5, 7.4], [30, 1.2, 4.4], 42],
  ];
  let i = -1, t = 0; const len = k.K.danceCutSec;
  g.cam.manual((c, dt) => {
    t += dt; const n = Math.floor(t / len) % shots.length, u = (t % len) / len, [a, b, at, fov] = shots[n];
    if (n !== i) { if (i >= 0) c.cut(0); i = n; }
    c.pos = a.map((v, j) => k.mix(v, b[j], u)); c.look = [...at]; c.fov = fov;
  });
  g.cam.blur = 0.15;
}

// The four friends in a loose arc on the patio, open to the south.
const HUDDLE = { alan: [0.55, 0, 2.7, -0.25], doug: [-0.55, 0, 2.7, 0.3], phil: [1.65, 0, 3.1, -0.8], stu: [-1.65, 0, 3.1, 0.8] };

export default {
  id: 'wedding', lines, places: ['hom-garden', 'hom-study', 'hom-patio'], cast: [...k.castOf('tux', ...FOUR), 'tracy:bride', 'sid:tux', 'linda:gown', 'minister', 'stephanie', 'kid:suit', 'melissa:party', 'man:guest', 'woman:guest', 'woman:bridesmaid'],
  memo: { nerve: 0 },
  photos: [photo('conga'), photo('toast')],
  scenes: [
    { id: 'vows', title: 'I do', place: 'hom-garden', with: { variant: 'vows' }, script: [2733, 2755], film: [5419, 5503], async run(g) {
      const f = altar(g); k.put(g, { doug: 'prep', stu: 'prep2' });
      g.cue('guests', null); k.axis(g, -0.4);
      k.open(g, 'wedding', 'Sunday afternoon', 'The Garner garden');
      await g.cut(async () => {
        await k.establish(g, [0.4, 2.4, 19.5], AISLE[1], AISLE[0], { sec: 3.5, fov: 36, fov2: 30 });
        await k.talk(g, ['hair.1', 'hair.2'], { shots: ['two', 'over'] });
      });
      k.frame(g, f.doug, 'two', { with: f.stu, force: true, lift: k.K.playLift, yaw: -0.4 });
      await g.play('timing', { rounds: 2, label: 'Tousle', text: 'Get Doug’s hair to Phil standard', actor: f.doug, act: 'rub_head', sound: 'cloth', onHit: () => g.effect('sparkle', { pos: f.doug.at(0, 1.85, 0.1), scale: 0.4 }) });
      await g.cut(async () => {
        await k.talk(g, ['hair.3', 'hair.4'], { shots: ['close', 'medium'], by: { 'hair.4': [[-9.3, 1.65, 5.9], [-7.7, 1.45, 4.7], 36] } });
        await k.dip(g, () => { k.put(g, { doug: [0.8, 0, -5.2, -0.2], stu: 'gm2' }); f.stu.data.rooted = true; k.axis(g, k.S); });
        const t = g.add('tracy', 'tracy:bride', [-0.4, 0, 7.5, k.N], { hold: 'bouquet' }), sid = g.add('sid', 'sid:tux', [0.4, 0, 7.5, k.N]);
        g.energy(0.7);
        const walk = k.go(g, { tracy: [-0.4, 0, -3.4, k.N], sid: [0.5, 0, -3.3, k.N] }, { speed: 1.7, limit: 8, direct: true });
        g.cam.shot({ from: [0.9, 1.7, -3.6], at: [0, 1.4, 7], fov: 26, track: t, trackUp: 1.35, blur: 0.5, sec: 6, to: { fov: 38 } });
        flashbulbs(g, 2);
        await k.wait(g, 2.4); await k.talk(g, 'aisle', { by: { 'aisle.1': [[1.7, 1.65, -2.7], [1.6, 1.5, -5.3], 42] } });
        k.cam(g, [-1.0, 1.6, -4.4], [0, 1.35, 0], { fov: 40, track: t, trackUp: 1.3 });
        await walk;
        await k.dip(g, () => { k.put(g, { tracy: 'bride', doug: 'groom' }); k.sit(sid, 'sid_seat'); }, 0.25);
        const pair = { with: { doug: t, tracy: f.doug } };
        await k.talk(g, 'altar', { ...pair, shots: ['two', 'over', 'close'] });
        await k.talk(g, 'vows', { gaze: false, by: { 'vows.1': AISLE } });
        k.cam(g, COUPLE[0], COUPLE[1], { fov: COUPLE[2] });
        await k.ask(g, 'Doug’s vow', [['vow.a', null, { need: 'doug', good: true }], ['vow.b']], { cam: false });
        await k.talk(g, ['vow.r', 'vow.y'], { ...pair, shots: ['close', 'over'] });
        t.hold(null); k.cam(g, COUPLE[0], COUPLE[1], { fov: COUPLE[2] });
      }, { keepCam: true });
      await k.press(g, 'Seal it with a kiss', { kind: 'hold', hold: 0.7 });
      await g.cut(async () => {
        const t = g.find('tracy'); await k.talk(g, 'kiss', { gaze: false, by: { 'kiss.1': [[0.3, 1.65, -4.3], [0, 1.55, -6.6], 34] } });
        f.doug.place([0.3, 0, -5.2, k.W]); t.place([-0.3, 0, -5.2, k.E]);
        f.doug.play('kiss', { sec: 3 }); t.play('kiss', { sec: 3 }); k.cam(g, [0.5, 1.55, -2.4], [0, 1.45, -5.2], { fov: 36, to: [-0.3, 1.6, -2.0], sec: 2.2 });
        g.sound('applause'); g.sound('crowd_cheer'); g.cue('guests', 'cheer');
        g.effect('confetti', { pos: [0, 3.4, -5], scale: 1.2, color: '#fff4f0' });
        g.loop('confetti_fall', { pos: [0, 4.2, -2], radius: 3.5, color: '#ffe4e8' });
        for (const a of [f.phil, f.stu, f.alan]) a.setPose('clap');
        for (const a of f.maids) a.emote('grin');
        for (const a of [f.linda, g.find('sid')]) a.setPose('sit_cheer');
        flashbulbs(g);
        await k.wait(g, 2.0);
        k.cam(g, AISLE[0], AISLE[1], { fov: 30, to: [0.15, 2.3, 19.5], fov2: 34, sec: 3 });
        g.effect('confetti', { pos: [-1.6, 1.3, 0.5], dir: [0.5, 1, 0], color: '#ffd8e0' }); g.effect('confetti', { pos: [1.6, 1.3, 1.5], dir: [-0.5, 1, 0], color: '#ffffff' });
        await k.wait(g, 2.0); await g.fadeOut(0.6);
      });
    } },

    { id: 'family', title: 'Welcome to the reception', place: 'hom-garden', with: PARTY, script: [2756, 2766], film: [5503, 5568], async run(g) {
      const crowd = party(g); g.cue('guests', null);
      const f = k.crew(g, ['phil'], 'r_start', 'tux', { swap: false });
      const st = g.add('stephanie', 'steph', { hold: 'glass_wine' }), son = g.add('son', 'kid:suit', 'son', { name: 'Phil’s son' });
      const d = k.pal(g, 'doug', 'couple', 'tux', { hold: 'champagne' }), t = g.add('tracy', 'tracy:bride', 'couple2', { hold: 'glass_wine' });
      k.loose(g, { what: ['champagne_bottle', 'champagne_bottle', 'balloon'], at: [[26.4, 0.05, 9.6], [32.6, 0.05, 9.8], [25.4, 0.05, 6.8]], rest: true, data: { color: '#f4e4c8' } });
      k.open(g, 'party', 'The reception');
      await g.cut(() => k.establish(g, [24, 3.0, 15.5], [31, 1, 0], [26, 2.3, 12.5], { sec: 3 }));
      g.photo('conga', 'photo2'); g.photo('toast', 'photo');
      k.roam(g, { yaw: 2.9, dist: 5.4, up: 0.9, fov: 50, box: [21.2, -11.5, 40.2, 17.2], lead: 0.2, maxLead: 1.4 });
      await g.gather({
        bar: { at: 'bar', label: 'Order something sensible', extra: true, run: async () => { f.phil.hold('water'); g.sound('pour'); k.frame(g, f.phil, 'medium', { angle: 0.9 }); await k.card(g, { title: 'Sparkling water', text: 'Phil has learned exactly one thing this weekend.' }); f.phil.hold(null); } },
        gifts: { at: 'gifts', label: 'Shake a present', extra: true, act: 'use', sound: 'rummage', run: () => { g.effect('paper', { pos: [23.5, 1.2, -11.3], scale: 0.4 }); k.loose(g, { what: ['envelope', 'card'], n: 2, pos: [23.5, 1.3, -11.2], vel: [0, 1.5, 1.2], jit: 0.6 }); return k.card(g, { title: 'A fondue set', text: 'The fourth one. The card reads “From Phil, sorry it’s late.”' }); } },
        cake: { at: 'cake', label: 'Eye the cake', extra: true, run: () => { k.cam(g, [35.2, 1.6, -9.4], [36.5, 1.3, -11.5], { fov: 40 }); g.effect('sparkle', { pos: [36.5, 1.6, -11.3] }); return k.card(g, { title: 'Five tiers', text: 'Fourteen hundred dollars of buttercream.' }); } },
        couple: { at: 'couple', label: 'Toast the couple', extra: true, act: 'toast', run: async () => {
          k.look([d, t], f.phil); k.frame(g, d, 'two', { with: t });
          pop(g, d.at(0.25, 1.5, 0.35), [0, 1, 0.3]); t.play('toast'); await k.wait(g, 0.5); g.sound('glass_clink'); d.play('thumbs_up'); await k.wait(g, 1);
        } },
        fam: { at: 'fam', label: 'Find your family', r: 2.5 },
      }, { text: 'Find Stephanie and your son', hint: 'They’re by the tables past the dance floor' });
      await g.cut(async () => {
        // Phil on the west, his family on the east, the camera to the south.
        f.phil.place('fam'); st.place('steph'); son.place('son');
        k.axis(g, k.S);
        const fam = { with: { phil: son, son: f.phil, stephanie: f.phil } };
        k.cam(g, [34.6, 1.3, 12.4], [35.2, 1.0, 9.4], { fov: 46 });
        await son.run([35.2, 0, 9.9], { limit: 2 }); son.turn(f.phil, true); f.phil.turn(son, true);
        await k.talk(g, ['family.1', 'family.2'], { ...fam, shots: ['medium', 'two'] });
        await k.pair(g, son, f.phil, 'high_five', { gap: 0.8, wait: 0.9 });
        son.walk([35.3, 0, 10.4], { limit: 1.5 }).then(() => son.turn(f.phil));
        await st.walk([35.6, 0, 9.1], { limit: 2 }); st.turn(f.phil, true); f.phil.turn(st, true);
        await k.talk(g, ['family.3', 'family.4'], { ...fam, with: { ...fam.with, phil: st }, shots: ['over', 'close'] });
        st.hold(null);
        await k.pair(g, st, f.phil, 'hug', { wait: 1.4, yaw: 0.3 });
        await st.walk([35.4, 0, 8.8], { limit: 1.2 }); st.turn(f.phil, true); son.turn(f.phil, true); f.phil.turn(son);
        await k.talk(g, ['family.5', 'family.6'], { ...fam, shots: ['medium', 'medium'] });
        crowd.fans.react('cheer');
      });
    } },

    { id: 'melissa', title: 'Stu finds his spine', place: 'hom-garden', with: PARTY, script: [2767, 2817], film: [5568, 5664], async run(g) {
      const crowd = party(g); g.cue('guests', null);
      const f = k.crew(g, ['stu', 'alan'], 'mel_stu', 'tux', { spots: ['mel_alan'], swap: false, still: true });
      const m = g.add('melissa', 'melissa:party', [21.8, 0, -2.6, 1.5]);
      k.axis(g, k.S); // keep the camera on the dance floor side
      const T = (ids, o) => k.talk(g, ids, { with: { stu: m, melissa: f.stu, alan: f.stu }, ...o });
      k.open(g, 'party'); g.energy(0.3);
      await g.cut(async () => {
        k.cam(g, [28.2, 1.7, 1.2], [24.6, 1.3, -2.8], { fov: 44 });
        await m.walk('mel', { speed: 2 });
        await T(['corner.1', 'corner.2', 'corner.3', 'corner.4'], { shots: ['two', 'close', 'medium', 'medium'] });
        f.alan.play('handshake'); await k.wait(g, 0.6);
      });
      let nerve = 0.1; const show = () => g.meter('spine', 'Stu’s nerve', nerve, { text: nerve > 0.8 ? 'Unstoppable' : nerve > 0.4 ? 'Growing' : 'Shaky' });
      show(); f.stu.setPose('idle_nervous');
      const stand = async (q, line, weak, gain = 0.22) => {
        for (;;) {
          k.frame(g, f.stu, nerve > 0.5 ? 'medium' : 'over', { with: m, lift: k.K.menuLift });
          const opts = [{ line, value: 1 }, { text: weak, value: 0 }]; if (nerve > 0.3 && nerve < 0.6) opts.reverse();
          if (await g.choose(opts, { title: q, auto: opts.findIndex(o => o.value) })) break;
          g.sound('miss'); f.stu.play('adjust_glasses'); await k.over(g, 'n1.br');
        }
        nerve = Math.min(1, nerve + gain); show(); g.sound('good', { rate: 1 + nerve * 0.5 }); g.points(100, 'nerve');
        if (nerve > 0.5) f.stu.setPose('idle');
      };
      await T('m1');
      for (;;) {
        k.frame(g, f.stu, 'two', { with: m, lift: k.K.menuLift });
        if (await g.choose([{ line: 'n1.a', value: 1 }, { line: 'n1.b', value: 0 }], { title: 'Where were you really?' })) break;
        await k.over(g, 'n1.br');
      }
      nerve = 0.3; show(); g.sound('good');
      await T('n1.r', { shots: ['close'] });
      await stand('Why Vegas?', 'n2.a', '“Phil made me go…”');
      await T('n2.r', { shots: ['over'] }); await stand('She says that isn’t you', 'n2.c', '“You’re right. Sorry.”', 0.15);
      await stand('Three years of this', 'n3.a', 'Change the subject to the cake');
      await T('n3.r', { shots: ['close'] }); await stand('Finish it', 'n3.c', 'Backpedal', 0.15);
      await T('n4', { shots: ['two'] });
      k.frame(g, f.stu, 'low', { with: m, angle: 1.0, lift: k.K.playLift });
      await k.press(g, 'Drop the bombshell');
      nerve = 1; show(); g.memo.nerve = 1;
      await g.cut(async () => {
        g.music('none');
        for (const a of [...crowd, crowd.singer]) { a.setPose('idle'); a.turn(f.stu); }
        crowd.fans.react(['listen', 'arms_crossed', 'idle'], f.stu.pos); g.cue('guests', [f.stu.pos[0], f.stu.pos[2]]);
        await T('n5.a', { shots: ['low'] });
        g.sound('crowd_gasp', { vol: 0.5 }); g.sound('glass_break', { vol: 0.35 });
        k.loose(g, { what: 'glass_wine', pos: [27.4, 1.3, 1.6], vel: [0.2, 0.5, 0], breakAt: 2, stuff: 'glass' });
        await T(['n5.r', 'n5.c'], { shots: ['close', 'medium'] });
        g.meter('spine', null);
        await T('free', { shots: ['close', 'two', 'medium'] }); g.music('party', { energy: 0.9 });
        g.cue('guests', null); crowd.fans.react(null); crowd.forEach((a, i) => a.setPose(i % 2 ? 'dance' : 'dance_silly')); crowd.singer.setPose('sing'); crowd.singer.heading = 0;
        k.cam(g, [31.5, 1.6, 6.5], [27.5, 1.3, 0.5], { fov: 44 });
        f.stu.walk('floor', { speed: 2 }); await k.wait(g, 1.4);
      });
    } },

    { id: 'dance', title: 'Shall we boogie?', place: 'hom-garden', with: PARTY, script: [2818, 2827], film: [5664, 5692], async run(g) {
      const crowd = party(g, [[26.4, 1.2, 0.9, 'dance'], [28.0, -0.3, 0.5, 'dance_silly'], [32.2, -0.2, -0.5, 'dance'], [26.6, 5.4, 1.2, 'dance']]); g.cue('guests', null);
      const f = k.crew(g, ['alan', 'stu', 'phil', 'doug'], 'mel_alan', 'tux', { spots: [[29.3, 0, 4.4, 0.5], [28.0, 0, 3.2, 0.6], [31.9, 0, 3.6, -0.5]], swap: false, still: true });
      const m = g.add('melissa', 'melissa:party', 'mel', { pose: 'arms_crossed' }); f.alan.place('mel_stu'); f.alan.turn(m, true);
      const t = g.add('tracy', 'tracy:bride', [32.7, 0, 4.6, -0.9], { pose: 'dance' });
      for (const a of [f.stu, f.phil, f.doug]) a.setPose('dance');
      k.open(g, 'party'); k.axis(g, k.S);
      await k.talk(g, 'parting', { with: { alan: m, melissa: f.alan } });
      k.roam(g, { yaw: -2.3, dist: 5.5, up: 0.9, fov: 48, lead: 0.4, maxLead: 2.5 });
      await g.reach('floor', { text: 'Hit the dance floor', r: 2 });
      k.put(g, { alan: [30.7, 0, 4.6, -0.5] });
      for (const a of [...f.all, t]) { a.setPose(a === f.alan || a === f.stu ? 'dance_silly' : 'dance'); a.emote('grin'); }
      k.bg(g, 'dance');
      danceCam(g);
      g.loop('bubbles', { pos: [33, 1.8, 2], scale: 1.5 });
      await g.play('rhythm', { song: 'party', beats: 32, lanes: 3, names: ['Step', 'Spin', 'Shimmy'], text: 'Dance like nobody’s watching', crew: [...f.all, ...crowd],
        onBeat: (g, b) => {
          if (b % 8 === 4) (b % 16 === 4 ? f.alan : f.stu).play(b % 16 === 4 ? 'horns' : 'fist_pump');
          if (b % 16 === 15) { g.effect('confetti', { pos: [30, 3.6, 3.5] }); g.sound('crowd_cheer', { vol: 0.5 }); pop(g, [27.5, 1.6, 1.5], [0.3, 1, 0.2]); }
          if (b === 16) g.loop('confetti_fall', { pos: [30, 3.8, 3.5], radius: 4 });
        } });
      g.sound('applause'); g.cue('guests', 'cheer'); crowd.fans.react('cheer');
      for (const a of f.all) a.setPose('cheer');
      k.cam(g, [30, 1.5, 9.4], [30, 1.3, 3.8], { fov: 46, to: [30, 2.2, 11], sec: 2 });
      await k.wait(g, 1.6);
    } },

    { id: 'gift', title: 'A word with Sid', place: 'hom-study', script: [2828, 2867], film: [5692, 5697], async run(g) {
      const f = k.crew(g, ['doug'], 'start', 'tux', { swap: false });
      const sid = g.add('sid', 'sid:tux', 'sid', { hold: 'glass_wine' });
      k.item(g, 'decanter', 'bottle', [0.55, 0.8, -2.1, 0.4]); k.item(g, 'glass2', 'glass_wine', [0.8, 0.8, -2.15]);
      k.open(g, 'lounge'); g.energy(0.2);
      k.cam(g, [1.0, 1.6, 5.1], [2.4, 1.4, 6.1], { fov: 58, push: 0 });
      await g.use('door', 'Knock', { text: 'See what Sid wants', act: 'knock', sound: 'knock' });
      k.axis(g, -0.7); // keep the camera to the south-west, by the fire
      const T = (ids, o) => k.talk(g, ids, { with: { sid: f.doug, doug: sid }, ...o });
      await g.cut(async () => {
        k.cam(g, [-1.0, 1.8, 0.9], [1.8, 1.3, 3.0], { fov: 54 });
        await k.door(g, 'studydoor', 1);
        await k.go(g, { doug: [[2.4, 0, 3.4], 'doug'], sid: [[-0.4, 0, -2.8], 'sid2'] }, { limit: 4 });
        k.put(g, { doug: 'doug', sid: 'sid2' });
        await T('study', { shots: ['two', 'medium'] });
        await k.ask(g, 'How was Vegas?', [['sidtalk.a', null, { need: 'doug', good: true }], ['sidtalk.b']], { with: sid });
        await T(['sidtalk.r', 'sidtalk.c', 'cake'], { shots: ['close', 'over', 'medium', 'close'] });
      });
      k.frame(g, f.doug, 'close', { with: sid, lift: k.K.playLift });
      await k.nerve(g, { text: 'Work up the courage to confess', label: 'Courage', sec: 3 });
      await g.cut(async () => {
        await T(['gift.1', 'gift.2'], { shots: ['close', 'close'] });
        sid.hold('keys'); g.sound('keys');
        await T('gift.3', { shots: ['medium'] });
        g.music('sentimental', { energy: 0.6 }); g.effect('sparkle', { pos: sid.at(0.2, 1.4, 0.4), scale: 0.5 });
        await k.beat(g, f.doug, 'shocked', { with: sid });
      });
      k.frame(g, f.doug, 'two', { with: sid, force: true, lift: k.K.playLift });
      await k.press(g, 'Take the keys');
      await g.cut(async () => {
        await k.give(g, sid, f.doug, 'keys'); g.sound('keys');
        await T('gift.4', { shots: ['close'] });
        f.doug.hold(null);
        await k.pair(g, f.doug, sid, 'hug', { wait: 1.8 });
        await g.fadeOut(0.5);
      });
    } },

    { id: 'camera', title: 'One look only', place: 'hom-patio', script: [2868, 2900], film: [5697, 5982], async run(g) {
      const f = k.crew(g, ['doug', 'phil', 'stu', 'alan'], 'start', 'tux', { swap: false, still: true });
      k.sit(f.doug, 'p1', 'sit_slump'); k.sit(f.phil, 'p2', 'sit_slump'); k.sit(f.stu, 'p3', 'sit_slump'); k.sit(f.alan, 'p4');
      f.phil.hold('glass_wine'); k.axis(g, k.S);
      k.open(g, 'sentimental', 'Later that evening');
      const WIDE = [[0.4, 1.5, 4.4], [0, 0.95, -1.0], 48];
      await g.cut(async () => {
        await k.establish(g, [6, 3, 7.5], [0, 0.8, -1], WIDE[0], { sec: 3, at2: WIDE[1], fov2: 50 });
        await k.talk(g, 'patio', { with: { phil: f.doug, doug: f.phil, stu: f.phil }, by: { 'patio.1': WIDE, 'patio.2': 'medium', 'patio.3': 'medium' } });
      });
      k.frame(g, f.alan, 'play', { with: f.doug, lift: k.K.playLift });
      await g.use(null, 'See what Alan found');
      const T = (ids, o) => k.talk(g, ids, { with: { doug: f.phil, phil: f.doug, stu: f.doug, alan: f.doug }, turn: false, ...o });
      await g.cut(async () => {
        f.alan.hold('camera'); f.phil.hold(null);
        await k.talk(g, 'camera', { with: { alan: f.phil, phil: f.alan }, shots: ['medium', 'close', 'medium'], by: { 'camera.1': [[0.5, 1.3, 1.3], [2.3, 1.0, -0.1], 40] } });
        await k.dip(g, () => { for (const a of f.all) { k.stand(g, a, HUDDLE[a.id]); a.data.rooted = true; } f.alan.hold('camera'); }, 0.3);
        await T('pact', { by: { 'pact.1': [[0.3, 1.6, 7.0], [0, 1.35, 2.9], 44] }, shots: ['medium', 'medium', 'close', 'close'] });
      });
      k.frame(g, f.doug, 'group', { all: f.all, yaw: 0, lift: k.K.menuLift });
      await g.choose([{ text: 'One look. Then we delete everything.', tag: 'Steady', need: 'doug' }], { title: 'The pact' });
      await g.cut(async () => {
        await T('agree', { shots: ['medium', 'close'] });
        await k.give(g, f.alan, f.doug, 'camera');
        f.alan.turn(HUDDLE.alan[3]); f.doug.turn(HUDDLE.doug[3]);
        k.cam(g, [0, 1.6, 5.6], [0, 1.45, 2.9], { fov: 46 });
        g.sound('beep'); k.lamp(g, { name: 'screen', pos: [-0.3, 1.4, 3.3], color: '#c8dcff', power: 2, range: 3 });
        await k.wait(g, 0.6);
        await T('look', { shots: ['close', 'medium'] });
      });
      g.music('credits', { energy: 0.8 });
      k.frame(g, f.doug, 'group', { all: f.all, yaw: 0 });
      const order = ['toast', 'joyride', 'conga', 'twodougs', 'dice', 'bags', 'tower', 'veil', 'loafers', 'mugshot', 'champfan', 'splash', 'kitty', 'mattress'];
      await k.slides(g, order.filter(id => PHOTOS[id]).map(photo), { onShow: i => { if (i % 4 === 3) g.sound('crowd_laugh', { vol: 0.25 }); } });
      g.card({ title: 'Delete all?', text: 'What happened in Vegas stays deleted. Mostly.', paint: C.camera });
      k.frame(g, f.doug, 'group', { all: f.all, yaw: 0, lift: k.K.playLift });
      await g.use(null, 'Delete the evidence');
      g.card(null); g.sound('beep');
      await g.cut(async () => {
        for (const a of f.all) { a.emote('laugh'); a.setPose('laugh_loop'); }
        f.doug.hold(null);
        g.effect('sparks', { pos: [0, 0.7, 0.4], scale: 0.5 });
        await g.cam.shot({ from: [0, 1.7, 6.2], at: [0, 1.4, 2.9], fov: 45, sec: g.quick ? 0.05 : 5, to: { from: [3.5, 4.5, 10.5], at: [-1, 1.2, 0] } });
        g.title('The Hangover', 'Some nights are better left on the camera', 4);
        await k.wait(g, 3.5); await g.fadeOut(1.5);
      });
    } },
  ],
};
