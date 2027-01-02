// Light on characters. In a staged shot the rig finds the subject, turns the scene's own light down on
// them and keys them from the side the set's light comes from, with a controlled fill and one rim.
// In play it shapes the fill every character gets. See README.md, "Shot lighting".
import * as THREE from '../vendor/three.module.min.js';
import { RIG, RIG_N, RIG_U, rigProbe } from './rig.js';
import { fullscreen, pass } from './glsl.js';
import { rgb } from './looks.js';
import { SHOT_TUNE, shotBase, mergeShot, saysLight, framing, subjectScore, chooseSide, keyAngle, keyElevation, keyLevel, balanceFill, shadowFit, lum, hue, keyHue } from './shotplan.js';

const RAD = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V3 = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const _a = V3(), _b = V3(), _c = V3(), _n = V3(), _q = new THREE.Quaternion();
const arr = c => [c.r, c.g, c.b];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Where a figure's face is and which way it points.
function facePose(fig, a, p, f, u) {
  const root = fig.root; root.updateWorldMatrix(true, false);
  const head = fig.bones?.head;
  let placed = false;
  if (fig.facePoint && fig.mesh !== null) {
    try { const q = fig.facePoint(); if (q && Number.isFinite(q[1])) { p.set(q[0], q[1], q[2]); root.localToWorld(p); placed = true; } } catch { /* fall back */ }
  }
  if (!placed) { if (a?.eye) p.fromArray(a.eye); else { p.setFromMatrixPosition(root.matrixWorld); p.y += (fig.height || 1.8) * 0.9; } }
  if (head?.isObject3D) {
    head.updateWorldMatrix(true, false);
    f.set(0, 0, 1).transformDirection(head.matrixWorld); u.set(0, 1, 0).transformDirection(head.matrixWorld);
  } else { root.getWorldQuaternion(_q); f.set(0, 0, 1).applyQuaternion(_q); u.set(0, 1, 0).applyQuaternion(_q); }
  return p;
}

