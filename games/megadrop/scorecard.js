import { FRAMES, leave } from './bowling.js';
import { rack, EDGE, CHANNEL, POCKET, HEAD, pocketWidth } from './pins.js';

const $ = id => document.getElementById(id);
const el = (name, text = '') => {
  const node = document.createElement(name);
  node.textContent = text;
  return node;
};
const percent = x => `${50 + 50 * x / CHANNEL}%`;
const slots = rack().map(p => {
  const spot = el('i', p.id);
  spot.style.left = `${50 + p.x * 10.3}%`;
  spot.style.top = `${83 - (p.d - HEAD) * 11}%`;
  $('rack').append(spot);
  return spot;
});
let last = '';
export function scorecard(r) {
  const key = `${r.run}/${r.down}/${!!r.result}`;
  if (last === key) return;
  last = key;
  const { game } = r, left = r.pins.filter(p => !p.down).map(p => p.id);
  slots.forEach((spot, i) => spot.classList.toggle('down', !left.includes(i + 1)));
  $('rack').setAttribute('aria-label', `Standing pins: ${left.join(', ') || 'none'}`);
  $('score').textContent = game.score;
  $('frames').replaceChildren(...Array.from({ length: FRAMES }, (_, i) => {
    const frame = el('div'), marks = el('span'), balls = game.frames[i] || [];
    frame.classList.toggle('current', i === r.frame - 1 && !game.done);
    const strike = i < FRAMES - 1 && balls[0]?.mark === 'X';
    for (let b = 0; b < (i === FRAMES - 1 ? 3 : 2); b++) {
      const mark = balls[b - Number(strike)]?.mark;
      const slot = el('b', mark);
      if (['X', '/'].includes(mark)) slot.className = 'clear';
      if (mark === 'G') slot.className = 'gutter';
      marks.append(slot);
    }
    frame.append(el('small', i + 1), marks, el('strong', game.totals[i] ?? ''));
    return frame;
  }));
  const spare = r.ball > 1 && !['X', '/'].includes(game.frames[r.frame - 1][r.ball - 2]?.mark);
  $('turn').textContent = `Frame ${r.frame} · Ball ${r.ball}`;
  const target = leave(left) || `${left.length} left`;
  $('objective').textContent = spare ? `Spare attempt · ${target}` : r.ball > 1 ? 'Bonus ball' : 'Hook a strike';
  const targets = left.length === 10 ? [-POCKET, POCKET] : r.pins.map(p => p.x);
  $('aim').replaceChildren(...targets.map(x => {
    const mark = el('i');
    mark.style.left = percent(x);
    mark.style.width = `${100 * (left.length === 10 ? pocketWidth(r.tier, r.frame) : .51) / CHANNEL}%`;
    return mark;
  }), el('b'));
  $('aim').style.setProperty('--edge', percent(-EDGE));
}
export function guidance(r) {
  $('line').hidden = ['lip', 'impact', 'result'].includes(r.phase) || r.gutter;
  if ($('line').hidden) return;
  const dir = value => Math.abs(value) < .08 ? '·' : value < 0 ? '‹‹' : '››';
  $('aim').style.setProperty('--x', percent(r.x));
  $('wind').textContent = `Wind ${dir(r.wind)} ${Math.abs(r.wind).toFixed(1)}`;
  $('spin').textContent = `Hook ${dir(r.hook)} ${Math.round(Math.abs(r.hook) * 100)}`;
}
