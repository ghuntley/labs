// Habitat 2: a city canyon at golden hour, the sun sitting at the end of the street.
import { THREE, V, mat4, sheet, merge, rbox, boxG, cylG, sphG, tube, lathe, rock, shared, tint, canvas, ctex, once, occlusion } from './kit.js';
import { crown, grassTuft, blade } from './flora.js';
import { envCard } from './atmos.js';
import { lumpy } from './geo.js';
import { smooth, rng } from './tuning.js';
import { makeCar } from './car.js';

const FACADE_HEAD = `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
vec3 fEmit; float fGlass;
`;
// Procedural tower facade in world space. Vertex colour tints the masonry.
const FACADE = `{
  vec3 wn = inverseTransformDirection(normalize(vNormal), viewMatrix);
  fEmit = vec3(0.); fGlass = 0.;
  vec2 uvw = abs(wn.x) > .5 ? vWPos.zy : vWPos.xy;
  float bid = floor(vColor.r*37.) + floor(vColor.b*53.);
  vec2 cell = vec2(40. + mod(bid,3.)*12., 60.);
  vec2 q = uvw/cell, id = floor(q), f = fract(q);
  float style = mod(bid, 3.);
  float mx = style < 1. ? .18 : style < 2. ? .06 : .3;
  float my = style < 1. ? .22 : style < 2. ? .08 : .15;
  float aa = clamp(fwidth(q.x)*1.5, .01, .5);
  float win = smoothstep(mx-aa, mx+aa, f.x)*smoothstep(1.-mx+aa, 1.-mx-aa, f.x)*smoothstep(my-aa, my+aa, f.y)*smoothstep(1.-my+aa, 1.-my-aa, f.y);
  win = mix(win, (1.-2.*mx)*(1.-2.*my), smoothstep(.25,.6,fwidth(q.x)));
  if (abs(wn.y) > .5) win = 0.;
  float r = h21(id + bid*7.1), r2 = h21(id*1.7 + bid);
  float grime = texture2D(uNoise, uvw*.004).r;
  vec3 wall = diffuseColor.rgb*(.7+grime*.6);
  wall *= .85 + .15*step(.5, fract(q.y*1.));
  // storefront band
  if (vWPos.y < 70. && abs(wn.y) < .5) {
    vec2 s = vec2(uvw.x/90., vWPos.y/70.); vec2 sf = fract(s); float sr = h21(vec2(floor(s.x), bid));
    float sw = step(.08,sf.x)*step(sf.x,.92)*step(.12,sf.y)*step(sf.y,.72);
    vec3 warm = mix(vec3(1.,.62,.3), vec3(.5,.75,1.), step(.75,sr));
    float shelf = .55 + .45*step(.3, fract(sf.y*5.)) * (.6+.4*h21(floor(sf*vec2(14.,5.))+sr));
    float mull = step(.06, fract(sf.x*4.)); fEmit = warm*sw*mull*(.15+sr*.4)*shelf*smoothstep(.1,.7,sf.y+.2);
    float sign = step(.2,sf.x)*step(sf.x,.8)*step(.78,sf.y)*step(sf.y,.9)*step(.4,sr);
    fEmit += mix(vec3(1.,.25,.15), vec3(.3,1.,.6), step(.7,sr))*sign*1.6*step(.35,fract(sf.x*22.));
    wall = mix(wall*.6, vec3(.02), sw); fGlass = sw*.5;
  } else {
    float lit = step(.8, r);
    vec3 lc = mix(vec3(1.,.7,.4), vec3(.7,.85,1.), step(.6,r2));
    fEmit = lc*lit*win*(.35+r2*.9)*(.6+.4*f.y);
    fEmit = mix(fEmit, vec3(.12,.08,.05)*win, smoothstep(.25,.6,fwidth(q.x)));
    vec3 gl = mix(vec3(.03,.035,.045), vec3(.08,.07,.07), r2);
    wall = mix(wall, gl, win); fGlass = win;
  }
  diffuseColor.rgb = wall;
}`;

function label(key, w, h, draw) { return once('lbl' + key, () => { const [c, g] = canvas(w, h); draw(g, w, h); return ctex(c); }); }

