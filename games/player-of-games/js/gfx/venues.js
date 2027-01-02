// Settings that surround the Azad board, so each match is played somewhere.
import { geo } from '../../core/azad.js';
import { spread, land, tiled, arcWall, vault, rib } from './scenery.js';
import { tiers } from './sets.js';
import { rng } from '../util.js';
import { TEAM_COLS } from './board.js';

const PI = Math.PI, Y = -1.6;
const ring = (n, r, a0, span, fn) => { for (let i = 0; i < n; i++) { const a = a0 + span * (n === 1 ? 0.5 : i / (n - 1)); fn(Math.cos(a) * r, Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a)), i, a); } };
// the far side of the board, seen from the default camera at +z
const BACK = -PI / 2, far = (n, r, fn, span = 2.6) => ring(n, r, BACK - span / 2, span, fn);
const floor = (k, key, R) => { k.disc(key, 0, 0, R + 40, Y, { seg: 48, ao: false }); k.cyl('blocks:#706860', 0, Y - 0.1, 0, R + 2.2, 0.5, { seg: 6, ry: PI / 6 }); };

const A0 = -PI * 1.15, A1 = PI * 0.15;
const V = {
  void: { dress() {} },
  ship: { mood: 'ship', over: { stars: 0, sunI: 2.6, bg: ['#14181e', '#0a0c10'], fog: '#14181e' }, weather: 'motes', dress(k, R) {
    tiled(k, 'deck', 0, 0, R + 12, 0, 5, Y, '#808894', true);
    k.torus('glow:#60a0ff:1.2', 0, Y + 0.05, 0, R + 6, 0.06, { seg: 96 }); k.torus('#c0a040', 0, Y + 0.02, 0, R + 3, 0.05, { seg: 96 });
    arcWall(k, 'metal:#70767e', R + 12, 5, { a0: A0, a1: A1, y: Y, skirt: '#2a2e34:hull', trim: 'glow:#80b0ff:1.2' });
    vault(k, 'metal:#5a6068', R + 12, Y + 5, { a0: A0, a1: A1, sy: 0.6 });
    far(13, R + 11.8, (x, z, ry, i, a) => { rib(k, '#3a3e46:hull', a, R + 11.8, 5, { y: Y, sy: 0.6, w: 0.3, span: 0.9 }); if (i % 2) k.box('glow:#a0c8ff:1.4', Math.cos(a + 0.16) * (R + 11.9), Y + 1.8, Math.sin(a + 0.16) * (R + 11.9), 3, 0.15, 0.1, { ry: -(a + 0.16) - PI / 2 }); }, A1 - A0);
    far(4, R + 9, (x, z, ry) => k.put('console2', x, Y, z, ry, 1.6, { tint: '#60a0ff' }), 2.4);
  } },
  hall: { mood: 'white', over: { sunI: 2.8, envI: 0.75, bg: ['#4a4640', '#1a1816'], fog: '#4a4640' }, dress(k, R) {
    floor(k, 'parquet:#a89888', R);
    arcWall(k, 'plaster:#d8d0c4', R + 12, 16, { a0: A0, a1: A1, y: Y, win: true, winY: 5, winH: 7, bays: 12, gap: 0.5, glass: 'glow:#fff0d8:0.9', skirt: 'oak:#a09080' });
    far(13, R + 11.3, (x, z, ry, i, a) => { k.column('marble:#c8c0b8', x, z, 16, 0.5, { y: Y }); if (i % 2) k.put('wallbanner', Math.cos(a) * (R + 10.6), Y + 5, Math.sin(a) * (R + 10.6), ry, 1.4, { tint: '#8a1a24', shadow: false }); }, A1 - A0);
    k.torus('#a8a090:satin', 0, Y + 1.4, 0, R + 11.9, 0.12, { seg: 96 });
  }, crowd: ['rival1', 'rival2', 'rival3', 'adjudicator', 'officer'] },
  park: { mood: 'day', over: { sunI: 3.2 }, weather: 'petals', dress(k, R) {
    land(k, 'grass', R + 30, { amp: 1.5, flat: R + 9, yaw: 0, hills: 6, shape: (x, z, y) => Y + y });
    k.cyl('planks:#a09080', 0, Y - 0.2, 0, R + 7, 0.3, { seg: 6, ry: PI / 6 });
    spread(k, ['tree', 'tree2', 'tree_autumn'], 60, { r0: R + 11, r1: R + 36, s0: 1.2, s1: 2, ok: (x, z) => z < -R * 0.1 });
    spread(k, ['hedge', 'topiary', 'bush_flower', 'flowers'], 30, { r0: R + 8, r1: R + 12 });
    spread(k, ['grass', 'wildflowers'], 120, { r0: R + 7, r1: R + 18, mat: { shadow: false } });
    far(7, R + 8, (x, z, ry, i) => k.put('banner', x, Y, z, ry, 1.5, { tint: i % 2 ? '#8a1a24' : '#c09030' }));
    k.put('marquee', -R - 14, Y, -R - 8, 0.6, 1.3, { tint: '#8a1a24' });
  }, crowd: ['rival1', 'rival2', 'officer', 'lady1', 'adjudicator'] },
  conf: { mood: 'white', over: { sunC: '#e0e8ff', bg: ['#1c2028', '#08090c'], fog: '#1c2028', envI: 0.6, sunI: 2.8 }, dress(k, R) {
    k.disc('slatefloor:#a0a8b8', 0, 0, R + 30, Y, { ao: false });
    tiers(k, R + 7.5, 7, A0, A1, { wall: 'concrete:#707478', seat: '#5a2028:cloth', step: 1.5, rise: 0.8, y: Y });
    arcWall(k, 'concrete:#606468', R + 18.2, 20, { a0: A0, a1: A1, y: Y });
    far(20, R + 18, (x, z, ry) => k.box('glow:#c0d0ff:0.9', x, Y + 8, z, 0.4, 8, 0.1, { ry }), A1 - A0);
    far(7, R + 7, (x, z, ry) => k.put('banner', x, Y, z, ry, 1.4, { tint: '#1a1a20' }));
  }, crowd: ['impguard', 'adjudicator', 'minister'] },
  klaff: { mood: 'castle', over: { sunI: 3, envI: 0.8 }, weather: 'motes', dress(k, R, o) {
    floor(k, 'flag:#a8a098', R);
    const W = 'castle:#a09890';
    tiers(k, R + 8, 5, A0, A1, { wall: W, top: 'flag:#908880', seat: '#4a1c20:cloth', step: 1.4, rise: 0.8, y: Y });
    arcWall(k, W, R + 15.2, 18, { a0: A0, a1: A1, y: Y, win: true, winY: 6, winH: 9, bays: 12, gap: 0.5, glass: o.fire ? 'glow:#ff6010:2.4' : 'glow:#f0c060:1.0' });
    far(13, R + 14.8, (x, z, ry, i, a) => {
      rib(k, 'blocks:#a09a94', a, R + 14.8, 18, { y: Y, sy: 0.5, w: 0.5, span: 0.6 });
      if (i % 2) k.put('wallbanner', Math.cos(a) * (R + 14.1), Y + 8, Math.sin(a) * (R + 14.1), ry, 1.6, { tint: '#6a0c14', shadow: false });
      if (o.fire) k.fire(Math.cos(a) * (R + 10 + (i % 3) * 1.4), Y + 1.6 + (i % 3) * 0.8, Math.sin(a) * (R + 10 + (i % 3) * 1.4), 2.5, i % 4 === 0);
    }, A1 - A0);
    far(5, R + 7, (x, z, ry, i) => { if (i % 2) k.put('horn', x, Y, z, ry, 1.5); else { k.put('brazier', x, Y, z, 0, 1.6); k.fire(x, Y + 1.8, z, 1); } }, 2.4);
  }, crowd: ['admiral', 'colonel', 'minister', 'impguard'] },
};
V.inferno = { ...V.klaff, mood: 'fire', over: { sunI: 3 }, weather: 'embers', crowd: null, dress: (k, R) => V.klaff.dress(k, R, { fire: true }) };

