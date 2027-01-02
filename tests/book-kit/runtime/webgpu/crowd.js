// Instanced crowds skinned from a baked bone texture in anim's layout: one row per frame, three RGBA texels
// per bone holding the rows of a 3x4 skinning matrix.
import * as THREE from '../three.gpu.js';
import { If, float, int, ivec2, vec3, vec4, mix, dot, cos, sin, attribute, textureLoad, positionGeometry, normalGeometry, instanceIndex, vertexIndex, storage } from '../tsl.js';
import { lit } from './material.js';
import { rgb } from '../core/descriptors.js';

const C = n => n.toConst();
const STRIDE = 7;   // vec4 per instance: anim, anim2, pos+yaw, scale+tint, then last frame's anim, anim2, pos+yaw

// Returns a `vertex` hook for lit(). By default the geometry carries aSkin, aSkinW and per instance aAnim, aAnim2.
// createCrowd() passes storage buffers instead, which keeps clear of the vertex buffer limit.
export function crowdSkin(bake, buf = null) {
  const tex = textureLoad(bake.texture);
  return (v) => {
    const vi = int(vertexIndex).mul(2), ii = int(instanceIndex).mul(STRIDE);
    const si = C(buf ? buf.skin.element(vi) : attribute('aSkin', 'vec4')), sw = C(buf ? buf.skin.element(vi.add(1)) : attribute('aSkinW', 'vec4'));
    const skin = (a1, a2, withNormal) => {
      const r0 = vec4(0).toVar(), r1 = vec4(0).toVar(), r2 = vec4(0).toVar();
      const frame = (a, k) => {
        for (const c of ['x', 'y', 'z', 'w']) {
          const w = sw[c];
          If(w.greaterThan(0), () => {
            const x = C(int(si[c]).mul(3)), y0 = C(int(a.x)), y1 = C(int(a.y)), wk = C(w.mul(k));
            [r0, r1, r2].forEach((r, i) => { r.addAssign(mix(tex.load(ivec2(x.add(i), y0)), tex.load(ivec2(x.add(i), y1)), a.z).mul(wk)); });
          });
        }
      };
      If(a1.w.greaterThan(0.001), () => { frame(a1, a1.w.oneMinus()); frame(a2, a1.w); }).Else(() => { frame(a1, float(1)); });
      const p = vec4(positionGeometry, 1), n = vec4(normalGeometry, 0);
      return [vec3(dot(r0, p), dot(r1, p), dot(r2, p)), withNormal ? vec3(dot(r0, n), dot(r1, n), dot(r2, n)) : null];
    };
    if (!buf) {
      const [P, N] = skin(C(attribute('aAnim', 'vec4')), C(attribute('aAnim2', 'vec4')), true);
      v.position = P; v.normal = N.normalize(); return;
    }
    const at = i => C(buf.inst.element(ii.add(i))), s = C(at(3).x);
    const place = (i, j, withNormal) => {
      const [P, N] = skin(at(i), at(i + 1), withNormal), q = at(j), c = C(cos(q.w)), sn = C(sin(q.w));
      const turn = d => { const e = C(d); return vec3(e.x.mul(c).add(e.z.mul(sn)), e.y, e.z.mul(c).sub(e.x.mul(sn))); };
      return [turn(P).mul(s).add(q.xyz), N && turn(N)];
    };
    const [P, N] = place(0, 2, true);
    v.position = P; v.normal = N.normalize();
    if (!v.shadow && v.builder.needsPreviousData?.()) v.previous = place(4, 6, false)[0];
  };
}

const store = (n) => { const attr = new THREE.StorageBufferAttribute(new Float32Array(Math.max(1, n) * 4), 4); attr.setUsage(THREE.DynamicDrawUsage); return { attr, array: attr.array, node: storage(attr, 'vec4', Math.max(1, n)).toReadOnly() }; };

function crowdGeometry(src, bake, remapped) {
  const g = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'color']) if (src.attributes[k]) g.setAttribute(k, src.attributes[k]);
  g.setIndex(src.index); for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  const si = src.attributes.skinIndex || src.attributes.aSkin, sw = src.attributes.skinWeight || src.attributes.aSkinW, n = si.count, buf = store(n * 2), a = buf.array;
  for (let i = 0; i < n; i++) {
    let s = 0; const o = i * 8;
    for (let d = 0; d < 4; d++) { const b = si.getComponent(i, d); a[o + d] = remapped || !bake.remap ? b : bake.remap[b] ?? 0; s += (a[o + 4 + d] = sw.getComponent(i, d)); }
    if (s > 0) for (let d = 0; d < 4; d++) a[o + 4 + d] /= s; else a[o + 4] = 1;
  }
  return { g, buf };
}

