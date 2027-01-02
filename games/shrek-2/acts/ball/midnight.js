// Chapter 28: Midnight.
import lines from './lines/midnight.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, T, HERO, STEED, BRIDE, GROOM, DIVA, QUEEN, npc, prop, say, line, scene, shot, push, glide, rel, two, up, P, mix, lerp, clamp, damp } from './lib/kit.js';
import { fill, chimes, wiggle, roam } from './lib/games.js';
import * as U from './lib/ui.js';
import { COURT } from './stages/court.js';

const BLUE = '#60a8ff', HEAP = [0, 0, 1.5];
const FROG = { size: 2.2, data: { frame: 0.3 } };
// Cupped in the Queen's hands.
const HANDS = [0, 1.12, 0.32];
const cradle = (fr, q, yaw = 0.5) => { fr.resize(1.5); return fr.ride(q, HANDS, { pose: 'idle', yaw }); };

function mourners(g, o = {}) {
  const C = K.court(g, { clock: o.clock ?? 1, show: 0, n: 0.8 });
  const armor = prop(g, 'armor', 'armor', [...HEAP, 0.4]);
  const f = g.hero(BRIDE, o.f || [3.5, 0, -1, -0.9], { kit: 'stroll', cam: { dist: 4 }, ...(o.opts || {}) });
  const s = npc(g, HERO, o.s || [-1.2, 0, 0.2, 0.8]);
  const q = npc(g, QUEEN, o.q || [-5, 0, -2, 1]);
  const d = npc(g, STEED, [-4, 0, 5, 2.3]); const p = npc(g, 'puss', d.pos); p.ride(d, 'saddle');
  const G = K.gang(g, [4.5, 0, 5.5, -2.4], { spread: 1.3, face: 'sad' });
  G.gingy = npc(g, 'gingy', [2.6, 0, 4.2, -2.4]);
  const c = npc(g, GROOM, [9, 0, 9, 0.5], { pose: 'knocked_out' });
  return { C, armor, f, s, q, d, p, G, c };
}
const kneel = (a, at, to = HEAP) => { a.place(at); a.turn(to, true); a.idle('kneel'); return a; };
// Low on the frog, from the open side away from the heap of armour.
const frogCam = (g, fr, a = 0.4, o = {}) => {
  const away = K.yawTo(HEAP, fr.pos), off = K.angle(K.heading(fr) - away), s = Math.sign(off || 1);
  // Stay on the open side, and cheat the frog round toward the lens.
  fr.turn(away + clamp(off, -1.1, 1.1), true);
  const at = away + clamp(off, -1.1, 1.1) - s * a;
  const look = up(fr.pos, 0.22), pos = K.offset(look, at, 0, 0.2, 1.4 * (o.zoom || 1));
  return g.cam.shot({ pos, look, fov: 36, dur: o.dur, ease: 'linear', to: o.dur ? { pos: mix(pos, look, 0.06) } : undefined, subject: fr });
};

