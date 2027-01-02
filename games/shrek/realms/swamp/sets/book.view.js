// The bound storybook: tooled boards, a ribbed spine, curved page blocks, turning leaves and Shrek's own hand.
import { build as base } from '../kit/view.js';
import { random, clamp, mix } from '../../../engine/math.js';
import { RoundedBoxGeometry } from '../../../vendor/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { BOOK } from './book.js';

const PW = BOOK.w, PH = BOOK.h, T = 0.1, B = 0.032, OV = 0.035, GAP = 0.012;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Height of an open page at u (0 gutter .. 1 fore-edge). `open` flattens it as the book shuts.
function rise(u, open = 1) {
  const arch = -0.062 * Math.exp(-u * 9) + 0.028 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u * 0.4) - 0.012 * u;
  return arch * open;
}

// A grid sheet. fn(u, v, out) writes the position; u runs from the gutter outward, v from head to tail.
function sheet(THREE, nu, nv, flipU, flipFace) {
  const g = new THREE.BufferGeometry(), n = (nu + 1) * (nv + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) { const u = i / nu, v = j / nv; uv[k * 2] = flipU ? 1 - u : u; uv[k * 2 + 1] = 1 - v; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flipFace) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const o = [0, 0, 0];
  g.shape = fn => { for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k += 3) { fn(i / nu, j / nv, o, i, j); pos[k] = o[0]; pos[k + 1] = o[1]; pos[k + 2] = o[2]; } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); return g; };
  g.nu = nu; g.nv = nv;
  return g;
}

// Shrek's right arm, cut from his own model so the skin matches. The wrist sits at the origin of `root`.
async function ogreHand(THREE, K) {
  const cast = K.cast; if (!cast?.create) return null;
  await cast.preload?.(['shrek:vest']);
  const fig = cast.create('shrek:vest', { hero: true, seed: 1 });
  await fig.ready;
  const J = fig.J, bones = fig.bones;
  if (!fig.loaded || !J?.handR || !bones.handR) { fig.dispose?.(); return null; }
  fig.setDetail?.(0); fig.update?.(0, { dist: 1 });
  const cut = J.armR.x - (J.armR.x - J.foreR.x) * 0.35, owned = [];
  for (const m of fig.meshes || []) {
    const src = m.geometry, P = src.attributes.position, I = src.index;
    if (!m.isSkinnedMesh || !I || m.userData.part?.kind !== 'body') { m.visible = false; continue; }
    const keep = [], s0 = src.drawRange.start, s1 = Math.min(I.count, s0 + src.drawRange.count);
    const inside = i => P.getX(i) < cut && P.getY(i) > J.handR.y - 0.35;
    for (let i = s0; i < s1; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (inside(a) && inside(b) && inside(c)) keep.push(a, b, c); }
    if (!keep.length) { m.visible = false; continue; }
    const g = new THREE.BufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    g.setIndex(keep); owned.push(g); m.geometry = g; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    K.R.surface?.(m.material, { character: true });
  }
  if (!owned.length) { fig.dispose(); return null; }
  const root = new THREE.Group(), len = J.handR.distanceTo(J.middle1R || J.handR) || 0.2;
  fig.root.position.copy(J.handR).negate(); root.add(fig.root);
  const F = ['index', 'middle', 'ring', 'pinky'], CURL = [1.25, 1.5, 1.0], e = new THREE.Euler();
  const m4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  return {
    root, len: len * 1.85,
    // grip 0 open .. 1 fist
    grip(k, spread = 0) {
      F.forEach((f, i) => { for (let j = 0; j < 3; j++) { const b = bones[f + (j + 1) + 'R']; if (!b) continue; b.quaternion.setFromEuler(e.set(0, j ? 0 : (i - 1.3) * 0.12 * spread, (k + i * 0.04) * CURL[j])); } });
      const t = [0, 1, 2].map(j => bones['thumb' + (j + 1) + 'R']);
      t[0]?.quaternion.setFromEuler(e.set(0.3 * k, -0.5 * k + 0.2 * spread, 0.5 * k));
      for (let j = 1; j < 3; j++) t[j]?.quaternion.setFromEuler(e.set(0, -0.6 * k, 0.3 * k));
    },
    // Point the fingers along f with the palm facing n.
    aim(f, n) { X.copy(f).normalize().negate(); Y.copy(n).negate(); Y.addScaledVector(X, -Y.dot(X)).normalize(); Z.crossVectors(X, Y); root.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); },

    dispose() { for (const g of owned) { for (const k in g.attributes) g.deleteAttribute(k); g.dispose(); } fig.dispose(); },
  };
}

