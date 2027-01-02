// The set of the opening: six places far apart, of which only the one in shot is drawn.
import { def } from '../../sets/common.js';
import { dressWith } from '../act3/kit.js';
import { comfort } from '../act3/tuning.js';
import { PLACES, L, SHOTS, live, shotAt, cameraAt, loopsAt, LENGTH } from './reel.js';
import { place, U } from './kit.js';
import * as sky from './sky.js';
import * as roofs from './roofs.js';
import * as gate from './gate.js';
import * as watch from './watch.js';
import * as spirals from './spirals.js';
import * as hotel from './hotel.js';
import { dress } from './doctor.js';
import { map } from './models.js';

const BUILD = { sky, roofs, gate, watch, spirals, hotel };
// One panorama lights every place, so that a cut never waits for another to load.
const ENV = { env: 'square', envTint: [0.9, 1, 0.9], envSat: 0.4, meter: 0, lift: [0, 0, 0], toe: 0.012 };
const lookOf = (id, shot) => { const m = BUILD[id], [name, o] = m.looks?.[shot] || m.look; return [name, { ...ENV, ...o }]; };

export default def('opening', {
  name: 'Midnight', look: 'void', lookOpts: lookOf('sky')[1], interior: false, amb: 'space', music: 'dread',
  env: { bake: false, reflect: false, autoFill: false, trim: false, shadowRange: 30, ground: 0 },
  ready: dress,
  mats: ['concrete', 'plaster', 'plasterWorn', 'painted', 'metal'],
}, k => {
  k.world.ground = 0;
  k.bounds = [-12, 0, -28, 32, 12, 10];
  k.mark('start', L.stand[0], L.stand[2], 0);
  k.mark('doors', L.doorX, L.doorZ, Math.PI);
  for (const s of SHOTS) k.shot(s.id === 'stars' ? 'main' : s.id, null, null, { dur: s.dur, fn: (g, t) => cameraAt(s.at + Math.min(t, s.dur - 1e-3), s) });
  dressWith(k, draw);
});

async function draw(D) {
  const { R, game: g, stage } = D;
  D.clock = U(0);
  const sense = () => { Object.assign(live, comfort(R)); live.aspect = R.camera.aspect || 16 / 9; };
  sense();
  D.P.sub({ brass: 'metal#a08040', enamel: 'paint', lime: 'slab', ashlar: 'slab', tar: 'slab', ...(D.lo ? { timber: 'paint', matte: 'paint' } : {}) });

  const places = {};
  const t0 = performance.now();
  const [puffs, nz] = await Promise.all([map(D, 'puffs', { srgb: false, max: 1024 }), map(D, 'noise', { srgb: false, repeat: true, max: 512 })]);
  D.air = { puffs, noise: nz };
  await Promise.all(Object.keys(PLACES).map(async id => {
    const P = places[id] = place(D, id);
    try { await BUILD[id].build(P); } catch (e) { console.error(`act6 ${id}:`, e?.stack || e); }
    P.done();
  }));
  D.buildMs = performance.now() - t0;

  // sound held under the pictures
  const loops = {}, A = stage.audio;
  const sound = t => {
    const want = t == null ? {} : loopsAt(t);
    for (const id in loops) if (!want[id]) { loops[id]?.stop?.(0.4); delete loops[id]; }
    for (const id in want) {
      const [vol, power] = want[id];
      if (!(id in loops)) loops[id] = A?.loop?.(id, { vol, power });
      else loops[id]?.set?.({ vol, power });
    }
  };
  D.end(() => { sound(null); live.head = null; });

  let cur = null, lookKey = null;
  const nearest = () => { const c = R.camera.position; let best = 'sky', bd = 1e9; for (const id in PLACES) { const o = PLACES[id], d = Math.hypot(c.x - o[0], c.z - o[2]); if (d < bd) { bd = d; best = id; } } return best; };
  D.tick((dt, time) => {
    sense();
    const r = g.reel, rig = stage.rig;
    // the director lets go of the fade as a scene ends; hold the black
    if (g.leaving && r?.done) g.fade = 1;
    let t = r ? r.t : 0, id;
    if (rig.override || !r) { id = nearest(); const s = SHOTS.find(q => q.place === id); t = D.scrub ?? s.at + Math.min(time, s.dur * 0.6); }
    const s = shotAt(Math.min(t, LENGTH - 1e-3));
    id ||= s.place;
    if (id !== cur) { cur = id; for (const k in places) places[k].root.visible = k === id; }
    const key = BUILD[id].looks?.[s.id] ? s.id : id;
    if (key !== lookKey) {
      lookKey = key; const [name, o] = lookOf(id, s.id);
      if (R.set?.env && typeof R.set.env === 'object') R.set.env.shadowRange = BUILD[id].shadowRange ?? 30;
      R.setLook(name, o, 0);
    }
    D.clock.value = t;
    for (const f of places[id].ticks) f(t, t - s.at, s, dt);
    sound(r && !r.done && !g.leaving ? t : null);
  });
  stage.act6 = { places, D };
  D.end(() => { if (stage.act6?.D === D) stage.act6 = null; });
}
