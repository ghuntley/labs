import { render, RATE } from './song.js';
for (const stem of ['base', 'lift']) {
  const ch = render(stem);
  self.postMessage({ stem, ch, rate: RATE }, ch.map(c => c.buffer));
}
