// 20. Charming's Dressing Room
import lines from './lines/dressing-room.js';
import * as Q from './play/lib.js';
import { timing } from './play/games.js';
import { at, shackle } from './play/stage.js';
import { HIDES } from './sets/backstage.js';
import { AVE } from './sets/gardens.js';
const { talk, scene, shot, chat, span } = Q;

const gang = (g, p, o = {}) => { const shrek = g.hero('shrek', p, { cam: { dist: 5.5 }, ...o }); return { shrek, ...Q.party(g, shrek, { who: ['donkey', 'puss', 'artie'], swap: true }) }; };
const guards = (g, spots) => g.extras('guard', 'knight:evil', spots, { held: 'halberd' });

// The cruel answer is the only way forward; kindness loops back.
async function cruel(g, n, shrek, artie, charming) {
  const sfx = n === 1 ? '' : '2';
  for (let tries = 0; ; tries++) {
    const opts = [{ line: `cruel${sfx}.1`, value: 1 }, ...(tries < 2 ? [{ line: `soft${sfx}.1`, value: 0 }] : [])];
    if (n === 1 && !tries) opts.reverse();
    Q.frame(g, shrek, 'close', { from: artie, dur: 6, push: 0.1 });
    const v = await g.choose(opts, { prompt: 'Charming is watching. What do you tell Artie?', auto: opts.findIndex(o => o.value === 1) });
    if (v) break;
    charming.anim('thrust', { hold: true }); g.sfx('sword_draw', { vol: 0.6 }); artie.emote('fear');
    await talk(g, `soft${sfx}.2`, { 2: { cam: 'close', to: shrek } });
    charming.stopAnim(); g.hint('If Charming sees that you care, Artie is lost.', 4);
  }
  g.hint(''); g.sfx('dun', { vol: 0.5 }); artie.anim('recoil'); artie.emote('sad');
}

