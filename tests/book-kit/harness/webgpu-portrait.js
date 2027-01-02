// Character look-dev: skin, eyes and hair under studio, sun and back light.
// Uses the development head from `sh tools/face/devhead.sh m`, or a cast figure (?cast=base_m).
// Shots: studio sun back eyes lamp profile.  ?hair=cards  ?tone=0.5  ?debug=ao
import { makePano, dirOf } from '../runtime/core/hdri.js';

// A dim studio with soft boxes, so eyes and skin have something shaped to reflect.
function studio(gain = 1) {
  const p = makePano(256, 128), d = [0, 0, 0];
  const boxes = [[[0.6, 0.45, 0.65], 0.32, 5, [1, 0.95, 0.9]], [[-0.8, 0.1, 0.6], 0.4, 1.2, [0.85, 0.92, 1]], [[-0.5, 0.4, -0.75], 0.2, 4, [1, 1, 1]], [[0, 1, 0], 0.35, 0.8, [1, 1, 1]]].map(([v, r, k, c]) => { const l = Math.hypot(...v); return [v.map(x => x / l), r, k, c]; });
  for (let j = 0; j < 128; j++) for (let i = 0; i < 256; i++) {
    dirOf((i + 0.5) / 256, (j + 0.5) / 128, d);
    const base = d[1] > 0 ? 0.07 + 0.05 * d[1] : 0.05, c = [base, base, base * 1.05];
    for (const [v, r, k, col] of boxes) {
      const dot = d[0] * v[0] + d[1] * v[1] + d[2] * v[2]; if (dot <= 0) continue;
      const rx = v[2], rz = -v[0], rl = Math.hypot(rx, rz) || 1, R = rl > 1e-3 && Math.hypot(rx, rz) > 1e-3 ? [rx / rl, 0, rz / rl] : [1, 0, 0];
      const U = [v[1] * R[2] - v[2] * R[1], v[2] * R[0] - v[0] * R[2], v[0] * R[1] - v[1] * R[0]];
      const x = Math.abs(d[0] * R[0] + d[1] * R[1] + d[2] * R[2]) / dot, y = Math.abs(d[0] * U[0] + d[1] * U[1] + d[2] * U[2]) / dot;
      const w = Math.min(1, Math.max(0, (r - Math.max(x, y * 0.8)) / 0.04));
      for (let n = 0; n < 3; n++) c[n] += w * k * col[n];
    }
    p.rgb.set(c.map(x => x * gain), (j * 256 + i) * 3);
  }
  return p;
}

