// The Potion Room.
import { stage } from './kit.js';

export async function build(ctx) {
  const alarm = ctx.variant === 'alarm';
  const S = await stage(ctx, { kit: 'vault', lightK: alarm ? 1 : 0.75, mats: { potion: { glow: 0.35 } } });
  // A soft key that follows whoever is on the shelves.
  const key = S.light({ pos: [0, 3, 0], color: '#ffe0b8', intensity: 5, range: 7, priority: 4, haze: 0 });
  S.tick((dt, t, g) => { const a = g.player; if (a) key.position.set(a.pos[0] * 0.7, a.pos[1] + 1.2, a.pos[2] * 0.7); });
  const gate = S.props.gate;
  gate.userData.update = (dt, d, p) => { for (const c of gate.children) { c.position.y = 3.5 * (1 - p.state); c.visible = p.state > 0.01; } };
  if (alarm) {
    for (const l of S.lights) l.color.set('#ff6040');
    for (const v of S.vols) v.set({ color: '#ff5030', intensity: 0.8 });
    const spin = S.light({ pos: [0, 6, 0], color: '#ff2010', intensity: 60, range: 20, priority: 3 });
    S.tick((dt, t) => { spin.position.set(Math.cos(t * 4) * 3.5, 5, Math.sin(t * 4) * 3.5); });
  }
  return S.done({ cache: true });
}
