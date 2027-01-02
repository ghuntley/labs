import { parse } from '../../core/script.js';
import p1 from './part1.js';
import p2 from './part2.js';
import p3 from './part3.js';
import p4 from './part4.js';
export const CHAPTERS = parse([p1, p2, p3, p4].join('\n'));