export function avenue(K) {
  const L = K.L, lane = L.lanes[0];
  const skyDir = [0.1, 0.13, -1];
  K.light({
    dir: [0.16, 0.36, -1], skyDir, sun: 0xffa860, sunI: 6.5, span: 80,
    hemi: [0x8090c0, 0x4a3020, 0.55],
    fog: 0x7a6070, fogK: 0.5, fogD: 0.0008, fogSun: 0xff8a30, fogP: [0.012, 0.18, 1.5, 80],
    sky: { zenith: 0x3a5a90, horizon: 0xffa060, ground: 0x1a1410, sun: 0xffa050, sunK: 1.6, k: 1.3, cloud: 0.5, cloudCol: 0xffb080, cloudDark: 0x5a4a60, sunSize: 0.0022, glow: 1.2 },
    envCards: () => [envCard(0x15120f, 1, 160, 90, -60, 30, 0), envCard(0x15120f, 1, 160, 90, 60, 30, 0), envCard(0x201a18, 1, 120, 60, 0, 20, 80), envCard(0xffa050, 6, 30, 30, 8, 14, -80), envCard(0x90a8e0, 1.5, 40, 80, 0, 80, 0)],
    envI: 1.0, fill: 45, fillCol: 0xffd0a8,
    look: { exp: 1.25, bloom: 0.09, thr: 1.4, shaft: [0.6, 0.33, 0.13], sat: 1.1, con: 1.1, lift: [0.006, 0.004, 0.012], gain: [1.06, 0.98, 0.9], dof: 0.7, vig: 0.5 },
  });

  // ---------------------------------------------------------------- road
  const road = K.pbr('asphalt', { ns: 0.5, rough: 1 }, {
    vary: 0.6, key: 'road',
    fhead: 'float gPaint; float gWet;',
    frag: `{
      float wear = texture2D(uNoise, vWPos.xz*.04).g + texture2D(uNoise, vWPos.xz*.3).b*.3;
      float x = vWPos.x, z = vWPos.z;
      float edge = step(abs(x-31.), 1.3) + step(abs(x-77.), 1.3);
      float dash = step(abs(x-125.), 1.5)*step(.45, fract(z/70.));
      float dbl = step(abs(abs(x-180.)-2.6), 1.4);
      float cross = step(abs(z+128.), 16.)*step(.5, fract(x/16.))*step(-28., x);
      float stop = step(abs(z+106.), 2.)*step(32.,x)*step(x,76.);
      float paint = clamp(edge+dash+dbl+cross+stop, 0., 1.)*smoothstep(.42,.62,wear);
      vec3 pc = dbl > 0. ? vec3(.75,.45,.05) : vec3(.7,.68,.64);
      diffuseColor.rgb = mix(diffuseColor.rgb, pc, paint*.85);
      gPaint = paint;
      // gutter grime and tyre polish
      float gut = smoothstep(-12., -30., x);
      diffuseColor.rgb *= 1. - gut*.45;
      float tq = abs(x-${lane.at}.)-14.; float tr = exp(-tq*tq/30.);
      gWet = smoothstep(.5,.7,texture2D(uNoise, vWPos.xz*.006).r)*.8 + tr*.5 + gut*.3;
      diffuseColor.rgb *= 1. - .3*clamp(gWet,0.,1.);
    }`,
    rough: 'roughnessFactor = mix(roughnessFactor, .5, clamp(gWet,0.,1.));',
  });
  K.ground(road, 700, K.q.shadow ? 120 : 60, 12, { cx: 200, color: (x, z, c) => c.setScalar(occlusion(L, x, z) * (0.6 + 0.4 * smooth(-31, -24, x))) });
  const far = K.std({ color: 0x2a2828, roughness: 0.5, metalness: 0.2 });
  K.add(far, new THREE.PlaneGeometry(1200, 5000).rotateX(-Math.PI / 2), mat4(300, -0.3, -1500), 0xffffff, { cast: false });

  // ---------------------------------------------------------------- materials
  const conc = K.pbr('concrete', { color: 0xd8d0c8, ns: 0.6 }, { vary: 0.5, varyScale: 0.01 });
  const granite = K.pbr('stone', { color: 0xa8a8b0 }, { vary: 0.4, varyScale: 0.02 });
  const paint = K.pbr('paint', {}, { vary: 0.3 });
  const metal = K.pbr('metal', { color: 0xb0b4b8 });
  const iron = K.pbr('paint', { color: 0x2a3a34, metalness: 0.5 });
  const wood = K.pbr('wood', { color: 0xe0d0b8 }, { vary: 0.4 });
  const card = K.pbr('cardboard', {}, { vary: 0.3 });
  const rubber = K.std({ color: 0x1a1a1c, roughness: 0.8 });
  const matte = K.vc('matte');
  const gloss = K.vc('gloss', { roughness: 0.3 });
  const bark = K.pbr('bark', {}, { vary: 0.3 });
  const leaves = K.leafMat({ wind: 1.0, windH: 100, trans: 0.9, fade: 0.1, color: 0xffd890 });

  // sidewalk + curb
  K.add(conc, boxG(200, 5, 1400), mat4(-134, 2.5, -400), 0xffffff, { uv: 60, cast: false });
  for (let z = -500; z < 300; z += 40) K.add(granite, rbox(5, 5.2, 39.6, 0.6, 1), mat4(-32.5, 2.6, z + 20), new THREE.Color().setScalar(K.rand(0.8, 1.05)), { uv: 20, ao: 0, aoH: 4 });
  K.add(conc, boxG(200, 5, 1400), mat4(370, 2.5, -400), 0xffffff, { uv: 60, cast: false });
  // storm drain grate by the nest
  const grate = (x, y, z, w, d, n) => {
    K.add(matte, boxG(w, 0.2, d), mat4(x, y + 0.05, z), 0x050505, { cast: false });
    for (let i = 0; i <= n; i++) K.add(iron, boxG(w, 0.2, 0.7), mat4(x, y + 0.12, z - d / 2 + (i * d) / n), 0xaaaaaa, { cast: false });
    for (const s of [-1, 1]) K.add(iron, boxG(1.2, 0.25, d + 1), mat4(x + (s * w) / 2, y + 0.12, z), 0xaaaaaa, { cast: false });
  };
  grate(-24.5, 0, 86, 9, 22, 12);
  K.add(matte, boxG(0.6, 3, 22), mat4(-29.9, 2, 86), 0x050505, { cast: false });
  // exit: a subway vent
  grate(L.exit.x, 0, L.exit.z - 4, 22, 26, 11);

  // manhole with steam
  const man = label('manhole', 256, 256, (g) => {
    g.fillStyle = '#3a3634'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#6a625c'; g.lineWidth = 6;
    for (let r = 30; r < 128; r += 24) { g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); }
    g.fillStyle = '#5a544e'; for (let i = 0; i < 48; i++) { const a = i * 0.3927 * 1, r = i < 16 ? 42 : i < 32 ? 66 : 90, b = (i % 16) * 0.3927 + r; g.save(); g.translate(128 + Math.cos(b) * r, 128 + Math.sin(b) * r); g.rotate(b + a * 0); g.fillRect(-6, -5, 12, 10); g.restore(); }
  });
  const manM = K.std({ map: man, metalness: 0.6, roughness: 0.5 });
  K.mesh(new THREE.CircleGeometry(14, 32).rotateX(-Math.PI / 2), manM, -6, 0.08, 62, false);
  K.mesh(new THREE.CircleGeometry(16, 32).rotateX(-Math.PI / 2), manM, 10, 0.08, -190, false);
  K.puffs([[10, 0, -190], [150, 0, -420]], { per: K.n(40), color: 0xffc090, k: 0.5, size: 14, grow: 4, rise: 110, spread: 14, life: 6, opacity: 0.16, wobble: 8, drift: [30, 0] });

  // ---------------------------------------------------------------- props
  for (const s of L.solids) {
    const h = s.y1 - s.y0, w = s.hw * 2, d = s.hd * 2, y0 = s.y0, cy = y0 + h / 2;
    switch (s.kind) {
      case 'hydrantBase': K.add(conc, rbox(w, h, d, 0.4), mat4(s.x, cy, s.z), 0xcccccc, { uv: 30 }); break;
      case 'hydrant': {
        const red = 0xb3261c, r = s.r;
        K.add(paint, lathe([[r + 1.2, 0], [r + 1.2, 1.5], [r, 2.2], [r * 0.92, 4], [r * 0.9, h * 0.68], [r + 1, h * 0.7], [r + 1, h * 0.75], [r * 0.95, h * 0.77], [r * 0.85, h * 0.88], [r * 0.5, h * 0.97], [r * 0.3, h], [0, h]], 28, 10), mat4(s.x, y0, s.z), red, { ao: y0, aoH: 10 });
        K.add(metal, cylG(1.1, 1.3, 2, 5), mat4(s.x, s.y1 + 0.8, s.z - 0.01));
        for (let i = 0; i < 3; i++) {
          const a = i * 1.5708 + 0.4, big = i === 1 ? 1.5 : 1, M = mat4(s.x, y0 + h * 0.55, s.z, 0, a, 0);
          const nz = lathe([[2 * big, 0], [2 * big, r + 1], [2.4 * big, r + 1.2], [2.4 * big, r + 2.6], [1 * big, r + 3], [0, r + 3.6]], 14).rotateX(Math.PI / 2);
          K.add(i === 1 ? paint : metal, nz, M, i === 1 ? red : 0xffffff);
        }
        for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; K.add(metal, cylG(0.5, 0.5, 3, 6), mat4(s.x + Math.cos(a) * (r + 0.5), y0 + h * 0.725, s.z + Math.sin(a) * (r + 0.5))); }
        K.add(metal, tube([[s.x + 2, y0 + 15, s.z + 7], [s.x + 5, y0 + 10, s.z + 6], [s.x + 4.6, y0 + 13, s.z + 2]], 0.3, 10, 4));
        break;
      }
      case 'bin': {
        K.add(iron, lathe([[0, 0], [s.r * 0.85, 0], [s.r * 0.85, 2], [s.r, h - 3], [s.r + 0.6, h - 2.5], [s.r + 0.6, h], [s.r - 1, h], [s.r - 1.5, h - 6], [0, h - 6]], 28, 12), mat4(s.x, y0, s.z), 0xffffff, { ao: y0, aoH: 12 });
        for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; K.add(iron, boxG(1.6, h - 6, 0.8), mat4(s.x + Math.cos(a) * (s.r * 0.94), cy, s.z + Math.sin(a) * (s.r * 0.94), 0, -a + 1.5708, 0).multiply(mat4(0, 0, 0, 0.07, 0, 0)), 0xcccccc); }
        K.add(gloss, lumpy(sphG(s.r - 1.5, 16, 8), 1, 0.3, 3), mat4(s.x, s.y1 - 2.5, s.z, 0, 0, 0, 1, 0.25, 1), 0x15161a);
        break;
      }
      case 'pole': trafficLight(K, s, iron, matte); break;
      case 'newsbox': {
        const blue = 0x1f4f9a;
        K.add(paint, rbox(w, h - 8, d, 0.8), mat4(s.x, y0 + 8 + (h - 8) / 2, s.z), blue, { uv: 16 });
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.add(paint, boxG(1.5, 8, 1.5), mat4(s.x + a * 6.5, y0 + 4, s.z + b * 6.5), blue);
        K.add(paint, boxG(w - 1, 1.5, d - 1), mat4(s.x, y0 + 2, s.z), 0x333333);
        K.mesh(new THREE.PlaneGeometry(12, 10).rotateY(Math.PI / 2), paperMat(K), s.x + s.hw + 0.05, y0 + 19, s.z, false);
        K.add(metal, rbox(1.5, 1.2, 8, 0.4), mat4(s.x + s.hw + 0.6, y0 + 26, s.z));
        K.add(metal, rbox(4, 4, 5, 0.5), mat4(s.x + 4, s.y1 + 2, s.z + 4));
        break;
      }
      case 'papers': {
        const n = Math.round(h / 0.75);
        for (let i = 0; i < n; i++) K.add(matte, boxG(w - K.rand(0, 0.8), 0.7, d - K.rand(0, 0.8)), mat4(s.x + K.rand(-0.3, 0.3), y0 + (i + 0.5) * (h / n), s.z + K.rand(-0.3, 0.3), 0, K.rand(-0.03, 0.03), 0), new THREE.Color(0xd8d0c0).multiplyScalar(K.rand(0.7, 1)));
        K.mesh(new THREE.PlaneGeometry(w - 0.8, d - 0.8).rotateX(-Math.PI / 2), paperMat(K), s.x, s.y1 + 0.03, s.z, false);
        K.add(matte, boxG(w + 0.2, h + 0.1, 0.4), mat4(s.x, cy, s.z), 0xc8a060); K.add(matte, boxG(0.4, h + 0.12, d + 0.2), mat4(s.x, cy, s.z), 0xc8a060);
        break;
      }
      case 'cityBench': {
        for (let i = 0; i < 5; i++) K.add(wood, rbox(w / 5 - 0.5, h, d, 0.4), mat4(s.x - s.hw + (i + 0.5) * (w / 5), cy, s.z), 0xffffff, { uv: 30 });
        for (let i = 0; i < 4; i++) K.add(wood, rbox(1.6, 3, d, 0.4), mat4(s.x - s.hw - 0.5 - i * 0.8, s.y1 + 4 + i * 4, s.z, 0, 0, 0.2), 0xffffff, { uv: 30 });
        for (const oz of [-18, 18]) {
          K.add(iron, tube([[s.x + 6, s.y1, s.z + oz], [s.x + 6, s.y1 + 7, s.z + oz], [s.x - 7, s.y1 + 7, s.z + oz]], 0.8, 8, 6));
          K.add(iron, boxG(1.5, 20, 1.8), mat4(s.x - s.hw - 2.6, s.y1 + 8, s.z + oz, 0, 0, 0.2));
        }
        break;
      }
      case 'benchLeg':
        for (const o of [-5, 5]) K.add(iron, rbox(1.8, h, 2, 0.4), mat4(s.x + o, cy, s.z));
        K.add(iron, boxG(w, 1.8, 1.8), mat4(s.x, s.y1 - 1, s.z)); K.add(iron, boxG(w, 1.4, 1.4), mat4(s.x, y0 + 4, s.z));
        K.add(iron, new THREE.TorusGeometry(3.5, 0.5, 6, 16).rotateY(Math.PI / 2), mat4(s.x, y0 + 9, s.z));
        break;
      case 'treePit':
        K.add(iron, boxG(w, h, d), mat4(s.x, cy, s.z), 0x888888, { uv: 10 });
        K.add(K.mat('soil', () => K.pbr('soil')), boxG(w - 3, 0.2, d - 3), mat4(s.x, s.y1, s.z), 0xffffff, { uv: 16 });
        for (let i = 0; i < 9; i++) K.add(iron, boxG(w - 2, 0.3, 0.5), mat4(s.x, s.y1 + 0.1, s.z - 7 + i * 1.75), 0x999999, { cast: false });
        break;
      case 'trunk': streetTree(K, s.x, y0, s.z, 150, bark, leaves, 3, true); break;
      case 'crate': {
        const col = h > 10 ? 0x3a6a50 : 0xb8642a;
        const slat = (sx, sy, sz, x, y, z) => K.add(matte, rbox(sx, sy, sz, 0.25, 1), mat4(s.x + x, y, s.z + z), col, { ao: 0, aoH: 6 });
        slat(w, 1, d, 0, 0.5, 0);
        for (const b of [-1, 1]) { slat(w, 1.8, 1.2, 0, h - 0.9, b * (s.hd - 0.6)); slat(1.2, 1.8, d, b * (s.hw - 0.6), h - 0.9, 0); }
        for (let x = -s.hw + 3; x < s.hw - 2; x += 3) slat(1.6, 0.6, d - 2, x, h - 0.3, 0);
        for (const a of [-1, 1]) for (const b of [-1, 1]) slat(1.6, h, 1.6, a * (s.hw - 0.8), h / 2, b * (s.hd - 0.8));
        for (let x = -s.hw + 2.5; x < s.hw - 1; x += 2.5) for (const b of [-1, 1]) slat(0.7, h, 0.6, x, h / 2, b * (s.hd - 0.4));
        for (let z = -s.hd + 2.5; z < s.hd - 1; z += 2.5) for (const a of [-1, 1]) slat(0.6, h, 0.7, a * (s.hw - 0.4), h / 2, z);
        for (const y of [h * 0.35, h * 0.65]) slat(w - 0.2, 0.7, d - 0.2, 0, y, 0);
        K.add(matte, boxG(w - 3, h - 3, d - 3), mat4(s.x, h / 2, s.z), 0x3a2a20);
        break;
      }
      case 'pallet':
        for (let i = 0; i < 6; i++) K.add(wood, rbox(w, 1.4, d / 6 - 1.2, 0.2, 1), mat4(s.x, s.y1 - 0.7, s.z - s.hd + (i + 0.5) * (d / 6)), new THREE.Color().setScalar(K.rand(0.75, 1.1)), { uv: 24 });
        for (const o of [-13, 13]) K.add(wood, boxG(4, 1.6, d), mat4(s.x + o, y0 + 0.8, s.z), 0xbbbbbb, { uv: 24 });
        break;
      case 'palletFoot':
        for (const o of [-14, 0, 14]) K.add(wood, rbox(w, h, 6, 0.3, 1), mat4(s.x, h / 2, s.z + o), 0xaaaaaa, { uv: 24, ao: 0 });
        K.add(wood, boxG(w, 0.8, d), mat4(s.x, 0.4, s.z), 0x999999, { uv: 24 });
        break;
      case 'cone': {
        const or = 0xe8501a;
        K.add(matte, rbox(s.r * 1.8, 1.4, s.r * 1.8, 0.5), mat4(s.x, 0.7, s.z, 0, s.x, 0), 0xc8401a);
        const prof = []; for (let i = 0; i <= 20; i++) { const t = i / 20; prof.push([4.8 - t * 3.6, 1 + t * 21]); } prof.push([0, 22]);
        const g = tint(lathe(prof, 24), (x, y, z, a, b, c, col) => { col.set((y > 9 && y < 13) || (y > 15 && y < 17.5) ? 0xe8e8e8 : or); });
        K.add(gloss, g, mat4(s.x, 0, s.z), 0xffffff, { ao: 0, aoH: 5 });
        break;
      }
      case 'pizza': {
        K.add(card, rbox(w, h, d, 0.3), mat4(s.x, h / 2, s.z), 0xffffff, { uv: 20, ao: 0, aoH: 3 });
        const lid = label('pizza', 512, 512, (g) => {
          g.fillStyle = '#e9e2d2'; g.fillRect(0, 0, 512, 512);
          for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#b8281e' : '#e9e2d2'; g.fillRect(i * 32, j * 32, 32, 32); g.fillRect(i * 32, 448 + j * 32, 32, 32); }
          g.fillStyle = '#b8281e'; g.beginPath(); g.arc(256, 256, 160, 0, 7); g.fill();
          g.fillStyle = '#e9e2d2'; g.textAlign = 'center'; g.font = 'bold 92px Georgia, serif'; g.fillText('PIZZA', 256, 270);
          g.font = 'italic 40px Georgia, serif'; g.fillText('hot & fresh', 256, 330); g.fillText("Sal's", 256, 180);
          const r = rng(4); for (let i = 0; i < 9; i++) { const x = r() * 512, y = r() * 512, rr = 30 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(120,80,30,0.35)'); gr.addColorStop(1, 'rgba(120,80,30,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
        });
        K.mesh(new THREE.PlaneGeometry(w - 0.5, d - 0.5).rotateX(-Math.PI / 2), K.std({ map: lid, roughness: 0.8 }), s.x, h + 0.03, s.z, false);
        break;
      }
      case 'cup': {
        const g = tint(lathe([[0, 0], [3.6, 0], [3.8, 0.4], [4.3, 4], [4.32, 4.1], [4.8, 8], [4.82, 8.1], [5.2, h - 1.5], [5.5, h - 1.4], [5.5, h - 0.6], [4.6, h - 0.4], [4.4, h], [0, h]], 28),
          (x, y, z, a, b, c, col) => { col.set(y > h - 1.45 ? 0xf4f4f0 : y > 4.05 && y < 8.05 ? 0x8a5a34 : 0xe8e4dc); });
        K.add(matte, g, mat4(s.x, 0, s.z), 0xffffff, { ao: 0, aoH: 4 });
        break;
      }
      case 'barrier': {
        const sh = new THREE.Shape([[-4, 0], [4, 0], [4, 2], [2, 5], [1.4, 10], [-1.4, 10], [-2, 5], [-4, 2]].map(([a, b]) => new THREE.Vector2(a, b)));
        const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 1 }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
        K.add(conc, g, mat4(s.x, 0, s.z), 0xffffff, { uv: 40, ao: 0 });
        for (let i = 0; i < 7; i++) K.add(gloss, boxG(w / 7, 2.4, 3.9), mat4(s.x - s.hw + (i + 0.5) * (w / 7), 7.6, s.z), i % 2 ? 0xeeeeee : 0xd8401a);
        K.add(matte, boxG(3, 2, 2.5), mat4(s.x - 8, 11, s.z), 0x222222);
        K.mesh(sphG(1.8, 12, 8), K.glow(0xffa020, 5), s.x - 8, 13.5, s.z, false);
        const sp = K.sprite(0xffa020, 2, 16, s.x - 8, 13.5, s.z); K.onUpdate((dt, t) => (sp.material.opacity = Math.sin(t * 5) > 0 ? 0.9 : 0.1));
        break;
      }
      case 'brick': K.add(K.pbr('clay', { color: 0xd8a090 }), rbox(w, h, d, 0.4), mat4(s.x, h / 2, s.z), 0xffffff, { uv: 8 }); break;
      case 'carton':
        K.add(card, rbox(w, h, d, 0.5), mat4(s.x, h / 2, s.z), 0xffffff, { uv: 20, ao: 0 });
        K.add(gloss, boxG(4, 0.1, d + 0.1), mat4(s.x, h, s.z), 0xb89a70); K.add(gloss, boxG(4, 5, d + 0.12), mat4(s.x, h - 2.5, s.z), 0xb89a70);
        K.add(matte, boxG(0.1, 5, 7), mat4(s.x - s.hw - 0.02, 8, s.z + 3), 0xeeeeee);
        break;
      case 'tyre': {
        const g = lathe([[8, 0.5], [12.5, 0], [14, 1.5], [14.3, 5], [14, 8.5], [12.5, 10], [8, 9.5], [7.5, 5], [8, 0.5]], 40);
        K.add(rubber, g, mat4(s.x, 0, s.z), 0xffffff, { ao: 0 });
        for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; K.add(rubber, boxG(1.4, 6, 0.6), mat4(s.x + Math.cos(a) * 14.2, 5, s.z + Math.sin(a) * 14.2, 0, -a + 1.5708, 0.3), 0xcccccc); }
        break;
      }
    }
  }

  // ---------------------------------------------------------------- surfaces and cover
  const pud = L.water[0];
  const wm = K.water(pud.rx, pud.rz, pud.x, 0.1, pud.z, { color: 0x0a0a0c, opacity: 0.8, rough: 0.03, ns: 0.08, metal: 0.3 });
  wm.geometry.dispose(); wm.geometry = K.blob(pud.rx * 1.05, pud.rz * 1.05, 3, 0.18);
  for (const q of L.slicks) {
    const oil = K.std({ color: 0x050505, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }, {
      key: 'oil', emit: `{ vec3 V = normalize(cameraPosition-vWPos); float n = texture2D(uNoise, vWPos.xz*.05).r*3. + V.y*2.;
        reflectedLight.indirectSpecular += (.5+.5*cos(6.283*(n+vec3(0.,.33,.67))))*.12; }` });
    K.mesh(K.blob(q.rx, q.rz, 8, 0.2), oil, q.x, 0.12, q.z, false).renderOrder = 1;
  }
  const bagM = K.std({ color: 0x1c1e24, roughness: 0.28, metalness: 0.1 });
  const bagG = [0, 1, 2].map(i => shared(lumpy(new THREE.SphereGeometry(1, 20, 14), 0.16, 2.2, i * 5)));
  const bag = (x, y, z, r, i, col = 0xffffff) => {
    K.add(bagM, bagG[i % 3], mat4(x, y + r * 0.7, z, 0, i, 0, r, r * 0.85, r * 0.9), col);
    K.add(bagM, new THREE.ConeGeometry(r * 0.25, r * 0.5, 8).rotateX(Math.PI), mat4(x, y + r * 1.65, z), col);
  };
  const dry = blade(1, 4, 3, { rise: 0.25, droop: 0.3, fold: 0.5, seg: 3, dark: 0.8 });
  const dryM = K.leafMat({ wind: 0.001, flutter: 0, trans: 0.3, fade: 0.1, color: 0xffffff });
  const leafSpots = [];
  for (const q of L.cover) {
    if (q.kind === 'bags') {
      // bags lean together into a tunnel the roach can slip under
      const out = Math.atan2(q.z, q.x);
      for (let i = -1; i <= 1; i++) { const a = out + i * 1.25; bag(q.x + Math.cos(a) * (q.rx + 1), q.y, q.z + Math.sin(a) * (q.rx + 1), 7 + (i + 1), i + 4); }
      // a draped sheet of cardboard roofing the hollow
      K.add(card, rbox(q.rx * 1.7, 0.5, q.rx * 1.5, 0.2, 1), mat4(q.x + Math.cos(out) * 2, q.y + 9, q.z + Math.sin(out) * 2, 0.12, -out, 0.1), 0xffffff, { uv: 20 });
    } else for (let i = 0; i < 90; i++) { const a = K.r() * 6.283, d = Math.sqrt(K.r()) * q.rx; leafSpots.push([q.x + Math.cos(a) * d, (1 - d / q.rx) * 3.5 * K.r() + 0.2, q.z + Math.sin(a) * d]); }
  }
  for (let i = 0; i < K.n(160); i++) { const x = K.r() < 0.6 ? K.rand(-30, -18) : K.rand(-110, 110), z = K.rand(-130, 130); if (K.free(x, z, 0)) leafSpots.push([x, L.base(x, z) + 0.15, z]); }
  K.scatter(dry, dryM, leafSpots.length, i => { const [x, y, z] = leafSpots[i]; return { m: mat4(x, y, z, K.rand(-0.3, 0.3), K.r() * 6.28, 0, K.rand(0.7, 1.3)), c: new THREE.Color().setRGB(K.rand(2.2, 3.4), K.rand(0.6, 1.1), K.rand(0.3, 0.6)) }; }, { cast: false });
  // litter: bottle caps, grit, scraps
  K.scatter(cylG(0.9, 1, 0.4, 10), K.std({ color: 0xffffff, metalness: 0.8, roughness: 0.35 }), K.n(40), () => {
    const x = K.rand(-105, 105), z = K.rand(-105, 105); if (!K.free(x, z, 1)) return null;
    return { m: mat4(x, L.base(x, z) + 0.2, z, 0, 0, K.rand(-0.2, 0.2)), c: new THREE.Color(K.pick([0x803030, 0x907030, 0x304060, 0x888888, 0x305040])) };
  }, { cast: false });
  K.scatter(rock(5, 1, 0.3), K.std({ color: 0x777270, roughness: 0.9 }), K.n(260), () => {
    const x = K.r() < 0.5 ? K.rand(-30, -15) : K.rand(-110, 110), z = K.rand(-120, 120); if (!K.free(x, z, 0) || Math.hypot(x + 6, z - 34) < 8) return null;
    const s = K.rand(0.15, 0.55); return { m: mat4(x, L.base(x, z) + s * 0.2, z, 0, K.r() * 6, 0, s, s * 0.6, s) };
  }, { cast: false });
  K.scatter(sheet(3, 3, (u, v, p) => p.set((u - 0.5) * 5, Math.sin(u * 5 + v * 3) * 0.3 + 0.3, (v - 0.5) * 4), { flip: true }), K.std({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }), K.n(16), () => {
    const x = K.rand(-105, 105), z = K.rand(-105, 105); if (!K.free(x, z, 3) || Math.abs(x - lane.at) < 20) return null;
    return { m: mat4(x, L.base(x, z), z, 0, K.r() * 6, 0, K.rand(0.4, 0.8)), c: new THREE.Color(K.pick([0xa8a498, 0x988870, 0x804030, 0x405070])) };
  }, { cast: false });
  const weed = K.std({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }, { wind: 0.4, trans: 0.6, push: 5 });
  K.scatter(grassTuft(4, 4, 10, [0.2, 0.28, 0.08]), weed, K.n(50), () => { const z = K.rand(-120, 120); const x = K.r() < 0.5 ? -29.5 : K.rand(-125, -112); return K.free(x, z, 1) ? { m: mat4(x, L.base(x, z), z, 0, K.r() * 6, 0, K.rand(0.6, 1.4)) } : null; }, { cast: false });

  // ---------------------------------------------------------------- the canyon
  const facade = K.std({ roughness: 0.85, vertexColors: true }, {
    key: 'facade', fhead: FACADE_HEAD, frag: FACADE, caustic: false,
    rough: 'roughnessFactor = mix(.85, .18, fGlass);', metal: 'metalnessFactor = fGlass*.8;', emit: 'totalEmissiveRadiance += fEmit;',
  });
  const tones = [0x6a5048, 0x8a7868, 0x4a4c54, 0x7a4a3a, 0x5c5a58, 0x9a8a78, 0x3c4048];
  const tower = (x, z, w, d, h, i) => {
    const c = new THREE.Color(tones[i % tones.length]).multiplyScalar(0.8);
    K.add(facade, boxG(w, h, d), mat4(x, h / 2, z), c, { cast: false });
    if (i % 3 === 0) K.add(facade, boxG(w * 0.7, h * 0.3, d * 0.7), mat4(x, h * 1.15, z), c, { cast: false });
    if (i % 4 === 1) K.add(matte, cylG(1, 3, 160, 6), mat4(x, h + 80, z), 0x333333, { cast: false });
    K.add(matte, boxG(w + 6, 6, d + 6), mat4(x, h, z), 0x2a2624, { cast: false });
    K.add(matte, boxG(w + 8, 5, d + 8), mat4(x, 74, z), 0x3a3430, { cast: false });
  };
  let bi = 0;
  for (const side of [-1, 1]) {
    let z = 420;
    while (z > -2600) {
      const d = K.rand(160, 300), w = 260, h = K.rand(500, 1500) * (z > -200 ? 0.7 : 1);
      const face = side < 0 ? -150 - (z < -200 ? K.rand(0, 40) : 0) : 300 + K.rand(0, 40);
      tower(face + (side * w) / 2, z - d / 2, w, d - 4, h, bi++);
      // pilasters on the near blocks give the facade relief
      if (z > -700) for (let k = 0; k < d - 20; k += 60) K.add(matte, boxG(6, h, 8), mat4(face, h / 2, z - 10 - k), new THREE.Color(tones[(bi - 1) % tones.length]).multiplyScalar(0.5), { cast: false });
      z -= d;
      if (bi % 4 === 0) z -= 160;
    }
  }
  // far skyline closing the canyon, low enough to keep the sun clear
  for (let i = 0; i < 14; i++) { const x = -500 + i * 110 + K.rand(-30, 30), h = Math.abs(x - 250) < 220 ? K.rand(80, 200) : K.rand(300, 700); tower(x, -2700 + K.rand(-100, 100), 100, 100, h, i + 3); }
  for (let i = 0; i < 6; i++) tower(-300 + i * 200, 700, 190, 200, K.rand(500, 900), i + 1);

  // awnings and fire escapes on the near wall
  for (let i = 0; i < 5; i++) {
    const z = 150 - i * 130, col = [0x7a1e1e, 0x1e5a3a, 0x8a6a1e, 0x1e3a6a, 0x5a1e4a][i];
    K.add(matte, boxG(34, 2, 90), mat4(-134, 62, z, 0, 0, -0.3), col, { cast: false });
    K.add(matte, boxG(1.5, 8, 90), mat4(-118, 53, z), col, { cast: false });
    for (let f = 0; f < 4; f++) {
      const y = 130 + f * 76;
      K.add(iron, boxG(24, 1.5, 80), mat4(-138, y, z), 0x444444, { cast: false });
      K.add(iron, boxG(1, 1.2, 80), mat4(-126, y + 16, z), 0x444444, { cast: false });
      for (let k = 0; k <= 10; k++) K.add(iron, boxG(0.8, 16, 0.8), mat4(-126, y + 8, z - 40 + k * 8), 0x444444, { cast: false });
      K.add(iron, boxG(10, 1.5, 90), mat4(-138, y + 38, z, 1.0, 0, 0), 0x444444, { cast: false });
    }
  }
  // street trees and lamps receding down the avenue
  for (let i = 0; i < 7; i++) { streetTree(K, -60, 5, -230 - i * 230, 170, bark, leaves, 10 + i, false); streetTree(K, 285, 5, -150 - i * 230, 170, bark, leaves, 30 + i, false); }
  streetTree(K, -60, 5, 230, 170, bark, leaves, 50, false);
  trafficLight(K, { x: 280, z: -150, y0: 5, r: 3 }, iron, matte, -1);

  // parked and distant traffic
  const parked = [[0xe0a818, 160, -40, 0], [0x1c4fa8, 160, 110, 0], [0xd8d8d8, 160, -330, 0], [0x2a2c30, 160, -560, 0]];
  for (const [c, x, z, ry] of parked) { const car = makeCar(c, { physical: K.q.shadow >= 2048, lights: false }); car.position.set(x, 0, z); car.rotation.y = ry; car.scale.setScalar(1.25); K.scene.add(car); K.own.push(car.userData); }
  const movers = [0, 1, 2, 3].map(i => { const car = makeCar([0xc8c8c8, 0xe0a818, 0x3060c0, 0x802020][i], { physical: false }); car.scale.setScalar(1.25); K.scene.add(car); K.own.push(car.userData); return car; });
  K.onUpdate((dt, t) => movers.forEach((m, i) => {
    const dir = -1, u = ((t * 0.06 + i * 0.25) % 1);
    m.position.set(dir > 0 ? 225 : 225, 0, dir > 0 ? -1600 + u * 2200 : 600 - u * 2200); m.rotation.y = dir > 0 ? 0 : Math.PI;
  }));

  // a crowd crossing far down the street, backlit
  crowd(K, -620);

  // light and air
  const beams = [];
  for (let i = 0; i < 10; i++) beams.push([K.rand(-80, 120), 0, K.rand(-60, 120), K.rand(10, 24), 320]);
  K.beams(beams, 0xffa860, 0.07, [0.12, 0.3, -1]);
  K.motes(K.n(400), { color: 0xffc080, k: 2.5, size: 0.12, box: 70, opacity: 0.6, drift: [1.2, 0.3, 0.8] });
  K.sprite(0xff9040, 0.8, 700, 260, 330, -2600, 0.35);
  K.nestStyle = { glow: 0xffb050, mound: 0x4a3a30 };
}

