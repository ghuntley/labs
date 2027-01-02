// Writes a before-and-after scene list for scenes.mjs.
//   node tests/shrek-the-third/beasts/hero/proof.mjs shrek /tmp/p.json && node tests/shrek-the-third/beasts/scenes.mjs /tmp/p.json out.jpg --q high --cols 8 --size 320x400
import { writeFileSync } from 'node:fs';
import { CAST } from '../../../../games/shrek-the-third/core/vocab.js';

const [cast = 'shrek', out = '/tmp/proof.json'] = process.argv.slice(2);
const [id] = cast.split(':'), def = CAST[id], quad = def[2] === 'quad', small = def[1] < 1;
const face = { frame: 'face', yaw: 0.3, zoom: quad ? 1.1 : small ? 1.5 : def[2] === 'ogre' ? 1.1 : 0.75, look: quad ? 0.82 : small ? 0.84 : 0.88, fwd: quad ? 0.5 : 0.05 };
const full = { zoom: quad ? 1.0 : 0.72, yaw: quad ? 1.0 : 0.4 };
const v = quad ? [
  ['idle', full], ['face', face], ['laugh', { ...face, face: 'laugh' }], ['walk', { ...full, speed: 1.8, yaw: 1.2, t: 1.2 }],
  ['kick', { ...full, base: 'fight_idle', clip: 'kick', yaw: 1.2 }], ['talk', { ...face, talk: 'excited', zoom: 1.6, yaw: 0.7 }], ['sit', { ...full, base: 'sit', yaw: 1.1 }], ['gallop', { ...full, speed: 7, yaw: 1.4, t: 1.1, zoom: 1.15 }],
] : [
  ['idle', full], ['face', face], ['laugh', { ...face, face: 'laugh' }], ['walk', { ...full, speed: 1.8 * def[1] / 1.8, yaw: 0.9, t: 1.2 }],
  ['jab', { ...full, base: 'fight_idle', clip: id === 'fiona' ? 'kick_high' : 'jab', yaw: 0.9, zoom: 0.85 }], ['talk', { ...full, talk: 'excited', zoom: 0.45, look: 0.75 }],
  ['sit', { ...full, base: 'sit', yaw: 0.9, look: 0.4 }], ['slash', { ...full, held: small ? 'rapier' : 'sword', base: 'fight_idle', clip: 'slash', yaw: 0.6, zoom: 0.95 }],
];
writeFileSync(out, JSON.stringify([true, false].flatMap(old => v.map(([n, x]) => ({ cast, old, ...x, label: `${old ? 'before' : 'after'}: ${n}` })))));
