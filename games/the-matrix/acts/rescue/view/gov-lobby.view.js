import { bareFx, THREE, load, take, own, group, canvasTex, rng, light, stage, envFrom, bare, Puffs, Chips, Decals, rockGeo, haze, glow, shaft, mergeGeometries } from './kit.js';
import { floorMirror } from './mirror.js';
import { makeCity } from './city.js';
import { held } from './models.js';
import { LOBBY as L, AIR } from '../layout.js';
import { GX, GZ, PITCH } from '../city.js';

let atlas = null;
function signs() {
  if (atlas) return atlas;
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
}
let mon = null;
function monitors() {
  if (mon) return mon;
  const r = rng(8);
  mon = canvasTex(512, 512, x => {
    x.fillStyle = '#d8e0e8'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) { x.fillStyle = ['rgba(30,60,200,.5)', 'rgba(240,130,20,.5)', 'rgba(40,160,60,.5)'][i % 3]; x.fillRect(30 + r() * 180, 60 + r() * 120, 20 + r() * 50, 8 + r() * 20); }
    x.fillStyle = '#102018'; x.fillRect(256, 0, 256, 256);
    for (let i = 0; i < 4; i++) { x.fillStyle = `rgb(${60 + i * 15},${90 + i * 10},80)`; x.fillRect(262 + (i % 2) * 126, 6 + (i >> 1) * 126, 118, 118); x.fillStyle = '#203028'; x.fillRect(300 + (i % 2) * 126, 40 + (i >> 1) * 126, 30, 70); }
  });
  mon.flipY = false; return mon;
}

