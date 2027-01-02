import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, bindProp, show, ambience } from '../art/stage.js';
import { flame, halos, shaft, motes, Decals, hasFx } from '../art/dress.js';
import { plant } from '../art/flora.js';
import { std } from '../art/mat.js';

export async function build(ctx) {
  const S = await setup(ctx, 'swamp-house'), night = S.variant === 'night', party = S.variant === 'party';
  placeAll(S.kit, S.root, n => n === 'static' || n === 'outside');
  show(S, night ? 'moonlight' : 'daylight');
  if (party) show(S, 'party');
  ambience(S, night ? { sky: '#c89060', ground: '#402818', fill: 0.5, sun: 0.6 } : { sky: '#e8c8a0', ground: '#5a4028', fill: 0.9, sun: 1.6 });

  bindProp(S, 'armchair'); bindProp(S, 'couch');
  // The fern on the stump gives way when a scene brings its own plant.
  const fern = show(S, 'fern');
  S.tick((dt, t, g) => { let own = false; for (const p of g.props.values()) if (p.temp && p.model === 'arr-plant') own = true; fern.visible = !own; });

  // fishbowl with two fish; state 1 turns them belly up
  const bowl = bindProp(S, 'fishbowl');
  const wm = new THREE.MeshStandardMaterial({ color: '#6a7a48', transparent: true, opacity: 0.45, roughness: 0.1, depthWrite: false });
  const wg = new THREE.LatheGeometry([[0, 0.01], [0.1, 0.01], [0.18, 0.1], [0.19, 0.2], [0.17, 0.26], [0, 0.26]].map(([r, y]) => new THREE.Vector2(r, y)), 16);
  const water = new THREE.Mesh(wg, wm); water.renderOrder = 2; bowl.add(water);
  const fg = new THREE.SphereGeometry(0.035, 10, 8).scale(0.5, 0.8, 1.3), tg = new THREE.ConeGeometry(0.03, 0.05, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1).translate(0, 0, -0.06);
  const fm = std('#f08a30', { roughness: 0.4 });
  const fish = [0, 1].map(i => { const f = new THREE.Group(); f.add(new THREE.Mesh(fg, fm), new THREE.Mesh(tg, fm)); bowl.add(f); return f; });
  let t = 0;
  bowl.userData.update = (dt, d, p) => {
    t += dt; const dead = p.state > 0.5;
    fish.forEach((f, i) => { const a = (dead ? 0.3 : t * 1.2) + i * 2.5; f.position.set(Math.cos(a) * 0.09, dead ? 0.24 : 0.13 + i * 0.05 + Math.sin(t * 2 + i) * 0.02, Math.sin(a) * 0.09); f.rotation.set(0, -a + Math.PI, dead ? Math.PI * 0.9 : 0); });
  };
  S.onDispose(() => { wm.dispose(); wg.dispose(); fg.dispose(); tg.dispose(); fm.dispose(); });

  // a glimpse of the swamp through the door
  await plant(S, 'swamp', [[-9, 0, 30, 1.1], [8, 0, 34, 1.2], [-2, 0, 44, 1.4], [16, 0, 24, 1], [-16, 0, 20, 1]], { lo: true, shadow: false });
  await plant(S, 'bush', [[-6, 0, 18, 1.5], [7, 0, 22, 1.6], [4, 0, 30, 2], [-10, 0, 24, 2]], { lo: true, shadow: false });

  S.light([0, 1.0, -3.7], '#ff8a40', night ? 26 : 16, 12, { flicker: 0.35 });
  S.light([1.95, 2.1, -3.9], '#ffc080', 8, 8, { flicker: 0.08 });
  S.light([0.5, 3.6, 0.5], night ? '#ffb070' : '#ffd8a8', night ? 8 : 12, 14, { haze: 0.3 });
  S.light([3.6, 1.6, -0.3], '#ffb060', 4, 6, { flicker: 0.25 });
  S.light([0, 2.5, 6.5], night ? '#8098e0' : '#ffe0b0', night ? 10 : 25, 12, { haze: 0.2 });
  S.light([5, 2.2, 0.4], night ? '#8098e0' : '#ffd8a0', 8, 8);
  await flame(S, [0, 0.12, -4.45], 1.2, 0.9);
  halos(S, [[1.95, 2.08, -4.3, 0.9], [3.55, 1.22, -0.35, 0.4], [-1.2, 2.7, -4.08, 0.4], [-5.75, 1.3, -0.9, 0.4]], { k: night ? 0.4 : 0.25 });
  if (!night) { shaft(S, [6, 2.3, 0.4], [2.5, 0, 1.2], 0.6, 1.1, '#ffd8a0', 0.1); shaft(S, [-6, 2.4, 2], [-3.5, 0, 1.5], 0.5, 0.9, '#ffd8a0', 0.07); }
  if (!hasFx(S.V)) motes(S, { n: 90, center: [0, 2, 0], size: [10, 3.5, 8], px: 0.025, k: 0.5 });
  if (party) {
    const a = S.light([-2, 3, 1], '#ff60c0', 14, 10, { force: true }), b = S.light([2, 3, -1], '#60c0ff', 14, 10, { force: true });
    S.tick((dt, t) => { a.l?.color.setHSL((t * 0.1) % 1, 0.8, 0.6); b.l?.color.setHSL((t * 0.1 + 0.5) % 1, 0.8, 0.6); });
  }
  const D = new Decals();
  D.add('shadow', [3.5, 0.01, 0], 2.6, 3.4, 'up', 0, 0.6).add('shadow', [-4.5, 0.01, -3], 3.4, 3.8, 'up', 0, 0.6).add('shadow', [-1.8, 0.04, -2.6], 2, 2, 'up', 0, 0.5).add('shadow', [-3.5, 0.01, 2], 1.8, 3.4, 'up', 0, 0.5);
  D.add('scorch', [0, 0.07, -4.2], 2, 1.2, 'up', 0, 0.6).add('stain', [1.5, 0.01, 3], 1.5, 1.5, 'up', 1, 0.4).add('leaves', [-0.6, 0.01, 4.3], 1.2, 1.2, 'up', 2, 0.7).add('footprints', [0.3, 0.04, 3.6], 1, 1.6, 'up', 0.2, 0.4);
  await D.build(S);
  return done(S, { cache: true, doors: { door: { swing: 1 } } });
}
