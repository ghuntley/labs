// Builds a list of in-game comparison shots for the cast, in the format of the visual bench.
// node tests/shrek-2/cast/shots.mjs bench.json out.json
import { readFileSync, writeFileSync } from 'node:fs';
const [src, out] = process.argv.slice(2);
const B = Object.fromEntries(JSON.parse(readFileSync(src, 'utf8')).map(s => [s.id, s]));
// Close on the speaker's drawn face, from the side the scene camera is on, turned a little toward the face.
const lens = (who, k = 1, turn = 0.5, dy = 0) => `(() => { const V = window.__TRAILER__.V; let f = null, a = null;
  for (const [x, e] of V.figs) if (x.char === '${who}' && e.fig.root.visible) { f = e.fig; a = x; break; }
  if (!f || !f.bones.eye_l) return {};
  const p = f.bones.eye_l.getWorldPosition(f.root.position.clone()), q = f.bones.eye_r.getWorldPosition(p.clone()); p.add(q).multiplyScalar(0.5);
  const fw = f.bones.head.getWorldDirection(q.clone()); const fs = (f.body.faceSize || 0.3) * ${k};
  const c = g.cam.pos; let cx = c[0] - p.x, cz = c[2] - p.z; const cl = Math.hypot(cx, cz) || 1; cx /= cl; cz /= cl;
  let dx = cx * (1 - ${turn}) + fw.x * ${turn}, dz = cz * (1 - ${turn}) + fw.z * ${turn}; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  const d = fs * 2.8, y = p.y - fs * 0.08 + ${dy};
  return { pos: [p.x + dx * d, y + fs * 0.1, p.z + dz * d], look: [p.x, y, p.z], fov: 28 }; })()`.replace(/\n\s*/g, ' ');
const L = [];
const add = (id, o = {}) => L.push({ ...B[id], ...o });
const close = (id, who, o = {}) => { const s = B[id]; L.push({ ...s, id: id + '-c', lens: lens(who || s.who.split(':')[0], o.k || 1, o.turn ?? 0.5, o.dy || 0), ...o }); };
for (const id of ['18-handsome', '19-humanfiona', '23-tower', '28-clock']) { add(id); close(id); }
close('28-clock', 'shrek', { id: '28-clock-s', ref: 4760 });
for (const id of ['01-charming', '26-groom', '08-fairy', '19-window', '20-plot', '06-harold', '11-knock', '06-lillian', '14-garden', '09-royal', '03-shrek', '04-fiona', '07-soup', '14-wake', '03-donkey', '18-stallion', '12-puss', '13-eyes']) { add(id); close(id); }
writeFileSync(out, JSON.stringify(L, null, 0).replace(/\},\{"id"/g, '},\n{"id"'));