export default async (engine, P, { THREE }) => {
  const A = engine.assets, S = engine.scene, cam = engine.camera;
  let fig, eye;
  const pk = P.get('cast') ? null : await A.pack('/lib/face/m.bin').catch(() => null);
  if (pk) {
    const tex = (s, srgb = true) => A.texture(`/lib/face/${s}.webp`, { srgb, repeat: false });
    const [alb, nrm, msk, eyeT, lash, hairT] = await Promise.all([tex('m_a'), tex('m_n', false), tex('m_m', false), tex('m_e'), tex('m_l'), tex('hair')]);
    const M = pk.meta, a = pk.arrays, nr = a.src.length;
    const root = new THREE.Group(); S.add(root); fig = { root, M, a };
    const pos = new Float32Array(nr * 3), nor = new Float32Array(nr * 3), col = new Float32Array(nr * 3);
    for (let i = 0; i < nr; i++) for (let c = 0; c < 3; c++) { pos[i * 3 + c] = a.pos[a.src[i] * 3 + c]; nor[i * 3 + c] = a.nrm[a.src[i] * 3 + c]; col[i * 3 + c] = a.col[a.src[i] * 3 + c]; }
    const tone = +(P.get('tone') ?? 1);
    const mats = [
      engine.material('skin', { map: alb, normalMap: nrm, normalScale: [1, -1], roughnessMap: msk, aoMap: msk, roughness: 1, color: [tone, tone, tone], character: true }),
      engine.material('standard', { vertexColors: true, roughness: 0.4, color: [0.75, 0.72, 0.7], character: true }),
      engine.material('standard', { map: lash, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, opacity: 0.9, character: true }),
    ];
    const attrs = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), uv: new THREE.BufferAttribute(a.uv, 2), color: new THREE.BufferAttribute(col, 3) };
    M.groups.forEach(([s, c], i) => {
      const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]);
      g.setIndex(new THREE.BufferAttribute(a.idx.slice(s, s + c), 1));
      const m = new THREE.Mesh(g, mats[i]); m.castShadow = i === 0; m.receiveShadow = true; root.add(m);
    });
    const eg = new THREE.SphereGeometry(M.eyeR, 64, 48); eg.rotateX(Math.PI / 2);
    const ep = eg.attributes.position, eu = eg.attributes.uv, v = new THREE.Vector3();
    for (let i = 0; i < ep.count; i++) {
      v.fromBufferAttribute(ep, i).normalize(); const k = 0.25 / 0.415, s = v.z > 0 ? 1 : 1 / Math.max(0.05, Math.hypot(v.x, v.y));
      eu.setXY(i, 0.5 + v.x * k * s, 0.5 - v.y * k * s); const r = Math.hypot(v.x, v.y);
      if (v.z > 0 && r < 0.5) { v.multiplyScalar(M.eyeR * (1 + 0.07 * Math.pow(1 - r / 0.5, 1.5))); ep.setXYZ(i, v.x, v.y, v.z); }
    }
    eg.computeVertexNormals();
    fig.eyes = [2, 3].map((j, i) => { const e = new THREE.Mesh(eg, engine.material('eye', { map: eyeT, character: true, lids: M.lids[i], mirror: i === 1 })); e.position.fromArray(M.joints[j]); root.add(e); return e; });
    const hc = new THREE.Color().setRGB(...M.hair, THREE.SRGBColorSpace);
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(a.hpos, 3)); hg.setAttribute('normal', new THREE.BufferAttribute(a.hnrm, 3)); hg.setAttribute('uv', new THREE.BufferAttribute(a.huv, 2));
    const hcol = new Float32Array(a.hcol.length * 3); a.hcol.forEach((x, i) => hcol.fill(x, i * 3, i * 3 + 3)); hg.setAttribute('color', new THREE.BufferAttribute(hcol, 3));
    hg.setIndex(new THREE.BufferAttribute(a.hidx, 1));
    if (engine.impl.strands && engine.impl.features.strands && P.get('hair') !== 'cards') {
      // the centre line of each card guides a lock of fibres
      const { growStrands } = await import('../runtime/webgpu/lighting.js'), K = 7, n = a.hpos.length / (K * 6), G = new Float32Array(n * K * 3), N = new Float32Array(n * 3);
      for (let i = 0; i < n * K; i++) for (let c = 0; c < 3; c++) G[i * 3 + c] = (a.hpos[i * 6 + c] + a.hpos[i * 6 + 3 + c]) / 2;
      for (let i = 0; i < n; i++) N.set(a.hnrm.subarray(i * K * 6, i * K * 6 + 3), i * 3);
      const per = +(P.get('per') || 6), pts = growStrands(G, K, { perGuide: per, spread: 0.0045, clump: 0.7, frizz: 0.0004, normals: N }), ao = new Float32Array(n * per * K), NN = new Float32Array(n * per * 3);
      for (let i = 0; i < n * per; i++) { NN.set(N.subarray(Math.floor(i / per) * 3, Math.floor(i / per) * 3 + 3), i * 3); for (let k = 0; k < K; k++) ao[i * K + k] = Math.min(1, a.hcol[(Math.floor(i / per) * K + k) * 2] * 1.2); }
      root.add(engine.impl.strands({ points: pts, segments: K, normals: NN, ao, width: 0.00016 * Math.sqrt(6 / per), color: P.get('color') || [hc.r, hc.g, hc.b], sway: 0 }).object);
    } else {
      const hair = new THREE.Mesh(hg, engine.material('hair', { map: hairT, color: P.get('color') || [hc.r * 1.3, hc.g * 1.3, hc.b * 1.3], vertexColors: true, character: true })); hair.castShadow = true; root.add(hair);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(a.spos, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(a.snrm, 3)); sg.setIndex(new THREE.BufferAttribute(a.sidx, 1));
    const top = new THREE.Mesh(sg, engine.material('cloth', { color: [0.05, 0.06, 0.08], side: THREE.DoubleSide })); top.castShadow = true; root.add(top);
    eye = new THREE.Vector3(0, M.joints[2][1], M.joints[2][2]);
  } else {
    const id = P.get('cast') || 'base_m', cast = await (await import('../runtime/cast/index.js')).install(engine, { manifest: '/lib/cast/cast/cast.bin' });
    await cast.load([id]); fig = cast.create(id, { lod: 0 }); S.add(fig.root); fig.update(0); fig.root.updateMatrixWorld(true);
    eye = fig.bone('eyeL').getWorldPosition(new THREE.Vector3()).lerp(fig.bone('eyeR').getWorldPosition(new THREE.Vector3()), 0.5);
  }
  fig.root.userData.kit = { character: true };
  cam.near = 0.05; cam.far = 200;
  const pano = studio(0.3);
  const at = (x, y, z) => [eye.x + x, eye.y + y, eye.z + z];
  const look = { preset: 'reference', exposure: { auto: false, fixed: 1 }, character: { rim: 0, fill: 0, limit: 0 } };
  const lights = {
    studio() {
      engine.setEnvironment({ sun: false, sky: { data: pano }, background: [0.035, 0.037, 0.042], fog: false, gi: false });
      engine.addLight({ type: 'spot', pos: at(1.0, 0.55, 0.9), target: at(0, 0, 0), intensity: 7, angle: 0.4, radius: 0.15, temp: 5200, shadow: true });
      engine.addLight({ type: 'spot', pos: at(-0.8, 0.5, -0.9), target: at(0, 0, 0), intensity: 5, angle: 0.4, radius: 0.1, shadow: true });
      engine.addLight({ type: 'point', pos: at(-0.5, 0.1, 1.4), intensity: 0.8, radius: 0.1, temp: 6500, diffuse: 0.5 });
    },
    sun() { engine.setEnvironment({ preset: 'day', sun: { dir: [0.75, 0.55, 0.45], intensity: 3.2 }, sky: { type: 'clear', intensity: 0.7 }, fog: false, gi: false }); },
    back() { engine.setEnvironment({ preset: 'day', sun: { dir: [0.75, 0.3, -0.6], intensity: 5, temp: 4200 }, sky: { type: 'clear', intensity: 0.8 }, fog: false, gi: false }); },
    lamp() {
      engine.setEnvironment({ sun: false, sky: { data: pano, intensity: 0.25 }, background: [0.01, 0.01, 0.012], fog: false, gi: false });
      engine.addLight({ type: 'point', pos: at(0.45, 0.05, 0.25), intensity: 1.1, temp: 3000, radius: 0.03, shadow: true });
    },
  };
  const views = { studio: ['studio', 0.36, 0.3, -0.03], sun: ['sun', 0.36, -0.25, -0.03], back: ['back', 0.36, 0.35, -0.03], eyes: ['studio', 0.11, 0.2, -0.005], lamp: ['lamp', 0.36, 0.15, -0.03], profile: ['sun', 0.36, 1.2, -0.02] };
  function shot(name) {
    if (name.startsWith('d-')) { engine.impl.debug(name === 'd-off' ? null : name.slice(2)); return; }
    const [l, size, yaw, dy] = views[name] || views.studio;
    engine.clearScene(); lights[l](); engine.setLook(look);
    cam.fov = 24; const d = size / 2 / Math.tan(cam.fov * Math.PI / 360), c = new THREE.Vector3(eye.x, eye.y + dy, eye.z - 0.03);
    cam.position.set(c.x + Math.sin(yaw) * d, c.y + 0.02, c.z + Math.cos(yaw) * d); cam.lookAt(c); cam.updateProjectionMatrix();
    for (const e of fig.eyes || []) e.lookAt(cam.position);
    engine.setSubject(c);
  }
  shot(P.get('view') || 'studio');
  if (P.get('debug')) engine.impl.debug(P.get('debug'));
  return { shot, fig };
};
