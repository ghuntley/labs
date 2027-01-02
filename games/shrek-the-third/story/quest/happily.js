// 24. Happily Ever After
import lines from './lines/happily.js';
import * as Q from './play/lib.js';
import { dodge, swing, carry, timing } from './play/games.js';
import { spotlight, hops, sway } from './play/show.js';
import { at, crowd, house, spot, spot2, gallery, dim, arena, horde, GAL, prisoner, dronkeys, dragon, group, LADIES, CRITTERS, fallen, fallenAt, FALL } from './play/stage.js';
const { talk, scene, shot, chat, span, thing, up, ctl } = Q;

const POST = at(4, -0.5, -1.1);     // where Shrek is chained
const MID = at(0.5, 2.5, -1.5);     // where Artie lands
const PILE = at(-3, 4.5);
const WEAPON = { knight: 'sword', pirate: 'cutlass', witch: 'broom', dwarf: 'axe' };

// Friends held on the right, villains massed on the left.
function standoff(g, o = {}) {
  const shrek = o.free ? g.spawn('shrek', POST) : prisoner(g, POST, { npc: true });
  const fiona = g.spawn('fiona', 'fiona:battle', at(6, 2.2, -1.3));
  const F = group(g, [...LADIES, ...CRITTERS], [at(7.5, 0.5, -1.4), at(8.5, 2.5, -1.5), at(7.8, 4, -1.7), at(9.5, 0.8, -1.5), at(9.8, 4.5, -1.8), at(5.2, 4.6, -1.8), at(4.4, 5.4, -1.9), at(6.8, 5.6, -1.9), at(8.6, 6, -2), at(9.6, 6.3, -2), at(10.8, 2.6, -1.6)]);
  F.horst.data.voice = 'pig';
  const donkey = Q.swapped(g, 'donkey', at(3.4, 4.4, -1.8)), puss = Q.swapped(g, 'puss', at(6.2, -1.2, -1.2));
  const friends = [fiona, ...F.all, donkey, puss];
  const V = {};
  const named = { hook: at(-4.2, 3.2), evilqueen: at(-4.6, 0.6), horseman: at(-5.6, 5.4), rumple: at(-3, 1.6), mabel: at(-6.8, 2.2), charming: at(-6.5, -0.8) };
  for (const [id, p] of Object.entries(named)) V[id] = g.spawn(id, id === 'charming' ? 'charming:stage' : id, Q.facing(g, p, MID));
  V.ed = g.spawn('ed', 'tree:ed', Q.facing(g, at(-4.5, -3.2), MID), { name: 'Ed' });
  V.steve = g.spawn('steve', 'tree:steve', Q.facing(g, at(-1.2, -4.5), MID), { name: 'Steve' });
  const mob = [['knight:evil', -3.6, 5.6], ['pirate:burly', -2.6, -0.6], ['witch:hag', -7.4, 4], ['knight:evil', -8, 6], ['pirate:deckhand', -8.6, 0.2], ['witch:crone', -9.5, 2.4], ['dwarf:evil', -2.4, 6.6]]
    .map(([c, x, z], i) => g.spawn('mob' + i, c, Q.facing(g, at(x, z), MID), { seed: i + 2, held: o.peace ? undefined : WEAPON[c.split(':')[0]], base: o.peace ? 'idle' : 'fight_idle' }));
  mob[1].data.voice = 'pirate';
  if (!o.peace) { V.hook.hold('cutlass'); V.horseman.hold('axe'); for (const a of friends) a.pose(a.body === 'quad' ? 'idle' : 'hands_up'); fiona.pose('bound'); }
  if (o.horde !== false) horde(g, 'idle');
  g.prop('swampdoor').state = 1;
  return { shrek, fiona, donkey, puss, friends, mob, ...F, ...V };
}
// Ed keeps Charming quiet.
function muffle(g, S) { S.ed.place(at(-5.5, -3, 0.9)); S.charming.place(Q.rel(g, S.ed, 0, 1.3)); S.charming.pose('struggle'); S.charming.hold(null); S.ed.pose('carry'); }
const calm = list => { for (const a of list) { a.pose('idle'); a.emote('neutral'); } };
const artieHero = (g, p = MID, o = {}) => g.hero('artie', p, { noFight: true, cam: { dist: 5.5 }, ...o });
// A two-shot from the audience side.
const side = (a, b, d = 4.5, h = 1.7) => { const m = Q.mix3(a.pos, b.pos, 0.5); let y = Q.yawTo(a.pos, b.pos) + Q.E; if (Math.cos(y) < 0) y += Q.N; return [Q.local(m, y, 0, h, d), up(m, Math.max(0.8, (a.height + b.height) * 0.36)), { fov: 42 }]; };

