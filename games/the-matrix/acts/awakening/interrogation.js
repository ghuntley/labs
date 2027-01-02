import lines from './lines/interrogation.js';
import { A, begin, hold, q, hero, scene, seat, stand, npc, shot, shotOn, cover, reply, qte, cut, reveal, follow, lerp, camSet, aside } from './lib.js';
import { overlay, holdFill, steady, lookAround } from './play.js';
import { device, fmt } from './hud.js';

function cast(g, o = {}) {
  const neo = seat(hero(g, 'neo:office', 'neo', { control: 'none' }), 'neo', 'sit');
  const sm = o.out ? npc(g, 'smith', 'smith', 'outside') : npc(g, 'smith', 'smith', 'smith', { base: 'sit' });
  const br = npc(g, 'brown', 'brown', o.out ? 'outside2' : 'brown'), jo = npc(g, 'jones', 'jones', o.out ? 'outside3' : 'jones');
  return { neo, sm, br, jo };
}
const single = { smith: (a, o, i, d) => shot(a.g, [0.12, 1.3, 0.55], [0, 1.24, -0.95], { fov: 30, dur: d, to: { pos: [0.1, 1.3, 0.4] } }), neo: (a, o, i, d) => shot(a.g, [-0.12, 1.3, -0.55], [0, 1.24, 0.95], { fov: 30, dur: d, to: { pos: [-0.1, 1.3, -0.4] } }) };
const tight = { smith: (a, o, i, d) => shot(a.g, [0.05, 1.28, 0.1], [0, 1.25, -0.95], { fov: 30, dur: d, to: { fov: 27 } }), neo: (a, o, i, d) => shot(a.g, [-0.05, 1.28, -0.1], [0, 1.25, 0.95], { fov: 30, dur: d, to: { fov: 27 } }) };
const top = g => shot(g, [0.75, 1.45, 0.2], [0.15, 0.8, -0.12], { fov: 38 });
const PAGES = [
  { title: 'ANDERSON, THOMAS A.', lines: ['Occupation: programmer', 'Employer: Metacortex', 'Taxes: filed, on time', 'Record: none', 'Notes: assists landlady'], stamp: 'COVER' },
  { title: 'ALIAS: NEO', lines: ['Intrusion: 41 counts', 'Forged credentials', 'Contraband software', 'Contact: unknown parties', 'Status: monitored'], stamp: 'ACTIVE' },
  { title: 'SURVEILLANCE LOG', lines: ['02:10  leaves apartment', '02:40  underground club', '03:15  contact observed', 'Contact: unidentified', 'Recommendation: acquire'], stamp: 'PRIORITY' },
];

