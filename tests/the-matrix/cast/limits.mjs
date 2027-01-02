// Measures what character shaders ask of the GPU and how much GPU memory a chapter's cast holds.
//   node tests/the-matrix/cast/limits.mjs [low|medium|high] [--gfx look]
import { open } from './shoot.mjs';

const q = process.argv[2] || 'low', gi = process.argv.indexOf('--gfx'), gfx = gi > 0 ? process.argv[gi + 1] : 'dojo';
const IDS = ['neo:coat', 'trinity:coat', 'morpheus:captive', 'smith', 'oracle', 'priestess', 'apoc', 'switch', 'cypher:coat', 'mouse:coat', 'tank:burned', 'cop', 'cop:tactical', 'civilian:old', 'civilianf:casual', 'soldier', 'guard', 'reddress'];
const S = await open({ size: '640x480', q, gfx: gfx === 'none' ? '' : gfx });
const out = await S.page.evaluate(async ids => {
  const V = window.V, r = V.renderer, gl = r.getContext();
  // tally texture and buffer storage as it is allocated
  const bpp = f => ({ [gl.RGBA8]: 4, [gl.SRGB8_ALPHA8]: 4, [gl.RGBA16F]: 8, [gl.RGBA32F]: 16, [gl.R8]: 1, [gl.RG8]: 2, [gl.RGB8]: 4 })[f] || 4;
  let on = false; const live = new Map(); let cur = {}; let unit = 0; let buf = {};
  const wrap = (n, f) => { const o = gl[n].bind(gl); gl[n] = (...a) => { f(...a); return o(...a); }; };
  wrap('activeTexture', u => { unit = u; });
  wrap('bindTexture', (t, x) => { cur[unit + ':' + t] = x; });
  const put = (k, n) => { if (k && on) live.set(k, n); };
  wrap('texStorage2D', (t, l, f, w, h) => put(cur[unit + ':' + t], w * h * bpp(f) * (l > 1 ? 4 / 3 : 1)));
  wrap('texStorage3D', (t, l, f, w, h, d) => put(cur[unit + ':' + t], w * h * d * bpp(f) * (l > 1 ? 4 / 3 : 1)));
  wrap('texImage2D', (...a) => { if (a[1] === 0 && a.length >= 8) put(cur[unit + ':' + a[0]], a[3] * a[4] * bpp(a[2])); });
  wrap('deleteTexture', x => live.delete(x));
  wrap('bindBuffer', (t, b) => { buf[t] = b; });
  const bufs = new Map();
  wrap('bufferData', (t, d) => { if (on) bufs.set(buf[t], typeof d === 'number' ? d : d.byteLength); });
  wrap('deleteBuffer', b => bufs.delete(b));
  const sum = m => [...m.values()].reduce((a, b) => a + b, 0) / 2 ** 20;

  V.render(2);
  const before = new Set(r.info.programs);
  on = true;
  await V.show(ids, { gap: 0.3, dist: 8, hero: false });
  for (const f of V.figs.slice(0, 2)) f.update(1 / 60, { dist: 1 });
  await V.cast.ready();
  V.cam('full', 0.2, -1, 0.6); V.render(2);
  const held = { tex: sum(live), buf: sum(bufs), figures: V.figs.length };
  for (const f of V.figs) f.setEffect('wet', 0.5);
  const c = V.cast.crowd(20, { kind: 'business', area: [-3, -3, 3, 3] }); V.scene.add(c.object);
  V.figs[0].attach('handR', V.cast.prop('glass_drink'));
  V.render(2);
  const progs = [];
  for (const p of r.info.programs) {
    if (before.has(p) || !p.cacheKey.includes('cast')) continue;
    const P = p.program; let samplers = 0, uni = 0;
    const n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS);
    const SAMP = new Set([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_3D, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW, gl.SAMPLER_CUBE_SHADOW, gl.INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_2D, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(P, i); if (SAMP.has(u.type)) samplers += u.size; else uni += u.size * (u.type === gl.FLOAT_MAT4 ? 4 : u.type === gl.FLOAT_MAT3 ? 3 : 1); }
    progs.push({ name: p.cacheKey.match(/cast[^|]*/)[0], samplers, uniforms: uni, attribs: gl.getProgramParameter(P, gl.ACTIVE_ATTRIBUTES) });
  }
  let bones = 0, tris = 0; for (const f of V.figs) { bones = Math.max(bones, f.S.skel.bones.length); for (const m of f.meshes) if (m.visible) tris += Math.min(m.geometry.index.count, m.geometry.drawRange.count) / 3; }
  c.dispose(); V.clear(); V.cast.trim(); V.render(2);
  const after = { tex: sum(live), buf: sum(bufs) };
  const worst = {}; for (const p of progs) for (const k of ['samplers', 'uniforms', 'attribs']) if (!worst[k] || p[k] > worst[k][0]) worst[k] = [p[k], p.name];
  return { held, after, programs: progs.length, worst, bones, trisPerFigure: Math.round(tris / ids.length) };
}, IDS);
console.log(q, gfx, JSON.stringify(out, null, 1));
if (S.errors.length) console.log(S.errors.length, 'errors');
await S.close();
