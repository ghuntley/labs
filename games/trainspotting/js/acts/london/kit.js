// Staging helpers for the London act, on top of those shared with `fall`.
import { cam, fnCam, angle, ots, eyes, cover, cycle, ask, attach, clamp, damp, lerp, dist2, PI } from '../fall/kit.js';
export * from '../fall/kit.js';
export { K } from '../fall/tuning.js';

export const TRAFFIC = ['cab', 'hatch', 'redbus', 'saloon', 'hatch2', 'cab', 'saloon2'];
export const HEAVY = ['s_lorry', 'saloon', 'hatch2', 's_lorry', 'estate', 'whitevan', 'saloon2', 'hatch'];
export const FOLK = ['londoner', 'londoner2', 'man', 'woman', 'man3', 'woman3', 'tourist', 'woman2'];

// Endless traffic along straight lanes. lanes: [{ x, dir, z0, z1, n, speed, y }] (dir -1 runs north).
// Returns a handle: stop() clears the road, pause holds it.
export function traffic(g, lanes, models = TRAFFIC, o = {}) {
  const cars = []; let k = o.seed || 0;
  for (const l of lanes) {
    const z0 = l.z0 ?? -62, z1 = l.z1 ?? 130, len = z1 - z0, n = l.n || 4, v = l.speed || 10;
    for (let i = 0; i < n; i++) {
      const m = (l.models || models)[k++ % (l.models || models).length];
      const P = g.prop(m, { x: l.x, y: l.y ?? 0, z: 0, ry: l.dir < 0 ? PI : 0 }); P.v = v;
      cars.push({ P, l, z0, len, v, s: (i + g.rand() * 0.4) / n * len });
    }
  }
  const far = o.far || 110;
  const put = c => { c.P.z = c.l.dir < 0 ? c.z0 + c.len - c.s : c.z0 + c.s; c.P.hidden = Math.abs(c.P.z - (h?.focus ?? g.me.z)) > far; };
  var h = { on: true, cars, focus: o.focus, stop() { t.remove(); for (const c of cars) c.P.remove(); } };
  cars.forEach(put);
  const t = g.every(dt => {
    if (!h.on) return;
    for (const c of cars) {
      const before = c.P.z; c.s = (c.s + c.v * dt) % c.len; put(c);
      if (o.at !== undefined && (before - o.at) * (c.P.z - o.at) <= 0 && Math.abs(before - c.P.z) < 5) o.pass?.(c.P);
    }
  });
  return h;
}
// The four lanes of the `london` set.
export const street = (g, o = {}) => {
  const n = Math.max(1, Math.round((o.n || 3) * Math.max(0.6, g.crowdK ?? 1))), v = o.speed || 9, z = { z0: o.z0, z1: o.z1, n };
  return traffic(g, [{ ...z, x: -4.8, dir: -1, speed: v * 0.85, models: o.slow }, { ...z, x: -1.6, dir: -1, speed: v }, { ...z, x: 1.6, dir: 1, speed: v * 1.05 }, { ...z, x: 4.8, dir: 1, speed: v * 0.9, models: o.slow }], o.models || TRAFFIC, o);
};

// Passers-by strolling up and down a pavement.
export function walkers(g, n, x, z0, z1, models = FOLK) {
  const cap = Math.max(1, Math.round(n * (g.crowdK ?? 1))), out = [];
  for (let i = 0; i < cap; i++) {
    const xx = x + (g.rand() - 0.5) * 1.6, z = lerp(z0, z1, (i + g.rand()) / cap), up = i % 2;
    const p = g.add(`w${g.n++}`, models[(i * 3 + g.n) % models.length], [xx, z, up ? 0 : PI], { extra: true, fixed: true });
    p.patrol([[xx, z], [xx, up ? z1 : z0], [xx, up ? z0 : z1]], 1.1 + g.rand() * 0.5); out.push(p);
  }
  return out;
}

// A holdall swinging from someone's right hand.
export function lug(g, who, model = 's_holdall', o = {}) {
  const p = g.who(who), P = o.prop || g.prop(model, p);
  const h = attach(g, P, p, [o.r ?? 0.36, o.u ?? 0.42, o.f ?? 0.02], o.turn ?? PI / 2);
  const sw = g.every(() => { P.rx = Math.sin(g.time * 7) * 0.08 * Math.min(1, p.b.speed); P.hidden = p.hidden; });
  return { P, drop() { h.remove(); sw.remove(); P.rx = 0; P.hidden = false; return P; }, remove() { h.remove(); sw.remove(); P.remove(); } };
}

