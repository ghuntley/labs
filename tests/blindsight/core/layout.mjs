// Exports every place as plain data for offline set building and light baking.
//   node tests/blindsight/core/layout.mjs [outdir] [set.look ...]
// Writes <outdir>/<set>.<look>.json. Gut skins go beside them as <set>.<look>.skin.bin (raw f32/u32, see `skin`).
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { compileAll } from '../story/compile.mjs';
import { buildLayout, DRUM, drumSection, FLOAT } from '../../../games/blindsight/js/places.js';
import { skin } from '../../../games/blindsight/js/gut.js';
import { decode } from '../../../games/blindsight/js/pack.js';
import { modelFor } from '../../../games/blindsight/js/cast.js';

const r4 = (k, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v);

// Every set and look the story visits, with the scenes and cast seen there.
export function places() {
  const out = {};
  const add = (set, look, use) => (out[`${set}.${look}`] ||= { set, look, scenes: [] }).scenes.push(use);
  for (const ch of compileAll()) for (const s of ch.scenes) {
    add(s.set, s.look || 'default', { id: s.id, title: s.title, chapter: ch.n, play: s.play, opt: s.opt, cast: s.cast.map(c => ({ ...c, model: modelFor(s, c.model) })) });
    for (const st of s.steps) if (st.k === 'game' && st.cfg?.mode === 'drone') add('rorschach', 'a', { id: s.id, remote: st.id });
  }
  add('space', 'title', { id: 'title' });
  return out;
}

// What gameplay depends on. Visual work must leave this untouched.
export function gameplay(L) {
  const b = L.bounds, h = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) h.push(L.ground(b.x0 + (b.x1 - b.x0) * i / 8, b.z0 + (b.z1 - b.z0) * j / 8));
  return { bounds: b, zones: L.zones, circle: L.circle, solids: L.solids, marks: L.marks, views: L.views, holo: L.holo, focus: L.focus, tags: L.tags, shelters: L.shelters,
    flight: L.flight, float: L.float, space: L.space, indoor: L.indoor, speed: L.speed, reach: L.reach, surface: L.surface, amb: L.amb, h };
}
export const fingerprint = L => createHash('sha1').update(JSON.stringify(gameplay(L), r4)).digest('hex').slice(0, 12);

function kitBoxes() {
  const dir = new URL('../../../games/blindsight/assets/kit/', import.meta.url), o = {};
  for (const f of readdirSync(dir)) if (f.endsWith('.bin')) { const b = gunzipSync(readFileSync(new URL(f, dir))); for (const [n, m] of Object.entries(decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).models)) o[n] = { lo: m.lo, hi: m.hi }; }
  return o;
}

export function exportLayout(set, look, boxes = {}) {
  const L = buildLayout(set, look), g = gameplay(L);
  const openings = L.extras.filter(e => e.k === 'dome').map(e => ({ kind: 'dome', ...e }))
    .concat(L.items.filter(i => ['window', 'door', 'celldoor', 'hatch', 'bulkhead'].includes(i.m)).map(i => ({ kind: i.m, x: i.x, y: i.y, z: i.z, ry: i.ry, s: i.s })));
  const o = { id: `${set}.${look}`, set, look, ...g, h: undefined, ceil: L.ceil, rooms: L.rooms, walls: L.walls, openings, lights: L.lights, emitters: L.emitters, extras: L.extras,
    items: L.items.map(i => (i.prim ? i : { ...i, box: boxes[i.m] })), decals: L.decals, clutter: L.clutter, crowd: L.crowd, env: L.env, ship: L.ship, eva: L.eva };
  if (set === 'theseus') o.drum = { ...DRUM, section: drumSection(192), floor: 'y = |x|<1.6 ? 0 : (|x|-1.6)^2*0.075' };
  if (!L.space && (L.terrain || L.eva)) {
    const b = L.bounds, pad = L.terrain ? 40 : 6, n = 128, x0 = b.x0 - pad, z0 = b.z0 - pad, sx = (b.x1 - b.x0 + 2 * pad) / n, sz = (b.z1 - b.z0 + 2 * pad) / n, y = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) y.push(L.height(x0 + i * sx, z0 + j * sz));
    o.ground = { x0, z0, sx, sz, n: n + 1, y };
  }
  if (L.net) {
    const G = L.net;
    o.gut = { float: FLOAT, squash: G.squash, box: G.box, vein: L.vein, nodes: G.list.map(({ k, x, y, z, r }) => ({ k, x, y, z, r })), links: G.links.map(l => ({ a: l.a.k, b: l.b.k, r: l.r, pts: l.pts.map(p => [p.x, p.y, p.z]) })) };
  }
  return { o, L };
}

if (process.argv[1]?.endsWith('layout.mjs')) {
  const dir = process.argv[2] || '/tmp/bs-layout', only = process.argv.slice(3), P = places(), boxes = kitBoxes();
  mkdirSync(dir, { recursive: true });
  for (const [id, p] of Object.entries(P)) {
    if (only.length && !only.some(k => id === k || p.set === k)) continue;
    const { o, L } = exportLayout(p.set, p.look, boxes); o.scenes = p.scenes;
    if (L.net) {
      const K = skin(L.net, 0.5, 3.2), parts = [Float32Array.from(K.pos), Float32Array.from(K.nrm), Uint32Array.from(K.idx)];
      o.gut.skin = { file: `${id}.skin.bin`, verts: K.pos.length / 3, tris: K.idx.length / 3, layout: 'f32 pos[v*3], f32 nrm[v*3], u32 idx[t*3]' };
      writeFileSync(`${dir}/${id}.skin.bin`, Buffer.concat(parts.map(a => Buffer.from(a.buffer))));
    }
    writeFileSync(`${dir}/${id}.json`, JSON.stringify(o, r4));
  }
  console.log(Object.keys(P).join(' '));
}
