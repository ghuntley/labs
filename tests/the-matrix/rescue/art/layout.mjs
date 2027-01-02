// Dumps the shared layout for the Blender scripts.
import { writeFileSync } from 'node:fs';
const R = '../../../../games/the-matrix/acts/rescue/';
const L = await import(R + 'layout.js'), C = await import(R + 'city.js'), { sets } = await import(R + 'index.js');
const out = { ...L, panes: L.bayPanes(), city: C.city(), ROUTE: C.ROUTE, APPROACH: C.APPROACH, sets: {} };
for (const [k, s] of Object.entries(sets)) out.sets[k] = { anchors: s.anchors, props: s.props, colliders: s.colliders };
writeFileSync(process.argv[2], JSON.stringify(out));
