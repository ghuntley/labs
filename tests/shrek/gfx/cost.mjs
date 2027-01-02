// Where load time and draw cost go.
// node tests/shrek/gfx/cost.mjs look-swamp [--q high] [--cam 2.5,2.6,-9,0,2.2,6,55] [--variant night]
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const A = {}, av = process.argv.slice(2);
for (let i = 1; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
page.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 600)); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q || 'high'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
const out = await page.evaluate(async ([set, A]) => {
  const T = window.__TRAILER__, V = T.V, R = V.R, gl = R.renderer.getContext(), ms = {}, px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const wrap = (o, k, name = k) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(), done = () => { ms[name] = (ms[name] || 0) + performance.now() - t; }; const r = f.apply(this, a); if (r?.then) return r.finally(done); done(); return r; }; };
  wrap(V.nature, 'dress'); wrap(R, 'endSet'); wrap(R.gi, 'voxelise'); wrap(R.gi, 'bake'); wrap(R.lib, 'prepare'); wrap(R.sky, 'bake', 'sky');
  const slow = new Map(), lg = gl.getProgramInfoLog.bind(gl); gl.getProgramInfoLog = p => { const t = performance.now(), r = lg(p); slow.set(p, performance.now() - t); return r; };
  wrap(gl, 'getProgramParameter', 'shaderLink'); wrap(gl, 'getShaderParameter', 'shaderCompile'); wrap(gl, 'getProgramInfoLog', 'shaderLog'); wrap(gl, 'linkProgram', 'link');
  const render = R.render; R.render = f => { const t = performance.now(); render(f); sync(); ms.render = (ms.render || 0) + performance.now() - t; };
  const t = performance.now(); await T.sandbox(set, { variant: A.variant || '', cast: A.cast ?? 'shrek,donkey' }); ms.load = performance.now() - t;
  if (A.cam) { const c = A.cam.split(',').map(Number); T.camera(c.slice(0, 3), c.slice(3, 6), c[6] || 55); }
  await T.skip(.3); V.cuts = -1; await T.step(1 / 60, 1); sync();
  const t2 = performance.now(); await T.step(1 / 60, 2); sync(); ms.frame = (performance.now() - t2) / 2;
  // draws per group and pass
  const by = {}, direct = R.renderer.renderBufferDirect, info = R.renderer.info.render;
  const group = o => { const path = []; for (let n = o; n && n !== R.scene; n = n.parent) path.unshift(n); if (path[0] !== V.root) return o.isSkinnedMesh || path[0]?.children?.length ? 'cast/fx' : (o.name || 'other'); const i = path[1]?.name === 'nature' ? 2 : 1; return (i === 2 ? '' : 'set:') + (path[i]?.name || path[i]?.type || '?').replace(/[.:].*|\d+$/, ''); };
  R.renderer.renderBufferDirect = function (cam, sc, g, m, o, grp) {
    const a = info.triangles; direct.call(this, cam, sc, g, m, o, grp);
    const sh = m.isMeshDepthMaterial || m.isMeshDistanceMaterial; if (sc !== R.scene && !sh) return;
    const k = group(o), p = sh ? 1 : cam === R.camera ? 0 : 2, e = (by[k] ||= [0, 0, 0, 0, 0, 0]);
    e[p * 2]++; e[p * 2 + 1] += info.triangles - a;
  };
  V.cuts = -1; await T.step(1 / 60, 1); R.renderer.renderBufferDirect = direct;
  const key = p => p.type + ' ' + (p.cacheKey.match(/g\d\|.*\|[01]$/)?.[0] || p.name).replace('onBeforeCompile(){}', '');
  const compile = [...slow].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([p, t]) => { const q = R.renderer.info.programs.find(q => q.program === p); return `${Math.round(t)}ms ${q ? key(q) : '?'}`; });
  return { ms, compile, stats: R.stats(), by, flora: V.dressed?.grove?.stats().slice(0, 14), progs: A.progs ? compile : undefined };
}, [av[0], A]);
console.log(Object.entries(out.ms).map(([k, v]) => `${k} ${Math.round(v)}ms`).join('  '));
console.log(JSON.stringify(out.stats));
console.log('group'.padEnd(22), 'main calls/ktri   shadow        reflect');
for (const [k, e] of Object.entries(out.by).sort((a, b) => b[1][1] + b[1][3] - a[1][1] - a[1][3])) console.log(k.slice(0, 22).padEnd(22), [0, 2, 4].map(i => `${e[i]}/${Math.round(e[i + 1] / 1000)}`.padEnd(14)).join(''));
if (out.flora) console.log(out.flora.map(([k, v]) => `${k}:${Math.round(v / 1000)}k`).join(' '));
if (out.progs) console.log(out.progs.join('\n'));
await browser.close(); srv.close();