function paperMat(K) {
  return K.mat('paper', () => K.std({ roughness: 0.9, map: label('news', 512, 384, (g) => {
    g.fillStyle = '#e6e0d0'; g.fillRect(0, 0, 512, 384); g.fillStyle = '#1a1a1a'; g.textAlign = 'center';
    g.font = 'bold 54px Georgia, serif'; g.fillText('The Daily Crumb', 256, 58); g.fillRect(16, 70, 480, 4);
    g.font = 'bold 40px Georgia, serif'; g.fillText('SIX-LEGGED LOCALS', 256, 118); g.fillText('SEEN DOWNTOWN', 256, 160);
    g.fillStyle = '#8a8478'; g.fillRect(20, 180, 220, 180); g.fillStyle = '#3a3632'; g.beginPath(); g.ellipse(130, 270, 70, 34, -0.3, 0, 7); g.fill();
    g.strokeStyle = '#3a3632'; g.lineWidth = 4; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(100 + (i % 3) * 30, 270); g.lineTo(80 + (i % 3) * 50, i < 3 ? 200 : 340); g.stroke(); }
    g.fillStyle = '#555'; for (let c = 0; c < 3; c++) for (let r = 0; r < 22; r++) g.fillRect(256 + c * 82, 182 + r * 8, 72 - ((r * 7 + c) % 5) * 3, 3);
  }) }));
}

