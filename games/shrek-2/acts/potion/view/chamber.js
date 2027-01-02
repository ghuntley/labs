// The upstairs chamber.
import { stage } from './kit.js';
import { hills } from './land.js';

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'chamber', mats: { wallpaper: { p: { accent: '#a898c0', accentMix: 0.5 } } } });
  hills(S, { r0: 200, r1: 700, h: 90, y: -30, color: '#5a7a60', color2: '#6a8090' });
  return S.done({ cache: true });
}
