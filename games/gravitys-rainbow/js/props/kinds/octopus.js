// Grigori: eight simulated arms, a breathing mantle and shifting chromatophores.
import * as THREE from '../../gfx/three.js';
import { uniform, vec2, vec3, float, mix, smoothstep, sin, varying, positionGeometry, length, dot, texture, uv, normalMap, normalize } from '../../vendor/three.tsl.js';
import { PT } from '../tuning.js';
import { clamp, lerp, damp, smooth, Spring, noise1, num, wrap } from '../util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _d = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const UP = V(0, 1, 0), ZAX = V(0, 0, 1), TAU = Math.PI * 2;

function frameQ(dir, up, out) { // basis with z along dir, y toward up
  const z = _c.copy(dir).normalize(), x = _d.crossVectors(up, z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0).cross(z);
  x.normalize(); const y = _b.crossVectors(z, x);
  return out.setFromRotationMatrix(_m.makeBasis(x, y, z));
}

// Resting character of each arm: coil direction and tightness, how far it rolls to show its suckers, how high it arches.
const HABIT = [[1, 0.9, 0.5, 0.3], [-1, 1.25, 0.0, 0.8], [1, 0.7, 0.9, 0.2], [-1, 1.1, 0.2, 0.5], [1, 1.3, 0.0, 0.4], [-1, 0.8, 0.7, 0.7], [1, 1.15, 0.3, 0.2], [-1, 0.75, 1.0, 0.6]];

