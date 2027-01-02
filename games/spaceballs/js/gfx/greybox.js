// A stand-in for any set that has no view yet, built from its collision data.
export async function greybox(B, def, o = {}) {
  if (def.floor === null) return;
  const [x0, z0, x1, z1] = def.bounds || [-30, -30, 30, 30], w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (def.terrain) await B.terrain({ a: 'sand', b: 'dirt', rock: 'rock', cx, cz, inner: Math.max(w, d) / 2, ...(o.terrain || {}) });
  else if (def.room) B.room(w, def.room[4] + 0.2, d, { x: cx, z: cz, ...(o.room || {}) });
  else B.box(o.floor || 'grass', cx, -0.5, cz, w + 200, 0.5, d + 200, o.ft);
  for (const c of def.walls || []) {
    const h = Math.min(c.y1 ?? 3, 30);
    if (c.box) B.box(o.wall || 'concrete', c.box[0], 0, c.box[1], c.box[2], h, c.box[3], o.wt, { yaw: c.yaw || 0 });
    else B.cyl(o.wall || 'concrete', c.cyl[0], 0, c.cyl[1], c.cyl[2], h, o.wt);
  }
  for (const f of def.floors || []) {
    if (f.cyl) { B.cyl(o.wall || 'concrete', f.cyl[0], 0, f.cyl[1], f.cyl[2], f.h, o.wt); continue; }
    const [x, z, fw, fd] = f.box;
    if (f.h1 !== undefined && f.h1 !== f.h) { const n = 10; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, lz = (u - 0.5) * fd, yaw = f.yaw || 0; B.box(o.wall || 'concrete', x + Math.sin(yaw) * lz, 0, z + Math.cos(yaw) * lz, fw, Math.max(0.02, f.h + (f.h1 - f.h) * u), fd / n, o.wt, { yaw }); } }
    else B.box(o.wall || 'concrete', x, 0, z, fw, f.h, fd, o.wt, { yaw: f.yaw || 0 });
  }
  if (def.room) { const n = Math.max(1, Math.round(Math.max(w, d) / 8)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5; B.light(cx + (w > d ? u * w : 0), Math.min(def.room[4] - 0.3, 4), cz + (w > d ? 0 : u * d), o.light || 0xffe0c0, o.i || 12, 14); } }
}
