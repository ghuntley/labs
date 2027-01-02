import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, bindProp, part, ambience } from '../art/stage.js';
import { terrain, water, sky, treeline } from '../art/land.js';
import { plant, scatter, leaves } from '../art/flora.js';
import { canvasTex, fitText, halos, shaft, standIn, Decals } from '../art/dress.js';
import { terrain as H, trackDist, TREES, WATER, BATH, POND } from './swamp.js';
import { fbm, smooth, clamp } from '../../../core/math.js';

export async function build(ctx) {
  const S = await setup(ctx, 'swamp'), night = S.variant === 'night';
  placeAll(S.kit, S.root, n => n === 'static');
  const glowW = part(S.kit, 'windowglow'); S.add(glowW);
  await sky(S, night ? 'moonlit' : 'swamp', night ? { density: 0.012 } : { preset: ['#6a8a80', '#c9c49a', '#f0e6c8', 0.5], fog: '#a8a67a', density: 0.011, sun: { color: '#ffd9a0', intensity: 3.2 } });
  if (!night) ambience(S, { sky: '#d8dcc0', ground: '#5a4a2a', fill: 1.0 });

  const yard = (x, z) => { const e = Math.hypot((x - 0.5) / 11, (z - 5) / 13); return Math.max(1 - smooth((e - 0.75) / 0.4), 1 - smooth((trackDist(x, z) - 1.8) / 2)); };
  await terrain(S, { bounds: [-130, -120, 130, 150], focus: [-30, -30, 40, 60], cell: 1, height: H, macro: 0.5,
    layers: [{ set: 'grass', color: '#6f7a34', scale: 4 }, { set: 'dirt', color: '#a88a62', scale: 4 }, { set: 'mud', color: '#6a5236', scale: 3, rough: 0.5 }],
    splat: (x, z, y) => { const n = fbm(x / 6, z / 6, 2, 3); return [clamp(yard(x, z) + (n - 0.5) * 0.5), clamp(smooth((-y - 0.02) * 5) + (Math.hypot(x - BATH[0], z - BATH[1]) < 4.5 ? 1 : 0) + (n > 0.62 ? 0.6 * yard(x, z) : 0)), 0.85 + 0.25 * n]; } });
  await water(S, { kind: 'swamp', pos: [POND[0] + 2, WATER, POND[1]], size: [26, 32], height: H, scum: 0.35, color: '#2a2c14', shallow: '#4a4626' });
  await water(S, { kind: 'mud', pos: [BATH[0], -0.2, BATH[1]], radius: 2.9, depth: 1, color: '#4a3018', shallow: '#6a4828', rough: 0.5 });

  treeline(S, { r: 110, h: 26, center: [0, 10], color: night ? '#101820' : '#4a5428', top: night ? '#1a2634' : '#7a8040' });
  // trees
  const kinds = ['swamp', 'willow', 'oak'], scale = [1 / 0.8, 1 / 0.55, 1 / 0.5];
  for (let i = 0; i < 3; i++) await plant(S, kinds[i], TREES.filter(t => t[3] === i).map(([x, z, r]) => [x, H(x, z), z, clamp(r * scale[i] * 0.7, 0.9, i ? 1.4 : 1.5)]), { tint: i === 2 ? '#d0c890' : '#e8e0b0' });
  await plant(S, 'swamp', scatter(S, 45, [-120, -110, 120, 140], (x, z) => Math.abs(x) > 58 || z < -55 || z > 75, { s: [1.2, 2], gap: 9 }), { lo: true, shadow: false });

  // shaggy moss over the stump's shoulders
  await leaves(S, F => {
    const { L, V3, lin, r } = F;
    for (const [x, y, z, t] of S.kit.extras.moss) for (let i = 0; i < S.n(3, 1); i++) {
      const a = Math.atan2(x, z + 14), d = V3(Math.sin(a), 0, Math.cos(a)), side = V3(d.z, 0, -d.x), len = r.range(1.2, 2.6) * (1.2 - t * 0.5);
      const top = V3(x + r.range(-0.5, 0.5), y + r.range(0.1, 0.9), z + r.range(-0.4, 0.4)).addScaledVector(d, -0.3);
      const sp = [0, 0.25, 0.5, 0.75, 1].map(u => top.clone().addScaledVector(d, 0.25 + (0.5 + t * 0.6) * Math.sin(u * 1.5)).add(V3(0, -u * len, 0)));
      L.strip(sp, side, 0.75, 'grass', lin('#8a9a3a', r.range(0.7, 1.15)), { fold: 0.25, w: 0.15, n: V3(d.x * 0.7, 0.7, d.z * 0.7).normalize() });
    }
  });

  // The bank west of the mud bath stays open for cameras.
  const bank = (x, z) => x > 8 && x < 20 && Math.abs(z - BATH[1] - 0.5) < 5.5;
  const clear = (x, z) => !bank(x, z) && yard(x, z) < 0.25 && Math.hypot(x, z + 14) > 7 && H(x, z) > -0.1 && Math.hypot(x + 12, z + 6) > 2.2;
  await plant(S, 'grass', scatter(S, 700, [-40, -35, 40, 60], clear, { s: [0.8, 1.6] }), { tint: '#d8d8a0' });
  S.cover('tallgrass', [-35, -30, 38, 55], { mask: clear, color: '#7a8a38', density: 0.5, max: 1500 });
  S.cover('mushrooms', [-30, -28, 30, 45], { mask: clear, count: 120, scale: 1.6 });
  S.cover('pebbles', [-10, -8, 10, 30], { mask: (x, z) => yard(x, z) > 0.6, count: 200 });
  await plant(S, 'reeds', scatter(S, 500, [-30, -30, 40, 40], (x, z) => (H(x, z) < 0.05 && H(x, z) > -0.6 && x > 15 && !bank(x, z) && Math.hypot(x - BATH[0], z - BATH[1]) > 3.6) || (clear(x, z) && fbm(x / 8, z / 8, 2, 9) > 0.6), { s: [0.7, 1.3] }));
  await plant(S, 'fern', scatter(S, 260, [-35, -30, 35, 55], clear, { s: [0.8, 1.8] }), { tint: '#c8d0a0' });
  await plant(S, 'bush', scatter(S, 60, [-40, -35, 40, 60], (x, z) => clear(x, z) && Math.hypot(x, z - 5) > 16, { s: [0.8, 1.8] }), { tint: '#c0c890' });
  // lily pads
  const pad = new THREE.CircleGeometry(0.4, 10, 0.3, 5.8).rotateX(-Math.PI / 2), pads = scatter(S, 70, [18, -22, 36, 2], (x, z) => H(x, z) < -0.5 && Math.hypot(x - BATH[0], z - BATH[1]) > 4, { s: [0.6, 1.5] });
  const pm = new THREE.InstancedMesh(pad, new THREE.MeshStandardMaterial({ color: '#5a7a2a', roughness: 0.5 }), Math.max(1, pads.length)), m4 = new THREE.Matrix4();
  pads.forEach(([x, , z, s], i) => pm.setMatrixAt(i, m4.makeRotationY(i).scale(new THREE.Vector3(s, 1, s)).setPosition(x, WATER + 0.02, z))); pm.count = pads.length; pm.receiveShadow = true; S.add(pm);
  S.onDispose(() => { pad.dispose(); pm.material.dispose(); });

  // the repainted sign
  const sg = bindProp(S, 'sign');
  const face = canvasTex(512, 400, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.save(); x.translate(w / 2, 70); x.rotate(-0.05); fitText(x, 'BEWARE!', 0, 0, 400, 90, { color: '#8a1e14', font: 'Georgia, serif' }); x.restore();
    for (const [cx, c, hair] of [[190, '#7d9a3a', 0], [320, '#8fae4a', 1]]) {
      x.fillStyle = c; x.strokeStyle = '#3a2a14'; x.lineWidth = 6; x.beginPath(); x.ellipse(cx, 210, 58, 62, 0, 0, 7); x.fill(); x.stroke();
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(cx + s * 45, 175); x.lineTo(cx + s * 80, 150); x.lineWidth = 14; x.strokeStyle = c; x.stroke(); }
      if (hair) { x.fillStyle = '#b0401a'; x.beginPath(); x.ellipse(cx, 165, 60, 30, 0, Math.PI, 0); x.fill(); }
      x.fillStyle = '#2a1a10'; for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * 20, 205, 7, 0, 7); x.fill(); }
      x.strokeStyle = '#2a1a10'; x.lineWidth = 6; x.beginPath(); x.arc(cx, 225, 24, 0.2, Math.PI - 0.2); x.stroke();
    }
    x.fillStyle = '#c02040'; x.beginPath(); x.moveTo(256, 160); x.bezierCurveTo(220, 130, 240, 110, 256, 130); x.bezierCurveTo(272, 110, 292, 130, 256, 160); x.fill();
    fitText(x, 'OGRES', w / 2, 335, 380, 90, { color: '#8a1e14' });
  });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.1), new THREE.MeshStandardMaterial({ map: face, transparent: true, alphaTest: 0.3, roughness: 0.9 })); sm.position.set(0, 1.45, 0.035); sm.userData.own = sm.userData.ownMat = true; sg.add(sm);

  const D = new Decals(); for (let i = 0; i < 12; i++) D.add(i % 3 ? 'stain' : 'leaves', [S.rand.range(-10, 10), 0.01, S.rand.range(-6, 22)], S.rand.range(1.5, 3), undefined, 'up', i, 0.45);
  D.add('shadow', [0, 0.01, -8], 9, 5, 'up', 0, 0.5); await D.build(S);

  if (night) {
    S.light([-3.2, 2, -9], '#ffa850', 14, 12, { flicker: 0.2 }); S.light([0, 2.5, -6.5], '#ffb060', 8, 10);
    halos(S, [[-3.6, 1.9, -9.6, 1.8]], { k: 0.4 });
    S.light([BATH[0] - 4, 3.5, BATH[1] + 1], '#ffc890', 22, 14, { haze: 0.1, always: true });
  } else {
    glowW.visible = false;
    for (const [x, z] of [[-8, 4], [6, 10], [12, -4], [-4, 20], [2, -2]]) shaft(S, [x - 24, 18, z + 14], [x, 0, z], 1.2, 3, '#ffe0a0', 0.05);
  }
  await standIn(S);
  const party = halos(S, [[-3.6, 1.9, -9.6, 2.5, '#ff80c0'], [0, 1.8, -8.3, 3, '#ffc060']], { k: 0.6, flicker: 0.4 }); party.visible = false;
  S.hooks.party = on => { party.visible = on; glowW.visible = on || night; };
  return done(S, { cache: true, reset: () => S.hooks.party(false), doors: { door: { swing: 1 } } });
}
