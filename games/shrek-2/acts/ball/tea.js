// Chapter 23: A Cup of Tea.
import lines from './lines/tea.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, T, npc, prop, say, line, scene, shot, push, glide, rel, two, up, P, mix, lerp, clamp, damp } from './lib/kit.js';
import { pour, fill, roam } from './lib/games.js';
import * as U from './lib/ui.js';
import { TOWER } from './stages/tower.js';

const CAM = { dist: 3.2, fov: 58 };
function teaSet(g, at, o = {}) {
  const tray = prop(g, 'tray', 'teatray', at);
  const cups = [-0.14, 0.14].map((x, i) => prop(g, 'cup' + i, 'teacup', tray.at(x, 0.05, 0), { data: { fill: o.fill ?? 0.7, laced: i === 0 && !!o.laced } }));
  const set = { tray, cups, place(p, yaw = tray.yaw) { tray.pos = [...p]; tray.yaw = tray.rot[1] = yaw; cups.forEach((c, i) => { c.pos = tray.at(i ? 0.14 : -0.14, 0.05, 0); }); } };
  return set;
}
const carry = (g, k, set) => { k.idle('carry'); return g.every(() => set.place(k.at(0, 1.05, 0.45), k.yaw)); };
// The revels far below the window.
function below(g) {
  const y = TOWER.drop;
  const ch = npc(g, 'charming:disguise', [0, y, -34, S], { mode: 'fixed', pose: 'idle_proud' });
  K.crowd(g, 60, { kind: 'gala', area: [-14, -44, 14, -38], y, mood: 'cheer', face: S });
  K.crowd(g, 50, { kind: 'gala', area: [-14, -30, 14, -26], y, mood: 'cheer', face: N });
  g.side(async () => { const mv = ['wave', 'blow_kiss', 'flex', 'hair_flip', 'bow']; for (let i = 0; !ch.gone; i++) { ch.play(mv[i % 5]); await g.wait(1.8); } });
  return ch;
}
const FI = [0.75, 0, -9.2, N], KI = [-0.75, 0, -8.9, 2.0], SILL = [-0.6, TOWER.sill, -10.35];
// Angles kept on the room side of the pair.
const angles = (k, f) => ({
  fiona: [K.onto(f, [-1.0, -8.0], 32), K.onto(f, [-0.3, -7.3], 38, 0.1)],
  harold: [K.onto(k, [1.1, -7.9], 32), K.onto(k, [0.4, -7.2], 38, 0.1)],
});
const WIDE = { pos: [0.4, 1.7, -4.6], look: [0, 1.5, -9.5], fov: 46 };
// Face each other, cheated a little toward the room.
const square = (k, f) => { k.turn(1.25, true); f.turn(-1.45, true); };
function pair(g) {
  g.prop('door').set({ state: 1 });
  const k = g.hero('harold', KI, { control: 'none', cam: CAM }), f = npc(g, 'fiona:human', FI, { face: 'sad' });
  square(k, f);
  return { k, f, A: angles(k, f), set: teaSet(g, [...SILL, S], { laced: true }) };
}

