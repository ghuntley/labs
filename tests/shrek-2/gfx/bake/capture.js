// Runs in the page: gathers the built stage as world-space triangles with colour, glow and coverage.
export async function capture({ post, box }) {
  const T = window.__TRAILER__, V = T.V, R = V.R, THREE = R.THREE, g = T.app.g;
  const swatches = new Map();
  const cv = document.createElement('canvas'); const SW = 32; cv.width = cv.height = SW; const cx = cv.getContext('2d', { willReadFrequently: true });
  const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  function swatch(t) {
    if (!t?.image) return null;
    if (swatches.has(t)) return swatches.get(t);
    let s = null;
    try {
      cx.clearRect(0, 0, SW, SW); cx.drawImage(t.image, 0, 0, SW, SW);
      const d = cx.getImageData(0, 0, SW, SW).data; s = new Float32Array(d.length);
      for (let i = 0; i < d.length; i++) s[i] = i % 4 === 3 ? d[i] / 255 : lin(d[i] / 255);
      let a = 0; for (let i = 3; i < d.length; i += 4) a += s[i]; s.cover = a / (SW * SW);
    } catch { s = null; }
    swatches.set(t, s); return s;
  }
  const info = new Map();
  function surf(m) {
    if (info.has(m)) return info.get(m);
    let s = null;
    const f = m.s2?.f || {}, d = m.userData || {}, name = (m.name || '').toLowerCase();
    if (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial) {
      if (!(m.transparent && (m.opacity < 0.6 || !m.depthWrite)) && !f.glass && d.gfx !== 'decal' && d.gfx !== 'scatter' && d.gfx !== 'water' && m.visible !== false && m.colorWrite !== false && !(m.transmission > 0.5) && !m.polygonOffset) {
        const c = m.color, metal = m.metalness || 0, k = 1 - metal * 0.5;
        s = { c: [c.r * k, c.g * k, c.b * k], e: [0, 0, 0], vc: !!m.vertexColors, tex: d.lib || d.gfx === 'terrain' ? null : swatch(m.map), cover: 1, two: m.side !== THREE.FrontSide, glowV: 0, flip: m.map?.flipY };
        if (m.side === THREE.BackSide) s.back = true;
        // colour painted in by the material's own shader: guess from its uniforms
        if (!m.map && !m.vertexColors && !d.lib && c.r + c.g + c.b > 2.9 && /diffuseColor\.rgb\s*=/.test((f.color || '') + (f.map || ''))) {
          const cs = Object.values(m.s2.uni).flatMap(u => [].concat(u.value)).filter(v => v?.isColor);
          s.c = cs.length ? [0, 1, 2].map(j => cs.reduce((a, v) => a + v.toArray()[j], 0) / cs.length) : [0.25, 0.23, 0.2];
        }
        if (m.emissive && m.emissiveIntensity > 0 && !f.stained) { const e = m.emissiveIntensity * (m.emissiveMap ? 0.3 : 1); s.e = [m.emissive.r * e, m.emissive.g * e, m.emissive.b * e]; if (d.noshade && m.vertexColors) s.glowV = 2; }
        // glazing whose vertex colour only picks a room: dark glass by day, a warm glow after dark
        if (m.s2?.uni?.uPane) { const u = m.s2.uni.uPane.value; s.vc = false; s.c = [0.06, 0.06, 0.07]; s.e = [0.35, 0.26, 0.17].map(v => v * u.x * u.y); }
        else if (m.s2?.uni?.uLamp?.value?.isVector2) { const u = m.s2.uni.uLamp.value; s.glowV = u.x * u.y * 0.6; }
        if (/^pot_(glow|lamp|potion|flow|decolit)/.test(name)) { s.glowV = /glow/.test(name) ? 2 : 1.2; }
        if (f.lava) s.e = [1.5, 0.4, 0.05];
        if (m.alphaTest > 0) { s.cover = Math.min(0.8, Math.max(0.25, (s.tex?.cover ?? 0.5) * 0.9)); s.two = true; }
        if (d.kind === 'foliage' && m.alphaTest > 0) s.cover = Math.min(s.cover, 0.5);
        if (d.gfx === 'terrain') s.terrain = m.s2.uni.s2TC.value.map(v => [v.r, v.g, v.b]);
      }
    }
    info.set(m, s); return s;
  }

  let buf = new Float32Array(17 * 100000), n = 0;
  const M = new THREE.Matrix4(), I = new THREE.Matrix4(), ic = new THREE.Color();
  const [x0, y0, z0, x1, y1, z1] = box;
  V.root.updateMatrixWorld(true);
  V.root.traverseVisible(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || o.userData.noBake || o.userData.gfx === 'crowd' || o.userData.gfx === 'scatter' || o.userData.gfx === 'decal') return;
    const geo = o.geometry, P = geo?.attributes.position; if (!P || geo.isInstancedBufferGeometry) return;
    if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender && !o.userData.gfx) return; // follows the lens
    const C = geo.attributes.color, UV = geo.attributes.uv, idx = geo.index;
    const mats = [].concat(o.material), groups = Array.isArray(o.material) && geo.groups.length ? geo.groups : [{ start: 0, count: idx ? idx.count : P.count, materialIndex: 0 }];
    const count = o.isInstancedMesh ? o.count : 1;
    for (let q = 0; q < count; q++) {
      M.copy(o.matrixWorld); let tint = null;
      if (o.isInstancedMesh) { o.getMatrixAt(q, I); M.multiply(I); if (o.instanceColor) { o.getColorAt(q, ic); tint = [ic.r, ic.g, ic.b]; } }
      const e = M.elements, flip = M.determinant() < 0;
      for (const gr of groups) {
        const s = surf(mats[gr.materialIndex] || mats[0]); if (!s) continue;
        const end = Math.min(gr.start + gr.count, idx ? idx.count : P.count, geo.drawRange.start + geo.drawRange.count);
        for (let i = Math.max(gr.start, geo.drawRange.start); i + 2 < end; i += 3) {
          const v = [0, 1, 2].map(j => (idx ? idx.getX(i + j) : i + j));
          if (flip !== !!s.back) [v[1], v[2]] = [v[2], v[1]];
          if ((n + 1) * 17 > buf.length) { const b = new Float32Array(buf.length * 2); b.set(buf); buf = b; }
          const w = n * 17;
          for (let j = 0; j < 3; j++) {
            const x = P.getX(v[j]), y = P.getY(v[j]), z = P.getZ(v[j]);
            buf[w + j * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; buf[w + j * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; buf[w + j * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          }
          const lo = a => Math.min(buf[w + a], buf[w + 3 + a], buf[w + 6 + a]), hi = a => Math.max(buf[w + a], buf[w + 3 + a], buf[w + 6 + a]);
          if (hi(0) < x0 || lo(0) > x1 || hi(1) < y0 || lo(1) > y1 || hi(2) < z0 || lo(2) > z1) continue;
          let c = [...s.c];
          if (s.terrain) {
            const wt = o.userData.weightsAt?.((buf[w] + buf[w + 3] + buf[w + 6]) / 3, (buf[w + 2] + buf[w + 5] + buf[w + 8]) / 3);
            c = [0, 0, 0]; let sum = 0;
            s.terrain.forEach((t, k) => { const a = wt ? wt[k] || 0 : k ? 0 : 1; sum += a; for (let j = 0; j < 3; j++) c[j] += t[j] * a; });
            c = sum > 0 ? c.map(a => a / sum) : s.terrain[0];
          }
          if (s.vc && C) for (let j = 0; j < 3; j++) c[j] *= (C.getComponent(v[0], j) + C.getComponent(v[1], j) + C.getComponent(v[2], j)) / 3;
          if (tint) for (let j = 0; j < 3; j++) c[j] *= tint[j];
          if (s.tex && UV) {
            let u = (UV.getX(v[0]) + UV.getX(v[1]) + UV.getX(v[2])) / 3, t = (UV.getY(v[0]) + UV.getY(v[1]) + UV.getY(v[2])) / 3;
            u -= Math.floor(u); t -= Math.floor(t); if (s.flip) t = 1 - t;
            const k = (Math.min(SW - 1, t * SW | 0) * SW + Math.min(SW - 1, u * SW | 0)) * 4;
            for (let j = 0; j < 3; j++) c[j] *= s.tex[k + j];
          }
          for (let j = 0; j < 3; j++) { buf[w + 9 + j] = Math.min(0.85, Math.max(0.02, c[j])); buf[w + 12 + j] = Math.min(6, s.glowV ? c[j] * s.glowV : s.e[j]); }
          buf[w + 15] = s.cover; buf[w + 16] = (s.two ? 1 : 0) | (o.castShadow ? 0 : 2);
          n++;
        }
      }
    }
  });
  const pool = R.debug.pool, lamps = [];
  for (const l of pool.lamps) {
    if (l.dead || l.follow || l.parent || !l.visible || l.intensity <= 0.05) continue;
    const p = l.position, c = l.color, a = l.target.position.clone().sub(p).normalize();
    lamps.push([p.x, p.y, p.z, c.r * l.intensity, c.g * l.intensity, c.b * l.intensity, l.distance * (l.spot ? 1 : R.look.lampReach), l.decay, a.x, a.y, a.z, l.spot ? Math.cos(l.angle) : -2]);
  }
  const all = new Float32Array(n * 17 + lamps.length * 12); all.set(buf.subarray(0, n * 17)); lamps.forEach((l, i) => all.set(l, n * 17 + i * 12));
  await fetch(post, { method: 'POST', body: all.buffer });
  const L = R.look;
  return { tris: n, lamps: lamps.length, light: R.lighting, dir: L.dir, indoor: L.interior, shadow: L.shadow, reach: L.shadowReach, floor: R.debug.stage.floor, power: lamps.reduce((s, l) => s + 0.2126 * l[3] + 0.7152 * l[4] + 0.0722 * l[5], 0) };
}
