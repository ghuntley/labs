import lines from './lines/hospital.js';
import * as K from './kit.js';
import * as C from './cards.js';

function staff(g) {
  K.extra(g, 'nurse', 'woman:nurse', [-3.5, 0, 5.6, 2.2], { pose: 'write', name: 'Nurse' });
  const n2 = K.extra(g, 'nurse2', 'man:clerk', [32, 0, 5.6, -K.PI / 2], { hold: 'clipboard' });
  g.side(async () => { for (;;) { await n2.walk([33.5, 4.0], { speed: 1.1 }); await g.wait(2); await n2.walk([34.5, 5.6], { speed: 1.1 }); await g.wait(2); } });
}
// Everyone gathered around the doctor at corridor position x.
function huddle(g, x) {
  K.stage(g, { valsh: [x, 0, 4.4, -1.2], phil: [x - 1.7, 0, 4.3, 1.5], stu: [x - 1.9, 0, 5.4, 2.0], alan: [x - 3.0, 0, 4.8, 1.7] });
}
// From the doctor's far side, so that his shoulder frames the friends.
const hall = (g, x) => K.shot(g, [Math.min(35.5, x + 4.5), 1.6, 5.5], [x - 1.6, 1.4, 4.7], { fov: 26, sec: 8, fit: 2.4, blur: 0.5, push: 0.04 });

