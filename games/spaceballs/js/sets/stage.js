// Realises a set modelled in Blender (tests/spaceballs/sets/sk.py): surfaces, fill lights, labels, live screens and moving parts.
import * as THREE from '../gfx/three.js';
import { loadPack, loadScans, surface, tier, SU } from '../fleet/surf.js';
import { rig, loadModel } from '../fleet/rig.js';
import { Atlas, Quads, decalMaterial, loadFonts } from '../fleet/decal.js';
import { glows, beam } from '../fleet/glow.js';
import { F, ON, bank, seg } from '../fleet/feel.js';
import * as GFX from '../gfx/materials.js';
import { LAYERS } from './layers.js';
import { COMMON } from './art.js';
import { SEAMS } from '../gfx/seams.js';
import { surfaceOf, emitters, falloff } from './bake.js';

export { THREE, F, ON, bank, seg };

const RELIEF = {
  paint: [0, 0.5], wall: [0.006, 1], deck: [0.004, 0.8], greeble: [0.03, 1, 1], brushed: [0, 0.5], vent: [0.03, 1], tread: [0.008, 1], grate: [0.03, 1],
  grid: [0.01, 0.8], buttons: [0.012, 1], ribs: [0.012, 1], rubber: [0, 0.6], carpet: [0.01, 1], panelwood: [0.008, 1],
  wood: [0, 0.6], walnut: [0, 0.6], cloth: [0, 0.8], leather: [0, 0.8], velvet: [0, 0.8], tuft: [0.04, 1], plaster: [0, 0.7], marble: [0, 0.4], checker: [0.002, 0.6],
  damask: [0, 0.8], rug: [0, 0.7], coffer: [0.025, 1], gilt: [0.04, 1.1], stained: [0, 0.6], books: [0.03, 1], tapes: [0.02, 1], tiles: [0.008, 1],
  brick: [0.02, 1, 1], planks: [0.006, 1], stone: [0.02, 1, 1], cobble: [0.02, 1], roof: [0.025, 1, 1], leaves: [0.04, 1.1, 1], bark: [0.03, 1], rock: [0.035, 1.1, 1],
  sand: [0.01, 1], concrete: [0, 0.7],
  vinyl: [0, 0.6], cord: [0, 1], velour: [0, 0.8], weave: [0, 0.9], shag: [0.02, 1.1], quilt: [0.04, 1.1], hide: [0, 0.9], console: [0.01, 1], lightbox: [0.008, 0.6], walkway: [0.03, 1],
  prism: [0.02, 0.8], satin: [0, 0.5], nappa: [0, 0.9], terrazzo: [0.002, 0.6], smudge: [0, 0.5],
};
export const setPack = () => loadPack('sets/surf', LAYERS, RELIEF);

const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
const col = (c, k = 1) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).multiplyScalar(k);

