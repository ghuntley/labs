import { loadPack } from './pack.js';
import { RigDef } from './rig.js';
import { solveAll } from './grasps.js';
import { loadSkin, tex } from './skin.js';
import { sleeveGeometry, trimArm } from './sleeve.js';
import { preload } from './textures.js';

const base = new URL('../assets/', import.meta.url).href;
const tick = () => new Promise(r => setTimeout(r, 0));

export async function loadAssets(progress = () => {}) {
  progress(0.1);
  const [pack, body] = await Promise.all([loadPack(base + 'arm.bin'), loadPack(base + 'body.bin'), preload(base)]);
  progress(0.4);
  const skins = {};
  const skin = tone => (skins[tone] ??= loadSkin(base, tone));
  const first = skin('a');
  await tick();
  const def = new RigDef(pack.meta);
  const grasps = solveAll(def);
  progress(0.6);
  const armGeo = pack.geometry('arm'), armLo = pack.geometry('armLo');
  const sleeve = sleeveGeometry(def, armLo);
  trimArm(def, armGeo); trimArm(def, armLo);
  await first;
  progress(0.75);
  return { def, grasps, armGeo, armLo, sleeve, skin, body, base, tex: (n, s) => tex(base + n, s) };
}
