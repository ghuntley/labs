import lines from './lines/lockup.js';
import * as k from './kit.js';
import * as C from './cards.js';
import { photo } from './photos.js';

function bench(g) {
  const f = k.crew(g, ['phil', 'stu', 'alan'], 'start', 'rough', { swap: false, marks: ['cuffs'] });
  k.sit(f.alan, 'b1', 'sit_cuffed'); k.sit(f.phil, 'b2', 'sit_cuffed'); k.sit(f.stu, 'b3', 'sit_cuffed');
  return f;
}
function table(g, cops = true) {
  const f = k.crew(g, ['phil', 'stu', 'alan'], 'idoor', 'rough', { swap: false });
  k.sit(f.alan, 'i1', 'sit_table'); k.sit(f.phil, 'i2', 'sit_table'); k.sit(f.stu, 'i3', 'sit_table');
  if (cops) { f.fr = k.sit(g.add('franklin', 'o1'), 'o1', 'sit_table'); f.ga = k.sit(g.add('garden', 'o2'), 'o2', 'sit_table'); }
  return f;
}
const RECRUITS = ['man:casual', 'woman:casual', 'man:worker', 'woman:tourist', 'man:clerk', 'man:tourist', 'woman:guest', 'man:casual'];
function classroom(g, lead) {
  const order = [lead, ...['phil', 'stu', 'alan'].filter(n => n !== lead)];
  const f = k.crew(g, order, 'front', 'rough', { swap: false, still: true });
  f.fr = g.add('franklin', 'frank'); f.ga = g.add('garden', 'garden2', { hold: 'taser' });
  f.crowd = RECRUITS.map((w, i) => { const x = [1.6, 2.8, 5.4, 6.6, 9.2, 10.4][i % 6], z = i < 6 ? -4.9 : -3.2; const a = k.npc(g, 'r' + i, w, [x, 0, z, k.N]); return k.sit(a, [x, 0, z, k.N]); });
  return f;
}
const cheer = (g, f) => { g.sound('crowd_laugh'); f.crowd.forEach((a, i) => i % 2 || a.play('laugh', { upper: true })); };
async function zap(g, from, to, fall = true) {
  from.turn(to, true); from.play('press'); g.sound('taser');
  g.effect('zap', { pos: to.chest }); g.sound('zap'); g.shake(0.4); g.flash(0.3);
  await to.play('zap', { sec: g.quick ? 0.05 : 1.3 });
  if (fall) { g.sound('body_fall'); await to.play('collapse'); }
}

