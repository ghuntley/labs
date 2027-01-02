// Exercises every surface feature once. ?view=a|b|c  ?only=<n>
import * as THREE from '../runtime/three.js';
import { setup, box, cyl, ball, light, look } from './surface-lib.js';
import { makeSample, hemisphereSH } from '../runtime/core/lighting.js';

export default async (engine, P) => {
  const S = await setup(engine, P);
  const ids = ['brick_red', 'cobble_grey', 'grass', 'soil', 'rock_grey', 'metal_painted', 'planks_floor', 'concrete_wall', 'scifi_wall', 'stone_grey', 'marble_white', 'metal_steel'];
  await S.load(ids);
  await light(engine, { sun: [0.5, 0.6, 0.6], bounds: [-8, 0, -6, 8, 3, 6] });
  const add = (g, id, o, po) => { const m = S.mesh(g, id, o, po); engine.scene.add(m); return m; };
  const slab = (i, j) => box(-6 + i * 2.4, -0.2, -3 + j * 2.4, -3.8 + i * 2.4, 0, -0.8 + j * 2.4);
  const block = (i, j) => box(-5.5 + i * 2.4, 0, -2.6 + j * 2.4, -4.3 + i * 2.4, 1.2, -1.6 + j * 2.4);
  const masked = (g, f) => {
    const p = g.attributes.position, a = new Uint8Array(p.count * 4);
    for (let i = 0; i < p.count; i++) a.set(f(p.getX(i), p.getY(i), p.getZ(i)).map(v => v * 255), i * 4);
    g.setAttribute('mask', new THREE.BufferAttribute(a, 4, true)); return g;
  };
  const grid = (i, j) => { const g = new THREE.PlaneGeometry(2.2, 2.2, 16, 16).rotateX(-Math.PI / 2).translate(-4.9 + i * 2.4, 0, -1.9 + j * 2.4); const p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k), p.getZ(k)); return g; };

  add(slab(0, 0), 'cobble_grey', { snow: 0.6 }); add(block(0, 0), 'brick_red', { snow: 0.8 });
  add(slab(1, 0), 'cobble_grey', { moss: 0.6 }); add(block(1, 0), 'stone_grey', { moss: 0.8 });
  add(slab(2, 0), 'cobble_grey', { wet: 0.9, rain: 1 }); add(block(2, 0), 'concrete_wall', { wet: 0.8 });
  add(slab(3, 0), 'soil', { layer: { id: 'grass', amount: 0.5 } }); add(ball(0.7, 2.3, 0.7, -2), 'rock_grey', { triplanar: true, layer: { id: 'grass', by: 'up', amount: 0.6 } });
  add(masked(grid(4, 0), x => [0, 0, Math.min(1, Math.max(0, (x - 4) / 1.5)), 1]), 'cobble_grey', { layer: { id: 'soil', by: 'mask' } });
  add(masked(new THREE.BoxGeometry(1.2, 1.2, 1, 8, 8, 8).translate(4.7, 0.6, -2), (x, y) => [y > 1 ? 1 : 0, y < 0.3 ? 1 : 0, 0, 1]), 'metal_painted', { triplanar: true, recolor: '#7a2a20', wear: 0.8 }, false);

  add(slab(0, 1), 'planks_floor', { dust: 0.8 }); add(block(0, 1), 'scifi_wall', { age: 0.8 });
  add(slab(1, 1), 'marble_white', {}); add(cyl(0.4, 1.4, -2.5, 0, 0.4), 'metal_steel', { anchor: 'object', triplanar: 'object' });
  // vertex colours and instancing
  const vc = block(2, 1), n = vc.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([1, 0.5 + 0.5 * (i % 2), 0.4], i * 3);
  vc.setAttribute('color', new THREE.BufferAttribute(col, 3)); add(vc, 'concrete_wall', {});
  const inst = new THREE.InstancedMesh(S.prepare(box(-0.2, 0, -0.2, 0.2, 0.4, 0.2)), S.material('brick_red', { scale: 0.5 }), 4);
  for (let i = 0; i < 4; i++) inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-0.8 + i * 0.5, 0, 1.3));
  inst.castShadow = inst.receiveShadow = true; engine.scene.add(inst);
  // custom maps
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? '#c8b8a0' : '#405060'; c.fillRect(i * 16, j * 16, 16, 16); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const orm = new THREE.DataTexture(new Uint8Array([255, 120, 0, 255]), 1, 1); orm.needsUpdate = true;
  const cm = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), engine.material('surface', { map: tex, ormMap: orm, heightMap: tex, depth: 0.02, sizeM: 1 }));
  cm.position.set(2.3, 0.5, 0.5); cm.castShadow = cm.receiveShadow = true; engine.scene.add(cm);
  // glass, emissive, unknown id, family call, per-object light, live edits
  add(block(4, 1), 'glass_clear', {});
  add(box(4.3, 1.3, 0.3, 5.1, 1.4, 0.5), 'emit_neon', {});
  const sg = box(4.3, 1.6, 0.3, 5.1, 1.8, 0.5); sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sg.attributes.position.count * 3).map((_, i) => [0.2, 1, 0.4][i % 3]), 3));
  engine.scene.add(new THREE.Mesh(sg, S.emissive({ vertexColors: true, intensity: 3 })));
  add(box(4.4, 0, 1.2, 5, 0.5, 1.6), 'no_such_old_brick', { emissive: 0 });
  const live = new THREE.Mesh(box(-5.5, 0, 2.2, -4.5, 1, 3), engine.material('surface', { id: 'concrete_wall', unique: true }));
  engine.scene.add(live);
  const smp = makeSample(); hemisphereSH([0.4, 0.8, 2.4], [0.1, 0.1, 0.1], smp.sh); smp.keys = [{ dir: [1, 0.5, 0.5], col: [2, 1, 0.5] }];
  live.material.userData.kit.setLight(smp); live.material.userData.kit.set('wet', 0.5);
  // baked
  const bg = box(-3, 0, 2.2, -2, 1, 3); bg.setAttribute('uv1', bg.attributes.uv);
  const lm = new THREE.DataTexture(new Uint8Array([220, 120, 60, 255]), 1, 1); lm.needsUpdate = true;
  add(bg, 'concrete_wall', { bake: { map: lm, encoding: 'linear', scale: 2 } });
  // host geometry through apply()
  const host = new THREE.Group(), hm = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), new THREE.MeshStandardMaterial({ name: 'Wall_Brick_Old', color: 0x884433 }));
  hm.position.set(0, 0.5, 2.6); host.add(hm); engine.scene.add(host);
  S.apply(host, {}, { auto: true });
  // unprepared and scaled
  const sc = new THREE.Mesh(new THREE.SphereGeometry(0.25, 48, 24), S.material('rock_grey', { scale: 0.5 })); sc.scale.setScalar(2); sc.position.set(2.3, 0.5, 2.6); engine.scene.add(sc);

  await S.settle();
  if (P.has('tier2')) { engine.setTier(P.get('tier2')); await S.settle(); await new Promise(r => setTimeout(r, 1500)); }
  if (P.has('edit')) { live.material.userData.kit.set('tiling', 'none'); live.material.userData.kit.set('layer', 'grass'); await S.settle(); }
  const V = { a: [[0, 6, 8], [0, 0, 0]], b: [[-3, 2.5, 2.5], [-3.5, 0.3, -2]], c: [[3, 2.5, 2.5], [2.5, 0.3, -2]], d: [[0, 3, 6.5], [0, 0.3, 1.5]] };
  const shot = k => look(engine, ...(V[k] || V.a), 55);
  shot(P.get('view') || 'a');
  return { shot, S };
};
