// The patio on the cheapest tier.
import { PI } from '../../afternoon/view/kit.js';
import { KIT, FURN, tree, bush, cypress, ground, railing } from '../../afternoon/view/parts.js';
import { KIT2, festoon, swag, tiedDrape, hedge, houseFront } from './common.js';

export async function plain(ctx, k) {
  await k.load(KIT, KIT2);
  const r = k.rand;
  k.env({ skyK: 0.2, skyTint: [0.55, 0.8, 1.1], ambient: 0.3, ambientTint: [0.65, 0.95, 1.25], sun: { az: 300, el: 35, color: '#90b8e0', power: 0.8 }, exposure: -0.6, autoExposure: 0.4, contrast: 1.2, sat: 0.8, tint: [0.86, 1.0, 1.12],
    shadows: [-0.01, 0.004, 0.012], highlights: [0, 0.006, 0.006], rim: { color: '#a0c8e8', power: 0.5 }, charFill: 0.1, autoLight: false, shadowRange: 30, shotLight: { preset: 'soft', color: '#c8dcf0', fill: 0.3, ev: -0.4 } });
  ground(k, 'grass', 500, -0.02);
  k.floor(k.m('limestone', { color: '#b8ac98', seams: [1.2, 1.2] }), -8, -6, 8, 12, 0.01);
  k.floor(k.m('pavers'), -1.2, -30, 1.2, -6, 0.005);
  k.at(0, 0, 12, PI, () => houseFront(k, 40, { lit: 0.8, door: 0 }));
  k.dress({
    ...FURN,
    patiosofa(k, w, h, d) {
      const weave = k.m('fabric', { color: '#3a3028', scale: 2 }), cush = k.m('fabric', '#c8bca8'), n = Math.max(1, Math.round((w - 0.3) / 0.8)), cw = (w - 0.3) / n;
      k.box(weave, 0, 0.06, 0, w, 0.26, d); k.box(weave, 0, 0.06, -d / 2 + 0.07, w, 0.74, 0.14);
      for (const s of [-1, 1]) { k.box(weave, s * (w / 2 - 0.075), 0.06, 0, 0.15, 0.56, d); for (const t of [-1, 1]) k.box('wood_dark', s * (w / 2 - 0.08), 0, t * (d / 2 - 0.08), 0.08, 0.06, 0.08); }
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.15 + (i + 0.5) * cw;
        k.soft(cush, x, 0.32, 0.07, cw - 0.02, 0.14, d - 0.16, 0.05);
        k.soft(cush, x, 0.44, -d / 2 + 0.22, cw - 0.03, 0.46, 0.16, 0.06, { rx: -0.15 });
      }
    },
    firebowl() { k.model('firebowl', 0, 0, 0, 0, 0.8); },
  });
  // flames
  const flames = [0, 1, 2].map(i => { const g = k.group(() => { for (let j = 0; j < 6; j++) { const a = j * 2.4 + i, d = 0.05 + (j % 3) * 0.1, h = 0.2 + ((j * 7 + i) % 4) * 0.07; k.lathe(k.glow(i ? '#ff7a18' : '#ffb040', 4), Math.cos(a) * d, 0, Math.sin(a) * d, [[0.03, 0], [0.06, h * 0.3], [0.03, h * 0.7], [0, h]], 6); } }); g.position.set(0, 0.33, -0.5); return g; });
  k.tick((dt, t) => flames.forEach((f, i) => { f.scale.y = 0.8 + Math.sin(t * (7 + i * 2.3) + i) * 0.2 + Math.sin(t * 13 + i * 2) * 0.1; f.rotation.y = t * 0.5 * (i - 1); }));
  k.light([0, 1.1, -0.5], '#ffb080', 3, 6, { flicker: 0.4, priority: 3 });
  k.light([3, 4, 5], '#a8c8f0', 34, 12, { at: [0, 1, 0], angle: 0.7, pen: 1, priority: 2, glow: 0 });
  k.light([1.5, 3.6, 7.5], '#d8e4f4', 10, 9, { at: [0.5, 1, 3], angle: 0.7, priority: 2, glow: 0 });
  k.light([-5, 4, -4], '#90b8e0', 14, 14, { at: [0, 1, -1], angle: 0.7, glow: 0 });
  // lanterns and railing
  const lantern = k.m('lampshade', { color: '#fff0d8', glow: '#ffc890', glowK: 1.8 });
  for (const s of [-1, 1]) {
    railing(k, s * 8, -6, s * 8, 11, 1.0); railing(k, s * 1.6, -6, s * 8, -6, 1.0);
    for (const z of [-3, 1, 5]) { k.cyl('iron', s * 7, 0, z, 0.03, 1.6, { seg: 6 }); k.model('globe', s * 7, 1.75, z, 0, 0.8, { lantern }); }
    k.light([s * 6.5, 2, 1], '#ffc890', 4, 7);
    for (let z = -8; z > -26; z -= 4) { k.cyl('iron', s * 1.6, 0, z, 0.03, 0.7, { seg: 6 }); k.ball(k.glow('#ffc070', 4), s * 1.6, 0.75, z, 0.08, 1, 8); }
  }
  // the pavilion glowing across the lawn
  const white = k.m('plastic', '#ece8de'), cloth = k.m('linen', { color: '#f4eee2', double: true, glow: '#ffd0a0', glowK: 0.2 });
  k.at(-16, 0, -26, 0.5, () => {
    for (const x of [-8, 0, 8]) for (const z of [-5, 5]) { k.box(white, x, 0, z, 0.35, 4.2, 0.35); tiedDrape(k, cloth, x, z, 4.2, 1.4, 0, 1); tiedDrape(k, cloth, x, z, 4.2, 1.4, 0, -1); }
    k.box(white, 0, 4.2, 5, 16.4, 0.3, 0.3); k.box(white, 0, 4.2, -5, 16.4, 0.3, 0.3); for (const x of [-8, 8]) k.box(white, x, 4.2, 0, 0.3, 0.3, 10);
    for (let i = 0; i < 4; i++) { k.grid(cloth, 6, 6, (u, v) => [-8 + (i + u) * 4, 4.6 - Math.sin(u * PI) * 0.5, -5 + v * 10]); swag(k, cloth, [-8 + i * 4, 4.2, 5.2], [-4 + i * 4, 4.2, 5.2], 0.3, 0.5); }
    for (let i = 0; i < 5; i++) festoon(k, [-8, 4, -4 + i * 2], [8, 4, 4 - i * 2], 0.6, 0.8);
    for (const [x, z] of [[-5, -2], [0, 2], [5, -2], [-4, 2.5], [4, 2.5]]) { k.model('banquet', x, 0, z); k.model('centre', x, 0.78, z); }
    k.light([0, 3, 0], '#ffd0a0', 50, 18);
  });
  k.crowd(8, { kind: 'wedding', area: [-22, -30, -10, -22] });
  // trees hung with lanterns
  const globes = [];
  for (const [x, z] of [[12, -10], [16, -22], [6, -34], [-12, -8], [15, 7], [-15, 8], [24, -8], [-28, -14], [-18, -2], [18, -1]]) {
    tree(k, x, z, 1.5);
    for (let i = 0; i < 6; i++) globes.push([x + r.range(-3, 3), r.range(3, 5.5), z + r.range(-3, 3), 0, r.range(0.9, 1.4)]);
  }
  k.instances('globe', globes, { lantern }, { cast: false });
  festoon(k, [-8, 4.5, 11.5], [-12, 4, -8], 1, 0.8); festoon(k, [8, 4.5, 11.5], [12, 4, -10], 1, 0.8); festoon(k, [-12, 4.2, -8], [12, 4.2, -10], 1.2, 0.9);
  k.light([12, 3.5, -10], '#ffc890', 8, 9); k.light([-12, 3.5, -8], '#ffc890', 8, 9);
  k.at(0, 0, -42, 0, () => hedge(k, 80, 3, 1.5));
  for (let x = -36; x <= 36; x += 6) { tree(k, x, -48 - r() * 5, 2); cypress(k, x + 3, -44, 1.4); }
  for (let z = -5; z < 8; z += 2) for (const s of [-1, 1]) bush(k, s * 9.2, z, 1.3);
  for (let i = 0; i < 40; i++) { const a = r.range(-1.2, 1.2); k.flat(() => k.ball(k.glow('#ffd890', 3), Math.sin(a) * 150, r.range(2, 20), -Math.cos(a) * 150, 0.5, 1, 6)); }
  k.clutter('wedding', [-7, -5.5, 7, 7], { count: 14, only: ['petals', 'candle'], avoid: [[-4, -3.5, 4, 5]] });
  return k.done();
}
