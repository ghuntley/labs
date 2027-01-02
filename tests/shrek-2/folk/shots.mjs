// Builds a list of in-game close-ups of the named roles, in the format of the visual bench.
// node tests/shrek-2/folk/shots.mjs out.json
import { writeFileSync } from 'node:fs';
// Close on a character's face, from the side the scene camera is on, turned toward the face.
// Framing follows the character's height, so it stays the same when the model changes.
const lens = (who, k = 1, turn = 0.6, dy = 0) => `(() => { const V = window.__TRAILER__.V; let f = null; const [id, look] = '${who}'.split(':');
  for (const [x, e] of V.figs) if (x.char === id && (!look || x.look === look) && e.fig.root.visible) { f = e.fig; break; }
  if (!f || !f.bones.eye_l) return {};
  const p = f.bones.eye_l.getWorldPosition(f.root.position.clone()), q = f.bones.eye_r.getWorldPosition(p.clone()); p.add(q).multiplyScalar(0.5);
  const fw = f.bones.head.getWorldDirection(q.clone()); const fs = Math.max(0.3, f.height * 0.19) * ${k};
  const c = g.cam.pos; let cx = c[0] - p.x, cz = c[2] - p.z; const cl = Math.hypot(cx, cz) || 1; cx /= cl; cz /= cl;
  let dx = cx * (1 - ${turn}) + fw.x * ${turn}, dz = cz * (1 - ${turn}) + fw.z * ${turn}; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  const d = fs * 2.8, y = p.y - fs * 0.15 + ${dy};
  return { pos: [p.x + dx * d, y + fs * 0.1, p.z + dz * d], look: [p.x, y, p.z], fov: 28 }; })()`.replace(/\n\s*/g, ' ');
const S = (id, ch, scene, line, who, ref, o = {}) => ({ id, ch, scene, line, who, at: o.at ?? 0.9, ref, lens: lens(who, o.k ?? 1.5, o.turn ?? 0.6, o.dy ?? 0) });
const L = [
  S('f-doris', 'poison-apple', 2, 'doris.4', 'doris', 1716),
  S('f-jerome', 'factory', 1, 'jerome.2', 'jerome', 2475),
  S('f-baker', 'mongo', 1, 'bake.1', 'muffinman', 4190, { k: 1.7 }),
  S('f-herald', 'invitation', 0, 'summons.1', 'herald:herald', 444, { k: 1.7 }),
  S('f-reporter', 'red-carpet', 0, 'open.2', 'reporter', 3834, { k: 1.8 }),
  S('f-herald-wide', 'invitation', 0, 'summons.2', 'herald:herald', 455, { k: 3.2, dy: -0.3 }),
  S('f-cedric', 'morning', 2, 'pursuit.1', 'cedric', 2357, { k: 2 }),
  S('f-lord', 'handsome', 3, 'sting.4', 'lord', 3338, { k: 1.8 }),
  S('f-heir', 'handsome', 4, 'fit.3', 'heir', 3365, { k: 1.8 }),
  S('f-jill', 'handsome', 0, 'wake.2', 'maiden:jill', 3224),
  S('f-molly', 'handsome', 0, 'wake.1', 'maiden:maiden', 3224),
  S('f-bess', 'handsome', 0, 'wake.2', 'maiden:maiden2', 3284),
  S('f-hook', 'poison-apple', 1, 'tavern.1', 'hook', 3649, { k: 1.8 }),
  S('f-cyclops', 'poison-apple', 0, 'door.1', 'cyclops', 1662),
  S('f-captain', 'siege', 2, 'walls.2', 'guard:captain', 4348),
];
writeFileSync(process.argv[2] || 'shots.json', JSON.stringify(L, null, 0).replace(/\},\{"id"/g, '},\n{"id"'));
