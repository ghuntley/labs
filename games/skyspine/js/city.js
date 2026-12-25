import * as T from '../vendor/three.module.min.js';
import { random, stream, smooth, sector, origin, STRIDE, DESCENT } from './course.js';
import { Batch, group, mesh, texture, windowPool } from './geometry.js';
import { relief } from './materials.js';
import { alpine, SUN } from './light.js';

// Billows and a high blue zenith baked once, not a noise shader on every pixel.
function atmosphere(scene, rand) {
  const field = Float32Array.from({ length: 65536 }, rand);
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
    const row = k => field[(i & 255) + (k & 255) * 256] * (1 - u) + field[((i + 1) & 255) + (k & 255) * 256] * u;
    return row(j) * (1 - v) + row(j + 1) * v;
  }
  const sky = texture(2048, 1024, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 100, 0, 570);
    for (const [at, c] of [[0, '#124796'], [0.48, '#237fce'], [0.69, '#63b9f1'], [0.8, '#b3ddfc'], [0.89, '#ffe3b5'], [1, '#b8daf0']]) grad.addColorStop(at, c);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    const im = ctx.getImageData(0, 254, w, 262);
    for (let y = 0; y < im.height; ++y) for (let x = 0; x < w; ++x) {
      let n = 0, gain = 0.57;
      for (let f = 1; f <= 32; f *= 2) {
        n += gain * noise(f * x / 64, f * (y + 73) / 26);
        gain *= 0.5;
      }
      const a = smooth(0.585, 0.78, n) * smooth(18, 127, y) * smooth(262, 209, y);
      const i = (x + y * w) * 4;
      for (let k = 0; k < 3; k++) im.data[i + k] += (255 - im.data[i + k]) * a;
    }
    ctx.putImageData(im, 0, 254);
  });
  const dome = mesh(scene, new T.SphereGeometry(2450, 48, 32), new T.MeshBasicMaterial({
    map: sky, side: T.BackSide, fog: false, depthWrite: false,
  }));
  // Fill only the sky pixels left uncovered by opaque geometry.
  dome.renderOrder = 5;
  // Shear the upper and lower cloud belts at different wind speeds. The sun
  // stays fixed to the horizon instead of drifting with the painted billows.
  const wind = { value: 0 };
  dome.material.onBeforeCompile = shader => {
    shader.uniforms.wind = wind;
    shader.vertexShader = 'uniform float wind;\n' + shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n vMapUv.x += wind + .012*sin(18.849556*wind)*smoothstep(.52,.7,uv.y);');
  };
  dome.userData.wind = wind;
  const glow = texture(512, 512, (ctx, w) => {
    const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    for (const [stop, color] of [[0, '#ffffff'], [0.064, '#ffffec'], [0.069, '#fff3bcbe'], [0.2, '#ffd47e48'], [0.54, '#ffbb6615'], [1, '#ffbb6600']]) g.addColorStop(stop, color);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  });
  const disc = new T.Sprite(new T.SpriteMaterial({ map: glow, fog: false, depthWrite: false }));
  disc.material.color.setRGB(5.3, 3.8, 2.13);
  disc.scale.setScalar(1510); disc.position.copy(SUN).multiplyScalar(2070); dome.add(disc);
  const ice = alpine(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }), .21, 1.13, 'snow');
  // Three overlapping ranges of jagged snow and forest against the bright haze.
  const b = new Batch();
  for (let layer = 0; layer < 3; layer++) {
    const r = 1520 - 150 * layer;
    for (let i = 0; i <= 600; i += 2) {
      const a = i * Math.PI / 300;
      const peak = noise(0.018 * i, layer * 5) * 230 + noise(0.071 * i, layer + 2) * 75 + rand() * 18;
      const y = peak * 1.69 - 245 - 133 * layer + 13*Math.sin(i*3.5);
      for (let j = 0; j < 5; j++) {
        const d = r - j * 22;
        const snow = j <= 1 && peak > 131 + layer * 31 + j * 32 + 33 * rand();
        const color = new T.Color(snow ? 0xe6f4ff : [0x79a9ca, 0x5382a1, 0x376284][layer]);
        color.multiplyScalar((0.92 + rand() * 0.16) * (1 - j * 0.031));
        if (j >= 3) color.setHex(0x649abb);
        const k = b.vertex({ x: Math.cos(a + j * 0.028) * d, y: j === 4 ? -1650 : y - j * (35 + rand() * 25), z: Math.sin(a + j * 0.028) * d }, color);
        if (i && j) b.quad(k - 6, k - 1, k, k - 5);
      }
    }
  }
  b.build(dome, ice).renderOrder = 4;
  dome.traverse(m => m.layers.enable(2));
  return dome;
}

