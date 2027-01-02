// Look-development stage: material swatches, relief, lights and shafts.
export async function build({ R, THREE, root, variant }) {
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, typeof mat === 'string' ? R.material(mat) : mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; root.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, ry) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, ry);
  if (variant === 'room') {
    box(14, .2, 14, 'flagstone', 0, -.2, 0);
    box(14, 6, .4, 'stone_block', 0, 0, 7); box(.4, 6, 14, 'stone_block', -7, 0, 0); box(14, 6, .4, 'stone_block', 0, 0, -7);
    // east wall with a window
    box(.4, 6, 5.5, 'stone_block', 7, 0, -4.25); box(.4, 6, 5.5, 'stone_block', 7, 0, 4.25); box(.4, 1.5, 3, 'stone_block', 7, 0, 0); box(.4, 1.5, 3, 'stone_block', 7, 4.5, 0);
    box(15, .4, 15, 'wood_dark', 0, 6, 0);
    for (const x of [-4, 0, 4]) box(.4, .4, 14, 'wood_beam', x, 5.6, 0);
    box(3, .1, 1.4, 'wood_plank', -2, .9, 3); for (const i of [-1, 1]) for (const j of [-1, 1]) box(.12, .9, .12, 'wood_beam', -2 + i * 1.3, 0, 3 + j * .55);
    add(new THREE.SphereGeometry(.25, 32, 16), 'gold', -2.6, 1.25, 3); add(new THREE.CylinderGeometry(.15, .2, .5, 24), 'terracotta', -1.5, 1.25, 3);
    box(2, 3, .05, 'velvet', -3, 2, 6.75); box(1.6, 2.4, .05, 'stained_glass', 3, 2, 6.78);
    box(3, .02, 4, 'cloth', 0, 0, 0);
    R.addLight({ pos: [-5, 2, 4], color: 0xff9a40, intensity: 14, range: 12, flicker: 1 });
    R.addLight({ pos: [4, 2.5, -4], color: 0xffb060, intensity: 8, range: 10, flicker: .6 });
    R.addShaft({ from: [7, 3, 0], to: [0, 0, 0], r: 1.4, intensity: 1.5, box: true });
    return { terrain: false };
  }
  box(60, .2, 60, 'cobble', 0, -.2, 0);
  const ids = ['stone_wall', 'stone_block', 'stone_castle', 'stone_white', 'brick', 'plaster', 'wood_plank', 'wood_rough', 'thatch', 'roof_tile', 'bark', 'rock'];
  ids.forEach((id, i) => {
    const x = (i - 5.5) * 2.6;
    box(2, 2.4, 1, id, x, 0, 8);
    add(new THREE.CylinderGeometry(.45, .5, 2.2, 32, 4), id, x, 1.1, 5.5);
  });
  ['iron', 'iron_rust', 'steel', 'gold', 'brass', 'copper', 'marble', 'ceramic', 'terracotta', 'velvet', 'leather', 'wax'].forEach((id, i) => add(new THREE.SphereGeometry(.4, 48, 24), id, (i - 5.5) * 1.1, .4, 3));
  box(3, 3, 3, R.material('stone_wall', { moss: .6 }), -12, 0, -2, .5);
  box(3, 1, 3, R.material('flagstone', { wet: .8 }), 12, 0, -2, .3);
  add(new THREE.CylinderGeometry(1, 1.3, 6, 32, 8), 'bark_red', 14, 3, 4);
  const mir = add(new THREE.PlaneGeometry(2, 3), 'mirror_glass', -9, 1.6, 2, 2.6); R.addReflection(mir);
  return { terrain: false };
}
