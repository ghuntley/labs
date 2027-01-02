// Every solid surface in the world is physically based.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { headlessView } from './headless.mjs';
import { SCENES } from '../../games/three-body-problem/js/campaign.js';
import { Game } from '../../games/three-body-problem/js/sim.js';

const asset = f => new URL(`../../games/three-body-problem/assets/${f}`, import.meta.url);

test('every surface and character ships normal and roughness maps', async () => {
  await headlessView('low');
  const { SURF } = await import('../../games/three-body-problem/js/gfx/mats.js');
  for (const n of Object.keys(SURF)) { assert.ok(existsSync(asset(`mat/${n}.webp`)), n); assert.ok(existsSync(asset(`mat/${n}_n.webp`)), n); }
  for (const f of readdirSync(asset('cast/')).filter(f => f.endsWith('.bin'))) assert.ok(existsSync(asset(`cast/${f.replace('.bin', '_n.webp')}`)), f);
  for (const f of ['detail_n', 'detail_a']) assert.ok(existsSync(asset(`mat/${f}.webp`)), f);
});

test('sets, props and people are lit through a PBR material', async () => {
  const { view, THREE } = await headlessView('low');
  const { texOpts } = await import('../../games/three-body-problem/js/gfx/assets.js'); texOpts.max = 512;
  const seen = new Set();
  for (const key of ['redcoast2/monitor', 'shooter/lab', 'kingwen/waste', 'bugs/highway', 'copernicus/gothic']) {
    const s = SCENES.find(s => s.key === key), S = await view.enter(s), g = new Game(s, S.L); view.bind(g); g.step(1 / 60); view.render(0.1);
    let lit = 0, mapped = 0;
    S.group.traverse(o => {
      if (!o.isMesh || o === S.sea || o.name === 'shafts' || o.name === 'fx') return;
      const m = o.material;
      // only light sources and glowing screens are unlit
      if (m.isMeshBasicMaterial) { assert.ok(m.color.r > 1 || o.name.startsWith('glow'), `${key}: unlit surface`); return; }
      assert.ok(m.isMeshStandardMaterial, `${key}: ${m.type}`); lit++;
      if (m.normalMap) mapped++;
      const k = m.customProgramCacheKey(); if (seen.has(k)) return; seen.add(k);
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(sh);
      assert.ok(sh.fragmentShader.includes('lights_physical_fragment'), k);
      if (o.geometry.attributes.aSurf) {
        assert.ok(sh.fragmentShader.includes('metalnessFactor = vS.y') && sh.uniforms.tDetail);
        const a = o.geometry.attributes.aSurf.array; for (let i = 0; i < a.length; i += 4) assert.ok(a[i] >= 0 && a[i] <= 1 && a[i + 1] >= 0 && a[i + 1] <= 1);
      }
    });
    assert.ok(lit > 5 && mapped > 0, `${key}: ${lit} lit, ${mapped} mapped`);
  }
});

const J = '../../games/three-body-problem/js/';
const compile = (THREE, m) => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(sh); return sh; };

test('every surface has relief and every mood a photographed light', async () => {
  const { SURF } = await import(J + 'gfx/mats.js'), { RELIEF } = await import(J + 'gfx/relief.js');
  const { MOODS } = await import(J + 'gfx/sky.js'), { ENV_OF, envGain } = await import(J + 'gfx/hdri.js'), { ENV } = await import(J + 'gfx/envindex.js');
  for (const n of Object.keys(SURF)) { assert.ok(existsSync(asset(`mat/${n}_h.webp`)), n); assert.ok(RELIEF[n][0] > 0, n); }
  assert.ok(existsSync(asset('mat/wear.webp')));
  for (const [n, M] of Object.entries(MOODS)) {
    const e = ENV_OF[n]; assert.ok(e && ENV[e] && existsSync(asset(`env/${e}.webp`)), n);
    for (const g of envGain({ ...ENV[e], sky: !M.inside }, M).toArray()) assert.ok(Number.isFinite(g) && g >= 0, n);
  }
});

test('only free outer edges are bevelled and carved', async () => {
  const THREE = await import(J + 'gfx/three.js'), { Kit } = await import(J + 'gfx/kit.js'), { FAR } = await import(J + 'gfx/edges.js');
  const k = new Kit(); k.bevel = 2;
  k.floor('concrete', 0xffffff, 0, 0, 0, 20, 20);
  k.box('satin', 0x888888, 0, 0, 0, 1, 1, 1); // alone on the floor
  k.box('satin', 0x888888, 5, 0, 0, 1, 1, 1); k.box('satin', 0x888888, 6, 0, 0, 1, 1, 1); // side by side
  k.box('satin', 0x888888, -5, 2, 0, 1, 1, 1, { ry: 0.5, skip: '' }); // hanging free
  const count = b => b.open.reduce((a, c) => a + c, 0);
  const g = k.build();
  assert.deepEqual(k.built.map(count), [8, 5, 5, 12]);
  const mesh = g.children.find(m => m.name === 'satin'), P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, E = mesh.geometry.attributes.aEdge, I = mesh.geometry.index;
  assert.ok(P.count > 4 * 22, 'bevels add geometry');
  let near = 0; for (let i = 0; i < E.array.length; i++) if (E.array[i] < FAR) near++;
  assert.ok(near > 0);
  // every triangle faces the way its normals point
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < I.count; i += 3) {
    const [i0, i1, i2] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1).sub(a); c.fromBufferAttribute(P, i2).sub(a);
    n.set(0, 0, 0); for (const j of [i0, i1, i2]) n.add(new THREE.Vector3().fromBufferAttribute(N, j));
    assert.ok(b.cross(c).dot(n) > 0, `winding of triangle ${i / 3}`);
  }
});

