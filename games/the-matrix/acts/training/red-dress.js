import lines from './lines/red-dress.js';
import { ch, A, W, D, TUNE, npc, hero, shot, hold, cut, talk, cover, reply, chatter, finish, heard, explore, black, shake, face, clamp, clipOr } from './lib.js';
import { makeCrowd, stepCrowd, touching, clearAround } from './crowd.js';

const NEO = 'neo:black', MOR = 'morpheus:coat';
const EXTRAS = ['civilian:suit', 'civilianf:suit', 'civilian:old', 'civilianf:casual', 'civilian:casual', 'civilianf:old'];

const CARRY = ['briefcase', 'mug', 'cellphone', 'book', null, 'briefcase', 'clipboard', null];
// A handful of fully modelled passers-by mixed into the instanced crowd near the player.
function passers(g, C, n = 4) {
  const out = [];
  const place = (a, i, z) => { const x = (i % 2 ? 1 : -1) * g.rand.range(2.6, 5.8); a.place([x, 0, z, Math.PI]); a.walk([x + g.rand.range(-0.6, 0.6), 0, z - 60], { speed: g.rand.range(1.2, 1.7), direct: true }); };
  for (let i = 0; i < n; i++) {
    const a = g.spawn('p' + i, EXTRAS[i % EXTRAS.length], [0, 0, 0, Math.PI], { seed: 40 + i * 7, solid: false, data: { lod: 2, extra: 1 } });
    if (CARRY[i]) a.hold(CARRY[i]);
    place(a, i, g.player.pos[2] + 4 + i * 4); out.push(a);
  }
  g.every(() => {
    for (let i = 0; i < out.length; i++) {
      const a = out[i];
      if (C.frozen) { a.timeScale = 0; continue; }
      if (g.player && (a.pos[2] < g.player.pos[2] - 8 || !a.goal)) place(a, i, g.player.pos[2] + 24 + g.rand() * 6);
    }
  });
  return out;
}

function flow(g, avoid) {
  const z = g.player.pos[2], C = makeCrowd(TUNE.crowdCount, 7, z - TUNE.crowdSpanM, z + TUNE.crowdSpanM); ch(g, { crowd: C });
  clearAround(C, g.player.pos[0], z, 2.5);
  g.every(dt => stepCrowd(C, dt, avoid(), g.player ? g.player.pos[2] : 0));
  return C;
}
// The frozen tableau around z = 20.
function tableau(g) {
  const C = makeCrowd(Math.round(TUNE.crowdCount * 1.1), 11, -5, 45); C.frozen = true; clearAround(C, 0.5, 20.5, 3.0); clearAround(C, 0.5, 23.5, 2.2);
  const at = [[-3, 17], [3.4, 17.5], [-3.5, 23], [4, 23.5], [-1.5, 25.5], [2, 14.5]];
  // The packed crowd around the clearing leaves a way to each passer-by worth a look.
  ch(g, { crowd: C, frozen: 1, open: [[0, 18, 0.6, 24.5, 2.5], ...at.map(([x, z]) => [0.4, 20.5, x, z, 0.9])] });
  const neo = hero(g, NEO, [0, 0, 20, Math.PI], { walkOnly: true });
  const mor = npc(g, MOR, [1.6, 0, 21.2, -2.2]);
  const smith = npc(g, 'smith', [0, 0, 18.2, 0], { base: 'pistol_aim', mode: 'fixed' }); g.arm(smith, 'deagle'); smith.pose('pistol_aim');
  const ex = at.map(([x, z], i) => {
    const yaw = Math.PI + [0.2, -0.3, 0.5, -0.1, 2.6, 0.1][i], base = ['walk', 'walk', 'idle', 'walk', clipOr(g, 'phone_talk', 'walk'), 'jog'][i];
    const a = g.spawn('x' + i, EXTRAS[i], [x, 0, z, yaw], { mode: 'fixed', seed: i + 3, base, data: { lod: 1, extra: 1 } });
    const prop = ['mug', 'briefcase', 'book', null, 'cellphone', 'briefcase'][i]; if (prop) a.hold(prop);
    if (base === 'walk' || base === 'jog') { a.speed = base === 'jog' ? 3 : 1.4; a.moveDir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)]; }
    g.after(0.3 + i * 0.07, () => { a.timeScale = 0; }); return a;
  });
  g.ambience('hum');
  return { C, neo, mor, smith, ex };
}

