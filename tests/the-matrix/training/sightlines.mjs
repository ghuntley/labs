// Records where the other acts put cameras, people and props on the shared main deck, so its
// builder keeps new dressing out of their way. Writes sightlines.json.
//   node tests/the-matrix/training/sightlines.mjs
import { writeFileSync } from 'node:fs';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';

const SET = 'neb-core', cams = new Map(), floor = new Set(), r = v => Math.round(v * 10) / 10;
for (const c of CHAPTERS) {
  if (c.act === 'training') continue;
  const ch = await loadChapter(c.id); if (!ch.sets?.includes(SET)) continue;
  let n = 0;
  await autoplay(c.id, { dt: 1 / 20, each(g) {
    if (g.setId !== SET || n++ % 10) return;
    const { pos: p, look: l, mode } = g.cam;
    if (Math.abs(p[0]) < 9 && Math.abs(p[2]) < 9 && mode !== 'follow') {
      // Only what lies outside the open ring matters: high, near the core or near the hull.
      const d = Math.hypot(p[0], p[2]);
      if (p[1] > 2.2 || d < 2.6 || Math.max(Math.abs(p[0]), Math.abs(p[2])) > 6.2 || l[1] > 2.4) cams.set([...p, ...l].map(v => Math.round(v * 2)).join(), [...p, ...l].map(r));
    }
    for (const a of [...g.actors.values(), ...[...g.props.values()].filter(q => q.temp)]) {
      const [x, y, z] = a.pos; if (a.visible === false || y > 1 || (!x && !z) || Math.max(Math.abs(x), Math.abs(z)) < 5.5) continue;
      floor.add(`${Math.round(x * 4) / 4},${Math.round(z * 4) / 4}`);
    }
  } });
}
writeFileSync(new URL('sightlines.json', import.meta.url), JSON.stringify({ [SET]: { cams: [...cams.values()], floor: [...floor].map(s => s.split(',').map(Number)) } }) + '\n');
console.log(cams.size, 'sightlines,', floor.size, 'floor spots');
