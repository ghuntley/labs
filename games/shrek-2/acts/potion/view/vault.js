// The Potion Room.
import { stage } from './kit.js';

export async function build(ctx) {
  const alarm = ctx.variant === 'alarm';
  const S = await stage(ctx, { kit: 'vault', mats: { potion: { glow: 0.55 } } });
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
