// Wire format for the shared expedition. Mirrors services/realtime/tomb-of-annihilation.mjs.
import { CLASSES, ANCESTRY, LOOK, PARTY, GENDERS } from './data.js';
import { SITES } from '../story/index.js';

export const MODE = 'chult-v1';
export const NET = { seats: 6, lim: 20000, maxCount: 10_000_000, maxSite: 127, maxHit: 60 };
export const ACT = { idle: 0, move: 1, talk: 2, fight: 3, camp: 4 };
export const EMOTE = [['strike', ''], ['wave', 'waves'], ['cheer', 'cheers'], ['bow', 'bows'], ['dance', 'dances'], ['heart', 'sends love']];
export const QUARRY = [['rex', 'Old Thunderjaw'], ['ankylo', 'Ironback'], ['froghemoth', 'The Mire Tyrant'], ['zrex', 'The Walking Grave'], ['hydra', 'Ninefold Hunger'], ['tinder', 'Cinderwing']];
const PEER = [0x70e0c0, 0xffa0d0, 0xa0b0ff, 0xffd070, 0xb0f080, 0xff9070];
export const peerColor = id => PEER[(id || 0) % PEER.length];
export const SITE_IDS = Object.keys(SITES);
export const siteIndex = id => Math.max(0, SITE_IDS.indexOf(id));
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

// A hero's appearance in 30 bits.
const FIELDS = [['cls', Object.keys(CLASSES)], ['race', Object.keys(ANCESTRY)], ['f', Object.keys(LOOK.frames)], ['skin', 7], ['hair', Object.keys(LOOK.hair)], ['hc', 9], ['dye', 8], ['beard', Object.keys(LOOK.beard)], ['extra', Object.keys(LOOK.extra)]];
const TOP = new Set(['cls', 'race']);
export function packHero(h) {
  let n = 0;
  for (const [k, f] of FIELDS) { const v = TOP.has(k) ? h[k] : h.look[k], size = Array.isArray(f) ? f.length : f; n = n * size + ci(Array.isArray(f) ? f.indexOf(v) : v, 0, size - 1); }
  return n;
}
export function unpackHero(n, name = 'Wanderer') {
  const h = { name, gender: 'nonbinary', pr: GENDERS.nonbinary[1], look: { shape: '' } };
  for (let i = FIELDS.length - 1; i >= 0; i--) { const [k, f] = FIELDS[i], size = Array.isArray(f) ? f.length : f, v = n % size; n = Math.floor(n / size); (TOP.has(k) ? h : h.look)[k] = Array.isArray(f) ? f[v] : v; }
  return h;
}

export function encode(g, n) {
  const L = NET.lim, yaw = ((g.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), c = v => ci(v, 0, NET.maxCount);
  return { s: ci(siteIndex(g.site), 0, NET.maxSite), x: ci(g.x * 10, -L, L), z: ci(g.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: ci(g.act, 0, 4), l: ci(g.lvl, 1, 11), h: ci(g.hero, 0, 2 ** 30 - 1), d: c(n.d), k: c(n.k), w: c(n.w) };
}
export const decode = s => ({ site: SITE_IDS[s.s] || 'harbor', x: s.x / 10, z: s.z / 10, yaw: s.r / 100, act: s.a, lvl: s.l, hero: s.h });

// The synced checkpoint. The full campaign stays on this device.
const LIMITS = { site: 127, lvl: 11, day: 999, hero: 2 ** 30 - 1, cubes: 9, love: 5, best: 100000, wins: 100000, seen: 2 ** 30 - 1 };
export const blank = () => ({ site: 0, lvl: 0, day: 0, hero: 0, cubes: 0, love: 0, best: 0, wins: 0, seen: 0 });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 9 && Object.entries(LIMITS).every(([k, m]) => Number.isInteger(d[k]) && d[k] >= 0 && d[k] <= m);
export function checkpoint(S, prev, score) {
  return { site: siteIndex(S.site), lvl: S.lvl, day: ci(S.day, 0, 999), hero: packHero(S.hero), cubes: ci(S.cubes.length, 0, 9), love: PARTY.indexOf(S.romance) + 1,
    best: ci(Math.max(prev.best || 0, score), 0, 100000), wins: ci((prev.wins || 0), 0, 100000), seen: ci(Object.keys(S.seen).length, 0, 999) };
}
export const describe = d => (d.lvl ? `Level ${d.lvl} · ${SITES[SITE_IDS[d.site]]?.t || 'Chult'} · day ${d.day}` : 'No expedition yet');
