// What the cast costs in crowded scenes of the real game.
// Q=low node tests/dark-city/cast/cost.mjs [chapter:scene:beat ...]
// For each scene: figures alive, draw calls and triangles the cast adds (the frame with and without them),
// CPU time spent updating figures, and the texture and geometry memory they hold.
// drawMs is only indicative on a software renderer. Run it in a checkout with the other subsystems pulled in (tests/dark-city/tools/pull.sh).
import { launch, serve, open } from '../tools/browser.mjs';
const specs = process.argv.slice(2);
if (!specs.length) specs.push('midnight:1:0', 'imprint:2:0', 'limbo:0:0', 'subway:0:0', 'dawn:4:0', 'goodwins:1:0');
const [w, h] = (process.env.SIZE || '960x540').split('x').map(Number);
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'low'}`, { w, h });
p.setDefaultTimeout(400000);
await p.waitForFunction(() => window.__TRAILER__);
const rows = [];
for (const spec of specs) {
  const [ch, si, beat] = spec.split(':');
  rows.push(await p.evaluate(async ([ch, si, beat]) => {
    const A = window.__TRAILER__, R = A.R, r = R.renderer, gl = r.getContext();
    const t0 = performance.now();
    await A.scene(ch, si, { beat, mute: true, idle: true });
    const loadMs = performance.now() - t0;
    const render = R.render; let last = null;
    R.render = (f) => { last = f; };
    for (let i = 0; i < 45; i++) A.step(1 / 30);
    await new Promise((ok) => setTimeout(ok, 500));
    A.step(1 / 30);
    const figs = []; R.scene.traverse((o) => { if (o.userData.figure) figs.push(o.userData.figure); });
    const live = figs.filter((f) => f.root.visible);
    // CPU: every figure's own update, as in play
    const cap = R.capture; R.capture = false;
    for (let i = 0; i < 20; i++) for (const f of live) f.update(1 / 60, f.state);
    const c0 = performance.now(); const N = 120;
    for (let i = 0; i < N; i++) for (const f of live) f.update(1 / 60, f.state);
    const cpuMs = (performance.now() - c0) / N; R.capture = cap;
    const px = new Uint8Array(4);
    const frame = () => { r.info.reset(); const a = performance.now(); render.call(R, { ...last, dt: 1 / 60 }); const calls = r.info.render.calls, tris = r.info.render.triangles; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return { calls, tris, ms: performance.now() - a }; };
    const best = () => { frame(); let m = frame(); for (let i = 0; i < 3; i++) { const f = frame(); m = { calls: Math.max(m.calls, f.calls), tris: Math.max(m.tris, f.tris), ms: Math.min(m.ms, f.ms) }; } return m; };
    const on = best(); for (const f of live) f.root.visible = false; const off = best(); for (const f of live) f.root.visible = true;
    R.render = render;
    // memory held by the cast
    const tex = new Set(), buf = new Set(); let tb = 0, gb = 0, own = 0, lo = 0;
    const addT = (t) => { if (!t?.isTexture || tex.has(t)) return; tex.add(t); const i = t.image || t.source?.data; if (i?.width) tb += i.width * i.height * 4 * (t.generateMipmaps ? 4 / 3 : 1); };
    const cast = figs[0]?.cast;
    if (cast) { addT(cast.atlas?.a); addT(cast.atlas?.b); addT(cast.weave); for (const v of cast.kit.cache.values()) { const x = await v; addT(x); addT(x?.map); addT(x?.nrm); } }
    for (const f of figs) for (const m of f.meshes) {
      const g = m.geometry; for (const a of [...Object.values(g.attributes), g.index]) if (a && !buf.has(a.array)) { buf.add(a.array); gb += a.array.byteLength; }
      if (f.root.visible) own += Math.min(g.drawRange.count, g.index.count) / 3;
    }
    for (const f of live) if (f.lod || f.asset.shared) lo++;
    return { scene: `${ch}:${si}`, figs: live.length, crowd: live.filter((f) => f.asset.shared).length, lowDetail: lo,
      calls: on.calls - off.calls, callsAll: on.calls, kTris: Math.round((on.tris - off.tris) / 1000), kTrisAll: Math.round(on.tris / 1000), kTrisScene: Math.round(own / 1000),
      cpuMs: +cpuMs.toFixed(2), drawMs: Math.round(on.ms - off.ms), drawAllMs: Math.round(on.ms), texMB: Math.round(tb / 1e6), geoMB: Math.round(gb / 1e6),
      atlas: cast?.atlas ? +cast.atlas.fill().toFixed(2) : 0, loadS: +(loadMs / 1000).toFixed(1) };
  }, [ch, +si || 0, +beat || 0]));
  console.log(JSON.stringify(rows.at(-1)));
}
console.table(rows);
await b.close(); s.stop();
