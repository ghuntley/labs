import { at3, set } from '../kit/build.js';
import { viewFov } from '../../../engine/layout.js';

// The great storybook in a pool of light. Props: `page` = spreads turned; `cover` 0 open .. 1 shut;
// `hand` 0 away .. 1 gripping the right page; `torn` 0 .. 0.5 tearing down the gutter, .. 1 carried off.
export const BOOK = { at: [0, 1.2, 0], tilt: 0.3, w: 0.9, h: 1.2 };

// A point on the book in world space: x across, z down the page, y above it.
export function onBook(x, y, z) {
  const c = Math.cos(BOOK.tilt), s = Math.sin(BOOK.tilt);
  return [BOOK.at[0] + x, BOOK.at[1] + y * c - z * s, BOOK.at[2] + y * s + z * c];
}

// A camera that fits a w by h patch of the book centred on (x, z). `lean` tips the view back, `side` swings it.
export function bookView(g, x, z, w, h, o = {}) {
  const asp = g.aspect || 1.78, fov = o.fov || 32, t = Math.tan(viewFov(fov, asp) / 114.6);
  const d = Math.max(h / (2 * t), w / (2 * t * asp)) * (o.zoom || 1), lean = o.lean ?? 0.22, side = o.side || 0;
  // leave room for subtitles along the bottom
  const drop = (o.drop ?? (asp < 1 ? 0.12 : 0.11)) * t * d;
  const at = onBook(x, 0, z + drop);
  return { from: onBook(x + Math.sin(side) * d, Math.cos(lean) * Math.cos(side) * d, z + drop + Math.sin(lean) * d), at, fov, d };
}
export function bookShot(g, a, b, o = {}) {
  const A = bookView(g, ...a), B = b ? bookView(g, ...b) : null;
  return g.cam.shot({ from: A.from, at: A.at, fov: A.fov, focus: A.d, blur: 0.25, ...(B ? { to: { from: B.from, at: B.at }, dur: o.dur || 6, ease: o.ease || 'smooth' } : {}), blend: o.blend, roll: o.roll });
}
// Frame spread i, drifting across it while the line is read. Tall screens travel from one page to the other.
export function readSpread(g, i, dur = 6, o = {}) {
  const { w, h } = BOOK, tall = (g.aspect || 1.78) < 1.1;
  if (tall) {
    const L = [-w / 2, 0, w * 1.08, h * 1.1], R = [w / 2, 0, w * 1.08, h * 1.1];
    if (i === 0) return bookShot(g, [w / 2, 0, w * 1.2, h * 1.2], R, { dur, ...o });
    const A = bookView(g, ...L), B = bookView(g, ...R), mixv = (a, b, k) => a.map((v, n) => v + (b[n] - v) * k);
    let t = 0;
    return g.cam.drive((c, dt, rdt) => {
      t += rdt || 0; const u = Math.min(1, Math.max(0, (t / dur - 0.4) / 0.25)), k = u * u * (3 - 2 * u);
      c.pos = mixv(A.from, B.from, k); c.look = mixv(A.at, B.at, k); c.fov = A.fov; c.roll = 0;
    }, { blend: o.blend, blur: 0.25 });
  }
  const k = i % 2 ? -1 : 1;
  return bookShot(g, [-0.06 * k, -0.02, w * 2.1, h * 1.24, { side: -0.1 * k, lean: 0.3 }], [0.08 * k, 0.0, w * 2, h * 1.14, { side: 0.08 * k, lean: 0.2 }], { dur, ease: 'linear', ...o });
}

const P = (state = 0) => ({ pos: BOOK.at, size: [1, 0.1, 1], state });
const pages = ['l0', 'r0', 'l1', 'r1', 'l2', 'r2', 'l3', 'r3', 'l4', 'r4', 'r5', 'cover'].map(n => `assets/swamp/book/${n}.webp`);

export default set('swamp-book', {
  light: 'storybook', amb: 'magic', bounds: [-8, -2, -8, 8, 10, 8], floor: 0, surface: 'wood', sight: false,
  marks: { start: at3(0, 0, 3), book: at3(...BOOK.at) },
  props: { page: P(), cover: P(), torn: P(), hand: P() },
  assets: pages,
  emitters: [{ fx: 'dust_motes', pos: [0, 2.2, -0.6], size: [3, 1.6, 2], scale: 0.5 }],
  env: { interior: true, background: '#050302', sun: { elevation: 62, azimuth: -35, intensity: 2.4, color: '#ffe2b8' }, ambient: 0.35, fog: false, shadow: { range: 3, far: 8 }, vignette: 0.7, gi: false },
  look: { lights: [{ type: 'spot', pos: [-1.2, 4.2, 1.6], target: [0, 1.2, 0], angle: 0.42, penumbra: 0.8, color: '#ffd9a8', intensity: 22, range: 9, halo: 0 }], shafts: [{ from: [-1.0, 6.5, -0.8], to: [0.2, 1.2, -0.2], r: 0.9, r1: 1.3, intensity: 0.35 }] },
  variants: { end: { props: { page: P(6) } } },
  view: () => import('./book.view.js'),
});
