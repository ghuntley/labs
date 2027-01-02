// Which model, optional parts and colours each supporting character uses. Groups vary with the seed.
import { random, hash } from '../engine/math.js';
import { mirrorDef, critterDef } from './own.js';

// Tint slots: 1 skin, 2 hair, 3..7 clothing.
const SKINS = ['#e0b098', '#d8a488', '#d4a088', '#c89678', '#b08468', '#98705a', '#dcae96', '#d2a48c'];
const HAIRS = ['#3a281c', '#5a3a22', '#6e4a2a', '#2a201a', '#7a5a34', '#6a3a20', '#8a6c44', '#4a3426'];
const EARTH = ['#8c7e64', '#76564a', '#6e6e52', '#6e604e', '#62666c', '#806650', '#a09478', '#5e5648', '#7a6e58'];
const DULL = ['#5a4a36', '#4a4436', '#4e4030', '#5e5644', '#3e3a34', '#6a5a40'];
const HIDE = ['#5a3c26', '#3e3024', '#6a4a2a', '#4a3a2c', '#5a3024'];
const MUTED = ['#6a3a30', '#4a5a3a', '#7a6030', '#3e4a5a', '#5a4a40', '#6a4a5a'];
const BRIGHT = ['#3e5880', '#8e3a32', '#4a6e4e', '#b08c40', '#6e4264', '#3e6e6c', '#a8663a', '#56507e'];
const PALE = ['#e0d8c0', '#d8c8a0', '#e8e0cc', '#c8b890'];
const HERALD = [['#2a4a8a', '#9a2420', '#c02a20', '#e0c060'], ['#2e7a78', '#d8d8d0', '#e8e8e0', '#e8e0c8'], ['#7a1e1a', '#2a2a2e', '#2a2a2e', '#d0b060'], ['#3a6a3a', '#c8a040', '#e0c060', '#f0e8d0'],
  ['#5a3a7a', '#c8c8c0', '#c8c8c0', '#e0c060'], ['#c8c4b8', '#2a4a8a', '#2a4a8a', '#b02a20'], ['#b8642a', '#3a3a40', '#e0c060', '#f0e8d0'], ['#2a3a6a', '#c8a040', '#c8a040', '#f0e8d0']];
const GREENS = ['#6c7a5e', '#5e7040', '#7a7a4a', '#56684e', '#80805a'];

const DWARF = ['#6a7a3a', '#8a4a3a', '#4a6a8a', '#a08a3a', '#5a7a6a', '#7a5a7a', '#8a6a4a'];

const file = n => `assets/folk/${n}.glb`;
const one = (n, def = {}) => () => ({ model: file(n), ...def });
const each = (id, def) => look => ({ model: file(`${id}_${look}`), ...def });

// A group: `count` fixed variants drawn from the generator, so shared geometry stays bounded.
function group(id, models, gen, count = 12) {
  const cache = [];
  const make = i => {
    if (cache[i]) return cache[i];
    const r = random(hash(id) + i * 7919), model = models[i % models.length];
    const v = gen(r, model, i) || {};
    return (cache[i] = { ...v, model: file(model), models: models.map(file) });
  };
  return (look, o = {}) => make(o.seed === undefined ? 0 : (typeof o.seed === 'number' ? Math.abs(Math.floor(o.seed)) : hash(String(o.seed))) % count);
}
const maybe = (r, p, a, b = null) => (r() < p ? a : b);
const person = r => ({ 1: r.pick(SKINS), 2: r.pick(HAIRS) });
const opts = (...l) => l.filter(Boolean);

const MEN = ['villager_a', 'villager_b', 'villager_c'];
const peasant = group('peasant', MEN, r => {
  const head = r.pick(['hair', 'hair', 'hair2', 'hood', 'cap']);
  return { show: opts(head, head !== 'hood' && maybe(r, 0.6, 'vest', maybe(r, 0.5, 'cowl')), maybe(r, 0.4, 'pouch'), r.pick(['beard', 'tache', null, 'beard'])),
    pal: { ...person(r), 3: r.pick(EARTH), 4: r.pick(DULL), 5: r.pick(HIDE), 6: r.pick(MUTED) } };
});
const farmer = group('farmer', MEN, r => ({ show: opts(maybe(r, 0.75, 'straw', 'hair'), maybe(r, 0.6, 'vest'), maybe(r, 0.5, 'pouch'), r.pick(['beard', 'tache', null])),
  pal: { ...person(r), 3: r.pick(['#b0a080', '#a08c68', '#8a7a58', '#9a8a70']), 4: r.pick(DULL), 5: r.pick(HIDE), 6: r.pick(MUTED) } }));
const town = (r, extra) => { const a = r.int(0, BRIGHT.length - 1), b = (a + r.int(1, BRIGHT.length - 1)) % BRIGHT.length; return { ...person(r), 3: BRIGHT[a], 4: r.pick([...PALE, '#4a3a30', '#3a3a4a']), 5: BRIGHT[b], 7: r.pick(PALE), ...extra }; };
const townsman = group('townsman', ['townsman'], r => ({ show: opts(r.pick(['hair', 'beret', 'chaperon']), maybe(r, 0.4, 'tache')), pal: town(r) }));
const woman = group('woman', ['woman_a', 'woman_b'], r => ({ show: opts(r.pick(['hair', 'hair2', 'coif']), maybe(r, 0.7, 'apron'), maybe(r, 0.3, 'shawl')),
  pal: { ...person(r), 3: r.pick([...EARTH, ...MUTED]), 5: r.pick([...HIDE, ...MUTED]), 6: r.pick(MUTED), 7: r.pick(['#cfc4a8', '#c8bca0', '#b8ac90']) } }));
