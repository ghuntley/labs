import * as a from './ch01.js';
import * as b from './ch03.js';
import * as c from './ch06.js';
import * as d from './ch09.js';
import * as e from './ch13.js';
import * as f from './ch18.js';

const all = { ...a, ...b, ...c, ...d, ...e, ...f };
export const CHAPTERS = Array.from({ length: 22 }, (_, i) => all[`ch${i + 1}`]);
