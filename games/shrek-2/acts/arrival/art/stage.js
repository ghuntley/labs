// Scaffold shared by every stage view of the act.
import * as THREE from '../../../vendor/three.module.min.js';
import { bind, shared, realGfx, lampMat, paneMat } from './mat.js';
import { loadKit, part, placeAll, disposeOwn, Batch, Geo, xf, instances, mesh } from './geo.js';
import { rng, damp, clamp } from '../../../core/math.js';

export async function setup(ctx, kits = []) {
  const { V, R, root, def, variant, q } = ctx; bind(R);
  const list = await Promise.all([].concat(kits).map(loadKit));
  const S = {
    ...ctx, THREE, kit: list[0], kits: list, level: q.level ?? 2, rand: rng(def.id.length * 977 + 13), ticks: [], hooks: {}, props: {}, cleanups: [], lights: [],
    night: /night|moon/.test(variant) || /night|moon/.test(def.lighting || ''), g: ctx.g,
    tick(f) { S.ticks.push(f); return f; },
    add(...o) { for (const x of o) if (x) root.add(x); return o[0]; },
    onDispose(f) { S.cleanups.push(f); },
    // Practical light. The renderer lights the most relevant few; earlier ones win ties.
    light(pos, color = '#ffc890', intensity = 20, range = 14, o = {}) {
      const max = realGfx() ? 64 : o.force ? 99 : [2, 4, 6, 8, 12][S.level] ?? 6; if (S.lights.length >= max) return { set() {}, l: null };
      const l = R.addLight({ type: o.target ? 'spot' : 'point', pos, color, intensity, range, priority: 1 + 0.5 / (1 + S.lights.length), ...o });
      const h = { l, base: intensity, set(v) { l.intensity = v; }, color(c) { l.color.set(c); } };
      S.lights.push(h); return h;
    },
    volume(d) { if (S.level === 0) return null; try { return R.addVolume?.(d) || null; } catch { return null; } },
    // Per-stage material for `lamp` panes.
    lamps(k = S.night ? 1 : 0, gain = 1.6) { const m = lampMat(k, gain); S.lampMat = m; S.lit = k; S.onDispose(() => m.dispose()); return m; },
    cover(kind, area, o = {}) { return S.add(R.scatter({ kind, area, max: [300, 900, 1800, 2800, 4000][S.level] ?? 2000, ...o })); },
    decals(list) { return list.length ? S.add(R.decal(list)) : null; },
    n(count, min = 1) { return Math.max(min, Math.round(count * (q.density ?? 1))); },
  };
  const w = def.env?.wind; if (w) shared.wind.value.set(w[0], w[2]);
  shared.glow.value = 1;
  return S;
}

// Finish: returns the object app/view.js expects.
export function done(S, o = {}) {
  // Rooms behind glass follow the stage's lamps.
  const panes = []; const find = r => r.traverse(m => { if (m.isMesh && m.userData.fam === 'pane') panes.push(m); });
  find(S.root); for (const p of Object.values(S.props)) find(p);
  if (panes.length) paneMat(S.lit ?? (S.night ? 1 : 0), S.paneGain ?? 1.3).then(m => { S.paneMat = m; for (const p of panes) p.material = m; S.onDispose(() => m.dispose()); });
  if (S.lampMat) { swap(S.root, 'lamp', S.lampMat); for (const p of Object.values(S.props)) swap(p, 'lamp', S.lampMat); }
  const doors = [];
  for (const [id, d] of Object.entries(o.doors || {})) { const p = makeDoor(S, id, d); if (p) { S.props[id] = p; doors.push(p); } }
  let t = 0;
  if (o.reset) S.hooks.reset = () => o.reset();
  return {
    props: S.props, noBlocks: true, cache: o.cache ?? false, hooks: S.hooks, ...o.extra,
    prop: o.prop, held: o.held, onProp: o.onProp,
    update(dt, rdt, g) { t += dt; S.g = g; shared.time.value = g.time; for (const f of S.ticks) f(dt, t, g); for (const d of doors) d.userData.tick(dt, g); },
    resume(g) { S.g = g; (o.resume || o.reset)?.(g); },
    dispose() { for (const f of S.cleanups) try { f(); } catch {} disposeOwn(S.root); },
  };
}

