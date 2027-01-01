// The bundled elevation with flat stand-ins for colour and masks.
import { readFileSync } from 'node:fs';
import { inflate, decodeHeights, prepareWorld } from '../../games/earth/js/field.js';
import { decodePack } from '../../games/earth/js/packs.js';

export const data = (name) => new URL(`../../games/earth/data/${name}`, import.meta.url);
let world;
export async function loadWorld() {
  if (world) return world;
  const height = decodeHeights(await inflate(readFileSync(data('height.bin'))), 2048, 1024);
  const cw = 256, ch = 128, color = new Uint8Array(cw * ch * 4), mask = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const o = (y * cw + x) * 4, h = height[y * 8 * 2048 + x * 8];
    color.set([90, 110, 70, 255], o);
    mask.set([h < 0 ? 255 : 0, h > 0 ? 200 : 0, 0, 255], o);
  }
  return (world = prepareWorld({ hw: 2048, hh: 1024, height, cw, ch, color, mw: cw, mh: ch, mask }));
}
export function loadPack(id) {
  const b = readFileSync(data(`sites/${id}.bin`));
  return decodePack(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.length), async () => null);
}