export default {
  id: 'interrogation', lines, sets: ['awk-interrogation', 'awk-apartment'], cast: ['neo:office', 'neo:shirtless', 'neo:casual', 'smith', 'brown', 'jones'],
  clips: ['glasses_off', 'glasses_on', 'struggle', 'choke'],
  beats: [
    { id: 'cctv', title: 'Under observation', film: [1021, 1043], set: 'awk-interrogation', async run(g) {
      const st = begin(g, { cctv: 1 }); g.music('dread', { level: 0.3 });
      const { neo, sm, br, jo } = cast(g, { out: true }); const [x, y, z] = g.setDef.layout.cctv, cam = g.setDef.layout.cam;
      await scene(g, async () => { const rep = aside(g, 'cctv.1'); await shot(g, [x - 1.5, y + 0.4, z + 6], [x, y, z], { fov: 45, dur: q(g, 3), to: { pos: [x, y, z + 3.5] } }); await rep; }, { keep: true });
      await holdFill(g, { label: 'Hold {interact} to push into the feed', sec: 1.6, sfx: 'glitch', onStep: v => camSet(g, [x, y, lerp(z + 3.5, z + 0.45, v * v)], [x, y, z], 45) });
      await scene(g, async () => {
        st.cctv = 0; g.screen({ kind: 'cctv', label: 'ROOM 7  //  FEED 12' }); shot(g, cam, [0.3, 0.6, -0.2], { fov: 70, aperture: 0 });
        g.sfx('door_open'); await g.prop('door').to({ state: 1 }, 0.6);
        sm.walk([[2, 0, 1.2], [1.4, 0, -1], [0, 0, -0.95]], { direct: true }); g.after(0.8, () => br.walk([[2, 0, 1.2], [1.5, 0, 2], [-1.7, 0, 1.8], [-1.7, 0, -1.6]], { direct: true, speed: 2 })); g.after(1.4, () => jo.walk([[2, 0, 1.2], [1.7, 0, -1.5]], { direct: true }));
        await hold(g, 4); seat(sm, 'smith'); br.place('brown'); jo.place('jones'); g.prop('door').set({ state: 0 }); g.sfx('door_close');
        await hold(g, 0.8); g.screen(null);
      }, { keep: true });
    } },

    { id: 'lives', title: 'Two lives', film: [1043, 1133], set: 'awk-interrogation', async run(g) {
      begin(g); g.music('dread', { level: 0.35 }); const { neo, sm } = cast(g), d = g.prop('dossier');
      await scene(g, async () => {
        top(g); d.set({ pos: [0.1, 1.3, -0.15], visible: true }); await d.to({ pos: [0.1, 0.76, -0.15] }, 0.25, t => t * t); g.sfx('impact_wood'); g.shake(0.2);
        await hold(g, 0.6); await d.to({ state: 1 }, 0.6); g.sfx('cloth');
        await cover(g, ['file.1', 'lives.1'], single, { pair: [neo, sm] });
      }, { keep: true });
      const left = [0, 1, 2];
      for (let i = 0; i < 2; i++) {
        top(g);
        const k = await g.choose(left.map(j => ({ text: ['Read: Thomas Anderson', 'Read: Neo', 'Read: surveillance log'][j], value: j })), { prompt: 'The file lies open between you' });
        left.splice(left.indexOf(k), 1); overlay(g, 'dossier', PAGES[k]); g.sfx('cloth'); g.score(25);
        await g.say(i ? 'lives.3' : 'lives.2'); await hold(g, 0.8); g.screen(null);
      }
      single.neo(neo, sm, 0, 3);
      const v = await reply(g, [['lives1.1', 1], ['lives2.1', 2]]);
      await scene(g, async () => { await cover(g, [`lives${v}.2`, 'lives.4'], tight, { pair: [neo, sm] }); top(g); await d.to({ state: 0 }, 0.4); g.sfx('impact_wood', { vol: 0.6 }); }, { keep: true });
    } },

    { id: 'offer', title: 'The offer', film: [1133, 1202], set: 'awk-interrogation', async run(g) {
      begin(g); g.music('tension', { level: 0.4 }); const { neo, sm } = cast(g); g.prop('dossier').show();
      await scene(g, async () => {
        tight.smith(sm, neo, 0, 2); sm.anim('glasses_off'); await g.wait(0.6); sm.glasses = false; await hold(g, 0.5);
        await cover(g, ['offer.1', 'offer.2', 'offer.3'], tight, { pair: [neo, sm] });
      }, { keep: true });
      tight.smith(sm, neo, 0, 6); const off = aside(g, 'offer.4');
      await steady(g, { talk: off, label: 'Left and right: hold his stare', sec: 3.5, width: 0.16, onStep: (p, on) => g.grade({ vignette: on ? 0.3 : 0.7 }) });
      g.grade({ vignette: 0 }); await off;
      await scene(g, () => cover(g, ['offer.5'], tight, { pair: [neo, sm] }), { keep: true });
      tight.neo(neo, sm, 0, 3);
      if (await reply(g, [['defy.1', 0, 'Make a counteroffer'], ['accept.1', 1]])) await scene(g, () => cover(g, ['accept.2', 'accept.3'], tight, { pair: [neo, sm] }), { keep: true });
      await qte(g, { action: 'attack', label: 'Give him your answer', window: 3 });
      await scene(g, async () => { single.neo(neo, sm, 0, 3); neo.hands.R = 'fist'; neo.anim('point'); g.score(100); await g.say('defy.2'); neo.hands.R = null; }, { keep: true });
    } },

    { id: 'seal', title: 'No voice', film: [1202, 1242], set: 'awk-interrogation', async run(g) {
      begin(g); g.music('dread', { level: 0.6 }); const { neo, sm } = cast(g); sm.glasses = false; g.prop('dossier').show();
      await scene(g, async () => {
        tight.smith(sm, neo, 0, 3); sm.anim('glasses_on'); g.after(0.6, () => { sm.glasses = true; }); await g.say('seal.1'); sm.glasses = true;
        await cover(g, ['seal.2', 'seal.3'], tight, { pair: [neo, sm] });
      }, { keep: true });
      g.sfx('goo'); g.sfx('heartbeat'); neo.emote('fear'); neo.pose('sit');
      // Struggle as you like: the mouth closes anyway.
      await g.activity({ kind: 'seal', control: 'none', touch: ['interact'], state: { v: 0, text: '', bars: [{ label: 'Voice', v: 1, color: '#ff6a50' }] },
        update(s, dt, g, inp) {
          device(g); s.text = fmt('Shout! Press {interact}'); s.v = Math.min(1, s.v + dt / (g.quick ? 0.3 : A.sealSec)); if (inp.consume('interact') || inp.consume('attack') || inp.consume('jump')) { s.k = 1; g.sfx('grunt', { vol: 0.6 * (1 - s.v), rate: 0.7 }); g.shake(0.1); }
          s.k = Math.max(0, (s.k || 0) - dt * 3); s.bars[0].v = Math.max(0, 1 - s.v + s.k * 0.05); if (s.v > 0.5) s.text = '...';
          neo.effect('mouthseal', s.v); camSet(g, [0, 1.27, lerp(-0.3, 0.45, s.v)], [0, 1.2, 0.95], 30); g.grade({ vignette: s.v * 0.8, aberration: s.v * 0.5 });
          if (s.v >= 1) return true;
        }, bot(s, inp) { if (Math.floor(s.t * 5) !== s.b) { s.b = Math.floor(s.t * 5); inp.tap('interact'); } } });
      await scene(g, async () => { sm.emote('smirk'); tight.smith(sm, neo, 0, 2); await hold(g, 1.4); }, { keep: true });
    } },

    { id: 'bug', title: 'The bug', film: [1242, 1295], set: 'awk-interrogation', async run(g) {
      const st = begin(g); g.music('action', { level: 0.7 }); const { neo, sm, br, jo } = cast(g); neo.effect('mouthseal', 1); neo.emote('fear');
      stand(neo, [0.4, 0, 1.5, 1.6]); g.control('walk'); follow(g, { snap: true });
      br.walk([1.6, 0, 1.6], { speed: 2.5 }); jo.walk([1.8, 0, 0.6], { speed: 2.5 });
      g.objective('Get to the door!', 'door_in');
      await g.task((dt, rdt, t) => neo.distTo('door_in') < 1.1 || t.t > (g.quick ? 1 : 5), { kind: 'reach', bot: (inp, t) => g.botWalk('door_in', t) });
      g.objective(''); g.control('none');
      await scene(g, async () => {
        g.cam.handheld = 1.5; shot(g, [-2.2, 1.8, 2.2], [1, 1, 0.5], { fov: 55 });
        br.anim('grab'); jo.anim('grab'); neo.anim('thrown', { dur: 0.8 }); g.sfx('punch');
        g.prop('chair_n').to({ pos: [-1.2, 0, 1.9], yaw: 1 }, 0.4); g.prop('chair_s').to({ pos: [-1.4, 0, -1.8] }, 0.4);
        await g.leap(neo, [0, 0.76, 0], 0.6, { arc: 0.3, stay: true });
        seat(neo, [0, 0.76, 0, Math.PI / 2], 'lie', { seat: 0 }); g.sfx('impact_metal'); g.shake(0.5);
        neo.wear('shirtless'); g.sfx('cloth');
        br.place('hold1'); jo.place('hold2'); stand(sm, 'hold3'); br.pose('operate'); jo.pose('operate');
        g.cam.handheld = 0; g.music('dread', { level: 0.8 });
        g.prop('case').show(); shot(g, [-0.6, 1.25, 0.1], [1.35, 1.65, 0], { fov: 55 }); await g.say('bug.1');
      }, { keep: true });
      const bug = g.prop('bug'), belly = [-0.08, 1.0, 0];
      await scene(g, async () => {
        sm.anim('give'); sm.ik = { handR: [0.75, 1.5, 0] }; bug.set({ pos: [0.7, 1.42, 0], rot: [1.4, 0, 0], visible: true, state: 0 });
        shot(g, [0.55, 1.45, 0.4], [0.7, 1.45, 0], { fov: 35, aperture: 0.8 }); g.sfx('servo'); g.sfx('morph');
        await bug.to({ state: 1 }, q(g, 2.2)); sm.ik = {}; await bug.to({ pos: [belly[0], 1.25, 0] }, 0.8);
      }, { keep: true });
      shot(g, [0.5, 1.75, 0.6], [0, 0.95, 0], { fov: 45 });
      await qte(g, { kind: 'mash', action: 'interact', label: 'Struggle', count: 10, window: 1.6, retry: false, onMiss: () => g.shake(0.3) });
      await scene(g, async () => {
        g.tween(0.3, u => { st.onBelly = u; }); await bug.to({ pos: [belly[0], belly[1] + 0.02, 0], rot: [0.2, 1.57, 0] }, 0.3); st.onBelly = 1; g.sfx('goo');
        shot(g, [0.25, 1.4, 0.3], belly, { fov: 35, aperture: 0.8 }); st.burrow = 0;
        await g.tween(q(g, 3), u => { st.burrow = u; bug.pos = [belly[0], belly[1] + 0.02 - u * 0.2, 0]; bug.rot = [lerp(0.2, 1.5, Math.min(1, u * 3)), 1.57, 0]; g.cam.trauma = 0.2; });
        g.sfx('heartbeat'); bug.show(false); await g.fadeOut(0.1);
        await g.stage('awk-apartment', { fadeIn: false }); begin(g, { screen: '' }); g.music('none');
        const n2 = seat(hero(g, 'neo:casual', 'bed', { control: 'none' }), 'bedsit', 'sit'); n2.emote('fear');
        g.fadeIn(0.05); shotOn(g, n2, [0.3, 0, 1.3], { fov: 40 }); n2.anim('gasp'); await g.say('wake.1'); await hold(g, 0.6);
      }, { keep: true });
    } },
  ],
};
