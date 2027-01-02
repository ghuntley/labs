// A renderer-free engine for testing the cast in Node.
import fs from 'node:fs';
import * as THREE from '../../../../games/gravitys-rainbow/js/gfx/three.js';
import { tier } from '../../../../games/gravitys-rainbow/js/gfx/quality.js';
import { install } from '../../../../games/gravitys-rainbow/js/cast/index.js';

export const ASSETS = new URL('../../../../games/gravitys-rainbow/assets/cast/', import.meta.url);
export const bytes = async p => { const b = fs.readFileSync(new URL(p, ASSETS)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

export async function host(name = 'high') {
  const engine = { THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(50, 1.6, 0.05, 100), q: tier(name), time: 0, services: {}, comfort: { shake: 1, flash: 1, motion: 1 }, set: null };
  engine.camera.position.set(0, 1.6, 2); engine.camera.updateMatrixWorld();
  const cast = await install(engine, { bytes });
  return { engine, cast, THREE };
}
