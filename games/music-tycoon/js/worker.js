import { renderSong } from './mixer.js';
import { renderSfx } from './sfx.js';
import { SR } from './synth.js';

self.onmessage = ({ data }) => {
  try {
    if (data.sfx) {
      for (const name of data.sfx) { const pcm = renderSfx(name); self.postMessage({ sfx: name, pcm, sr: SR }, [pcm.buffer]); }
      return;
    }
    const out = renderSong(data.desc, data.opts);
    self.postMessage({ id: data.id, out }, out.stems.flat().map(c => c.buffer));
  } catch (err) { self.postMessage({ id: data.id, error: String(err) }); }
};
