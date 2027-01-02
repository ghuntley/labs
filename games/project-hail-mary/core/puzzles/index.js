// Every puzzle in the story, keyed by the id the script uses.
import a1 from './act1.js';
import a2 from './act2.js';
import a3 from './act3.js';
import a4 from './act4.js';
import a5 from './act5.js';
export const PUZZLES = { ...a1, ...a2, ...a3, ...a4, ...a5 };
export const PUZZLE_IDS = Object.keys(PUZZLES);
for (const id of PUZZLE_IDS) PUZZLES[id].id = id;