function trafficLight(K, s, iron, matte, dir = 1) {
  const H = 120;
  K.add(iron, lathe([[s.r + 2, 0], [s.r + 2, 4], [s.r, 8], [s.r * 0.8, H], [0, H + 1]], 14, 12), mat4(s.x, s.y0, s.z), 0xffffff, { ao: s.y0, aoH: 10 });
  const arm = dir > 0 ? 95 : 120;
  K.add(iron, tube([[s.x, s.y0 + H - 10, s.z], [s.x + dir * 20, s.y0 + H, s.z], [s.x + dir * arm, s.y0 + H + 2, s.z]], t => 2 - t, 10, 8));
  const bx = s.x + dir * (arm - 4), by = s.y0 + H - 16;
  K.add(matte, rbox(9, 26, 8, 1), mat4(bx, by, s.z), 0xc89a20);
  [0xff2a10, 0xffa010, 0x20ff80].forEach((c, i) => {
    const on = i === 2;
    K.mesh(new THREE.CircleGeometry(3, 16), on ? K.glow(c, 6) : K.std({ color: new THREE.Color(c).multiplyScalar(0.1), roughness: 0.2 }), bx, by + 8 - i * 8, s.z + 4.1, false);
    K.add(matte, boxG(8, 0.6, 5), mat4(bx, by + 11.5 - i * 8, s.z + 6), 0x222222);
    if (on) K.sprite(c, 1.5, 30, bx, by + 8 - i * 8, s.z + 6, 0.7);
  });
  // street sign
  const sign = label('sign', 512, 128, (g) => { g.fillStyle = '#1d6a3c'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(8, 8, 496, 112); g.fillStyle = '#fff'; g.font = 'bold 64px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('Sunset Av', 256, 86); });
  const sm = K.mat('sign', () => K.std({ map: sign, roughness: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.25 }));
  K.mesh(new THREE.PlaneGeometry(36, 9), sm, s.x + dir * 20, s.y0 + 78, s.z + 0.5, false);
  // pedestrian signal
  K.add(matte, rbox(10, 10, 8, 1), mat4(s.x + dir * 7, s.y0 + 58, s.z), 0x222222);
  K.mesh(new THREE.PlaneGeometry(6, 6), K.mat('walk', () => K.glow(0xff6a20, 3)), s.x + dir * 7, s.y0 + 58, s.z + 4.1, false);
}

function streetTree(K, x, y, z, h, bark, leaves, seed, near) {
  const r = rng(seed);
  K.add(bark, tube([[x, y - 1, z], [x + 1, y + h * 0.3, z], [x - 2, y + h * 0.6, z + 2]], t => (near ? 4.2 : 5) * (1 - t * 0.4) + (t < 0.06 ? (0.06 - t) * 30 : 0), near ? 12 : 5, near ? 12 : 6, { uvs: 14 }), null, 0xffffff, { cast: near });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + r(), e = V(x + Math.cos(a) * 30, y + h * (0.8 + r() * 0.2), z + Math.sin(a) * 30);
    if (near) K.add(bark, tube([[x - 2, y + h * 0.5, z + 2], [x + Math.cos(a) * 14, y + h * 0.68, z + Math.sin(a) * 14], e], t => 2.6 - t * 1.8, 6, 6, { uvs: 10 }));
    K.add(leaves, crown(seed * 10 + i, 30, 22, 30, K.n(near ? 30 : 12), near ? 26 : 40), mat4(e.x, e.y, e.z), 0xffffff, { cast: near });
  }
}

function crowd(K, z) {
  const body = merge([
    new THREE.CapsuleGeometry(5, 14, 3, 8).scale(1.25, 1, 0.75).translate(0, 40, 0),
    sphG(4.2, 10, 8).translate(0, 57, 0),
    new THREE.CapsuleGeometry(2.6, 24, 2, 6).translate(-3, 15, 0), new THREE.CapsuleGeometry(2.6, 24, 2, 6).translate(3, 15, 0),
    new THREE.CapsuleGeometry(2, 18, 2, 6).rotateZ(0.12).translate(8.5, 38, 0), new THREE.CapsuleGeometry(2, 18, 2, 6).rotateZ(-0.12).translate(-8.5, 38, 0),
  ]);
  const m = K.std({ color: 0x1a1614, roughness: 0.8 }, { key: 'crowd', vworld: 'wPos.y += abs(sin(uTime*5. + wPos.x*.05))*1.2;' });
  const n = K.n(26);
  const im = K.scatter(body, m, n, i => ({ m: mat4(K.rand(-60, 330), 0, z + K.rand(-25, 25), 0, K.rand(-0.4, 0.4), 0, K.rand(1.3, 1.6)) }), { cast: false, recv: false });
  im.frustumCulled = false;
}