export async function build({ R, root, q, g, V }) {
  const M = await load(R, 'lobby'), r = rng(31), B = L.bank;
  M.root.traverse(o => { if (!o.isMesh) return; if (o.material.name === 'tx_signs') { o.material.map = o.material.emissiveMap = signs(); o.material.needsUpdate = true; } if (o.material.name === 'tx_screens') { o.material.map = monitors(); o.material.needsUpdate = true; } });
  for (const n of ['static', 'floor', 'roof', 'outside']) root.add(M.parts[n]);

  const env = bare(R) ? envFrom(R, 'lobby', ({ panel, shell }) => {
    shell(0x2c3430, 0.9); panel(20, 8, [0, 8, 18], 0xf0f4e0, 1.6); panel(30, 30, [0, -8, 0], 0x2a3430, 1);
    for (const s of [-1, 1]) panel(1.5, 36, [s * 6, 12, 0], 0xd0f0e0, 3, [s * 6, 0, 0.01]);
    panel(6, 3, [0, 6, -18], 0xa0c0c0, 2);
  }) : null;
  const S = stage(R, root, { env, envK: 0.8, hemi: 0.6, sky: 0xc8dcd4, ground: 0x3a443e, bg: 0xc8d4c0, fog: [0x5a6a62, 0.012],
    sun: { dir: [0.35, 0.8, 0.5], k: 0.9, color: 0xf0f4e4, at: [0, 0, -4], ext: 26 } });
  if (env) for (const m of own(M.parts.floor)) { m.envMap = env; m.envMapIntensity = 0.3; }
  if (S.on) M.parts.roof.traverse(o => { o.castShadow = false; });   // stand-in key light from above
  // The street outside.
  const city = makeCity(R, { tower: false, offset: [11 - GX, -AIR.street - 0.9, L.z1 + 70 - (GZ + 2 * PITCH - 11)], expo: 1.3, fog: 0.0015 });
  if (S.on) city.traverse(o => { if (o.material) o.material.fog = false; });
  root.add(city);

  const lights = [];
  const n = q.lights;
  const spots = [[0, 4.6, 4], [0, 4.6, -8], [0, 4.6, -19], [0, 3.8, -31], [0, 6.5, 16], [0, 4.6, -2], [0, 4.6, -14]];
  spots.slice(0, Math.max(2, Math.min(n, 7) - (n > 4 ? 1 : 0))).forEach((p, i) => lights.push(light(R, root, { pos: p, color: i === 3 ? 0xb8d8e0 : 0xd8f0e4, intensity: i === 3 ? 10 : 22, range: 20 })));
  if (q.detail > 0) for (const x of [-5.6, 5.6]) { const s = shaft([x, 6.5, L.z1], [x - 3, 0, L.z1 - 13], 2.2, 3.2, 0xfff4d8, 0.05); root.add(s); }

  // ---- props
  const props = {};
  const det = props.detector = take(M, 'detector');
  const lamps = [];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x113311 }), geo = mergeGeometries([0.338, -0.338].map(z => new THREE.BoxGeometry(0.07, 0.08, 0.01).translate(-0.38 + i * 0.0845, L.detector.h + 0.1, z)));
    det.add(new THREE.Mesh(geo, m)); lamps.push(m);
  }
  const alarm = glow(0xff2010, 1.6, 1.5); alarm.position.set(0, L.detector.h + 0.1, -0.4); alarm.visible = false; det.add(alarm);
  const bagA = take(M, 'bag'), bagB = take(M, 'bagopen'); bagB.visible = false; props.bag = group(bagA, bagB);
  props.revdoor = take(M, 'revdoor');
  const dl = take(M, 'liftL'), dr = take(M, 'liftR'); props.lift = group(dl, dr); dl.position.z = dr.position.z = -0.12;
  const call = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.01), new THREE.MeshBasicMaterial({ color: 0x331a10 })); call.position.set(1.3, 1.28, B.z0 + 0.024); root.add(call);

  // destructible skins
  const skins = [];
  const mkSkin = (id, kind) => {
    const G = new THREE.Group(), st = [0, 1, 2].map(k => { const o = take(M, kind + k); o.visible = k === 0; G.add(o); return o; });
    const rub = kind === 'skin' ? [0, 1].map(k => { const o = take(M, 'rubble' + k); o.visible = false; o.rotation.y = r() * 6.28; G.add(o); return o; }) : [];
    if (kind === 'skin') st.forEach(o => { o.rotation.y = (skins.length % 4) * Math.PI / 2; });
    else st.forEach(o => { o.position.z = 0.07; });
    G.userData.skin = { st, rub, k: 0, kind, id, shown: 0 }; skins.push(G); props[id] = G;
  };
  for (const [id, p] of Object.entries(g.setDef.props)) if (p.kind === 'pillar') mkSkin(id, 'skin'); else if (p.kind === 'panel') mkSkin(id, 'panel');

  // ---- debris, brass, dust
  const D = Math.max(0.25, q.debris);
  const chips = new Chips(rockGeo(5), new THREE.MeshStandardMaterial({ color: 0x7c827c, roughness: 0.85, flatShading: true }), Math.round(900 * D));
  const bg = new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6); bg.rotateZ(Math.PI / 2);
  const brass = new Chips(bg, new THREE.MeshStandardMaterial({ color: 0xd0a040, roughness: 0.3, metalness: 1 }), Math.round(2500 * D), { bounce: 0.4 });
  const dust = new Puffs(Math.round(300 * Math.max(0.3, q.particles)), { drag: 1.8, grav: -0.08 });
  const fire = new Puffs(160, { kind: 'smoke', add: true, drag: 1.6, grav: -2 });
  const decals = await Decals.make(R, 400), floorD = await Decals.make(R, 120, { opacity: 0.8 });
  const fog = haze([-8, 0.3, -36, 8, 3.5, 8], Math.round(70 * Math.max(0.3, q.particles)), { color: 0x8fa398, k: 0, size: [4, 8] });
  root.add(chips.mesh, brass.mesh, dust.mesh, fire.mesh, decals.mesh, floorD.mesh, fog);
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
    if (scattered && scatter[scattered - 1].key > v) { brass.clear(); chips.clear(); floorD.clear(); scattered = 0; for (const s of skins) s.userData.skin.shown = 0; }
    for (; scattered < scatter.length && scatter[scattered].key <= v; scattered++) {
      const c = scatter[scattered];
      if (c.kind === 0) brass.add([c.x, 0.007, c.z], [0, 0, 0], 1 + c.s * 0.5, { rest: true });
      else if (c.kind === 1) chips.add([c.x, 0.015, c.z], [0, 0, 0], 0.015 + c.s * 0.05, { rest: true });
      else floorD.add(7, [c.x, 0.006, c.z], [0, 1, 0], 1.5 + c.s * 2.5, c.s * 6);
    }
    fog.userData.k.value = v * 0.32; fog.visible = v > 0.02;
    if (S.on) S.fog.density = 0.008 + v * 0.014;
    if (mirror?.material.uniforms) mirror.material.uniforms.k.value = 0.4 * (1 - v * 0.5);
  };

  let live = false;
  const setSkin = (pr, G) => {
    const sk = G.userData.skin, v = pr.state, k = v > 0.66 ? 2 : v > 0.25 ? 1 : 0;
    const want = Math.floor(v * 14);
    if (want < sk.shown) { decals.clear(); for (const s of skins) s.userData.skin.shown = 0; }
    const s = rng(sk.id.charCodeAt(1) * 7 + sk.id.charCodeAt(2) * 131 + sk.id.length);
    for (let i = 0; i < want; i++) {
      const f = Math.floor(s() * 4), u = (s() - 0.5), y = 0.5 + s() * 2.4, size = 0.18 + s() * 0.4, cell = s() < 0.75 ? Math.floor(s() * 4) : 14;
      if (i < sk.shown) continue;
      if (sk.kind === 'skin') { const nx = [1, -1, 0, 0][f], nz = [0, 0, 1, -1][f], h = L.pillarS / 2; decals.add(cell, [pr.pos[0] + nx * h + nz * u, y, pr.pos[2] + nz * h + nx * u], [nx, 0, nz], size, i); }
      else { const nx = Math.sin(pr.rot[1]); decals.add(cell, [pr.pos[0] + nx * 0.07, pr.pos[1] + 0.2 + y * 0.8, pr.pos[2] + u * 2.6], [nx, 0, 0], size, i); }
    }
    sk.shown = want;
    if (k !== sk.k) {
      sk.st.forEach((o, i) => { o.visible = i === k; }); sk.rub.forEach((o, i) => { o.visible = i === k - 1; });
      if (live && k > sk.k) {
        const c = [pr.pos[0], 1.6, pr.pos[2]];
        for (let i = 0; i < 4; i++) { const d = sk.kind === 'skin' ? [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]][i] : [Math.sin(pr.rot[1]), 0, 0]; const p = [c[0] + d[0] * 0.7, 1 + r() * 1.5, c[2] + d[2] * 0.7]; chips.burst(p, Math.round(10 * D) + 2, { dir: d, speed: 3, size: 0.06, radius: 0.8 }); dust.burst(p, 3, { dir: d, speed: 1.5, size: 1.2, color: 0x9aa49c, alpha: 0.4, life: 3 }); }
      }
      sk.k = k;
    }
  };

  // ---- the blast out of the lift
  const blastLight = n > 4 ? light(R, root, { pos: [0, 2, B.z0 + 3], color: 0xff8030, intensity: 120, range: 30 }) : null; blastLight?.set(0);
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

  let t = 0, alarmOn = 0, alarmK = 0, emberT = 0;
  const st = id => G.props.get(id)?.state || 0; let G = g;
  const api = {
    cache: true, noPlaceholders: true, props, held: id => held(V, id),
    resume(g2) { G = g2; S.apply(); live = false; },
    onProp(pr, obj) {
      if (obj.userData.skin) setSkin(pr, obj);
      else if (pr.id === 'detector') alarmOn = pr.state;
      else if (pr.id === 'bag') { bagA.visible = pr.state < 0.5; bagB.visible = !bagA.visible; }
    },
    onFx(name, o) {
      if (!o.pos) return false;
      if (name === 'debris' && (o.surface === 'stone' || !o.surface)) {
        const d = o.dir || o.normal || [0, 1, 0], s = o.scale || 1;
        chips.burst(o.pos, Math.round((4 + 8 * s) * D) + 1, { dir: [d[0], d[1] + 0.3, d[2]], speed: 2.5 + s * 1.5, size: 0.025 + s * 0.02 });
        dust.burst(o.pos, 2, { dir: d, speed: 1.2, size: 0.5 + s * 0.5, color: 0xa0aaa2, alpha: 0.35, life: 2.2 });
        return !V.fx?.chip;
      }
      if (name === 'brass_rain') { for (let i = 0; i < 6 * D + 2; i++) brass.add([o.pos[0] + (r() - 0.5) * 0.6, Math.max(0.8, o.pos[1]), o.pos[2] + (r() - 0.5) * 0.6], [(r() - 0.5) * 3, 1 + r() * 2, (r() - 0.5) * 3], 1.3, { flat: true }); return !V.fx?.chip; }
      if (name === 'impact' && o.surface === 'stone' && r() < 0.3) dust.burst(o.pos, 1, { dir: o.normal || [0, 1, 0], speed: 0.8, size: 0.3, color: 0xa0aaa2, alpha: 0.3, life: 1.2 });
      return false;
    },
    update(dt, rdt, g2) {
      G = g2; t += dt;
      setWreck(st('wreck'));
      for (const s of skins) { const pr = G.props.get(s.userData.skin.id); if (pr) setSkin(pr, s); }
      live = true;
      const lo = st('lift'); dl.position.x = -lo * 0.78; dr.position.x = lo * 0.78;
      props.revdoor.rotation.y = st('revdoor') * 2.2;
      call.material.color.setRGB(...(st('liftcall') ? [4, 1.2, 0.4] : [0.2, 0.08, 0.04]));
      alarmK += ((alarmOn ? 1 : 0) - alarmK) * Math.min(1, dt * (alarmOn ? 5 : 3)); if (!dt) alarmK = alarmOn;
      lamps.forEach((m, i) => { const on = i < 2 || alarmK * 10 > i; if (i < 2) m.color.setRGB(0.2, 2.5, 0.5); else if (on && (t * 6) % 1 > 0.25) m.color.setRGB(4, 0.3, 0.2); else m.color.setRGB(0.12, 0.02, 0.02); });
      alarm.visible = alarmK > 0.5; alarm.material.opacity = 0.5 + 0.5 * Math.sin(t * 18);
      blast(st('blast'));
      if (blasted && !real && (emberT -= dt) <= 0) { emberT = 0.08; fire.add([(r() - 0.5) * 1.4, 0.3 + r(), B.z0 + 0.4], [0, 2 + r() * 2, 0.5], 1, 1, 2.2, warm, 0.6); }
      chips.update(dt); brass.update(dt); dust.update(dt); fire.update(dt); fog.userData.update(dt); city.userData.update(dt);
    },
    dispose() { S.dispose(); dust.dispose(); fire.dispose(); mirror?.dispose?.(); },
  };
  return api;
}
