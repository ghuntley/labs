import { stage, THREE, TX, instances, lightning } from './kit.js';
import { wetGlobals, hide, hullMat, sleeperMat, cradle, setDetail } from './womb.js';
import { bake } from './pbr.js';

// Rows of pods on a tower too far off to model: the structure, its relief and the glow of the pods.
const towerMaps = () => TX.once('tower', () => {
  const N = 512, layer = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c.getContext('2d', { willReadFrequently: true }); };
  const A = layer(), H = layer(), E = layer(), r = TX.rng(3), grey = v => `rgb(${v | 0},${v | 0},${v | 0})`;
  A.fillStyle = '#1c2a2c'; A.fillRect(0, 0, N, N); H.fillStyle = grey(60); H.fillRect(0, 0, N, N); E.fillStyle = '#000'; E.fillRect(0, 0, N, N);
  for (let i = 0; i < 700; i++) {
    const x = r() * N, y = r() * N, w = 1 + r() * 5, h = 10 + r() * 60, k = r();
    A.fillStyle = `rgba(70,110,115,${k * 0.35})`; A.fillRect(x, y, w, h); H.fillStyle = grey(50 + k * 60); H.fillRect(x, y, w, h);
  }
  for (let row = 0; row < 8; row++) {
    const cy = row * 64 + 36;
    A.fillStyle = '#2a3c3e'; A.fillRect(0, cy - 30, N, 8); H.fillStyle = grey(150); H.fillRect(0, cy - 30, N, 8);
    for (let i = 0; i < 32; i++) {
      const cx = i * 16 + 8 + (row % 2) * 8, k = 0.45 + r() * 0.55;
      for (const [c, col] of [[A, '#3a5052'], [H, grey(170)]]) { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy - 4, 8, Math.PI, 0); c.stroke(); }
      A.fillStyle = '#4a1820'; A.beginPath(); A.ellipse(cx, cy, 6, 11, 0, 0, 7); A.fill();
      const b = H.createRadialGradient(cx, cy, 1, cx, cy, 12); b.addColorStop(0, grey(240)); b.addColorStop(1, 'rgba(90,90,90,0)'); H.fillStyle = b; H.beginPath(); H.ellipse(cx, cy, 7, 12, 0, 0, 7); H.fill();
      const g = E.createRadialGradient(cx, cy, 1, cx, cy, 11); E.globalAlpha = k; g.addColorStop(0, '#f08a80'); g.addColorStop(0.4, '#a01c2c'); g.addColorStop(1, 'rgba(90,10,20,0)');
      E.fillStyle = g; E.beginPath(); E.ellipse(cx, cy, 8, 13, 0, 0, 7); E.fill(); E.globalAlpha = 1;
      if (i % 2) { E.fillStyle = 'rgba(200,240,255,.9)'; E.beginPath(); E.arc(cx + 8, cy - 16, 1.8, 0, 7); E.fill(); }
    }
  }
  const a = A.getImageData(0, 0, N, N).data, h = H.getImageData(0, 0, N, N).data, e = E.getImageData(0, 0, N, N).data, n = TX.noise(61, N, 4, 8);
  const lin = v => (v / 255) ** 2.2;
  const T = bake(N, (u, v, k, o) => {
    const p = k * 4, ht = h[p] / 255;
    o[0] = lin(a[p]); o[1] = lin(a[p + 1]); o[2] = lin(a[p + 2]); o[3] = ht;
    o[4] = 0.5 + 0.5 * Math.min(1, ht * 1.6); o[5] = ht > 0.7 ? 0.25 : 0.45 + (n[k] - 0.5) * 0.6; o[6] = 0;
  }, 3);
  const glow = new THREE.DataTexture(new Uint8Array(e.buffer), N, N); glow.colorSpace = THREE.SRGBColorSpace;
  glow.wrapS = glow.wrapT = THREE.RepeatWrapping; glow.magFilter = THREE.LinearFilter; glow.minFilter = THREE.LinearMipmapLinearFilter; glow.generateMipmaps = true; glow.needsUpdate = true;
  T.glow = glow;
  for (const t of Object.values(T)) t.repeat.set(2, 8);
  return T;
});
function towerMat() {
  const T = towerMaps();
  const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.nrm, roughnessMap: T.orm, aoMap: T.orm, roughness: 1, metalness: 0, emissive: 0xffffff, emissiveMap: T.glow, emissiveIntensity: 0.4 });
  m.name = 'pbr_tower'; m.userData.finish = false; return m;
}

