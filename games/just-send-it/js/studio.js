// Renders sound off the main thread, in the order it is asked for.
import { render, variants, SOUNDS } from './synth.js';
import { renderStem, STEMS } from './music.js';

const FIRST = ['click', 'back', 'count', 'go', 'spark', 'call', 'send', 'fearless', 'launch', 'chain', 'hop', 'land', 'bigland'];
const once = (name, all) => { for (let v = all ? 1 : 0; v < (all ? variants(name) : 1); v++) { const pcm = render(name, v); postMessage({ name, v, pcm }, [pcm.buffer]); } };
const stems = track => { for (const stem of track === 'menu' ? STEMS.slice(0, 2) : STEMS) { const ch = renderStem(track, stem); postMessage({ track, stem, ch }, ch.map(c => c.buffer)); } };

onmessage = ({ data }) => {
  if (data.bank) {
    const order = [...FIRST, ...SOUNDS.filter(n => !FIRST.includes(n))];
    FIRST.forEach(n => once(n));
    stems('menu');
    order.slice(FIRST.length).forEach(n => once(n));
    postMessage({ ready: true });
    order.forEach(n => once(n, true));
  } else if (data.track) stems(data.track);
};
