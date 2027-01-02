// What a quest set costs: draw calls and triangles per review camera, and the heaviest meshes.
//   node cost.mjs q-theatre [--variant v] [--q high] [--top 12]
import { args, serve, browser, page } from '../tools/lib.mjs';
const a = args(), srv = await serve(0), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}`, { size: '640x360' });
await p.waitForFunction(() => window.capture?.ready);
for (const id of a._) {
  const r = await p.evaluate(async ([id, variant, top]) => {
    const C = window.capture, t0 = performance.now();
    await C.stage({ set: id, stage: { variant }, cast: [], run() {} }); await C.V.R.ready?.(); await C.seek(0.3, 0.1);
    const ms = Math.round(performance.now() - t0), d = C.g.setDef, out = [];
    for (const c of d.shots || []) { C.g.cam.shot({ pos: c.slice(0, 3), look: c.slice(3, 6), fov: 55, aperture: 0 }); await C.step(1 / 30); await C.step(1 / 30); const s = C.info().stats; out.push(`${s.calls}/${Math.round(s.tris / 1000)}k`); }
    const by = new Map(); let all = 0;
    C.V.root.traverse(n => {
      if (!n.isMesh || !n.visible) return; const g = n.geometry, t = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (n.isInstancedMesh ? n.count : g.instanceCount && isFinite(g.instanceCount) ? g.instanceCount : 1);
      let o = n, name = ''; while (o && o !== C.V.root) { if (o.name && o.name !== 'geo') { name = o.name; break; } o = o.parent; }
      const k = `${name || n.parent?.name || '?'} ${n.material?.name || n.material?.type}${n.castShadow ? ' *' : ''}`; all += t; by.set(k, (by.get(k) || 0) + t);
    });
    const info = C.info();
    return { ms, out, all: Math.round(all / 1000), top: [...by].sort((x, y) => y[1] - x[1]).slice(0, top).map(([k, t]) => `${Math.round(t / 1000)}k ${k}`), kit: C.V.R.kit?.stats?.(), faults: [...info.faults, ...info.warnings] };
  }, [id, a.variant, +a.top || 12]);
  console.log(`${id}${a.variant ? ':' + a.variant : ''} ${a.q || 'high'} load ${r.ms}ms scene ${r.all}k  ${r.out.join(' ')}  slots ${r.kit?.used}/${r.kit?.slots} missed ${r.kit?.missed}`);
  if (!a.brief) console.log('  ' + r.top.join('\n  '));
  if (r.faults.length) console.log(r.faults);
}
await b.close(); srv.close();
