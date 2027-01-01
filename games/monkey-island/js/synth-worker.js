import { INSTRUMENTS, renderSfx, AMBIENCE } from './synth.js';
self.onmessage = ({ data: { key, kind, name, m } }) => {
  const pcm = kind === 'i' ? INSTRUMENTS[name](m) : kind === 's' ? renderSfx(name) : AMBIENCE[name]();
  self.postMessage({ key, pcm }, [pcm.buffer]);
};
