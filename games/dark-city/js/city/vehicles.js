export async function vehicle(R, kind = 'sedan') {
  const g = new R.THREE.Group(), size = { bus: [2.5, 3, 10], train: [3, 3.6, 16], boat: [1.4, 0.6, 3.6], ferry: [10, 8, 40] }[kind] || [1.9, 1.6, 4.8];
  const m = R.box(...size, R.material('painted', { color: kind === 'cab' ? 0xc8a020 : 0x202428 })); m.position.y = size[1] / 2; g.add(m);
  g.userData.seats = [[0.4, 0.5, 0.2], [-0.4, 0.5, 0.2], [0.4, 0.5, -0.8], [-0.4, 0.5, -0.8]];
  g.userData.update = () => {};
  return g;
}
export const VEHICLES = [];
