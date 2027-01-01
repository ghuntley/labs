// Renders portraits of the pieces with the game's own models and lighting.
import * as THREE from 'three';
import { Batch, U } from './gfx.js';
import { model } from './models.js';

export class Portraits {
  constructor(gfx) { this.gfx = gfx; this.cache = new Map(); }
  get(key, team = 0, full = false) {
    const id = `${key}${team}${full}`;
    if (!this.cache.has(id)) { let url = ''; try { url = this.render(key, team, full); } catch (e) { console.warn(e); } this.cache.set(id, url); }
    return this.cache.get(id);
  }
  render(key, team, full) {
    const S = full ? 320 : 128, r = this.gfx.r;
    this.rts ||= {};
    const rt = this.rts[S] ||= new THREE.WebGLRenderTarget(S, S, { samples: 4 });
    if (!this.scene) { this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50); }
    const g = model(key, team, 1), b = new Batch({ mat: this.gfx.mat, depthI: null }, g, 1, this.scene);
    b.push(new THREE.Matrix4().makeRotationY(key === 'knight' ? -0.55 : -1.25), 0, 0, 0, 0, 0.3); b.flush();
    const top = { pawn: 1.45, knight: 1.6, bishop: 1.95, rook: 1.8, queen: 2.12, king: 2.9 }[key] || 2;
    const cy = full ? top * 0.5 : top * (key === 'pawn' ? 0.6 : 0.68), span = full ? Math.max(2.3, top * 1.2 + 0.3) : Math.max(1.15, top * 0.72);
    const d = span / 2 / Math.tan(12 * Math.PI / 180);
    this.cam.position.set(0, cy + d * 0.18, d); this.cam.lookAt(0, cy, 0);
    const keep = [U.uOut.value, U.uFogOn.value, U.uShadowOn.value, U.uSunDir.value.clone(), U.uHazeK.value, U.uSee.value.w];
    U.uOut.value = 1; U.uFogOn.value = 0; U.uShadowOn.value = 0; U.uStudio.value = 1; U.uHazeK.value = 0; U.uSee.value.w = 0; U.uSunDir.value.set(-0.5, 0.7, 0.6).normalize();
    const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(this.scene, this.cam);
    const px = new Uint8Array(S * S * 4); r.readRenderTargetPixels(rt, 0, 0, S, S, px);
    r.setRenderTarget(null); r.setClearColor(cc, ca);
    [U.uOut.value, U.uFogOn.value, U.uShadowOn.value] = keep; U.uSunDir.value.copy(keep[3]); U.uHazeK.value = keep[4]; U.uSee.value.w = keep[5]; U.uStudio.value = 0;
    b.dispose();
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), img = c.createImageData(S, S);
    for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    c.putImageData(img, 0, 0);
    return cv.toDataURL();
  }
}
