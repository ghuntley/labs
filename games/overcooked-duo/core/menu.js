// Ingredients, cookware and dishes. Indices travel over the wire, so append
// rather than reorder.

export const WARES = ['pot', 'pan', 'fryer'];

// key, map glyph, name, needs chopping, colour
const ING_ROWS = [
  ['lettuce', 'l', 'Lettuce', 1, '#6cc04a'],
  ['tomato', 't', 'Tomato', 1, '#ee4030'],
  ['cucumber', 'c', 'Cucumber', 1, '#3f9a4a'],
  ['onion', 'o', 'Onion', 1, '#e8b45a'],
  ['mushroom', 'u', 'Mushroom', 1, '#c99a72'],
  ['spud', 's', 'Sweet potato', 1, '#b8456a'],
  ['meat', 'm', 'Beef', 1, '#d8505a'],
  ['bun', 'b', 'Bun', 0, '#e8a24a'],
  ['cheese', 'h', 'Cheese', 1, '#ffc928'],
  ['fish', 'f', 'Salmon', 1, '#ff8a5c'],
  ['prawn', 'p', 'Prawn', 1, '#ff7a6a'],
  ['rice', 'r', 'Rice', 0, '#f4efe2'],
  ['nori', 'n', 'Nori', 0, '#2f5a3c'],
  ['pasta', 'a', 'Pasta', 0, '#f2cf6a'],
  ['chicken', 'k', 'Chicken', 1, '#f2b8a0'],
];
export const INGS = ING_ROWS.map(([key, glyph, name, chop, color], i) => ({ i, key, glyph, name, chop: !!chop, color, raw: -1, cook: [-1, -1, -1] }));
export const ING = Object.fromEntries(INGS.map(g => [g.key, g.i]));
export const GLYPH = Object.fromEntries(INGS.map(g => [g.glyph, g.i]));

// A part is one finished thing that can sit on a plate.
// [key, name, ingredient, ware or null, count, cook seconds]
const PART_ROWS = [
  ['lettuce', 'Lettuce', 'lettuce'],
  ['tomato', 'Tomato', 'tomato'],
  ['cucumber', 'Cucumber', 'cucumber'],
  ['bun', 'Bun', 'bun'],
  ['cheese', 'Cheese', 'cheese'],
  ['fish', 'Salmon', 'fish'],
  ['prawn', 'Prawn', 'prawn'],
  ['nori', 'Nori', 'nori'],
  ['onionSoup', 'Onion soup', 'onion', 'pot', 3, 9],
  ['tomatoSoup', 'Tomato soup', 'tomato', 'pot', 3, 9],
  ['mushSoup', 'Mushroom soup', 'mushroom', 'pot', 3, 9],
  ['rice', 'Rice', 'rice', 'pot', 1, 9],
  ['pasta', 'Pasta', 'pasta', 'pot', 1, 9],
  ['patty', 'Patty', 'meat', 'pan', 1, 9],
  ['sauce', 'Tomato sauce', 'tomato', 'pan', 1, 9],
  ['fries', 'Sweet potato fries', 'spud', 'fryer', 1, 8],
  ['nuggets', 'Fried chicken', 'chicken', 'fryer', 1, 8],
];
export const PARTS = PART_ROWS.map(([key, name, ing, ware, n = 1, sec = 0], i) => {
  const g = INGS[ING[ing]], w = ware ? WARES.indexOf(ware) : -1;
  if (w < 0) g.raw = i; else g.cook[w] = i;
  return { i, key, name, ing: g.i, ware: w, n, sec, bit: 1 << i };
});
export const PART = Object.fromEntries(PARTS.map(p => [p.key, p.i]));

// [key, name, parts, value, seconds allowed]
const DISH_ROWS = [
  ['salad', 'Green Salad', ['lettuce'], 20, 80],
  ['salad2', 'Garden Salad', ['lettuce', 'tomato'], 40, 90],
  ['salad3', 'Big Salad', ['lettuce', 'tomato', 'cucumber'], 60, 100],
  ['onionSoup', 'Onion Soup', ['onionSoup'], 60, 120],
  ['tomatoSoup', 'Tomato Soup', ['tomatoSoup'], 60, 120],
  ['mushSoup', 'Mushroom Soup', ['mushSoup'], 60, 120],
  ['sashimi', 'Sashimi', ['fish'], 20, 80],
  ['sashimi2', 'Prawn Sashimi', ['prawn'], 20, 80],
  ['sushi', 'Salmon Roll', ['nori', 'rice', 'fish'], 60, 120],
  ['sushi2', 'Cucumber Roll', ['nori', 'rice', 'cucumber'], 60, 120],
  ['burger', 'Burger', ['bun', 'patty'], 40, 110],
  ['burger2', 'Cheeseburger', ['bun', 'patty', 'cheese'], 60, 120],
  ['burger3', 'Burger Deluxe', ['bun', 'patty', 'lettuce', 'tomato'], 80, 130],
  ['fries', 'Sweet Potato Fries', ['fries'], 30, 100],
  ['nuggets', 'Fried Chicken', ['nuggets'], 30, 100],
  ['combo', 'Chicken & Fries', ['nuggets', 'fries'], 60, 120],
  ['marinara', 'Pasta Marinara', ['pasta', 'sauce'], 60, 120],
  ['bolognese', 'Pasta Bolognese', ['pasta', 'patty'], 60, 120],
  ['meal', 'Burger & Fries', ['bun', 'patty', 'fries'], 80, 130],
];
export const DISHES = DISH_ROWS.map(([key, name, parts, value, sec], i) => {
  const ps = parts.map(p => PART[p]);
  return { i, key, name, parts: ps, mask: ps.reduce((m, p) => m | (1 << p), 0), value, sec };
});
export const DISH = Object.fromEntries(DISHES.map(d => [d.key, d.i]));

export const partsOf = mask => PARTS.filter(p => mask & p.bit).map(p => p.i);
export const fits = (mask, dish) => (mask & ~DISHES[dish].mask) === 0;
