// The inside of Theseus and its craft.
// Owned by `ship`. See tests/blindsight/CONTRACT.md.
import { addSet } from '../core/hub.js';
import { loadSet } from '../core/set.js';
import { family, SU } from './surface.js';
import { batch } from './batch.js';
import { TUNE } from './tuning.js';
import { rig } from './rig.js';

const SETS = { theseus: 'ship/theseus.bin' };
let live = null;

async function load(L, ctx) {
  const h = await loadSet(SETS[L.id], { variant: L.lookName || 'default' });
  const D = h.data;
  h.dressed = D.dressed; h.hooks = {}; h.extras = [...(D.extras || [])];
  // Carved slabs of the generated scenery stay on just beneath the authored floor.
  const kept = D.keep || [];
  h.keep = { extras: e => e.k === 'screen' || e.k === 'field' || e.k === 'planet',
    items: it => !!it.tag || kept.some(k => it.prim === 'box' && it.m === k[0] && Math.abs(it.x - k[1]) < 0.05 && Math.abs(it.y - k[2]) < 0.05 && Math.abs(it.z - k[3]) < 0.05) };
  const { zones } = batch(h, pc => pc.p.zone || 'all');
  h.zones = zones;
  for (const pc of h.pieces) if (pc.p.tag) {
    const k = [].concat(pc.mesh.material)[0]?.userData.ship; if (k === 'g') pc.mesh.renderOrder = 5;
  }

  const chan = D.chan || [], groups = h.bake?.groups || [];
  const anim = chan.map(c => (c[3] === -1 ? null : groups.find(g => g.name === c[3])));
  const push = () => chan.forEach((c, i) => { const k = (anim[i] ? anim[i].k : 1) * (h.chanK?.[i] ?? 1); SU.uCh.value[i]?.set(c[0] * k, c[1] * k, c[2] * k); });
  const activate = () => {
    live = h; push();
    SU.uSK.value.set(TUNE.wearK * (D.wear ?? 1), TUNE.grimeK * (D.grime ?? 1), TUNE.emitGain * (D.emit ?? 1), TUNE.screenGain * (D.screens ?? 1));
    SU.uSK2.value.set(D.frost || 0, D.alarm || 0, ctx.hub.comfort.flash ?? 1, TUNE.aoK);
    SU.uSK3.value.set(TUNE.normalK, TUNE.throughK, 0, 0);
  };
  const tick = rig(h, L, ctx);
  h.built = S => {
    activate();
    if (kept.length) for (const o of S.root.children) if (o !== h.root && o.isMesh && o.geometry.attributes.aTan) o.position.y -= 0.08;
  };
  const Z = D.zones || [];
  h.update = (dt, t) => {
    if (groups.length || h.chanK) push();
    tick?.(dt, t);
    if (Z.length) {
      const z = ctx.R.cam.position.z, here = Z.find(q => z >= q.z0 && z < q.z1);
      for (const q of Z) if (zones[q.name]) zones[q.name].visible = !here?.sees || q === here || here.sees.includes(q.name);
    }
  };
  const free = h.dispose; h.dispose = () => { if (live === h) live = null; h.onDispose?.(); free(); };
  return h;
}

export async function install(hub, reg) {
  reg.materials.ship = family;
  addSet('ship', L => !!SETS[L.id], load);
  return { get set() { return live; }, tune: TUNE, sets: Object.keys(SETS) };
}
