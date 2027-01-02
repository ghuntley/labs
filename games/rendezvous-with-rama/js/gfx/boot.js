import { tex, data, loadModels, configure } from './assets.js';
import { E } from './env.js';
import { TX, GROUND, setMatQuality } from './mat.js';
import { loadLayers, loadGround } from './relief.js';
import { loadHDRIs } from './hdri.js';

export const SURF = Object.keys(GROUND);
export async function bootAssets(q, lean = false) {
  configure({ aniso: q.aniso, texScale: q.tex, lean }); setMatQuality(q);
  const jobs = SURF.flatMap(n => [tex(n + '.webp').then(t => { TX[n] = t; }), loadGround(n, GROUND[n].d * 1.2, q.tex, lean).then(t => { TX[n + 'R'] = t; })]);
  jobs.push(data('noise.webp').then(t => { E.tNoise.value = t; }), data('grime.webp').then(t => { E.tGrime.value = t; }), data('cloud.webp').then(t => { E.tCloud.value = t; }),
    data('wear.webp').then(t => { E.tWear.value = t; }),
    tex('decals.webp', { repeat: false, lean: true }).then(t => { TX.decals = t; }), data('decals_n.webp', { repeat: false }).then(t => { TX.decalsN = t; }),
    data('sprite.webp', { repeat: false }).then(t => { TX.sprite = t; }), data('water_n.webp').then(t => { TX.waterN = t; }),
    loadLayers(Math.max(256, q.relief), lean).then(([a, b]) => { TX.relief = a; TX.reliefM = b; }), loadHDRIs());
  for (const f of ['ships', 'craft', 'props', 'suit']) jobs.push(loadModels(f + '.bin'));
  await Promise.all(jobs);
}
