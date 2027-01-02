// Terrain mesh, splatted ground material, distant ranges and water.
import * as THREE from './three.js';
import { std, G, FRAME, pomCode, pomTier, glf } from './shade.js';
import { texArray, tex, cfg } from './assets.js';
import { ALBEDO } from './baked.js';
import { SIZE, HALF, N } from '../../core/world.js';
import { makeNoise, smooth, clamp } from '../../core/util.js';

// Per-biome ground tint and texture scale (metres per tile).
const LOOK = {
  farm: { tint: [[0.75, 1.0, 0.6], [0.95, 1.0, 0.7], [1, 1, 1], [1.1, 1.0, 0.9]], sc: [7, 6, 9, 14], dust: '#6a5a44' },
  hills: { tint: [[0.62, 1.0, 0.7], [0.75, 1.0, 0.75], [0.8, 1.15, 1.8], [1, 1, 1]], sc: [7, 8, 16, 14], dust: '#6a5a44' },
  forest: { tint: [[0.6, 0.95, 0.6], [0.6, 0.95, 0.6], [0.8, 1, 1.5], [1.1, 1.05, 1]], sc: [7, 8, 18, 8], dust: '#4a3c2c' },
  jungle: { tint: [[0.5, 0.95, 0.5], [0.55, 0.95, 0.55], [1.2, 0.9, 0.8], [1.3, 0.95, 0.8]], sc: [7, 7, 8, 8], dust: '#5a3a28' },
  river: { tint: [[0.75, 1.0, 0.7], [0.7, 1.0, 0.75], [0.8, 1.15, 1.8], [1, 1, 1]], sc: [7, 7, 16, 14], dust: '#6a5a44' },
  delta: { tint: [[1.1, 1.1, 1.0], [0.7, 0.95, 0.55], [0.9, 1, 0.8], [1, 1, 1]], sc: [8, 7, 8, 8], dust: '#4a4030' },
  desert: { tint: [[2.3, 2.0, 1.4], [2.0, 1.75, 1.6], [1.7, 1.9, 2.2], [1.6, 1.8, 2.1]], sc: [22, 9, 12, 14], dust: '#a08860' },
  mesa: { tint: [[1.15, 0.9, 0.75], [1.1, 0.95, 0.9], [1.1, 1, 1], [1.1, 0.9, 0.8]], sc: [10, 9, 26, 14], dust: '#8a5a40' },
  mountain: { tint: [[0.65, 0.95, 0.8], [0.85, 1.1, 1.9], [0.8, 1.2, 2], [1, 1, 1]], sc: [7, 22, 16, 14], dust: '#6a6050' },
  frost: { tint: [[2.4, 2.5, 2.3], [2.2, 2.3, 2.1], [0.6, 0.95, 1.7], [1.3, 1.6, 2.0]], sc: [40, 17, 16, 8], flat: 0.55, dust: '#b0b8c0' },
  coast: { tint: [[0.75, 1.0, 0.7], [1.3, 1.25, 1.3], [0.9, 1.2, 1.8], [1.1, 1.05, 1]], sc: [7, 9, 16, 14], dust: '#8a7a60' },
  starport: { tint: [[1, 0.95, 0.9], [1, 1, 1], [1, 1, 1], [2.2, 2.2, 2.2]], sc: [10, 16, 16, 16], dust: '#7a6a58' },
  city: { tint: [[0.62, 0.62, 0.64], [1, 1, 1], [0.8, 0.8, 0.8], [1, 1, 1]], sc: [8, 9, 8, 10], dust: '#55524e' },
  industry: { tint: [[1, 1, 1], [0.75, 0.72, 0.7], [0.8, 0.8, 0.8], [1, 1, 1]], sc: [9, 8, 14, 10], dust: '#4a4640' },
};
export const groundLook = b => LOOK[b] || LOOK.hills;
// Relief depth in metres for parallax mapping of each ground scan.
const RELIEF = { grass: 0.1, meadow: 0.1, forest: 0.14, mud: 0.12, dirt: 0.12, soil: 0.2, rock: 0.5, crag: 0.6, cliff: 0.9, sand: 0.3, dune: 0.12, hardpan: 0.2, redsand: 0.18, snow: 0.5, ash: 0.14, road: 0.05, rubble: 0.3, tarmac: 0.04 };
// What settles on upward faces of rocks and buildings.
const SETTLE = { desert: [0.4, 0.3, 0.18, 0.5], mesa: [0.3, 0.17, 0.1, 0.45], frost: [0.75, 0.8, 0.88, 0.9], starport: [0.2, 0.17, 0.13, 0.3], city: [0.06, 0.055, 0.05, 0.35], industry: [0.05, 0.045, 0.04, 0.4], jungle: [0.04, 0.09, 0.02, 0.8], delta: [0.06, 0.08, 0.03, 0.7] };
export const settle = b => SETTLE[b] || [0.06, 0.09, 0.025, 0.5];
export function groundColor(b, layers) { const L = groundLook(b); return new THREE.Color(...ALBEDO[layers[0]].map((v, k) => Math.min(0.8, v * L.tint[0][k]))); }

