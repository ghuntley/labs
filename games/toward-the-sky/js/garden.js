import * as T from 'three';
import { canvas, texture, pbr, random, stroke } from './textures.js';
import { group, beam, TAU, batch, ao } from './geometry.js';

function sprig() {
  const c = canvas(512),
    rng = random(670);
  function twig(x, y, angle, len, level) {
    const bx = x + Math.sin(angle) * len,
      by = y - Math.cos(angle) * len;
    stroke(c, x, y, bx, by, level > 1 ? '#5e5033' : '#74723b', 1.24 + level * 1.28);
    if (level > 0) {
      for (let i = 0; i < 4; i++) {
        const k = 0.31 + i * 0.23;
        twig(
          x + (bx - x) * k,
          y + (by - y) * k,
          angle + (i === 3 ? 0 : (0.37 + rng() * 0.68) * (i % 2 ? -1 : 1)),
          len * (0.42 + rng() * 0.34),
          level - 1,
        );
      }
    } else {
      for (let i = 0; i < 9; i++) {
        const k = i * 0.125,
          l = 7 + rng() * 19;
        c.save();
        c.translate(x + (bx - x) * k, y + (by - y) * k);
        c.rotate(angle + (rng() * 0.98 + 0.48) * (i % 2 ? 1 : -1));
        const value = 20 + rng() * 66;
        c.fillStyle = `hsl(${66 + rng() * 18},${24 + rng() * 21}%,${value}%)`;
        c.beginPath();
        c.moveTo(0, 2);
        c.quadraticCurveTo(l * 0.43, -l * 0.5, 0, -l);
        c.quadraticCurveTo(-l * 0.38, -l * 0.53, 0, 2);
        c.fill();
        c.fillStyle = '#feffce49';
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(l * 0.4, -l * 0.6, 0, -l);
        c.fill();
        c.restore();
      }
    }
  }
  twig(252, 493, -0.09, 162, 3);
  twig(242, 470, 0.55, 117, 3);
  twig(239, 468, -0.84, 99, 3);
  return texture(c, true, false);
}

// True bifurcating branches ending in overlapping cut-out sprays, not hulls.
export function orchard(parent, street) {
  const g = group(parent),
    rng = random(8271),
    bark = pbr('bark'),
    foliage = [];
  function tree(x, z, h, hue = 0) {
    function branch(base, angle, reach, rise, thick, depth) {
      const tip = [base[0] + reach * Math.cos(angle), base[1] + rise, base[2] + reach * Math.sin(angle)];
      beam(g, bark, base, tip, thick, thick * 0.54, 7);
      if (depth > 0) {
        const n = depth === 3 ? 6 : 3;
        for (let i = 0; i < n; i++) {
          const a = angle + (i * TAU) / n + rng() * 0.88;
          branch(
            tip,
            a,
            ((0.085 + 0.13 * rng()) * h * depth) / 3,
            ((0.06 + 0.22 * rng()) * h * depth) / 3,
            thick * 0.51,
            depth - 1,
          );
        }
      }
      if (depth < 2)
        for (let i = 0; i < 2; i++) {
          const s = (0.123 + rng() * 0.164) * h,
            a = rng() * TAU;
          const lit = T.MathUtils.clamp(
            (tip[1] / h - 0.38) * 1.45 + ((x - tip[0]) / h) * 0.69 + 0.44 * rng(),
            0.08,
            1.3,
          );
          foliage.push([
            tip[0] + Math.cos(a) * s * 0.22,
            tip[1] + s * 0.18,
            tip[2] + Math.sin(a) * s * 0.22,
            s,
            a,
            lit,
            hue,
          ]);
        }
    }
    branch([x, 0, z], rng() * 6, h * 0.053, h * 0.34, h * 0.025, 3);
    ao(g, x, 0.017, z, h * 0.52, h * 0.45, 0.54);
  }
  for (const row of [
    [-5.4, -6, 6.3],
    [-9.4, -3.8, 7, 1],
    [-4.8, -12, 5.4, 1],
    [5.28, -12.7, 4.8, 1],
    [-5, 5, 5.6],
    [0.23, -19.48, 6.32],
    [5, -29, 6, 1],
    [-15, -17, 9],
    [-11, -26, 8],
    [13, -11, 8],
    [10, -21, 5, 1],
    [17, 8, 6],
    [-16, 9, 7],
  ])
    tree(...row);
  for (const [x, z, s] of [
    [-3.65, -5, 0.88],
    [-3.6, -6, 0.94],
    [-2.8, -6.38, 0.7],
    [2, -6.42, 0.6],
    [2.65, -6, 1],
    [2.6, -5, 0.73],
    [2.7, -1.1, 0.61],
    [2.64, 0.1, 0.51],
    [-6, -9, 1.3],
    [-6, -12, 1.4],
    [-6, -15, 1.3],
  ]) {
    ao(g, x, 0.021, z, s * 2.7, s * 2.2, 0.64);
    for (let i = 0; i < 32; i++)
      foliage.push([
        x + (rng() - 0.5) * s * 1.32,
        s * (0.16 + rng() * 0.48),
        z + (rng() - 0.5) * s,
        s * (0.55 + rng() * 0.54),
        rng() * TAU,
        rng() * 0.96 + 0.22,
        1,
      ]);
  }
  // A leaner crown is enough on the other side of the road. Only the
  // streetside trees repeat with the blocks; leave the camera lane open.
  const roadside = group(street), firstRoadTree = foliage.length;
  for (const z of [-52, -31, -17, -6, 20, 45])
    for (let i = -4; i <= 4; i++) {
      const x = i * 15 + 8.62,
        h = 4.44 + 2.28 * rng();
      if (Math.abs(x) < 19 && z > -22 && z < 10) continue;
      beam(roadside, bark, [x, 0, z], [x + 0.33, h * 0.73, z], 0.157, 0.061, 6);
      for (let k = 0; k < 18; k++) {
        const angle = k * 2.4,
          d = 0.46 + rng() * 1.77;
        foliage.push([
          x + Math.sin(angle) * d,
          h * (0.65 + rng() * 0.33),
          z + Math.cos(angle) * d,
          h * 0.63,
          angle,
          0.24 + rng() * 1.03,
          i % 2 === 0,
        ]);
      }
    }
  batch(g);
  batch(roadside);
  const leafMat = new T.MeshBasicMaterial({ map: sprig(), side: T.DoubleSide, alphaTest: 0.47, toneMapped: false });
  const leaf = new T.PlaneGeometry(), dummy = new T.Object3D(), col = new T.Color();
  const gardenLeaves = new T.InstancedMesh(leaf, leafMat, firstRoadTree);
  const streetLeaves = new T.InstancedMesh(leaf, leafMat, foliage.length - firstRoadTree);
  foliage.forEach(([x, y, z, s, a, lit, hue], index) => {
    const leaves = index < firstRoadTree ? gardenLeaves : streetLeaves;
    const i = index < firstRoadTree ? index : index - firstRoadTree;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rng() - 0.5, a, rng() * 1.62 - 0.81);
    dummy.scale.set(s * 1.22, s, 1);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    col.set(hue ? 0xb9bd86 : 0xecd386).multiplyScalar(0.046 + lit * lit * 1.04);
    leaves.setColorAt(i, col);
  });
  gardenLeaves.castShadow = streetLeaves.castShadow = true;
  g.add(gardenLeaves);
  roadside.add(streetLeaves);
}