function facade(rand) {
  return texture(512, 512, (c, w, h) => {
    c.fillStyle = '#e4e0d6'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 32; j++) for (let i = -1; i < 16; i++) {
      c.fillStyle = `rgba(43,34,29,${rand() * 0.25})`;
      c.fillRect(i * 32 + j % 2 * 16, j * 16, 31, 15);
    }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
      const x = i * w / 6 + 43, y = j * 128;
      c.fillStyle = '#756960'; c.fillRect(x - 43, y, 86, 10);
      c.fillStyle = '#fff4df'; c.fillRect(x - 43, y, 86, 4);
      c.fillStyle = '#958c7c'; c.fillRect(x - 43, y + 9, 8, 119);
      c.fillStyle = '#fff4df'; c.fillRect(x - 42, y + 9, 4, 119);
      for (const [r, col] of [[32, '#776755'], [29, '#c9af91'], [26, '#fff6e3'], [23, '#353537'], [17, rand() < 0.16 ? '#ffd179' : '#202f42']]) {
        c.fillStyle = col; c.beginPath(); c.arc(x, y + 48, r, Math.PI, 2 * Math.PI);
        c.lineTo(x + r, y + 100); c.lineTo(x - r, y + 100); c.fill();
      }
      c.fillStyle = '#8a8980'; c.fillRect(x - 2, y + 30, 4, 77); c.fillRect(x - 19, y + 57, 38, 4);
      c.fillStyle = '#706d66'; c.fillRect(x - 33, y + 102, 66, 12);
      c.fillStyle = '#fff4d6'; c.fillRect(x - 34, y + 99, 68, 7);
      const shadow = c.createLinearGradient(0, y + 9, 0, y + 53);
      shadow.addColorStop(0, '#261d1880'); shadow.addColorStop(1, '#51577000');
      c.fillStyle = shadow; c.fillRect(x - 43, y + 9, 86, 44);
      for (let k = -3; k <= 3; k++) {
        c.fillStyle = '#373b42'; c.fillRect(x + k * 9, y + 83, 2.5, 16);
      }
      c.fillRect(x - 28, y + 82, 57, 4);
    }
  });
}

