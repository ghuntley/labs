// Cinematic light on whoever a staged shot is about. The scene's own light is turned down on them and a key,
// a fill and a rim take its place, steered by the lights of the set. See README.md, "Shot light".
import * as THREE from '../vendor/three.module.min.js';
import { U, SHOT_N, SHOT_W } from './shared.js';
import { STATE } from './lighting.js';
import { mag } from './look.js';
import { TUNE } from './tune.js';
import { fromStandIn, skinGain, clamp, smooth, mix, mergeShot, saysLight, shotBase, framing, modeShare, subjectScore, chooseSide, keyAngle, keyElevation, keyLevel, hue, hueOf, mixHue, balanceFill } from './shotcfg.js';

const RAD = Math.PI / 180, V3 = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const _a = V3(), _b = V3(), _c = V3(), _n = V3();
const SPREAD = [[0, 0], [.12, .05], [-.1, .08], [.03, -.12], [-.06, -.08]];
const FIRE = hueOf('#ffc070');
const flick = t => Math.sin(t * 7.1) * .5 + Math.sin(t * 12.7 + 1.3) * .3 + Math.sin(t * 3.3 + 2) * .2;

// Where a figure's face is and which way it points.
export function facePose(a, fig, S) {
  const B = fig.bones, hs = Math.max(.04, a?.headSize || (fig.headR || .12) * 2);
  S.hs = hs;
  const root = fig.root; root.updateWorldMatrix(true, false);
  S.root.setFromMatrixPosition(root.matrixWorld);
  if (B?.head) {
    B.head.updateWorldMatrix(true, false);
    S.at.setFromMatrixPosition(B.head.matrixWorld);
    S.fwd.set(0, 0, 1).transformDirection(B.head.matrixWorld); S.up.set(0, 1, 0).transformDirection(B.head.matrixWorld);
    if (B.eyeL && B.eyeR) {
      B.eyeL.getWorldPosition(_a); B.eyeR.getWorldPosition(_b);
      S.at.copy(_a).lerp(_b, .5).addScaledVector(S.up, -hs * .12).addScaledVector(S.fwd, -hs * .1);
    } else S.at.addScaledVector(S.up, hs * .3).addScaledVector(S.fwd, hs * .15);
  } else {
    if (a?.eye) S.at.fromArray(a.eye); else { S.at.copy(S.root); S.at.y += (fig.height || 1.8) * .9; }
    S.fwd.set(0, 0, 1).transformDirection(root.matrixWorld); S.up.set(0, 1, 0);
  }
  const build = a?.info?.build || fig.info?.build, long = !!a?.info?.neck || build === 'dragon';
  S.long = long; S.quad = !long && (build === 'quad' || (a?.info && a.info.rig !== 'biped' && !!B?.f1L));
  if (long) {
    // a long snout: aim between the eyes and the nose, and carry the light down the neck
    S.at.addScaledVector(S.fwd, hs * .25);
    const n = B?.neck3 || B?.chest; if (n) n.getWorldPosition(S.tail); else S.tail.copy(S.at).addScaledVector(S.fwd, -hs * 2);
    S.r = hs * 1.1;
  } else if (B?.hips) {
    B.hips.getWorldPosition(S.tail);
    if (!S.quad) S.tail.lerp(S.at, -.5);
    S.r = Math.max(hs * 1.3, (a?.r || .4) * (a?.size || 1) * 1.3);
  } else { S.tail.copy(S.root); S.r = Math.max(hs * 1.5, (a?.r || .4) * 1.4); }
  return S;
}
// Average colour of a figure's skin, fur or hide. `fig.tone` may give it outright.
const skins = new WeakMap();
export function skinOf(fig) {
  if (fig.tone) { const t = fig.tone; return Array.isArray(t) ? t : t.isColor ? [t.r, t.g, t.b] : typeof t === 'number' ? [t, t, t] : null; }
  if (skins.has(fig)) return skins.get(fig);
  if (fig.loaded === false) return null;
  const s = [0, 0, 0]; let n = 0;
  for (const m of fig.meshes || []) {
    const C = m.geometry?.attributes.cCol, Q = m.geometry?.attributes.cSurf; if (!C || !Q || !(C.array instanceof Uint8Array) || !(Q.array instanceof Uint8Array)) continue;
    const c = C.array, q = Q.array, step = Math.max(1, (C.count / 600) | 0);
    for (let i = 0; i < C.count; i += step) { const k = q[i * 4] % 64; if (k !== 0 && k !== 9 && k !== 10) continue; for (let j = 0; j < 3; j++) s[j] += (c[i * 4 + j] / 255) ** 2.2; n++; }
  }
  const r = n > 20 ? s.map(v => v / n) : null; skins.set(fig, r); return r;
}
const pose = () => ({ at: V3(), fwd: V3(), up: V3(), tail: V3(), root: V3(), hs: .3, r: .5 });

function makeSlot() {
  return { ...pose(), a: null, fig: null, side: 1, angle: 60, el: 30, dir: V3(), rimDir: V3(), fillDir: V3(), toCam: V3(), right: V3(), axis: V3(0, 1, 0),
    m: null, src: null, level: 0, kc: [1, 1, 1], fc: [1, 1, 1], rc: [1, 1, 1], keepL: 1, keepS: 1, keepA: 1, add: 0, share: 1, tile: -1, locked: false, under: [0, 0, 0], flick: 0 };
}

