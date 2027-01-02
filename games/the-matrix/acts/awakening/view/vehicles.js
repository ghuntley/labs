import { THREE, asset, own, halo, beam, pool, flashK } from './kit.js';

// Returns make(type) -> Group with userData.tick(t, on).
export async function garage(ctx) {
  const src = await ctx.R.loadModel(asset('vehicles.glb'));
  let n = 0;
  return (type, o = {}) => {
    const g = new THREE.Group(), m = (src.getObjectByName(type) || src.getObjectByName('sedan')).clone(true); m.position.set(0, 0, 0); g.add(m);
    const ph = (n++) * 0.37, lit = o.lit ?? true, fx = [];
    const front = { truck: [1.02, 1.3, 4.6], bike: [0, 0.9, 0.75], lincoln: [0.7, 0.72, 2.85], bus: [0.9, 0.9, 5.55] }[type] || [0.58, 0.66, 2.55];
    const back = { truck: [1, 1.2, -4.7], bike: [0, 0.95, -1], lincoln: [0.8, 0.72, -2.85], bus: [1, 1, -5.55] }[type] || [0.58, 0.78, -2.55];
    if (lit) for (const s of type === 'bike' ? [0] : [-1, 1]) {
      const big = type === 'truck' ? 1.8 : 1;
      const h = halo(0xfff0d8, 1.3 * big, 0.8, [s * front[0], front[1], front[2] + 0.1]); g.add(h); fx.push(h);
      if (o.beams && ctx.q.detail > 0) { const b = beam(0xdfeaf0, 16 * big, 0.12 * big, 2.6 * big, 0.22); b.position.set(s * front[0], front[1], front[2]); b.rotation.x = 0.06; g.add(b); fx.push(b); }
      const t = halo(0xff2010, 0.8, 0.7, [s * back[0], back[1], back[2] - 0.05]); g.add(t); fx.push(t);
    }
    if (lit && o.beams) { const p = pool(0xfff0d8, 5, 12, 0.25, [0, 0.03, front[2] + 6]); g.add(p); fx.push(p); const r = pool(0xff2010, 3.5, 4, 0.3, [0, 0.03, back[2] - 1.5]); g.add(r); fx.push(r); }
    if (!lit) for (const re of [/headlamp/, /taillamp/]) own(m, re).emissiveIntensity = 0.1;
    g.userData.lights = on => { for (const f of fx) f.visible = on; };
    if (type === 'police' && lit) {
      const r = own(m, /bar_r/), b = own(m, /bar_b/), hr = halo(0xff2010, 3, 0.8, [-0.35, 1.6, -0.2]), hb = halo(0x2050ff, 3, 0.8, [0.35, 1.6, -0.2]);
      const pr = pool(0xff2010, 9, 9, 0.3, [-2.5, 0.04, 0]), pb = pool(0x2050ff, 9, 9, 0.3, [2.5, 0.04, 0]); g.add(hr, hb, pr, pb);
      g.userData.tick = t => { const k = flashK(ctx), u = (t * 1.6 + ph) % 1, a = u < 0.5 ? 1 : 0.1, c = 1.1 - a, A = 0.5 + (a - 0.5) * k, C = 0.5 + (c - 0.5) * k; r.emissiveIntensity = 6 * A; b.emissiveIntensity = 6 * C; hr.material.opacity = 0.8 * A; hb.material.opacity = 0.8 * C; pr.material.opacity = 0.3 * A; pb.material.opacity = 0.3 * C; };
    }
    if (type === 'truck') { const h = halo(0xffa020, 2.5, 0.8, [0, 3.15, 2.8]); g.add(h); g.userData.tick = t => { h.material.opacity = 0.4 + 0.4 * Math.sin(t * 9) * flashK(ctx); }; g.userData.glare = k => { for (const f of fx) if (f.isSprite && f.position.z > 0) f.scale.setScalar(2.3 + k * 8); }; }
    if (type === 'lincoln') {
      g.userData.door = m.getObjectByName('lincoln_door'); const d = own(m, /glow_dome/); d.emissiveIntensity = 0;
      const dh = halo(0xffd9a0, 0.6, 0, [0, 1.36, -0.35]); g.add(dh); g.userData.dome = k => { d.emissiveIntensity = 3 * k; dh.material.opacity = 0.5 * k; };
    }
    return g;
  };
}
