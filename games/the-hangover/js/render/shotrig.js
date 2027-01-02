// Lights the subject of a composed shot: a key from the side the scene's light comes from, a controlled
// fill and one rim. The light reaches materials through RE_Direct (see shade.js).
import * as THREE from '../../vendor/three.js';
import { G, BLANK } from './shade.js';
import { color } from './materials.js';
import { RT } from './tuning.js';
import { resolveShot, directs, shotWeight, addGrade, mixGrade, GRADE } from './shotlight.js';

const D2R = Math.PI / 180;
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rgb = c => { const k = color(c); return [k.r, k.g, k.b]; };
const unit = c => { const l = lum(c); return l > 1e-5 ? c.map(v => v / l) : [1, 1, 1]; };
const tinted = (c, t) => unit(c).map(v => 1 + (clamp(v, 0.2, 2.6) - 1) * t);
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();

export class ShotRig {
  constructor(R, lights, probe) {
    this.R = R; this.lights = lights; this.probe = probe;
    this.view = undefined; this.viewGrade = null;
    this.light = new THREE.DirectionalLight(); this.light.castShadow = true; this.light.name = 'shot-key';
    this.casters = new THREE.Object3D(); // borrows the subjects for the shadow pass without reparenting them
    this.info = { on: false }; this.grade = GRADE; this.pending = null;
    this.clear();
  }
  // The key's shadow is drawn alongside the scene's own shadow maps.
  attach(R) {
    this.R = R; const sm = R.renderer.shadowMap, draw = sm.render;
    sm.render = (list, scene, camera) => {
      if (this.pending && camera === R.camera) {
        const job = this.pending; this.pending = null;
        const au = sm.autoUpdate, nu = sm.needsUpdate; sm.autoUpdate = true;
        try { job(() => draw.call(sm, [this.light], this.casters, camera)); } catch (e) { G.hgShot.value[9].x = 0; if (!this.warned) { this.warned = true; console.warn('render: shot shadow', e); } } finally { sm.autoUpdate = au; sm.needsUpdate = nu; }
      }
      return draw.call(sm, list, scene, camera);
    };
  }
  clear() { this.view = undefined; this.viewGrade = null; this.cur = null; this.now = null; this.grade = GRADE; this.info = { on: false }; G.hgShot.value[0].w = 0; G.hgShot.value[1].w = 0; G.hgShotMap.value = BLANK; }
  configure(q) {
    const s = this.light.shadow; if (s.map) { s.map.depthTexture?.dispose(); s.map.dispose(); s.map = null; }
    this.size = q.shotShadow || 0; s.mapSize.set(this.size || 256, this.size || 256); G.hgShotMap.value = BLANK;
  }

  head(a, figs, out) {
    const fig = figs?.get(a)?.fig, s = fig?.socket?.(a.creature === 'tiger' ? 'face' : 'head');
    if (s && s !== fig.root && fig.root.parent) {
      s.updateWorldMatrix(true, false); out.setFromMatrixPosition(s.matrixWorld);
      const e = a.eye;
      if (Math.hypot(out.x - e[0], out.y - e[1], out.z - e[2]) < 1.6) {
        _v.set(0, 0, 1).transformDirection(s.matrixWorld);
        return Math.hypot(_v.x, _v.z) > 0.3 ? Math.atan2(_v.x, _v.z) : a.heading;
      }
    }
    out.fromArray(a.eye); return a.heading;
  }

  point(p, g) {
    if (!p) return null;
    if (Array.isArray(p)) return p;
    if (p.isVector3) return p.toArray();
    try { const w = g?.where(p); return w ? (w.body?.eye || [w.pos[0], w.pos[1] + 2, w.pos[2]]) : null; } catch { return null; }
  }
  actor(a, g) { if (!a) return null; return typeof a === 'string' ? g?.find?.(a, true) || null : a; }

