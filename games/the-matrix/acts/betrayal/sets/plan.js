// Layout builder shared by every act 3 set. The same description produces collision here
// and geometry in Blender (tests/the-matrix/betrayal/build dumps `layout` to JSON).
// Items stand on their base centre and face +Z at yaw 0; size is [width, height, depth].
import { N, S, E, W } from '../../../core/kit.js';
import { DRESSING, AREA_OF } from '../areas/index.js';
export { N, S, E, W };

const SURF = m => /brick/.test(m) ? 'brick' : /wood/.test(m) ? 'wood' : /tile|checker|mosaic|cavity_floor/.test(m) ? 'tile' : /metal|corrug/.test(m) ? 'metal' : /carpet|rug/.test(m) ? 'carpet' : /plaster|wall|paint|block/.test(m) ? 'plaster' : /marble|terrazzo/.test(m) ? 'stone' : /glass/.test(m) ? 'glass' : 'concrete';
export const surf = SURF;
const r3 = v => Math.round(v * 1000) / 1000;

export function plan() {
  const L = { rooms: [], items: [], slabs: [], stairs: [], walls: [], lights: [] };
  const colliders = [];
  const P = {
    L, colliders, base: 0,
    // Interior whose inner faces are x0..x1, z0..z1.
    // gaps: [{side, at, w, h, sill, kind:'door'|'open'|'window'|'arch'}]
    room(id, x0, z0, x1, z1, h, o = {}) {
      const R = { id, b: [x0, z0, x1, z1], h, y: o.y || 0, t: o.t || 0.2, wall: o.wall || 'plaster', floor: o.floor || 'concrete', ceil: o.ceil === undefined ? 'plaster' : o.ceil, gaps: (o.gaps || []).map(g => ({ w: 1.2, h: 2.2, sill: 0, kind: 'open', ...g })), skip: o.skip || '', ...o.x };
      for (const k of ['walls', 'trim', 'wainscot', 'style', 'nocol', 'solidFloor', 'nofloor']) if (o[k] !== undefined) R[k] = o[k];
      L.rooms.push(R);
      if (o.nocol) return R;
      const { y, t } = R, mat = surf(R.wall);
      const side = (s, a0, a1, fixed, alongX) => {
        if (R.skip.includes(s)) return;
        const seg = (a, b, ya, yb, extra = {}) => {
          if (b - a < 0.01 || yb - ya < 0.01) return;
          colliders.push(alongX ? { min: [a, ya, fixed - t / 2], max: [b, yb, fixed + t / 2], mat, ...extra } : { min: [fixed - t / 2, ya, a], max: [fixed + t / 2, yb, b], mat, ...extra });
        };
        let a = a0 - (alongX ? t : 0);
        for (const g of R.gaps.filter(g => g.side === s).sort((p, q) => p.at - q.at)) {
          const g0 = g.at - g.w / 2, g1 = g.at + g.w / 2;
          seg(a, g0, y, y + h);
          seg(g0, g1, y + g.h, y + h);
          if (g.sill) seg(g0, g1, y, y + g.sill);
          if (g.kind === 'window' || g.kind === 'closed') seg(g0, g1, y + g.sill, y + g.h, { clip: true });
          a = g1;
        }
        seg(a, a1 + (alongX ? t : 0), y, y + h);
      };
      side('n', x0, x1, z0 - t / 2, true); side('s', x0, x1, z1 + t / 2, true);
      side('w', z0, z1, x0 - t / 2, false); side('e', z0, z1, x1 + t / 2, false);
      if (R.ceil) colliders.push({ min: [x0, y + h, z0], max: [x1, y + h + 0.2, z1], mat: 'plaster', tag: 'ceiling' });
      if (y !== 0 || o.solidFloor) colliders.push({ min: [x0 - t - 0.15, y - 0.3, z0 - t - 0.15], max: [x1 + t + 0.15, y, z1 + t + 0.15], mat: surf(R.floor), tag: 'floor' });
      return R;
    },
    // A placed object. o: {y, solid, cam, tag, mat, ...params for the builder}
    item(k, x, z, size, yaw = 0, o = {}) {
      const { y = P.base, cam, tag, mat, ...rest } = o;
      const solid = o.solid ?? (size[1] > 0.3 && Math.abs(y - P.base) < 0.05); delete rest.solid;
      const it = { k, p: [r3(x), r3(y), r3(z)], s: size, r: r3(yaw), ...rest };
      L.items.push(it);
      if (solid) {
        const c = { box: [x, y + size[1] / 2, z, size[0], size[1], size[2]], yaw, mat: mat || 'wood' };
        if (cam === false || (cam === undefined && size[1] < 1.3)) c.cam = false;
        if (tag) c.tag = tag;
        colliders.push(c);
      }
      return it;
    },
    // Solid block given by extents.
    slab(k, x0, y0, z0, x1, y1, z1, o = {}) {
      const { solid = true, mat, cam, tag, ...rest } = o;
      L.slabs.push({ k, b: [x0, y0, z0, x1, y1, z1], ...rest });
      if (solid) colliders.push({ min: [x0, y0, z0], max: [x1, y1, z1], mat: mat || surf(k), ...(cam === false ? { cam: false } : {}), ...(tag ? { tag } : {}) });
    },
    // Stair flight centred at (x,z), rising `rise` toward local +Z.
    stairs(k, x, y, z, w, rise, len, yaw = 0, o = {}) {
      L.stairs.push({ k, p: [x, y, z], s: [w, rise, len], r: r3(yaw), ...o });
      colliders.push({ ramp: [x, y, z, w, rise, len], yaw, mat: surf(k) });
    },
    // Skipped walls are drawn by the builder but have no collider. Give the camera one, leaving the neighbours' openings.
    seal(id, s) {
      const R = L.rooms.find(r => r.id === id), [x0, z0, x1, z1] = R.b, t = R.t, alongX = s === 'n' || s === 's';
      const fixed = { n: z0 - t / 2, s: z1 + t / 2, w: x0 - t / 2, e: x1 + t / 2 }[s], opp = { n: 's', s: 'n', w: 'e', e: 'w' }[s];
      const gaps = [];
      for (const O of L.rooms) {
        if (O === R) continue;
        const f = { n: O.b[1] - O.t / 2, s: O.b[3] + O.t / 2, w: O.b[0] - O.t / 2, e: O.b[2] + O.t / 2 }[opp];
        if (Math.abs(f - fixed) < 0.1) for (const g of O.gaps) if (g.side === opp && Math.abs(O.y + g.sill - R.y) < 0.5) gaps.push([g.at - g.w / 2, g.at + g.w / 2]);
      }
      const [a0, a1] = alongX ? [x0, x1] : [z0, z1];
      let a = a0;
      for (const [g0, g1] of [...gaps.sort((p, q) => p[0] - q[0]), [a1, a1]]) {
        if (Math.min(g0, a1) - a > 0.05) { const b = Math.min(g0, a1); colliders.push(alongX ? { min: [a, R.y, z0 + (s === 'n' ? -t : z1 - z0)], max: [b, R.y + R.h, (s === 'n' ? z0 : z1 + t)], mat: 'plaster' } : { min: [s === 'w' ? x0 - t : x1, R.y, a], max: [s === 'w' ? x0 : x1 + t, R.y + R.h, b], mat: 'plaster' }); }
        a = Math.max(a, g1);
      }
    },
    // Invisible barrier.
    clip(x0, y0, z0, x1, y1, z1, o = {}) { colliders.push({ min: [x0, y0, z0], max: [x1, y1, z1], clip: true, ...o }); },
    col(c) { colliders.push(c); },
    light(pos, color = '#ffe2b8', intensity = 8, range = 8, o = {}) { L.lights.push({ type: o.target ? 'spot' : 'point', pos, color, intensity, range, ...o }); },
    done(def) { for (const R of L.rooms) if (!R.nocol && !R.open) for (const s of R.skip) P.seal(R.id, s); return { floor: 0, ...def, ...(def.id in DRESSING ? { env: { dress: DRESSING[def.id], ...def.env } } : {}), colliders: [...colliders, ...(def.colliders || [])], layout: L, assets: [`assets/betrayal/${def.id.replace('btr-', '')}.glb`, `assets/betrayal/kit-${AREA_OF[def.id.replace('btr-', '')]}.glb`], view: () => import('../view/set.js') }; },
  };
  return P;
}
// Facing yaw from a to b (x,z pairs).
export const face = (ax, az, bx, bz) => r3(Math.atan2(bx - ax, bz - az));
