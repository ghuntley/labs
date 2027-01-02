// Checks dressing against real play. Dresses every set and variant the chosen chapters use in the
// browser, then replays those chapters in full on autopilot and reports clutter that actors walk
// into or that crosses a scripted shot. In the game the live guard hides such items.
//   node tests/the-matrix/dress/replay.mjs [chapter|act|all,...] [--seed 11] [--q medium] [--cache file.json]
//   --reckless drops the safety margins, to prove the check finds conflicts
//   --fights also replays every fight with simulated players the traces never saw
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { launch, args } from './harness.mjs';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { SETS as TABLE } from '../../../games/the-matrix/dress/sets.js';
import { segBox } from '../../../games/the-matrix/dress/util.js';

const A = args(), want = (A._[0] || 'all').split(','), seed = +(A.seed || 11);
const list = CHAPTERS.filter(c => want.includes('all') || want.includes(c.id) || want.includes(c.act));
const LYING = /^(lie|dead|down|sit_floor|meditate|crawl|sleep|prone|fall|knock)/;

// 1. record where actors and cameras go
const runs = [], used = new Set();
for (const c of list) {
  const ch = await loadChapter(c.id), frames = [], fights = new Set(); let n = 0;
  await autoplay(ch, { seed, retries: 2, limit: 400, each: g => {
    if (g.combat?.enc && TABLE[g.setId]) fights.add(g.beat);
    if (n++ % 4 || !TABLE[g.setId]) return;
    const key = g.setId + ':' + (g.variant || ''); used.add(key);
    const actors = [];
    for (const a of g.actors.values()) if (a.visible && a.pos) actors.push([a.id, a.pos[0], a.pos[1], a.pos[2], !a.alive || a.ragdoll || LYING.test(a.base || '') ? 0.5 : a.mode === 'fixed' ? 1.3 : (a.height || 1.8) * 0.95]);
    const cam = g.cam; let shot = null;
    if (cam.mode !== 'follow' && cam.pos && cam.look) { const d = cam.look.map((v, i) => v - cam.pos[i]), l = Math.hypot(...d), k = Math.min(1, 12 / (l || 1)); shot = [[...cam.pos], cam.pos.map((v, i) => v + d[i] * k)]; }
    frames.push({ key, beat: g.beat, actors, shot });
  } });
  runs.push({ id: c.id, frames });
  if (A.fights && fights.size) {
    const { play } = await import('../combat/players.mjs'), ff = [];
    for (const beat of fights) for (const [i, who] of ['average', 'cautious', 'aggressive', 'novice', 'touch'].entries()) {
      let m = 0;
      await play(ch, who, { seed: 900 + i, difficulty: i % 3, beat, single: true, story: true, limit: 200, each: g => {
        if (m++ % 4 || !g.combat.enc || !TABLE[g.setId]) return;
        const key = g.setId + ':' + (g.variant || ''); used.add(key);
        ff.push({ key, beat: g.beat, shot: null, actors: g.combat.fighters.filter(a => a.visible && a.alive && a.pos).map(a => [a.id, a.pos[0], a.pos[1], a.pos[2], 1.7]) });
      } }).catch(e => console.log(c.id, beat, who, e.message));
    }
    runs.push({ id: c.id + '/fights', frames: ff });
  }
}

// 2. dress those sets
const boxes = A.cache && existsSync(A.cache) ? JSON.parse(readFileSync(A.cache, 'utf8')) : {};
const todo = [...used].filter(k => !boxes[k]);
if (todo.length) {
  const H = await launch({ q: A.q || 'medium', size: [160, 90], quiet: true });
  const arm = () => H.page.evaluate(reckless => {
    const D = window.__TRAILER__.V.dress;
    if (reckless) { const apply = D.apply; D.apply = (ctx, s) => { D.config({ clearance: 0.01, traces: false, arenas: false, routes: false, passage: 0.1, density: 3, layers: { open: { rate: 30, mix: 'crate drum', max: 200 } } }); return apply(ctx, s); }; }
  }, !!A.reckless);
  await arm(); let n = 0;
  for (const key of todo) {
    if (++n % 12 === 0) { await H.open(); await arm(); }
    const [id, variant] = key.split(':');
    boxes[key] = await H.page.evaluate(async ([id, variant]) => {
      const T = window.__TRAILER__; await T.sandbox(id, { cast: '', variant });
      const D = T.V.dressed; if (!D) return [];
      return D.items.filter(it => !it.isDecal && !it.manual && !it.gen && !it.thin && it.box[4] - it.box[1] >= 0.15 && !(it.on === 'wall' && it.p.size[2] < 0.15))
        .map(it => ({ id: it.id, layer: it.layer, box: it.box.map(v => +v.toFixed(3)) }));
    }, [id, variant]);
  }
  await H.close();
  if (A.cache) writeFileSync(A.cache, JSON.stringify(boxes));
}

// 3. compare
let total = 0, items = 0, secs = 0;
for (const k of used) items += boxes[k].length;
for (const r of runs) {
  const hits = new Map(); let closest = Infinity; secs += r.frames.length * 4 / 30;
  for (const f of r.frames) for (const it of boxes[f.key]) {
    const b = it.box;
    const name = () => `${f.key.replace(/:$/, '')} ${it.id}@${[(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2].map(v => v.toFixed(1))} (${it.layer})`;
    for (const [id, x, y, z, top] of f.actors) {
      if (b[1] > y + top || b[4] < y + 0.1) continue;
      const gap = Math.hypot(Math.max(b[0] - x, 0, x - b[3]), Math.max(b[2] - z, 0, z - b[5]));
      if (gap < closest) closest = gap;
      if (gap < 0.2 && !hits.has('a' + name())) hits.set('a' + name(), `beat ${f.beat}: ${id} walks into ${name()}`);
    }
    if (f.shot && b[4] - b[1] > 0.25 && segBox(f.shot[0], f.shot[1], b, 0.05) && !hits.has('c' + name())) hits.set('c' + name(), `beat ${f.beat}: shot through ${name()}`);
  }
  total += hits.size;
  if (r.frames.length) console.log(`${r.id.padEnd(14)} ${String(hits.size).padStart(3)} conflicts, closest approach ${closest < 99 ? closest.toFixed(2) + ' m' : '-'}`);
  for (const h of [...hits.values()].slice(0, +(A.show || 6))) console.log('    ' + h);
}
console.log(`${total} conflicts over ${items} solid items in ${used.size} sets and ${Math.round(secs / 60)} minutes of play`);
process.exit(0);
