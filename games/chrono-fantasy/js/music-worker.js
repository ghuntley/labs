// Renders the score off the main thread, a chunk at a time.
import { Player } from './synth.js';
import { getSong } from './songs.js';

const players = new Map();
self.onmessage = ({ data: m }) => {
  if (m.op === 'start') { const s = getSong(m.name); if (s) players.set(m.id, new Player(s, m.sr)); }
  else if (m.op === 'stop') players.delete(m.id);
  else if (m.op === 'pull') {
    const p = players.get(m.id); if (!p) return;
    const [L, R] = p.render(m.n);
    self.postMessage({ id: m.id, L, R }, [L.buffer, R.buffer]);
  }
};
