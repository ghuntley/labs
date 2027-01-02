import { bareFx, THREE, load, take, own, group, canvasTex, cached, rng, light, stage, envFrom, bare, Puffs, Chips, Decals, rockGeo, haze, glow, shaft, mergeGeometries, rig, occluder, batch, disposeTree, texture } from './kit.js';
import { crowd as budget, shadowProxy } from './budget.js';
import { TUNE } from '../tuning.js';
import { floorMirror } from './mirror.js';
import { makeCity } from './city.js';
import { held, preload } from './models.js';
import { LOBBY as L, AIR } from '../layout.js';
import { GX, GZ, PITCH } from '../city.js';

const signs = () => cached('lobby-signs', () => {
  let atlas;
  const rows = [
    ['MERIDIAN FEDERAL CENTRE', '#d8dcd0', '600 54px Georgia, serif'], ['SECURITY', '#e0e4dc', '700 70px Arial'], ['EXIT', '#50ff90', '700 90px Arial', '#062a14'], ['', '#fff', ''],
    ['LEVELS 2 – 14   RECORDS', '#c8ccc4', '500 52px Arial'], ['LEVELS 15 – 28   ADMINISTRATION', '#c8ccc4', '500 52px Arial'], ['LEVELS 29 – 38   OPERATIONS', '#c8ccc4', '500 52px Arial'], ['LEVELS 39 – 41   RESTRICTED', '#e0a080', '500 52px Arial'],
    ['LIFTS 2–20', '#15181a', '700 80px Arial'], ['LIFTS 21–41', '#15181a', '700 80px Arial'],
  ];
  atlas = canvasTex(1024, 1024, x => {
    rows.forEach(([t, c, f, bg], i) => {
      const X = (i % 2) * 512, Y = (i >> 1) * 128;
      if (bg) { x.fillStyle = bg; x.fillRect(X, Y, 512, 128); }
      if (!t) return; x.fillStyle = c; x.font = f; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, X + 256, Y + 66, 480);
    });
  });
  atlas.flipY = false; return atlas;
});
const monitors = () => cached('lobby-monitors', () => {
  let mon;
  const r = rng(8);
  mon = canvasTex(512, 512, x => {
    x.fillStyle = '#d8e0e8'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) { x.fillStyle = ['rgba(30,60,200,.5)', 'rgba(240,130,20,.5)', 'rgba(40,160,60,.5)'][i % 3]; x.fillRect(30 + r() * 180, 60 + r() * 120, 20 + r() * 50, 8 + r() * 20); }
    x.fillStyle = '#102018'; x.fillRect(256, 0, 256, 256);
    for (let i = 0; i < 4; i++) { x.fillStyle = `rgb(${60 + i * 15},${90 + i * 10},80)`; x.fillRect(262 + (i % 2) * 126, 6 + (i >> 1) * 126, 118, 118); x.fillStyle = '#203028'; x.fillRect(300 + (i % 2) * 126, 40 + (i >> 1) * 126, 30, 70); }
  });
  mon.flipY = false; return mon;
});

// Broken concrete just behind the cladding. The modelled core sits deeper and was baked in shadow,
// so bites in the granite would otherwise open onto a black void.
function pillarCore(seg) {
  const h = L.pillarS / 2 - 0.075, H = 3.3, box = new THREE.BoxGeometry(h * 2, H, h * 2, seg, seg * 3, seg).translate(0, H / 2, 0);
  // Only the four sides are ever seen.
  const side = seg * seg * 3 * 6, geo = box; geo.setIndex([...box.index.array.slice(0, side * 2), ...box.index.array.slice(side * 2 + seg * seg * 12)]); geo.clearGroups();
  const p = geo.attributes.position, uv = geo.attributes.uv, r = rng(17), bump = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!bump.has(k)) bump.set(k, (r() - 0.5) * 0.07);
    const edge = Math.min(Math.abs(x), Math.abs(z)) / h, s = 1 + bump.get(k) - 0.06 * edge ** 6;
    p.setXYZ(i, x * s, y, z * s); uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * 3.3);
  }
  geo.computeVertexNormals(); return geo;
}

