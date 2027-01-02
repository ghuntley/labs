// sets load eagerly (pure data); chapters load on demand.
import ship from './sets/ship.js';
import wilds from './sets/wilds.js';
import cave from './sets/cave.js';
import orchard from './sets/orchard.js';
import academy from './sets/academy.js';
import school from './sets/school.js';
import theatre from './sets/theatre.js';
import backstage from './sets/backstage.js';
import prison from './sets/prison.js';
import gardens from './sets/gardens.js';
export const sets = { ship, 'q-gardens': gardens, 'q-prison': prison, 'q-backstage': backstage, 'q-theatre': theatre, 'q-school': school, 'q-academy': academy, 'q-orchard': orchard, 'q-cave': cave, 'q-wilds': wilds };
// Each build starts by making room for its textures.
for (const s of Object.values(sets)) { const load = s.view; s.view = async () => { const [v, K] = await Promise.all([load(), import('./kit/scene.js')]); return { ...v, build: async ctx => { await K.prepare(ctx.R); try { return await v.build(ctx); } catch (e) { K.abandon(); throw e; } } }; }; }
// One factory serves every prop the chapters add: data.make names the model.
export const models = { q: async () => (await import('./kit/models.js')).build };
export const chapters = {
  'worcestershire': () => import('./worcestershire.js'),
  'pep-rally': () => import('./pep-rally.js'),
  'shipwreck': () => import('./shipwreck.js'),
  'merlin': () => import('./merlin.js'),
  'fire-of-truth': () => import('./fire-of-truth.js'),
  'pirates': () => import('./pirates.js'),
  'body-swap': () => import('./body-swap.js'),
  'dressing-room': () => import('./dressing-room.js'),
  'jailbreak': () => import('./jailbreak.js'),
  'rescue': () => import('./rescue.js'),
  'showtime': () => import('./showtime.js'),
  'happily': () => import('./happily.js'),
};
