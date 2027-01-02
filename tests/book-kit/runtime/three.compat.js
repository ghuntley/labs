// Drop-in three.js for games written against r170. Point the game's three import here. See render/MIGRATION.md.
import * as THREE from './three.gl.js';
import { installCompat, wrapRenderer } from './render/compat.js';
export * from './three.gl.js';
export { CubeUVReflectionMapping, LuminanceFormat, LuminanceAlphaFormat, WebGLMultipleRenderTargets, Clock } from './render/compat.js';
installCompat();
export class WebGLRenderer extends THREE.WebGLRenderer { constructor(p) { super(p); wrapRenderer(this); } }
