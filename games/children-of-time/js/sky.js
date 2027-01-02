// Skies, starfields and planets.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { tex } from './assets.js';
import { U } from './materials.js';

const col = c => new THREE.Color(c);
const DOME_V = `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }`;

export async function loadSky(names) { const o = {}; await Promise.all(names.map(async n => { o[n] = await tex(n, { srgb: !['noise', 'planet_m', 'puff'].includes(n), repeat: n === 'noise' }); if (n !== 'noise' && n !== 'puff') o[n].wrapS = THREE.RepeatWrapping; })); return o; }

function dome(fs, uniforms) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), new THREE.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: fs, uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false }));
  m.frustumCulled = false; m.renderOrder = -10;
  m.onBeforeRender = (r, s, cam) => { m.position.copy(cam.position); m.updateMatrixWorld(); };
  return m;
}

// Atmospheric dome. photo: optional equirect panorama blended in.
export function skyDome({ top = 0x2a5a9a, hor = 0xb8c8c8, bot = 0x303028, sun = new THREE.Vector3(0.3, 0.5, -0.8), sunCol = 0xfff0d0, photo = null, photoK = 1, mixK = 0.6, rot = 0, stars = 0, noise, clouds = 0, gain = 1 }) {
  return dome(`varying vec3 vD; uniform vec3 top, hor, bot, sun, sunCol; uniform sampler2D photo, noise; uniform float photoK, mixK, rot, stars, clouds, gain, time, hasPhoto;
  float h(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  void main(){ vec3 d = normalize(vD); float y = d.y;
    vec3 c = y > 0. ? mix(hor, top, pow(clamp(y, 0., 1.), 0.5)) : mix(hor, bot, pow(clamp(-y * 4., 0., 1.), 0.6));
    if (hasPhoto > 0.) { vec2 uv = vec2(atan(d.z, d.x) / 6.2832 + 0.5 + rot, acos(clamp(y, -1., 1.)) / 3.1416);
      vec3 p = textureLod(photo, uv, 0.).rgb * photoK; c = mix(c, p, mixK * smoothstep(-0.05, 0.2, y)); }
    float s = max(dot(d, sun), 0.);
    if (clouds > 0. && y > 0.) { vec2 uv = d.xz / (y + 0.12) * 0.12 + time * 0.002; float n = texture2D(noise, uv).r * 0.65 + texture2D(noise, uv * 3.1).g * 0.35;
      float k = smoothstep(0.62 - clouds * 0.3, 0.85, n) * smoothstep(0., 0.2, y); c = mix(c, mix(hor, sunCol, 0.35 + 0.5 * s) * (0.7 + 0.5 * n), k * 0.85); }
    if (stars > 0.) { vec3 q = floor(d * 260.); float r = h(q); c += step(0.9975, r) * stars * (0.4 + 2. * fract(r * 911.)) * smoothstep(0., 0.3, y); }
    c += sunCol * (pow(s, 8.) * 0.18 + pow(s, 64.) * 0.4 + smoothstep(0.9993, 0.9997, s) * 12.);
    gl_FragColor = vec4(c * gain, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`, { top: { value: col(top) }, hor: { value: col(hor) }, bot: { value: col(bot) }, sun: { value: sun.clone().normalize() }, sunCol: { value: col(sunCol) }, photo: { value: photo }, noise: { value: noise }, photoK: { value: photoK }, mixK: { value: mixK }, rot: { value: rot }, stars: { value: stars }, clouds: { value: clouds }, gain: { value: gain }, time: U.time, hasPhoto: { value: photo ? 1 : 0 } });
}

export function starDome({ noise, sun, gain = 1, nebula = 0x30406a }) {
  return dome(`varying vec3 vD; uniform sampler2D noise; uniform vec3 sun, nebula; uniform float gain;
  float h(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 layer(vec3 d, float n, float th){ vec3 p = d * n, i = floor(p); float r = h(i); if (r < th) return vec3(0.);
    vec3 o = vec3(h(i + 1.3), h(i + 2.7), h(i + 4.1)) * 0.5 + 0.25; float k = smoothstep(0.28, 0., length(fract(p) - o));
    float b = pow(fract(r * 731.), 6.) * 6. + 0.25; return mix(vec3(1., 0.8, 0.65), vec3(0.7, 0.82, 1.), fract(r * 57.)) * k * b; }
  void main(){ vec3 d = normalize(vD);
    float gb = dot(d, normalize(vec3(0.3, 1., 0.5))) * 3.2, band = exp(-gb * gb);
    vec2 uv = vec2(atan(d.z, d.x) * 0.3183, d.y * 0.8);
    float n = texture2D(noise, uv).r, n2 = texture2D(noise, uv * 2.7 + 0.3).g;
    vec3 c = nebula * band * smoothstep(0.35, 0.8, n * 0.7 + n2 * 0.5) * 0.5 + vec3(0.004, 0.005, 0.008);
    c += layer(d, 180., 0.985 - band * 0.03) + layer(d, 90., 0.992) * 1.5;
    float s = max(dot(d, sun), 0.);
    c += vec3(1., 0.95, 0.88) * (smoothstep(0.9996, 0.9998, s) * 40. + pow(s, 900.) * 3. + pow(s, 60.) * 0.12 + pow(s, 8.) * 0.02);
    gl_FragColor = vec4(c * gain, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`, { noise: { value: noise }, sun: { value: sun.clone().normalize() }, nebula: { value: col(nebula) }, gain: { value: gain } });
}