export default {
  id: 'lockup', lines, places: ['aft-station', 'aft-pool'], cast: [...k.castOf('rough'), 'foltz', 'franklin', 'garden', 'tracy:pool', ...RECRUITS.slice(0, 4)],
  memo: { smooth: true },
  clues: [
    { id: 'towed', title: 'Convertible towed', text: 'Police found Sid’s car parked in the middle of the boulevard.', time: '5:00 AM', scene: 3 },
    { id: 'fourbucks', title: 'Four dollars for parking', text: 'Stu left a polite note and four singles on the dashboard.', time: '5:00 AM', scene: 3 },
  ],
  photos: [photo('mugshot')],
  scenes: [
    { id: 'bench', title: 'The Bench of Bad Choices', place: 'aft-station', script: [1462, 1472], film: [2748, 2773], async run(g) {
      const f = bench(g);
      const guide = g.add('foltz', 'tour_in');
      const recs = ['recruit', 'rec2', 'rec3', 'rec4', 'rec5'].map((id, i) => k.npc(g, id, RECRUITS[i], [11.5 + (i % 2) * 0.6, 0, 3 + i * 0.5, k.W]));
      k.open(g, 'caper', 'Metro precinct', 'Holding');
      await g.cut(async () => {
        k.cam(g, [-9.5, 1.6, 1.2], [-5, 1.1, 5.5], { fov: 50, to: [-8.5, 1.5, 1.8], sec: 5 });
        const m = { foltz: 'tour' }; recs.forEach((r, i) => { m[r.id] = 'rec' + (i + 1); });
        for (const id in m) g.find(id).place(k.P(g, m[id], 5, 0));
        await k.go(g, m, { speed: 2.4 });
        guide.turn([-6, 0, 6], true); k.cam(g, [-8.6, 1.5, 5.6], [-4.2, 1.4, 3.6], { fov: 45 });
        await k.talk(g, 'tour.1', { cam: false }); cheer(g, { crowd: recs });
        recs[0].hold('phone'); await k.talk(g, 'tour.2');
      });
      k.frame(g, f.alan, 'medium');
      const r = await k.press(g, 'Strike a pose', { once: true });
      await g.cut(async () => {
        if (r !== 'miss') { f.alan.emote('grin'); await k.talk(g, 'tour.3'); }
        recs[0].play('photo'); g.sound('camera_shutter'); g.flash(0.6); await k.wait(g, 0.8);
        for (const a of [guide, ...recs]) a.walk('tour_out', { speed: 2 });
        await k.wait(g, 1.2);
      });
    } },

    { id: 'spa', title: 'Greetings from the spa', place: 'aft-station', script: [1473, 1506], film: [2773, 2833], async run(g) {
      let f = bench(g); k.open(g, 'sneak');
      f.phil.hold('phone');
      await k.talk(g, 'dial');
      k.frame(g, f.phil, 'medium');
      await g.play('fiddle', { kind: 'dial', number: '5550142', label: 'Dial Tracy in cuffs', text: 'Call Tracy' });
      g.sound('phone_ring');
      await k.talk(g, 'call.1');
      // Tracy's side of the call.
      const toPool = async ids => {
        await k.travel(g, 'aft-pool');
        const t = g.add('tracy', 'tracy:pool', 'tracy', { hold: 'phone' }); k.sit(t, 'tracy', 'sit', 0.4);
        k.sit(k.npc(g, 'pal1', 'woman:casual', 'friend'), 'friend', 'sit_slump', 0.4);
        g.fadeIn(0.3);
        await g.cut(async () => { k.cam(g, [1.5, 1.3, -1.5], [-1.2, 1.0, 1.7], { fov: 36, blur: 0.5 }); for (const id of ids) await g.say(id, { actor: 'tracy', phone: false, gap: 0.25 }); });
        await k.travel(g, 'aft-station'); f = bench(g); f.phil.hold('phone'); g.fadeIn(0.3);
        k.cam(g, [-6, 1.4, 2.6], [-6, 1.0, 6.5], { fov: 42 });
      };
      await toPool(['call.2']);
      await k.talk(g, 'call.3', { keepCam: true });
      const r = await g.play('bluff', { label: 'Tracy’s suspicion', start: 0.25, limit: 12, rounds: [
        { ask: 'spa.q1', options: [{ line: 'spa.a', heat: -0.15, need: 'phil' }, { line: 'spa.b', heat: 0.25, reply: 'spa.br' }] },
        { ask: 'spa.q2', options: [{ line: 'spa.d', heat: 0.3 }, { line: 'spa.c', heat: -0.1 }] },
        { ask: 'spa.q3', options: [{ line: 'spa.e', heat: -0.2, reply: 'spa.er' }, { line: 'spa.f', heat: 0.35, need: 'alan', reply: 'spa.fr' }] },
      ] });
      g.memo.smooth = r.slips === 0;
      await g.cut(async () => {
        const ga = g.add('garden', 'summon'); await k.talk(g, 'summon');
        f.phil.hold(null); g.sound('hangup'); ga.walk('idoor');
      });
    } },

    { id: 'cuffs', title: 'Three men, two pairs of cuffs', place: 'aft-station', script: [1507, 1518], film: [2833, 2852], async run(g) {
      const f = bench(g); k.open(g, 'caper');
      await g.cut(async () => {
        k.stand(g, f.alan, [-6.8, 0, 5.4, 2.6]); k.stand(g, f.phil, [-6, 0, 5.2, k.N]); k.stand(g, f.stu, [-5.2, 0, 5.4, -2.6]);
        for (const a of f.all) a.setPose('cuffed');
        g.sound('cuffs'); k.cam(g, [-6, 1.6, 1.4], [-6, 1.1, 5.3], { fov: 45 }); await k.wait(g, 0.6);
      });
      k.cam(g, [-5, 1.7, 1.6], [-6, 1.1, 5.3], { fov: 45 });
      const ids = g.group('tangle');
      await g.play('fiddle', { kind: 'untangle', steps: 6, label: 'Untangle the cuffs', text: 'Get off the bench together', onHit: (g, i) => {
        const a = f.all[i % 3]; a.play(i % 2 ? 'duck' : 'spin', { sec: 0.6 }); a.turn(a.heading + 1.6);
        if (i % 2 && ids[(i - 1) / 2]) g.say(ids[(i - 1) / 2], { wait: false });
      } });
      await k.quiet(g, 3);
      await g.cut(() => { k.cam(g, [-9.5, 1.8, 2.5], [-5, 1.2, 2.8], { fov: 50 }); return k.go(g, { phil: [-4.2, 0, 0.8], stu: [-4.6, 0, 1.6], alan: [-3.9, 0, 2.2] }, { speed: 1.8, limit: 3 }); });
    } },

    { id: 'interview', title: 'Good news, bad news', place: 'aft-station', script: [1519, 1558], film: [2852, 2922], async run(g) {
      const f = table(g, false); k.open(g, 'mystery');
      const fr = g.add('franklin', 'idoor', { hold: 'clipboard' }), ga = g.add('garden', [-4.2, 0, 0.8, k.N]);
      await g.cut(async () => {
        k.cam(g, [-9.4, 1.9, -6.4], [-6, 1.1, -3], { fov: 50 });
        g.sound('door_open'); await k.go(g, { franklin: 'o_stand', garden: [-5.9, 0, -2.3, k.N] });
        await k.talk(g, ['news.1', 'news.2']);
        k.sit(fr, 'o1', 'sit_table'); k.sit(ga, 'o2', 'sit_table'); fr.hold(null);
        await k.talk(g, 'news.3'); g.clue('towed');
        ga.hold('paper'); await k.talk(g, 'news.4'); ga.hold(null);
      }, { keepCam: true });
      await g.play('inspect', { title: 'The parking note', paint: C.note, spots: [
        { x: 0.36, y: 0.4, label: 'Four dollars enclosed', text: 'Exact change for a meter that did not exist.', clue: 'fourbucks' },
        { x: 0.36, y: 0.18, label: 'Palace stationery', text: 'Torn from the notepad in the villa.' },
        { x: 0.4, y: 0.76, label: 'Signed “Dr. S. Price”', line: 'note' },
      ] });
      await g.cut(async () => {
        await k.talk(g, ['bad.1', 'bad.2', 'bad.3', 'bad.4']);
        k.stand(g, fr, 'o_stand'); g.music('menace', { energy: 0.5 });
        await k.talk(g, ['bad.5', 'bad.6', 'bad.7']); g.sound('thud'); g.shake(0.4);
        await k.beat(g, f.stu, 'scared');
      });
    } },

    { id: 'deal', title: 'Let’s be discreet', place: 'aft-station', script: [1559, 1588], film: [2922, 2987], async run(g) {
      const f = table(g); k.open(g, 'sneak');
      k.cam(g, [-8.6, 1.6, -1.2], [-6.5, 1.1, -4.4], { fov: 45 });
      let heard = false;
      await g.play('bluff', { with: 'franklin', label: 'Franklin’s patience', start: 0.4, rounds: [
        { q: 'Open the negotiation', options: [{ line: 'deal.a', heat: -0.15, need: 'phil', reply: 'deal.c' }, { line: 'deal.b', heat: 0.25, reply: 'deal.br' }] },
        { q: 'Make your case', options: [{ line: 'deal.g', heat: 0.3, reply: 'deal.gr' }, { line: 'deal.d', heat: -0.15, reply: 'deal.e' }] },
        { q: 'Close the deal', options: [{ line: 'deal.f', heat: -0.3, need: 'phil', run: () => { heard = true; } }, { text: 'Mention the siren was really fun', heat: 0.3 }] },
      ] });
      await g.cut(async () => {
        if (!heard) await k.talk(g, 'deal.f');
        f.fr.play('laugh'); f.ga.play('laugh'); await k.wait(g, 1.2);
        await k.talk(g, 'heart', { shots: ['close', 'close'] });
        await g.fadeOut(0.4);
      });
    } },

    { id: 'demo', title: 'Show and tell', place: 'aft-station', script: [1589, 1630], film: [2987, 3053], async run(g) {
      const f = classroom(g, 'phil'); k.put(g, { stu: 'front', phil: 'front2', alan: 'front3' });
      k.open(g, 'caper');
      await g.cut(async () => {
        await k.establish(g, [11.5, 2.4, -0.8], [6, 1.2, -9], [9, 2.0, -1.5], { sec: 2.5 });
        await k.talk(g, ['demo.1', 'demo.2']);
        await f.ga.walk('close', { speed: 2.5 }); await k.talk(g, 'demo.3');
        k.cam(g, [4, 1.6, -6.4], [6.3, 1.1, -9.5]); await zap(g, f.ga, f.stu); cheer(g, f);
        await k.talk(g, 'zapped');
        f.stu.rest(); k.put(g, { stu: 'wait1', phil: 'front', alan: 'wait2', garden: 'garden' });
        f.stu.setPose('sit_floor'); f.alan.setPose('sit_floor');
        await k.talk(g, 'plead');
      });
      await g.play('dodge', { from: 'garden', kind: 'zap', count: 5, scripted: true, text: 'Dodge Officer Garden', onDodge: () => g.sound('crowd_gasp', { vol: 0.4 }) });
      await g.cut(async () => {
        await zap(g, f.ga, f.phil); cheer(g, f); g.sound('applause');
        for (const a of f.crowd) a.play('clap', { upper: true, sec: 1.5 });
        await k.talk(g, 'down');
      });
    } },

    { id: 'seconds', title: 'Some need two', place: 'aft-station', script: [1631, 1657], film: [3053, 3127], async run(g) {
      const f = classroom(g, 'alan'); k.put(g, { alan: 'wait2', phil: 'wait1', stu: [0.4, 0, -8.6, 1.2] });
      f.phil.setPose('sit_floor'); f.stu.setPose('sit_floor'); f.fr.hold('taser'); f.fr.place(g.spot('garden')); f.fr.turn(f.alan, true);
      k.open(g, 'caper');
      g.photo('mugshot', 'photo2');
      await g.cut(() => k.talk(g, 'alan.1'));
      await g.reach('front', { text: 'Step up to the whiteboard', r: 1 });
      await k.talk(g, 'alan.2');
      f.alan.place('front'); f.alan.turn(f.fr, true);
      await g.play('dodge', { from: 'franklin', kind: 'zap', count: 3, scripted: true, text: 'Dodge Officer Franklin' });
      await g.cut(() => zap(g, f.fr, f.alan, false));
      k.frame(g, f.alan, 'medium');
      await k.nerve(g, { text: 'Stay on your feet', label: 'Stay standing', sec: 4, sound: 'zap', step: s => { f.alan.roll = Math.sin(s.t * 30) * 0.04; } });
      f.alan.roll = 0;
      await g.cut(async () => {
        await k.talk(g, 'still');
        await zap(g, f.fr, f.alan); cheer(g, f);
        await k.talk(g, 'end');
        await g.fadeOut(0.6);
      });
    } },
  ],
};
