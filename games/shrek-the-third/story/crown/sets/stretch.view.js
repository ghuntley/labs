import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import { LEN } from './stretch.js';
import { babyBlob } from '../view/models3.js';
const PI = Math.PI;

export const build = stage(async S => {
  const { THREE } = S, R = S.rand;
  const hall = S.make(G => {
    G.floor('planks_worn*#7a6048', -3, -LEN, 3, 0); G.ceil('bark*#4a3a2e', -3, -LEN, 3, 0, 4.6);
    G.floor('c#6a3a2a', -1.2, -LEN, 1.2, 0, 0.01);
    for (const s of [-1, 1]) G.at(s * 3, 0, -LEN / 2, -s * PI / 2, () => {
      G.card('planks_worn*#6e5844', 0, 0, 0, LEN, 4.6, [0, 0, LEN, 4.6]);
      for (let i = 0; i < 12; i++) {
        const x = -LEN / 2 + 1.25 + i * 2.5;
        G.tube('bark*#5e4a3a', [[x, 0, 0.2], [x + 0.1, 2, 0.1], [x, 3.8, 0.4], [x, 4.6, 1.6]], u => 0.3 - u * 0.15, { seg: 7, steps: 8 });
        if (i % 2) G.at(x + 1.25, 0, 0.02, 0, () => G.rot(0, 1.6, 0, 0, 0, R.range(-0.2, 0.2), () => A.picture(S, G, 0, 0, 0.9, 1.1, Pt.portrait({ ogre: true, skin: '#8aa040', bald: true, cloth: '#e8e0d0', bg: ['#6a5a6a', '#2a2030'] }), { frame: 'w#3a2416', px: 96 })));
        else A.sconce(G, null, x + 1.25, 2.4);
      }
    });
    for (let i = 0; i < 12; i++) G.tube('bark*#5e4a3a', [[-2, 4.5, -1.25 - i * 2.5], [0, 4.3, -1.25 - i * 2.5], [2, 4.5, -1.25 - i * 2.5]], 0.16, { seg: 6, steps: 6 });
  });
  // Repeated lengths, each gently stretched, so the grain never smears.
  const root = new THREE.Group(), segs = [hall]; for (let i = 1; i < 9; i++) segs.push(hall.clone()); root.add(...segs);
  S.G.card('bark*#4a3a2e', 0, 0, 10.2, 7, 5, [0, 0, 7, 5]); S.G.at(0, 0, 10.2, PI, () => S.G.card('bark*#4a3a2e', 0, 0, 0, 7, 5, [0, 0, 7, 5]));
  S.prop('hall', root); root.userData.set = v => { const L = LEN * v, n = Math.max(1, Math.min(9, Math.round(L / LEN))); segs.forEach((m, i) => { m.visible = i < n; m.scale.z = L / n / LEN; m.position.z = -i * L / n; }); };
  const exit = S.make(G => {
    A.wall(G, 'planks_worn*#6e5844', 6.4, 5, [{ x: 0, w: 2.6, h: 3.4, rise: 1 }]);
    G.card('E#ffc060', 0, 0, -0.6, 3, 3.8);
    A.frame(G, 'b#5a4434', 0, 0, 2.6, 3.4, 0.3, 0.4, { rise: 1 });
    for (let i = 0; i < 7; i++) { const x = -1.11 + i * 0.37, h = 2.4 + Math.sqrt(Math.max(0, 1 - (x / 1.3) ** 2)); G.box('w#5e402a', x, 0.08, -0.1, 0.33, h - 0.1, 0.1); }
    for (const y of [0.7, 2.1]) G.box('m#2a2a2e', 0, y, -0.03, 2.5, 0.14, 0.05, { b: 0 });
    G.ball('m#c8a050', 0.9, 1.3, 0.02, 0.08);
  });
  S.prop('exit', exit);
  const glowL = S.R.addLight?.({ pos: [0, 2, -18], color: '#ffb050', intensity: 40, range: 18 });
  const follow = S.R.addLight?.({ pos: [0, 3.5, 0], color: '#ffc890', intensity: 18, range: 16 });
  // the flood of babies
  const flood = new THREE.Group(), rows = [];
  for (let r = 0; r < 3; r++) {
    const row = S.make(G => { for (let i = 0; i < 22; i++) { const x = -2.5 + (i % 9) * 0.62 + R.range(-0.1, 0.1), y = Math.floor(i / 9) * 0.32; G.at(x, y, -r * 0.7 - y * 0.5, R.range(-0.4, 0.4), () => babyBlob(G, i + r), 1.2); } });
    flood.add(row); rows.push(row);
  }
  S.prop('flood', flood);
  S.tick((dt, t, g) => {
    rows.forEach((r, i) => { r.position.y = Math.abs(Math.sin(t * 9 + i * 2)) * 0.18; r.rotation.z = Math.sin(t * 5 + i) * 0.03; });
    glowL?.position?.set(0, 2, exit.position.z + 2);
    if (g?.player) follow?.position?.set(0, 3.6, g.player.pos[2] + 1);
  });
  return { dispose() { glowL?.remove?.(); follow?.remove?.(); } };
});
