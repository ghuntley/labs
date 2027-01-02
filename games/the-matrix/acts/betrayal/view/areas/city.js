// The back alley, the drive, the tenement and the streets. See ../set.js for the hooks an area module may export.
import { THREE, proto, sprite, once } from '../core.js';
import { grp, shaft } from '../kit.js';
import { shotRig } from '../rig.js';
import { rng } from '../../../../core/util.js';
import { litter, handset } from '../litter.js';
import { batchSigns } from '../batch.js';

/** Builders by prop kind: (K, prop, V, S) -> Object3D */
export const kinds = {
  car: K => proto(K, 'k_car'), truck: K => proto(K, 'k_truck'), openbin: K => grp(proto(K, 'k_openbin'), litter()), cellphone: (K, p, V) => handset(V),
  cruiser: (K, p, V) => { const g = proto(K, 'k_cruiser'), a = sprite(g, [-0.33, 1.6, -0.3], 0xff2010, 3, 0.9), b = sprite(g, [0.33, 1.6, -0.3], 0x2060ff, 3, 0.9); let t = 0; g.userData.update = (dt, d, p) => { t += dt; const on = p.state > 0, k = V?.settings?.flash ?? 1, ph = k > 0.2 ? (t * 2.5 | 0) % 2 : -1; a.visible = on && ph !== 1; b.visible = on && ph !== 0; a.material.opacity = b.material.opacity = 0.4 + 0.5 * k; }; return g; },
  cane: K => { const o = proto(K, 'k_cane'); o.rotation.x = -Math.PI / 2; o.scale.z = 0.75; o.position.y = 0.075; return grp(o); },   // stood upright between the knees
  door: (K, p) => { const leaf = proto(K, p.style === 'green' ? 'k_door' : 'k_doorwood'), g = grp(leaf); g.userData.update = (dt, d, p) => { leaf.rotation.y = (p.swing || 1.5) * p.state; }; return g; },
  liftdoors: (K, p) => { const a = proto(K, 'k_liftleaf'), b = proto(K, 'k_liftleaf'), g = grp(a, b); g.userData.update = (dt, d, p) => { const o = 0.275 + p.state * 0.56; a.position.x = -o; b.position.x = o; }; return g; },
  manhole: K => {
    // The shaft itself is cut into the road. The cover is pushed up and forward, then shoved clear to one side.
    const o = proto(K, 'k_manhole'), g = grp(o);
    g.userData.update = (dt, d, p) => { const s = p.state, a = Math.min(1, s * 2), b = Math.max(0, s * 2 - 1), up = Math.min(1, a * 4), lift = Math.sin(Math.min(1, a) * Math.PI); o.position.set(a * 0.6 + b * 0.15, -0.07 + 0.082 * up + lift * 0.04, b * 0.8); o.rotation.set(0, b * 0.8, lift * 0.12); };
    return g;
  },
};