// Fill lights evaluated per pixel: points and strips with a soft falloff, plus a sky/ground gradient.
function fillLights(n, mirror, spot) {
  const X = {
    key: 'fill' + n, defs: `#define LITCOL\n#define NF ${n}`,
    uniforms: {
      uFA: { value: Array.from({ length: Math.max(1, n) }, () => new THREE.Vector4()) }, uFB: { value: Array.from({ length: Math.max(1, n) }, () => new THREE.Vector4()) },
      uFC: { value: Array.from({ length: Math.max(1, n) }, () => new THREE.Vector4()) },
      uSky: { value: new THREE.Color(0, 0, 0) }, uGnd: { value: new THREE.Color(0, 0, 0) }, uFill: { value: new THREE.Vector4(1, 1, 1, 1) }, uOff: { value: new THREE.Vector3() },
      uDirK: { value: new THREE.Vector4(1, 0, 0, 0) }, uShape: { value: new THREE.Vector4(0.2, 1, 1, 1) },
    },
    // The lines marked below are the ones js/gfx/light.js rewrites to balance a set and hand it to baked light. Keep them verbatim.
    fhead: `uniform vec4 uFA[${Math.max(1, n)}], uFB[${Math.max(1, n)}], uFC[${Math.max(1, n)}]; uniform vec3 uSky, uGnd, uOff; uniform vec4 uFill, uDirK; uniform vec4 uShape;`,
    light: `{
      vec3 lp = vW - uOff, nW = inverseTransformDirection(normal, viewMatrix), vWd = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
      // uShape: x how far lamps wrap round forms, y and z scale the renderer's ambient and reflections, w the glint left on floors, until a bake arrives
      float gk0 = max(uDirK.w, sGi);
      reflectedLight.indirectDiffuse *= mix(uShape.y, 1., gk0); reflectedLight.indirectSpecular *= mix(uShape.z, 1., gk0);
      vec3 dif = mix(uGnd, uSky, nW.y * .5 + .5), spc = vec3(0.);
      float gl = mix(90., 6., roughnessFactor), gk = (1. - roughnessFactor) * (1. - roughnessFactor);
      for (int i = 0; i < ${n}; i++) {
        vec3 a = uFA[i].xyz, ab = uFB[i].xyz - a; float L2 = dot(ab, ab);
        vec3 q = L2 > 1e-4 ? a + ab * clamp(dot(lp - a, ab) / L2, 0., 1.) : a;
        vec3 d = q - lp; float dd = dot(d, d), R = uFA[i].w;
        if (dd > R * R) continue;
        float dist = sqrt(dd); d /= max(dist, 1e-3);
        float att = clamp(1. - dd / (R * R), 0., 1.); att = att * att / (1. + dd * uFB[i].w);
        #ifdef FSPOT
        if (uFD[i].w > -1.5) att *= smoothstep(uFD[i].w, mix(uFD[i].w, 1., .6), dot(-d, uFD[i].xyz));
        #endif
        vec3 c = uFC[i].rgb * att;
        vec3 dif0 = dif;
        dif += c * clamp(dot(nW, d) * .8 + .2, 0., 1.);
        if (uShape.x != .2) { float nl = dot(nW, d), w0 = clamp(nl * .8 + .2, 0., 1.), w1 = clamp(nl * (1. - uShape.x) + uShape.x, 0., 1.); dif = dif0 + (dif - dif0) * min(w1 / max(w0, .02), 2.); }
        #ifdef SFULL
        vec3 hv = normalize(d + vWd); spc += c * pow(max(dot(nW, hv), 0.), gl) * gk * (gl * .06 + .5);
        #endif
      }
      float oc = sAO * (1. - pomZ * .3) * (1. - rT.z * .3);
      reflectedLight.directDiffuse *= uDirK.x; reflectedLight.directSpecular *= uDirK.x;
      if (uShape.w < 1.) {
        // broad fixtures leave no hard glint on a floor
        float fl = (1. - uShape.w) * smoothstep(.7, .95, wN.y) * (1. - gk0); vec3 sp = reflectedLight.directSpecular; float sl = max(sp.r, max(sp.g, sp.b));
        reflectedLight.directSpecular = sp * mix(1., .2 / (1. + sl * 3.), fl); spc *= 1. - fl * .8; reflectedLight.indirectSpecular *= 1. - fl * .5;
      }
      reflectedLight.indirectDiffuse += material.diffuseContribution * dif * uFill.rgb * uFill.w * oc;
      reflectedLight.indirectSpecular += spc * mix(vec3(.5), material.diffuseContribution + base * metalnessFactor, metalnessFactor) * uFill.rgb * uFill.w * oc;
      reflectedLight.indirectSpecular += base * metalnessFactor * dif * uFill.rgb * uFill.w * oc * .5;
    }`,
  };
  if (spot) {
    X.key += 's'; X.defs += '\n#define FSPOT'; X.fhead += ` uniform vec4 uFD[${n}];`;
    X.uniforms.uFD = { value: Array.from({ length: n }, () => new THREE.Vector4(0, -1, 0, -2)) };
  }
  if (mirror) {
    // polished floors take the renderer's planar reflection
    X.key += 'm'; Object.assign(X.uniforms, GFX.MIRROR);
    X.fhead += ' uniform sampler2D tMirror; uniform mat4 uMirrorM; uniform vec4 uMirror;';
    X.light += `
    if (uMirror.x > 0. && abs(vW.y - uMirror.y) < .05 && roughnessFactor < .6) {
      vec4 mc = uMirrorM * vec4(vW, 1.); vec2 muv = mc.xy / mc.w + (normal - nonPerturbedNormal).xy * .06;
      vec3 mr = min(textureLod(tMirror, muv, uMirror.z + roughnessFactor * 9.).rgb, vec3(6.));
      float up = smoothstep(.8, .97, wN.y), fr = .06 + .94 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 5.);
      float k = uMirror.x * up * (1. - smoothstep(.3, .6, roughnessFactor));
      reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, mr * mix(vec3(max(fr, .12)), base, metalnessFactor) * (.5 + .5 * sAO), k);
      reflectedLight.directDiffuse *= 1. - k * fr * .5; reflectedLight.indirectDiffuse *= 1. - k * fr * .5;
    }`;
  }
  return X;
}