export default {
  id: 'hospital', lines, places: ['mor-hospital'], cast: ['phil:rough', 'stu:rough', 'alan:rough', 'baby', 'valsh', 'felix', 'woman:nurse'],
  props: ['clipboard', 'cash'],
  memo: { bribe: 'cash' },
  clues: [
    { id: 'admitted', title: 'Four men, no baby', text: 'All four friends walked into the ER. Doug was fine, and Carlos wasn’t with them yet.', time: '2:45 AM', scene: 0 },
    { id: 'skyhigh', title: '“Sky High”', text: 'Phil’s blood work shows a party mix that erases memory. Someone slipped it to all four.', time: '??:??', scene: 2 },
    { id: 'chapel', title: 'The Littlest Chapel', text: 'Before the hospital they came from a wedding. They called it epic.', time: '~1:00 AM', scene: 3 },
  ],
  photos: [{ id: 'wheelchair', title: 'Grand prix', text: 'Doug pushes a bandaged Phil down a corridor at racing speed.', art: 'assets/morning/photos/wheelchair.webp' }],
  scenes: [
    { id: 'exam', title: 'Bedside manner', place: 'mor-hospital', script: [1033, 1058], film: [2042, 2095], async run(g) {
      const { phil, stu, alan } = K.crew(g, ['phil', 'stu', 'alan'], 'a', 'rough', { spots: ['b', 'c'], baby: true, swap: false });
      K.stay([stu, alan]);
      const felix = g.add('felix', 'bed'); felix.sit([-1.25, 0, -1.3, K.PI / 2], { seat: 0.72 });
      const doc = g.add('valsh', 'doc', { hold: 'clipboard' }); staff(g);
      K.open(g, 'Bedside Manner', 'Desert Valley Medical', 'mystery'); g.energy(0.2);
      await g.cut(async () => {
        K.shot(g, [0.9, 1.55, 1.0], [-0.7, 1.35, -1.6], { fov: 36, sec: 5, fit: 2.6, blur: 0.4, subject: doc });
        await g.wait(1); doc.turn(phil); await g.talk('exam');
        alan.place([-0.9, 0, 1.3, 2.6]);
      });
      await g.use(doc, 'Ask about Doug', { text: 'Ask Dr. Valsh about last night', r: 2.6 });
      await g.cut(async () => { K.stage(g, { phil: 'a', stu: 'b', alan: 'c' }, doc.pos); doc.turn(stu); await g.talk('count'); });
      g.clue('admitted');
      await g.cut(async () => { doc.turn(felix); await g.talk('felix'); });
      K.shot(g, [0.8, 1.5, 0.6], [-0.7, 1.25, -1.5], { fov: 40, sec: 10, fit: 2.4, blur: 0.4 });
      g.note('Dr. Valsh hands you the reflex hammer');
      await g.play('timing', { label: 'Tap the knee', rounds: 3, sound: 'beep', onHit: () => felix.play('nod', { upper: true }), text: 'Help with Felix’s reflex test' });
      g.sound('beep'); felix.play('thumbs_up');
      await g.cut(async () => {
        await g.talk('reflex');
        doc.turn(phil); await g.talk('leave');
        doc.walk(['door', 'hall', [8, 4.8]], { speed: 2.4 }); await g.wait(1.2);
      });
    } },

    { id: 'chase', title: 'A small donation', place: 'mor-hospital', script: [1059, 1065], film: [2095, 2114], async run(g) {
      const { phil } = K.crew(g, ['phil', 'stu', 'alan'], [0.5, 0, 4.6, K.PI / 2], 'rough', { baby: true, swap: false });
      const doc = g.add('valsh', [7.5, 0, 4.8, K.PI / 2], { hold: 'clipboard' }); staff(g);
      phil.mark('bracelet', 0);
      g.music('caper', { energy: 0.5 }); g.photo('wheelchair', 'photo');
      K.bg(g, 'chase'); g.hint('Hold {run} to catch up', 4);
      // The doctor hurries off but never quite escapes.
      g.side(async () => { for (const x of [12, 16, 19]) { await doc.walk([x, 4.8], { speed: K.FEEL.docMps * 0.8 }); await g.until(() => doc.distTo(g.me) < K.FEEL.chaseLeadM, 6); } });
      await g.use(doc, 'Stop Dr. Valsh', { text: 'Catch up with Dr. Valsh', r: 2.4 });
      doc.stop(); const x = Math.max(11, Math.min(19.5, doc.pos[0]));
      await g.cut(async () => {
        huddle(g, x); hall(g, x);
        g.memo.bribe = await K.pickOne(g, 'How do you buy two more minutes?', [
          { text: 'Slip him a hundred', value: 'cash', good: true },
          { text: 'Call it a donation to the coffee fund', line: 'charm.1', value: 'charm', need: 'phil', good: true },
        ]);
      }, { keepCam: true });
      phil.hold('cash');
      await g.react({ label: 'Palm him the cash', sec: 2.2 });
      await g.cut(async () => {
        phil.play('give', { with: doc }); g.sound('cash'); await g.wait(0.6); phil.hold(null);
        await g.talk(K.seq(g, 'bribe', 'walk'));
      });
    } },

    { id: 'chart', title: '2:45 a.m.', place: 'mor-hospital', script: [1066, 1096], film: [2114, 2174], async run(g) {
      const c = K.crew(g, ['stu', 'phil', 'alan'], 'h2', 'late', { baby: true, swap: false });
      const doc = g.add('valsh', [20, 4.8], { hold: 'clipboard' }); staff(g);
      K.stay(c.all); huddle(g, 20); g.music('mystery', { energy: 0.4 });
      await g.cut(async () => {
        // walk and talk
        for (const a of [doc, ...c.all]) { a.place([a.pos[0] - 6, 0, a.pos[2], K.PI / 2]); a.walk([a.pos[0] + 6, 0, a.pos[2], K.PI / 2], { speed: 1.1, direct: true }); }
        g.cam.manual(cam => { cam.pos = [doc.pos[0] + 6.0, 1.6, 5.1]; cam.look = [doc.pos[0] - 1, 1.45, 4.8]; cam.fov = 17; cam.blur = 0.55; cam.focusAt = 6; }, 0, { subject: doc });
        await g.talk('chart', { cam: false });
        huddle(g, 20); await g.talk('doctor');
      }, { keepCam: true });
      hall(g, 20);
      await K.inspect(g, 'Phil’s chart', 'Desert Valley Medical, emergency admission.', C.chart, [
        { id: 'time', label: 'Arrival: 2:45 AM', x: 0.7, y: 0.28, text: 'Four and a half hours into the blackout.' },
        { id: 'party', label: 'Party of four', x: 0.25, y: 0.45, text: 'Doug was still with them. No baby yet.' },
        { id: 'tox', label: 'Toxicology', x: 0.5, y: 0.74 },
      ], { model: 'clipboard' });
      await g.cut(async () => {
        await g.talk(['blood.1']); g.sound('sting_dread'); g.music('menace', { energy: 0.3 });
        await g.talk(['blood.2', 'blood.3']);
      }, { keepCam: true });
      g.clue('skyhigh');
      await g.play('deduce', { mode: 'ask', text: 'What does this explain?', rounds: [
        { q: 'Why does nobody remember anything after 10 PM?', options: ['Too many steaks', 'Someone slipped “Sky High” to all four', 'The altitude'], answer: 1, right: 'all.1' },
      ] });
      await K.scene(g, ['all.2', 'fine']);
    } },

    { id: 'lead', title: 'One more thing', place: 'mor-hospital', script: [1097, 1121], film: [2174, 2221], async run(g) {
      const c = K.crew(g, ['stu', 'phil', 'alan'], [18, 0, 4.8, K.PI / 2], 'late', { baby: true, swap: false });
      const doc = g.add('valsh', [23, 0, 4.8, K.PI / 2], { hold: 'clipboard' }); staff(g);
      g.music('mystery', { energy: 0.5 });
      doc.walk([30, 4.6], { speed: 1.4 });
      await g.use(doc, 'Ask one last question', { text: 'Don’t let him leave yet', r: 2.5 });
      doc.stop(); const x = Math.min(31, Math.max(25, doc.pos[0]));
      await g.cut(async () => { huddle(g, x); await g.talk(K.seq(g, 'more', 'grab.1')); }, { keepCam: true });
      c.phil.play('grab', { with: doc }); hall(g, x);
      await g.react({ label: 'Hold Phil back', sec: 2.2 });
      await g.cut(async () => {
        await g.talk(['grab.2', 'chapel.1']); g.clue('chapel');
        await g.talk(['chapel.2']);
        doc.walk('end', { speed: 1.8 });
        await g.talk(['where.1']);
        await g.talk(['where.2'], { shots: ['medium'] });
        await K.react(g, c.phil, 'angry', { sec: 0.8 });
      });
      K.stay(c.all, false); g.music('caper', { energy: 0.5 });
      g.card({ title: 'Next stop', text: 'The Littlest Chapel. Somebody find a map.' });
      await g.reach([x - 9, 4.8], 'Head out and find the Littlest Chapel', { r: 2.5 });
      g.card(null); await g.fadeOut(0.4);
    } },
  ],
};
