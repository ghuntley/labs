// Shared scaffolding for act 3 stage views: loads baked models, binds lamps and foliage, drives props.
import * as THREE from '../../../vendor/three.module.min.js';
import { clamp, damp, lerp, rng, smooth } from '../../../core/math.js';
import { SCANS } from './scandefs.js';
export { THREE, clamp, damp, lerp, rng, smooth };

const glb = n => `assets/ball/${n}.glb`;

// Emissive surface coloured per vertex. u.x gain, u.y flicker, u.z chase speed, u.w hue cycling.
export function lampMat(R, gain = 3, o = {}) {
  const u = { value: new THREE.Vector4(gain, o.flicker ?? 0, o.chase ?? 0, o.cycle ?? 0) }, tint = { value: new THREE.Color(1, 1, 1) };
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.uniforms, uL: u, uT: tint }, vertexColors: true, fog: false,
    vertexShader: `varying vec3 vC; varying vec3 vW; void main(){ vC = color.rgb; vec4 w = vec4(position,1.);
      #ifdef USE_INSTANCING
      w = instanceMatrix * w;
      #endif
      #ifdef USE_INSTANCING_COLOR
      vC *= instanceColor;
      #endif
      w = modelMatrix * w; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${R.glsl.uniforms}${R.glsl.common} uniform vec4 uL; uniform vec3 uT; varying vec3 vC; varying vec3 vW;
      void main(){ vec3 c = vC * uT; float k = uL.x;
        if (uL.y > 0.) { float h = s2Hash3(floor(vW * 3.)); k *= 1. - uL.y * (.5 + .5 * sin(s2Time * (5. + h * 7.) + h * 40.) * sin(s2Time * 3.1 + h * 9.)); }
        if (uL.z > 0.) k *= .35 + .9 * smoothstep(.2, .8, .5 + .5 * sin((vW.x + vW.y * .7 + vW.z * .3) * 2.2 - s2Time * uL.z));
        if (uL.w > 0.) { float h = fract(s2Time * .12 + vW.x * .02 + vW.z * .015); vec3 r = clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); c = mix(c, r * .9 + .1, uL.w); }
        gl_FragColor = vec4(c * (k * s2Misc.y) + vC * .04, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.userData = { gfx: true, u: u.value, tint: tint.value, base: gain };
  return m;
}

const leafCache = {};
export async function leafMat(R, atlas = 'foliage') {
  if (leafCache[atlas]?.R === R) return leafCache[atlas].m;
  const map = await R.assets.texture(`assets/ball/tex/${atlas}.webp`, { srgb: true, flipY: false });
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 });
  m.name = atlas === 'foliage' ? 'bal_leaves' : 'bal_' + atlas;
  R.shade(m, { lite: true, sss: 0.7, sssColor: '#c8e060', thin: 1, kind: 'foliage' });
  R.extend(m, {
    // keep the authored outward normal on both faces
    normal: 'normal = normalize(vNormal);',
    vpars: R.glsl.uniforms,
    vbegin: R.q.level > 0 ? `{ vec4 lw = modelMatrix * vec4(transformed, 1.);
      #ifdef USE_INSTANCING
      lw = modelMatrix * instanceMatrix * vec4(transformed, 1.);
      #endif
      float ph = dot(lw.xyz, vec3(.7, .5, .9)); float a = .025 * min(s2Wind.z + .3, 2.) ;
      vec3 d = vec3(sin(s2Time * 2.1 + ph), sin(s2Time * 2.7 + ph * 1.3) * .6, cos(s2Time * 1.9 + ph)) * a;
      transformed += inverse(mat3(modelMatrix)) * d; }` : '',
  });
  leafCache[atlas] = { R, m }; return m;
}

// Scanned surfaces and model atlases (tests/shrek-2/ball/scanlist.py). Tiling surfaces carry twice their colour; vertex colours hold half the tint.
const scanCache = new Map();
export const scanTex = (R, name, srgb = false, repeat = true) => R.assets.texture(`assets/ball/tex/${name}.webp`, { srgb, repeat, flipY: false, aniso: R.q.level > 1 ? 8 : 2 });
export function scanMat(R, name, hints = {}) {
  const key = name + JSON.stringify(hints), hit = scanCache.get(key);
  if (hit?.R === R) return hit.m;
  const { tile, mean, atlas, metal = 0, rough = 1, normal = 1, ...p } = { ...SCANS[name], ...hints }, lv = R.q.level ?? 2, rep = !atlas;
  const m = Promise.all([scanTex(R, name, true, rep), lv > 0 && scanTex(R, name + '_n', false, rep), lv > 0 && scanTex(R, name + '_r', false, rep)]).then(([c, n, r]) => {
    const k = atlas ? 1 : 2, mat = new THREE.MeshStandardMaterial({ map: c, vertexColors: true, roughness: rough, color: new THREE.Color(k, k, k) });
    mat.name = 'scan_' + name;
    if (n) {
      mat.normalMap = n; mat.normalScale.set(normal, -normal); mat.roughnessMap = r; mat.aoMap = r; mat.aoMapIntensity = 0.6;
      if (metal) { mat.metalnessMap = r; mat.metalness = metal; }
    } else { mat.roughness = 0.8 * rough; delete p.pom; }
    if (lv < 2) p.noEdges = true;
    return R.shade(mat, p);
  });
  scanCache.set(key, { R, m }); return m;
}
// Swaps scanned surfaces into layers of a terrain. own: { layerIndex: { tex, size, tint, pom, rough } }
export async function resurface(R, mesh, own) {
  const U = mesh.material?.s2?.uni; if (!U?.s2TC || !U.s2TP) return mesh;
  await Promise.all(Object.entries(own).map(async ([i, o]) => {
    i = +i; if (!U['s2C' + i] || !U.s2TC.value[i]) return;
    const t = (n, srgb) => R.assets.texture(`assets/ball/tex/${n}.webp`, { srgb, repeat: true, aniso: 8 });
    const [c, n] = await Promise.all([t(o.tex, true), R.q.level > 0 && t(o.tex + '_n')]), d = SCANS[o.tex], mean = new THREE.Color().setRGB(...d.mean);
    Object.defineProperty(U['s2C' + i], 'value', { get: () => c, set() {}, configurable: true });
    if (n && U['s2N' + i]) Object.defineProperty(U['s2N' + i], 'value', { get: () => n, set() {}, configurable: true });
    U.s2TA.value[i].copy(mean); U.s2TC.value[i].copy(o.tint ? new THREE.Color(o.tint) : mean);
    const P = U.s2TP.value[i]; P.x = 1 / (o.size || d.tile); P.w = o.keep ?? 1; P.z = o.pom ?? d.pom ?? 0; if (o.rough !== undefined) P.y = o.rough;
  }));
  return mesh;
}

const FLICKER = { flame: 0.35, lantern: 0.12, fairy: 0.3, crystal: 0.4, farwin: 0.1 };

// Load a baked model. Returns { root, parts: {name: Group}, lamps: {name: material}, mats: {name: [meshes]} }.
async function unpack(R, path) {
  const g = await R.assets.gltf(path);
  // The packed range rides on the primitive, which the loader keeps on the geometry when a node has several.
  g.scene.traverse(n => {
    if (!n.isMesh) return;
    const geo = n.geometry, r = geo.userData.uv || n.userData.uv, a = r && geo.attributes.uv; if (!a) return;
    const f = new Float32Array(a.count * 2); for (let i = 0; i < a.count; i++) { f[i * 2] = r[0] + a.getX(i) * r[2]; f[i * 2 + 1] = r[1] + a.getY(i) * r[2]; }
    geo.setAttribute('uv', new THREE.BufferAttribute(f, 2)); geo.userData.s2Metric = true; delete n.userData.uv; delete geo.userData.uv;
  });
  return g;
}
export async function load(R, name, o = {}) {
  const [src, leaf] = await Promise.all([unpack(R, glb(name)).then(g => R.model(g, o.model || {})), leafMat(R)]);
  const out = { root: new THREE.Group(), parts: {}, lamps: {}, mats: {}, x: {} }; out.root.name = name;
  const shared = [];
  for (const n of [...src.children]) {
    const g = new THREE.Group(); g.name = n.name; g.userData = { ...n.userData };
    const p = n.userData.o || [0, 0, 0]; g.position.fromArray(p); n.position.sub(g.position); n.name = n.name + '_m';
    g.add(n); out.root.add(g); out.parts[g.name] = g;
    if (n.userData.x) { Object.assign(out.x, JSON.parse(n.userData.x)); delete g.userData.x; }
    if (n.userData.detail && R.q.level < n.userData.detail) g.visible = false;
    if (n.userData.coarse && R.q.level >= n.userData.coarse) g.visible = false;
  }
  out.root.traverse(n => {
    if (!n.isMesh) return;
    const m = n.material, d = m.userData || {};
    if (d.lamp !== undefined) {
      const k = m.name.replace(/^lamp_/, '');
      n.material = out.lamps[k] ||= (o.lamps?.[k] || lampMat(R, d.lamp, { flicker: FLICKER[k] ?? 0 }));
      n.castShadow = false; n.receiveShadow = false; n.userData.gfx = true;
    } else if (d.scan) {
      shared.push(scanMat(R, d.scan, typeof d.hints === 'string' ? JSON.parse(d.hints) : d.hints).then(t => { n.material = t; }));
    } else if (d.lent) {
      n.userData.fam = d.lent; if (d.lent === 'pane') n.castShadow = false;
    } else if (d.leaves) {
      n.material = leaf; n.userData.gfx = true;
      if (typeof d.leaves === 'string') shared.push(leafMat(R, d.leaves).then(t => { n.material = t; }));
    }
    else if (d.shared) shared.push(R.assets.texture(`assets/ball/tex/${d.shared}.webp`, { srgb: true, flipY: false, repeat: !!d.repeat }).then(t => {
      const c = new THREE.MeshStandardMaterial({ map: t, roughness: m.roughness, metalness: m.metalness, side: m.side, vertexColors: !!d.vertexColors && !!n.geometry.attributes.color });
      c.name = m.name; if (d.emit) { c.emissive.set(1, 1, 1); c.emissiveMap = t; c.emissiveIntensity = d.emit; }
      if (d.cut) { c.alphaTest = 0.5; }
      n.material = R.shade(c, { kind: d.kind || '', ...(d.kind ? {} : { lite: true }) });
    }));
    (out.mats[m.name] ||= []).push(n);
  });
  await Promise.all(shared);
  return out;
}

// A private copy of the material on every mesh that used `name` (a tag or material name).
export function own(R, M, name) {
  const src = meshes(M.root || M).filter(n => n.material.name === name || n.material.userData.params?.tag === name || n.material.userData.tag === name);
  if (!src.length) { console.warn('bal: no material ' + name); return new THREE.MeshStandardMaterial(); }
  const c = R.clone(src[0].material); for (const n of src) n.material = c; return c;
}
export const meshes = o => { const l = []; o?.traverse(n => n.isMesh && l.push(n)); return l; };

// Instanced copies of a part. list: [[x,y,z,yaw,scale], ...]
export function instances(part, list, o = {}) {
  const g = new THREE.Group(), M = new THREE.Matrix4(), L = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  if (!part || !list.length) return g;
  const keep = part.position.clone(); part.position.set(0, 0, 0); part.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(part.matrixWorld).invert();
  for (const n of meshes(part)) {
    L.multiplyMatrices(inv, n.matrixWorld);
    const im = new THREE.InstancedMesh(n.geometry, n.material, list.length);
    list.forEach(([x, y, z, yaw = 0, k = 1, c], i) => {
      e.set(0, yaw, 0); q.setFromEuler(e); if (Array.isArray(k)) s.fromArray(k); else s.setScalar(k);
      im.setMatrixAt(i, M.compose(p.set(x, y, z), q, s).multiply(L)); if (c) im.setColorAt(i, new THREE.Color(c));
    });
    im.castShadow = o.shadow ?? n.castShadow; im.receiveShadow = n.receiveShadow; im.computeBoundingSphere(); im.userData.gfx = n.userData.gfx;
    g.add(im);
  }
  part.position.copy(keep); part.updateMatrixWorld(true);
  return g;
}

// Soft additive glows, one draw call for many. list: [[x,y,z,size,color], ...]
export function halos(R, list, o = {}) {
  const n = list.length, pos = new Float32Array(n * 12), cor = new Float32Array(n * 8), col = new Float32Array(n * 16), idx = [];
  const c = new THREE.Color();
  list.forEach(([x, y, z, s, k], i) => {
    c.set(k || '#ffb060');
    for (let j = 0; j < 4; j++) { const v = i * 4 + j; pos.set([x, y, z], v * 3); cor.set([j & 1 ? 1 : -1, j & 2 ? 1 : -1], v * 2); col.set([c.r, c.g, c.b, s], v * 4); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('cor', new THREE.BufferAttribute(cor, 2)); g.setAttribute('col', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.uniforms, uK: { value: o.k ?? 0.5 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 cor; attribute vec4 col; varying vec2 vU; varying vec3 vC; uniform float s2Time;
      void main(){ vU = cor; vC = col.rgb * (.9 + .1 * sin(s2Time * 4. + position.x * 3. + position.z)); vec4 mv = modelViewMatrix * vec4(position, 1.);
        mv.xyz += normalize(-mv.xyz) * min(col.w * .5, length(mv.xyz) * .5); mv.xy += cor * col.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uK; varying vec2 vU; varying vec3 vC; void main(){ float d = max(1. - length(vU), 0.); gl_FragColor = vec4(vC * (d * d * d) * uK, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 21; mesh.userData.gfx = true; mesh.userData.own = true;
  return mesh;
}

// Cheap light beam: a soft additive cone from the origin down -Y for `len`.
export function beam(R, color, len, r0, r1, k = 0.25) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 20, 1, true).translate(0, -len / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: k }, uLen: { value: len } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform float uLen; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT = -position.y / uLen; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); f = f * f * f;
      float a = f * smoothstep(0., .05, vT) * (1. - smoothstep(.5, 1., vT)) * (1. - vT * .6); gl_FragColor = vec4(uC * a * uK, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 20; mesh.userData.gfx = true; mesh.userData.own = true;
  const D = new THREE.Vector3(0, -1, 0), t = new THREE.Vector3();
  mesh.userData.aim = (x, y, z) => { t.set(x, y, z).sub(mesh.position); mesh.scale.y = t.length() / len; mesh.quaternion.setFromUnitVectors(D, t.normalize()); };
  return mesh;
}

// Soft pool of light on the floor.
export function pool(color, r, k = 0.4) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: k } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 uC; uniform float uK; varying vec2 vU; void main(){ float d = max(1. - length(vU), 0.); gl_FragColor = vec4(uC * smoothstep(0., .8, d) * uK, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), m); mesh.renderOrder = 5; mesh.userData.gfx = true; mesh.userData.own = true; return mesh;
}

export function free(o) { o.traverse(n => { if (n.userData.own) { n.geometry?.dispose(); n.material?.dispose?.(); } }); }

// ------------------------------------------------------------ stage scaffold
export async function setup(ctx, names = []) {
  const { V, R, root, def, q } = ctx;
  const models = await Promise.all([].concat(names).map(n => load(R, n)));
  const S = {
    ...ctx, THREE, level: q.level ?? 2, M: models[0], models, parts: Object.assign({}, ...models.map(m => m.parts)), lamps: Object.assign({}, ...models.map(m => m.lamps)),
    x: Object.assign({}, ...models.map(m => m.x)), rand: rng(def.id.length * 7919 + 17), ticks: [], resumes: [], props: {}, hooks: {}, cleanups: [], lights: [], t: 0,
    add(...o) { for (const x of o) if (x) root.add(x); return o[0]; },
    tick(f) { S.ticks.push(f); return f; },
    part(n) { const p = S.parts[n]; if (!p) console.warn(`bal: missing part ${n}`); return p || new THREE.Group(); },
    light(pos, color = '#ffc080', intensity = 20, range = 14, o = {}) { const l = R.addLight({ type: o.target ? 'spot' : 'point', pos, color, intensity, range, ...o }); l.userData.base = intensity; S.lights.push(l); return l; },
    vol(d) { return S.level > 0 ? R.addVolume(d) : null; },
    decals(list) { if (list.length && S.level > 0) S.add(R.decal(list)); },
    cover(kind, area, o = {}) { return S.add(R.scatter({ kind, area, ...o })); },
    glow(name, k) { const m = S.lamps[name]; if (m) m.userData.u.x = m.userData.base * k; },
    // Bind a part to a stage prop. fn(state, data, prop, obj, dt) runs every frame.
    bind(id, obj, fn, o = {}) {
      if (typeof obj === 'string') obj = S.part(obj);
      obj.userData.fixed = o.fixed ?? true;
      if (fn) { obj.userData.update = (dt, d, p) => fn(p.state, d, p, obj, dt); obj.userData.set = (s, p) => fn(s, p.data, p, obj, 0); }
      S.props[id] = obj; return obj;
    },
  };
  for (const m of models) root.add(m.root);
  return S;
}

// Hinged door from one or two leaf parts whose pivots sit on their hinges.
export function door(S, id, leaves, angle = 1.7) {
  const g = new THREE.Group(), L = leaves.map(([n, dir]) => { const p = S.part(n); g.attach(p); return [p, dir]; });
  S.root.add(g);
  return S.bind(id, g, s => { for (const [p, dir] of L) p.rotation.y = dir * angle * s; });
}

export function done(S, o = {}) {
  return {
    props: S.props, hooks: S.hooks, noBlocks: true, cache: !!o.cache, ...o,
    update(dt, rdt, g) { S.t = g.time; S.g = g; for (const f of S.ticks) f(dt, g.time, g); },
    resume(g) { S.g = g; for (const f of S.resumes) f(g); for (const f of S.ticks) f(0, g.time, g); },
    dispose() { for (const f of S.cleanups) f(); free(S.root); for (const m of S.models) for (const l of Object.values(m.lamps)) l.dispose(); },
  };
}

// A chain of repeated links between two points. `part` holds one pair of links running up +Y, `step` apart.
export function chainRun(part, step = 0.92, max = 24, scale = 1) {
  const src = meshes(part)[0], g = new THREE.Group(); if (!src) return Object.assign(g, { set() {} });
  part.updateMatrixWorld(true);
  const L = new THREE.Matrix4().copy(part.matrixWorld).invert().multiply(src.matrixWorld), im = new THREE.InstancedMesh(src.geometry, src.material, max);
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; g.add(im);
  const Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), s = new THREE.Vector3();
  g.set = (a, b, sag = 0) => {
    const len = a.distanceTo(b), n = Math.min(max, Math.max(1, Math.round(len / (step * scale)))), st = len / n;
    const at = (t, o) => { o.lerpVectors(a, b, t); o.y -= sag * 4 * t * (1 - t); return o; };
    for (let i = 0; i < n; i++) {
      at(i / n, p); at((i + 1) / n, d).sub(p).normalize(); q.setFromUnitVectors(Y, d);
      im.setMatrixAt(i, m.compose(p, q, s.set(scale, st / step, scale)).multiply(L));
    }
    im.count = n; im.instanceMatrix.needsUpdate = true;
  };
  return g;
}
