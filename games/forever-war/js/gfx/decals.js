// Decals laid over floors, ground and walls, all in one draw per scene.
import * as THREE from './three.js';
import { texture } from './assets.js';
import { patch } from './materials.js';
import { DECAL } from './clutter.js';

// How much of the light a decal reflects as sheen. Dirt and soot have none of
// their own, or they would read as pale patches laid over the ground.
const SHEEN = { [DECAL.oil]: 0.6, [DECAL.grate]: 0.5, [DECAL.manhole]: 0.5, [DECAL.hazard]: 0.4, [DECAL.chevron]: 0.4, [DECAL.number]: 0.4, [DECAL.warn]: 0.4, [DECAL.leak]: 0.3, [DECAL.paper]: 0.3 };
const HARD = new Set([DECAL.grate, DECAL.manhole, DECAL.paper]);

export async function decalMesh(list, W, own) {
  if (!list.length) return null;
  const [map, nrm] = await Promise.all([texture('decals.webp'), texture('decals_n.webp', { srgb: false })]);
  const pos = [], nor = [], uv = [], col = [], kind = [], idx = [];
  const drape = !W.indoor && !W.t.none;
  list.forEach((d, n) => {
    const cu = (d.cell % 4) / 4, cv = Math.floor(d.cell / 4) / 4, first = pos.length / 3;
    const seg = !d.wall && drape ? Math.min(8, Math.max(2, Math.ceil(d.w / 1.2))) : 1;
    const cs = Math.cos(d.r), sn = Math.sin(d.r), lift = (drape ? 0.06 : 0.015) + (n % 7) * 0.002;
    const sp = d.spin || 0, c2 = Math.cos(sp), s2 = Math.sin(sp);
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const a = i / seg - 0.5, b = 0.5 - j / seg; // b up the image
      uv.push(cu + (0.01 + (a + 0.5) * 0.98) / 4, cv + (0.01 + (0.5 - b) * 0.98) / 4);
      col.push(1, 1, 1, d.a ?? 1); kind.push(SHEEN[d.cell] ?? 0.08, HARD.has(d.cell) ? 0 : 1);
      if (d.wall) {
        const u = (a * c2 - b * s2) * d.w, v = (a * s2 + b * c2) * d.h;
        pos.push(d.x + u * cs + sn * 0.004 * (n % 3), d.y + v, d.z - u * sn + cs * 0.004 * (n % 3)); nor.push(sn, 0, cs);
      } else {
        const u = a * d.w, v = b * d.h, x = d.x + u * cs - v * sn, z = d.z - u * sn - v * cs;
        pos.push(x, (drape ? W.ground(x, z) : d.y) + lift, z);
        if (drape) { const e = 0.5, nx = W.ground(x - e, z) - W.ground(x + e, z), nz = W.ground(x, z - e) - W.ground(x, z + e), l = Math.hypot(nx, 1, nz); nor.push(nx / l, 1 / l, nz / l); }
        else nor.push(0, 1, 0);
      }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const k = first + j * (seg + 1) + i; idx.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 1 });
  m.normalScale.set(1, -1);
  patch(m, {
    key: 'decal' + +!!W.indoor, fpars: 'vec3 dN; varying vec2 vKind;\n', vpars: 'attribute vec2 kind; varying vec2 vKind;\n', vert: 'vKind = kind;',
    color: `dN = texture2D(normalMap, vNormalMapUv).rgb; diffuseColor.a *= 1.0 - smoothstep(50.0, 80.0, length(vViewPosition));
      { // grain of the surface beneath shows through soft marks
        vec2 gp = vWp.xz + vWp.y * vec2(0.7, 1.3); float grain = texture2D(tNoise, gp * 1.9).b * 0.6 + texture2D(tNoise, gp * 6.3).g * 0.4;
        diffuseColor.a *= mix(1.0, 0.55 + 0.9 * grain, vKind.y); diffuseColor.rgb *= mix(1.0, 0.7 + 0.6 * grain, vKind.y); diffuseColor.a = min(diffuseColor.a, 1.0); }
      ${W.indoor ? '' : 'diffuseColor.rgb *= 1.0 - uWet * 0.35; diffuseColor.a *= (1.0 - uSnow * 0.6) * (1.0 - uWet * 0.4 * vKind.y);'}`,
    rough: `roughnessFactor = ${W.indoor ? 'dN.b' : 'mix(dN.b, dN.b * 0.5, uWet * (1.0 - vKind.y * 0.7))'};`,
    phys: 'material.specularColor *= vKind.x; material.specularF90 *= vKind.x;',
    normal: '{ vec3 mapN; mapN.xy = (dN.xy * 2.0 - 1.0) * normalScale; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }',
    light: W.indoor ? 'reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.12;' : '',
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 2;
  own.push(g, m); return mesh;
}
