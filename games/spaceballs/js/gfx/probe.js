// Reads back the average light of an environment, so that levels can be balanced against it.
import * as THREE from './three.js';

const seen = new Map();
let cube, cam, buf;

// Mean radiance of what `scene` shows from the origin: { all, up, side, down } as Colors.
export function meanLight(r, scene, key) {
  if (key && seen.has(key)) return seen.get(key);
  const N = 8;
  if (!cube) { cube = new THREE.WebGLCubeRenderTarget(N, { type: THREE.FloatType, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); cam = new THREE.CubeCamera(0.1, 100, cube); buf = new Float32Array(N * N * 4); }
  const prev = r.getRenderTarget(), auto = r.autoClear; r.autoClear = true;
  cam.update(r, scene);
  const faces = [];
  for (let f = 0; f < 6; f++) {
    r.readRenderTargetPixels(cube, 0, 0, N, N, buf, f);
    const c = new THREE.Color(0, 0, 0);
    for (let i = 0; i < N * N; i++) { const a = buf[i * 4], b = buf[i * 4 + 1], d = buf[i * 4 + 2]; if (a >= 0 && b >= 0 && d >= 0) { c.r += Math.min(a, 50); c.g += Math.min(b, 50); c.b += Math.min(d, 50); } }
    faces.push(c.multiplyScalar(1 / (N * N)));
  }
  r.setRenderTarget(prev); r.autoClear = auto;
  const avg = l => l.reduce((s, c) => s.add(c), new THREE.Color(0, 0, 0)).multiplyScalar(1 / l.length);
  const out = { all: avg(faces), up: faces[2], down: faces[3], side: avg([faces[0], faces[1], faces[4], faces[5]]) };
  if (key) seen.set(key, out);
  return out;
}
