import lines from './lines/cold-open.js';
import * as K from '../morning/kit.js';
import * as C from '../morning/cards.js';

function workers(g) {
  const florist = K.extra(g, 'florist', 'woman:casual', 'florist', { name: 'Florist', hold: 'bouquet', pose: 'idle' });
  const caterer = K.extra(g, 'caterer', 'man:clerk', 'caterer', { name: 'Caterer', hold: 'clipboard' });
  K.extra(g, 'crew1', 'man:worker', 'crew1', { pose: 'search' });
  K.extra(g, 'crew2', 'man:casual', 'crew2', { pose: 'idle' });
  K.extra(g, 'crew3', 'woman:casual', 'crew3', { pose: 'idle', hold: 'bouquet' });
  K.extra(g, 'crew4', 'man:clerk', 'crew4', { pose: 'search' });
  const w = K.extra(g, 'crew5', 'man:worker', [-10, 12], { hold: 'tray' });
  g.side(async () => { for (;;) { await w.walk([-10, -12], { speed: 1.2 }); await g.wait(1.5); await w.walk([-10, 12], { speed: 1.2 }); await g.wait(1.5); } });
  return { florist, caterer };
}
function tracy(g, at) { const t = g.lead('tracy:robe', at, { pace: 'walk' }); t.hold('phone'); return t; }
async function dial(g, t, who, group) {
  await g.play('fiddle', { kind: 'dial', label: `Call ${who}`, number: { Doug: '310', Stu: '818', Phil: '323' }[who], text: `Call ${who}` });
  g.sound('dial'); g.card({ title: who, text: 'Calling…', paint: C.phone(who) });
  t.setPose('phone');
  await g.wait(g.quick ? 0 : 0.8);
  g.card({ title: who, text: 'Voicemail', paint: C.phone(who, 'Voicemail') });
  await K.over(g, group);
  g.sound('voicemail'); g.card(null); t.setPose('idle');
}