  // The lights around a point that could motivate a key, strongest first.
  sources(p, ctx, g) {
    const { d, L, env } = ctx, out = [], lights = this.lights;
    const seen = (q, slack = 0.6) => {
      const w = g?.world; if (!w?.ray) return true;
      const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dy, dz);
      return l < slack || !w.ray(p, [dx / l, dy / l, dz / l], l - slack);
    };
    for (const l of lights.list) {
      if (l.life || l.d.motivate === false || l.d.keep || l.o.intensity <= 0 || !lights.visible(l)) continue;
      if (l.d.parent && !l.fixed) continue;
      const dx = l.wp.x - p[0], dy = l.wp.y - p[1], dz = l.wp.z - p[2], d2 = dx * dx + dy * dy + dz * dz, r = l.o.distance;
      if (d2 > r * r || d2 < 0.04) continue;
      const dist = Math.sqrt(d2), win = 1 - (dist / r) ** 4;
      let k = lights.level(l) * win * win / (d2 + 0.35);
      const fall = G.hgCasc.value.x; if (fall > 0) { const q = 1 - dist / r; k *= 1 + (Math.min(q * q * 1.5, 1.15) - 1) * fall; }
      if (l.spot) { const c = -(dx * l.wd.x + dy * l.wd.y + dz * l.wd.z) / dist, c0 = Math.cos(l.o.angle); k *= 0.25 + 0.75 * clamp((c - c0) / Math.max(0.05, Math.cos(l.o.angle * (1 - l.o.penumbra)) - c0), 0, 1); }
      const h = lights.hue(l), c = [h.r, h.g, h.b];
      out.push({ kind: 'lamp', dir: [dx / dist, dy / dist, dz / dist], e: k * lum(c), c, pos: l.wp.toArray(), w: (l.auto ? 0.5 : 1) * Math.min(2, 0.8 + 0.2 * Math.log2(1 + l.prio)) });
    }
    const sunL = lum(d.sunE);
    if (L.night < 0.5) {
      for (const w of env.windows || []) {
        const q = w.pos || w; if (!Array.isArray(q)) continue;
        const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], dist = Math.hypot(dx, dy, dz) || 1, r = (w.radius ?? 6) * 1.8;
        if (dist > r) continue;
        const e = (sunL * 0.3 + lum(d.amb)) * (w.power ?? 1) * (1 - dist / r) ** 1.5;
        out.push({ kind: 'window', dir: [dx / dist, dy / dist, dz / dist], e, c: d.sp > 0 ? d.sunE.map((v, i) => v / Math.max(sunL, 1e-3) * 0.6 + unit(d.amb)[i] * 0.4) : d.amb, pos: q, w: 1.5, glow: true });
      }
    }
    if (!d.indoor || !(env.windows || []).length) for (const w of [].concat(env.probes || [])) {
      if (!w.pos || !(w.color || w.power)) continue;
      const dx = w.pos[0] - p[0], dy = w.pos[1] - p[1], dz = w.pos[2] - p[2], dist = Math.hypot(dx, dy, dz) || 1, r = (w.radius ?? w.range ?? 5) * 1.5;
      if (dist > r || dist < 1) continue;
      out.push({ kind: 'glow', dir: [dx / dist, dy / dist, dz / dist], e: (w.power ?? 1) * 0.5 * (1 - dist / r), c: rgb(w.color ?? 0xffffff), pos: w.pos, w: 0.6 });
    }
    for (const s of out) if (s.pos && s.e > 0.01 && !seen(s.pos, s.kind === 'window' ? 1.2 : 0.5)) { s.w *= 0.15; s.hidden = true; }
    return out.sort((a, b) => b.e * b.w - a.e * a.w);
  }

  // Decides side, angle, colour and level once per shot.
  plan(S, o, ctx, f, cam, head, heading, directed) {
    const { d, L } = ctx, p = head.toArray(), g = f.g;
    const toCam = Math.atan2(cam.x - p[0], cam.z - p[2]);
    const src = this.sources(p, ctx, g);
    const here = this.probe(p);
    const sunL = lum(d.sunE);
    let sunVis = 0;
    if (sunL > 0.01) sunVis = here.sun ?? (d.indoor ? 0 : g?.world?.ray?.(p, d.dir, 40) ? 0 : 1);
    // under a car roof
    const host = S.actor?.ride?.host;
    if (host?.vehicle && sunVis > 0 && !(host.model === 'classic' && /topdown|ruined/.test(host.state || ''))) sunVis *= 0.3;
    const sunE = sunL * sunVis;
    const lampE = src.reduce((s, x) => s + (x.kind === 'lamp' ? x.e * (x.hidden ? 0.4 : 1) : 0), 0);
    const ambE = Math.max(0.01, lum(here.amb));
    const local = ambE + lampE * 0.6 + sunE * 0.45;

    // what motivates the key
    let mot = null;
    const from = this.point(o.from, g) || (o.pos && this.point(o.pos, g));
    if (from) {
      const v = [from[0] - p[0], from[1] - p[1], from[2] - p[2]], l = Math.hypot(...v) || 1;
      const near = src.find(s => s.pos && Math.hypot(s.pos[0] - from[0], s.pos[1] - from[1], s.pos[2] - from[2]) < 1.5);
      mot = { kind: 'given', dir: v.map(x => x / l), c: near?.c || (sunL > 0.5 ? d.sunE : src[0]?.c || d.amb), e: 1 };
    } else {
      const best = src.find(s => Math.hypot(s.dir[0], s.dir[2]) > 0.35 && s.w > 0.2);
      const sunMot = sunL > 0.01 ? { kind: 'sun', dir: d.dir, c: d.sunE, e: d.indoor ? sunE * 1.2 + sunL * 0.03 : sunE + sunL * 0.15 } : null;
      mot = sunMot && (!best || sunMot.e > best.e * best.w) ? sunMot : best || null;
      if (!mot && here.dir && Math.hypot(here.dir[0], here.dir[2]) > 0.1) mot = { kind: 'bounce', dir: here.dir, c: here.amb, e: 0.1 };
    }

    // screen right is +1; a positive turn from toCam goes toward screen right
    const rel = dir => wrapA(Math.atan2(dir[0], dir[2]) - toCam);
    const face = wrapA(heading - toCam); // > 0: the face turns toward screen right
    const turned = Math.abs(Math.sin(face)) > 0.25 && Math.cos(face) > -0.5;
    const short = turned ? Math.sign(face) : 0;
    let side = 0;
    const want = o.side;
    if (want === 'left' || want === 'l') side = -1; else if (want === 'right' || want === 'r') side = 1;
    else if (typeof want === 'number' && want) side = Math.sign(want);
    else if (want === 'short') side = short || 1; else if (want === 'broad') side = -(short || 1);
    const mrel = mot ? rel(mot.dir) : 0, lateral = mot ? Math.sin(mrel) * Math.min(1, Math.hypot(mot.dir[0], mot.dir[2]) * 1.5) : 0;
    if (!side) side = Math.abs(lateral) > (mot?.kind === 'given' ? 0.02 : 0.3) ? Math.sign(lateral) : short || (lateral < 0 ? -1 : 1);

    let [lo, hi] = o.range || [o.angle, o.angle];
    let angle = o.angle;
    if (mot && hi > lo) {
      let a = Math.abs(mrel) / D2R; if (Math.sign(mrel) !== side && Math.abs(lateral) > 0.3) a = o.angle;
      angle = clamp(o.angle + (a - o.angle) * (mot.kind === 'given' ? 1 : 0.6), lo, hi);
      if (mot.kind === 'given') angle = clamp(a, Math.min(lo, 25), Math.max(hi, 150));
    }
    // keep some of the key on a face turned away from it, and off the near cheek of one turned toward it
    const free = o.preset === 'auto' && !o.set.angle && !o.pos && mot?.kind !== 'given', turn = Math.abs(face) / D2R;
    if (free && short && short !== side) angle = Math.min(angle, Math.max(55, 110 - turn));
    if (free && short === side) angle = clamp(Math.max(angle, turn + 30), lo, Math.max(hi, 95));
    let elev = o.elevation;
    if (mot && o.preset === 'auto' && !o.set.elevation) elev = clamp(o.elevation + (Math.asin(clamp(mot.dir[1], -1, 1)) / D2R - o.elevation) * 0.3, 16, 36);

    // level: follow the light here, drawn toward what the look exposes for
    const ref = (L.key || 0.16) * Math.PI / RT.shotAlbedo;
    const pull = clamp(0.35 + (L.autoExposure || 0) * 0.6, 0, 0.85);
    let E = Math.exp(Math.log(Math.max(local, ref * 0.12)) * (1 - pull) + Math.log(ref) * pull) * RT.shotLevel;
    E = Math.min(E, Math.max(local * RT.shotLift, ref * 0.6));

    let key = o.key, fill = o.fill, rim = o.rim, mode = 'rig';
    // leave only as much of the scene's light as the wanted fill allows
    const scene = ambE + lampE * 0.5;
    let keep = o.keep ?? clamp(E * fill * RT.shotFill * 0.8 / Math.max(scene, 1e-3), 0.12, 0.7), keepSun = o.keep ?? keep;
    const auto = o.preset === 'auto' && !o.pos && !from && !o.set.key && !o.set.angle;
    const open = !d.indoor && L.night < 0.5;
    if (auto && sunE > ambE * 1.2 && sunE > 0.8) {
      // standing in the sun: the sun stays the key and the rig shapes around it
      const sa = Math.abs(rel(d.dir)) / D2R, lit = Math.cos(wrapA(Math.atan2(d.dir[0], d.dir[2]) - heading)), sel = Math.asin(clamp(d.dir[1], -1, 1)) / D2R;
      mode = 'sun'; keep = 1; keepSun = 1; E = sunE;
      if (!o.set.side) side = Math.abs(Math.sin(rel(d.dir))) > 0.25 ? Math.sign(rel(d.dir)) : short || side;
      if (sa > 110 || lit < -0.1) { key *= RT.shotSunBounce; fill = 0; rim *= 0.3; angle = clamp(sa, 50, 75); elev = 10; mode = 'bounce'; }
      else if (sa < 40 || sel > 50) {
        // flat or overhead sun: diffuse some of it and bring the rest round to the side
        mode = 'shaped'; keepSun = RT.shotSunKeep; keep = 0.75; key *= (1 - RT.shotSunKeep) * 1.1; fill = 0; rim *= 0.5; angle = 62; elev = clamp(sel, 20, 38);
      } else { key = 0; fill *= 0.5; rim *= 0.4; angle = sa; elev = sel; }
    } else if (auto) {
      if (sunE < 0.3) keepSun = 1;
      // open shade by day is soft and bright
      if (open && lampE < ambE) { keep = Math.max(keep, 0.6); key *= 0.7; fill *= 1.3; E = Math.min(E, Math.max(ambE * 2.2, sunL * 0.35)); }
    }

    const base = mot ? mot.c : here.amb;
    let kc = o.color ? unit(rgb(o.color)) : tinted(base, o.tint);
    if (mode === 'bounce' && !o.color) kc = tinted(d.sunE.map((v, i) => v * 0.5 + here.amb[i]), 0.5);
    const fc = o.fillColor ? unit(rgb(o.fillColor)) : tinted(here.amb, 0.7);
    const rc = o.rimColor ? unit(rgb(o.rimColor)) : o.color ? kc : tinted(L.night > 0.5 || o.rimTint ? rgb(L.rim.color) : base, 0.8);
    return { toCam, side, angle, elev, E, key, fill, rim, keep, keepSun, kc, fc, rc, mode, source: mot?.kind || 'none', local, ambE, lampE, sunE, exact: o.pos ? this.point(o.pos, g) : null };
  }

  update(f, ctx, snap, dt) {
    this.pending = null;
    const R = this.R, cam = R.camera, S = f.subject, g = f.g, L = ctx.L;
    const layers = [L.shotLight, S ? S.base : g?.shotLight, this.view, S?.light];
    const base = L.rig && typeof L.rig === 'object' ? L.rig : null;
    let o = resolveShot(layers, S?.eye, base);
    const directed = directs(S?.light);

    // grade
    let want = addGrade(addGrade(o.grade, L.grade), this.viewGrade) || GRADE;
    if (!S && g?.cam?.light) want = addGrade(want, g.cam.light.grade) || GRADE;
    const ease = snap || R.capture ? 1 : 1 - Math.exp(-dt * 3 / Math.max(0.02, o.fade));
    this.grade = ease === 1 ? want : mixGrade(this.grade, want, ease);

    let w = 0, a = null;
    const treated = L.flashbulb > 0 || L.cctv > 0.5;
    if (S && !o.off && RT.on.shotLight && !R.q.flat && !(treated && !directed)) {
      a = this.actor(o.subject, g) || S.actor;
      // hold on to the first subject of a shot unless the shot names another
      if (this.cur && !snap && !o.subject && this.cur.a && this.cur.a !== a && !g?.cam?.about && this.cur.a.visible && !this.cur.a.gone && this.inView(this.cur.a)) a = this.cur.a;
      let size = S.size;
      if (a && a !== S.actor) size = this.sizeOf(a);
      w = (a || o.at) ? shotWeight(size, o.wide, directed || !!o.at) * clamp(o.strength, 0, 1) : 0;
    }
    if (w <= 0.001) {
      if (this.now && !snap && !R.capture && this.now.w > 0.02) { this.now.w *= Math.exp(-dt * 6); this.write(); return; }
      this.now = null; this.cur = null; this.info = { on: false }; G.hgShot.value[0].w = G.hgShot.value[1].w = 0; return;
    }

    const head = new THREE.Vector3();
    const heading = o.at ? (head.fromArray(this.point(o.at, g) || S.eye), Math.atan2(cam.position.x - head.x, cam.position.z - head.z)) : this.head(a, f.figs, head);
    const sig = [S?.light, S?.base, this.view, L.shotLight, L.rig];
    const fresh = !this.cur || snap || this.cur.a !== a || sig.some((s, i) => s !== this.cur.sig[i]) || this.cur.look !== ctx.lookId;
    if (fresh) {
      const P = this.plan(S, o, ctx, f, cam.position, head, heading, directed);
      let b = null;
      const eyeOf = c => { const v = new THREE.Vector3(); this.head(c, f.figs, v); return v.toArray(); };
      if (o.with !== false && o.second > 0 && a) {
        b = this.actor(o.with, g);
        if (!b) for (const c of S.cast || []) {
          if (c === a || c.creature === 'baby' || c.creature === 'chicken') continue;
          const e = eyeOf(c), dist = Math.hypot(e[0] - head.x, e[2] - head.z), sz = this.sizeOf(c), s0 = this.sizeOf(a);
          const facing = Math.cos(Math.atan2(cam.position.x - e[0], cam.position.z - e[2]) - c.heading);
          if (dist < 3 && sz > s0 * 0.65 && sz < s0 * 1.6 && facing > -0.2) { b = c; break; }
        }
      }
      // a third and fourth face nearby join in
      let grp = null;
      if (o.with !== false && o.second > 0 && a) {
        const near = (S.cast || []).filter(c => c !== a && c !== b && (!c.creature || c.creature === 'tiger') && this.sizeOf(c) > this.sizeOf(a) * (c.creature ? 0.3 : 0.6)).map(eyeOf).filter(e => Math.hypot(e[0] - head.x, e[2] - head.z) < 3.5);
        if (near.length) {
          const all = [head.toArray(), ...(b ? [eyeOf(b)] : []), ...near], m = [0, 1, 2].map(i => all.reduce((s, e) => s + e[i], 0) / all.length);
          grp = [...m, Math.max(...all.map(e => Math.hypot(e[0] - m[0], e[2] - m[2]))) + 1.1];
        }
      }
      const lock = o.lock ? o.lock === 'world' : !!g?.cam?.shotNow?.orbit;
      this.cur = { a, b, grp, sig, P, o, lock, look: ctx.lookId };
    }
    const C = this.cur, P = C.P; o = C.o;

    const toCam = C.lock ? P.toCam : Math.atan2(cam.position.x - head.x, cam.position.z - head.z);
    const dirOf = (az, el, out = new THREE.Vector3()) => { const A = toCam + az * D2R, E = el * D2R; return out.set(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)); };
    let kd = dirOf(P.side * P.angle, P.elev), dist = RT.shotKeyDistM;
    if (P.exact) { kd.set(P.exact[0] - head.x, P.exact[1] - head.y, P.exact[2] - head.z); dist = clamp(kd.length(), 0.4, 20); kd.normalize(); }
    const fd = dirOf(-P.side * 40, 8), rd = dirOf(P.side * (o.rimSide < 0 ? -1 : 1) * o.rimAngle, 28);

    let k = P.E * o.gain * 2 ** o.ev;
    if (o.flicker) { const t = (f.time || 0) * 7; k *= 1 - o.flicker * (R.settings.flash ?? 1) * 0.5 * (0.5 + 0.5 * Math.sin(t) * Math.sin(t * 2.7 + 1)); }
    // a key from behind needs more to read on the cheek
    const comp = 1 + clamp((P.angle - 55) / 70, 0, 1) * 0.4;
    const keyE = k * P.key * comp;
    // fill makes up what the kept ambient does not already give
    const kept = (P.ambE + P.lampE * 0.5) * P.keep;
    const fillE = Math.max(0, k * P.fill * RT.shotFill - (P.mode === 'rig' ? kept * 0.8 : 0));
    const rimE = k * P.rim * RT.shotRim;

    const big = a?.creature === 'tiger' ? 1.7 : C.b?.creature === 'tiger' ? 1.3 : 1;
    const T = { w, head, kd, fd, rd, dist, key: P.kc.map(v => v * keyE), fill: P.fc.map(v => v * fillE), rim: P.rc.map(v => v * rimE),
      keep: P.keep, keepSun: P.keepSun, soft: o.soft, shadow: P.key > 0 ? o.shadow : 0, reach: o.reach * big, radius: RT.shotRadiusM * big, spill: o.spill, grp: C.grp, head2: null, kd2: kd, k2: 0 };
    if (C.b && C.b.visible && !C.b.gone) {
      T.head2 = new THREE.Vector3(); this.head(C.b, f.figs, T.head2);
      const t2 = C.lock ? P.toCam : Math.atan2(cam.position.x - T.head2.x, cam.position.z - T.head2.z), A = t2 + P.side * P.angle * D2R, E = P.elev * D2R;
      T.kd2 = new THREE.Vector3(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)); T.k2 = o.second;
    }
    const N = this.now;
    if (!N || snap || R.capture) this.now = T;
    else {
      const e = fresh || N.moving ? ease : 1;
      N.w += (T.w - N.w) * Math.max(e, 1 - Math.exp(-dt * 6));
      for (const n of ['kd', 'fd', 'rd', 'kd2']) N[n].lerp(T[n], e).normalize();
      for (const n of ['key', 'fill', 'rim']) N[n] = N[n].map((v, i) => v + (T[n][i] - v) * e);
      for (const n of ['keep', 'keepSun', 'soft', 'shadow', 'reach', 'radius', 'spill', 'dist', 'k2']) N[n] += (T[n] - N[n]) * e;
      N.head = T.head; N.head2 = T.head2; N.grp = T.grp; N.moving = true;
    }
    this.write();
    this.cast(f, C);
    const r3 = v => v.toArray().map(x => +x.toFixed(3));
    this.info = { on: true, strength: +w.toFixed(2), subject: a?.id ?? null, second: T.head2 ? C.b.id : null, side: P.side, angle: Math.round(P.angle), elevation: Math.round(P.elev),
      key: +keyE.toFixed(3), fill: +fillE.toFixed(3), rim: +rimE.toFixed(3), pos: r3(head.clone().addScaledVector(kd, dist)), dir: r3(kd), color: P.kc.map(v => +v.toFixed(2)),
      source: P.source, mode: P.mode, shadow: this.shadowed, preset: o.preset, local: +P.local.toFixed(3), size: +S.size.toFixed(3) };
  }

  sizeOf(a) {
    const cam = this.R.camera, e = a.eye; _w.set(e[0], e[1], e[2]).applyMatrix4(cam.matrixWorldInverse);
    return (a.creature === 'tiger' ? 0.4 : 0.26) / (2 * Math.max(0.1, -_w.z) * Math.tan(cam.fov * D2R / 2));
  }
  inView(a) { const e = a.eye; _w.set(e[0], e[1], e[2]).project(this.R.camera); return _w.z < 1 && Math.abs(_w.x) < 1 && Math.abs(_w.y) < 1.1; }

  // Uniforms are in world space, so that mirrors see the same light.
  write() {
    const N = this.now, U = G.hgShot.value;
    U[0].set(N.head.x, N.head.y, N.head.z, N.w);
    if (N.head2) U[1].set(N.head2.x, N.head2.y, N.head2.z, N.k2); else U[1].set(0, -1e4, 0, 0);
    U[2].set(N.kd.x, N.kd.y, N.kd.z, N.dist);
    U[3].set(N.key[0], N.key[1], N.key[2], N.soft);
    U[4].set(N.fd.x, N.fd.y, N.fd.z, N.spill);
    U[5].set(N.fill[0], N.fill[1], N.fill[2], N.keep);
    U[6].set(N.rd.x, N.rd.y, N.rd.z, N.keepSun);
    U[7].set(N.rim[0], N.rim[1], N.rim[2], N.reach);
    U[8].set(N.kd2.x, N.kd2.y, N.kd2.z, N.radius);
    U[9].x = 0;
    if (N.grp) U[10].fromArray(N.grp); else U[10].set(0, 0, 0, 0);
  }

  // A tight shadow map of the subjects alone, seen from the key.
  cast(f, C) {
    const N = this.now, R = this.R; this.shadowed = false; this.pending = null;
    if (!this.size || N.shadow <= 0.01 || N.w < 0.05 || !R.renderer.shadowMap.enabled) return;
    const list = this.casters.children; list.length = 0;
    for (const a of [C.a, N.head2 ? C.b : null]) { const r = a && f.figs?.get(a)?.fig?.root; if (r?.visible) list.push(r); }
    if (!list.length) return;
    const c = _w.copy(N.head); c.y -= 0.25 * N.radius / RT.shotRadiusM;
    let r = 0.75 * N.radius / RT.shotRadiusM;
    if (N.head2) { const sep = N.head.distanceTo(N.head2); if (sep < 2.6) { c.lerp(_v.copy(N.head2).setY(N.head2.y - 0.25), 0.5); r += sep / 2; } else list.length = 1; }
    const l = this.light, sc = l.shadow.camera, depth = 3;
    sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 0.5; sc.far = depth * 2; sc.updateProjectionMatrix();
    l.target.position.copy(c); l.position.copy(c).addScaledVector(N.kd, depth); l.updateMatrixWorld(); l.target.updateMatrixWorld();
    const s0 = this.light.shadow, texel = 2 * r / this.size;
    s0.updateMatrices(l);
    if (!s0.map) {
      s0.map = new THREE.WebGLRenderTarget(this.size, this.size); const t = s0.map.depthTexture = new THREE.DepthTexture(this.size, this.size, THREE.UnsignedIntType);
      t.format = THREE.DepthFormat; t.minFilter = t.magFilter = THREE.NearestFilter; t.name = 'shot-key.shadowMap';
    }
    this.pending = draw => this.draw(draw);
    G.hgShotMap.value = s0.map.depthTexture; G.hgShotM.value.copy(s0.matrix);
    // strength, filter radius in uv, depth bias, normal offset in metres
    G.hgShot.value[9].set(N.shadow * RT.shotShadow, (0.004 + 0.012 * N.soft) / (2 * r), 0.006 / (depth * 2 - 0.5), Math.max(0.004, texel * 2));
    this.shadowed = true;
  }
  draw(draw) {
    const list = this.casters.children;
    // front faces, at full detail, give the nose and brow their shadows
    const undo = [];
    for (const root of list) {
      root.traverseVisible(m => {
        if (!m.isMesh || Array.isArray(m.material)) return;
        const mat = m.material, u = m.userData;
        if (!m.castShadow) { if (mat.transparent || u.soft || !m.isSkinnedMesh || m.geometry.drawRange.count === 0) return; m.castShadow = true; undo.push(() => { m.castShadow = false; }); }
        if (!u.fine) { const was = u.fine; u.fine = true; undo.push(() => { u.fine = was; }); }
        if (mat.shadowSide === null && mat.side === THREE.FrontSide && !m.customDepthMaterial) { mat.shadowSide = THREE.FrontSide; undo.push(() => { mat.shadowSide = null; }); }
      });
    }
    try { draw(); } finally { for (let i = undo.length - 1; i >= 0; i--) undo[i](); }
  }
}