// A quad frame from a recorded label or screen.
export function frameOf(d) {
  const x = V3(d.x), y = V3(d.y), p = V3(d.p), w = x.length(), h = y.length();
  const X = x.clone().normalize(), Y = y.clone().normalize(), Z = new THREE.Vector3().crossVectors(X, Y);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  return { p, x, y, w, h, q, n: Z };
}

// Orient a mesh built in XY facing +z onto a recorded frame.
export function seat(mesh, d, origin) { const f = frameOf(d); mesh.position.copy(f.p); if (origin) mesh.position.sub(origin); mesh.quaternion.copy(f.q); return mesh; }

/**
 * Load a set. `name` is a file in assets/sets/, or 'owner/name' for one elsewhere. o: { pack, live, keep, art: {key: draw | {draw, px, glow}}, surf, sky, gnd, fill, direct, atlas, screens: {key: (f, d) => ...}, shadow }
 */
export async function stage(B, name, o = {}) {
  const path = name.includes('/') ? name : 'sets/' + name;
  const [md, pk] = await Promise.all([loadModel(path), o.pack || setPack(), loadFonts()]);
  const T = tier(), meta = md.meta;
  let lights = (o.lights ? o.lights(meta.lights || []) : meta.lights || []).slice();
  const cap = !T.maps ? 6 : T.detail ? 20 : 10;
  if (lights.length > cap) lights = lights.map((l, i) => [l, (l.pri || 0) * 100 + l.i * l.r - i * 0.001]).sort((a, b) => b[1] - a[1]).slice(0, cap).map(a => a[0]);
  const n = lights.length ? (lights.length <= 6 ? 6 : lights.length <= 10 ? 10 : 20) : 0;
  const mirror = o.mirror && GFX.MIRROR && GFX.settings?.mirror ? o.mirror : null;
  const X = fillLights(n, mirror, lights.some(l => l.dir));
  const scan = await loadScans(path, meta.scan);
  const mat = surface(pk, { unit: 1, dao: 0.55, dust: 0.15, low: 0.5, rim: 0.5, ...(o.surf || {}), scan, extra: X });
  const U = mat.userData.u;
  U.uSky.value.set(o.sky ?? 0x000000).multiplyScalar(o.amb ?? 1); U.uGnd.value.set(o.gnd ?? o.sky ?? 0x000000).multiplyScalar(o.amb ?? 1);
  U.uFill.value.w = o.fill ?? 1; U.uDirK.value.x = o.direct ?? 1;
  // trim: how this set holds back the renderer's own ambient and reflections until a bake takes over
  U.uShape.value.set(o.wrap ?? 0.2, o.env ?? 1, o.refl ?? o.env ?? 1, o.glint ?? 1);
  if (o.lighting) B.lighting?.(o.lighting);
  const L = lights.map((l, i) => {
    const to = l.to || l.p; U.uFA.value[i].set(...l.p, l.r); U.uFB.value[i].set(...to, l.fall ?? 0.15);
    if (l.dir) { const d = V3(l.dir).normalize(); U.uFD.value[i].set(d.x, d.y, d.z, Math.cos(Math.min(170, l.cone || 120) * Math.PI / 360)); }
    const c = col(l.c, l.i * (o.gain ?? 1)); U.uFC.value[i].set(c.r, c.g, c.b, 1);
    return { ...l, base: c, k: 1, u: U.uFC.value[i] };
  });
  const real = [];
  for (const l of meta.lights || []) if (l.real) {
    const p = V3(l.p); if (l.to) p.lerp(V3(l.to), 0.5);
    const x = {}; for (const k of ['name', 'dir', 'cone', 'size', 'shadow']) if (l[k] !== undefined) x[k] = l[k];
    real.push(B.light(p.x, p.y, p.z, col(l.c).getHex(), l.real, l.range || l.r * 1.5, !!l.flicker, x));
  }

  const R = await rig(path, { pack: pk, mat, instShadow: o.instShadow ?? true, shadow: o.shadow });
  B.root.add(R.root);
  for (const p of Object.values(R.parts)) {
    if (p.userData.meta.noshadow) for (const c of p.children) c.castShadow = false;
    if (p.userData.meta.nobake) for (const c of p.children) c.userData.bake = false;
  }
  if (mirror) B.refl = { y: mirror.y || 0, k: mirror.k ?? 0.8, blur: mirror.blur ?? 0.5, hide: [] };
  const trash = [mat, ...(mat.userData.depth ? [mat.userData.depth] : [])];

  // labels, including those carried by instanced pieces
  const decals = [...(meta.decals || [])], gl = [], scr = [...(meta.screens || [])];
  const base = T.detail ? 0 : 1;
  if (meta.libx) for (const it of meta.inst || []) {
    const lx = meta.libx[it.k]; if (!lx || it.lod !== Math.min(base, (meta.lods || 1) - 1)) continue;
    const a = md.pk.f32(it.m), M = new THREE.Matrix4(), org = md.origin(it.part);
    for (let i = 0; i < it.n; i++) {
      const q = a.subarray(i * 15, i * 15 + 12); M.set(q[0], q[3], q[6], q[9] + org.x, q[1], q[4], q[7], q[10] + org.y, q[2], q[5], q[8], q[11] + org.z, 0, 0, 0, 1);
      const P = v => V3(v).applyMatrix4(M).toArray(), D = v => V3(v).transformDirection(M).multiplyScalar(V3(v).length()).toArray();
      for (const d of lx.decals) decals.push({ ...d, part: it.part, p: P(d.p), x: D(d.x), y: D(d.y), i });
      for (const d of lx.screens) scr.push({ ...d, part: it.part, p: P(d.p), x: D(d.x), y: D(d.y), i });
      for (const d of lx.glows) gl.push({ ...d, part: it.part, p: P(d.p), ...(d.d ? { d: V3(d.d).transformDirection(M).toArray() } : {}) });
    }
  }
  if (gl.length) { const g = glows(gl); g.userData.u.uChan.value = R.chan; R.root.add(g); R.glows.push(g); trash.push(g.geometry, g.material); }

  // hand-over to the renderer's baked light
  const live = new Set(o.live || [4, 5, 6]);
  const isLive = l => l.live ?? (l.bake === false || live.has(l.ch || 0));
  for (const l of L) { l.live = isLive(l); l.u.w = l.live ? 0 : 1; }
  const meshes = () => {
    const out = []; R.root.updateMatrixWorld(true);
    R.root.traverseVisible(m => {
      if (!m.isMesh || m.material !== mat || !m.geometry.attributes.aMat) return;
      const surf = surfaceOf(m.geometry, pk, R.chan), shell = m.parent?.name === 'shell', moving = !shell && m.parent?.name !== 'body' && !m.parent?.userData.meta?.fixed;
      if (m.isInstancedMesh) { for (let i = 0; i < m.count; i++) { const M = new THREE.Matrix4(); m.getMatrixAt(i, M); out.push({ mesh: m, geo: m.geometry, surf, matrix: M.premultiply(m.matrixWorld), shell, moving }); } }
      else out.push({ mesh: m, geo: m.geometry, surf, matrix: m.matrixWorld.clone(), shell, moving });
    });
    return out;
  };
  const fillK = o.fill ?? 1;
  B.bake = {
    name, root: R.root, mat, lo: V3(meta.lo), hi: V3(meta.hi),
    sky: U.uSky.value.clone().multiplyScalar(fillK), ground: U.uGnd.value.clone().multiplyScalar(fillK), direct: o.direct ?? 1,
    lights: (meta.lights || []).map(l => ({ pos: V3(l.p), to: l.to ? V3(l.to) : null, color: col(l.c, l.i * (o.gain ?? 1) * fillK), r: l.r, fall: l.fall ?? 0.15, ch: l.ch || 0, pri: l.pri || 0, real: l.real || 0, flicker: !!l.flicker, live: isLive(l), dir: l.dir ? V3(l.dir) : null, cone: l.cone || 0, size: l.size || 0, name: l.name || null, ...(typeof l.bake === 'object' ? l.bake : {}) })),
    falloff, meshes, emitters: (cell) => emitters(meshes(), cell),
    // current level of the room's steady lamps (1 = as baked), for scaling a bake when the lights dim
    get level() { let a = 0, b = 0; for (const l of L) if (!l.live) { a += l.u.x + l.u.y + l.u.z; b += l.base.r + l.base.g + l.base.b; } return b ? a / b : 1; },
    // share of hand-made fill kept under a full bake, and whether the renderer's direct light then applies unscaled
    keep: o.keep ?? 0, directK: o.directK ?? 0,
  };
  // The renderer fades the fill itself (sbGi). This eases the set's own trims of direct light and ambient.
  const handoff = () => {
    const G_ = SEAMS.gi, k = S.inFeed() ? 0 : Math.min(1, Math.max(0, G_.k?.value || 0)), dk = k * (G_.direct ?? B.bake.directK), D = U.uDirK.value;
    if (dk !== D.z) D.x = B.bake.direct + (1 - B.bake.direct) * dk;
    D.y = k * (1 - (G_.fill ?? B.bake.keep)); D.z = dk; D.w = k;
  };

  const art = { ...COMMON, ...(o.art || {}) };
  let A = null, dmat = null; const groups = {};
  const want = decals.filter(d => art[d.k]);
  if (want.length) {
    A = new Atlas(!T.maps ? 512 : T.detail ? (o.atlas || 2048) : 1024); trash.push(A);
    const k = A.size / 2048, by = {};
    // pack tallest first
    const defs = new Map();
    for (const d of want) {
      const key = d.v !== undefined ? d.k + '#' + d.v : d.k; if (defs.has(key)) continue;
      let def = art[d.k]; if (typeof def === 'function') def = { draw: def };
      const asp = V3(d.x).length() / V3(d.y).length(), px = (def.px || 256) * k;
      defs.set(key, { def, asp, px, v: d.v, h: asp >= 1 ? px / asp : px });
    }
    for (const [key, e] of [...defs].sort((a, b) => b[1].h - a[1].h)) e.cell = A.add(key, e.asp, (c, w, h) => e.def.draw(c, w, h, e.v), e.px);
    for (const d of want) {
      const e = defs.get(d.v !== undefined ? d.k + '#' + d.v : d.k), gk = d.part + '|' + (d.g || '');
      (by[gk] ||= { part: d.part, g: d.g, q: new Quads() }).q.add(e.cell, V3(d.p).sub(md.origin(d.part)), V3(d.x).multiplyScalar(0.5), V3(d.y).multiplyScalar(0.5), { glow: d.glow ?? e.def.glow ?? 0, a: d.a ?? 1, lift: 0.004 });
    }
    dmat = decalMaterial(A.tex, { rough: 0.6, amb: o.decalAmb ?? 0.12, extra: o.litDecals ? { ...X, amb: o.surf?.amb ?? 1 } : null }); trash.push(dmat);
    for (const b of Object.values(by)) {
      const mesh = new THREE.Mesh(b.q.geometry(), dmat); mesh.renderOrder = 2; mesh.receiveShadow = true; R.parts[b.part].add(mesh); trash.push(mesh.geometry);
      if (b.g) (groups[b.g] ||= []).push(mesh);
    }
  }
  const nd = want.length + (meta.stains?.length || 0); B.stats.decals = nd; B.stats.clutter += (meta.clutter || 0) + 1; B.stats.models++;

  if (T.maps) for (const s of meta.shafts || []) {
    const a = V3(s.a), b = V3(s.b), m = beam(s.r, s.r2, a.distanceTo(b), col(s.c), s.k, { flow: 0.15, fall: 1.2 });
    m.position.copy(a); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); R.root.add(m); trash.push(m.geometry, m.material);
  }
  for (const b of meta.blobs || []) B.blob(...b);
  for (const s of meta.stains || []) {
    if (s.yaw !== undefined) B.wallDecal(s.k, s.p[0], s.p[1], s.p[2], s.yaw, s.s, { a: s.a });
    else B.decal(s.k, s.p[0], s.p[2], s.s, { a: s.a, ...(Math.abs(s.p[1]) > 0.01 ? { y: s.p[1] } : {}) });
  }

  const screens = {};
  for (const d of scr) (screens[d.k] ||= []).push(d);

  const S = {
    B, R, P: R.parts, md, meta, mat, U, chan: R.chan, lights: L, real, screens, trash, dmat, atlas: A, t: 0,
    group(g, on) { for (const m of groups[g] || []) m.visible = on; },
    // Put the feed monitor on a recorded screen.
    monitor(key = 'main', idle, id = key) {
      const d = screens[key]?.[0]; if (!d) return null; const f = frameOf(d);
      const me = B.monitor(id, 0, 0, 0, f.w, f.h, { idle });
      if (d.part !== 'body' && d.part !== 'shell') { R.parts[d.part].add(me); seat(me, d, md.origin(d.part)); } else seat(me, d);
      return me;
    },
    // A live canvas on a recorded screen. Returns { mesh, draw(fn), every(secs, fn) }.
    live(key, draw, { px = 512, glow = 1.3, every = 0, i = 0, alpha = false, lit = false } = {}) {
      const d = screens[key]?.[i]; if (!d) return { mesh: new THREE.Object3D(), draw() {}, set() {} };
      const f = frameOf(d), me = B.canvas(f.w, f.h, draw, { px, glow, alpha, lit });
      R.parts[d.part].add(me); seat(me, d, md.origin(d.part));
      const out = { mesh: me, draw: fn => me.userData.redraw(fn || draw), key: undefined, set(k, fn) { if (k !== out.key) { out.key = k; me.userData.redraw(fn); } } };
      if (every && T.maps) { let acc = 0; B.tick((dt, g) => { acc += dt; if (acc > every * (T.detail ? 1 : 2.5) && me.visible) { acc = 0; me.userData.redraw((c, w, h) => draw(c, w, h, S.t, g)); } }); }
      return out;
    },
    // Share one live canvas across every screen with this key.
    many(key, draw, opt = {}) {
      const list = screens[key] || []; if (!list.length) return { mesh: new THREE.Object3D(), draw() {}, set() {}, all: [] };
      const first = S.live(key, draw, opt); first.all = [first.mesh];
      list.slice(1).forEach(d => { const f = frameOf(d), g0 = first.mesh.geometry.parameters; const me = new THREE.Mesh(first.mesh.geometry, first.mesh.material); me.scale.set(f.w / g0.width, f.h / g0.height, 1); R.parts[d.part].add(me); seat(me, d, md.origin(d.part)); first.all.push(me); });
      return first;
    },
    // Move a part from its rest pose.
    move(n, x = 0, y = 0, z = 0) { const p = R.parts[n]; if (p) p.position.copy(p.userData.rest).add(TMP.set(x, y, z)); return p; },
    show(n, on) { const p = R.parts[n]; if (p) p.visible = !!on; },
    // Scale fill lights matching a test.
    dim(test, k, tint) { for (const l of L) if (test(l)) { const w = l.u.w; l.u.set(l.base.r * k, l.base.g * k, l.base.b * k, w); if (tint) l.u.set(tint.r * k * l.i, tint.g * k * l.i, tint.b * k * l.i, w); } },
    st(g, id) { return g.props.get(id)?.st || NONE; },
    // Is this build showing inside a video feed?
    inFeed: () => B.root.parent && B.root.parent !== B.V.R.scene,
    own(x) { trash.push(x); return x; },
    dispose() { R.dispose(); for (const t of trash) t.dispose?.(); },
  };
  B.tick(dt => { S.t += dt; if (B.stats.decals < nd) B.stats.decals = nd; U.uOff.value.copy(B.root.position); handoff(); SU.sFlash.value = B.V.opts?.flash ?? 1; });
  return S;
}
const TMP = new THREE.Vector3(), NONE = {};

