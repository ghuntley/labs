// The living backdrop behind the main menu.
import { LIVE } from '../play/modes.js';
import { viewFov } from '../core/layout.js';

export default () => {
  const P = LIVE.title || { set: 'meadow', center: [0, 0, 0], stage: { look: 'golden' } }, [x, y, z] = P.center;
  const at = (dx, dz, yaw = 0) => [x + dx, y, z + dz, yaw];
  return { id: 'title', mode: true, lines: {}, sets: [P.set], cast: ['shrek', 'fiona', 'donkey', 'puss', 'artie'], beats: [{ id: 'title', title: 'Title', set: P.set, stage: P.stage, async run(g) {
    for (const c of g.props.values()) c.show(false);
    const s = g.spawn('shrek', 'shrek', at(0.4, -0.1, -0.15), { base: 'arms_crossed' }), f = g.spawn('fiona', 'fiona', at(-1.75, 0, 0.3), { base: 'hands_hips' });
    const d = g.spawn('donkey', 'donkey', at(1.7, 0.5, -0.55), { base: 'idle_happy' }), p = g.spawn('puss', 'puss', at(0.55, 1.7, -0.1), { base: 'idle_proud' });
    const a = g.spawn('artie', 'artie', at(-0.85, -1.0, 0.1), { base: 'idle_nervous' });
    s.emote('smirk'); f.emote('smile'); d.emote('grin'); p.emote('smirk'); a.emote('sheepish');
    const all = [s, f, d, p, a];
    for (const c of all) c.look([x + 0.5, y + 1.6, z + 9]);
    g.cam.drive(c => {
      const asp = g.aspect || 1.6, tall = asp < 1.05, ang = Math.sin(g.realTime * 0.07) * 0.22;
      const fov = 40, half = Math.tan(viewFov(fov, asp) * Math.PI / 360), wide = half * asp;
      // Keep the group in the part of the screen the menu leaves free.
      const free = innerWidth > 0 ? Math.min(0.6, (Math.max(24, innerWidth * 0.05) + 440) / innerWidth) : 0.4;
      const r = tall ? Math.max(7, 2.6 / (wide * 0.95)) : Math.max(6.5, 2.7 / (wide * (1 - free) * 0.95));
      const side = tall ? 0 : -wide * r * free, drop = tall ? -half * r * 0.42 : 0;
      const cx = x + 0.2, cy = y + 1.25;
      c.pos = [cx + Math.sin(ang) * r + side * 0.8, y + (tall ? 1.9 : 1.6), z + Math.cos(ang) * r];
      c.look = [cx + side, cy + drop, z]; c.fov = fov; c.focusOverride = r;
    }, { aperture: 0.3, subject: s, light: { preset: 'three', with: [f, d, p, a], wide: true, fill: 0.35, rim: 1.2, cross: false } });
    const moves = [[d, 'bray', s], [s, 'facepalm'], [p, 'bow'], [a, 'wave'], [f, 'laugh'], [d, 'laugh', p], [p, 'hat_off'], [s, 'shrug'], [a, 'thumbs_up'], [f, 'fist_pump'], [d, 'rear_up', s], [s, 'sigh']]; let i = 0;
    for (;;) {
      await g.wait(3.5); const [who, m, watcher] = moves[i++ % moves.length]; who.anim(m);
      if (watcher) { watcher.look(who); g.after(2.5, () => watcher.look([x + 0.5, y + 1.6, z + 9])); }
    }
  } }] };
};
