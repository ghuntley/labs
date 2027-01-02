import { stage, THREE, TX } from './kit.js';
import { surface, foliage, named, extend } from './pbr.js';

// Dust hanging in the sun shafts. Each mote shows only while it drifts through a shaft, and
// glints as it turns. shafts: [{a: [x,y,z], b: [x,y,z], w, h}].
function shaftDust(S, shafts, n, color, gain) {
  n = Math.round(n * (S.q.particles ?? 1)); if (!n || S.tier < 1) return null;
  const r = TX.rng(77), P = new Float32Array(n * 3), A = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const s = shafts[i % shafts.length], t = 0.15 + r() * 0.85, u = (r() - 0.5) * s.w * 1.15, v = (r() - 0.5) * s.h * 1.15;
    P.set([s.a[0] + (s.b[0] - s.a[0]) * t + u, s.a[1] + (s.b[1] - s.a[1]) * t + v, s.a[2] + (s.b[2] - s.a[2]) * t], i * 3);
    A.set([r() * 6.28, 0.5 + r(), Math.max(0, 1 - Math.max(Math.abs(u) / s.w, Math.abs(v) / s.h) * 1.7), r()], i * 4);
  }
  const geo = S.keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('dA', new THREE.BufferAttribute(A, 4));
  const u = { t: { value: 0 }, col: { value: new THREE.Color(color) }, gain: { value: gain }, px: { value: 400 } };
  const m = S.keep(new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 dA; uniform float t, px; varying float vA;
    void main(){ float p=dA.x, s=dA.y;
      vec3 o=vec3(sin(t*.21*s+p)*.25+sin(t*.07+p*3.)*.2, sin(t*.13*s+p*2.)*.3, cos(t*.17*s+p*1.7)*.25);
      vec4 v=modelViewMatrix*vec4(position+o,1.); float d=max(-v.z,.1);
      float tw=.3+.7*pow(.5+.5*sin(t*(1.+dA.w*2.)+p*7.),3.);
      float size=(.006+.008*dA.w*dA.w)*px*projectionMatrix[1][1]/d;
      gl_PointSize=clamp(size,1.5,3.5);
      vA=dA.z*tw*min(1.,size/1.5+.15)*smoothstep(1.5,4.,d)*(1.-smoothstep(14.,22.,d));
      gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform vec3 col; uniform float gain; varying float vA;
    void main(){ vec2 q=gl_PointCoord*2.-1.; float a=max(0.,1.-dot(q,q)); gl_FragColor=vec4(col*gain*vA*a,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  m.userData.atmosphere = false;
  const pts = new THREE.Points(geo, m); pts.frustumCulled = false; pts.userData.noGI = true; pts.renderOrder = 6; S.root.add(pts);
  const sz = new THREE.Vector2();
  S.on(dt => { u.t.value += dt; u.gain.value = gain / (S.fb ? 1 : Math.max(0.3, S.R.steadyExposure || 1)); if (S.R.renderer?.getDrawingBufferSize) u.px.value = S.R.renderer.getDrawingBufferSize(sz).y * 0.5; });
  return pts;
}

// Shoji paper. Daylight outside soaks through it, dimmer where the pulp is thick. Each sheet's
// vertex colour says how much day reaches it (build_dojo.py), so one material serves the whole hall.
function shoji(S, gain) {
  const u = { uNz: { value: TX.noise4() }, shK: { value: gain } };
  const m = surface('paper', { name: 'shoji', color: 0xd8ccb8, rough: 0.85, tile: 1.5, detail: S.tier, side: THREE.DoubleSide, ao: 0, emissive: 0xfff0dc, emissiveIntensity: 1, vertexColors: true,
    finish: { kind: 'fabric', sss: 0.6, thin: 1, imperfect: 0.3, weather: 0.2, wear: 0 }, through: 0xffe8cc, gain: 1,
    hook: { key: 'shoji2', uniforms: u, pars: 'uniform sampler2D uNz; uniform float shK; float shPass=1.;',
      surf: `vec3 shDay=vec3(1.);
        #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        shDay=vColor.rgb; diffuseColor.rgb/=max(shDay,vec3(.02));
        #endif
        diffuseColor.rgb*=.35+.65*min(1.,shDay.g*2.);`,
      emit: `float thick=clamp((texture2D(map,vMapUv).g-.5)*6.,-1.,1.); vec2 sq=vec2(pbP.x+pbP.z,pbP.y);
        float cloud=texture2D(uNz,sq*.23).r, leaf=smoothstep(.4,.75,texture2D(uNz,sq*.09+.4).a);
        shPass=(1.-thick*.2)*(.82+.36*cloud);
        totalEmissiveRadiance*=shDay*shDay*shK*shPass*(1.-.25*leaf); pbSSS=shPass;` } });
  m.userData.k = u.shK;
  return m;
}

// Lacquer, cloth, straw and wax told apart by their painted colour.
function fittings() {
  const m = named(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), 'fittings', false);
  return extend(m, { key: 'dofit', uniforms: { ftN: { value: TX.noise4() } }, pars: 'uniform sampler2D ftN;',
    surf: `{ vec3 c=diffuseColor.rgb; float l=dot(c,vec3(.3,.6,.1)); float n=texture2D(ftN,(pbP.xy+pbP.z*.7)*9.).g;
      float cloth=step(c.r*1.1,c.b), straw=step(.12,l)*step(l,.3)*step(c.b*1.6,c.r);
      roughnessFactor=mix(mix(.28,.4,step(.4,l)),.9,max(cloth,straw))+(n-.5)*.15; diffuseColor.rgb*=.9+.2*n; }` });
}

export async function build(ctx) {
  const S = await stage(ctx, 'dojo', { casters: ['leaf', 'fit', 'metal'], rt: {
    art: () => named(new THREE.MeshStandardMaterial({ color: 0xa8a090, roughness: 0.85 }), 'scrolls', false),
    leaf: S => foliage(S, 0x2c4424), shoji: S => shoji(S, 2.4), fit: fittings,
    metal: () => named(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 1 }), 'fittings_metal', false) } });
  const art = S.mats.art; if (art) { const t = await S.art('dojo'); if (t) { art.map = t; art.needsUpdate = true; } }
  const dir = S.def.env.sun.dir;
  S.ambient({ sky: 0xffe6c4, ground: 0x4a3420, hemi: 1.3, env: 0.5, bg: 0x2a2018, fog: [0x3a2c1e, 0.012], sun: { dir, color: 0xffdcae, i: 2.6, r: 13 } });
  const soft = { penumbra: 1, beam: false, volumetric: 0 };
  // Daylight through the clerestory washes the shrine wall and the alcove.
  S.light([6.2, 2.7, -1.3], 0xffdcb4, 5, 6, { target: [8.6, 1.3, 0.3], angle: 0.8, ...soft, radius: 0.4 });
  S.light([6.4, 2.6, -3.4], 0xffe0c0, 3, 5, { target: [8.4, 1.0, -3.2], angle: 0.9, ...soft, only: 'world' });
  S.light([6.4, 2.6, 3.0], 0xffe0c0, 2.5, 5, { target: [8.4, 1.0, 3.4], angle: 0.9, ...soft, only: 'world' });
  // Most of the daylight through the paper arrives as one broad, soft wash across the mats.
  S.light([-3, 6.5, -4.2], 0xffe2c4, 75, 16, { target: [1.5, 0, 1.5], angle: 0.6, ...soft, shadow: true, radius: 0.5, priority: 3, fxShare: 0.2 });
  // Soft spill from the lit screens.
  for (const x of [-6, -1, 4]) S.light([x, 1.8, -6.2], 0xffe6cc, 7, 8, { target: [x, 0.8, 0], angle: 1.2, ...soft });
  S.light([0, 3.5, 2.5], 0xffe8d0, 4, 12, { volumetric: 0 });
  // Warm bounce off the sunlit mats onto the galleries.
  for (const x of [-5, 2]) S.light([x, 0.8, 1.5], 0xffd8b0, 9, 9, { target: [x, 3.6, 5.5], angle: 1.2, ...soft, only: 'world', fxShare: 0 });
  S.light([2, 0.8, 0], 0xffd8b0, 16, 10, { target: [7, 4.2, 0], angle: 1.1, ...soft, only: 'world', fxShare: 0 });
  S.light([-6, 1.0, 0], 0xffd8b0, 6, 8, { target: [-11, 3, 0], angle: 1.1, ...soft, only: 'world', fxShare: 0 });
  S.shotLight({ key: 1.1, rim: 1.0, fill: 0.14, color: '#ffeedd', rimColor: '#ffe6cc', from: [-3, 8, -8] });
  const d = new THREE.Vector3(...dir).normalize(), shafts = [];
  // Shafts through the clerestory, the middle bays first so that lower tiers keep those.
  for (const x of [-2.5, 2.5, -6.75, 6]) {
    const a = [x, 6.0, -4.9], l = 6.0 / d.y, b = [a[0] - d.x * l, 0, a[2] - d.z * l], w = x === 2.5 || x === -2.5 ? 4 : 2.4;
    shafts.push({ a, b, w, h: 2.2 });
    if (!S.fb) S.beam(a, b, { size: [w, 2.0], color: 0xffe4c4, intensity: 0.6, raw: true, soft: 0.8, falloff: 1.0, noise: 0.8, aniso: 0.5 });
    else if (S.q.detail) S.shaft(a, b, w, w * 1.2, 0xffd8a0, 0.07);
  }
  shaftDust(S, shafts, 700, 0xffe4c4, 0.7);
  for (const x of [-2, 3.1, -7.2]) S.beam([x, 1.4, -6.9], [x + 0.8, 0.2, -3.5], { size: [2.2, 1.8], color: 0xffe4c4, intensity: 0.2, spread: 1.3 });
  S.sprite([8.0, 1.85, 0], 0xffb060, 0.6, 0.12);
  // The parting at the end of the sparring: the day outside turns cool.
  const day = S.mats.shoji?.emissive, warmDay = day?.clone(), coolDay = new THREE.Color(0x8cc0ff);
  S.on((dt, rdt, g, c) => { if (day) day.copy(c.dusk ? coolDay : warmDay); });
  S.motes([0, 2.5, -1], [14, 5, 8], 400, 0xffe0b0, 0.014, 0.6);
  return S.done();
}
