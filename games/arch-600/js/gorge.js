import * as T from '../vendor/three.module.min.js';
import { clamp, ease, mix } from './race.js';
import { random, texture, V } from './shapes.js';

const rand = random(3212);
const grid = Float32Array.from({ length: 65536 }, rand);
function noise(x, z) {
  const a = Math.floor(x), b = Math.floor(z), u = ease(x - a), v = ease(z - b);
  const i = (a + b * 256) & 65535;
  return mix(mix(grid[i], grid[(i + 1) & 65535], u), mix(grid[(i + 256) & 65535], grid[(i + 257) & 65535], u), v);
}
function fbm(x, z) {
  return noise(x, z) * .52 + noise(x * 2.1, z * 2.1) * .26 + noise(x * 4.3, z * 4.3) * .14 + noise(x * 9.2, z * 9.2) * .08;
}
function atmosphere(scene) {
  const map = texture(1024, 512, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = fbm(x / 70, y / 94), detail = fbm(x / 11, y / 15);
      const cloud = ease((n + detail * .27 - .56) * 7);
      const i = 4 * (x + y * w);
      img.data[i] = 255 * cloud;
      img.data[i + 1] = 255 * ease((n + detail * .27 - .62) * 5);
      img.data[i + 2] = 0; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
  map.colorSpace = T.NoColorSpace;
  const sky = new T.Mesh(new T.SphereGeometry(2360, 48, 28), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { clouds: { value: map }, t: { value: 0 } },
    vertexShader: `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D clouds; uniform float t; varying vec3 ray;
      void main(){
        vec3 d=normalize(ray); float y=max(0.,d.y);
        vec3 sun=normalize(vec3(-.83,.58,-.68)); float s=max(0.,dot(d,sun));
        vec3 sky=mix(vec3(.74,.88,.95),vec3(.035,.34,.72),smoothstep(0.,.59,y));
        vec2 uv=d.xz/(y+.065)*vec2(.077,.14)+vec2(t*.00034,0.);
        vec2 c=texture2D(clouds,uv).rg;
        vec3 vapor=mix(vec3(1.,.97,.88),vec3(.68,.80,.91),c.g);
        sky=mix(sky,vapor,c.r*smoothstep(.005,.14,y)*(1.-.58*y));
        sky+=vec3(1.,.73,.42)*(.18*pow(s,6.)+.6*pow(s,60.)+2.*pow(s,1350.));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = 3;
  scene.add(sky);
  return t => { sky.material.uniforms.t.value = t; };
}

const river = x => 31 * Math.sin(x * .014) + 9 * Math.sin(x * .036) - 6 * Math.cos(x * .064);
const bank = x => 7 + 4 * noise(x * .025, 13) + 2 * noise(x * .18, 7);
const creek = z => 7 * Math.sin((z - 156) * .073) + 1.7 * Math.sin((z - 156) * .155);
const widthAt = z => 3.6 + noise(z * .07, 89) * 2.8;
export const onRiver = (x, z) => Math.abs(z - river(x)) <= bank(x) ||
  (z >= 0 && z <= 166 && Math.abs(x - creek(z)) <= widthAt(z));
// The span crosses a deep cut. Keep the rock floor and shoreline clear all
// the way down, including at the launch platform and the last few bars.
const channel = (x, z) => ease(1 - (Math.abs(x) - 13 - 6 * noise(z * .06, 42)) / 45) * ease((204 - Math.abs(z)) / 38);
function ground(x, z) {
  const d = Math.abs(z - river(x)) - bank(x);
  const w = fbm(.017 * x, .012 * z) - .5;
  const ridge = d + w * 60;
  const bluff = 88 * ease((ridge - 91) / 92);
  const foothill = Math.max(0, (d - 5) * .57);
  const main = Math.min(foothill, 111) + bluff + ease(d / 35) * (w * 39 + (noise(x * .19, z * .11) - .5) * 7);
  const mountain = ease((Math.hypot(x, z) - 280) / 500) * (12 + fbm(x / 280, z / 207) ** 2 * 345);
  // Keep a deep, unbroken channel all the way through the far mountains.
  const y = Math.max(Math.min(1.4, d * .38), main + mountain * ease(d / 205));
  return y * (1 - channel(x, z));
}
function mesh(scene, xyz, colors, indices, map = null) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  if (map) {
    const uv = [];
    for (let i = 0; i < xyz.length; i += 3) uv.push(xyz[i] / 137, (xyz[i + 1] * .83 + xyz[i + 2] * .27) / 131);
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  }
  scene.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, map, side: T.DoubleSide })));
}
function hills(scene, rng) {
  const xyz = [], colors = [], indices = [], axis = [0];
  for (let n = 0; n < 1520;) { n += 2.85 + Math.max(n - 227, 0) * .075; axis.unshift(-n); axis.push(n); }
  const width = axis.length;
  const green = new T.Color(0x275846), sunny = new T.Color(0x91a74c), stone = new T.Color(0xc6ac88);
  for (const d of axis) for (const x of axis) {
    const z = d + river(x), y = ground(x, z), i = xyz.length / 3;
    xyz.push(x, Math.abs(d) < bank(x) ? -1 : y, z);
    const dx = (ground(x - 3, z) - y) / 3, dz = (ground(x, z - 3) - y) / 3;
    const light = clamp((dx * .71 + dz * .51 + .45) / Math.hypot(dx, dz, 1));
    const cliff = ease((Math.abs(d) - 100) / 28) * ease((194 - Math.abs(d)) / 36) * ease((Math.hypot(dx, dz) - 1.18) * 1.1);
    const color = green.clone().lerp(sunny, .08 + noise(x * .049, z * .047) * .48).lerp(stone, cliff * .77);
    if (Math.abs(d) < bank(x) + 5 || channel(x, z) > .98) color.copy(stone);
    if (y > 209) color.lerp(new T.Color(0x455d68), .84);
    color.multiplyScalar((.19 + 1.12 * light) * (.45 + rng() * .48));
    colors.push(color.r, color.g, color.b);
    if (i % width && i >= width) indices.push(i - 1, i, i - width, i - width, i - width - 1, i - 1);
  }
  const grain = texture(512, 512, (ctx, w, h) => {
    const data = ctx.createImageData(w, h), grainNoise = random(435);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const lit = fbm(x / 12, y / 17) * .95 + grainNoise() * .2 + .2;
      const i = 4 * (x + y * w);
      data.data[i] = 248 * lit; data.data[i + 1] = 263 * lit; data.data[i + 2] = 247 * lit; data.data[i + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
  });
  grain.colorSpace = T.NoColorSpace;
  mesh(scene, xyz, colors, indices, grain);
}

// Faceted evergreen crowns, clustered broadleaf forest and the exposed edges
// of the escarpment. Bake the lit and shaded sides in one static vertex buffer.
function forest(scene, rng, compact) {
  const patches = Array.from({ length: 16 }, () => [[], [], []]);
  const palette = [0x155340, 0x276443, 0x507e42, 0x699038, 0x86a438, 0x2a6939, 0x225641].map(n => new T.Color(n));
  const rock = new T.Color(0x9a8c74), shadow = new T.Color(0x0b2c2a);
  function crown(x, y, z, w, h, c, conifer) {
    const [xyz, colors, indices] = patches[clamp(Math.floor(x / 214) + 2, 0, 3) + clamp(Math.floor(z / 150) + 2, 0, 3) * 4];
    const idx = xyz.length / 3, turns = 5, angle = rng() * 2;
    xyz.push(x - .17 * w, y + h, z - .1 * w, x, y - w * 2.32, z);
    colors.push(c.r * 1.86, c.g * 1.76, c.b * 1.24, shadow.r, shadow.g, shadow.b);
    for (let j = 0; j < turns; j++) {
      const a = angle + j * 6.2832 / turns, cos = Math.cos(a), sin = Math.sin(a);
      const lit = clamp(.48 - .38 * cos - .34 * sin, .09, 1.13);
      xyz.push(x + cos * w, y + h * (conifer ? .08 : .64) + (rng() - .5) * w * .39, z + sin * w);
      colors.push(c.r * lit, c.g * lit, c.b * lit);
      const l = idx + 2 + j, r = idx + 2 + (j + 1) % turns;
      indices.push(idx, l, r, idx + 1, r, l);
    }
  }
  for (let i = 0; i < (compact ? 12500 : 23500); i++) {
    const x = (rng() - .5) * 790, z = (rng() - .5) * 560, d = Math.abs(z - river(x)) - bank(x);
    if (d < 4 || channel(x, z) > .98) continue;
    const y = ground(x, z), n = noise(x * .047, z * .046);
    const cliff = d > 105 && d < 167 && n < .34;
    const size = (2.2 + rng() * 3.9) * (compact ? 1.18 : 1);
    if (cliff) crown(x, y - 5, z, size * .92, 6 + rng() * 7, rock.clone().multiplyScalar(.25 + rng() * .44), false);
    else {
      const c = palette[Math.floor(rng() * palette.length)].clone();
      const bridgeShade = Math.abs(x - 48) < 14 && Math.abs(z) < 163;
      c.multiplyScalar((bridgeShade ? .4 : .48 + .88 * n) * (z < -30 ? .69 : 1));
      const pine = rng() < .21;
      crown(x, y, z, size * (pine ? .65 : 1), size * (pine ? 2.12 : 1.18), c, pine);
    }
  }
  for (let i = 0; i < 1150; i++) {
    const x = (rng() - .5) * 670;
    crown(x, -.35, river(x) + (rng() > .5 ? 1 : -1) * (bank(x) + rng() * 5 - 1.5), 1 + rng() * 2, 1 + rng() * 2, rock, false);
  }
  // Smaller tree patches allow normal frustum culling in first person.
  for (const patch of patches) mesh(scene, ...patch);
}
function water(scene, rng) {
  const xyz = [], colors = [], indices = [];
  const turquoise = new T.Color(0x38b7b6), deep = new T.Color(0x155b70), foam = new T.Color(0xf1ffed);
  for (let x = -660; x <= 660; x += 1.5) {
    const z = river(x), w = bank(x);
    for (let j = -4; j <= 4; j++) {
      const i = xyz.length / 3, t = Math.abs(j) / 4;
      xyz.push(x, .4, z + w * j * .29);
      const c = deep.clone().lerp(turquoise, noise(x * .025, 0) + .2 * t);
      const rapid = noise(x * .11, j * .26) > .72;
      c.lerp(foam, t === 1 || (rapid && rng() < .48) ? rng() : rng() * .07);
      colors.push(c.r, c.g, c.b);
      if (j > -4 && i >= 9) indices.push(i, i - 1, i - 9, i - 9, i - 1, i - 10);
    }
  }
  // Narrow, broken water below the approach flows into the main river.
  for (let z = 0; z <= 166; z++) {
    const x = creek(z), w = widthAt(z);
    for (let j = -3; j <= 3; j++) {
      const i = xyz.length / 3;
      xyz.push(x + w * j / 3, .41, z);
      const c = deep.clone().lerp(turquoise, noise(j * .3, z * .12));
      c.lerp(foam, (Math.abs(j) === 3 || rng() < .07) ? rng() : 0);
      colors.push(c.r, c.g, c.b);
      if (j > -3 && z) indices.push(i, i - 1, i - 7, i - 7, i - 1, i - 8);
    }
  }
  mesh(scene, xyz, colors, indices);
}
export function gorge(scene, compact) {
  scene.fog = new T.FogExp2(0xafd3e9, .00162);
  const rng = random(5601), sky = atmosphere(scene);
  hills(scene, rng); forest(scene, rng, compact); water(scene, rng);
  return sky;
}