export default {
  id: 'happily', lines, sets: ['q-theatre'],
  cast: ['artie', 'artie:crowned', 'shrek:chained', 'shrek', 'fiona:battle', 'charming:stage', 'hook', 'evilqueen', 'horseman', 'rumple', 'mabel', 'merlin', 'raul', 'tree:ed', 'tree:steve', 'knight:evil', 'pirate:burly', 'pirate:deckhand', 'witch:hag', 'witch:crone', 'dwarf:evil', 'dwarf:cherub', 'puss:swapped', 'donkey:swapped', 'donkey:cattail', 'puss:donkeytail', 'dragon', 'dronkey:coco', 'dronkey:peanut', 'dronkey:bananas', 'cat:white', 'cat:grey', 'cat:calico', ...LADIES, ...CRITTERS],
  beats: [
    // ------------------------------------------------------------ down from the rafters
    { id: 'swing', title: 'Everybody freeze', film: [4531, 4547], set: 'q-theatre', async run(g) {
      const artie = artieHero(g, GAL(-7, 0), { noJump: true, cam: { dist: 4.5 } });
      const S = standoff(g);
      S.charming.place(at(-3.5, 3, 1.6));
      const rush = S.mob.slice(0, 4); rush.forEach((m, i) => m.place(Q.facing(g, [at(0.5, -3), at(-1.5, 0), at(1, 2.5), at(-1, 5.5)][i], POST)));
      for (const a of [S.hook, S.evilqueen, S.horseman, S.rumple, S.mabel, ...S.mob.slice(4)]) a.pos[0] -= 3;
      dim(g, 0.3, 0); ctl(g, { wash: '#ff7050' }); g.music('showdown', { level: 0.7 });
      await Q.opening(g, 'intro.1', [8, 3, 10], [-2, 2, 0], [2, 6, 12], { look2: [-12, 8, 0], during: () => rush.forEach(m => m.walk(m.at(0, 0, 1.2), { speed: 0.5 })) });
      g.coinLine(GAL(-5), GAL(2.5), 6);
      await Q.act(g, GAL(3.6), 'Swing the spotlight round', { text: 'Reach the spotlight on the gallery', r: 1.6 });
      artie.place(GAL(3.4, 1.3));
      shot(g, [-12.5, 12.5, 6.5], [0, 0.5, 1.5], { fov: 55, aperture: 0 });
      ctl(g, { snapSpot: true }); g.sfx('lever');
      await spotlight(g, { text: 'Dazzle the villains closing in on Shrek', label: 'Spotlight', count: 'Dazzled', good: 'Dazzled!', hold: 0.6, from: [-0.4, 0.3], plane: [0, 1, 1.5],
        targets: rush.map(m => ({ at: m, lit: () => { m.anim('recoil'); m.pose('cower'); g.sfx('gasp', { vol: 0.4 }); } })), aim: p => gallery(g, p) });
      ctl(g, { snapSpot: false });
      await scene(g, async () => {
        g.music('none'); dim(g, 0, 0.5); ctl(g, { wash: '' }); spot(g, artie);
        await talk(g, 'stop', {
          1: { shot: [[-12.4, 10.6, 1.8], [-15.4, 10.3, 3.4], { fov: 45 }], anim: 'point', look: false, with: () => g.sfx('sting', { vol: 0.6 }) },
          2: { cam: 'medium', to: artie, turn: true, anim: 'shrug' },
          3: { cam: 'close', to: artie },
        });
      });
      gallery(g, null); g.music('heroic', { level: 0.7 });

      // Cloud to cloud.
      const pads = [[-11.5, 8.2, 3.5], [-8.5, 7.4, 5], [-5.8, 6.8, 3.2]].map(([x, y, z], i) => { const p = thing(g, 'cloudpad', [x, y, z, i]); return { p, pos: [x, y, z], sway: [0, 0, 1], rate: 1 + i * 0.15, place: q => { p.pos = [...q]; } }; });
      artie.place(GAL(3.5, Q.E, 0.6));
      Q.chaseCam(g, () => [[Math.max(-9, artie.pos[0] + 3), artie.pos[1] + 2.5, 15], [artie.pos[0] + 2, artie.pos[1] + 0.3, artie.pos[2]], 55], { k: 4 });
      await hops(g, { text: 'Leap across the hanging clouds', label: 'Leap', pads, quiet: true });

      // Down on a cherub's rope.
      const pivot = [-2.5, 11.5, 3], cherub = Q.hold(g.spawn('cherub', 'dwarf:cherub', [-2.5, 4, 3], { solid: false }), null, 'struggle');
      const rope = Q.rope(g, [-2.5, 20, 3], 'cherub', { bo: [0, 1.1, 0], sag: 0 });
      await g.leap(artie, [-3.8, 4.3, 3], 0.7, { arc: 0.8, clip: 'leap', stay: true });
      const top = Q.rope(g, [-2.5, 20, 3], pivot, { sag: 0 }); rope.data.a = pivot; rope.data.b = 'artie'; rope.data.bo = [0, 1.9, 0]; rope.data.bs = 'handR';
      for (const q of pads) q.p.to({ pos: up(q.p.pos, 16) }, 2.5).then(() => q.p.remove());
      g.sfx('scream', { vol: 0.4, rate: 1.4 }); g.sfx('slide_up'); Q.glide(g, cherub, [[-2, 24, 3]], 1.2, { stay: true, face: false }).then(() => cherub.remove());
      if (g.aspect < 1) Q.chaseCam(g, () => [[artie.pos[0] * 0.8 - 0.5, 5.6, 10.5], [artie.pos[0] * 0.8 - 0.5, 5, 3], 55], { k: 8, blend: 0.4 }); else shot(g, [-2.5, 5.2, 13], [-2.5, 5.2, 3], { fov: 55, aperture: 0, blend: 0.4 });
      rush.forEach((m, i) => { m.place(Q.facing(g, at(-3.5 - (i % 2), 0 + i * 1.3), MID)); m.pose('fight_idle'); });
      await swing(g, { text: "Swing down on the cherub's rope", pivot, len: 5.5, yaw: Q.E, to: MID, dur: 0.9, arc: 1 });
      rope.remove(); top.remove(); artie.place(MID); spot(g, artie);
      await scene(g, async () => {
        artie.anim('stumble'); g.sfx('gasp');
        shot(g, [3, 1.4, 8], [0.5, 1.2, 2.5], { fov: 45 }); await Q.pause(g, 1.2);
      });
    } },

    // ------------------------------------------------------------ the plea
    { id: 'plea', title: 'Who wants to fight?', film: [4547, 4582], set: 'q-theatre', async run(g) {
      const artie = artieHero(g, at(2, 3, -1.5));
      const S = standoff(g); spot(g, artie);
      g.music('showdown', { level: 0.3 });
      await g.reach(MID, { text: 'Step between the villains and Shrek', r: 1.2 });
      await g.use(null, 'Speak up', { text: 'Speak up' });
      await scene(g, async () => {
        artie.place(MID);
        await talk(g, 'plea.1', { 1: { shot: [[-2.8, 1.7, 4.2], [0.8, 1.4, 2.3], { fov: 42 }], look: false, anim: 'present', post: async () => {
          shot(g, [3, 2.4, 5], [-5, 1.4, 2], { fov: 50 });
          Q.react([...S.mob, S.hook, S.horseman, S.mabel], 'wave', { stagger: 0.12 }); horde(g, 'cheer'); g.sfx('cheer', { vol: 0.4, rate: 0.8 }); await Q.pause(g, 1.8); horde(g, 'idle');
        } } });
        await talk(g, span(g, 'plea', 2), {
          2: { cam: 'close', to: S.hook },
          3: { cam: 'medium', to: artie, anim: 'shrug' },
          4: { cam: 'medium', to: S.hook, anim: 'plead', react: [[S.evilqueen, 'think_tap', 'confused', 1], [S.mob[0], 'look_around', null, 1.4]] },
        });
        for (const m of S.mob) m.pose('listen');
      });
      // Walk up to the doubters.
      await Q.act(g, at(-1.5, -1.5), 'Hear the trees out', { text: 'Go and hear out the evil trees', r: 2.5, anim: 'beckon' });
      await scene(g, async () => {
        artie.place(at(0, -0.5, -2.6)); S.charming.place(at(-5, -0.8, 1.2)); S.ed.place(at(-5.8, -2.6, 1)); S.mob[1].place(at(-6, 1)); S.rumple.place(at(-6.5, 3));
        await talk(g, 'trees', {
          1: { shot: [[1.8, 2, 1.5], [-1, 2.3, -4.3], { fov: 50 }], to: artie, anim: 'shake_head' },
          2: { cam: 'medium', front: true, look: false, anim: 'tantrum', pre: () => S.charming.turn(0.6, true), post: async () => {
            shot(g, [-1.5, 2.2, 3], [-5.3, 1.8, -1.8], { fov: 48 });
            await Q.go(S.ed, at(-5.5, -2.2, 0.9), { timeout: 1.5 }); g.sfx('creak_tree'); S.ed.anim('grab'); await Q.pause(g, 0.3);
            S.charming.place(Q.rel(g, S.ed, 0, 1.3)); S.charming.pose('struggle'); S.ed.pose('carry'); g.sfx('grab'); await Q.pause(g, 0.8);
          } },
          3: { shot: [[-0.8, 2.2, 1.2], [-5.2, 2.3, -2], { fov: 48 }], to: artie },
        });
        artie.anim('nod');
      });
    } },

    // ------------------------------------------------------------ the speech
    { id: 'speech', title: 'Who you choose to be', film: [4582, 4623], set: 'q-theatre', async run(g) {
      const artie = artieHero(g, at(-1.8, -1, 0.5));
      const S = standoff(g); muffle(g, S); spot(g, artie);
      for (const m of S.mob) m.pose('listen');
      g.music('tender', { level: 0.5 });
      await g.reach(MID, { text: 'Take centre stage', r: 1.5 });
      const factions = [
        { name: 'Knights', who: S.mob[0], all: [S.mob[0], S.mob[3], S.mob[6]], at: [at(-3.5, 5), at(-4.8, 6.3), at(-2.5, 6.5)] },
        { name: 'Pirates', who: S.mob[1], all: [S.mob[1], S.mob[4]], at: [at(-4, 2.5), at(-5.3, 3.3)] },
        { name: 'Witches', who: S.mob[2], all: [S.mob[2], S.mob[5]], at: [at(-2.5, -0.8), at(-3.6, -1.6)] },
      ];
      await Q.blink(g, () => {
        artie.place(MID);
        for (const f of factions) f.all.forEach((a, i) => a.place(Q.facing(g, f.at[i], MID)));
        Q.arrange(g, { hook: at(-7, 1), evilqueen: at(-7, 4), horseman: at(-8.5, 2.5), rumple: at(-6.5, -0.5), mabel: at(-8, 5.5) });
        Q.turnAll([S.hook, S.evilqueen, S.horseman, S.rumple, S.mabel], artie, true);
      });
      await scene(g, async () => {
        await talk(g, 'speech.1', { 1: { shot: [[-2.5, 1.7, 3.8], [0.5, 1.45, 2.5], { fov: 40, push: 0.12 }], look: false, with: async () => { await g.wait(2.6); artie.look(S.shrek); shot(g, [-1.5, 1.9, 5.5], [2.5, 1.6, 1], { fov: 42 }); S.shrek.emote('smile'); S.shrek.look(artie); } } });
        artie.look(null);
      });
      g.music('heroic', { level: 0.5 });
      shot(g, [3.5, 5, 11], [-2.5, 1.2, 2.5], { fov: 52, aperture: 0 });
      let said = false; chat(g, 'speech.2', { delay: 0.8 }).then(() => { said = true; });
      await sway(g, { text: 'Win over every corner of the crowd', groups: factions, dur: 10, until: () => said, good: 'They are listening!' });
      await Q.spoken(g);
      for (const m of S.mob) { m.pose('listen'); m.emote('awe'); }
      await scene(g, async () => {
        S.rumple.place(Q.facing(g, at(-2.2, 2.5), MID)); artie.turn(S.rumple, true);
        S.mob[1].place(Q.facing(g, at(-3.6, 1.4), MID)); S.mob[4].place(Q.facing(g, at(-3.8, 3.6), MID));
        await talk(g, span(g, 'speech', 3), {
          3: { cam: 'low', front: true, look: false, anim: 'point', push: 0.1 },
          4: { cam: 'close', to: artie, anim: 'startle' },
          5: { cam: 'medium', to: S.rumple, turn: true, anim: 'point', with: () => { g.music('none'); for (const m of S.mob) { m.turn(S.rumple); m.pose('fight_idle'); m.emote('angry'); } S.mob[4].run(at(-2.8, 3.2)); S.rumple.pose('cower'); } },
          6: { cam: 'medium', front: true, look: false, anim: 'wave', with: () => artie.pose('hands_up') },
        });
        artie.pose('idle'); for (const m of S.mob) { m.pose('idle'); m.emote('neutral'); m.turn(artie); } S.rumple.pose('idle'); g.sfx('laugh_crowd', { vol: 0.4 });
        await Q.pause(g, 0.8);
      });
    } },

    // ------------------------------------------------------------ secret dreams
    { id: 'dreams', title: 'Secret dreams', film: [4623, 4661], set: 'q-theatre', async run(g) {
      const artie = artieHero(g, MID);
      const S = standoff(g); muffle(g, S);
      for (const m of S.mob) { m.pose('idle'); }
      const home = { horseman: at(-8, 4.5, 1.2), evilqueen: at(-1, -3, 0), hook: at(-9.5, 0, 1.3) };
      Q.arrange(g, { ...home, steve: at(2.5, -6, -0.3), rumple: at(-6, 6.5, 2.5), mabel: at(-11, 5.5, 1.5) });
      S.mob.forEach((m, i) => m.place(i < 6 ? at(-12.8 + (i % 2) * 1.1, -1.5 + i * 1.3, 1.5) : at(-3.5, -7, 0.2)));
      for (const a of S.friends) a.pose('idle'); S.fiona.pose('bound');
      Q.fidget(g, S.mob, ['shrug', 'nod', 'look_around', 'think_tap']);
      g.music('fairytale', { level: 0.5 });
      g.secret('wings', at(21, -9));
      Q.trail(g, [at(-1, 3), at(-6, 4)], 4); Q.trail(g, [at(11, 6.5), at(16, 3), at(19, -4)], 4);
      Q.extra(g, 'desk', 'Read the stage manager\'s notes', () => Q.note(g, 'Notes', 'Fewer cherubs.\nMore applause.\nFind out who keeps knitting backstage.', 3.5));
      Q.extra(g, S.rumple, 'Check on Rumpelstiltskin', () => { S.rumple.anim('sigh'); g.toast('He is still a little shaken. He would like a lie down.', 2.5); });

      const meet = async (a, id, d = {}) => {
        const p = Q.rel(g, a, 0, 2.2, Q.N); artie.place(p); Q.face(artie, a);
        await scene(g, async () => { await talk(g, id, { [id]: { cam: 'medium', to: artie, anim: 'present', ...d } }); });
      };
      const won = a => { a.hold(null); a.emote('smile'); a.pose('idle_happy'); g.fx('sparkle', { pos: a.top }); g.sfx('chime'); };

      const dreams = {
        horseman: async () => {
          const h = S.horseman; await meet(h, 'dreams.1');
          const harp = thing(g, 'stage/harp', at(-19, 3.5, Q.E), { size: [0.8, 1.6, 0.5] });
          await Q.act(g, harp, 'Pick up the harp', { text: 'Fetch a harp from the wings', anim: 'lift', r: 2.2 });
          const drop = Q.carryProp(g, harp, artie, 0, 0.5, 0.6, { yaw: Q.E });
          await carry(g, { text: 'Carry the harp to the Headless Horseman', goal: at(-6.5, 4.5), r: 2.5, base: 'carry', pull: 0.7, warn: 'Wobble!', bad: 'Twang!', onTug: () => g.sfx('harp', { vol: 0.2, rate: 1.5 }) });
          drop();
          harp.set({ pos: h.at(0.3, 0, 0.8), yaw: h.yaw + Q.E }); h.hold(null); artie.place(Q.rel(g, h, 1.6, 1.8, -2.4));
          h.data.stand = true; h.pose('play_piano');
          shot(g, ...side(h, artie, 5));
          await g.game('rhythm', { text: 'Help him find the tune', bpm: 96, beats: 10, lanes: 2, labels: { attack: 'Pluck', jump: 'Strum' }, actor: h, onStep: (g, i, ok) => { if (ok) { g.fx('music_notes', { pos: up(harp.pos, 1.6) }); if (i % 4 === 0) g.sfx('harp', { vol: 0.5 }); } } });
          won(h); h.pose('play_piano');
        },
        evilqueen: async () => {
          const q = S.evilqueen; await meet(q, 'dreams.2');
          g.fx('magic_burst', { pos: [-3.2, 1, -3.5], color: '#ff90c0' }); g.sfx('poof');
          thing(g, 'oven', at(-3.4, -3.8, 0.5), { size: [1.6, 1.5, 1.2], solid: true, cam: false }); thing(g, 'stall', at(1.2, -3.4, -0.4), { size: [1.8, 0.9, 0.8], solid: true });
          q.place(at(-1, -3.6, 0)); artie.place(at(-1, 0.5, Q.N));
          await g.game('catch', { text: 'Catch the fresh bakes flying out of her magic oven', kinds: ['cake', 'pie'], bad: 'tomato', n: 12, need: 7, width: 3.5, at: at(-1, 0.5), yaw: Q.N, count: 'Bakes', height: 6,
            onTick: (g, s) => { for (const d of s.drops) if (!d.p.data.make) Object.assign(d.p.data, { make: 'drop', drop: d.p.kind }); },
            onStep: (g, i, ok) => { if (ok && i % 3 === 0) q.anim('cast_spell'); } });
          thing(g, 'bread', at(0.8, -3.4, 0, 0.94)); thing(g, 'cake', at(1.6, -3.2, 0, 0.94));
          won(q); q.hold('cake');
        },
        hook: async () => {
          const h = S.hook; await meet(h, 'dreams.3', { anim: 'fist_pump' });
          await scene(g, async () => {
            g.music('none'); shot(g, [-9, 2.4, 1.5], [2, 1.3, 2], { fov: 50 }); Q.lookAll([...S.mob, ...S.friends], h); await Q.pause(g, 1.3);
            await talk(g, 'dreams.4', { 4: { cam: 'close', front: true, look: false, anim: 'stomp' } });
            Q.lookAll([...S.mob, ...S.friends], null); g.music('fairytale', { level: 0.5 });
          });
          const cols = ['#e88aa8', '#8ac0e8', '#a8d88a'];
          const cats = [['white', -3, 6.5], ['grey', 1, 0], ['calico', -6, -1]].map(([c, x, z], i) => g.spawn('cat' + i, 'cat:' + c, at(x, z, i), { scale: 1.4 }));
          for (const c of cats) g.fx('poof', { pos: c.chest, scale: 0.5 }); g.sfx('meow');
          await g.game('collect', { text: "Round up three kittens for Hook's tiny jumpers", actors: cats, flee: 2.6, roam: 6, keep: true, follow: true, label: 'Kittens', sfx: 'meow',
            onStep: (g, i) => { const c = cats[i], j = thing(g, 'knit', c.pos, { v: { col: cols[i] }, data: { s: 1.4 } }); Q.carryProp(g, j, c, 0, 0.3, -0.02); g.fx('hearts', { actor: c }); } });
          cats.forEach((c, i) => c.run(Q.rel(g, h, (i - 1) * 0.7, 0.9, Q.N), { timeout: 4 }));
          won(h); g.sfx('purr');
        },
      };
      await g.useAll({ horseman: { at: S.horseman, label: 'Ask about his dream' }, evilqueen: { at: S.evilqueen, label: 'Ask about her dream' }, hook: { at: S.hook, label: 'Ask about his dream' } },
        { text: 'Ask the villains what they dream of', count: 'Dreams', r: 2.6, each: async k => { await dreams[k](); Q.unfollow(g); } });

      // Weapons down.
      await Q.act(g, PILE, 'Lay down arms', { text: 'Invite everyone to lay down their arms', r: 2.5, anim: 'beckon' });
      const pile = thing(g, 'stage/weaponpile', PILE, { visible: false, data: { s: 1.5 } });
      await scene(g, async () => {
        S.hook.place(Q.facing(g, at(-5, 4.5), PILE)); S.hook.hold('cutlass'); artie.place(Q.facing(g, at(-0.5, 4.5), PILE));
        Q.frame(g, S.hook, 'medium', {}); S.hook.look(S.hook.at(0.3, 1, 0.5)); await Q.pause(g, 1);
        S.hook.look(null); S.hook.hold(null); S.hook.anim('throw');
        shot(g, [-3, 1.2, 8.5], [-3, 0.5, 4.5], { fov: 50 });
        await Q.lob(g, 'sword', S.hook.chest, up(PILE, 0.2), { dur: 0.5, arc: 0.6 }); g.sfx('clang'); pile.show(true); pile.scale = 0.4;
        S.mob.forEach((m, i) => g.after(i * 0.18, () => { m.hold(null); m.anim('throw'); Q.lob(g, 'sword', m.chest, up(PILE, 0.3), { dur: 0.6, arc: 1.5 }).then(() => { g.sfx('clang', { vol: 0.4, rate: 0.9 + i * 0.05 }); pile.scale = Math.min(1, pile.scale + 0.1); }); }));
        await Q.pause(g, 2.4); pile.scale = 1;
        g.music('triumph', { level: 0.6 }); house(g, 'cheer', 'cheer', 4, 0.9); horde(g, 'cheer');
        await Q.blink(g, () => {
          calm(S.friends);
          const pairs = [[S.lillian, S.evilqueen], [S.snow, S.mob[2]], [S.wolf, S.mob[1]], [S.pinocchio, S.mob[6]], [S.gingy, S.mob[0]], [S.cinderella, S.mob[5]]];
          pairs.forEach(([a, b], i) => { const x = -9 + i * 2.2, z = i % 2 ? 1 : -1.2; a.place(at(x + 0.6, z, Q.W)); b.place(at(x - 0.6, z, Q.E)); b.hold(null); a.anim(i % 2 ? 'high_five' : 'handshake'); b.anim(i % 2 ? 'high_five' : 'handshake'); a.emote('smile'); b.emote('smile'); });
          S.doris.place(at(1.5, 5.5, Q.E)); S.mabel.place(at(2.7, 5.5, Q.W));
        });
        shot(g, [-3, 3.5, 11], [-3, 1.2, 0], { fov: 55, aperture: 0 }); await Q.pause(g, 1.8);
        await talk(g, 'peace.1', { 1: { shot: side(S.doris, S.mabel, 4), to: S.doris, post: async () => { S.mabel.anim('jab'); await Q.pause(g, 0.15); g.sfx('punch', { vol: 0.5 }); S.doris.anim('hit'); await Q.pause(g, 0.5); } } });
      });
      await Q.become(g, S.doris, { banner: false, follow: false, control: 'none' });
      shot(g, ...side(S.doris, S.mabel, 5));
      await Q.mustQte(g, 'Return the affection', { action: 'attack' });
      await scene(g, async () => {
        S.doris.anim('hook'); await Q.pause(g, 0.2); Q.bonk(g, S.mabel); S.mabel.anim('knockdown'); g.sfx('body_fall', { delay: 0.5 }); g.fx('ko_stars', { actor: S.mabel });
        S.doris.anim('shrug'); S.doris.emote('sheepish'); g.sfx('laugh_crowd', { vol: 0.5 }); await Q.pause(g, 1.5);
      });
    } },

    // ------------------------------------------------------------ Charming's last stand
    { id: 'lunge', title: 'This is my show', film: [4661, 4728], set: 'q-theatre', async run(g) {
      const artie = g.hero('artie', at(-0.5, 4, -2), { control: 'none' });
      const S = standoff(g, { peace: true }); muffle(g, S);
      const { shrek, fiona, charming: ch } = S;
      thing(g, 'stage/weaponpile', at(-4.5, 1.5), { data: { s: 1.5 }, id: 'pile' });
      // Everyone drifts to the edges.
      const crowdL = [...S.friends.filter(a => a !== fiona), S.hook, S.evilqueen, S.horseman, S.rumple, S.mabel, ...S.mob];
      crowdL.forEach((a, i) => { const s = i % 2 ? 1 : -1, k = i >> 1; a.place(at(s * (10.5 + (k % 3) * 1.1), -2 + Math.floor(k / 3) * 1.8 + (k % 3) * 0.5, -s * 1.5)); a.emote('neutral'); });
      S.steve.place(at(1, -7.5, 0)); fiona.place(at(6.5, 3.5, -1.3));
      g.music('none');
      await scene(g, async () => {
        shot(g, [-1.5, 2, 3], [-4.8, 1.6, -2], { fov: 48 });
        ch.anim('kick'); await Q.pause(g, 0.3); g.sfx('thud'); S.ed.pose('idle'); S.ed.anim('stagger'); ch.pose('idle');
        await Q.run(ch, at(-4.3, 0.8, 0.8), { timeout: 1.5 }); ch.anim('pickup', { dur: 0.5 }); await Q.pause(g, 0.3); ch.hold('sword'); g.sfx('sword_draw'); ch.turn(artie, true);
        g.music('boss', { level: 0.8 });
        await talk(g, 'lunge.1', { 1: { cam: 'low', to: artie, anim: 'windup_heavy' } });
        Q.frame(g, artie, 'close', { from: ch, dur: 2 }); artie.emote('determined'); g.sfx('gasp'); await Q.pause(g, 1);
      });
      g.prop('pile').remove();
      // Stand your ground.
      const c = at(0, 4, Q.N); artie.place(c); ch.place(at(0, -1, 0)); ch.pose('fight_idle');
      shot(g, [0, 3.6, 10.5], [0, 1.2, 2], { fov: 55, aperture: 0 });
      await dodge(g, { text: 'Dodge Charming\'s wild swings!', at: c, yaw: Q.N, n: 4, gap: 2.2, warn: 1.15, warnSfx: 'sword_draw', good: 'Too slow!', count: 'Dodged',
        spawn: (g, h) => { h.p0 = [...ch.pos]; ch.anim('windup_heavy', { hold: true }); return Q.marker(g, h.pos, 1); },
        move: (g, h, u) => { h.obj.data.u = u; const to = up(h.pos, 0, 0, -1.2); if (!h.hit) { ch.pos = Q.mix3(h.p0, to, Q.easeIn(u)); ch.yaw = 0; } else ch.pos = Q.mix3(to, [h.pos[0], 0, -0.5], Q.clamp((h.t - h.warn) / 0.4)); },
        strike: (g, h) => { ch.anim('overhead', { dur: 0.35 }); g.sfx('swish'); g.fx('slash', { pos: up(h.pos, 1.2) }); } });

      // Shrek finds the strength.
      g.possess(shrek, { control: 'none' }); g.banner('Shrek', 'Not on my watch', 1.8);
      shrek.pose('struggle'); shot(g, [0.5, 2.2, 3.5], [4, 1.6, -0.5], { fov: 48 });
      await g.game('mash', { text: 'Break those chains!', label: 'Break free', count: 16, sfx: 'chain', quiet: true, onStep: (g, i) => { if (i % 4 === 0) { g.fx('sparks', { pos: shrek.at(i % 8 ? 0.7 : -0.7, 1.0, 0.3) }); g.shake(0.2); } } });
      await scene(g, async () => {
        shrek.anim('break_free', { dur: 0.8 }); await Q.pause(g, 0.4);
        shrek.unchain(); shrek.wear('tunic'); g.fx('shockwave', { pos: [...shrek.pos], radius: 4 }); g.fx('debris', { pos: shrek.chest, surface: 'metal' }); g.sfx('impact_cine'); g.shake(0.6); g.flash(0.4);
        shrek.anim('roar'); g.sfx('roar'); g.fx('roar', { actor: shrek }); await Q.pause(g, 0.9);
        // Whip the chain round his sword and haul him off.
        artie.place(at(-1, 5, Q.N)); ch.place(at(-1, 3.4, 0)); ch.anim('windup_heavy', { hold: true }); shrek.place(at(3, 1.5, -1.1));
        shot(g, [1, 4, 12], [1.5, 1.2, 2.5], { fov: 55, aperture: 0 });
        const link = Q.rope(g, 'shrek', 'charming', { chain: true, as: 'handR', bs: 'handR', sag: 0.05, w: 0.035, col: '#4a4a50' }); g.sfx('chain'); shrek.anim('throw');
        await Q.pause(g, 0.4); g.sfx('clang');
        ch.mode = 'fixed'; ch.pose('struggle'); ch.stopAnim(); g.sfx('whoosh_heavy');
        const a0 = Q.yawTo(shrek.pos, ch.pos), R = Math.min(4, shrek.distTo(ch));
        await g.tween(1.3, u => { const a = a0 - u * 4.2; ch.pos = Q.local(shrek.pos, a, 0, 0.4 * Math.sin(u * Math.PI), R); ch.yaw = a + Q.N; shrek.yaw = a; }, Q.easeInOut);
        link.remove(); Q.free(ch); await g.leap(ch, at(-3, 1), 0.5, { arc: 0.6 }); ch.anim('stagger'); g.fx('land_dust', { pos: [...ch.pos] });
        artie.run(at(9, 5), { timeout: 2 }); fiona.run(at(9.5, 3.5), { timeout: 2 }); S.ed.run(at(-3, -8), { timeout: 2 });
      });
      arena(g); g.control('walk'); Q.unfollow(g, { dist: 7, pitch: -0.28 });
      Q.smashables(g, [at(-9, 5), at(7, -1), at(-2, -4)], ['crate', 'vase', 'barrel']);
      g.on('bossPhase', () => { g.toast('He is going for the high note! Get clear!', 2.5); house(g, 'boo', 'boo', 2); });
      await Q.duel(g, { type: 'boss_charming', actor: ch, hp: 380 }, 0.25, { text: 'Bring down the curtain on Prince Charming', failText: 'Charming stole the show. Try again!', limit: 100, restoreMusic: false });
      Q.revive(g, ch); ch.hold('sword'); arena(g, false);

      // The fake finish.
      const dr = dragon(g, [-3, 0, -8.5, -0.6], { visible: false });
      await scene(g, async () => {
        await Q.blink(g, () => { shrek.place(at(1.5, 2, Q.W)); ch.place(at(-2.5, 2, Q.E)); fiona.place(at(6, 4.5, -1.6)); artie.place(at(5, 5.8, -2)); });
        shot(g, [0, 1.8, 8], [0, 1.4, 2], { fov: 48 });
        ch.anim('windup'); await Q.pause(g, 0.4);
        await Q.glide(g, ch, [[0.3, 0, 2]], 0.35, { ease: Q.easeIn }); ch.anim('thrust'); g.sfx('swish');
        await Q.pause(g, 0.15); g.music('none'); g.sfx('thud'); g.sfx('gasp'); g.freeze(0.12);
        ch.hold(null);
        // The sword is pinned under his arm.
        const blade = thing(g, 'sword', shrek.pos, { data: { s: 1.3 } }); let pinned = true;
        const pin = () => { if (!pinned) return; blade.pos = shrek.at(0.55, 1.25, 0.75); blade.rot = [-Q.E, shrek.yaw, 0]; };
        pin(); const unpin = g.every(pin);
        shrek.emote('pain'); shrek.anim('hit_heavy'); await Q.glide(g, shrek, [[3, 0, 2]], 0.8, { face: false });
        shrek.anim('knockdown'); g.sfx('body_fall', { delay: 0.5 }); blade.show(false);
        fiona.anim('gasp'); artie.anim('gasp'); await Q.pause(g, 1.2);

        ch.place(at(-1.5, 5.5, 0)); spot(g, ch); g.music('villain', { level: 0.6 }); crowd(g, 'sit');
        await talk(g, 'gloat.1', { 1: { shot: [[-1, 0.8, 9.5], [-1.5, 1.7, 5.5], { fov: 45 }], look: false, anim: 'present', with: async () => {
          await g.wait(2.2); shot(g, [1.2, 1.3, 4.2], [3.6, 0.4, 2], { fov: 42 }); shrek.emote('smirk'); g.fx('sparkle', { pos: [3.8, 0.7, 2], scale: 0.4 }); g.sfx('chime', { vol: 0.4 });
        } } });
        g.music('none');
        shrek.stopAnim(); shrek.place(at(-1.3, 3.6, -0.1)); blade.show(true); pin(); shrek.emote('smirk');
        await talk(g, span(g, 'gloat', 2), {
          2: { shot: [[-4.5, 2, 8.5], [-1.4, 1.6, 4.6], { fov: 42 }], to: ch, with: async () => { await g.wait(0.6); ch.turn(shrek); ch.anim('startle'); } },
          3: { cam: 'close', to: shrek, anim: 'tantrum', pre: () => { spot(g, null); ch.turn(shrek, true); } },
          4: { shot: [[-3.9, 2.1, 6.4], [-1.35, 1.95, 4.1], { fov: 42 }], to: ch, pre: async () => {
            pinned = false; unpin(); await g.leap(blade, [-0.3, 0.03, 4.2], 0.4, { arc: 0.2 }); blade.set({ rot: [Q.E, 0.7, 0] }); g.sfx('clang');
            ch.place(shrek.at(0.2, 0.3, 1.35), shrek.yaw + Q.N); ch.mode = 'fixed'; ch.pose('struggle'); shrek.anim('grab', { hold: true }); g.sfx('grab');
          }, with: async () => { await g.wait(1.3); shrek.look(fiona); shrek.emote('smile'); } },
          5: { shot: [fallenAt(9.6, 2.4, 1.3), fallenAt(6.8, 0, 2.2), { fov: 55 }], look: false, pre: async () => {
            crowdL.forEach((a, i) => { if (a.pos[0] < 0) a.place(at(-12 + (i % 3) * 0.8, 5 + (i % 5) * 0.6, 2.4)); }); horde(g, null);
            g.music('heroic', { level: 0.6 });
            shrek.stopAnim(); Q.free(ch); ch.place([...fallenAt(7), FALL - 0.6]); shrek.place(at(3, 3, -1.8)); shrek.look(null);
            S.ed.place(at(12, -2, -1)); S.steve.place(at(13, 1, -1.2));
            dr.show(true); dr.place([...fallenAt(-1, -5.5), FALL + 0.3]);
            shot(g, [4, 4, 12], [-5, 4, -4], { fov: 55, aperture: 0 });
            shrek.anim('thumbs_up'); await Q.pause(g, 0.7);
            dr.anim('tail_swipe'); g.sfx('whoosh_heavy'); await Q.pause(g, 0.5); g.sfx('crumble'); g.sfx('creak_tree', { rate: 0.6 });
            g.world.enable('tower', false);
            g.prop('tower').to({ state: 0.25 }, 2.2, Q.easeIn);
            await Q.pause(g, 0.6); ch.turn(FALL - 0.3, true); ch.look(fallenAt(3, 0, 12)); ch.emote('fear');
          } },
        });
        ch.look(null); ch.turn(FALL - 1.2, true);
        shot(g, [5, 5, 13], [-3, 3, -4], { fov: 55, aperture: 0 });
        await g.prop('tower').to({ state: 1 }, 0.7, Q.easeIn);
        g.sfx('wall_crash'); g.sfx('crash'); g.shake(1); g.flash(0.3);
        for (let i = 0; i < 5; i++) { g.fx('smoke_puff', { pos: fallenAt(2 + i * 2.5, 1.5, 0.5), scale: 4 }); g.fx('debris', { pos: fallenAt(2 + i * 2.5, 1, 1), surface: 'stone' }); }
        Q.hold(ch, [...fallenAt(7.1, 1.3, 0.8), FALL - Q.E], 'idle_sad'); ch.emote('sad');
        g.world.enable('fallen', true);
        await Q.pause(g, 1.6);
        shot(g, fallenAt(7, 6.5, 2), fallenAt(7, 1, 2), { fov: 42 }); g.sfx('sad_trombone', { vol: 0.6 }); g.fx('ko_stars', { actor: ch }); await Q.pause(g, 2);
        house(g, 'cheer', 'cheer', 3, 1); horde(g, 'cheer'); Q.cheer(g, crowdL);
        await Q.pause(g, 1);
      });
    } },

    // ------------------------------------------------------------ the crown
    { id: 'crown', title: 'Your call this time', film: [4728, 4764], set: 'q-theatre', async run(g) {
      fallen(g);
      const artie = artieHero(g, at(2, 5, -2.2));
      const S = standoff(g, { peace: true, free: true, horde: false });
      Q.hold(S.charming, [...fallenAt(7.1, 1.3, 0.8), FALL - Q.E], 'idle_sad');
      const { shrek, fiona } = S, all = [...S.friends.filter(a => a !== fiona), S.hook, S.evilqueen, S.horseman, S.rumple, S.mabel, ...S.mob];
      all.forEach((a, i) => { const x = Q.lerp(-11, 12, i / (all.length - 1)), z = (x < 4 ? 1.6 : 0) - (i % 2) * 1.2 + Math.abs(x) * 0.12; a.place(Q.facing(g, at(x, z), at(1, 6))); });
      S.ed.place(at(12, -1, -1)); S.steve.place(at(-12, 3, 1.2));
      shrek.place(at(3.6, 4.2, -1.3)); fiona.place(at(5.2, 3.4, -1.2));
      const raul = Q.sit(Q.hold(g.spawn('raul', 'seat')));
      g.music('tender', { level: 0.5 });
      const crown = thing(g, 'stage/bigcrown', fallenAt(9, 2.6, 0.2), { data: { s: 1.5, off: [0, -0.1, 0] } });
      const stop = at(0.5, 4.2, 0, 0.2);
      await scene(g, async () => {
        const from = [...crown.pos];
        g.cam.drive(c => { c.pos = [crown.pos[0] + 1.2, 0.6, crown.pos[2] + 2.2]; c.look = [...crown.pos]; c.fov = 40; });
        g.sfx('clink'); g.sfx('coins', { vol: 0.4 });
        await g.tween(2.4, u => { crown.pos = Q.mix3(from, stop.slice(0, 3), u); crown.rot = [u * 14, Q.yawTo(from, stop), 1.3]; }, Q.easeOut);
        crown.set({ pos: [stop[0], 0.15, stop[2]], rot: [0, 0, 0] }); g.sfx('clink'); g.fx('sparkle', { pos: [...crown.pos] });
      });
      await Q.act(g, crown, 'Pick up the crown', { text: 'Pick up the crown', anim: 'pickup', r: 2 });
      crown.remove(); artie.hold('crown');
      await scene(g, async () => {
        artie.place(at(1.6, 4.6, 1.2)); shrek.place(at(3.4, 4.4, -1.3)); fiona.place(at(5, 3.2, -1));
        const onA = () => shot(g, [3.1, 1.7, 6.3], [1.65, 1.5, 4.6], { fov: 36, push: 0.06, dur: 5, aperture: 0.5 });
        onA(); artie.look(artie.at(0, 1, 0.5)); await Q.pause(g, 1.2); artie.look(null);
        await talk(g, 'crown.1', { 1: { shot: [[2.2, 1.8, 8.6], [2.5, 1.5, 4.5], { fov: 42 }], to: artie, anim: 'nod' } });
        onA();
        const v = await g.choose([{ line: 'yes.1', value: 1 }, { line: 'no.1', value: 0 }], { prompt: 'Will you take the crown?', auto: 0 });
        if (!v) {
          await talk(g, 'no.2', { 2: { cam: 'close', to: artie, anim: 'laugh' } });
          onA();
          await g.choose(['yes.1'], { prompt: 'Homework and all?' });
        }
        shrek.emote('smile'); shrek.anim('nod');
      });
      // Offer it to the people.
      await g.reach(at(0, 6.5), { text: 'Show the crown to the people', r: 1.3 });
      artie.place(at(0, 6.6, 0)); spot(g, artie);
      shot(g, [2.2, 2.8, 3], [0, 0.8, 14], { fov: 55, aperture: 0 });
      artie.anim('present');
      await g.game('mash', { text: 'Raise the crown high', label: 'Raise', count: 10, sfx: 'cheer', anim: 'cheer_once', quiet: true, onTick: (g, s) => crowd(g, s.v > 0.5 ? 'cheer' : 'clap') });
      await Q.mustQte(g, 'Put on the crown', { action: 'use', kind: 'hold', holdSec: 0.8 });
      await scene(g, async () => {
        shot(g, [0.6, 1.8, 10], [0, 1.5, 6.6], { fov: 40 });
        artie.anim('hat_on'); await Q.pause(g, 0.6); artie.hold(null); artie.wear('crowned');
        g.music('triumph', { level: 0.9 }); g.sfx('fanfare'); g.fx('confetti', { pos: [0, 4, 5], count: 80 }); g.fx('sparkle', { pos: artie.top, scale: 2 });
        g.emit('confetti_rain', { pos: [0, 0, 4], size: [24, 12, 14] }); Q.display(g, [0, 22, 10]);
        crowd(g, 'cheer', 'cheer', 1); Q.cheer(g, all); shrek.pose('clap'); fiona.pose('clap');
        await Q.pause(g, 1.2);
        shot(g, [1.6, -0.1, 14.2], raul.eye, { fov: 38 }); raul.emote('cry'); g.fx('tears', { actor: raul }); await Q.pause(g, 1.3);
        // Carried off on their shoulders.
        const bearers = [S.hook, S.mob[1], S.doris, S.mob[0]];
        const litter = g.addProp('litter', { invisible: true, pos: [-3, 0, 5.5], yaw: Q.E });
        bearers.forEach((b, i) => { b.data.overhead = true; b.attach(litter, [i % 2 ? 0.5 : -0.5, 0, i >> 1 ? -0.45 : 0.45], { base: 'carry' }); });
        artie.attach(litter, [0, 2.15, 0], { base: 'ride', yaw: -0.6 }); spot(g, artie);
        shrek.place(at(6, 2.5, -0.8)); fiona.place(at(7.2, 2.8, -1));
        all.forEach((a, i) => { if (!bearers.includes(a) && i % 2) a.follow(bearers[i % 4], { gap: 2.5 + (i % 5) * 0.5 }); });
        Q.glide(g, litter, [[3, 0, 5.5], [9, 0, 5]], 7);
        await talk(g, 'chant.1', { 1: { shot: [[3, 3, 11.5], artie, { fov: 40, aperture: 0 }], with: () => { artie.anim('wave'); g.fx('fireworks', { pos: [-8, 16, 0] }); g.fx('fireworks', { pos: [8, 17, 2] }); } } });
        await Q.pause(g, 1.5);
      });
    } },

    // ------------------------------------------------------------ Merlin tidies up, mostly
    { id: 'home', title: 'Close enough', film: [4764, 4828], set: 'q-theatre', async run(g) {
      fallen(g); g.prop('swampdoor').state = 1;
      let donkey = Q.swapHero(g, 'donkey', at(-6, 5, -1), { noFight: true, cam: { dist: 5 } });
      let puss = Q.swapped(g, 'puss', at(-7.5, 4, -1)); puss.follow(donkey);
      const shrek = g.spawn('shrek', at(5, 1.5, -0.6)), fiona = g.spawn('fiona', 'fiona:battle', at(6.3, 1.2, -0.8));
      const party = group(g, [...LADIES, ...CRITTERS, 'hook', 'evilqueen', 'horseman', 'mabel'], Array.from({ length: 15 }, (_, i) => (i < 8 ? at(-12 + i * 1.1, 0.6 + (i % 2) * 1.1, 0.5) : at(9 + (i - 8) * 0.6, -1.5 + (i % 3) * 1.6, -1))), { base: 'dance' });
      party.all.forEach((a, i) => { if (i % 3 === 0) a.pose('cheer'); });
      const artie = g.spawn('artie', 'artie:crowned', at(-4, 2.5, 0.4), { base: 'cheer' });
      dragon(g, at(-1, 12.5, -9, 0.2), { scale: 0.7, base: 'hover' }); dronkeys(g, [0, 10, 2], 8);
      crowd(g, 'cheer'); g.music('party', { level: 0.6 });
      g.emit('confetti_rain', { pos: [0, 0, 2], size: [24, 12, 14], rate: 0.5 });
      const merlin = g.spawn('merlin', at(-1, 3.5), { visible: false, held: 'ticket' });

      // A lap of honour before Merlin turns up.
      const pops = [at(-10, 6.5, 0.5), at(0, 7, 0), at(10, 6.5, -0.5)].map(p => thing(g, 'popper', p, { size: [0.8, 1.2, 0.8] }));
      Q.trail(g, [at(-8, 5.5), at(8, 5.5)], 8);
      await g.useAll(Object.fromEntries(pops.map((p, i) => ['p' + i, { at: p, label: 'Fire the confetti' }])), { text: 'Set off the confetti cannons', count: 'Cannons', r: 2.2, each: async k => {
        const p = pops[+k[1]]; donkey.anim('kick', { dur: 0.4 }); g.sfx('cannon', { vol: 0.5 }); g.sfx('pop'); g.fx('confetti', { pos: up(p.pos, 1.5), count: 60, scale: 1.5 }); g.fx('fireworks', { pos: up(p.pos, 14, 0, 6) }); house(g, 'cheer', 'cheer', 2, 0.5); g.after(2.1, () => crowd(g, 'clap'));
      } });
      g.pickups.clear();
      for (const p of pops) p.remove();
      // Merlin arrives late, looking for his seat.
      const X = 0, Z = 3.5, W = (dx, y, dz) => [X + dx, y, Z + dz], F = (dx, dz, yaw = 0) => at(X + dx, Z + dz, yaw);
      await Q.blink(g, () => { Q.arrange(g, { donkey: F(-6, 2, Q.E), puss: F(-7.5, 1.5, Q.E), shrek: at(7, 1, -1), fiona: at(8, 2.2, -1.2), artie: at(-6, 0.8, 0.6) }); crowd(g, 'clap'); });
      merlin.place(F(0, 0, -0.6));
      await scene(g, async () => {
        shot(g, W(-3, 2, 6), W(-1.5, 1.1, 0.5), { fov: 50 });
        Q.flourish(g, 'teleport', { pos: [...merlin.pos], arrive: true }); g.sfx('poof'); await Q.pause(g, 0.4); merlin.show(true);
        await talk(g, 'swap.1', { 1: { cam: 'medium', front: true, look: false, anim: 'look_around' } });
      });
      g.cam.follow({ dist: 5, snap: true });
      await Q.act(g, merlin, 'Confront the wizard', { text: 'Have a word with Merlin', r: 2.6, anim: 'point' });
      const trio = [W(-0.5, 1.8, 6), W(0, 1, 0), { fov: 48 }];
      await scene(g, async () => {
        Q.arrange(g, { merlin: F(1.5, -0.3, -1.3), puss: F(-1.5, -0.5, 1.5), donkey: F(-0.6, 1, 2) }); merlin.hold(null); merlin.anim('recoil');
        await talk(g, span(g, 'swap', 2, 3), { 2: { shot: [W(0.8, 1.4, 2.4), W(-1.2, 1.1, -0.4), { fov: 45 }], to: merlin, anim: 'stomp' }, 3: { cam: 'medium', to: puss, anim: 'shrug' } });
      });
      await Q.become(g, merlin, { sub: 'Put things right. More or less.', follow: false, control: 'none' });
      shot(g, ...trio);
      await g.game('sequence', { text: 'Remember the words of the spell', steps: ['attack', 'jump', 'heavy', 'jump', 'attack'], labels: { attack: 'Wiggle', jump: 'Twirl', heavy: 'Zap' }, anims: { attack: 'wave', jump: 'twirl', heavy: 'cast_spell' }, show: true, rounds: 2, quiet: true,
        onStep: (g, i, ok) => { Q.flourish(g, ok ? 'sparkle' : 'fizzle', { pos: merlin.at(0, 1.3, 0.6), color: '#c090ff' }); if (!ok) g.sfx('fizzle', { vol: 0.5 }); } });
      await scene(g, async () => {
        shot(g, W(0.2, 1.4, 4.8), W(0.1, 1.05, 0), { fov: 42, push: 0.08 });
        merlin.anim('cast_spell'); g.sfx('spell_cast');
        for (const a of [donkey, puss]) { Q.flourish(g, 'spell_cast', { actor: merlin, to: a, color: '#c090ff' }); a.effect('magic', 1); }
        await Q.pause(g, 1.2); g.flash(0.9, [0.9, 0.8, 1]); g.sfx('magic');
        const dp = [...puss.pos, puss.yaw], pp = [...donkey.pos, donkey.yaw];
        donkey.remove(); puss.remove();
        donkey = g.spawn('donkey', 'donkey:cattail', dp); puss = g.spawn('puss', 'puss:donkeytail', pp);
        for (const a of [donkey, puss]) { g.fx('magic_burst', { pos: a.chest, color: '#c090ff' }); a.anim('shake_off'); }
        await Q.pause(g, 0.8);
        await talk(g, span(g, 'swap', 4), {
          4: { shot: [W(1.4, 1.5, 3.4), W(-1.2, 1.2, -0.4), { fov: 50 }], look: false, anim: 'rear_up' },
          5: { cam: 'medium', front: true, look: false, anim: 'hair_flip', post: async () => { Q.face(donkey, puss); puss.anim('hug'); donkey.anim('lick'); g.fx('hearts', { pos: up(Q.mix3(donkey.pos, puss.pos, 0.5), 1.5) }); shot(g, ...side(donkey, puss, 4, 1.2)); await Q.pause(g, 1.3); } },
          6: { shot: [W(1.5, 1.3, 2.2), W(-5, 0.7, 1.5), { fov: 50 }], look: false, pre: () => { merlin.place(F(2, 0, -1.4)); donkey.place(F(-1, 1, Q.W)); puss.place(F(-1, 2.2, Q.W)); donkey.walk(F(-12, 1), { speed: 1.5 }); puss.walk(F(-12, 2.2), { speed: 1.5 }); g.emit('smoke', { actor: merlin, socket: 'handR', scale: 0.3, dur: 4 }); },
            with: async () => { await g.wait(1.5); Q.frame(g, merlin, 'close', { dur: 2 }); } },
        });
        Q.poof(g, merlin);
      });
      donkey.remove(); puss.remove();

      // Shrek and Fiona.
      await Q.become(g, shrek, { banner: false, follow: false, walkOnly: true, cam: { dist: 5.5 } });
      g.music('tender', { level: 0.6 }); crowd(g, 'clap');
      fiona.place(at(3, 5.5, -1.6)); fiona.turn(shrek);
      await Q.act(g, fiona, 'Join Fiona', { text: 'Go to Fiona', r: 2.4, anim: 'nod', wait: 0.2 });
      await scene(g, async () => {
        shrek.place(at(1.6, 5.6, -0.9)); fiona.place(at(2.9, 5.8, -1.3));
        await talk(g, 'end', {
          1: { shot: [[0.5, 2, 9.5], [2.2, 1.7, 5.7], { fov: 40 }], look: false, with: () => { shrek.look(artie); fiona.look(artie); } },
          2: { shot: [[2.0, 1.9, 8.4], [2.85, 1.7, 5.8], { fov: 36, aperture: 0.5 }], to: shrek, pre: () => { fiona.turn(-0.9, true); shrek.turn(1.2, true); } },
          3: { shot: [[3.4, 2, 8.3], [1.65, 1.85, 5.6], { fov: 38, push: 0.1, aperture: 0.5 }], to: fiona },
        });
      });
      shot(g, [2.2, 2, 10.5], [2.25, 1.6, 5.7], { fov: 42 });
      await timing(g, { text: 'Lean in for a kiss', label: 'Kiss', rounds: 1, zone: 0.4, speed: 0.6, good: 'Aww!', bad: 'Nearly!', sfx: 'kiss', quiet: true, hint: 'Press {attack} in the green' });
      await scene(g, async () => {
        shrek.place(at(1.75, 5.7, Q.E)); fiona.place(at(2.75, 5.7, Q.W)); shrek.look(null); fiona.look(null);
        shrek.anim('kiss', { hold: true }); fiona.anim('kiss', { hold: true });
        g.fx('hearts', { pos: [2.25, 2.6, 5.7] }); house(g, 'cheer', 'aww', 5, 0.8); g.music('triumph', { level: 0.7 });
        Q.cheer(g, [...party.all, artie]); Q.display(g, [0, 22, 10], 0.8);
        g.fx('fireworks', { pos: [-10, 18, 0] }); g.after(1, () => g.fx('fireworks', { pos: [10, 20, 4] }));
        shot(g, [2.25, 2, 10], [2.25, 1.7, 5.7], { fov: 42, to: [0, 9, 34], look2: [0, 5, 0], dur: 6, aperture: 0 });
        await Q.pause(g, 5.5);
        g.grade({ iris: 1 }); await Q.pause(g, 1.2); await g.fadeOut(0.8);
      });
    } },
  ],
};
