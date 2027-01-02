import lines from './lines/wedding.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo, PHOTOS } from '../afternoon/photos.js';
import { seatAt } from './places.js';

const FOUR = ['phil', 'stu', 'alan', 'doug'];
const PARTY = { variant: 'party' };
const guest = i => (i % 2 ? 'woman:guest' : 'man:guest');
function altar(g) {
  const f = k.crew(g, ['doug', 'phil', 'stu', 'alan'], 'groom', 'tux', { spots: ['gm1', 'gm2', 'gm3'], swap: false, still: true });
  f.min = g.add('minister', 'minister', { hold: 'book' });
  ['bm1', 'bm2', 'bm3'].forEach((m, i) => k.npc(g, 'bm' + i, 'woman:bridesmaid', m, { hold: 'bouquet' }));
  k.sit(g.add('linda', 'linda:gown', 'linda'), 'linda');
  [[1, 0, 0], [1, 0, 1], [-1, 0, 3], [1, 1, 1], [-1, 1, 0], [1, 1, 3], [-1, 2, 2], [1, 2, 1]].forEach((q, i) => { const at = seatAt(...q); k.sit(k.npc(g, 'seat' + i, guest(i), at), at); });
  return f;
}
function party(g) {
  const out = ['fl1', 'fl2', 'fl5', 'fl6', [30, 0, 1, 0.5], [31, 0, 8.5, 2.5]].map((m, i) => k.npc(g, 'dancer' + i, guest(i), m, { pose: i % 3 ? 'dance' : 'dance_silly', solid: false }));
  const s = k.npc(g, 'singer', 'man:guest', 'singer', { pose: 'sing', fixed: true }); s.place(g.spot('singer'));
  [[24.8, -8.4], [35.4, -5.2], [24.6, 10.6], [39.8, 11]].forEach(([x, z], i) => k.npc(g, 'chat' + i, guest(i + 1), [x, 0, z, i * 1.7], { pose: 'talk', hold: 'glass_wine' }));
  return out;
}

