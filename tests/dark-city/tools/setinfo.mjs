// What a set holds and which scenes use it.
//   node tests/dark-city/tools/setinfo.mjs            every set and its scenes
//   node tests/dark-city/tools/setinfo.mjs hotel      marks, things, shots, paths and buildings
import { sets, story } from '../../../games/dark-city/js/story/content.js';
import { buildSet } from '../../../games/dark-city/js/core/kit.js';

const use = {};
for (const c in story) story[c].scenes.forEach((s, i) => (use[s.set] ||= []).push({ c, i, s }));
const ids = process.argv.slice(2);
const f = p => p.map(v => +v.toFixed(2)).join(',');
if (!ids.length) for (const id in sets) console.log(id.padEnd(11), (use[id] || []).map(u => `${u.c}:${u.i}(${u.s.id})${u.s.opts ? JSON.stringify(u.s.opts) : ''}`).join(' '));
for (const id of ids) {
  const seen = new Set();
  for (const u of use[id] || [{ c: '-', i: 0, s: { id: '-' } }]) {
    console.log(`\n== ${id} in ${u.c}:${u.i} ${u.s.id} ${JSON.stringify(u.s.opts || {})} me=${JSON.stringify(u.s.me || null)} at=${JSON.stringify(u.s.at || null)}`);
    console.log('cast', JSON.stringify(u.s.cast || {}));
    (u.s.beats || []).forEach((b, i) => b.goal && console.log(`  #${i} ${b.k}: ${b.goal}`));
    const key = JSON.stringify(u.s.opts || {}); if (seen.has(key)) continue; seen.add(key);
    const k = buildSet(sets[id], u.s.opts || {});
    const n = {}; for (const o of k.ops) n[o.t] = (n[o.t] || 0) + 1;
    console.log('def', JSON.stringify(k.def), 'bounds', f(k.bounds), 'ops', JSON.stringify(n));
    console.log('marks', Object.entries(k.marks).map(([m, v]) => `${m}@${v.b ? v.b : f(v.p)}`).join(' '));
    console.log('things', Object.values(k.things).map(t => `${t.name}@${f(t.pos)}${t.show ? '' : '(hidden)'}`).join(' '));
    console.log('shots', Object.keys(k.shots).join(' '), '| paths', Object.keys(k.paths).join(' '));
    const B = k.world.city?.list || [];
    if (B.length) console.log(`buildings ${B.length}:`, B.filter(b => !/^s[ew]-?\d+$|^b\d+$/.test(b.id)).map(b => b.id).join(' '));
  }
}
