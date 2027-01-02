// The world streaming past the windows of the `cabin` and `limo` sets.
//
// g.vars.drive = {
//   speed,            metres per second (0 = parked)
//   road,             'city' | 'freeway' | 'country' | 'coast' | 'suburb'
//   traffic,          0..2, how busy the road is (default 1)
//   follow,           a vehicle model that tails the car, e.g. 'beetle'; followGap metres behind (default 16)
//   lane,             sideways offset of the car in metres (+ right); sway 0..2 scales the ride's motion
//   lights,           0..2 strength of passing light on the faces at night
//   siren,            true flashes red and blue through the cabin
// }
// Automatic conversation shots are moved to framings that suit a car.
import { Scenery, K, sceneryLight, sceneryMaterial, sparkMaterial } from '../../../gfx/scenery.js';
import { buildTrees, rng } from '../../../gfx/flora.js';
import { actorLight } from '../../../cast/actor.js';

const SEG = 240, NSEG = 3;
const ROADS = {
  city: { speed: 13, lanes: [3.7], oncoming: [-3.9, -7.6], lamps: 40, traffic: 10, ground: 'tarmac', lamp: '#ffb060' },
  freeway: { speed: 27, lanes: [-7.4, -3.7, 3.7, 7.4], oncoming: [-15, -18.7, -22.4], lamps: 60, traffic: 16, ground: 'tarmac', lamp: '#ffa850' },
  country: { speed: 20, lanes: [], oncoming: [-3.6], lamps: 0, traffic: 3, ground: 'drygrass', lamp: '#8090c0' },
  coast: { speed: 20, lanes: [3.7], oncoming: [-4.2, -7.9], lamps: 0, traffic: 6, ground: 'sand', lamp: '#ffb060' },
  suburb: { speed: 12, lanes: [], oncoming: [-4.5], lamps: 60, traffic: 4, ground: 'lawn', lamp: '#ffb870' },
};

// ---------------------------------------------------------------- roadside
function strip(S, x0, x1, y, c, k = K.PLAIN) { const n = Math.ceil((x1 - x0) / 150); for (let i = 0; i < n; i++) for (let z = 0; z < SEG; z += 20) S.flat(x0 + (x1 - x0) * i / n, z, x0 + (x1 - x0) * (i + 1) / n, z + 20, y, c, k); }
function dashes(S, x, c = '#d8d8d0', on = 3, every = 12, w = 0.13) { for (let z = 0; z < SEG; z += every) S.flat(x - w / 2, z, x + w / 2, z + on, 0.02, c, K.PLAIN); }
function line(S, x, c = '#d8d8d0', w = 0.13) { strip(S, x - w / 2, x + w / 2, 0.02, c); }
function dbl(S, x) { line(S, x - 0.14, '#d8a020', 0.11); line(S, x + 0.14, '#d8a020', 0.11); }
function kerb(S, x, dir, w = 4) { const a = Math.min(x, x + dir * w), b = Math.max(x, x + dir * w); strip(S, a, b, 0.15, '#8a847a', K.GROUND); for (let z = 0; z < SEG; z += 20) S.quad([x, 0, z], [x, 0, z + 20], [x, 0.15, z + 20], [x, 0.15, z], '#b8b4aa'); }

