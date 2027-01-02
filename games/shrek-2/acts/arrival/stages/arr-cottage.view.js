import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, clamp } from '../art/stage.js';
import { make } from '../art/models.js';
import { terrain, sky, range, treeline } from '../art/land.js';
import { plant, scatter } from '../art/flora.js';
import { standIn, halos, sign, put, canvasTex, fitText, softTex, Decals } from '../art/dress.js';
import { terrain as T, IN } from './arr-cottage.js';
import { smooth, fbm, rng } from '../../../core/math.js';

const H = (x, z) => (x > 40 ? smooth((x - 12) / 25) * (2 + 10 * fbm(x / 35, z / 35, 3, 12)) + smooth((x - 40) / 20) * 12 : T(x, z));

// Fireflies that gather into the title and a heart.
function title(S) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 200; const x = c.getContext('2d');
  fitText(x, 'Shrek', 160, 60, 300, 110, { color: '#fff' });
  x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath();
  for (let i = 0; i <= 60; i++) { const t = (i / 60) * 6.283; x.lineTo(160 + 2.6 * 16 * Math.sin(t) ** 3, 150 - 2.6 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))); }
  x.stroke(); fitText(x, '2', 160, 150, 40, 50, { color: '#fff' });
  const d = x.getImageData(0, 0, 320, 200).data, pts = [], r = rng(3);
  for (let j = 0; j < 200; j += 2) for (let i = 0; i < 320; i += 2) if (d[(j * 320 + i) * 4 + 3] > 128 && r() < 0.7) pts.push([(i - 160) / 50, (100 - j) / 50]);
  const n = pts.length, P = new Float32Array(n * 3), from = pts.map(() => [r.range(-8, 8), r.range(-3, 5), r.range(-4, 4), r() * 0.4]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const m = new THREE.PointsMaterial({ map: softTex(), color: new THREE.Color(2.4, 2.6, 0.6), size: 0.15, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const o = new THREE.Points(g, m); o.position.set(0, 40, 8); o.visible = false; o.frustumCulled = false; o.renderOrder = 8; S.add(o);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.MeshBasicMaterial({ color: 0x120a10 })); back.position.z = -5; back.userData.own = back.userData.ownMat = true; o.add(back);
  let t = 0;
  S.hooks.title = on => { o.visible = !!on; t = 0; };
  S.tick((dt, time) => {
    if (!o.visible) return; t += dt / 1.8;
    for (let i = 0; i < n; i++) { const f = from[i], u = smooth(clamp((t - f[3]) / 0.8)), w = 0.02 * Math.sin(time * 6 + i); P[i * 3] = f[0] + (pts[i][0] - f[0]) * u + w; P[i * 3 + 1] = f[1] + (pts[i][1] - f[1]) * u + w; P[i * 3 + 2] = f[2] * (1 - u); }
    g.attributes.position.needsUpdate = true;
  });
  S.onDispose(() => { g.dispose(); m.dispose(); });
}

export async function build(ctx) {
  const S = await setup(ctx, 'arr-cottage'), morn = S.variant === 'morning';
  const parts = placeAll(S.kit, S.root); S.lamps(morn ? 0.3 : 1, 1.6);
  await sky(S);
  const road = (x, z) => (z > -4 ? 1 - smooth((Math.abs(x) - 1.6 + (fbm(x, z / 2, 2, 1) - 0.5)) / 0.8) : 0);
  await terrain(S, { bounds: [-300, -300, 300, 300], focus: [-60, -60, 60, 70], cell: 1, height: H,
    layers: [{ set: 'grass', color: '#6a9a3c', scale: 4 }, { set: 'dirt', color: '#b89870', scale: 4 }, { set: 'forest_floor', color: '#5a6a38', scale: 5 }],
    splat: (x, z, y) => [road(x, z), smooth((y - 1) / 3)] });
  range(S, { r: 320, depth: 200, h: 150, y: 0, color: '#6a7488', base: '#4a6a48', snow: '#f0f4ff', snowAt: 0.5, sharp: 1.7 });
  treeline(S, { r: 120, h: 24, y: 6, color: '#2e4a2a', top: '#4a6a34' });
  const out = (x, z) => (Math.abs(x) > 13 || z < -16 || z > 40) && !(Math.abs(x) < 4 && z > 0);
  const pines = scatter(S, 80, [-70, -70, 70, 80], out, { height: H, s: [1, 1.7], gap: 5 }), near = p => Math.hypot(p[0], p[2] - 5) < 35;
  await plant(S, 'pine', pines.filter(near));
  await plant(S, 'pine', pines.filter(p => !near(p)), { lo: true, shadow: false });
  await plant(S, 'oak', scatter(S, 16, [-50, -50, 50, 60], out, { height: H, s: [1, 1.4], gap: 6 }));
  await plant(S, 'bush', scatter(S, 40, [-20, -20, 20, 40], (x, z) => Math.abs(x) > 10 || z < -14, { height: H, s: [0.8, 1.5] }));
  S.cover('grass', [-20, -20, 20, 40], { height: H, mask: (x, z) => road(x, z) < 0.2, density: 0.7, max: 1600 });
  S.cover('flowers', [-16, -6, 16, 36], { height: H, mask: (x, z) => Math.abs(x) > 2.8, count: 500 });

  // the newlyweds' carriage
  const cart = await make('onion', S.V, {}); put(S, cart, 8, 0, -3, -0.5);

  const st = canvasTex(512, 400, (x, w) => { fitText(x, ['Honeymoon', 'Hideaway'], w / 2, 150, 400, 170, { color: '#fff8f0', style: 'italic', stroke: '#b04a70' }); fitText(x, 'Do not disturb', w / 2, 290, 220, 44, { color: '#fff8f0' }); });
  put(S, sign('', 1.9, 1.5, { map: st, bg: null }), -4 + 0.1, 3.05, 12, Math.PI / 2);

  if (!morn) { halos(S, [[-2.9, 1.8, -3.8, 1.6], [2.9, 1.8, -3.8, 1.6], [0, 5, -3.8, 1.8]], { k: 0.3 }); S.light([0, 2.5, -2], '#ffb868', 10, 10); }
  S.light([0, 2.4, -5.4], '#ffb868', 6, 5);
  // interior
  const [ix] = IN;
  S.light([ix, 3, 0.5], '#ffd0a0', 18, 12, { always: true }); S.light([ix, 2.2, 2.5], '#ffe0c0', 10, 8, { always: true, haze: 0 }); S.light([ix + 2.6, 2.4, -1.8], '#ffe0e8', 8, 7, { always: true }); S.light([ix - 3.5, 2, 1], '#ffc890', 6, 8);
  halos(S, [[ix - 1, 2.1, -3.75, 0.5], [ix + 1.6, 2.1, -3.75, 0.5], [57.5, 1.15, 3.2, 0.6]], { k: 0.35 });
  const D = new Decals(); D.add('shadow', [57, 0.01, -2.6], 3.4, 3.4, 'up', 0, 0.5).add('shadow', [8, 0.02, -3], 5, 6, 'up', -0.5, 0.5); await D.build(S);
  title(S);
  await standIn(S);
  // Only one of the two sets is ever in view.
  const outside = S.root.children.filter(c => c !== parts.interior);
  let was = null;
  S.tick((dt, t, g) => { const inside = g.cam.pos[0] > 45; if (inside === was) return; was = inside; parts.interior.visible = inside; for (const c of outside) if (c.name.startsWith('flora') || c === parts.static || c === cart) c.visible = !inside; });
  return done(S, { reset: () => S.hooks.title?.(false), doors: { door: { swing: -1 } } });
}