export async function buildTerrain(W, q) {
  const B = W.B, L = groundLook(W.biome), group = new THREE.Group();
  // albedo + occlusion, and normal xy + height + roughness
  const R4 = B.layers.map(n => `tex/${n}_r.webp`);
  const [ta, tn] = await Promise.all([texArray(B.layers.map(n => `tex/${n}.webp`), q.tex, true, R4, 0), texArray(B.layers.map(n => `tex/${n}_n.webp`), Math.min(512, q.tex), false, R4, 1)]);
  const tier = pomTier(), pom = cfg.pom > 1;

  // splat weights: r alt layer, g road, b field patch, a baked occlusion
  const S = 512, data = new Uint8Array(S * S * 4), nz = makeNoise(W.seed + 7);
  const road = new Float32Array(S * S);
  const stampRoad = (x, z, r) => { const ci = (x + HALF) / SIZE * S, cj = (z + HALF) / SIZE * S, rc = Math.ceil(r / SIZE * S) + 1; for (let j = Math.max(0, cj - rc | 0); j <= Math.min(S - 1, cj + rc); j++) for (let i = Math.max(0, ci - rc | 0); i <= Math.min(S - 1, ci + rc); i++) { const d = Math.hypot(i - ci, j - cj) / S * SIZE; const v = 1 - smooth(r * 0.55, r, d); if (v > road[j * S + i]) road[j * S + i] = v; } };
  if (!B.water) for (let s = 0; s < W.length; s += 3) { const p = W.at(s); stampRoad(p.x, p.z, B.urban ? 16 : 8); }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + 0.5) / S * SIZE - HALF, z = (j + 0.5) / S * SIZE - HALF, k = (j * S + i) * 4, h = W.hRaw(x, z);
    let alt = smooth(0.42, 0.62, nz.fbm(x * 0.012, z * 0.012, 3)), rd = road[j * S + i], fld = 0;
    if (B.coast) alt = Math.max(alt * 0.5, 1 - smooth(3, 9, h + nz(x * 0.05, z * 0.05) * 3));
    if (B.river) alt = Math.max(alt, 1 - smooth(1, 5, h));
    if (B.water) alt = smooth(0.5, 3, h + nz(x * 0.05, z * 0.05) * 2);
    if (W.biome === 'jungle') alt = Math.min(1, alt + 0.3);
    if (W.port) rd = Math.max(rd, 1 - smooth(190, 215, Math.hypot(x - W.port.x, z - W.port.z)));
    if (B.urban) { const gx = Math.abs(((x % 120) + 180) % 120 - 60), gz = Math.abs(((z % 120) + 180) % 120 - 60); rd = Math.max(rd, (1 - smooth(11, 15, Math.min(gx, gz))) * (0.55 + 0.45 * smooth(0.3, 0.6, nz(x * 0.03, z * 0.03)))); }
    if (B.fields) { const a = 0.4, u = (x * Math.cos(a) - z * Math.sin(a)) / 90, v = (x * Math.sin(a) + z * Math.cos(a)) / 130; const id = Math.sin(Math.floor(u) * 12.9898 + Math.floor(v) * 78.233) * 43758.5453; const f = id - Math.floor(id); const e = Math.min(u - Math.floor(u), 1 - (u - Math.floor(u)), v - Math.floor(v), 1 - (v - Math.floor(v))); fld = f > 0.35 && W.roadDist(x, z) > 20 ? (f - 0.3) * smooth(0.0, 0.05, e) : 0; }
    data[k] = alt * 255; data[k + 1] = rd * 255; data[k + 2] = clamp(fld, 0, 1) * 255; data[k + 3] = 255;
  }
  // occlusion from hollows in the land and around the foot of obstacles and trees
  const occ = new Float32Array(S * S).fill(1), px = SIZE / S;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + 0.5) * px - HALF, z = (j + 0.5) * px - HALF, h = W.hRaw(x, z), e = 14;
    const lap = (W.hRaw(x + e, z) + W.hRaw(x - e, z) + W.hRaw(x, z + e) + W.hRaw(x, z - e)) / 4 - h;
    occ[j * S + i] = clamp(1 - lap * 0.12, 0.6, 1);
  }
  const blob = (x, z, r, k) => { const ci = (x + HALF) / px, cj = (z + HALF) / px, rc = Math.ceil(r / px); for (let j = Math.max(0, cj - rc | 0); j <= Math.min(S - 1, cj + rc); j++) for (let i = Math.max(0, ci - rc | 0); i <= Math.min(S - 1, ci + rc); i++) { const d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj) * px / r; if (d < 1) occ[j * S + i] = Math.min(occ[j * S + i], 1 - k * (1 - smooth(0.45, 1, d))); } };
  for (const o of W.solids) blob(o.x, o.z, Math.max(o.hw, o.hd) * 1.5 + 4, 0.5);
  for (const t of W.trees) blob(t.x, t.z, 9 * t.s, 0.3);
  for (let i = 0; i < S * S; i++) data[i * 4 + 3] = occ[i] * 255;
  const splat = new THREE.DataTexture(data, S, S); splat.magFilter = splat.minFilter = THREE.LinearFilter; splat.needsUpdate = true;

  const snow = W.biome === 'frost';
  const mat = std({ roughness: 0.92 }, {
    key: 'terrain' + cfg.pom + (snow ? 's' : ''), bounce: 0.35,
    uniforms: { tA: { value: ta }, tN: { value: tn }, tS: { value: splat }, uSc: { value: new THREE.Vector4(...L.sc) }, uRel: { value: new THREE.Vector4(...B.layers.map(n => RELIEF[n] || 0.15)) }, uT: { value: L.tint.map(t => new THREE.Vector3(...t)) }, uWater: { value: Math.max(W.water, -500) }, uFlat: { value: new THREE.Vector4(...ALBEDO[B.layers[0]].map((v, k) => v * L.tint[0][k]), L.flat || 0) } },
    fhead: `precision highp sampler2DArray; uniform sampler2DArray tA, tN; uniform sampler2D tS; uniform vec4 uSc, uRel; uniform vec3 uT[4]; uniform float uWater; uniform vec4 uFlat;
      vec2 gDx, gDy; float gL=0., gS=1.;
      ${pom ? 'vec4 lay(sampler2DArray t, vec2 p, float i, float s){ return textureGrad(t, vec3(p/s, i), gDx/s, gDy/s); }' : 'vec4 lay(sampler2DArray t, vec2 p, float i, float s){ return texture(t, vec3(p/s, i)); }'}
      ${FRAME} ${pom ? pomCode('lay(tN,uv,gL,gS).b') : ''}`,
    fcolor: `
      vec2 p=vW.xz; vec3 toC=cameraPosition-vW; float dist=length(toC); vec3 V=toC/dist;
      vec4 sp=texture2D(tS,(p+${HALF}.)/${SIZE}.);
      vec3 gn=normalize(vWN);
      float n1=texture2D(tNoise,p*.004).r, n2=texture2D(tNoise,p*.031).g, n3=texture2D(tNoise,p*.17).b;
      float far=smoothstep(30.,220.,dist);
      float slope=1.-gn.y; float ws=smoothstep(.16,.3,slope+(n2-.5)*.12);
      gDx=dFdx(p); gDy=dFdy(p);
      vec3 an=abs(gn); bool sideP=slope>.3; vec2 q2=sideP?(an.x>an.z?vW.zy:vW.xy):p; vec2 sdx=dFdx(q2), sdy=dFdy(q2);
      ${pom ? `{ float k=1.-smoothstep(${glf(tier.range * 0.35)},${glf(tier.range * 0.7)},dist);
        if(k>0.&&!sideP){
          float wa0=step(.5,sp.r+(n2-.5)*.5), wr0=step(.5,sp.g);
          gL=wr0>.5?3.:wa0; gS=wr0>.5?uSc.w:wa0>.5?uSc.y:uSc.x; float depth=(wr0>.5?uRel.w:wa0>.5?uRel.y:uRel.x)*k;
          vec3 vt=vec3(V.x,V.z,dot(V,gn));
          vec4 hit=pomMarch(p,pomShift(vt,depth),vt.z,0.); p=hit.xy;
          gSun=mix(1.,pomShadow(hit.xyz,vec3(uSunDir.x,uSunDir.z,dot(uSunDir,gn)),depth),.6);
        } }` : ''}
      #define SAMP(i,s) ${cfg.lean ? 'lay(tA,p,i,s*1.6)' : 'mix(lay(tA,p,i,s), lay(tA,p.yx+17.,i,s*4.3), .25+far*.5)'}
      vec4 a0=SAMP(0.,uSc.x); vec3 c0=a0.rgb*uT[0]; vec4 m0=lay(tN,p,0.,uSc.x);
      vec4 a1=SAMP(1.,uSc.y); vec3 c1=a1.rgb*uT[1]; vec4 m1=lay(tN,p,1.,uSc.y);
      float wa=smoothstep(.35,.65,sp.r+(m1.b-m0.b)*.5+(n2-.5)*.5);
      vec3 c=mix(mix(c0,c1,wa),uFlat.rgb,uFlat.a); vec4 m=mix(m0,m1,wa); float ao=mix(a0.a,a1.a,wa);
      vec3 pert=vec3(m.x*2.-1.,0.,1.-m.y*2.);
      if(sp.b>.01){ float row=.5+.5*sin((p.x*.92+p.y*.39)*2.2); vec3 fc=sp.b<.4?vec3(.20,.16,.07):sp.b<.55?vec3(.10,.13,.04):vec3(.16,.10,.06);
        c=mix(c,fc*(.6+.8*dot(c,vec3(2.)))*(.8+.3*mix(row,.5,far)),smoothstep(.05,.2,sp.b)*.75); }
      ws=smoothstep(.16,.3,slope+(n2-.5)*.12+(m.b-.5)*.08);
      if(ws>.01){
        vec2 kx=gDx, ky=gDy; gDx=sdx; gDy=sdy;
        vec3 sT=sideP?(an.x>an.z?vec3(0.,0.,1.):vec3(1.,0.,0.)):vec3(1.,0.,0.), sB=sideP?vec3(0.,1.,0.):vec3(0.,0.,1.);
        ${pom ? `{ float k=1.-smoothstep(${glf(tier.range * 0.4)},${glf(tier.range)},dist); if(k>0.&&sideP){ gL=2.; gS=uSc.z; float depth=uRel.z*k; vec3 vt=vec3(dot(V,sT),dot(V,sB),dot(V,gn));
          vec4 hit=pomMarch(q2,pomShift(vt,depth),vt.z,0.); q2=hit.xy; gSun=mix(gSun,pomShadow(hit.xyz,vec3(dot(uSunDir,sT),dot(uSunDir,sB),dot(uSunDir,gn)),depth),ws); } }` : ''}
        vec4 a2=lay(tA,q2,2.,uSc.z); vec4 m2=lay(tN,q2,2.,uSc.z);
        c=mix(c,a2.rgb*uT[2],ws); m=mix(m,m2,ws); ao=mix(ao,a2.a,ws);
        pert=mix(pert,sT*(m2.x*2.-1.)-sB*(m2.y*2.-1.),ws);
        gDx=kx; gDy=ky; }
      float wr=smoothstep(.3,.7,sp.g+(n3-.5)*.5+(m.b-.5)*.3);
      if(wr>.01){ vec4 a3=SAMP(3.,uSc.w); vec4 m3=lay(tN,p,3.,uSc.w); c=mix(c,a3.rgb*uT[3],wr); m=mix(m,m3,wr); ao=mix(ao,a3.a,wr); pert=mix(pert,vec3(m3.x*2.-1.,0.,1.-m3.y*2.),wr); }
      c*=.72+.56*n1; c*=.9+.2*n2;
      float shore=smoothstep(1.6,0.,vW.y-uWater);
      float wet=max(shore*.8,uWet*(.18+.6*smoothstep(.55,.68,n1*.6+n2*.5-m.b*.25+.05)));
      c*=1.-max(wet,uWet*.6)*.4;
      gAO=sp.a*mix(1.,ao,.6);
      ${snow ? 'gSSS=vec4(.55,.7,1.,.5*(1.-ws));' : ''}
      diffuseColor.rgb=c;`,
    frough: 'roughnessFactor=mix(clamp(m.a+(n2-.5)*.1,.3,1.)-uWet*.25,.2,wet*(1.-ws*.7));',
    fnormal: `{ vec3 pn=normalize(gn+pert*(1.-far*.7)*1.1*(1.-wet*.8)); normal=normalize((viewMatrix*vec4(pn,0.)).xyz); }`,
    flight: 'reflectedLight.directDiffuse*=mix(1.,sp.a,.6);',
  });

  // chunks for culling
  const step = q.detail ? 1 : 2, CH = 4, per = (N - 1) / CH;
  for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
    const n = per / step + 1, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gi = ci * per + i * step, gj = cj * per + j * step, k = (j * n + i) * 3, H = (a, b) => W.H[clamp(b, 0, N - 1) * N + clamp(a, 0, N - 1)];
      pos[k] = gi / (N - 1) * SIZE - HALF; pos[k + 1] = H(gi, gj); pos[k + 2] = gj / (N - 1) * SIZE - HALF;
      const cell = SIZE / (N - 1), dx = H(gi + 1, gj) - H(gi - 1, gj), dz = H(gi, gj + 1) - H(gi, gj - 1), l = Math.hypot(dx, 2 * cell, dz);
      nor[k] = -dx / l; nor[k + 1] = 2 * cell / l; nor[k + 2] = -dz / l;
      if (i < n - 1 && j < n - 1) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; group.add(mesh);
  }

  // distant land
  const seg = 160, rings = 14, pos = [], idx = [];
  const tall = B.urban ? 60 : W.biome === 'mountain' ? 520 : B.mesa ? 260 : W.biome === 'frost' ? 380 : B.water || W.biome === 'jungle' || W.biome === 'farm' ? 130 : 200;
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= seg; s++) {
    const a = s / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), sq = 1 / Math.max(Math.abs(ca), Math.abs(sa));
    const t = r / rings, d0 = (HALF - 4) * sq, d = d0 + (t * t) * 3200;
    const x = ca * d, z = sa * d, e = W.hRaw(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF));
    let h = e - 2 + (nz.ridge(x * 0.0012 + 5, z * 0.0012, 5) * 1.3 - 0.15) * tall * smooth(0, 0.35, t);
    if (B.mesa) h = e + Math.min(1, Math.floor(nz.fbm(x * 0.002, z * 0.002, 3) * 4) / 2) * tall * 0.6 * smooth(0.02, 0.2, t);
    if (B.coast && ca < -0.3) h = -20;
    if (r === 0) h = e - 1;
    pos.push(x, h, z);
    if (r < rings && s < seg) { const i = r * (seg + 1) + s; idx.push(i, i + 1, i + seg + 1, i + 1, i + seg + 2, i + seg + 1); }
  }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setIndex(idx); fg.computeVertexNormals();
  const avg = (i) => new THREE.Color(...ALBEDO[B.layers[i]].map((v, k) => v * L.tint[i][k]));
  const snowy = W.biome === 'mountain' || W.biome === 'frost';
  const fm = std({ roughness: 0.95, side: THREE.DoubleSide }, { key: 'far', uniforms: { uA: { value: avg(0) }, uB: { value: avg(2) }, uSnow: { value: snowy ? 1 : 0 }, tN: { value: tn } }, fhead: 'uniform vec3 uA,uB; uniform float uSnow; precision highp sampler2DArray; uniform sampler2DArray tN;',
    fnormal: '{ vec2 d=texture(tN,vec3(vW.xz/260.,2.)).xy*2.-1.; vec3 pn=normalize(normalize(vWN)+vec3(d.x,0.,-d.y)*.8); normal=normalize((viewMatrix*vec4(pn,0.)).xyz); }',
    fcolor: `float n=texture2D(tNoise,vW.xz*.002).r*.6+texture2D(tNoise,vW.xz*.013).g*.4; float sl=1.-normalize(vWN).y; vec3 c=mix(uA,uB,smoothstep(.15,.4,sl+n*.3-.15))*(.6+.8*n); c=mix(c,vec3(.62,.66,.74)*(.7+.5*n),uSnow*smoothstep(${W.biome === 'frost' ? '0.' : '260.'},${W.biome === 'frost' ? '60.' : '340.'},vW.y+n*120.)*(1.-smoothstep(.25,.55,sl+n*.2))); diffuseColor.rgb=c;` });
  fm.customProgramCacheKey = () => 'far' + W.biome;
  const far = new THREE.Mesh(fg, fm); far.frustumCulled = false; group.add(far);

  let water = null;
  if (W.water > -1e8) { water = await buildWater(W, q); group.add(water); }
  return { group, dispose() { group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); ta.dispose(); tn.dispose(); splat.dispose(); water?.userData.depth.dispose(); group.removeFromParent(); } };
}

