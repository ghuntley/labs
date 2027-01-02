// Secondary light shafts: cones under lamps, daylight through gaps and skylights. The main window shafts
// live in set.js. These are drawn only near the camera, and fewer of them on phones and low tiers.

const cone = (a, b, r, color, k, o = {}) => ({ type: 'cone', pos: a, target: b, radius: r, r0: 0.12, color, intensity: k, soft: 0.8, falloff: 1.4, ...o });
const slab = (a, b, w, h, color, k, o = {}) => ({ type: 'shaft', pos: a, target: b, size: [w, h], color, intensity: k, ...o });
const B = 14, U = 12;

// Most important first within each set.
export const SHAFTS = {
  alley: [
    // Daylight slanting over the low wall, and the lamp above the service door.
    slab([-6, 13, 5], [-10.5, 0, -2.5], 5, 3, 0xfff0d8, 0.5, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([9, 13, 5], [4.5, 0, -2.5], 4, 3, 0xfff0d8, 0.4, { soft: 0.8, falloff: 0.8, far: 60 }),
    cone([-1, 3.6, -4.3], [-1, 1.1, -3.9], 1.1, 0xffd9a0, 0.5),
  ],
  tenement: [
    slab([-10.9, 1.9, 3.0], [-4, 0.1, 3.1], 0.8, 1.0, 0xf0f8f0, 0.5, { type: 'blinds', slats: 2, open: 0.9, panes: 2 }),
    cone([-0.3, U + 2.6, 28.6], [-0.3, U, 28.6], 1.5, 0xf2f0d8, 0.35),
    ...[4, 8.5, 13, 17.5, 22, 26.5].map(z => cone([0, U + 2.6, z], [0, U, z], 1.1, 0xeef2dc, 0.25, { far: 16 })),
    slab([0, 2.9, 3.4], [0, 0, 3.4], 1.4, 0.3, 0xe4f0dc, 0.3, { spread: 3, soft: 0.8 }),
    cone([-0.5, U + 2.5, 31.5], [-0.5, U, 31.5], 1.0, 0xffd9a8, 0.4),
  ],
  oracle: [
    // Shaded lamps in the waiting room, the ceiling light in the hall and daylight spilling into it.
    cone([3.6, 1.25, 2.6], [3.6, 0, 2.6], 0.8, 0xffc890, 1.6, { r0: 0.22, far: 9 }),
    cone([1.75, 0.9, -2.6], [1.75, 0.3, -2.6], 0.45, 0xffc890, 1.6, { r0: 0.16, far: 9 }),
    slab([-2.8, 1.2, -2.9], [-3.8, 0.2, -5.3], 1.1, 1.8, 0xffe0b8, 1.2, { soft: 0.7, aniso: 0.2, far: 9 }),
    cone([-5, 2.7, -4.4], [-5, 0, -4.4], 1.2, 0xffe4c0, 1.0, { far: 9 }),
    ...[-1.3, 1.3].map(x => cone([x, 1.88, -2.85], [x, 2.8, -2.75], 0.4, 0xffc890, 1.4, { r0: 0.09, far: 9 })),
  ],
  stairs: [
    slab([-1.8, 4.9, -7.8], [0.6, 2, -6.6], 0.9, 1.0, 0xf0e4c8, 0.35, { soft: 0.6, far: 10 }),
    slab([-0.8, 14, -1.5], [-1.2, -6, -1.0], 0.8, 0.8, 0xfff4d8, 0.45, { side: [1, 0, 0], falloff: 1.0, soft: 0.5, far: 40 }),
    slab([0.9, 14, 1.2], [1.1, -6, 1.6], 0.7, 0.9, 0xfff4d8, 0.4, { side: [1, 0, 0], falloff: 1.0, soft: 0.5, far: 40 }),
    cone([1.5, 7.1, 7.5], [1.5, 4, 7.5], 1.3, 0xc8d8b8, 0.3),
  ],
  eighth: [
    slab([-7, 3.6, 6], [-7.2, 0, 6.4], 1.0, 0.8, 0xe8e0c0, 0.3, { type: 'blinds', slats: 5, open: 0.6, side: [1, 0, 0], falloff: 0.8 }),
    slab([-7.5, 3.6, -14], [-7.2, 0, -13.2], 1.0, 0.8, 0xe8e0c0, 0.3, { type: 'blinds', slats: 5, open: 0.6, side: [1, 0, 0], falloff: 0.8 }),
    slab([-4, 3.6, -4], [-4.3, 0, -3.4], 0.9, 0.7, 0xd8dcc0, 0.2, { type: 'blinds', slats: 4, open: 0.6, side: [1, 0, 0], falloff: 0.8 }),
    slab([6, 3.6, 6], [5.7, 0, 6.5], 0.9, 0.7, 0xd8dcc0, 0.2, { type: 'blinds', slats: 4, open: 0.6, side: [1, 0, 0], falloff: 0.8 }),
    ...[6, -4, -14].map(z => cone([0, 3.5, z], [0, 0, z], 1.3, 0xc8ccb0, 0.3)),
    cone([-12, 3.1, -12], [-12, 0, -12], 1.5, 0xd8e0c8, 0.3),
  ],
  walls: [
    slab([0, 26.8, 0], [0, 6, 0], 1.0, 2.6, 0xe8ecd8, 0.35, { side: [1, 0, 0], falloff: 1.0, soft: 0.6, zone: 'shaft', far: 40 }),
    slab([4.6, B + 2.3, -3.8], [4.3, B + 0.2, 0.5], 1.5, 1.6, 0xfff4dc, 0.5, { type: 'blinds', slats: 2, open: 0.92, panes: 2, zone: 'bath' }),
    slab([0, 4.5, 0], [0.2, 0, 0.2], 1.3, 3.6, 0xb8d0c8, 0.35, { side: [1, 0, 0], soft: 0.6, zone: 'base' }),
    cone([6, 3.75, 0], [6, 0, 0], 1.8, 0xe0c8a0, 0.4, { r0: 0.22, zone: 'base' }),
    cone([-5, 3.75, 5], [-5, 0, 5], 1.8, 0xd8d0b0, 0.4, { r0: 0.22, zone: 'base' }),
    ...[20.5, 12.5].map((y, i) => slab([0.75, y, i ? 0.8 : -0.8], [-0.6, y - 0.7, i ? 0.5 : -0.5], 1.2, 1.2, 0xe8dcc0, 0.5, { type: 'holes', grid: [8, 8], fill: 0.3, zone: 'shaft', far: 8 })),
  ],
  streets: [
    slab([23, 16, -16], [17.5, 0, -20], 5, 4, 0xfff4e0, 0.45, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([44, 16, -31], [38, 0, -35.5], 5, 4, 0xfff4e0, 0.45, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([62, 16, -48], [57, 0, -52], 5, 4, 0xfff4e0, 0.45, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([-30, 16, -18], [-35, 0, -22], 5, 4, 0xfff4e0, 0.4, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([50, 16, -60], [44, 0, -64.5], 5, 4, 0xfff4e0, 0.4, { soft: 0.8, falloff: 0.8, far: 60 }),
  ],
  tvshop: [
    cone([0, 3.0, 4], [0, 0, 4], 1.6, 0xffd9a0, 0.4, { r0: 0.25 }),
    cone([1.95, 1.4, 2.8], [1.95, 0.9, 2.8], 0.3, 0xffc890, 0.6, { r0: 0.08 }),
  ],
};

/** Add a set's secondary shafts. `zone()` may name the part of the set the camera is in. */
export function shafts(S, name) {
  const list = SHAFTS[name];
  if (!list || S.fb || !(S.q.vol > 0)) return;
  const cap = S.q.detail > 2 ? 8 : S.q.detail > 1 ? (S.q.handheld ? 3 : 5) : 2;
  const live = list.map(({ far = 22, zone, ...d }) => ({ far, zone, at: d.pos.map((v, i) => (v + d.target[i]) / 2), v: S.R.addVolume({ ...d, intensity: d.intensity * S.dim }) }));
  const near = [];
  S.ups.push(() => {
    const c = S.R.camera.position, here = S.zone?.(); near.length = 0;
    for (const e of live) {
      e.d = Math.hypot(e.at[0] - c.x, (e.at[1] - c.y) * 1.5, e.at[2] - c.z);
      e.v.enabled = false;
      if (e.d < e.far && (!e.zone || !here || e.zone === here)) near.push(e);
    }
    if (near.length > cap) near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < Math.min(cap, near.length); i++) near[i].v.enabled = true;
  });
}
