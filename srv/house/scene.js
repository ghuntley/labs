import * as T from './vendor/three.js';
import { MeshoptDecoder } from './vendor/meshopt.js';
import { landscape } from './landscape.js';

// The building is a single, untransformed glTF mesh. Each primitive has
// tightly packed attributes and an EXT_meshopt_compression buffer per stream.
async function unpack(bytes) {
  await MeshoptDecoder.ready;
  const size = new DataView(bytes).getUint32(12, true);
  const file = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size)));
  function attribute(index, width, Type) {
    const a = file.accessors[index];
    const view = file.bufferViews[a.bufferView];
    const e = view.extensions.EXT_meshopt_compression;
    const data = new Uint8Array(view.byteLength);
    const src = new Uint8Array(bytes, 28 + size + e.byteOffset, e.byteLength);
    MeshoptDecoder.decodeGltfBuffer(data, e.count, e.byteStride, src, e.mode);
    return new T.BufferAttribute(new Type(data.buffer), width, !!a.normalized);
  }
  return file.meshes[0].primitives.map(({ attributes: a, indices, material }) => {
    const geometry = new T.BufferGeometry();
    geometry.setIndex(attribute(indices, 1, Uint16Array));
    geometry.setAttribute('position', attribute(a.POSITION, 3, Float32Array));
    geometry.setAttribute('normal', attribute(a.NORMAL, 3, Float32Array));
    geometry.setAttribute('uv', attribute(a.TEXCOORD_0, 2, Uint16Array));
    geometry.setAttribute('baked', attribute(a.COLOR_0, 4, Uint8Array));
    return [file.materials[material].name, geometry];
  });
}

// Linear sky and a soft, broken strip of reflected glazing. The actual sun
// is a separate light, so there is only one set of window shadows.
function environment(renderer) {
  const data = new Float32Array(256 * 128 * 4);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 256; x++) {
      const h = y / 128;
      const panel = h > .41 && h < .69 && x % 47 > 3 && x % 97 < 69;
      const sky = h < .5 ? [.22, .18, .14] : [.88, 1, 1.19];
      const gain = panel ? 2.6 : .46 + .3 * Math.sin(x * .098);
      data.set([...sky.map(c => c * gain), 1], 4 * (y * 256 + x));
    }
  }
  const hdr = new T.DataTexture(data, 256, 128, T.RGBAFormat, T.FloatType);
  hdr.mapping = T.EquirectangularReflectionMapping;
  hdr.needsUpdate = true;
  const generator = new T.PMREMGenerator(renderer);
  const map = generator.fromEquirectangular(hdr).texture;
  hdr.dispose();
  generator.dispose();
  return map;
}

// Tint, roughness, finish, metalness. Finishes share a shader program.
const palette = {
  Plaster:   [0xe5dece, .87], Chalk: [0xeaddc8, .78],
  Porcelain: [0xeee9e0, .23], Stone: [0xc7b49a, .43, 1],
  Concrete:  [0xa99f93, .76, 1], Tile: [0xc3b6a1, .56, 2],
  Floor:     [0xc59161, .49, 3], Boards: [0xbb8b60, .49, 4],
  Soffit:    [0xb48051, .59, 5], Oak: [0xbc8b5e, .51, 6],
  Walnut:    [0x815434, .4, 6], Seam: [0x535650, .43, 7, .42],
  Wool:      [0xd6c8b4, .96, 8], Linen: [0xece2cc, .9, 8],
  Sage:      [0x828775, .85, 8], Rug: [0xcebaa0, .96, 9],
  Frame:     [0x343331, .36, 0, .54], Iron: [0x272724, .54, 0, .4],
  Steel:     [0xb2aea3, .24, 0, .86], Brass: [0xd29756, .39, 0, .75],
  Clay:      [0xa85835, .71], Leather: [0x9c5634, .55, 8],
  Paper:     [0xe5d9c1, .84], Moss: [0x444d35, .76, 8],
  Leaf:      [0x637149, .67], Ochre: [0xde9234, .67], Glow: [0xffe7c1, .41],
};

