// Light for the faces in staged shots. Each shot gets a key from the side, taken from whichever lamp
// of the set stands nearest that way, an edge light from behind and very little fill.
import * as THREE from '../../../vendor/three.js';
import { clamp, damp, wrap } from '../../../core/util.js';
import { T } from './tuning.js';
import { head, facing } from './stage.js';
import { ownGrade, settle, unsettle } from './grade.js';

const who = (g, id) => (id === 'me' ? g.me : g.actors.get(id));

// The shot now on screen, with whatever it carries.
export const live = S => {
  const r = S.stage?.rig; if (!r) return null;
  // the rig may still say 'follow' when a new scene opens on the same shot number as the last
  if (r.mode !== 'follow' || (r.last && r.last.key === r.key && r.key[0] !== 'f')) return (S.held = r.last?.v || null);
  return r.from ? S.held || null : (S.held = null); // kept while the camera eases back behind the player
};

// Chooses where a key stands for a face at `h` looking along `face`, seen from `cam`.
// Returns the bearing from the face toward the light. `lamps` are practicals that may motivate it.
export function keyBearing(h, face, cam, lamps = [], o = {}) {
  const view = Math.atan2(cam[0] - h[0], cam[2] - h[2]), turn = wrap(face - view);
  // short lighting: the key falls on the cheek turned away from the lens
  let side = Math.abs(turn) > 0.12 ? Math.sign(turn) : 1, best = 0, src = null;
  for (const l of lamps) {
    const dx = l[0] - h[0], dz = l[2] - h[2], d = Math.hypot(dx, dz); if (d > 16 || d < 0.3) continue;
    const rel = wrap(Math.atan2(dx, dz) - view); if (Math.abs(rel) < 0.35 || Math.abs(rel) > 2.6) continue;
    const s = (l[3] ?? 20) / (d * d + 4) * (Math.sign(rel) === side ? 1.3 : 1);
    if (s > best) { best = s; src = rel; }
  }
  if (o.az !== undefined) return view + o.az;
  let az = T.keyAzRad;
  if (src !== null) { side = Math.sign(src); az = clamp(Math.abs(src), T.keyAzRad - 0.3, T.keyAzRad + 0.4); }
  // a face in profile is lit from before it
  else if (Math.abs(turn) > 1.0) az = clamp(Math.abs(turn) + 0.5, 1.0, 2.0);
  return view + side * az;
}

// Decides who lights faces on this set: true for this act's own lamps.
export function rigFor(S) { S.end(unsettle); return settle(S.R, S.k?.def?.env); }

