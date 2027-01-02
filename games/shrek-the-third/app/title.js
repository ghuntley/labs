// The living backdrop behind the main menu. Content owners may improve it.
import { LIVE } from '../play/modes.js';
export default () => {
  const P = LIVE.title || { set: 'meadow', center: [0, 0, 0], stage: { look: 'golden' } }, [x, y, z] = P.center;
  const at = (dx, dz, yaw = 0) => [x + dx, y, z + dz, yaw];
  return { id: 'title', mode: true, lines: {}, sets: [P.set], cast: ['shrek', 'fiona', 'donkey', 'puss'], beats: [{ id: 'title', title: 'Title', set: P.set, stage: P.stage, async run(g) {
    const s = g.spawn('shrek', 'shrek', at(0, 0, -0.2), { base: 'arms_crossed' }), f = g.spawn('fiona', 'fiona', at(-1.6, -0.3, 0.3), { base: 'hands_hips' });
    const d = g.spawn('donkey', 'donkey', at(1.9, 0.6, -0.6), { base: 'idle_happy' }), p = g.spawn('puss', 'puss', at(0.7, 1.6, 0), { base: 'idle_proud' });
    s.emote('smirk'); f.emote('smile'); d.emote('grin');
    g.cam.drive(c => { const t = g.realTime * 0.08, a = Math.sin(t) * 0.35, tall = g.aspect < 1, r = tall ? 8.5 : 8.5, off = tall ? 0 : 2.6;
      c.pos = [x + Math.sin(a) * r - off * 0.3, y + 2, z + Math.cos(a) * r]; c.look = [x - off, y + (tall ? -1.6 : 1.3), z]; c.fov = 45; });
    const moves = [[d, 'bray'], [p, 'bow'], [s, 'shrug'], [f, 'laugh'], [d, 'laugh'], [p, 'wave']]; let i = 0;
    for (;;) { await g.wait(4); const [a, m] = moves[i++ % moves.length]; a.anim(m); }
  } }] };
};