const surfaceShader = `
  vec3 p = localPoint;
  vec3 axis = abs(localNormal);
  vec2 st = axis.y > 0.7 ? p.xz : vec2(axis.z > 0.7 ? p.x : p.z, p.y);
  float fleck = texture2D(mineral, st * 0.71).r - 0.75;
  float finish = treatment;
  // The continuous ground slab changes finish at the thresholds.
  if (finish == 3.) {
    if (p.x < -0.155) finish = 1.;
    else if ((p.x < 1.835 && p.z > 0.21) || (p.x < 3.86 && p.z > 1.97) ||
      (p.x < 3.54 && p.z < -1.716)) finish = 2.;
    else if ((p.x > 3.86 && p.x < 9.02 && p.z > -0.526) ||
      (p.x > 3.54 && p.z < -1.716)) finish = 8.;
    if (finish != 3.) diffuseColor.rgb = vec3(.5,.439,.358);
    if (finish == 1.) diffuseColor.rgb = vec3(.35,.333,.30);
  }
  float detail = 1. + fleck * 0.32;
  if (finish == 1. || finish == 2.) {
    detail += fleck * .98 + .58 * (texture2D(mineral, st * .18).g - .75);
    if (finish == 2.) {
      vec2 f = st / .77;
      vec2 seam = smoothstep(vec2(0.), fwidth(f) + .002, abs(fract(f) - .5));
      detail *= .8 + .2 * seam.x * seam.y;
    }
  } else if (finish >= 3. && finish <= 6.) {
    vec2 g = st;
    if (finish == 5.) g = vec2(p.x, p.z * 1.08);
    if (finish == 6. && axis.y < .7) g = st.yx;
    float variation = 0.;
    if (finish != 6.) {
      float line = g.y / (finish == 5. ? .131 : .194);
      float row = floor(line);
      float lengthwise = (g.x + sin(row * 34.1) * 2.78) * .407;
      variation = fract(sin(row * 5.373 + floor(lengthwise)) * 435.27) - .5;
      float seam = abs(fract(line + .5) - .5);
      float width = max(fwidth(line), .006);
      float gap = finish == 5. ? .027 : .009;
      detail *= 1. - .67 * (1. - smoothstep(0., width + gap, seam)) * min(1., gap * 2. / width);
      detail *= 1. - .28 * (1. - smoothstep(.0, .0016, abs(fract(lengthwise + .5) - .5)));
      g += vec2(sin(row * 48.), row * .613);
    }
    float wood = texture2D(grain, g / vec2(2.75,1.41)).r;
    detail *= max(.17, 1. + (wood - .72) * 1.64 + variation * .27);
    diffuseColor.b *= clamp(detail,.67,1.23);
  } else if (finish == 7.) {
    float ridge = st.x * 3.6;
    float width = max(fwidth(ridge), .026);
    float highlight = 1. - smoothstep(.0,width,abs(fract(ridge) - .49));
    float shadow = 1. - smoothstep(.0,width,abs(fract(ridge) - .57));
    detail *= 1. + (.86 * highlight - .66 * shadow) * .026 / width;
  } else if (finish >= 8.) {
    detail += (texture2D(mineral, st * 3.).g - .75) * 1.18;
    if (finish == 9.) {
      vec2 rim = abs(p.xz - vec2(16.397,2.859));
      float hem = min(1.485-rim.x, 1.93-rim.y);
      detail *= 1. - .37 * (1. - smoothstep(.001, .006, abs(hem - .093)));
      detail *= .96 + .04 * sin(st.y * 357.);
    }
  }
  diffuseColor.rgb *= max(detail, .14);
`;

