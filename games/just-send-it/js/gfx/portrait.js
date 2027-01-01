// Head-shots of the crew for the menu, rendered once on demand.
import * as THREE from 'three';
import { Critter } from './critter.js';
import { SKINS } from '../content.js';
import { shared } from './kit.js';

export function portraits(view, size = 128) {
  const r = view.renderer, scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#9988bb', 1.8));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.2); sun.position.set(2, 4, 5); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0.7, 1.85, 3.3); cam.lookAt(0, 1.6, 0);
  const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
  const px = new Uint8Array(size * size * 4), cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'), img = g.createImageData(size, size);
  const prevT = r.getRenderTarget(), prevC = r.getClearColor(new THREE.Color()), prevA = r.getClearAlpha(), gloom = shared.uGloom.value;
  shared.uGloom.value = 0;
  const out = SKINS.map((s, i) => {
    const c = new Critter(i); c.root.rotation.y = Math.PI; c.blink = 9;
    for (let k = 0; k < 30; k++) c.update(1 / 30, 'idle', { look: 0.25 });
    scene.add(c.root);
    const bg = new THREE.Color(s.cape).lerp(new THREE.Color('#ffffff'), 0.55);
    r.setRenderTarget(rt); r.setClearColor(bg, 1); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, size, size, px);
    for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    g.putImageData(img, 0, 0);
    scene.remove(c.root); c.cape.geometry.dispose();
    return cv.toDataURL('image/png');
  });
  r.setRenderTarget(prevT); r.setClearColor(prevC, prevA); shared.uGloom.value = gloom; rt.dispose();
  return out;
}
