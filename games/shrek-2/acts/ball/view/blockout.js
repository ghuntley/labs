export async function build({ V, R, THREE, root, def }) {
  const [x0, , z0, x1, , z1] = def.bounds;
  if (def.terrain) root.add(R.terrain({ bounds: [x0, z0, x1, z1], height: def.terrain, material: 'grass' }));
  else { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), R.material('flagstone')); m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); root.add(m); }
  if (def.water != null) root.add(R.water({ kind: 'moat', pos: [0, def.water, 0], size: [400, 400] }));
  for (const s of V.g.world.solids) {
    if (s.def.hidden || s.tag === 'ceiling' || String(s.id).startsWith('prop:')) continue;
    const h = s.y1 - s.y0, m = new THREE.Mesh(s.kind === 'cyl' ? new THREE.CylinderGeometry(s.r, s.r, h, 16) : new THREE.BoxGeometry(s.hx * 2, s.kind === 'ramp' ? 0.1 : h, s.hz * 2), R.material(s.surface === 'wood' ? 'wood_worn' : 'stone_wall'));
    m.position.set(s.x, s.y0 + h / 2, s.z); m.rotation.order = 'YXZ'; m.rotation.y = s.yaw; if (s.kind === 'ramp') m.rotation.x = -Math.atan2(h, s.hz * 2); root.add(m);
  }
  return { cache: true };
}
