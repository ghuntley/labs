import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from '../runtime/three.js';
import { Engine, registerMaterial } from '../runtime/core/engine.js';
import { install, dirOf } from '../runtime/nature/index.js';
registerMaterial('gl', 'standard', p => new THREE.MeshStandardMaterial({ color: p.color ?? 0xffffff }));

test('azimuth convention', () => { const d = dirOf({ azimuthDeg: 90, elevationDeg: 0 }); assert.ok(Math.abs(d.x - 1) < 1e-6); });
test('factories and disposal', async () => {
  const e = new Engine({ tier: 'min', fixedStep: true }), n = await install(e);
  assert.equal(e.services.nature, n);
  const sky = await n.sky({ time: 12 }); assert.ok(sky.state.sunIntensity > 0);
  const t = await n.terrain({ height: (x, z) => x * 0.1 + z * 0.05, bounds: [-32, -32, 32, 32] });
  assert.equal(t.heightAt(10, 4), 1.2);
  await n.scatter({ terrain: t }); await n.water({ kind: 'lake', terrain: t, levelM: 0 }); await n.planet('terra');
  e.update(1 / 60); n.dispose(); assert.equal(e.scene.children.length, 0); assert.equal(e.systems.length, 0);
});
