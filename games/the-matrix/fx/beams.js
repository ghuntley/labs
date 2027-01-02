// Soft volumetric light cones and ground-fog layers.
import * as THREE from '../vendor/three.module.min.js';
import { PREMUL, fxFlags, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL } from './grab.js';

let coneGeo = null;
function geo() {
  if (coneGeo) return coneGeo;
  // unit cone along +Z from 0 to 1, radius 0 -> 1; the shader applies the start radius
  const g = new THREE.CylinderGeometry(1, 1, 1, 32, 8, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return (coneGeo = g);
}

export function lightCone(ctx, o = {}) {
  const U = { ...shared(ctx), uCol: { value: new THREE.Vector3(1, 1, 1) }, uShape: { value: new THREE.Vector4(0.1, 2, 10, 1) }, uK: { value: new THREE.Vector4(1, 0.5, ctx.rng() * 10, o.tight || 0) } };
  const m = new THREE.ShaderMaterial({
    ...PREMUL, side: THREE.DoubleSide, uniforms: U,
    vertexShader: `uniform vec4 uShape; varying vec3 vW; varying vec3 vN; varying vec3 vL;
      void main(){ float t = position.z; float r = mix(uShape.x, uShape.y, t); vec3 p = vec3(position.xy * r, t * uShape.z);
        vec3 n = normalize(vec3(position.xy, -(uShape.y - uShape.x) / uShape.z));
        vL = vec3(position.xy, t); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uCol; uniform vec4 uShape; uniform vec4 uK; uniform float uTime; uniform float uExposure; uniform sampler2D uNoise;
      varying vec3 vW; varying vec3 vN; varying vec3 vL;
      ${GRAB_GLSL}
      ${OUT_GLSL}
      void main(){ vec3 V = normalize(cameraPosition - vW); float f = abs(dot(normalize(vN), V));
        float t = vL.z; float body = pow(f, 1.5 + uK.w * 2.0);
        float fall = pow(max(1.0 - t, 0.0), 1.6) * smoothstep(0.0, 0.04, t);
        float ang = atan(vL.y, vL.x) / 6.2832;
        float n = texture2D(uNoise, vec2(ang * 2.0 + uK.z, t * 0.8 - uTime * 0.03)).r * 0.65 + texture2D(uNoise, vW.xz * 0.15 + vW.y * 0.1 + uTime * 0.02).g * 0.35;
        float dust = mix(1.0, 0.3 + 1.4 * n, uK.y);
        vec4 mv = viewMatrix * vec4(vW, 1.0);
        float soft = fxSoft(-mv.z, max(0.3, uShape.y * 0.5)) * smoothstep(0.2, 2.0, -mv.z);
        float a = body * fall * dust * soft * uK.x * 0.3;
        gl_FragColor = vec4(fxAdd(uCol * a * uExposure), 0.0); }`,
  });
  const mesh = fxFlags(new THREE.Mesh(geo(), m)); mesh.frustumCulled = false; mesh.renderOrder = 27; mesh.name = 'fx:cone';
  useGrab(ctx, mesh, false, true); ctx.group.add(mesh);
  const Z = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3();
  return {
    mesh,
    set(p, dir, len, r0, r1, col, k, noise = 0.5) { mesh.position.set(p[0], p[1], p[2]); mesh.quaternion.setFromUnitVectors(Z, d.set(dir[0], dir[1], dir[2]).normalize()); U.uShape.value.set(r0, r1, len, 1); U.uCol.value.set(col[0], col[1], col[2]); U.uK.value.x = k; U.uK.value.y = noise; mesh.visible = k > 0.001; },
    dispose() { mesh.removeFromParent(); m.dispose(); },
  };
}

// Layered ground fog: a few horizontal noise sheets plus the illusion of depth from soft intersections.
export function fogLayer(ctx, o = {}) {
  const layers = ctx.detail >= 2 ? 5 : ctx.detail >= 1 ? 3 : 2;
  const g = new THREE.PlaneGeometry(1, 1, 1, 1); g.rotateX(-Math.PI / 2);
  const pos = [], idx = [], P = g.attributes.position;
  for (let l = 0; l < layers; l++) { for (let i = 0; i < 4; i++) pos.push(P.getX(i), (l + 0.5) / layers, P.getZ(i)); const b = l * 4; idx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); g.dispose();
  const U = { ...shared(ctx), uCol: { value: new THREE.Vector3(1, 1, 1) }, uSize: { value: new THREE.Vector3(10, 1, 10) }, uK: { value: new THREE.Vector4(0.3, 0, 0, 1 / layers) }, uLit: { value: new THREE.Vector3(1, 1, 1) } };
  const m = new THREE.ShaderMaterial({
    ...PREMUL, side: THREE.DoubleSide, uniforms: U,
    vertexShader: `uniform vec3 uSize; varying vec3 vW; varying vec3 vL; varying float vZ;
      void main(){ vL = position; vec4 w = modelMatrix * vec4(position * uSize, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform vec3 uLit; uniform vec4 uK; uniform vec3 uSize; uniform sampler2D uNoise; uniform float uTime;
      varying vec3 vW; varying vec3 vL; varying float vZ;
      ${GRAB_GLSL}
      ${OUT_GLSL}
      void main(){ vec2 uv = vW.xz * 0.06 + vL.y * 0.37; vec2 fl = uK.yz;
        float n = texture2D(uNoise, uv + fl).r * 0.6 + texture2D(uNoise, uv * 2.7 - fl * 1.3 + 0.5).g * 0.4;
        float edge = (1.0 - smoothstep(0.25, 0.5, max(abs(vL.x), abs(vL.z))));
        vec3 V = normalize(cameraPosition - vW); float graze = clamp(0.25 / max(abs(V.y), 0.05), 0.4, 2.5);
        float d = smoothstep(0.3, 0.75, n) * (1.0 - vL.y * 0.7);
        float a = clamp(d * uK.x * uK.w * 3.0 * graze, 0.0, 0.9) * edge * fxSoft(vZ, max(uSize.y, 0.4)) * smoothstep(0.5, 3.0, vZ);
        gl_FragColor = vec4(fxOut(uCol * uLit) * a, a); }`,
  });
  const mesh = fxFlags(new THREE.Mesh(G, m)); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.name = 'fx:fog';
  useGrab(ctx, mesh, false, true); ctx.group.add(mesh);
  return { mesh, U, dispose() { mesh.removeFromParent(); G.dispose(); m.dispose(); } };
}
