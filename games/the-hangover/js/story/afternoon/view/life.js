// Browser-side extras the story asks for through g.view: loose physics, background extras and borrowed light.
// Nothing here affects outcomes.
import * as THREE from '../../../../vendor/three.js';
import { ITEMS, MODEL_SIZE } from '../../../core/catalog.js';
import { random } from '../../../core/math.js';

const PI = Math.PI;
// Things that rest on their side when put down, whatever their grip.
const LIE_X = new Set(['shoes', 'satchel', 'garment_bag', 'jacket', 'keys', 'cuffs', 'rope', 'ring', 'tooth', 'bracelet', 'lighter', 'bat', 'bouquet']);
const LIE_Z = new Set(['crowbar', 'taser', 'tongs', 'suitcase']);

// A hand item resting on a surface, centred over the origin. lie: true | false | undefined (as it would naturally rest).
export function resting(V, id, o = {}) {
  const root = new THREE.Group(), it = V.props.item(id); if (!it) return root;
  const hold = new THREE.Group(), grip = it.userData.grip; hold.add(it); root.add(hold);
  const lie = o.lie ?? (grip === 'flat' || grip === 'swing' || LIE_X.has(id) || LIE_Z.has(id));
  if (lie) {
    if (LIE_Z.has(id)) it.rotation.z = PI / 2;
    else if (grip !== 'tray' && grip !== 'point' && grip !== 'wear' && !(grip === 'palm' && !LIE_X.has(id)) && !/duffel|money_bag/.test(id)) it.rotation.x = -PI / 2;
  }
  if (o.tilt) it.rotation.x += o.tilt;
  hold.scale.setScalar(o.scale || 1); root.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(hold);
  if (!b.isEmpty()) hold.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  root.userData.item = id; root.userData.dispose = () => it.userData.dispose?.();
  return root;
}

const STUFF = [[/bottle|beer|champagne|glass|cocktail/, 'glass'], [/soda|keys|cuffs|crowbar|bat|extinguisher|tongs/, 'metal'], [/pillow|teddy|jacket|garment|bag|duffel|satchel|steak|pizza$/, 'soft'], [/paper|cash|card|ticket|receipt|map|photo|envelope|pizza_box/, 'paper']];
const stuffOf = id => STUFF.find(([r]) => r.test(id))?.[1];

function spawn(V, id, o, i) {
  if (ITEMS.includes(id)) { const r = resting(V, id, { scale: o.scale, lie: o.lie }); return { obj: r, drop: () => { r.userData.dispose?.(); r.removeFromParent(); } }; }
  const t = { id: 'loose' + i, model: id, pos: o.pos, heading: 0, size: MODEL_SIZE[id] || [0.3, 0.3, 0.3], state: o.state || '', open: o.open || 0, data: { ...(o.data || {}), ...(o.scale ? { size: o.scale } : {}) }, def: {}, visible: true, speed: 0 };
  const h = V.props.create(t); if (!h) return null;
  h.update?.(0, t);
  return { obj: h.root, drop: () => h.dispose() };
}

// One set of extras per scene and place.
const live = new WeakMap();
function stageOf(V, g) {
  let S = live.get(g);
  if (S && !S.dead && S.place === V.place && S.gen === g.gen) return S;
  S?.end();
  S = { place: V.place, gen: g.gen, dead: false, ends: [], ticks: [], named: {}, n: 0 };
  S.end = () => { if (S.dead) return; S.dead = true; for (const f of S.ends.splice(0)) try { f(); } catch (e) { console.warn(e); } };
  S.tick = dt => { if (S.dead) return; if (V.place !== S.place) return S.end(); for (const f of S.ticks) f(dt); };
  live.set(g, S); return S;
}
// Runs fn(S) inside the scene's set of extras.
export function withStage(V, g, fn) {
  const S = stageOf(V, g), first = !S.hooked; S.hooked = true;
  try { fn(S); } catch (e) { console.warn('life:', e); }
  return first ? { update: S.tick, end: S.end } : undefined;
}

