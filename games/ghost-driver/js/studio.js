// Renders synthesized audio off the main thread.
import { SFX, SR, STEMS, renderStem } from './synth.js';

self.onmessage = ({ data }) => {
  if (data.sfx) for (const name of data.sfx) {
    const pcm = SFX[name]();
    self.postMessage({ sfx: name, pcm, rate: SR }, [pcm.buffer]);
  }
  if (data.song) for (const stem of STEMS) {
    const ch = renderStem(data.song, stem);
    self.postMessage({ song: data.song, stem, ch, rate: SR }, ch.map(c => c.buffer));
  }
};
