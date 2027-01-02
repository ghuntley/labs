// The living scene behind the title. It follows the player's progress through the story.
const SETS = [
  { stage: 'swamp', variant: 'day', mark: 'yard', cast: [['shrek', 0, 0, 'idle'], ['fiona', 1.5, -0.5, 'idle'], ['donkey', -1.7, 0.3, 'idle']] },
  { stage: 'forest', variant: 'golden', mark: 'center', cast: [['shrek', 0, 0, 'arms_crossed'], ['donkey', -1.8, 0.2, 'idle'], ['puss', 1.3, 0.9, 'idle_proud']] },
  { stage: 'palace-front', variant: 'gala', mark: 'meet', cast: [['shrek:human', 0, 0, 'idle_proud'], ['fiona:human', 1.3, -0.3, 'hands_hips'], ['donkey:stallion', -2.2, -0.8, 'idle'], ['puss', 0.6, 1.2, 'idle_proud']] },
  { stage: 'swamp', variant: 'night', mark: 'yard', cast: [['shrek', 0, 0, 'dance'], ['fiona', 1.6, -0.3, 'dance'], ['donkey', -1.8, 0.2, 'dance'], ['puss', 0.7, 1.3, 'dance']] },
];
const FIDGETS = ['wave', 'laugh', 'shrug', 'stretch', 'look_around', 'yawn', 'thumbs_up', 'flex'];

export function backdrop(set, free) {
  const S = SETS[set] || SETS[0];
  return { id: 'backdrop', mode: true, lines: {}, stages: [S.stage], cast: S.cast.map(c => c[0]), scenes: [{ id: 'idle', stage: S.stage, variant: S.variant, async run(g) {
    const [cx, cy, cz] = g.mark(S.mark), at = (x, z) => { const p = [cx + x, cy, cz + z]; g.world.push(p, 0.5, 1.8); p[1] = g.world.ground(p[0], cy + 1, p[2])?.y ?? cy; return p; };
    const cast = S.cast.map(([ref, x, z, pose], i) => { const a = g.spawn('b' + i, ref, at(x, z), { pose }); a.yaw = -x * 0.12; a.emote('smile', 0.7); return a; });
    let t = 0;
    g.cam.drive((c, dt) => {
      t += dt; const F = free(), a = Math.sin(t * 0.12) * 0.22, fov = F.tall ? 50 : 38, half = Math.tan((fov * Math.PI) / 360);
      // Stand the group in the part of the screen the menu leaves open.
      const d = F.tall ? Math.max(7, 2.6 / (half * Math.max(0.3, F.size) * 2.2)) : 8.2;
      const sx = F.tall ? 0 : (F.mid - 0.5) * 2 * d * half * g.aspect, sy = F.tall ? (0.5 - F.mid) * 2 * d * half * 1.5 : 0;
      const rx = Math.cos(a), rz = -Math.sin(a);
      c.look = [cx - rx * sx, cy + 1.15 - sy, cz - rz * sx];
      c.pos = [c.look[0] + Math.sin(a) * d, cy + 1.5 - sy * 0.6, c.look[2] + Math.cos(a) * d];
      c.fov = fov; c.focus = d;
    }, { blur: 0.35 });
    g.emit('fireflies', { pos: [cx, cy + 1.5, cz], size: [10, 3, 8] });
    for (;;) {
      await g.wait(g.rand.range(3, 6));
      const a = g.rand.pick(cast); if (a.pose === 'dance') continue;
      a.lookAt(g.rand.chance(0.5) ? g.cam.pos : g.rand.pick(cast)); a.play(a.char === 'puss' ? g.rand.pick(['bow', 'flourish', 'hat_off']) : g.rand.pick(FIDGETS));
      await g.wait(2); a.lookAt(null);
    }
  } }] };
}
