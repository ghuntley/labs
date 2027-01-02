// Chapter 29: Fiesta.
import lines from './lines/fiesta.js';
import * as K from './lib/kit.js';
import { N, S, E, W, GROOM, QUEEN, npc, prop, say, line, scene, shot, push, glide, rel, two, up, mix, flatDist } from './lib/kit.js';
import { charm, roam, wiggle } from './lib/games.js';
import * as U from './lib/ui.js';
import { COURT } from './stages/court.js';

const Y = COURT.stageY, bpm = () => K.tempo('fiesta');
const HUES = ['#ff5ad0', '#50c8ff', '#a0ff50', '#ffb040', '#b070ff'];

function party(g, hero = 'donkey') {
  const C = K.court(g, { mood: 'party', clock: -20, playing: true });
  g.emit('stage_lights', { pos: [0, 8, 24], size: [26, 10, 10] }); g.emit('confetti_rain', { pos: [0, 10, 5], size: 24 });
  g.music('fiesta', { level: 0.9 });
  const mk = (id, ref, at, pose = 'dance_party') => { const a = ref === hero ? g.hero(ref, at, { id, control: 'none', cam: { dist: 5 } }) : npc(g, id, ref, at); a.idle(pose); a.emote('grin'); return a; };
  const R = { C };
  R.d = mk('donkey', 'donkey', [1.2, Y, 21.5, N]); R.p = mk('puss', 'puss', [-1.4, Y, 21.2, N]);
  R.s = mk('shrek', 'shrek', [-1, 0, 2, E], 'dance'); R.f = mk('fiona', 'fiona', [1, 0, 2, W], 'dance');
  R.q = mk('lillian', QUEEN, [-3, 0, -4, 0.8], 'dance');
  R.fr = npc(g, 'frog', 'frog:king', [-2, 0, -3.4, -2.3], { size: 2.4, pose: 'dance' });
  R.G = K.gang(g, [3, 0, -4, -0.6], { spread: 1.4, pose: 'dance_party', face: 'grin' });
  R.gi = npc(g, 'gingy', [2, 0, -2.5, N], { pose: 'dance_party' });
  prop(g, 'mic', 'mic', [1.2, Y, 20.2]);
  return R;
}
// A round of dancing. Cuts between angles every few beats.
function dance(g, R, who, o) {
  const B = o.B || K.banter(g), cams = o.cams || [() => K.sway(g, who.pos, 4.5 * Math.max(0.6, who.k) + 1, 1.8, who.yaw + 0.5, { lookY: who.height * 0.25, spin: 0.25, blend: 0 }), () => K.sway(g, who.pos, 3.5 + who.height, 0.9, who.yaw - 0.6, { lookY: who.height * 0.35, spin: -0.3, blend: 0 }), () => shot(g, [who.pos[0] + 6, 9, who.pos[2] - 10], up(who.pos, 1), { fov: 55 })];
  let ci = 0; cams[0]();
  return g.challenge('rhythm', { bpm: bpm(), every: o.every || 2, beats: o.beats || 16, pattern: o.pattern, lanes: o.lanes || ['act', 'jump'], labels: o.labels || { act: 'Groove', jump: 'Hop' }, text: o.text, actor: who,
    moves: o.moves || [['twirl', 'cheer', 'flex'], ['jump', 'kick', 'celebrate']],
    onBeat: (i, hit, g, grade) => {
      if (hit) { R.C.pulse(); if (grade === 'perfect' || i % 2) g.fx(i % 4 ? 'sparkle' : 'confetti', { pos: up(who.pos, who.height + 0.3), color: HUES[i % 5], scale: 0.8 }); for (const a of o.crew || []) if (i % 3 === 0) a.play(g.rand.pick(['cheer', 'twirl', 'jump']), { dur: 0.6 }); }
      else who.play('stumble', { dur: 0.4 });
      if (i && i % 8 === 0) cams[++ci % cams.length]();
      if (o.lines?.[i]) B(o.lines[i]);
      o.each?.(i, hit);
    } }).then(async r => { await B.done(4); if (r.score > 0.7) { g.sound('crowd_cheer', { vol: 0.6 }); g.fx('confetti', { pos: up(who.pos, 3), scale: 2 }); } return r; });
}


