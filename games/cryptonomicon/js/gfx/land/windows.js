// Windows with rooms behind them, and the signs, doors and ironwork of a street.
// Each window is one quad. The shader follows the view ray into a box-shaped room and
// looks the hit up in a picture of that room rendered from a known eye.
import * as THREE from '../three.js';
import { patch, quality } from '../materials.js';
import { light, glf } from '../lighting.js';
import { T } from '../../../core/tuning.js';
import { Acc, lazyTex, cached } from './kit.js';
import { budget } from './budget.js';
import { ROOMS, SIGNS } from './street-atlas.js';

export const ROOM = { w: 3.2, h: 3.0, d: 3.6, eye: 3.2 };
export const roomId = n => Math.max(0, ROOMS.indexOf(n));
export const GROUPS = {
  home: ['parlour', 'salon', 'bedroom', 'colonial', 'office40'], east: ['tearoom', 'parlour', 'bedroom', 'office40', 'tearoom'], colony: ['colonial', 'parlour', 'salon', 'bedroom'],
  modern: ['office90', 'flat90', 'office90', 'bedroom'], shop: ['herbalist', 'silk', 'grocer', 'teahouse', 'curio', 'bakery'], west: ['grocer', 'bakery', 'curio', 'silk', 'teahouse'], shop90: ['electronics', 'mart', 'electronics', 'bakery'],
};

const VERT = `attribute vec4 aRoom; attribute vec4 aWin; varying vec4 vRoom; varying vec4 vWin; varying vec3 vTan; varying vec3 vLoc; varying vec3 vNw;
`;
function windowMat() {
  return cached('win', () => {
    const lite = !!quality().lite, det = budget().windows;
    const rooms = lazyTex('rooms.webp', { fill: [40, 36, 30, 255] });
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0 });
    const cur = lazyTex('curtains.webp', { fill: [0, 0, 0, 0], max: 1024 });
    return patch(m, `landwin${det}`, sh => {
      sh.uniforms.tCur = cur; sh.uniforms.tRooms = rooms;
      sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vRoom = aRoom; vWin = aWin; vNw = normalize(mat3(modelMatrix) * normal); vTan = normalize(cross(vec3(0.0, 1.0, 0.0), vNw)); vLoc = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = `uniform sampler2D tRooms, tCur, uNoise; varying vec4 vRoom; varying vec4 vWin; varying vec3 vTan; varying vec3 vLoc; varying vec3 vNw;
vec3 roomAt(vec2 q, float id, vec2 gx, vec2 gy) {
  vec2 cell = vec2(mod(id, 4.0), floor(id / 4.0)); q = clamp(q, 0.004, 0.996);
  return textureGrad(tRooms, (cell + vec2(q.x, 1.0 - q.y)) * 0.25, gx, gy).rgb;
}
` + sh.fragmentShader.replace('#include <map_fragment>', `
      // aRoom: xy position in the room's opening (m, from its centre), z room, w light
      // aWin: xy position in the pane 0..1, z curtain + 1, w glazing bars (columns + rows * 16). vColor tints the light.
      vec3 V = normalize(vLoc - cameraPosition); vec3 rd = vec3(dot(V, vTan), V.y, max(dot(V, -vNw), 0.02));
      vec3 S = vec3(${glf(ROOM.w / 2)}, ${glf(ROOM.h / 2)}, ${glf(ROOM.d)});
      vec3 ro = vec3(clamp(vRoom.xy, -S.xy * 0.98, S.xy * 0.98), 0.0);
      vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-4);
      vec3 tt = (sign(rd) * S - ro) * inv; tt.z = S.z * inv.z;
      float th = min(min(tt.x, tt.y), tt.z); vec3 hit = ro + rd * th;
      vec2 q = hit.xy * (${glf(ROOM.eye)} / (${glf(ROOM.eye)} + hit.z)) / S.xy * 0.5 + 0.5;
      vec2 gx = dFdx(vRoom.xy / (S.xy * 2.0)) * 0.25, gy = dFdy(vRoom.xy / (S.xy * 2.0)) * 0.25;
      float id = floor(vRoom.z + 0.5);
      vec3 inside = roomAt(q, id, gx, gy);
      float cid = floor(vWin.z + 0.5) - 1.0;
      if (cid >= 0.0) {
        vec2 cq = clamp(vWin.xy + rd.xy / rd.z * 0.06, 0.01, 0.99);
        vec4 cu = textureGrad(tCur, (vec2(mod(cid, 4.0), floor(cid / 4.0)) + vec2(cq.x, 1.0 - cq.y)) / vec2(4.0, 2.0), dFdx(vWin.xy) * 0.25, dFdy(vWin.xy) * 0.25);
        inside = mix(inside, cu.rgb * (0.35 + 0.5 * dot(inside, vec3(0.33)) + 0.25), cu.a);
      }
      // glazing bars
      float bars = floor(vWin.w + 0.5), bc = mod(bars, 16.0), br = floor(bars / 16.0), bar = 0.0;
      if (bc > 0.5) {
        vec2 g = vWin.xy * vec2(bc, br), fw = fwidth(g), e = abs(fract(g + 0.5) - 0.5);
        vec2 perM = vec2(length(vec2(dFdx(vWin.x), dFdy(vWin.x))), length(vec2(dFdx(vWin.y), dFdy(vWin.y)))) / max(vec2(length(vec2(dFdx(vRoom.x), dFdy(vRoom.x))), length(vec2(dFdx(vRoom.y), dFdy(vRoom.y)))), vec2(1e-6));
        vec2 wd = 0.016 * perM * vec2(bc, br);
        vec2 l = 1.0 - smoothstep(wd - fw * 0.5, wd + fw * 0.5, e);
        bar = max(l.x, l.y) * (1.0 - smoothstep(0.25, 0.6, max(fw.x, fw.y)));
      }
      float lit = vRoom.w, open = step(lit, -0.5); lit = abs(lit);
      vec3 glowc = inside * vColor.rgb * lit;
      float smudge = texture2D(uNoise, vLoc.xy * 0.7 + vLoc.z * 0.4).g;
      diffuseColor.rgb = mix(vec3(0.012), vec3(0.06, 0.055, 0.05), bar) * (1.0 - open);
      `).replace('#include <color_fragment>', '')
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(0.06 + 0.12 * smudge * smudge, 0.6, bar), 1.0, open);`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = glowc * (1.0 - bar);`);
      light(sh, { lean: lite, pre: 'lxAO = mix(0.85, 0.0, open); lxSun = 1.0 - open;' });
    });
  });
}

