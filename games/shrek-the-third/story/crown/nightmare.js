import lines from './lines/nightmare.js';
import { chapter, lie, stand, pin, react, hop, vanish, prop, breakables, toss, pop, thud, chat, hush, shot, move, frame, line, intro, fix, chaseCam, unfix, beat, tryQte, mustQte, go, act, extra, trail, end, pick, say, clamp, damp, N, S, E, W } from './lib/kit.js';
import { lanes, seek, calls, activity, hit, stance, RED } from './lib/games.js';
import { TUNE, pace } from './lib/tune.js';
import { LEN } from './sets/stretch.js';
import { STAGE_Y } from './sets/theatre.js';

const DREAM = { variant: 'dream' }, CAM = { cam: { dist: 4.4 } };
const KIDS = ['baby:fergus', 'baby:farkle', 'baby:felicia'];
const kid = (g, id, at, o = {}) => g.spawn(id, KIDS[(g.seq++) % 3], at, { scale: 1.25, face: 'grin', ...o });
// Babies pile up in Shrek's arms and on his shoulders.
const SLOTS = [[0, 1.05, 0.65], [0.4, 1.1, 0.55], [-0.4, 1.1, 0.55], [0.5, 1.75, 0], [-0.5, 1.75, 0], [0.25, 1.45, -0.5], [-0.25, 1.45, -0.5], [0, 1.85, -0.45]];
const scoop = (b, sh, i = 0) => { b.stop(); delete b.data.seat; b.attach(sh, SLOTS[i % SLOTS.length], { base: 'carried', socket: i === 0 ? 'carry' : null }); };
const inPram = (g, at) => { const pram = prop(g, 'pram', 'c-pram', at, { scale: 1.4, size: [1, 1.6, 1.4] }); const b = kid(g, 'b1', at, { mode: 'fixed' }); b.wear('fergus'); b.data.seat = 0; b.attach(pram, [0, 1.0, 0.2], { base: 'sit_floor' }); return { pram, b }; };

