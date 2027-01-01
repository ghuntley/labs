// Renders audio off the main thread.
import { BANK } from './synth.js';
import { renderSong, clearCache } from './music.js';
const jobs = []; let busy = false;
function pump() { const j = jobs.shift(); if (!j) { busy = false; clearCache(); return; } busy = true; j(); setTimeout(pump, 0); }
self.onmessage = ({ data }) => {
  if (data.bank) for (const [k, v] of Object.entries(BANK)) jobs.push(() => [].concat(v).forEach((make, i) => { const pcm = make(); self.postMessage({ k, i, pcm }, [pcm.buffer]); }));
  if (data.song) {
    const job = () => { const ch = renderSong(data.song); self.postMessage({ song: data.song, ch }, ch.map(c => c.buffer)); }; job.song = true;
    if (data.now) jobs.unshift(job); else { const i = jobs.findIndex(j => !j.song); jobs.splice(i < 0 ? jobs.length : i, 0, job); }
  }
  if (!busy) pump();
};