function segment(road, seed, low) {
  const S = new Scenery(seed), R = S.R, trees = [];
  const tree = (k, x, z, s = 1) => trees.push([k, x, 0, z, s, R() * 6]);
  const each = (step, fn, j = 0) => { for (let z = step / 2; z < SEG; z += step) fn(z + S.rnd(-j, j)); };
  if (road === 'city') {
    strip(S, -12, 8, 0, '#3c3a38', K.GROUND); dbl(S, -1.95); dashes(S, 1.85); dashes(S, -5.75);
    kerb(S, 8, 1, 4); kerb(S, -12, -1, 4); strip(S, -400, -16, 0.1, '#5c5852', K.GROUND); strip(S, 12, 400, 0.1, '#5c5852', K.GROUND);
    for (const [x, d, ry] of [[12, 1, -Math.PI / 2], [-16, -1, Math.PI / 2]]) {
      for (let z = 0; z < SEG - 8;) {
        const w = Math.min(S.rnd(10, 24), SEG - z), t = R();
        if (t < 0.62) S.shop(x + d * 8, 0.1, z + w / 2, ry, w - 0.4, 14, R() < 0.3 ? 8 : 4.6);
        else if (t < 0.85) S.flats(x + d * 10, 0.1, z + w / 2, ry, w - 2, 14, 2 + ((R() * 3) | 0));
        else S.billboard(x + d * 8, 0, z + w / 2, 0.4 * d);
        z += w + (R() < 0.25 ? 10 : 0);
      }
      each(40, z => S.lamp(x - d * 3.4, 0.15, z, ry));
      let prev = null; each(30, z => { const p = [x - d * 3, 10.2, z]; S.pole(p[0], 0.15, z, 0); if (prev) for (const o of [-1.1, 1.1]) S.wire([prev[0] + o, prev[1], prev[2]], [p[0] + o, p[1], p[2]]); prev = p; });
      each(low ? 40 : 20, z => tree(R() < 0.8 ? 'fanpalm' : 'ficus', x - d * 2.8, z + 7, S.rnd(0.8, 1.1)), 2);
      each(9, z => { if (R() < 0.55) S.car(x - d * 5.2, 0, z, d > 0 ? Math.PI : 0); });
      each(60, z => S.box(x + d * 60, 0, z, 30, S.rnd(10, 40), 30, '#8a847a', K.HOUSE));
    }
  } else if (road === 'freeway') {
    strip(S, -27, 12, 0, '#403e3b', K.GROUND); strip(S, -600, -27, -0.3, '#6a6250', K.GROUND); strip(S, 12, 600, -0.3, '#6a6250', K.GROUND);
    for (const x of [-5.55, -1.85, 1.85, 5.55, -16.85, -20.55]) dashes(S, x, '#d8d8d0', 3.5, 12, 0.15);
    line(S, 9.3); line(S, -9.3, '#d8a020'); line(S, -13, '#d8a020'); line(S, -24.5);
    S.box(-11.15, 0, SEG / 2, 0.6, 0.9, SEG, '#a8a49c', K.WALL, '#b0aca4');
    S.box(13, -0.3, SEG / 2, 0.4, 3.6, SEG, '#a89c88', K.WALL, '#b0aca4'); S.box(-28, -0.3, SEG / 2, 0.4, 3.6, SEG, '#a89c88', K.WALL, '#b0aca4');
    each(60, z => { S.lamp(-11.15, 0.9, z, Math.PI / 2, 11); S.lamp(-11.15, 0.9, z, -Math.PI / 2, 11); });
    if (seed % 2) { // overpass
      const z = 120; S.box(-8, 6, z, 60, 1.6, 14, '#a8a49a', K.WALL, '#666'); S.box(-11.15, 0, z, 1.2, 6, 10, '#9a968e', K.WALL, null);
      for (const x of [-30, 15]) S.box(x, -0.3, z, 4, 6.5, 14, '#9a968e', K.WALL, null);
    } else { // sign gantry
      const z = 100; S.box(0, 7, z, 22, 0.5, 0.5, '#7a7e80', K.PLAIN); S.box(11, 0, z, 0.5, 7.5, 0.5, '#7a7e80', K.PLAIN); S.box(-11, 0, z, 0.5, 7.5, 0.5, '#7a7e80', K.PLAIN);
      for (const x of [-4, 4]) { S.box(x, 6.2, z, 6.5, 2.8, 0.2, '#1e6a40', K.PLAIN); for (let i = 0; i < 3; i++) S.quad([x - 2.6, 6.7 + i * 0.7, z + 0.12], [x + S.rnd(0.5, 2.6), 6.7 + i * 0.7, z + 0.12], [x + 1.5, 7.05 + i * 0.7, z + 0.12], [x - 2.6, 7.05 + i * 0.7, z + 0.12], '#c8c8c0', K.SIGN); }
    }
    each(low ? 24 : 12, z => { tree(R() < 0.6 ? 'fanpalm' : 'eucalyptus', S.rnd(18, 40), z, S.rnd(0.9, 1.3)); tree('fanpalm', -S.rnd(34, 60), z + 5, S.rnd(0.9, 1.3)); }, 4);
    each(30, z => { S.house(S.rnd(50, 90), -0.3, z, -1.57); S.house(-S.rnd(60, 110), -0.3, z, 1.57); if (R() < 0.3) S.flats(S.rnd(100, 160), 0, z, 0, 24, 18, 5); });
    if (R() < 0.7) S.billboard(24, 0, 60, -0.3);
  } else if (road === 'country') {
    strip(S, -5.8, 2.2, 0, '#3c3a38', K.GROUND); dbl(S, -1.8); line(S, 1.8); line(S, -5.4);
    strip(S, 2.2, 4.5, -0.02, '#7a6a54', K.GROUND); strip(S, -8, -5.8, -0.02, '#7a6a54', K.GROUND);
    strip(S, 4.5, 800, -0.1, '#7a6a48', K.GROUND); strip(S, -800, -8, -0.1, '#7a6a48', K.GROUND);
    for (let z = 0; z < SEG; z += 4) for (const x of [5, -8.6]) { S.box(x, 0, z, 0.12, 1.2, 0.12, '#6a5a48', K.PLAIN, null); if (z % 8 === 0) { S.box(x, 0.6, z + 4, 0.05, 0.1, 8, '#8a7a64', K.PLAIN); S.box(x, 1.0, z + 4, 0.05, 0.1, 8, '#8a7a64', K.PLAIN); } }
    each(30, z => { S.box(3.2, 0, z, 0.1, 1, 0.1, '#d8d8d0', K.PLAIN); S.box(3.2, 0.85, z + 0.06, 0.08, 0.1, 0.02, '#ffb040', K.GLOW, null); });
    let prev = null; each(48, z => { const p = [9, 10.2, z]; S.pole(9, 0, z, 0); if (prev) for (const o of [-1.1, 0, 1.1]) S.wire([prev[0] + o, 10.2, prev[2]], [9 + o, 10.2, z], 1.2); prev = p; });
    for (let i = 0; i < (low ? 30 : 70); i++) { const d = R() < 0.5 ? 1 : -1, x = d > 0 ? S.rnd(6, 60) : -S.rnd(10, 60); tree(R() < 0.85 ? 'scrub' : 'yucca', x, R() * SEG, S.rnd(0.8, 1.8)); }
    for (let i = 0; i < 8; i++) tree(R() < 0.5 ? 'oak' : 'eucalyptus', (R() < 0.5 ? 1 : -1) * S.rnd(20, 80), R() * SEG, S.rnd(0.9, 1.4));
    for (let i = 0; i < 5; i++) S.blob((R() < 0.5 ? 1 : -1) * S.rnd(120, 300), -10, R() * SEG, S.rnd(60, 120), S.rnd(25, 50), '#6a5c40', 8);
  } else if (road === 'coast') {
    strip(S, -10.5, 6.5, 0, '#3e3c3a', K.GROUND); dbl(S, -2.1); dashes(S, 1.85); dashes(S, -6.05); line(S, 5.6); line(S, -9.8);
    for (let z = 0; z < SEG; z += 20) {
      S.quad([-10.5, 0, z], [-10.5, 0, z + 20], [-40, -5, z + 20], [-40, -5, z], '#b8a480', K.SAND);
      S.quad([-40, -5, z + 20], [-1500, -5, z + 20], [-1500, -5, z], [-40, -5, z], '#1e4a58', K.SEA, [0, 0, 0, 1400, 20, 1400, 20, 0]);
      S.quad([6.5, 0, z + 20], [6.5, 0, z], [14, 0, z], [14, 0, z + 20], '#8a7a58', K.GROUND);
      const h0 = 30 + 12 * Math.sin(z / SEG * 6.283), h1 = 30 + 12 * Math.sin((z + 20) / SEG * 6.283);
      S.quad([14, 0, z + 20], [14, 0, z], [60, h0, z], [60, h1, z + 20], '#8a7450', K.HILL, [0, 0, 1, 0, 1, 40, 0, 40]);
      S.quad([60, h1, z + 20], [60, h0, z], [200, h0 * 2.5, z], [200, h1 * 2.5, z + 20], '#7a6a48', K.HILL, [0, 40, 1, 40, 1, 90, 0, 90]);
    }
    S.box(-11, 0.55, SEG / 2, 0.08, 0.3, SEG, '#a0a4a4', K.PLAIN); each(4, z => S.box(-11.1, -0.3, z, 0.15, 1, 0.15, '#6a5a48', K.PLAIN, null));
    for (let i = 0; i < (low ? 15 : 40); i++) tree(R() < 0.8 ? 'scrub' : 'agave', S.rnd(9, 14), R() * SEG, S.rnd(0.8, 1.6));
    each(40, z => tree('fanpalm', -13, z, S.rnd(0.8, 1.1)), 8);
    let prev = null; each(48, z => { const p = [8.5, 10.2, z]; S.pole(8.5, 0, z, 0); if (prev) S.wire(prev, p, 1); prev = p; });
  } else { // suburb
    strip(S, -10, 5.5, 0, '#403e3b', K.GROUND); dashes(S, -2.25, '#d8a020');
    kerb(S, 5.5, 1, 3); kerb(S, -10, -1, 3); strip(S, 8.5, 500, 0.12, '#5e6a3a', K.GROUND); strip(S, -500, -13, 0.12, '#5e6a3a', K.GROUND);
    for (const [x, d, ry] of [[8.5, 1, -Math.PI / 2], [-13, -1, Math.PI / 2]]) {
      each(20, z => {
        S.house(x + d * 11, 0.12, z, ry, 12, 9); S.flat(Math.min(x, x + d * 7), z + 3, Math.max(x, x + d * 7), z + 6.5, 0.15, '#a8a296', K.PLAIN);
        if (R() < 0.4) S.car(x + d * 4, 0.15, z + 4.7, ry);
        if (R() < 0.35) S.car(x - d * 4.2, 0, z - 3, d > 0 ? Math.PI : 0);
        tree(S.pick(['fanpalm', 'fanpalm', 'ficus', 'jacaranda', 'palm']), x + d * 1, z - 6, S.rnd(0.7, 1.05));
        if (!low) tree(S.pick(['hedge', 'oleander', 'birdofparadise', 'bush']), x + d * 5.5, z - 2, 1);
        S.tree(x + d * 30, 0, z, 1.6);
      });
      if (d > 0) each(60, z => S.lamp(x - 2.6, 0.15, z, ry));
    }
  }
  return { S, trees };
}

