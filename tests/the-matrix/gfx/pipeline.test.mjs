// Builds the example set in Blender and loads it through the renderer.
//   MX_BLENDER=1 node --test tests/the-matrix/gfx/pipeline.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open } from './shoot.mjs';

test('Blender pipeline output loads with bakes, markers and instances', { skip: !process.env.MX_BLENDER && 'set MX_BLENDER=1' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mx-pipe-'));
  const script = join(import.meta.dirname, 'example_set.py');
  for (const a of [['lightmap', 'probes'], ['vertex']]) execFileSync('blender', ['-b', '--python-exit-code', '1', '--python', script, '--', dir, ...a], { stdio: 'pipe' });
  const B = await open({ q: 'low', size: '320x180', extra: { '/games/the-matrix/assets/_mount/': dir } });
  try {
    for (const f of ['room', 'room_vertex']) {
      const r = await B.page.evaluate(async f => {
        await L.load('glb', { glb: `assets/_mount/${f}.glb`, frames: 1 });
        const m = globalThis.__model, s = L.R.sys; let inst = 0, lm = 0, vb = 0, lib = 0;
        m.traverse(n => { if (!n.isMesh) return; if (n.isInstancedMesh) inst++; if (n.material.lightMap) lm++; if (n.material.userData.mx?.vbake) vb++; if (n.material.userData.lib) lib++; });
        return { inst, lm, vb, lib, lights: s.lights.list.length, baked: s.lights.list.every(l => l.baked), vols: s.vols.list.filter(v => !v.d.light).length, probe: !!s.probes.list[0]?.box, offline: !!s.gi.vol?.offline, door: !!m.getObjectByName('prop_door'), images: (m.userData.gltf.parser.json.images || []).length };
      }, f);
      assert.equal(r.inst, 1); assert.ok(r.lib > 8); assert.equal(r.lights, 4); assert.ok(r.baked); assert.equal(r.vols, 1); assert.ok(r.probe && r.door); assert.equal(r.images, 0);
      if (f === 'room') assert.ok(r.lm > 5 && r.offline); else assert.ok(r.vb > 5);
    }
    assert.deepEqual(B.errors, []);
  } finally { await B.close(); }
});
