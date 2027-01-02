import { bareFx, THREE, load, take, own, group, canvasTex, cached, rng, light, stage, envFrom, bare, Puffs, Decals, haze, glow, shaft, mergeGeometries, rig, disposeTree, beams } from './kit.js';
import { ruin } from './ruin.js';
import { dress } from './dress.js';
import { crowd as budget, shadowProxy } from './budget.js';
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
    ['LEVELS|2–20', '#0c0e0e', '700 50px Arial'], ['LEVELS|21–38', '#0c0e0e', '700 50px Arial'], ['LEVELS|39–41', '#0c0e0e', '700 50px Arial'],
  ];
  atlas = canvasTex(1024, 1024, x => {
    rows.forEach(([t, c, f, bg], i) => {
      const X = (i % 2) * 512, Y = (i >> 1) * 128;
      if (bg) { x.fillStyle = bg; x.fillRect(X, Y, 512, 128); }
      if (t.includes('|')) { x.save(); x.translate(X + 256, Y + 64); x.scale(2, 1); x.fillStyle = c; x.font = f; x.textAlign = 'center'; x.textBaseline = 'middle'; t.split('|').forEach((l, j) => x.fillText(l, 0, j * 56 - 28, 240)); x.restore(); return; }
      if (!t) return; x.fillStyle = c; x.font = f; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, X + 256, Y + 66, 480);
    });
  });
  atlas.flipY = false; return atlas;
});
const monitors = () => cached('lobby-monitors', () => {
  const r = rng(8);
  const mon = canvasTex(512, 512, x => {
    // baggage scan: organic matter orange, metal blue
    x.fillStyle = '#e4e8ec'; x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(230,140,40,.45)'; x.fillRect(40, 70, 176, 110);
    for (let i = 0; i < 26; i++) { x.fillStyle = ['rgba(30,60,190,.75)', 'rgba(240,130,20,.5)', 'rgba(40,150,70,.55)'][i % 3]; x.fillRect(46 + r() * 130, 78 + r() * 80, 14 + r() * 50, 6 + r() * 16); }
    x.fillStyle = '#20304a'; x.fillRect(0, 226, 256, 30); x.fillStyle = '#cfe'; x.font = '14px monospace'; x.fillText('SCAN 0417   HOLD', 10, 246);
    // camera feeds
    x.fillStyle = '#0c1412'; x.fillRect(256, 0, 256, 256);
    for (let i = 0; i < 4; i++) {
      const X = 262 + (i % 2) * 126, Y = 6 + (i >> 1) * 126, gr = x.createLinearGradient(0, Y, 0, Y + 118);
      gr.addColorStop(0, '#1c2a26'); gr.addColorStop(0.6, '#58706a'); gr.addColorStop(1, '#2c3a36'); x.fillStyle = gr; x.fillRect(X, Y, 118, 118);
      x.fillStyle = '#16201e'; for (let k = 0; k < 4; k++) x.fillRect(X + 8 + k * 30, Y + 10 + k * 4, 12 - k * 2, 90 - k * 12);
      x.fillStyle = '#0a0e0d'; x.fillRect(X + 50 + i * 7, Y + 60, 9, 30); x.fillStyle = '#cde'; x.font = '10px monospace'; x.fillText('CAM 0' + (i + 3), X + 4, Y + 112);
    }
    // access log
    x.fillStyle = '#0e1a24'; x.fillRect(0, 256, 256, 256); x.fillStyle = '#2a5a7a'; x.fillRect(0, 256, 256, 26);
    x.font = '13px monospace'; x.fillStyle = '#dff'; x.fillText('ACCESS CONTROL', 10, 274);
    for (let i = 0; i < 12; i++) { x.fillStyle = i === 4 ? '#ff8060' : '#8fc0d0'; x.fillText(`0${8 + (i >> 3)}:${String(10 + i * 4)}  ${(1000 + r() * 8999) | 0}  ${i === 4 ? 'DENIED' : 'OK'}`, 10, 302 + i * 17); }
    x.fillStyle = '#101010'; x.fillRect(256, 256, 256, 256);
  });
  mon.flipY = false; return mon;
});

