// The grand hall of the palace.
import { stage } from './kit.js';
import { hills } from './land.js';

export async function build(ctx) {
  const night = ctx.variant === 'night' || ctx.variant === 'storm';
  const S = await stage(ctx, { kit: 'hall', lightK: night ? 1.3 : 0.7, glow: night ? 1.2 : 0.8, lamp: night ? 1.2 : 0.6 });
  S.water({ kind: 'sea', pos: [600, -24, 0], size: [1100, 1600], infinite: false, depth: 8, reflect: false });
  hills(S, { r0: 450, r1: 1100, h: 110, y: -28, color: '#5a7a68', color2: '#7088a0', rock: '#8090a8', mask: a => 0.35 + 0.9 * Math.max(0, -Math.cos(a)) });
  if (ctx.variant === 'storm') S.light({ pos: [0, 4, 19], color: '#8098d0', intensity: 40, range: 18, kind: 'moon' });
  return S.done({ cache: true });
}
