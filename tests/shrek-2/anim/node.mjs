// Loads real character skeletons in node.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { libraries, stage } from './stage.js';

const GAME = resolve(import.meta.dirname, '../../../games/shrek-2');
const buf = p => { const b = readFileSync(join(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
export const R = { q: { level: 0 }, settings: {}, shade: m => m, assets: { buffer: async p => buf(p), texture: async () => new THREE.Texture(), url: p => 'file://' + join(GAME, p), json: async p => JSON.parse(readFileSync(join(GAME, p), 'utf8')), text: async p => readFileSync(join(GAME, p), 'utf8') } };
const warn = console.warn; console.warn = (...a) => { if (a[0] !== 'cast detail') warn(...a); };
export async function nodeStage(refs = [], o = {}) { const lib = await libraries(R); await lib.preload(refs); if (o.props) await lib.beasts.preload([]); return { lib, S: await stage(lib, { sim: false }) }; }
