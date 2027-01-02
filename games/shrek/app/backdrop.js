// The living scene behind the title menu. Returns null when there is nothing to show.
import { SETS } from '../engine/registry.js';
import { offset, heading } from '../engine/math.js';

// Staged round a mark of the set. Places are [right, forward] in metres from that mark, as seen from the camera's side.
// cast: [[who, [right, forward], { pose, face, look, turn }]]
export const BACKDROP = {
  set: 'swamp-home', mark: 'door', light: 'swamp_day',
  env: { sun: { dir: [0.55, 0.7, 0.55] }, vol: 0.3, fog: { density: 0.005 }, mist: false },
  cast: [
    ['shrek', [-0.6, 4.4], { pose: 'arms_crossed', face: 'smirk', turn: 0.3 }],
    ['donkey', [1.3, 4.9], { face: 'grin', turn: -0.75, look: 0 }],
  ],
  cam: { from: [1.2, 1.45, 11.5], at: [0.2, 1.6, 4.6], fov: 40, shift: 0.23, drift: 0.35, blur: 0.2 },
  acts: [[1, 'bray'], [0, 'sigh'], [1, 'hop'], [0, 'look_around'], [1, 'shake_ears'], [0, 'scoff'], [1, 'laugh']],
};

export function backdropChapter(B = BACKDROP) {
  if (!B || !SETS[B.set]?.marks?.[B.mark]) return null;
  return { id: 'backdrop', mode: true, lines: {}, sets: [B.set], cast: B.cast.map(c => c[0]), scenes: [{ id: 'menu', set: B.set, variant: B.variant, light: B.light, async play(g) {
    if (B.env) g.light(B.light || g.lightId, B.env, 0);
    const M = g.spot(B.mark), yaw = (M.yaw || 0) + (B.yaw || 0);
    // `right` is the viewer's right, so it is the mark's left.
    const P = (r, f, up = 0) => { const p = offset(M.pos, yaw, -r, 0, f); return [p[0], g.world.heightAt(p[0], p[2], M.pos[1] + 1) + up, p[2]]; };
    const cast = B.cast.map(([who, [r, f], o = {}], i) => { const a = g.add(who, P(r, f), { id: 'b' + i, pose: o.pose }); a.yaw = yaw + (o.turn || 0); if (o.face) a.emote(o.face, 0.8); return a; });
    B.cast.forEach(([, , o = {}], i) => { if (o.look !== undefined) cast[i].look(cast[o.look]); });
    B.stage?.(g, cast);
    const C = B.cam, base = M.pos[1], Q = ([r, up, f]) => { const p = offset(M.pos, yaw, -r, 0, f); p[1] = base + up; return p; };
    const from = Q(C.from), at = Q(C.at), d = C.drift ?? 0.5, far = Math.hypot(from[0] - at[0], from[2] - at[2]), view = heading(from, at);
    g.cam.drive(c => {
      const t = g.clock * 0.12, asp = g.aspect || 1.78, tall = asp < 1, half = Math.tan((C.fov || 40) / 114.6) * far;
      c.pos = offset(from, view, Math.sin(t) * d, Math.sin(t * 0.7) * d * 0.2, (Math.cos(t * 0.8) * d * 0.5) - (tall ? far * 0.15 : 0));
      // Keep the cast clear of the menu: to its right on wide screens, above it on tall ones.
      c.look = tall ? offset(at, view, 0, -half * 1.25, 0) : offset(at, view, -half * asp * 2 * (C.shift ?? 0.22), 0, 0);
      c.fov = C.fov || 40; c.roll = 0;
    }, { blur: C.blur ?? 0.25 });
    if (B.acts?.length) g.also(async () => { for (let k = 0; ; k++) { await g.wait(4 + (k % 3) * 2); const [i, clip] = B.acts[k % B.acts.length]; cast[i]?.play(clip); } });
    await g.until(() => false);
  } }] };
}
