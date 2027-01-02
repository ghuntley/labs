// Woven and embroidered cloth for the worlds of Three Body: hangings, war standards and flags that move in the wind.
import * as THREE from '../gfx/three.js';
import { patch, shared, U } from '../gfx/mats.js';
import { Geo, TX, geos } from './trisolaris_kit.js';

const PI = Math.PI;

// aCl: across, down, phase, reach of the motion in metres. aAx: direction along the fly (w 0) or across a hanging (w 1).
const MOVE = `
attribute vec4 aCl; attribute vec4 aAx; uniform float uTime;
float gust(float ph){ return .75 + .25 * sin(uTime * .7 + ph) + .15 * sin(uTime * 1.9 + ph * 2.); }
// displacement along the normal and its slopes
vec3 sway(vec4 c, float hang){
  float t = uTime, ph = c.z, g = gust(ph);
  if (hang > .5) {
    float k = c.y * c.y * g, a = c.y * 5. - t * 2.6 + ph + c.x * 1.5, b = c.x * 7. + c.y * 9. - t * 4.1 + ph;
    return vec3(sin(a) * .7 + sin(b) * .3 + .5, cos(b) * 2.1, cos(a) * 3.5 + cos(b) * 2.7) * k * c.w;
  }
  float k = pow(c.x, 1.2) * g, a = c.x * 8. - t * 7. + ph + c.y * 1.2, b = c.x * 15. - t * 11. + ph * 2. + c.y * 3.;
  return vec3(sin(a) * .7 + sin(b) * .3, cos(a) * 5.6 + cos(b) * 4.5, cos(a) * .84 + cos(b) * .9) * k * c.w;
}
vec3 drift(vec4 c, vec4 ax){
  vec3 s = sway(c, ax.w), o = normal * s.x;
  if (ax.w < .5) o.y += sin(uTime * 2.1 + c.z + c.x * 3.) * c.x * c.w * .5 - (1. - gust(c.z)) * c.x * c.x * c.w;
  else o += ax.xyz * sin(uTime * 1.3 + c.z) * c.y * c.y * c.w * .4;
  return o;
}
`;

function clothMat(name, { thru = 0.3, lift = 0.05, span = 2 } = {}) {
  return shared(`tricloth:${name}:${thru}:${lift}`, () => {
    const m = new THREE.MeshStandardMaterial({ map: TX[name], normalMap: TX[name + '_n'], roughness: 0.88, metalness: 1, vertexColors: true, side: THREE.DoubleSide });
    m.normalScale.set(1, -1);
    return patch(m, 'actor', {
      key: 'flag', vpars: MOVE, sss: true,
      // light passing through thin cloth
      
      prev: s => {
        s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          { vec3 sw = sway(aCl, aAx.w); objectNormal = normalize(objectNormal - aAx.xyz * sw.y / ${span.toFixed(2)} + vec3(0., 1., 0.) * sw.z / ${span.toFixed(2)}); }`);
      },
      vmain: 'transformed += drift(aCl, aAx);',
      frag: [
        ['#include <color_fragment>', `#include <color_fragment>
          float gilt = texture2D(normalMap, vNormalMapUv).b;
          // the weave, where it is near enough to see
          vec2 wv = vMapUv * 2400.; float wf = 1. - clamp(length(fwidth(wv)) * .5, 0., 1.);
          diffuseColor.rgb *= 1. + (sin(wv.x) * sin(wv.y)) * .12 * wf;`],
        ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .42, gilt);'],
        ['#include <metalnessmap_fragment>', 'float metalnessFactor = gilt * .35;'],
        ['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          gSss = vec4(.6, .55, .5, .8 * (1. - gilt)); gSssN = normal; gThru = ${thru.toFixed(2)};
          totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(3)};`],
        ['reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', `reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
          reflectedLight.directDiffuse += directLight.color * saturate(-dot(geometryNormal, directLight.direction)) * ${(thru * 0.5).toFixed(3)} * gSss.a * BRDF_Lambert(material.diffuseContribution) * material.diffuseContribution * 2.0;`],
        ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= mix(.5, 1., gilt); material.specularF90 *= mix(.5, 1., gilt);'],
      ],
    });
  });
}

