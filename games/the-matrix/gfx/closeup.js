// Characters in close-up on desktop `high` and up: light spreading under skin in screen space,
// fine shadows and occlusion on faces, and a mark on hair for temporal antialiasing.
// Skin and hair write two extra targets beside the picture while they are drawn.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './closeupglsl.js';
import { TUNE } from './tuning.js';
import { lampAt } from './contact.js';
import { G } from './shaders.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- diffusion profile
// Burley's normalised diffusion. d is the shape parameter; the mean radius is 2.5 d.
export const burleyCdf = (r, d) => 1 - 0.25 * Math.exp(-r / d) - 0.75 * Math.exp(-r / (3 * d));
export const burleyPdf = (r, d) => (Math.exp(-r / d) + Math.exp(-r / (3 * d))) / (4 * d);
export function burleyRadius(u, d) {
  let lo = 0, hi = d * 40;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (burleyCdf(m, d) < u) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// n samples over the disc, drawn for the widest channel. ratio: d of each channel relative to it.
export function scatterKernel(n, ratio = [1, 0.4, 0.22]) {
  const pos = [], w = [];
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * 0.97, r = burleyRadius(u, 1), a = i * 2.39996323;
    pos.push([Math.cos(a) * r, Math.sin(a) * r]);
    const p = burleyPdf(r, 1);
    w.push(ratio.map(k => burleyPdf(r, k) / p));
  }
  for (let c = 0; c < 3; c++) { const s = w.reduce((t, v) => t + v[c], 0); for (const v of w) v[c] /= s; }
  return { pos, w };
}

// ---------------------------------------------------------------- which materials take part
// 1 skin, 2 hair, 0 neither.
export function closeupKind(m) {
  if (!m?.isMeshStandardMaterial || m.transparent || m.colorWrite === false || m.depthWrite === false || m.transmission > 0) return 0;
  if (m.blending !== THREE.NormalBlending && m.blending !== THREE.NoBlending) return 0;
  const u = m.userData || {}, d = m.defines || {};
  if (u.mx) return 0;
  if (u.scatter !== undefined && u.scatter !== null) return u.scatter === false || u.scatter === 0 ? 0 : 1;
  if (u.strands || u.hair) return 2;
  if (d.C_MOUTH) return 0;
  if (d.C_SKIN || u.kind === 'skin' || u.kind === 'body') return 1;
  if (d.C_HAIR || u.kind === 'hair') return 2;
  return 0;
}
const amountOf = m => (typeof m.userData?.scatter === 'number' ? clamp(m.userData.scatter, 0, 1) : 1);
// Body effects that lay something else over the skin (code, morphing, glow, flashes, ghosting).
export function overlaid(m) {
  const f = m.userData?.u?.uFx?.value; if (!f?.[2]) return false;
  return f[0].y > 0 || f[0].z > 0 || f[0].w > 0 || f[2].y > 0 || f[2].z > 0;
}
// What of a material's settings is compiled into its program.
export const closeupKey = m => (typeof m.userData?.scatter === 'number' ? '|s' + amountOf(m).toFixed(2) : '');

// Index of the brace that closes main().
function endOfMain(fs) {
  const m = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/.exec(fs);
  if (!m) return -1;
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < fs.length; i++) {
    const c = fs.charCodeAt(i);
    if (c === 123) depth++; else if (c === 125 && --depth === 0) return i;
  }
  return -1;
}

