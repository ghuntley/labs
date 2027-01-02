// Donkey, Dragon and horses: creatures that animate themselves.
import { castModule } from '../heroes/shared/index.js';
import { BeastAnimator } from './animator.js';
import { STYLES } from './styles.js';

const BUILT = { donkey: ['plain'], dragon: ['plain'], horse: ['white', 'brown'] };

export function beast(id, look) {
  const have = BUILT[id]; if (!have?.length) return null;
  const S = STYLES[id] || {};
  return {
    model: `assets/beasts/${id}_${have.includes(look) ? look : have[0]}.glb`,
    ...S.def?.(look),
    setup(fig) {
      const an = fig.animator = new BeastAnimator(fig, S);
      S.init?.(an, fig);
      fig.animate = (dt, a, ctx) => an.update(dt, a, ctx);
      fig.onTeleport = () => an.reset();
    },
  };
}

export async function createCast(R, cast) {
  return castModule(R, 'assets/beasts/', c => beast(c.id, c.costume));
}
