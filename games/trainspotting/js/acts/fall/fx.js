// Drawing helpers for the custom moments of `fall` and `london`. Only ever called inside g.gfx() or Game.draw().

// Gives plain geometry the attributes the world's surfaces expect, so it can wear one of them.
export function dress(THREE, geo, { tile = 1, color = [1, 1, 1], bake = [1, 0, 0, 0.5], shade } = {}) {
  const P = geo.attributes.position, Nn = geo.attributes.normal, n = P.count, uv = new Float32Array(n * 2), col = new Float32Array(n * 3), bk = new Float32Array(n * 4), ed = new Float32Array(n * 4).fill(160);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ax = Math.abs(Nn.getX(i)), ay = Math.abs(Nn.getY(i)), az = Math.abs(Nn.getZ(i));
    const [u, v] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y];
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
    const k = shade ? shade(x, y, z) : 1;
    for (let j = 0; j < 3; j++) col[i * 3 + j] = color[j] * k;
    bk.set(bake, i * 4);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('bake', new THREE.BufferAttribute(bk, 4)); geo.setAttribute('edge', new THREE.BufferAttribute(ed, 4));
  return geo;
}
// A mesh wearing one of the world's surfaces.
export function surfaced(kit, name, geo, o = {}) {
  const { THREE } = kit; dress(THREE, geo, o);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ visible: false })); m.userData.m = name; m.receiveShadow = true;
  const stand = m.material;
  kit.surface(name).then(s => { m.material = s; stand.dispose(); });
  return m;
}
export function box(kit, w, h, d, x, y, z, mat, parent = kit.root) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof mat === 'object' && mat.isMaterial ? mat : kit.mat(typeof mat === 'object' ? mat : { color: mat }));
  m.position.set(x, y, z); parent.add(m); return m;
}
export const glowMat = (kit, c, k = 1, o = {}) => new kit.THREE.MeshBasicMaterial({ color: new kit.THREE.Color(c).multiplyScalar(k), ...o });

// Frees what a custom drawing made.
export function scrap(kit) {
  kit.root.traverse(o => { if (!o.isMesh) return; if (o.userData.keep) return; o.geometry?.dispose(); if (!o.userData.m) { o.material?.map?.dispose?.(); o.material?.dispose?.(); } });
}

