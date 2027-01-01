// Renders audio away from the main thread.
import { BANK } from './synth.js';
import { renderSong } from './music.js';
self.onmessage = ({ data }) => {
  if (data.bank) for (const [k, v] of Object.entries(BANK)) [v].flat().forEach((make, i) => { const pcm = make(); self.postMessage({ k, i, pcm }, [pcm.buffer]); });
  else if (data.song) { const ch = renderSong(data.song); self.postMessage({ song: data.song, ch }, ch.map(c => c.buffer)); }
};
