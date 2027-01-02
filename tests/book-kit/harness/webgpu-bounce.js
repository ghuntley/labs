// Near-field bounce light: sun on a red floor beside white blocks, and a lamp in a corner. ?gi ?debug=gi
export default async (engine, P, { THREE }) => {
  const add = (g, c, x, y, z, r = 0.8) => { const o = new THREE.Mesh(g, engine.material('standard', { color: c, roughness: r })); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; engine.scene.add(o); return o; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), white = [0.7, 0.7, 0.68];
  engine.setEnvironment({ preset: 'interior', bounds: [-4, 0, -4, 4, 4, 4], sun: { dir: [0.5, 0.75, 0.45], intensity: 4 }, gi: P.has('gi') ? 'auto' : false, fog: false, ambient: { sky: [0.3, 0.33, 0.4], ground: [0.12, 0.1, 0.1] } });
  engine.setLook({ preset: 'reference', exposure: { auto: false, fixed: 1.1 } });
  add(B(8, 0.2, 8), [0.6, 0.08, 0.05], 0, -0.1, 0);
  add(B(8, 4, 0.2), white, 0, 2, -3); add(B(0.2, 4, 8), [0.1, 0.4, 0.15], -3, 2, 0);
  add(B(0.8, 1.6, 0.8), white, -1.2, 0.8, -1.2); add(new THREE.SphereGeometry(0.5, 48, 32), white, 0.4, 0.5, -0.6);
  add(B(1.6, 0.5, 0.6), white, 1.2, 0.25, -2.4); add(new THREE.CapsuleGeometry(0.25, 1, 8, 24), white, -2.2, 0.75, 0.4);
  // roof with an opening
  add(B(8, 0.2, 3), white, 0, 4, 2.5); add(B(8, 0.2, 2.5), white, 0, 4, -2.8); add(B(3, 0.2, 8), white, -2.5, 4, 0); add(B(2, 0.2, 8), white, 3, 4, 0);
  add(B(0.2, 4, 8), white, 4, 2, 0);
  engine.addLight({ pos: [2.6, 0.6, -2.3], intensity: 3, color: [0.3, 0.6, 1], shadow: true });
  engine.camera.position.set(2.2, 1.8, 3.6); engine.camera.lookAt(-0.6, 0.7, -1.2);
  if (P.get('debug')) engine.impl.debug(P.get('debug'));
  return { shot(n) { engine.impl.debug(n === 'off' ? null : n); } };
};
