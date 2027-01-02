// The way mixed mouth shapes and exact eye angles reach a figure.
// A figure may take them directly: fig.setLips({A, E, I, O, U, M, F, L, S, C, jaw} | null) and
// fig.setGaze(yaw, pitch, vergence) or fig.setGaze(null), with fig.gazeRange = {side, up, down}.
// Figures of the cast that predate those calls are driven through their own face state; any other
// figure gets the leading viseme through setMouth and the eye angles on its eye bones.
import { qeuler } from './math.js';
import { SHAPES, NS, leadShape } from './lips.js';

const MORPH = SHAPES.map(s => (s === 'jaw' ? 'jaw' : 'v' + s));
const _q = new Float64Array(4), _q2 = new Float64Array(4);
const RANGE = { side: 0.32, up: 0.1, down: 0.2 }, WIDE = { side: 0.5, up: 0.3, down: 0.35 };

export function faceRig(fig) {
  if (fig.__rig) return fig.__rig;
  const F = fig.face, M = F?.K?.morphs;
  const inner = !!(M && F.vis && typeof F.update === 'function' && typeof F.evaluate === 'function' && typeof F.mouth === 'function' && M.vA && M.vM);
  const rig = { lips: false, gaze: false, range: fig.gazeRange || WIDE, mix: {}, release() {} };

  // ---- lips
  const one = (w, open) => {
    const j = leadShape(w), s = SHAPES[j];
    if (s === 'M' || s === 'F') fig.setMouth?.(Math.max(0.3, w[j]), s);
    else if (w[j] < 0.02) fig.setMouth?.(0, 'sil');
    else fig.setMouth?.(Math.min(1, Math.max(open, w[j]) * 1.15), s);
  };
  rig.setLips = one; rig.endLips = () => fig.setMouth?.(0, 'sil');
  if (typeof fig.setLips === 'function') {
    rig.lips = true;
    rig.setLips = w => { for (let j = 0; j < NS; j++) rig.mix[SHAPES[j]] = w[j]; fig.setLips(rig.mix); };
    rig.endLips = () => { fig.setLips(null); fig.setMouth?.(0, 'sil'); };
  } else if (inner) {
    rig.lips = true;
    const want = new Float32Array(NS), up = F.update, ev = F.evaluate, mo = F.mouth;
    let on = false, moved = false, mine = false;
    const pin = () => {
      const V = F.vis;
      for (const k in V) delete V[k];
      for (let j = 0; j < NS; j++) if (want[j] > 0.004) V[MORPH[j]] = want[j];
    };
    // anyone else calling setMouth takes the mouth back
    F.mouth = function (o, v) { if (!mine) on = false; return mo.call(this, o, v); };
    F.update = function (dt, active) {
      if (on) { pin(); if (moved) { this.dirty = true; moved = false; } }
      return up.call(this, dt, active);
    };
    F.evaluate = function () { if (on) pin(); return ev.call(this); };
    rig.setLips = w => {
      for (let j = 0; j < NS; j++) { const v = M[MORPH[j]] ? w[j] : 0; if (Math.abs(v - want[j]) > 0.003 || (v === 0 && want[j] !== 0)) { want[j] = v; moved = true; } }
      if (!on) { mine = true; fig.setMouth(0, 'sil'); mine = false; on = true; moved = true; }
    };
    rig.endLips = () => { if (!on) return; on = false; want.fill(0); mine = true; fig.setMouth(0, 'sil'); mine = false; };
    const hooks = [F.mouth, F.update, F.evaluate];
    rig.release = () => { on = false; if (F.mouth === hooks[0] && F.update === hooks[1] && F.evaluate === hooks[2]) { delete F.mouth; delete F.update; delete F.evaluate; } };
  }

  // ---- eyes
  const B = fig.bones || {}, L = B.eyeL, Rt = B.eyeR;
  const plain = (y, p, c) => {
    qeuler(_q, 0, -p, y - c, 0); L?.quaternion.set(_q[0], _q[1], _q[2], _q[3]);
    qeuler(_q, 0, -p, y + c, 0); Rt?.quaternion.set(_q[0], _q[1], _q[2], _q[3]);
  };
  rig.setGaze = plain; rig.endGaze = () => {};
  if (typeof fig.setGaze === 'function') {
    rig.gaze = true; rig.range = fig.gazeRange || RANGE;
    rig.setGaze = (y, p, c) => fig.setGaze(y, p, c); rig.endGaze = () => fig.setGaze(null);
  } else if (inner && L && Rt && Array.isArray(F.gaze) && Array.isArray(F.dart) && typeof fig.updateFace === 'function' && fig.eyeOut?.[1] && fig.eyeU?.uEyeRotL && fig.eyeU.uEyeRotR) {
    rig.gaze = true; rig.range = fig.gazeRange || RANGE;
    const up = fig.updateFace, rel = rig.release, m4 = fig.root.matrixWorld.clone();
    let on = false, gy = 0, gp = 0, gc = 0;
    fig.updateFace = function (dt, active) {
      if (!on) return up.call(this, dt, active);
      // the figure's own darts give way, and the lids follow where the eyes really point
      F.nextDart = 1e9; F.dart[0] = F.dart[1] = 0; if (F.dartT) F.dartT[0] = F.dartT[1] = 0;
      qeuler(_q, 0, -gp, gy, 0); L.quaternion.set(_q[0], _q[1], _q[2], _q[3]);
      const r = up.call(this, dt, active);
      if (F.lids > 0.9) return r;
      for (let i = 0; i < 2; i++) {
        const q = (i ? Rt : L).quaternion;
        qeuler(_q2, 0, -gp, gy + (i ? gc : -gc), 0); q.set(_q2[0], _q2[1], _q2[2], _q2[3]);
        fig.eyeOut[i].copy(q);
        (i ? fig.eyeU.uEyeRotR : fig.eyeU.uEyeRotL).value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
      }
      return r;
    };
    rig.setGaze = (y, p, c) => { on = true; gy = y; gp = p; gc = c; };
    rig.endGaze = () => { if (on) { on = false; F.nextDart = 0.5; } };
    const hook = fig.updateFace;
    rig.release = () => { rig.endGaze(); rel(); if (fig.updateFace === hook) delete fig.updateFace; };
  }
  const rel = rig.release;
  rig.release = () => { rel(); delete fig.__rig; };
  Object.defineProperty(fig, '__rig', { value: rig, configurable: true });
  return rig;
}
