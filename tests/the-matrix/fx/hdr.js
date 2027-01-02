// Minimal HDR pipeline for the bench (?hdr=1): half-float scene target, bloom, filmic tone map.
// Exercises the same offscreen path a post-processing renderer uses.
import * as THREE from '/games/the-matrix/vendor/three.module.min.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function installHdr(R, o = {}) {
  const r = R.renderer, size = r.getDrawingBufferSize(new THREE.Vector2()), W = size.x, H = size.y;
  const mk = (w, h, depth) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: THREE.HalfFloatType, depthBuffer: !!depth, samples: depth ? o.samples || 0 : 0 });
  const scene = mk(W, H, true), mips = [1, 2, 3, 4, 5].map(i => mk(W >> i, H >> i));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), s2 = new THREE.Scene(); quad.frustumCulled = false; s2.add(quad);
  const mat = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; ${fs}`, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...u }, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const down = mat(`uniform float th; void main(){ vec3 c = (texture2D(t, vUv + px*vec2(-1,-1)).rgb + texture2D(t, vUv + px*vec2(1,-1)).rgb + texture2D(t, vUv + px*vec2(-1,1)).rgb + texture2D(t, vUv + px*vec2(1,1)).rgb) * 0.25;
    c = min(c, vec3(40.0)); if (th > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= max(l - th, 0.0) / max(l, 1e-4); } gl_FragColor = vec4(c, 1.0); }`, { th: { value: 0 } });
  const up = mat(`void main(){ vec3 c = vec3(0.0); for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++) c += texture2D(t, vUv + px*vec2(i,j)).rgb * (i==0&&j==0?4.0:(i==0||j==0?2.0:1.0)); gl_FragColor = vec4(c/16.0, 1.0); }`, {}, { blending: THREE.AdditiveBlending, transparent: true });
  const fin = mat(`uniform sampler2D b; uniform float k; uniform vec3 tint;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    void main(){ vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * k; c = aces(c * tint * 0.8);
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.5; gl_FragColor = vec4(pow(c, vec3(1.0/2.2)), 1.0); }`, { b: { value: mips[0].texture }, k: { value: o.bloom ?? 0.12 }, tint: { value: new THREE.Vector3(0.95, 1.03, 1.0) } });
  const pass = (m, src, dst) => { quad.material = m; m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); r.setRenderTarget(dst); r.render(s2, cam); };
  R.render = () => {
    r.setRenderTarget(scene); r.render(R.scene, R.camera);
    let src = scene; mips.forEach((m, i) => { down.uniforms.th.value = i ? 0 : 1.0; pass(down, src, m); src = m; });
    r.autoClear = false; for (let i = mips.length - 1; i > 0; i--) pass(up, mips[i], mips[i - 1]); r.autoClear = true;
    pass(fin, scene, null);
  };
}