// Coverage for a group: each speaker gets a clean single, alternating sides. Returns { cams, say, choose, on }.
export function group(g, ids, o = {}) {
  const G = { cams: {}, on: {} }, d = o.dist ?? 1.7, fov = o.fov ?? 36;
  ids.forEach((id, i) => {
    const p = g.who(id), side = (i % 2 ? -1 : 1) * (o.side ?? 0.45);
    G.on[p.id] = () => angle(g, p, side, d, o.lift ?? 0.03, fov);
    G.cams[p.id] = G.on[p.id]; G.cams[p.who] ||= G.on[p.id];
  });
  if (o.wide) G.cams['*'] = o.wide;
  Object.assign(G.cams, o.cams || {});
  G.say = (ref, more, hooks, so) => cover(g, ref, more ? { ...G.cams, ...more } : G.cams, hooks, so);
  G.shot = id => { const p = g.who(id), c = G.cams[p.id] || G.cams[p.who]; return (typeof c === 'function' ? c(g) : c) || angle(g, p, 0.4, d, 0, fov); };
  G.choose = (list, co = {}) => {
    g.cam(G.shot(co.by || g.me));
    const opts = list.map(id => (typeof id === 'string' && co.reply ? { say: id, reply: co.reply } : id));
    return ask(g, co.q || '', opts, { cam: false, limit: co.limit, best: co.best, fallback: co.fallback, onPick: i => {
      const id = typeof list[i] === 'string' ? list[i] : list[i].say, r = g.ch.lines[co.reply || id + 'r'] || g.ch.lines[id + 'R'];
      const by = r && g.speaker(r[0]); if (by) g.cam(G.shot(by)); else if (r && o.wide) g.cam(o.wide);
      co.onPick?.(i);
    } });
  };
  return G;
}
// A slow orbit about a point.
export function orbit(g, c, r, up, a0, rate = 0.1, fov = 45, o = {}) {
  let a = a0; const at = Array.isArray(c) ? c : [c.x, (c.y || 0) + (o.h ?? 1.2), c.z];
  return fnCam(dt => { a += rate * dt; return { pos: [at[0] + Math.sin(a) * r, at[1] + up, at[2] + Math.cos(a) * r], at, fov, roll: o.roll || 0 }; });
}
// Handheld drift over a fixed shot.
export function handheld(g, pos, at, fov = 45, amp = 0.03) {
  return fnCam(() => { const t = g.time; return { pos: [pos[0] + Math.sin(t * 1.3) * amp, pos[1] + Math.sin(t * 1.9 + 1) * amp * 0.7, pos[2] + Math.sin(t * 1.1 + 2) * amp], at: [at[0] + Math.sin(t * 0.9) * amp, at[1] + Math.sin(t * 1.4) * amp, at[2]], fov, roll: Math.sin(t * 0.7) * amp * 0.3 }; });
}
// Puts several people in place at once: place(g, { spud: ['t1', 'sit'], ... })
export function arrange(g, map) { for (const id in map) { const [a, an] = Array.isArray(map[id]) && typeof map[id][1] === 'string' ? map[id] : [map[id], 'idle']; g.who(id).place(a, an).show(); } }

// Locker 309 in the `lockers` set.
export function locker(g, open = false) {
  const shut = PI / 2, wide = shut - 1.9, D = g.prop('s_lockerdoor', { x: -1.9, y: 0.9, z: 0.3, ry: open ? wide : shut });
  const swing = (to, sec = 0.7) => { const a = D.ry; return g.tween(sec, u => { D.ry = lerp(a, to, u); }, 'out'); };
  return { D, inside: (dx = 0, dz = 0, ry = PI / 2) => ({ x: -2.15 + dx, y: 0.92, z: dz, ry }),
    open() { g.sfx('lock'); g.after(0.2, () => g.sfx('creak', 0.5, 1.4)); return swing(wide); },
    close() { g.after(0.35, () => { g.sfx('slam', 0.5, 1.5); g.sfx('lock'); }); return swing(shut, 0.4); } };
}

// Lorries going past the front windows of the A1 flat.
export function rumble(g) {
  const st = { k: 1 };
  st.T = traffic(g, [{ x: -8.4, dir: -1, z0: -90, z1: 90, n: 4, speed: 16, y: -1.2 }, { x: -11.8, dir: -1, z0: -90, z1: 90, n: 3, speed: 18, y: -1.2 }, { x: -15.4, dir: 1, z0: -90, z1: 90, n: 3, speed: 17, y: -1.2 }], HEAVY,
    { at: 1.5, far: 50, focus: 0, pass: P => { if (P.model === 's_lorry' && st.k) { g.sfx('engine', 0.5 * st.k, 0.7); g.sfx('rattle', 0.4 * st.k); g.shake(0.12 * st.k); } } });
  st.big = () => { const P = g.prop('s_lorry', { x: -8.2, y: -1.2, z: 30, ry: PI }); g.tween(3.5, u => { P.z = 30 - u * 60; }, 'linear'); g.after(3.5, () => P.remove()); g.after(1.2, () => { g.sfx('engine', 1, 0.6); g.sfx('horn', 0.6); g.sfx('rattle'); g.shake(0.5); }); };
  return st;
}