function signMat() {
  return cached('sign', () => {
    const lite = !!quality().lite;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
    lazyTex('signs.webp').use(t => { m.map = t; });
    const nrm = lazyTex('signs_n.webp', { srgb: false, fill: [128, 128, 150, 255] });
    return patch(m, `landsign${lite}`, sh => {
      sh.uniforms.tN = nrm;
      sh.vertexShader = 'attribute float aGlow; varying float vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
      sh.fragmentShader = 'uniform sampler2D tN; uniform float uWet; varying float vGlow;\n' + sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'vec3 sn = texture2D(tN, vMapUv).xyz; float roughnessFactor = mix(sn.b, 0.2, uWet * 0.6);')
        .replace('#include <normal_fragment_maps>', lite ? '' : `{ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
          vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1); vec3 T_ = p2 * du1.x + p1 * du2.x, B_ = p2 * du1.y + p1 * du2.y;
          float im = inversesqrt(max(max(dot(T_, T_), dot(B_, B_)), 1e-20)); vec2 t = sn.xy * 2.0 - 1.0; normal = normalize(normal + (T_ * t.x + B_ * t.y) * im * 0.8); }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vGlow;');
      light(sh, { lean: lite });
    });
  });
}

const _c = new THREE.Color();
// Collects the windows and signs of one set (or one stretch of road).
export class Fronts {
  constructor(night = false) { this.win = new Acc({ aRoom: 4, aWin: 4 }); this.sign = new Acc({ aGlow: 1 }); this.night = night; }
  // How bright a room behind glass is. on: lamps lit inside.
  level(on, r = 0.5) { return this.night ? (on ? T.windowLitK * (0.6 + 0.6 * r) : 0.012) : on ? T.windowDayK * 2.2 : T.windowDayK * (0.7 + 0.6 * r); }
  // A pane centred on x with its base at y, facing +z in the frame of batch b.
  // o: room, lit, sill (height of the pane above the room's floor), curtain, bars [c,r], tint, open, shift
  pane(b, w, h, x, y, z, o = {}) {
    const A = this.win; A.M = b.M;
    const k = Math.max(1, w / (ROOM.w * 0.96), (h + (o.sill ?? 0.9)) / (ROOM.h * 0.98)); // scale the room up for big openings
    const sill = o.sill ?? 0.9, cx = (o.shift || 0), id = typeof o.room === 'number' ? o.room : roomId(o.room || 'parlour');
    const lv = (o.level ?? this.level(o.lit, o.r)) * (o.open ? -1 : 1);
    _c.set(o.tint ?? 0xffffff); const col = [_c.r, _c.g, _c.b];
    const cur = o.curtain === undefined || o.curtain < 0 ? 0 : o.curtain + 1, bars = o.bars ? o.bars[0] + o.bars[1] * 16 : 0;
    const base = A.count;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) A.v(x + (u - 0.5) * w, y + v * h, z, 0, 0, 1, u, v, col, { aRoom: [(u - 0.5) * w / k + cx, (sill + v * h) / k - ROOM.h / 2, id, lv], aWin: [u, v, cur, bars] });
    A.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // an arched pane: rectangle plus a half ellipse of height `rise`
  arch(b, w, h, rise, x, y, z, o = {}, n = 8) {
    this.pane(b, w, h, x, y, z, o);
    const A = this.win, k = Math.max(1, w / (ROOM.w * 0.96), (h + rise + (o.sill ?? 0.9)) / (ROOM.h * 0.98)), sill = o.sill ?? 0.9, id = typeof o.room === 'number' ? o.room : roomId(o.room || 'parlour');
    const lv = (o.level ?? this.level(o.lit, o.r)) * (o.open ? -1 : 1); _c.set(o.tint ?? 0xffffff); const col = [_c.r, _c.g, _c.b];
    const V = (px, py) => A.v(x + px, y + py, z, 0, 0, 1, 0, 0, col, { aRoom: [px / k + (o.shift || 0), (sill + py) / k - ROOM.h / 2, id, lv], aWin: [px / w + 0.5, 0.99, 0, 0] });
    const c = V(0, h); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; V(Math.cos(a) * w / 2, h + Math.sin(a) * rise); if (i) A.i.push(c, c + i, c + i + 1); }
  }
  // a picture from the street atlas
  pic(b, name, w, h, x, y, z, { glow = 0, k = 1, tint = 0xffffff, flip = false } = {}) {
    let r = SIGNS[name]; if (!r) return; const A = this.sign; A.M = b.M;
    if (flip) r = [r[2], r[1], r[0], r[3]];
    _c.set(tint).multiplyScalar(k); A.face(w, h, x, y, z, r, [_c.r, _c.g, _c.b], { aGlow: [glow] });
  }
  quad(b, name, a, c, d, e, { glow = 0, k = 1, tint = 0xffffff } = {}) {
    const A = this.sign; A.M = b.M; _c.set(tint).multiplyScalar(k); A.quad(a, c, d, e, SIGNS[name], [_c.r, _c.g, _c.b], { aGlow: [glow] });
  }
  // a curved sheet f(u,v)->[x,y,z]
  sheet(b, name, nu, nv, f, { glow = 0, k = 1, tint = 0xffffff } = {}) {
    const A = this.sign, [u0, v0, u1, v1] = SIGNS[name], o = A.count; A.M = b.M; _c.set(tint).multiplyScalar(k); const col = [_c.r, _c.g, _c.b];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + 0.02), v), a0 = f(Math.max(0, u - 0.02), v), c = f(u, Math.min(1, v + 0.02)), c0 = f(u, Math.max(0, v - 0.02));
      const n = new THREE.Vector3(a[0] - a0[0], a[1] - a0[1], a[2] - a0[2]).cross(new THREE.Vector3(c[0] - c0[0], c[1] - c0[1], c[2] - c0[2])).normalize();
      A.v(...p, n.x, n.y, n.z, u0 + (u1 - u0) * u, v1 + (v0 - v1) * v, col, { aGlow: [glow] });
      if (i < nu && j < nv) { const q = o + j * (nu + 1) + i; A.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
    }
  }
  build() {
    const g = new THREE.Group(), w = this.win.mesh(this.win.count ? windowMat() : null), s = this.sign.mesh(this.sign.count ? signMat() : null, { shadow: budget().tier > 1 });
    if (w) { w.name = 'windows'; g.add(w); } if (s) { s.name = 'signs'; g.add(s); }
    return g;
  }
}
export const fronts = S => (S.fronts ||= new Fronts(!!(S.v.night || S.look === 'night' || S.look === 'fire')));
export const aspectOf = n => { const r = SIGNS[n]; return (r[2] - r[0]) / (r[3] - r[1]); };
