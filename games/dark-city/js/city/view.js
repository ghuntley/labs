// Draws a City. Placeholder.
export async function createCityView(R, city, o = {}) {
  const { THREE } = R, root = new THREE.Group();
  (o.parent || R.world).add(root);
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const meshes = city.list.map(b => { const m = new THREE.Mesh(geo, R.material(b.tunable ? 'brick' : 'stone')); root.add(m); return m; });
  if (city.ground !== null) { const g = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2), R.material('asphalt')); g.position.y = city.ground; root.add(g); }
  const view = {
    root,
    update() { city.list.forEach((b, i) => { const m = meshes[i]; m.position.set(b.x, b.y, b.z); m.scale.set(b.w, Math.max(0.01, b.h), b.d); m.rotation.y = b.yaw; m.visible = b.h > 0.05; }); },
    set() {},
    dispose() { root.removeFromParent(); geo.dispose(); },
  };
  view.update();
  return view;
}
export async function vehicle(R, kind = 'sedan') {
  const g = new R.THREE.Group(), size = { bus: [2.5, 3, 10], train: [3, 3.6, 16], boat: [1.4, 0.6, 3.6], ferry: [10, 8, 40] }[kind] || [1.9, 1.6, 4.8];
  const m = R.box(...size, R.material('painted', { color: kind === 'cab' ? 0xc8a020 : 0x202428 })); m.position.y = size[1] / 2; g.add(m);
  g.userData.seats = [[0.4, 0.5, 0.2], [-0.4, 0.5, 0.2], [0.4, 0.5, -0.8], [-0.4, 0.5, -0.8]];
  g.userData.update = () => {};
  return g;
}
export async function streetProp(R, kind) { return R.box(0.3, kind === 'lamp' ? 4.5 : 1, 0.3, 'iron').translateY(kind === 'lamp' ? 2.25 : 0.5); }
export async function createVista(R, kind, o = {}) { const root = new R.THREE.Group(); (o.parent || R.world).add(root); return { root, set() {}, update() {}, dispose() { root.removeFromParent(); } }; }
