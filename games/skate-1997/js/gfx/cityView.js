import * as THREE from 'three';
import { Chunks } from './kit.js';
import { buildTextures, foliageTexture } from './textures.js';
import { worldMaterial, cutoutMaterial, signMaterial, U, LIGHT_GLSL } from './mat.js';
import { Atlas } from './signs.js';
import { buildGround } from './ground.js';
import { buildBuilding } from './buildings.js';
import { buildScenery } from './scenery.js';
import { WATER_Y } from '../city.js';

function waterMaterial(noise) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uNoise: { value: noise } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${LIGHT_GLSL}
    uniform sampler2D uNoise; varying vec3 vW;
    void main(){
      vec2 p = vW.xz;
      float d = length(vW - cameraPosition);
      vec3 a = texture2D(uNoise, p * 0.045 + vec2(uTime * 0.012, uTime * 0.007)).rgb - 0.5;
      vec3 b = texture2D(uNoise, p * 0.13 - vec2(uTime * 0.02, -uTime * 0.011)).rgb - 0.5;
      float k = 1.0 / (1.0 + d * 0.012);
      vec3 n = normalize(vec3((a.r + b.g) * 0.35 * k + 0.02 * a.b, 1.0, (a.g + b.r) * 0.35 * k));
      vec3 v = normalize(cameraPosition - vW);
      float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      vec3 r = reflect(-v, n); r.y = abs(r.y);
      // shore: sea to the east of the beach, harbour north of the wharf
      float shore = vW.z > -140.0 ? vW.x - 214.0 : 30.0;
      vec3 deep = mix(vec3(0.05, 0.22, 0.24), vec3(0.02, 0.09, 0.14), smoothstep(0.0, 60.0, shore));
      vec3 body = deep * (uSkyCol + uSunCol * 0.5);
      vec3 col = mix(body, mix(uFogCol, uSkyCol * 1.3, smoothstep(0.0, 0.5, r.y)), fr);
      col += uSunCol * pow(max(dot(r, uSunDir), 0.0), 220.0) * 6.0;
      if (vW.z > -140.0) {
        float w = sin(shore * 0.45 + uTime * 1.3 + a.r * 5.0) * 0.5 + 0.5;
        float foam = smoothstep(0.75, 1.0, w) * (1.0 - smoothstep(0.0, 40.0, shore)) + (1.0 - smoothstep(-2.0, 5.0, shore + a.g * 4.0));
        col = mix(col, (uSkyCol + uSunCol * 0.6) * 0.9, clamp(foam, 0.0, 1.0) * 0.75 * (0.6 + b.b));
      }
      gl_FragColor = vec4(outC(fogAt(col, vW)), 1.0);
    }`,
  });
}

export function buildCityView(R, C) {
  const q = R.q, low = q.density < 0.7;
  const K = new Chunks(low ? 140 : 100);
  const G = new Chunks(200);
  K.ground = (x, z) => G.at(x, z);
  K.density = q.density;
  K.atlas = new Atlas(2048, low ? 0.5 : 1, 4096);
  const arr = buildTextures(low ? 256 : 512);
  const wm = worldMaterial({ arr, macro: R.noise });
  const fm = cutoutMaterial(foliageTexture());
  buildGround(K, C);
  for (const b of C.items) if (b.type === 'bldg') buildBuilding(K, b);
  buildScenery(K, C);
  const sm = signMaterial(K.atlas.texture());
  const group = new THREE.Group();
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: fm.uniforms.uMap.value, alphaTest: 0.42 });
  let tris = 0;
  const addAll = (chunks, cast) => {
    for (const g of chunks.map.values()) {
      if (!g.count) continue;
      const geo = g.build(); tris += g.i.length / 3;
      const mat = g.kind === 'f' ? fm : g.kind === 's' ? sm : wm;
      const m = new THREE.Mesh(geo, mat);
      m.matrixAutoUpdate = false; m.receiveShadow = g.kind !== 'far';
      m.castShadow = cast && (g.kind === 'w' || g.kind === 'f');
      if (g.kind === 'f') m.customDepthMaterial = depth;
      m.userData.kind = g.kind;
      group.add(m);
      g.p = g.n = g.c = g.uv = g.m = g.i = null;
    }
  };
  addAll(G, false); addAll(K, true);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), waterMaterial(R.noise));
  water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.renderOrder = 5;
  group.add(water);
  R.scene.add(group);
  return { group, K, tris, atlas: K.atlas, mats: { wm, fm, sm } };
}
