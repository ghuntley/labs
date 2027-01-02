#!/usr/bin/env node
// CPU cost of the animator. node tools/anim/bench.mjs [pack]
import { Engine } from '../../runtime/core/engine.js';
import { mannequin } from '../../runtime/core/figure.js';
import { install, TIERS } from '../../runtime/anim/index.js';
import { readFile } from './pack.mjs';
import { fileURLToPath } from 'node:url';
const pack = readFile(process.argv[2] || fileURLToPath(new URL('../../assets/anim/clips.bin', import.meta.url)));
const engine = new Engine({ tier: 'high' }); const anim = await install(engine, { packs: [pack] });
let t = performance.now(); for (const c of anim.lib.clips.values()) c.decode();
const st = anim.stats();
console.log(`decode ${st.clips} clips: ${(performance.now() - t).toFixed(0)} ms, ${(st.packedBytes / 1024).toFixed(0)} KB packed tracks, ${(st.decodedBytes / 1048576).toFixed(1)} MB decoded`);
const time = (label, n, setup, step) => {
  const A = Array.from({ length: n }, (_, i) => { const f = mannequin(); f.root.position.x = i; const a = anim.animator(f, { seed: i, ...setup.o }); setup.f?.(a, i); return a; });
  const go = k => { for (let j = 0; j < k; j++) for (const a of A) { step?.(a); a.figure.update(1 / 60); } };
  go(60); const t0 = performance.now(); go(300); console.log(`${label.padEnd(34)} ${((performance.now() - t0) / 300 / n).toFixed(3)} ms per figure`);
  A.forEach(a => a.dispose());
};
const walk = a => { a.figure.root.position.z += 2.3 / 60; };
time('bare figure.applyPose', 20, { o: { lod: 0 }, f: a => { a.dispose(); } });
time('walk, full IK (lod 0)', 20, { o: { lod: 0, ground: x => 0.05 * Math.sin(x) }, f: a => { a.move(2.3); a.lookAt([0, 1.6, 20]); } }, walk);
time('walk (lod 1)', 20, { o: { lod: 1 }, f: a => a.move(2.3) }, walk);
time('walk (lod 2)', 20, { o: { lod: 2 }, f: a => a.move(2.3) }, walk);
time('walk (lod 3)', 20, { o: { lod: 3 }, f: a => a.move(2.3) }, walk);
time('talking (lod 0)', 20, { o: { lod: 0 }, f: a => { a.figure.intent = { speaking: true, mood: 'warm' }; a.lookAt([0, 1.6, 5]); } });
anim.setTier('min'); time('walk, min tier (lod 1)', 20, { o: { lod: 1 }, f: a => a.move(2.3) }, walk); anim.setTier('high');
const host = anim.animator(mannequin(), { lod: 1 }); host.move(1.4); const g = mannequin(); const br = anim.follow(g, host.figure);
t = performance.now(); for (let i = 0; i < 500; i++) g.update(1 / 60); console.log(`${'bridge'.padEnd(34)} ${((performance.now() - t) / 500).toFixed(3)} ms per figure`); br.dispose();
t = performance.now(); const bake = anim.bakeCrowd(['idle', 'walk', 'talk', 'clap']); console.log(`crowd bake 4 clips @${TIERS.high.crowdFps}fps: ${(performance.now() - t).toFixed(0)} ms, ${bake.height} rows, ${(bake.bytes / 1048576).toFixed(1)} MB`);
