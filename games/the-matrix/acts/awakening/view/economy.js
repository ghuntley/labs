// Keeps supporting characters affordable on phones. Scripts mark them with actor.data.extra:
//   1  seen in the middle distance: one step less detail on the body, only the main masses cast shadows
//   2  background: no shadow at all
import { lean } from './kit.js';

const done = new WeakSet();
export function economise(V) {
  if (!lean(V.q) || !V.figs) return;
  for (const [a, f] of V.figs) {
    const e = a.data?.extra || (a.data?.lod >= 2 ? 2 : 0), fig = f.fig;
    if (!e || done.has(fig)) continue; done.add(fig);
    if (fig.minLod !== undefined && fig.fixedLod == null && fig.minLod < 1) { fig.minLod = 1; fig.applyLod?.(Math.max(1, fig.lod), fig.headLod); }
    for (const m of fig.meshes || []) if (e > 1 || !/^(body|wear|head)$/.test(m.name)) m.castShadow = false;
  }
}