/** Per-set staging, run once the model, lamps and props are in place. May be async. */
export const sets = {
  alley(S) {},
  drive(S) {
    // Daylight through the glass, broken up by the buildings going past.
    let road = 0;
    const rear = { from: [0, 1.5, -6] };   // passengers in the back are lit across the face
    shotRig(S, { key: '#d8ecec', rim: '#c0e0e0', k: 1.4, r: 1.5, ang: 70, el: 22, from: [0, 1.5, 6], zone: p => (p[2] < -0.2 ? rear : null), solo: true, dist: 1.2, cone: 0.5, reach: 3,
      pulse: () => 0.8 + 0.3 * Math.sin(road * 0.45) * Math.sin(road * 0.17 + 1) });
    const LEN = 60, N = 6, r = rng(21), city = new THREE.Group(); S.root.add(city);
    const src = {}; for (const n of ['chunk0', 'chunk1', 'chunk2', 'chunk_noodles', 'chunk_club', 'chunk_office']) { src[n] = S.node(n); src[n].removeFromParent(); }
    const marks = new Map(S.def.landmarks.map(l => [Math.round((l.at - 30) / LEN), 'chunk_' + l.id]));
    const slots = new Map(), spare = {};
    const unbatch = batchSigns(Object.values(src), S.q);
    const take = n => (spare[n]?.pop()) || src[n].clone(true);
    // Blocks far down the road keep only their massing.
    const small = o => { const l = []; o.traverse(m => { if (m.isMesh && /^(marks|none\.|noise\.|fabric|planks|paintmetal\.x|wood)/.test(m.material.name)) l.push(m); }); return l; };
    const nearBlocks = S.q.detail > 2 ? 4 : S.q.detail > 1 && !S.q.handheld ? 3 : 2;
    const traffic = Array.from({ length: 7 }, (_, i) => { const c = proto(S.K, 'k_traffic' + (i % 4)); c.rotation.y = Math.PI; city.add(c); return { c, z: i * 37 + r() * 20, x: 5.2 + (i % 2) * 0.3, v: 9 + r() * 5 }; });
    let crowd = null; const peds = [];
    const n = Math.round(40 * (S.q.crowd ?? 1));
    try { crowd = n ? S.V.cast.crowd(n, { kind: 'city' }) : null; } catch { crowd = null; }
    if (crowd?.object) { city.add(crowd.object); crowd.object.frustumCulled = false; for (let i = 0; i < n; i++) peds.push({ x: (i % 2 ? 1 : -1) * (8 + r() * 2.8), z: r() * 160, v: (r() < 0.5 ? -1 : 1) * (1 + r() * 0.6) }); }
    S.extraDispose = () => { crowd?.dispose?.(); unbatch(); };
    S.ups.push((dt, g) => {
      const d = road = g.props.get('drive')?.state || 0, i0 = Math.floor(d / LEN) - 1;
      for (const [i, s] of slots) if (i < i0 || i >= i0 + N) { city.remove(s.o); (spare[s.n] ||= []).push(s.o); slots.delete(i); }
      for (let i = i0; i < i0 + N; i++) { let s = slots.get(i); if (!s) { const n = marks.get(i) || 'chunk' + (((i % 3) + 3) % 3); s = { n, o: take(n) }; s.o.userData.small ||= small(s.o); slots.set(i, s); city.add(s.o); } s.o.position.z = i * LEN - d;
        const near = i - i0 < nearBlocks + 1; if (s.o.userData.near !== near) { s.o.userData.near = near; for (const m of s.o.userData.small) m.visible = near; } }
      // Buildings and gaps slide light and shade across the cabin.
      S.lights.forEach((e, i) => { if ('intensity' in e.l) e.l.intensity = e.base * (0.75 + 0.35 * Math.sin(d * 0.45 + i * 2) * Math.sin(d * 0.17 + 1)); });
      for (const t of traffic) { const z = 200 - (((t.z + d + S.t * t.v) % 260) + 260) % 260; t.c.position.set(t.x, 0, z); }
      if (peds.length) { peds.forEach((p, i) => { const z = ((((p.z + S.t * p.v - d) % 160) + 160) % 160) - 40; crowd.set(i, [p.x, 0.15, z], p.v > 0 ? 0 : Math.PI, S.fb ? undefined : S.t * p.v * 4 + i); }); crowd.update?.(dt); }
    });
  },
  tenement(S) {
    const lift = { from: null, el: 40, ang: 55 }, lobby = { from: [-11, 2, 3.4] };
    shotRig(S, { key: '#eef0e0', rim: '#c8e0d0', k: 0.85, r: 0.9, el: 36, zone: p => (p[2] < 1.1 ? lift : p[1] < 6 ? lobby : null) });
    shaft(S, [-11, 1.5, 3.4], [-6, 0.2, 3.4], 1.9, 2.0, 0xf0f8f0, 0.6);
    // Passing floor lights while the lift moves.
    const strip = sprite(S.root, [0, 13, 0.9], 0xfff0d0, 1.2, 0);
    S.ups.push((dt, g) => { const on = g.props.get('lift1')?.data.ride; strip.material.opacity = on ? 0.35 : 0; strip.position.y = 14.4 - ((S.t * 1.6) % 2.4); });
  },
  streets(S) {
    const blocks = S.node('chase'); if (blocks) blocks.visible = S.g0?.variant === 'chase';
    if (!S.fb) return;
    const e = S.lights[0]; if (e && 'intensity' in e.l) S.ups.push(() => { e.l.intensity = e.base * (1 + 0.25 * S.flash * Math.sin(S.t * 13) * Math.sin(S.t * 7.1)); });
    sprite(S.root, [-7, 2.2, -4.6], 0xff7020, 9, 0.35);
  },
};
