// Close-ups of clips on characters: node close.mjs out.jpg neo/drink/glass_drink@1.2 smith/phone_talk/handset@1 [--views -60,15] [--dist 1.6] [--focus head] [--cols 6] [--plain]
// Each item is cast/clip/prop/base/flags@seconds[@dist]; see the `clip` scene in preview/scenes.js.
import { open } from './lib/browser.mjs';
const A = {}, av = process.argv.slice(2), pos = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !/^(--)/.test(av[i + 1]) ? av[++i] : true; else pos.push(av[i]);
const views = String(A.views || '-60,15').split(',').map(v => (isNaN(v) ? v : [+v, +(A.el ?? 8)]));
const shots = pos.slice(1).flatMap(it => { const [s, t = 1, d] = it.split('@'); return views.map(view => ({ scene: 'clip:' + s, t: +t + 0.2, view, dist: d ? +d : undefined, sync: 1, label: `${s} ${t}` })); });
const b = await open();
await b.shot(pos[0], 'grid', { shots, cast: !A.plain, cols: +(A.cols || 6), w: +(A.w || 260), h: +(A.h || A.w || 260), dist: +(A.dist || 1.6), focus: A.focus, dy: +(A.dy || 0) });
await b.close();
