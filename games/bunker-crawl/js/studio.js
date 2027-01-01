import { render, RATE } from './score.js';
for (const stem of ['camp', 'base', 'fight']) {
  const ch = render(stem);
  self.postMessage({ stem, ch, rate: RATE }, ch.map(c => c.buffer));
}