// Run down a hallway whose far end keeps backing away.
function stretchRun(g, sh) {
  const hall = g.prop('hall'), exit = g.prop('exit'), flood = g.prop('flood'), D = g.dur(TUNE.hallStretchSec, 3);
  const B = { label: 'Babies on your heels', v: 0.3, color: RED }, obs = [];
  sh.mode = 'fixed'; sh.base = 'panic_run'; sh.yaw = N;
  const setDoor = z => { exit.pos[2] = z; hall.state = (10 - z) / LEN; };
  const tall = g.aspect < 1;
  chaseCam(g, () => tall ? [[sh.pos[0] * 0.5, 3.6, sh.pos[2] + 6.5], [sh.pos[0] * 0.7, 0.4, sh.pos[2] - 2.5], 60] : [[sh.pos[0] * 0.4, 3.9, sh.pos[2] + 7.5], [sh.pos[0] * 0.6, 0.6, sh.pos[2] - 6], 64], { k: 14, reframe: false });
  return activity(g, 'stretch', { text: 'Run for the door!', hint: 'Steer with {move} and press {jump} to hop over the toys' }, {
    touch: ['jump'], labels: { jump: 'Hop' }, state: { x: 0, z: 0, gap: TUNE.hallGapM, door: 20, hop: 0, next: 14, n: 0, hits: 0, slow: 0, gauges: [B], surge: 0 },
    update(s, dt, g, i) {
      s.slow -= dt; const v = TUNE.hallRunMps * (s.slow > 0 ? 0.6 : 1) * (i.my > 0.5 ? 1.1 : 1);
      s.z -= v * dt; s.x = clamp(s.x + i.mx * TUNE.hallSteerMps * dt, -2, 2);
      if (s.hop > 0) s.hop -= dt; else if (hit(i)) { s.hop = TUNE.hallHopSec; g.sfx('jump'); sh.boing(0.4); }
      sh.pos = [s.x, s.hop > 0 ? Math.sin(Math.PI * (1 - s.hop / TUNE.hallHopSec)) * TUNE.hallHopM : 0, s.z]; sh.speed = v; sh.roll = damp(sh.roll, -i.mx * 0.15, 8, dt);
      // The door creeps closer, then lurches away.
      if (s.t < D) {
        s.door -= dt * 4;
        if (s.door < 11) { s.surge = 1; g.sfx('stretch'); g.sfx('slide_up', { vol: 0.5 }); g.shake(0.2); if (!s.said) { s.said = true; chat(g, 'flood.1'); } }
        if (s.surge > 0) { s.surge -= dt * 1.5; s.door += dt * 40; }
      } else s.door = Math.max(0, s.door - dt * 14);
      setDoor(s.z - Math.max(s.door, 1.2));
      s.gap = clamp(s.gap + dt * (s.slow > 0 ? 0 : 0.7), TUNE.hallGapMinM, TUNE.hallGapMaxM); B.v = 1 - (s.gap - TUNE.hallGapMinM) / (TUNE.hallGapMaxM - TUNE.hallGapMinM);
      flood.pos[2] = s.z + 1.2 + s.gap * 0.35;
      if (s.t < D - 2 && -s.z + 30 > s.next) {
        const k = s.n++, low = k % 3 === 2, x = low ? 0 : [-1.3, 1.3, 0, 1.3, -1.3][k % 5], z = -s.next;
        const p = low ? prop(g, 'ob' + k, 'c-log', [0, 0, z], { scale: 1.6 }) : prop(g, 'ob' + k, k % 2 ? 'c-babies' : 'c-blocks', [x, 0, z], { scale: k % 2 ? 1 : 3, data: { n: 5, r: 0.6, pile: true } });
        obs.push({ p, x, z, low }); s.next += 11 / pace(g);
      }
      for (const o of obs) {
        if (o.done || o.z < s.z - 0.5) continue; o.done = true;
        if ((o.low ? s.hop <= 0.05 : Math.abs(o.x - s.x) < 1.0 && s.hop <= 0.05)) { s.hits++; s.slow = 0.7; s.gap -= TUNE.hallHitGapM; g.shake(0.35); g.sfx(o.low ? 'thud' : 'baby_laugh'); sh.anim('stumble'); if (!o.low) { g.fx('poof', { pos: [o.x, 0.5, o.z] }); o.p.remove(); } }
        else g.score(10, 'dodge');
      }
      if (s.t >= D && s.door <= 1.5) return { score: clamp(1 - s.hits * 0.15, 0.4, 1) };
    },
    bot(s, i) { const o = obs.find(o => !o.done); if (!o) return; if (o.low) { if (s.z - o.z < 2.5) i.tap('jump'); } else i.mx = clamp(((o.x > 0 ? -1.5 : 1.5) - s.x) * 3, -1, 1); },
    end() { for (const o of obs) o.p.remove(); sh.pos[1] = 0; sh.roll = 0; sh.speed = 0; sh.base = 'idle'; },
  });
}

