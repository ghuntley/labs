// Architectural pieces for the quest sets. Facades are drawn in local XY facing +Z, standing on y = 0.
import { arch, archCurve, archBand, archWall, circle, rect, rrect, shield, star, lean } from './geo.js';
const PI = Math.PI, TAU = PI * 2;

// Moulding profiles for sweeps.
export const PROF = {
  plinth: h => [[0.12, 0], [0.12, h], [0, h + 0.12]],
  band: [[0, 0], [0.1, 0.05], [0.12, 0.15], [0, 0.22]],
  cornice: [[0, 0], [0.08, 0.05], [0.1, 0.15], [0.25, 0.25], [0.35, 0.3], [0.35, 0.45], [0, 0.5]],
  cap: [[0, 0], [0.08, 0.04], [0.08, 0.16], [0, 0.2]],
};
export const foot = (w, d, x = 0, z = 0) => [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]];
export const mould = (g, prof, w, d, y, x = 0, z = 0) => g.sweep(prof, foot(w, d, x, z), y, { closed: true });

// Window on a wall at z = 0. o: {kind, frame, pane, glow, mull, sill, shutters, depth, far}
export function win(g, x, y, w, h, o = {}) {
  const kind = o.kind || 'pointed', t = o.t || Math.min(0.22, w * 0.14), fr = o.frame || 'trim';
  // Windows high up or far off keep their outline and lose the fine edges.
  const far = o.far || (g.lod < 1 && w < 2.5 && g.w(x, y, 0)[1] > 9), seg = far ? 4 : 6, bev = far || g.lod < 0.6 ? 0 : 0.02;
  g.at(x, y, o.z || 0, () => {
    const out = kind === 'rect' ? rect(w, h) : arch(w, h, kind, 0, 0, seg);
    g.with({ mat: o.pane || 'pane', col: o.col, glow: o.glow }, () => g.poly(out, 0, 0, 0.03));
    g.use(fr, o.fcol);
    if (kind === 'rect') { for (const s of [-1, 1]) g.box(t, h, 0.16, s * (w / 2 + t / 2), 0, 0.06, { bev, skip: 'n' }); g.box(w + t * 2 + 0.1, t * 1.2, 0.2, 0, h, 0.08, { bev, skip: 'n' }); }
    else g.extrude(archBand(w, h, t, kind, true, seg), 0.18, 0, 0, 0.07, { bev, noBack: true });
    if (o.sill !== false) g.box(w + t * 2 + 0.2, 0.12, 0.3, 0, -0.12, 0.12, { bev, skip: 'n' });
    if (o.mull !== false && g.lod > 0.3) {
      g.use(o.mmat || fr, o.mcol || o.fcol); const n = o.mull ?? (w > 1.6 ? 2 : w > 0.9 ? 1 : 0);
      for (let i = 1; i <= n; i++) g.box(0.07, h * (kind === 'rect' ? 1 : 0.85), 0.08, -w / 2 + w * i / (n + 1), 0, 0.06, { bev: 0, skip: 'n' });
      g.box(w, 0.07, 0.08, 0, h * 0.5, 0.06, { bev: 0, skip: 'n' });
    }
    if (o.shutters) { g.use('paint', o.shutters); for (const s of [-1, 1]) g.box(w * 0.5, h, 0.05, s * (w * 0.75 + t), 0, 0.08, { bev: 0.01 }); }
    if (o.box) { g.use('wood').box(w, 0.25, 0.3, 0, -0.4, 0.25); g.use('leaf').blob(w * 0.3, 0, -0.12, 0.27, { sx: 1.6, sy: 0.5, sz: 0.6, det: 1 }); if (g.fine) for (let i = 0; i < 6; i++) g.use('soft', o.box).ball(0.06, (i / 5 - 0.5) * w * 0.8, -0.02 + (i % 2) * 0.06, 0.36, { rows: 3, seg: 5 }); }
  });
}
// Doorway with a closed or open leaf. o: {kind, open, frame, mat, col, double}
export function doorway(g, x, w, h, o = {}) {
  const kind = o.kind || 'pointed', t = o.t || 0.3;
  g.at(x, o.y || 0, o.z || 0, () => {
    g.use(o.open ? 'dark' : o.mat || 'plank', o.open ? undefined : o.col).with({ uvRot: !o.open }, () => g.poly(kind === 'rect' ? rect(w, h) : arch(w, h, kind), 0, 0, 0.04));
    if (!o.open) {
      g.use('iron'); for (const y of [0.25, 0.6]) g.box(w * 0.9, 0.1, 0.03, 0, h * y, 0.06, { bev: 0 });
      if (w > 1.8) g.use('dark').box(0.04, h * 0.95, 0.03, 0, 0, 0.06, { bev: 0 });
      g.use('brass'); for (const s of w > 1.8 ? [-1, 1] : [1]) g.ball(0.06, s * (w > 1.8 ? 0.2 : w * 0.3), 1.1, 0.1, { rows: 4 });
    }
    g.use(o.frame || 'trim', o.fcol);
    if (kind === 'rect') { for (const s of [-1, 1]) g.box(t, h, 0.3, s * (w / 2 + t / 2), 0, 0.12); g.box(w + t * 2.4, t, 0.34, 0, h, 0.14); }
    else { g.extrude(archBand(w, h, t, kind), 0.3, 0, 0, 0.12, { noBack: true }); if (o.grand) g.extrude(archBand(w + t * 2, h + t, t * 0.6, kind), 0.45, 0, 0, 0.2, { noBack: true }); }
    if (o.step !== false) g.box(w + t * 2, 0.15, 0.7, 0, 0, 0.35);
  });
}
// Gable roof with ridge along X. Sits on y.
export function gable(g, w, d, h, y, o = {}) {
  const ov = o.over ?? 0.5, W = w + ov * 2, D = d / 2 + ov, drop = ov * h / (d / 2), th = o.th || 0.2;
  g.with({ mat: o.mat || 'slate', col: o.col }, () => {
    for (const s of [-1, 1]) {
      const a = [-W / 2 * s, y - drop, D * s], b = [W / 2 * s, y - drop, D * s], c = [W / 2 * s, y + h, 0], e = [-W / 2 * s, y + h, 0];
      if (o.sag) g.grid(g.seg(8, 2), 4, (u, v) => [(u - 0.5) * W * s, y - drop + (h + drop) * v - Math.sin(u * PI) * o.sag * (0.4 + v) - Math.sin(v * PI) * o.sag * 0.5, D * s * (1 - v)]);
      else g.quad(a, b, c, e);
      g.quad(e, c, b, a, { ck: [0.5, 0.5] });
      g.use(o.edge || 'wood').box(W, th, 0.12, 0, y - drop - th, D * s, { bev: 0 });
      g.use(o.mat || 'slate', o.col);
    }
  });
  g.use(o.ridge || o.mat || 'slate', o.rcol || o.col).box(W + 0.05, 0.18, 0.25, 0, y + h - 0.08, 0, { bev: 0.04 });
  if (o.ends !== false) for (const s of [-1, 1]) g.at(s * w / 2, y, 0, s * PI / 2, () => { g.use(o.wall || 'stone', o.wcol).poly([[-d / 2, 0], [d / 2, 0], [0, h]], 0, 0, 0); if (o.barge !== false) { g.use(o.edge || 'wood'); for (const k of [-1, 1]) g.beam([k * D, -drop, ov], [0, h, ov], 0.1, 0.25, { bev: 0 }); } });
}
// Hipped or pyramidal roof.
export function hip(g, w, d, h, y, o = {}) {
  const ov = o.over ?? 0.4, X = w / 2 + ov, Z = d / 2 + ov, r = Math.max(0, X - Z), rz = Math.max(0, Z - X);
  g.with({ mat: o.mat || 'slate', col: o.col }, () => {
    const c = [[-X, y, Z], [X, y, Z], [X, y, -Z], [-X, y, -Z]], t = [[-r, y + h, rz], [r, y + h, rz], [r, y + h, -rz], [-r, y + h, -rz]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (t[i][0] === t[j][0] && t[i][2] === t[j][2]) g.face([c[i], c[j], t[i]]); else g.quad(c[i], c[j], t[j], t[i]); }
    g.quad(c[3], c[2], c[1], c[0], { ck: [0.5, 0.5] });
  });
}
export function spire(g, x, y, z, r, h, o = {}) {
  g.with({ mat: o.mat || 'slate', col: o.col }, () => g.lathe([[r * 0.8, -0.1], [r * 1.12, 0], [r * 0.85, h * 0.15], [r * 0.45, h * 0.5], [r * 0.12, h * 0.88], [0, h]], x, y, z, { seg: o.seg || 16, flat: o.flat }));
  if (o.finial !== false) { g.use('gold').cyl(0.05 * Math.max(1, r * 0.6), h * 0.15 + 0.5, x, y + h * 0.95, z, { seg: 5 }); g.ball(0.12 * Math.max(1, r * 0.5), x, y + h + 0.1, z, { rows: 4 }); }
}
export function crenels(g, x0, z0, x1, z1, y, o = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / (o.gap || 1.4))), a = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.box(o.d || 0.5, o.h || 0.8, L / n * 0.55, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, { ry: a, skip: 'b' }); }
}
export function chimney(g, x, y, z, h = 3, o = {}) {
  g.use(o.mat || 'brick').box(o.w || 0.9, h, o.w || 0.9, x, y, z, { skip: 'b' }); g.use('trim').box((o.w || 0.9) + 0.2, 0.2, (o.w || 0.9) + 0.2, x, y + h, z);
  const n = o.pots || 2; for (let i = 0; i < n; i++) g.use('clay').lathe([[0.16, 0], [0.12, o.tall || 0.7], [0.17, (o.tall || 0.7) + 0.05], [0.17, (o.tall || 0.7) + 0.15], [0.1, (o.tall || 0.7) + 0.15]], x + (i - (n - 1) / 2) * 0.4, y + h + 0.2, z, { seg: 8 });
}
// Round tower.
export function tower(g, x, z, r, h, o = {}) {
  const y = o.y || 0, seg = o.seg || 20;
  g.use(o.mat || 'stone', o.col).lathe([[r * 1.15, y - 1], [r * 1.05, y + 1.5], [r, y + 2.5], [r * 0.97, y + h]], x, 0, z, { seg, ck: [0.75, 1] });
  g.use(o.trim || 'trim', o.tcol);
  for (let k = o.every || 6; k < h - 2; k += o.every || 6) g.lathe([[r, k], [r + 0.12, k + 0.08], [r + 0.12, k + 0.25], [r, k + 0.3]], x, y, z, { seg });
  g.lathe([[r * 0.97, h - 0.8], [r * 1.12, h - 0.3], [r * 1.15, h], [r * 1.15, h + 0.6], [0, h + 0.6]], x, y, z, { seg });
  if (g.lod > 0.3) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.box(0.3, 0.6, 0.4, x + Math.sin(a) * r, y + h - 1.1, z + Math.cos(a) * r, { ry: a, bev: 0, taper: 1.3 }); }
  const nW = o.windows ?? 3;
  for (let i = 0; i < nW; i++) { const a = (o.face || 0) + (i - (nW - 1) / 2) * 1.1; for (let k = 0; k < (o.rows || 2); k++) g.at(x + Math.sin(a) * r * 0.97, y + h - 4 - k * 6, z + Math.cos(a) * r * 0.97, a, () => { if (h - 4 - k * 6 > 1) win(g, 0, 0, 0.8, 1.8, { kind: o.kind || 'pointed', glow: o.glow, mull: 0 }); }); }
  if (o.roof === 'flat') { g.use(o.mat || 'stone', o.col); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.box(r * 0.35, 0.9, 0.5, x + Math.sin(a) * r * 1.08, y + h + 0.6, z + Math.cos(a) * r * 1.08, { ry: a }); } }
  else spire(g, x, y + h + 0.6, z, r * 1.15, o.spire || r * 3, { mat: o.roof || 'slate', col: o.rcol, seg });
}
// A range of building with windows on its front (+Z) and optionally other sides.
// o: {floors, fh, wall, wcol, roof, rcol, rh, kind, bays, door, sides, chimneys, arcade, timber, dormers, glow}
export function hall(g, w, d, o = {}) {
  const fl = o.floors || 2, fh = o.fh || 4, H = fl * fh, wall = o.wall || 'stone', bays = o.bays || Math.max(1, Math.round(w / 3.6)), bw = w / bays;
  g.use(wall, o.wcol).box(w, H, d, 0, 0, 0, { skip: 'bt', lo: 0.8 });
  g.use(o.trim || 'trim', o.tcol); mould(g, PROF.plinth(0.6), w, d, 0); mould(g, PROF.cornice, w, d, H - 0.45);
  for (let f = 1; f < fl; f++) mould(g, PROF.band, w, d, f * fh - 0.1);
  if (o.quoins !== false && g.fine) for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let y = 0.8, i = 0; y < H - 0.8; y += 0.6, i++) g.box(i % 2 ? 0.5 : 0.8, 0.5, i % 2 ? 0.8 : 0.5, sx * (w / 2 - (i % 2 ? 0.22 : 0.37)), y, sz * (d / 2 - (i % 2 ? 0.37 : 0.22)), { bev: 0 });
  const face = (len, n, main) => {
    const b = len / n;
    for (let f = 0; f < fl; f++) for (let i = 0; i < n; i++) {
      const x = -len / 2 + b * (i + 0.5);
      if (main && f === 0 && o.arcade) { g.use('dark').poly(arch(b * 0.72, fh * 0.85, o.kind || 'round'), x, 0, 0.03); g.use(o.trim || 'trim', o.tcol).extrude(archBand(b * 0.72, fh * 0.85, 0.25, o.kind || 'round'), 0.5, x, 0, 0.25, { noBack: true }); continue; }
      if (main && f === 0 && o.door && i === (n >> 1)) { doorway(g, x, Math.min(2.6, b * 0.7), fh * 0.8, { kind: o.kind, grand: true, col: o.dcol }); continue; }
      const ww = o.ww || Math.min(1.6, b * 0.45), wh = o.wh || fh * 0.58;
      win(g, x, f * fh + fh * 0.24, ww, wh, { far: o.far, kind: o.kind || 'pointed', glow: o.glow && g.r() < o.glow ? 1.2 : undefined, col: o.glow ? '#ffcf90' : undefined, pane: o.glow && g.r() < 0.5 ? 'lamp' : 'pane', shutters: o.shutters, box: f === 0 || o.boxes ? o.box : null });
      if (o.buttress && f === 0 && i > 0) { g.use(wall, o.wcol).box(0.6, H * 0.75, 0.9, x - b / 2, 0, 0.4, { taperZ: 0.5, skip: 'b' }); g.use(o.trim || 'trim').box(0.7, 0.3, 0.6, x - b / 2, H * 0.75, 0.35, { taper: 0.3 }); }
    }
  };
  g.at(0, 0, d / 2, () => face(w, bays, true));
  if (o.sides !== false) { const n = Math.max(1, Math.round(d / 4)); for (const s of [-1, 1]) g.at(s * w / 2, 0, 0, s * PI / 2, () => face(d, n, false)); }
  if (o.back) g.at(0, 0, -d / 2, PI, () => face(w, bays, false));
  const rh = o.rh ?? d * 0.55;
  if (o.top === 'flat') { g.use(wall, o.wcol); g.box(w, 0.2, d, 0, H, 0); const F = foot(w - 0.4, d - 0.4); for (let i = 0; i < 4; i++) { const a = F[i], b = F[(i + 1) % 4]; crenels(g, a[0], a[1], b[0], b[1], H + 0.2); } }
  else if (o.top === 'hip') hip(g, w, d, rh, H, { mat: o.roof, col: o.rcol });
  else {
    gable(g, w, d, rh, H, { mat: o.roof, col: o.rcol, wall, wcol: o.wcol, sag: o.sag });
    if (o.dormers) for (let i = 0; i < bays; i += o.dormers) g.at(-w / 2 + bw * (i + 0.5), H + rh * 0.15, d / 2 - 1.2, () => { g.use(wall, o.wcol).box(1.6, 1.8, 2.4, 0, -0.5, -0.6, { skip: 'bn' }); g.at(0, 0, 0.6, () => win(g, 0, 0, 0.8, 1.1, { kind: 'rect', mull: 1 })); g.at(0, 0, -0.6, PI / 2, () => gable(g, 2.4, 1.6, 1.1, 1.3, { mat: o.roof, col: o.rcol, wall, wcol: o.wcol, over: 0.2 })); });
  }
  for (let i = 0; i < (o.chimneys || 0); i++) chimney(g, -w / 2 + w * (i + 0.5) / o.chimneys + 0.7, H, -d * 0.15, rh + 1, { pots: 3, w: 1.3, tall: o.pots || 1.4 });
}
// Half-timbered town house.
export function house(g, w, d, o = {}) {
  const fl = o.floors || 2, fh = 3.2, col = o.col || g.r.pick(['#e8dcc0', '#e0c8a0', '#d8c0b0', '#c8d0c0', '#e8d0a8']), beam = o.beam || '#4a3020';
  g.use(o.base || 'rubble').box(w, fh, d, 0, 0, 0, { skip: 'bt', lo: 0.75 });
  g.at(0, 0, d / 2, () => { doorway(g, -w * 0.22, 1.2, 2.3, { kind: 'round', t: 0.2, col: o.dcol || '#5a3a24' }); win(g, w * 0.2, 1, Math.min(1.8, w * 0.3), 1.3, { kind: 'rect', frame: 'wood', fcol: beam, mull: 1, box: o.box, glow: o.glow, pane: o.glow ? 'lamp' : 'pane' }); });
  let D = d;
  for (let f = 1; f < fl; f++) {
    D += 0.5; const y = f * fh, z = (D - d) / 2;
    g.use('plaster', col).box(w + 0.2, fh, D, 0, y, z, { skip: 't' });
    g.use('wood', beam); g.box(w + 0.4, 0.25, D + 0.2, 0, y - 0.1, z, { bev: 0.02 }); g.box(w + 0.3, 0.2, D + 0.1, 0, y + fh - 0.2, z, { bev: 0 });
    g.at(0, y, z + D / 2, () => {
      const n = Math.max(2, Math.round(w / 1.8)), b = w / n;
      for (let i = 0; i <= n; i++) g.use('wood', beam).box(0.18, fh, 0.1, -w / 2 + i * b, 0, 0.03, { bev: 0 });
      for (let i = 0; i < n; i++) { const x = -w / 2 + b * (i + 0.5); if (i % 2 === 0 || n === 2) win(g, x, 0.9, b * 0.6, 1.4, { kind: 'rect', frame: 'wood', fcol: beam, mull: 1, t: 0.1, glow: o.glow, pane: o.glow && g.r() < 0.6 ? 'lamp' : 'pane', shutters: o.shutters }); else if (g.lod > 0.3) { g.use('wood', beam).beam([x - b / 2, 0.2, 0.03], [x + b / 2, fh - 0.2, 0.03], 0.14, 0.08, { bev: 0 }); g.beam([x + b / 2, 0.2, 0.03], [x - b / 2, fh - 0.2, 0.03], 0.14, 0.08, { bev: 0 }); } }
    });
    if (g.lod > 0.3) for (const s of [-1, 1]) for (let i = 0; i <= 3; i++) g.use('wood', beam).box(0.1, fh, 0.18, s * (w / 2 + 0.12), y, z - D / 2 + D * i / 3, { bev: 0 });
  }
  const H = fl * fh, z = (D - d) / 2, roof = o.roof || 'tile';
  if (o.cross) g.at(0, 0, z, PI / 2, () => gable(g, D, w + 0.2, w * 0.6, H, { mat: roof, col: o.rcol, wall: 'plaster', wcol: col, sag: 0.15 }));
  else g.at(0, 0, z, () => gable(g, w + 0.2, D, D * 0.55, H, { mat: roof, col: o.rcol, wall: 'plaster', wcol: col, sag: 0.15 }));
  if (o.chimney !== false) chimney(g, w * 0.3, H, -d * 0.2, D * 0.55 + 0.8, { pots: 2 });
}
// Open arcade along X from -len/2 to len/2.
export function arcade(g, len, h, n, o = {}) {
  const b = len / n, t = o.t || 0.6, kind = o.kind || 'round', ow = b - (o.pier || 0.7), oh = h - (o.top || 0.8);
  for (let i = 0; i < n; i++) { const x = -len / 2 + b * (i + 0.5); g.use(o.mat || 'stone', o.col).extrude(archWall(b, h, ow, oh, kind), t, x, 0, 0, { bev: 0.03 }); g.use(o.trim || 'trim', o.tcol).extrude(archBand(ow, oh, 0.18, kind), t + 0.12, x, 0, 0, { bev: 0.02 }); }
  g.use(o.trim || 'trim', o.tcol).box(len + 0.2, 0.3, t + 0.3, 0, h, 0);
  for (let i = 0; i <= n; i++) g.box((o.pier || 0.7) + 0.2, 0.5, t + 0.2, -len / 2 + b * i, 0, 0);
}
export function column(g, x, y, z, r, h, o = {}) {
  g.use(o.mat || 'trim', o.col); g.box(r * 2.8, r * 0.6, r * 2.8, x, y, z);
  g.lathe([[r * 1.35, r * 0.6], [r * 1.35, r * 0.9], [r * 1.1, r * 1.1], [r * 1.15, r * 1.3], [r, r * 1.5], [r * 0.88, h - r * 1.6], [r * 1.05, h - r * 1.5], [r * 1.05, h - r * 1.3], [r * 1.4, h - r * 0.5]], x, y, z, { seg: o.seg || 16, wob: o.flutes && g.fine ? a => Math.cos(a * 12) * 0.05 : undefined });
  g.box(r * 3, r * 0.5, r * 3, x, y + h - r * 0.5, z);
}
// Stairs rising toward -Z from the origin (front edge at z = 0).
export function stairs(g, w, rise, run, o = {}) {
  const n = o.n || Math.max(1, Math.round(rise / 0.2)), s = run / n, h = rise / n; g.use(o.mat || 'trim', o.col);
  for (let i = 0; i < n; i++) g.box(w, h * (i + 1), s, 0, 0, -s * (i + 0.5), { skip: 'bn', bev: 0.015 });
  if (o.cheeks) for (const k of [-1, 1]) g.at(k * (w / 2 + 0.2), 0, 0, PI / 2, () => g.extrude([[0, 0], [run, 0], [run, rise + 0.4], [0, 0.4]], 0.4));
}
export function balustrade(g, x0, z0, x1, z1, y = 0, o = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), h = o.h || 1;
  g.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, () => {
    g.use(o.mat || 'trim', o.col); g.box(0.3, 0.15, L, 0, 0, 0); g.box(0.32, 0.14, L + 0.05, 0, h - 0.14, 0);
    const n = Math.floor(L / (g.fine ? 0.35 : 0.7));
    for (let i = 0; i < n; i++) { const z = -L / 2 + L * (i + 0.5) / n; if (o.plain) g.box(0.08, h - 0.28, 0.08, 0, 0.14, z, { bev: 0 }); else g.lathe([[0.08, 0.14], [0.06, 0.25], [0.11, h * 0.45], [0.05, h * 0.75], [0.08, h - 0.14]], 0, 0, z, { seg: 6 }); }
  });
}
// Interior shell: floor, four walls facing inward and a ceiling. gaps handled by caller via `skip`.
export function shell(g, x0, z0, x1, z1, h, o = {}) {
  const y = o.y || 0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  if (o.floor !== false) g.use(o.floor || 'flag', o.fcol).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
  if (o.ceil !== false) g.use(o.ceil || 'plaster', o.ccol).quad([x0, y + h, z0], [x1, y + h, z0], [x1, y + h, z1], [x0, y + h, z1], { ck: [0.7, 0.7] });
  const sides = { n: [cx, z0, 0, w], s: [cx, z1, PI, w], w: [x0, cz, PI / 2, d], e: [x1, cz, -PI / 2, d] };
  for (const [k, [x, z, a, len]] of Object.entries(sides)) {
    if (o.skip?.includes(k)) continue;
    g.at(x, y, z, a, () => {
      const gaps = (o.gaps || []).filter(q => q.side === k).map(q => ({ ...q, lx: k === 'n' ? q.at - cx : k === 's' ? cx - q.at : k === 'w' ? cz - q.at : q.at - cz }));
      wallWith(g, len, h, gaps, o);
      o.each?.(k, len, g);
    });
  }
  return sides;
}
// A wall in local XY facing +Z with rectangular or arched gaps [{lx, w, h, kind, y}].
export function wallWith(g, len, h, gaps, o = {}) {
  g.use(o.wall || 'stone', o.wcol);
  const t = o.t || 0.4;
  if (!gaps.length) { if (o.thick) g.box(len, h, t, 0, 0, -t / 2); else g.quad([-len / 2, 0, 0], [len / 2, 0, 0], [len / 2, h, 0], [-len / 2, h, 0], { ck: [0.85, 1] }); }
  else {
    const sorted = [...gaps].sort((a, b) => a.lx - b.lx); let x = -len / 2;
    const seg = (a, b, y0 = 0, y1 = h) => { if (b - a < 0.01 || y1 - y0 < 0.01) return; if (o.thick) g.box(b - a, y1 - y0, t, (a + b) / 2, y0, -t / 2, { bev: 0 }); else g.quad([a, y0, 0], [b, y0, 0], [b, y1, 0], [a, y1, 0]); };
    for (const q of sorted) {
      const a = q.lx - q.w / 2, b = q.lx + q.w / 2, gh = q.h || 3; seg(x, a);
      if (q.kind && q.kind !== 'rect') { const c = archCurve(q.w, gh, q.kind, 8, q.lx, q.y || 0); g.extrude([...c, [a, h], [b, h]], t, 0, 0, -t / 2, { bev: 0 }); if (q.y) seg(a, b, 0, q.y); }
      else { seg(a, b, gh, h); if (q.y) seg(a, b, 0, q.y); if (!o.thick) { g.quad([a, q.y || 0, 0], [a, q.y || 0, -t], [a, gh, -t], [a, gh, 0]); g.quad([b, q.y || 0, -t], [b, q.y || 0, 0], [b, gh, 0], [b, gh, -t]); g.quad([a, gh, -t], [b, gh, -t], [b, gh, 0], [a, gh, 0]); } }
      x = b;
    }
    seg(x, len);
  }
  const runs = []; { let x = -len / 2; for (const q of [...gaps].filter(q => !q.y).sort((a, b) => a.lx - b.lx)) { runs.push([x, q.lx - q.w / 2]); x = q.lx + q.w / 2; } runs.push([x, len / 2]); }
  for (const [a, b] of runs) {
    if (b - a < 0.05) continue;
    if (o.wains) { g.use(o.wains, o.wncol).box(b - a, o.wh || 1.2, 0.06, (a + b) / 2, 0, 0.03, { bev: 0 }); g.use(o.rail || 'fine', o.rcol).box(b - a, 0.08, 0.12, (a + b) / 2, o.wh || 1.2, 0.06, { bev: 0.01 }); }
    if (o.skirt !== false) g.use(o.skirt || o.rail || 'trim', o.scol).box(b - a, 0.2, 0.1, (a + b) / 2, 0, 0.05, { bev: 0.01 });
  }
  if (o.crown !== false) g.use(o.crown || o.rail || 'trim', o.crcol).sweep(PROF.cornice, [[-len / 2, 0], [len / 2, 0]], h - 0.5);
}
// Timber roof trusses spanning X, repeated along Z.
export function trusses(g, w, len, y, rise, n, o = {}) {
  g.use(o.mat || 'wood', o.col);
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + len * (i + 0.5) / n;
    g.box(w, 0.35, 0.3, 0, y, z); g.box(0.3, rise, 0.28, 0, y, z);
    for (const s of [-1, 1]) { g.beam([s * w / 2, y + 0.2, z], [0, y + rise, z], 0.3, 0.35); g.beam([0, y + 0.3, z], [s * w / 4, y + rise / 2 + 0.1, z], 0.2, 0.2); g.beam([s * w / 2, y - 2, z], [s * (w / 2 - 2), y, z], 0.25, 0.25); g.box(0.4, 0.5, 0.5, s * (w / 2 - 0.2), y - 2.4, z); }
  }
  for (const s of [-1, 1]) for (const k of [0.25, 0.6]) g.box(0.2, 0.25, len, s * w / 2 * (1 - k), y + rise * k + 0.3, 0, { bev: 0 });
}
// Underside of a pitched roof seen from inside, ridge along Z.
export function vault(g, w, len, y, rise, o = {}) {
  g.use(o.mat || 'plank', o.col);
  g.quad([-w / 2, y, -len / 2], [0, y + rise, -len / 2], [0, y + rise, len / 2], [-w / 2, y, len / 2], { ck: [0.6, 0.8] });
  g.quad([w / 2, y, len / 2], [0, y + rise, len / 2], [0, y + rise, -len / 2], [w / 2, y, -len / 2], { ck: [0.6, 0.8] });
  g.use(o.wall || 'stone', o.wcol); g.face([[-w / 2, y, -len / 2], [w / 2, y, -len / 2], [0, y + rise, -len / 2]]); g.face([[w / 2, y, len / 2], [-w / 2, y, len / 2], [0, y + rise, len / 2]]);
}
// Ring chandelier hanging with its ring at y.
export function chandelier(g, x, y, z, r = 1.2, o = {}) {
  g.use(o.mat || 'iron').torus(r, 0.06, x, y, z, { seg: 24, tube: 5 }); g.torus(r * 0.5, 0.04, x, y + 0.6, z, { seg: 16, tube: 4 });
  g.tube([[x, y + 1.4, z], [x, y + (o.drop || 5), z]], 0.03, { seg: 4 });
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; g.tube([[x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x, y + 1.4, z]], 0.02, { seg: 3 }); }
  const n = o.n || 10; for (let i = 0; i < n; i++) { const a = i / n * TAU, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; g.use('wax').cyl(0.035, 0.25, px, y, pz, { seg: 5, bev: 0 }); g.use('glow', '#ffb050').ball(0.04, px, y + 0.32, pz, { sy: 1.7, rows: 3 }); }
  if (o.light !== false) g.light(x, y - 0.3, z, { color: '#ffb868', intensity: o.light || 14, range: o.range || 16, flicker: 'candle' });
}
// Ivy creeping over a wall in local XY.
export function ivy(g, x, y, w, h, o = {}) {
  const n = Math.round(w * h * (g.lod >= 1 ? 5 : g.fine ? 3.5 : 2));
  for (let i = 0; i < n; i++) { const v = g.r() ** 1.5, u = (g.r() - 0.5) * (1 - v * 0.7); g.use('leaf', o.col || g.r.pick(['#3e6a2a', '#4e7a30', '#35582a'])).with({ flags: 8 }, () => g.blob((0.25 + g.r() * 0.3) * (g.fine && g.lod < 1 ? 1.15 : 1), x + u * w, y + v * h, 0.08, { sz: 0.35, det: 0, amp: 0.4 })); }
}
export function rose(g, x, y, r, o = {}) {
  g.with({ mat: 'stained', glow: o.glow ?? 0.6 }, () => g.poly(circle(r, 24), x, y, 0.04));
  g.push(x, y, 0.1, 0, 1, PI / 2); g.use('trim').torus(r, r * 0.1, 0, 0, 0, { seg: 28, tube: 6 }); g.torus(r * 0.35, r * 0.05, 0, 0, 0, { seg: 16, tube: 4 }); g.pop();
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beam([x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35, 0.1], [x + Math.cos(a) * r, y + Math.sin(a) * r, 0.1], r * 0.05, 0.08, { bev: 0 }); }
}
export { arch, archCurve, archBand, archWall, circle, rect, rrect, shield, star, lean };
