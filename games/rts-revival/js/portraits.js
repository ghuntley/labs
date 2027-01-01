// Renders model thumbnails for the interface with the game's own shader.
import * as THREE from 'three';
import { Batch, U } from './gfx.js';
import { model } from './models.js';

const S = 128;
export class Portraits {
  constructor(gfx) { this.gfx = gfx; this.cache = new Map(); }
  get(key, color) {
    const id = key + color + this.gfx.qname;
    if (this.cache.has(id)) return this.cache.get(id);
    let url = '';
    try { url = this.render(key, new THREE.Color(color)); } catch { url = ''; }
    this.cache.set(id, url);
    return url;
  }
  render(key, color) {
    const r = this.gfx.r;
    if (!this.rt) {
      this.rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 });
      this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
      this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = S; this.cx = this.cv.getContext('2d');
      this.px = new Uint8Array(S * S * 4);
    }
    const g = model(key, 1), host = { mat: this.gfx.mat, scene: this.scene };
    const b = new Batch(host, g, 1);
    b.push(new THREE.Matrix4(), color, 0, 0.6, 0.25, 0, 0, 0.3); b.flush();
    const box = g.boundingBox, c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    if (box.min.y < 0) { c.y = box.max.y / 2; sz.y = box.max.y; }
    const rad = Math.max(sz.x, sz.y, sz.z) * 0.5, isB = key[0] === 'b';
    const dir = new THREE.Vector3(isB ? 1 : 0.75, isB ? 0.62 : 0.5, isB ? 0.75 : 1).normalize();
    this.cam.position.copy(c).addScaledVector(dir, rad / Math.tan(13 * Math.PI / 180) * (isB ? 1.25 : 1.2));
    this.cam.lookAt(c);
    const keep = { o: U.uOut.value, f: U.uFogOn.value, s: U.uShadowOn.value, d: U.uSunDir.value.clone(), sun: U.uSun.value.clone(), sky: U.uSky.value.clone(), e: U.uExposure.value, h: U.uHaze.value };
    U.uOut.value = 1; U.uFogOn.value = 0; U.uShadowOn.value = 0; U.uExposure.value = 0.8; U.uHaze.value = 0;
    U.uSunDir.value.set(0.6, 0.8, 0.5).normalize(); U.uSun.value.setRGB(1.9, 1.8, 1.65); U.uSky.value.setRGB(0.42, 0.5, 0.66);
    const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.setClearColor(0x000000, 0); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    r.readRenderTargetPixels(this.rt, 0, 0, S, S, this.px);
    r.setRenderTarget(null); r.setClearColor(cc, ca);
    U.uOut.value = keep.o; U.uFogOn.value = keep.f; U.uShadowOn.value = keep.s; U.uSunDir.value.copy(keep.d); U.uSun.value.copy(keep.sun); U.uSky.value.copy(keep.sky); U.uExposure.value = keep.e; U.uHaze.value = keep.h;
    b.dispose();
    const img = this.cx.createImageData(S, S);
    for (let y = 0; y < S; y++) img.data.set(this.px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    this.cx.putImageData(img, 0, 0);
    return this.cv.toDataURL();
  }
}
