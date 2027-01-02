// Rule constants for a board of Azad.
export const R = {
  rounds: 10, roundsMany: 8,
  orders: 4, ordersFew: 3, ordersMany: 2,
  hand: 4, handMax: 7,
  cardsPerTurn: 1, deployPerTurn: 2, readsPerTurn: 1,
  initiative: 0,
  maxDamage: 5, maxBack: 3,
  flankWeak: 1, rear: 1, flankStrongRear: 0, weakRear: 2,
  highGround: 1,
  support: 1, supportMax: 2,
  shakenPenalty: 1,
  elementEdge: 1,
  razeShare: 0.4, spareShare: 0.2,
  materialShare: 0.6,
  premiseIncome: 20, tithe: 3, drawEvery: 3,
  premiseShock: 1,
  trapReach: 2, trapMax: 3,
  seedRounds: 2,
  pactRounds: 4, betrayCost: 250,
  maxPieces: 14,
  fodderMax: 4,
  fireRounds: 1,
  statusQuoFrom: 0.5,
};
export const ordersFor = n => (n <= 2 ? R.orders : n <= 4 ? R.ordersFew : R.ordersMany);
export const roundsFor = n => (n <= 2 ? R.rounds : n <= 4 ? 9 : R.roundsMany);

// Opening armies. The tail beyond `field` waits in reserve.
export const ARMY = {
  2: ['premise', 'troop', 'troop', 'troop', 'lancer', 'breaker', 'snare', 'watcher', 'source', 'seed', 'ghost', 'seed'],
  4: ['premise', 'troop', 'troop', 'lancer', 'breaker', 'snare', 'seed', 'watcher', 'source', 'ghost'],
  10: ['premise', 'troop', 'troop', 'lancer', 'breaker', 'seed', 'snare'],
};
export const armyFor = n => (n <= 2 ? ARMY[2] : n <= 4 ? ARMY[4] : ARMY[10]);