// Wrap a set builder: fn(S, B, def) returns { update(dt, g), reset(), hooks }.
export const built = (name, o, fn) => async (B, def) => {
  const opt = typeof o === 'function' ? o(B, def) : o;
  const S = await stage(B, typeof name === 'function' ? name(B, def) : name, opt);
  const out = (await fn?.(S, B, def)) || {};
  return { ...out, stage: S, update(dt, g) { out.update?.(dt, g); }, dispose() { out.dispose?.(); S.dispose(); } };
};

// Does the current look call for alarm lighting?
export const alarmed = g => { const l = typeof g.look === 'string' ? g.look : g.look?.base; return l === 'alarm' || l === 'bridgeRed' || g.set?.variant === 'alarm' || g.set?.variant === 'red'; };
export const emitting = (g, ...names) => { for (const e of g.emitters.values()) if (names.includes(e.name)) return e; return null; };

// Drives a set's lighting from eased levels. Channels: 1 room lamps, 2 instruments, 4 alarm.
// Call each frame with { lights, alarm, tint }.
export function mood(S, { keep = [4, 5, 6, 7], red = 0xff2010, depth = 0.7 } = {}) {
  const base = S.real.map(l => ({ i: l.i, c: l.color })), V = S.B.V;
  let la = -1, ll = -1;
  return (lights = 1, alarm = 0) => {
    const fl = ON.flicker ? (V.opts?.flash ?? 1) : 0, pulse = 0.65 + 0.35 * Math.sin(S.t * 5) * fl;
    S.chan[1] = lights * (1 - alarm * depth); S.chan[2] = 0.4 + 0.6 * lights; S.chan[4] = alarm * pulse;
    S.dim(l => l.ch === 4, alarm * pulse);
    if (Math.abs(la - alarm) > 0.01 || Math.abs(ll - lights) > 0.01) {
      la = alarm; ll = lights;
      S.dim(l => !keep.includes(l.ch), lights * (1 - alarm * depth) + 0.05);
      S.U.uTint.value.setRGB(1, 1 - alarm * 0.35, 1 - alarm * 0.4);
      S.real.forEach((l, i) => { l.i = base[i].i * (0.15 + 0.85 * lights); l.color = alarm > 0.5 ? red : base[i].c; });
    }
  };
}
export const alarmOf = (S, g) => Math.max(S.st(g, 'fx').alarm || 0, alarmed(g) ? 1 : 0, emitting(g, 'alarmLight', 'siren') ? 1 : 0);
export const shown = (g, id) => { const p = g.props.get(id); return !!p && p.visible; };

// A damped pendulum for things that dangle. Returns the angle in radians.
export function swing(k = 30, damp = 2.5) {
  const s = { a: 0, v: 0, step(dt, push = 0) { if (!ON.idle) return 0; dt = Math.min(dt, 0.05); s.v += (-k * s.a - damp * s.v + push) * dt; s.a += s.v * dt; return s.a; } };
  return s;
}