// Wide ground is laid in tiles: one vast quad would bend where the far distance is squeezed.
function field(S, x0, z0, x1, z1, y, c, k, n = 12) {
  const at = (a, b, i) => a + (b - a) * (0.5 + 0.5 * Math.sign(i / n * 2 - 1) * Math.abs(i / n * 2 - 1) ** 2.2);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) S.flat(at(x0, x1, i), at(z0, z1, j), at(x0, x1, i + 1), at(z0, z1, j + 1), y, c, k);
}
function horizon(road) {
  const S = new Scenery(99), far = 1500;
  if (road === 'coast') { for (let i = 0; i < 8; i++) for (let j = 0; j < 12; j++) { const a = 40 + i * i * 45, b = 40 + (i + 1) ** 2 * 45, z = -1500 + j * 250; S.quad([-a, -5.1, z + 250], [-b, -5.1, z + 250], [-b, -5.1, z], [-a, -5.1, z], '#1e4a58', K.SEA, [0, a - 40, 0, b - 40, 250, b - 40, 250, a - 40]); }
    field(S, -40, -3000, 3000, 3000, -6, '#7a6a50', K.GROUND); S.hills(0, -5, 0, 500, 1100, 220, '#8a7450', a => Math.max(0, Math.cos(a) + 0.2), 96, 6, 3); return S; }
  const town = road === 'city' || road === 'freeway' || road === 'suburb';
  field(S, -3000, -3000, 3000, 3000, -0.8, town ? '#ffffff' : '#6a5c40', town ? K.CITY : K.GROUND);
  S.hills(0, 0, 0, road === 'country' ? 350 : 900, far, road === 'country' ? 120 : 200, '#8a7656', a => (road === 'country' ? 0.8 : 0.3 + 0.7 * Math.max(0, -Math.sin(a))), 96, 6, 5);
  if (road === 'city' || road === 'freeway') S.skyline(250, 0, -900, 14, 150, 200);
  return S;
}