const townswoman = group('townswoman', ['townswoman_a', 'townswoman_b'], r => ({ show: [r.pick(['hair', 'hair2', 'coif'])], pal: town(r) }));
const fan = group('fan', ['townswoman_b', 'townswoman_a'], r => ({ show: [r.pick(['hair', 'hair2'])], pal: town(r), rest: { smile: 0.4 } }));

const knight = (name, n, tab = 0.8) => group(name, [name], (r, m, i) => {
  const [a, b, c, d] = HERALD[(i + (name.length % 3)) % HERALD.length];
  return { show: opts('helm' + (i % n), maybe(r, tab, r.pick(['tabard', 'tabard2']), maybe(r, 0.5, 'cape'))), pal: { 3: a, 4: b, 5: c, 7: d } };
}, 8);
const merry = (name, models, extra) => group(name, models, r => ({ show: opts(extra || maybe(r, 0.6, 'pouch')),
  pal: { ...person(r), 3: r.pick(GREENS), 4: r.pick(['#6a5a44', '#5a5040', '#6e6448', '#4e4a3a']), 5: r.pick(['#5c5040', '#6a5a40', '#4e5a3a', '#7a6a50']), 6: r.pick(GREENS) } }), 8);

const looks = (table, first) => (look, o) => (table[look] || table[first] || Object.values(table)[0])(look, o);

export const FOLK = {
  hood: one('hood'),
  merryman: looks({ green: merry('merry', ['merry_a', 'merry_b']), stout: merry('stout', ['merry_stout']), accordion: merry('acc', ['merry_a', 'merry_stout'], 'accordion'), archer: merry('archer', ['merry_b', 'merry_a'], 'quiver') }),
  captain: one('captain'),
  guard: looks({ armor: group('guard', ['guard'], (r, m, i) => ({ show: [i % 4 === 3 ? 'open' : 'helm'], pal: person(r) }), 4), crossbow: one('guard', { show: ['open', 'bolts'] }), herald: one('herald') }),
  knight: looks({ armor: knight('knight_a', 3), brute: knight('knight_brute', 2, 0.6), lean: knight('knight_lean', 2) }),
  villager: looks({ peasant, farmer, old: group('old', ['villager_old'], r => ({ pal: { 1: r.pick(SKINS), 3: r.pick(EARTH), 4: r.pick(DULL), 6: r.pick(MUTED) } }), 6), townsman }),
  villagerf: looks({ peasant: woman, townswoman, fan }),
  gingy: each('gingy'),
  pinocchio: one('pinocchio'),
  pig: look => ({ model: file('pig'), show: [look] }),
  mirror: () => mirrorDef(), bird: look => critterDef('bird', look), critter: (look, o) => critterDef('critter', look, o),
  thelonius: one('thelonius'), mascot: one('mascot'), bishop: one('bishop'), crier: one('crier'),
  oldwoman: one('oldwoman', { rest: { frown: 0.3, browDown: 0.25 } }), geppetto: one('geppetto'), peterpan: one('peterpan'),
  cinderella: one('cinderella'), snowwhite: one('snowwhite'), piper: one('piper'),
  wolf: one('wolf', { rest: { blink: 0.2 } }), mouse: one('mouse'), bear: each('bear'),
  dwarf: group('dwarf', ['dwarf_a', 'dwarf_b', 'dwarf_c'], (r, m, i) => ({ show: opts(maybe(r, 0.4, 'vest'), maybe(r, 0.4, 'pouch')),
    pal: { 1: r.pick(SKINS.slice(0, 4)), 2: m === 'dwarf_b' ? r.pick(['#c8c4bc', '#a8a49c']) : r.pick(['#6a4a2a', '#8a5a2a', '#4a3020', '#a07040', '#9a9a90']),
      3: DWARF[i % 7], 4: r.pick(DULL), 5: r.pick(['#c8b890', '#6a4a2a', '#a89a78']), 6: DWARF[(i * 3 + 2) % 7] } }), 7),
  witch: group('witch', ['witch_a', 'witch_b'], r => ({ show: [r.pick(['cape', 'apron'])], rest: { smirk: 0.4 },
    pal: { 3: r.pick(['#2e2a34', '#2a3028', '#342a2a', '#26282e']), 5: r.pick(['#5a3a6a', '#3a5a3a', '#6a2a2a', '#4a4a5a', '#7a5a2a']) } }), 6),
  fairy: looks({
    godmother: group('godmother', ['fairy_godmother'], (r, m, i) => ({ pal: { 3: ['#7a8ac8', '#c88ab0', '#7ab0a0'][i], 5: ['#c8b8e0', '#f0d0e0', '#d0e8d0'][i], 7: ['#c8c8d0', '#d8d0c0', '#b0b8d0'][i] } }), 3),
    pixie: group('pixie', ['fairy_pixie'], (r, m, i) => ({ pal: { 3: ['#8ac860', '#e88ab0', '#70b0e8', '#e8c050'][i], 7: ['#e0c060', '#8a4a2a', '#3a2a20', '#c86a30'][i] } }), 4),
  }),
};
