// Background drawn from the same HDR sky that lit the bake.
import * as THREE from '../three.js';

export function skyDome(tex, range, o = {}) {
  tex.wrapS = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true,
    uniforms: { t: { value: tex }, k: { value: new THREE.Vector4(range, o.k ?? 1, o.turn || 0, o.sat ?? 1) }, tint: { value: new THREE.Vector3(...(o.tint || [1, 1, 1])) }, fogC: { value: new THREE.Vector4(...(o.fog || [0, 0, 0, 0])) } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform sampler2D t; uniform vec4 k; uniform vec3 tint; uniform vec4 fogC; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); vec2 uv = vec2(fract(atan(d.z,d.x)*0.15915494+0.5-k.z), acos(clamp(d.y,-1.0,1.0))*0.31830989);
        vec3 c = textureLod(t, uv, 0.0).rgb; c = c*c*k.x*k.y; float l = dot(c, vec3(0.2126,0.7152,0.0722)); c = max(mix(vec3(l), c, k.w), 0.0)*tint;
        c = mix(c, fogC.rgb, fogC.a*(1.0-smoothstep(-0.02,0.25,d.y)));
        gl_FragColor = vec4(c,1.0); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10;
  return s;
}
