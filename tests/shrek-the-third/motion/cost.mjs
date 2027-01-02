// Animation cost per frame for twenty figures, with and without the motion layer.
//   node tests/shrek-the-third/motion/cost.mjs
import { makeCast, spawn, play } from '../beasts/harness.mjs';
import { guessLips } from '../../../games/shrek-the-third/audio/lips.js';
const K = await makeCast(1);
const ids = ['shrek', 'fiona', 'puss', 'artie', 'charming', 'knight', 'pirate', 'pig', 'dwarf', 'student'];
function run() {
  const g = { actors: new Map(), line: null }, V = { figs: new Map() }, all = [];
  for (let i = 0; i < 20; i++) {
    const s = spawn(K, ids[i % 10], { id: 'a' + i, seed: i + 1, data: {}, pos: [(i % 5) * 1.5, 0, Math.floor(i / 5) * 1.5], base: ['idle', 'fight_idle', 'cheer', 'idle', 'sit'][i % 5], speed: i % 5 === 3 ? 3 : 0, ctx: { g, V } });
    g.actors.set(s.a.id, s.a); V.figs.set(s.a, { fig: s.f }); all.push(s);
  }
  const line = g.line = all[0].a.speaking = { id: 'c', t: 0, dur: 20, emo: 'angry', int: 0.8, text: 'This is a long line spoken to measure what acting costs across a busy scene with many listeners.', actorRef: all[0].a };
  const tick = i => { line.t += 1 / 60; guessLips(line); for (const s of all) { if (s.a.speed) s.a.pos[2] += s.a.speed / 60; if (i % 60 === 0 && s.a.base === 'fight_idle') play(s.a, 'jab'); s.step(1 / 60, 1 / 60); } K.frame(g, 1 / 60, 1 / 60, V); };
  for (let i = 0; i < 60; i++) tick(i);
  const t0 = performance.now(); for (let i = 0; i < 300; i++) tick(i); const ms = (performance.now() - t0) / 300;
  for (const s of all) s.f.dispose(); return ms;
}
run(); let off = 1e9, on = 1e9; for (let i = 0; i < 3; i++) { K.motion.enable(false); off = Math.min(off, run()); K.motion.enable(true); on = Math.min(on, run()); }
console.log(`20 figures: ${off.toFixed(2)} ms/frame keyed, ${on.toFixed(2)} ms/frame with motion`);

// Four pairs in held hugs and kisses, and eight seated figures.
function close() {
  const g = { actors: new Map(), line: null }, V = { figs: new Map() }, all = [];
  const add = (id, o) => { const s = spawn(K, id, { id: 'c' + all.length, seed: all.length + 1, ...o, ctx: { g, V } }); g.actors.set(s.a.id, s.a); V.figs.set(s.a, { fig: s.f }); all.push(s); return s; };
  ['shrek', 'charming', 'doris', 'pirate'].forEach((id, i) => {
    const a = add(id, { pos: [i * 4, 0, -0.6] }), b = add(['fiona', 'rapunzel', 'snow', 'witch'][i], { pos: [i * 4, 0, 0.6], yaw: Math.PI });
    for (const s of [a, b]) s.step(0.1); for (const s of [a, b]) play(s.a, i % 2 ? 'kiss' : 'hug', { hold: true });
  });
  for (let i = 0; i < 8; i++) add(ids[i], { pos: [i * 1.5, 0, 5], base: 'sit' });
  const tick = () => { for (const s of all) s.step(1 / 60, 1 / 60); };
  for (let i = 0; i < 60; i++) tick();
  const t0 = performance.now(); for (let i = 0; i < 200; i++) tick(); const ms = (performance.now() - t0) / 200;
  for (const s of all) s.f.dispose(); return ms;
}
close(); off = on = 1e9; for (let i = 0; i < 2; i++) { K.motion.tune.on.contact = false; off = Math.min(off, close()); K.motion.tune.on.contact = true; on = Math.min(on, close()); }
console.log(`4 pairs and 8 seated: ${off.toFixed(2)} ms/frame without contact, ${on.toFixed(2)} ms/frame with`);

// Twenty figures in a cutscene, one speaking.
function scene() {
  const g = { actors: new Map(), line: null, cine: true, cam: { mode: 'shot', kind: 'medium', pos: [3, 1.6, 6], look: [3, 1.4, 1], fov: 40, cuts: 1 } }, V = { figs: new Map() }, all = [];
  for (let i = 0; i < 20; i++) { const s = spawn(K, ids[i % 10], { id: 's' + i, seed: i + 1, data: {}, pos: [(i % 5) * 1.5, 0, Math.floor(i / 5) * 1.2], ctx: { g, V } }); g.actors.set(s.a.id, s.a); V.figs.set(s.a, { fig: s.f }); all.push(s); }
  g.cam.subject = all[0].a;
  const line = g.line = all[0].a.speaking = { id: 'f', t: 0, dur: 20, emo: 'sad', int: 0.8, text: 'This is a long line spoken to measure what keeping faces in frame costs.', actorRef: all[0].a };
  const tick = () => { line.t += 1 / 60; guessLips(line); for (const s of all) s.step(1 / 60, 1 / 60); };
  for (let i = 0; i < 60; i++) tick();
  const t0 = performance.now(); for (let i = 0; i < 200; i++) tick(); const ms = (performance.now() - t0) / 200;
  for (const s of all) s.f.dispose(); return ms;
}
scene(); off = on = 1e9; for (let i = 0; i < 3; i++) { K.motion.tune.on.frame = false; off = Math.min(off, scene()); K.motion.tune.on.frame = true; on = Math.min(on, scene()); }
console.log(`20 figures in a cutscene: ${off.toFixed(2)} ms/frame without the framing hold, ${on.toFixed(2)} ms/frame with`);
