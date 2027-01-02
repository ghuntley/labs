// Shared shading for lived-in surfaces: micro relief, scratches and smudges, weathering,
// worn edges, panel seams, bounced light and rim light.
import * as THREE from './three.js';
import { loadTex } from './assets.js';

export const SU = {
  uDetail: { value: null }, uWaves: { value: null }, uScratch: { value: null },
  // x weathering, y grime height in metres, z dust on upward faces, w wetness
  uAge: { value: new THREE.Vector4(0.5, 0.8, 0.3, 0) },
  uAgeC: { value: new THREE.Color(0.09, 0.075, 0.06) },
  // light thrown back up off the ground
  uBounce: { value: new THREE.Vector3() },
};
export const SURF_Q = { level: 0 };
let job;
export function loadSurface() {
  return job ||= Promise.all([loadTex('mat/detail.webp', { repeat: true, srgb: false }), loadTex('mat/scratch.webp', { repeat: true, srgb: false }), loadTex('mat/decals.webp'), loadTex('mat/waves.webp', { repeat: true, srgb: false })])
    .then(([d, s, c, w]) => { SU.uWaves.value = w; SU.uDetail.value = d; SU.uScratch.value = s; SU.decals = c; }).catch(e => { job = null; throw e; });
}

export const SURF_PARS = `
uniform sampler2D uDetail, uScratch; uniform vec4 uAge, uRim; uniform vec3 uAgeC, uBounce;
// planar projection along the dominant axis
vec2 sProj(vec3 p, vec3 n){ vec3 a = abs(n); return a.x > a.y && a.x > a.z ? p.zy : a.y > a.z ? p.xz : p.xy; }
vec3 sBump(vec3 n, vec2 b){ vec3 a = abs(n); vec3 o = a.x > a.y && a.x > a.z ? vec3(0.0, b.y, b.x) : a.y > a.z ? vec3(b.x, 0.0, -b.y) : vec3(b.x, b.y, 0.0); return normalize(n + o); }
// Dirt climbing from the ground, streaks running down walls and dust settling on top.
void sAge(vec3 p, vec3 n, float k, float cav, inout vec3 alb, inout float rough, inout float metal){
  float age = uAge.x * k; if (age <= 0.0) return;
  float wall = 1.0 - abs(n.y); age *= 1.0 - 0.6 * smoothstep(0.5, 0.9, -n.y);
  float g = texture2D(uDetail, sProj(p, n) * 0.23).b;
  float foot = (1.0 - smoothstep(0.0, uAge.y * (0.5 + g), p.y)) * step(-0.5, p.y) * wall;
  float streak = 0.0;
  // rain streaks belong outdoors, where grime climbs higher
  if (wall > 0.5) streak = smoothstep(0.55, 0.9, texture2D(uDetail, vec2(sProj(p, n).x * 0.9, p.y * 0.07)).b) * mix(0.12, 0.4, step(1.0, uAge.y));
  float dirt = clamp((foot * 0.9 + streak + smoothstep(0.55, 1.0, g) * 0.35 + cav * 0.5) * age, 0.0, 0.85);
  alb = mix(alb, alb * 0.45 + uAgeC * 0.5, dirt);
  rough = mix(rough, 0.9, dirt * 0.7); metal *= 1.0 - dirt * 0.7;
  float dust = smoothstep(0.7, 1.0, n.y) * uAge.z * k * smoothstep(0.35, 0.8, g) * step(0.3, p.y);
  alb = mix(alb, vec3(0.32, 0.3, 0.27), dust * 0.5); rough = mix(rough, 0.95, dust);
}
`;

// After lighting: bounce from below and a rim that lifts forms off the background.
export const sLight = n => `irradiance += uBounce * (0.5 - 0.5 * (${n}).y);`;
export const sRim = k => `{ float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
  outgoingLight += uRim.rgb * uRim.a * fr * ${k.toFixed(2)} * (0.35 + 0.65 * clamp(normal.y * 0.5 + 0.6, 0.0, 1.0)) * (0.25 + diffuseColor.rgb * 1.5); }`;
