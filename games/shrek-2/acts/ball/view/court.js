// The ballroom courtyard. The `rig` prop drives mood, show level, clock and spotlight.
import { setup, done, door, own, halos, beam, THREE, clamp, damp, lerp, smooth } from './base.js';
import { TREES, CANDELABRA, TABLES, COURT, CHANDELIERS, BEDS, RAILS, BUFFETS } from '../stages/court.js';
import { paving } from './paving.js';
import { wash } from './wash.js';

const SHOW = ['#6a7cff', '#b060ff', '#40c0ff', '#ff60c0', '#8060ff', '#50e0ff'];
const PARTY = ['#ff40c0', '#40d0ff', '#90ff40', '#ffb030', '#a060ff', '#ff5040'];
const MOOD = {
  ball: { warm: 1, fairy: 1, win: 1, halo: 0.35 },
  show: { warm: 0.8, fairy: 0.8, win: 0.9, halo: 0.28 },
  party: { warm: 0.35, fairy: 1.2, win: 1, halo: 0.25 },
  after: { warm: 0.4, fairy: 0.5, win: 0.4, halo: 0.18 },
};

export async function build(ctx) {
  const S = await setup(ctx, 'court'), { R, M } = S;
  door(S, 'doors', [['door_l', -1], ['door_r', 1]], 1.75);

  const floor = S.add(await paving(R, {
    blocks: [[-40, -40, -5, -22], [5, -40, 40, -22], [-5.8, -40, 5.8, -18], [-40, -40, -26, 40], [26, -40, 40, 40], [-14, 19, 14, 40], [-3.4, 15, 3.4, 19], [-40, 24, 40, 40], [-21, -8, -16, -1],
      ...TREES.map(([x, z]) => [x, z, 1.7]), ...TABLES.map(([x, z]) => [x, z, 1.2]), ...CANDELABRA.map(([x, z]) => [x, z, 0.2]),
      ...BEDS, ...RAILS, ...BUFFETS.map(([x, z, l]) => [x - 0.5, z - l / 2, x + 0.5, z + l / 2]), [-23, -9, -21, 0]],
  }));
  S.cleanups.push(floor.userData.free);

  // warm practicals
  const warm = [];
  const W = (p, c, i, r, o) => { const l = S.light(p, c, i, r, o); warm.push(l); return l; };
  for (const [x, z] of CANDELABRA) W([x, 4.4, z], '#ffa850', 45, 15, { flicker: 0.08, haze: 0.5 });
  CHANDELIERS.forEach(([x, y, z], i) => { if (i % 2 === 0) W([x, y - 0.4, z], '#ffb060', 60, 17, { flicker: 0.06, haze: 0.5 }); });
  W([0, 8, -37], '#ffb870', 45, 16); W([3, 9, -24], '#ffc898', 80, 22, { priority: 1.5, haze: 0.3 });
  W([-16.5, 3.5, -4.5], '#ffb870', 30, 12, { haze: 0.2 });
  W([0, 10, 0], '#ffd8b8', 110, 30, { priority: 2, haze: 0 });
  W([2, 7, 16], '#ffccaa', 140, 26, { priority: 1.4, haze: 0.2 });
  W([0, 17.6, -26], '#ffd8a0', 20, 14, { haze: 0.2 });

  const H = [];
  for (const [x, z] of CANDELABRA) H.push([x, 3.9, z, 2.2, '#ffa850']);
  for (const [x, y, z, r] of CHANDELIERS) H.push([x, y - r * 0.2, z, r * 2.6, '#ffb060']);
  for (const [x, z] of BUFFETS) H.push([x, 1.8, z, 1.6, '#ffb060']);
  for (const [a, b, c, d] of RAILS) H.push([(a + c) / 2, 1, (b + d) / 2, 1.4, '#c07830']);
  for (const [x, z] of TABLES) H.push([x, 1.3, z, 1.2, '#ffb060']);
  for (let i = 0; i < 16; i += 2) for (const s of [-1, 1]) H.push([s * 4.8, (i + 1) * 0.2 + 0.1, -18.25 - i * 0.5, 0.5, '#ffb860']);
  H.push([0, 17.6, -30.5, 5, '#c08040']);
  const glowH = S.add(halos(R, H, { k: 0.35 }));

  const win = own(R, M, 'win'), pm = own(R, M, 'petal'), back = own(R, M, 'backdrop_lit');
  // each window glows a little differently
  R.extend(win, { emit: 'totalEmissiveRadiance *= .3 + 1.1 * smoothstep(.3, .7, textureLod(s2Noise, vec2(vS2W.x + vS2W.z, vS2W.y) * .021, 0.).r);' });

  // the key gathers on the floor, the stairs and the stage; lamps warm the stone around them
  const near = (x, z, cx, cz, r0, r1) => 1 - smooth((Math.hypot(x - cx, z - cz) - r0) / (r1 - r0));
  const lit = wash(R, {
    area: [-40, -48, 80, 88], gain: 0.55, color: '#ffc898', spot: [0.5, 0.38, 0.26, 0.4], fade: [7, 22, 0.45],
    key: (x, z) => 0.5 + 0.5 * Math.max(near(x, z, 0, 0, 7, 20), near(x, z, 0, -24, 3, 11) * 0.8, near(x, z, 0, 22, 5, 13) * 0.8),
    lamps: [...CANDELABRA.map(([x, z]) => [x, 3.8, z, 8, 0.9]), ...CHANDELIERS.map(([x, y, z, r]) => [x, y, z, 5 + r * 5, r * 0.9]), ...TABLES.map(([x, z]) => [x, 1.4, z, 4, 0.5]),
      ...RAILS.map(([a, b, c, d]) => [(a + c) / 2, 1, (b + d) / 2, 3.5, 0.45]), ...BUFFETS.map(([x, z]) => [x, 1.8, z, 5, 0.6]),
      [-17, 3, -4.5, 7, 0.7], [0, 6, -33, 9, 0.9], [0, 17.6, -30, 8, 0.5], [0, 2.5, 21, 12, 0.6],
      ...[-1, 1].flatMap(s => [[s * 11.5, 6, -30, 8, 0.6], [s * 18, 6, -30, 8, 0.5], [s * 24, 6, -30, 8, 0.5], ...[-17, -4, 9, 21].map(z => [s * 25, 3.5, z, 7, 0.6])])],
  });
  lit.apply(M.root, [win, pm, back]); lit.on(floor.material);
  S.cleanups.push(lit.dispose);

  // show lighting
  const nB = [3, 4, 6, 8, 10][S.level] ?? 6, beams = [];
  for (let i = 0; i < nB; i++) {
    const u = nB > 1 ? i / (nB - 1) : 0.5, a = Math.PI * (0.15 + 0.7 * u);
    const b = S.add(beam(R, SHOW[i % 6], 16, 0.25, 2.2, 0.5)); b.position.set(Math.cos(a) * 12.4, Math.sin(a) * 12.4, 28); b.userData.i = i; b.userData.u = u; beams.push(b);
  }
  const showL = [-7, 7].map(x => S.light([x, 7, 22], '#8060ff', 0, 26, { priority: 2.5, haze: 1.5 }));
  const floorL = S.level > 1 ? S.light([0, 8, 4], '#ff60c0', 0, 30, { priority: 1.5, haze: 0 }) : null;

  // follow spot
  const spotB = S.add(beam(R, '#ffe0b8', 20, 0.3, 3.2, 0.35));
  const spotL = S.light([0, 14, 8], '#ffd8b0', 0, 40, { target: [0, 0, 0], angle: 0.2, penumbra: 0.5, priority: 4, shadow: true });
  const sp = new THREE.Vector3(), spT = new THREE.Vector3(); let spotK = 0, snap = true;

  const hm = S.part('hand_m'), hh = S.part('hand_h'), pastoral = S.part('pastoral'), showset = S.part('showset');
  const bulbs = S.lamps.bulbs?.userData, sg = S.lamps.shellglow?.userData, fairy = S.lamps.fairy?.userData;
  const cur = { ...MOOD.ball, show: 0 };

  S.tick((dt, t, g) => {
    const d = g.props.get('rig')?.data || {}, mood = MOOD[d.mood] ? d.mood : 'ball', want = MOOD[mood], party = mood === 'party';
    if (g.gen !== cur.gen) { cur.gen = g.gen; snap = true; }
    const k = snap ? 1 : 1 - Math.exp(-3 * dt);
    for (const key in want) cur[key] = lerp(cur[key], want[key], k);
    cur.show = snap ? clamp(d.show || 0) : damp(cur.show, clamp(d.show || 0), 6, dt);
    const show = cur.show, pulse = (d.pulse || 0) * (ctx.V.settings.flash ?? 1), motion = 0.3 + 0.7 * (ctx.V.settings.motion ?? 1);

    for (const l of warm) l.intensity = l.userData.base * cur.warm;
    lit.set(cur.warm);
    S.glow('flame', cur.warm); S.glow('crystal', Math.max(0.5, cur.warm)); S.glow('steps', Math.max(0.3, cur.warm)); S.glow('lantern', Math.max(0.4, cur.warm)); S.glow('room', cur.win);
    S.glow('fairy', cur.fairy * 1.5); S.glow('foot', mood === 'after' ? 0.1 : 0.5 + show * 0.6);
    if (fairy) fairy.u.w = party ? 0.8 * show : 0;
    glowH.material.uniforms.uK.value = cur.halo;
    win.emissiveIntensity = 1.3 * cur.win;

    // clock: minutes before midnight
    const mins = -(d.clock ?? 30);
    hm.rotation.z = -(mins / 60) * Math.PI * 2; hh.rotation.z = -(mins / 720) * Math.PI * 2;

    // the pastoral set gives way to the show set
    const up = smooth(show / 0.5);
    showset.visible = up > 0.01; showset.scale.set(1, Math.max(0.01, up), 1);
    pastoral.visible = up < 0.98; back.emissiveIntensity = 0.55 * (1 - up) * (mood === 'after' ? 0.35 : 1); back.color.setScalar((1 - up * 0.9) * (mood === 'after' ? 0.5 : 0.8));
    const pal = party ? PARTY : SHOW;
    if (bulbs) { bulbs.u.x = 5 * show * (1 + pulse * 0.6); bulbs.u.z = 6 * motion; bulbs.u.w = party ? 0.7 : 0.15; }
    if (sg) { sg.u.x = 0.3 + 3 * show + pulse * 2; sg.u.w = party ? 1 : 0; sg.tint.setRGB(1, 1, 1); if (mood === 'after') sg.u.x = 0.05; }
    pm.emissiveIntensity = 0.15 + show * 0.35 + pulse * 0.5;
    for (const b of beams) {
      const { i, u } = b.userData; b.visible = show > 0.05; if (!b.visible) continue;
      const sw = Math.sin(t * (party ? 1.3 : 0.7) * motion + i * 1.7), sw2 = Math.cos(t * 0.9 * motion + i * 2.3);
      b.userData.aim(lerp(8, -8, u) * 0.8 + sw * 5, COURT.stageY, 21 + sw2 * 3 - (party ? 4 : 0));
      b.material.uniforms.uC.value.set(pal[(i + (party ? Math.floor(t / 4) : 0)) % 6]); b.material.uniforms.uK.value = (0.9 + pulse * 0.5) * show;
    }
    showL.forEach((l, i) => { l.intensity = (party ? 60 : 80) * show * (1 + pulse * 0.5); l.color.set(pal[(i * 2 + Math.floor(t / (party ? 2 : 6))) % 6]); l.visible = show > 0.02; });
    if (floorL) { floorL.visible = party && show > 0.1; floorL.intensity = 150 * show; floorL.color.setHSL((t * 0.1) % 1, 0.8, 0.6); }

    const on = d.spot ? 1 : 0; if (d.spot) { if (spotK < 0.01 || snap) sp.fromArray(d.spot); else sp.lerp(spT.fromArray(d.spot), 1 - Math.exp(-5 * dt)); }
    spotK = snap ? on : damp(spotK, on, 8, dt); snap = false;
    spotB.visible = spotL.visible = spotK > 0.02; lit.spot(sp.x, sp.z, 3.4, spotK);
    if (spotB.visible) {
      spotB.position.set(sp.x * 0.5, 16, sp.z + 9); spotB.userData.aim(sp.x, sp.y, sp.z); spotB.material.uniforms.uK.value = 0.3 * spotK;
      spotL.position.copy(spotB.position); spotL.target.position.copy(sp); spotL.intensity = 500 * spotK;
    }
  });

  // scattered petals near the edges
  const D = [];
  for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; D.push({ kind: 'petals', pos: [s * S.rand.range(12, 20), 0.01, S.rand.range(-16, 16)], normal: [0, 1, 0], size: S.rand.range(1.5, 3), rot: S.rand() * 6, opacity: 0.8 }); }
  S.decals(D);
  for (const [x, z] of TABLES) R.addContact({ pos: [x, 0, z], size: 1.7, strength: 0.5 });
  return done(S, { cache: true });
}
