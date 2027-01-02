// Dumps the walkable layouts and how the story uses each set, for the set builders.
import { writeFileSync } from 'node:fs';
import { LAYOUTS } from '../../../../games/neuromancer/core/layouts.js';
import { CHAPTERS } from '../../../../games/neuromancer/js/story/index.js';
import { walk, castOf } from '../../../../games/neuromancer/core/script.js';
const use = {};
for (const c of CHAPTERS) for (const s of c.scenes) {
  const u = ((use[s.set] ||= {})[s.variant || ''] ||= { scenes: [], poses: [], fx: [], looks: [], goals: [] });
  u.scenes.push(s.id);
  const at = {}; const add = (c) => { at[c.id] = c.at; at[c.id.replace(/\d+$/, '')] = c.at; if (c.pose) u.poses.push([c.at, c.pose, c.look]); };
  at.me = s.at; if (s.opts.pose) u.poses.push([s.at, s.opts.pose, s.player]);
  s.cast.forEach(add);
  for (const l of s.looks) u.looks.push([l.at, l.title]);
  walk(s.steps, st => {
    if (st.t === 'do') {
      const [a, b] = st.args;
      if (st.cmd === 'show') st.args.forEach(x => add(castOf(x)));
      if (['move', 'walk', 'hurry'].includes(st.cmd)) at[a] = b;
      if (st.cmd === 'put') at.me = a;
      if (st.cmd === 'pose' && b !== 'none') u.poses.push([at[a], b, a]);
      if (st.cmd === 'fx') u.fx.push(st.args.join(' '));
    } else if (st.at && st.t !== 'say') { for (const m of [st.at].flat()) u.goals.push([m, st.t === 'task' ? st.kind : st.t, st.label || '']); if (typeof st.at === 'string' && LAYOUTS[s.set].marks[st.at]) at.me = st.at; }
    else if (['fight', 'sneak', 'flee', 'chase'].includes(st.t)) u.goals.push(['', st.t, st.label || '']);
  });
}
writeFileSync(process.argv[2], JSON.stringify({ layouts: LAYOUTS, use }));