// A swinging door bound to a prop. d: { leaves: [name|{obj, hinge, dir}], w, double, swing }
// Leaf geometry is expected centred on the doorway (x -w/2..w/2) or, for double doors, each half in place.
function makeDoor(S, id, d) {
  const def = S.def.props?.[id]; if (!def) return null;
  const w = d.w || def.size?.[0] || 1.8, g = new THREE.Group(), leaves = [];
  const spec = d.leaves || (d.double ? [{ name: `prop_${id}_l`, hinge: -w / 2, dir: 1 }, { name: `prop_${id}_r`, hinge: w / 2, dir: -1 }] : [{ name: `prop_${id}`, hinge: -w / 2, dir: 1 }]);
  for (const L of spec) {
    const obj = L.obj || part(d.kit || S.kit, L.name, { placed: false }), piv = new THREE.Group();
    piv.position.x = L.hinge; obj.position.x -= L.hinge; piv.add(obj); g.add(piv); leaves.push({ piv, dir: L.dir * (d.swing || 1) });
  }
  let cur = def.state || 0, auto = 0, pr = null;
  const apply = () => { const a = Math.max(cur, auto) * (d.angle || 1.75); for (const l of leaves) l.piv.rotation.y = -l.dir * a; };
  g.userData.set = (s, p) => { pr = p; cur = s; apply(); };
  g.userData.tick = (dt, G) => {
    if (!pr) return; let want = 0;
    if (!pr.data.manual && cur < 0.5) for (const a of G.actors.values()) {
      if (!a.visible) continue; const dx = a.pos[0] - pr.pos[0], dz = a.pos[2] - pr.pos[2], c = Math.cos(pr.yaw), s = Math.sin(pr.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < w / 2 + 0.2 && Math.abs(lz) < (a.speed > 0.3 ? 1.3 : 0.45)) { want = 1; break; }
    }
    if (auto !== want) { auto = damp(auto, want, 8, dt); if (Math.abs(auto - want) < 0.01) auto = want; apply(); }
  };
  apply(); return g;
}

// Bind a baked part to a stage prop.
export function bindProp(S, id, name = 'prop_' + id, o = {}) { const p = part(o.kit || S.kit, name, { placed: false }); S.props[id] = p; return p; }

export { loadKit, part, placeAll, Batch, Geo, xf, clamp, damp, realGfx, instances, mesh };

// Show or hide a named part; returns the object (or an empty group).
export function show(S, name, on = true, o) { const p = part(o?.kit || S.kit, name, o); p.visible = on; return S.add(p); }
// Instanced copies of a kit part at [[x,y,z,yaw,scale],...].
export function many(S, name, list, o = {}) { return S.add(instances(o.kit || S.kit, name, list.map(([x, y, z, yaw = 0, s = 1, c]) => (c ? { m: xf(x, y, z, yaw, s), c: new THREE.Color(c) } : xf(x, y, z, yaw, s))), o)); }
// Swap the material of every mesh of one family under obj.
export function swap(obj, fam, mat) { obj.traverse(m => { if (m.isMesh && m.userData.fam === fam) m.material = mat; }); return obj; }

// Interior ambience. With the placeholder renderer this sets hemisphere fill and sun directly;
// a full renderer reads the same wishes from def.env.
export function ambience(S, o = {}) {
  const R = S.R; if (realGfx()) return;
  const apply = () => {
    R.scene.traverse(l => { if (l.isHemisphereLight) { if (o.sky) l.color.set(o.sky); if (o.ground) l.groundColor.set(o.ground); if (o.fill !== undefined) l.intensity = o.fill; } });
    if (o.env !== undefined) R.scene.environmentIntensity = o.env;
    if (R.sun) { if (o.sun !== undefined) R.sun.intensity = o.sun; if (o.sunColor) R.sun.color.set(o.sunColor); }
    if (o.bg) R.scene.background = new THREE.Color(o.bg);
    if (o.fog && R.scene.fog) { R.scene.fog.color.set(o.fog[0]); R.scene.fog.density = o.fog[1]; }
  };
  apply(); let last = S.g?.lighting; S.tick((dt, t, g) => { if (g.lighting !== last) { last = g.lighting; apply(); } });
  S.onDispose(() => { R.scene.environmentIntensity = 0.5; R.scene.traverse(l => { if (l.isHemisphereLight) { l.color.set(0xcfe0ff); l.groundColor.set(0x504030); } }); });
}