export default {
  id: 'tea', lines, stages: ['bal-tower'], cast: ['harold', 'fiona:human', 'charming:disguise', 'servant'],
  moves: ['carry', 'give', 'drink'], fx: ['hearts', 'potion_splash'],
  scenes: [
    { id: 'pour', title: 'Something in the Tea', film: [3954, 3976], stage: 'bal-tower', async run(g) {
      const k = g.hero('harold', [2.5, 0, 11, -0.6], { kit: 'stroll', cam: CAM, face: 'sad' });
      const set = teaSet(g, [0, 0.85, 14.7, S], { fill: 0 }), pot = prop(g, 'pot', 'teapot', [0.6, 0.85, 14.6, W]);
      const vial = prop(g, 'vial', 'vial', [-0.6, 0.85, 14.6]);
      g.music('sorrow', { level: 0.3 }); g.grade({ vignette: 0.4 });
      await g.cinema(async () => { await glide(g, [-3, 2.4, 9], [-1.5, 1.8, 11.5], [0, 1, 14.6], [1.5, 1.4, 12], 3); });
      await g.use('desk', 'Prepare the tea', { text: 'Go to your desk', r: 1.6 });
      k.place('desk'); g.setControl('none');
      g.cam.shot({ ...K.onto(k, [0.9, 13.2], 42, 0.15), blend: 0.6 });
      await say(g, 'prep.1');
      const DESK = { pos: [0.5, 1.6, 13.7], look: [0, 0.9, 14.7] };
      shot(g, DESK.pos, DESK.look, { fov: 40, blend: 0.6 });
      await pour(g, { text: 'Hold {act} to pour the tea. Stop at the mark.', cups: [{ label: "Fiona's cup", at: 0.7 }, { label: 'Your cup', at: 0.6 }],
        onCup: i => { const c = set.cups[i].pos; pot.set({ pos: [c[0] + 0.2, c[1] + 0.12, c[2]], rot: [0, 0, 0.2] }); k.play('give', { dur: 2 }); },
        update: (v, on, i) => { set.cups[i].data.fill = v; pot.rot[2] = damp(pot.rot[2], on ? 0.8 : 0.2, 8, 1 / 60); } });
      pot.set({ pos: [0.6, 0.85, 14.6], rot: [0, W, 0] });
      await g.cinema(async () => { g.cam.frame(k, 'close', { angle: 0.3 }); k.hold('vial'); vial.show(false); k.play('look_hands'); g.music('tension', { level: 0.4 }); await g.wait(1.6); });
      shot(g, [0.75, 1.35, 14.2], up(set.cups[0].pos, 0.08), { fov: 36, blend: 0.5 });
      await fill(g, { text: 'Hold {act} to tip in the love potion', label: 'Tip', bar: 'Trembling resolve', color: U.PINK, rate: 0.4, sound: 'heartbeat', tick: 'heartbeat', end: 'cork' });
      await g.cinema(async () => {
        const c = set.cups[0]; g.sound('potion'); g.fx('potion_splash', { pos: up(c.pos, 0.1), color: '#ff5aa0', scale: 0.3 }); c.data.laced = true; c.sync();
        await g.wait(0.5); g.fx('hearts', { pos: up(c.pos, 0.35), scale: 0.5, color: '#ff6ab0' }); g.sound('shimmer', { vol: 0.5 });
        await push(g, [0.75, 1.35, 14.2], up(c.pos, 0.2), 1.8, 0.1, { fov: 40 });
        k.hold(null); await line(g, 'prep.2', 'close', { angle: -0.3 });
        await line(g, 'pour.1', 'ecu', { angle: 0.1 });
        await line(g, 'prep.3', 'medium', { angle: 0.5, move: 'sigh' });
      });
    } },

    { id: 'tray', title: 'Steady Hands', film: [3976, 3997], stage: 'bal-tower', async run(g) {
      const k = g.hero('harold', [0, 0, 12.5, N], { kit: 'walk', speed: 0.6, noJump: true, cam: CAM });
      const set = teaSet(g, k.at(0, 1.05, 0.45), { laced: true }), stop = carry(g, k, set);
      const f = npc(g, 'fiona:human', FI, { face: 'sad' }); const ch = below(g);
      const foot = npc(g, 'servant', [1.1, 0, 0.2, -0.4]);
      g.music('tension', { level: 0.3 });
      const B = K.banter(g); B(1, 'xtea.1');
      let wob = 0, spills = 0, greeted = false, seen = false;
      // Haste rattles the cups.
      await roam(g, { kind: 'tray', text: 'Carry the tea to Fiona. Hold {act} to steady the cups.', buttons: ['act'], label: 'Steady',
        update(s, dt, g, i) {
          g.ui.marker = { target: [0, 0, -0.6] };
          const calm = i.down.act || i.down.use;
          g.play.speedMul = calm ? 0.5 : 0.85;
          wob = clamp(wob + (k.speed > 2.8 ? (k.speed * T.trayWobblePerMps * dt) / K.ease(g) : -T.trayCalmPerSec * (calm ? 1.5 : 0.6) * dt));
          set.tray.rot[2] = Math.sin(s.t * 18) * wob * 0.12;
          if (wob > 0.6 && Math.floor(s.t * 4) !== s.c) { s.c = Math.floor(s.t * 4); K.sfx(g, 'glass_clink', { vol: 0.3 }); }
          if (wob >= T.traySpill) { spills++; wob = 0.3; g.sound('splash', { vol: 0.4 }); g.fx('splash', { pos: set.tray.pos, scale: 0.2, color: '#b8742c' }); g.toast('Spilled! Hold Steady to calm the cups.', 2); }
          g.meter('Rattling cups', wob, { color: wob > 0.6 ? U.RED : U.GOLD });
          if (!greeted && k.pos[2] < 5) { greeted = true; foot.turn(k); foot.play('bow'); B('walk'); }
          if (!seen && k.pos[2] < 2.5 && k.pos[2] > -0.5 && k.pos[0] > 0.6) { seen = true; g.secret('The flattering portrait'); B('xportrait.1'); }
          if (k.pos[2] < 0.2) return { won: true, score: 1 - spills * 0.3 };
        },
        bot(s, i, g, t) { g.botWalk([0, 0, -0.6], t); i.down.sprint = false; if (wob > 0.7) i.press('act'); else if (wob < 0.3) i.release('act'); },
        paint(c, w, h) { if (!seen) { const q = U.at(g, [1.95, 1.9, 1], w, h); if (q && k.pos[2] < 8) U.star(c, q[0], q[1], 7 + Math.sin(g.clock * 4) * 2, 'rgba(255,220,140,0.7)'); } },
        end() { g.input.release('act'); g.play.speedMul = 0.6; set.tray.rot[2] = 0; } });
      await B.done(5);
      await g.use([0, 0, -1], 'Open the door', { r: 2 });
      g.sound('door_creak'); await g.prop('door').to({ state: 1 }, 1);
      await g.cinema(async () => {
        foot.remove(); k.place([0, 0, -2.8, N]);
        push(g, [1.4, 1.7, -2.8], [0.4, 1.4, -9.5], 4, 0.15, { fov: 48 });
        k.walk([-0.5, 0, -6.5], { speed: 1.2 }); await say(g, 'window.1');
        await line(g, 'window.2', K.onto(f, [-0.9, -10.5], 36, 0.08));
        k.place(KI); const A = angles(k, f); await line(g, 'window.3', A.harold[1], { from: f });
        square(k, f); await line(g, 'window.4', A.fiona[0], { from: k, move: 'point' });
      }, { keepCamera: true });
      stop(); set.place(SILL, S); k.idle('idle'); g.setControl('none');
      await K.press(g, 'Look down at the "prince"');
      await g.cinema(async () => {
        g.ambience('crowd_cheer'); g.music('pompous', { level: 0.4 });
        await glide(g, [0.9, 1.9, -9.4], [0.3, 1.2, -12], [0, TOWER.drop, -34], [0, TOWER.drop + 1, -34], 2.5, { fov: 40 });
        shot(g, [2.5, TOWER.drop + 2.5, -28], ch, { fov: 40 }); ch.play('flex'); g.sound('crowd_cheer', { vol: 0.5 }); await g.wait(2);
        g.ambience('palace_night');
      });
    } },

    { id: 'change', title: 'People Change', film: [3997, 4026], stage: 'bal-tower', async run(g) {
      const { k, f, A } = pair(g); below(g);
      g.music('tender', { level: 0.35 });
      await g.cinema(async () => {
        shot(g, WIDE.pos, WIDE.look, { fov: 46 }); await g.wait(0.8);
        await scene(g, ['change.1', 'change.2'], A);
        await K.ask(g, 'What do you tell your daughter?', ['opt.1', 'opt.2'], ['optr.1', 'optr.2'], { angles: A, memo: 'balTea', from: f });
        await scene(g, ['change.3'], A);
      }, { keepCamera: true });
      g.cam.shot({ ...A.fiona[1], blend: 0.5 });
      await fill(g, { text: 'Hold {act} to truly listen', label: 'Listen', bar: 'A father listens', color: '#e8c890', rate: 0.6, sound: 'breath', drain: 0.5 });
      await g.cinema(async () => {
        push(g, A.fiona[0].pos, A.fiona[0].look, 5, 0.2, { fov: 30 }); f.lookAt(k); await say(g, 'change.4');
        g.music('none', { fade: 1.5 }); k.emote('grief', 0.6);
        await push(g, A.harold[0].pos, A.harold[0].look, 2.5, 0.2, { fov: 30 });
      });
    } },

    { id: 'swap', title: 'The Wrong Cup', film: [4026, 4044], stage: 'bal-tower', async run(g) {
      const { k, f, set, A } = pair(g); below(g); g.music('none');
      // Only the faintest glimmer marks the laced cup, and then it fades.
      const laced = g.rand.int(0, 1); set.cups.forEach((c, i) => { c.data.laced = i === laced; c.sync(); });
      const TOP = { pos: [SILL[0], SILL[1] + 0.6, SILL[2] + 0.6], look: [SILL[0], SILL[1] - 0.02, SILL[2] + 0.05] };
      shot(g, TOP.pos, TOP.look, { fov: 40 });
      g.fx('sparkle', { pos: up(set.cups[laced].pos, 0.12), color: '#ff6ab0', scale: 0.25 }); g.sound('shimmer', { vol: 0.25 });
      // Screen-left cup: looking north from the south, +x is right. tray.at(r) with yaw 0 puts r>0 at -x.
      const leftIx = set.cups[0].pos[0] < set.cups[1].pos[0] ? 0 : 1;
      await g.minigame({ kind: 'cups', stick: false, buttons: ['act'], labels: { act: 'Take' }, state: { text: 'Fiona reaches for her tea. Take the laced cup first!', sel: leftIx, hint: 1 }, init() { g.input.pointer = null; },
        update(s, dt, g, i) {
          if (g.quick && s.t > 0.5) return { won: true, score: 1 };
          s.hint = Math.max(s.t > 6 || g.difficulty === 0 ? 0.6 : 0, 1 - s.t / 2.5);
          set.cups[laced].data.laced = s.hint > 0.05;
          if (i.x < -0.4 && s.sel !== leftIx) { s.sel = leftIx; g.sound('ui_move'); } if (i.x > 0.4 && s.sel === leftIx) { s.sel = 1 - leftIx; g.sound('ui_move'); }
          const side = px => (px < 0.5 ? leftIx : 1 - leftIx);
          if (i.pointer && i.device === 'keys') { if (s.sel !== side(i.pointer[0])) g.sound('ui_move'); s.sel = side(i.pointer[0]); i.pointer = null; }
          const go = i.take('act') || i.take('use') || i.take('jump');
          if (go && i.pointer && i.device === 'touch') { s.sel = side(i.pointer[0]); i.pointer = null; }
          if (go && s.t > 0.6) {
            if (s.sel === laced || s.wrong) { g.sound('glass_clink'); return { won: true, score: s.wrong ? 0.6 : 1 }; }
            s.wrong = true; s.sel = laced; s.t = Math.max(s.t, 6); g.sound('heartbeat'); s.text = 'Not that one. The other cup holds the potion.';
          }
          if (s.t > 25) return { won: true, score: 0.6 };
        },
        bot(s, i) { s.sel = laced; if (s.t > 1.5) i.tap('act'); }, tap: true,
        draw(c, w, h, s, g) {
          const Lo = U.layout(w, h, g); U.title(c, Lo, g, s.text);
          set.cups.forEach((cup, i) => { const q = U.at(g, up(cup.pos, 0.05), w, h); if (!q) return; const r = Math.min(w, h) * 0.11;
            if (i === laced && s.hint > 0.02) { c.globalAlpha = s.hint; U.heart(c, q[0], q[1] - r * 1.3, r * 0.25); c.globalAlpha = 1; }
            if (i === s.sel) { U.ring(c, q[0], q[1], r, U.GOLD, 5); U.arrow(c, q[0], q[1] + r * 1.5, 14, -Math.PI / 2); } else U.ring(c, q[0], q[1], r, 'rgba(255,255,255,0.3)', 2); });
          U.dock(c, Lo, 'bottom', g.input.device === 'touch' ? 'Tap a cup' : U.keys(g, 'Choose with {move}, take with {act}'));
        } });
      await g.cinema(async () => {
        f.play('reach'); shot(g, [0.3, 1.7, -6.4], [-0.2, 1.3, -9.4], { fov: 46 });
        await g.wait(0.3); set.cups[laced].show(false); k.hold('teacup'); k.play('take'); g.sound('glass_clink');
        await scene(g, ['swap.1', 'swap.2'], A);
        set.cups[1 - laced].show(false); f.hold('teacup');
        shot(g, TOP.pos, TOP.look, { fov: 40 }); await g.wait(0.8);
        g.cam.shot(A.fiona[1]); await f.play('drink', { dur: 1.8 }); f.emote('smile', 0.6);
        g.music('tender', { level: 0.4 });
        await scene(g, ['swap.3', 'swap.4'], A);
        f.turn(N); f.lookAt(null);
      }, { keepCamera: true });
      g.setControl('free'); g.abilities('stroll'); K.back(g, { yaw: S });
      g.coins([[0, 0, -6], [0.5, 0, -4.5], [0, 0, -3]]);
      await g.reach([0, 0, -3], { text: 'Leave her be', r: 1.3 });
      await g.cinema(async () => { k.halt(); await line(g, 'after.1', 'close', { angle: 0.4 }); await g.fadeOut(1.2); });
    } },
  ],
};
