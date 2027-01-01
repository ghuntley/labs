// Head-and-shoulders snapshots of the cast, rendered with the live models.
import { THREE } from './kit.js';
import { Parts } from './parts.js';
import { anim, drawPerson } from './people.js';
import { CAST } from './cast.js';
import { U, setMood } from './light.js';

let cache = null;
export function portraits(view, kinds) {
  if (cache && cache.view === view) return cache.map;
  const r = view.r, S = 128;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(sun);
  const saved = Object.fromEntries(Object.entries(U).map(([k, u]) => [k, u.value.clone ? u.value.clone() : u.value]));
  setMood(0); U.uFog.value.z = 1000; U.uSunCol.value.multiplyScalar(0.55); U.uSkyAmb.value.setRGB(0.75, 0.78, 0.85); U.uGndAmb.value.setRGB(0.45, 0.4, 0.38); U.uRim.value.multiplyScalar(0.5);
  const parts = new Parts(scene, 400, false);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.5, 30);
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const px = new Uint8Array(S * S * 4), map = {};
  const prevT = r.getRenderTarget(), prevA = r.getClearAlpha(), prevC = r.getClearColor(new THREE.Color()), prevE = r.toneMappingExposure;
  r.setClearColor(0x000000, 0);
  for (const kind of kinds) {
    const c = CAST[kind], ride = c.ride && c.ride !== 'skate';
    const p = { kind, variant: 3, x: 0, v: 0, face: -1, armed: !!c.hazard && c.hazard !== 'guard', guard: 0, id: 1 };
    const a = anim(p);
    parts.begin();
    // drawPerson eases yaw toward its own target; dt=0 snaps, so pre-rotate instead.
    parts.push(0, 0, 0, 0, ride ? 0.5 : 0.45);
    drawPerson(parts, p, a, 1.3, 0, 0, 0, null);
    parts.pop(); parts.end();
    const wide = kind === 'shopper' || kind === 'grump';
    const tallHat = kind === 'mayor' || kind === 'tourist' || kind === 'tubhead';
    const h = ride ? 1.25 : wide ? 1.15 : tallHat ? 1.62 : 1.6, d = ride ? 5.4 : wide ? 5.2 : tallHat ? 3.5 : 2.6, cx = wide ? -0.4 : 0;
    cam.position.set(cx, h + 0.25, d); cam.lookAt(cx, h, 0);
    r.setRenderTarget(rt); r.clear(); r.render(scene, cam);
    r.readRenderTargetPixels(rt, 0, 0, S, S, px);
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'), img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    g.putImageData(img, 0, 0); map[kind] = cv;
  }
  r.setRenderTarget(prevT); r.setClearColor(prevC, prevA); r.toneMappingExposure = prevE;
  for (const [k, v] of Object.entries(saved)) { if (U[k].value.copy) U[k].value.copy(v); else U[k].value = v; }
  rt.dispose();
  for (const b of Object.values(parts.b)) { b.m.geometry.dispose(); b.m.dispose(); }
  parts.mat.dispose();
  cache = { view, map };
  return map;
}
export function portrait(view, kind, all) {
  const src = portraits(view, all)[kind], cv = document.createElement('canvas');
  cv.width = cv.height = src.width; cv.getContext('2d').drawImage(src, 0, 0);
  return cv;
}