test('relief, wear and light scale down for phones', async () => {
  const THREE = await import(J + 'gfx/three.js'), { QUALITY, HANDHELD } = await import(J + 'gfx/renderer.js');
  const { TIERS, surface, LOOK } = await import(J + 'gfx/relief.js'), { Post } = await import(J + 'gfx/post.js');
  const at = t => { LOOK.tier = t; return surface({ name: 'brick', mapped: true }); };
  const hi = at(QUALITY.high.look), mid = at(HANDHELD.look), lo = at(QUALITY.low.look), min = at(QUALITY.min.look);
  assert.ok(hi.pom && hi.carve && hi.shade && hi.pre.includes('discard'));
  assert.ok(mid.pom && mid.carve && !mid.shade && lo.pom && !lo.shade && !min.pom);
  assert.ok(TIERS[HANDHELD.look].steps < TIERS[QUALITY.medium.look].steps && TIERS[QUALITY.low.look].steps < TIERS[HANDHELD.look].steps);
  for (const s of [hi, mid, lo]) assert.ok(s.post.includes('gWorn') && s.post.includes('gDirt'));
  const post = new Post({}, QUALITY.high);
  assert.ok(post.comp.fragmentShader.includes('aces(c)') && post.comp.defines.DOF && post.comp.defines.BLOOM && post.comp.defines.AO && post.comp.defines.RAYS);
  assert.ok(post.ao.fragmentShader.includes('uKeyV.xyz') && post.rays.fragmentShader.includes('uShadowM'));
  assert.ok(THREE.ShaderChunk.fog_fragment.includes('fogFactor'));
  post.dispose();
});

test('sets are dressed and lit without touching where people walk', async () => {
  const { view, THREE } = await headlessView('high');
  const { texOpts } = await import(J + 'gfx/assets.js'); texOpts.max = 1024; texOpts.detail = true;
  const { U, setLook } = await import(J + 'gfx/mats.js'); setLook(3);
  const { buildSet } = await import(J + 'world/sets.js'), { dress } = await import(J + 'world/dress.js');
  for (const key of ['redcoast3/archive', 'rebels/canteen', 'redcoast1/peak', 'redcoast5/library', 'kingwen/hall']) {
    const s = SCENES.find(s => s.key === key), S = await view.enter(s), g = new Game(s, S.L); view.bind(g); g.step(1 / 60); view.render(0.1);
    const raw = buildSet(s, view.R), before = JSON.stringify([raw.L.solids, raw.L.zones.length, raw.props.length]); dress(raw);
    assert.equal(JSON.stringify([raw.L.solids, raw.L.zones.length, raw.props.length]), before, key);
    assert.ok(view.R.sky.material.uniforms.uEnv.value.y > 0, `${key}: image-based light`);
    assert.ok(U.uOccP.value.x > 0 && U.uOccP.value.y > 0, `${key}: bounce and occlusion`);
    if ([...view.actors.values()].some(a => a.root.visible)) assert.ok(view.contact.n > 0, `${key}: contact shadows`);
    let carved = 0, scatter = 0;
    S.group.traverse(o => {
      if (!o.isMesh || !o.material.isMeshStandardMaterial) return;
      const f = compile(THREE, o.material).fragmentShader;
      assert.ok(!/\$\{|undefined/.test(f.replace(/\/\/.*/g, '')), `${key}: ${o.name}`);
      if (f.includes('reliefAt') && f.includes('discard')) carved++;
      if (f.includes('gSss = vec4')) scatter++;
    });
    assert.ok(scatter > 0, key);
    assert.ok(carved > 0, `${key}: silhouette relief`);
    if (key === 'rebels/canteen' || key === 'redcoast5/library') assert.ok(S.group.getObjectByName('shafts'), `${key}: light shafts`);
    assert.ok(S.group.children.some(m => m.name === 'marks'), `${key}: decals`);
  }
});

test('every set builds with full detail', async () => {
  const { view, missing } = await headlessView('high');
  const { U } = await import(J + 'gfx/mats.js'), { envFor } = await import(J + 'gfx/hdri.js');
  const seen = new Set();
  for (const s of SCENES) {
    if (seen.has(s.set)) continue; seen.add(s.set);
    const S = await view.enter(s);
    assert.ok(view.R.sky.material.uniforms.uEnv.value.y > 0 && envFor(S.mood, S.over), s.key);
    assert.ok(Number.isFinite(U.uOccP.value.x + U.uBounce.value.x + U.uAgeW.value.x), s.key);
    S.group.traverse(o => {
      const a = o.geometry?.attributes; if (!a?.aForm) return;
      assert.equal(a.aForm.count, a.position.count, `${s.key} ${o.name}`); assert.equal(a.aEdge.count, a.position.count, `${s.key} ${o.name}`);
      for (const v of a.position.array) if (!Number.isFinite(v)) assert.fail(`${s.key} ${o.name}: broken vertex`);
    });
  }
  assert.deepEqual([...missing], []);
});
