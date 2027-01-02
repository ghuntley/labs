// Per-shot lighting for characters: a directional key well off the lens axis and a rim from behind on
// the other side, placed around whoever the cinematic camera is looking at. While a shot is lit this way
// the room's broad lamps stay off the characters, so the far side of a face falls into shadow.
//
// Strengths are in exposed units (irradiance / π after exposure), so one value reads the same in any set.
// About 0.8 lights a face normally. Angles are degrees.
//   k, r, fill              key, rim and shadow-side fill
//   key, rim, fillC         colours
//   ang, el                 key: swing off the lens axis and height above the face
//   rang, rel, rside        rim: swing off the axis behind the subject, height, and side (1 = the key's side)
//   from                    world point the key is motivated by (a window); picks the side
//   side                    +1 lights from screen right, -1 from screen left
//   who                     actor id to light; `solo` keeps a group shot on that one face
//   second                  share of the key given to another face in frame that the main key misses (0 = none)
//   at                      world point to light instead of an actor
//   play                    share kept while the follow camera runs
//   own                     keep the room's lamps off characters while the rig lights a shot
//   pool                    strength of a patch of light on the set behind the subject (poolC, poolAt, poolW, poolX)
//   zone(p, g)              overrides for a place in the set
//   pulse()                 multiplier read every frame
// Beats adjust it through g.btr.light (same fields, `false` turns it off), for one shot through
// `lit(g, {...})` in lib.js, and scale it with g.btr.rig.
import { THREE } from './core.js';
import { eyeOf, isLying } from '../director.js';

const BASE = { k: 0.9, r: 1.0, fill: 0, key: '#f4ece0', rim: '#b8d8e0', ang: 60, el: 28, rang: 32, rel: 34, rside: -1, spec: 0.45, play: 0.4, reach: 9, own: true, second: 0.85 };
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lum = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

/** Lamp intensity that lands `k` exposed units `d` metres away. */
export const lampFor = (R, k, d, steady = false) => k * Math.PI * d * d / Math.max(0.05, (steady ? R.steadyExposure : R.exposure) || 1);

/** Input that comes out of the renderer's per-lamp limit on characters at `k`. */
function unknee(k, limit) {
  if (!(limit > 0)) return k;
  const t = Math.min(k / limit, 0.85);
  if (t <= 0.5) return k;
  const e = t - 0.5; return (0.5 + e / (1 - 2 * e)) * limit;
}

