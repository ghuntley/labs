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
  const m = new kit.THREE.Mesh(new kit.THREE.BoxGeometry(w, h, d), typeof mat === 'object' && mat.isMaterial ? mat : kit.mat(typeof mat === 'object' ? mat : { color: mat }));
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

// Paints a strip of street frontage, smeared along its length as if seen from a moving car.
function frontage(THREE, R, { night, kind, near }) {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const pick = l => l[Math.floor(R() * l.length)];
  const rect = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  const glow = (px, py, r, col) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); };
  if (near) { // railings, posts, parked cars and trees close to the glass
    const ink = night ? '#07080c' : '#2a2c2e';
    if (kind === 'street') {
      for (let i = 0; i < 7; i++) { const px = i * 150 + R() * 40, col = night ? '#0c0e14' : pick(['#6a2a24', '#2c3c58', '#7a7c80', '#3a4a3a', '#a8a090']);
        x.fillStyle = col; x.beginPath(); x.roundRect(px, 205, 120, 40, 10); x.roundRect(px + 25, 182, 65, 30, 10); x.fill(); rect(night ? '#1a2030' : '#39424c', px + 34, 188, 46, 16);
        if (night) glow(px + 4, 222, 10, 'rgba(255,60,30,.9)'); }
      for (let i = 0; i < 3; i++) { const px = 200 + i * 340; rect(ink, px, 0, 7, H); if (R() < 0.7 && !night) for (let k = 0; k < 26; k++) { x.fillStyle = pick(['#3c5a2c', '#4a6a34', '#2e4a26']); x.beginPath(); x.arc(px + (R() - 0.5) * 120, 40 + R() * 90, 18 + R() * 22, 0, 7); x.fill(); } }
    } else {
      rect(night ? '#1c1e24' : '#8a8e90', 0, 222, W, 8); for (let i = 0; i < W; i += 64) rect(ink, i, 222, 5, 34);
      for (let i = 0; i < 4; i++) { const px = i * 256 + 60; rect(ink, px, 0, 6, H); if (night) glow(px + 3, 20, 60, 'rgba(255,150,50,.8)'); }
    }
  } else if (kind === 'street') {
    for (let px = 0; px < W;) {
      const w = Math.min(W - px, 110 + R() * 120), top = 10 + R() * 60, base = night ? pick(['#14161e', '#1a1820', '#121820']) : pick(['#8a7a66', '#7a6e62', '#9a8c78', '#6e6a66', '#8a6a58']);
      rect(base, px, top, w, H - top); rect('rgba(0,0,0,.25)', px, top, w, 8); rect('rgba(0,0,0,.3)', px + w - 4, top, 4, H);
      for (let i = 0; i < 60; i++) rect(`rgba(0,0,0,${R() * 0.12})`, px + R() * w, top + R() * (H - top), 6 + R() * 20, 4 + R() * 30);
      for (let y = top + 22; y < 170; y += 48) { rect('rgba(0,0,0,.18)', px, y + 36, w, 4);
        for (let wx = px + 12; wx < px + w - 24; wx += 34) {
          const on = R() < (night ? 0.35 : 0.05);
          if (on) { const col = pick(['#e8a050', '#f0c080', '#c8d0f0', '#e08040']); rect(col, wx, y, 16, 28); rect('rgba(60,20,0,.5)', wx, y, 5, 28); rect('rgba(60,20,0,.5)', wx + 12, y, 4, 28); glow(wx + 8, y + 14, 26, 'rgba(255,160,70,.25)'); }
          else { rect(night ? '#0a0c12' : '#3a424a', wx, y, 16, 28); if (!night) { rect('rgba(200,215,230,.35)', wx, y, 16, 10); rect('#c8c0b0', wx - 2, y + 28, 20, 3); } }
          rect('rgba(0,0,0,.4)', wx, y + 13, 16, 2);
        } }
      const shop = pick(['#7a1e1a', '#1e4a3a', '#1c3a7a', '#a8742a', '#4a2a5a']);
      rect(night ? '#0c0c10' : shop, px + 4, 186, w - 8, 70); rect(night ? shop : shop, px + 4, 186, w - 8, 14);
      rect(night ? pick(['#c89050', '#90a8b0', '#d0b080', '#30303a']) : '#2e3438', px + 12, 206, w - 24, 40);
      for (let i = 0; i < 14; i++) rect(pick(['rgba(200,60,40,.6)', 'rgba(240,200,80,.6)', 'rgba(60,120,200,.6)', 'rgba(30,30,30,.6)']), px + 14 + R() * (w - 36), 214 + R() * 24, 8, 10);
      if (night) { glow(px + w / 2, 226, 70, 'rgba(255,180,100,.3)'); if (R() < 0.5) { const col = pick(['#ff4040', '#40c0ff', '#60ff90', '#ffc040']); rect(col, px + 20, 190, w - 40, 5); glow(px + w / 2, 192, 50, col + '66'); } }
      px += w;
    }
  } else {
    x.fillStyle = night ? '#05070c' : '#4a5a48'; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 32) x.lineTo(i, 170 + Math.sin(i / W * Math.PI * 4) * 25 + R() * 14); x.lineTo(W, H); x.fill();
    for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(R() * W, 175 + R() * 30, 15 + R() * 25, 0, 7); x.fill(); }
    if (night) for (let i = 0; i < 40; i++) glow(R() * W, 190 + R() * 30, 4 + R() * 6, pick(['rgba(255,170,80,.9)', 'rgba(255,230,180,.8)', 'rgba(255,60,40,.8)']));
  }
  // smear
  const o = document.createElement('canvas'); o.width = W; o.height = H; const y = o.getContext('2d'), n = 9, len = near ? 46 : 22;
  y.globalAlpha = near ? 1 / 5 : 1 / 6; if (!near) { y.globalAlpha = 1; y.drawImage(c, 0, 0); y.globalAlpha = 0.16; }
  for (let i = 0; i < n; i++) { const d = (i / (n - 1) - 0.5) * len; y.drawImage(c, d, 0); y.drawImage(c, d - W, 0); y.drawImage(c, d + W, 0); }
  const t = new THREE.CanvasTexture(o); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

