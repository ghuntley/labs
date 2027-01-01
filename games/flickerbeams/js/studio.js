// Renders sound off the main thread.
import { SFX, SR, renderSong } from './synth.js';
self.onmessage = ({ data }) => {
  if (data.sfx) for (const name of Object.keys(SFX)) { const pcm = SFX[name](); self.postMessage({ sfx: name, pcm, rate: SR }, [pcm.buffer]); }
  if (data.song) { const r = renderSong(data.song); self.postMessage({ song: data.song, rate: SR, ...r }, [r.base.buffer, ...(r.drive ? [r.drive.buffer] : [])]); }
};
