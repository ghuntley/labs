// Test poses for reviewing deformation. Degrees, XYZ euler; '_r' mirrors '_l' automatically.
const P = {
  t: {},
  stand: { upperarm_l: [0, 0, -72], forearm_l: [0, -10, 0], fingers1_l: [0, 0, -25], fingers2_l: [0, 0, -30], index1_l: [0, 0, -18], index2_l: [0, 0, -22] },
  a: { upperarm_l: [0, 0, -45] },
  walk: { upperarm_l: [0, 25, -70], upperarm_r: [0, 25, 70], forearm_l: [0, -25, 0], forearm_r: [0, 40, 0], thigh_l: [-28, 0, 0], shin_l: [15, 0, 0], thigh_r: [20, 0, 0], shin_r: [30, 0, 0], spine: [0, 6, 0] },
  run: { spine: [12, 0, 0], upperarm_l: [0, 45, -68], upperarm_r: [0, 50, 68], forearm_l: [0, -85, 0], forearm_r: [0, 85, 0], thigh_l: [-60, 0, 0], shin_l: [70, 0, 0], thigh_r: [25, 0, 0], shin_r: [60, 0, 0], fingers1_l: [0, 0, -80], fingers2_l: [0, 0, -80], index1_l: [0, 0, -80], index2_l: [0, 0, -80] },
  cheer: { upperarm_l: [0, 0, 55], forearm_l: [0, 0, 20], head: [-10, 0, 0] },
  reach: { upperarm_l: [0, -80, -10], forearm_l: [0, -20, 0], upperarm_r: [0, 0, 70] },
  sit: { upperarm_l: [0, -20, -68], forearm_l: [0, -60, 0], thigh_l: [-88, 0, 4], shin_l: [88, 0, 0] },
  fight: { spine: [8, 20, 0], chest: [5, 10, 0], head: [0, -25, 0], upperarm_l: [0, -60, -35], forearm_l: [0, -100, 0], upperarm_r: [20, 30, 50], forearm_r: [0, 110, 0], thigh_l: [-35, 0, 10], shin_l: [40, 0, 0], thigh_r: [15, 0, -10], shin_r: [30, 0, 0], fingers1_l: [0, 0, -85], fingers2_l: [0, 0, -85], index1_l: [0, 0, -85], index2_l: [0, 0, -85] },
  look: { upperarm_l: [0, 0, -72], forearm_l: [0, -10, 0], neck: [5, 20, 0], head: [10, 25, 8] },
  bend: { spine: [25, 0, 0], chest: [20, 0, 10], upperarm_l: [0, -50, -50], thigh_l: [-50, 0, 0], shin_l: [80, 0, 0] },
};
const QD = { t: {}, stand: {}, walk: { fleg1_l: [-20, 0, 0], fleg2_l: [10, 0, 0], fleg3_l: [25, 0, 0], bleg1_r: [-18, 0, 0], bleg1_l: [15, 0, 0], fleg1_r: [15, 0, 0], neck: [5, 10, 0], head: [0, 10, 0] },
  look: { neck: [0, 20, 0], neck2: [0, 15, 0], head: [10, 20, 10] }, run: { fleg1_l: [-45, 0, 0], fleg3_l: [70, 0, 0], bleg1_l: [35, 0, 0], bleg3_l: [-30, 0, 0], neck: [20, 0, 0], head: [-15, 0, 0] } };
export const POSES = P;
export function pose(f, p) {
  const tab = f.rig === 'quad' ? QD : P; let d = typeof p === 'string' ? { ...(tab[p] || tab.stand) } : { ...p };
  if (typeof p === 'string' && f.rig !== 'quad' && f.body.armDown && d.upperarm_l && d.upperarm_l[2] < -60) { const k = f.body.armDown; d.upperarm_l = [d.upperarm_l[0], d.upperarm_l[1], -k]; if (d.upperarm_r && d.upperarm_r[2] > 60) d.upperarm_r = [d.upperarm_r[0], d.upperarm_r[1], k]; }
  for (const n in f.bones) { f.bones[n].quaternion.identity(); f.bones[n].position.copy(f.rest[n]); }
  const r = Math.PI / 180;
  for (const n in d) {
    const [x, y, z] = d[n]; f.bones[n]?.rotation.set(x * r, y * r, z * r);
    if (n.endsWith('_l')) { const m = n.slice(0, -2) + '_r'; if (!d[m]) f.bones[m]?.rotation.set(x * r, -y * r, -z * r); }
  }
}
