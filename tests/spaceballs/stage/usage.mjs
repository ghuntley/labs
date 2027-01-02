// Records where actors, cameras, loose props and effects go in each set while the chapters play.
//   node tests/spaceballs/stage/usage.mjs out.json <chapter|act> ...
// The build scripts read it to keep that space clear, and stage.test.mjs checks against it.
import { writeFileSync } from 'node:fs';
import { autoplay } from '../../../games/spaceballs/js/core/run.js';
import { content, loadChapter, CHAPTERS } from '../../../games/spaceballs/js/core/content.js';

const q = v => Math.round(v * 4) / 4;
export async function usage(which) {
  const out = {};
  for (const c of CHAPTERS.filter(c => which.includes(c.id) || which.includes(c.act))) {
    const { ch, lines } = await loadChapter(c.id); let n = 0;
    await autoplay(ch, { ...content, plays: { ...content.plays, ...(ch.plays || {}) }, lines, quick: !!process.env.QUICK, dt: 1 / 20, limit: 3000, sceneLimit: 900, input: g => {
      if (n++ % 5 || !g.setId) return {};
      const U = out[g.setId] ||= { actors: new Map(), cams: new Map(), props: {}, emitters: {}, looks: new Set(), st: {} };
      const put = (m, x, y, z, k) => { const key = `${q(x)},${q(y)},${q(z)}`; if (!m.has(key)) m.set(key, [q(x), q(y), q(z), k]); };
      for (const a of g.actors.values()) if (a.visible && !a.feed) put(U.actors, a.x, a.y, a.z, a.y - g.world.ground(a.x, a.z, a.y + 0.1) > 0.2 ? 'aloft' : a.loop);
      put(U.cams, g.cam.pos.x, g.cam.pos.y, g.cam.pos.z, g.activity?.def.id || g.cam.mode);
      U.looks.add(`${g.set.variant || ''}:${typeof g.look === 'string' ? g.look : g.look?.base}`);
      for (const p of g.props.values()) {
        if (!p.temp) { const s = U.st[p.id] ||= {}; for (const [k, v] of Object.entries(p.st)) if (typeof v === 'number') { const r = s[k] ||= [v, v]; r[0] = Math.min(r[0], v); r[1] = Math.max(r[1], v); } continue; }
        if (!p.visible) continue;
        const k = p.model || p.o.item || p.shape || p.id, e = U.props[k] ||= { id: p.id, size: p.size, scale: p.scale, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], at: [] };
        [p.x, p.y, p.z].forEach((v, i) => { e.lo[i] = Math.min(e.lo[i], q(v)); e.hi[i] = Math.max(e.hi[i], q(v)); });
        if (e.at.length < 12 && !e.at.some(a => Math.hypot(a[0] - p.x, a[2] - p.z) < 1.5)) e.at.push([q(p.x), q(p.y), q(p.z), +(p.yaw || 0).toFixed(2)]);
      }
      for (const e of g.emitters.values()) { const a = e.at || e.pos || e; if (a && a.x !== undefined) U.emitters[`${e.name}@${q(a.x)},${q(a.y)},${q(a.z)}`] = 1; }
      return {};
    } });
  }
  for (const U of Object.values(out)) { U.actors = [...U.actors.values()]; U.cams = [...U.cams.values()]; U.looks = [...U.looks]; U.emitters = Object.keys(U.emitters); }
  return out;
}
if (process.argv[1]?.endsWith('usage.mjs')) {
  const [f, ...w] = process.argv.slice(2);
  writeFileSync(f, JSON.stringify(await usage(w)));
}
