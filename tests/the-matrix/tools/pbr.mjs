// Reports how the visible surfaces of each set are shaded.
//   node tests/the-matrix/tools/pbr.mjs [act|set,...] [--q medium] [--json out.json]
// Casts rays from a set's anchors and sorts what they hit:
//   lib      shared PBR library material
//   pom      standard material marked userData.pom (height in the normal map's blue channel)
//   full     standard material with normal and roughness maps
//   normal   standard material with a normal map only
//   rough    standard material with a roughness or metalness map only
//   hooked   standard material extended in its shader
//   color    standard material with a colour map and constant roughness
//   flat     standard material without maps
//   emissive self-lit standard material
//   legacy   Lambert, Phong, Toon or Matcap
//   unlit    MeshBasicMaterial
//   shader   custom ShaderMaterial outside the renderer's lighting
// With relief installed it also reports the share drawn with parallax relief, finish and scattering.
import { createRequire } from 'node:module';
import { writeFileSync, existsSync } from 'node:fs';
import { serve } from './serve.mjs';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
if (!pw) { console.error('playwright-core missing: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av.splice(i, 2)[1]; };
const q = opt('q', 'medium'), out = opt('json'), which = av[0] || 'all';
const srv = await serve(0);
const gl = existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader'];
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--ignore-gpu-blocklist', ...gl] });
let page, n = 0;
async function open() {
  await page?.close(); page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${q}`);
  await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
}

async function survey([id, variant]) {
  const T = window.__TRAILER__, V = T.V, THREE = V.THREE;
  await T.sandbox(id, { variant }); await T.skip(0.5, 0.1);
  const X = V.R.ext || {}, fx = { relief: 0, finish: 0, sss: 0, cut: 0 };
  const def = T.app.g.setDef, root = V.root; root.updateMatrixWorld(true);
  const hook = m => String(m.customProgramCacheKey?.() || '').split('|mx')[0];
  const kind = m => {
    if (m.userData?.mx) return 'lib';
    if (m.isMeshStandardMaterial) {
      if (m.emissiveIntensity > 0.5 && m.emissive.r + m.emissive.g + m.emissive.b > 0.5) return 'emissive';
      if (m.userData.pom && m.normalMap) return 'pom';
      const nm = m.normalMap || m.bumpMap, rm = m.roughnessMap || m.metalnessMap;
      if (nm && rm) return 'full'; if (nm) return 'normal'; if (rm) return 'rough';
      if (hook(m) && !/^onBeforeCompile/.test(hook(m))) return 'hooked';
      return m.map ? 'color' : 'flat';
    }
    if (m.isMeshBasicMaterial) return 'unlit';
    return m.isShaderMaterial ? 'shader' : 'legacy';
  };
  const meshes = [];
  root.traverseVisible(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.userData.fx) return;
    const m = [].concat(o.material)[0];
    if (m?.visible && m.colorWrite && !m.transparent && m.blending === THREE.NormalBlending && m.side !== THREE.BackSide) meshes.push(o);
  });
  const all = Object.values(def.anchors || {}).filter(Array.isArray), step = Math.max(1, Math.floor(all.length / 6));
  const rc = new THREE.Raycaster(), by = {}, ex = {}; rc.near = 0.05; rc.far = 100;
  let hits = 0;
  for (let a = 0, k = 0; a < all.length && k < 6; a += step, k++) for (let i = 0; i < 48; i++) {
    const y = -0.8 + 1.5 * ((i * 0.618) % 1), th = i * 2.4, s = Math.sqrt(1 - y * y), p = all[a];
    rc.ray.origin.set(p[0], p[1] + 1.6, p[2]); rc.ray.direction.set(Math.cos(th) * s, y, Math.sin(th) * s);
    let h; try { h = rc.intersectObjects(meshes, false)[0]; } catch { continue; }
    if (!h) continue;
    const o = h.object, m = Array.isArray(o.material) ? o.material[h.face.materialIndex] : o.material, c = kind(m);
    by[c] = (by[c] || 0) + 1; hits++;
    const P = X.info?.(m), F = X.finish?.(m);
    if (P) fx.relief++; if (F && (F.imperfect > 0 || F.weather > 0 || F.wear > 0)) fx.finish++; if (F?.sss > 0) fx.sss++; if (X.geometry?.(o)?.clipping) fx.cut++;
    if (c === 'lib' || c === 'pom' || c === 'full' || c === 'emissive') continue;
    const key = `${c}:${m.name || o.name || o.parent?.name || '?'}${c === 'hooked' ? `[${hook(m).slice(0, 30)}]` : ''}`;
    ex[key] = (ex[key] || 0) + 1;
  }
  const st = X.stats?.(); if (st?.set?.off) fx.finish = 0;
  return { hits, by, fx: X.info ? fx : null, ms: st?.ms, top: Object.entries(ex).sort((a, b) => b[1] - a[1]).slice(0, 8) };
}

const share = (by, hits) => Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(100 * v / hits)}%`).join(', ');
const extra = r => (r.fx && r.hits ? ' | ' + Object.entries(r.fx).map(([k, v]) => `${k} ${Math.round(100 * v / r.hits)}%`).join(', ') + (r.ms ? ` (${r.ms} ms)` : '') : '');
await open();
const sets = await page.evaluate(async () => {
  const r = [];
  for (const act of ['awakening', 'training', 'betrayal', 'rescue', 'finale']) { const m = await import(`./acts/${act}/index.js`); for (const id in m.sets) r.push([act, id]); }
  return r;
});
const res = [], sum = {};
const want = which.split(',');
for (const w of want) if (w.includes(':')) { const [id] = w.split(':'); const s = sets.find(s => s[1] === id); if (s) sets.push([s[0], w]); }
for (const [act, key] of sets) {
  if (which !== 'all' && !want.includes(act) && !want.includes(key)) continue;
  if (++n % 8 === 0) await open();
  try {
    const [id, variant = ''] = key.split(':'), r = await page.evaluate(survey, [id, variant]);
    res.push({ act, set: key, ...r });
    const S = sum[act] ||= { hits: 0, by: {} }; S.hits += r.hits; for (const k in r.by) S.by[k] = (S.by[k] || 0) + r.by[k];
    if (r.fx) { S.fx ||= {}; for (const k in r.fx) S.fx[k] = (S.fx[k] || 0) + r.fx[k]; }
    console.log(`${act} ${key}: ${share(r.by, r.hits) || 'nothing hit'}${extra(r)}${r.top.length ? '\n    ' + r.top.map(([k, v]) => `${k}=${v}`).join(' ') : ''}`);
  } catch (e) { console.log(act, key, 'FAIL', String(e.message).slice(0, 200)); await open(); }
}
for (const act in sum) console.log(`TOTAL ${act}: ${share(sum[act].by, sum[act].hits)}${extra(sum[act])}`);
if (out) writeFileSync(out, JSON.stringify(res, null, 1));
await browser.close(); srv.close(); process.exit(0);
