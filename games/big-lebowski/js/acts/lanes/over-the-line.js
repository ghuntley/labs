import lines from './script/over-the-line.js';
export default { lines, scenes: [{ id: 'open', title: 'Open', set: 'alley', look: 'night', me: ['dude', 'start'], *run(g) { for (const b in g.ch.blocks) g.say(b); } }] };
