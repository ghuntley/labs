import { Kit } from './kit.js';
import { layout } from '../../core/layouts.js';
import { loadModels } from './models.js';
import { SETS1 } from './sets1.js';
import { SETS2 } from './sets2.js';

export const SETS = { ...SETS1, ...SETS2 };
export async function buildSet(id, variant, q) {
  await loadModels();
  const k = new Kit(id, variant || 'day', layout(id), q);
  SETS[id](k);
  return k.finish();
}
