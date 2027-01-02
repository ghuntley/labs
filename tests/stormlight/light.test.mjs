import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../games/stormlight/js/three.js';
import { Cascades, CASCADE, cascadeShader, adoptShadows } from '../../games/stormlight/js/cascades.js';
import { litShader } from '../../games/stormlight/js/light.js';

function rig(widths = [7, 24, 90]) {
  const L = new THREE.DirectionalLight(), C = new Cascades(L), cam = new THREE.PerspectiveCamera(55, 1.7, 0.1, 1000);
  C.setup(2048, widths, 2); C.dir.set(0.5, 0.6, 0.3).normalize(); C.focus.set(10, 0, -4);
  cam.position.set(10, 3, 2); cam.lookAt(10, 1, -4); cam.updateMatrixWorld(); C.update(cam);
  return { L, C, cam };
}

test('every cascade addresses the same point that its camera drew', () => {
  const { L, C } = rig();
  for (const p of [new THREE.Vector3(10, 0, -4), new THREE.Vector3(14, 2, -20), new THREE.Vector3(-20, 5, -60)]) {
    const q = p.clone().applyMatrix4(C.matrix);
    for (let i = 0; i < C.n; i++) {
      const c = CASCADE.uCasc.value[i], n = p.clone().project(C.cams[i]);
      assert.ok(Math.abs((q.x - c.x) / c.z - n.x) < 1e-4 && Math.abs((q.y - c.y) / c.z - n.y) < 1e-4 && Math.abs(q.z - (n.z * 0.5 + 0.5)) < 1e-5);
    }
    // the fallback matrix lands in the outermost tile and decodes back to metres
    const s = p.clone().applyMatrix4(L.shadow.matrix), last = CASCADE.uCasc.value[C.n - 1];
    assert.ok(Math.abs(((s.x * C.n - (C.n - 1)) * 2 - 1) * last.z + last.x - q.x) < 1e-3);
    assert.ok(Math.abs((s.y * 2 - 1) * last.z + last.y - q.y) < 1e-3);
  }
  const f = C.focus.clone().project(C.cams[0]); assert.ok(Math.abs(f.x) < 0.8 && Math.abs(f.y) < 0.8, 'the subject stays in the nearest cascade');
});

test('far cascades skip small casters and rooms need fewer cascades', () => {
  const { C } = rig(), scene = new THREE.Scene(), box = (s, x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshStandardMaterial()); m.castShadow = true; m.position.set(x, 0, -4); scene.add(m); return m; };
  const small = box(0.4, 10), big = box(8, 10), away = box(8, 400); scene.updateMatrixWorld(true);
  C.gather(scene); C.pick(0); assert.ok(small.castShadow && big.castShadow && !away.castShadow);
  C.pick(2); assert.ok(!small.castShadow && big.castShadow && !away.castShadow);
  C.fit({ X: 10, Z: 12, h: 6 }); assert.equal(C.n, 2); C.fit(null); assert.equal(C.n, 3);
});

test('the cascaded lookup is added once and keeps the original call', () => {
  const fs = litShader(THREE.ShaderLib.standard.fragmentShader, true);
  assert.ok(fs.includes('getShadow( directionalShadowMap[ i ],'));
  assert.equal(cascadeShader(fs), fs);
  const m = new THREE.MeshStandardMaterial(); adoptShadows(new THREE.Mesh(new THREE.BufferGeometry(), m));
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(sh); assert.ok(sh.fragmentShader.includes('getCascaded') && sh.uniforms.uCasc);
});

test('the jitter sequence covers the pixel evenly', async () => {
  const { halton, TAA } = await import('../../games/stormlight/js/taa.js');
  let sx = 0, sy = 0; const seen = new Set();
  for (let i = 1; i <= TAA.phases; i++) { const x = halton(i, 2), y = halton(i, 3); sx += x; sy += y; seen.add(`${x},${y}`); assert.ok(x > 0 && x < 1 && y > 0 && y < 1); }
  assert.equal(seen.size, TAA.phases); assert.ok(Math.abs(sx / TAA.phases - 0.5) < 0.08 && Math.abs(sy / TAA.phases - 0.5) < 0.08);
});