export async function build(ctx) {
  const { R, root, q, g, V } = ctx;
  const [M] = await Promise.all([load(R, 'lobby'), preload(R)]), r = rng(31), B = L.bank;
  M.root.traverse(o => { if (!o.isMesh) return; if (o.material.name === 'tx_signs') { o.material.map = o.material.emissiveMap = signs(); o.material.needsUpdate = true; } if (o.material.name === 'tx_screens') { o.material.map = monitors(); o.material.needsUpdate = true; } });
  for (const n of ['static', 'floor', 'roof', 'outside']) if (M.parts[n]?.parent) root.add(M.parts[n]);
  const lo = q.detail < 2, lean = q.detail < 3;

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
  let lamps = [];
  if (S.on) {
    const spots = [[0, 4.6, 4], [0, 4.6, -8], [0, 4.6, -19], [0, 3.8, -31], [0, 6.5, 16], [0, 4.6, -2], [0, 4.6, -14]];
    spots.slice(0, Math.max(2, Math.min(n, 7) - (n > 4 ? 1 : 0))).forEach((p, i) => light(R, root, { pos: p, color: i === 3 ? 0xb8d8e0 : 0xd8f0e4, intensity: i === 3 ? 10 : 22, range: 20 }));
    if (q.detail > 0) for (const x of [-5.6, 5.6]) { const s = shaft([x, 6.5, L.z1], [x - 3, 0, L.z1 - 13], 2.2, 3.2, 0xfff4d8, 0.05); root.add(s); }
  } else {
    const C = 0xe2f0ec, list = [];
    // One pool under each coffer, so the hall reads as a run of light and shadow.
    const rows = [L.z0, ...[...L.pillarZ].reverse(), L.gate];
    for (let i = 0; i < rows.length - 1; i++) {
      const z = (rows[i] + rows[i + 1]) / 2, sh = spotShadows && spots.includes(z);
      list.push({ type: 'spot', pos: [0, 5.2, z], target: [0, 0, z], color: C, intensity: 130, range: 12, angle: 0.85, penumbra: 0.8, radius: 0.5, volumetric: 0.6, shadow: sh });
      for (const s of [-1, 1]) if ((i + (s > 0 ? 1 : 0)) % 2 === 0 || !lean) list.push({ type: 'spot', pos: [s * 6.7, 4.9, z], target: [s * 7.2, 0, z], color: 0xcfe6e6, intensity: lean ? 44 : 30, range: 8, angle: 0.75, penumbra: 0.8, radius: 0.4, volumetric: 0.3 });
    }
    // light spilling from the side doors and the far end of the hall
    for (const s of [-1, 1]) for (const z of L.sideDoors) list.push({ type: 'spot', pos: [s * 10, 2.4, z], target: [s * 5, 0.5, z], color: 0xc8e4ec, intensity: 16, range: 8, angle: 0.6, penumbra: 0.9, radius: 0.6, volumetric: 0.2 });
    list.push({ type: 'spot', pos: [0, 4.6, L.z0 + 0.4], target: [0, 0.5, L.z0 + 9], color: 0xcfe8f0, intensity: 50, range: 16, angle: 0.7, penumbra: 1, radius: 1, volumetric: 0.5, specular: 0.6 });
    for (const z of L.bank.lifts) list.push({ type: 'spot', pos: [0, 4.1, z], target: [0, 0, z], color: 0xc8e4ec, intensity: 34, range: 8, angle: 0.85, penumbra: 0.8, radius: 0.4, volumetric: 0.4, bank: true });
    list.push({ type: 'spot', pos: [0, 4.1, B.z0 + 0.8], target: [0, 0, B.z0 + 1.5], color: 0xc8e4ec, intensity: 22, range: 7, angle: 0.9, penumbra: 0.8, radius: 0.4, volumetric: 0.3, bank: true });
    list.push({ pos: [0, 2.3, B.z0 - 1.6], color: 0xd8ecf0, intensity: 5, range: 5, bank: true });
    for (const x of [-4.5, 4.5]) list.push({ type: 'spot', pos: [x, 7.4, 14], target: [x * 0.6, 0, 12], color: C, intensity: 90, range: 14, angle: 0.7, penumbra: 0.9, radius: 0.8, volumetric: 0.3 });
    list.push({ type: 'spot', pos: [0.4, 4.6, 7.2], target: [0.3, 0, 8.4], color: C, intensity: 60, range: 9, angle: 0.6, penumbra: 0.8, radius: 0.5, volumetric: 0.3 });
    // daylight bounced in off the entrance
    list.push({ type: 'area', pos: [0, 3.5, 23], target: [0, 1, 8], color: 0xfff0c8, intensity: 70, range: 26, angle: 1.1, radius: 2, volumetric: 0.2, specular: 0.3 });
    // The renderer would count every one of these strong downlights as open light on the air, and dust
    // would glow. Leave them out of that estimate: the bounce light they cast already describes the hall,
    // and the effects balance themselves from there.
    lamps = rig(R, root, list.map(({ bank, ...d }) => ({ ...d, fxShare: 0 }))).map((l, i) => ({ l, bank: !!list[i].bank, far: list[i].pos[2] < -14 }));
    beams(R, 'gov-lobby');
    for (const m of own(M.parts.floor)) m.roughness = 0.85;
  }

  // ---- props
  const props = {};
  const det = props.detector = take(M, 'detector');
  const lampGeo = mergeGeometries(Array.from({ length: 11 }, (_, i) => i < 10 ? [0.333, -0.333].map(z => new THREE.BoxGeometry(0.074, 0.075, 0.008).translate(-0.38 + i * 0.0845, L.detector.h + 0.03, z)) : [new THREE.CylinderGeometry(0.05, 0.064, 0.13, 14).translate(0.15, L.detector.h + 0.385, 0)]).flat());
  const lampCol = new THREE.BufferAttribute(new Float32Array(lampGeo.attributes.position.count * 3), 3); lampGeo.setAttribute('color', lampCol);
  det.add(new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ vertexColors: true })));
  const per = 48; let lampKey = '';
  const alarm = glow(0xff2010, 0.7, 1.2); alarm.position.set(0.15, L.detector.h + 0.39, 0); alarm.visible = false; det.add(alarm);
  const alarmLight = !S.on && q.detail > 0 ? light(R, root, { pos: [0.15, L.detector.h + 0.5, L.gate - 0.5], color: 0xff2a18, intensity: 3, range: 4, bounce: 0, fxShare: 0, volumetric: 0 }) : null; alarmLight?.set(0);
  const bagA = take(M, 'bag'), bagB = take(M, 'bagopen'); bagB.visible = false; props.bag = group(bagA, bagB);
  props.revdoor = take(M, 'revdoor'); props.revdoor.userData.contact = false;
  const dl = take(M, 'liftL'), dr = take(M, 'liftR'); props.lift = group(dl, dr); dl.position.z = dr.position.z = -0.12;
  const call = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.01), new THREE.MeshBasicMaterial({ color: 0x331a10 })); call.position.set(1.3, 1.28, B.z0 + 0.024); root.add(call);

  const cols = Object.values(g.setDef.props).filter(p => p.kind === 'pillar');
  {
    // One shadow caster for all the architecture the sun reaches, with plain boxes for the pillars.
    const h = L.pillarS / 2 - 0.06;
    const boxes = cols.filter(p => spotShadows || sunlit(0, p.pos[2])).map(p => [p.pos[0] - h, 0, p.pos[2] - h, p.pos[0] + h, 4.7, p.pos[2] + h]);
    const at = id => new THREE.Vector3(...g.setDef.props[id].pos);
    const proxy = shadowProxy([{ obj: M.parts.static }, { obj: det, at: at('detector') }], (x, y, z) => sunlit(y, z), S.on ? boxes : shell.concat(boxes));
    root.add(proxy);
    for (const o of [props.bag, props.lift]) o.traverse(m => { m.castShadow = false; });
  }

  const real = !bareFx(V);
  let dark = 0;
  const wreck = await ruin(ctx, { real, dim: () => 1 - dark * 0.8 });
  const fog = S.on || !q.vol ? haze([-8, 0.3, -36, 8, 3.5, 8], Math.round(30 * Math.max(0.3, q.particles)), { color: S.on ? 0x8fa398 : 0x50585a, k: 0, size: [4, 8] }) : null;
  if (fog) root.add(fog);
  const fire = real ? null : new Puffs(160, { kind: 'smoke', add: true, drag: 1.6, grav: -2 });
  if (fire) root.add(fire.mesh);
  const mirror = floorMirror(R, [[-L.x, L.z1], [L.x, L.z1], [L.x, L.z0], [B.x, L.z0], [B.x, B.z0], [-B.x, B.z0], [-B.x, L.z0], [-L.x, L.z0]], { k: 0.4, hide: [fog, wreck.group, city].filter(Boolean) });
  if (mirror) root.add(mirror);
  const setWreck = v => {
    if (fog) { fog.userData.k.value = v * (S.on ? 0.32 : 0.04); fog.visible = v > 0.02; }
    if (S.on) S.fog.density = 0.008 + v * 0.014;
    if (mirror?.material.uniforms) mirror.material.uniforms.k.value = 0.4 * (1 - v * 0.5);
  };

  // ---- the blast out of the lift
  // The hall goes dark for it, so the fire is the only light. One buckled door tumbles out ahead of the flames.
  const ownFire = !!V.fx?.ctx?.vfx;
  const blastLight = n > 4 && !ownFire ? light(R, root, { pos: [0, 2, B.z0 + 3], color: 0xff8030, intensity: 90, range: 30, bounce: 0, noDim: true }) : null; blastLight?.set(0);
  const blown = take(wreck.model, 'blown'); blown.visible = false; blown.rotation.order = 'YXZ'; root.add(blown);
  blown.traverse(m => { m.castShadow = false; });
  const scorch = await Decals.make(R, 12, {}, 'ruin'); root.add(scorch.mesh);
  scorch.add(14, [0, 2.2, B.z0 + 0.03], [0, 0, 1], 6); scorch.add(15, [0, 0.012, B.z0 + 4], [0, 1, 0], 5, 0, 1.8); scorch.add(14, [-B.x + 0.01, 2, B.z0 + 2.5], [1, 0, 0], 5); scorch.add(14, [B.x - 0.01, 2, B.z0 + 2.5], [-1, 0, 0], 5);
  scorch.mesh.visible = false;
  const glows = []; for (const n of ['static', 'roof']) glows.push(...own(M.parts[n], m => m.isMeshBasicMaterial && m.vertexColors));
  const glow0 = glows.map(m => m.color.r);
  let darkNow = -1;
  const dimHall = k => {
    if (k === darkNow) return; darkNow = k; dark = k;
    for (const { l, bank, far } of lamps) l.set(1 - k * (bank ? 0.97 : far ? 0.9 : 0.6));
    glows.forEach((m, i) => m.color.setScalar(glow0[i] * (1 - k * 0.95)));
  };
  const core = glow(0xff7020, 9, 1.2); core.position.set(0, 1.5, B.z0 + 1.5); core.visible = false; root.add(core);
  let blasted = false;
  const hot = new THREE.Color(2.2, 0.9, 0.25), warm = new THREE.Color(1.4, 0.4, 0.08);
  function blast(v, t) {
    if (v > 0 && !blasted) {
      blasted = true; scorch.mesh.visible = true; blown.visible = true;
      if (v < 0.5 && fire) for (let i = 0; i < 70; i++) fire.add([(r() - 0.5) * 1.6, 0.5 + r() * 2, B.z0 + 0.5], [(r() - 0.5) * 5, r() * 3, 6 + r() * 22], 0.8 + r() * 1.4, 1.5, 4 + r() * 4, i % 2 ? hot : warm, 0.8, r() * 0.3);
    } else if (v <= 0 && blasted) { blasted = false; scorch.mesh.visible = false; blown.visible = false; }
    core.visible = v > 0 && !real;
    if (v > 0) {
      // thrown out end over end, then skidding flat
      // carried out upright ahead of the flames, turning, then tipping flat
      const u = Math.min(1, v / 0.8), e = 1 - (1 - u) ** 2, tip = Math.min(1, Math.max(0, (u - 0.45) / 0.4)) ** 2;
      blown.position.set(0.2 + e * 0.7, 1.25 * (1 - tip) + Math.sin(Math.min(1, u / 0.85) * Math.PI) * 0.35 + 0.15 * tip, B.z0 + 0.6 + e * 8.5);
      blown.rotation.set(0.15 * e + tip * (Math.PI / 2 - 0.15), 0.3 + e * 1.1, -0.25 * Math.sin(u * Math.PI));
      const k = Math.max(0.15, 1 - v) * (0.85 + 0.15 * Math.sin(t * 30));
      blastLight?.move([0, 2, B.z0 + 2 + e * 6]);
      blastLight?.set(k * (v < 0.05 ? v / 0.05 : 1)); core.scale.setScalar(4 + 10 * k); core.material.opacity = Math.min(1, k * 1.5);
    } else blastLight?.set(0);
  }

  // The floor mirrors the shell of the hall, its lights, the street outside and the people standing on it.
  const clutter = await dress(R, 'gov-lobby', g.setDef); root.add(clutter);
  clutter.traverse(o => { o.castShadow = false; });
  const unmirrored = [M.parts.floor, ...clutter.children, fog, scorch.mesh, call, props.bag].filter(Boolean);
  for (const o of unmirrored) o.userData.noReflect = true;
  for (const n of ['static', 'roof']) M.parts[n]?.traverse(o => { if (o.isMesh && /signs|screens|glass|marks/.test(o.material.name)) o.userData.noReflect = true; });
  const crowd = budget(V, root, { hide: unmirrored, mirror: on => wreck.mirror(on), lit: p => sunlit(0, p.z) || (spotShadows && spots.some(z => Math.abs(p.z - z) < 7)) });

  let t = 0, alarmOn = 0, alarmK = 0, emberT = 0;
  const st = id => G.props.get(id)?.state || 0; let G = g;
  const api = {
    cache: true, noPlaceholders: true, props, held: id => held(V, id),
    resume(g2) { G = g2; S.apply(); wreck.resume(); },
    onProp(pr, obj) {
      if (pr.id === 'detector') alarmOn = pr.state;
      else if (pr.id === 'bag') { bagA.visible = pr.state < 0.5; bagB.visible = !bagA.visible; }
    },
    onFx(name, o) { return o.pos ? wreck.onFx(name, o) : false; },
    update(dt, rdt, g2) {
      G = g2; t += dt;
      dimHall(st('blackout'));
      setWreck(st('wreck')); wreck.update(dt, g2);
      crowd.update(dt, g2);
      const lo = st('lift'); dl.position.x = -lo * 0.78; dr.position.x = lo * 0.78;
      props.revdoor.rotation.y = st('revdoor') * 2.2;
      call.material.color.setRGB(...(st('liftcall') ? [4, 1.2, 0.4] : [0.2, 0.08, 0.04]));
      alarmK += ((alarmOn ? 1 : 0) - alarmK) * Math.min(1, dt * (alarmOn ? 5 : 3)); if (!dt) alarmK = alarmOn;
      const calm = (R.settings?.flash ?? 1) < 0.5, blink = calm || (t * 2.5) % 1 > 0.3, lit = Math.ceil(alarmK * 10), lk = lit + ':' + blink;
      if (lk !== lampKey) {
        lampKey = lk;
        for (let i = 0; i < 10; i++) { const c = i > 7 ? [0.15, 2.2, 0.3] : 9 - i < lit ? [2.6, 0.04, 0.12] : [0.05, 0.05, 0.05]; for (let v = 0; v < per; v++) lampCol.setXYZ(i * per + v, ...c); }
        const c = lit > 2 && blink ? [4, 0.2, 0.12] : [0.25, 0.02, 0.02]; for (let v = per * 10; v < lampCol.count; v++) lampCol.setXYZ(v, ...c);
        lampCol.needsUpdate = true;
      }
      alarm.visible = alarmK > 0.5; alarm.material.opacity = blink ? 0.8 : 0.3; alarmLight?.set(alarmK * (blink ? 1 : 0.4));
      blast(st('blast'), t);
      if (blasted && fire && (emberT -= dt) <= 0) { emberT = 0.08; fire.add([(r() - 0.5) * 1.4, 0.3 + r(), B.z0 + 0.4], [0, 2 + r() * 2, 0.5], 1, 1, 2.2, warm, 0.6); }
      fire?.update(dt); fog?.userData.update(dt); city.userData.update(dt);
    },
    dispose() { crowd.dispose(); S.dispose(); wreck.dispose(); fire?.dispose(); mirror?.dispose?.(); disposeTree(root); },
  };
  return api;
}