// A lit globe with clouds, ocean glint and an atmosphere shell.
export function planet(T, { kind = 'planet', r = 100, sun, atmo = [0.32, 0.72, 0.62], lights = 0, seg = 96 }) {
  const g = new THREE.Group(), earth = kind === 'planet';
  const u = { map: { value: T[kind] }, mask: { value: T.planet_m ?? null }, noise: { value: T.noise }, sun: { value: sun.clone().normalize() }, atmo: { value: new THREE.Vector3(...atmo) }, time: U.time, earth: { value: earth ? 1 : 0 }, lights: { value: lights } };
  const V = `varying vec2 vUv; varying vec3 vN, vW, vE; void main(){ vUv = vec2(uv.x, 1. - uv.y); vN = normalize(mat3(modelMatrix) * normal); vE = normalize(mat3(modelMatrix) * vec3(position.z, 0., -position.x + 1e-4)); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const body = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: `
    varying vec2 vUv; varying vec3 vN, vW, vE; uniform sampler2D map, mask, noise; uniform vec3 sun, atmo; uniform float time, earth, lights;
    void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
      vec3 c = texture2D(map, vUv).rgb; float det = texture2D(noise, vUv * vec2(24., 12.)).g;
      float nl = dot(n, sun), day = smoothstep(-0.12, 0.35, nl), dif = max(nl, 0.);
      float cl = 0., land = 1., lit = 1.;
      vec3 o, glint = vec3(0.);
      if (earth > 0.) {
        vec2 cu = vUv + vec2(time * 0.0006, 0.);
        vec3 e = normalize(vE), no = cross(n, e);
        vec2 toSun = vec2(dot(sun, e), -dot(sun, no)) * vec2(0.0016, 0.0032);
        float fine = texture2D(noise, cu * vec2(40., 20.)).g;
        float raw = texture2D(mask, cu).r; land = texture2D(mask, vUv).g;
        cl = clamp(raw * 1.5 * (0.75 + 0.5 * fine), 0., 1.);
        float ahead = clamp(texture2D(mask, cu + toSun).r * 1.5, 0., 1.);
        lit = clamp(1. + (cl - ahead) * 0.7, 0.6, 1.25);
        c *= mix(1., 0.75 + 0.5 * det, land) * (1. - ahead * 0.45) * 1.3;
        c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.88);
        vec3 hv = normalize(sun + v); float sp = max(dot(n, hv), 0.);
        glint = vec3(1., 0.92, 0.75) * (pow(sp, 160.) * 0.9 + pow(sp, 18.) * 0.06) * (1. - land) * (1. - cl) * day;
      } else c *= 0.8 + 0.4 * det;
      o = mix(c, vec3(0.72) * lit, cl * 0.88) * (dif * 1.5 + 0.012) + glint;
      o *= mix(vec3(1., 0.55, 0.35), vec3(1.), smoothstep(0., 0.3, nl));
      float fr = pow(1. - clamp(dot(n, v), 0., 1.), 3.);
      o = mix(o, atmo * 0.8 * day, fr * 0.6) + atmo * 0.015 * day;
      if (lights > 0.) o += vec3(1., 0.7, 0.35) * lights * land * (1. - day) * smoothstep(0.62, 0.8, texture2D(noise, vUv * vec2(40., 20.)).b) * (1. - cl);
      gl_FragColor = vec4(o, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  g.add(body); g.userData.body = body;
  if (kind !== 'moon') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 64, 32), new THREE.ShaderMaterial({ uniforms: { ...u, ctr: { value: new THREE.Vector3() }, R: { value: r } }, vertexShader: V, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fragmentShader: `
      varying vec3 vN, vW; uniform vec3 sun, atmo, ctr; uniform float R;
      void main(){ vec3 rd = normalize(vW - cameraPosition), oc = ctr - cameraPosition; float t = dot(oc, rd); vec3 cp = cameraPosition + rd * t - ctr; float d = length(cp) / R;
        float k = exp(-max(d - 1., 0.) * 55.) * smoothstep(1.06, 1.03, d); float l = smoothstep(-0.35, 0.4, dot(normalize(cp), sun));
        vec3 c = mix(vec3(1., 0.5, 0.3), atmo, smoothstep(-0.2, 0.15, dot(normalize(cp), sun)));
        gl_FragColor = vec4(c * k * l * 1.1, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    shell.onBeforeRender = () => { g.getWorldPosition(shell.material.uniforms.ctr.value); shell.material.uniforms.R.value = r * g.scale.x; };
    g.add(shell);
  }
  return g;
}

// Turns a globe so that its middle latitudes face the viewer and the pinched poles stay out of sight.
export function face(g, from = new THREE.Vector3(), spin = 0, lat = 0.25) {
  const d = from.clone().sub(g.position).normalize(), side = new THREE.Vector3(1, 0.25, 0);
  const axis = side.addScaledVector(d, -side.dot(d)).normalize().addScaledVector(d, Math.sin(lat)).normalize();
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis); g.userData.body.rotation.y = spin;
  return g;
}