function tuft(rng) {
  const geo = new T.BufferGeometry(),
    p = [],
    ix = [],
    cols = [],
    norm = [];
  for (let n = 0; n < 9; n++) {
    const a = rng() * TAU,
      x = Math.cos(a),
      z = Math.sin(a),
      h = 0.59 + rng() * 0.65,
      bend = 0.06 + rng() * 0.51;
    const x0 = rng() * 0.115 - 0.057,
      z0 = rng() * 0.115 - 0.057,
      i = p.length / 3;
    for (const t of [0, 0.56, 1]) {
      const w = (1 - t * 0.94) * (0.0029 + rng() * 0.0029),
        l = 0.116 * bend * t * t;
      for (const side of [-1, 1]) {
        p.push(x0 + x * l + side * z * w, 0.118 * t * h, z0 + z * l - side * x * w);
        const c = 0.14 + 0.69 * t;
        cols.push(c * 0.92, c, c * 0.69);
        norm.push(0.26 * x, 0.96, 0.26 * z);
      }
    }
    ix.push(i, i + 1, i + 2, i + 2, i + 1, i + 3, i + 2, i + 3, i + 4, i + 4, i + 3, i + 5);
  }
  for (const [key, arr] of [
    ['position', p],
    ['normal', norm],
    ['color', cols],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(arr, 3));
  geo.setIndex(ix);
  return geo;
}
export function grass(parent, mobile) {
  const rng = random(347),
    clock = { value: 0 };
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = clock;
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec2 patchXZ = instanceMatrix[3].xz;
        transformed.x += position.y*position.y*(.54*sin(3.8*patchXZ.x+windTime*2.3)+.35*sin(5.2*patchXZ.y+windTime*3.2));`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal*=faceDirection;',
    );
  };
  const count = mobile ? 4800 : 6800;
  const blades = new T.InstancedMesh(tuft(rng), material, count),
    dummy = new T.Object3D(),
    color = new T.Color();
  for (let i = 0; i < count; i++) {
    const near = i < count * 0.65,
      x = near ? (rng() - 0.5) * 4.4 : -4 + rng() * 7,
      z = near ? 1.9 - rng() * 3.65 : 1.8 - rng() * 8.6;
    const short = Math.hypot(x, z) < 0.48 || Math.hypot(x - 0.63, z - 0.13) < 0.26;
    // Keep foliage on the lawn, clear of the doorstep and open door silhouette.
    const byDoor = x > 2.02 && z < -2.48;
    dummy.position.set(byDoor ? x - 1.18 : x, 0.002, z);
    dummy.rotation.y = rng() * TAU;
    const spread = near ? 1 : 1.88;
    dummy.scale.set(spread, 0.47 + rng() * 0.89, spread).multiplyScalar(short ? 0.48 : 1);
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.199 + rng() * 0.056, 0.54 + rng() * 0.28, 0.118 + rng() * 0.208);
    blades.setColorAt(i, color);
  }
  blades.receiveShadow = true;
  parent.add(blades);
  // Seed heads and little yellow clover flowers in the uncut patches.
  const flowers = group(parent);
  for (let i = 0; i < 90; i++) {
    const x = (rng() - 0.5) * 6,
      z = 1.35 - rng() * 6,
      h = 0.1 + rng() * 0.092;
    if (Math.hypot(x, z) < 0.8 || (x > 2.02 && z < -2.48)) continue;
    const hue = i % 3 === 0 ? 0xfff9d3 : 0xffcf28;
    beam(flowers, 0x7f8a26, [x - 0.018, 0, z], [x, h, z], 0.002, 0.0016, 4);
    for (let j = 0; j < 5; j++)
      beam(
        flowers,
        hue,
        [x, h, z],
        [x + 0.011 * Math.cos(j * 1.257), h + 0.005, z + 0.011 * Math.sin(j * 1.257)],
        0.003,
        0.005,
        4,
      );
  }
  batch(flowers);
  return (t) => {
    clock.value = t;
  };
}