export async function build({ R, root, q, g, V }) {
  const [M] = await Promise.all([load(R, 'lobby'), preload(R)]), r = rng(31), B = L.bank;
  M.root.traverse(o => { if (!o.isMesh) return; if (o.material.name === 'tx_signs') { o.material.map = o.material.emissiveMap = signs(); o.material.needsUpdate = true; } if (o.material.name === 'tx_screens') { o.material.map = monitors(); o.material.needsUpdate = true; } });
  for (const n of ['static', 'floor', 'roof', 'outside']) if (M.parts[n]?.parent) root.add(M.parts[n]);
  const lo = q.detail < 2, lean = q.detail < 3, twins = lean && !lo;

  const env = bare(R) ? envFrom(R, 'lobby', ({ panel, shell }) => {
    shell(0x2c3430, 0.9); panel(20, 8, [0, 8, 18], 0xf0f4e0, 1.6); panel(30, 30, [0, -8, 0], 0x2a3430, 1);
    for (const s of [-1, 1]) panel(1.5, 36, [s * 6, 12, 0], 0xd0f0e0, 3, [s * 6, 0, 0.01]);
    panel(6, 3, [0, 6, -18], 0xa0c0c0, 2);
  }) : null;
  const S = stage(R, root, { env, envK: 0.8, hemi: 0.6, sky: 0xc8dcd4, ground: 0x3a443e, bg: 0xc8d4c0, fog: [0x5a6a62, 0.012],
    sun: { dir: [0.35, 0.8, 0.5], k: 0.9, color: 0xf0f4e4, at: [0, 0, -4], ext: 26 } });
  if (env) for (const m of own(M.parts.floor)) { m.envMap = env; m.envMapIntensity = 0.3; }
  M.parts.roof.traverse(o => { o.castShadow = false; });   // the occluder above does this job
  // Daylight comes in through the glazing and dies out a little past the first pillars.
  const sun = g.setDef.env?.sun?.dir || [0.18, 0.42, 0.89], reach = sun[2] / sun[1];
  const sunlit = (y, z) => z > Math.min(L.z1 - (L.entryH - y) * reach, L.gate - (L.h - y) * reach) - 1.5;
  const spotShadows = !lo, spots = [2, -10];
  const shell = [[-12, L.h + 0.1, -44, 12, L.h + 0.6, L.gate], [-12, L.entryH + 0.1, L.gate, 12, L.entryH + 0.6, L.z1 + 0.5], [-12, 0, -44, -11.8, 9, L.z1], [11.8, 0, -44, 12, 9, L.z1], [-12, L.h, L.gate - 0.3, 12, 9, L.gate - 0.1]];
  // The street outside.
  // Only the blocks across the street can be seen through the glazing.
  const coff = [11 - GX, -AIR.street - 0.9, L.z1 + 70 - (GZ + 2 * PITCH - 11)];
  const city = makeCity(R, { tower: false, offset: coff, detail: 0, extra: { key: 'street', list: [] }, only: b => { const x = b.x + coff[0], z = b.z + coff[2]; return z > L.z1 + 40 && z < 420 && Math.abs(x) < (z - L.z1) * 1.3 + 40; },
    expo: S.on ? 1.3 : 3.2, fog: S.on ? 0.0015 : 0.006, top: 0xe8e8c0, hor: 0xfff4cc, haze: 0xfff0c8, hazeK: 1, sky: S.on, glow: 0.3 });
  if (S.on) city.traverse(o => { if (o.material) o.material.fog = false; });
  root.add(city);

  const n = q.lights;
  let dustVol = [];
  if (S.on) {
    const spots = [[0, 4.6, 4], [0, 4.6, -8], [0, 4.6, -19], [0, 3.8, -31], [0, 6.5, 16], [0, 4.6, -2], [0, 4.6, -14]];
    spots.slice(0, Math.max(2, Math.min(n, 7) - (n > 4 ? 1 : 0))).forEach((p, i) => light(R, root, { pos: p, color: i === 3 ? 0xb8d8e0 : 0xd8f0e4, intensity: i === 3 ? 10 : 22, range: 20 }));
    if (q.detail > 0) for (const x of [-5.6, 5.6]) { const s = shaft([x, 6.5, L.z1], [x - 3, 0, L.z1 - 13], 2.2, 3.2, 0xfff4d8, 0.05); root.add(s); }
  } else {
    if (!lean) root.add(occluder(shell));
    const C = 0xdcf2e4, list = [];
    // pools under each pair of downlights, one shadowed
    for (const z of [8, 2, -4, -10, -16, -22]) list.push({ type: 'spot', pos: [0, 5.2, z], target: [0, 0, z], color: C, intensity: 85, range: 12, angle: 0.9, penumbra: 0.8, radius: 0.6, volumetric: 0.5, shadow: spotShadows && spots.includes(z) });
    for (const s of [-1, 1]) {
      for (const z of [3, -9, -21]) list.push({ type: 'spot', pos: [s * 6.8, 4.9, z], target: [s * 7.4, 0, z], color: C, intensity: 34, range: 9, angle: 0.8, penumbra: 0.8, radius: 0.4, volumetric: 0.3 });
      // wash down the marble bays
      for (const z of [1.5, -10.5]) list.push({ type: 'spot', pos: [s * 8.2, 4.0, z], target: [s * 8.6, 0, z], color: 0xc8f0e0, intensity: 8, range: 6, angle: 1.0, penumbra: 1, volumetric: 0 });
    }
    for (const z of [-27, -31, -35]) list.push({ type: 'spot', pos: [0, 4.1, z], target: [0, 0, z], color: 0xc8e4ec, intensity: 30, range: 8, angle: 0.9, penumbra: 0.8, radius: 0.4, volumetric: 0.4 });
    list.push({ pos: [0, 2.3, B.z0 - 1.6], color: 0xd8ecf0, intensity: 5, range: 5 });
    for (const x of [-4.5, 4.5]) list.push({ type: 'spot', pos: [x, 7.4, 14], target: [x * 0.6, 0, 12], color: C, intensity: 80, range: 14, angle: 0.8, penumbra: 0.9, radius: 0.8, volumetric: 0.3 });
    // daylight bounced in off the entrance
    list.push({ type: 'area', pos: [0, 3.5, 23], target: [0, 1, 8], color: 0xfff0c8, intensity: 70, range: 26, angle: 1.1, radius: 2, volumetric: 0.2, specular: 0.3 });
    // The renderer counts every one of these strong downlights as open light on the air, far beyond what
    // the effects can correct, and dust would glow white. Leave them out of that estimate: the bounce
    // light they cast already describes the hall, and the effects balance themselves from there.
    for (const l of rig(R, root, list)) if (l.obj) l.obj.fxOwned = true;
    for (const x of [-5.6, 5.6]) R.addVolume?.({ type: 'shaft', pos: [x, 4.2, L.z1 - 0.2], sun: true, length: 13, size: [4.4, 6], color: '#fff0c8', intensity: 0.5, density: 0.12, soft: 0.5 });
    dustVol = [R.addVolume?.({ type: 'fog', box: [-8.5, 0, -24, 8.5, 4.5, 9], density: 0.007, color: '#b8ccc0', noise: 0.8, soft: 0.5, falloff: 0.5, intensity: 0 }),
      R.addVolume?.({ type: 'fog', box: [-2.5, 0, -38, 2.5, 4, -23], density: 0.008, color: '#b8ccc0', noise: 0.8, intensity: 0 })].filter(Boolean);
    for (const m of own(M.parts.floor)) m.roughness = 0.9;
  }

  // ---- props
  const props = {};
  const det = props.detector = take(M, 'detector');
  const lampGeo = mergeGeometries(Array.from({ length: 10 }, (_, i) => [0.338, -0.338].map(z => new THREE.BoxGeometry(0.07, 0.08, 0.01).translate(-0.38 + i * 0.0845, L.detector.h + 0.1, z))).flat());
  const lampCol = new THREE.BufferAttribute(new Float32Array(lampGeo.attributes.position.count * 3), 3); lampGeo.setAttribute('color', lampCol);
  det.add(new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ vertexColors: true })));
  const per = lampCol.count / 10; let lampKey = '';
  const alarm = glow(0xff2010, 1.6, 1.5); alarm.position.set(0, L.detector.h + 0.1, -0.4); alarm.visible = false; det.add(alarm);
  const bagA = take(M, 'bag'), bagB = take(M, 'bagopen'); bagB.visible = false; props.bag = group(bagA, bagB);
  props.revdoor = take(M, 'revdoor');
  const dl = take(M, 'liftL'), dr = take(M, 'liftR'); props.lift = group(dl, dr); dl.position.z = dr.position.z = -0.12;
  const call = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.01), new THREE.MeshBasicMaterial({ color: 0x331a10 })); call.position.set(1.3, 1.28, B.z0 + 0.024); root.add(call);

  const cols = Object.values(g.setDef.props).filter(p => p.kind === 'pillar');
  if (lean) {
    // One shadow caster for all the architecture the sun reaches, with plain boxes for the pillars.
    const h = L.pillarS / 2 - 0.04;
    const boxes = cols.filter(p => spotShadows || sunlit(0, p.pos[2])).map(p => [p.pos[0] - h, 0, p.pos[2] - h, p.pos[0] + h, 3.3, p.pos[2] + h]);
    const at = id => new THREE.Vector3(...g.setDef.props[id].pos);
    const proxy = shadowProxy([{ obj: M.parts.static }, { obj: det, at: at('detector') }], (x, y, z) => sunlit(y, z), S.on ? boxes : shell.concat(boxes));
    root.add(proxy);
    for (const o of [props.bag, props.lift]) o.traverse(m => { m.castShadow = false; });
  }

  // destructible skins, instanced per damage stage
  const skins = [], batches = [], sfx = lo ? 'lo' : '';
  const mkSkins = (kind, type, extra, more = {}) => {
    const list = Object.entries(g.setDef.props).filter(([, p]) => p.kind === type);
    const names = [0, 1, 2].map(k => kind + k).concat(extra);
    const coarse = twins ? Object.fromEntries(names.map(n => [n, take(M, n + 'lo')])) : null;
    const B = batch({ ...Object.fromEntries(names.map(n => [n, take(M, n + sfx)])), ...more }, list.map(([, p], i) => (kind === 'skin' ? { pos: p.pos, spin: (i % 4) * Math.PI / 2 } : { pos: p.pos, yaw: p.yaw, dz: 0.07 })),
      { cast: !lean && kind === 'skin', coarse, mirror: !!coarse && kind === 'skin' && !!q.refl });
    root.add(B.group); batches.push(B);
    list.forEach(([id, p], i) => { B.set(i, kind + 0); skins.push({ B, i, k: 0, kind, id, shown: 0, pos: p.pos }); });
  };
  {
    const [map, normalMap] = await Promise.all([texture(R, 'concrete_c', true), q.detail ? texture(R, 'concrete_n', false) : null]);
    const core = new THREE.Mesh(pillarCore(lo ? 4 : lean ? 6 : 8), new THREE.MeshStandardMaterial({ map, normalMap, color: 0xa8aca6, roughness: 1 }));
    core.receiveShadow = true;
    mkSkins('skin', 'pillar', ['rubble0', 'rubble1'], { core });
  }
  mkSkins('panel', 'panel', []);

  // ---- debris, brass, dust
  const D = Math.max(0.25, q.debris);
  const chips = new Chips(rockGeo(5), new THREE.MeshStandardMaterial({ color: 0x7c827c, roughness: 0.85, flatShading: true }), Math.round(900 * D));
  const bg = lo ? new THREE.BoxGeometry(0.03, 0.011, 0.011) : new THREE.CylinderGeometry(0.006, 0.006, 0.03, 5, 1, true).rotateZ(Math.PI / 2);
  const brass = new Chips(bg, new THREE.MeshStandardMaterial({ color: 0xd0a040, roughness: 0.3, metalness: 1 }), Math.round(2500 * D), { bounce: 0.4 });
  const dust = new Puffs(Math.round(300 * Math.max(0.3, q.particles)), { drag: 1.8, grav: -0.08 });
  if (!S.on) dust.mat.uniforms.tint.value.setScalar(0.25);
  const fire = new Puffs(160, { kind: 'smoke', add: true, drag: 1.6, grav: -2 });
  const decals = await Decals.make(R, 400), floorD = await Decals.make(R, 120, { opacity: 0.8 });
  const fog = haze([-8, 0.3, -36, 8, 3.5, 8], Math.round((lo ? 30 : 60) * Math.max(0.3, q.particles)), { color: S.on ? 0x8fa398 : 0x4a5a52, k: 0, size: [4, 8] });
  root.add(chips.mesh, brass.mesh, dust.mesh, decals.mesh, floorD.mesh, fog); if (bareFx(V)) root.add(fire.mesh);
  const mirror = floorMirror(R, [[-L.x, L.z1], [L.x, L.z1], [L.x, L.z0], [B.x, L.z0], [B.x, B.z0], [-B.x, B.z0], [-B.x, L.z0], [-L.x, L.z0]], { k: 0.4, hide: [fog, dust.mesh, decals.mesh, floorD.mesh, brass.mesh, city] });
  if (mirror) root.add(mirror);

  // Precomputed scatter for the general wreck level.
  const scatter = [];
  { const s = rng(77), N = Math.round(1600 * D);
    for (let i = 0; i < N; i++) {
      const z = 8 - Math.pow(s(), 0.8) * 44, half = z < L.z0 ? 2.3 : 8.2, x = (s() - 0.5) * 2 * half;
      scatter.push({ z, x, kind: s() < 0.72 ? 0 : s() < 0.93 ? 1 : 2, s: s(), key: (8 - z) / 44 * 0.75 + s() * 0.25 });
    }
    scatter.sort((a, b) => a.key - b.key); }
  let scattered = 0;
  const setWreck = v => {
    if (scattered && scatter[scattered - 1].key > v) { brass.clear(); chips.clear(); floorD.clear(); scattered = 0; for (const s of skins) s.shown = 0; }
    for (; scattered < scatter.length && scatter[scattered].key <= v; scattered++) {
      const c = scatter[scattered];
      if (c.kind === 0) brass.add([c.x, 0.007, c.z], [0, 0, 0], 1 + c.s * 0.5, { rest: true });
      else if (c.kind === 1) chips.add([c.x, 0.015, c.z], [0, 0, 0], 0.015 + c.s * 0.05, { rest: true });
      else floorD.add(7, [c.x, 0.006, c.z], [0, 1, 0], 1.5 + c.s * 2.5, c.s * 6);
    }
    fog.userData.k.value = v * (S.on ? 0.32 : 0.04); fog.visible = v > 0.02;
    for (const d of dustVol) d.intensity = v;
    if (S.on) S.fog.density = 0.008 + v * 0.014;
    if (mirror?.material.uniforms) mirror.material.uniforms.k.value = 0.4 * (1 - v * 0.5);
  };

  let live = false;
  const setSkin = (pr, sk) => {
    const v = pr.state, k = v > 0.66 ? 2 : v > 0.25 ? 1 : 0;
    const want = Math.floor(v * 14);
    if (want < sk.shown) { decals.clear(); for (const s of skins) s.shown = 0; }
    const s = rng(sk.id.charCodeAt(1) * 7 + sk.id.charCodeAt(2) * 131 + sk.id.length);
    for (let i = 0; i < want; i++) {
      const f = Math.floor(s() * 4), u = (s() - 0.5), y = 0.5 + s() * 2.4, size = 0.18 + s() * 0.4, cell = s() < 0.75 ? Math.floor(s() * 4) : 14;
      if (i < sk.shown) continue;
      if (sk.kind === 'skin') { const nx = [1, -1, 0, 0][f], nz = [0, 0, 1, -1][f], h = L.pillarS / 2; decals.add(cell, [pr.pos[0] + nx * h + nz * u, y, pr.pos[2] + nz * h + nx * u], [nx, 0, nz], size, i); }
      else { const nx = Math.sin(pr.rot[1]); decals.add(cell, [pr.pos[0] + nx * 0.07, pr.pos[1] + 0.2 + y * 0.8, pr.pos[2] + u * 2.6], [nx, 0, 0], size, i); }
    }
    sk.shown = want;
    if (k !== sk.k) {
      sk.B.set(sk.i, sk.kind + k); if (sk.kind === 'skin') { sk.B.set(sk.i, k ? 'rubble' + (k - 1) : null, 1); sk.B.set(sk.i, k ? 'core' : null, 2); }
      if (live && k > sk.k) {
        const c = [pr.pos[0], 1.6, pr.pos[2]];
        for (let i = 0; i < 4; i++) { const d = sk.kind === 'skin' ? [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]][i] : [Math.sin(pr.rot[1]), 0, 0]; const p = [c[0] + d[0] * 0.7, 1 + r() * 1.5, c[2] + d[2] * 0.7]; chips.burst(p, Math.round(10 * D) + 2, { dir: d, speed: 3, size: 0.06, radius: 0.8 }); if (real) V.fx.spawn('dust', { pos: p, dir: d, surface: 'stone', scale: 1.1, count: 4, dur: 3 }); else dust.burst(p, 3, { dir: d, speed: 1.5, size: 1.2, color: 0x9aa49c, alpha: 0.4, life: 3 }); }
      }
      sk.k = k;
    }
  };

  // ---- the blast out of the lift
  const blastLight = n > 4 ? light(R, root, { pos: [0, 2, B.z0 + 3], color: 0xff8030, intensity: 120, range: 30, bounce: 0 }) : null; blastLight?.set(0);
  const blown = [take(M, 'liftL'), take(M, 'liftR')]; blown.forEach(o => { o.visible = false; root.add(o); });
  const scorch = await Decals.make(R, 12); root.add(scorch.mesh);
  scorch.add(6, [0, 2.2, B.z0 + 0.03], [0, 0, 1], 6); scorch.add(6, [0, 0.01, B.z0 + 3], [0, 1, 0], 6); scorch.add(6, [-B.x + 0.01, 2, B.z0 + 2.5], [1, 0, 0], 5); scorch.add(6, [B.x - 0.01, 2, B.z0 + 2.5], [-1, 0, 0], 5);
  scorch.mesh.visible = false;
  const core = glow(0xff7020, 9, 1.2); core.position.set(0, 1.5, B.z0 + 1.5); core.visible = false; root.add(core);
  let blasted = false;
  const real = !bareFx(V), hot = new THREE.Color(2.2, 0.9, 0.25), warm = new THREE.Color(1.4, 0.4, 0.08);
  function blast(v) {
    if (v > 0 && !blasted) {
      blasted = true; scorch.mesh.visible = true; blown.forEach(o => { o.visible = true; });
      if (v < 0.5 && !real) {
        for (let i = 0; i < 70; i++) fire.add([(r() - 0.5) * 1.6, 0.5 + r() * 2, B.z0 + 0.5], [(r() - 0.5) * 5, r() * 3, 6 + r() * 22], 0.8 + r() * 1.4, 1.5, 4 + r() * 4, i % 2 ? hot : warm, 0.8, r() * 0.3);
        for (let i = 0; i < 40; i++) dust.add([(r() - 0.5) * 2, 1 + r() * 2, B.z0 + 1], [(r() - 0.5) * 4, 1 + r() * 2, 4 + r() * 16], 4 + r() * 3, 2, 7, 0x1c1c1a, 0.6, 0.3 + r());
        chips.burst([0, 1.2, B.z0 + 0.5], 80, { dir: [0, 0.3, 1], speed: 14, spread: 0.4, size: 0.08 });
      }
    } else if (v <= 0 && blasted) { blasted = false; scorch.mesh.visible = false; blown.forEach(o => { o.visible = false; }); }
    core.visible = v > 0 && !real;
    if (v > 0) {
      blown.forEach((o, i) => { const u = Math.min(1, v * 1.6), s = i ? 1 : -1; o.position.set(s * (0.4 + u * 1.2), Math.sin(u * Math.PI) * 1.2 + 0.05 * u, B.z0 + u * (7 + i * 3)); o.rotation.set(u * 1.5, s * u * 0.8, s * u * 0.3 * (1 - u)); });
      const k = Math.max(0.15, 1 - v) * (0.85 + 0.15 * Math.sin(t * 30));
      blastLight?.set(k * (v < 0.15 ? v / 0.15 : 1)); core.scale.setScalar(4 + 10 * k); core.material.opacity = Math.min(1, k * 1.5);
    } else blastLight?.set(0);
  }

  if (lean) blown.forEach(o => o.traverse(m => { m.castShadow = false; }));
  // The floor mirrors the shell of the hall, its lights, the street outside and the people standing on it.
  const unmirrored = [M.parts.floor, fog, dust.mesh, decals.mesh, floorD.mesh, scorch.mesh, brass.mesh, chips.mesh, call, props.bag, batches[1].group].filter(Boolean);
  for (const n of ['static', 'roof']) M.parts[n]?.traverse(o => { if (o.isMesh && /signs|screens|glass/.test(o.material.name)) unmirrored.push(o); });
  const crowd = budget(V, root, { hide: unmirrored, mirror: on => batches[0].mirror(on), lit: p => sunlit(0, p.z) || (spotShadows && spots.some(z => Math.abs(p.z - z) < 7)) });

  let t = 0, alarmOn = 0, alarmK = 0, emberT = 0;
  const st = id => G.props.get(id)?.state || 0; let G = g;
  const api = {
    cache: true, noPlaceholders: true, props, held: id => held(V, id),
    resume(g2) { G = g2; S.apply(); live = false; },
    onProp(pr, obj) {
      if (pr.id === 'detector') alarmOn = pr.state;
      else if (pr.id === 'bag') { bagA.visible = pr.state < 0.5; bagB.visible = !bagA.visible; }
    },
    onFx(name, o) {
      if (!o.pos) return false;
      if (name === 'debris' && (o.surface === 'stone' || !o.surface)) {
        const d = o.dir || o.normal || [0, 1, 0], s = o.scale || 1;
        // These chips stay on the floor for the rest of the fight; the effects library adds dust, grit and loose lumps.
        chips.burst(o.pos, Math.round((4 + 8 * s) * D * (real ? 0.5 : 1)) + 1, { dir: [d[0], d[1] + 0.3, d[2]], speed: 2.5 + s * 1.5, size: 0.025 + s * 0.02 });
        if (!real) { dust.burst(o.pos, 2, { dir: d, speed: 1.2, size: 0.5 + s * 0.5, color: 0xa0aaa2, alpha: 0.3, life: 2.2 }); return true; }
        return false;
      }
      if (name === 'brass_rain') { for (let i = 0; i < 6 * D + 2; i++) brass.add([o.pos[0] + (r() - 0.5) * 0.6, Math.max(0.8, o.pos[1]), o.pos[2] + (r() - 0.5) * 0.6], [(r() - 0.5) * 3, 1 + r() * 2, (r() - 0.5) * 3], 1.3, { flat: true }); return !real; }
      if (name === 'impact' && o.surface === 'stone' && !real && r() < 0.3) dust.burst(o.pos, 1, { dir: o.normal || [0, 1, 0], speed: 0.8, size: 0.3, color: 0xa0aaa2, alpha: 0.3, life: 1.2 });
      return false;
    },
    update(dt, rdt, g2) {
      G = g2; t += dt;
      setWreck(st('wreck'));
      const eye = R.camera.position;
      for (const s of skins) {
        const pr = G.props.get(s.id); if (!pr) continue;
        if (twins) s.B.far(s.i, Math.hypot(s.pos[0] - eye.x, s.pos[2] - eye.z) > TUNE.crowdSkinM + (s.B.isFar(s.i) ? -1 : 1));
        setSkin(pr, s);
      }
      decals.mesh.visible = decals.n > 0; floorD.mesh.visible = floorD.n > 0;
      crowd.update(dt, g2);
      live = true;
      const lo = st('lift'); dl.position.x = -lo * 0.78; dr.position.x = lo * 0.78;
      props.revdoor.rotation.y = st('revdoor') * 2.2;
      call.material.color.setRGB(...(st('liftcall') ? [4, 1.2, 0.4] : [0.2, 0.08, 0.04]));
      alarmK += ((alarmOn ? 1 : 0) - alarmK) * Math.min(1, dt * (alarmOn ? 5 : 3)); if (!dt) alarmK = alarmOn;
      const blink = (t * 6) % 1 > 0.25, lit = Math.ceil(alarmK * 10), lk = lit + ':' + blink;
      if (lk !== lampKey) { lampKey = lk; for (let i = 0; i < 10; i++) { const c = i < 2 ? [0.2, 2.5, 0.5] : i < lit && blink ? [4, 0.3, 0.2] : [0.12, 0.02, 0.02]; for (let v = 0; v < per; v++) lampCol.setXYZ(i * per + v, ...c); } lampCol.needsUpdate = true; }
      alarm.visible = alarmK > 0.5; alarm.material.opacity = 0.5 + 0.5 * Math.sin(t * 18);
      blast(st('blast'));
      if (blasted && !real && (emberT -= dt) <= 0) { emberT = 0.08; fire.add([(r() - 0.5) * 1.4, 0.3 + r(), B.z0 + 0.4], [0, 2 + r() * 2, 0.5], 1, 1, 2.2, warm, 0.6); }
      chips.update(dt); brass.update(dt); dust.update(dt); if (!real) fire.update(dt); fog.userData.update(dt); city.userData.update(dt);
    },
    dispose() { crowd.dispose(); S.dispose(); dust.dispose(); fire.dispose(); mirror?.dispose?.(); disposeTree(root); },
  };
  return api;
}