const PRE = 'cAlb = material.diffuseColor; material.diffuseColor = vec3(1.0);';
const WRAP_OLD = 'vec3 w = vec3(0.40, 0.17, 0.11) * (0.6 + 0.8 * cSSS)';
const WRAP_NEW = /float k = \([\d.]+ \+ [\d.]+ \* cSSS\)/;
const BACK = 'if (bk > 1e-6) cThru += cThrough(normalize(vec3(bh.x / bk, 0.25, bh.y / bk)), V, cNg, cThin) * bk;';
const THRU = 'thru = cThru * ';
const CUT = 'if (a < uHairP.w + (dith - 0.5) * (softH ? 0.0 : 0.36)) discard;';
// Adds the extra outputs to a compiled character shader. Every program drawn with those targets
// bound must write them, so a shader of unknown shape writes nothing of use.
export function patchCloseup(sh, kind, m) {
  let fs = sh.fragmentShader;
  const known = fs.includes('vec3 totalDiffuse') && (fs.includes('#include <opaque_fragment>') || fs.includes('gl_FragColor = vec4( outgoingLight, diffuseColor.a );'));
  const k = amountOf(m);
  // code that sets these itself is left to it
  const own = /\bmxScatter\s*[-+*/]?=[^=]/.test(fs);
  if (kind === 1 && known && !own && fs.includes(PRE) && fs.includes('float cSSS')) {
    // the cast's own measure of spread
    let pre = `mxScatter = clamp(cSSS * 1.15, 0.0, 1.0)${fs.includes('float cIn') ? ' * (1.0 - cIn)' : ''}${fs.includes('float cMetal') ? ' * (1.0 - cMetal)' : ''} * mxScatter;\n`;
    if (fs.includes('float cThin')) pre += 'mxThin = 0.1 + 0.9 * clamp(cThin * 1.5, 0.0, 1.0);\n';
    // part of its wrapped diffuse gives way to the real thing
    const keep = ' * mix(1.0, MX_CLOSE.y, MX_CLOSE.x)';
    if (fs.includes(WRAP_OLD)) fs = fs.replace(WRAP_OLD, WRAP_OLD + keep);
    else if (WRAP_NEW.test(fs)) fs = fs.replace(WRAP_NEW, s => s + keep);
    else pre += 'if (MX_CLOSE.x > 0.0 && cSSS > 0.02) cSSS = max(0.02, cSSS * mix(1.0, MX_CLOSE.y, MX_CLOSE.x));\n';
    fs = fs.replace(PRE, () => pre + PRE);
    // light measured through thin flesh joins the cast's own, under the same gain and limits
    if (fs.includes(THRU) && fs.includes('vec3 cThru = vec3(0.0)')) {
      fs = fs.replace(BACK, () => BACK.replace('* bk;', '* bk * (1.0 - 0.6 * mxMeasured);')).replace(THRU, () => 'cThru += mxThrough; mxThrough = vec3(0.0);\n    ' + THRU);
    }
  }
  if (kind === 2 && known && fs.includes(CUT)) fs = fs.replace(CUT, () => CUT + ' mxCoverA = softH ? 1.0 : clamp((a - uHairP.w) / 0.36 + 0.5, 0.0, 1.0);');
  let e = endOfMain(fs); if (e < 0) e = fs.lastIndexOf('}');
  sh.fragmentShader = S.OUT_PARS.replace('mxScatter = 1.0', `mxScatter = ${k.toFixed(3)}`) + fs.slice(0, e) + (known ? S.OUT_MAIN : '\nmxOutA = vec4(0.0); mxOutB = vec4(0.0);\n') + fs.slice(e);
  return known;
}

// ---------------------------------------------------------------- runtime
const v4 = () => ({ value: new THREE.Vector4() }), tx = () => ({ value: null });
const arr = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
const profileOf = s => { const p = s?.profile; return Array.isArray(p) && p.length === 3 && p.every(v => v > 0) ? p : TUNE.sssProfile; };
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _l = new THREE.Vector3(), _c = new THREE.Color();