// Translucent slices through the mist, attached to the open vault. Extrude
// in world space so that differently rotated spans cast parallel sunbeams.
function shafts() {
  const b = new Batch();
  for (const [x, y, width, length] of [[-54,-10,11,118], [-39,-8,4,122], [-26,-9,18,165],
    [8,-6,4,142], [19,-7,8,126], [48,-10,19,165], [65,-14,5,132], [80,-24,10,117]]) {
    const i = b.xyz.length / 3;
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
      b.vertex({ x: x + (u - .5) * width * (1 + v), y, z: 7 }, 0xffffff, u, v * length);
    }
    b.quad(i,i+1,i+2,i+3);
  }
  const material = new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    uniforms: { sun: { value: SUN } },
    vertexShader: `uniform vec3 sun; varying vec2 beam;
      void main() {
        vec4 p = modelMatrix * vec4(position,1.);
        p.xyz -= uv.y * sun;
        gl_Position = projectionMatrix * viewMatrix * p;
        beam = uv;
      }`,
    fragmentShader: `varying vec2 beam;
      void main() {
        float a = smoothstep(0.,.44,min(beam.x,1.-beam.x)) * smoothstep(0.,16.,beam.y)
          * (1.-smoothstep(23.,114.,beam.y)) * smoothstep(9.,54.,1./gl_FragCoord.w);
        gl_FragColor = vec4(1.,.67,.27,.089*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const rays = new T.Mesh(b.geometry(), material);
  rays.frustumCulled = false;
  rays.renderOrder = 2;
  return rays;
}

const beacon = new T.Color(6.7, 1.72, .22);
// Each bay is a genuine open vault. The voussoirs, inverted roof lines and
// buttresses are solid geometry, the little arcades are tiled masonry.
function viaduct(stone, plain, rand, distant = false) {
  const span = new T.Group();
  const walls = new Batch(), trims = new Batch();
  const cap = new T.ConeGeometry(1, 1, 4);
  const hues = [0xcbbba4, 0xc2b5a3, 0xabb3b4, 0xd1d2c9, 0xaba89d, 0x988c79];
  const roofs = [0xcf3720, 0xf05c29, 0x9d342c, 0xe04d32, 0x405e62, 0x455569];
  function town(cx, cy, cz, width, sign) {
    const h = width * (0.52 + rand() * 1.65), spire = rand() < 0.21;
    const roof = roofs[Math.floor(rand() * roofs.length)];
    const tip = width * (spire ? 1.7 : 0.46);
    walls.box(hues[Math.floor(rand() * hues.length)], cx, cy + sign * h / 2, cz, width, h, width, null, width / 18, sign * h / 16);
    trims.box(0xd7d1bc, cx, cy + sign * h, cz, width * 1.06, 0.52, width * 1.06);
    trims.part(cap, roof, cx, cy + sign * (h + tip / 2), cz, width * 0.79, tip, width * 0.79, [sign < 0 ? Math.PI : 0, 0.785, 0]);
    if (spire) {
      trims.box(0x625849, cx, cy + sign * (h + tip), cz, 0.32, width, 0.32);
      trims.box(beacon, cx, cy + sign * (h + tip + .5*width), cz, .67, 1.23, .67);
    }
  }
  for (const side of [-1, 1]) {
    const px = side * 139;
    walls.box(0xbfbeb6, px, -250, 0, 43, 545, 45, null, 2, 35);
    for (let j = 0; !distant && j < 9; ++j) {
      const py = -j * 59;
      walls.box(0xb7b3a7, px, py - 15, 0, 48, 27, 49, null, 2, 2);
      trims.box(0x9a9680, px, py - 30, 0, 51, 3.2, 52);
      trims.box(0x5d793c, px, py - 28.2, 0, 51.4, 1.2, 52.4);
      for (const dx of [-19, 19]) {
        walls.box(0xcec6b3, px + dx, py - 25, 21, 9, 57, 11, null, 0.38, 3);
        trims.box(0xe0d6bb, px + dx, py - 7, 27, 2, 27, 2);
      }
      if (j < 5) for (let k = -2; k <= 2; ++k) town(px + k * 8.2, py - 28, 25, 6 + rand() * 2.5, 1);
      // Terraced cantilevers, diagonal supports and inverted belfries.
      if (j < 4) {
        const ledge = px - side * 24;
        trims.box(0xe6d4b3, ledge, py - 29, 0, 28, 2.3, 58);
        for (const depth of [-20, 0, 20]) {
          trims.box(0xa9a194, ledge, py - 40, depth, 4, 30, 6, [0, 0, side * 0.78]);
          town(ledge - side * 7, py - 30, depth, 8 + rand() * 4, -1);
        }
      }
    }
    // Segmented quarter ellipse: ribs cast into the two recessed faces.
    let lx = side * 28, ly = 0;
    for (let j = 1; j <= 24; ++j) {
      const theta = j * Math.PI / 48, nx = side * (28 + 90 * Math.sin(theta)), ny = 80 * (Math.cos(theta) - 1);
      const cx = (nx + lx) / 2, cy = (ny + ly) / 2, dx = Math.abs(nx - lx), height = 18 - cy;
      const length = Math.hypot(dx, ny - ly), angle = [0, 0, side * Math.atan2(ny - ly, dx)];
      walls.box(0xaaa48e, cx, cy + height / 2, 0, dx + 0.12, height, 27, null, dx / 18, height / 17);
      trims.box(j % 2 ? 0xcbbda3 : 0xb6a790, cx, cy, 0, length, 5, 32, angle);
      if (distant) { lx = nx; ly = ny; continue; }
      trims.box(0x716856, cx, cy + 3, 15, length, 1.4, 2, angle);
      trims.box(0x795b43, cx, cy - 1.7, 15.9, length * 0.99, 0.76, 1.1, angle);
      if (j % 3 === 0) trims.box(0xb3a490, cx, cy, 15.85, length * 0.75, 6.8, 1.9, angle);
      if (j < 19) town(cx, cy - 2, 3 + rand() * 9, length * 0.85, -1);
      lx = nx; ly = ny;
    }
    for (let j = 0; j < 22; j++) town(side * (j + 0.5) * 7.4, 19, 5 + rand() * 13, 6.7 + rand() * 2.4, 1);
    for (let j = 0; j < 5; j++) town(side * (j + 0.5) * 5.9, 0, 10, 5.9, -1);
    for (const dir of [-1, 1]) town(px + dir * 11, 21, 0, 18, 1);
  }
  walls.box(0xd6d1bf, 0, 10, 0, 318, 20, 34, null, 16, 1.2);
  trims.box(0xebe3d3, 0, 1, 0, 318, 2.6, 36);
  trims.box(0x827c65, 0, 18, 0, 319, 2, 37);
  trims.box(0x688541, 0, 19.4, 0, 319, 1.6, 36.8);
  // A second, open colonnade stepped above the main vault. Recessed windows
  // are textured, but the light actually shines through these arches.
  for (let i = -13; !distant && i <= 13; ++i) {
    const cx = i * 11.6;
    trims.box(0xb4a38f, cx, 28, 19, 2.5, 17, 5);
    trims.box(0x756c60, cx, 20, 19, 3.6, 2.4, 5.4);
    trims.box(0xf1debf, cx, 35, 19, 4.8, 2, 5.6);
    if (i === 13) continue;
    for (const side of [-1, 1]) trims.box(0xc9bda7, cx + 5.8 + side * 2.9, 33, 19, 7.6, 2.4, 5, [0, 0, -side * 0.62]);
  }
  trims.box(0x9f866b, 0, 37, 19, 314, 2.7, 5.9);
  walls.build(span, stone).layers.enable(2);
  trims.build(span, plain).layers.enable(2);
  return span;
}

// Two ridge sections per span. Longitudinal bridges descend one tier between
// piers. The central void stays open above and below the airborne rider.
function lattice(stone, plain, rand, distant = false) {
  const root = new T.Group(), walls = new Batch(), trim = new Batch();
  const cap = new T.ConeGeometry(1, 1, 4);
  for (const side of [-1, 1]) for (let col = 0; col < 4; ++col) {
    const x = (102 + col * 173) * side, top = col ? 127 + rand() * 85 : -78;
    walls.box(0xd6cec1, x, (top - 610) / 2, 0, 26, top + 610, 28, null, 1.6, (top + 610) / 16);
    trim.box(0xc9c1a9, x, top, 0, 29, 3.5, 31);
    trim.part(cap, col % 2 ? 0x4b6264 : 0xcb4229, x, top + 17, 0, 20, 36, 20, [0, 0.785, 0]);
    for (let y = -450; y < top - 18; y += 2 * DESCENT) {
      walls.box(0xdaced1, x, y, 0, 38, 24, 39, null, 2.3, 2);
      trim.box(0x778453, x, y + 12, 0, 40, 3, 41);
      if (y < (col ? 37 : -168)) walls.box(0xb9ad9a, x, y, -STRIDE, 2 * STRIDE, 14, 17, [0, 1.571, 0], 13, 1);
      if (col === 0 && side < 0) walls.box(0xd2bcaa, 0, y, 0, 207, 14, 17, null, 14, 1);
      if (col === 3) continue;
      walls.box(0xd2c8b4, x + side * 86, y, 0, 173, 15, 17, null, 11, 1);
      for (let j = 0; !distant && j < 5; ++j) {
        const ox = x + side * (31 + j * 26), h = 7 + rand() * 16;
        const sign = j % 2 ? -1 : 1;
        walls.box(0xe4daca, ox, y + sign * (7 + h / 2), 0, 14, h, 13, null, 1, sign * h / 13);
        trim.part(cap, j % 3 ? 0xdf4c27 : 0x485961, ox, y + sign * (13 + h), 0, 11, 13, 11, [sign < 0 ? Math.PI : 0, 0.785, 0]);
      }
    }
  }
  // Steep forested valley under the lattice, fading to glacial blue below.
  for (const side of [-1, 1]) for (let i = 0; i <= 36; i++) {
    for (let j = 0; j < 6; j++) {
      const edge = i === 0 || i === 36, noise = edge ? 0 : rand() * 59;
      const k = trim.vertex({ x: side * (j * 79 + noise * 0.37), y: -490 - i * DESCENT / 18 + j * 61 + noise,
        z: -i * STRIDE / 18 }, j > 1 ? 0x457668 : 0x547c94);
      if (i && j) trim.quad(k - 7, k - 6, k, k - 1);
    }
  }
  walls.build(root, stone); trim.build(root, plain);
  return root;
}

export function city(scene) {
  const rand = random(2617), sky = atmosphere(scene, rand);
  const stone = relief(facade(rand), 'windows', 2.3, .14);
  const plain = relief(texture(256, 256, (c, w, h) => {
    const weather = random(216);
    c.fillStyle = '#fcfaf4'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      c.fillStyle = i % 2 ? '#554b3924' : '#88816b26';
      c.fillRect(weather() * w, weather() * h, weather() * 6, weather() ** 3 * 48);
    }
    c.strokeStyle = '#574f4777'; c.lineWidth = 4; c.strokeRect(0, 0, w, h);
    c.strokeStyle = '#ffffffcc'; c.strokeRect(5, 5, w - 10, h - 10);
  }), 'stone', 1.75, .12);
  stone.color.setHex(0xe0e1e3); plain.color.setHex(0xefe3d3);
  // Share the expensive arch masonry, not a fixed sequence of world chunks.
  const arches = [viaduct(stone, plain, rand), viaduct(stone, plain, rand)];
  const streets = [lattice(stone, plain, rand), lattice(stone, plain, rand)];
  const skyline = viaduct(stone, plain, rand, true), grid = lattice(stone, plain, rand, true);
  const beams = shafts();
  const pool = windowPool(1, 4, () => {
    const root = group(scene), arch = group(root), city = group(root), bays = group(arch);
    const rays = beams.clone();
    arch.add(rays);
    let anchor, span, street;
    function install(parent, source) {
      if (!parent.children.length) for (const piece of source.children) parent.add(piece.clone());
      else parent.children.forEach((m, i) => { m.geometry = source.children[i].geometry; });
    }
    return {
      fill(id) {
        const rng = stream(id, 28717);
        anchor = origin(id * 2);
        span = arches[Math.floor(rng() * 2)];
        street = streets[Math.floor(rng() * 2)];
        const w = 0.67 + rng() * 0.29;
        arch.scale.set(w, 0.84 + rng() * 0.24, w);
        arch.rotation.y = id === 0 ? -0.21 : rng() * 0.73 - 0.365;
        arch.position.set(26 * rng() - 13, id === 0 ? 9 : 7 + rng() * 34, -STRIDE);
      },
      update(id, base, cameraZ) {
        root.position.set(0, anchor.y - base.y, anchor.z - base.z);
        const depth = cameraZ - root.position.z;
        arch.visible = depth + STRIDE > -124 && depth + STRIDE < 830;
        city.visible = depth > -335 && depth < 830;
        rays.visible = depth + STRIDE > 5 && depth + STRIDE < 390;
        install(bays, depth + STRIDE > 415 ? skyline : span);
        install(city, Math.abs(depth) > 355 ? grid : street);
      },
    };
  });
  return (camera, s, time, base) => {
    sky.position.copy(camera.position);
    sky.userData.wind.value = (time % 5000) * 0.0002;
    pool(Math.floor(sector(s) / 2), base, camera.position.z);
  };
}
