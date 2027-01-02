import { SetCtx } from './setkit.js';
import { OUT } from './outdoor.js';
import { IN } from './indoor.js';
import { grade } from './looks.js';
import { ENVS, MATS } from './manifest.js';
import { groundColor } from './materials.js';
import * as THREE from './three.js';
import { dress } from './dress.js';
import { trim } from './trim.js';
import { ext } from './ext/index.js';

export const SETS = { ...OUT, ...IN };
const SUN = { w: [-0.75, 0.6, -0.3], e: [0.75, 0.6, -0.3], n: [-0.3, 0.6, -0.75], s: [0.3, 0.6, 0.75] };

// average reflectance of a surface spec
export function albedo(mat) {
  if (!mat) return [0.16, 0.14, 0.11];
  if (mat.isMaterial) return [mat.color.r, mat.color.g, mat.color.b];
  const [n, o] = Array.isArray(mat) ? mat : [mat, {}], m = MATS[n] || [0.2, 0.2, 0.2], l = m[0] * 0.3 + m[1] * 0.59 + m[2] * 0.11;
  const c = new THREE.Color(o.color ?? 0xffffff), k = (o.alb ? o.alb / l : 1) * (o.gain || 1), d = o.desat || 0;
  return [c.r, c.g, c.b].map((v, i) => (m[i] + (l - m[i]) * d) * v * k);
}
const DAMP = new Set(['jungle', 'gorge', 'lake', 'forest', 'moor', 'baltic', 'dig', 'intramuros', 'garden', 'command', 'castle']);
const DRY = new Set(['med', 'beach', 'ruins', 'fortress', 'road', 'docks', 'tunnel', 'vault', 'hold']);

export function buildSet({ set, v = {}, era = 40, seed = 1, arena = false }) {
  const S = new SetCtx({ era, seed, arena, v: { ...v }, name: set });
  ext('prepare', S, { set, v, era, seed, arena });
  (SETS[set] || SETS.study)(S);
  trim(S);
  ext('build', S);
  if (v.look && !S.indoor) S.look = v.look;
  const x = { ...S.lookX };
  if (S.indoor && S.windows?.length && !x.sunDir) x.sunDir = SUN[S.windows[0].k];
  const fl = S.b.boxes.find(b => b.half[0] > 2 && b.half[2] > 2 && Math.abs(b.hi[1]) < 0.3);
  const ground = S.land ? groundColor(S.land.layers?.[0] || 'grass', S.land.albedo) : S.shellOf ? albedo(S.shellOf.floor) : fl ? albedo(fl.P.mat) : [0.05, 0.1, 0.12];
  { const fm = S.shellOf?.floor || fl?.P.mat; S.floorMat = Array.isArray(fm) ? fm[0] : typeof fm === 'string' ? fm : fm?.metalness > 0.3 ? 'iron' : null; }
  S.grade = grade(S.look, era, { indoor: S.indoor, ground, moss: DAMP.has(set) ? 0.8 : DRY.has(set) ? 0.1 : 0.3, dust: DRY.has(set) ? 0.8 : S.indoor ? 0.25 : 0.35, age: era === 90 && S.indoor ? 0.7 : 1, ...x });
  if (arena && S.look === 'night') Object.assign(S.grade, { exposure: Math.max(S.grade.exposure, 2.1), sun: 1.5, light: 0.6, hemi: 0.25 });
  if (arena && !S.indoor) S.grade.fog = Math.min(S.grade.fog, 0.014);
  // az: where the sun stands, in degrees clockwise from straight ahead (-z)
  if (!S.indoor && !S.grade.sunDir) {
    const E = ENVS[S.grade.env].sun, az = (x.az ?? 55) * Math.PI / 180;
    S.grade.rot = Math.atan2(E[2], E[0]) - Math.atan2(-Math.cos(az), Math.sin(az));
  }
  S.dark = ['night', 'dim', 'cave', 'sub', 'crypt', 'fire', 'under', 'works'].includes(S.look);
  S.root.add(dress(S));
  S.finish(); ext('built', S);
  return S;
}

// A built set as plain data, for tools that rebuild or relight it. Metres, +y up.
export function layout(S) {
  const r = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v), pick = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && typeof v !== 'function' && !v?.isMaterial).map(([k, v]) => [k, r(v)]));
  const B = S.bounds, n = 24, ground = [];
  if (S.land) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) ground.push(r(S.height(B.x0 + (B.x1 - B.x0) * i / n, B.z0 + (B.z1 - B.z0) * j / n)));
  return { set: S.name, v: S.v, era: S.era, seed: S.seed, arena: S.arena, indoor: S.indoor, look: S.look, grade: S.grade, ceil: S.ceil ?? null, bounds: pick(B),
    shell: S.shellOf ? pick(S.shellOf) : null, spawn: pick(S.spawn), marks: S.spots.map(pick), openings: (S.windows || []).map(pick),
    collision: S.cols.map(c => (c.r !== undefined ? { x: r(c.x), z: r(c.z), r: r(c.r), h: r(c.tall || 0), tree: !!c.tree } : { x: r(c.x), z: r(c.z), hw: r(c.hw), hd: r(c.hd), ry: r(Math.atan2(c.s, c.c)), h: r(c.tall || (c.low ? 1 : 6)) })),
    lights: S.lamps.map(pick), effects: S.fx, ground: S.land ? { n: n + 1, h: ground } : null, extras: S.extras };
}
