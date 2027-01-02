// Small smoke scene touching most engine features. ?debug=ao  ?env=day  ?look=filmic
export default async (engine, P, { THREE }) => {
  const I = engine.impl, add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, typeof m === 'string' || !m.isMaterial ? engine.material('standard', m) : m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; engine.scene.add(o); return o; };
  const env = P.get('env') || 'interior';
  I.setEnvironment?.({ preset: env, bounds: [-6, 0, -6, 6, 5, 6], sun: { dir: [0.8, 0.6, 0.3], intensity: 5 } });
  I.setLook?.(P.get('look') || 'neutral');
  const wall = { color: [0.6, 0.58, 0.55], roughness: 0.8 }, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  add(B(12, 0.2, 12), { color: [0.3, 0.3, 0.32], roughness: 0.12 }, 0, -0.1, 0);
  if (env === 'interior') {
    add(B(12.4, 5, 0.2), wall, 0, 2.5, -6.1); add(B(12.4, 5, 0.2), wall, 0, 2.5, 6.1); add(B(0.2, 5, 12), { color: [0.6, 0.12, 0.08] }, -6.1, 2.5, 0);
    add(B(12.4, 0.2, 12.4), wall, 0, 5.1, 0);
    add(B(0.2, 1.2, 12), wall, 6.1, 0.6, 0); add(B(0.2, 1, 12), wall, 6.1, 4.5, 0);
    for (let i = -2; i <= 2; i++) add(B(0.2, 3, 1.2), wall, 6.1, 2.6, i * 2.8);
  }
  for (let i = 0; i < 5; i++) { add(new THREE.SphereGeometry(0.5, 48, 24), { color: [0.9, 0.7, 0.4], metalness: 1, roughness: 0.05 + i * 0.2 }, -3 + i * 1.5, 0.5, -2); add(new THREE.SphereGeometry(0.5, 48, 24), { color: [0.1, 0.25, 0.6], roughness: 0.05 + i * 0.2 }, -3 + i * 1.5, 0.5, 0); }
  add(B(1, 2, 1), new THREE.MeshStandardMaterial({ color: 0x44aa66, roughness: 0.5 }), -4, 1, -4);
  for (let i = 0; i < 24; i++) {
    const c = new THREE.Color().setHSL(i / 24, 0.9, 0.5), x = -5.5 + (i % 12) * 1, y = i < 12 ? 3 : 4.2;
    I.addLight?.({ pos: [x, y, -5.5], color: [c.r, c.g, c.b], intensity: 1.5, range: 4 });
    add(new THREE.SphereGeometry(0.06, 12, 8), engine.material('emissive', { color: [c.r, c.g, c.b], intensity: 6 }), x, y, -5.5).castShadow = false;
  }
  I.addLight?.({ type: 'spot', pos: [0, 4.5, 2], target: [0, 0, 0], intensity: 30, angle: 0.5, shadow: true });
  I.addLight?.({ type: 'tube', pos: [3, 2, 2], axis: [1, 0, 0], length: 2, intensity: 6, temp: 3000 });
  I.addLight?.({ type: 'area', pos: [-3, 3, 2], dir: [0, -1, 0], size: [1.5, 1], intensity: 6 });
  if (P.has('planar')) I.addReflector?.({ y: 0 });
  if (P.has('dof')) I.setFocus?.({ distance: 5 });
  if (P.has('glass')) add(new THREE.SphereGeometry(0.6, 32, 16), { color: [0.2, 0.8, 0.9], transparent: true, opacity: 0.4, roughness: 0.1 }, 1, 1.2, 2);
  if (P.get('debug')) I.debug?.(P.get('debug'));
  const cam = engine.camera; cam.position.set(1.5, 2.2, 5.5); cam.lookAt(-0.5, 1, -1);
  return { shot(n) { if (n === 'top') { cam.position.set(0, 4.5, 5); cam.lookAt(0, 0, 0); I.cut?.(); } else I.debug?.(n === 'none' ? null : n); } };
};