export default chapter({
  id: 'nightmare', lines, sets: ['c-swamp', 'c-hut'], cast: ['shrek', 'shrek:graduate', 'baby', 'baby:farkle', 'baby:felicia', 'donkey', 'donkey:babyface', 'puss', 'puss:babyface', 'captain'],
  beats: [
    { id: 'home', title: 'Swamp, Sweet Swamp', film: [1267, 1320], set: 'ship', stage: { variant: 'night' }, async run(g) {
      const sleeper = lie(g.hero('shrek', [-1.8, 0, 6, E]), 0.12); sleeper.emote('sleep');
      prop(g, 'roll', 'c-bedroll', [-1.8, 0, 6, E]); g.fx('zzz', { actor: sleeper });
      g.music('lullaby', { level: 0.4 });
      await intro(g, 'intro.1', { pos: [24, 14, 30], look: [0, 8, 0], to: { pos: [3, 4, 10], look: [-1.8, 0.5, 6] } }, { also: () => g.sfx('snore') });
      g.sfx('harp'); await g.fadeOut(0.6, [1, 0.95, 0.85]);
      await g.cut('c-swamp', { ...DREAM, out: 0 });
      const sh = g.hero('shrek', 'bow'); pin(sh); sh.emote('awe');
      g.music('fairytale', { level: 0.5 }); g.grade({ dream: 0.3 });
      await g.scene(async () => {
        move(g, [1, 6.5, 31], [0.5, 5.5, 28], [0, 5, -12], 3, { fov: 50, aperture: 0 }); await beat(g, 2.2);
        shot(g, [-0.6, 4.2, 32.5], sh, { fov: 42 }); await line(g, 'home.1', null, { anim: 'sniff' });
      });
      await mustQte(g, 'Leap ashore!', { action: 'jump' });
      await g.scene(async () => {
        shot(g, [12, 5, 16], [-2, 3, 28], { fov: 60 }); g.sfx('whoosh');
        await g.leap(sh, [-2, 0, 21], 1.2, { arc: 4, clip: 'leap' }); stand(sh); sh.turn(N, true); thud(g, sh, 0.4); sh.anim('celebrate'); await beat(g, 1);
      });
      stand(sh); sh.place([-2, 0, 21, N]);
      g.secret('roots', 'secret');
      breakables(g, [[-7, 0, 12], [8, 0, 14], [-5, 0, -4]], ['barrel', 'crate']);
      extra(g, 'outhouse', 'Knock on the outhouse', async () => { g.sfx('knock'); g.sfx('fart', { delay: 0.6 }); g.toast('Occupied. In your own dream.'); });
      extra(g, [9.5, 0, 0], 'Pick a dream onion', async () => { sh.anim('pickup'); g.fx('sparkle', { pos: [9.5, 0.5, -1.3] }); g.toast('It smells of nothing. Suspicious.'); });
      // Skip merrily home through a winding trail.
      const path = [[-2, 0, 19], [5, 0, 14], [-5, 0, 8], [4, 0, 2], [0, 0, -4]];
      trail(g, path, 6);
      const stops = path.slice(1, 4).map((p, i) => prop(g, 'hop' + i, 'c-ring', [...p, N], { data: { color: '#c8f080' } }));
      stance(g, 'skip');
      for (const [i, r] of stops.entries()) {
        await go(g, r, 'Skip merrily home', { r: 1.8, hint: i ? '' : 'Follow the rings. It is your dream, so dance a little' });
        g.fx('petals', { pos: sh.chest }); g.sfx('note_' + 'abc'[i]); sh.anim(['twirl', 'flip', 'celebrate'][i]); r.remove();
      }
      stance(g, null);
      await g.scene(async () => {
        frame(g, sh, 'medium'); await g.say('home.2'); sh.emote('grin');
        await line(g, 'home.3', 'close', { anim: 'laugh' });
      });
      await act(g, 'door', 'Go inside', 'Go inside to Fiona', { r: 2.5 });
      g.sfx('door_open'); await g.fadeOut(0.4);
    } },

    { id: 'pram', title: 'The Pram', film: [1320, 1366], set: 'c-hut', stage: DREAM, async run(g) {
      const sh = g.hero('shrek', 'start', CAM), door = g.prop('door');
      const { pram, b } = inPram(g, [6.5, 0, -1.5, W]);
      const sheet = prop(g, 'sheet', 'c-sheet', [6.5, 0, -1.5, W], { scale: 1.4 });
      const stopSheet = g.every(() => { sheet.pos = [...pram.pos]; sheet.rot[1] = pram.rot[1]; });
      g.music('mystic', { level: 0.4 });
      await g.scene(async () => {
        door.set({ state: 1 }); sh.place([0, 0, 5.5, N]); sh.pose('strut');
        shot(g, [1.5, 2, -1], [0, 1.6, 4], { fov: 50 });
        await sh.go([0, 0, 2.5, N], { speed: 2 }); sh.pose('idle'); sh.anim('present'); await beat(g, 1);
        await line(g, 'pram.1', 'medium', { anim: 'look_around' });
        g.sfx('door_slam'); door.set({ state: 0 }); g.shake(0.4); sh.anim('startle'); g.music('nightmare', { level: 0.4 });
        sh.turn(S); await beat(g, 0.8);
        shot(g, [-2.5, 1.6, 4.5], [3, 1, 0], { fov: 50 }); g.sfx('creak');
        await pram.to({ pos: [2.5, 0, 0] }, 2.2); pram.set({ yaw: -0.5 });
        sh.turn(pram); frame(g, sh, 'close'); sh.emote('fear'); g.sfx('dun'); await beat(g, 1);
      });
      door.set({ state: 0 }); pram.set({ pos: [2.5, 0, 0], yaw: -0.5 });
      await act(g, pram, 'Lift the sheet', 'See what is under the sheet', { anim: 'reach' });
      const at = [1.0, 0, 1.2, 2.25], onB = () => shot(g, [2.3, 2.2, 1.8], [2.5, 1.3, 0], { fov: 40 }), onS = () => shot(g, [3.4, 1.9, 1.6], sh, { fov: 42 });
      stopSheet();
      await g.scene(async () => {
        sh.place(at); g.sfx('cloth'); shot(g, [-1.5, 2.4, -1.5], [2, 1.3, 0.7], { fov: 50 });
        await g.leap(sheet, [5, 0, -2], 0.6, { arc: 1 }); sheet.remove();
        onB(); g.sfx('baby_laugh'); b.anim('wave'); await beat(g, 1);
        onS(); await g.say('pram.2');
        onB(); b.anim('burp'); g.sfx('burp', { rate: 1.5 }); g.fx('burp', { pos: b.eye, scale: 0.6 }); await beat(g, 1);
        onS(); await line(g, 'pram.3', null, { anim: 'laugh' });
        onB(); b.boing(0.6); g.sfx('gulp', { rate: 1.4 }); await beat(g, 0.6);
      });
      sheet.remove(); sh.place(at);
      fix(g, [-1.2, 2.6, -1.2], [2, 1.4, 0.7], { fov: 50, keep: [sh, b] });
      const ok = await tryQte(g, 'Duck!', { action: 'dodge', window: 1.3 });
      await g.scene(async () => {
        shot(g, [-1.2, 2.2, -1.2], [2, 1.4, 0.7], { fov: 50 });
        if (ok) { sh.anim('dodge'); g.toast('Nimble! For now.'); }
        for (let i = 0; i < 6; i++) { g.sfx('squelch', { vol: 0.6 }); toss(g, 'c-goo', b.eye, i % 2 || !ok ? sh.eye : sh.at(0.8, 0, -1), 0.35, { arc: 0.3, then: () => g.fx('goo', { pos: sh.chest }) }); await beat(g, 0.15); }
        sh.effect('wet', 1); sh.emote('disgust'); onS(); sh.anim('shake_off'); await beat(g, 1.2);
        onB(); b.emote('cry'); b.pose('cry'); g.sfx('baby_cry'); await beat(g, 0.8);
        onS(); await line(g, 'pram.4', null, { anim: 'plead' });
      });
      sh.place(at); sh.effect('wet', 1);
      fix(g, [1.8, 2.5, 1.9], [2.5, 1.3, 0], { fov: 45, tall: 1 });
      sh.show(false);
      await seek(g, { text: 'Jiggle the rattle to calm the baby', label: 'Calm', dur: 4, sfx: 'squeaky', onStep(g, s) { b.emote(s.v > 0.6 ? 'smile' : 'sad'); if (s.v > 0.5) b.pose('sit_floor'); g.fx('music_notes', { pos: b.top, scale: 0.5 }); } });
      sh.show(true);
      await g.scene(async () => {
        b.pose('sit_floor'); b.emote('grin'); onB(); await line(g, 'pram.5', null, { anim: 'cheer_once' });
        scoop(b, sh); sh.pose('hold_baby'); sh.emote('sheepish'); g.sfx('aww', { vol: 0.5 });
        move(g, [0, 2.2, -1.5], [-1.5, 3, -3], sh, 2.5, { fov: 50 });
        [[-2, 0, -2], [4, 0, 2], [-3, 0, 3], [0, 0, -3], [5, 0, -3]].forEach((p, i) => g.after(0.4 + i * 0.3, () => { const k = kid(g, 'k' + i, p); k.turn(sh, true); g.fx('poof', { pos: k.chest, scale: 0.6 }); g.sfx('giggle', { rate: 0.9 + i * 0.1 }); }));
        await beat(g, 2.4); sh.emote('fear'); g.sfx('sting');
      });
    } },

    { id: 'chaos', title: 'Baby Boom', film: [1366, 1392], set: 'c-hut', stage: DREAM, async run(g) {
      const sh = g.hero('shrek', [1, 0, 1.5, N], CAM); g.music('chaos', { level: 0.7 });
      const pram = prop(g, 'pram', 'c-pram', [3, 0, 0.5, -0.7], { scale: 1.4 });
      const spots = {
        fire: { at: [0, 0, -3.8], pos: [0, 0, -4.4, S], label: 'Blow out the match' },
        tub: { at: 'tub', pos: [5.6, 0.6, 3.6, -1.8], label: 'Fish the baby out of the pot' },
        shelf: { at: 'shelf', pos: [5.5, 2.68, -5.5, S], label: 'Catch the baby on the shelf' },
        table: { at: 'table', pos: [-4.3, 0, 1.2, W], label: 'Stop the tablecloth tug' },
        chair: { at: [-2.2, 0, -2.5], pos: [-2.9, 0.7, -3.6, 0.6], label: 'Save the armchair' },
      };
      let n = 0;
      for (const [k, s] of Object.entries(spots)) { s.b = kid(g, 'm' + k, s.pos, { mode: 'fixed', base: k === 'table' ? 'tug' : 'cheer' }); }
      const match = prop(g, 'match', 'c-match', [0.2, 0.4, -4.2], { scale: 1.5 });
      await g.scene(async () => { shot(g, [0, 4, 5.5], [0.5, 0.8, -2], { fov: 60, aperture: 0 }); await line(g, 'chaos.1', null, { anim: 'point' }); });
      const noise = g.every(dt => { if ((noise.t = (noise.t || 0) - dt) > 0) return; noise.t = 1.6; g.sfx(g.rand.pick(['baby_laugh', 'giggle', 'squeaky']), { vol: 0.5, rate: g.rand.range(0.9, 1.2) }); if (!spots.shelf.done) toss(g, 'c-jar', [5 + g.rand(), 2, -5.3], [5 + g.rand(), 0, -4.3], 0.5, { arc: 0.3, then: () => g.sfx('pottery_break', { vol: 0.3 }) }); });
      await g.useAll(spots, { text: 'Rescue the babies from their mischief', count: 'Rescued', r: 2.2, each: async k => {
        const s = spots[k]; s.done = true; sh.turn(s.b, true);
        if (k === 'fire') { g.sfx('wind_gust', { vol: 0.4, rate: 1.6 }); g.fx('smoke_puff', { pos: match.pos, scale: 0.4 }); match.remove(); }
        if (k === 'tub') { g.fx('splash', { pos: s.b.pos }); g.sfx('splash'); }
        if (k === 'table') { scatterSpoons(g); g.sfx('clink'); }
        if (k === 'chair') { g.fx('feathers', { pos: s.b.chest }); g.sfx('boing'); }
        if (k === 'shelf') { await mustQte(g, 'Catch!', { action: 'attack', slow: 0.5 }); await g.leap(s.b, sh.chest, 0.4, { arc: 0.5 }); }
        sh.anim('pickup', { speed: 1.6 }); g.sfx('giggle'); scoop(s.b, sh, n++); stance(g, 'carry');
      } });
      noise();
      // More come tumbling from the rafters.
      for (const s of Object.values(spots)) { s.b.attach(null); g.leap(s.b, [pram.pos[0], 1, pram.pos[2]], 0.5, { arc: 1 }).then(() => vanish(g, s.b)); }
      stance(g, null); pram.remove();
      chat(g, 'chaos.2');
      fix(g, [0.5, 2.6, 5.6], [0.5, 2.2, -0.5], { fov: 60, tall: 1 });
      await lanes(g, { text: 'Catch the babies dropping from the rafters', at: [0.5, 0, -0.5, N], width: 3, count: 10, height: 4.6, fall: 2.6, every: 1, sfx: 'baby_laugh', anim: 'catch', landSfx: 'boing', landFx: 'poof', counter: 'Caught',
        make: (g, i, bad, p) => kid(g, 'f' + i, p, { mode: 'fixed', base: 'cheer', scale: 1.5 }), onTick(g, s, dt) { for (const d of s.drops) d.th.yaw += dt * 5; } });
      unfix(g); await hush(g);
      await act(g, 'curtain', 'Open the curtain', 'Hide in the bedroom');
      const cur = g.prop('curtain');
      await g.scene(async () => {
        sh.place([6.8, 0, 1.2, E]); g.sfx('curtain'); shot(g, [5, 2.6, -1.6], [12, 1.2, 0], { fov: 50 });
        const b1 = kid(g, 'b1', [12.3, 0.9, 0, W], { mode: 'fixed', base: 'sit_floor', data: { seat: 0 }, held: 'book' });
        await cur.to({ state: 1 }, 0.6); await beat(g, 0.6);
        shot(g, [10.6, 1.6, 0.4], b1, { fov: 40 }); b1.hold(null); await line(g, 'chaos.3', null, { anim: 'shrug' });
        g.sfx('crumble'); g.shake(0.6); g.music('nightmare', { level: 0.9 });
        sh.turn(W); frame(g, sh, 'close'); sh.emote('fear'); await beat(g, 0.8);
        shot(g, [6, 2.2, 0.5], [-2, 1, -2], { fov: 60, aperture: 0 });
        const src = [[0, 0.3, -5.2], [-7.6, 2, 1.4], [-4.2, 2, 5.6]];
        for (let i = 0; i < 12; i++) { const f = src[i % 3], k = kid(g, 'w' + i, f, { mode: 'fixed', base: 'cheer', solid: false }); g.leap(k, [f[0] * 0.6 + g.rand.range(-1, 1), 0, f[2] * 0.5 + g.rand.range(-1, 1)], 0.6, { arc: 1 }).then(() => { k.mode = 'ground'; k.run([5, 0, g.rand.range(-1.5, 1.5)], { speed: 4 }); }); if (i % 3 === 0) { g.sfx('baby_laugh', { rate: 0.8 + i * 0.04 }); pop(g, prop(g, 'pile' + i, 'c-babies', [f[0] * 0.8, 0, f[2] * 0.8, 1.5], { data: { n: 12, r: 1.4, pile: true, spread: true } }), 1); } await beat(g, 0.2); }
        await beat(g, 1.2);
      });
      await g.fadeOut(0.3);
    } },

    { id: 'hallway', title: 'The Endless Hallway', film: [1392, 1409], set: 'c-stretch', async run(g) {
      const sh = g.hero('shrek', 'start'); g.music('nightmare', { level: 0.9 }); g.grade({ dream: 0.4 });
      await g.scene(async () => { shot(g, [1, 1.8, -4], [0, 1.4, 4], { fov: 55 }); g.sfx('baby_laugh'); sh.emote('fear'); await beat(g, 1.2); });
      await stretchRun(g, sh);
      if (g.quick) chat(g, 'flood.1');
      await hush(g, 3);
      g.sfx('door_slam'); g.music('none'); await g.fadeOut(0.5, [1, 0.85, 0.5]);
    } },

    { id: 'graduation', title: 'Valedictorian', film: [1409, 1420], set: 'c-theatre', stage: { variant: 'grad' }, async run(g) {
      const Y = STAGE_Y, sh = g.hero('shrek:graduate', 'speaker'); pin(sh);
      prop(g, 'podium', 'c-podium', 'podium', { data: { w: 1.7 }, scale: 1.15 });
      const front = g.extras('g', KIDS, [-3, -1.8, -0.6, 0.6, 1.8, 3].map(x => [x, 0, 1.6, N]), { base: 'laugh_loop', face: 'laugh', scale: 1.6 });
      g.music('none'); sh.emote('sleep');
      await g.scene(async () => {
        shot(g, [0, Y + 1.95, -1.6], sh, { fov: 35 }); await beat(g, 1.2);
        sh.emote('confused'); await beat(g, 0.8);
        move(g, [0, Y + 1.95, -1.6], [0, Y + 2.2, 0.5], sh, 2, { fov: 40 }); await beat(g, 2);
        shot(g, [1.2, Y + 3, -5.8], [0, 1.2, 7], { fov: 55, aperture: 0 }); g.sfx('laugh_crowd'); g.sfx('baby_laugh'); await beat(g, 2);
        shot(g, [0.8, Y + 2.1, 0.2], sh, { fov: 40 }); await line(g, 'grad.1', null, { anim: 'shrug' });
      });
      fix(g, [0.8, Y + 2.2, 0.8], [0, Y + 1.7, -3], { fov: 45, reframe: false });
      await calls(g, { text: 'Improvise a graduation speech', labels: { attack: 'Inspire', jump: 'Joke', heavy: 'Thank' }, window: 2.6,
        calls: [{ a: 'attack', text: 'Say something inspiring', c: 'present' }, { a: 'jump', text: 'Crack a joke', c: 'laugh' }, { a: 'heavy', text: 'Thank your parents', c: 'bow' }, { a: 'attack', text: 'Mention onions', c: 'point' }],
        onStep(g, i, ok, c) { sh.anim(c.c); g.sfx(ok ? 'applause' : 'laugh_crowd', { vol: 0.6 }); if (ok) g.fx('confetti', { pos: sh.top }); else { sh.emote('sheepish'); react(front, 'point'); } } });
      await g.scene(async () => {
        shot(g, [0, Y + 2, 0], sh, { fov: 40 }); g.sfx('laugh_crowd');
        for (let i = 0; i < 6; i++) toss(g, 'c-cap', [g.rand.range(-4, 4), 1, 5], [g.rand.range(-2, 2), Y + 4, -3], 1, { arc: 2, scale: 1.5 });
        sh.emote('fear'); g.cam.shot({ pos: [0, Y + 2, 0], look: sh, fov: 40, to: { fov: 15 }, dur: 1.2 }); await beat(g, 1.2);
      });
      g.flash(1); g.sfx('impact_cine');
    } },

    { id: 'wake', title: 'Awake at Last?', film: [1420, 1460], set: 'ship', stage: { variant: 'dawn' }, async run(g) {
      const sh = lie(g.hero('shrek', [-1.8, 0, 6, E], { cam: { dist: 4.5 } }), 0.12);
      prop(g, 'roll', 'c-bedroll', [-1.8, 0, 6, E]);
      const dk = g.spawn('donkey', [1.2, 0, 5, E]), pu = g.spawn('puss', [1.2, 0, 7.2, E]);
      g.music('none'); g.look('nightmare', {}, 0);
      await g.scene(async () => {
        shot(g, [0.4, 1.9, 9.2], [-1.8, 1.2, 6], { fov: 50 }); stand(sh); sh.anim('startle'); g.sfx('gasp');
        await line(g, 'false.1', null, { to: dk, turn: true });
        dk.wear('babyface'); pu.wear('babyface'); dk.turn(sh); pu.turn(sh); await beat(g, 0.6);
        shot(g, [-0.8, 1.3, 6.2], [1.2, 0.9, 6], { fov: 50 }); await beat(g, 0.6);
        dk.effect('gloweyes', 1); pu.effect('gloweyes', 1); dk.emote('rage'); g.sfx('sting');
        g.cam.shot({ pos: [-0.6, 1.3, 5.6], look: dk, fov: 45, to: { fov: 22 }, dur: 2 });
        await g.say('false.2');
        frame(g, sh, 'close'); sh.emote('fear'); g.sfx('scream'); g.flash(1); await beat(g, 0.5);
        // The real waking.
        g.look('sea-dawn', {}, 0); g.sfx('foghorn');
        for (const [a, c] of [[dk, 'plain'], [pu, 'boots']]) { a.wear(c); a.effect('gloweyes', 0); a.emote('neutral'); a.turn(sh, true); }
        lie(sh, 0.12); shot(g, [0.8, 2.2, 9.5], [-1, 0.8, 6], { fov: 50 }); await beat(g, 0.8);
        stand(sh); sh.turn(dk, true); sh.anim('startle'); sh.emote('fear'); await beat(g, 1);
        await line(g, 'wake.1', 'medium', { to: sh });
      });
      stand(sh); dk.wear('plain'); pu.wear('boots'); dk.effect('gloweyes', 0); pu.effect('gloweyes', 0);
      fix(g, [1, 2.4, 9.8], [-1.5, 1.3, 6], { fov: 50, tall: 1 });
      await mustQte(g, 'Take a slow, deep breath', { kind: 'hold', holdSec: 1.4 });
      g.music('tender', { level: 0.4 });
      await g.scene(async () => {
        sh.anim('sigh'); await say(g, ['wake.2', 'wake.3', 'wake.4']);
        sh.walk([2.6, 0, -3]); await beat(g, 1);
        dk.place([0.6, 0, 5.4, 0.3]); pu.place([1.2, 0, 6.8, N]);
        shot(g, [-1.2, 1.2, 7.5], [0.9, 0.8, 6], { fov: 45 }); await line(g, 'wake.5', null, { to: pu });
        pu.anim('facepalm'); await beat(g, 1.2);
      });
      dk.follow(sh); pu.follow(sh);
      extra(g, [0, 0, 10.5], 'Stare at the horizon', async () => { g.toast('Somewhere out there, a nappy is waiting.'); });
      trail(g, [[1.5, 0, 4], [2.5, 0, -2]], 5);
      await go(g, [2.8, 0, -3], 'Get some air at the rail');
    } },

    { id: 'advice', title: 'Fatherly Advice', film: [1460, 1537], set: 'ship', stage: { variant: 'dawn' }, async run(g) {
      const sh = g.hero('shrek', [3, 0, -2, E], { cam: { dist: 4.5 } });
      const dk = g.spawn('donkey', [0, 0, 0, E]), pu = g.spawn('puss', [-1, 0, -4, E]), cap = g.spawn('captain', 'captain');
      prop(g, 'isle', 'c-isle', [160, -3, 260, -0.5], { scale: 1.3 });
      g.music('tender', { level: 0.4 });
      await g.scene(async () => {
        move(g, [11, 5, 4], [9, 4, 1], [3, 1.6, -1.5], 3, { fov: 45 }); dk.walk([2.4, 0, -0.2, E]); await beat(g, 2);
        dk.place([2.2, 0, 0.2, -2.4]); dk.pose('sing'); shot(g, [0.4, 1.8, -2.6], [2.2, 1.2, 0], { fov: 45 }); await line(g, 'talk.1', null, { to: sh });
      });
      dk.place([2.2, 0, 0.2, -2.4]); dk.pose('sing');
      sh.turn(dk, true); fix(g, [-0.8, 2.6, -3.4], [2.7, 1.3, -1.2], { fov: 52, keep: [sh, dk] });
      await mustQte(g, 'Cut the song short', { action: 'attack' });
      await g.scene(async () => {
        dk.pose('idle'); g.sfx('record_scratch'); await line(g, 'talk.2', 'medium', { to: dk });
        await g.leap(pu, [4.05, 1.2, -3.4, 2.6], 0.6, { arc: 1, stay: true });
        shot(g, [2.2, 2.1, -4.6], pu, { fov: 40 }); await line(g, 'talk.3', null, { to: sh });
        dk.turn(-2.4, true); shot(g, [0.8, 1.6, -2.0], dk, { fov: 45 }); await line(g, 'talk.4', null, { to: sh });
      });
      pu.mode = 'fixed'; pu.place([4.05, 1.2, -3.4, 2.6]); dk.place([2.2, 0, 0.2, -2.4]);
      sh.turn(W, true); fix(g, [-1.2, 2.6, -1.8], [3, 1.4, -1.8], { fov: 55, keep: [sh, dk, pu] });
      await pick(g, 'Whose advice sounds better?', [
        { text: 'Two weeks of tuna does sound restful.', then: () => { pu.anim('thumbs_up'); dk.anim('shake_head'); g.toast('Donkey gasps in betrayal.'); } },
        { text: 'Donkey might have a point. For once.', good: true, then: () => { dk.anim('rear_up'); pu.anim('shrug'); } },
        { text: 'Neither of you is helping.', then: () => { react([dk, pu], 'shrug'); } },
      ], { any: true });
      await g.scene(async () => {
        await line(g, 'talk.5', 'medium', { angle: 0.35, zoom: 0.8 });
        react([dk, pu], null, 'sad');
        dk.turn(-2.4, true); shot(g, [0.8, 1.6, -2.0], dk, { fov: 45 }); await line(g, 'talk.6', null, { to: sh });
        shot(g, [9, 4.2, -1.6], [3, 1.5, -1.8], { fov: 45 }); sh.emote('smile'); await beat(g, 1.2);
        await line(g, 'talk.7', 'medium', { angle: -0.35, zoom: 0.8 });
        cap.place([0.5, 0, -4.5, 1]); g.sfx('dun');
        await line(g, 'talk.8', 'low', { to: sh });
        shot(g, [-0.5, 2.2, -5.5], [3, 1.4, -1.8], { fov: 50 }); for (const a of [sh, dk, pu]) { a.turn(cap); a.emote('fear'); } await beat(g, 1);
        await line(g, 'talk.9', 'medium', { to: sh, anim: 'point' });
        g.music('voyage', { level: 0.6 });
        move(g, [-2, 4, -6], [0, 7, 6], [160, 40, 260], 4, { fov: 40, aperture: 0 }); await beat(g, 3.5);
        await end(g, 1);
      });
    } },
  ],
});

function scatterSpoons(g) { for (let i = 0; i < 5; i++) toss(g, 'c-spoon', [-5, 1, 0.5 + i * 0.3], [-3 - (i % 2), 0, i * 0.6], 0.5, { arc: 1, scale: 1.3 }); }
