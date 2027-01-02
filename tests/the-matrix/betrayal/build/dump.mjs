// Writes every set layout to JSON for the Blender builder.
import { writeFileSync, mkdirSync } from 'node:fs';
import { sets } from '../../../../games/the-matrix/acts/betrayal/index.js';
const out = process.argv[2] || '/tmp/btr'; mkdirSync(out, { recursive: true });
for (const s of Object.values(sets)) writeFileSync(`${out}/${s.id.replace('btr-', '')}.json`, JSON.stringify({ id: s.id, layout: s.layout, props: s.props, anchors: s.anchors }));