// Water is a lit PBR surface: wave normals, sky reflections from the HDRI, sun glints and shadows.
async function buildWater(W, q) {
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = clamp((W.water - W.H[i]) / 12, 0, 1) * 255; d[i * 4 + 3] = 255; }
  const depth = new THREE.DataTexture(d, N, N); depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.needsUpdate = true;
  const murky = !!W.B.water, wn = await tex('tex/water_n.webp', { srgb: false });
  const m = std({ roughness: 0.08, metalness: 0, transparent: true, depthWrite: false }, {
    key: 'water' + murky, bounce: 0,
    uniforms: { tD: { value: depth }, tWv: { value: wn }, uDeep: { value: new THREE.Color(murky ? 0x1c2014 : W.B.coast ? 0x0a2a34 : 0x14261f) }, uShal: { value: new THREE.Color(murky ? 0x3a3420 : 0x3a5a48) }, uFlow: { value: new THREE.Vector2(W.B.river ? 1.2 : 0.2, 0.3) } },
    fhead: 'uniform sampler2D tD,tWv; uniform vec3 uDeep,uShal; uniform vec2 uFlow;',
    fcolor: `vec2 uv=(vW.xz+${HALF}.)/${SIZE}.; float dep=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?12.:texture2D(tD,uv).r*12.;
      vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
      vec3 w1=texture2D(tWv,vW.xz/38.+uFlow*uTime*.012).xyz, w2=texture2D(tWv,vW.zx/13.-uFlow*uTime*.02+uTime*.006).xyz, w3=texture2D(tWv,vW.xz/5.3+vec2(-.01,.013)*uTime).xyz;
      vec2 sl=(w1.xy*2.-1.)+(w2.yx*2.-1.)*.7+(w3.xy*2.-1.)*.35*(1.-smoothstep(20.,120.,dist));
      float amp=${murky ? '.16' : '.32'}*(1.-smoothstep(100.,900.,dist)*.7);
      vec3 wnrm=normalize(vec3(sl.x*amp,1.,-sl.y*amp));
      float h=w1.z*.6+w2.z*.5;
      float fr=.02+.98*pow(1.-clamp(dot(wnrm,V),0.,1.),5.);
      float foam=smoothstep(.7,0.,dep)*smoothstep(.55,.8,h+.15*sin(uTime*1.5+dep*8.))*${murky ? '.15' : '.6'};
      diffuseColor.rgb=mix(mix(uShal,uDeep,smoothstep(0.,5.,dep)),vec3(.7),foam);
      diffuseColor.a=clamp(smoothstep(0.,${murky ? '1.2' : '2.5'},dep)*.9+fr*.6+foam*.3,0.,1.)*smoothstep(0.,.15,dep);
      gSSS=vec4(uShal*2.,${murky ? '.1' : '.5'});`,
    frough: `roughnessFactor=mix(${murky ? '.16' : '.07'}+smoothstep(50.,600.,dist)*.12,.8,foam);`,
    fnormal: 'normal=normalize((viewMatrix*vec4(wnrm,0.)).xyz);',
    flight: `reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(6.)); reflectedLight.indirectSpecular*=${murky ? '.6' : '1.'};`,
  });
  const g = new THREE.PlaneGeometry(9000, 9000); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.y = W.water; mesh.renderOrder = 1; mesh.userData.depth = depth; mesh.receiveShadow = true;
  return mesh;
}