// Throw loose things about, or leave them lying where people can kick them.
// o: { what: id | [ids], n, pos, spread, vel, jit, spin, life, rest, knock, breakAt, stuff, scale, name, ignore }
export function loose(V, S, o) {
  const r = random(o.seed || ++S.n * 7 + 3), list = [].concat(o.what), low = (V.q?.detail ?? 2) < 2;
  const want = o.n || o.at?.length || 1, n = Math.max(1, Math.round(want * (low && want > 2 ? 0.5 : 1))), out = [];
  for (let i = 0; i < n; i++) {
    const id = list[i % list.length], at = o.at?.[i] || o.pos, sp = o.at ? 0 : o.spread ?? (n > 1 ? 0.25 : 0);
    const m = spawn(V, id, o, S.n * 31 + i); if (!m) continue;
    m.obj.position.set(at[0] + r.range(-sp, sp), at[1] + (o.rest ? 0 : r.range(0, sp)), at[2] + r.range(-sp, sp));
    m.obj.rotation.y = at[3] ?? r() * 6.28;
    V.root.add(m.obj);
    const v = o.vel || [0, 0, 0], j = o.jit ?? (n > 1 ? 1 : 0.3);
    const b = V.props.debris(m.obj, {
      ...(o.rest ? { sleep: true } : { vel: [v[0] + r.range(-j, j), v[1] + r.range(-j, j) * 0.5, v[2] + r.range(-j, j)], spin: o.spin || [r.range(-6, 6), r.range(-6, 6), r.range(-6, 6)] }),
      knock: o.knock ?? !!o.rest, life: o.life, breakAt: o.breakAt, stuff: o.stuff || stuffOf(id), ignore: o.ignore, shape: o.shape, mass: o.mass, bounce: o.bounce,
    });
    // Without real physics a thrown thing would hang in the air.
    if (!o.rest && !b.wake) { b.remove(); m.drop(); continue; }
    S.ends.push(() => { b.remove(); m.drop(); });
    out.push(b);
  }
  if (o.name) S.named[o.name] = out;
}
export function shove(V, S, o) {
  const r = random(++S.n);
  for (const b of S.named[o.name] || []) {
    if (o.shatter) { V.props.shatter(b.obj, { vel: o.vel || [0, 1, 0], force: o.force, stuff: o.stuff }); continue; }
    const j = o.jit ?? 0.8, v = o.vel || [0, 2, 0];
    b.push([v[0] + r.range(-j, j), v[1] * r.range(0.7, 1.3), v[2] + r.range(-j, j)]);
  }
}
// Break one of the scene's own things apart.
export function smash(V, S, o) {
  const b = V.objs.get(o.thing); if (!b?.obj) return;
  V.props.shatter(b.obj, { vel: o.vel, force: o.force, stuff: o.stuff, color: o.color });
  S.ticks.push(() => { b.obj.visible = false; });
}
export function mark(V, S, o) {
  const d = V.props.decal?.(o.kind, o.pos, o.normal || [0, 1, 0], { size: o.size, turn: o.turn, opacity: o.opacity, color: o.color });
  if (d?.remove) S.ends.push(() => d.remove());
}