export default {
  id: 'dressing-room', lines, sets: ['q-theatre', 'q-backstage', 'q-gardens', 'q-prison'],
  cast: ['shrek', 'shrek:chained', 'charming', 'artie', 'puss:swapped', 'donkey:swapped', 'fiona', 'lillian', 'cyclops', 'actor:ogre', 'actor:standin', 'actor:stagehand', 'tree:plain', 'dwarf:cherub', 'knight:evil', 'pirate:deckhand', 'witch:hag'],
  beats: [
    { id: 'rehearse', title: 'Dress rehearsal', film: [3588, 3632], set: 'q-theatre', stage: { variant: 'rehearsal' }, async run(g) {
      const ch = g.hero('charming', at(0, 2, 0.4), { held: { handR: 'sword', handL: 'script' }, noFight: true, noJump: true, cam: { dist: 6 } });
      const trees = g.extras('tree', 'tree:plain', [at(-5, -5, 0.3), at(5.5, -6.5, -0.3), at(-11, 2, 1)], { base: 'dance' });
      const cyc = g.spawn('cyclops', at(8, 1, -0.8), { base: 'dance_silly' });
      const dancers = [cyc, ...trees];
      const cherubs = [0, 1].map(i => { const c = Q.hold(g.spawn('cherub' + i, 'dwarf:cherub', [i ? 3 : -3, 6, -6]), null, 'struggle'); Q.rope(g, [i ? 3 : -3, 20, -6], c.id, { bo: [0, 1, 0], sag: 0 }); return c; });
      g.every(() => cherubs.forEach((c, i) => { const t = g.time * 1.6 + i * 2; c.pos = [(i ? 3 : -3) + Math.sin(t) * 2, 5.5 + Math.abs(Math.cos(t)) * 1.5, -6]; }));
      const standin = (i, cast) => g.spawn('standin' + i, cast, at(1.8, 2.6, -1.9));
      const s1 = standin(1, 'actor:ogre');
      g.music('villain_comic', { level: 0.5 });
      await Q.opening(g, 'intro.1', [-9, 4.5, 20], [0, 3.5, -4], [3, 2.4, 11], { fov: 44, look2: [0, 2.2, 0] });
      
      const smite = async (s, text) => {
        await g.use(s, 'Take your mark', { text, r: 2.6 });
        ch.place(Q.rel(g, s, 0, 1.7, Math.PI)); s.turn(ch, true);
        shot(g, ch.at(4, 1.8, 0.9), ch.at(0, 1.3, 0.9), { fov: 45 });
        await timing(g, { text: 'Deliver the killing blow. Dramatically.', label: 'Smite!', rounds: 1, good: 'Smoted!', bad: 'Missed your cue!', sfx: 'swish', quiet: true, onStep: (g, i, ok) => { if (!ok) { ch.anim('slash'); s.anim('dodge'); } } });
        ch.anim('thrust'); await Q.pause(g, 0.2); g.sfx('boing'); g.fx('bonk', { pos: s.chest }); s.anim('faint');
        await Q.pause(g, 0.8);
        g.bg(async () => { s.mode = 'fixed'; await g.tween(2, u => { s.pos[0] += g.dt * 7; }, Q.linear); s.remove(); });
      };
      await scene(g, async () => { await talk(g, span(g, 'rehearse', 1, 2), { 1: { cam: 'low', front: true, anim: 'present', look: false }, 2: { cam: 'close', front: true, anim: 'think_tap', look: false } }); });
      g.banner('Prince Charming', 'Rehearse your grand finale', 2.2);
      await smite(s1, 'Rehearse the finale with your stand-in');
      const s2 = g.spawn('standin2', 'actor:standin', at(-13, 3, Q.E)); s2.run(at(-3, 3, 1.4));
      g.toast('Another stand-in is shoved on.', 2);
      await Q.pause(g, 1.5);
      await scene(g, async () => { ch.turn(0.3); await talk(g, 'rehearse.3', { 3: { cam: 'medium', front: true, anim: 'shrug', look: false } }); });
      await smite(s2, 'Try again with a fresh stand-in');
      for (const d of dancers) { d.pose('idle'); d.turn(ch); }
      g.music('none'); g.sfx('record_scratch');
      await scene(g, async () => {
        ch.place(at(3, 2, 1.6)); ch.hold(null); ch.hold(null, 'handL');
        Q.lob(g, 'sword', ch.chest, [4, 0.05, 4], { keep: true, arc: 0.5 }).then(p => { p.set({ rot: [Math.PI / 2, 0.6, 0] }); g.sfx('clang'); });
        await talk(g, span(g, 'rehearse', 4), { 4: { cam: 'medium', to: cyc, anim: 'tantrum', turn: true }, 5: { cam: 'full', to: ch, with: () => cyc.pose('dance_silly') } });
        for (const t of trees) t.pose('dance');
        g.music('villain_comic', { level: 0.4 });
        ch.walk('wingR', { speed: 3, gait: 'strut' }); shot(g, [6, 2.5, 6], ch, { fov: 45 }); await Q.pause(g, 2); await g.fadeOut(0.5);
      });
    } },

    { id: 'sneak', title: 'Backstage', film: [3632, 3645], set: 'q-backstage', async run(g) {
      const { shrek, donkey, puss, artie } = gang(g, 'start');
      g.world.enable('door', true); g.prop('door').state = 0;
      g.music('sneak');
      g.secret('props', at(-11.5, 26));
      Q.trail(g, [at(0, 48), at(-3, 42), at(-3, 36), at(4, 33), at(3, 24), at(1, 17)], 3);
      Q.smashables(g, [[9, 48], [-10, 37], [10, 18]], ['crate', 'vase', 'barrel']);
      Q.extra(g, at(10, 22), 'Read a paint pot label', async () => { g.sfx('clink'); g.toast('"Charming Gold", "More Charming Gold" and "Ogre, Unflattering".', 3); });
      Q.extra(g, at(-10, 19.5), 'Pat the sea serpent', async () => { g.sfx('squeaky'); g.toast('It squeaks. Terrifying.', 2); });
      chat(g, 'sneak.1', { delay: 0.5 });
      for (const a of [donkey, puss, artie]) a.sneak = true;
      await g.game('sneak', { text: "Sneak through the prop store to Charming's dressing room", goal: 'storeEnd', r: 2.5, hide: HIDES, checkpoints: [at(-3, 40), at(4, 26)],
        hint: 'Hide behind crates and costume racks. Keep out of sight of the patrols',
        guards: [
          { cast: 'knight:evil', held: 'halberd', path: [at(-9, 40), at(9, 39)], range: 8 },
          { cast: 'actor:stagehand', path: [at(9, 28), at(-4, 27.5)], range: 7, speed: 1.4 },
          { cast: 'knight:evil', held: 'halberd', path: [at(-5, 17), at(4, 18)], range: 7 },
        ] });
      for (const a of [donkey, puss, artie]) a.sneak = false;
      await g.reach('door', { text: "Creep up to Charming's door", r: 2 });
    } },

    { id: 'confront', title: 'Break a leg', film: [3645, 3672], set: 'q-backstage', async run(g) {
      const { shrek, donkey, puss, artie } = gang(g, at(0, 3, Q.N));
      const ch = Q.sit(g.spawn('charming', 'seat'), 0.6); ch.mode = 'fixed';
      g.music('villain', { level: 0.4 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: at(0, -0.8, Q.N), artie: at(1.1, -0.4, Q.N), donkey: at(-1, -1.6, Q.N), puss: at(-1.2, 0.6, Q.N) });
        await talk(g, 'mummy', { 1: { shot: [[-1.9, 1.9, -12.4], [-0.3, 1.6, -11.6], { fov: 50, to: [-1.7, 1.85, -12.3] }], look: false } });
        shot(g, [0.8, 2.4, -10.5], [0, 1.6, -1], { fov: 35, push: 0.15, dur: 2 }); g.sfx('sting'); await Q.pause(g, 1.3);
        Q.stand(ch); ch.place(at(0.9, -11.2, 0)); ch.anim('startle');
        await talk(g, span(g, 'confront', 1, 2), { 1: { cam: 'low', to: ch }, 2: { cam: 'close', to: shrek, anim: 'present' } });
      });
      await Q.act(g, ch, 'Grab Charming', { text: 'Confront Charming', anim: 'grab', r: 2.6 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: at(0.5, -9.6, Q.N), charming: at(0.5, -11, 0), artie: at(2.5, -6, Q.N), donkey: at(-1.5, -6.5, Q.N), puss: at(-2.8, -5.5, 2.8) });
        // the hidden alarm
        shot(g, [1.6, 0.8, -11.6], [0, 0.86, -12.8], { fov: 40 }); g.sfx('tick'); g.sfx('bell', { vol: 0.4, delay: 0.3 }); await Q.pause(g, 0.9);
        ch.mode = 'fixed'; ch.pos = [0.5, 0.3, -10.8]; ch.pose('struggle'); shrek.pose('carry');
        await talk(g, span(g, 'confront', 3), { 3: { shot: [[-3, 2, -10.2], [0.5, 1.8, -10.2], { fov: 45 }] }, 4: { shot: [[-1.2, 2.2, -9.4], [0.5, 2.05, -10.8], { fov: 38 }] } });
        Q.free(ch); shrek.pose('idle'); g.sfx('body_fall'); ch.anim('knockdown');
      });
      const gs = guards(g, [at(-1, 4, Q.N), at(1, 5, Q.N), at(0, 7, Q.N), at(-1, 9, Q.N)]);
      g.sfx('door_bash'); g.music('brawl', { level: 0.8 });
      gs.forEach((a, i) => a.run(at(-3 + i * 2, -3, Q.N)));
      ch.stopAnim(); ch.place(at(-4.5, -11.5, 0.8)); ch.pose('arms_crossed');
      await Q.pause(g, 1);
      // A fight that cannot be won.
      await g.brawl({ text: 'Hold off the guards!', noFail: true, allies: ['donkey', 'puss'], foes: gs.map(a => ({ type: 'guard', actor: a, held: 'halberd' })),
        update: (g, enc) => { if (enc.t > (enc.more || 4) && !g.quick) { enc.more = enc.t + 4; enc.add([{ type: 'knight', at: at(0, -1.5), n: 2 }]); } },
        until: (g, enc) => enc.t > g.dur(16, 1.5) || shrek.hp < shrek.maxHp * 0.35 });
      if (!shrek.alive) g.play.revive(shrek);
      await g.fadeOut(0.4);
    } },

    { id: 'lie', title: 'A cruel kindness', film: [3672, 3772], set: 'q-backstage', async run(g) {
      const shrek = g.hero('shrek', at(-1.5, -7, 1.2), { control: 'none' });
      const { donkey, puss, artie } = Q.party(g, shrek, { who: ['donkey', 'puss', 'artie'], swap: true, follow: false, at: { artie: at(1.5, -6, -1.6), donkey: at(-3, -5, 1.2), puss: at(-3.8, -6.5, 1.4) } });
      const ch = g.spawn('charming', at(3.2, -6.6, -1.9));
      const gs = guards(g, [at(-3.2, -9, 0.8), at(-1, -10, 0), at(3.6, -3.6, -2.4), at(-5.5, -10.5, 1.2)]);
      g.music('villain', { level: 0.4 });
      await scene(g, async () => {
        await talk(g, span(g, 'artie', 1, 3), {
          1: { cam: 'medium', to: artie }, 2: { cam: 'close', to: ch },
          3: { shot: [[2.2, 1.8, -2.6], [2.4, 1.5, -6.3], { fov: 42 }], to: artie, anim: 'laugh', post: () => { ch.hold('sword'); g.sfx('sword_draw'); ch.anim('thrust', { hold: true }); artie.emote('fear'); } },
        });
      });
      shot(g, [0, 2, -2.5], [0.5, 1.5, -6.8], { fov: 50 });
      await Q.mustQte(g, 'Stop him!', { action: 'attack', slow: 0.3 });
      await scene(g, async () => {
        shrek.place(at(-0.6, -6.8, 1.4)); gs[0].place(at(-2.5, -9.6, 0.6)); gs[1].place(at(-3.6, -8.4, 1)); ch.place(at(3.6, -7.6, -2.2));
        await talk(g, span(g, 'artie', 4), { 4: { cam: 'medium', to: ch, anim: 'reach' }, 5: { cam: 'close', to: shrek, turn: true, pre: () => ch.stopAnim() } });
        g.music('sorrow', { level: 0.5 });
        Q.frame(g, shrek, 'close', { from: artie, dur: 2.5, push: 0.15 }); shrek.emote('sad'); await Q.pause(g, 1.6);
        await talk(g, 'lie', { 1: { cam: 'close', to: artie }, 2: { cam: 'close', to: shrek, anim: 'plead' } });
        await cruel(g, 1, shrek, artie, ch);
        await talk(g, 'hurt', { 1: { cam: 'close', to: shrek, push: 0.12 } });
      });
      // Hold the act together.
      Q.frame(g, shrek, 'close', { from: artie, dur: 8, push: 0.1 });
      await g.game('balance', { text: 'Keep up the act. Do not let it show', label: 'Resolve', dur: 6, drift: 0.6, quiet: true, pass: 0, hint: 'Steady yourself with {move}', onTick: (g, s) => shrek.emote(s.ok ? 'angry' : 'sad', 0.8) });
      await scene(g, async () => {
        shrek.emote('neutral');
        // Puss nearly speaks up.
        shot(g, [-1.2, 1.2, -4.2], [-3.4, 0.8, -5.7], { fov: 45 }); puss.anim('gasp'); donkey.anim('shush'); await Q.pause(g, 1.2);
        await cruel(g, 2, shrek, artie, ch);
        await talk(g, 'leave', { 1: { cam: 'close', to: shrek, push: 0.12 }, 2: { cam: 'medium', to: artie, turn: true, anim: 'shrug' } });
        ch.hold(null); ch.anim('wave'); gs[2].walk(at(4, -3));
        shot(g, [-2, 2.4, -10], [0.5, 1.3, -2], { fov: 45 });
        artie.walk(at(0, 6), { speed: 1.6, gait: 'walk' }); await Q.pause(g, 3);
        artie.remove(); shrek.emote('sad'); shrek.pose('idle_sad');
        ch.turn(null); ch.place(at(1.3, -7, -1.4)); shrek.turn(ch, true);
        await talk(g, 'end', { 1: { shot: [[0.6, 1.9, -2.8], [0.4, 1.6, -6.9], { fov: 42 }], to: shrek } });
        await g.fadeOut(0.8);
      });
    } },

    { id: 'montage', title: 'The same darkening sky', film: [3772, 3831], set: 'q-gardens', stage: { variant: 'dusk', ambience: 'wind' }, async run(g) {
      const artie = g.hero('artie', at(AVE, 26, 0), { walkOnly: true, base: 'idle_sad', cam: { dist: 4.5 } });
      artie.emote('sad'); g.music('sorrow', { level: 0.6 }); g.grade({ desat: 0.25 });
      chat(g, 'montage.1', { delay: 1 });
      await g.reach(at(AVE, 44), { text: 'Walk away', r: 3 });
      await scene(g, async () => {
        shot(g, [AVE + 1.5, 1.7, artie.pos[2] + 3.5], [AVE, 2.2, artie.pos[2] - 4], { fov: 45 });
        artie.turn(Q.N); await Q.pause(g, 2.2); artie.emote('angry'); artie.turn(0); artie.walk(at(AVE, 70), { speed: 2.2 });
        await Q.pause(g, 1.5);
      });
      await g.cut('q-prison');
      const shrek = g.hero('shrek:chained', at(-35, -2, 0.5), { control: 'none' });
      shackle(g, shrek, { r: 1.8 }); shrek.emote('sad'); g.grade({ desat: 0.25 });
      shot(g, [-33.5, 2.2, 3], [-35, 1.3, -2], { fov: 50 });
      await g.game('mash', { text: 'Strain against the chains', label: 'Pull', count: 12, dur: 6, sfx: 'chain', anim: 'struggle', quiet: true, pass: 0 });
      g.toast('The chains hold.', 2); shrek.pose('idle_sad');
      await Q.pause(g, 1.5);
      await g.fadeOut(0.8);
      const fiona = g.spawn('fiona', at(1.5, -2, Q.N), { face: 'sad' }); g.spawn('lillian', at(-2.5, -4.5, 0.8));
      g.possess(fiona, { walkOnly: true, cam: { dist: 4 } }); g.fadeIn(0.8);
      await g.reach('window', { text: 'Look out toward the castle', r: 1.2 });
      await scene(g, async () => {
        fiona.place('window');
        shot(g, [0.6, 2, -8.5], [0, 1.8, -4.8], { fov: 40, to: [0.3, 1.9, -7.6], dur: 4 }); await Q.pause(g, 3.5);
        await Q.outro(g, 1.2);
      });
    } },
  ],
};