export function createShotLight(R, ctx) {
  const { lights, active, sun, lightDir, flicker, drawShadows } = ctx;
  const U = RIG_U.uRig.value, row = (k, i = 0) => U[RIG[k] + i];
  const info = { on: false, strength: 0, subject: null, others: [], side: 1, angle: 0, elevation: 0, key: 0, fill: 0, rim: 0, keep: 1, level: 0, dir: [0, 0, 1], color: [1, 1, 1], source: null, sun: false, shadow: false, preset: 'auto' };
  const S = { k: 0, subs: [], side: 1, was: 1, angle: 60, el: 28, cuts: -1, mode: '', key: '', cfg: null, at: V3(), fwd: V3(), up: V3(), axis: V3(), toCam: V3(), right: V3(), dir: V3(), rimDir: V3(), fillDir: V3(), src: null, m: null, again: true, age: 0, prev: null, fixed: false, camAt: V3(), camDir: V3() };
  let standing = null, standG, standGen, standHold = false;
  const cands = [], pool = [];
  let playSide = 1; const playDir = new THREE.Vector3(0, 1, 0), playRim = new THREE.Vector3(0, 1, 0); let playFresh = true;

  // A shadow map of its own for the main subject.
  const lamp = new THREE.DirectionalLight(0xffffff, 0); lamp.castShadow = true;
  const casters = { visible: true, isMesh: false, layers: new THREE.Layers(), children: [], traverse() {} };
  let shadowOn = false, live = false;
  const turned = [], turn = m => { if (m && m.shadowSide === null && m.side === THREE.FrontSide) { m.shadowSide = THREE.DoubleSide; turned.push(m); } };
  const flipped = [];
  const bothSides = o => {
    if (!o.isMesh || !o.visible) return;
    const own = o.userData.faceShadow;
    if (own !== undefined && !!own !== o.castShadow) { o.castShadow = !!own; flipped.push(o); }
    if (o.castShadow) { if (Array.isArray(o.material)) o.material.forEach(turn); else turn(o.material); }
  };
  const probeRT = new THREE.WebGLRenderTarget(RIG_N, 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const probeU = { uRig: RIG_U.uRig, uRigM: RIG_U.uRigM, tRigS: RIG_U.tRigS, tSun: { value: null }, uSunM: { value: sun.shadow.matrix }, uOn: { value: 0 } };
  const probes = [pass(rigProbe(false), probeU), pass(rigProbe(true), probeU)];
  const draw = fullscreen(R.renderer);
  RIG_U.tRigV.value = probeRT.texture;

  function off() {
    for (let i = 0; i < RIG_N; i++) row('P', i).w = 0;
    info.on = false; info.strength = 0; info.subject = null; info.others = []; info.shadow = false; shadowOn = false; live = false; S.k = 0;
  }

  function gather(f) {
    cands.length = 0; let n = 0;
    if (!f.figs) return cands;
    for (const [a, e] of f.figs) {
      const fig = e?.fig;
      if (!fig?.root?.visible || !fig.root.parent || fig.disposed || a.visible === false || a.removed) continue;
      const c = pool[n] ||= { p: V3(), f: V3(), u: V3() }; n++;
      c.a = a; c.fig = fig; c.size = clamp(a.frame || 1, 0.25, 5); facePose(fig, a, c.p, c.f, c.u); cands.push(c);
    }
    return cands;
  }
  const find = (who, g) => {
    if (!who) return null;
    const a = typeof who === 'string' ? g?.actor?.(who) : who;
    return cands.find(c => c.a === a || c.fig === a || c.fig.root === a) || null;
  };

  // Light arriving at p from the set, in radiance.
  function measure(p, L, g) {
    const k = L.ambient * (0.5 + 0.2 * L.interior) * 1.6;
    const amb = mul(mix(L.amb, L.ambGround, 0.3), k);
    const m = { amb, lamps: 0, lampC: [0, 0, 0], sun: 0, sunC: [0, 0, 0], src: [], lean: V3() };
    const inside = L.interior > 0.5;
    if (sun.intensity > 0.05) {
      let vis = 1;
      if (sun.shadow.intensity > 0) {
        let hit = null; try { hit = g?.world?.raycast?.(p.toArray(), lightDir.toArray(), 60, 'cam'); } catch { /* no world */ }
        if (hit) vis = 1 - sun.shadow.intensity; else if (inside) vis = 1 - sun.shadow.intensity * 0.6;
      }
      m.sunC = mul(arr(sun.color), sun.intensity / Math.PI); m.sun = lum(m.sunC); m.sunVis = vis;
      m.src.push({ d: lightDir.clone(), w: m.sun * Math.max(vis, inside ? 0.5 : 0.35), c: m.sunC, name: 'sun', sun: true });
    }
    for (const l of active) {
      if (l.flash || l.keep || !(l.intensity > 0)) continue;
      const d = _a.subVectors(l.position, p), len = d.length();
      if (len > l.distance || len < 0.05) continue;
      d.divideScalar(len);
      let win = clamp(1 - (len / l.distance) ** 4, 0, 1); win = (win * win) / Math.max(Math.max(len, 0.05) ** l.decay, 0.08);
      let att = win;
      if (l.isSpotLight) {
        _b.subVectors(l.target.position, l.position).normalize(); const co = Math.cos(Math.min(1.5, l.angle));
        att *= smooth(co, co + (1 - co) * 0.45, -d.dot(_b));
      }
      const I = (l.intensity * (l.fixed ? 1 : 1 + ((L.lamps ?? 1) - 1) * 0.5)) / Math.PI, c = mul(arr(l.color), I), w = lum(c) * att;
      m.lamps += w; for (let i = 0; i < 3; i++) m.lampC[i] += c[i] * att;
      const near = Math.max(w, l.isSpotLight ? lum(c) * win * 0.2 : 0);
      if (near > 1e-4) m.src.push({ d: d.clone(), w: near, c, name: l.name || 'lamp', l });
    }
    for (const s of m.src) m.lean.addScaledVector(s.d, s.w);
    m.total = m.src.reduce((s, x) => s + x.w, 0) + lum(amb) * 0.5;
    return m;
  }

  function axes(cam) {
    S.axis.copy(UP);
    S.toCam.subVectors(cam.position, S.at); S.toCam.addScaledVector(S.axis, -S.toCam.dot(S.axis));
    if (S.toCam.lengthSq() < 1e-4) { cam.getWorldDirection(S.toCam).negate(); S.toCam.addScaledVector(S.axis, -S.toCam.dot(S.axis)); if (S.toCam.lengthSq() < 1e-4) S.toCam.set(0, 0, 1); }
    S.toCam.normalize(); S.right.crossVectors(S.axis, S.toCam).normalize();
  }
  const toward = (ang, el, side, out) => out.copy(S.toCam).multiplyScalar(Math.cos(ang * RAD)).addScaledVector(S.right, Math.sin(ang * RAD) * side).multiplyScalar(Math.cos(el * RAD)).addScaledVector(S.axis, Math.sin(el * RAD)).normalize();
  const angleOf = (d, side) => Math.atan2(d.dot(S.right) * side, d.dot(S.toCam)) / RAD;
  const elevOf = d => Math.asin(clamp(d.dot(S.axis), -1, 1)) / RAD;

  function pointOf(v, g, out) {
    if (v == null) return null;
    if (v === 'sun') return out.copy(S.at).addScaledVector(lightDir, 50);
    if (Array.isArray(v) && v.length >= 3) return out.set(v[0], v[1], v[2]);
    if (Array.isArray(v) && v.length === 2 && g?.where) return out.fromArray(g.where(v).pos);
    if (v.isVector3) return out.copy(v);
    if (v.isObject3D) return v.getWorldPosition(out);
    if (v.isLight && v.position) return out.copy(v.position);
    if (typeof v === 'string') {
      for (const l of lights) if (l.name === v) return out.copy(l.position);
      const a = g?.actor?.(v); if (a) return out.fromArray(a.eye);
      if (!g?.setDef?.marks?.[v] && !g?.props?.get?.(v)) return null;
    } else if (v.eye) return out.fromArray(v.eye);
    else if (!v.pos) return null;
    try { return out.fromArray(g.where(v).pos); } catch { return v.pos ? out.fromArray(v.pos) : null; }
  }

  const asked0 = f => saysLight(f.shot?.light ?? null);
  const sub = (c, share) => ({ a: c.a, fig: c.fig, size: c.size, share, p: c.p.clone(), f: c.f.clone(), u: c.u.clone(), dir: V3(), side: 1 });
  const alive = s => s.fixed || (s.fig.root.visible && s.fig.root.parent && !s.fig.disposed && !s.a.removed);

  function choose(f, cfg, cam, play) {
    const g = f.g, shot = f.shot || {};
    S.subs = []; S.cfg = cfg; S.age = 0; S.fixed = false; S.g = g; S.fit = 0;
    if (f.capture) { S.prev = null; S.was = 1; }
    const span = 2 * Math.tan((cam.fov * RAD) / 2), focus = f.focus > 0 ? f.focus : shot.look ? _a.fromArray(shot.look).distanceTo(cam.position) : 0;
    if (cfg.at && pointOf(cfg.at, g, S.at)) {
      S.fixed = true; S.fwd.subVectors(cam.position, S.at).normalize(); S.up.copy(UP);
      const size = cfg.size || 1;
      S.subs.push({ fixed: true, size, share: 1, p: S.at.clone(), f: S.fwd.clone(), u: UP.clone(), dir: V3(), side: 1, root: S.at.clone().setY(S.at.y - 1.6 * size), r: cfg.radius || 1.2 * size });
    } else {
      let best = find(cfg.subject, g) || (play ? find(g?.cam?.target || g?.player, g) : null);
      const named = shot.subject || null, list = [], guessed = !!g?.cam && g.cam.guess && !g.cam.subject;
      for (const c of cands) {
        const depth = c.p.distanceTo(cam.position); if (depth < 0.1 || depth > 60) continue;
        _n.copy(c.p).project(cam); if (_n.z > 1 || Math.abs(_n.x) > 1.1 || Math.abs(_n.y) > 1.3) continue;
        const facing = c.f.dot(_a.subVectors(cam.position, c.p).normalize());
        const s = subjectScore({ x: _n.x, y: _n.y, depth, focus, facing, speaking: !!c.a.speaking, named: c.a === named && !guessed, guessed: c.a === named && guessed, extra: /\d$/.test(c.a.id || '') || c.a.data?.lod !== undefined, was: S.prev === c.fig });
        list.push({ c, s, depth, facing, x: _n.x, y: _n.y });
      }
      list.sort((a, b) => a.s - b.s);
      if (!best && !play) best = list[0]?.c || null;
      if (!best) return false;
      S.subs.push(sub(best, 1));
      const depth = best.p.distanceTo(cam.position);
      const extra = [].concat(cfg.with || []);
      for (const w of extra) { const c = find(w, g); if (c && c !== best && S.subs.length < RIG_N) S.subs.push(sub(c, cfg.second || 0.92)); }
      if (!play && !extra.length && cfg.second > 0 && cfg.group !== false) {
        const roomy = (depth * span) / best.size > 1.6;
        for (const e of list) {
          if (S.subs.length >= Math.min(RIG_N, roomy ? SHOT_TUNE.maxSubjects : 2)) break;
          if (e.c === best || Math.abs(e.x) > 1 || Math.abs(e.y) > 1.1) continue;
          if (e.depth < depth * 0.55 || Math.abs(e.depth - depth) > Math.max(1.5 * best.size, depth * 0.5)) continue;
          if ((e.depth * span) / e.c.size > cfg.wide[1]) continue;
          if (!roomy && e.facing < -0.3) continue;
          S.subs.push(sub(e.c, cfg.second));
        }
      }
      S.at.copy(best.p); S.fwd.copy(best.f); S.up.copy(best.u);
      S.prev = best.fig;
    }
    axes(cam);
    const m = S.m = measure(S.at, f.L, g);
    let src = null, lean = 0;
    const from = pointOf(cfg.from, g, _c);
    if (from) {
      src = { d: from.clone().sub(S.at).normalize(), w: 1, c: null, name: 'from' };
      const near = m.src.find(s => s.d.dot(src.d) > 0.85); if (near) { src.c = near.c; src.l = near.l; }
      lean = Math.sign(src.d.dot(S.right)) * 5;
    } else if (cfg.motivate > 0) lean = clamp(m.lean.dot(S.right) / Math.max(m.total, 1e-5), -1, 1);
    const turn = S.fixed ? 0 : S.fwd.dot(S.right);
    S.side = S.was = chooseSide(cfg.side, lean, turn, _n.copy(S.at).project(cam).x, S.was);
    if (!src && cfg.motivate > 0) {
      let bw = 0;
      for (const s of m.src) {
        const a = angleOf(s.d, S.side); if (a < -10 && elevOf(s.d) < 60) continue;
        const w = s.w * (0.4 + 0.6 * (1 - smooth(20, 90, Math.abs(a - cfg.angle))));
        if (w > bw) { bw = w; src = s; }
      }
      if (src && bw < m.total * 0.1) src = null;
      if (!src) { const top = [...m.src].sort((a, b) => b.w - a.w)[0]; if (top) S.tintSrc = top; else S.tintSrc = null; } else S.tintSrc = src;
    } else S.tintSrc = src?.c ? src : [...m.src].sort((a, b) => b.w - a.w)[0] || null;
    S.src = src;

    // Outdoors, a sun that already falls well on the face stays the key.
    const auto = !cfg.fixedElevation && cfg.range[1] > cfg.range[0] && !cfg.from && !cfg.pos && !cfg.color && cfg.keepSun === undefined && cfg.motivate > 0 && (!cfg.preset || cfg.preset === 'auto' || cfg.preset === 'natural');
    const sunA = angleOf(lightDir, S.side), faceA = angleOf(S.fwd, S.side);
    S.realSun = auto && f.L.interior < 0.5 && !f.L.moon && m.sun > lum(m.amb) * 1.2 && sun.shadow.intensity > 0.5 && sunA > 30 && sunA < 100 && sunA - faceA > 15 && sunA - faceA < 75 && elevOf(lightDir) < 55;
    if (cfg.keepSun === true) S.realSun = true;
    // A sun behind the subject stays on as their rim.
    S.backSun = !S.realSun && auto && f.L.interior < 0.5 && !f.L.moon && sun.shadow.intensity > 0.5 && Math.abs(sunA) > 115;
    S.rimSide = cfg.rimSide < 0 ? -1 : 1;
    if (!cfg.fixedRim && S.backSun && Math.abs(sunA) < 170) S.rimSide = sunA > 0 ? 1 : -1;

    aim(cfg);
    // others in a two-shot are keyed from the side they face when that reads better
    S.subs.forEach((s, i) => {
      s.side = S.side;
      const firm = S.src?.l && S.src.w > m.total * 0.6 && cfg.cross !== true;
      if (i > 0 && cfg.side === undefined && !cfg.from && !S.realSun && cfg.cross !== false && !firm) {
        const t = s.f.dot(S.right) * S.side;
        if (t < -0.45) s.side = -S.side;
      }
    });
    // seen from high above or lying down, a subject keeps more of the scene's own light
    S.ease = asked0(f) || S.fixed ? 1 : (1 - 0.5 * smooth(0.55, 0.9, Math.abs(_a.subVectors(cam.position, S.at).normalize().y))) * (Math.abs(S.up.y) < 0.5 ? 0.6 : 1);
    S.locked = cfg.lock === 'world' || cfg.lock === true || (cfg.lock === undefined && shot.mode === 'orbit');
    place(cfg, cam);
    return true;
  }

  function aim(cfg, k = 1) {
    const src = S.src, turn = S.fixed ? 0 : angleOf(S.fwd, S.side);
    let c = cfg;
    if (S.subs.length > 2 && cfg.range[1] > cfg.range[0] && !cfg.preset) c = { ...cfg, angle: Math.min(cfg.angle, 58), range: [Math.min(cfg.range[0], 42), Math.min(cfg.range[1], 75)] };
    if (src?.name === 'from') c = { ...c, motivate: 1 };
    const a = keyAngle(c, src ? Math.abs(angleOf(src.d, S.side)) : null, turn);
    const el = keyElevation(c, src ? elevOf(src.d) : null, S.fixed ? 0 : elevOf(S.fwd));
    S.angle += (a - S.angle) * k; S.el += (el - S.el) * k;
  }
  function place(cfg, cam) {
    if (!S.locked) axes(cam);
    toward(S.angle, S.el, S.side, S.dir);
    if (cfg.pos && pointOf(cfg.pos, S.g, _c)) S.dir.subVectors(_c, S.at).normalize();
    toward(cfg.rimAngle, cfg.rimElevation, S.side * S.rimSide, S.rimDir);
    toward(40, 10, -S.side, S.fillDir);
    S.subs.forEach((s, i) => {
      if (i === 0 || cfg.pos) s.dir.copy(S.dir);
      else toward(keyAngle(cfg, S.angle, angleOf(s.f, s.side)), S.el, s.side, s.dir);
    });
  }

  // Shaped fill for everyone outside the rig: from above and to the side the scene's light leans to.
  function play(f, cam, dt, cut) {
    const L = f.L; cam.getWorldDirection(_a); _a.y = 0; if (_a.lengthSq() < 1e-4) _a.set(0, 0, -1); _a.normalize();
    _b.crossVectors(_a, UP); // screen right
    let lean = sun.intensity > 0.05 ? lightDir.dot(_b) * Math.min(1, sun.intensity / 2) : 0;
    if (L.interior > 0.5 || L.moon) {
      const at = f.focusAt; let acc = 0, tot = 0;
      for (const l of active) { if (l.flash) continue; _c.subVectors(l.position, at); const d = _c.length(); if (d > l.distance * 1.5 || d < 0.1) continue; const w = l.intensity / (d * d + 4); acc += (_c.dot(_b) / d) * w; tot += w; }
      if (tot > 0) lean = lean * 0.4 + acc / tot;
    }
    if (lean > 0.25) playSide = 1; else if (lean < -0.25) playSide = -1;
    _c.copy(_a).multiplyScalar(-0.55).addScaledVector(_b, 0.75 * playSide); _c.y = 0.75; _c.normalize();
    _n.copy(_a).multiplyScalar(0.7).addScaledVector(_b, -0.6 * playSide); _n.y = 0.45; _n.normalize();
    if (sun.intensity > 0.3 && L.interior < 0.5) _n.lerp(lightDir, 0.6).normalize();
    const k = cut || playFresh ? 1 : 1 - Math.exp(-dt * 2.5); playFresh = false;
    playDir.lerp(_c, k).normalize(); playRim.lerp(_n, k).normalize();
    RIG_U.uPlayD.value.set(playDir.x, playDir.y, playDir.z, 1);
    RIG_U.uPlayR.value.set(playRim.x, playRim.y, playRim.z, 1);
  }

  function dropShadow() { const sh = lamp.shadow; if (sh.map) { sh.map.depthTexture?.dispose(); sh.map.dispose(); sh.map = null; } RIG_U.tRigS.value = null; }
  function fitShadow(s, span, spread) {
    const size = R.q.faceShadow; if (!size) return false;
    const T = SHOT_TUNE, face = s.fig.faceSize || 0.14 * s.size;
    S.fit = shadowFit(span, face / s.size, S.fit);
    const sh = lamp.shadow, cam = sh.camera, r = S.fit * s.size, reach = T.shadowWide * s.size;
    if (!sh.map || sh.mapSize.x !== size) {
      dropShadow(); sh.mapSize.set(size, size);
      // raw depth, so the filter can tell how far away a caster is
      sh.map = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true });
      const t = sh.map.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      t.format = THREE.DepthFormat; t.compareFunction = null; t.minFilter = t.magFilter = THREE.NearestFilter;
    }
    const dir = S.realSun ? lightDir : s.dir;
    _a.copy(s.p); _a.y -= 0.3 * s.size * smooth(T.shadowTight, T.shadowWide, S.fit);
    cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0.05; cam.far = reach * 6; cam.updateProjectionMatrix();
    lamp.target.position.copy(_a); lamp.position.copy(_a).addScaledVector(dir, reach * 3);
    row('O').set(cam.far - cam.near, r * 2, s.size, clamp(face * 0.8, 0.03, 1.5));
    row('F').set(dir.x, dir.y, dir.z, clamp(spread, 0.1, 4));
    const sc = sun.shadow.camera; row('W').x = (0.5 * s.size) / Math.max(1, sc.far - sc.near);
    lamp.updateMatrixWorld(); lamp.target.updateMatrixWorld();
    casters.children = [s.fig.root];
    return true;
  }

  const api = {
    info, state: S,
    set(desc) { standing = desc === undefined ? null : desc; standG = undefined; standHold = desc?.hold ?? !!R.building; S.again = true; return info; },
    clear() { S.subs = []; S.again = true; S.prev = null; S.cuts = -1; S.was = 1; off(); standing = null; },
    // Called inside the main pass, after the sun's shadow map.
    drawShadow(camera) {
      if (!live) return;
      const map = sun.castShadow && sun.shadow.intensity > 0 && sun.shadow.map?.depthTexture;
      probeU.tSun.value = map || null; probeU.uOn.value = map ? 1 : 0;
      if (shadowOn) {
        // both sides cast, so noses and brows throw shadows that touch them
        casters.children[0].traverse(bothSides);
        try { drawShadows([lamp], casters, camera); } finally { for (const m of turned) m.shadowSide = null; for (const o of flipped) o.castShadow = !o.castShadow; turned.length = flipped.length = 0; }
        casters.children = [];
        RIG_U.tRigS.value = lamp.shadow.map.depthTexture; RIG_U.uRigM.value.copy(lamp.shadow.matrix);
      }
      const was = R.renderer.getRenderTarget(); draw(probes[shadowOn ? 1 : 0], probeRT); R.renderer.setRenderTarget(was);
    },
    dispose() { dropShadow(); shadowOn = false; },

    // f: { g, figs, shot, cine, focus, focusAt, dt, cut, L, env, time }
    update(f) {
      const cam = R.camera, g = f.g, L = f.L, dt = f.dt || 0;
      if (!R.q.rig) { off(); return; }
      const shot = f.shot || (g?.cam ? { mode: g.cam.mode, kind: g.cam.kind, subject: g.cam.subject, light: g.cam.light, look: g.cam.look, cuts: g.cam.cuts } : null);
      f.shot = shot;
      cam.getWorldDirection(_a);
      const jump = S.camAt.distanceTo(cam.position) > 4 || S.camDir.dot(_a) < 0.8;
      S.camAt.copy(cam.position); S.camDir.copy(_a);
      const cut = !!f.cut || jump || (shot && shot.cuts !== S.cuts);
      play(f, cam, dt, cut);

      if (standing !== null) {
        if (standG === undefined) { standG = g; standGen = g?.gen; }
        else if ((standG !== g || g?.gen !== standGen) && !standHold) standing = null;
      }

      const mode = shot?.mode || 'follow', inPlay = mode === 'follow' || !f.figs;
      const camD = f.figs ? shot?.light ?? null : null;
      const envD = f.env?.shotLight;
      let cfg = mergeShot(shotBase(L.id), envD);
      if (cfg.zones || cfg.zone) {
        const p = shot?.look || cam.position.toArray(); let z = null;
        if (typeof cfg.zone === 'function') { try { z = cfg.zone(p, g); } catch { z = null; } }
        else for (const e of [].concat(cfg.zones)) {
          const b = e?.box; if (!b) continue;
          if (b.length === 4 ? p[0] >= b[0] && p[2] >= b[1] && p[0] <= b[2] && p[2] <= b[3] : p[0] >= b[0] && p[1] >= b[1] && p[2] >= b[2] && p[0] <= b[3] && p[1] <= b[4] && p[2] <= b[5]) z = e.light ?? { ...e, box: undefined };
        }
        if (z !== null && z !== undefined) cfg = mergeShot(cfg, z);
      }
      if (standing !== null || camD !== null) cfg = mergeShot(cfg, standing, camD);
      const asked = saysLight(camD);
      // a driven camera outside a cutscene is usually a minigame
      const named = g?.cam && 'guess' in g.cam ? g.cam.subject : shot?.subject;
      const staged = !inPlay && (asked || mode !== 'custom' || f.cine || !!named);
      let want = cfg.off || R.noRig ? 0 : clamp(cfg.strength, 0, 1);
      if (!staged) want *= f.figs ? clamp(asked && cfg.play === 0 ? 1 : cfg.play || 0, 0, 1) : 0;

      const key = `${mode}|${named?.uid || 0}|${L.id}|${typeof camD === 'object' && camD ? '' : camD}`;
      const changed = key !== S.key || camD !== S.camD || envD !== S.envD;
      S.key = key; S.camD = camD; S.envD = envD; S.cuts = shot?.cuts; S.g = g;

      if (want <= 0.001) {
        S.k = cut ? 0 : Math.max(0, S.k - dt / SHOT_TUNE.fadeSec);
        if (S.k <= 0.001 || !S.subs.length || !alive(S.subs[0])) { S.subs = []; S.again = true; off(); return; }
        cfg = S.cfg; want = 0;
      } else {
        const lost = !S.subs.length || !alive(S.subs[0]);
        S.age += dt;
        if (cut || changed || S.again || (lost && (S.age > 0.3 || !S.tried))) {
          const snap = cut || !S.subs.length || S.k < 0.05;
          gather(f); S.again = false; S.tried = true;
          const prevK = S.k;
          if (!choose(f, cfg, cam, !staged)) { S.subs = []; S.age = 0; off(); return; }
          S.k = snap && (cut || f.capture) ? -1 : snap ? 0 : prevK;
        } else if (lost) { S.subs = []; off(); return; }
        else {
          for (const s of S.subs) if (!s.fixed) facePose(s.fig, s.a, s.p, s.f, s.u);
          S.at.copy(S.subs[0].p); S.fwd.copy(S.subs[0].f);
          if ((S.mt = (S.mt || 0) + dt) > 0.5) { S.mt = 0; S.m = measure(S.at, L, g); }
          S.cfg = cfg;
          if (!S.locked && dt > 0) { axes(cam); aim(cfg, 1 - Math.exp(-dt / SHOT_TUNE.trackSec)); }
          place(cfg, cam);
        }
      }

      const s0 = S.subs[0], depth = s0.p.distanceTo(cam.position);
      const span = (2 * depth * Math.tan((cam.fov * RAD) / 2)) / s0.size;
      const target = want * (asked || !staged || cfg.at ? 1 : framing(span, cfg.wide) * S.ease);
      if (S.k < 0 || cut) S.k = target;
      else S.k += (target - S.k) * (1 - Math.exp((-dt * 3) / Math.max(0.02, cfg.fade ?? SHOT_TUNE.fadeSec)));
      if (S.k < 0.01) { for (let i = 0; i < RIG_N; i++) row('P', i).w = 0; info.on = false; info.strength = 0; shadowOn = false; live = false; return; }

      // ---- levels
      live = true;
      const m = S.m, amb = lum(m.amb), ex = L.exposure || 1;
      const gain = Math.max(0, cfg.gain) * 2 ** (cfg.ev || 0);
      const fl = cfg.flicker ? flicker(f.time || 0, 1.7, cfg.flicker) : S.src?.l?.flicker && cfg.flicker !== false ? 1 + (flicker(f.time || 0, S.src.l.seed, S.src.l.flicker) - 1) * 0.5 : 1;
      const lampsSeen = Math.min(m.lamps, 2);
      const seenD = amb + lampsSeen * 0.7 + m.sun * 0.35, seenL = amb + lampsSeen * 0.7 + m.sun * 0.7;
      const lvlD = keyLevel(cfg, seenD, ex), lvlL = keyLevel(cfg, seenL, ex);
      const keep = clamp(cfg.keep, 0, 1), keepL = clamp(cfg.keepLamps ?? keep, 0, 1);
      const keepA = cfg.keepAmbient ?? keep, fixedA = cfg.fixedKeep || cfg.keepAmbient !== undefined;
      const fD = balanceFill(lvlD * cfg.fill, amb + lampsSeen * keepL * 0.3, keepA, fixedA);
      const fL = balanceFill(lvlL * cfg.fill, amb + lampsSeen * keepL * 0.3, keepA, fixedA);
      const sunKeep = S.realSun ? clamp((lvlL * 1.1 * cfg.key * gain) / Math.max(m.sun, 1e-4), 0.55, 1) : clamp(typeof cfg.keepSun === 'number' ? cfg.keepSun : S.backSun ? 0.8 : keep, 0, 1);

      const tint = clamp(cfg.tint ?? 0.8, 0, 1);
      const srcC = S.tintSrc?.c || mix(L.sun, L.amb, 0.5);
      const kc = cfg.color !== undefined ? hue(rgb(cfg.color), 3) : keyHue(srcC, tint);
      const sunShare = S.tintSrc?.sun ? 1 : (0.6 * m.sun) / Math.max(m.sun + (S.tintSrc?.w || 0), 1e-5);
      const kcL = cfg.color !== undefined || !m.sun ? kc : keyHue(mix(hue(srcC, 4), hue(m.sunC, 4), sunShare), tint);
      const fc = cfg.fillColor !== undefined ? hue(rgb(cfg.fillColor), 3) : hue(mix(hue(m.amb, 2), kc, cfg.fillWarm ?? 0.35), 1.6, 0.85);
      const rc = cfg.rimColor !== undefined ? hue(rgb(cfg.rimColor), 3) : hue(mix(hue(L.rim, 2.5), kc, 0.4), 2, 0.85);
      const kD = lvlD * cfg.key * gain * fl, kL = lvlL * cfg.key * gain * fl;
      const rimK = SHOT_TUNE.rimK * cfg.rim * gain;

      row('KC').set(...mul(kc, kD), cfg.reach);
      row('KL').set(...mul(kcL, kL), clamp(cfg.soft, 0, 3));
      row('FD').set(S.fillDir.x, S.fillDir.y, S.fillDir.z, cfg.specular);
      // the fill pattern averages about 0.7 of its value
      row('FC').set(...mul(fc, (fD.add / 0.7) * gain), fD.keep);
      row('FL').set(...mul(fc, (fL.add / 0.7) * gain), fL.keep);
      row('RC').set(...mul(rc, lvlD * rimK), keepL);
      let exempt = 0; while (exempt < active.length && active[exempt].exempt) exempt++;

      shadowOn = cfg.shadow > 0 && !s0.fixed && sun.castShadow && fitShadow(s0, span, cfg.penumbra ?? SHOT_TUNE.shadowSpread);
      row('RD').set(S.rimDir.x, S.rimDir.y, S.rimDir.z, shadowOn ? clamp(cfg.shadow, 0, 1) : 0);
      row('M').set(clamp(typeof cfg.keepSun === 'number' ? cfg.keepSun : keep, 0, 1), exempt, 1 / (R.q.faceShadow || 512), Math.max(SHOT_TUNE.shadowOffset * s0.size, (2 * row('O').y) / (R.q.faceShadow || 512)));
      row('N').set(cfg.dist ?? 2.2, S.realSun ? 0.7 : S.backSun ? 0.6 : lvlL / lvlD, ex / SHOT_TUNE.knee, S.realSun ? 1 : 0);

      for (let i = 0; i < RIG_N; i++) {
        const s = S.subs[i];
        if (!s || !alive(s)) { row('P', i).w = 0; if (s) { row('P', i).set(s.p.x, s.p.y, s.p.z, 1e-4); row('B', i).set(0, -1e5, 0, 1e-3); } continue; }
        const root = s.fixed ? s.root : _b.setFromMatrixPosition(s.fig.root.matrixWorld);
        const h = Math.max(0.1, s.p.y - root.y), r = s.r || Math.max(0.25, (s.a.radius || 0.35) * 1.6 + 0.25 * s.size);
        row('P', i).set(s.p.x, s.p.y, s.p.z, S.k);
        row('B', i).set(root.x, root.y, root.z, r);
        row('S', i).set(s.size, h + 0.3 * s.size, s.share, sunKeep);
        row('D', i).set(s.dir.x, s.dir.y, s.dir.z, S.realSun ? 0.15 : S.backSun ? 0.75 : 1);
      }

      Object.assign(info, { on: true, strength: S.k, subject: s0.a?.id || null, others: S.subs.slice(1).map(s => s.a.id), side: S.side, angle: Math.round(S.angle), elevation: Math.round(S.el),
        key: cfg.key, fill: cfg.fill, rim: cfg.rim, keep, level: +lvlD.toFixed(3), dir: S.dir.toArray(), color: kc, source: S.src?.name || null, sun: !!S.realSun, shadow: shadowOn, preset: cfg.preset || 'auto' });
    },
  };
  return api;
}
