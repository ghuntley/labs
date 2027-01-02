// Supporting characters, crowds and hand props. See README.md.
import { castModule, Figure } from '../heroes/shared/index.js';
import { FOLK } from './cast.js';
import { createProps } from './props.js';
import { createCrowds } from './crowd.js';

export const folk = (c, o) => FOLK[c.id]?.(c.costume, o) || null;
// The mirror accepts pictures before its model has loaded.
const resolve = (c, o) => {
  const d = folk(c, o); if (c.id !== 'mirror') return d;
  return { ...d, make(R, id, opt) { const f = new Figure(R, id, d, opt); f.show ||= (src, so) => { f.pendingShow = [src, so]; }; return f; } };
};

export async function createCast(R, cast) {
  const props = createProps(R), crowds = createCrowds(R), base = castModule(R, 'assets/folk/', resolve);
  return {
    ...base,
    async preload(ids) { await Promise.all([base.preload(ids), props.load(), crowds.load()]); },
    // Hand prop: origin at the grip, +Z along the handle, +Y along the knuckles.
    prop: id => props.make(id),
    // Background crowd. o: { kind: 'duloc'|'village'|'knights'|'wedding'|'fairytale'|'party', area, mood, seed, seat }
    crowd: (n, o = {}) => crowds.make(n, o),
  };
}
