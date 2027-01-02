// The camera operator. Shots composed in lib/stage.js (`cover`) are rebuilt here around the head as it is
// really drawn, so a tight close-up holds whatever pose the animator gives the body. Also applies the
// per-shot exposure trim, handheld drift and lights, and hides actors a shot asks to keep out of frame.
import * as THREE from '../../../vendor/three.module.min.js';
import { compose, anchorOf, eyeOf, faceDir, rollFor } from '../lib/lens.js';
import { viewFov } from '../../../core/layout.js';
import { T } from '../lib/tuning.js';
import { portrait, clearGlow } from './portrait.js';

// The renderer's own shot lighting is used where it exists; this act's older rig covers renderers without it.
export function install(V) {
  operator(V);
  if (!V.R?.shotLight) portrait(V);
  else if (!V.finGlow && V.R.onBeforeRender) V.finGlow = V.R.onBeforeRender(() => clearGlow(V, V.g));
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _f = new THREE.Vector3(), _u = new THREE.Vector3();
const BONE = { chest: 'upperChest', body: 'hips', neck: 'neck', handR: 'handR', handL: 'handL', footR: 'footR', footL: 'footL', kneeR: 'shinR', kneeL: 'shinL' };

// Where a part of a drawn figure is, or null before it exists.
export function partOf(fig, part) {
  const B = fig?.bones; if (!B?.head) return null;
  if (part && !BONE[part] && B[part]) return B[part].getWorldPosition(_a).toArray();
  if (part && BONE[part]) {
    const b = B[BONE[part]]; if (!b) return null;
    b.getWorldPosition(_a);
    const tip = part === 'handR' ? B.middle1R : part === 'handL' ? B.middle1L : null;
    if (tip) _a.lerp(tip.getWorldPosition(_b), 0.8);
    return _a.toArray();
  }
  if (B.eyeL && B.eyeR) return B.eyeL.getWorldPosition(_a).lerp(B.eyeR.getWorldPosition(_b), 0.5).toArray();
  B.head.getWorldQuaternion(_q);
  return B.head.getWorldPosition(_a).addScaledVector(_u.set(0, 1, 0).applyQuaternion(_q), 0.08).addScaledVector(_f.set(0, 0, 1).applyQuaternion(_q), 0.08).toArray();
}

// Smooth, repeatable drift in -1..1.
const drift = (t, s) => (Math.sin(t * 1.1 + s) * 0.5 + Math.sin(t * 2.3 + s * 2.1) * 0.3 + Math.sin(t * 4.7 + s * 0.7) * 0.2);

// The trims of the shot in use, if any.
export function trimOf(g) {
  if (!g?.fin || g.fin.gen !== g.gen) return null;
  const c = g.cam; return c.mode === 'shot' ? c.s?.trim || null : c.mode === 'custom' || c.mode === 'orbit' ? g.fin.trim || null : null;
}

export function operator(V) {
  if (V.finOperator) return V.finOperator;
  const R = V.R; if (!R?.render || !R.camera) return null;
  const st = V.finOperator = { s: null, P: null, t: 0, spec: null, hidden: [], post: {}, lamps: [], lit: null, near: 0, moved: [] };
  const inner = R.render;
  const drop = () => { for (const l of st.lamps) l.l.remove(); st.lamps.length = 0; st.lit = null; };

  // Lights that belong to one shot.
  function light(X, g, P) {
    const want = X?.lamps || null;
    if (want !== st.lit || st.lamps.some(l => l.l.dead)) {
      drop(); st.lit = want;
      if (want && R.addLight && R.stashSet) for (const d of want) {
        const { at, to, lux, on, far, ...o } = d, spot = !!(to || o.target || o.type === 'spot');
        const l = R.addLight({ type: spot ? 'spot' : 'point', temp: true, noDim: true, bounce: 0, priority: 8, angle: 0.7, penumbra: 0.8, range: 6, fxShare: 0, volumetric: 0.2, beam: false, ...o, pos: o.pos || P, target: spot ? o.target || P : undefined });
        if (l) st.lamps.push({ l: l.light || l, d });
      }
    }
    if (!st.lamps.length) return;
    const cam = R.camera.position;
    for (const { l, d } of st.lamps) {
      const C = d.on ? (V.figs.get(d.on) && partOf(V.figs.get(d.on).fig)) || eyeOf(d.on) : P;
      let fx = cam.x - C[0], fz = cam.z - C[2]; const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
      const put = (v, o) => v.set(C[0] + fz * o[0] + fx * o[2], C[1] + o[1], C[2] - fx * o[0] + fz * o[2]);
      if (d.at) put(l.position, d.at);
      if (l.target && (d.to || (d.at && d.type === 'spot' && !d.target))) put(l.target.position, d.to || [0, 0, 0]);
      if (d.lux !== undefined) {
        const T2 = l.target && (d.to || d.target || d.type === 'spot') ? l.target.position.toArray() : C, r2 = Math.max(0.1, (l.position.x - T2[0]) ** 2 + (l.position.y - T2[1]) ** 2 + (l.position.z - T2[2]) ** 2);
        const live = R.exposure > 0 ? R.exposure : 1, steady = R.steadyExposure > 0 ? R.steadyExposure : live;
        l.intensity = d.lux * Math.PI * Math.min(r2, d.far ?? 36) / (live * 0.6 + steady * 0.4);
      } else if (d.intensity !== undefined) l.intensity = d.intensity;
    }
  }

  function operate(f) {
    const g = f.g;
    for (const r of st.hidden) r.visible = true; st.hidden.length = 0;
    if (!g?.fin || g.fin.gen !== g.gen || !f.figs) { if (st.lit) drop(); return f; }
    const c = g.cam, s = c.mode === 'shot' ? c.s : null, L = s?.lens, X = trimOf(g);
    if (X?.hide) for (const a of X.hide) { const r = V.figs.get(a)?.fig.root; if (r?.visible) { r.visible = false; st.hidden.push(r); } }
    if (X?.nudge) for (const [a, d] of X.nudge) { const r = V.figs.get(a)?.fig.root; if (r) { r.position.x += d[0]; r.position.y += d[1]; r.position.z += d[2]; r.updateMatrixWorld(true); st.moved.push(r, d); } }
    const cam = R.camera, sh = V.settings?.shake ?? 1, sw = V.settings?.motion ?? 1;
    const now = g.realTime ?? g.time;
    let focus = f.focus, P = null;
    const get = (a, part) => { const e = V.figs.get(a); return (e && a.visible && partOf(e.fig, part)) || eyeOf(a, part); };
    // leave the camera alone when something else has taken it over
    const mine = L && !c.blend && L.owns(c, s);
    if (L && mine) {
      P = anchorOf(L, get);
      const fresh = st.s !== s;
      if (fresh) { st.s = s; st.P = P; st.age = 0; st.spec = { ...L.spec }; }
      else {
        const dt = Math.max(0, Math.min(0.25, now - st.t)); st.age += dt;
        // settle onto the pose over the first moments, then follow gently
        const k = st.age < L.settle ? 30 : L.hold ? 0 : L.k, m = 1 - Math.exp(-k * dt);
        st.P = st.P.map((v, i) => v + (P[i] - v) * m);
      }
      if (L.face && (fresh || st.age < L.settle)) {
        const fig = V.figs.get(L.a)?.fig; st.spec = { ...L.spec };
        if (fig?.bones?.head) {
          fig.bones.head.getWorldQuaternion(_q);
          const F = _f.set(0, 0, 1).applyQuaternion(_q).toArray(), U = _u.set(0, 1, 0).applyQuaternion(_q).toArray();
          const d = faceDir(F, U, L.face[0], L.face[1]);
          st.spec.yaw1 += d.yaw - st.spec.yaw; st.spec.yaw = d.yaw; st.spec.up1 += d.up - st.spec.up; st.spec.up = d.up;
          if (L.level !== undefined) { const r = rollFor(d, U, L.level); st.spec.roll1 += r - st.spec.roll; st.spec.roll = r; }
        }
      }
      st.t = now;
      if (L.limit) { const e = st.P.map((v, i) => v - L.P0[i]), l = Math.hypot(...e); P = l > L.limit ? L.P0.map((v, i) => v + e[i] / l * L.limit) : st.P; } else P = st.P;
      const u = s.dur ? s.ease(Math.min(1, Math.max(0, s.t / s.dur))) : 1;
      const C = compose(st.spec, P, u);
      if (L.floor !== undefined && C.pos[1] < L.floor) C.pos[1] = L.floor;
      cam.position.set(C.pos[0] + c.shake[0] * sh, C.pos[1] + c.shake[1] * sh, C.pos[2]);
      cam.up.set(0, 1, 0); cam.lookAt(_a.fromArray(C.look)); cam.rotateZ(C.roll * (L.level !== undefined ? 1 : sw) + c.shake[2] * sh);
      const fov = viewFov(C.fov, cam.aspect);
      if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
      focus = c.focusOverride ?? C.focus;
      st.cam = C;
    } else { st.s = null; st.cam = null; }
    if (X?.focusOn) { const p = get(X.focusOn, X.focusPart); focus = Math.hypot(p[0] - cam.position.x, p[1] - cam.position.y, p[2] - cam.position.z); }
    if (X?.hand && sw > 0) {
      const k = X.hand * sw * T.handRad * Math.min(1.5, Math.max(0.5, cam.fov / 30)), t = now * (X.handRate || 1);
      cam.rotateY(drift(t, 1.3) * k); cam.rotateX(drift(t, 7.1) * k * 0.8); cam.rotateZ(drift(t * 0.7, 3.3) * k * 0.5); cam.updateMatrixWorld();
    }
    // close cameras may need a nearer clipping plane
    const near = X?.near || (mine && focus < 0.8 ? 0.03 : 0), base = g.setDef?.env?.near ?? 0.05;
    if (near || st.near) { const n = near ? Math.min(near, base) : base; st.near = near; if (cam.near !== n) { cam.near = n; cam.updateProjectionMatrix(); } }
    if (X?.lamps || st.lit) light(X, g, P || (c.subject?.height ? get(c.subject) : c.look));
    const ev = (X?.ev ?? 0) + (s && g.fin.ev ? g.fin.ev : 0);
    if (ev || X?.post) {
      for (const k in st.post) delete st.post[k];
      Object.assign(st.post, f.post, X?.post); if (ev) st.post.exposure = (st.post.exposure || 0) + ev;
      return { ...f, focus, post: st.post };
    }
    return focus === f.focus ? f : { ...f, focus };
  }

  R.render = function (f) {
    let o = f;
    if (f) try { o = operate(f); } catch (e) { if (!st.failed) { st.failed = true; console.error('operator', e); } o = f; }
    if (!st.moved.length) return inner.call(this, o);
    try { return inner.call(this, o); } finally {
      for (let i = 0; i < st.moved.length; i += 2) { const r = st.moved[i], d = st.moved[i + 1]; r.position.x -= d[0]; r.position.y -= d[1]; r.position.z -= d[2]; r.updateMatrixWorld(true); }
      st.moved.length = 0;
    }
  };
  return st;
}