export function createCloseup(R, globals, slot) {
  const r3 = R.renderer;
  let T = null, live = false, bound = false, drawn = 0, hairDrawn = 0;
  const heads = [], pool = [];
  const C = {
    info: { on: false, heads: 0, draws: 0, hair: 0 },
    strength: 1, fine: 1, near: 0, fineNear: 0,
    get targets() { return T; },
    get active() { return live; },
    get wrote() { return drawn > 0; },
    get hair() { return hairDrawn > 0 ? T?.a.texture : null; },
  };
  const gl = () => r3.getContext();
  let ONE, ALL;

  function free() {
    if (!T) return;
    const g = gl();
    if (T.fb && g.isFramebuffer(T.fb)) {
      r3.state.bindFramebuffer(g.FRAMEBUFFER, T.fb);
      g.drawBuffers(ONE);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, null, 0);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT2, g.TEXTURE_2D, null, 0);
      r3.setRenderTarget(null); r3.state.bindFramebuffer(g.FRAMEBUFFER, null);
    }
    T.a.dispose(); T.b.dispose(); T.fine.dispose(); T = null;
  }
  function attach(scene) {
    if (T && T.scene === scene && T.w === scene.width && T.h === scene.height) return true;
    free();
    if (C.failed || scene.samples) return false;
    const g = gl(), w = scene.width, h = scene.height;
    ONE = [g.COLOR_ATTACHMENT0]; ALL = [g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1, g.COLOR_ATTACHMENT2];
    const mk = () => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); r3.initRenderTarget(t); return t; };
    r3.initRenderTarget(scene);
    const a = mk(), b = mk(), fine = mk();
    const fb = r3.properties.get(scene).__webglFramebuffer;
    const ta = r3.properties.get(a.texture).__webglTexture, tb = r3.properties.get(b.texture).__webglTexture;
    if (!fb || !ta || !tb) { a.dispose(); b.dispose(); fine.dispose(); C.failed = true; return false; }
    r3.state.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, ta, 0);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT2, g.TEXTURE_2D, tb, 0);
    g.drawBuffers(ALL);
    const ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    g.drawBuffers(ONE);
    r3.setRenderTarget(null); r3.state.bindFramebuffer(g.FRAMEBUFFER, null);
    T = { scene, fb, w, h, a, b, fine };
    if (!ok) { free(); C.failed = true; return false; }
    return true;
  }

  // The heads nearest the lens, measured by how large they appear.
  function findHeads(figs, cam) {
    heads.length = 0;
    const tanY = 1 / cam.projectionMatrix.elements[5], tanX = 1 / cam.projectionMatrix.elements[0];
    const take = (a, fig) => {
      if (!fig?.root?.visible || !fig.root.parent || fig.disposed || a?.visible === false) return;
      const hb = fig.bones?.head;
      if (hb) hb.getWorldPosition(_p); else { _p.setFromMatrixPosition(fig.root.matrixWorld); _p.y += (fig.height || 1.8) * 0.9; }
      _q.copy(_p).applyMatrix4(cam.matrixWorldInverse);
      const z = -_q.z; if (z < 0.1) return;
      const span = 2 * z * tanY; if (span > TUNE.closeupFarM) return;
      if (Math.abs(_q.x) > z * tanX + 0.5 || _q.y > z * tanY + 1.6 || _q.y < -z * tanY - 0.4) return;
      const h = pool[heads.length] ||= { p: new THREE.Vector3(), v: new THREE.Vector3(), l: new THREE.Vector3() };
      h.p.copy(_p); h.v.copy(_q); h.span = span; h.fig = fig; h.a = a; heads.push(h);
    };
    if (figs && typeof figs[Symbol.iterator] === 'function') for (const [a, e] of figs) take(a, e?.fig || e);
    heads.sort((x, y) => x.span - y.span);
    if (heads.length > S.MAX_HEADS) heads.length = S.MAX_HEADS;
  }

  // The light that shapes a head most.
  function keyFor(h, f) {
    const { lights, shadows, shot } = f, i = shot?.info;
    h.share = 0; h.l.set(0, 1, 0);
    if (i?.on && i.strength > 0.3 && i.key > 0 && _p.fromArray(i.pos).distanceTo(h.p) < 0.6) {
      h.l.fromArray(i.dir); h.share = i.strength; return;
    }
    let best = 0, sum = 0;
    const sun = shadows.intensity > 0 && f.st.sunShadow > 0 ? (0.2126 * shadows.color.r + 0.7152 * shadows.color.g + 0.0722 * shadows.color.b) * shadows.intensity : 0;
    if (sun > 0 && !(f.st.interior && f.gi?.V && f.gi.V.trace(h.p.x, h.p.y, h.p.z, shadows.dir.x, shadows.dir.y, shadows.dir.z, 40) >= 0)) { best = sum = sun; h.l.copy(shadows.dir); }
    for (const l of lights.active) {
      if (!l.l || l.flags & 10) continue;
      const e = lampAt(l, h.p.x, h.p.y, h.p.z); if (e <= 0) continue;
      sum += e;
      if (e > best && !(l.rad > 1.2)) { best = e; h.l.set(l.x - h.p.x, l.y - h.p.y, l.z - h.p.z).normalize(); }
    }
    h.share = sum > 0 ? clamp(best / sum, 0, 1) * 0.9 : 0;
  }

  // Before the main pass. f: {figs, camera, st, env, lights, shadows, shot, gi, code, scene, on}
  C.begin = f => {
    live = false; drawn = hairDrawn = 0; bound = false; C.info.on = false; C.info.heads = C.info.draws = C.info.hair = 0;
    const g = globals.get(slot); g[0] = 0;
    const D = R.debug || {}, raw = f.st.raw || {};
    if (!R.q.closeup || !f.on || D.nocloseup || f.code > 0.01 || !f.scene) return;
    const amt = v => (v === false ? 0 : v === undefined || v === null || v === true ? 1 : Math.max(0, +v || 0));
    const set = R.skinScatter || {};
    C.strength = D.nosss ? 0 : TUNE.sssStrength * amt(raw.skinScatter ?? f.env?.skinScatter) * amt(set.strength);
    C.fine = D.nofine ? 0 : amt(raw.fineShadows ?? f.env?.fineShadows);
    findHeads(f.figs, f.camera);
    C.forced = !!set.always;
    if (!heads.length && !C.forced) return;
    if (!attach(f.scene)) return;
    const near = heads.length ? 1 - smooth(TUNE.closeupNearM, TUNE.closeupFarM, heads[0].span) : 1;
    C.near = near;
    for (const h of heads) { keyFor(h, f); h.k = 1 - smooth(TUNE.fineNearM, TUNE.fineFarM, h.span); }
    C.fineNear = heads.length && C.fine > 0 ? heads[0].k * Math.min(1, C.fine) : 0;
    // clear the extra targets
    const c = gl();
    r3.setRenderTarget(f.scene);
    r3.state.buffers.color.setMask(true);
    r3.state.setScissorTest(false);
    c.drawBuffers(ALL);
    c.clearBufferfv(c.COLOR, 1, ZERO); c.clearBufferfv(c.COLOR, 2, ZERO);
    c.drawBuffers(ONE);
    // the shader's own wrap gives way only as far as spreading on screen can be resolved
    const prof = profileOf(set), dpx = heads.length ? ((Math.max(...prof) / 1000) * (set.scale ?? 1) * T.h) / heads[0].span : 4;
    const share = C.strength > 0 ? near * Math.min(1, C.strength) * smooth(0.4, 2.5, dpx) : 0;
    // inside a lit shot the key carries the form; elsewhere the cast's own shaping does
    const rig = f.shot?.info?.on ? f.shot.info.strength : 0;
    globals.set(slot, share, TUNE.sssKeepWrapOpen + (TUNE.sssKeepWrap - TUNE.sssKeepWrapOpen) * rig, TUNE.sssThrough * amt(set.through) * near, 0);
    live = true; C.info.on = true; C.info.heads = heads.length;
  };
  const ZERO = new Float32Array(4);

  // Around one draw of a material that writes the extra targets.
  C.enter = kind => {
    if (!live || r3.getRenderTarget() !== T.scene) return false;
    gl().drawBuffers(ALL); bound = true; drawn++; if (kind === 2) hairDrawn++;
    return true;
  };
  C.leave = () => { if (bound) { gl().drawBuffers(ONE); bound = false; } };
  C.end = () => { C.leave(); live = false; C.info.draws = drawn; C.info.hair = hairDrawn; globals.get(slot)[0] = 0; };

  // After the main pass. Returns true when `dst` holds the result.
  C.render = (ctx, src, dst, cam, frame, exposure = 1) => {
    if (!T || !drawn || src !== T.scene) return false;
    const { pass, draw } = ctx, D = R.debug || {};
    const fineOn = C.fine > 0 && heads.some(h => h.k > 0.01);
    const sss = C.strength * C.near;
    if (!fineOn && !(sss > 0.01)) return false;
    const noise = (frame % 64) * 5.588238, hi = R.q.closeup > 1;
    // region of the frame the heads and their bodies cover
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    const e = cam.projectionMatrix.elements;
    for (const h of heads) {
      const z = Math.max(0.1, -h.v.z), rx = (0.65 * e[0]) / z, ry = (0.65 * e[5]) / z, cx = (h.v.x * e[0]) / z, cy = (h.v.y * e[5]) / z;
      x0 = Math.min(x0, (cx - rx) * 0.5 + 0.5); x1 = Math.max(x1, (cx + rx) * 0.5 + 0.5); y0 = Math.min(y0, (cy - ry) * 0.5 + 0.5); y1 = Math.max(y1, (cy + ry) * 0.5 + 0.5);
    }
    if (fineOn) {
      const m = pass('fine', S.FINE, { tA: tx(), tB: tx(), size: v4(), hd: arr(S.MAX_HEADS), hl: arr(S.MAX_HEADS), fp: v4(), fp2: v4() }, { STEPS: hi ? 16 : 12, AOTAPS: hi ? 12 : 8 });
      const U = m.uniforms; U.tA.value = T.a.texture; U.tB.value = T.b.texture; U.size.value.set(T.w, T.h, 1 / T.w, 1 / T.h);
      heads.forEach((h, i) => {
        U.hd.value[i].set(h.v.x, h.v.y, h.v.z, h.k * Math.min(1.5, C.fine));
        _l.copy(h.l).transformDirection(cam.matrixWorldInverse);
        U.hl.value[i].set(_l.x, _l.y, _l.z, h.share);
      });
      U.fp.value.set(TUNE.fineLengthM, TUNE.fineAoM, noise, heads.length);
      U.fp2.value.set(TUNE.fineShadow, TUNE.fineAo, TUNE.fineThickM, 0);
      const t = T.fine;
      r3.getClearColor(_c); const ca = r3.getClearAlpha();
      t.scissorTest = false; r3.setRenderTarget(t); r3.setClearColor(0xffffff, 1); r3.clear(true, false, false); r3.setClearColor(_c, ca);
      const X = Math.floor(clamp(x0, 0, 1) * T.w), Y = Math.floor(clamp(y0, 0, 1) * T.h);
      t.scissor.set(X, Y, Math.max(1, Math.ceil(clamp(x1, 0, 1) * T.w) - X), Math.max(1, Math.ceil(clamp(y1, 0, 1) * T.h) - Y)); t.scissorTest = true;
      draw(m, t); t.scissorTest = false;
    }
    const taps = hi ? 24 : 16;
    const m = pass('scatter', S.SCATTER, { tA: tx(), tB: tx(), size: v4(), tColor: tx(), tFine: tx(), kern: arr(taps), kw: arr(taps), sp: v4(), sp2: v4(), sp3: v4() }, { TAPS: taps });
    const U = m.uniforms, prof = profileOf(R.skinScatter);
    const key = prof.join();
    if (m.userData.key !== key) {
      const top = Math.max(...prof), K = scatterKernel(taps, prof.map(v => Math.max(0.05, v / top)));
      K.pos.forEach((p, i) => { U.kern.value[i].set(p[0], p[1], 0, 0); U.kw.value[i].set(K.w[i][0], K.w[i][1], K.w[i][2], 0); });
      m.userData.key = key; m.userData.top = top;
    }
    U.tA.value = T.a.texture; U.tB.value = T.b.texture; U.size.value.set(T.w, T.h, 1 / T.w, 1 / T.h);
    U.tColor.value = src.texture; U.tFine.value = T.fine.texture;
    const d = (m.userData.top / 1000) * (R.skinScatter?.scale ?? 1);
    U.sp.value.set(d, sss, noise, Math.max(5, (T.h / 1080) * 18));
    U.sp3.value.set(TUNE.sssShare[0], TUNE.sssShare[1], TUNE.sssShare[2], TUNE.sssDetail * (R.skinScatter?.detail ?? 1));
    U.sp2.value.set(fineOn ? 1 : 0, D.showsss ? 1 : D.showfine ? 2 : 0, TUNE.fineAoDirect, Math.max(exposure, 0.01));
    draw(m, dst);
    return true;
  };
  C.free = free;
  C.drop = () => { T = null; live = bound = false; };
  C.dispose = free;
  return C;
}