// Background extras for one scene. spots: [[x, z, heading, clip, y?]] or o.area with o.n.
export function extras(V, S, g, o) {
  const lv = V.q?.detail ?? 2;
  if (o.clear && V.place) V.place.root.traverse(c => { if (c.name === 'crowd' && c.visible && !c.userData.ours) { c.visible = false; S.ends.push(() => { c.visible = true; }); } });
  let n = o.spots ? o.spots.length : o.n || 0;
  if (!o.keep) n = Math.round(n * [0, 0.5, 0.8, 1, 1][lv]); else if (lv === 0) n = 0;
  if (!n || !V.people?.crowd) return;
  let area = o.area;
  if (!area) { const xs = o.spots.map(s => s[0]), zs = o.spots.map(s => s[1]); area = [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1]; }
  const c = V.people.crowd(n, { kind: o.kind || 'street', area, seed: o.seed || 5, seat: o.seat, walk: o.walk, y: o.y });
  if (!c?.root) return;
  c.root.userData.ours = true; V.root.add(c.root);
  const home = (o.spots || []).slice(0, n);
  home.forEach(([x, z, h, clip, y = 0], i) => c.set?.(i, [x, y, z], h, clip || 'idle'));
  const E = { c, home, hidden: new Set(), clip: home.map(s => s[3] || 'idle') };
  S.named[o.name || 'extras'] = E;
  let cuts = -1, t = 0;
  S.ticks.push(dt => {
    // Step out of the way when the camera lands among them.
    t -= dt;
    if (home.length && (cuts !== g.cam.cuts || t <= 0)) {
      cuts = g.cam.cuts; t = 0.25;
      const s = g.cam.shotNow, p = s && !s.mount && !s.orbit ? s.A.pos : g.cam.pos, l = s && !s.mount && !s.orbit && !s.track ? s.A.look : g.cam.look;
      const dx = l[0] - p[0], dz = l[2] - p[2], L2 = dx * dx + dz * dz || 1, L = Math.sqrt(L2), still = g.director?.mode !== 'roam';
      home.forEach(([x, z, h, , y = 0], i) => {
        const u = ((x - p[0]) * dx + (z - p[2]) * dz) / L2, q = Math.hypot(p[0] + dx * u - x, p[2] + dz * u - z), near = Math.hypot(x - p[0], z - p[2]);
        const hide = near < 1.1 || (still && u > 0 && u < 1 - 0.6 / L && q < 0.55 + 0.25 * (1 - u) && p[1] + (l[1] - p[1]) * u < y + 2.1);
        if (hide !== E.hidden.has(i)) { if (hide) E.hidden.add(i); else E.hidden.delete(i); c.set(i, [x, hide ? -60 : y, z], h, E.clip[i]); }
      });
    }
    c.update?.(dt, g);
  });
  S.ends.push(() => c.dispose?.());
}
export function react(V, S, o) {
  const E = S.named[o.name || 'extras']; if (!E) return;
  E.home.forEach(([x, z, h, clip, y = 0], i) => {
    const sit = /^sit/.test(clip || '');
    E.clip[i] = !o.clip ? clip || 'idle' : sit ? (/cheer|clap/.test(o.clip) ? 'sit_cheer' : clip) : Array.isArray(o.clip) ? o.clip[i % o.clip.length] : o.clip;
    E.c.set(i, [x, E.hidden.has(i) ? -60 : y, z], o.face ? Math.atan2(o.face[0] - x, o.face[2] - z) : h, E.clip[i]);
  });
}

// A light for one scene, optionally riding along with someone.
export function lamp(V, S, o) {
  const at = () => (o.follow ? o.follow.at(...(o.off || [0, 2.5, 0])) : o.pos);
  const to = () => (o.follow && o.aim ? o.follow.at(...o.aim) : o.at);
  const l = V.R.light?.({ type: to() ? 'spot' : 'point', pos: at(), ...(to() ? { at: to(), angle: o.angle ?? 0.6, penumbra: 0.8 } : {}), color: o.color || '#ffd8a8', power: o.power ?? 8, range: o.range ?? 10, priority: o.priority ?? 20, bake: false, glow: o.glow ?? 0 });
  if (!l) return;
  if (o.follow) S.ticks.push(() => { if (on) l.set(o.aim ? { pos: at(), at: to() } : { pos: at() }); });
  let on = true; const off = () => { if (on) { on = false; l.remove(); } };
  if (o.name) S.named[o.name] = { remove: off };
  S.ends.push(off);
}
export function unlamp(V, S, o) { S.named[o.name]?.remove?.(); delete S.named[o.name]; }

// Keep a seated caller's phone at their ear between lines.
export function onCall(V, S, o) {
  S.ticks.push(() => { const an = V.figs.get(o.who)?.fig?.anim; if (an && o.who.hands.R === 'phone') an.phoneHold = 1; });
}
export const life = () => ({ withStage, loose, shove, smash, mark, extras, react, lamp, unlamp, onCall });