export default {
  id: 'wedding', lines, places: ['hom-garden', 'hom-study', 'hom-patio'], cast: [...k.castOf('tux', ...FOUR), 'tracy:bride', 'sid:tux', 'linda:gown', 'minister', 'stephanie', 'kid:suit', 'melissa:party', 'man:guest', 'woman:guest', 'woman:bridesmaid'],
  memo: { nerve: 0 },
  photos: [photo('conga'), photo('toast')],
  scenes: [
    { id: 'vows', title: 'I do', place: 'hom-garden', with: { variant: 'vows' }, script: [2733, 2755], film: [5419, 5503], async run(g) {
      const f = altar(g); k.put(g, { doug: 'prep', stu: 'prep2' });
      k.open(g, 'wedding', 'Sunday afternoon', 'The Garner garden');
      await g.cut(async () => { await k.establish(g, [0, 9, 22], [0, 1, -4], [0, 4, 16], { sec: 3.5 }); await k.talk(g, ['hair.1', 'hair.2']); });
      k.frame(g, f.doug, 'close');
      await g.play('timing', { rounds: 2, label: 'Tousle', text: 'Get Doug’s hair to Phil standard', actor: f.doug, act: 'rub_head', sound: 'cloth' });
      await g.cut(async () => {
        await k.talk(g, ['hair.3', 'hair.4']);
        await k.dip(g, () => k.put(g, { doug: [0.8, 0, -5.2, -0.3], stu: 'gm2' }));
        const t = g.add('tracy', 'tracy:bride', [-0.4, 0, 12, k.N], { hold: 'bouquet' }), sid = g.add('sid', 'sid:tux', [0.5, 0, 12, k.N]);
        g.energy(0.7);
        const walk = k.go(g, { tracy: [-0.4, 0, -3.4, k.N], sid: [0.6, 0, -3.2, k.N] }, { speed: 2.4, limit: 8 });
        g.cam.shot({ from: [1.5, 1.6, -4], at: [0, 1.4, 10], fov: 35, track: t, blur: 0.5 });
        await k.wait(g, 2); await k.talk(g, 'aisle'); await walk;
        k.put(g, { tracy: 'bride', doug: 'groom' }); sid.remove(); k.sit(g.add('sid', 'sid:tux', 'sid_seat'), 'sid_seat');
        await k.talk(g, ['altar', 'vows']);
        k.cam(g, [0.2, 1.6, -1.8], [0, 1.5, -5.2], { fov: 38 });
        await k.ask(g, 'Doug’s vow', [['vow.a', null, { need: 'doug', good: true }], ['vow.b']], { cam: false });
        await k.talk(g, ['vow.r', 'vow.y']);
        t.hold(null); k.cam(g, [0, 1.6, -1.5], [0, 1.5, -5.2], { fov: 38 });
      }, { keepCam: true });
      await k.press(g, 'Seal it with a kiss', { kind: 'hold', hold: 0.7 });
      await g.cut(async () => {
        const t = g.find('tracy'); await k.talk(g, 'kiss');
        f.doug.place([0.35, 0, -5.2, k.W]); t.place([-0.35, 0, -5.2, k.E]);
        f.doug.play('kiss'); t.play('kiss'); k.cam(g, [0, 1.6, -1.5], [0, 1.5, -5.2], { fov: 38 });
        g.sound('applause'); g.sound('crowd_cheer'); g.effect('confetti', { pos: [0, 3, -5], scale: 1.5 });
        for (const a of [f.phil, f.stu, f.alan]) a.setPose('clap');
        await k.wait(g, 2.4); await g.fadeOut(0.6);
      });
    } },

    { id: 'family', title: 'Welcome to the reception', place: 'hom-garden', with: PARTY, script: [2756, 2766], film: [5503, 5568], async run(g) {
      party(g);
      const f = k.crew(g, ['phil'], 'r_start', 'tux', { swap: false });
      const st = g.add('stephanie', 'steph', { hold: 'glass_wine' }), son = g.add('son', 'kid:suit', 'son', { name: 'Phil’s son' });
      k.pal(g, 'doug', 'couple', 'tux'); g.add('tracy', 'tracy:bride', 'couple2');
      k.open(g, 'party', 'The reception');
      await g.cut(() => k.establish(g, [24, 3.0, 15.5], [31, 1, 0], [25.5, 2.5, 12.5], { sec: 3 }));
      g.photo('conga', 'photo2'); g.photo('toast', 'photo');
      await g.gather({
        bar: { at: 'bar', label: 'Order something sensible', extra: true, run: async () => { f.phil.hold('water'); await k.card(g, { title: 'Sparkling water', text: 'Phil has learned exactly one thing this weekend.' }); f.phil.hold(null); } },
        gifts: { at: 'gifts', label: 'Shake a present', extra: true, run: () => k.card(g, { title: 'A fondue set', text: 'The fourth one. The card reads “From Phil, sorry it’s late.”' }) },
        cake: { at: 'cake', label: 'Eye the cake', extra: true, run: () => k.card(g, { title: 'Five tiers', text: 'Fourteen hundred dollars of buttercream.' }) },
        couple: { at: 'couple', label: 'Toast the couple', extra: true, act: 'toast', run: () => { g.sound('glass_clink'); g.find('doug').play('thumbs_up'); return k.wait(g, 1); } },
        fam: { at: 'fam', label: 'Find your family', r: 3 },
      }, { text: 'Find Stephanie and your son', hint: 'They’re by the tables past the dance floor' });
      await g.cut(async () => {
        f.phil.place('fam'); await son.run(f.phil.at(0.6, 0, 1.3), { limit: 2 }); son.turn(f.phil, true);
        await k.talk(g, ['family.1', 'family.2']); f.phil.play('high_five'); son.play('jump_joy');
        await st.walk(f.phil.at(-0.6, 0, 1.5), { limit: 2 }); st.turn(f.phil, true);
        await k.talk(g, ['family.3', 'family.4']); await st.walk(f.phil.at(0, 0, 0.7), { limit: 1 }); st.turn(f.phil, true); f.phil.turn(st, true); f.phil.play('hug'); st.play('hug'); await k.wait(g, 1.2);
        await k.talk(g, ['family.5', 'family.6']);
      });
    } },

    { id: 'melissa', title: 'Stu finds his spine', place: 'hom-garden', with: PARTY, script: [2767, 2817], film: [5568, 5664], async run(g) {
      party(g);
      const f = k.crew(g, ['stu', 'alan'], [27, 0, 0, -2], 'tux', { spots: ['mel_alan'], swap: false, still: true });
      const m = g.add('melissa', 'melissa:party', [21.5, 0, -1, 1.5]);
      k.open(g, 'party'); g.energy(0.3);
      await g.cut(async () => {
        f.stu.place('mel_stu'); await m.walk('mel', { speed: 2 });
        await k.talk(g, 'corner'); f.alan.play('handshake'); await k.wait(g, 0.6);
      });
      let nerve = 0.1; const show = () => g.meter('spine', 'Stu’s nerve', nerve, { text: nerve > 0.8 ? 'Unstoppable' : nerve > 0.4 ? 'Growing' : 'Shaky' });
      show();
      const stand = async (q, line, weak, gain = 0.22) => {
        for (;;) {
          k.frame(g, f.stu, 'over', { with: m });
          const opts = [{ line, value: 1 }, { text: weak, value: 0 }]; if (nerve > 0.3 && nerve < 0.6) opts.reverse();
          if (await g.choose(opts, { title: q, auto: opts.findIndex(o => o.value) })) break;
          g.sound('miss'); f.stu.play('adjust_glasses'); await k.over(g, 'n1.br');
        }
        nerve = Math.min(1, nerve + gain); show(); g.sound('good', { rate: 1 + nerve * 0.5 }); g.points(100, 'nerve');
      };
      await k.talk(g, 'm1');
      for (;;) {
        k.frame(g, f.stu, 'close');
        if (await g.choose([{ line: 'n1.a', value: 1 }, { line: 'n1.b', value: 0 }], { title: 'Where were you really?' })) break;
        await k.over(g, 'n1.br');
      }
      nerve = 0.3; show(); g.sound('good');
      await k.talk(g, 'n1.r');
      await stand('Why Vegas?', 'n2.a', '“Phil made me go…”');
      await k.talk(g, 'n2.r'); await stand('She says that isn’t you', 'n2.c', '“You’re right. Sorry.”', 0.15);
      await stand('Three years of this', 'n3.a', 'Change the subject to the cake');
      await k.talk(g, 'n3.r'); await stand('Finish it', 'n3.c', 'Backpedal', 0.15);
      await k.talk(g, 'n4');
      await k.press(g, 'Drop the bombshell');
      nerve = 1; show(); g.memo.nerve = 1;
      await g.cut(async () => {
        g.music('none'); await k.talk(g, ['n5.a', 'n5.r', 'n5.c']); g.sound('crowd_gasp', { vol: 0.5 });
        g.meter('spine', null);
        await k.talk(g, 'free'); g.music('party', { energy: 0.9 });
        f.stu.walk('floor', { speed: 2 }); await k.wait(g, 1.2);
      });
    } },

    { id: 'dance', title: 'Shall we boogie?', place: 'hom-garden', with: PARTY, script: [2818, 2827], film: [5664, 5692], async run(g) {
      const crowd = party(g);
      const f = k.crew(g, ['alan', 'stu', 'phil', 'doug'], 'mel_alan', 'tux', { spots: ['fl3', 'fl4', [28, 0, 8, 2.5]], swap: false, still: true });
      const m = g.add('melissa', 'melissa:party', 'mel', { pose: 'arms_crossed' }); f.alan.place('mel_stu'); f.alan.turn(m, true);
      const t = g.add('tracy', 'tracy:bride', [29, 0, 8.6, -2.8], { pose: 'dance' });
      k.open(g, 'party');
      await k.talk(g, 'parting');
      await g.reach('floor', { text: 'Hit the dance floor', r: 2 });
      k.put(g, { alan: [30.6, 0, 4.6, -1.2], stu: [29.4, 0, 4.2, 1.9] });
      for (const a of [...f.all, t]) a.setPose(a === f.alan || a === f.stu ? 'dance_silly' : 'dance');
      k.bg(g, 'dance');
      g.cam.manual((c, dt) => { const a = 0.6 + g.clock * 0.15; c.pos = [30 + Math.sin(a) * 5.5, 1.8, 4.4 + Math.cos(a) * 5.5]; c.look = [30, 1.2, 4.4]; c.fov = 50; });
      await g.play('rhythm', { song: 'party', beats: 32, lanes: 3, names: ['Step', 'Spin', 'Shimmy'], text: 'Dance like nobody’s watching', crew: [...f.all, ...crowd],
        onBeat: (g, b) => { if (b % 16 === 15) { g.effect('confetti', { pos: [30, 4, 4] }); g.sound('crowd_cheer', { vol: 0.5 }); } } });
      g.sound('applause'); await k.wait(g, 1);
    } },

    { id: 'gift', title: 'A word with Sid', place: 'hom-study', script: [2828, 2867], film: [5692, 5697], async run(g) {
      const f = k.crew(g, ['doug'], 'start', 'tux', { swap: false });
      const sid = g.add('sid', 'sid:tux', 'sid', { hold: 'glass_wine' });
      k.open(g, 'lounge'); g.energy(0.2);
      await g.use('door', 'Knock', { text: 'See what Sid wants', act: 'knock', sound: 'knock' });
      await k.door(g, 'studydoor', 1);
      await g.reach('in', { text: 'Step inside', r: 1.2 });
      await g.cut(async () => {
        await k.go(g, { doug: 'doug', sid: 'sid2' });
        await k.talk(g, 'study');
        await k.ask(g, 'How was Vegas?', [['sidtalk.a', null, { need: 'doug', good: true }], ['sidtalk.b']]);
        await k.talk(g, ['sidtalk.r', 'sidtalk.c', 'cake']);
      });
      k.frame(g, f.doug, 'close');
      await k.nerve(g, { text: 'Work up the courage to confess', label: 'Courage', sec: 3 });
      await g.cut(async () => {
        await k.talk(g, ['gift.1', 'gift.2', 'gift.3']);
        g.music('sentimental', { energy: 0.6 }); sid.hold(null); sid.hold('keys'); g.sound('keys');
        await k.beat(g, f.doug, 'shocked');
      });
      await k.press(g, 'Take the keys');
      await g.cut(async () => {
        await k.give(g, sid, f.doug, 'keys');
        await k.talk(g, 'gift.4');
        k.frame(g, f.doug, 'two', { with: sid }); f.doug.place(sid.at(0, 0, 0.7)); f.doug.turn(sid, true); f.doug.play('hug'); sid.play('hug'); await k.wait(g, 1.8);
        await g.fadeOut(0.5);
      });
    } },

    { id: 'camera', title: 'One look only', place: 'hom-patio', script: [2868, 2900], film: [5697, 5982], async run(g) {
      const f = k.crew(g, ['doug', 'phil', 'stu', 'alan'], 'start', 'tux', { swap: false, still: true });
      k.sit(f.doug, 'p1', 'sit_slump'); k.sit(f.phil, 'p2', 'sit_slump'); k.sit(f.stu, 'p3', 'sit_slump'); k.sit(f.alan, 'p4');
      k.open(g, 'sentimental', 'Later that evening');
      await g.cut(async () => {
        await k.establish(g, [6, 3, 7], [0, 0.8, -1], [3, 1.6, 5], { sec: 3 });
        await k.talk(g, 'patio');
      });
      k.frame(g, f.alan, 'medium');
      await g.use(null, 'See what Alan found');
      await g.cut(async () => {
        f.alan.hold('camera'); await k.talk(g, 'camera');
        k.stand(g, f.alan, [0.5, 0, 2.6, k.N]); k.stand(g, f.doug, [-0.5, 0, 2.6, 2.6]); k.stand(g, f.phil, [1.4, 0, 3.0, -2.4]); k.stand(g, f.stu, [-1.4, 0, 3.1, 2.4]);
        for (const a of f.all) a.turn([0, 0, 1.8], true);
        await k.talk(g, 'pact');
      });
      k.frame(g, f.doug, 'group', { all: f.all, yaw: k.N });
      await g.choose([{ text: 'One look. Then we delete everything.', tag: 'Steady', need: 'doug' }], { title: 'The pact' });
      await g.cut(async () => {
        await k.talk(g, 'agree');
        await k.give(g, f.alan, f.doug, 'camera');
        g.sound('beep'); await k.wait(g, 0.6);
        await k.talk(g, 'look');
      });
      g.music('credits', { energy: 0.8 });
      const order = ['toast', 'joyride', 'conga', 'twodougs', 'dice', 'bags', 'tower', 'veil', 'loafers', 'mugshot', 'champfan', 'splash', 'kitty', 'mattress'];
      await k.slides(g, order.filter(id => PHOTOS[id]).map(photo), { onShow: i => { if (i % 4 === 3) g.sound('crowd_laugh', { vol: 0.25 }); } });
      g.card({ title: 'Delete all?', text: 'What happened in Vegas stays deleted. Mostly.', paint: C.camera });
      await g.use(null, 'Delete the evidence');
      g.card(null); g.sound('beep');
      await g.cut(async () => {
        for (const a of f.all) { a.emote('laugh'); a.setPose('laugh_loop'); }
        f.doug.hold(null);
        await g.cam.shot({ from: [0, 1.8, -0.8], at: [0, 1.4, 2.8], fov: 45, sec: g.quick ? 0.05 : 5, to: { from: [0, 6, -9], at: [0, 1, 2] } });
        g.title('The Hangover', 'Some nights are better left on the camera', 4);
        await k.wait(g, 3.5); await g.fadeOut(1.5);
      });
    } },
  ],
};