// A full-screen veil drawn over the picture. frag sets `vec4 c` from vUv.
export function veil(kit, frag, uniforms = {}, o = {}) {
  const { THREE } = kit;
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uT: kit.G.uTime, uA: { value: 1.78 }, ...uniforms }, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform float uT, uA; ${Object.keys(uniforms).map(k => `uniform ${uniforms[k].value?.isColor || uniforms[k].value?.isVector3 ? 'vec3' : 'float'} ${k};`).join(' ')} varying vec2 vUv; void main(){ vec4 c = vec4(0.0); ${frag} gl_FragColor = c; }` });
  const q = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); q.frustumCulled = false; q.renderOrder = 50;
  q.onBeforeRender = () => { m.uniforms.uA.value = kit.camera.aspect; };
  return m.uniforms;
}
// Heavy eyelids: st.k runs 0 (open) to 1 (shut).
export function lids(g, st) {
  return g.gfx(kit => {
    const u = veil(kit, `vec2 p = (vUv - .5) * vec2(1.0, 1.0); float open = (1.0 - uK) * 0.8 + 0.02; float e = abs(p.y) + p.x * p.x * 0.9 * (0.4 + uK);
      float a = smoothstep(open - 0.18, open + 0.02, e); a = max(a, smoothstep(0.85, 1.0, uK)); c = vec4(0.01, 0.0, 0.0, a * step(0.001, uK));`, { uK: { value: 0 } });
    return { update: () => { u.uK.value = st.k; }, dispose: () => scrap(kit) };
  });
}

// Merges many coloured boxes into one mesh: list of [w,h,d,x,y,z,[r,g,b]].
export function blocks(kit, list, mat) {
  const { THREE } = kit, base = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), bp = base.attributes.position.array, bn = base.attributes.normal.array, n = bp.length / 3;
  const pos = new Float32Array(list.length * n * 3), nor = new Float32Array(pos.length), col = new Float32Array(pos.length);
  list.forEach(([w, h, d, x, y, z, c], i) => { for (let j = 0; j < n; j++) { const o = (i * n + j) * 3; pos[o] = bp[j * 3] * w + x; pos[o + 1] = bp[j * 3 + 1] * h + y; pos[o + 2] = bp[j * 3 + 2] * d + z; nor[o] = bn[j * 3]; nor[o + 1] = bn[j * 3 + 1]; nor[o + 2] = bn[j * 3 + 2]; col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2]; } });
  base.dispose();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(geo, mat || new THREE.MeshBasicMaterial({ vertexColors: true }));
}

// Scenery streaming past the windows of a vehicle that faces -Z. Sweeps lamplight through the cabin.
export function passing(g, { speed = 11, night = true, left = -7, right = 11, ground = -0.4, lamp = '#ffa040', sweep = 1.2, kind = 'street', seed = 3 } = {}) {
  let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const L = g.light([0, 1.6, -3], night ? lamp : '#c8d4e8', sweep, 7);
  const st = { speed, z: 0 };
  g.every(dt => { st.z += st.speed * dt; const u = ((st.z % 18) / 18); L.p = [-2.2, 2.4, -5 + u * 10]; L.i = sweep * Math.sin(u * Math.PI) ** 2; });
  g.gfx(kit => {
    const { THREE } = kit, span = 120, lit = [], dark = [], k = night ? 0.05 : 0.16;
    const grp = kit.add(new THREE.Group());
    for (const [x, sg] of [[left, -1], [right, 1]]) {
      if (kind === 'street') {
        for (let z = 0; z < span;) {
          const w = 8 + R() * 8, h = 9 + R() * 8, t = k * (0.7 + R() * 0.6), ww = Math.min(w, span - z);
          dark.push([4, h, ww - 0.1, x + sg * 2, ground + h / 2, z + ww / 2, [t * 1.1, t, t * 0.9]]);
          for (let f = 0; f * 3.2 + 3 < h; f++) for (let i = 0; i * 2.8 + 2 < ww; i++) {
            const on = R() < (night ? 0.4 : 0.1), c = on ? [1.6 * (0.6 + R() * 0.5), 0.9 * (0.6 + R() * 0.5), 0.4] : [k * 0.4, k * 0.45, k * 0.55];
            (on ? lit : dark).push([0.05, 1.7, 1.1, x - sg * 0.03, ground + 1.8 + f * 3.2, z + 1.4 + i * 2.8, c]);
          }
          if (R() < (night ? 0.6 : 0.3)) { const c = [[1.4, 0.3, 0.2], [0.3, 0.9, 1.4], [1.4, 1.1, 0.5], [0.4, 1.2, 0.5]][Math.floor(R() * 4)]; lit.push([0.06, 0.5, ww * 0.6, x - sg * 0.08, ground + 3.3, z + ww / 2, night ? c : c.map(v => v * 0.18)]); }
          z += ww;
        }
      } else { // open motorway
        for (let z = 0; z < span; z += 4) dark.push([0.1, 0.3, 4, x, ground + 0.7, z + 2, [k * 2, k * 2, k * 2]]);
        for (let z = 0; z < span; z += 10) { const h = 3 + R() * 7; dark.push([6, h, 8, x + sg * (10 + R() * 15), ground + h / 2 - 1, z, [k * 0.5, k * 0.6, k * 0.5]]); }
        for (let i = 0; i < 10; i++) lit.push([0.3, 0.3, 0.3, x + sg * (30 + R() * 40), ground + R() * 6, R() * span, [1.5, 0.9, 0.4]]);
      }
      for (let z = 0; z < span; z += 20) {
        const px = x - sg * 1.2; dark.push([0.14, 6.5, 0.14, px, ground + 3.25, z, [k, k, k]]); dark.push([1.2, 0.1, 0.2, px - sg * 0.6, ground + 6.5, z, [k, k, k]]);
        lit.push([0.7, 0.1, 0.3, px - sg * 1.0, ground + 6.42, z, night ? [5, 2.4, 0.6] : [0.5, 0.5, 0.5]]);
      }
    }
    for (let z = 0; z < span; z += 8) dark.push([0.12, 0.02, 3, 2.5, ground + 0.02, z, [k * 3, k * 3, k * 3]]);
    if (night) for (let i = 0; i < 5; i++) { const z = R() * span, x = 5 + (i % 2) * 0.5; dark.push([1.8, 1.3, 4.2, x, ground + 0.75, z, [0.02, 0.02, 0.025]]); for (const o of [-0.6, 0.6]) lit.push([0.3, 0.15, 0.05, x + o, ground + 0.7, z + 2.13, [5, 4.6, 3.8]]); }
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const a = blocks(kit, [...dark, ...lit], mat), b = new THREE.Mesh(a.geometry, mat); b.position.z = -span; b.userData.keep = true;
    grp.add(a, b); a.frustumCulled = b.frustumCulled = false;
    return { update: () => { grp.position.z = (st.z % span) - span * 0.5; }, dispose: () => scrap(kit) };
  });
  return st;
}

// Shifts the room's baked light while a scene runs. st: { k, lamp: [r,g,b], bake: [r,g,b], exp, sat }
export function mood(g, st) {
  return g.gfx(kit => {
    const { G, view } = kit, b0 = G.uBake.value.clone(), l0 = G.uBake2.value.clone();
    return {
      update: () => {
        const k = st.k ?? 1;
        G.uBake.value.copy(b0).multiplyScalar(k * (st.day ?? 1)); G.uBake2.value.copy(l0).multiplyScalar(k);
        if (st.lamp) { G.uBake2.value.r *= st.lamp[0]; G.uBake2.value.g *= st.lamp[1]; G.uBake2.value.b *= st.lamp[2]; }
        if (st.bake) { G.uBake.value.r *= st.bake[0]; G.uBake.value.g *= st.bake[1]; G.uBake.value.b *= st.bake[2]; }
        view.grade.exp = st.exp ?? 1; view.grade.sat = st.sat ?? 1;
      },
      dispose: () => { G.uBake.value.copy(b0); G.uBake2.value.copy(l0); view.grade.exp = 1; view.grade.sat = 1; },
    };
  });
}
