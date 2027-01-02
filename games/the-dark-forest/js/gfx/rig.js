// Light for people. Figures take the shadows and the gathered light of the place they stand in.
// What reaches each of them is held within the range a face can carry, and whoever is being filmed
// gets a soft key from the side of the strongest source and a rim behind, in the colour of that place.
import * as THREE from './three.js';
import { RIG, STRIDE } from './light.js';
import { falloff } from './voxels.js';
import { lum } from './daylight.js';
import { look } from './actors.js';

// hi, lo: most and least irradiance on a figure, after exposure. key, rim: strength of the rig.
export const RIG_TUNE = { hi: 2.5, lo: 1.15, ambHi: 1.3, sat: 0.75, key: 1.3, rim: 1.0, fill: 0.3, edge: 0.25, reach: 2.4, play: 0.4 };

const S = new Float32Array(STRIDE), UP = new THREE.Vector3(0, 1, 0);
const head = new THREE.Vector3(), toCam = new THREE.Vector3(), src = new THREE.Vector3(), t3 = new THREE.Vector3(), side = new THREE.Vector3(), keyD = new THREE.Vector3(), rimD = new THREE.Vector3();
const amb = new THREE.Color(), keyC = new THREE.Color(), c3 = new THREE.Color(), rimC = new THREE.Color(), hue = new THREE.Color();
const L_ = c => lum(c.r, c.g, c.b);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Let a figure receive the shadows of the world under its own exposure.
export function seat(f, R) {
  if (!R.q.field || f.o?.ghost || f.o?.receive === false) return f;
  const u = f.castU = { value: new THREE.Vector4(1, 1, 1, 1e4) };
  f.root.traverse(o => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    for (const m of [].concat(o.material)) {
      if (!m || m.isShaderMaterial || m.isMeshBasicMaterial || m.userData.cast) continue;
      m.userData.cast = true; m.defines = { ...(m.defines || {}), CAST_LIGHT: '' };
      const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); sh.uniforms.uCast = u; };
      m.customProgramCacheKey = () => key + '|cast'; m.needsUpdate = true;
    }
  });
  return f;
}

// What reaches a point: ambient irradiance, the strongest direct source and the direction it comes from.
export function lightAt(R, p, out = { amb: new THREE.Color(), key: new THREE.Color(), from: new THREE.Vector3(), dir: new THREE.Vector3(), sun: 1, direct: 0 }) {
  const s = R.field.sample(p.x, p.y, p.z, S);
  let vis = 1;
  if (s) { out.amb.setRGB(s[0], s[1], s[2]); vis = s[12]; out.dir.set(lum(s[3], s[4], s[5]), lum(s[6], s[7], s[8]), lum(s[9], s[10], s[11])); }
  else {
    const E = R.env?.E, k = R.scene.environmentIntensity * Math.PI;
    out.amb.setRGB(0, 0, 0);
    if (E) for (const e of E) { out.amb.r += e[0] * k / 6; out.amb.g += e[1] * k / 6; out.amb.b += e[2] * k / 6; }
    out.amb.add(c3.copy(R.hemi.color).lerp(R.hemi.groundColor, 0.5).multiplyScalar(R.hemi.intensity)); out.dir.set(0, 0, 0);
  }
  out.sun = vis;
  out.key.copy(R.sun.color).multiplyScalar(R.sun.intensity * (0.12 + 0.88 * vis)); out.from.copy(R.sunDir);
  let best = L_(out.key); out.direct = best;
  const lamp = (pos, col, i) => {
    if (i <= 0) return; const w = L_(col) * i; out.direct += w * 0.7;
    if (w > best) { best = w; out.key.copy(col).multiplyScalar(i); out.from.subVectors(pos, p).normalize(); }
  };
  for (const l of R.pool) if (l.intensity > 0) lamp(l.position, l.color, l.intensity * falloff(Math.max(0.7, l.position.distanceTo(p)), l.distance, l.decay));
  if (R.spotOn) for (const l of R.spots) if (l.intensity > 0) lamp(l.position, l.color, l.intensity * 0.8 * falloff(Math.max(0.7, l.position.distanceTo(p)), l.distance, l.decay));
  return out;
}
const A = { amb: new THREE.Color(), key: new THREE.Color(), from: new THREE.Vector3(), dir: new THREE.Vector3(), sun: 1, direct: 0 };