// Other traffic, nose toward +Z.
export function traffic(S, i) {
  const c = ['#7a2420', '#c8c4b8', '#2a3a5a', '#5a5e60', '#a89878', '#2e4a3c'][i], van = i === 4, L = van ? 2.5 : 2.3, w = 0.92;
  const dark = S.C.clone().set(c).multiplyScalar(0.7), g = '#161b20';
  S.box(0, 0.28, 0, w * 2, 0.6, L * 2, c, K.PLAIN, c); S.box(0, 0.22, 0, w * 2 + 0.04, 0.16, L * 2 + 0.1, '#2a2a2a', K.PLAIN, null);
  S.box(0, 0.4, L + 0.03, w * 2, 0.12, 0.08, '#9a9a9a', K.PLAIN); S.box(0, 0.4, -L - 0.03, w * 2, 0.12, 0.08, '#9a9a9a', K.PLAIN);
  for (const z of [-1.45, 1.45]) for (const s of [-1, 1]) S.box(s * 0.82, 0, z, 0.26, 0.62, 0.62, '#121212', K.PLAIN, null);
  const y0 = 0.88, y1 = van ? 1.95 : 1.38, a = van ? 1.5 : 0.8, b = van ? -2.4 : -1.4, a1 = van ? 1.0 : 0.2, b1 = van ? -2.35 : -0.95, w0 = 0.84, w1 = van ? 0.82 : 0.68, side = van ? c : g;
  S.quad([-w0, y0, a], [w0, y0, a], [w1, y1, a1], [-w1, y1, a1], g); S.quad([w0, y0, b], [-w0, y0, b], [-w1, y1, b1], [w1, y1, b1], g);
  for (const s of [-1, 1]) { S.quad([s * w0, y0, a], [s * w0, y0, b], [s * w1, y1, b1], [s * w1, y1, a1], side); S.quad([s * (w0 + 0.01), y0, -0.25], [s * (w0 + 0.01), y0, -0.4], [s * (w1 + 0.01), y1, -0.4], [s * (w1 + 0.01), y1, -0.25], dark); }
  S.flat(-w1, b1, w1, a1, y1, c, K.PLAIN);
  for (const s of [-0.62, 0.62]) {
    S.box(s, 0.62, -L - 0.02, 0.45, 0.16, 0.05, '#c01008', K.GLOW, null); S.box(s, 0.62, L + 0.02, 0.4, 0.16, 0.05, '#fff0d0', K.GLOW, null);
    S.spark(s, 0.7, -L - 0.15, '#ff2010', 1.6, 1); S.spark(s, 0.7, L + 0.15, '#fff0d0', 2.6, 1.2);
  }
}