export async function build(ctx) {
  const G = wetGlobals();
  setDetail(Math.min(4, ctx.q?.detail ?? 2));
  const S = await stage(ctx, 'tr-pods', { rt: {
    shell: () => hide(G, 'shell', { color: 0x26363a, rough: 0.32, gloss: 0.5, tile: 0.9, bump: 0.8, pom: 0.012, fine: true }),
    hide: () => hide(G, 'hide', { color: 0x1e2a2c, rough: 0.45, gloss: 0.3, bump: 1, tile: 1.6, fine: true, side: THREE.DoubleSide }),
    armour: () => hide(G, 'armour', { kind: 'plating', color: 0x4a5a60, rough: 0.38, metal: 1, gloss: 0.5, bump: 1, tile: 0.8, fine: true }),
    botarmour: () => hide(G, 'botarmour', { kind: 'plating', color: 0x5c7076, rough: 0.32, metal: 1, gloss: 0.6, tile: 1.2, fine: true }),
    hose: () => hide(G, 'hose', { color: 0x262e30, rough: 0.34, ribs: 28, bump: 1, gloss: 0.6, pom: 0.005 }),
    iron: () => hide(G, 'iron', { kind: 'iron', color: 0x66747a, rough: 0.32, metal: 1, gloss: 0.6, bump: 0.6, tile: 0.6 }),
    botshell: () => hide(G, 'botshell', { color: 0x24343a, rough: 0.4, gloss: 0.5, tile: 1.2 }),
    botiron: () => hide(G, 'botiron', { kind: 'iron', color: 0x5c7076, rough: 0.3, metal: 1, gloss: 0.6, tile: 1 }),
    bothose: () => hide(G, 'bothose', { color: 0x222a2c, rough: 0.38, gloss: 0.5, tile: 0.4 }),
    hull: () => hullMat(G, 'hero', { k: 0.5, opacity: 0.72, side: THREE.DoubleSide }),
    gel: () => hullMat(G, 'far', { k: 0.7, opacity: 1, side: THREE.DoubleSide }),
    gelmid: () => hullMat(G, 'mid', { k: 0.6, opacity: 0.5, clear: 1 }),
    sleeper: () => sleeperMat(G),
    infant: () => sleeperMat(G),
    tower: towerMat,
  } });
  S.ambient({ sky: 0x3a8a90, ground: 0x200810, hemi: 1.0, env: 0.35, bg: 0x0b2a2e, fog: [0x0e363a, 0.0085] });
  const R0 = 16, CZ = -16, step = 3.5 / R0;
  const at = (i, row) => { const a = (i + (row % 2 ? 0.5 : 0)) * step; return { p: [Math.sin(a) * R0, row * 6, CZ + Math.cos(a) * R0], yaw: a }; };
  // Detail falls off with distance from Neo's pod, and sooner on lower tiers.
  const tier = Math.min(4, S.q.detail ?? 2), [rHi, rMid, cols, rows] = [[0, 4, 5, 2], [0, 8, 7, 3], [6.5, 11, 9, 4], [8, 15, 9, 4], [11, 20, 9, 4]][tier];
  const hi = [], mid = [], lo = [];
  for (let row = -rows; row <= rows; row++) for (let i = -cols; i <= cols; i++) {
    if (!row && !i) continue;
    const t = at(i, row), d = Math.hypot(t.p[0], t.p[1], t.p[2]);
    (d < rHi ? hi : d < rMid ? mid : lo).push(t);
  }
  const far = [];
  for (const [n, l] of [['podhi', hi], ['podmid', mid], ['podlo', lo]]) {
    if (!l.length) { S.node(n)?.removeFromParent(); continue; }
    const grp = instances(S, n, l); if (n === 'podlo') far.push(grp);
  }
  const r = TX.rng(5), towers = [], spires = [];
  for (const [x, z, s] of [[-70, 110, 1.2], [75, 120, 1.3], [10, 230, 1.6], [-160, 40, 1.2], [170, 30, 1.4], [-120, 230, 1.5], [150, 260, 1.5], [-40, -120, 1.3], [90, -110, 1.2]]) towers.push({ p: [x, r() * 40 - 20, z], yaw: r() * 6, s: [s, 1.5, s] });
  for (const [x, z] of [[-120, 150], [120, 190], [-30, 320], [220, 120], [-230, 100], [0, -160]]) spires.push({ p: [x, r() * 50, z], s: 1 });
  if (tier < 2) { far.push(instances(S, 'towerlo', towers.slice(0, tier ? 7 : 5))); S.node('tower').removeFromParent(); far.push(instances(S, 'spire', spires.slice(0, 3))); }
  else { far.push(instances(S, 'tower', towers)); S.node('towerlo')?.removeFromParent(); far.push(instances(S, 'spire', spires)); }
  // outer shell of our own tower beyond the modelled arc
  const own = new THREE.Mesh(S.keep(new THREE.CylinderGeometry(R0 - 1, R0 - 1, 400, 32, 1, true)), S.mats.tower); own.position.set(0, 248, CZ); S.root.add(own); const own2 = own.clone(); own2.position.y = -248; S.root.add(own2);


  const key = S.light([1.2, 3.2, 1.6], 0x9fe8f0, 14, 12, { target: [0, 0.8, 0], angle: 0.8, shadow: true });
  const glow = S.light([0, 0.62, 0.7], 0xff1838, 0.2, 2, { only: 'chars', specular: 0.2 });
  S.light([-3, 2, -1], 0xcfefff, 8, 10);
  const rimL = S.light([-1.3, 2.2, -1.0], 0x80d8e8, 4, 5, { only: 'chars', bounce: 0 });
  const warm = S.light([-0.2, 1.0, -0.6], 0xff6a40, 1.2, 3, { only: 'chars', bounce: 0 }); warm?.set(0);
  const bl = S.light([10, -60, 60], 0x80c0ff, 3000, 200, { fixed: true }); bl?.set(0);
  lightning(S, { light: bl, where: () => [10 + Math.random() * 30, -40, -160, 70, 0.8] });
  S.relight({ fill: { key: 0.15, rim: 1.0, color: '#a8e0e8', rimColor: '#70d0e0' }, ambient: { intensity: 0.3 }, vignette: 0.6, grade: { contrast: 1.16, sat: 0.95, skin: 0.2, warm: 0.1 } }, c => c.close);

  const inside = cradle(S, G, tier);
  const baby = S.node('infant'), hero = S.node('hero'), mount = S.node('mount');
  // docbot
  const bot = S.node('docbot'); bot.removeFromParent(); const bg = new THREE.Group(); bg.add(bot); S.root.add(bg); S.props.docbot = bg;
  const arm = S.node('botarm'); arm.removeFromParent();
  const arms = [-1, 1].map(s => { const a = arm.clone(true); a.position.set(s * 0.6, -0.1, 0.2); a.scale.x = s; bg.add(a); return a; });
  S.sprite([0, 0.1, 0.8], 0x60d0ff, 1.2, 0.5, bg);
  let grip = 0; const aimV = new THREE.Vector3(), aimQ = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  S.onReset(() => { grip = 0; });
  for (const i of [-2, -1, 0, 1, 2]) { const t = at(i, 0); S.sprite([t.p[0] + Math.cos(t.yaw) * 1.75 - Math.sin(t.yaw) * 1.3, 1.7, t.p[2] - Math.sin(t.yaw) * 1.75 - Math.cos(t.yaw) * 1.3], 0xcfefff, 2.2, 0.35); }
  // Light thrown out of the ring lamps, and long shafts falling between the towers.
  const beams = [];
  const ring = (i, row) => {
    const t = at(i, row), c = Math.cos(t.yaw), s = Math.sin(t.yaw), x = t.p[0] + c * 1.75 - s * 1.4, y = t.p[1] + 1.7, z = t.p[2] - s * 1.75 - c * 1.4;
    beams.push(S.beam([x, y, z], [x + s * 4, y - 1.2, z + c * 4], { r0: 0.4, radius: 1.3, color: 0xa8e0f0, intensity: 0.18, fixed: true }));
  };
  const fall = (x, z) => beams.push(S.beam([x, 120, z], [x * 0.8, -80, z - 10], { r0: 6, radius: 14, color: 0x60c0d0, intensity: 0.9, raw: true, density: 0.04, falloff: 0.7, soft: 0.9, noiseScale: 0.08, fixed: true }));
  ring(0, 0); fall(-25, 70); ring(-1, 0); fall(30, 90); ring(1, 1); fall(-50, 170); ring(-1, -1); ring(1, 0); ring(-2, 1);
  // distant machines
  const swarm = []; for (let i = 0; i < 14; i++) swarm.push(S.sprite([0, 0, 0], 0x80e0ff, 4, 0.8));
  S.haze([[0, -30, 80, 120], [-60, 20, 100, 100], [60, -10, 90, 100], [0, 40, 150, 160], [0, -90, 90, 160]], 0x3a9aa0, 0.16);
  S.motes([0, 2, 4], [16, 10, 12], 200, 0x90e0e8, 0.02, 0.5);

  S.on((dt, rdt, g, c) => {
    G.wT.value += dt;
    const ex = S.fb ? 1 : S.R.steadyExposure || 1;
    G.wGain.value = 1 / Math.max(0.25, Math.min(8, ex));
    const under = !!c.under;
    inside.update(dt, g, c);
    baby.visible = !!c.infant;
    hero.visible = mount.visible = !under;
    // Close shots look back into the alcove, where the distant rows and towers are out of sight.
    const wide = !under && (!c.close || c.body?.to === 'peer');
    for (const f of far) f.visible = wide;
    for (const b of beams) b?.set(under ? 0 : c.close ? 0.5 : 1);
    warm?.set(under ? 1 : 0); key?.set(under ? 0 : 1); rimL?.set(under ? 0 : 1); glow?.set(under ? 0 : 1);
    if (inside.pup) { const e = inside.pup.S.mark('eye'); glow?.move(e[0] * 0.5, 0.64, e[2] + 0.45); }
    const neo = g.actors.get('neo'), live = neo && neo.visible;
    const head = live ? neo.eye : [0, 0.7, -0.3], bone = (n, x, y, z, d) => S.bone(neo, n, x, y, z) || d;
    const p = g.props.get('docbot'), st = p ? p.state : 0;
    bot.position.y = Math.sin(S.t * 2) * 0.05; bot.rotation.z = Math.sin(S.t * 1.3) * 0.04;
    grip += ((c.grab && live ? 1 : 0) - grip) * (dt ? Math.min(1, dt * 8) : 1);
    arms.forEach((a, i) => {
      const s = i ? 1 : -1; a.rotation.set(0.9 - st * 0.85 + Math.sin(S.t * 3 + i) * 0.05, -s * (0.1 + st * 0.25), 0); a.scale.z = 1;
      if (grip > 0.01) {
        // Close on the throat.
        const t = bone('neck', s * -0.07, 0.02, 0.03, [head[0] - s * 0.07, head[1] - 0.15, head[2]]);
        bg.updateMatrixWorld(); bg.worldToLocal(aimV.set(t[0], t[1], t[2])).sub(a.position);
        const l = aimV.length(); aimQ.setFromUnitVectors(Z, aimV.normalize()); a.quaternion.slerp(aimQ, grip); a.scale.z = 1 + (l / 1.6 - 1) * grip;
      }
    });
    swarm.forEach((sp, i) => { const a = S.t * (0.05 + i * 0.004) + i * 1.7, R = 50 + (i % 5) * 18; sp.position.set(Math.sin(a) * R, -40 + i * 7 + Math.sin(S.t + i) * 2, 60 + Math.cos(a) * R * 0.6); sp.scale.setScalar(c.swarm ? 7 : 4); });
  });
  return S.done();
}