// Gains that bring the light on one figure into range.
export function expose(a, d, exp, T = RIG_TUNE) {
  const ga = clamp(T.ambHi / Math.max(1e-4, a * exp), 0.45, 1);
  const rest = Math.max(0.3, T.hi - a * ga * exp), gd = clamp(rest / Math.max(1e-4, d * exp), 0.35, 1);
  const total = (a * ga + d * gd * 0.6) * exp, lift = total < T.lo ? clamp(T.lo / Math.max(1e-3, total), 1, 1.8) : 1;
  return [gd * lift, ga * lift];
}

export class CastLight {
  constructor(R) { this.R = R; this.who = null; this.sign = 1; this.base = null; this.n = 0; }
  // Remember the fill and rim the look asked for.
  reset() { this.base = { fill: look.fill.value.clone(), rim: look.rim.value.clone() }; this.who = null; this.fresh = true; RIG.at.value.w = 0; this.R.post.lum.uniforms.uSubj.value.w = 0; }

  headOf(f) { f.headPos(head); if (head.lengthSq() === 0) { head.copy(f.root.position); head.y += f.eyeH || 1.6; } return head; }

  fit(f, exp, T, e) {
    if (!f.castU) return;
    const [gd, ga] = expose(L_(A.amb), A.direct, exp, T), u = f.castU.value, k = f.castSet ? e : 1; f.castSet = true;
    u.x += (gd - u.x) * k; u.y += (ga - u.y) * k; u.z = T.sat; u.w = T.hi * 1.3 / exp;
  }