function materials(textures, evening) {
  const varyings = `varying vec3 localPoint, localNormal, vertexLight; varying vec2 chart;\n`;
  const uniforms = { evening, ...Object.fromEntries(Object.entries(textures).map(([k, value]) => [k, { value }])) };
  return name => {
    if (name === 'Glass') {
      const glass = new T.MeshStandardMaterial({ color: 0xa4c8cb, metalness: .67, roughness: .095,
        transparent: true, opacity: .105, depthWrite: false, side: T.DoubleSide });
      glass.forceSinglePass = true;
      glass.onBeforeCompile = s => {
        s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
          diffuseColor.a += .31 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 4.);
          #include <opaque_fragment>`);
      };
      return glass;
    }
    const [color, roughness, finish = 0, metalness = 0] = palette[name];
    // Bias edge-on returns behind the continuous face of each plaster wall.
    const material = new T.MeshStandardMaterial({
      color, roughness, metalness, side: T.DoubleSide,
      polygonOffset: name === 'Plaster', polygonOffsetFactor: .72, polygonOffsetUnits: 1,
    });
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms, { treatment: { value: finish }, bulb: { value: Number(name === 'Glow') } });
      s.vertexShader = varyings + 'attribute vec4 baked;\n' + s.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        localPoint = position; localNormal = normal;
        chart = uv; vertexLight = baked.rgb;`);
      // R: incident sky and sun bounce. G: radiance from each actual lamp.
      // B: local visibility. Small curved pieces use the same bake at vertices.
      s.fragmentShader = varyings + `uniform float treatment, evening, bulb;
        uniform sampler2D lightAtlas, mineral, grain;\n` + s.fragmentShader
        .replace('#include <map_fragment>', surfaceShader)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor - fleck * .37, .08, 1.);`)
        .replace('#include <lights_fragment_end>', `
          vec3 bake = chart.x == 0. ? vertexLight : texture2D(lightAtlas,chart).rgb;
          vec3 energy = bake * bake * vec3(1.6,3.,1.);
          float ao = pow(energy.b, 1.65);
          float sky = energy.r * 1.47 + ao * .176;
          irradiance *= sky;
          iblIrradiance *= sky * .39;
          radiance *= (.15 + .72 * ao);
          vec3 lamp = vec3(1.,.54,.238);
          irradiance += lamp * (energy.g * 2.26 + ao * .31) * evening;
          totalEmissiveRadiance += bulb * lamp * (.49 + evening * 4.);
          #include <lights_fragment_end>`);
    };
    return material;
  };
}

export async function createScene(canvas, progress) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.AgXToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(62, 1, .035, 320);
  const sun = new T.DirectionalLight(0xffedce);
  sun.position.set(27, 33.5, 50);
  sun.castShadow = true;
  const compact = matchMedia('(pointer:coarse)').matches;
  const width = compact ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(width, width / 2);
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 16, bottom: -8, near: 28, far: 105 });
  sun.shadow.bias = -.000044;
  sun.shadow.normalBias = .013;
  const sky = new T.HemisphereLight(0xfffaff, 0xe3c6ab);
  scene.add(sun, sky);
  const loader = new T.TextureLoader();
  const model = new T.FileLoader().setResponseType('arraybuffer').loadAsync('house.glb', e => {
    if (e.lengthComputable) progress(e.loaded / e.total * 70);
  }).then(unpack);
  const [parts, lightAtlas, grain, mineral, grove, grass] = await Promise.all([model,
    ...['light', 'grain', 'mineral', 'grove', 'grass'].map(name => loader.loadAsync(`${name}.webp`))]);
  progress(81);
  lightAtlas.flipY = false;
  lightAtlas.minFilter = T.LinearFilter;
  lightAtlas.generateMipmaps = false;
  for (const texture of [grain, mineral]) {
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
  }
  scene.environment = environment(renderer);
  const evening = { value: 0 };
  const material = materials({ lightAtlas, grain, mineral }, evening);
  const building = parts.map(([name, geometry]) => {
    const mesh = new T.Mesh(geometry, material(name));
    mesh.castShadow = mesh.receiveShadow = name !== 'Glass' && name !== 'Glow';
    scene.add(mesh);
    return mesh;
  });
  const outdoors = landscape(scene, { grove, grass, mineral }, evening);
  function light(dusk) {
    evening.value = dusk ? 1 : 0;
    sun.intensity = dusk ? .09 : 6.48;
    sky.intensity = dusk ? .35 : 2.08;
    sky.color.set(dusk ? 0x87b6ff : 0xf2f7ff);
    sky.groundColor.set(dusk ? 0xffac71 : 0xe8d3bf);
    scene.environmentIntensity = dusk ? .16 : .62;
    renderer.toneMappingExposure = dusk ? 1.16 : 1.48;
    outdoors(dusk);
  }
  light(false);
  progress(90);
  await renderer.compileAsync(scene, camera);
  const ray = new T.Raycaster();
  function pick(x, y) {
    ray.setFromCamera({ x: 2 * x / innerWidth - 1, y: 1 - 2 * y / innerHeight }, camera);
    const first = ray.intersectObjects(building, false)[0];
    if (!first && ray.ray.direction.y < 0) {
      return ray.ray.at((-.15 - camera.position.y) / ray.ray.direction.y, new T.Vector3());
    }
    return first && first.face.normal.y > .65 ? first.point : null;
  }
  return { renderer, scene, camera, light, pick, compact };
}