export default {
  id: 'cold-open', lines, places: ['fri-garden', 'lakebed'], cast: ['tracy:robe', 'linda:day', 'phil:scratched', 'stu:gambler', 'alan:gambler'],
  props: ['classic', 'phone', 'bouquet', 'clipboard', 'tray'],
  memo: { mood: 'sharp' },
  clues: [{ id: 'missing', title: 'The groom is missing', text: 'Five hours to the wedding and nobody in Vegas is answering.', time: 'Sunday', scene: 1 }],
  scenes: [
    { id: 'garden', title: 'Five hours to go', place: 'fri-garden', script: [1, 5], film: [0, 50], async run(g) {
      const t = tracy(g, 'start'); workers(g);
      K.open(g, '', '', 'sentimental'); g.energy(0.2);
      await g.cut(async () => {
        g.title('Five Hours to Go', 'Los Angeles, Sunday morning');
        await K.establish(g, [-2.6, 1.15, 14.5], [0.6, 1.7, -10], [-1.4, 1.35, 11.5], { sec: 4, fov: 30, blur: 0.3 });
        t.walk('aisle', { speed: 1.3 });
        g.cam.shot({ from: [1.2, 1.5, 1.5], at: t, track: t, trackUp: 1.4, fov: 20, blur: 0.5 });
        await g.talk('start', { cam: false });
      });
      t.stop();
      K.teach(g, 'Use {move} to walk', 6);
      await g.reach('mid', 'Walk through the wedding preparations', { r: 2 });
      K.teach(g, 'Press {use} when a prompt appears', 6);
      await g.use(null, 'Call Doug', { text: 'Call the groom' });
      await dial(g, t, 'Doug', 'doug');
    } },

    { id: 'voicemail', title: 'Leave a message', place: 'fri-garden', script: [6, 15], film: [50, 75], async run(g) {
      const t = tracy(g, 'mid'); const { florist, caterer } = workers(g); g.music('sentimental', { energy: 0.3 });
      const visit = (who, spot, line, name, group, q, opts) => async () => {
        t.place(K.facing(g, spot, who)); who.turn(t, true);
        await g.cut(async () => {
          await g.talk(line);
          await K.pickOne(g, q, opts.map((o, i) => ({ text: o, good: i === 0, then: () => { who.play(i ? 'shrug' : 'nod'); } })));
        });
        await dial(g, t, name, group);
      };
      await g.gather({
        stu: { at: florist, label: 'Check the flowers, call Stu', r: 2.6, solo: true, run: visit(florist, 'florist_at', 'florist', 'Stu', 'stu', 'The florist is waiting', ['“Peonies. Perfect.”', '“Whatever Doug picked. If Doug exists.”']) },
        phil: { at: caterer, label: 'Check the seating, call Phil', r: 2.6, solo: true, run: visit(caterer, 'caterer_at', 'caterer', 'Phil', 'phil', 'Is the groom still a yes?', ['“Of course he is.”', '“Ask me in an hour.”']) },
      }, { text: 'Try Doug’s friends', hint: 'Follow the markers to either side of the aisle' });
      g.clue('missing');
    } },

    { id: 'linda', title: 'Mother knows Vegas', place: 'fri-garden', script: [16, 26], film: [75, 94], async run(g) {
      const t = tracy(g, [0, 0, 2, 0]); workers(g);
      const linda = g.add('linda', 'linda'); g.music('sentimental', { energy: 0.3 });
      await g.use(linda, 'Talk to Mom', { text: 'Find your mother', r: 2.6 });
      await g.cut(async () => {
        K.stage(g, { tracy: 'linda_meet', linda: 'linda' }); t.turn(linda, true); linda.turn(t, true);
        await g.talk('linda');
        K.teach(g, 'Choose how Tracy answers', 4);
        await K.pickOne(g, 'Five hours to go', [
          { line: 'reply.1', value: 'sharp', good: true },
          { line: 'reply2.1', value: 'worried', good: true, then: 'calm' },
        ], { key: 'mood' });
      });
    } },

    { id: 'call', title: 'We lost Doug', place: 'fri-garden', script: [27, 46], film: [94, 218], async run(g) {
      const t = tracy(g, 'call'); workers(g); g.music('none'); g.hold(true);
      g.cam.frame(t, 'medium', { sec: 4 });
      g.sound('phone_ring'); g.card({ title: 'Incoming call', text: 'Phil', paint: C.phone('Phil', 'Incoming call') });
      g.side(async () => { while (g.ui.card) { await g.wait(2.5); if (g.ui.card) g.sound('phone_ring'); } });
      await g.react({ label: 'Answer', sec: 3 });
      g.card(null);
      await g.cut(async () => {
        t.setPose('phone');
        const T = { shots: ['close', 'medium', 'close', 'tight'] };
        await g.talk(['call.1'], T);
        // Phil's side, out on the lakebed.
        await g.go('lakebed', { variant: 'day' });
        g.car('car', 'classic', [4, 0, 12, 2.4], { state: 'ruined' });
        const phil = g.add('phil', 'phil:scratched', 'call', { hold: 'phone', pose: 'phone', marks: ['shades', 'dirt'] });
        g.add('stu', 'stu:gambler', [7.5, 0, 9.5, 1.2], { pose: 'idle_tired', marks: ['tooth'] });
        g.add('alan', 'alan:gambler', [6.5, 0, 14.5, 1.8], { pose: 'hands_hips' });
        const o = g.where('call').pos;
        g.cam.shot({ from: [o[0] + 5, 1.6, o[2] + 1.2], at: [o[0], 1.5, o[2] - 0.2], fov: 14, blur: 0.7, sec: 14, subject: phil, ease: 'linear', to: { from: [o[0] + 4.2, 1.6, o[2] + 1.0] } });
        g.music('desert', { energy: 0.2 });
        const remote = async id => { await g.say(id, { phone: true, gap: 0.25 }); };
        await g.say('call.2', { gap: 0.2 }); await remote('call.3');
        await g.say('call.4', { gap: 0.3 }); await remote('call.5');
        g.cam.frame(phil, 'close', { angle: 0.3, x: -0.3, sec: 6, h: 0.62 });
        await g.say('call.6', { gap: 0.3 });
        await g.go('fri-garden'); workers(g);
        const t2 = g.add('tracy', 'tracy:robe', 'call', { hold: 'phone', pose: 'phone' });
        g.cam.frame(t2, 'tight', { sec: 2 }); await g.say('call.7', { gap: 0.2 });
        await g.say('call.8', { phone: true, gap: 0.2 });
        g.cam.frame(t2, 'mcu', { sec: 3, angle: -0.4 }); await g.say('call.9', { gap: 0.4 });
        await g.go('lakebed', { variant: 'day' });
        g.car('car', 'classic', [4, 0, 12, 2.4], { state: 'ruined' });
        g.add('phil', 'phil:scratched', 'call', { hold: 'phone', pose: 'phone', marks: ['shades', 'dirt'] });
        g.add('stu', 'stu:gambler', [7.5, 0, 9.5, 1.2], { pose: 'idle_tired', marks: ['tooth'] });
        g.add('alan', 'alan:gambler', [6.5, 0, 14.5, 1.8], { pose: 'hands_hips' });
        g.cam.shot({ from: [o[0] + 3.4, 1.62, o[2] + 0.6], at: [o[0], 1.6, o[2] - 0.12], fov: 12, blur: 0.7, subject: 'phil' });
        await g.wait(0.6); await g.say('call.10'); await g.wait(0.8);
        // Title.
        g.fx.fade = 1; g.fx.fadeColor = [0, 0, 0]; g.sound('boom'); g.music('title', { energy: 0.8 });
        g.ambience('none');
        g.title('The Hangover', '', 4); await g.wait(g.quick ? 0.05 : 4.2);
        g.title('Two days earlier', 'Friday', 3); await g.wait(g.quick ? 0.05 : 3.2);
      });
    } },
  ],
};