  update(v, dt) {
    const R = this.R, env = v.sc.env;
    if (!R.q.field || !this.base || !env || env.rig === false) { RIG.at.value.w = 0; return; }
    const dark = R.air?.kind === 'night' ? 0.7 : R.air?.kind === 'dusk' ? 0.8 : env.noSky && (env.exp ?? 1) > 1.5 ? 0.9 : 1;
    const T = { ...RIG_TUNE, hi: RIG_TUNE.hi * dark * (R.air ? 1.25 : 1), lo: RIG_TUNE.lo * dark, ambHi: RIG_TUNE.ambHi * dark, ...(env.rig || {}), ...(globalThis.__RIG || {}) };
    const cam = R.cam.position, g = v.g, m = g.m, exp = (R.post.grade.uExp.value || 1) * 2 ** clamp(R.post.ev || 0, -1.5, 1.5);
    R.updateLights(0, v.focus);
    if (this.ev0 !== R.post.ev && R.post.evN < 3) this.fresh = true; this.ev0 = R.post.ev;
    const e = this.fresh || !dt ? 1 : 1 - Math.exp(-dt * 5);
    for (const f of v.figs.values()) if (f.root.visible && f.castU) { lightAt(R, this.headOf(f), A); this.fit(f, exp, T, e); }
    this.n++;
    v.crowd.forEach((c, i) => { if (c.f.castU && (this.fresh || !c.f.castSet || (i + this.n) % 20 === 0) && c.f.root.visible) { lightAt(R, this.headOf(c.f), A); this.fit(c.f, exp, T, 0.5); } });

    // the subject: whoever the shot is on, else the figure nearest what the camera looks at
    let who = v.talking && !v.cine ? v.shot?.subj : null, filmed = !!who;
    if (!who && (v.cine || v.talking || g.mode === 'rig' || g.mode === 'scan')) {
      let bd = 1e9; const at = g.mode === 'scan' && !v.cine ? t3.copy(cam).addScaledVector(R.cam.getWorldDirection(side), 4).clone() : v.camAt;
      for (const [a, f] of v.figs) { if (!f.root.visible || a.ghost) continue; this.headOf(f); const d = head.distanceTo(at) + head.distanceTo(cam) * 0.3; if (d < bd) { bd = d; who = a; } }
      filmed = !!who && cam.distanceTo(this.headOf(v.figs.get(who))) < 9;
    }
    who ||= m.hero && v.figs.get(m.hero)?.root.visible ? m.hero : null;
    const f = who && v.figs.get(who);
    this.fresh = false;
    const subj = R.post.lum.uniforms.uSubj.value; subj.w = 0;
    if (!f) { RIG.at.value.w = 0; return; }
    this.headOf(f); lightAt(R, head, A);
    const cut = who !== this.who || v.cutNow; this.who = who;
    if (filmed) { t3.copy(head).project(R.cam); if (t3.z < 1 && Math.abs(t3.x) < 1 && Math.abs(t3.y) < 1) subj.set(t3.x * 0.5 + 0.5, t3.y * 0.5 + 0.5, clamp(0.12 / (cam.distanceTo(head) * Math.tan(R.cam.fov * Math.PI / 360)), 0.06, 0.25), 0.6); }
    const u = f.castU?.value || { x: 1, y: 1 };
    const a = L_(A.amb) * u.y, d = A.direct * u.x, kl = L_(A.key);
    amb.copy(A.amb).multiplyScalar(1 / Math.max(L_(A.amb), 1e-4)).lerp(c3.setRGB(1, 1, 1), 0.35);
    if (kl > 1e-3) hue.copy(A.key).multiplyScalar(1 / kl).lerp(c3.setRGB(1, 1, 1), 0.4); else hue.copy(amb);

    // the old all-round fill and outline shrink to what the surroundings justify
    look.fill.value.copy(amb).multiplyScalar(Math.min(L_(this.base.fill), a / Math.PI * T.fill + 0.01 / exp));
    look.rim.value.copy(hue).lerp(amb, 0.5).multiplyScalar(Math.min(L_(this.base.rim), (a / Math.PI + d * 0.06) * T.edge + 0.008 / exp));

    // key from the side the strongest light comes from, swung to three-quarters off the lens
    toCam.subVectors(cam, head); toCam.y *= 0.3; if (toCam.lengthSq() < 1e-6) toCam.set(0, 0, 1); toCam.normalize();
    src.copy(kl > L_(A.amb) * 0.3 ? A.from : A.dir.lengthSq() > 1e-6 ? A.dir : R.sunDir).normalize();
    side.crossVectors(UP, toCam).normalize();
    const s = src.dot(side), fs = t3.set(Math.sin(f.root.rotation.y), 0, Math.cos(f.root.rotation.y)).dot(side);
    // where the source gives no clear side, light the far cheek
    if (cut) this.sign = Math.abs(s) > 0.3 ? Math.sign(s) : Math.abs(fs) > 0.2 ? Math.sign(fs) : (v.side || 1);
    const sg = this.sign;
    keyD.copy(toCam).multiplyScalar(0.6).addScaledVector(side, sg * 0.9).addScaledVector(UP, 0.55).normalize();
    rimD.copy(toCam).multiplyScalar(-0.7).addScaledVector(side, -sg * 0.8).addScaledVector(UP, 0.5).normalize();

    // make up what the face lacks, and give flat light some shape
    const facing = clamp(A.from.dot(toCam) * 0.6 + 0.4, 0, 1), have = (a + d * facing) * exp, want = (T.lo + T.hi) * 0.5;
    const on = filmed ? 1 : T.play;
    const k = clamp(Math.max(want - have, 0) * 0.9 + want * 0.3, 0, T.hi) * T.key * on / exp;
    keyC.copy(hue).lerp(amb, 0.3).multiplyScalar(k);
    rimC.copy(hue).multiplyScalar(want * 0.9 * T.rim * on / exp);

    const q = cut || !dt ? 1 : 1 - Math.exp(-dt * 4);
    RIG.keyDir.value.lerp(keyD, q).normalize(); RIG.rimDir.value.lerp(rimD, q).normalize();
    RIG.keyCol.value.lerp(keyC, q); RIG.rimCol.value.lerp(rimC, q);
    RIG.at.value.set(head.x, head.y - 0.4, head.z, filmed ? T.reach : T.reach * 0.8);
  }
}