export default {
  id: 'red-dress', lines, sets: ['tr-street'], cast: [NEO, MOR, 'reddress', 'smith', ...EXTRAS],
  beats: [
    { id: 'crowd', title: 'Against the current', film: [3392, 3427], set: 'tr-street', async run(g) {
      const neo = hero(g, NEO, 'start', { walkOnly: true, cam: { dist: 3.2, shoulder: 0.5 } });
      const mor = npc(g, MOR, 'guide', { solid: false });
      // Walkers give the player a little room, but not enough to walk straight through.
      const C = flow(g, () => [mor.pos, [neo.pos[0], 0, neo.pos[2], 0.45]]); passers(g, C);
      g.music('noir', { level: 0.5 });
      g.grade({ code: 1 }, true); g.grade({ code: 0 });
      // A long lens packs the oncoming crowd into a wall of suits.
      await cut(g, async () => { mor.walk([0.8, 0, -40], { speed: 1.3, direct: true }); ch(g, { clear: [0.7, -33, 0.7, -38, 2.0] }); await shot(g, [0.7, 2.15, -33], [0.4, 1.4, -48], D(g, 3.5), [0.7, 2.1, -34], 20, { aperture: 0.2, tall: { keep: [mor, neo], pull: 0 } }); ch(g, { clear: null }); });
      const c = chatter(g, ['sys.1', 1.6, 'sys.2', 1.6, 'sys.3', 1.6, 'sys.4']);
      let bumps = 0, cool = 0, lagT = 0, nag = 0;
      g.objective('Keep up with Morpheus through the crowd', mor, { hint: 'Weave through the gaps. Bumping into people slows you down.' });
      g.hint('Slip through the gaps. Bumping into people slows you down.', 6);
      const end = g.quick ? -30 : 10;
      await g.task((dt, rdt, t) => {
        const gap = mor.pos[2] - neo.pos[2];
        // Morpheus paces himself to the player but never stops for long.
        const want = gap > TUNE.crowdLagM ? 0.5 : gap < 2 ? 1.9 : TUNE.guideMps;
        if (!mor.goal && mor.pos[2] < end + 2) mor.walk([0.8 + Math.sin(mor.pos[2] * 0.1), 0, end + 3], { speed: want, direct: true });
        if (mor.goal) mor.goal.speed = g.quick ? 6 : want;
        cool -= dt; nag -= dt;
        const p = touching(C, neo.pos);
        if (p && cool <= 0) {
          p.hit = 2; cool = TUNE.bumpCooldownSec; bumps++; shake(g, 0.25); g.sfx('body_fall', { vol: 0.3 }); g.combat.speedMul = TUNE.bumpSlowMul; g.after(TUNE.bumpSlowSec, () => { g.combat.speedMul = 1; });
          neo.flinch = { dir: [Math.sign(neo.pos[0] - p.x) || 1, 0, -1], k: 0.6, seq: bumps };
          p.x += Math.sign(p.x - neo.pos[0]) * 0.3;
          if (!g.line && bumps <= 6) g.say('bump.' + (2 - bumps % 2), { wait: false });
        }
        if (gap > TUNE.crowdLagM) { lagT += dt; if (lagT > 2 && nag <= 0 && !g.line) { nag = 10; g.say('keep.1', { wait: false }); } } else lagT = 0;
        g.meter('Keeping pace', 1 - clamp(gap / (TUNE.crowdLagM * 1.5), 0, 1));
        return (mor.pos[2] >= end && gap < 5) || (c.done && t.t > 20 && gap < 6) || (g.quick && t.t > 3);
      }, { kind: 'follow', bot: (inp, t) => {
        // steer for the clearest lane
        let best = neo.pos[0], bs = 1e9;
        for (let x = -5; x <= 5; x += 0.75) { let sc = Math.abs(x - neo.pos[0]) * 0.3 + Math.abs(x - mor.pos[0]) * 0.2; for (const p of C.list) { const dz = p.z - neo.pos[2]; if (dz > -0.5 && dz < 5 && Math.abs(p.x - x) < 0.9) sc += 6 - dz; } if (sc < bs) { bs = sc; best = x; } }
        const dx = clamp(best - neo.pos[0], -1, 1); g.setMove(dx, 1);
        if (t.t > 90) neo.place([mor.pos[0], 0, mor.pos[2] - 2]);
      } });
      g.combat.speedMul = 1; g.meter(null); g.objective('');
      g.vars.bumps = bumps; if (bumps < 4) { g.score(300, 'flow'); g.toast('You moved like water'); }
      mor.walk([mor.pos[0], 0, mor.pos[2] + 6], { speed: 0.8, direct: true });
      await finish(g, c); await heard(g);
    } },

    { id: 'red', title: 'The woman in red', film: [3427, 3440], set: 'tr-street', async run(g) {
      const neo = hero(g, NEO, [0, 0, 12, 0], { walkOnly: true, cam: { dist: 3, shoulder: 0.5 } });
      const mor = npc(g, MOR, [0.8, 0, 15, 0], { solid: false });
      const red = npc(g, 'reddress', [-0.9, 0, 30, Math.PI], { solid: false }); red.emote('smile');
      const C = flow(g, () => [mor.pos, [red.pos[0], 0, red.pos[2], 1.6], neo.pos]);
      g.music('noir', { level: 0.6 });
      mor.walk([1, 0, 23], { speed: 1.3, direct: true }); red.walk([-0.9, 0, 5], { speed: 1.3, direct: true });
      g.objective('Follow Morpheus', mor);
      await g.task((dt, rdt, t) => red.pos[2] < neo.pos[2] + 5 || t.t > 12, { kind: 'follow', bot: (i, t) => g.botWalk([0, 0, 20], t, false) });
      g.objective('');
      await cut(g, async () => {
        g.slowmo(0.5, 4.4);
        const [x, , z] = neo.pos, s = x < -3 ? -1 : 1; // she passes on the side with room
        neo.place([x, 0, z, 0]); mor.place([x + 1.2 * s, 0, z + 5, 0]);
        red.place([x - 1.3 * s, 0, z + 3.6, Math.PI]); red.walk([x - 1.3 * s, 0, z - 8], { speed: 1.3, direct: true });
        neo.look(red); red.look(neo);
        ch(g, { clear: [x - 0.5 * s, z - 2.6, x - 1.3 * s, z + 4.6, 1.0] });
        // Over Neo's shoulder as she approaches, then close on her as she passes.
        const watch = (pos, up, fov, keep) => { g.cam.drive(c => { c.pos = pos(); c.look = [red.pos[0], up, red.pos[2]]; c.fov = fov; c.roll = 0; c.aperture = 0.5; }); hold(g, keep); };
        watch(() => [x - 0.35 * s, 1.7, z - 2.4], 1.3, 30, { keep: [red], pull: 0 }); await W(g, 1.1);
        watch(() => [x - 0.35 * s, 1.55, red.pos[2] - 2.1], 1.42, 30, { keep: [red], pull: 0 }); await W(g, 1.0);
        ch(g, { clear: null });
      });
      g.slowmo(1);
      await g.race(g.interact(null, 'Turn and look'), W(g, 3));
      g.ui.prompt = null; for (const t of [...g.tasks]) if (t.kind === 'interact') t.cancel();
      await cut(g, async () => {
        neo.place([0, 0, 20, Math.PI]); mor.place([1.2, 0, 22.0, Math.PI]); face(neo, mor); red.place([0, 0, 17, Math.PI]); red.look(null); red.walk([0, 0, 10], { direct: true }); ch(g, { clear: [0.5, 17.5, 0.8, 23, 1.5] });
        await talk(g, ['red.1', 'red.2', 'red.3'], { kinds: ['close', 'close', 'close'] });
      }, { keepCamera: true });
      neo.look(null); g.control('none'); neo.turn(0);
      await g.interact(null, 'Look again');
      red.remove();
      const smith = npc(g, 'smith', [0, 0, 18.2, 0], { base: 'pistol_aim', mode: 'fixed' }); g.arm(smith, 'deagle'); smith.pose('pistol_aim');
      neo.turn(Math.PI, true); g.fx('agent_morph', { actor: smith, pos: smith.chest }); g.sfx('sting'); g.sfx('cock');
      shot(g, [0.7, 1.7, 20.6], smith.eye, 0.3, [0.6, 1.7, 20.2], 40);
      await g.qte({ kind: 'press', action: 'dodge', label: 'React', window: 1.0, slow: 0.2, retry: false });
      await g.say('red.4');
      C.frozen = true; ch(g, { frozen: 1 }); g.sfx('freeze'); g.flash(0.3); g.ambience('hum');
      await W(g, 0.8);
    } },

    { id: 'agents', title: 'Everyone and no one', film: [3440, 3479], set: 'tr-street', async run(g) {
      const { neo, mor, smith, ex } = tableau(g);
      g.music('tension', { level: 0.4 });
      await cut(g, async () => { mor.walk([-1.5, 0, 19.5, 1.4]); await shot(g, [1.2, 5.2, 6.5], [0.3, 0.8, 21], D(g, 3.5), [1.0, 4.6, 8], 26, { aperture: 0.1, tall: { keep: [neo, mor, smith] } }); });
      await reply(g, [['prog.1', ['prog.2', 'prog.3']]], { kinds: ['close', 'medium', 'close'] });
      const notes = ['A banker. His coffee hangs in mid-air.', 'A lawyer, frozen mid-stride.', 'An old man reading a headline that never changes.', 'The same face you passed a minute ago. A copy.'];
      const spots = { smith: { at: [0.9, 0, 18.6], label: 'Study the Agent', need: true, fn: () => reply(g, [['what.1', ['what.2']]], { kinds: ['close', 'ots'] }) } };
      notes.forEach((n, i) => { spots['x' + i] = { at: ex[i].pos, label: 'Inspect the passer-by', r: 1.8, fn: () => { g.toast(n, 3); ex[i].effect('code', 0.8); g.sfx('glitch', { vol: 0.4 }); g.after(1.5, () => ex[i].effect('code', 0)); } }; });
      spots.done = { at: mor, label: 'Return to Morpheus', exit: true };
      await explore(g, spots, { text: 'Walk among the frozen crowd', min: 2, bot: 2 });
      await cut(g, async () => { shot(g, [-4.5, 7, 12], [0, 0.5, 21], 8, [-4, 8, 14], 50, { aperture: 0.1 }); await talk(g, 'what.3', { cam: false }); });
    } },

    { id: 'dodge', title: 'Gatekeepers', film: [3479, 3541], set: 'tr-street', async run(g) {
      const { neo, mor, smith } = tableau(g);
      neo.place([0.5, 0, 21.5]); mor.place([1.2, 0, 23]); face(neo, mor); g.control('none');
      g.music('tension', { level: 0.5 });
      const kind = a => (a === mor ? 'low' : 'high');
      await cut(g, () => talk(g, 'gate.1', { kind, with: 'neo' }), { keepCamera: true });
      await reply(g, [['some.1', ['some.2', 'some.3']]], { keepCamera: true, kind });
      await reply(g, [['why.1', ['why.2']]], { keepCamera: true, kind });
      // A glimpse: the frozen Agent fires and Neo tries to slip the round.
      await cut(g, async () => { neo.place([0, 0, 24, Math.PI]); mor.place([2.5, 0, 22, -1.6]); shot(g, [3, 1.5, 26], smith.chest, 1.5, [2.6, 1.5, 25.5], 45, { tall: { pos: [1.6, 1.9, 27.5], look: [0, 1.2, 19], fov: 46 } }); await W(g, 1); }, { keepCamera: true });
      g.toast('Morpheus lets the program run for an instant');
      if (g.combat.bulletTime) await g.combat.bulletTime({ actor: neo, from: smith, count: 3, dur: 2.5, label: 'Dodge', radius: 3 });
      else await g.qte({ kind: 'press', action: 'dodge', label: 'Dodge', window: 1.2, slow: 0.2, retry: false });
      g.slowmo(1); g.control('none'); neo.stopAnim();
      await cut(g, async () => { neo.place([0.5, 0, 21.5]); mor.place([1.2, 0, 23]); face(neo, mor); await talk(g, 'why.3', { kind, with: 'neo' }); }, { keepCamera: true });
      await reply(g, [['dodge.1', ['dodge.2', 0.6, 'dodge.3']]], { keepCamera: true, kind: 'close' });
      await cut(g, async () => {
        g.sfx('cell_ring'); cover(g, mor, neo, 'close'); await W(g, 1);
        mor.hold('cellphone'); mor.pose('phone_talk'); g.sfx('phone_pickup');
        await g.say('call.1'); await W(g, 0.5);
        g.grade({ code: 1 }); await g.fadeOut(0.5);
      }, { keepCamera: true });
    } },
  ],
};
