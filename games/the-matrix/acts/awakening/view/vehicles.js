import { THREE, model, own, halo, beam, pools, flashK, glows, gain, meshes, lean } from './kit.js';

// Returns make(type, {lit, beams, shadow}) -> Group with userData.tick(t). make.src is the template root.
export async function garage(ctx) {
  const src = await model(ctx.R, 'vehicles', { scale: 1.6, detail: 0.7, finish: { imperfect: 0.4, weather: 0.2, wear: 0.1 } });
  let n = 0;
  const G = () => gain(ctx.R), cheap = lean(ctx.q);
  const dimmed = new Map();
  const dim = (m, re) => { for (const o of meshes(m, re)) { let d = dimmed.get(o.material); if (!d) { d = o.material.clone(); d.emissiveIntensity = 0.1; dimmed.set(o.material, d); } o.material = d; } };
  const make = (type, o = {}) => {
    const g = new THREE.Group(), m = (src.getObjectByName(type) || src.getObjectByName('sedan')).clone(true); m.position.set(0, 0, 0); g.add(m);
    const ph = (n++) * 0.37, lit = o.lit ?? true, fx = [];
    // Only the body casts shadows.
    const ms = meshes(m).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
    ms.forEach((k, i) => { k.castShadow = o.shadow !== false && i < (o.shadow === 'all' ? 99 : 1) && !/^glow/.test(k.material.name) && !k.material.transparent; });
    const front = { truck: [1.02, 1.3, 4.6], bike: [0, 0.9, 0.75], lincoln: [0.7, 0.72, 2.85], bus: [0.9, 0.9, 5.55] }[type] || [0.58, 0.66, 2.55];
    const back = { truck: [1, 1.2, -4.7], bike: [0, 0.95, -1], lincoln: [0.8, 0.72, -2.85], bus: [1, 1, -5.55] }[type] || [0.58, 0.78, -2.55];
    const big = type === 'truck' ? 1.8 : 1, sides = type === 'bike' ? [0] : [-1, 1];
    if (lit) {
      const L = [];
      for (const s of sides) {
        if (type !== 'truck') L.push([s * front[0], front[1], front[2] + 0.1, 0.6, 0xfff0d8, 0.9]);
        L.push([s * back[0], back[1], back[2] - 0.05, 0.4, 0xff2010, 0.8]);
      }
      // Phones get one wider beam for the pair of lamps.
      if (o.beams && ctx.q.detail > 0) { const one = cheap && type !== 'truck'; for (const s of one ? [0] : sides) { const b = beam(0xdfeaf0, 16 * big, (one ? 0.4 : 0.12) * big, (one ? 3.2 : 2.6) * big, o.beamK ?? 0.3); b.position.set(s * front[0], front[1], front[2]); b.rotation.x = 0.06; b.userData.noRefl = true; g.add(b); fx.push(b); } }
      const gl = glows(L); gl.onBeforeRender = () => { gl.material.uniforms.k.value = G(); }; g.add(gl); fx.push(gl);
    }
    if (lit && o.beams) { const p = pools([[0, 0.03, front[2] + 6, 5, 12, 0xfff0d8, 0.2], [0, 0.03, back[2] - 1.5, 3.5, 4, 0xff2010, 0.25]]); g.add(p); fx.push(p); }
    if (!lit) dim(m, /headlamp|taillamp/);
    g.userData.beamK = k => { for (const f of fx) if (f.material.uniforms?.opacity) { f.material.uniforms.opacity.value = (o.beamK ?? 0.3) * k; f.visible = k > 0.01; } };
    g.userData.lights = on => { for (const f of fx) f.visible = on; };
    if (type === 'police' && lit) {
      const r = own(m, /bar_r/), b = own(m, /bar_b/);
      // Both halves of the bar share one glow mesh and one pool mesh; only their colours change.
      const hl = glows([[-0.35, 1.6, -0.2, 1.5, 0xff2010, 1], [0.35, 1.6, -0.2, 1.5, 0x2050ff, 1]]), pl = pools([[-2.5, 0.04, 0, 9, 9, 0xff2010, 0.25], [2.5, 0.04, 0, 9, 9, 0x2050ff, 0.25]]); g.add(hl, pl);
      const hc = hl.geometry.attributes.col, pc = pl.geometry.attributes.color, h0 = hc.array.slice(), p0 = pc.array.slice(); let was = -1;
      g.userData.tick = t => {
        const k = flashK(ctx), u = (t * 1.4 + ph) % 1, a = u < 0.5 ? 1 : 0.1, c = 1.1 - a, A = 0.5 + (a - 0.5) * k, C = 0.5 + (c - 0.5) * k;
        hl.material.uniforms.k.value = 0.9 * G();
        if (A === was) return; was = A;
        r.emissiveIntensity = 6 * A; b.emissiveIntensity = 6 * C;
        for (let i = 0; i < 8; i++) { const s = i < 4 ? A : C; for (let j = 0; j < 3; j++) { hc.array[i * 4 + j] = h0[i * 4 + j] * s; pc.array[i * 3 + j] = p0[i * 3 + j] * s; } }
        hc.needsUpdate = pc.needsUpdate = true;
      };
    }
    if (type === 'truck') {
      const h = glows([[0, 3.15, 2.5, 1.2, 0xffa020, 1], [-1.02, 1.58, 4.35, 0.4, 0xffa020, 1], [1.02, 1.58, 4.35, 0.4, 0xffa020, 1], ...[-0.8, -0.4, 0, 0.4, 0.8].map(x => [x, 3.07, 3.02, 0.25, 0xffa020, 0.7])]); g.add(h);
      const heads = sides.map(s => { const f = halo(0xfff0d8, 2.3, 0.8, [s * front[0], front[1], front[2] + 0.2]); g.add(f); fx.push(f); return f; });
      g.userData.tick = t => { h.material.uniforms.k.value = G() * (0.6 + 0.4 * Math.sin(t * 9) * flashK(ctx)); };
      g.userData.glare = k => { for (const f of heads) f.scale.setScalar(1.3 + k * 5.5); };
    }
    if (type === 'lincoln') {
      g.userData.door = m.getObjectByName('lincoln_door'); const d = own(m, /glow_dome/); d.emissiveIntensity = 0;
      const dh = halo(0xffd9a0, 0.4, 0, [0, 1.36, -0.35]); g.add(dh); g.userData.dome = k => { d.emissiveIntensity = 2 * k; dh.material.opacity = 0.25 * k; };
    }
    return g;
  };
  make.src = src;
  return make;
}
