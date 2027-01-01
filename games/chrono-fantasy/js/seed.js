// Deterministic randomness for ?trailer capture. Imported before anything else.
export const CAPTURE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('trailer');
let s = 12345;
export const reseed = n => { s = n >>> 0; };
if (CAPTURE) Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
