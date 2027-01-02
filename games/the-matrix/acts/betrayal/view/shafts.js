// Secondary light shafts: cones under lamps, daylight through gaps and skylights. The lists live in
// areas/*.js; the main window shafts live in view/areas/*.js. These are drawn only near the camera, and
// fewer of them on phones and low tiers.
import { SHAFTS } from '../areas/index.js';
export { SHAFTS };

/** Add a set's secondary shafts. `zone()` may name the part of the set the camera is in. */
export function shafts(S, name) {
  const list = SHAFTS[name];
  if (!list || S.fb || !(S.q.vol > 0)) return;
  const cap = S.q.detail > 2 ? 8 : S.q.detail > 1 ? (S.q.handheld ? 3 : 5) : 2;
  const live = list.map(({ far = 22, zone, ...d }) => ({ far, zone, at: d.pos.map((v, i) => (v + d.target[i]) / 2), v: S.R.addVolume({ ...d, intensity: d.intensity * S.dim }) }));
  const near = [];
  S.ups.push(() => {
    const c = S.R.camera.position, here = S.zone?.(); near.length = 0;
    for (const e of live) {
      e.d = Math.hypot(e.at[0] - c.x, (e.at[1] - c.y) * 1.5, e.at[2] - c.z);
      e.v.enabled = false;
      if (e.d < e.far && (!e.zone || !here || e.zone === here)) near.push(e);
    }
    if (near.length > cap) near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < Math.min(cap, near.length); i++) near[i].v.enabled = true;
  });
}
