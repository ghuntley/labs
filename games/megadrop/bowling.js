// Three regulation frames, including the two possible fill balls in the last.
export const FRAMES = 3;
export const FULL = Array.from({ length: 10 }, (_, i) => i + 1);
export function series() {
  return { frames: [[]], standing: FULL, score: 0, totals: [], strikes: 0, spares: 0,
    pins: 0, style: 0, peak: 0, done: false };
}
export function leave(ids) {
  if (ids.length === 1) return `${ids[0]} pin`;
  if (ids.length !== 2) return '';
  const pair = ids.join('–');
  if (pair === '7–10') return '7–10 split';
  if (pair === '2–7' || pair === '3–10') return 'Baby split';
  return '';
}
// Credit bonuses as the subsequent balls arrive. A frame box only gets its
// cumulative total once all its bonuses are known, even for consecutive Xs.
function tally(game) {
  game.score = 0;
  game.totals = game.frames.map((balls, i) => {
    const last = i === FRAMES - 1;
    const bonus = last ? 0 : balls[0]?.mark === 'X' ? 2 : balls[1]?.mark === '/' ? 1 : 0;
    const extra = game.frames.slice(i + 1).flat().slice(0, bonus);
    for (const ball of [...balls, ...extra]) game.score += ball.pins;
    const complete = last ? game.done : i < game.frames.length - 1 && extra.length === bonus;
    return complete ? game.score : null;
  });
}
export function recordBall(game, standing, gutter = false, multiplier = 1) {
  if (game.done) return;
  const frame = game.frames.at(-1), last = game.frames.length === FRAMES;
  if (gutter) standing = game.standing;
  const pins = game.standing.length - standing.length;
  // Ten after a gutter is still a spare. A fill ball starts a fresh rack
  // after a strike or a spare, not after a partial second throw following X.
  const fresh = !frame.length || ['X', '/'].includes(frame.at(-1).mark);
  const mark = gutter ? 'G' : !standing.length ? (fresh ? 'X' : '/') : pins ? String(pins) : '–';
  const split = mark === '/' && leave(game.standing).includes('split');
  const ball = { pins, mark, split, multiplier: multiplier + Number(split) };
  frame.push(ball);
  game.pins += pins;
  game.strikes += Number(mark === 'X');
  game.spares += Number(mark === '/');
  game.style += Math.round(pins * 100 * ball.multiplier);
  game.standing = standing;
  if (last) {
    game.done = frame.length === 3 || (frame.length === 2 && frame[0].mark !== 'X' && mark !== '/');
    if (!game.done && !standing.length) game.standing = FULL;
  } else if (!standing.length || frame.length === 2) {
    game.frames.push([]);
    game.standing = FULL;
  }
  tally(game);
  return ball;
}
