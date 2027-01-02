// The Fairy Godmother's study.
import { stage } from './kit.js';

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'study', glow: 0.8, lamp: 0.8 });
  const T = S.THREE, at = [0, 1.54, -11.2];
  const brew = S.water({ kind: 'potion', pos: at, radius: 1.04, color: '#ff50c8', glow: 1.8 });
  const lamp = S.light({ pos: [0, 2.6, -11], color: '#ff50c8', intensity: 18, range: 12, kind: 'magic', priority: 3 });
  const beam = S.level > 0 ? S.volume({ kind: 'cone', pos: [0, 7, -11.2], to: [0, 1.4, -11.2], radius: 2.6, radius2: 0.9, color: '#ff50c8', density: 0.4, intensity: 0.7 }) : null;
  const a = new T.Color('#ff50c8'), b = new T.Color('#ff1848'), c = new T.Color();
  const obj = (S.props.brew = S.add(new T.Group())); obj.userData.fixed = true;
  let last = -1;
  obj.userData.update = (dt, d, p) => {
    const k = Math.min(1, Math.max(0, p.state)), pulse = 1 + 0.12 * Math.sin(S.t * 3) * k;
    if (Math.abs(k - last) > 0.01) { last = k; c.lerpColors(a, b, k); brew.userData.set?.({ color: c, glow: 1.8 + k * 1.5 }); lamp.color.copy(c); beam?.set({ color: c, intensity: 0.6 + k }); }
    lamp.intensity = (18 + 36 * k) * pulse; if (beam) beam.opacity = 0.35 + 0.65 * k;
  };
  const cur = S.props.curtains;
  cur.userData.update = (dt, d, p) => { const w = 1 - 0.72 * p.state; cur.userData.sub.l.scale.x = w; cur.userData.sub.r.scale.x = w; };
  return S.done({ cache: true });
}