/** BoardView options for a venue. seats: cast keys per player. */
export function venue(name, s, seats = []) {
  const v = V[name] || V.void;
  if (v === V.void) return {};
  const g = geo(s.R), spots = [];
  return {
    mood: v.mood, over: v.over, weather: v.weather, spots, look: { ship: 'tech', hall: 'court', park: 'garden', conf: 'civic', klaff: 'keep', inferno: 'keep' }[name], crowd: v.crowd, yawLimit: 1.1,
    dress(k, R) {
      k.unlit(() => v.dress(k, R, {})); // walls must not shade the board
      s.pl.forEach((p, i) => {
        let a = Math.atan2(g.y[p.home], g.x[p.home]);
        // keep the near side clear: swing seats round toward the flanks
        if (Math.sin(a) > 0.3) a = Math.cos(a) >= -0.01 ? 0.25 : PI - 0.25;
        const r = R + 3.6, x = Math.cos(a) * r, z = Math.sin(a) * r, ry = Math.atan2(-x, -z);
        k.cyl('blocks:#807870', x, Y, z, 1.5, 1.2, { seg: 12 }); k.torus('#c9a04e:gold', x, Y + 1.2, z, 1.5, 0.06);
        k.put('highseat', x * 1.04, Y + 1.2, z * 1.04, ry, 1.5, { tint: TEAM_COLS[i] });
        if (seats[i]) spots.push({ key: seats[i], x: x * 0.97, y: Y + 1.2, z: z * 0.97, ry, i });
      });
      if (v.crowd) { const r = rng(s.R * 7 + 1); for (let i = 0; i < 10; i++) { const a = BACK + r.r(-1.5, 1.5), d = R + r.r(5.5, 6.5); spots.push({ key: v.crowd[i % v.crowd.length], x: Math.cos(a) * d, y: Y, z: Math.sin(a) * d, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) + r.r(-0.4, 0.4), lo: true }); } }
    },
  };
}
export const VENUES = Object.keys(V);
