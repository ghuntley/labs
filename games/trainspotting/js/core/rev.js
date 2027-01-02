// Content hashes written by tests/trainspotting/stamp.mjs.
export const REV = { art: '0', voice: '0', music: '0' };
export const asset = (f, k = 'art') => new URL(`../../assets/${f}?v=${REV[k]}`, import.meta.url).href;
