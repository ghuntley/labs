// Marks laid on floors and walls.
import * as THREE from './three.js';
import { tex } from '../app/assets.js';
import { patch, settings, loadLayers } from './materials.js';

export const DECALS = ['stain', 'crack', 'scorch', 'puddle', 'oil', 'leaves', 'drip', 'moss', 'prints', 'grime', 'hazard', 'scuff', 'wallcrack', 'dust', 'papers', 'chips'];
// ------------------------------------------------------------------ decals
// Marks that only darken what lies beneath them, and how dark they go.
const SHADE = { stain: 0.5, crack: 0.2, scorch: 0.28, drip: 0.4, prints: 0.5, grime: 0.4, scuff: 0.5, wallcrack: 0.12 };
const ROUGH = { puddle: 0.03, oil: 0.1, papers: 0.85, hazard: 0.7, leaves: 0.8 };

function decalGeometry(list, ground, land) {
  const P = [], N = [], T = [], C = [], I = [];
  for (const d of list) {
    const id = DECALS.indexOf(d.k), u0 = (id % 4) / 4, v0 = 1 - ((id >> 2) + 1) / 4, base = P.length / 3;
    const seg = land && !d.wall ? 5 : 1, c = Math.cos(d.ry), s = Math.sin(d.ry);
    const k0 = SHADE[d.k] ?? ROUGH[d.k] ?? 0.95, k1 = d.k === 'puddle' ? 1 : d.k === 'oil' ? 0.5 : 0;
    let nx = 0, ny = 1, nz = 0;
    if (d.wall) [nx, ny, nz] = [d.wall[0], 0, d.wall[1]];
    else if (land) { const e = d.w / 3; nx = ground(d.x - e, d.z) - ground(d.x + e, d.z); nz = ground(d.x, d.z - e) - ground(d.x, d.z + e); ny = 2 * e; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const a = i / seg, b = j / seg, lx = (a - 0.5) * d.w, ly = (b - 0.5) * d.h;
      if (d.wall) P.push(d.x + nz * lx + nx * 0.012, d.y + ly, d.z - nx * lx + nz * 0.012);
      else { const lz = -ly, x = d.x + lx * c + lz * s, z = d.z - lx * s + lz * c; P.push(x, ground(x, z) + (land ? 0.035 : 0.012), z); }
      N.push(nx, ny, nz); T.push(u0 + (0.01 + a * 0.98) / 4, v0 + (0.01 + b * 0.98) / 4); C.push(k0, k1, 1, d.a);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; I.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  return g;
}
const OVER = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };

// list: [{ k, x, y, z, w, h, ry, a, wall:[nx,nz] }]
export async function decalMeshes(list, ground, land) {
  const [map] = await Promise.all([tex('gfx/tex/decals.webp', { repeat: false }), settings.maps ? loadLayers() : null]);
  const out = [], dark = list.filter(d => d.k in SHADE), lit = list.filter(d => !(d.k in SHADE));
  const add = (l, mat, order) => { const m = new THREE.Mesh(decalGeometry(l, ground, land), mat); m.renderOrder = order; m.userData.own = m.userData.ownMat = true; out.push(m); return m; };
  if (dark.length) add(dark, new THREE.ShaderMaterial({
    ...OVER, vertexColors: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { map: { value: map } },
    vertexShader: 'varying vec2 vUv; varying vec2 vK; varying float vD; void main(){ vUv=uv; vK=color.ra; vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec2 vK; varying float vD;
      void main(){ vec4 t=texture2D(map,vUv); float a=clamp(t.a*1.5,0.,1.)*vK.y*(1.-smoothstep(45.,70.,vD));
        vec3 hue=t.rgb/max(max(t.r,max(t.g,t.b)),1e-3);
        gl_FragColor=vec4(mix(vec3(1.),mix(vec3(1.),hue,.5)*vK.x,a),1.); }`,
  }), 1);
  if (lit.length) {
    // vertex colour carries roughness, wetness and opacity
    const mat = patch(new THREE.MeshStandardMaterial({ ...OVER, map, vertexColors: true, roughness: 1 }), 'decal' + (settings.maps ? 'r' : ''), {
      bare: true, raw: true,
      fhead: settings.maps ? '\nuniform sampler2D uGrain;' : '',
      map: `vec4 dc = texture2D(map, vMapUv); float dRough = vColor.r, dWet = vColor.g;
        diffuseColor = vec4(dc.rgb * (dWet > .1 ? 1. : .7), saturate(dc.a * (dWet > .1 ? 1.8 : 1.2)) * vAO);
        diffuseColor.a *= 1. - smoothstep(45., 70., length(vViewPosition));
        if (diffuseColor.a < .01) discard;`,
      rough: 'roughnessFactor = dRough;',
      normal: settings.maps ? 'if (dWet < .1) { vec2 q = (texture2D(uGrain, vW.xz * .7 + vW.y * .7).xy * 2. - 1.) * .25; normal = normalize(normal + (viewMatrix * vec4(q.x, 0., q.y, 0.)).xyz); }' : '',
      light: 'if (dWet < .1) reflectedLight.indirectSpecular *= .4; else reflectedLight.indirectSpecular *= 1.6;',
      // standing water shows more of what it reflects than of itself
      out: 'if (dWet > .1) { float fr = .04 + .96 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 5.); diffuseColor.a *= mix(.6, 1., fr); }',
    });
    add(lit, mat, 2).receiveShadow = true;
  }
  return out;
}