export function shotRig(S, o) {
  if (S.fb || S.q.detail < 1) return null;
  const R = S.R, sys = R.sys?.lights;
  const mk = (only, radius) => R.addLight({ type: 'spot', pos: [0, -50, 0], target: [0, -51, 0], intensity: 0, range: 5, angle: 0.6, penumbra: 0.8, radius, only, volumetric: 0, bounce: 0, fxShare: 0, priority: 8, noDim: true, parent: S.root, temp: !!S.guest, beam: false });
  const key = mk('chars', 0.2), rim = mk('chars', 0.12);
  let fill = null, pool = null, key2 = null, other = null;
  const all = [key, rim];
  const V3 = () => new THREE.Vector3();
  const at = V3(), at2 = V3(), c = V3(), f = V3(), rt = V3(), d = V3(), t = V3(), u = V3(), face = V3(), aim = V3();
  const UP = new THREE.Vector3(0, 1, 0);
  let cuts = -1, shotS = null, mode = '', subj = null, fixed = false, group = [], side = 1, spread = 0, cfg = BASE, seen, seenShot, age = 0, ex = 0, turn = 0, tilt = 0, behind = 2;

  const head = (a, out) => {
    const B = S.V.figure(a)?.bones;
    if (B?.eyeL && B.eyeR) return B.eyeL.getWorldPosition(out).lerp(B.eyeR.getWorldPosition(u), 0.5);
    if (B?.head) return B.head.getWorldPosition(out);
    return out.fromArray(eyeOf(a));
  };
  const facing = (a, out) => {
    const B = S.V.figure(a)?.bones;
    if (B?.head && B.eyeL) return out.set(0, 0, 1).transformDirection(B.head.matrixWorld);
    return out.set(Math.sin(a.yaw), 0, Math.cos(a.yaw));
  };
  // Lamps of the room that step back from characters. Torches and anything marked `keep` stay.
  let held = [];
  const release = () => { for (const l of held) if (l.userData.twin) l.visible = true; else if (l.only === 'world') l.only = null; held = []; };
  const claim = () => {
    if (held.length || !sys) return;
    for (const l of sys.list) {
      if (l.fxOwned || l.temp || l.userData.keep || l.native) continue;
      if (l.userData.twin) { l.visible = false; held.push(l); } else if (!l.only) { l.only = 'world'; held.push(l); }
    }
  };
  const off = () => { for (const l of all) l.intensity = 0; release(); };
  const shotOf = g => { const s = g.btr?.shot; return s && s.cut === g.cam.cuts ? s.o : null; };
  const config = (g, p) => ({ ...BASE, ...o, ...(o.zone?.(p, g) || {}), ...(g.btr?.light || {}), ...(shotOf(g) || {}) });
  const toneOf = a => {
    const fig = S.V.figure(a), tone = fig?.tone; if (!tone) return 1;
    // Darker skin takes more light, fair skin a little less; burns and grime darken it further.
    const l = lum(tone) * (1 - 0.35 * (fig.fx?.burn || 0)) * (1 - 0.2 * (a.data.grime || 0));
    return clamp(Math.pow(0.32 / Math.max(0.05, l), 0.62), 0.85, 2.4);
  };

  function choose(g) {
    const C = g.cam, cam = R.camera;
    subj = other = null; fixed = false; group = []; spread = 0; let near = []; age = 0; turn = tilt = 0;
    aim.fromArray(C.look);
    cfg = config(g, C.mode === 'follow' && g.player ? g.player.pos : C.look);
    if (cfg.off) return;
    if (C.mode === 'follow') { if (cfg.play > 0 && g.player?.visible) subj = g.player; }
    else if (cfg.at) { fixed = true; at.fromArray(cfg.at); }
    else if (cfg.who && g.actor(cfg.who)) subj = g.actor(cfg.who);
    else {
      const dist = cam.position.distanceTo(aim), half = Math.tan(cam.fov * RAD / 2);
      let best = 1e9;
      for (const a of g.actors.values()) {
        if (!a.visible || a.removed) continue;
        head(a, t); const depth = t.distanceTo(cam.position); if (depth > cfg.reach || depth < 0.25) continue;
        u.copy(t).project(cam); if (u.z > 1 || Math.abs(u.x) > 1.05 || Math.abs(u.y) > 1.3) continue;
        const off2 = t.distanceTo(aim), lying = isLying(a) || a.data.jacked;
        const inside = Math.abs(u.x) < 0.9 && Math.abs(u.y) < 0.9;
        const away = facing(a, face).dot(u.subVectors(cam.position, t).normalize()) < -0.2;
        const s = off2 / Math.max(0.6, dist * half) - (a.speaking ? 0.5 : 0) + (lying ? 0.6 : 0) + (away ? 0.7 : 0) + (depth < dist * 0.6 ? 0.8 : 0);
        near.push({ a, p: t.clone(), depth, lying, s, away, inside });
        if (s < best && (off2 < 1.8 || s < 1.1)) { best = s; subj = a; }
      }
      // A wide shot of several people is lit as one group.
      if (subj && !cfg.solo && dist * half > 0.75) {
        const me = near.find(n => n.a === subj);
        const G = near.filter(n => n === me || (!n.lying && Math.abs(n.depth - me.depth) < 2.5 && Math.min(n.depth, me.depth) > 0.5 * Math.max(n.depth, me.depth)));
        if (G.length > 1) {
          c.set(0, 0, 0); for (const n of G) c.add(n.p); c.multiplyScalar(1 / G.length);
          spread = Math.max(...G.map(n => n.p.distanceTo(c)));
          if (spread > 0.4) group = G.map(n => n.a); else spread = 0;
        }
      }
    }
    if (!subj && !fixed) return;
    centre(); cfg = config(g, at.toArray());
    if (cfg.off) { subj = null; fixed = false; return; }
    axes();
    if (subj) facing(subj, face); else face.copy(f).negate();
    if (cfg.side) side = cfg.side;
    else {
      let s = 0;
      if (cfg.from) { d.fromArray(cfg.from).sub(at).setY(0).normalize(); s = d.dot(rt); if (Math.abs(s) < 0.2) s = 0; }
      if (!s) { s = face.dot(rt); if (Math.abs(s) < 0.12) s = t.copy(at).project(cam).x > 0.05 ? -1 : 1; }
      side = s >= 0 ? 1 : -1;
    }
    measure();
    // Someone standing well in front of or behind the subject would be left in the dark.
    if (subj && cfg.second > 0 && cfg.own && C.mode !== 'follow') {
      const o2 = near.filter(n => n.a !== subj && !group.includes(n.a) && n.inside && !n.away && !n.lying && n.p.distanceTo(at) > 1.2 + spread).sort((p, q) => p.s - q.s)[0];
      other = o2?.a || null;
    }
    if (cfg.pool) { const h = g.world.raycast(at.toArray(), f.toArray(), 6, 'shot'); behind = h ? h.t : 4; }
  }
  function measure() {
    if (!subj) return;
    facing(subj, face);
    turn = Math.atan2(face.dot(rt) * side, -face.dot(f)) / RAD; tilt = Math.asin(clamp(face.y, -1, 1)) / RAD;
  }
  function centre() {
    if (fixed) return at;
    if (!group.length) return head(subj, at);
    at.set(0, 0, 0); let n = 0;
    for (const a of group) if (!a.removed) { at.add(head(a, t)); n++; }
    return n ? at.multiplyScalar(1 / n) : head(subj, at);
  }
  function axes() {
    f.subVectors(at, R.camera.position).setY(0); if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize();
    rt.crossVectors(f, UP);
  }
  // Direction from the subject toward a lamp: `a` off the axis toward the lens, swung to side `s`.
  const toward = (a, e, s) => { a *= RAD; e *= RAD; return d.copy(f).multiplyScalar(-Math.cos(a)).addScaledVector(rt, Math.sin(a) * s).multiplyScalar(Math.cos(e)).setY(Math.sin(e)); };
  const put = (l, p, dir, dist, k, colour, drop, cone, spec, decay, tail = 1.6) => {
    if (!l) return;
    if (!(k > 0)) { l.intensity = 0; return; }
    l.position.copy(p).addScaledVector(dir, dist);
    l.target.position.copy(p); l.target.position.y -= drop;
    const range = dist + tail + spread * 1.5, q = (dist / range) ** 4, w = (1 - q) ** 2;
    l.color.set(colour);
    const want = l.only === 'chars' ? unknee(k, R.charLimits?.light) : k;
    l.distance = range; l.angle = Math.min(1.3, cone); l.decay = decay; l.specular = spec;
    l.intensity = want * Math.PI * Math.pow(dist, decay) / ex / w / Math.max(0.3, lum(l.color));
    l.fade = 1;   // a cut brings its light with it
  };

  S.ups.push((dt, g) => {
    const C = g.cam, L = g.btr?.light, one = shotOf(g), mul = g.btr?.rig ?? 1;
    if (mul === false || L === false || one === false) { off(); cuts = -1; return; }
    const fresh = C.cuts !== cuts || C.s !== shotS || C.mode !== mode || L !== seen || one !== seenShot || (subj && (subj.removed || !subj.visible));
    age += dt;
    if (fresh || (!subj && !fixed && age > 0.3)) { cuts = C.cuts; shotS = C.s; mode = C.mode; seen = L; seenShot = one; choose(g); }
    if (!subj && !fixed) { off(); return; }
    centre(); axes();
    const play = C.mode === 'follow';
    if (cfg.own && !play) claim(); else release();
    // Heads settle over the first moments of a shot; follow them then, and hold.
    if (age < 0.5 && !play) measure();
    // Follow the meter most of the way, without chasing it.
    const steady = Math.max(0.05, R.steadyExposure || 1), live = clamp(R.exposure || steady, steady / 6, steady * 6);
    const want = steady * Math.pow(live / steady, cfg.follow ?? 0.9);
    ex = fresh || !ex || !dt || R.capture ? want : ex + (want - ex) * Math.min(1, dt * 5);
    const gain = mul * (play ? cfg.play : 1) * (cfg.mul ?? 1) * (cfg.pulse ? cfg.pulse() : 1);
    const tk = fixed ? 1 : group.length ? 0.5 + 0.5 * group.reduce((s, a) => s + toneOf(a), 0) / group.length : toneOf(subj);
    const dist = (cfg.dist ?? 1.6) + Math.min(spread, 1.5) * 1.2, cone = Math.atan(((cfg.cone ?? 0.8) + spread) / dist) + 0.1, decay = group.length ? 1 : 1.5;
    const lying = subj && !group.length && isLying(subj);
    let ang = play ? 70 : lying ? Math.max(cfg.ang, 70) : cfg.ang, el = play ? 40 : lying ? Math.max(cfg.el, 45) : group.length ? Math.min(cfg.el, 24) : cfg.el;
    if (subj && !group.length && !lying && !play && cfg.track !== false) {
      // Measure the swing partly from where the face points, so profiles and bowed heads keep their light.
      if (Math.abs(turn) < 120) ang = clamp(ang + turn * 0.5, 38, 110);
      el = clamp(el + clamp(tilt, -40, 20) * 0.7, -10, 70);
    }
    put(key, at, toward(ang, el, side), dist, cfg.k * gain * tk, cfg.key, 0.12 + spread * 0.2, cone, cfg.spec, decay);
    if (other && !key2) all.push(key2 = mk('chars', 0.2));
    if (key2) {
      const on = other && !other.removed && other.visible && !play, sp = spread;
      spread = 0;
      put(key2, on ? head(other, at2) : at2, toward(Math.min(cfg.ang, 60), cfg.el, side), 1.4, on ? cfg.k * cfg.second * gain * toneOf(other) : 0, cfg.key, 0.12, 0.6, cfg.spec, 1.5, 0.8);
      spread = sp;
    }
    put(rim, at, toward(180 - cfg.rang, cfg.rel, side * cfg.rside), dist, cfg.r * gain * Math.sqrt(tk), cfg.rim, 0.15, cone, cfg.rspec ?? 0.8, decay);
    if (cfg.fill > 0 && !fill) all.push(fill = mk('chars', 0.5));
    put(fill, at, toward(40, 5, -side), dist, play ? 0 : cfg.fill * gain * tk, cfg.fillC || cfg.rim, 0.1, cone + 0.2, 0, decay);
    if (cfg.pool > 0 && !pool) all.push(pool = mk('world', 0.3));
    if (pool) {
      // A patch of light on whatever stands behind the subject, thrown from the key's side.
      if (cfg.poolAt) c.fromArray(cfg.poolAt); else { c.copy(at).addScaledVector(f, Math.min(behind, 4)).addScaledVector(rt, -side * (cfg.poolX ?? 0.5)); c.y += 0.1; }
      const w = cfg.poolW ?? 1.1, pd = 2.5;
      put(pool, c, toward(cfg.poolAng ?? 45, cfg.poolEl ?? 30, side), pd, play ? 0 : (cfg.pool || 0) * gain, cfg.poolC || cfg.key, 0, Math.atan(w / pd), 0.3, 1.5, 2.5);
    }
  });
  return (S.rig = { get subj() { return subj; }, get other() { return other; }, get group() { return group; }, get side() { return side; }, get cfg() { return cfg; }, lights: all, off });
}