// ---------------------------------------------------------------- the module
export default function (S, g) {
  const { THREE, carMesh, loadProps } = S.kit, V = S.v, X = g.x.drive || {};
  const low = V.q.mat <= 1, R = rng(17);
  const world = new THREE.Group(); world.position.y = X.ground ?? -0.3;
  let mat, smat, cur = null, built = {}, dist = 0, speed = 0, look = null, light, tail = null, tailLoad = null, tailFor = null, t = 0, seen = null;
  const treeMats = [];
  const stream = { at: [0, 0, 0], still: null }; // tells the renderer that the world outside flows past
  const rides = o => { o.traverse(c => { c.userData.velocity = false; if (c.isPoints) c.userData.reactive = false; }); return o; };
  const key = V.addLight([0, 1, -1], '#ffb060', 0, 5, 'fill'), key2 = V.addLight([0, 1, 0], '#ffb060', 0, 5, 'fill'), dashL = V.addLight([0, 0.8, -1], '#ffc890', 0, 4, 'fill');
  key.sweep = key2.sweep = true; dashL.quiet = true; // passing light motivates the shot light a little; the dash fill does not
  const D = () => g.vars.drive || {};
  const treeCol = l => l.amb.clone().add(l.sunC.clone().multiplyScalar(0.4));

  async function foliage(trees) {
    const f = await buildTrees(V, { trees, bounds: [-60, -10, 60, SEG + 10] }, { season: 'summer' });
    f.grp.traverse(o => {
      if (!o.isInstancedMesh) return;
      o.castShadow = o.receiveShadow = false;
      let e = treeMats.find(q => q.src === o.material);
      if (!e) {
        const bm = new THREE.MeshBasicMaterial({ map: o.material.map, alphaTest: o.material.alphaTest, side: THREE.DoubleSide, vertexColors: true, fog: false });
        bm.onBeforeCompile = s => {
          Object.assign(s.uniforms, { uHaze: mat.uniforms.uHaze, uFogD: mat.uniforms.uFogD, uBeam: mat.uniforms.uBeam });
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bake; varying vec3 vP;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= 0.4 + 0.8 * bake.x;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHaze; uniform float uFogD; uniform vec4 uBeam; varying vec3 vP;')
            .replace('#include <alphatest_fragment>', 'float vD = length(vP - cameraPosition); diffuseColor.a *= 1.0 + clamp(vD / 60.0, 0.0, 1.5);\n#include <alphatest_fragment>')
            .replace('#include <opaque_fragment>', `{ float ah = -vP.z; float cone = smoothstep(1.0, 6.0, ah) * (1.0 - smoothstep(0.2, 0.6, abs(vP.x) / max(ah, 1.0))) * (1.0 - smoothstep(1.0, 4.0, vP.y));
              outgoingLight += diffuseColor.rgb * vec3(1.0, 0.9, 0.7) * cone * uBeam.w * 40.0 / (30.0 + ah * ah * 0.12); }
              outgoingLight = mix(outgoingLight, uHaze, min(0.9, 1.0 - exp(-vD / uFogD)));\n#include <opaque_fragment>`);
        };
        bm.customProgramCacheKey = () => 'drive-tree'; bm.color.copy(treeCol(light)); treeMats.push(e = { src: o.material, bm });
      }
      o.material = e.bm;
    });
    return f.grp;
  }
  // A real vehicle out on the road is lit like the scenery around it.
  const own = [];
  function outside(o) {
    const k = light.amb.clone().multiplyScalar(1.6).add(light.sunC.clone().multiplyScalar(0.45));
    o.traverse(m => {
      if (!m.isMesh) return; const src = m.material, lamp = m.userData.m === 'headlamp';
      const bm = new THREE.MeshBasicMaterial({ map: src.map || null, vertexColors: true, color: lamp ? src.color : k, fog: false });
      if (!lamp) { bm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= 0.55 + 0.6 * max(normal.y, 0.0) + 0.15 * normal.x;'); }; bm.customProgramCacheKey = () => 'drive-car'; }
      own.push(bm); m.material = bm; m.castShadow = false;
    });
    return o;
  }
  const group = sc => { const o = new THREE.Group(); const m = sc.mesh(mat); m.frustumCulled = false; o.add(m); const sp = sc.sparks(smat); if (sp) o.add(sp); return o; };

  async function build(road) {
    if (built[road]) return built[road];
    const cfg = ROADS[road], root = new THREE.Group(), segs = [], cars = [];
    const B = built[road] = { root, segs, cars, cfg, road, ready: false };
    root.add(group(horizon(road)));
    const kinds = [];
    for (let i = 0; i < 2; i++) { const { S: sc, trees } = segment(road, 11 + i + road.length, low); const o = group(sc); if (trees.length) o.add(await foliage(trees)); kinds.push(o); }
    for (let i = 0; i < NSEG; i++) { const o = rides(i < 2 ? kinds[i] : kinds[0].clone()); root.add(o); segs.push(o); }
    const protos = [0, 1, 2, 3, 4, 5].map(i => { const sc = new Scenery(40 + i * 7); traffic(sc, i); return group(sc); });
    for (let i = 0; i < cfg.traffic * 2; i++) {
      const on = i % 2 === 0 || !cfg.lanes.length, lanes = on ? cfg.oncoming : cfg.lanes, x = lanes[(R() * lanes.length) | 0];
      const o = protos[(i * 5 + 1) % 6].clone();
      o.rotation.y = on ? 0 : Math.PI; o.position.set(x, 0, -300 + R() * 500); root.add(o);
      cars.push({ o, on, v: on ? 1 : 0.75 + R() * 0.5, i, ph: R() * 10 });
    }
    // keep cars in one lane apart
    cars.forEach((c, i) => { c.o.position.z = -320 + ((i * 0.618) % 1) * 520; });
    B.ready = true; world.add(root); root.visible = false; return B;
  }

  function relight() {
    look = V.look; light = sceneryLight(V.look, V.sunDir, V.lookName);
    mat.userData.light(light); smat.uniforms.uNight.value = light.night;
    for (const e of treeMats) e.bm.color.copy(treeCol(light));
    const night = !!V.look.night;
    mat.uniforms.uBeam.value.set(0, 0.6, -2, night ? 1 : light.night ? 0.4 : 0);
    // faces in a car need their own fill
    if (night) { actorLight.uFill.value.setRGB(0.03, 0.035, 0.05); actorLight.uRim.value.setRGB(0.1, 0.11, 0.16); }
    else { actorLight.uFill.value.setRGB(0.1, 0.1, 0.1); actorLight.uRim.value.setRGB(0.1, 0.1, 0.1); }
    if (V.post) { V.post.u.uHaze.value = 0; V.post.u.uVol.value = 0; }
    if (!V.opts.ins && !g.sc.inside) { // our own balance for a glass cabin
      const G = S.kit.G;
      if (night) { G.uBake.value.setRGB(0.25, 0.3, 0.5).multiplyScalar(0.7); G.uBake2.value.setRGB(1, 0.7, 0.45).multiplyScalar(0.25); V.sun.intensity = 0.2; }
      else if (light.night) { G.uBake.value.setRGB(0.7, 0.6, 0.7).multiplyScalar(1.6); G.uBake2.value.setRGB(1, 0.7, 0.45).multiplyScalar(0.5); }
      else { G.uBake.value.setRGB(0.95, 0.95, 1).multiplyScalar(2.4); G.uBake2.value.setRGB(1, 0.9, 0.8).multiplyScalar(0.5); V.sun.intensity = V.look.sunI * (V.q.shadow ? 1.0 : 0.25); V.exposure = (V.look.exp || 1) * 1.05 * (V.opts.exp || 1); }
      G.uSunCol.value.setRGB(...V.look.sunCol).multiplyScalar(V.sun.intensity);
    }
  }

  function body() {
    if (!X.body) return;
    const other = (X.bodies || []).some(b => g.tags.has(b));
    if (other) g.tags.delete(X.body); else g.tags.add(X.body);
    for (const o of V.set.tagged[X.body] || []) o.visible = !other;
  }

  // Framings for the automatic camera.
  function reframe(s) {
    const C = g.x.cams || {}, pick = c => { s.pos.set(...c.pos); s.at.set(...c.at); s.fov = c.fov; s.drift = 0; };
    if (X.frame === 'limo') {
      const who = s.who; if (!who) return pick(C.front);
      const h = S.headOf(who), fwd = Math.cos(who.ry) < 0 ? 1 : -1; // 1: sits at the back looking forward
      const close = s.fov <= 31;
      s.pos.set(-h.x * 0.3 + 0.1, h.y + 0.05, h.z - fwd * (close ? 1.5 : 1.9)); s.at.set(h.x, h.y - 0.15, h.z); s.fov = close ? 30 : 36; s.drift = 0; return;
    }
    const who = s.who;
    if (!who || s.kind === 'wide') {
      const rear = Object.values(g.cast).filter(a => !a.hidden && a.z > 0.3).length, front = Object.values(g.cast).filter(a => !a.hidden && a.z <= 0.3).length;
      return pick(rear && (!front || g.me.z > 0.3) ? C.rear : C.front);
    }
    const h = S.headOf(who), close = s.fov <= 31, side = h.x < 0 ? -1 : 1;
    if (who.z > 0.3) { const caged = g.tags.has('squad') || g.tags.has('taxi'); s.pos.set(-side * 0.2, h.y + 0.06, caged ? 0.24 : who.z - 1.2); s.at.set(h.x, h.y - 0.1, h.z); s.fov = caged ? (close ? 55 : 65) : close ? 34 : 42; }
    else { s.pos.set(-side * 0.12 + h.x * 0.5, h.y + 0.02, -2.0); s.at.set(h.x, h.y - 0.1, h.z); s.fov = close ? 20 : 27; }
    s.drift = 0;
  }

  return {
    async load() {
      body();
      light = sceneryLight(V.look, V.sunDir, V.lookName);
      mat = await sceneryMaterial(light, { ground: 'tarmac', gain: 0.85, fog: 1.4 }); smat = sparkMaterial(light, (V.H || 720) * 1.1);
      S.add(world); relight();
      const box = new THREE.Box3(); V.world.updateMatrixWorld(true);
      V.world.traverse(o => { if (o.isMesh && o.userData.own && !o.isInstancedMesh && !o.material.isShaderMaterial) { o.geometry.boundingBox || o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (b.max.x - b.min.x < 6 && b.max.z - b.min.z < 14) box.union(b); } });
      if (box.isEmpty()) box.set(new THREE.Vector3(-1.1, -0.2, -3), new THREE.Vector3(1.1, 2, 3));
      box.expandByScalar(0.05); stream.still = [box.min.x, Math.max(box.min.y, world.position.y + 0.05), box.min.z, box.max.x, box.max.y, box.max.z];
      V.flow = stream;
      const d = D(); cur = await build(ROADS[d.road] ? d.road : X.road || 'city'); cur.root.visible = true; speed = d.speed ?? cur.cfg.speed;
      this.update(0);
      if (d.follow) { await tailLoad; this.update(0); }
    },
    update(dt) {
      body(); t += dt;
      if (V.look !== look) relight();
      const d = D(), want = ROADS[d.road] ? d.road : cur.road;
      if (want !== cur.road) { if (built[want]?.ready) { cur.root.visible = false; cur = built[want]; cur.root.visible = true; } else if (!built[want]) build(want); }
      const cfg = cur.cfg, target = d.speed ?? cfg.speed;
      speed += (target - speed) * (dt ? 1 - Math.exp(-dt * 3) : 1); dist += speed * dt;
      world.position.x = -(d.lane || 0); stream.at[0] = world.position.x; stream.at[2] = dist;
      cur.segs.forEach((o, i) => { o.position.z = ((dist + i * SEG) % (SEG * NSEG)) - SEG * (NSEG - 1); });
      const busy = d.traffic ?? 1, n = Math.round(cfg.traffic * busy * (low ? 0.6 : 1)), flow = cfg.speed;
      for (const c of cur.cars) {
        c.o.visible = c.i < n; if (!c.o.visible) continue;
        const rel = c.on ? speed + flow : speed - flow * c.v; c.o.position.z += rel * dt;
        if (c.o.position.z > 200) c.o.position.z -= 520; else if (c.o.position.z < -320) c.o.position.z += 520;
      }
      // someone on our tail
      if ((d.follow || null) !== tailFor) {
        tailFor = d.follow || null; if (tail) { world.remove(tail); tail = null; }
        if (tailFor) { const f = tailFor; tailLoad = loadProps([f]).then(() => { if (tailFor === f) { tail = outside(carMesh(f, !!light.night)); tail.rotation.y = Math.PI; world.add(tail); } }); }
      }
      if (tail) tail.position.set(0.6 + Math.sin(t * 0.4) * 0.3, 0, (d.followGap || 16) + Math.sin(t * 0.3) * 1.5);

      // light sweeping through the cabin
      const night = light.night, k = (d.lights ?? 1) * night;
      mat.uniforms.uPool.value.set(cur.road === 'freeway' ? -11 : cur.road === 'city' ? -2 : 0, cfg.lamps, cfg.lamps / 2);
      if (d.siren) { const ph = Math.floor(t * 5) % 2; key.c = ph ? '#ff2010' : '#2040ff'; key.p = [ph ? -1.5 : 1.5, 1.4, 0.5]; key.i = 0.5; key2.i = 0; }
      else if (k > 0) {
        const gap = cfg.lamps || 90, ph = ((dist + gap / 2) % gap) / gap - 0.5, z = ph * gap;
        const near = Math.exp(-(z * z) / 60);
        key.c = cfg.lamp; key.p = [cur.road === 'freeway' ? -1.6 : 1.4, 2.2, Math.max(-4, Math.min(4, z * 0.4))]; key.i = (cfg.lamps ? 0.55 : 0.12) * near * k; key.r = 6;
        let best = 0, bz = 0; for (const c of cur.cars) if (c.on && c.o.visible) { const q = Math.exp(-((c.o.position.z + 6) ** 2) / 50); if (q > best) { best = q; bz = c.o.position.z; } }
        key2.c = '#dfe8ff'; key2.p = [-1.8, 1.0, Math.max(-3, Math.min(2, bz * 0.3))]; key2.i = best * 0.35 * k;
      } else key.i = key2.i = 0;
      dashL.c = night > 0.5 ? (cur.road === 'country' ? '#8aa0e0' : '#ffc8a0') : '#fff4e8'; dashL.p = X.fill || (g.tags.has('squad') || g.tags.has('taxi') ? [0, 1.25, 0.3] : [0.2, 1.15, -1.5]); dashL.i = (night > 0.5 ? 0.09 : 0.08) * (d.fill ?? 1); dashL.r = 4;

      if (S.shot && S.shot !== seen) { seen = S.shot; reframe(S.shot); S.snap = true; }
      if (!S.shot) seen = null;
    },
    after() {
      const d = D(), a = Math.min(1, speed / 20) * (d.sway ?? 1) * (S.opts.motion ?? 1);
      if (a > 0.01) {
        const c = V.cam; c.position.y += (Math.sin(t * 9.1) * 0.002 + Math.sin(t * 2.3) * 0.004 + Math.sin(t * 13.7) * 0.001) * a; c.position.x += Math.sin(t * 1.3) * 0.004 * a;
        c.rotateZ(Math.sin(t * 1.7) * 0.003 * a); c.updateMatrixWorld();
      }
    },
    dispose() {
      tailFor = null; if (V.flow === stream) V.flow = null;
      world.traverse(o => { if (o.userData.own && o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
      mat?.dispose(); smat?.dispose(); for (const e of treeMats) e.bm.dispose(); for (const m of own) m.dispose();
      world.removeFromParent();
    },
  };
}
