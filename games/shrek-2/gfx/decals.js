// Shared decals, laid flat, draped over terrain or projected onto a mesh.
import * as THREE from '../vendor/three.module.min.js';
import { DecalGeometry } from '../vendor/addons/geometries/DecalGeometry.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { install } from './surface.js';
import { flat, toColor, toVec3 } from './shared.js';

export const DECALS = ['cracks', 'moss', 'stain', 'leaves', 'scorch', 'poster', 'runes', 'footprints', 'grime', 'drips', 'puddle', 'splat', 'petals', 'hooves', 'notice', 'ivy'];
const ALIAS = { crack: 'cracks', stains: 'stain', leaf: 'leaves', burn: 'scorch', posters: 'poster', wanted: 'poster', rune: 'runes', glyph: 'runes', sigil: 'runes', footprint: 'footprints', tracks: 'footprints', steps: 'footprints', dirt: 'grime', soot: 'grime', drip: 'drips', leak: 'drips', streaks: 'drips', wet: 'puddle', splash: 'splat', paint: 'splat', mud: 'splat', hoofprints: 'hooves', hoof: 'hooves', decree: 'notice', sign: 'notice', vines: 'ivy', vine: 'ivy' };
const DEF = { runes: { color: '#80c0ff', glow: 2.5 }, splat: { color: '#6a4a2a' }, mud: { color: '#4a3420' }, poster: { upright: 1 }, notice: { upright: 1 }, drips: { upright: 1 }, ivy: { upright: 1 }, cracks: { bump: 2 }, footprints: { bump: 1.5 }, moss: { bump: 1.5 } };

export class Decals {
  constructor(T, mats) { this.T = T; this.mats = mats; this.cache = new Map(); this.c = { value: flat(0, 0, 0, 0, true) }; this.a = { value: flat(0, 128, 200) }; this.n = 0; }
  load() {
    if (this.ready) { this.T.touch('decals.webp'); this.T.touch('decals_a.webp'); return this.ready; }
    const max = this.mats.q.level >= 2 ? 2048 : this.mats.q.level ? 1024 : 512;
    return this.ready = Promise.all([this.T.load('decals.webp', { srgb: true, repeat: false, max }).then(t => { t.anisotropy = 4; this.c.value = t; }), this.T.load('decals_a.webp', { repeat: false, max }).then(t => { this.a.value = t; })]).catch(() => {});
  }
  material(kind, d) {
    const name = DECALS.includes(kind) ? kind : ALIAS[kind] || 'grime', D = { ...DEF[name], ...DEF[kind] };
    const custom = d.map || d.texture;
    const color = d.color ?? d.tint ?? D.color ?? '#ffffff', glow = d.glow ?? (d.emissive ? 2 : D.glow ?? 0), opacity = d.opacity ?? 1;
    const key = custom ? null : [name, String(color), glow, opacity, d.rough, String(d.emissive)].join('|');
    if (key && this.cache.has(key)) return this.cache.get(key);
    if (!custom) this.load();
    const m = new THREE.MeshStandardMaterial({ color: toColor(color), roughness: d.rough ?? 0.8, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, opacity });
    m.name = 'gfx:decal:' + name; m.userData.gfx = 'decal';
    if (glow) { m.emissive = toColor(d.emissive && d.emissive !== true ? d.emissive : color); m.emissiveIntensity = glow; }
    const uni = { ...this.mats.lightUniforms({ rim: 0 }), s2DC: custom ? { value: custom.isTexture ? custom : this.c.value } : this.c, s2DA: this.a, s2DP: { value: new THREE.Vector4(D.bump ?? 1, d.rough ?? -1, 0, 0) } };
    if (typeof custom === 'string') { uni.s2DC = { value: flat(0, 0, 0, 0) }; this.T.load(custom, { srgb: true, repeat: false }).then(t => { uni.s2DC.value = t; }, () => {}); }
    const bump = !custom && this.mats.q.detail > 0;
    install(m, {
      lite: 1, vpars: 'varying vec2 vDec;', vbegin: 'vDec = uv;',
      fpars: 'varying vec2 vDec; uniform sampler2D s2DC, s2DA; uniform vec4 s2DP; vec3 dA;',
      map: custom ? 'vec4 dc = texture2D(s2DC, vDec); diffuseColor *= dc; dA = vec3(dc.a, .5, .8); if (diffuseColor.a < .01) discard;'
        : 'dA = texture2D(s2DA, vDec).rgb; diffuseColor.rgb *= texture2D(s2DC, vDec).rgb; diffuseColor.a *= dA.r; if (diffuseColor.a < .01) discard;',
      rough: custom ? '' : 'roughnessFactor = s2DP.y >= 0. ? s2DP.y : clamp(dA.b, .04, 1.);',
      normal: bump ? `{ vec2 e = vec2(1.5 / 1536., 0.); float hx = texture2D(s2DA, vDec + e).g - texture2D(s2DA, vDec - e).g, hy = texture2D(s2DA, vDec + e.yx).g - texture2D(s2DA, vDec - e.yx).g;
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 t0 = dFdx(vDec), t1 = dFdy(vDec);
        vec3 T = (q0 * t1.y - q1 * t0.y) * sign(t0.x * t1.y - t1.x * t0.y), B = (q1 * t0.x - q0 * t1.x) * sign(t0.x * t1.y - t1.x * t0.y);
        if (dot(T, T) > 0. && dot(B, B) > 0.) normal = normalize(normal - (normalize(T) * hx + normalize(B) * hy) * 2.5 * s2DP.x); }` : '',
      emit: 'totalEmissiveRadiance *= s2Misc.y;',
    }, uni);
    if (key) this.cache.set(key, m);
    return m;
  }

