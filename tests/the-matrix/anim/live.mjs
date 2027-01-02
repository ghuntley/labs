// Render scripted runtime situations: node live.mjs out.jpg walk,finisher:finisher_b [--view side] [--at 0.5,1] [--cast]
// Scenes are listed in preview/scenes.js.
import { open } from './lib/browser.mjs';
const A = {}, av = process.argv.slice(2), pos = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else pos.push(av[i]);
const num = k => (A[k] !== undefined ? +A[k] : undefined);
const b = await open();
await b.shot(pos[0], 'live', { scenes: pos[1].split(','), view: A.view, at: A.at && String(A.at).split(',').map(Number), w: num('w'), h: num('h'), dist: num('dist'), cy: num('cy'), cast: !!A.cast, focus: A.focus });
await b.close();
