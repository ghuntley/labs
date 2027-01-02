import { Ride } from './ride.js';
import { Walk } from './walk.js';
import { Duel } from './duel.js';
import { Shoot } from './shoot.js';
import { Talk, Research } from './talk.js';
import { Puzzle } from './puzzle.js';

export const MODES = { drive: Ride, skate: Ride, boat: Ride, fly: Ride, explore: Walk, hound: Walk, duel: Duel, shoot: Shoot, talk: Talk, research: Research, puzzle: Puzzle };
export const create = (beat, o = {}) => new MODES[beat.mode](beat, o);
export const isAction = m => m !== 'talk' && m !== 'research';
