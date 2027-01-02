// Growable-free instanced quad batches.
import * as THREE from '../vendor/three.module.min.js';

export const PREMUL = { transparent: true, forceSinglePass: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

export function fxFlags(o) { o.userData.fx = true; o.userData.noAO = true; o.userData.nossao = true; o.userData.noShadow = true; o.userData.noDepth = true; o.castShadow = false; o.receiveShadow = false; return o; }

// layout: {name: size}
export class QuadBatch {
  constructor(max, layout, material, order = 10, base) {
    this.max = max; this.n = 0;
    const g = this.geo = new THREE.InstancedBufferGeometry();
    if (base) { g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); }
    else {
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
    }
    this.a = {}; this.attr = {};
    for (const k in layout) {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(max * layout[k]), layout[k]); at.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, at); this.attr[k] = at; this.a[k] = at.array;
    }
    g.instanceCount = 0;
    this.mesh = fxFlags(new THREE.Mesh(g, material)); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
  }
  get full() { return this.n >= this.max; }
  flush() {
    const n = this.n; this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (!n) return;
    for (const k in this.attr) { const at = this.attr[k]; at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.dispose(); }
}

// Hook a material so the scene buffers are captured right before it draws.
export function useGrab(ctx, mesh, color, depth) {
  ctx.exposure?.bind(mesh.material);
  mesh.onBeforeRender = (renderer, scene, cam, geo) => {
    // Stay out of override passes (normals, depth prepass) that would draw the raw quads.
    if (scene?.overrideMaterial) { geo.userData.skip = [geo.drawRange.count, geo.instanceCount]; geo.setDrawRange(0, 0); return; }
    ctx.grab.grab(renderer, cam, color, depth);
    mesh.material.uniformsNeedUpdate = true;
  };
  mesh.onAfterRender = (renderer, scene, cam, geo) => { if (geo.userData.skip) { geo.setDrawRange(0, geo.userData.skip[0]); geo.userData.skip = null; } };
  return mesh;
}
export function shared(ctx) { return { ...ctx.grab.uniforms, ...ctx.light.uniforms, uTime: ctx.uTime, uNoise: { value: ctx.tex.noise } }; }
