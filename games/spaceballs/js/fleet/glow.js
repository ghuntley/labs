// Engine flares, plumes, running lights and other additive glows, batched per model.
import * as THREE from '../gfx/three.js';
import { SU } from './surf.js';

const lin = c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

// list: [{ p, c, s, ch, d?, len?, blink?, k? }]. A glow with `len` is a plume trailing along d.
export function glows(list) {
  const n = list.length; if (!n) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 4), C = new Float32Array(n * 4), D = new Float32Array(n * 4), E = new Float32Array(n * 4);
  list.forEach((l, i) => {
    const c = lin(l.c).multiplyScalar(l.k ?? 1);
    A.set([...l.p, l.s], i * 4); C.set([c.r, c.g, c.b, l.ch || 0], i * 4);
    D.set([...(l.d || [0, 0, 0]), l.len || 0], i * 4); E.set([l.blink || 0, (i * 0.618) % 1, l.min ?? 0, l.soft ?? 0], i * 4);
  });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4));
  g.setAttribute('iD', new THREE.InstancedBufferAttribute(D, 4)); g.setAttribute('iE', new THREE.InstancedBufferAttribute(E, 4));
  g.instanceCount = n;
  const u = { sTime: SU.sTime, sFlash: SU.sFlash, uChan: { value: new Array(8).fill(1) }, uG: { value: new THREE.Vector4(1, 1, 0, 0) }, uMix: { value: new THREE.Vector4(1, 1, 1, 0) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 iA, iC, iD, iE; uniform float uChan[8]; uniform vec4 uG, uMix; uniform float sTime, sFlash;
      varying vec2 vQ; varying vec3 vC; varying vec2 vK;
      void main(){
        float k = uChan[int(iC.a + .5)] * uG.x;
        if (iE.x > 0.) k *= mix(.7, smoothstep(.0, .08, fract(sTime * iE.x + iE.y)) * (1. - smoothstep(.25, .4, fract(sTime * iE.x + iE.y))), sFlash);
        float sc = length(modelMatrix[0].xyz);
        vec4 c = modelViewMatrix * vec4(iA.xyz, 1.);
        vec3 d = iD.xyz; float hasD = step(.5, dot(d, d));
        vec3 dv = hasD > .5 ? normalize(mat3(modelViewMatrix) * d) : vec3(0.);
        float face = dot(dv, normalize(-c.xyz));
        float r = iA.w * sc;
        r = max(r, -c.z * iE.z);
        vQ = position.xy; vC = mix(iC.rgb, uMix.rgb * max(iC.r, max(iC.g, iC.b)), uMix.a * step(.5, iC.a) * step(iC.a, 1.5));
        if (iD.w > 0.) {
          // plume: a ribbon along the axis, turned to the eye
          float L = iD.w * sc * uG.y * (.35 + .65 * min(k, 1.5)) * (1. + .06 * sin(sTime * 31. + iE.y * 40.));
          vec3 side = cross(dv, normalize(-c.xyz)); float sl = length(side); side = sl > 1e-3 ? side / sl : vec3(1., 0., 0.);
          float t = position.y * .5 + .5;
          c.xyz += dv * L * t + side * position.x * r;
          vK = vec2(1., iE.y); k *= smoothstep(1., .75, abs(face));
        } else {
          if (hasD > .5) { k *= mix(.25, 1., smoothstep(-.4, .6, face)); c.xyz += dv * r * .25; }
          c.xyz += normalize(-c.xyz) * r * .35;
          c.xy += position.xy * r * (.6 + .4 * min(k, 1.5));
          vK = vec2(0., iE.w);
        }
        vC *= k;
        gl_Position = k > .002 ? projectionMatrix * c : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `uniform float sTime; varying vec2 vQ; varying vec3 vC; varying vec2 vK;
      void main(){
        vec3 o;
        if (vK.x > .5) {
          float t = vQ.y * .5 + .5, w = mix(1., .25, t), x = abs(vQ.x) / w;
          float core = exp(-x * x * 5.) * pow(1. - t, 1.6) * smoothstep(0., .04, t);
          float fl = .85 + .15 * sin(t * 24. - sTime * 40. + vK.y * 20.);
          o = vC * core * fl * 2.2 + vec3(1.) * exp(-x * x * 14.) * pow(1. - t, 4.) * .8 * step(.01, dot(vC, vec3(1.)));
        } else {
          float r = length(vQ); if (r > 1.) discard;
          float halo = pow(1. - r, 3.) * .9, core = smoothstep(.42, .18, r) * (1. - vK.y);
          o = vC * (halo * 1.6 + core * 3.) + vec3(core) * .6 * min(1., dot(vC, vec3(.33)));
        }
        gl_FragColor = vec4(o, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.userData.u = u;
  return mesh;
}

// A soft additive column, for beams, light shafts and exhaust.
export function beam(r0, r1, len, color, k = 1, { seg = 20, flow = 1, fall = 1.5 } = {}) {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true); g.translate(0, len / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { sTime: SU.sTime, uC: { value: new THREE.Color(color) }, uB: { value: new THREE.Vector4(k, flow, fall, 0) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform vec4 uB; uniform float sTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV)));
        float a = vUv.x * 6.2832; float s = .75 + .25 * sin(a * 7. + sin(vUv.y * 9. - sTime * uB.y * 3.) * 2.) * sin(a * 3. - vUv.y * 5. + sTime * uB.y);
        float v = pow(1. - vUv.y, uB.z) * smoothstep(0., .06, vUv.y);
        gl_FragColor = vec4(uC * pow(f, 1.8) * v * s * uB.x, 1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 11; return mesh;
}