  geometry(d, ctx) {
    const kind = d.kind || d.type || 'grime', name = DECALS.includes(kind) ? kind : ALIAS[kind] || 'grime', cell = DECALS.indexOf(name);
    const n = d.normal ? toVec3(d.normal).normalize() : d.facing !== undefined ? new THREE.Vector3(Math.sin(d.facing), 0, Math.cos(d.facing)) : new THREE.Vector3(0, 1, 0);
    const ground = d.ground || (typeof d.height === 'function' ? d.height : null) || ctx.groundAt;
    const p = Array.isArray(d.pos) && d.pos.length === 2 ? new THREE.Vector3(d.pos[0], ground ? ground(d.pos[0], d.pos[1]) : 0, d.pos[1]) : toVec3(d.pos || [0, 0, 0]);
    const s = d.size ?? d.scale ?? 1.5, [w, h] = Array.isArray(s) ? (s.length === 3 ? [s[0], s[2]] : s) : [s, s];
    const upright = DEF[name]?.upright || Math.abs(n.y) < 0.7;
    const rot = d.rot ?? d.rotation ?? d.yaw ?? (upright ? 0 : ((this.n++ * 2.39996) % 6.283));
    // frame: x right, y up the image, z out of the surface
    const up = Math.abs(n.y) > 0.95 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    const X = new THREE.Vector3().crossVectors(up, n).normalize(), Y = new THREE.Vector3().crossVectors(n, X);
    const basis = new THREE.Matrix4().makeBasis(X, Y, n); basis.multiply(new THREE.Matrix4().makeRotationZ(rot));
    let g = null;
    const target = d.target || d.on || d.mesh;
    if (target?.isObject3D) {
      target.updateWorldMatrix(true, true);
      const e = new THREE.Euler().setFromRotationMatrix(basis), size = new THREE.Vector3(w, h, d.depth ?? Math.max(w, h) * 0.5), list = [];
      const box = new THREE.Box3().setFromCenterAndSize(p, new THREE.Vector3().setScalar(Math.max(w, h, size.z) * 1.5)), bb = new THREE.Box3();
      target.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible) return; bb.setFromObject(o); if (!bb.intersectsBox(box)) return; const dg = new DecalGeometry(o, p, e, size); if (dg.attributes.position.count) list.push(dg); });
      if (list.length) g = list.length > 1 ? mergeGeometries(list) : list[0];
    }
    if (!g) {
      const drape = ground && n.y > 0.7 && d.drape !== false && Math.abs(ground(p.x, p.z) - p.y) < 0.3;
      const seg = drape ? Math.min(16, Math.max(2, Math.ceil(Math.max(w, h) / 0.4))) : 1;
      g = new THREE.PlaneGeometry(w, h, seg, seg).applyMatrix4(basis).translate(p.x + n.x * 0.005, p.y + n.y * 0.005, p.z + n.z * 0.005);
      if (drape) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, ground(P.getX(i), P.getZ(i)) + 0.015 + (p.y - ground(p.x, p.z))); g.computeVertexNormals(); g.computeBoundingSphere(); }
    }
    if (!(d.map || d.texture)) { const uv = g.attributes.uv, cx = cell % 4, cy = 3 - (cell >> 2); for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + 0.01 + uv.getX(i) * 0.98) / 4, (cy + 0.01 + uv.getY(i) * 0.98) / 4); }
    g.userData.s2Metric = true;
    return g;
  }
  mesh(g, m) { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = -4; o.name = 'decal'; o.userData.gfx = 'decal'; o.userData.dispose = () => g.dispose(); return o; }
  // One decal, or a list of them merged by material.
  make(d, ctx) {
    if (typeof d === 'string') d = { kind: d };
    if (!Array.isArray(d) && !d.list) return this.mesh(this.geometry(d, ctx), this.material(d.kind || d.type || 'grime', d));
    const list = Array.isArray(d) ? d : d.list.map(e => ({ ...d, list: null, ...e })), by = new Map(), group = new THREE.Group();
    for (const e of list) { const m = this.material(e.kind || e.type || 'grime', e); let g = this.geometry(e, ctx); if (g.index) g = g.toNonIndexed(); (by.get(m) || by.set(m, []).get(m)).push(g); }
    for (const [m, gs] of by) group.add(this.mesh(mergeGeometries(gs), m));
    group.name = 'decals'; group.userData.gfx = 'decal'; group.userData.dispose = () => group.children.forEach(c => c.geometry.dispose());
    return group;
  }
}