// Collects cloth for one set. `reach` is how far the free end travels, in metres.
export class Cloth {
  constructor(S, name = 'banners', { reach = S.inside ? 0.03 : 0.25, ...look } = {}) {
    this.g = new Geo(null, 'cloth', 1); this.cl = []; this.ax = []; this.reach = reach; this.n = 0; this.lo = S.k.lo;
    S.after(() => {
      if (!this.g.i.length) return;
      const g = this.g.geometry();
      g.setAttribute('aCl', new THREE.Float32BufferAttribute(this.cl, 4)); g.setAttribute('aAx', new THREE.Float32BufferAttribute(this.ax, 4));
      g.boundingSphere.radius += 1;
      const m = new THREE.Mesh(g, clothMat(name, look)); m.name = 'cloth'; m.receiveShadow = true; m.castShadow = !S.inside;
      if (m.castShadow) {
        const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
        d.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = MOVE + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += drift(aCl, aAx);'); };
        d.customProgramCacheKey = () => 'triclothdepth'; m.customDepthMaterial = shared('triclothdepth', () => d);
      }
      S.group.add(m);
    });
  }
  sheet(x, y, z, a, nu, nv, hang, reach, f) {
    const g = this.g, base = g.count, ph = (this.n++ * 1.7 + x * 0.3) % 6.28, ax = [Math.cos(a), 0, -Math.sin(a), hang];
    g.at(x, y, z, a, () => g.grid(nu, nv, (u, v, o) => { f(u, v, o); }, { flip: true }));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { this.cl.push(i / nu, j / nv, ph, reach); this.ax.push(...ax); }
    return base;
  }
  // A hanging from the middle of its top edge. i picks one of the four designs.
  hang(x, y, z, w, h, a, i = 0, { tail = 0.12, fold = 0.06, n = 8, reach = this.reach } = {}) {
    const nu = this.lo ? 8 : Math.max(16, n * 2), nv = this.lo ? 12 : 32, ph = x * 1.3 + z;
    const F = Math.max(fold, w * 0.035);
    this.sheet(x, y, z, a, nu, nv, 1, reach * Math.min(2, h / 3), (u, v, o) => {
      const L = h * (1 - tail * (1 - Math.abs(u * 2 - 1)));
      // pleats gathered at the rod open out toward the hem
      const p = Math.sin(u * 15 + ph) * 0.6 + Math.sin(u * 26 + ph * 2 + v * 2) * 0.4;
      o[0] = (u - 0.5) * w * (1 - 0.03 * v); o[1] = -v * L - Math.sin(u * PI) * w * 0.02 * (1 - v);
      o[2] = p * F * (0.35 + v * 0.9) + Math.sin(v * 4 + ph) * F * v;
      o[3] = 0.86 + 0.14 * p; o[4] = (i + 0.004 + u * 0.992) / 4; o[5] = v * L / h;
    });
  }
  // A flag flying from its hoist along local +x. rect: [u0, v0, u1, v1].
  fly(x, y, z, w, h, a, [u0, v0, u1, v1], { droop = 0.12, reach = 0.1 } = {}) {
    this.sheet(x, y, z, a, this.lo ? 8 : 18, this.lo ? 4 : 10, 0, reach * w, (u, v, o) => {
      o[0] = u * w * (1 - droop * 0.4); o[1] = -v * h - u * u * droop * w; o[2] = Math.sin(u * 8 + v * 1.2) * u * w * 0.03;
      o[4] = u0 + (u1 - u0) * u; o[5] = v0 + (v1 - v0) * v;
    });
  }
}

// The cloth of a set, shared by everything hung in it.
export const clothOf = (S, name = 'banners', o) => (S._cloth ||= {})[name] ||= new Cloth(S, name, o ?? (S.inside ? { thru: 0.3, lift: 0.03, span: 3 } : { thru: 1.2, lift: 0.14, span: 3 }));

// A war standard: lacquered pole in a stone socket, bronze finial, crossbar, tassels and an embroidered hanging.
export function standard(S, x, z, a, i = 0, s = 1, { solid = true, y = 0 } = {}) {
  if (solid) S.solid(x, z, 0.3 * s, 0.3 * s);
  if (S.dry) return;
  const G = geos(S), wd = G('matte').color(0x2a1410), br = G('metal').color(0xa07a40), st = G('matte').color(0x6a645c), red = G('matte').color(0x8a1a12);
  const at = (g, f) => g.at(x, y, z, a, f, s);
  at(st, g => g.lathe([[0.26, 0], [0.26, 0.12], [0.2, 0.2], [0.16, 0.34], [0.08, 0.36]], 8, { flat: true }));
  at(wd, g => { g.lathe([[0.06, 0.3], [0.045, 6]], 10); g.beam([-0.12, 5.8, 0.06], [1.62, 5.8, 0.06], 0.035, 8, { cap: true }); });
  at(br, g => {
    g.lathe([[0.05, 5.95], [0.09, 6.02], [0.05, 6.1], [0.07, 6.2], [0.005, 6.65]], 8);
    for (const h of [0.4, 1.6, 5.6]) g.lathe([[0.065, h], [0.07, h + 0.04], [0.065, h + 0.08]], 10);
    for (const e of [-0.12, 1.62]) g.lathe([[0.001, -0.06], [0.06, 0], [0.001, 0.06]], 8, { x: e, y: 5.8, z: 0.06 });
    for (let k = 0; k < 6; k++) g.lathe([[0.045, 0], [0.05, 0.03], [0.045, 0.06]], 8, { x: 0.2 + k * 0.26, y: 5.77, z: 0.06 });
    g.beam([0, 6.0, 0.02], [1.4, 5.82, 0.06], 0.008, 4);
  });
  at(red, g => { g.lathe([[0.2, 5.82], [0.16, 5.95], [0.06, 6.05]], 14, { mod: (t, r) => r * (1 + 0.12 * Math.sin(t * 14)) }); g.lathe([[0.001, 5.2], [0.06, 5.25], [0.02, 5.5], [0.01, 5.8]], 8, { x: 1.62, z: 0.06 }); });
  G.done();
  clothOf(S).hang(x + Math.cos(a) * 0.85 * s + Math.sin(a) * 0.06 * s, y + 5.76 * s, z - Math.sin(a) * 0.85 * s + Math.cos(a) * 0.06 * s, 1.3 * s, 3.9 * s, a, i, { tail: 0.16, fold: 0.05 * s });
}