// Scenery streaming past the windows of a vehicle that faces -Z. Sweeps lamplight through the cabin.
export function passing(g, { speed = 11, night = true, left = -7, right = 11, ground = -0.4, lamp = '#ffa040', sweep = 1.2, kind = 'street', seed = 3, glass = 0.35, cabin = [0.86, 1.15, 3.4] } = {}) {
  let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const L = g.light([0, 1.6, -3], night ? lamp : '#c8d4e8', sweep, 7);
  const st = { speed, z: 0 };
  g.every(dt => { st.z += st.speed * dt; const u = ((st.z % 18) / 18); L.p = [-2.2, 2.4, -5 + u * 10]; L.i = sweep * Math.sin(u * Math.PI) ** 2; });
  g.gfx(kit => {
    const { THREE } = kit, layers = [];
    const strip = (x, h, y0, tile, o, k) => {
      const t = frontage(THREE, R, { night, kind, ...o }), len = 240; t.repeat.set(len / tile, 1);
      const m = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(k, k, k), fog: false })));
      m.position.set(x, y0 + h / 2, 0); m.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; m.renderOrder = o.near ? 2 : 1;
      layers.push({ t, k: (x < 0 ? 1 : -1) / tile });
    };
    const far = kind === 'street' ? 0 : 25, hgt = kind === 'street' ? 13 : 16;
    strip(left - 3 - far, hgt, ground, hgt * 4, {}, night ? 1.3 : 0.9); strip(right + 2 + far, hgt, ground, hgt * 4, {}, night ? 1.3 : 0.9);
    strip(left + 2.5, 6, ground, 24, { near: true }, 1); strip(right - 3, 6, ground, 24, { near: true }, 1);
    // darker glass
    if (glass) for (const sg of [-1, 1]) { const m = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(cabin[2], 1.6), new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: glass, depthWrite: false, side: THREE.DoubleSide }))); m.position.set(sg * cabin[0], cabin[1], -0.4); m.rotation.y = Math.PI / 2; m.renderOrder = 3; }
    return { update: () => { for (const l of layers) l.t.offset.x = (st.z * l.k) % 1; }, dispose: () => scrap(kit) };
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