export default {
  own: true, reach: 1.6, lightY: 0.6, lodK: 1.4, minLod: [2, 1, 0, 0, 0],
  light: p => (p.tank ? { rim: 1.6, gain: 1.2 } : { person: true, occlude: true, radius: 0.7 * p.scale, height: 0.9 * p.scale, fill: 0.6 }),
  pre(p) {
    p.U = { mood: uniform(0), flush: uniform(0), pale: uniform(0), time: uniform(0), wave: uniform(0.3) };
    // the game shrinks Grigori only to put him in the laboratory tank
    p.tank = p.opts.tank ?? (p.opts.scale ?? 1) < 0.75;
    if (p.tank) {
      // sit on the tank floor, face out through the glass and keep inside it
      const set = p.engine.set, T = set?.meta?.extra?.tank || {};
      p.body.rotation.y = T.yaw ?? (set?.id === 'visitation' ? -Math.PI / 2 : 0);
      p.box = T.box ? [T.box[0] / p.scale, T.box[1] / p.scale] : [3.2, 1.5];
    }
  },
  mat: {
    body(s, { own, q, extra }) {
      const U = own.U, mk = s.mask, P = varying(positionGeometry);
      const chroma = mk.r, thin = mk.g, dors = mk.b;
      const rad = length(P.xz).add(P.y.mul(0.6));
      const det = extra.detail && q.level > 0 ? texture(extra.detail, uv().mul(14)) : null;
      const speck = det ? det.b : float(0.3);
      // passing clouds of pigment run outward from the head
      const cloud = sin(rad.mul(4.2).sub(U.time.mul(2.0)).add(chroma.mul(3.5))).mul(0.5).add(0.5);
      const slow = sin(P.x.mul(1.9).add(U.time.mul(0.31))).mul(sin(P.z.mul(1.6).sub(U.time.mul(0.23)).add(P.y.mul(2.5)))).mul(0.5).add(0.5);
      const lum = dot(s.col, vec3(0.3, 0.6, 0.1)), rel = lum.div(0.13).clamp(0.3, 3);
      const order = chroma.mul(0.75).add(speck.mul(0.15));
      // threat: deep brick red with pale flecks left showing
      const drive = U.mood.mul(1.3).add(slow.mul(0.2)).add(cloud.mul(U.wave)).sub(0.3);
      const on = smoothstep(order, order.add(0.4), drive).mul(dors);
      const keep = smoothstep(2.2, 3.0, rel).oneMinus();
      const red = vec3(0.27, 0.04, 0.018).mul(rel.mul(0.8).add(0.2));
      let col = mix(s.col, red, on.mul(0.88).mul(keep.mul(0.6).add(0.4)));
      // blanching: chromatophores close and the pale layer beneath shows
      const inv = order.oneMinus();
      const off = smoothstep(inv, inv.add(0.4), U.pale.mul(1.3)).mul(dors);
      col = mix(col, vec3(0.62, 0.50, 0.40).mul(rel.mul(0.25).add(0.72)), off.mul(0.85));
      col = col.mul(float(1).sub(U.flush.mul(dors).mul(cloud).mul(0.45)));
      if (det) col = col.mul(float(1).sub(speck.mul(0.18).mul(dors)));
      s.col = col;
      if (q.level > 0) {
        s.ext.sss = { color: [1.0, 0.42, 0.24], k: 0.85, thin: thin.mul(1.1), scatter: true };
        if (s.nrm) {
          let n = s.nrm.mul(2).sub(1);
          if (det) { const dn = det.rg.mul(2).sub(1).mul(dors.mul(0.55).add(0.15)); n = normalize(vec3(n.xy.add(dn), n.z)); }
          s.normal = normalMap(n.mul(0.5).add(0.5), vec2(1, -1));
          // a film of water lies over the skin
          s.m.clearcoatNode = mix(float(0.2), float(0.55), dors).mul(smoothstep(0.2, 0.8, chroma).mul(0.6).add(0.4));
          s.m.clearcoatRoughnessNode = mix(float(0.28), float(0.12), smoothstep(0.3, 0.7, chroma));
          s.m.clearcoatNormalNode = normalMap(s.nrm, vec2(0.5, -0.5));
        }
      }
    },
  },
  init(p) {
    const A = p.man.arms, B = p.parts, n = A.n, nb = A.nb, tank = p.tank;
    const arms = [];
    for (let i = 0; i < n; i++) {
      const ang = (i + 0.5) * TAU / n, dir = V(Math.sin(ang), 0, Math.cos(ang));
      const inv = frameQ(dir, UP, new THREE.Quaternion()).invert();
      const seg = []; for (let k = 0; k < nb; k++) seg.push((A.t[k + 1] - A.t[k]) * A.len[i]);
      const h = HABIT[i % 8], arr = () => Array.from({ length: nb + 1 }, () => V()), rank = i < 4 ? i : 7 - i;
      arms.push({ i, ang: wrap(ang), dir, inv, seg, len: A.len[i], side: Math.sign(dir.x), rank,
        bones: Array.from({ length: nb }, (_, k) => B[`a${i}_${k}`]), pos: arr(), vel: arr(), tgt: arr(), alt: arr(),
        ph: p.R() * TAU, curl: h[0], coil: h[1], twist: h[2], arch: h[3], roll: 0, explore: 0, exploreT: 0, reachW: 0,
        gait: (i < 4 ? 0 : Math.PI) + rank * 1.9 });
    }
    const S = { clip: 'idle', ct: 0, warn: 0, warnT: 0, w: { idle: 1, swim: 0, reach: 0, grab: 0 }, target: null, tw: 0, tl: V(0, 1, 3),
      mood: 0.1, pale: 0, gait: 0, flash: 0, lookYaw: 0, sacc: 0, lift: new Spring(PT.octoBodyLagHz, PT.octoBodyDamp), pitch: new Spring(PT.octoBodyLagHz, 0.5), lean: new Spring(2, 0.5),
      surge: new Spring(3, 0.45), puff: new Spring(2.5, 0.35), sway: new Spring(1.6, 0.35), drag: new Spring(1.8, 0.35), nextIdle: 4, blink: 0, nextBlink: 4.5, init: false, loop: true };
    const rest = k => B[k].userData.rest;
    const toWorld = new THREE.Matrix4(), toLocal = new THREE.Matrix4();
    const eyeAx = [1, -1].map(s => V(p.man.eye[2], 0, -p.man.eye[0] * s).normalize());

    // Builds one arm by steering along its length; `f` fills in the turn for each segment.
    const st = { cy: 0, cp: 0, lift: 0 };
    function steer(a, root, out, yaw, pitch, f) {
      const pos = _a.copy(root); out[0].copy(pos);
      for (let k = 0; k < nb; k++) {
        const u = (k + 0.5) / nb, L = a.seg[k];
        st.cy = 0; st.cp = 0; st.lift = 0; f(u, k);
        yaw += st.cy; pitch = clamp(pitch + st.cp, -1.45, 1.5);
        const c = Math.cos(pitch);
        pos.x += Math.sin(yaw) * c * L; pos.y += Math.sin(pitch) * L; pos.z += Math.cos(yaw) * c * L;
        const fl = A.r[k + 1] * 0.72 + st.lift;
        if (pos.y < fl) { pos.y = fl; if (pitch < 0) pitch = lerp(pitch, 0, 0.75); }
        out[k + 1].copy(pos);
      }
    }
    const blend = (a, w) => { for (let k = 1; k <= nb; k++) a.tgt[k].lerp(a.alt[k], w); };

    function idle(a, root, t, out) {
      const n1 = noise1(t * 0.22 + a.i * 7.1, 1), n2 = noise1(t * 0.16 + a.i * 3.3, 2);
      const yaw = (tank ? a.side * lerp(0.7, 2.45, a.rank / 3) : a.ang) + n1 * 0.18;
      const coil = a.coil * (tank ? 1.25 : 1) * (0.85 + 0.25 * n2);
      steer(a, root, out, yaw, -0.6, u => {
        const c = smooth((u - 0.25) / 0.6);
        st.cy = Math.sin(u * 6.5 + a.ph + t * 0.45) * 0.22 * (1 - c) - a.curl * 0.14 * (1 - c) * smooth(u / 0.2) + a.curl * (c * c * 0.85 + c * 0.2) * coil;
        st.cp = u < 0.25 ? 0.12 : 0.02;
        st.lift = (u > 0.15 && u < 0.6 ? Math.sin((u - 0.15) * 7) * 0.12 * a.arch : 0) + (u > 0.85 ? (u - 0.85) * 0.6 * a.twist : 0);
      });
    }
    function crawl(a, root, t, out) {
      // each arm reaches ahead, plants and is drawn back while its neighbours alternate
      const g = S.gait + a.gait, sd = a.side, r = a.rank / 3;
      const cyc = Math.sin(g), up = Math.max(0, -Math.cos(g)), ext = 0.5 - 0.5 * Math.sin(g - 0.6);
      steer(a, root, out, sd * (lerp(0.5, 2.7, r) + lerp(0.3, 0.2, r) * cyc), -0.6, u => {
        const c = smooth((u - 0.35) / 0.65);
        st.cy = Math.sin(u * 7 - g * 1.5) * 0.14 + sd * 0.08 * (1 - c) * (0.5 + 0.5 * cyc) + a.curl * c * lerp(0.6, 0.2, ext);
        st.cp = u < 0.2 ? 0.14 : 0;
        st.lift = up * Math.sin(clamp((u - 0.2) / 0.7) * Math.PI) * 0.16 * (1 - r * 0.5);
      });
    }
    function threat(a, root, t, out) {
      // the web opens like a cloak and the front arms rear, suckers outward
      const sd = a.side, r = a.rank, wob = Math.sin(t * 4.5 + a.ph);
      steer(a, root, out, sd * [0.95, 1.55, 2.15, 2.75][r], [0.2, -0.1, -0.7, -0.8][r], u => {
        const c = smooth((u - 0.35) / 0.65), wave = Math.sin(t * 5 - u * 6 + a.ph) * 0.06;
        if (r === 0) { st.cp = (u < 0.45 ? 0.15 : 0.05) - c * c * 0.8 + wave; st.cy = sd * (u < 0.4 ? 0.08 : -c * 0.35) + wave; }
        else if (r === 1) { st.cp = (u < 0.4 ? 0.1 : 0) + c * 0.55 + wave; st.cy = -sd * (0.05 + c * 0.1) + wave; }
        else { st.cp = 0.05; st.cy = a.curl * c * 0.7 + wob * 0.03; }
      });
    }
    function strike(a, root, t, out, gk) {
      const sd = a.side, r = a.rank, shut = smooth((gk - 0.22) / 0.35), fling = smooth(gk / 0.15), front = r < 2 ? 1 : 0.3;
      steer(a, root, out, sd * lerp([0.7, 1.4, 2.0, 2.7][r], [0.4, 0.95, 1.8, 2.6][r], fling), lerp([0.45, 0.25, -0.6, -0.7][r], [0.05, -0.05, -0.6, -0.7][r], shut), u => {
        const c = smooth((u - 0.3) / 0.7);
        st.cy = -sd * shut * (0.06 + c * 0.45) * front + a.curl * c * 0.5 * (1 - front);
        st.cp = -0.02 - shut * c * 0.25 * front + (1 - shut) * c * 0.3 * front;
      });
    }
    function probe(a, root, t, out) {
      steer(a, root, out, a.ang + Math.sin(t * 0.7 + a.ph) * 0.3, 0.1, u => {
        st.cp = (u < 0.4 ? 0.16 : -0.05) - smooth((u - 0.6) / 0.4) * 0.45 + Math.sin(t * 2 - u * 5) * 0.06;
        st.cy = Math.sin(t * 1.3 - u * 4 + a.ph) * 0.1;
      });
    }
    const e1 = V(), e2 = V(), qq = V();
    function reach(a, root, t, out) {
      const d = _c.subVectors(S.tl, root), dist = d.length(), L = Math.min(dist, a.len * 0.95); d.normalize();
      const slack = a.len - L;
      e2.copy(root).addScaledVector(d, L * (a.rank ? 0.8 : 1)); e2.x += a.side * (0.12 + a.rank * 0.3); e2.y += Math.sin(t * 2.5 + a.ph) * 0.06 - a.rank * 0.3;
      e1.copy(root).lerp(e2, 0.45); e1.y += 0.3 + slack * 0.35; e1.x += a.side * (0.2 + slack * 0.45 + a.rank * 0.3);
      out[0].copy(root); let acc = 0;
      for (let k = 1; k <= nb; k++) {
        acc += a.seg[k - 1]; const u = acc / a.len, iu = 1 - u;
        qq.set(0, 0, 0).addScaledVector(root, iu * iu).addScaledVector(e1, 2 * u * iu).addScaledVector(e2, u * u);
        qq.x += Math.sin(u * 7 - t * 4.5 + a.ph) * 0.05 * u; qq.y += Math.cos(u * 6 - t * 4 + a.ph) * 0.04 * u;
        const tip = Math.max(0, u - 0.78) / 0.22; qq.y += tip * tip * 0.16; qq.z -= tip * tip * 0.1;
        out[k].copy(qq);
      }
    }

    const bodyM = new THREE.Matrix4(), rootL = V(), tmp = V(), dirv = V(), upv = V(), prevUp = V();
    function update(dt) {
      const t = p.t + p.seed; S.ct += dt;
      if (S.clip === 'grab' && S.ct > 1.1) { if (S.loop) S.ct = 0; else { S.clip = 'idle'; S.ct = 0; } }
      for (const c in S.w) S.w[c] = damp(S.w[c], S.clip === c ? 1 : 0, c === 'grab' && S.clip === 'grab' ? PT.octoGrabK : S.w.grab > 0.3 ? PT.octoRecoverK : PT.octoBlendK, dt);
      // the warning reads at once, then builds
      S.warn = damp(S.warn, S.warnT > 0 ? 0.45 + 0.55 * S.warnT : 0, S.warnT > 0 ? PT.octoWarnK : 6, dt);
      const rear = Math.max(S.warn, S.w.reach * 0.8), grab = S.w.grab, swim = S.w.swim;
      S.tw = damp(S.tw, S.target ? 1 : 0, PT.octoReachK, dt);
      p.body.updateMatrixWorld(true); toWorld.copy(p.body.matrixWorld); toLocal.copy(toWorld).invert();
      if (S.target) { tmp.copy(S.target).applyMatrix4(toLocal); S.tl.lerp(tmp, S.tw < 0.05 ? 1 : 1 - Math.exp(-8 * dt)); }
      const near = 1 - smooth((Math.hypot(S.tl.x, S.tl.z) - 3.2) / 2.5);

      if ((S.nextIdle -= dt) < 0) { S.nextIdle = PT.octoIdleEveryS * (0.6 + p.R()); arms[Math.floor(p.R() * n)].exploreT = 3; if (p.R() < 0.4) S.flash = 1; }
      S.flash = damp(S.flash, 0, 0.8, dt);

      // body
      const sp = p.speed / p.scale; S.gait += dt * ((sp / PT.octoStrideM) * TAU * 0.7 + swim * 1.2);
      const breath = Math.sin(t * PT.octoBreathHz * TAU);
      const gk = S.clip === 'grab' ? S.ct : 1.1, lunge = S.clip === 'grab' ? Math.sin(clamp(gk / 0.7) * Math.PI) : 0;
      const want = S.tw * near;
      const lift = S.lift.step(rear * PT.octoRearM + swim * 0.03 + lunge * 0.12 + (tank ? 0.0 + Math.sin(t * 0.6) * 0.03 : 0.04) + Math.sin(S.gait * 2) * 0.03 * swim + want * 0.1, dt);
      const pitch = S.pitch.step(-rear * 0.22 + swim * 0.15 + lunge * 0.2 + want * 0.08, dt);
      const surge = S.surge.step(-rear * 0.15 + lunge * 0.4, dt);
      const lean = S.lean.step(clamp(-p.turn * 0.08, -0.25, 0.25), dt);
      const body = B.body; body.position.copy(rest('body'));
      body.position.y += lift; body.position.z += surge; body.position.x += Math.sin(S.gait) * 0.04 * swim;
      const lookYaw = S.tw > 0.01 ? clamp(Math.atan2(S.tl.x, S.tl.z), -0.6, 0.6) * S.tw : noise1(t * 0.3, 5) * 0.3;
      S.lookYaw = damp(S.lookYaw, lookYaw, 3, dt);
      body.rotation.set(pitch, S.lookYaw * 0.4, lean + Math.sin(S.gait) * 0.06 * swim, 'YXZ');
      B.head.rotation.set(-pitch * 0.75 + noise1(t * 0.4, 8) * 0.05, S.lookYaw * 0.5, -lean * 0.5);
      // the mantle breathes, swells in threat and trails the body's motion
      const puff = S.puff.step(rear * 0.16 - lunge * 0.14, dt), br = 1 + breath * PT.octoBreathAmp + puff;
      const drag = S.drag.step(clamp(S.lift.v * 0.25 + S.surge.v * 0.1, -0.4, 0.4), dt), sway = S.sway.step(clamp(-p.turn * 0.15, -0.35, 0.35) + Math.sin(S.gait) * 0.08 * swim, dt);
      B.mantle0.scale.set(br, br, 1 - (br - 1) * 0.4);
      B.mantle0.rotation.set(0.05 * swim + rear * 0.35 - 0.15 * (1 - swim) * (1 - rear) + Math.sin(t * 0.9) * 0.03 - drag * 0.5, -S.lookYaw * 0.3 + sway, 0);
      B.mantle1.rotation.set(Math.sin(t * 0.9 - 0.8) * 0.04 - drag * 0.4 - 0.1, sway * 0.6 + Math.sin(t * 0.6) * 0.04, 0);
      B.siphon.rotation.set(0, Math.sin(t * 1.3) * 0.2, 0); B.siphon.scale.setScalar(1 + Math.max(0, -breath) * 0.12);
      // eyes: lids drop to blink, small saccades
      if ((S.nextBlink -= dt) < 0) { S.blink = PT.octoBlinkS; S.nextBlink = 3 + p.R() * 4; S.sacc = (p.R() - 0.5) * 0.35; }
      S.blink = Math.max(0, S.blink - dt); const bl = Math.sin(S.blink / PT.octoBlinkS * Math.PI);
      for (let j = 0; j < 2; j++) {
        const e = j ? 'R' : 'L', eye = B['eye' + e];
        eye.rotation.y = damp(eye.rotation.y, S.sacc + S.lookYaw * 0.4, 18, dt);
        B['lid' + e]?.quaternion.setFromAxisAngle(eyeAx[j], lerp(-1.3 - rear * 0.2, -0.1, bl));
      }

      // colour
      const moodT = clamp(0.08 + swim * 0.18 + S.tw * 0.2 + rear * 0.95 + grab);
      S.mood = damp(S.mood, moodT, rear > 0.3 ? 8 : PT.octoChromaK, dt);
      S.pale = damp(S.pale, (S.clip === 'grab' && gk < 0.2 ? 0.35 : 0) + S.flash * 0.5, 9, dt);
      p.U.mood.value = S.mood; p.U.pale.value = S.pale * (0.4 + 0.6 * (p.engine.comfort?.flash ?? 1)); p.U.time.value = t; p.U.wave.value = 0.18 + rear * 0.4 + swim * 0.1; p.U.flush.value = rear * 0.4;

      // arms
      body.updateMatrix(); bodyM.makeTranslation(-rest('body').x, -rest('body').y, -rest('body').z).premultiply(body.matrix);
      const reset = !S.init || p.jumped; S.init = true;
      const steps = Math.max(1, Math.ceil(dt / 0.017)), h = dt / steps, gy = p.root.position.y;
      for (const a of arms) {
        a.exploreT = Math.max(0, a.exploreT - dt); a.explore = damp(a.explore, a.exploreT > 0 && S.clip === 'idle' ? 1 : 0, 1.4, dt);
        const lead = a.rank === 0 ? 1 : a.rank === 1 ? 0.5 : 0;
        a.reachW = S.tw * lead * lerp(0.35, 1, near) * (1 - grab) * (1 - rear * 0.85);
        rootL.copy(a.dir).multiplyScalar(A.r0).setY(A.y0).applyMatrix4(bodyM);
        idle(a, rootL, t, a.tgt); let roll = a.twist * 1.3 * a.curl;
        if (a.explore > 0.001) { probe(a, rootL, t, a.alt); blend(a, a.explore); roll = lerp(roll, 1.2 * a.curl, a.explore); }
        if (swim > 0.001) { crawl(a, rootL, t, a.alt); blend(a, swim); roll = lerp(roll, a.twist * 0.5 * a.curl, swim); }
        if (a.reachW > 0.001) { reach(a, rootL, t, a.alt); blend(a, a.reachW); roll = lerp(roll, -a.side * 1.4, a.reachW); }
        if (rear > 0.001) { threat(a, rootL, t, a.alt); blend(a, rear); roll = lerp(roll, a.rank < 2 ? -a.side * 2.2 : 0.6 * a.curl, rear); }
        if (grab > 0.001) { strike(a, rootL, t, a.alt, gk); blend(a, grab); roll = lerp(roll, a.rank < 2 ? -a.side * 1.6 : 0, grab); }
        if (p.box) for (let k = 1; k <= nb; k++) { const q = a.tgt[k], o = p.box[1] * 0.6, e = Math.abs(q.z) - o; if (e > 0) { const m = p.box[1] - o; q.z = Math.sign(q.z) * (o + m * (1 - Math.exp(-e / m))); q.y += e * 0.5; } q.x = clamp(q.x, -p.box[0], p.box[0]); }
        a.roll = reset ? roll : damp(a.roll, roll, 5, dt);
        const stiffK = 1 + grab * 5 + rear;
        for (let k = 0; k <= nb; k++) a.tgt[k].applyMatrix4(toWorld);
        a.pos[0].copy(a.tgt[0]);
        if (reset) for (let k = 0; k <= nb; k++) { a.pos[k].copy(a.tgt[k]); a.vel[k].set(0, 0, 0); }
        else for (let s = 0; s < steps; s++) {
          for (let k = 1; k <= nb; k++) {
            const u = k / nb, w = PT.octoArmStiffHz * TAU * lerp(1.8, PT.octoArmTipStiff * 1.8, u) * stiffK;
            const P = a.pos[k], v = a.vel[k], T = a.tgt[k];
            v.x += ((T.x - P.x) * w * w - 2 * PT.octoArmDamp * w * v.x) * h;
            v.y += ((T.y - P.y) * w * w - 2 * PT.octoArmDamp * w * v.y - PT.octoArmGravity * p.scale * u * (tank ? 0.3 : 1)) * h;
            v.z += ((T.z - P.z) * w * w - 2 * PT.octoArmDamp * w * v.z) * h;
            P.addScaledVector(v, h);
          }
          for (let k = 1; k <= nb; k++) {
            const P = a.pos[k], O = a.pos[k - 1], L = a.seg[k - 1] * p.scale;
            dirv.subVectors(P, O); const d = dirv.length() || 1e-6;
            P.copy(O).addScaledVector(dirv, clamp(d, L * 0.85, L * (1.06 + a.reachW * 0.2)) / d);   // muscle gives a little
            const fl = gy + A.r[k] * 0.68 * p.scale;
            if (P.y < fl) { P.y = fl; if (a.vel[k].y < 0) a.vel[k].y = 0; a.vel[k].x *= 0.97; a.vel[k].z *= 0.97; }
          }
        }
        upv.copy(UP).applyQuaternion(body.quaternion); prevUp.copy(upv);
        for (let k = 0; k < nb; k++) {
          const b = a.bones[k];
          b.position.copy(a.pos[k]).applyMatrix4(toLocal);
          dirv.copy(a.pos[k + 1]).applyMatrix4(toLocal).sub(b.position);
          const len = dirv.length(); if (len < 1e-6) continue; dirv.divideScalar(len);
          if (Math.abs(dirv.y) < 0.7) prevUp.lerp(upv, 0.3);   // lying flat, the back of the arm faces the sky
          frameQ(dirv, prevUp, _q);
          prevUp.set(0, 1, 0).applyQuaternion(_q);
          b.quaternion.copy(_q);
          if (a.roll) b.quaternion.multiply(_q.setFromAxisAngle(ZAX, a.roll * smooth((k / nb - 0.12) / 0.4)));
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
