// The living scene behind the title menu. Returns null when there is nothing to show.
import { SETS } from '../engine/registry.js';

// { set, variant, light, cast: [[who, at, pose, face]], cam: { from, at, fov, drift } }
export const BACKDROP = null;

export function backdropChapter(B = BACKDROP) {
  if (!B || !SETS[B.set]) return null;
  return { id: 'backdrop', mode: true, lines: {}, sets: [B.set], cast: B.cast.map(c => c[0]), scenes: [{ id: 'menu', set: B.set, variant: B.variant, light: B.light, async play(g) {
    const cast = B.cast.map(([who, at, pose, face, look], i) => { const a = g.add(who, at, { id: 'b' + i, pose }); if (face) a.emote(face, 0.8); a.data.look = look; return a; });
    for (const a of cast) if (a.data.look !== undefined) a.look(cast[a.data.look]);
    B.stage?.(g, cast);
    const C = B.cam, from = g.pos(C.from), at = g.pos(C.at), d = C.drift ?? 0.6;
    g.cam.drive(c => {
      const t = g.clock * 0.12, tall = g.aspect < 1;
      c.pos = [from[0] + Math.sin(t) * d, from[1] + Math.sin(t * 0.7) * d * 0.2, from[2] + Math.cos(t * 0.8) * d * 0.5];
      c.look = tall && C.tallAt ? g.pos(C.tallAt) : at; c.fov = C.fov || 40; c.roll = 0;
    }, { blur: C.blur ?? 0.25 });
    if (B.acts?.length) g.also(async () => { for (let k = 0; ; k++) { await g.wait(5 + (k % 3) * 2); const [i, clip] = B.acts[k % B.acts.length]; cast[i]?.play(clip); } });
    await g.until(() => false);
  } }] };
}