export function build(ctx) {
  return base(ctx, { async build(K) {
    const { THREE, R, q } = K, low = q.level < 2, end = K.variant === 'end';
    const load = (n, srgb = true, repeat = false) => R.assets.texture(`assets/swamp/book/${n}.webp`, { srgb, repeat, aniso: 8 }).catch(() => null);
    const names = end ? ['l6', 'r6'] : ['l0', 'r0', 'l1', 'r1', 'l2', 'r2', 'l3', 'r3', 'l4', 'r4', 'r5'];
    const [texs, grain, edge, edgeN, cov, covN, covR, hand] = await Promise.all([Promise.all(names.map(n => load(n))), load('paper_n', false, true), load('edge', true, true), load('edge_n', false, true), load('cover'), load('cover_n', false), load('cover_r', false),
      end ? null : ogreHand(THREE, K).catch(e => { console.warn('book hand', e); return null; }), R.loadMaterials?.(['leather', 'brass', 'velvet', 'silk'])]);

    const own = x => K.own(x);
    // Gilded passages in the paint catch the light.
    const gilt = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      { vec3 c = diffuseColor.rgb; float g = smoothstep(.22, .4, c.r) * smoothstep(.3, .55, (c.r - c.b) / max(c.r, .01)) * smoothstep(.35, .5, c.g / max(c.r, .01)) * (1. - smoothstep(.75, .9, c.g / max(c.r, .01)));
        metalnessFactor = g * .55; roughnessFactor = mix(roughnessFactor, .34, g); }`); };
    const paper = (map, side = THREE.FrontSide) => {
      const m = own(new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0xe8d8b0, roughness: 0.78, metalness: 0, normalMap: grain, normalScale: new THREE.Vector2(0.35, 0.35), side }));
      R.surface?.(m, { finish: { kind: 'paper', wear: 0, weather: 0.05, imperfect: 0.25, sss: 0.25 } });
      if (map && !low) R.shade?.(m, 'bookgilt', gilt);
      return m;
    };
    const M = {}; names.forEach((n, i) => { M[n] = paper(texs[i]); });
    const back = paper(null);
    const edgeM = own(new THREE.MeshStandardMaterial({ map: edge, normalMap: edgeN, roughness: 0.85, color: 0xd8c8a8, side: THREE.DoubleSide }));
    R.surface?.(edgeM, { finish: { kind: 'paper', wear: 0.2, weather: 0.2, imperfect: 0.3 } });
    const leather = R.material('leather', { tint: '#a07858', scale: 1.6, wear: 0.6 });
    const brass = R.material('brass', { wear: 0.7, rough: 0.45, tint: '#b09060' });
    const covM = own(new THREE.MeshStandardMaterial({ map: cov, color: 0xb8a898, normalMap: covN, roughnessMap: covR, metalnessMap: covR, roughness: 1, metalness: 0.7, normalScale: new THREE.Vector2(1.1, 1.1) }));
    R.surface?.(covM, { finish: { kind: 'leather', wear: 0.3, weather: 0.2, imperfect: 0.4 } });

    const mesh = (g, m, p, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(own(g), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    const book = K.add(new THREE.Group(), BOOK.at); book.rotation.x = BOOK.tilt;
    const NU = low ? 16 : 32, NV = low ? 12 : 24;

    // dark velvet beneath, falling away into shadow
    {
      const g = new THREE.PlaneGeometry(9, 7, 60, 40).rotateX(-Math.PI / 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x * 0.8, z), k = smooth(1.0, 2.2, r); p.setY(i, k * (0.12 * Math.sin(x * 2.3 + z * 1.1) + 0.08 * Math.sin(z * 3.1 - x * 1.7) + 0.1) - 0.02); }
      g.computeVertexNormals();
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 7);
      mesh(g, R.material('velvet', { color: '#2a1630' }), book, 0, -T - B, 0).castShadow = false;
    }

    // ---- one half of the binding. s = 1 right, -1 left
    const half = s => {
      const grp = new THREE.Group(); book.add(grp);
      const bw = PW + OV, bh = PH + OV * 2;
      mesh(new RoundedBoxGeometry(bw, B, bh, 3, 0.012), leather, grp, s * (GAP + bw / 2), -T - B / 2, 0);
      // brass corners
      const parts = [];
      for (const c of [-1, 1]) {
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.16, 0); sh.lineTo(0.16, 0.03); sh.quadraticCurveTo(0.05, 0.04, 0.03, 0.16); sh.lineTo(0, 0.16); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: B + 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 8 });
        g.rotateX(-Math.PI / 2); g.translate(0, -B / 2 - 0.003, 0); // shape +y -> -z
        g.scale(-s, 1, c); if (-s * c < 0) { const a = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (const A of [a, n, uv]) for (let i = 0; i < A.count; i += 3) for (let k = 0; k < A.itemSize; k++) { const t = A.array[(i + 1) * A.itemSize + k]; A.array[(i + 1) * A.itemSize + k] = A.array[(i + 2) * A.itemSize + k]; A.array[(i + 2) * A.itemSize + k] = t; } }
        g.translate(s * (GAP + bw), -T - B / 2, c * bh / 2); parts.push(g);
        const boss = new THREE.SphereGeometry(0.014, 12, 8).scale(1, 0.6, 1).toNonIndexed(); boss.translate(s * (GAP + bw - 0.03), -T - B - 0.008, c * (bh / 2 - 0.03)); parts.push(boss);
      }
      for (const g of parts) g.clearGroups();
      mesh(mergeGeometries(parts), brass, grp);
      // page block: head, tail and fore-edge
      const eg = new THREE.BufferGeometry(), cols = NU + 1, rows = 6, per = cols * 2 + 8, pos = new Float32Array(per * rows * 3), uv = new Float32Array(per * rows * 2), idx = [];
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < per - 1; i++) { const a = j * per + i, b = a + 1, c = a + per, d = c + 1; idx.push(a, c, b, b, c, d); }
      eg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); eg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); eg.setIndex(idx);
      const r = random(s + 5), jit = Array.from({ length: rows }, () => r() * 0.004);
      const shapeBlock = open => {
        let k = 0;
        for (let j = 0; j < rows; j++) {
          const f = j / (rows - 1);
          const put = (u, z, along) => {
            const top = rise(u, open) - 0.002, y = mix(top, -T, f), inset = Math.sin(f * Math.PI) * 0.012 * u * (1 - open * 0.5) - jit[j];
            pos[k * 3] = s * (u * PW - inset); pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; uv[k * 2] = along; uv[k * 2 + 1] = f * 0.8; k++;
          };
          for (let i = 0; i <= NU; i++) put(i / NU, -PH / 2, i / NU * 2);
          for (let i = 1; i <= 8; i++) put(1, -PH / 2 + PH * i / 9, 2 + i / 3);
          for (let i = NU; i >= 0; i--) put(i / NU, PH / 2, 5 + i / NU * 2);
        }
        eg.attributes.position.needsUpdate = eg.attributes.uv.needsUpdate = true; eg.computeVertexNormals(); eg.computeBoundingSphere();
      };
      mesh(eg, edgeM, grp);
      const top = mesh(sheet(THREE, NU, NV, s < 0, s < 0), M[names[0]], grp); top.castShadow = false;
      return { grp, top, shape: open => { shapeBlock(open); top.geometry.shape((u, v, o) => { o[0] = s * u * PW; o[1] = rise(u, open) + wave(u, v) * open; o[2] = (v - 0.5) * PH; }); } };
    };
    const wave = (u, v) => 0.004 * Math.sin(v * 7 + u * 4) * u + 0.006 * u * u * Math.sin(v * 3.1);
    const right = half(1), left = half(-1);
    // tooled front board, on the underside of the left half
    const face = mesh(new THREE.PlaneGeometry(PW + OV - 0.02, PH + OV * 2 - 0.02).rotateX(-Math.PI / 2).rotateZ(Math.PI), covM, left.grp, -(GAP + (PW + OV) / 2), -T - B - 0.0015, 0);
    face.castShadow = false;

    // rounded spine with raised bands, shown as the book closes
    const spine = new THREE.Group(); book.add(spine);
    {
      const R0 = T + B, len = PH + OV * 2, prof = [];
      const bands = [-0.42, -0.25, -0.08, 0.08, 0.25, 0.42].map(v => v * len);
      for (let i = 0; i <= 120; i++) { const y = (i / 120 - 0.5) * len; let r = R0; for (const b of bands) r += 0.014 * Math.exp(-(((y - b) / 0.016) ** 2)); r -= 0.01 * smooth(len / 2 - 0.02, len / 2, Math.abs(y)); prof.push(new THREE.Vector2(r, y)); }
      const g = new THREE.LatheGeometry(prof, 20, Math.PI, Math.PI); // half round toward -x
      g.scale(0.55, 1, 1); g.rotateX(Math.PI / 2);
      mesh(g, leather, spine, GAP + 0.004, 0, 0);
      const rings = bands.map(b => new THREE.TorusGeometry(R0 + 0.014, 0.004, 6, 20, Math.PI).rotateZ(Math.PI / 2).scale(0.55, 1, 1).translate(GAP + 0.004, 0, b));
      mesh(mergeGeometries(rings), brass, spine);
      // headbands
      const hb = R.material('silk', { color: '#8a1c1c' });
      for (const c of [-1, 1]) mesh(new THREE.TorusGeometry(T * 0.9, 0.012, 8, 16, Math.PI).rotateZ(Math.PI / 2).scale(0.5, 1, 1), hb, spine, GAP, 0, c * PH / 2);
    }
    // ribbon marker trailing from the gutter
    {
      const pts = [[0.03, -0.08, 0.5], [0.05, -0.085, 0.6], [0.1, -0.12, 0.68], [0.16, -T - B + 0.01, 0.74], [0.26, -T - B + 0.012, 0.8]].map(p => new THREE.Vector3(...p));
      const c = new THREE.CatmullRomCurve3(pts), g = sheet(THREE, 1, 20, false, false);
      g.shape((u, v, o) => { const p = c.getPoint(v), t = c.getTangent(v); o[0] = p.x + t.z * (u - 0.5) * 0.035; o[1] = p.y; o[2] = p.z - t.x * (u - 0.5) * 0.035; });
      mesh(g, R.material('silk', { color: '#5a1018', side: 'double' }), book);
    }

    // ---- turning leaf
    const leaf = new THREE.Group(); book.add(leaf);
    const lf = mesh(sheet(THREE, NU, NV, false, false), M[names[1]], leaf), lb = mesh(sheet(THREE, NU, NV, true, true), M[names[0]], leaf);
    const turn = t => {
      // Integrate a spine curve per row: the lower corner leads, the middle lags.
      const X = new Float32Array((NU + 1) * (NV + 1)), Y = new Float32Array(X.length), lift = Math.sin(Math.PI * t);
      for (let j = 0; j <= NV; j++) {
        const v = j / NV; let x = 0, y = 0;
        for (let i = 0; i <= NU; i++) {
          const u = i / NU, k = j * (NU + 1) + i;
          const rest = mix(rise(u), rise(u), t) + 0.003;
          X[k] = x; Y[k] = y + rest * (1 - lift) + (rise(0) * lift) + 0.002;
          const lag = (0.55 - v * 0.35) * u, a = Math.PI * clamp(t + (t < 0.5 ? (0.25 - lag) : -lag * 0.8) * lift * 0.9 + 0.0);
          const ang = clamp(a + 0.5 * lift * (1 - u) * (t < 0.5 ? 0.6 : -0.4), 0.01, Math.PI - 0.01);
          x += Math.cos(ang) * PW / NU; y += Math.sin(ang) * PW / NU;
        }
      }
      const fn = (u, v, o, i, j) => { const k = j * (NU + 1) + i; o[0] = X[k]; o[1] = Y[k]; o[2] = (v - 0.5) * PH; };
      lf.geometry.shape(fn); lb.geometry.shape(fn);
    };

    // ---- the leaf that gets torn out, and the stub it leaves
    const rr = random(21), TN = 48, jag = Array.from({ length: TN + 1 }, (_, j) => 0.07 + 0.018 * Math.sin(j * 0.21) + 0.01 * Math.sin(j * 0.9 + 1) + rr() * 0.012);
    const tornG = new THREE.Group(); book.add(tornG);
    const remap = (g, a, b) => { const uv = g.attributes.uv; for (let j = 0, k = 0; j <= g.nv; j++) for (let i = 0; i <= g.nu; i++, k++) uv.setX(k, mix(a(j), b(j), i / g.nu)); return g; };
    let tf, tb, stub;
    if (!end) {
      tf = mesh(remap(sheet(THREE, NU, TN, false, false), j => jag[j], () => 1), M.r4, tornG);
      tb = mesh(sheet(THREE, NU, TN, true, true), back, tornG);
      stub = mesh(remap(sheet(THREE, 3, TN, false, false), () => 0, j => jag[j]), M.r4, book); stub.castShadow = false;
      stub.geometry.shape((u, v, o, i, j) => { const w = u * jag[j]; o[0] = w * PW; o[1] = rise(w) + wave(w, v) + 0.003; o[2] = (v - 0.5) * PH; });
    }
    const grip = new THREE.Vector3(), gN = new THREE.Vector3(), gF = new THREE.Vector3();
    const GU = 0.72, GV = 0.36; // where the hand takes hold
    const tmp = [0, 0, 0];
    // Shape of the torn leaf. `rip` runs down the gutter; `away` carries it off.
    const tearAt = (u, v, j, hold, rip, away, o) => {
      const w = mix(jag[j], 1, u), x0 = w * PW, y0 = rise(w) + wave(w, v) + 0.004, z0 = (v - 0.5) * PH;
      const front = rip * 1.3 - 0.15, done = smooth(0.8, 1, rip);
      const free = Math.max(smooth(front, front - 0.5, v), done);
      const near = Math.exp(-(((v - GV) / 0.5) ** 2));
      // the sheet curls up from the gutter toward the fist
      const bend = (hold * 0.5 + rip * 0.4) * (0.35 + 0.65 * near) + free * 0.55;
      const d = x0 - 0.06, a = bend * 1.1;
      let x = 0.06 + (a > 1e-3 ? Math.sin(a * d / PW) / a * PW : d), y = y0 + (a > 1e-3 ? (1 - Math.cos(a * d / PW)) / a * PW : 0), z = z0;
      // freed rows peel away from the gutter and swing down toward the reader
      const fz = (clamp(front) - 0.5) * PH, sw = 0.28 * free * (1 - done) + 0.12 * done, dx = x - 0.06, dz = z - fz;
      x = 0.06 + dx * Math.cos(sw) - dz * Math.sin(sw) + free * 0.06; z = fz + dx * Math.sin(sw) + dz * Math.cos(sw);
      y += free * (0.05 + 0.1 * (1 - v));
      const cr = Math.exp(-(((u - GU) ** 2 + (v - GV) ** 2) / 0.04)) * hold;
      y += cr * 0.018 * Math.sin(u * 26 + v * 19) + free * 0.012 * Math.sin(v * 8 + u * 5);
      if (away > 0) {
        const cx = 0.5, rot = away * 0.7, c = Math.cos(rot), s = Math.sin(rot), sq = 1 - away * 0.3, lx = (x - cx) * sq, lz = z * sq;
        x = cx + lx * c - lz * s + away * 1.5; z = lx * s + lz * c + away * 1.2; y = y + Math.sin(away * 2) * 0.35 + away * 0.04 * Math.sin(u * 12 + v * 10);
      }
      o[0] = x; o[1] = y; o[2] = z;
    };

    if (hand) { hand.root.scale.setScalar(0.7 / hand.len); book.add(hand.root); hand.root.visible = false; hand.root.traverse(n => { n.userData.noGi = true; }); }
    const off = new THREE.Vector3(), f0 = new THREE.Vector3(), n0 = new THREE.Vector3(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3();

    const st = { page: -1, cover: -1, torn: -1, hand: -1 };
    const P = id => { const o = new THREE.Group(); o.userData.fixed = true; K.root.add(o); K.props[id] = o; };
    ['page', 'cover', 'torn', 'hand'].forEach(P);
    const val = (g, id) => g.props.get(id)?.state || 0;
    let shownTorn = 0;

    function update(dt, g) {
      const pg = val(g, 'page'), cv = val(g, 'cover'), tn = val(g, 'torn'), hd = val(g, 'hand');
      // ease the jerks of mashing into a steady rip
      shownTorn = tn <= 0 || tn >= 1 || !dt ? tn : shownTorn + (tn - shownTorn) * Math.min(1, dt * 14);
      if (Math.abs(tn - shownTorn) < 0.002) shownTorn = tn;
      if (cv !== st.cover) {
        st.cover = cv; const open = 1 - smooth(0.05, 0.6, cv);
        right.shape(open); left.shape(open);
        left.grp.rotation.z = -cv * Math.PI; left.grp.position.y = cv * 0.004;
        spine.visible = cv > 0.5; spine.scale.set(1, Math.max(0.01, smooth(0.5, 1, cv)), 1);
      }
      const i = end ? 6 : Math.min(4, Math.floor(pg + 1e-4)), t = end ? 0 : clamp(pg - i), turning = t > 0.002 && i < 4;
      const tearing = !end && i === 4 && (hd > 0 || tn > 0);
      if (pg !== st.page || tearing !== st.tearing) {
        st.page = pg; st.tearing = tearing;
        left.top.material = M['l' + i]; right.top.material = M['r' + (turning || tearing ? i + 1 : i)];
        leaf.visible = turning;
        if (turning) { lf.material = M['r' + i]; lb.material = M['l' + (i + 1)]; turn(t); }
        tornG.visible = tearing; if (stub) stub.visible = tearing;
      }
      if (!tearing) { if (hand) hand.root.visible = false; st.torn = st.hand = -1; return; }
      if (shownTorn === st.torn && hd === st.hand) return;
      st.torn = shownTorn; st.hand = hd;
      const hold = smooth(0.6, 1, hd), rip = clamp(shownTorn / 0.5), away = clamp((shownTorn - 0.5) / 0.5);
      const fn = (u, v, o, _, j) => tearAt(u, v, j, hold, rip, away, o);
      tf.geometry.shape(fn); tb.geometry.shape(fn);
      tornG.visible = away < 0.999;
      if (!hand) return;
      hand.root.visible = hd > 0.001 && away < 0.999;
      const at = (u, v, out) => { tearAt(u, v, Math.round(v * TN), hold, rip, away, tmp); return out.set(tmp[0], tmp[1], tmp[2]); };
      at(GU, GV, grip); at(GU - 0.15, GV, a3); at(GU, GV + 0.12, b3);
      gF.subVectors(a3, grip).normalize(); c3.subVectors(b3, grip).normalize();
      gN.crossVectors(gF, c3).normalize(); if (gN.y < 0 && away < 0.5) gN.negate(); // up out of the page
      // come in from the lower right, fingers reaching across the page
      f0.set(-0.75, -0.2, -0.62).normalize().lerp(a3.copy(gF).addScaledVector(c3, -0.7).normalize(), 0.5).normalize();
      n0.set(0, -1, 0).lerp(b3.copy(gN).negate(), 0.5).normalize();
      hand.aim(f0, n0);
      const reach = smooth(0, 0.75, hd), L = 0.7;
      off.set(1.1, 0.6, 1.2).multiplyScalar(1 - reach);
      hand.root.position.copy(grip).addScaledVector(f0, -L * 0.6).addScaledVector(n0, -L * mix(0.3, 0.17, hold)).add(off);
      hand.grip(mix(0.1, 0.42, hold) + rip * 0.15, 1 - hold);
    }
    update(0, ctx.g);
    return { terrain: false, update, dispose() { hand?.dispose(); } };
  } });
}
