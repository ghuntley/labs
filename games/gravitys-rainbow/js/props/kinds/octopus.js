// Grigori: eight simulated arms, a breathing mantle and shifting chromatophores.
import * as THREE from '../../gfx/three.js';
import { uniform, vec3, mix, smoothstep, sin, varying, positionGeometry, length, dot } from '../../vendor/three.tsl.js';
import { PT } from '../tuning.js';
import { clamp, lerp, damp, smooth, Spring, noise1, num, wrap } from '../util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _d = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const UP = V(0, 1, 0);

function frameQ(dir, up, out) { // basis with z along dir, y toward up
  const z = _c.copy(dir).normalize(), x = _d.crossVectors(up, z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0).cross(z);
  x.normalize(); const y = _b.crossVectors(z, x);
  return out.setFromRotationMatrix(_m.makeBasis(x, y, z));
}

export default {
  own: true, reach: 1.6, lightY: 0.7, light: p => (p.tank ? { rim: 1.5 } : { person: true, occlude: true, radius: 0.6 * p.scale, height: p.scale }), lodK: 1.4, minLod: [2, 1, 0, 0, 0],
  pre(p) {
    p.U = { mood: uniform(0), flush: uniform(0), pale: uniform(0), time: uniform(0), wave: uniform(0.3) };
    // the game shrinks Grigori only to put him in the laboratory tank
    p.tank = p.opts.tank ?? (p.opts.scale ?? 1) < 0.75;
  },
  mat: {
    body(s, { own, q }) {
      const U = own.U, mk = s.mask, P = varying(positionGeometry);
      const chroma = mk.r, thin = mk.g, dors = mk.b;
      const rad = length(P.xz).add(P.y.mul(0.8));
      // passing clouds of pigment
      const cloud = sin(rad.mul(5).sub(U.time.mul(2.2)).add(chroma.mul(5))).mul(0.5).add(0.5);
      const slow = sin(P.x.mul(2.1).add(U.time.mul(0.37))).mul(sin(P.z.mul(1.7).sub(U.time.mul(0.29)).add(P.y.mul(3)))).mul(0.5).add(0.5);
      const drive = U.mood.mul(0.9).add(slow.mul(0.35)).add(cloud.mul(U.wave)).sub(0.25);
      const on = smoothstep(chroma.mul(0.8), chroma.mul(0.8).add(0.35), drive).mul(dors);
      const lum = dot(s.col, vec3(0.3, 0.6, 0.1));
      const red = mix(vec3(0.16, 0.018, 0.01), vec3(0.62, 0.09, 0.035), lum.mul(3.2).clamp(0, 1));
      let col = mix(s.col, red, on.mul(0.85));
      col = mix(col, vec3(0.78, 0.68, 0.6).mul(lum.mul(1.5).add(0.6)), U.pale.mul(dors).mul(smoothstep(0.2, 0.7, chroma.add(U.pale.mul(0.4)))).mul(0.8));
      col = mix(col, col.mul(vec3(0.45, 0.3, 0.3)), U.flush.mul(dors).mul(cloud));
      s.col = col;
      s.rough = mix(s.rough, s.rough.mul(0.75), dors);
      if (q.level > 0) {
        s.ext.sss = { color: [1.0, 0.36, 0.2], k: 0.9, thin: thin.mul(1.2), scatter: true };
      }
    },
  },
  init(p) {
    const A = p.man.arms, B = p.parts, n = A.n, nb = A.nb, tank = p.tank;
    const arms = [];
    for (let i = 0; i < n; i++) {
      const ang = (i + 0.5) * Math.PI * 2 / n, dir = V(Math.sin(ang), 0, Math.cos(ang));
      const inv = frameQ(dir, UP, new THREE.Quaternion()).invert();
      const seg = []; for (let k = 0; k < nb; k++) seg.push((A.t[k + 1] - A.t[k]) * A.len[i]);
      arms.push({ i, ang: wrap(ang), dir, inv, seg, len: A.len[i], side: Math.sign(dir.x), front: dir.z,
        bones: Array.from({ length: nb }, (_, k) => B[`a${i}_${k}`]),
        pos: Array.from({ length: nb + 1 }, () => V()), vel: Array.from({ length: nb + 1 }, () => V()), tgt: Array.from({ length: nb + 1 }, () => V()),
        ph: p.R() * 6.28, curl: (i % 2 ? 1 : -1) * (0.6 + p.R() * 0.6), roll: 0, rollT: 0, stiff: 1, explore: 0, reachW: 0 });
    }
    const S = { clip: 'idle', ct: 0, warn: 0, warnT: 0, w: { idle: 1, swim: 0, reach: 0, grab: 0 }, target: null, tw: 0, tl: V(0, 1, 3),
      mood: 0.15, pale: 0, gait: 0, lift: new Spring(PT.octoBodyLagHz, PT.octoBodyDamp), pitch: new Spring(PT.octoBodyLagHz, 0.5), lean: new Spring(2, 0.5),
      surge: new Spring(3, 0.45), puff: new Spring(2.5, 0.35), nextIdle: 3, blink: 0, nextBlink: 2, look: V(), init: false, loop: true };
    const rest = k => B[k].userData.rest;
    const toWorld = new THREE.Matrix4(), toLocal = new THREE.Matrix4();

    // Target shape of one arm in body space.
    function pose(a, root, t) {
      const w = S.w, g = S.gait + a.i * 2.4 + (a.i % 2) * 1.3;
      const pos = _a.copy(root); a.tgt[0].copy(pos);
      let yaw = a.ang, pitch = -0.35, roll = 0;
      const sd = a.side, outer = Math.abs(a.ang) / Math.PI; // 0 front .. 1 back
      // per-clip steering, evaluated per segment
      const idleN = noise1(t * 0.25 + a.i * 7.1, 1), idleM = noise1(t * 0.18 + a.i * 3.3, 2);
      // swim: front arms sweep forward and back; rear arms trail
      const stroke = Math.sin(g), pull = Math.cos(g);
      let baseYaw = a.ang + idleN * 0.25 * w.idle;
      const trail = sd * lerp(0.55, 2.75, outer) + sd * stroke * 0.35 * (1 - outer * 0.6);
      baseYaw = lerp(baseYaw, trail, w.swim * 0.8);
      const spread = sd * lerp(0.5, 2.6, outer);
      baseYaw = lerp(baseYaw, spread, Math.max(w.reach, S.warn) * 0.7);
      const gk = S.clip === 'grab' ? S.ct : 1;
      const open = S.clip === 'grab' ? smooth(gk / 0.12) * (1 - smooth((gk - 0.3) / 0.35)) : 0;
      const shut = S.clip === 'grab' ? smooth((gk - 0.25) / 0.3) : 0;
      baseYaw = lerp(baseYaw, sd * lerp(0.25, 2.4, outer) * (1 + open * 0.6), w.grab * 0.8);
      yaw = baseYaw;
      const rear = Math.max(S.warn, w.reach * 0.8);
      const raise = clamp(1.25 - outer * 1.9) ; // front arms go up
      const up = rear * raise + a.explore * 0.8;
      pitch = lerp(-0.45, 0.9, up);
      pitch = lerp(pitch, lerp(0.5, -0.1, shut) * (1 - outer) - 0.2 * outer, w.grab);
      if (tank) pitch = lerp(pitch, -0.9 + 0.3 * idleM, 0.8 * (1 - up));
      roll = up * 1.3 * -sd + w.grab * 0.8 * -sd * (1 - outer);
      const ground = tank ? -1e3 : 0;
      for (let k = 0; k < nb; k++) {
        const u = (k + 0.5) / nb, L = a.seg[k];
        // idle: lazy S with a coiled tip
        let cy = (Math.sin(u * 5 + a.ph + t * 0.5) * 0.16 + a.curl * smooth((u - 0.45) / 0.55) * 0.55 * (0.7 + 0.5 * idleM)) * (w.idle + 0.3);
        let cp = -0.25 * (1 - u) + 0.05;
        // swim: travelling wave
        cy = lerp(cy, Math.sin(u * 6 - g * 1.6) * 0.22 + sd * pull * 0.12 * (1 - outer) + a.curl * 0.2 * u * u, w.swim);
        cp = lerp(cp, -0.2 + Math.max(0, Math.sin(g - u * 3)) * 0.12 * (1 - outer * 0.5) * (u > 0.2 ? 1 : 0) - 0.06, w.swim);
        // raised threat: arch up and hook over
        const hook = -0.05 + (u > 0.55 ? 0.42 : -0.02) * (0.8 + 0.3 * Math.sin(t * 5 + a.ph));
        cp = lerp(cp, u < 0.2 ? 0.05 : -hook * 0.9 + 0.12 * Math.sin(t * 4 + u * 5 + a.ph), up);
        cy = lerp(cy, Math.sin(t * 3 + u * 4 + a.ph) * 0.12 + sd * 0.08, up);
        // grab: straight strike, then curl shut
        cy = lerp(cy, -sd * shut * 0.45 * u * (1 - outer * 0.7) + a.curl * 0.1 * outer, w.grab);
        cp = lerp(cp, -0.08 - shut * 0.35 * u, w.grab);
        if (tank) { cp += 0.16 * u + Math.sin(t * 0.8 + u * 4 + a.ph) * 0.08; cy *= 1.2; }
        yaw += cy; pitch = clamp(pitch + cp * (k ? 1 : 0.3), -1.4, 1.5);
        const cpch = Math.cos(pitch);
        pos.x += Math.sin(yaw) * cpch * L; pos.y += Math.sin(pitch) * L; pos.z += Math.cos(yaw) * cpch * L;
        const fl = ground + A.r[k + 1] * 0.75;
        if (pos.y < fl) { pos.y = fl; if (pitch < 0) pitch *= 0.3; }
        a.tgt[k + 1].copy(pos);
      }
      a.rollT = roll;
      // reaching for a target
      if (a.reachW > 0.001) {
        const d = _c.subVectors(S.tl, root), dist = d.length(), reachL = Math.min(dist, a.len * 0.97);
        d.normalize();
        const end = V().copy(root).addScaledVector(d, reachL); end.x += sd * 0.08; end.y += Math.sin(t * 3 + a.ph) * 0.05;
        const mid = V().copy(root).lerp(end, 0.5); mid.y += 0.35 + (a.len - reachL) * 0.5; mid.x += sd * (0.25 + (a.len - reachL) * 0.4);
        let acc = 0; const q = V();
        for (let k = 1; k <= nb; k++) {
          acc += a.seg[k - 1]; const u = acc / a.len, iu = 1 - u;
          q.set(0, 0, 0).addScaledVector(root, iu * iu).addScaledVector(mid, 2 * u * iu).addScaledVector(end, u * u);
          const wig = Math.sin(u * 7 - t * 5 + a.ph) * 0.06 * u; q.x += wig; q.y += Math.cos(u * 6 - t * 4) * 0.04 * u;
          if (u > 0.8) q.y += (u - 0.8) * 0.8;
          a.tgt[k].lerp(q, a.reachW);
        }
        a.rollT = lerp(a.rollT, -sd * 1.2, a.reachW);
      }
    }

    const bodyM = new THREE.Matrix4(), rootL = V(), tmp = V(), dirv = V(), upv = V();
    function update(dt) {
      const t = p.t + p.seed; S.ct += dt;
            // clip weights
      if (S.clip === 'grab' && S.ct > 1.1) { if (S.loop) S.ct = 0; else { S.clip = 'idle'; S.ct = 0; } }
      for (const c in S.w) S.w[c] = damp(S.w[c], S.clip === c ? 1 : 0, c === 'grab' && S.clip === 'grab' ? PT.octoGrabK : S.w.grab > 0.3 ? PT.octoRecoverK : PT.octoBlendK, dt);
      S.warn = damp(S.warn, S.warnT, S.warnT > S.warn ? PT.octoWarnK : 6, dt);
      const rear = Math.max(S.warn, S.w.reach * 0.75), grab = S.w.grab, swim = S.w.swim;
      S.tw = damp(S.tw, S.target ? 1 : 0, PT.octoReachK, dt);
      p.body.updateMatrixWorld(true); toWorld.copy(p.body.matrixWorld); toLocal.copy(toWorld).invert();
      if (S.target) { tmp.copy(S.target).applyMatrix4(toLocal); S.tl.lerp(tmp, S.tw < 0.05 ? 1 : 1 - Math.exp(-8 * dt)); }

      // idle business
      if ((S.nextIdle -= dt) < 0) { S.nextIdle = PT.octoIdleEveryS * (0.5 + p.R()); const a = arms[Math.floor(p.R() * n)]; a.exploreT = 2.5; if (p.R() < 0.5) S.flash = 1; }
      S.flash = damp(S.flash || 0, 0, 1.2, dt);

      // body
      const sp = p.speed / p.scale; S.gait += dt * (sp / PT.octoStrideM) * Math.PI * 2 * 0.6 + dt * swim * 1.5;
      const breath = Math.sin(t * PT.octoBreathHz * 6.283 * (1 + rear));
      const gk = S.ct, lunge = S.clip === 'grab' ? Math.sin(clamp(gk / 0.6) * Math.PI) : 0;
      const lift = S.lift.step(rear * PT.octoRearM + swim * -0.04 + lunge * 0.25 + (tank ? 0 : 0.06) + Math.sin(S.gait * 2) * 0.025 * swim + S.tw * 0.12, dt);
      const pitch = S.pitch.step(-rear * 0.45 + swim * 0.28 + lunge * 0.5 + S.tw * 0.1, dt);
      const surge = S.surge.step(-rear * 0.2 + lunge * 0.45, dt);
      const lean = S.lean.step(clamp(-p.turn * 0.08, -0.25, 0.25), dt);
      const body = B.body; body.position.copy(rest('body'));
      body.position.y += lift + (tank ? -0.55 + Math.sin(t * 0.7) * 0.06 : 0); body.position.z += surge;
      if (tank) body.position.z += 0.2;
      const lookYaw = S.tw > 0.01 ? clamp(Math.atan2(S.tl.x, S.tl.z), -0.6, 0.6) * S.tw : noise1(t * 0.3, 5) * 0.25;
      S.lookYaw = damp(S.lookYaw || 0, lookYaw, 3, dt);
      body.rotation.set(pitch, S.lookYaw * 0.5, lean + Math.sin(S.gait) * 0.05 * swim, 'YXZ');
      B.head.rotation.set(-pitch * 0.5 + noise1(t * 0.4, 8) * 0.06, S.lookYaw * 0.5, -lean * 0.5);
      const puff = S.puff.step(rear * 0.18 + lunge * -0.12, dt), br = 1 + breath * PT.octoBreathAmp + puff;
      B.mantle0.scale.set(br, br, 1 - (br - 1) * 0.5);
      B.mantle0.rotation.set(0.12 * swim - rear * 0.25 + Math.sin(t * 0.9) * 0.04 - S.pitch.v * 0.08, -S.lookYaw * 0.4 + clamp(-p.turn * 0.1, -0.3, 0.3), 0);
      B.mantle1.rotation.set(Math.sin(t * 0.9 - 0.8) * 0.05 - S.lift.v * 0.06, Math.sin(t * 0.6) * 0.05, 0);
      B.siphon.rotation.set(0, Math.sin(t * 1.3) * 0.2, 0); B.siphon.scale.setScalar(1 + Math.max(0, -breath) * 0.15);
      // eyes: blink by squeezing, small saccades
      if ((S.nextBlink -= dt) < 0) { S.blink = PT.octoBlinkS; S.nextBlink = 2.5 + p.R() * 4; S.sacc = (p.R() - 0.5) * 0.4; }
      S.blink = Math.max(0, S.blink - dt); const bl = Math.sin(S.blink / PT.octoBlinkS * Math.PI);
      for (const e of ['eyeL', 'eyeR']) { B[e].scale.set(1, 1 - bl * 0.8 + rear * 0.15, 1); B[e].rotation.y = damp(B[e].rotation.y, (S.sacc || 0) + S.lookYaw * 0.5, 18, dt); }

      // colour
      const moodT = clamp(0.12 + swim * 0.3 + S.tw * 0.25 + rear * 0.9 + grab);
      S.mood = damp(S.mood, moodT, rear > 0.3 ? 8 : PT.octoChromaK, dt);
      S.pale = damp(S.pale, (S.clip === 'grab' && gk < 0.25 ? 0.8 : 0) + S.flash * 0.5, 10, dt);
      p.U.mood.value = S.mood; p.U.pale.value = S.pale * (0.4 + 0.6 * (p.engine.comfort?.flash ?? 1)); p.U.time.value = t; p.U.wave.value = 0.25 + rear * 0.5; p.U.flush.value = rear * 0.6;

      // arms
      body.updateMatrix(); bodyM.makeTranslation(-rest('body').x, -rest('body').y, -rest('body').z).premultiply(body.matrix);
      const reset = !S.init || p.jumped; S.init = true;
      const steps = Math.max(1, Math.ceil(dt / 0.017)), h = dt / steps, gy = p.root.position.y;
      for (const a of arms) {
        a.exploreT = Math.max(0, (a.exploreT || 0) - dt); a.explore = damp(a.explore, a.exploreT > 0 && S.clip === 'idle' ? 1 : 0, 1.5, dt);
        const lead = a.i === 0 || a.i === n - 1 ? 1 : a.i === 1 || a.i === n - 2 ? 0.45 : 0;
        a.reachW = S.tw * lead * (1 - grab) * (1 - rear * 0.6);
        rootL.copy(a.dir).multiplyScalar(A.r0).setY(A.y0).applyMatrix4(bodyM);
        pose(a, rootL, t);
        a.roll = damp(a.roll, a.rollT, 6, dt);
        const stiffK = 1 + grab * 3 + rear * 0.8;
        for (let k = 0; k <= nb; k++) a.tgt[k].applyMatrix4(toWorld);
        a.pos[0].copy(a.tgt[0]);
        if (reset) for (let k = 0; k <= nb; k++) { a.pos[k].copy(a.tgt[k]); a.vel[k].set(0, 0, 0); }
        else for (let s = 0; s < steps; s++) {
          for (let k = 1; k <= nb; k++) {
            const u = k / nb, w = PT.octoArmStiffHz * 6.283 * lerp(1.6, PT.octoArmTipStiff * 1.6, u) * stiffK;
            const P = a.pos[k], v = a.vel[k], T = a.tgt[k];
            v.x += ((T.x - P.x) * w * w - 2 * PT.octoArmDamp * w * v.x) * h;
            v.y += ((T.y - P.y) * w * w - 2 * PT.octoArmDamp * w * v.y - (tank ? 0 : PT.octoArmGravity * p.scale * u)) * h;
            v.z += ((T.z - P.z) * w * w - 2 * PT.octoArmDamp * w * v.z) * h;
            P.addScaledVector(v, h);
          }
          for (let k = 1; k <= nb; k++) {
            const P = a.pos[k], O = a.pos[k - 1], L = a.seg[k - 1] * p.scale;
            dirv.subVectors(P, O); const d = dirv.length() || 1e-6;
            // allow a little muscular stretch when reaching
            const Lc = clamp(d, L * 0.8, L * (1.08 + a.reachW * 0.25));
            P.copy(O).addScaledVector(dirv, Lc / d);
            if (!tank) { const fl = gy + A.r[k] * 0.7 * p.scale; if (P.y < fl) { P.y = fl; if (a.vel[k].y < 0) a.vel[k].y = 0; } }
          }
        }
        // write bones
        upv.copy(UP).applyQuaternion(body.quaternion);
        const prevUp = tmp.copy(upv);
        for (let k = 0; k < nb; k++) {
          const b = a.bones[k];
          b.position.copy(a.pos[k]).applyMatrix4(toLocal);
          dirv.copy(a.pos[k + 1]).applyMatrix4(toLocal).sub(b.position);
          const len = dirv.length(); if (len < 1e-6) continue; dirv.divideScalar(len);
          frameQ(dirv, prevUp, _q);
          prevUp.set(0, 1, 0).applyQuaternion(_q);
          b.quaternion.copy(_q);
          if (a.roll) b.quaternion.multiply(_q.setFromAxisAngle(ZAX, a.roll * smooth(k / 5)));
          b.quaternion.multiply(a.inv);
        }
      }
    }
    return {
      S, arms,
      play(c, o) {
        if (!['idle', 'swim', 'reach', 'grab'].includes(c)) c = 'idle';
        if (c === S.clip && !(c === 'grab' && S.ct > 0.5)) return;
        S.clip = c; S.ct = 0; S.loop = o.loop ?? c !== 'grab';
        if (c === 'grab') { S.surge.kick(3); S.puff.kick(-2); }
      },
      set(k, v) {
        if (k === 'warn') S.warnT = clamp(num(v));
        else if (k === 'reach') S.target = v && Number.isFinite(v.x) ? (S.tv ||= V()).set(v.x, v.y, v.z) : null;
        else if (k === 'mood') S.mood = clamp(num(v));
      },
      update,
    };
  },
};
const ZAX = V(0, 0, 1);