// Outside lit shots the face shadow map follows the sun onto the nearest head.
export function createSunFace(R, globals, shadows, slot) {
  const p = new THREE.Vector3(), v = new THREE.Vector3(), best = new THREE.Vector3(), from = new THREE.Vector3();
  const casters = [];
  return (figs, cam, st, code) => {
    const g = globals.get(slot); g[3] = 0;
    const used = shadows.faceUsed; shadows.faceUsed = false;
    if (used || !R.q.closeup || !R.q.faceShadow || R.debug?.nofaceshadow || R.debug?.nocloseup || code > 0.5) return;
    if (!(shadows.intensity > 0) || !(st.sunShadow > 0) || !shadows.sun.length || !figs || typeof figs[Symbol.iterator] !== 'function') return;
    const tanY = 1 / cam.projectionMatrix.elements[5], tanX = 1 / cam.projectionMatrix.elements[0];
    let bs = TUNE.sunFaceM, root = null;
    for (const [a, e] of figs) {
      const fig = e?.fig || e, hb = fig?.bones?.head;
      if (!hb || !fig.root.visible || !fig.root.parent || fig.disposed || a?.visible === false) continue;
      hb.getWorldPosition(p); v.copy(p).applyMatrix4(cam.matrixWorldInverse);
      const z = -v.z; if (z < 0.15) continue;
      const span = 2 * z * tanY;
      if (span >= bs || Math.abs(v.x) > z * tanX + 0.2 || Math.abs(v.y) > z * tanY + 0.3) continue;
      bs = span; root = fig.root; best.copy(p);
    }
    if (!root) return;
    casters.length = 0; casters.push(root);
    const rad = clamp(bs * 0.5, 0.3, 0.7);
    best.y -= rad * 0.3;
    from.copy(best).addScaledVector(shadows.dir, 6);
    if (shadows.faceShadow(from, best, rad, casters, TUNE.shotSoftM * 1.2 * (rad / 0.4) ** 0.5) < 0) return;
    shadows.faceUsed = false;
    globals.get(G.SHOT8)[3] = 1 - smooth(TUNE.sunFaceM * 0.7, TUNE.sunFaceM, bs);
    g[3] = 1;
  };
}
