// Who stands in a scene while its dialogue plays, and where. Pure layout; the view draws it.
import { AFAR } from './afar.js';
import { castOf, collide, blocked } from './layout.js';

const FOES = new Set(['Locke', 'Sadia', 'Tantalid', 'Dazzo', 'Oberon', 'Urisel', 'Malahite', 'Mandragore', 'Quixos', 'Prophaniti', 'Eyclone', 'Lyko', 'Osma', 'Heldane', 'Thug', 'Glaw', 'Frontalle', 'Etrik', 'Estrum', 'Pye']);
// Speakers the general rules get wrong.
const SHOWN = { 'x00.2': ['Cherubael'] };
const UNSEEN = { 'x01.2': ['Vibben'], 'm10.1': ['Aemos'], 'h06.1': ['Cherubael'], 'h13.3': ['Inex'], 'm15.2': ['Osma'], 'x24.0': ['Bequin'] };
const ALIAS = { "Kharnagar's master": 'Quixos', 'Hooded intruder': 'Endor', 'Scaled hulk': 'Thug' };

export const isBoss = (b, who) => !!b.boss && !!who && (ALIAS[b.boss.name] === who || b.boss.name.split(' ').includes(who));

// Everyone who speaks in person during one stretch of dialogue ('pre', 'mid' or 'post').
// Returns [{ name, boss, foe, guest }]; `guest` marks someone who is not part of the scene's own cast.
export function speakers(b, id, phase) {
  const hero = b.hero || 'Eisenhorn', cast = castOf(b), out = [];
  const far = w => (UNSEEN[id] || []).includes(w) || ((AFAR[id] || []).includes(w) && !(SHOWN[id] || []).includes(w));
  for (const [w] of b[phase] || []) {
    if (!w || w === hero || out.some(o => o.name === w) || far(w)) continue;
    const boss = isBoss(b, w);
    if (w === 'Pontius' && !boss) continue; // a voice from the casket
    out.push({ name: w, boss, foe: boss || (FOES.has(w) && !cast.includes(w)) || (w === 'Cherubael' && !cast.includes(w) && id[0] !== 'h'), guest: !cast.includes(w) });
  }
  return out;
}

// A clear spot near the hero: foes ahead, friends to either side.
export function mark(L, p, i, foe, taken = [], gap = 0) {
  const base = foe ? [0, 0.5, -0.5, 1, -1] : [1.0, -1.0, 1.9, -1.9, 0.5, -0.5];
  const d = (foe ? 4.2 : 2.6) + gap;
  let best = null, bs = -1;
  for (let k = 0; k < 12; k++) {
    const a = Math.PI + base[(i + k) % base.length] + (k >= base.length ? 0.35 : 0), r = d + (k >= base.length ? 0.8 : 0);
    const q = collide(L, { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }, 0.5);
    const room = Math.min(Math.hypot(q.x - p.x, q.z - p.z), ...taken.map(t => Math.hypot(t.x - q.x, t.z - q.z) * 1.6)) - (blocked(L, p.x, p.z, q.x, q.z) ? 5 : 0);
    if (room > d * 0.8) return q;
    if (room > bs) { bs = room; best = q; }
  }
  return best;
}