export function createCrowd(engine, o = {}) {
  const { bake } = o, count = Math.max(0, o.count ?? 100), W = STRIDE * 4, I4 = store(count * STRIDE), D = I4.array, owner = engine.impl._owner;
  let dirty = true, moving = true;
  const touch = () => { dirty = true; };
  const parts = [];
  const mesh = (src, mat, def, remapped, tinted) => {
    const { g, buf } = crowdGeometry(src, bake, remapped); g.instanceCount = count;
    const skin = crowdSkin(bake, { skin: buf.node, inst: I4.node });
    const make = m0 => {
      const prev = m0?._kit?.hooks || {};
      const m = lit(engine, m0?.isMaterial ? m0 : { ...def, ...(m0 || {}) }, {
        ...prev, key: 'crowd', character: prev.character ?? false, _from: m0?._kit, uniforms: m0?._kit?.uniforms || prev.uniforms,
        vertex(v, k) { skin(v, k); prev.vertex?.(v, k); },
        surface(s, k) { if (tinted) s.albedo = vec3(s.albedo).mul(I4.node.element(int(instanceIndex).mul(STRIDE).add(3)).yzw.toVarying()); prev.surface?.(s, k); },
      });
      if (m0?._kit?.textures) m._kit.textures = m0._kit.textures;
      return m;
    };
    const m = new THREE.Mesh(g, Array.isArray(mat) ? mat.map(make) : make(mat));
    m.frustumCulled = false; m.castShadow = (o.shadows ?? true) && engine.q.shadow > 0; m.receiveShadow = true; m.userData.kit = { dynamic: true, noGI: true };
    parts.push({ m, buf }); return m;
  };
  const object = mesh(o.geometry, o.material, { color: 0x8a8580, roughness: 0.8 }, o.remapped, true); object.name = 'crowd';
  let gone = false, ready = Promise.resolve();
  if (o.props?.length) {   // props need anim's grip placement; loaded by URL so installs without anim stay valid
    const url = new URL('../anim/crowd.js', import.meta.url).href;
    ready = import(url).then(({ crowdProp }) => { if (!gone) for (const p of o.props) object.add(mesh(crowdProp(bake, p.geometry, p), p.material, { color: 0x9a9a9a, roughness: 0.5, metalness: 0.5 }, true, false)); })
      .catch(e => console.warn('kit: crowd props', e));
  }
  const first = Object.values(bake.clips || {})[0] || { row: 0, frames: 1, dur: 1, loop: true };
  const S = Array.from({ length: count }, () => ({ c: first, t: 0, rate: 1, old: null, ot: 0, orate: 1, fade: 0, left: 0 }));
  const rows = (o4, c, t) => {
    let f = (t / c.dur) * (c.loop ? c.frames : c.frames - 1);
    f = c.loop ? ((f % c.frames) + c.frames) % c.frames : Math.min(Math.max(f, 0), c.frames - 1);
    const a = Math.floor(f), b = c.loop ? (a + 1) % c.frames : Math.min(a + 1, c.frames - 1);
    D[o4] = c.row + a; D[o4 + 1] = c.row + b; D[o4 + 2] = f - a;
  };
  // Once per drawn frame: what was drawn last becomes the previous pose.
  const last = new Float32Array(D.length); let drawn = false;
  const flush = () => {
    if (!dirty && !moving) return;
    const src = drawn ? last : D;
    for (let j = 0; j < D.length; j += W) {
      for (let i = 0; i < 12; i++) D[j + 16 + i] = src[j + i];
      for (let i = 0; i < 12; i++) last[j + i] = D[j + i];
    }
    drawn = true; moving = dirty; dirty = false; I4.attr.needsUpdate = true;
  };
  (owner.perFrame ||= new Set()).add(flush);
  for (let i = 0; i < count; i++) D.fill(1, i * W + 12, i * W + 16);
  const crowd = {
    object, count, bake, auto: o.auto ?? true, ready,
    set(i, s) {
      const I = S[i]; if (!I) return crowd; const j = i * W;
      if (s.pos) { const p = s.pos; if (p.x !== undefined) { D[j + 8] = p.x; D[j + 9] = p.y; D[j + 10] = p.z; } else { D[j + 8] = p[0]; D[j + 9] = p[1]; D[j + 10] = p[2]; } }
      if (s.yaw != null) D[j + 11] = s.yaw; if (s.scale != null) D[j + 12] = s.scale;
      if (s.clip && bake.clips[s.clip]) { I.c = bake.clips[s.clip]; I.t = 0; }
      if (s.phase != null) I.t = s.phase * I.c.dur; if (s.t != null) I.t = s.t; if (s.speed != null) I.rate = s.speed;
      if (s.tint != null) D.set(rgb(s.tint), j + 13);
      rows(j, I.c, I.t); touch();
      return crowd;
    },
    play(i, clip, fade = 0.3) {
      const I = S[i], c = bake.clips[clip]; if (!I || !c || c === I.c) return crowd;
      I.old = I.c; I.ot = I.t; I.orate = I.rate; I.fade = I.left = fade; I.c = c; I.t = c.loop && I.old.loop ? (I.ot / I.old.dur) * c.dur : 0;
      return crowd;
    },
    setPhase(p, only) { for (let i = 0; i < count; i++) if (!only || only(i)) { S[i].t = p * S[i].c.dur; rows(i * W, S[i].c, S[i].t); } touch(); return crowd; },
    update(dt) {
      for (let i = 0; i < count; i++) {
        const I = S[i], j = i * W; I.t += dt * I.rate; rows(j, I.c, I.t);
        if (I.left > 0) { I.left -= dt; I.ot += dt * I.orate; rows(j + 4, I.old, I.ot); D[j + 3] = Math.max(0, I.left / I.fade); }
        else D[j + 3] = 0;
      }
      touch();
    },
    dispose() { gone = true; owner.perFrame.delete(flush); object.removeFromParent(); for (const { m, buf } of parts) { m.geometry.dispose(); buf.attr.dispose?.(); for (const x of [].concat(m.material)) x.dispose(); } I4.attr.dispose?.(); },
  };
  for (let i = 0; i < count; i++) crowd.set(i, {});
  return crowd;
}