export function createShotLight(R, ctx) {
  const { lights, gi, shafts, amb } = ctx;
  const slots = Array.from({ length: SHOT_N }, makeSlot);
  const info = { on: false, strength: 0, subject: null, with: [], side: 1, angle: 0, elevation: 0, key: 0, fill: 0, rim: 0, source: null, color: null, shadow: false, preset: 'auto' };
  const st = { k: 0, n: 0, take: -1, mode: '', desc: undefined, age: 0, was: 1, prev: null, cfg: null, fresh: true, again: false, remeasure: 0 };
  let standing, standG, standGen;
  const cands = [], pool = [], kept = []; let frameT = 0;
  const owned = new Map();   // material -> slot uniform
  const general = { dir: new THREE.Vector3(.5, .7, .5).normalize(), want: new THREE.Vector3(.5, .7, .5).normalize(), t: 0, fire: 0, fireNow: 0, fdir: new THREE.Vector3(0, 1, 0), fwant: new THREE.Vector3(0, 1, 0) };

  // ---------------------------------------------------------------- who
  function gather(f) {
    cands.length = 0; if (!f.figures) return;
    let n = 0;
    for (const [a, e] of f.figures) {
      const fig = e.fig; if (!fig?.root?.visible || !fig.root.parent || fig.dead || a.visible === false || a.gone) continue;
      const c = pool[n] ||= pose(); n++;
      c.a = a; c.fig = fig; facePose(a, fig, c); cands.push(c);
    }
  }
  const find = (w, g) => { if (!w) return null; const a = typeof w === 'string' ? g?.actor?.(w) : w; return cands.find(c => c.a === a || c.fig === a || c.fig.root === a) || null; };

  // ---------------------------------------------------------------- the light of the set at a point
  function measure(p, cfg, hs = .3) {
    const L = R.look, P = [p.x, p.y, p.z], inside = L.interior > .5, scale = clamp(hs / .35, .5, 6);
    const G = gi.sample(P), vis = mix(G.vis, 1, .3);
    const m = { amb: [0, 1, 2].map(i => (amb.sky[i] * .6 + amb.ground[i] * .4) * vis + G.b[i] / Math.PI), src: [], sun: 0, lamps: 0, lean: V3(), all: [0, 0, 0], total: 0, under: 0 };
    m.ambL = mag(m.amb);
    const sd = R.lightDir, sc = L.sunCol.map(v => v * L.sunI / Math.PI), sl = mag(sc);
    m.open = sl * .7 + mag(amb.sky) * .6 + mag(amb.ground) * .4;
    if (sl > 1e-4) {
      let v = 0;
      for (const [ox, oz] of SPREAD) { _c.set(sd.x + ox, sd.y, sd.z + oz).normalize(); v += gi.through(P, [_c.x, _c.y, _c.z], 50) / SPREAD.length; }
      // crowns let light through that the coarse volume stops
      if (!inside && L.leaf > 0) v = .45 + .55 * v;
      v = mix(1, v, L.shadow);
      if (inside && !gi.grid) v = .3;
      if (L.canopy > 0) v *= 1 - L.canopy * .35;
      m.sun = sl * v;
      // even in shade the sun says where light comes from
      m.src.push({ kind: 'sun', d: sd.clone(), w: sl * (inside ? v * .6 : .35 + .65 * v), real: m.sun, c: sc });
    }
    const fire = cfg.fire || 0, reachK = 1 + fire * .8;
    const near = [];
    for (const e of lights.list) {
      if (!e.vis || e.d.passing || e.d.keep || e.d.glow || e.d.motivate === false || e.d.motive === false) continue;
      const [I, r0] = lights.power(e, L), r = r0 || 15, d = e.pos.distanceTo(p);
      if (d > r * reachK * Math.max(1, scale * .6) || I <= 0) continue;
      const c = [e.l.color.r, e.l.color.g, e.l.color.b];
      const att = 1 / (d ** (e.l.decay || 2) + .35), win = clamp(1 - (d / r) ** 4) ** 2;
      const real = I * att * win / Math.PI;
      const hot = c[1] < c[0] * .15 && c[2] < c[0] * .15;
      // fires motivate from further off than they reach
      const warm = e.flicker > 0 || c[0] > c[2] * 1.8;
      const rr = r * (warm ? reachK : 1) * Math.max(1, scale * .6), w2 = clamp(1 - (d / rr) ** 2);
      let w = I / (d * d + 1.5 * scale * scale) * w2 / Math.PI;
      if (warm) w *= 1 + fire * 2.5;
      if (hot) w *= .25;
      // by day a fire seldom keys a face
      if (!inside && !fire) w *= .15;
      // steady lamps without a visible source mostly fill a room; practicals and windows lead
      else if (!e.flicker && !e.spot) w *= (e.pos.y - p.y) / Math.max(d, .1) > .5 ? .3 : .6;
      if (e.d.motivate > 0) w *= e.d.motivate;
      near.push({ e, d, w, real, c, warm });
    }
    near.sort((x, y) => y.w - x.w);
    near.slice(0, 8).forEach((q, i) => {
      const d = V3().subVectors(q.e.pos, p).normalize();
      let v = 1;
      if (i < 4 && q.d > 1.5) v = .3 + .7 * gi.through(P, [d.x, d.y, d.z], Math.max(0, q.d - 1));
      const real = q.real * mag(q.c);
      if (q.e.on || q.e.w > 0) { m.lamps += real; m.top = Math.max(m.top || 0, real); for (let k = 0; k < 3; k++) m.all[k] += q.c[k] * q.real; }
      m.src.push({ kind: q.e.flicker > 0 ? 'fire' : 'lamp', d, w: q.w * mag(q.c) * v, real, c: q.c, e: q.e, id: q.e.d.id });
    });
    // windows: shafts carry daylight indoors
    if (inside) for (const s of shafts) {
      if (s.base <= 0 || s.light <= 0) continue;
      const ax = _a.subVectors(s.b, s.a), len = ax.length(); if (len < .1) continue; ax.divideScalar(len);
      const t = clamp(_b.subVectors(p, s.a).dot(ax), 0, len), off = _c.copy(s.a).addScaledVector(ax, t).distanceTo(p);
      const r = mix(s.r0, s.r1, t / len), k = s.base * s.light * (L.beam || 1);
      const c = s.fixed ? [s.col.r, s.col.g, s.col.b] : L.sunCol;
      const hit = L.beam > 0 ? k / Math.PI * (1 - smooth(r * .5, r * 1.3, off)) : 0;
      const sp = L.beam > 0 ? k / Math.PI * L.beamSpill / (1 + 2 * (off / (s.r1 * 2.5 + 1)) ** 2) : 0;
      m.lamps += (hit + sp) * mag(c); m.top = Math.max(m.top || 0, (hit + sp) * mag(c)); for (let i = 0; i < 3; i++) m.all[i] += c[i] * (hit + sp);
      const far = 1 - smooth(r, r + 10 * scale, off); if (far <= 0) continue;
      const w = Math.max(k, .8) / Math.PI * mag(c) * far * (.5 + (cfg.window || 0)) * (1 + hit);
      // from the window itself when beside the beam, along the beam when inside it
      const d = V3().subVectors(s.a, p).normalize().lerp(_c.copy(ax).negate(), hit > 0 ? .7 : .3).normalize();
      m.src.push({ kind: 'window', d, w, real: (hit + sp) * mag(c), c: [...c] });
    }
    // at night a camp of many small fires still leads over the moon
    if (fire > 0 && !inside && m.src[0]?.kind === 'sun') {
      let sum = 0, top = 0; for (const s of m.src) if (s.kind === 'fire') { sum += s.w; top = Math.max(top, s.w); }
      if (top > 0) m.src[0].w = Math.min(m.src[0].w, top * mix(1.5, .5, smooth(.05, .15, sum * L.exposure * fire)));
    }
    for (const s of m.src) { m.lean.addScaledVector(s.d, s.w); m.total += s.w; }
    m.best = m.src.reduce((b, s) => (!b || s.w > b.w ? s : b), null);
    const u = U.gUnder.value;
    if (u.x + u.y > 0) { m.under = Math.exp(-Math.max(p.y - u.w, 0) / Math.max(U.gUnder2.value.x, 1)); m.underC = [u.x, u.y, u.z]; }
    // many lamps together count for less than their sum
    m.level = m.sun * .7 + (m.top || 0) * .8 + Math.max(0, m.lamps - (m.top || 0)) * .3 + m.ambL;
    return m;
  }

  // ---------------------------------------------------------------- placement
  function axes(S, cam) {
    const lying = Math.abs(S.up.y) < .55 && !S.long && !S.quad;
    S.axis.copy(lying ? S.up : UP);
    S.toCam.subVectors(cam.position, S.at); S.toCam.addScaledVector(S.axis, -S.toCam.dot(S.axis));
    if (S.toCam.lengthSq() < 1e-6) { cam.getWorldDirection(S.toCam).negate(); S.toCam.addScaledVector(S.axis, -S.toCam.dot(S.axis)); if (S.toCam.lengthSq() < 1e-6) S.toCam.set(0, 0, 1); }
    S.toCam.normalize(); S.right.crossVectors(S.axis, S.toCam).normalize();
  }
  const toward = (S, ang, el, side, out) => out.copy(S.toCam).multiplyScalar(Math.cos(ang * RAD)).addScaledVector(S.right, Math.sin(ang * RAD) * side).multiplyScalar(Math.cos(el * RAD)).addScaledVector(S.axis, Math.sin(el * RAD)).normalize();
  const angleOf = (S, d, side) => Math.atan2(d.dot(S.right) * side, d.dot(S.toCam)) / RAD;
  const elevOf = (S, d) => Math.asin(clamp(d.dot(S.axis), -1, 1)) / RAD;

  function pointOf(v, g, out) {
    if (v == null) return null;
    if (Array.isArray(v)) { if (v.length === 2 && g?.pos) { try { return out.fromArray(g.pos(v)); } catch { return null; } } return out.set(v[0], v[1], v[2]); }
    if (v.isVector3) return out.copy(v);
    if (v.isObject3D) return v.getWorldPosition(out);
    if (typeof v === 'string') {
      const e = lights.list.find(x => x.d.id === v || x.d.name === v); if (e) return e.l.getWorldPosition(out);
      const a = g?.actor?.(v); if (a) return out.fromArray(a.eye);
      if (g?.set?.marks?.[v]) return out.fromArray(g.pos(v));
      return null;
    }
    if (v.eye || v.pos) return out.fromArray(v.eye || v.pos);
    return null;
  }

  function aim(S, cfg) {
    const src = S.src?.borrowed ? null : S.src, turn = angleOf(S, S.fwd, S.side);
    let c = cfg;
    // long faces read best with the key further forward, or the near cheek falls dark
    if ((S.quad || S.long) && cfg.range[1] > cfg.range[0] && cfg.angle < 100) { const k = S.long ? 14 : 6; c = { ...cfg, angle: cfg.angle - k, range: [cfg.range[0] - k * .7, cfg.range[1] - k * 1.3], elevation: cfg.elevation - (S.long ? 6 : 0) }; }
    S.angle = keyAngle(c, src ? Math.abs(angleOf(S, src.d, S.side)) : null, S.quad || S.long ? turn * .4 : turn);
    if (st.n > 1 && cfg.range[1] > cfg.range[0] && cfg.angle < 100) S.angle = Math.min(S.angle, 68);
    S.el = keyElevation(c, src ? elevOf(S, src.d) : null, elevOf(S, S.fwd));
    if (src?.kind === 'from') {
      // a named source is followed closely, within the preset's range when one was given
      const free = !cfg.preset || cfg.preset === 'auto' || cfg.preset === 'candle';
      if (cfg.range[1] > cfg.range[0]) S.angle = clamp(Math.abs(angleOf(S, src.d, S.side)), free ? Math.min(cfg.range[0], 30) : cfg.range[0], free ? Math.max(cfg.range[1], 120) : cfg.range[1]);
      if (free && !cfg.fixedElevation) S.el = clamp(elevOf(S, src.d), -35, 50);
    }
    dirs(S, cfg);
  }
  function dirs(S, cfg) {
    toward(S, S.angle, S.el, S.side, S.dir);
    toward(S, cfg.rimAngle, cfg.rimElevation, S.side * (cfg.rimSide < 0 ? -1 : 1), S.rimDir);
    toward(S, 40, 10, -S.side, S.fillDir);
  }

  function pickSource(S, cfg) {
    let best = null, bw = 0;
    for (const s of S.m.src) {
      const a = angleOf(S, s.d, S.side), el = elevOf(S, s.d);
      if (a < -10 && el < 60) continue;
      const w = s.w * (.45 + .55 * (1 - smooth(20, 100, Math.abs(a - cfg.angle))));
      if (w > bw) { bw = w; best = s; }
    }
    if (best && bw > S.m.total * .08) return best;
    // lit from the other side, the key still borrows the colour of the strongest light
    const t = S.m.best; return t && t.w > 0 ? { ...t, borrowed: true } : null;
  }

  // Level and colours for one subject.
  function tone(S, cfg, lead) {
    const L = R.look, m = S.m;
    const ref = (cfg.level ?? .4) * L.charK / Math.max(.2, L.exposure) * (ctx.rigScale?.() ?? 1);
    const expect = cfg.expect ? cfg.expect / Math.max(.2, L.exposure) : Math.max(.05, m.open * .8);
    let level = keyLevel(ref, m.level, cfg.follow, TUNE.shotLow, TUNE.shotHigh, expect);
    if (lead) level = mix(level, lead.level, .6);
    S.level = level;
    const tint = clamp(cfg.tint), neutral = L.rig > 0 ? L.rigTint : hue(L.sunCol, .5);
    let kc;
    if (cfg.color !== undefined) kc = hueOf(cfg.color);
    else {
      const src = S.src?.c || (mag(m.all) > 1e-5 ? m.all : L.sunCol);
      const fiery = S.src?.kind === 'fire' || S.src?.e?.flicker > 0;
      // flame colours are far redder than the light they seem to throw on skin
      const h = fiery && src[0] > src[2] ? mixHue(hue(src, 1.6), FIRE, TUNE.shotFireGold) : hue(src, TUNE.shotSat);
      kc = mixHue(neutral, h, fiery ? Math.max(tint, .85) : tint);
      if (cfg.warm && (cfg.always || S.src?.kind !== 'fire')) kc = mixHue(kc, hueOf(cfg.warm), cfg.warmK ?? .5);
      if (lead && S.src === lead.src) kc = lead.kc;
    }
    S.kc = kc;
    S.skin = skinGain(skinOf(S.fig), kc, cfg.even ?? TUNE.shotEven);
    if (S.quad) S.skin *= TUNE.shotQuad;
    if (cfg.fillColor !== undefined) S.fc = hueOf(cfg.fillColor);
    else S.fc = mixHue(kc, hue(m.amb, 1.2), .65);
    if (cfg.rimColor !== undefined) S.rc = hueOf(cfg.rimColor);
    else {
      let back = null, bw = 0;
      for (const s of m.src) { if (s === S.src) continue; const w = s.w * smooth(.2, .8, s.d.dot(S.rimDir)); if (w > bw) { bw = w; back = s; } }
      // with a fire for key the moon rims, and the other way round
      if (!back && cfg.fire) back = m.src.find(s => s !== S.src && (S.src?.kind === 'fire' ? s.kind === 'sun' : s.kind === 'fire')) || null;
      S.rc = back ? mixHue(hue(L.rim, 1), back.kind === 'fire' ? mixHue(hue(back.c, 1.6), FIRE, .5) : hue(back.c, 1.4), .8) : cfg.glow && m.underC ? mixHue(hue(L.rim, 1), hue(m.underC, 1.6), .5 * clamp(m.under * 2)) : mixHue(hue(L.rim, 1), hue(amb.sky, 1.2), .4);
    }
    S.flick = cfg.flicker ?? (S.src?.kind === 'fire' || S.src?.e?.flicker ? TUNE.shotFlicker : 0);
    S.under = cfg.glow && m.underC ? hue(m.underC, 1.8).map(v => v * cfg.glow * clamp(m.under * 1.8) * level * .5) : [0, 0, 0];

    const keep = clamp(cfg.keep, 0, 1.5), cap = level * TUNE.shotKeepMax;
    S.keepL = keep; S.keepS = cfg.keepSun ?? keep;
    if (!cfg.fixedKeep) {
      if (m.lamps * S.keepL > cap) S.keepL = cap / m.lamps;
      if (cfg.keepSun === undefined && m.sun * S.keepS > cap) S.keepS = cap / m.sun;
    }
    const B = balanceFill(Math.max(0, cfg.fill) * level * (S.long ? 1.5 : 1), m.ambL, cfg.keepAmbient ?? (cfg.fixedKeep ? keep : Math.max(keep, .5)), !!cfg.fixedKeep || cfg.keepAmbient !== undefined);
    S.keepA = B.keep; S.add = B.add;
  }

  // ---------------------------------------------------------------- choosing for a new shot
  function choose(f, cfg, cam, shot) {
    const g = f.g, named = shot.subjects || [];
    const tan = 2 * Math.tan(cam.fov * RAD / 2), list = [];
    for (const c of cands) {
      const depth = c.at.distanceTo(cam.position); if (depth < c.hs * .5 || depth > 60 + c.hs * 20) continue;
      _n.copy(c.at).project(cam);
      const rank = named.indexOf(c.a), lim = rank >= 0 ? 1.3 : 1.05;
      if (_n.z > 1 || Math.abs(_n.x) > lim || Math.abs(_n.y) > lim + .2) continue;
      const facing = c.fwd.dot(_a.subVectors(cam.position, c.at).normalize());
      list.push({ c, depth, facing, x: _n.x, y: _n.y, rank, heads: depth * tan / c.hs, s: subjectScore({ x: _n.x, y: _n.y, depth, focus: f.focus, facing, rank, speaking: g?.line?.by === c.a, hero: g?.player === c.a, was: st.prev === c.fig }) });
    }
    list.sort((a, b) => a.s - b.s);
    let first = cfg.subject !== undefined ? [].concat(cfg.subject).map(w => find(w, g)).filter(Boolean) : [];
    if (!first.length && shot.mode === 'follow') { const c = find(named[0] || g?.player, g); if (c) first = [c]; }
    if (!first.length && g?.cam?.lit?.subject?.length && shot.mode !== 'lens') first = named.map(w => find(w, g)).filter(Boolean);
    if (!first.length && shot.mode === 'lens' && named.length) first = named.map(w => find(w, g)).filter(Boolean);
    const exact = first.length > 0;
    if (!exact) { if (!list.length) return false; first = [list[0].c]; }
    const lead = first[0], depth = lead.at.distanceTo(cam.position);
    const chosen = [...new Set(first)].slice(0, SHOT_N);
    if (cfg.with) for (const w of [].concat(cfg.with)) { const c = find(w, g); if (c && !chosen.includes(c) && chosen.length < SHOT_N) chosen.push(c); }
    else if (cfg.second > 0 && shot.mode !== 'follow') for (const e of list) {
      if (chosen.length >= SHOT_N) break; if (e.c === lead) continue;
      const big = Math.max(e.c.hs, lead.hs), gap = e.c.at.distanceTo(lead.at);
      if (e.rank >= 0 && e.facing > -.5 || (Math.abs(e.x) < .95 && Math.abs(e.y) < .95 && e.facing > -.3 && e.depth > depth * .6 && (gap < big * 12 || Math.abs(e.depth - depth) < depth * .5) && e.heads < cfg.wide[1])) chosen.push(e.c);
    }
    st.n = chosen.length; st.prev = lead.fig;
    const lock = cfg.lock === 'world' || cfg.lock === true || (cfg.lock === undefined && shot.kind === 'orbit');
    const from = pointOf(cfg.from, g, V3());
    chosen.forEach((c, i) => {
      const S = slots[i]; S.a = c.a; S.fig = c.fig; facePose(c.a, c.fig, S); axes(S, cam); S.locked = lock;
      S.m = measure(S.at, cfg, S.hs); S.goal = undefined;
      const turn = S.fwd.dot(S.right), x = _n.copy(S.at).project(cam).x;
      // the strongest single source counts for more than the sum of many weak ones
      const top = S.m.best, tl = top ? clamp(top.d.dot(S.right) * 2, -1, 1) * Math.min(1, top.w / Math.max(S.m.total, 1e-5) * 2) : 0;
      let lean = clamp(S.m.lean.dot(S.right) / Math.max(S.m.total, 1e-5) + tl * .5, -1, 1) * (cfg.motivate > 0 ? 1 : 0);
      S.src = null;
      if (from) { const d = V3().subVectors(from, S.at).normalize(); const q = S.m.src.find(s => s.d.dot(d) > .9); S.src = { kind: 'from', d, w: 1, c: q?.c || null, e: q?.e }; lean = Math.sign(d.dot(S.right)) * 3; }
      const A = i ? slots[0] : null;
      if (!A) {
        // a long head seen from the side takes its key on the cheek the lens sees
        const t = S.quad || S.long ? (Math.abs(turn) > .4 ? -turn * 1.6 : turn * .5) : turn;
        S.side = chooseSide(cfg.side, lean, t, x, g?.gen === st.gen && st.g === g ? st.was : 1); st.was = S.side; st.gen = g?.gen; st.g = g;
      }
      else if (cfg.side !== undefined || from) S.side = chooseSide(cfg.side, lean, turn, x, A.side);
      else {
        // two faces turned to each other are cross lit, each from the side it looks toward
        const apart = Math.abs(turn) > .35 && Math.sign(turn) !== A.side && S.fwd.dot(A.fwd) < .2;
        S.side = apart && cfg.cross !== false ? Math.sign(turn) : A.side;
      }
      if (!S.src && cfg.motivate > 0) S.src = A && S.side === A.side && A.src && S.at.distanceTo(A.at) < 4 ? (S.m.src.find(s => s.kind === A.src.kind && s.e === A.src.e) || pickSource(S, cfg)) : pickSource(S, cfg);
      if (A && S.side !== A.side && (!S.src || S.src.borrowed) && A.src) S.src = { ...A.src, d: A.src.d, borrowed: true };
      aim(S, cfg);
      if (A && S.side !== A.side && cfg.range[1] > cfg.range[0] && !from) { S.angle = clamp(S.src?.borrowed ? A.angle : S.angle, 45, 65); S.el = S.src?.borrowed ? A.el : S.el; S.cross = true; dirs(S, cfg); } else S.cross = false;
      tone(S, cfg, A);
      S.share = i ? cfg.second * (S.cross ? 1.3 : 1) : 1;
    });
    return true;
  }

  // ---------------------------------------------------------------- per-material slot
  const owner = new WeakMap();
  function claim(fig, slot) {
    fig.root.traverse(o => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        const s = m && STATE.get(m); if (!s?.defs?.GFX_CHAR) continue;
        let u = s.uniforms.gSlot;
        if (!u) { u = s.uniforms.gSlot = { value: 0 }; const live = R.renderer.properties.get(m).uniforms; if (live) live.gSlot = u; }
        const was = owner.get(u);
        if (was === undefined) owner.set(u, fig); else if (was !== fig && was !== null) owner.set(u, null);
        u.value = owner.get(u) === null ? -1 : slot;
        if (slot) owned.set(u, slot);
      }
    });
  }
  const release = () => { for (const u of owned.keys()) u.value = owner.get(u) === null ? -1 : 0; owned.clear(); };

  // ---------------------------------------------------------------- key shadows
  let rt = null, size = 0;
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true; U.gShotMap.value = blank;
  const scam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10), depthMat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const hidden = [], swapped = [], kids = [];
  function freeShadow() { if (rt) { rt.depthTexture.dispose(); rt.dispose(); rt = null; } U.gShotMap.value = blank; }

  function drawShadows(cfg, cam) {
    const lvl = R.q.level, tiles = lvl >= 3 ? 2 : lvl >= 2 ? 1 : 0;
    for (let i = 0; i < st.n; i++) slots[i].tile = -1;
    if (!tiles || !(cfg.shadow > 0) || !TUNE.on.shotShadow) return;
    const want = lvl >= 4 ? 2048 : lvl >= 3 ? 1024 : 512;
    if (want !== size || !rt) {
      freeShadow(); size = want;
      const dt = new THREE.DepthTexture(size * 2, size, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
      rt = new THREE.WebGLRenderTarget(size * 2, size, { depthTexture: dt, depthBuffer: true, format: THREE.RedFormat });
    }
    const r = R.renderer, scene = R.scene, prev = r.getRenderTarget(), auto = r.autoClear, all = scene.children, sm = r.shadowMap.needsUpdate;
    r.shadowMap.needsUpdate = false;
    rt.scissorTest = false; rt.viewport.set(0, 0, size * 2, size); r.setRenderTarget(rt); r.clear(false, true, false);
    r.autoClear = false;
    const tan = 2 * Math.tan(cam.fov * RAD / 2);
    let t = 0;
    for (let i = 0; i < st.n && t < tiles; i++) {
      const S = slots[i], span = S.at.distanceTo(cam.position) * tan;
      const rad = clamp(span * .62, S.hs * 1.3, S.hs * (S.long ? 2.6 : 4.2));
      _c.copy(S.at).lerp(S.tail, clamp((rad - S.hs) / Math.max(S.at.distanceTo(S.tail), 1e-3) * .6, 0, .7));
      const back = rad * 3 + S.hs * 2;
      Object.assign(scam, { left: -rad, right: rad, top: rad, bottom: -rad, near: rad * .2, far: back + rad * 2 });
      scam.updateProjectionMatrix();
      scam.position.copy(_c).addScaledVector(S.dir, back); scam.up.set(0, 1, 0); if (Math.abs(S.dir.y) > .98) scam.up.set(0, 0, 1);
      scam.lookAt(_c); scam.updateMatrixWorld(true);
      kids.length = 0; kids.push(S.fig.root);
      // someone close by on the same side of the light may shade this face
      for (let j = 0; j < st.n; j++) if (j !== i && slots[j].side === S.side && slots[j].at.distanceTo(S.at) < rad * 1.5) kids.push(slots[j].fig.root);
      for (const k of new Set(kids)) k.traverseVisible(o => {
        if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!o.isMesh || !o.castShadow || !m || m.transparent || o.userData.noShotShadow) { hidden.push(o); return; }
        swapped.push(o, o.material, o.frustumCulled); o.material = o.customDepthMaterial || depthMat; o.frustumCulled = false;
      });
      for (const o of hidden) o.visible = false;
      rt.viewport.set(t * size, 0, size, size); rt.scissor.set(t * size, 0, size, size); rt.scissorTest = true;
      r.setRenderTarget(rt);
      scene.children = kids;
      try { r.render(scene, scam); } finally {
        scene.children = all;
        for (const o of hidden) o.visible = true; hidden.length = 0;
        for (let q = 0; q < swapped.length; q += 3) { swapped[q].material = swapped[q + 1]; swapped[q].frustumCulled = swapped[q + 2]; }
        swapped.length = 0;
      }
      U.gShotM.value[t].multiplyMatrices(bias, scam.projectionMatrix).multiply(scam.matrixWorldInverse);
      const depth = scam.far - scam.near, texel = 2 * rad / size, soft = S.hs * TUNE.shotSoft * clamp(cfg.soft, .2, 3);
      U.gShotK.value[t].set((texel * 1.5 + S.hs * .01) / depth, Math.max(soft * (S.long ? 1.6 : 1), texel * 1.5) / (2 * rad), texel * 2 + soft * .25, clamp(cfg.shadow) * (S.long ? .75 : 1));
      S.tile = t++;
    }
    rt.scissorTest = false; rt.viewport.set(0, 0, size * 2, size);
    r.autoClear = auto; r.setRenderTarget(prev); r.shadowMap.needsUpdate = sm;
    U.gShotMap.value = rt.depthTexture;
  }

  // ---------------------------------------------------------------- everyone else
  function ambientKey(focus, dt, cut) {
    general.t -= dt;
    if (cut || general.t <= 0) {
      general.t = .5;
      const L = R.look, cfg = shotBase(L.id), m = measure(focus, cfg, .4);
      const d = general.want.set(0, 0, 0);
      for (const s of m.src) d.addScaledVector(s.d, s.w);
      general.fire = 0;
      if (L.charFire > 0) {
        let sum = 0; _a.set(0, 0, 0);
        for (const e of lights.list) {
          if (!e.vis || !(e.flicker > 0) || e.d.passing || e.d.glow || e.l.color.r < e.l.color.b * 1.8) continue;
          const dd = e.pos.distanceTo(focus); if (dd > 16) continue;
          const w = lights.power(e, L)[0] / (dd * dd + 9) * (1 - smooth(10, 16, dd));
          sum += w; _a.addScaledVector(_b.subVectors(e.pos, focus).normalize(), w);
        }
        if (sum > 0) { general.fire = L.charFire * smooth(.02, .5, sum) * TUNE.charFire / Math.max(.3, L.exposure); _a.y = Math.max(_a.y, 0) * .5 + sum * .15; general.fwant.copy(_a).normalize(); }
      }
      if (d.lengthSq() < 1e-10) d.copy(R.lightDir);
      d.normalize();
      // never straight down or from underfoot
      const el = clamp(Math.asin(clamp(d.y, -1, 1)), .35, .85);
      if (Math.hypot(d.x, d.z) < .05) { d.x = R.lightDir.x; d.z = R.lightDir.z; }
      const h2 = Math.hypot(d.x, d.z) || 1;
      d.set(d.x / h2 * Math.cos(el), Math.sin(el), d.z / h2 * Math.cos(el));
    }
    if (cut) general.dir.copy(general.want); else general.dir.lerp(general.want, 1 - Math.exp(-dt * 1.5)).normalize();
    U.gKey.value.set(general.dir.x, general.dir.y, general.dir.z, U.gKey.value.w);
    const kf = cut ? 1 : 1 - Math.exp(-dt * 2);
    general.fireNow += (general.fire - general.fireNow) * kf; general.fdir.lerp(general.fwant, kf).normalize();
    U.gFire.value.set(general.fdir.x, general.fdir.y, general.fdir.z, TUNE.on.rim && general.fireNow > 1e-3 ? general.fireNow : 0);
  }

  function off() {
    release(); U.gShot.value.x = 0; U.gShot.value.y = 0; U.gShot.value.z = 0;
    info.on = false; info.strength = 0; info.subject = null; info.with = []; info.shadow = false;
  }

  const api = {
    info, slots, state: st, measure,
    set(desc) { standing = desc ?? undefined; standG = undefined; st.again = true; return api; },
    // Called when a figure's materials are tagged.
    adopt(fig) { claim(fig, 0); for (let i = 0; i < st.n; i++) if (slots[i].fig === fig && st.k > 0) claim(fig, i + 1); },
    clear() { off(); st.g = null; st.k = 0; st.n = 0; st.fresh = true; st.prev = null; for (const S of slots) S.a = S.fig = S.m = S.src = null; cands.length = 0; pool.length = 0; kept.length = 0; frameT = 0; general.t = 0; general.fire = general.fireNow = 0; U.gFire.value.w = 0; },
    dispose() { api.clear(); freeShadow(); depthMat.dispose(); },
    get active() { return st.k > 0 && info.on ? slots[0] : null; },
    // The few people who fill most of the frame, lit by the rig or not: [{ at, tail, r, hs, w }].
    framed(f, cut, dt) {
      const cam = R.camera, tan = 2 * Math.tan(cam.fov * RAD / 2);
      frameT -= dt;
      if (cut || frameT <= 0) {
        frameT = .3; gather(f);
        const lit = st.k > 0 && info.on ? slots.slice(0, st.n).map(s => s.fig) : [];
        const pick = [];
        for (const c of cands) {
          const heads = c.at.distanceTo(cam.position) * tan / c.hs; if (heads > 24) continue;
          _n.copy(c.at).project(cam); if (_n.z > 1 || Math.abs(_n.x) > 1.2 || Math.abs(_n.y) > 1.4) continue;
          pick.push({ c, s: heads * (lit.includes(c.fig) ? .5 : 1) * (c.a === f.g?.player ? .8 : 1) * (kept.some(k => k.fig === c.fig) ? .8 : 1) });
        }
        pick.sort((a, b) => a.s - b.s);
        const next = pick.slice(0, 3).map(({ c }) => { const k = kept.find(q => q.fig === c.fig) || { ...pose(), fig: c.fig, a: c.a, w: 0 }; k.a = c.a; return k; });
        kept.length = 0; kept.push(...next);
      }
      for (const k of kept) {
        facePose(k.a, k.fig, k);
        const want = k.fig.root.visible && !k.fig.dead ? 1 - smooth(14, 24, k.at.distanceTo(cam.position) * tan / k.hs) : 0;
        k.w = cut ? want : k.w + (want - k.w) * (1 - Math.exp(-dt * 4));
      }
      return kept;
    },

    update(f, dt, cut, focus, envDesc, kit) {
      const g = f.g, cam = R.camera, L = R.look;
      if (envDesc === undefined && kit !== undefined) { if (kit !== st.kit) { st.kit = kit; st.kitDesc = fromStandIn(kit); } envDesc = st.kitDesc; }
      ambientKey(focus, dt, cut);
      if (standing !== undefined) {
        if (standG === undefined) { standG = g; standGen = g?.gen; }
        else if ((standG !== g || g?.gen !== standGen) && !standing?.hold) standing = undefined;
      }
      const shot = f.shot || (standing !== undefined ? { mode: 'lens', subjects: [], take: 0, cine: true } : null);
      api.grade = null;
      if (!shot || !TUNE.on.shotLight || R.q.level < 1) { if (st.k > 0 || info.on) off(); st.k = 0; st.fresh = true; return info; }
      const own = shot.light, scene = g?.cam?.sceneLight;
      const base = shotBase(L.id);
      if (L.rig === 0 && envDesc === undefined && ctx.rigOff?.()) base.off = true;
      let cfg = mergeShot(base, envDesc, standing, scene !== own ? scene : undefined, own);
      if (Array.isArray(cfg.zones)) {
        const p = g?.cam?.look || focus.toArray();
        for (const z of cfg.zones) { const b = z?.box; if (b && p[0] >= b[0] && p[1] >= b[1] && p[2] >= b[2] && p[0] <= b[3] && p[1] <= b[4] && p[2] <= b[5]) { cfg = mergeShot(cfg, z.light ?? { ...z, box: undefined }); break; } }
      }
      api.grade = cfg.grade ?? null;
      const asked = (saysLight(own) && own !== scene) || saysLight(standing) || (saysLight(scene) && shot.mode !== 'follow' && shot.mode !== 'drive');
      const share = cfg.off ? 0 : modeShare(cfg, shot, asked);
      const desc = own ?? standing ?? envDesc;
      const isCut = cut || st.fresh || shot.take !== st.take && !g?.cam?.blendNow;
      const changed = desc !== st.desc || st.again || shot.take !== st.take || shot.mode !== st.mode;
      st.take = shot.take; st.mode = shot.mode; st.desc = desc; st.again = false; st.fresh = false;
      const rate = 1 - Math.exp(-dt / Math.max(.02, cfg.fade ?? TUNE.shotFadeSec));
      if (share <= 0) {
        st.k = isCut || !st.n ? 0 : st.k - st.k * rate;
        if (st.k < .02) { if (info.on) off(); st.k = 0; st.n = 0; return info; }
        cfg = st.cfg;
      } else {
        st.age += dt;
        const lost = st.n && (slots[0].fig.dead || !slots[0].fig.root.visible || !slots[0].fig.root.parent);
        if (isCut || changed || lost || (!st.n && st.age > .4)) {
          gather(f);
          const had = st.n ? slots[0].fig : null;
          st.age = 0;
          if (!choose(f, cfg, cam, shot)) { if (info.on) off(); st.k = 0; st.n = 0; return info; }
          if (had && had !== slots[0].fig && !isCut) st.k *= .5;
          release(); for (let i = 0; i < st.n; i++) claim(slots[i].fig, i + 1);
          st.remeasure = 1;
        }
        if (!st.n) return info;
        st.cfg = cfg;
      }
      const A = slots[0];
      for (let i = 0; i < st.n; i++) { const S = slots[i]; facePose(S.a, S.fig, S); axes(S, cam); }
      const tan = 2 * Math.tan(cam.fov * RAD / 2);
      let heads = A.at.distanceTo(cam.position) * tan / A.hs;
      if (st.n > 1) heads *= .8;
      let want = clamp(cfg.strength) * share;
      if (!(asked && cfg.wide === base.wide)) want *= framing(heads, cfg.wide);
      if (share > 0) st.k = isCut || (changed && !dt) ? want : st.k + (want - st.k) * rate;
      if (st.k < .01) { if (want < .01) st.k = 0; if (info.on) off(); return info; }
      if (!owned.size) for (let i = 0; i < st.n; i++) claim(slots[i].fig, i + 1);

      st.remeasure -= dt;
      const again = st.remeasure <= 0 && share > 0; if (again) st.remeasure = .5;
      const gain = 2 ** (cfg.ev || 0), D = U.gShotS.value;
      for (let i = 0; i < st.n; i++) {
        const S = slots[i];
        if (!S.locked) {
          if ((st.age < TUNE.shotSettleSec || cfg.track === true) && !S.cross) aim(S, cfg); else dirs(S, cfg);
        }
        if (again && !S.locked) {
          const was = S.level; S.m = measure(S.at, cfg, S.hs); tone(S, cfg, i ? A : null); S.goal = S.level; S.level = was;
        }
        if (S.goal !== undefined) { if (isCut || changed) S.goal = undefined; else S.level += (S.goal - S.level) * (1 - Math.exp(-dt * 2)); }
      }
      if (!(f.hold && rt)) drawShadows(cfg, cam);
      for (let i = 0; i < st.n; i++) {
        const S = slots[i], o = i * SHOT_W, put = (k, v, w) => D[o + k].set(v.x ?? v[0], v.y ?? v[1], v.z ?? v[2], w), col = (k, c, s, w) => D[o + k].set(c[0] * s, c[1] * s, c[2] * s, w);
        const fl = S.flick && TUNE.on.flicker ? 1 + flick(R.time + i) * .08 * S.flick * (.3 + .7 * (R.settings.flash ?? 1)) : 1;
        const lvl = S.level * gain * S.share * S.skin;
        // the further round the key sits the less of it the lens sees
        const off = Math.acos(clamp(S.dir.dot(_a.subVectors(cam.position, S.at).normalize().lerp(S.fwd, .5).normalize()), -1, 1));
        const round = clamp((.8 / Math.max(.3, Math.cos(off) * .8 + .2)) ** .7, .9, 1 + TUNE.shotRound);
        const key = Math.max(0, cfg.key) * lvl * round * fl;
        const live = S.fig.root.visible && !S.fig.dead ? 1 : 0;
        put(0, S.at, S.hs); put(1, S.tail, S.r);
        put(2, S.dir, S.hs * TUNE.shotReach * Math.max(.2, cfg.reach) * (S.long ? 1.3 : 1) * (1 + smooth(4, 10, heads) * .8));
        col(3, S.kc, key * Math.PI, S.tile);
        const soft = clamp(cfg.soft, .2, 3);
        put(4, S.fillDir, clamp(TUNE.shotWrap * soft, 0, .7));
        col(5, S.fc, S.add * gain * S.share * Math.PI * (1 + (fl - 1) * .5), S.keepL);
        put(6, S.rimDir, S.keepS);
        col(7, S.rc, Math.max(0, cfg.rim) * lvl * TUNE.shotRim, S.keepA);
        D[o + 8].set(cfg.specular, clamp(.4 + cfg.keep * .8, 0, 1), clamp(TUNE.shotForm / soft, 0, 1) * (S.long ? .6 : 1), Math.max(S.level * gain * TUNE.shotKnee, .02));
        D[o + 9].set(S.under[0] * Math.PI * gain, S.under[1] * Math.PI * gain, S.under[2] * Math.PI * gain, live);
        if (!i) Object.assign(info, { key: key * L.exposure, fill: cfg.fill * lvl * L.exposure, rim: cfg.rim * lvl * TUNE.shotRim * L.exposure });
      }
      let np = 0; for (const l of lights.passing) { if (np >= 3) break; U.gShotP.value[np++].set(l.position.x, l.position.y, l.position.z, 1); }
      U.gShot.value.set(st.k, st.n, np, cfg.flat ?? (cfg.expect ? TUNE.shotFlatDim : TUNE.shotFlat));
      Object.assign(info, { on: true, strength: st.k, subject: A.a?.id ?? null, with: slots.slice(1, st.n).map(s => s.a?.id), side: A.side, angle: A.angle, elevation: A.el, source: A.src ? A.src.id || A.src.kind : null, color: A.kc, shadow: A.tile >= 0, preset: cfg.preset || 'auto', measured: A.m.level, keep: [A.keepL, A.keepS, A.keepA] });
      return info;
    },
  };
  return api;
}
