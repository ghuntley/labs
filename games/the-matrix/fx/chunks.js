// One draw call for many unique rigid chunks. Per-chunk transforms live in a float texture
// read by a patched standard material.
import * as THREE from '../vendor/three.module.min.js';
import { patch } from './materials.js';

const CHUNK_GLSL = /* glsl */`
attribute float aChunk; attribute vec3 aTint;
uniform highp sampler2D uChunks;
varying vec3 vTint; varying vec3 vLocal;
vec3 fxRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

export class ChunkSet {
  // parts: [{pos, nor, uv, tint:[r,g,b] | per-vertex array, inner}]
  constructor(ctx, parts, material, o = {}) {
    this.ctx = ctx; this.n = parts.length; this.o = o;
    let nv = 0; for (const p of parts) nv += p.pos.length / 3;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), id = new Float32Array(nv), tint = new Float32Array(nv * 3), edge = new Float32Array(nv);
    let k = 0;
    parts.forEach((p, i) => {
      const c = p.pos.length / 3; pos.set(p.pos, k * 3); nor.set(p.nor, k * 3); if (p.uv) uv.set(p.uv, k * 2);
      for (let v = 0; v < c; v++) {
        id[k + v] = i; const inner = p.inner ? p.inner[v] : 0; edge[k + v] = inner;
        const t = p.colors ? null : inner && p.innerTint ? p.innerTint : p.tint || [1, 1, 1];
        for (let j = 0; j < 3; j++) tint[(k + v) * 3 + j] = t ? t[j] : p.colors[v * 3 + j];
      }
      k += c;
    });
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aChunk', new THREE.BufferAttribute(id, 1)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3)); g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1));
    this.data = new Float32Array(Math.max(1, this.n) * 8);
    this.tex = new THREE.DataTexture(this.data, 2, Math.max(1, this.n), THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    const U = this.uniforms = { uChunks: { value: this.tex }, uGlow: { value: new THREE.Vector4(0, 0, 0, 0) }, uNoiseC: { value: ctx.tex.noise }, uGrain: { value: o.grain ?? 0.5 } };
    const vert = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = CHUNK_GLSL + 'attribute float aEdge; varying float vEdge;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vec4 chP = texelFetch(uChunks, ivec2(0, int(aChunk + 0.5)), 0); vec4 chQ = texelFetch(uChunks, ivec2(1, int(aChunk + 0.5)), 0);
          objectNormal = fxRot(chQ, objectNormal);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifndef FX_HASN
          vec4 chP = texelFetch(uChunks, ivec2(0, int(aChunk + 0.5)), 0); vec4 chQ = texelFetch(uChunks, ivec2(1, int(aChunk + 0.5)), 0);
          #endif
          vTint = aTint; vLocal = position + aChunk * 0.37; vEdge = aEdge;
          transformed = fxRot(chQ, transformed) * chP.w + chP.xyz;`);
    };
    const m = this.mat = material;
    patch(m, 'chunks' + (o.glass ? 'g' : ''), sh => {
      vert(sh); sh.vertexShader = '#define FX_HASN\n' + sh.vertexShader;
      sh.fragmentShader = 'uniform vec4 uGlow; uniform sampler2D uNoiseC; uniform float uGrain; varying vec3 vTint; varying vec3 vLocal; varying float vEdge;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb *= vTint;
          ${o.glass ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 1.0, 0.92), vEdge * 0.6); diffuseColor.a = mix(diffuseColor.a, 1.0, vEdge);' : `
          vec2 guv = vLocal.xy + vLocal.z * 0.71;
          float gr = texture2D(uNoiseC, guv * 1.7).r * 0.6 + texture2D(uNoiseC, guv * 6.1).g * 0.4;
          diffuseColor.rgb *= mix(1.0, 0.55 + 0.9 * gr, uGrain * (0.35 + 0.65 * vEdge));`}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += uGlow.rgb * uGlow.a * (0.08 + 0.92 * vEdge);
          ${o.glass ? 'totalEmissiveRadiance += uGlint * vec3(0.5, 0.8, 0.75) * vEdge * 0.25;' : ''}`);
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.name = 'fx:chunks'; this.mesh.userData.fx = true;
    this.mesh.matrixAutoUpdate = false;
    if (!o.glass && ctx.R.q?.shadows) {
      const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); patch(dm, 'chunkd', vert);
      this.mesh.customDepthMaterial = dm; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    }
    if (o.glass) { this.mesh.renderOrder = 5; this.mesh.userData.noAO = true; }
    ctx.group.add(this.mesh);
  }
  set(i, p, q, s = 1) { const d = this.data, o = i * 8; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = s; d[o + 4] = q[0]; d[o + 5] = q[1]; d[o + 6] = q[2]; d[o + 7] = q[3]; this.tex.needsUpdate = true; }
  dispose() {
    this.mesh.removeFromParent(); this.geo.dispose(); this.tex.dispose(); this.ctx.reflMats.delete(this.mat); this.mat.dispose(); this.mesh.customDepthMaterial?.dispose();
  }
}
