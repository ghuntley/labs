// Lists every place, variant and look the story visits, and where in each the action happens.
//   node tests/the-hangover/bake/survey.mjs > /tmp/bake/survey.json
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { PLACES } from '../../../games/the-hangover/js/core/registry.js';
import { LOOK } from '../../../games/the-hangover/js/render/looks.js';

const out = {};
for (const c of CHAPTERS) {
  let n = 0;
  await autoplay(c.id, { limit: 400, each: g => {
    if (++n % 15 || !g.placeId || g.loading) return;
    const def = PLACES[g.placeId]; if (!def || def.road) return;
    const look = LOOK[g.lookId]?.keep ? g.placeDef.look : g.lookId;
    const key = `${g.placeId}|${g.variant || ''}|${look}`;
    const e = out[key] ||= { place: g.placeId, variant: g.variant || '', look, over: g.lookOver || {}, sec: 0, ch: c.id, scene: g.index, cells: {}, stood: {} };
    e.sec += 0.5;
    const put = (p, w) => { const k = `${Math.round(p[0] / 2)},${Math.round(p[1])},${Math.round(p[2] / 2)}`; e.cells[k] = (e.cells[k] || 0) + w; };
    for (const a of g.actors.values()) if (a.visible && !a.ride?.socket) {
      put(a.pos, a === g.me ? 3 : 1);
      const k = `${Math.round(a.pos[0])},${Math.round(a.pos[1])},${Math.round(a.pos[2])}`; e.stood[k] = (e.stood[k] || 0) + (a === g.me ? 3 : 1);
    }
    put(g.cam.look, 2);
  } });
}
const list = Object.values(out).filter(e => e.sec >= 3).sort((a, b) => b.sec - a.sec).map(e => {
  const cells = Object.entries(e.cells).map(([k, w]) => [...k.split(',').map(Number), w]);
  const tot = cells.reduce((s, c) => s + c[3], 0);
  const q = (i, f) => { const s = [...cells].sort((a, b) => a[i] - b[i]); let acc = 0; for (const c of s) { acc += c[3]; if (acc >= f * tot) return c[i]; } return s.at(-1)[i]; };
  const { cells: _, stood, ...rest } = e;
  // Where people stand, busiest first.
  const spots = Object.entries(stood).sort((a, b) => b[1] - a[1]).slice(0, 300).map(([k, w]) => [...k.split(',').map(Number), w]);
  return { ...rest, spots, area: [q(0, 0.02) * 2, q(1, 0.02), q(2, 0.02) * 2, q(0, 0.98) * 2, q(1, 0.98), q(2, 0.98) * 2] };
});
console.log(JSON.stringify(list, null, 0).replace(/\},\{/g, '},\n{'));
