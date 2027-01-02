// Exports the outdoor scene in the light baker's scene-description shape (light/api.md section 2).
export function exportBake(ctx, { bounds, cellM = 2, instances = true, maxInstances = 4000 } = {}) {
  const e = ctx.engine.env, s = ctx.sky?.state, L = ctx.land;
  const out = { kind: 'light-scene', v: 1, id: 'nature', indoor: false, materials: {}, meshes: [], instances: [], colliders: [] };
  out.sun = e.sunIntensity > 0 ? { dir: e.sunDir.toArray(), color: e.sunColor.toArray(), intensity: e.sunIntensity, angularRadius: 0.01 } : false;
  if (ctx.sky) {
    const d = {}; for (const [k, v] of Object.entries(ctx.sky.desc)) if (typeof v !== 'function' && !v?.isObject3D && k !== 'parent') d[k] = v;
    const img = ctx.sky.environment({ width: 128 });
    out.sky = { nature: d, data: { width: img.width, height: img.height, rgb: img.data }, intensity: 1 };
  } else out.sky = { zenith: e.sky.map(v => v / Math.PI), ground: e.ground.map(v => v / Math.PI) };
  if (L) {
    const b = bounds || L.bounds, nx = Math.max(2, Math.min(257, Math.round((b[2] - b[0]) / cellM) + 1)), nz = Math.max(2, Math.min(257, Math.round((b[3] - b[1]) / cellM) + 1));
    const pos = new Float32Array(nx * nz * 3), nrm = new Float32Array(nx * nz * 3), idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let lo = 1e9, hi = -1e9;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = b[0] + (b[2] - b[0]) * i / (nx - 1), z = b[1] + (b[3] - b[1]) * j / (nz - 1), y = L.heightAt(x, z), k = (j * nx + i) * 3, n = L.normalAt(x, z);
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; nrm[k] = n.x; nrm[k + 1] = n.y; nrm[k + 2] = n.z; lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    let q = 0; for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], q); q += 6; }
    const g = L.layers[0];
    out.materials.ground = { surface: g.id, family: 'terrain', avg: g.avg, color: g.avg, roughness: 0.9 };
    out.meshes.push({ id: 'terrain', pos, nrm, idx, material: 'ground', albedo: g.avg, lit: 'none' });
    out.bounds = [b[0], lo - 1, b[1], b[2], hi + 30, b[3]];
  }
  if (instances) {
    const by = new Map(); let n = 0;
    for (const S of ctx.scatters) for (const i of S._inst) {
      if (i.dead || i.set.cls === 'small' || n >= maxInstances) continue;
      if (bounds && (i.x < bounds[0] || i.z < bounds[1] || i.x > bounds[2] || i.z > bounds[3])) continue;
      const k = i.set.id + '#' + i.v; if (!by.has(k)) by.set(k, { nature: i.set.id, variant: i.v, id: i.set.id, matrices: [] });
      by.get(k).matrices.push(Array.from(i.m)); n++;
    }
    out.instances = [...by.values()];
    for (const S of ctx.scatters) for (const c of S.colliders) if (!bounds || (c.x > bounds[0] && c.z > bounds[1] && c.x < bounds[2] && c.z < bounds[3])) out.colliders.push({ type: 'cyl', c: [c.x, c.y + c.heightM / 2, c.z], r: c.radiusM, h: c.heightM });
  }
  if (s) out.env = { fog: { color: s.fog.color, density: s.fog.density } };
  return out;
}
