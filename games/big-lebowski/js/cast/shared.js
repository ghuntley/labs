// What the renderer tells the cast about quality and light.
import * as THREE from '../gfx/three.js';

// taa: the renderer gathers frames over time, so hair may be drawn with moving dithered coverage.
export const actorQuality = { simple: false, morphs: true, shadows: true, msaa: false, taa: false };
export const actorLight = { uRim: { value: new THREE.Color(0, 0, 0) }, uFill: { value: new THREE.Color(0, 0, 0) }, uFillK: { value: 0.5 } };
