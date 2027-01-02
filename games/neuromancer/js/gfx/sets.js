import { Kit } from './kit.js';
import { layout } from '../../core/layouts.js';
import { loadModels } from './models.js';
import { SETS1 } from './sets1.js';
import { SETS2 } from './sets2.js';
import { SETS3 } from './sets3.js';
import { SETS4 } from './sets4.js';

export const SETS = { ...SETS1, ...SETS2, ...SETS3, ...SETS4 };
export async function buildSet(id, variant, q) {
  await loadModels();
  const k = new Kit(id, variant || '', layout(id), q);
  (SETS[id] || SETS.chat)(k);
  return k.finish();
}