// o: color, edge (colour), k, lamps [[x, y, z, strength]], when(g), shadow.
// A shot's `cue`: false for none, or { az, el, k, edge, fill, color, from: [x, y, z], spread, who, shadow }.
export function faceLight(S, o = {}) {
  if (S.bare) return;
  if (o.play !== false) playLight(S, o);
  if (!rigFor(S)) return;
  const base = { dynamic: true, rig: true, bounce: false, haze: 0, vol: 0, priority: 60, intensity: 1, range: 6, penumbra: 0.7 };
  const key = S.light(0, -50, 0, { ...base, color: o.color ?? 0xffd8a0, target: [0, -51, 0], angle: 0.35, shadow: o.shadow ?? S.hi });
  const edge = S.light(0, -50, 0, { ...base, color: o.edge ?? 0xc8d8c0, target: [0, -51, 0], angle: 0.35, priority: 40, min: 1 });
  const fill = S.light(0, -50, 0, { ...base, color: o.fill ?? o.edge ?? 0xc8d0c0, range: 3, priority: 30, min: 2 });
  const lamps = o.lamps || [];
  const aim = (L, p, at, lux, spread) => {
    if (!L.obj.target) return;
    const d = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) || 1;
    L.obj.position.set(p[0], p[1], p[2]); L.obj.target.position.set(at[0], at[1], at[2]);
    L.obj.angle = Math.atan(spread / d); L.obj.distance = d + 1.6;
    L.k(lux * (d * d + 0.16));
  };
  const off = () => { key.k(0); edge.k(0); fill.k(0); };
  off();
  let shotKey = null, st = null, k = 0;
  const col = new THREE.Color();
  S.on(dt => {
    const g = S.g, rig = S.stage.rig, v = live(S), cue = v?.cue;
    let a = null;
    if (v && cue !== false && (!o.when || o.when(g))) {
      a = rig.who || who(g, cue?.who || v.subject);
      if (!a) {
        // whoever stands nearest the point looked at
        let bs = 1.6;
        for (const c of g.actors.values()) { if (!c.show) continue; const h = c.head(), d = Math.hypot(h[0] - rig.at[0], h[1] - rig.at[1], h[2] - rig.at[2]) - (g.line?.a === c ? 0.4 : 0); if (d < bs) { bs = d; a = c; } }
      }
      if (a && !a.show) a = null;
      // wide shots are left to the lamps of the set
      if (a && !cue) { const d = Math.hypot(a.p[0] - rig.pos[0], a.p[2] - rig.pos[2]); if (2 * d * Math.tan(rig.fov * Math.PI / 360) > 3.2) a = null; }
    }
    if (!a) { if (rig.cut || !dt) { k = 0; st = null; } else k = damp(k, 0, T.keyFadePerSec * 2, dt); if (k < 0.02) { off(); st = null; shotKey = null; return; } }
    const c = cue || {};
    if (a) {
      const h = head(a, g), id = rig.key + a.id;
      if (id !== shotKey || !st) {
        shotKey = id;
        const view = Math.atan2(rig.pos[0] - h[0], rig.pos[2] - h[2]);
        const az = c.from ? Math.atan2(c.from[0] - h[0], c.from[2] - h[2]) : keyBearing(h, facing(a, g), rig.pos, lamps, c);
        const el = c.from ? Math.atan2(c.from[1] - h[1], Math.hypot(c.from[0] - h[0], c.from[2] - h[2])) : c.el ?? T.keyElRad;
        const side = Math.sign(wrap(az - view)) || 1;
        st = { az, el, view, side, h: h.slice() }; k = 1;
        key.obj.color?.copy(col.set(c.color ?? o.color ?? 0xffd8a0));
        if (c.edgeColor || o.edge) edge.obj.color?.set(c.edgeColor ?? o.edge);
        if ('castShadow' in key.obj) key.obj.castShadow = c.shadow ?? (o.shadow ?? S.hi);
      }
      for (let i = 0; i < 3; i++) st.h[i] = damp(st.h[i], h[i], 6, dt);
      st.c = c;
    }
    if (!st) return;
    const C = st.c, K = (o.k ?? 1) * k, h = st.h, D = C.d ?? T.keyDistM, at = [h[0], h[1] - 0.08, h[2]];
    const place = (az, el, d) => {
      const dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
      const free = g.world ? Math.max(0.7, Math.min(d, g.world.ray(h, dir, d + 0.2, 'cam') - 0.15)) : d;
      return [h[0] + dir[0] * free, h[1] + dir[1] * free, h[2] + dir[2] * free];
    };
    const spread = C.spread ?? T.keySpreadM;
    aim(key, place(st.az, st.el, D), at, T.keyLux * K * (C.k ?? 1), spread);
    aim(edge, place(st.view - st.side * (C.edgeAz ?? T.edgeAzRad), 0.5, D), at, T.edgeLux * K * (C.edge ?? 1), spread);
    const f = place(st.view - st.side * 0.7, -0.1, 1.4);
    fill.obj.position.set(f[0], f[1], f[2]); fill.k(T.fillLux * K * (C.fill ?? 1) * 2.1);
  });
}

// A shot may carry `exp`, a trim on the exposure while it is on screen.
// In play the exposure opens a little (`S.playExp`).
export function trims(S) {
  const g = S.g; if (!g?.post || !ownGrade(S.k?.def?.env)) return;
  let k = 1, mine = false;
  S.on(dt => {
    const v = live(S), rig = S.stage.rig, want = v ? v.exp ?? S.expK ?? 1 : g.me ? S.playExp ?? 1 : 1;
    if (want === 1 && k === 1) return;
    k = (rig.cut && !rig.from) || !dt ? want : damp(k, want, v ? 4 : T.playExpPerSec, dt);
    if (Math.abs(k - want) < 0.005) k = want;
    if (k === 1) { if (mine) delete g.post.exposure; mine = false; return; }
    if (!mine && g.post.exposure !== undefined) return;
    g.post.exposure = k; mine = true;
  });
}

