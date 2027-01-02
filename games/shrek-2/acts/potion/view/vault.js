// The Potion Room.
import { stage } from './kit.js';
import { smooth } from '../../../core/math.js';
import { TOWER } from '../stages/vault.js';

// Daylight from the oculus pools on the floor and grazes the upper shelves; the walls fall away into the dark.
function field(alarm) {
  return {
    box: [-6.5, -0.4, -6.5, 6.5, TOWER.h + 0.5, 20.5], cell: 0.8, gain: alarm ? 0.8 : 1.1, tint: alarm ? '#ffb0a0' : '#ffffff',
    key(x, y, z) {
      if (z > 6.4) return 0.5;
      const r = Math.hypot(x + 0.3 * (1 - y / TOWER.h), z + 0.2 * (1 - y / TOWER.h));
      const pool = 1.15 - 0.8 * smooth((r - 1.2) / 3.0);
      const high = 0.75 + 0.4 * smooth((y - 10) / 12);
      return y < 1.2 ? pool : Math.max(high, pool * (1 - smooth((y - 1.2) / 2)));
    },
    amb(x, y, z) {
      if (z > 6.4) return 0.9;
      const r = Math.hypot(x, z);
      return (1.05 - 0.4 * smooth((r - 2.5) / 3.3)) * (0.85 + 0.3 * smooth((y - 12) / 10));
    },
  };
}

export async function build(ctx) {
  const alarm = ctx.variant === 'alarm';
  const S = await stage(ctx, { kit: 'vault', field: field(alarm), mats: { phial: { glow: alarm ? 0.9 : 1.1 }, potion: { glow: 0.5, glass: true } }, lamp: 0.9, cull: (i, n, level) => level < 2 && i[6]?.tint && n % 2 === 0,
    // On low tiers the many bottle shapes fold into four cheap ones.
    fold: (i, level) => (level < 2 && i[6]?.tint ? ['c' + (i[0][1] % 4), ...i.slice(1)] : i) });
  // A soft key that follows whoever is on the shelves.
  const key = S.light({ pos: [0, 3, 0], color: '#ffe0b8', intensity: 4, range: 6, priority: 4, haze: 0 });
  S.tick((dt, t, g) => {
    const a = g.player; if (!a) return;
    const up = smooth((a.pos[1] - 0.8) / 1.2);
    key.position.set(a.pos[0] * 0.72, a.pos[1] + 1.1, a.pos[2] * 0.72); key.intensity = 1.5 + 3 * up;
  });
  const gate = S.props.gate;
  gate.userData.update = (dt, d, p) => { for (const c of gate.children) { c.position.y = 3.5 * (1 - p.state); c.visible = p.state > 0.01; } };
  if (alarm) {
    for (const l of S.lights) l.color.set('#ffb090');
    for (const v of S.vols) v.set({ color: '#ff6040', intensity: 0.7 });
    const spin = S.light({ pos: [0, 6, 0], color: '#ff2010', intensity: 35, range: 18, priority: 3 });
    S.tick((dt, t) => { spin.position.set(Math.cos(t * 4) * 3.5, 5, Math.sin(t * 4) * 3.5); });
  }
  return S.done({ cache: true });
}
