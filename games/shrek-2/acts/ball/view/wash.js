// Shapes the light over a whole set with one small map seen from above.
// The key light gathers where the action is and falls away toward the edges and up the walls,
// and every lamp leaves a warm wash on nearby stone and leaves, however few real lights are lit.
import { THREE, meshes } from './base.js';

const PARS = /* glsl */`
uniform sampler2D uWash; uniform vec4 uWashArea, uWashCol, uWashKey, uWashSpot, uWashSpotC;
vec4 washAt(vec2 p){ return texture2D(uWash, (p - uWashArea.xy) / uWashArea.zw); }
float washSpot(float d){ return uWashSpot.w * (1. - smoothstep(uWashSpot.z * WASH_SOFT, uWashSpot.z, d)) * (1. - smoothstep(WASH_TOP, WASH_TOP + 2., vS2W.y)); }
`;
// uWashKey: x height where the key starts to fade, y where it has faded, z share left up there, w overall strength
const PRE = /* glsl */`{
  vec4 wm = washAt(vS2W.xz);
  float wk = wm.b * mix(1., uWashKey.z, smoothstep(uWashKey.x, uWashKey.y, vS2W.y));
  wk = mix(1., wk, uWashKey.w);
  if (uWashSpot.w > 0.) {
    float wd = distance(vS2W.xz, uWashSpot.xy);
    wk = max(wk * (1. - uWashSpotC.w * uWashSpot.w * (1. - smoothstep(8., 16., wd)) * (1. - smoothstep(1., 4., vS2W.y))), washSpot(wd));
  }
  reflectedLight.directDiffuse *= wk; reflectedLight.directSpecular *= wk;
}`;
const LIGHT = /* glsl */`{
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  vec4 wm = washAt(vS2W.xz + wn.xz * 1.2);
  float dy = (vS2W.y - wm.g * 24.) / 5.;
  float face = .7 + .3 * clamp(-wn.y * dy * 2., -1., 1.);
  vec3 alb = material.diffuseColor + material.specularColor * metalnessFactor * .35;
  reflectedLight.indirectDiffuse += alb * uWashCol.rgb * (wm.r * wm.r * exp(-dy * dy) * face * uWashCol.a * s2Occ);
  if (uWashSpot.w > 0.) reflectedLight.directDiffuse += alb * uWashSpotC.rgb * (washSpot(distance(vS2W.xz, uWashSpot.xy)) * saturate(wn.y));
}`;

// area [x0, z0, w, d]. lamps [[x, y, z, radius, gain]]. key(x, z) -> 0..1.
export function wash(R, o) {
  const [x0, z0, w, d] = o.area, n = o.res || 128, data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * w, z = z0 + ((j + 0.5) / n) * d;
    let L = 0, H = 0;
    for (const [lx, ly, lz, r, k] of o.lamps) { const q = Math.hypot(x - lx, z - lz) / r; if (q < 1) { const v = k * (1 - q * q) ** 2; L += v; H += v * ly; } }
    const p = (j * n + i) * 4;
    data[p] = Math.sqrt(Math.min(L, 1)) * 255; data[p + 1] = Math.min(255, ((L > 1e-4 ? H / L : 4) / 24) * 255);
    data[p + 2] = Math.max(0, Math.min(1, o.key ? o.key(x, z) : 1)) * 255; data[p + 3] = 255;
  }
  const map = new THREE.DataTexture(data, n, n); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const c = new THREE.Color(o.color || '#ffb878'), gain = o.gain ?? 0.6, fade = o.fade || [8, 24, 0.5];
  const U = { uWash: { value: map }, uWashArea: { value: new THREE.Vector4(...o.area) }, uWashCol: { value: new THREE.Vector4(c.r, c.g, c.b, gain) },
    uWashKey: { value: new THREE.Vector4(fade[0], fade[1], fade[2], 1) }, uWashSpot: { value: new THREE.Vector4(0, 0, 4, 0) }, uWashSpotC: { value: new THREE.Vector4(...(o.spot || [0, 0, 0, 0])) } };
  const code = { fpars: `#define WASH_SOFT ${(o.soft ?? 0.7).toFixed(2)}\n#define WASH_TOP ${(o.top ?? 1).toFixed(2)}\n` + PARS, pre: PRE, light: LIGHT }, done = new Map();
  return {
    U,
    // Materials in `mine` are extended in place; shared ones are copied first.
    apply(root, mine = [], skip = () => false) {
      for (const m of mine) if (m.s2 && !done.has(m)) this.on(m);
      for (const m of meshes(root)) {
        const s = m.material; if (!s?.s2 || s.transparent || skip(s, m)) continue;
        let t = done.get(s);
        if (!t) { t = R.extend(R.clone(s), code, U); done.set(s, t); done.set(t, t); }
        m.material = t;
      }
      return this;
    },
    on(m) { R.extend(m, code, U); done.set(m, m); return m; },
    set(k, key = 1) { U.uWashCol.value.w = gain * k; U.uWashKey.value.w = key; },
    // A follow spot or firelight: a pool on the floor while the key around it dims (o.spot = [r, g, b, dimming]; o.soft and o.top shape it).
    spot(x, z, r, k) { U.uWashSpot.value.set(x, z, r, k); },
    dispose() { map.dispose(); for (const [a, b] of done) if (a !== b) b.dispose(); },
  };
}