// Takes over the light of street lamps marked `baked` in plan: each throws a pool downward, so that the
// street between lamps stays dark. Lamps beyond `o.max` nearest the camera rest.
export function pools(S, F, o = {}) {
  const list = F.lamps.filter(l => l.p.baked); if (!list.length) return [];
  const n = Math.min(list.length, o.max ?? S.tier(2, 4, 8, 12)), i0 = o.i ?? T.poolI, c = o.color ?? 0xffc070;
  const L = Array.from({ length: n }, (_, i) => S.light(0, -40, 0, { target: [0, -41, 0], angle: o.angle ?? T.poolAngleRad, penumbra: 0.6, color: c, intensity: i0, range: o.range ?? 14, shadow: i < (o.shadows ?? 1), near: 0.4, haze: o.haze ?? 0.7, vol: 0.8, priority: o.priority ?? 1, bounce: n < list.length ? false : undefined }));
  const put = (h, l) => {
    if (h.at === l) return; h.at = l;
    if (!l) { h.k(0); return; }
    const yaw = l.p.yaw || 0, lean = l.p.lean ?? 0.6;
    h.set({ pos: [l.x, l.y - 0.25, l.z], target: l.p.to || [l.x + Math.sin(yaw) * lean, 0, l.z + Math.cos(yaw) * lean], color: l.p.glow || c, angle: l.p.angle ?? o.angle ?? T.poolAngleRad });
    h.k((l.p.i ?? 1) * (o.k ?? 1));
  };
  if (n === list.length) { L.forEach((h, i) => put(h, list[i])); return L; }
  let last = null;
  S.on(() => {
    const p = S.R.camera.position; if (last && Math.hypot(p.x - last[0], p.z - last[1]) < 3) return;
    last = [p.x, p.z];
    const near = list.map(l => [Math.hypot(l.x - p.x, l.z - p.z), l]).sort((a, b) => a[0] - b[0]).slice(0, n).filter(e => e[0] < 70).map(e => e[1]);
    // keep lamps where they are while they stay near
    const free = near.filter(l => !L.some(h => h.at === l));
    for (const h of L) if (!near.includes(h.at)) put(h, free.shift() || null);
  });
  return L;
}

// While the player is in control, a light from ahead outlines them and a faint one from the camera's side
// keeps their back from going black.
function playLight(S, o) {
  const base = { dynamic: true, rig: false, keep: true, bounce: false, haze: 0, vol: 0, priority: 30, intensity: 1, range: 6, penumbra: 0.8, target: [0, -51, 0], angle: 0.5 };
  const edge = S.light(0, -50, 0, { ...base, color: o.edge ?? 0xc8d8c0 });
  const fill = S.light(0, -50, 0, { ...base, color: o.fill ?? o.edge ?? 0xc8d0c0, min: 1 });
  const aim = (L, p, at, lux) => {
    if (!L.obj.target) return;
    const d = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) || 1;
    L.obj.position.set(p[0], p[1], p[2]); L.obj.target.position.set(at[0], at[1], at[2]);
    L.obj.angle = Math.atan(1.1 / d); L.obj.distance = d + 1.5; L.k(lux * (d * d + 0.16));
  };
  edge.k(0); fill.k(0);
  let k = 0; const K = o.play ?? 1;
  S.on(dt => {
    const g = S.g, me = g.me, rig = S.stage.rig, want = me && me.show && !me.ride && !live(S) ? 1 : 0;
    k = rig.cut || !dt ? want : damp(k, want, T.playExpPerSec * 1.5, dt);
    if (k < 0.02 || !me) { edge.k(0); fill.k(0); return; }
    const at = [me.p[0], me.p[1] + me.h * 0.7, me.p[2]], yaw = Math.atan2(at[0] - rig.pos[0], at[2] - rig.pos[2]);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    aim(edge, [at[0] + fx * 2.6 - fz * 0.9, at[1] + 2.2, at[2] + fz * 2.6 + fx * 0.9], at, T.playEdgeLux * K * k);
    aim(fill, [at[0] - fx * 2.2 + fz * 1.2, at[1] + 1.4, at[2] - fz * 2.2 - fx * 1.2], at, T.playFillLux * K * k);
  });
}
