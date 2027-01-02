// How light behaves in the air of each environment. Pure numbers, derived
// from an entry of envs.js, so every place gets depth, bounce and haze in
// proportion to its own lighting and exposure.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const inSpace = e => e.sky?.mode === 'space' && (e.far ?? 3000) > 5000;

// Depth fog. Places that name none get a faint haze of their own.
export function fogOf(e) {
  if (e.fog) return e.fog;
  const tint = (e.hemi || [0x808890])[0];
  if (e.indoor) return { color: tint, k: 0.05, d: 0.004 };
  if (inSpace(e)) return { color: tint, k: 0.03, d: 0.00004 };
  return { color: tint, k: 0.06, d: 0.0005 };
}

// Returns strengths for the volumetric pass, contact shadows and ground bounce.
// `power` is the key light's intensity and `up` the height of its direction.
export function airOf(e, power, up = 0.5) {
  const f = fogOf(e), exp = e.look?.exp ?? 1, space = inSpace(e), vacuum = !!e.vacuum && !e.fog;
  const murk = (f.d || 0) + (f.hd || 0) * 0.5;
  const reach = e.indoor ? 24 : clamp((e.shadowR ?? 38) * 1.6, 40, 160);
  // Light gathered over the full reach, before phase. Held to a share of the
  // exposure so that bright suns and night scenes keep their contrast.
  let gain = 0;
  if (!space && !vacuum && power > 0) {
    gain = e.indoor ? 0.006 : clamp(0.07 + murk * 6, 0.07, 0.13) * (power < 1.6 ? 0.5 : 1);
    if (e.stasis) gain = 0.03;
    if (e.weather === 'bubbles') gain = 0.12;
    gain *= e.air ?? 1;
  }
  const density = gain > 0 ? 0.12 / reach : 0;
  return {
    air: [density, reach, f.base ?? 0, e.indoor ? 0 : f.fall ? clamp(f.fall * 0.6, 0.02, 0.1) : 0.04],
    key: gain > 0 ? gain / 0.12 / exp : 0, // multiplies the key light's colour
    glow: space ? 0 : (e.indoor ? 0.08 : vacuum ? 0.06 : clamp(0.12 + murk * 10, 0.12, 0.2)) * (e.glowAir ?? 1) / exp,
    shaft: e.indoor ? 0.16 * (e.glowAir ?? 1) / exp : 0,
    contact: power > 0 && !space ? (e.indoor ? 0.4 : 0.5) : 0,
    // sunlight returned by the ground: its share of the light falling on it
    bounce: space ? 0 : power * Math.max(0.15, up) * (e.bounce ?? (e.indoor ? 0.08 : 0.2)),
  };
}

// Where a lamp visibly shines from, so that its glow in the air sits on a real
// fitting, flame or sign. Lights with nothing to show for them are fill and
// return null. y is measured as the world's lights measure it.
const HEADS = { lamp: [0, 5, 0.2], streetlamp: [0, 6.2, 1.9], floorlamp: [0, 1.5, 0] };
export function sourceOf(W, l) {
  if (l.fill) return null;
  let best = null, bd = 1e9;
  const offer = (x, y, z, lim, k = 1) => { const d = Math.hypot(x - l.x, (y - l.y) * 0.5, z - l.z); if (d < lim && d < bd) { bd = d; best = { x, y, z, k }; } };
  for (const p of W.props) {
    const h = HEADS[p.m]; if (!h || p.hide) continue;
    const s = p.s || 1, r = p.r || 0;
    offer(p.x + Math.sin(r) * h[2] * s, (p.y || 0) + h[1] * s, p.z + Math.cos(r) * h[2] * s, 3);
  }
  for (const e of W.emitters) if (e.kind === 'fire') offer(e.x, (e.y || 0) + 0.8 * (e.s || 1), e.z, 5, 1.2);
  for (const g of W.geo) {
    if (g.fixture || g.hide) continue;
    if (g.mat === 'glow' && (g.k === 'box' || g.k === 'cyl')) {
      const hw = (g.w ?? g.rad * 2) / 2, hd = (g.d ?? g.rad * 2) / 2;
      if (g.y < 0.5 && !W.indoor) continue;
      const x = g.r ? g.x : clamp(l.x, g.x - hw, g.x + hw), z = g.r ? g.z : clamp(l.z, g.z - hd, g.z + hd);
      offer(x, g.y + g.h / 2, z, 2.6, 0.7);
    } else if (g.k === 'sign') offer(g.x, g.y, g.z, 3.4, 0.7);
  }
  return best;
}

// Strength of one lamp's glow in the air, 0..1.5 before `glow` scales it.
export const lampGlow = (i, r = 20) => clamp(Math.sqrt(Math.max(0, i) / (r * r) * 12), 0, 1.5);
