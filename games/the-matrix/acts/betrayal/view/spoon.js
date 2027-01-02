// A bendable spoon whose bowl carries a live reflection of the scene.
import { THREE, envMap, isFallback } from './core.js';

const L = 0.2, BOWL = 0.125;
export function spoon(V) {
  const root = new THREE.Group(), q = V.q;
  // Build along +Y: handle from 0 to BOWL, bowl from BOWL to L, concave side facing +Z.
  const pos = [], idx = [], rows = 48, cols = 14;
  const halfW = y => { if (y < BOWL) { const t = y / BOWL; return 0.004 + 0.007 * Math.pow(1 - t, 1.5) * Math.min(1, t * 12 + 0.3); } const t = (y - BOWL) / (L - BOWL); return Math.max(0.0005, 0.024 * Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.55) ** 2)) * (t < 0.45 ? 0.75 + 0.55 * t : 1)) + 0.003 * (1 - t); };
  const depth = (y, u) => { if (y < BOWL) return 0.0015 * (1 - u * u); const t = (y - BOWL) / (L - BOWL); return -0.011 * Math.sin(Math.PI * Math.min(1, t)) * (1 - u * u); };
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= rows; j++) { const y = j / rows * L, w = halfW(y); for (let i = 0; i <= cols; i++) { const u = i / cols * 2 - 1; pos.push(u * w, y, depth(y, u) + (side < 0 ? -0.0022 : 0)); } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = base + j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1; if (side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const rest = Float32Array.from(pos), restN = Float32Array.from(geo.attributes.normal.array);
  // Half-float targets need an extension some WebKit builds lack; without it the set's own probe serves.
  const ext = V.R.renderer.extensions, live = q.detail > 0 && !!(ext?.has('EXT_color_buffer_float') || ext?.has('EXT_color_buffer_half_float'));
  const rt = live ? new THREE.WebGLCubeRenderTarget(q.detail > 2 ? 256 : 128, { type: THREE.HalfFloatType, generateMipmaps: false }) : null;
  const cam = live ? new THREE.CubeCamera(0.03, 30, rt) : null;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.06, envMap: rt ? rt.texture : isFallback(V.R) ? envMap(V.R) : null, envMapIntensity: 1.3 });
  if (!isFallback(V.R)) { mat.envMapIntensity = rt ? 1 : 2.2; mat.userData.exactEnv = true; }   // a live capture, not a studio map
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.userData.noGI = true; root.add(m);
  const pm = live ? new THREE.PMREMGenerator(V.R.renderer) : null; let filtered = null;
  let lastB = -1, lastS = 0, t = 0, n = 0, due = true;
  const deform = (b, sway, jit) => {
    const P = geo.attributes.position.array, N = geo.attributes.normal.array;
    // Integrate the centreline: bending is concentrated in the neck.
    const seg = 64, cy = [0], cz = [0], cx = [0], an = [0]; let a = 0;
    for (let i = 1; i <= seg; i++) { const y = (i - 0.5) / seg * L, k = Math.exp(-(((y - 0.1) / 0.035) ** 2)); a += b * 1.9 * k * (L / seg) / 0.062; const s = L / seg; cy.push(cy[i - 1] + Math.cos(a) * s); cz.push(cz[i - 1] + Math.sin(a) * s); cx.push(sway * 0.03 * (i / seg) ** 2); an.push(a); }
    for (let i = 0; i < P.length; i += 3) {
      const x = rest[i], y = rest[i + 1], z = rest[i + 2], f = y / L * seg, k = Math.min(seg - 1, f | 0), u = f - k, A = an[k] + (an[k + 1] - an[k]) * u, c = Math.cos(A), s = Math.sin(A);
      P[i] = x + cx[k] + jit * (y / L); P[i + 1] = cy[k] + (cy[k + 1] - cy[k]) * u - z * s; P[i + 2] = cz[k] + (cz[k + 1] - cz[k]) * u + z * c;
      const ny = restN[i + 1], nz = restN[i + 2]; N[i + 1] = ny * c - nz * s; N[i + 2] = ny * s + nz * c;
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  };
  const grip = new THREE.Vector3();
  root.userData.update = (dt, d, pr) => {
    // Seat the handle in the holder's fingers.
    const who = d.by && V.g?.actors.get(d.by), sock = who && V.figure(who)?.socket?.('handR');
    if (sock) { sock.getWorldPosition(grip); root.worldToLocal(grip); if (grip.length() < 0.2) m.position.set(grip.x, grip.y - 0.03, grip.z); } else m.position.set(0, 0, 0);
    t += dt; const b = pr.state, sw = d.sway || 0, jit = d.shake ? Math.sin(t * 70) * 0.004 : 0;
    if (b !== lastB || sw !== lastS || jit) { deform(b, sw, jit); lastB = b; lastS = sw; }
    if (!root.visible) { due = true; return; }
    if (cam && !hooked && (due || n++ % every === 0)) capture();
  };
  const every = q.detail > 2 ? 3 : 8;
  const capture = () => {
    root.updateMatrixWorld(); cam.position.setFromMatrixPosition(m.matrixWorld); cam.position.y += 0.16; cam.updateMatrixWorld();
    m.visible = false; const R = V.R.renderer, tm = R.toneMapping, sh = R.shadowMap.autoUpdate, prev = R.getRenderTarget(); R.toneMapping = THREE.NoToneMapping; R.shadowMap.autoUpdate = false;
    cam.update(R, V.scene); due = false;
    filtered = pm.fromCubemap(rt.texture, filtered); if (mat.envMap !== filtered.texture) { mat.envMap = filtered.texture; mat.needsUpdate = true; }
    R.setRenderTarget(prev); R.toneMapping = tm; R.shadowMap.autoUpdate = sh; m.visible = true;
  };
  // Capture just before drawing, so characters are included and skipped frames cost nothing.
  const hooked = cam && !isFallback(V.R) ? V.R.onBeforeRender(() => { if (root.visible && root.parent && (due || ++n % every === 0)) capture(); }, { set: true }) : null;
  root.userData.dispose = () => { hooked?.(); geo.dispose(); mat.dispose(); rt?.dispose(); filtered?.dispose(); pm?.dispose(); };
  return root;
}