test('surfaces record their share of sunlight, and bodies shade away from the light', async () => {
  const { splitShader } = await import('../../games/stormlight/js/cascades.js');
  const { dominant } = await import('../../games/stormlight/js/ao.js');
  const fs = splitShader(litShader(THREE.ShaderLib.standard.fragmentShader, false), true);
  assert.ok(fs.indexOf('splitA =') < fs.indexOf('getDirectionalLightInfo( directionalLight') && fs.includes('gl_FragColor.a = -'));
  // light arriving from +x and above
  const g = { q: { lights: 0 }, lights: [], world: { probes: { at: (x, y, z, a, b) => [1 + 0.5 * a + 0.5 * b, 1 + 0.5 * a + 0.5 * b, 1 + 0.5 * a + 0.5 * b] } } };
  const d = dominant(g, 0, 1, 0); assert.ok(d[0] > 0.6 && d[1] > 0.6 && Math.abs(d[2]) < 1e-6 && d[3] > 0.9);
  const lamp = new THREE.PointLight(0xffffff, 20, 15); lamp.position.set(0, 1, -3);
  const e = dominant({ q: { lights: 1 }, lights: [lamp], world: { probes: { at: () => [0.2, 0.2, 0.2] } } }, 0, 1, 0);
  assert.ok(e[2] < -0.8 && e[1] >= 0.44, 'a low lamp still throws a bounded shadow');
});

test('the key lights faces from the side and never from behind', async () => {
  const { keyAzimuth, lightAt } = await import('../../games/stormlight/js/rig.js');
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  for (let f = -3; f <= 3; f += 0.3) for (let l = -3; l <= 3; l += 0.5) for (const side of [0, 0.8]) {
    const { az } = keyAzimuth(0.4, 0.4 + f, l, side), rel = Math.abs(wrap(az - 0.4));
    assert.ok(rel >= 0.49 && rel <= 1.76, `${f} ${l} ${rel}`);
  }
  // it follows the side the light comes from
  assert.ok(keyAzimuth(0, 0, 1.2, 0.8).az > 0 && keyAzimuth(0, 0, -1.2, 0.8).az < 0);
  const lamp = new THREE.PointLight(0xff8000, 200, 15); lamp.position.set(3, 2, 0);
  const g = { scene: new THREE.Scene(), hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight(0xffffff, 0), lightDir: new THREE.Vector3(0, 1, 0), q: { lights: 1 }, lights: [lamp] };
  const A = lightAt(g, null, 0, 1.5, 0); assert.ok(A.dir[0] > 0.9 && A.col[0] > A.col[2] && A.sun === 0);
});

test('layered ground has its scans and keeps the anchors painted floors rely on', async () => {
  const { existsSync, readdirSync } = await import('node:fs');
  const { LAY, groundSet } = await import('../../games/stormlight/js/ground.js');
  const { surface, setSurfaceTier } = await import('../../games/stormlight/js/surface.js');
  const dir = new URL('../../games/stormlight/assets/ground/', import.meta.url), has = n => existsSync(new URL(n + '.webp', dir));
  for (const f of readdirSync(dir)) {
    const n = f.replace('.webp', ''); if (n.startsWith('bed_') || n.startsWith('detail') || /_[nh]$/.test(n)) continue;
    assert.ok(LAY[n] && has(n + '_n') && has(n + '_h'), n);
    const [, , lay, loose] = LAY[n]; assert.ok(has('bed_' + lay) && has(`bed_${lay}2`) && (!loose || has(loose)), n);
  }
  assert.equal(await groundSet('ground', 'cracked', {}, { bake: 0, detail: 1 }, 4), null, 'low tiers keep the plain surface');
  assert.equal(await groundSet('flag', 'ground', {}, { bake: 2, detail: 2 }, 4), null);
  const t = new THREE.Texture(), bed = { L: { col: t, dat: t }, bed: t, bed2: t, S: 1024, all: [LAY.ground, LAY.cracked, LAY.grit], D: 0.04, loose: true, fill: 0.2, tint: [1, 1, 1], two: true, fine: 3 };
  for (const q of [{ pom: 24, pomRange: 26, pomShadow: 8, detail: 2 }, { pom: 0, pomRange: 0, pomShadow: 0, detail: 0 }]) {
    setSurfaceTier(q);
    const m = surface(t, null, { macro: true, ground: true, splat: t, h: t, depth: 0.04, tile: 5, bed });
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(sh);
    for (const a of ['vec3 wP = vW; float camD = length(vViewPosition);', 'float spl = gSpl;', 'float pool =', 'float ao = vao', 'reflectedLight.indirectSpecular *= 1.0 - uShut*0.6;']) assert.ok(sh.fragmentShader.includes(a), a);
    assert.match(sh.fragmentShader, /gSpl = smoothstep\(([^;]*)vSplat([^;]*);/);
    m.dispose();
  }
});
