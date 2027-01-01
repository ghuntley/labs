import { THREE } from './kit.js';
import { U, ATMO, NOISE } from './light.js';

export function makeSky(octaves = 5) {
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    defines: { OCT: octaves },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: ATMO + NOISE + `
      varying vec3 vDir;
      float fbm(vec2 p){ float a = 0.5, s = 0.0; mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < OCT; i++) { s += a * vn(p); p = r * p * 2.03 + 11.7; a *= 0.5; } return s; }
      float dens(vec2 p){ return smoothstep(0.50, 0.78, fbm(p)); }
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = skyCol(d);
        float mu = max(dot(d, uSkySun), 0.0);
        c += uGlow * smoothstep(0.9993, 0.9997, mu) * 12.0 + uGlow * pow(mu, 400.0) * 2.0;
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12);
          vec2 drift = vec2(uTime * 0.012, uTime * 0.004);
          // high cirrus
          float ci = fbm(vec2(uv.x * 0.6, uv.y * 2.2) + drift * 0.5 + 3.0);
          c = mix(c, uCloudLit, smoothstep(0.55, 0.85, ci) * 0.25 * smoothstep(0.05, 0.3, d.y));
          // cumulus deck
          vec2 p = uv * 1.15 + drift;
          float a = dens(p);
          if (a > 0.001) {
            vec2 toSun = normalize(uSkySun.xz + 1e-4) * 0.18;
            float b = dens(p + toSun);
            float l = clamp(0.55 + (a - b) * 1.6, 0.0, 1.0);
            vec3 cc = mix(uCloudDark, uCloudLit, l) + uGlow * pow(mu, 8.0) * (1.0 - a) * 1.5;
            float fade = smoothstep(0.0, 0.16, d.y);
            c = mix(c, mix(uHorizon, cc, 0.35 + 0.65 * fade), a * fade * 0.95);
          }
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = 10;
  return m;
}

// Stylised cumulus banks: clusters of soft lobes on the horizon.
export function cloudMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U, fog: false,
    vertexShader: `varying vec3 vN; varying vec3 vW; varying float vH; attribute vec3 color;
      void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vH = color.r; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: ATMO + NOISE + `varying vec3 vN; varying vec3 vW; varying float vH;
      void main(){
        vec3 n = normalize(vN), d = normalize(vW - cameraPosition);
        vec3 L = normalize(vec3(uSkySun.x, 0.8, 0.35));
        float l = clamp(dot(n, L) * 0.5 + 0.5, 0.0, 1.0) * (0.55 + 0.45 * vH);
        l = smoothstep(0.15, 0.85, l);
        vec3 c = mix(uCloudDark, uCloudLit, l);
        float rim = pow(1.0 - max(dot(n, -d), 0.0), 2.0);
        float mu = max(dot(d, uSkySun), 0.0);
        c += uGlow * rim * (0.15 + 1.2 * pow(mu, 4.0));
        c = mix(c, skyCol(d), 0.25 + 0.4 * (1.0 - smoothstep(0.0, 0.25, d.y)));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
