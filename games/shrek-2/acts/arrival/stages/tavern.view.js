import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, part, ambience, damp } from '../art/stage.js';
import { terrain, water, sky, treeline, range } from '../art/land.js';
import { plant, scatter } from '../art/flora.js';
import { sign, put, canvasTex, fitText, halos, shaft, standIn, Decals } from '../art/dress.js';
import { fbm, smooth } from '../../../core/math.js';
import { rectOut } from '../lib/geo.js';

const H = (x, z) => {
  const w = Math.min(1, Math.max(0, (Math.abs(x) - 6) / 20)), c = 24 + w * 6 * Math.sin(x / 23), hw = 6.4 + w * 3 * Math.sin(x / 11);
  const gully = smooth((hw - Math.abs(z - c)) / (3 + w * 3));
  const out = Math.min(rectOut(x, z, -15, -11, 23, 18), rectOut(x, z, -10, 30, 10, 200));
  const hill = out > 0 ? smooth((out - 6) / 70) * (3 + 16 * fbm(x / 60 + 3, z / 60, 3, 7)) * (z > 30 ? 0.4 : 1) : 0;
  return -6 * gully + hill * (1 - gully * 0.7) - 0.02;
};

export async function build(ctx) {
  const S = await setup(ctx, 'tavern'), day = S.variant === 'day';
  placeAll(S.kit, S.root, n => n === 'static' || n === 'shell' || n === 'grounds');
  S.lamps(day ? 0.25 : 1, 1.1);
  await sky(S, day ? 'day' : 'moonlit');
  ambience(S, day ? { sky: '#e8c8a0', ground: '#5a4028', fill: 0.9, sun: 1.8 } : { sky: '#a08070', ground: '#302018', fill: 0.6, sun: 0.8 });

  // grounds
  const lane = (x, z) => Math.max(1 - smooth((Math.abs(x - Math.sin(z / 9) * 0.6) - 2.5) / 2), 1 - smooth((rectOut(x, z, -8, 7, 16, 14) - 0.5) / 3));
  await terrain(S, { bounds: [-160, -140, 160, 180], focus: [-40, -30, 45, 70], cell: 0.8, height: H,
    layers: [{ set: 'grass', color: day ? '#7a8a48' : '#6a7a68', scale: 4 }, { set: 'dirt', color: '#8a7c70', scale: 4 }, { set: 'rock', color: '#7a7880', scale: 6 }],
    splat: (x, z, y, ny) => [lane(x, z) + (fbm(x / 5, z / 5, 2, 4) - 0.5) * 0.6, smooth((0.85 - ny) * 5)], more: { water: -5 } });
  await water(S, { kind: 'river', pos: [0, -5, 24], size: [300, 30], height: H, flow: [1, 0] });
  const ok = (x, z) => rectOut(x, z, -16, -12, 24, 17) > 2 && !(Math.abs(x) < 11 && z > 28) && H(x, z) > -0.5;
  await plant(S, 'dead', [[-6, 0, 12, 1.3, 0.5], [17.5, 0, 11, 1.5, 2], [-14, H(-14, 42), 42, 2.2, 1], [17, H(17, 38), 38, 2.4, 4]]);
  await plant(S, 'dead', scatter(S, 30, [-70, -50, 70, 80], (x, z) => ok(x, z) && !(z > 30 && Math.abs(x) < 22), { height: H, s: [1.2, 2.4], gap: 8 }), { lo: true });
  await plant(S, 'pine', scatter(S, 60, [-120, -110, 120, 120], (x, z) => ok(x, z) && Math.hypot(x - 4, z - 10) > 38, { height: H, s: [1.2, 2.2] }), { lo: true, shadow: false, tint: '#a0b0a8' });
  if (day) await plant(S, 'oak', scatter(S, 24, [-80, -70, 80, 80], (x, z) => ok(x, z) && Math.hypot(x - 4, z - 10) > 26, { height: H, s: [1.2, 1.8] }), { lo: true });
  await plant(S, 'bush', scatter(S, 30, [-40, -30, 45, 60], (x, z) => ok(x, z) || (Math.abs(x) > 26 && z < 16), { height: H, s: [0.8, 1.6] }), { tint: '#a8b098' });
  S.cover(day ? 'grass' : 'drygrass', [-30, -20, 36, 60], { height: H, mask: (x, z) => lane(x, z) < 0.3 && H(x, z) > -0.5 && rectOut(x, z, -11, -11, 16, 8) > 0.5, density: 0.5, max: 1200 });
  treeline(S, { r: 150, h: 34, y: 5, color: '#2e3a34', top: '#4a5a50' });
  range(S, { r: 500, h: 90, y: 0, color: '#5a6070', seed: 8, sharp: 1.2 });

  // signs
  const sg = S.add(part(S.kit, 'applesign')); sg.rotation.y = -0.7;
  const face = canvasTex(512, 512, (x, w, h) => {
    x.save(); x.translate(w / 2, h / 2); x.rotate(-0.25);
    fitText(x, ['The', 'Poison', 'Apple'], 0, 10, 380, 330, { color: '#f0e0c0', style: 'italic', stroke: '#3a1a0a' }); x.restore();
  });
  const fm = new THREE.MeshStandardMaterial({ map: face, transparent: true, alphaTest: 0.3, roughness: 0.8 }), fg = new THREE.PlaneGeometry(1.6, 1.6);
  for (const f of [1, -1]) { const m = new THREE.Mesh(fg, fm); m.position.z = f * 0.056; m.rotation.y = f > 0 ? 0 : Math.PI; sg.add(m); }
  S.onDispose(() => { face.dispose(); fm.dispose(); fg.dispose(); });
  S.tick((dt, t) => { sg.rotation.z = Math.sin(t * 1.3) * 0.03; });
  put(S, sign('The Poison\nApple', 1.7, 0.95, { bg: '#8a1e1a', color: '#f0c860', border: '#e0b040', style: 'italic' }), ...S.kit.extras.barsign);

  // doors
  const leaf = part(S.kit, 'prop_frontdoor', { placed: false }), hatch = part(S.kit, 'hatch', { placed: false }), eye = part(S.kit, 'eye', { placed: false });
  leaf.add(hatch, eye); eye.visible = false;

  // lights
  const inside = [];
  const L = (...a) => { const l = S.light(...a); inside.push(l); return l; };
  L([-3.5, 3.2, 1.5], '#ffa860', 16, 13, { flicker: 0.1 }); L([3.5, 3.2, 1.5], '#ffa860', 16, 13, { flicker: 0.1 });
  L([6.8, 1.1, -4.8], '#ff8030', 22, 12, { flicker: 0.35 });
  L([0, 2.8, -2.8], '#ffb070', 10, 9, { flicker: 0.1 }); L([-6.5, 2.4, 0], '#ffa860', 7, 7); L([0, 2.6, 6], '#ffa860', 7, 7);
  const back = S.light([12.2, 3, -1.5], day ? '#ffd8a8' : '#ffb070', day ? 12 : 6, 9);
  const moonL = S.light([12, 2.6, 1.5], day ? '#fff0d8' : '#90b0ff', day ? 10 : 12, 9, { target: [12.5, 0.9, -1], angle: 0.5, always: true });
  shaft(S, [12, 2.1, 3.2], [12.6, 0.6, -1.4], 0.8, 1.1, day ? '#ffe8c0' : '#90b0ff', day ? 0.05 : 0.14);
  S.light([0, 3, 9], '#ffb060', day ? 4 : 18, 12, { flicker: 0.15 });
  S.light([5, 3.5, 10.5], '#ffb060', day ? 2 : 8, 8);
  if (!day) { S.light([-5, 2, 9], '#ff9a50', 8, 8); S.light([0, 8, 30], '#8098e0', 30, 30, { haze: 0.3 }); }
  const glows = halos(S, S.kit.extras.lamps.map(([x, y, z]) => [x, y, z, 1.1]), { k: day ? 0.15 : 0.35 });
  await standIn(S);

  const D = new Decals();
  for (const [x, z] of [[-4, 2.5], [4.5, 3], [5, -0.5]]) D.add('shadow', [x, 0.01, z], 2.6, 2.6, 'up', 0, 0.6).add('stain', [x + 0.8, 0.01, z + 0.6], 1.2, 1.2, 'up', x, 0.5);
  D.add('shadow', [0, 0.01, -3.6], 11, 1.6, 'up', 0, 0.5);
  D.add('grime', [-9 + 0.01, 3.8, -5], 2, 2, Math.PI / 2, 0, 0.6).add('crack', [9 - 0.01, 2.2, -3.6], 1.5, 1.5, -Math.PI / 2, 0, 0.6).add('poster', [8.99, 1.8, 1.0], 0.6, 0.8, -Math.PI / 2, 0.05, 1)
    .add('notice', [-8.99, 1.7, 2.6], 0.6, 0.8, Math.PI / 2, -0.05, 1).add('poster', [-3.6, 1.8, 6.99], 0.6, 0.8, Math.PI, 0.04, 1).add('moss', [-7.5, 0.8, 7.41], 2.5, 1.6, 0, 0, 0.7).add('ivy', [14.3, 2.2, 3.41], 1.6, 2.6, 0, 0, 0.9)
    .add('puddle', [2, 0, 12], 2.5, 2, 'up', 1, 0.8).add('puddle', [-3, 0, 36], 2, 2.5, 'up', 2, 0.8).add('crack', [14.99, 2.5, -2.5], 1.4, 1.4, -Math.PI / 2, 0, 0.6);
  await D.build(S);

  let dark = 0, want = 0;
  S.hooks.dark = on => { want = on ? 1 : 0; };
  S.tick(dt => {
    if (dark === want) return; dark = damp(dark, want, 4, dt); if (Math.abs(dark - want) < 0.01) dark = want;
    for (const l of inside) l.set(l.base * (1 - dark));
    back.set(back.base * (1 - dark)); moonL.set(moonL.base * (1 + dark * 0.6));
    if (glows) glows.visible = dark < 0.5;
  });

  const out = done(S, { cache: true, resume: () => { want = 0; }, doors: { frontdoor: { leaves: [{ obj: leaf, hinge: -1, dir: 1 }], swing: -1 }, backdoor: { swing: 1 } } });
  const fd = S.props.frontdoor, set = fd.userData.set;
  fd.userData.set = (s, p) => { set(s, p); const open = !!p.data.hatch; hatch.position.x = open ? 0.6 : 0; hatch.position.z = open ? -0.12 : 0; eye.visible = open && s < 0.1; };
  return out;
}
