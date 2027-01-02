// The Fairy Godmother's study.
import { stage } from './kit.js';
import { brewMat } from './mats.js';
import { cauldronMist } from './fx.js';
import { smooth } from '../../../core/math.js';

const AT = [0, 1.54, -11.2];
// Warm light gathers over the desk and the middle of the floor; the alcove stays dim so the brew carries it.
const field = {
  box: [-8.4, -0.4, -14.4, 8.4, 11, 11.4], cell: 0.8, gain: 1,
  glow: { pos: [0, 2.4, -11.0], range: 9, color: '#ff50c8', power: 1 },
  key(x, y, z) {
    const mid = 1 - smooth((Math.hypot(x + 0.5, z + 0.5) - 2.5) / 6);
    const alcove = smooth((-z - 6.5) / 3);
    return (0.75 + 0.5 * mid) * (1 - 0.5 * smooth((y - 5) / 4)) * (1 - 0.65 * alcove);
  },
  amb(x, y, z) {
    const edge = z < -8 ? Math.min(4.5 - Math.abs(x), z + 14) : Math.min(8 - Math.abs(x), 8 - Math.abs(z));
    return (0.7 + 0.3 * smooth(edge / 3)) * (1 - 0.35 * smooth((y - 5.5) / 4)) * (1 - 0.4 * smooth((-z - 7) / 3));
  },
};

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'study', glow: 0.8, lamp: 0.7, field, mats: { phial: { glow: 0.9 }, deco3lit: { glow: 0.55 } }, cull: (i, n, level) => level < 2 && i[6]?.tint && n % 2 === 0 });
  const T = S.THREE;
  const bm = brewMat({ vc: false, color: '#ff50c8', glow: 1.1 });
  const disc = new T.CircleGeometry(1.08, 40).rotateX(-Math.PI / 2);
  const brew = S.add(new T.Mesh(disc, bm)); brew.position.fromArray(AT);
  const mist = cauldronMist(S.R, [0, AT[1] + 0.1, AT[2]], { radius: 1.22, drop: AT[1] + 0.1, color: '#ff50c8', n: 110, gain: 1.3 });
  if (mist) S.add(mist);
  S.onEnd(() => { disc.dispose(); bm.dispose(); if (mist) { S.R.fx.unlayer?.(mist); mist.geometry.dispose(); } });
  const lamp = S.light({ pos: [0, 2.8, -10.6], color: '#ff50c8', intensity: 16, range: 12, kind: 'magic', priority: 3, haze: 0.6 });
  const beam = S.level > 0 ? S.volume({ kind: 'cone', pos: [0, 7, -11.2], to: [0, 1.6, -11.2], radius: 2.2, radius2: 0.8, color: '#ff50c8', density: 0.18, intensity: 0.4 }) : null;
  const a = new T.Color('#ff50c8'), b = new T.Color('#ff1838'), c = new T.Color();
  const obj = (S.props.brew = S.add(new T.Group())); obj.userData.fixed = true;
  let last = -1;
  obj.userData.update = (dt, d, p) => {
    const k = Math.min(1, Math.max(0, p.state)), pulse = 1 + 0.1 * Math.sin(S.t * 3) * k;
    if (Math.abs(k - last) > 0.01) {
      last = k; c.lerpColors(a, b, k);
      bm.color.copy(c); bm.userData.K.value = 1.1 + k * 0.8; lamp.color.copy(c); beam?.set({ color: c, intensity: 0.3 + k * 0.7 });
      if (mist) { mist.userData.color.copy(c); mist.userData.k.z = 0.5 + 0.8 * k; mist.userData.k.w = 0.9 + 0.6 * k; }
      if (S.field) S.field.glow.set(c.r, c.g, c.b, 0.8 + 1.1 * k);
    }
    lamp.intensity = (14 + 22 * k) * pulse; if (beam) beam.opacity = 0.2 + 0.7 * k;
    // The room dims while she brews.
    if (S.field) S.field.gain.x = 1 - 0.5 * k;
  };
  const cur = S.props.curtains;
  cur.userData.update = (dt, d, p) => { const w = 1 - 0.72 * p.state; cur.userData.sub.l.scale.x = w; cur.userData.sub.r.scale.x = w; };
  return S.done({ cache: true });
}
