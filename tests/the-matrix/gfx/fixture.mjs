// A tiny glTF room with a lightmap, written to a temp folder for tests.
import { mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'mx-fixture-'));
  // floor and back wall
  const pos = new Float32Array([-6, 0, -6, 6, 0, -6, 6, 0, 6, -6, 0, 6, -6, 0, 5, 6, 0, 5, 6, 6, 5, -6, 6, 5]);
  const nrm = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0, 0, 0]);
  const idx = new Uint16Array([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
  const parts = [pos, nrm, uv, idx], views = []; let off = 0;
  for (const p of parts) { views.push({ buffer: 0, byteOffset: off, byteLength: p.byteLength }); off += p.byteLength; }
  const json = {
    asset: { version: '2.0' }, scene: 0,
    scenes: [{ nodes: [0], extras: { lm: 'lm.webp', lm_range: 2 } }],
    nodes: [{ mesh: 0, name: 'room', extras: { lm: 1 } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, TEXCOORD_1: 2 }, indices: 3, material: 0 }] }],
    materials: [{ name: 'lib_brick', doubleSided: true, extras: { scale: 0.2 } }],
    buffers: [{ byteLength: off, uri: 'data:application/octet-stream;base64,' + Buffer.concat(parts.map(p => Buffer.from(p.buffer))).toString('base64') }],
    bufferViews: views,
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-6, 0, -6], max: [6, 6, 6] },
      { bufferView: 1, componentType: 5126, count: 8, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 8, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 12, type: 'SCALAR' },
    ],
  };
  writeFileSync(join(dir, 'room.gltf'), JSON.stringify(json));
  copyFileSync(new URL('../../../games/the-matrix/assets/gfx/noise.webp', import.meta.url), join(dir, 'lm.webp'));
  return dir;
}