export default {
  id: 'fiesta', lines, stages: ['bal-court'],
  cast: ['donkey', 'puss', 'shrek', 'fiona', QUEEN, 'frog', GROOM, 'doris', 'dragon', 'dronkey', 'townsman:musician', 'townswoman:gala', ...K.GANG_REFS],
  moves: ['dance', 'dance_party', 'dance_slow', 'sit_floor', 'rear'], fx: ['confetti', 'confetti_rain', 'stage_lights', 'firework', 'fire_breath', 'smoke_heart'],
  scenes: [
    { id: 'stage', title: 'Hit It!', film: [4845, 4878], stage: 'bal-court', async run(g) {
      const R = party(g), { C, d, p } = R;
      g.music('none'); C.set('show', 0); C.crowd.mood('idle'); C.play(false);
      for (const a of g.actors.values()) if (/dance/.test(a.pose)) { a.data.was = a.pose; a.idle('idle'); }
      p.place([0, 0, 8, N]); d.place([2, 0, 9, N]);
      await g.cinema(async () => {
        await line(g, 'start.1', 'low', { move: 'cheer' }); C.crowd.mood('cheer'); g.sound('crowd_cheer');
        await g.all(K.hop(g, p, [-1.4, Y, 21.2], { dur: 1, height: 3 }), K.hop(g, d, [1.2, Y, 21.5], { dur: 1, height: 3 }));
        p.turn(N, true); d.turn(N, true);
        shot(g, [0, 3, 15], [0, 2.6, 21.5], { fov: 48 }); await say(g, 'start.2');
        g.music('fiesta', { level: 1, restart: true }); C.play(true); C.crowd.mood('dance'); g.tween(1, u => C.set('show', u));
        for (const a of g.actors.values()) if (a.data.was) a.idle(a.data.was);
        g.fx('firework', { pos: [0, 30, 40], scale: 4 }); g.sound('firework');
        await glide(g, [0, 4, 12], [0, 10, -12], [0, 3, 22], [0, 5, 24], 2.5, { fov: 60 });
      });
      const cams = [() => K.sway(g, [0, Y, 21.5], 5.5, 1.4, N, { lookY: 0.3, arc: 0.5, rate: 0.5, blend: 0 }), () => K.sway(g, [0, Y, 21.5], 5, 3, N + 0.6, { lookY: 0.3, arc: 0.4, rate: 0.5, blend: 0 }), () => K.sway(g, [0, Y, 21.5], 5, 0.6, N - 0.6, { lookY: 0.5, arc: 0.4, rate: 0.5, blend: 0 })];
      await dance(g, R, d, { text: 'Get this party started!', beats: 20, cams, crew: [p], moves: [['rear', 'buck'], ['jump', 'stomp']], labels: { act: 'Shake', jump: 'Stomp' }, lines: { 1: 'start.3', 10: ['start.5', 'start.4'] } });
      K.take(g, p, { control: 'none', pose: 'dance_party' });
      await say(g, 'start.6', { move: 'point' });
      // Puss slides across the piano.
      await dance(g, R, p, { text: "Puss takes the spotlight!", beats: 12, every: 2, lanes: ['act', 'jump', 'special'], labels: { act: 'Shimmy', jump: 'Flip', special: 'Pose' }, crew: [d],
        cams: [() => K.sway(g, p.pos, 2.8, 0.8, N + 0.3, { lookY: 0.2, arc: 0.6, rate: 0.6, blend: 0 }), cams[0]], moves: ['twirl', 'flip', 'flourish'] });
    } },

    { id: 'floor', title: 'Everybody Dance', film: [4878, 4903], stage: 'bal-court', async run(g) {
      const R = party(g, 'shrek'), { C, d, s, f, q, fr, G } = R;
      await g.cinema(async () => { shot(g, [0, 3, 16], d, { fov: 42 }); await say(g, 'floor.1'); two(g, s, f); await say(g, 'floor.2', { to: s, move: 'beckon' }); await line(g, 'floor.3', 'medium', { from: f }); });
      // Tour the floor and pull friends into the dance.
      g.setControl('free'); g.abilities('walk'); s.idle('idle'); K.back(g); f.idle('idle'); f.follow(s, { gap: 1.8, side: 1.4 });
      const groups = [
        { id: 'pigs', at: [8, 0, -6], who: [G.pig, G.pig2, G.pig3], line: 'floor2.4' },
        { id: 'royal', at: [-8, 0, -5], who: [q, fr], line: 'floor2.1' },
        { id: 'odd', at: [-7, 0, 8], who: [G.wolf, G.pinocchio, R.gi, G.mouse, G.mouse2, G.mouse3] },
      ];
      for (const gr of groups) gr.who.forEach((a, i) => { const an = (i / gr.who.length) * 6.28; a.place([gr.at[0] + Math.sin(an) * 1.3, 0, gr.at[2] + Math.cos(an) * 1.3, an + Math.PI]); a.idle('idle_bored'); a.emote('neutral'); });
      K.coinRing(g, [0, 0, 0], 6, 12, { kind: 'star' });
      let n = 0; const B = K.banter(g);
      const ch = charm(g, { marks: groups.map(gr => ({ at: gr.at, gr })), range: 4, gain: 0.34, start: 0, decay: 0, label: 'Party spirit', icon: U.star, color: U.GOLD,
        onCharm: m => { n++; s.play('cheer'); g.fx('confetti', { pos: up(m.at, 2.5), scale: 1.5 }); C.pulse(); m.gr.who.forEach(a => { a.idle('dance_party'); a.emote('grin'); a.play('jump'); }); if (m.gr.line) B(m.gr.line); },
        onWhiff: () => s.play('flex', { dur: 0.7 }) });
      g.goal('Get everyone dancing');
      await roam(g, { kind: 'rally', text: 'Walk up to the wallflowers and press {act} to get them dancing', label: 'Dance!', buttons: ['act', 'jump'],
        update(st, dt, g, i) { ch.tick(dt, i); g.counter('Groups', n, 3); if (n >= 3) return { won: true, score: 1 }; },
        bot(st, i, g, t) { const m = ch.marks.find(m => !m.used); if (m) g.botWalk(m.at, t); }, paint: (c, w, h) => ch.paint(c, w, h) });
      g.goal(''); await B.done(5); f.leader = null;
      await K.dip(g, () => { s.place([-1, 0, 2, E]); f.place([1, 0, 2, W]); s.idle('dance'); f.idle('dance'); q.place([-4, 0, -1, 1.1]); fr.place([-2.8, 0, -0.6, -0.5]); g.setControl('none'); }, 0.25);
      await dance(g, R, s, { text: 'Show Fiona your moves', beats: 16, crew: [f], labels: { act: 'Boogie', jump: 'Belly bump' }, moves: [['flex', 'twirl'], ['belly_bump', 'stomp']], lines: { 4: 'more.1' } });
      // The royal couple.
      await g.cinema(async () => { shot(g, [-3.2, 1.3, 3], [-3.4, 0.9, -1], { fov: 50 }); await say(g, 'floor2.2', { to: fr }); fr.idle('idle'); fr.turn(-0.2, true); shot(g, [-2.7, 0.45, 1.1], up(fr.pos, 0.24), { fov: 38 }); await say(g, 'floor2.3', { to: q }); });
      K.take(g, fr, { control: 'none', pose: 'dance' });
      await dance(g, R, fr, { text: 'It\'s all in the legs! Dance as King Harold', beats: 10, crew: [q], labels: { act: 'Hop', jump: 'Leap' }, moves: ['jump', 'flip'],
        cams: [() => K.sway(g, fr.pos, 2.6, 0.7, 0.4, { lookY: 0.1, arc: 0.5, blend: 0 })], each: (i, hit) => { if (hit) { g.sound('ribbit', { vol: 0.3, rate: 1 + (i % 4) * 0.1 }); g.arc(fr, [...fr.pos], 0.35, { height: 0.5, land: true }); } } });
    } },

    { id: 'doris', title: 'Hello, Dreamboat', film: [4903, 4910], stage: 'bal-court', async run(g) {
      party(g, null);
      const dor = g.hero('doris', [-10, 0, 10, 2], { kit: 'run', cam: { dist: 5 } });
      const c = npc(g, GROOM, [10, 0, 11, -1.5], { pose: 'idle_proud', held: { hand_r: 'hand_mirror' } });

      g.banner('Spot someone gorgeous', 'as Doris', 2.2);
      await g.reach([2, 0, 11], { text: 'Is that Prince Charming over there?', r: 3 });
      c.hold(null); c.turn(dor, true); c.emote('fear'); c.play('startle');
      await g.challenge('chase', { target: c, path: [[11, 0, 0], [8, 0, -12], [-6, 0, -13], [-11, 0, -2], [-6, 0, 10], [4, 0, 8]], text: 'Catch that dreamboat!', label: 'Closing in on love', speed: 6.5, minTime: 5 });
      c.halt(); K.face(c, dor); c.place([...dor.at(0, 0, 1.2)]); c.turn(dor, true);
      g.setControl('none');
      await g.cinema(async () => { two(g, dor, c); await say(g, 'doris.1', { to: c }); await line(g, 'doris.2', 'close', { from: dor }); });
      two(g, dor, c, { dist: 3.5 });
      await g.timing({ label: 'Plant a big kiss!', window: 1.8 });
      await g.cinema(async () => { dor.play('dip_kiss', { hold: true }); c.play('struggle', { dur: 1 }); g.sound('kiss'); g.fx('hearts', { pos: up(mix(dor.pos, c.pos, 0.5), 2), scale: 1.5 }); g.sound('crowd_laugh', { vol: 0.5 }); await g.wait(1.6); });
    } },

    { id: 'finale', title: 'One More Time', film: [4910, 4972], stage: 'bal-court', async run(g) {
      const R = party(g), { C, d, p, s, f, q, G } = R;
      // The whole cast joins them on stage.
      const row = [s, f, q, G.wolf, G.pig, G.pig2, G.pig3, G.pinocchio, R.gi];
      row.forEach((a, i) => { a.place([(i % 2 ? 1 : -1) * (3 + Math.floor(i / 2) * (i % 2 ? 1.5 : 0.9)), Y, 23.5 + (i % 3) * 0.9 + (i > 5 && !(i % 2) ? 2 : 0), N]); a.idle('dance_party'); });
      R.gi.place([0, Y, 20.5, N]);
      await g.cinema(async () => {
        shot(g, [0, 3.2, 15.5], [0, 2.5, 21.5], { fov: 45 });
        await scene(g, ['more.2', 'more.3'], { '*': 'medium' });
        await line(g, 'finale.2', 'close', { move: 'toast' }); g.fx('firework', { pos: [-20, 35, 50], scale: 4, color: '#e0a050' });
        await line(g, 'finale.1', 'low', { move: 'rear' });
      });
      const cams = [() => K.sway(g, [0, Y, 22], 8, 2.2, N, { lookY: 0, arc: 0.6, rate: 0.4, blend: 0 }), () => shot(g, [-6, 3.5, 15], [0, 1.8, 22], { fov: 50 }), () => K.sway(g, [0, Y, 22], 9, 6, N + 0.4, { lookY: 0, arc: 0.4, rate: 0.4, blend: 0 }), () => K.sway(g, [0.5, Y, 21.5], 4.5, 1, N, { lookY: 0.3, arc: 0.6, rate: 0.5, blend: 0 })];
      const pat = []; let b = 0; for (let i = 0; i < 28; i++) { pat.push({ lane: [0, 1, 0, 2, 1, 1, 0, 2][i % 8], b }); b += i >= 16 && i % 4 < 2 ? 1 : 2; }
      await dance(g, R, d, { text: 'The grand finale!', pattern: pat, lanes: ['act', 'jump', 'special'], labels: { act: 'Shake', jump: 'Stomp', special: 'Shout' }, cams, crew: [p, ...row], moves: ['buck', 'jump', 'rear'],
        each: (i, hit) => { if (hit && i % 6 === 5) { g.fx('firework', { pos: [g.rand.range(-25, 25), 32, 45], scale: 4, color: HUES[i % 5] }); g.sound('firework', { vol: 0.5 }); } } });
      await g.cinema(async () => {
        for (const a of [d, p, ...row]) a.play('celebrate');
        for (let i = 0; i < 5; i++) g.after(i * 0.3, () => { g.fx('firework', { pos: [-30 + i * 15, 30 + (i % 2) * 8, 50], scale: 5, color: HUES[i] }); g.sound('firework', { vol: 0.6 }); });
        g.sound('crowd_cheer'); g.fx('confetti', { pos: [0, 8, 18], scale: 4 });
        await glide(g, [0, 4, 10], [0, 22, -16], [0, 3, 22], [0, 8, 24], 4, { fov: 60 });
        g.music('none', { fade: 2 }); await g.fadeOut(1.5);
      });
    } },

    { id: 'alone', title: 'After the Party', film: [4972, 5069], stage: 'bal-court', async run(g) {
      K.court(g, { mood: 'after', clock: -150 });
      for (let i = 0; i < 8; i++) prop(g, 'conf' + i, 'confetti', [Math.sin(i * 2.4) * (3 + i), 0.01, Math.cos(i * 2.4) * (3 + i)], { size: [3, 0.02, 3] });
      const s = npc(g, 'shrek', [-6, 0, -8]), f = npc(g, 'fiona', [-6, 0, -8]); K.waltz(g, s, f, [-6, 0, -8], { pose: 'dance_slow', spin: 0.2, gap: 0.9 });
      const d = g.hero('donkey', [0, 0, 4, S], { kit: 'stroll', face: 'sad', cam: { dist: 5 } });
      g.music('lonely', { level: 0.5 });
      await g.cinema(async () => { await glide(g, [-2, 2, -4], [-3, 2.2, -2], [-6, 1.6, -8], [-6, 1.6, -8], 3, { fov: 40 }); });
      const B = K.banter(g); B(1, 'alone2.1');
      const offS = K.secret(g, [8, 0, 6], 'Sniff a dropped party favour', 'One left over', () => K.note(g, 'Party favour', 'A single sugared almond and a place card reading "Donkey + 1". The +1 is blank.'));
      await g.reach([0, Y, 20.5], { text: 'Find somewhere quiet to sit', r: 2 });
      offS(); await B.done(3);
      g.setControl('none'); d.place([0, Y, 20.3, N]); d.idle('sit_floor');
      const p = npc(g, 'puss', [-8, 0, 10, 1.2]); const pals = [0, 1].map(i => npc(g, 'pal' + i, 'townswoman:gala', [-9.5 - i, 0, 9 + i * 2, 1.2]));
      await g.cinema(async () => {
        await push(g, [0, 3, 8], [0, 2.2, 21], 2.5, 0.2, { fov: 45 });
        p.walk([-2.5, 0, 14]); pals.forEach((a, i) => a.walk([-4.5 - i * 0.8, 0, 12.5 + i]));
        await g.wait(1.5); p.place([-2.2, 0, 14.5]); p.turn(d, true);
        await line(g, 'alone.1', 'medium', { from: d, move: 'beckon' });
      }, { keepCamera: true });
      g.cam.frame(d, 'medium', { from: p });
      await g.choose([{ text: 'Not tonight' }, { text: 'You go on without me' }], { prompt: 'Join Puss?' });
      await g.cinema(async () => { await scene(g, ['alone.2', 'alone.3'], { '*': 'medium' }); });
    } },

    { id: 'dragon', title: 'Special Delivery', film: [5069, 5105], stage: 'bal-court', async run(g) {
      K.court(g, { mood: 'after', clock: -155 });
      const s = npc(g, 'shrek', [-11, 0, -10, 0.8]), f = npc(g, 'fiona', [-10, 0, -10.8, 0.8]);
      const d = g.hero('donkey', [0, Y, 20.3, N], { control: 'none', cam: { dist: 6 } }); d.idle('sit_floor');
      const p = npc(g, 'puss', [-2.2, 0, 14.5, 0.4]);
      const land = [3, 0, -7], landYaw = K.yawTo(land, [0, 0, 10]);
      const dr = npc(g, 'dragon', [34, 34, -40, landYaw], { mode: 'fly', pose: 'fly', data: { eye: 0.45, eyeFwd: 0.75, frame: 3 } });
      g.music('none'); g.sound('dragon_roar', { vol: 0.8 }); g.shake(0.3);
      // Circling over the rooftops until Donkey looks up.
      const sky = g.every(() => { const t = g.time * 0.5; dr.pos = [26 + Math.sin(t) * 6, 32 + Math.sin(t * 1.3) * 1.5, -34 + Math.cos(t) * 4]; dr.yaw = Math.atan2(Math.cos(t) * 6, -Math.sin(t) * 4); });
      shot(g, [1, 3.4, 22], [24, 27, -32], { fov: 50 });
      await K.press(g, 'Look up');
      await g.cinema(async () => {
        d.idle('idle'); d.emote('grin'); g.music('wonder', { level: 0.7 });
        g.cam.frame(d, 'medium', { angle: 0.4 }); d.play('rear'); await say(g, 'dragon.1');
        p.run([-14, 0, 10]);
        sky(); dr.place([20, 26, -26, landYaw]);
        shot(g, [-8, 2, 15], dr, { track: true, trackUp: 3.5, fov: 58 }); g.sound('wings');
        await K.slide(g, dr, land, 3.5, { ease: 'out', mode: 'ground', face: false }); dr.idle('idle'); dr.turn(landYaw, true);
        g.sound('land_hard'); g.sound('thud'); g.shake(0.6); g.fx('land_dust', { pos: dr.pos, scale: 6 });
      });
      p.remove();
      const nose = dr.at(0, 0, 10.6);
      g.setControl('free'); g.abilities('run'); K.back(g, { yaw: N });
      K.coins(g, [[0, 0, 14], nose], 6, { kind: 'heart' });
      await g.reach(nose, { text: 'Run to your sweetheart!', r: 2.5 });
      await g.cinema(async () => {
        d.place([...nose]); d.turn(dr, true); d.lookAt(dr); dr.lookAt(d);
        const side = () => shot(g, dr.at(10, 2.4, 12.5), dr.at(0, 2.6, 8), { fov: 50 });
        await line(g, 'dragon.2', 'medium', { angle: -0.8 });
        side(); dr.play('sigh'); g.sound('purr', { rate: 0.4 }); await g.wait(1.4);
        await line(g, 'dragon.3', 'close', { angle: -0.7 });
        side(); dr.play('nod'); g.sound('dragon_roar', { vol: 0.3, rate: 1.3 }); await g.wait(1.4);
        await line(g, 'dragon.4', 'close', { angle: -0.6 });
      }, { keepCamera: true });
      // Incoming!
      const kids = [];
      const kid = i => { const a = (i / 6) * 6.28, k = npc(g, i ? 'kid' + i : 'dronkey', 'dronkey', [d.pos[0] + Math.sin(a) * 14, 9 + (i % 3) * 2, d.pos[2] + Math.cos(a) * 14], { mode: 'fly', pose: 'fly' }); kids.push(k); return k; };
      await g.cinema(async () => {
        const k = kid(0); k.place(d.at(-6, 5, -3)); g.sound('wings', { rate: 1.8 });
        const meet = d.at(-2, 1, 0.3);
        shot(g, d.at(-1, 1.6, -3.2), k, { track: true, trackUp: 0.4, fov: 50 });
        await K.slide(g, k, meet, 1.8, { ease: 'out' }); k.turn(d, true); k.idle('hover');
        d.turn(k, true); d.lookAt(k); k.lookAt(d);
        shot(g, k.at(0.9, 0.45, 1.5), up(k.pos, 0.42), { fov: 40 }); await say(g, 'dragon.5');
        d.lookAt(null); k.lookAt(null);
      });
      g.music('comedy', { level: 0.7 });
      for (let i = 1; i < 6; i++) kid(i);
      // Round up the little ones as they swoop about.
      const home = [0, 0, 6], perch = [5, 0, -12]; let got = 0; kids[0].data.got = true; got = 1;
      g.setControl('free'); K.back(g);
      const B = K.banter(g); B('dragon2.1');
      K.slide(g, dr, perch, 2.5, { mode: 'ground', face: false }).then(() => dr.turn(home));
      const swarm = g.every(dt => {
        kids.forEach((k, i) => {
          const t = g.time * (0.5 + i * 0.07) + i * 1.3;
          const want = k.data.got ? d.at(Math.sin(t * 2) * 1.6, 1.3 + (i % 3) * 0.5 + Math.sin(t * 3) * 0.2, Math.cos(t * 2) * 1.6 - 0.5) : [home[0] + Math.sin(t) * (5 + i), 1 + Math.sin(t * 2.3) * 0.4, home[2] + Math.cos(t * 0.8) * (4 + (i % 3) * 1.5)];
          const nx = K.damp3(k.pos, want, k.data.got ? 4 : 1.5, dt); if (flatDist(nx, k.pos) > 1e-3) k.yaw = K.dampAngle(k.yaw, K.yawTo(k.pos, nx), 6, dt); k.speed = flatDist(nx, k.pos) / Math.max(dt, 1e-3); k.pos = nx;
          if (!k.data.got && flatDist(k.pos, d.pos) < 2.2) { k.data.got = true; got++; g.score(60); g.sound('squeak', { rate: 1 + got * 0.1 }); g.fx('hearts', { actor: k }); if (got % 2) { g.fx('fire_breath', { actor: k, scale: 0.3 }); g.sound('fire_whoosh', { vol: 0.3, rate: 1.6 }); } if (got === 3) B('dragon2.2'); }
        });
      });
      g.goal('Round up your little dronkeys!');
      await g.task((dt, rdt, t) => { g.counter('Dronkeys', got, 6); const k = kids.find(k => !k.data.got); g.ui.marker = k ? { target: k } : null; if (k && ((g.quick && t.t > 1) || t.t > 60)) { for (const k of kids) k.data.got = true; got = 6; } return got >= 6; },
        { kind: 'collect', bot: (i, t) => { const k = kids.filter(k => !k.data.got).sort((a, b) => a.distTo(d) - b.distTo(d))[0]; if (k) { g.botWalk([k.pos[0], 0, k.pos[2]], t); t.stuck = 0; } } });
      g.counter(null); g.goal(''); g.feat(1); await B.done(3);
      // The family portrait is staged on fixed marks, with Dragon behind and the lens toward the stage.
      const spot = [0, 0, 5, S];
      const pile = [[0, 0.93, -0.3, 0.3], [0.05, 0.95, 0.15, -0.4], [-0.75, 0, 0.5], [0.8, 0, 0.3], [-0.7, 0, -0.5], [0.75, 0, -0.6]];
      await g.cinema(async () => {
        swarm(); g.setControl('none');
        await K.dip(g, () => {
          d.place(spot); dr.place([2.5, 0, -9, -0.25]); dr.lookAt(d);
          kids.forEach((k, i) => { k.speed = 0; k.place(d.at((i - 2.5) * 0.9, 2 + (i % 2) * 0.6, 1.5 - (i % 3))); k.turn(d, true); });
          shot(g, d.at(2.8, 1.5, 2.2), d.at(0, 0.75, 0), { fov: 48 });
        }, 0.25);
        await g.all(kids.map((k, i) => g.arc(k, d.at(pile[i][0], pile[i][1], pile[i][2]), 0.5 + i * 0.08, { height: 0.8, stay: true })));
        kids.forEach((k, i) => { k.idle('dance'); if (i < 2) { k.mode = 'ground'; k.ride(d, pile[i].slice(0, 3), { pose: 'dance', yaw: pile[i][3] }); } else { k.mode = 'ground'; k.turn(d, true); } });
        g.sound('boing');
      }, { keepCamera: true });
      g.setControl('none');
      await wiggle(g, { text: 'Daddy needs air! Wiggle with {move}', label: 'Wiggle', bar: 'Buried in babies', gain: 1.5, sound: 'squeak', color: U.PINK });
      await g.cinema(async () => {
        kids.forEach((k, i) => {
          const a = 1.1 + (i / 5) * 4.1, to = d.at(Math.sin(a) * 1.9, 0, Math.cos(a) * 1.9);
          if (k.mount) { const at = [...k.pos]; k.dismount(at); k.pos = at; }
          k.idle('idle'); g.arc(k, to, 0.5, { height: 0.8, land: true }).then(() => k.turn(d));
        });
        await g.wait(0.6);
        await line(g, 'dragon.6', 'full', { angle: 0.5, zoom: 1.3 });
        s.place([-5.6, 0, 7]); f.place([-5, 0, 8.2]); K.faceAll([s, f], d);
        shot(g, [-1.8, 1.7, 7.6], [-5.3, 1.45, 7.6], { fov: 38 }); await say(g, 'dragon2.3', { to: d }); await say(g, 'dragon2.4', { to: d });
        // A smoke heart.
        dr.place([4, 0, -8, -0.35]); dr.lookAt(null);
        shot(g, [-1, 2, 15], [1.5, 4.6, 0], { fov: 60 });
        const hc = [0.5, 6.5, -1]; dr.play('yawn', { dur: 1.6 });
        const heart = prop(g, 'heart', 'heartcloud', [...hc, S], { scale: 0.1 });
        g.fx('smoke_heart', { pos: hc, scale: 4, color: '#ff90c0' }); g.sound('fire_breath', { vol: 0.4 });
        await heart.to({ scale: 1 }, 1.5, 'out'); await g.wait(0.6);
        g.music('credits', { level: 0.6 });
        await line(g, 'dragon.7', 'close', { angle: 0.3 });
        await g.wait(0.8);
        await glide(g, [-1, 2.2, 12], [-9, 11, 14], [0.5, 2, 4], [1, 4.5, -2], 4, { fov: 58 });
        await g.fadeOut(1.5);
      });
    } },
  ],
};