export default {
  id: 'midnight', lines, stages: ['bal-court'],
  cast: [BRIDE, 'fiona', HERO, 'shrek', STEED, 'donkey', QUEEN, 'frog', DIVA, GROOM, 'puss', ...K.GANG_REFS],
  moves: ['kneel', 'cry', 'hug', 'kiss', 'dip_kiss', 'hold_hands', 'transform'], fx: ['bubble_burst', 'bubbles', 'transform', 'tears', 'magic_aura'],
  scenes: [
    { id: 'grief', title: 'Empty Armour', film: [4660, 4675], stage: 'bal-court', async run(g) {
      const { C, armor, f, s, q, G } = mourners(g, { opts: { control: 'none' } });
      const gm = K.fairy(g, [0, 1, 13, N], { look: DIVA });
      g.music('none');
      let specs, wand;
      await g.cinema(async () => {
        g.cam.frame(gm, 'full', { angle: 0.2 }); g.sound('bubbling');
        const bub = g.emit('bubbles', { actor: gm, scale: 1.5 });
        await g.tween(1.8, u => gm.effect('bubbles', u));
        g.fx('bubble_burst', { actor: gm, scale: 2 }); g.sound('bubble_pop'); gm.show(false); bub.stop(); await g.wait(0.7);
        specs = prop(g, 'specs', 'glasses', [0.2, 2.4, 13], { scale: 1.6 }); wand = prop(g, 'wand', 'wand', [-0.3, 2, 13]);
        shot(g, [1, 0.4, 11.5], [0, 0.1, 13], { fov: 40 });
        await g.all(g.arc(specs, [0.2, 0, 13], 0.7, { ease: 'in' }), g.arc(wand, [-0.3, 0, 13], 0.6, { ease: 'in' })); g.sound('glass_clink', { vol: 0.5 });
        await g.wait(0.6); gm.remove();
      });
      g.music('sorrow', { level: 0.5 }); f.emote('grief'); g.setControl('free'); g.abilities('walk'); K.back(g);
      f.place([6, 0, -4, -0.8]);
      await g.reach([0.8, 0, 0.8], { text: 'Run to your father', r: 1.4 });
      await g.cinema(async () => {
        kneel(f, [0.9, 0, 1.2]); f.play('cry', { loop: true, upper: true }); g.cam.frame(f, 'close', { angle: 0.5 }); g.fx('tears', { actor: f });
        await say(g, 'grief.1');
        f.stopMove(); kneel(s, [0.6, 0, 0.2], f.pos); two(g, s, f, { dist: 3.5 }); await say(g, 'grief2.2');
        q.walk([-1.5, 0, 1.5], { speed: 2.5 }); await line(g, 'grief2.1', 'medium');
      }, { keepCamera: true });
      g.setControl('none');
      await fill(g, { text: 'Hold {act} to lean on Shrek', label: 'Grieve', bar: 'Grief', color: '#8aa0c8', rate: 0.5, sound: 'breath', drain: 0.3 });
      await g.cinema(async () => {
        q.place([-1.4, 0, 1.8]); kneel(q, [-1.4, 0, 1.8]);
        G.pinocchio.place([3.2, 0, 4]); K.faceAll([G.pinocchio, G.gingy], HEAP);
        shot(g, [1.6, 0.8, 2.4], [2.9, 0.5, 4.1], { fov: 42 });
        await say(g, 'grief.2'); await say(g, 'grief.3');
        shot(g, [0.3, 0.7, 3.2], up(HEAP, 0.2), { fov: 38 }); await g.wait(0.5);
        g.sound('ribbit'); await g.tween(0.4, u => { armor.pos = [HEAP[0] + Math.sin(u * 30) * 0.03, 0, HEAP[2]]; });
        await line(g, 'grief.4', 'close', { angle: 0.3 });
      });
    } },

    { id: 'frog', title: 'The Frog King', film: [4675, 4723], stage: 'bal-court', async run(g) {
      const { C, armor, f, s, q, d, p, G } = mourners(g, { opts: { control: 'none' } });
      kneel(f, [1, 0, 1.4]); kneel(s, [0.9, 0, 0.3]); kneel(q, [-1.1, 0, 1.6]);
      const fr = npc(g, 'frog', 'frog:king', [0, 0.1, 1.6, 0.3], { ...FROG, data: { ...FROG.data }, mode: 'fixed', visible: false });
      const specs = prop(g, 'specs', 'glasses', [3, 0, 9], { scale: 1.6 });
      g.music('mystery', { level: 0.3 });
      const FC = (a, dur) => frogCam(g, fr, 0.3, { dur, zoom: 1.2 });
      const A = { frog: FC, '*': ['close', 'medium'] }, to = { fiona: 'frog', lillian: 'frog', shrek: 'frog', donkey: 'frog' };
      await g.cinema(async () => {
        shot(g, [0.6, 0.8, 4.6], [0, 0.25, 2.3], { fov: 40 });
        fr.show(); g.sound('impact_metal', { vol: 0.3 }); await g.arc(fr, [0, 0, 3.1], 0.6, { height: 0.4, stay: true });
        for (const a of [f, s, q]) { a.turn(fr); a.lookAt(fr); a.emote('shock'); }
        await scene(g, ['frog.1', 'frog.2', 'frog.3'], A, { to });
        await line(g, 'frog.4', 'medium', { move: 'laugh' }); await line(g, 'frog.5', 'close', { from: d });
        g.music('tender', { level: 0.45 }); fr.turn(f);
        await scene(g, L('sorry', 1, 3), A, { to });
        g.cam.frame(f, 'close', { from: fr });
        await K.ask(g, 'Your father waits for an answer', ['opt.1', 'opt.2'], ['optr.1', 'optr.2'], { angles: A, memo: 'balForgive', from: fr });
      }, { keepCamera: true });
      // Now hop away in shame, as Harold.
      await g.cinema(async () => { fr.turn(q); await line(g, 'sorry.4', FC, { from: q }); });
      f.idle('idle'); s.idle('idle'); for (const a of [f, s, q]) a.lookAt(null);
      K.take(g, fr, { kit: [], speed: 1.3, cam: { dist: 2.4, height: 0.5, blend: 0.5 } }); fr.mode = 'ground';
      g.banner('Hop away in shame', 'as King Harold', 2.2);
      const away = [-6, 0, 9];
      K.coins(g, [[-1, 0, 4], [-3, 0, 6.5], [-5, 0, 8]], 3, { kind: 'firefly' });
      const offS = K.secret(g, [3, 0, 9], 'Eye the spectacles', 'Finders keepers', async () => { G.gingy.run([3.3, 0, 8.6]); await say(g, 'xglasses.1'); specs.show(false); G.gingy.hold('glasses', 'head'); }, { r: 1.2 });
      let hopT = 0; const croak = g.every(dt => { if (fr.speed > 0.3 && (hopT -= dt) <= 0) { hopT = 0.5; K.sfx(g, 'jump', { vol: 0.25, rate: 1.6 }); } });
      q.idle('idle'); g.after(1.5, () => q.follow(fr, { gap: 1.5, speed: 2.2 }));
      await g.reach(away, { text: 'Hop away before anyone else sees you', r: 1.5 });
      croak(); offS(); q.leader = null;
      await g.cinema(async () => {
        q.place(fr.at(0, 0, -1.2)); q.turn(fr, true); fr.turn(q, true);
        shot(g, q.at(1.8, 1.3, 2.6), q.at(0, 1, 0.5), { fov: 42 });
        fr.mode = 'fixed'; const l = g.arc(fr, q.at(...HANDS), 0.7, { height: 0.6, stay: true }); q.play('take'); g.sound('ribbit'); await l;
        cradle(fr, q, -1.9); q.lookAt(fr); fr.lookAt(q);
        shot(g, q.at(1.25, 1.6, 1.2), q.at(0, 1.4, 0.18), { fov: 38 });
        await say(g, 'sorry.5', { to: fr }); g.sound('ribbit'); g.fx('hearts', { pos: up(fr.pos, 0.4), scale: 0.5 }); q.emote('love'); await g.wait(1);
      });
    } },

    { id: 'clock', title: 'The Last Chime', film: [4723, 4780], stage: 'bal-court', async run(g) {
      const { C, f, s, q, d, p, G } = mourners(g, { clock: 0.2, f: [0.6, 0, -1, W], s: [-0.6, 0, -1, E], q: [-3, 0, 2.5, 2.4], opts: { control: 'none' } });
      const fr = npc(g, 'frog', 'frog:king', q.pos, { ...FROG, data: { ...FROG.data } }); cradle(fr, q);
      s.place([-0.9, 0, -1, E]); K.face(f, s); shot(g, [0, 1.6, 4], [0, 1.4, -1]); K.cheat(g, s, f); g.music('none');
      await g.cinema(async () => {
        shot(g, [0, 6, -8], COURT.clock, { fov: 40, dur: 2, to: { pos: [0, 9, -14] } });
        g.tween(1.5, u => C.set('clock', 0.2 * (1 - u))); await g.wait(1.2); g.sound('clock_chime');
        await line(g, 'clock.1', 'close', { angle: 0.4 });
        g.cam.shot({ pos: [0, 1.6, 4], look: [0, 1.4, -1] });
        g.music('tension', { level: 0.3 });
        await scene(g, L('clock', 2, 6), { '*': ['close', 'ots', 'close', 'two'] });
      }, { keepCamera: true });
      // Look around at what this life holds.
      const looks = [
        { at: up(q.pos, 1.4), who: [q], done: false }, { at: up(d.pos, 1.8), who: [d, p], done: false }, { at: [4.5, 1, 5], who: G.all, done: false },
      ];
      g.music('romance', { level: 0.35 });
      let yaw = f.yaw, n = 0; const B = K.banter(g); B('gather.1');
      const eye = f.eye;
      g.cam.drive(cam => { cam.pos = [eye[0] + Math.sin(yaw) * 0.4, eye[1], eye[2] + Math.cos(yaw) * 0.4]; cam.look = [eye[0] + Math.sin(yaw) * 10, eye[1] - 0.6, eye[2] + Math.cos(yaw) * 10]; cam.fov = 55; });
      f.show(false); s.place([-0.6, 0, -2.2, 0.6]);
      const want = l => K.yawTo(eye, l.at);
      await g.minigame({ kind: 'lookaround', buttons: [], state: { text: 'Look around at everyone you love. Turn with {move}.' },
        update(st, dt, g, i) {
          if (g.quick && st.t > 0.5) return { won: true, score: 1 };
          yaw -= i.x * 1.8 * dt + i.lookX; if (st.t > 25) { const l = looks.find(l => !l.done); if (l) yaw = K.dampAngle(yaw, want(l), 2, dt); }
          for (const l of looks) if (!l.done && Math.abs(K.angle(want(l) - yaw)) < 0.3) { l.t = (l.t || 0) + dt; if (l.t > 0.6) { l.done = true; n++; g.sound('shimmer', { vol: 0.4, rate: 1 + n * 0.1 }); for (const a of l.who) { a.emote('smile'); a.turn(f); if (a.rig === 'biped' && !a.mount && a !== q) a.play('wave'); } g.fx('sparkle', { pos: l.at, scale: 0.6 }); } }
          g.counter('Loved ones', n, looks.length);
          if (n >= looks.length) { st.end = (st.end || 0) + dt; if (st.end > 0.8) return { won: true, score: 1 }; }
        },
        bot(st, i) { const l = looks.find(l => !l.done); if (l) i.x = clamp(-K.angle(want(l) - yaw) * 3, -1, 1); },
        end() { g.counter(null); },
        draw(c, w, h, st, g) { U.frame(c, w, h, st, g); U.vignette(c, w, h, 'rgba(255,200,150,0.5)', 0.6); for (const l of looks) if (!l.done) U.beacon(c, g, w, h, l.at, U.PINK, U.heart); } });
      f.show(); s.place([-0.6, 0, -1, E]); K.face(f, s); g.cam.shot({ pos: [0, 1.6, 4], look: [0, 1.4, -1] }); K.cheat(g, s, f, 0.35);
      await g.cinema(async () => {
        await line(g, 'clock.7', 'close', { from: s });
        s.emote('kiss'); await K.slide(g, s, [-0.25, 0, -1], 1, { face: false, anim: false });
      }, { keepCamera: true });
      two(g, s, f, { dist: 2.8 });
      const pick = await g.choose([{ text: 'Stop him gently', value: 0 }, { text: 'Lean in for the kiss', value: 1 }], { prompt: 'The clock is striking midnight' });
      await g.cinema(async () => {
        if (pick === 1) { await line(g, 'wait.1', 'close', { from: s }); await line(g, 'wait.2', 'close', { from: s }); }
        f.play('shush'); s.emote('surprise'); await K.slide(g, s, [-0.6, 0, -1], 0.6, { face: false, anim: false });
        g.music('romance', { level: 0.6 });
        await line(g, 'clock.8', 'close', { from: s, push: 0.15 });
        s.emote('love'); g.cam.frame(s, 'close', { from: f }); await g.wait(1.2);
        d.turn(f, true); p.stick(); g.cam.frame(p, 'close', { angle: 1.25 }); p.emote('cry'); g.fx('tears', { actor: p }); await say(g, 'clock.9');
      });
    } },

    { id: 'change', title: 'Happily Ever After', film: [4780, 4845], stage: 'bal-court', async run(g) {
      const { C, f, s, q, d, p, G } = mourners(g, { clock: 0, f: [0.55, 0, -1, W], s: [-0.55, 0, -1, E], q: [-4, 0, -4, 1], opts: { control: 'none' } });
      const fr = npc(g, 'frog', 'frog:king', q.pos, { ...FROG, data: { ...FROG.data } }); cradle(fr, q);
      p.dismount([-6.5, 0, 3]); d.place([5, 0, -3, -1.2]); G.all.forEach(a => a.place(K.off(g, a, 3, 4)));
      f.idle('hold_hands'); s.idle('hold_hands');
      g.music('transformation', { level: 0.6 });
      K.sway(g, [0, 0, -1], 5, 1.6, 0.3, { lookY: 1.3, spin: 0.15, blend: 0 });
      const auras = [];
      await chimes(g, { n: 6, text: 'Hold {act} and stay hand in hand through the chimes', label: 'Hold on',
        onChime: k => { if (k === 2) for (const a of [f, s, d]) auras.push(g.emit('magic_aura', { actor: a, color: BLUE })); g.fx('sparkle', { pos: [0, 1 + k * 0.2, -1], color: BLUE, scale: 1 + k * 0.3 }); g.grade({ magic: k / 8 }); C.pulse(); },
        update: (v, k) => { for (const a of [f, s]) a.effect('glow', (k / 6) * (0.5 + v * 0.5)); } });
      if (!auras.length) for (const a of [f, s, d]) auras.push(g.emit('magic_aura', { actor: a, color: BLUE }));
      g.intensity(1);
      // Rise together inside the whirl of light.
      for (const a of [f, s, d]) { a.mode = 'fixed'; a.idle(a === d ? 'idle' : 'hover'); }
      let lift = 0, spin = 0;
      const rise = g.every(dt => { spin += dt * 0.8; const h = 0.6 + lift * 0.3; f.pos = [Math.cos(spin) * h, lift, -1 + Math.sin(spin) * h]; s.pos = [-Math.cos(spin) * h, lift, -1 - Math.sin(spin) * h]; f.yaw = K.yawTo(f.pos, s.pos); s.yaw = K.yawTo(s.pos, f.pos); d.pos[1] = lift * 0.8; });
      g.cam.drive(cam => { const a = g.time * 0.2; cam.pos = [Math.sin(a) * 9, 2 + lift, -1 + Math.cos(a) * 9]; cam.look = [0, lift + 1.2, -1]; cam.fov = 55; }, { blend: 1 });
      await g.challenge('balance', { dur: 6, drift: 0.6, band: 0.28, text: 'Drift together through the magic', label: 'Together', update: (o, pr) => { lift = damp(lift, pr * 5, 3, 1 / 30); } });
      await g.cinema(async () => {
        lift = 5;
        shot(g, [0, 12, 16], [1, 5, -1], { fov: 55 }); g.fx('magic_burst', { pos: [0, 6, -1], color: BLUE, scale: 4 }); await g.wait(1.2);
        // Donkey goes first.
        rel(g, d, 2.5, 1.8, 4.5, { fov: 45 }); const l = say(g, 'change.1');
        await g.transform(d, 'donkey:donkey', { dur: 2.6, color: BLUE }); await l;
      }, { keepCamera: true });
      rise();
      await g.cinema(async () => {
        shot(g, [3, 6.5, 4], [0, 6, -1], { fov: 45 });
        await g.all(g.transform(f, 'fiona:ogre', { dur: 2.4, color: BLUE }), g.transform(s, 'shrek:ogre', { dur: 2.4, color: BLUE }));
        g.flash(0.8, [0.7, 0.85, 1]);
        for (const a of [f, s, d]) a.effect('glow', 0);
        f.place([0.7, 5, -1, W]); s.place([-0.7, 5, -1, E]);
        shot(g, [0, 3, 12], [1, 3, -1], { fov: 55 });
        await g.all(K.slide(g, f, [0.7, 0, -1], 2.5, { face: false, anim: false, mode: 'ground' }), K.slide(g, s, [-0.7, 0, -1], 2.5, { face: false, anim: false, mode: 'ground' }), K.slide(g, d, [4, 0, -2.5], 2.5, { face: false, anim: false, mode: 'ground' }));
        auras.forEach(a => a.stop()); g.grade({ magic: 0 }); for (const a of [f, s, d]) { a.idle('idle'); a.grounded = true; }
        g.music('tender', { level: 0.5 });
        d.emote('sad'); d.turn(s, true); s.turn(d); g.cam.frame(d, 'medium'); d.play('sigh'); await g.wait(1);
        await line(g, 'change.2', 'medium', { from: d, move: 'laugh' }); d.emote('smile');
      });
      g.setControl('free'); g.abilities('stroll'); K.back(g);
      await g.use(s, 'Turn back to your husband', { text: 'Where were we?', r: 2.5 });
      await g.cinema(async () => {
        s.place([...f.at(0, 0, 1)]); K.face(s, f); g.music('romance', { level: 0.7 });
        await scene(g, ['change.3', 'change.4'], { '*': 'close' });
      }, { keepCamera: true });
      two(g, s, f, { dist: 4 });
      await K.press(g, 'Kiss your ogre');
      await g.cinema(async () => {
        s.play('dip_kiss', { hold: true }); f.play('kiss', { dur: 3, hold: true }); g.sound('kiss');
        C.crowd.mood('applaud'); g.sound('applause'); g.sound('crowd_cheer', { vol: 0.6 });
        for (const a of [...G.all, G.gingy, p]) { a.emote('grin'); a.idle('clap'); } q.emote('grin');
        g.fx('petals', { pos: up(f.pos, 4), scale: 3 });
        await g.cam.orbit(mix(s.pos, f.pos, 0.5), { radius: 4, radiusTo: 9, height: 1.6, heightTo: 4, from: 0.5, to: 2.2, dur: 4.5, up: 1.3 });
      });
    } },
  ],
};
