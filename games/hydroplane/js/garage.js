// SI units. The two starter cars are bits 0 and 2 in the v1 garage.
function car(name, color, price, accel, top, mass, lift, stability, drag, motor, hz) {
  return { name, color, price, accel, top, mass, lift, stability, drag, motor, hz };
}
export const cars = [
  car('Winged Coupe', 0xffc400, 0, 17, 75, 1540, 1.09, .84, 1.42, 'V8', 47),
  car('Crimson Hypercar', 0xa3082b, 1800, 25, 112, 1810, 1.26, .93, .83, 'W16', 61),
  car('Mud-Tire SUV', 0xffbf00, 0, 15, 68, 2140, 1.28, .66, 1.25, 'V6', 39),
  car('Gold Sedan', 0xeaaa39, 600, 18, 81, 2020, 1.03, .79, 1.12, 'I6', 54),
  car('Red Sport SUV', 0xee2535, 1100, 22, 86, 2110, 1.22, .94, .89, 'V8', 43),
  car('Blue Supercar', 0x0070ef, 2000, 23, 101, 1380, 1.21, .99, .78, 'V6', 62),
  car('Purple Tuner GT-R', 0x9422ed, 1500, 21, 94, 1630, 1.14, .82, .94, 'I6', 56),
  car('White EV Rocket', 0xedf6ff, 2500, 30, 108, 1990, 1.23, .96, .76, 'EV', 142),
  car('Yellow V8 Hypercar', 0xffda00, 2300, 27, 118, 1350, 1.02, .51, .84, 'V8', 58),
  car('Silver JDM Coupe', 0xb8c8df, 850, 19, 85, 1510, .97, .78, 1.13, 'I6', 49),
  car('Time-Attack Hatch', 0xff4214, 1400, 20, 88, 1140, 1.1, .91, .91, 'I4', 64),
];
export const showdownGap = 175;
export const gapFor = stage => [90, 130, 175, 225][stage - 1] ?? 280 + (stage - 5) * 35;
export const owned = (save, i) => !!(save.owned & (1 << i));
export function nextOwned(save, i) {
  do { i = (i + 1) % cars.length; } while (!owned(save, i));
  return i;
}
export function price(save, item) {
  if (Number.isInteger(item) && cars[item]) return owned(save, item) ? Infinity : cars[item].price;
  if (['engine', 'nitro', 'aero'].includes(item) && save[item] < 5) return 300 + save[item] * 250;
  return Infinity;
}
export function buy(save, item) {
  const cost = price(save, item);
  if (save.cash < cost) return save;
  const change = Number.isInteger(item) ? { owned: save.owned | (1 << item) } : { [item]: save[item] + 1 };
  return { ...save, ...change, cash: save.cash - cost };
}
export function tune(i, { engine = 0, nitro = 0, aero = 0 } = {}) {
  const c = cars[i];
  return { ...c, accel: c.accel * (1 + engine * .12), top: c.top * (1 + engine * .085),
    lift: c.lift + aero * .11, drag: c.drag / (1 + aero * .15), stability: c.stability + aero * .08,
    boostTime: 1.25 + nitro * .48, thrust: 19 + nitro * 2 };
}
export function resultOf(s) {
  const landed = s.phase === 'wreck';
  const metres = Math.floor(s.distance), speed = Math.round(s.peak * 3.6);
  const wreck = landed ? Math.round(s.impact * 5 + s.parts * 60 + s.flips * 250) : 0;
  const score = metres * 10 + s.skips * 100 + Math.round(s.air * 120) + wreck + (landed ? 500 : 0);
  return { landed, metres, speed, skips: s.skips, air: s.air, wreck, score, cash: Math.ceil(score / 6) };
}
export function reward(save, result, stage) {
  return { ...save, stage: Math.min(100000, Math.max(save.stage, stage + Number(result.landed))),
    cash: Math.min(1e9, save.cash + result.cash), score: Math.max(save.score, result.score),
    distance: Math.max(save.distance, result.metres) };
}
export const newCard = () => ({ marks: [], wins: 0, longest: 0, complete: false });
export function record(card, index, result) {
  if (card.complete || index !== card.marks.length) return card;
  const marks = [...card.marks, result.landed];
  return { marks, wins: card.wins + Number(result.landed), longest: Math.max(card.longest, result.metres),
    complete: marks.length === cars.length };
}
