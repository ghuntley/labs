// Renders the sound bank off the main thread, most urgent first.
import { render, variants, SOUND_NAMES, SR } from './synth.js';
import { renderLayer } from './music.js';

const FIRST = ['rain', 'wind', 'rumble', 'rainHeavy', 'drips', 'tick', 'wade', 'step', 'cloth', 'rifle', 'bolt', 'refuse'];
self.onmessage = () => {
  const order = [...FIRST, ...SOUND_NAMES.filter(n => !FIRST.includes(n))];
  const send = (name, i) => { const pcm = render(name, i); self.postMessage({ name, i, pcm, sr: SR }, [pcm.buffer]); };
  const layer = name => { const pcm = renderLayer(name); self.postMessage({ name: 'm_' + name, i: 0, pcm, sr: SR }, [pcm.buffer]); };
  for (const n of order) send(n, 0);
  layer('dread');
  for (const n of order) for (let i = 1; i < variants(n); i++) send(n, i);
  for (const n of ['pulse', 'lament', 'dawn']) layer(n);
  self.postMessage({ done: true });
};
