// Reads the packed models in Node, without textures, for tests.
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as THREE from '../../games/feed/js/gfx/three.js';
import { decode, undelta, interleave } from '../../games/feed/js/pack.js';

export const ASSETS = new URL('../../games/feed/assets/', import.meta.url);
export const readPack = name => decode(new Uint8Array(zlib.inflateSync(fs.readFileSync(new URL(name, ASSETS)))));
export const hasModel = name => fs.existsSync(new URL(`kit/${name}.bin`, ASSETS));
const cache = {};
export function loadModel(name) {
  if (cache[name]) return cache[name];
  const pk = readPack(`kit/${name}.bin`), m = pk.meta;
  const parts = m.g.map(g => {
    const q = undelta(pk.i16(g.p), 3, Uint16Array), pos = Float32Array.from(q, (v, i) => m.lo[i % 3] + v / 65535 * m.ext[i % 3]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(interleave(pk.i8(g.nr), 3), v => v / 127), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(undelta(pk.i16(g.uv), 2), v => v / 256), 2));
    geo.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(interleave(pk.u8(g.c), 4), v => v / 255), 4));
    if (g.l) geo.setAttribute('bake', new THREE.BufferAttribute(Float32Array.from(interleave(pk.u8(g.l), 3), v => (v / 255) ** 2 * m.lr), 3));
    geo.setIndex(new THREE.BufferAttribute(g.big ? pk.u32(g.i) : undelta(pk.i16(g.i), 1, Uint16Array), 1));
    return { name: g.m, geo };
  });
  const box = new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.lo).add(new THREE.Vector3(...m.ext)));
  return (cache[name] = { name, parts, box, marks: m.marks, meta: m.x || {} });
}
