import * as T from '../vendor/three.module.min.js';
import { CHUNK, chunk, random, sector, stream, track } from './course.js';
import { Batch } from './geometry.js';
import { field, dataMap } from './materials.js';
import { SUN, mist } from './light.js';

// Each jump sits above a separate horizontal tarn. Bound its downhill shore
// by the landing, not an average slope (there may be a 5 m step-down).
export function basinLevel(c) {
  const end = c.lip + c.gap;
  let low = track(end).y;
  for (let s = end - 8; s <= end + 3; ++s) low = Math.min(low, track(s).y);
  return low - 3.4;
}

// The bed, meniscus and granite moraine share a shoreline. Bake the bank
// into the existing cliff batch; only the two water draws are additional.
export function basin(c, base, cliff, trees, faces) {
  const rand = stream(c.id, 1423), scatter = stream(c.id, 7136), level = basinLevel(c) - base.y;
  const length = base.z - track(c.lip + c.gap).z, width = 33 + rand() * 21;
  const bed = new Batch(), water = new Batch(), count = 64;
  const center = bed.vertex({ x: 0, y: -4, z: -length/2 }, 0x16536c);
  water.vertex({ x: 0, y: 0, z: -length/2 }, 0xffffff, 0);
  const first = cliff.xyz.length / 3, shore = [];
  for (let i = 0; i < count; i++) {
    const a = Math.PI * 2 * i / count, r = .87 + .09 * Math.sin(5*a) + .13 * rand();
    const x = Math.sin(a) * width * r, z = 6 - length/2 + Math.cos(a) * (length/2 + 6) * Math.min(1,r+.07);
    const bank = (.82 + rand()**2*5) * Math.min(1, Math.abs(x)/24);
    if (Math.abs(x) > 8 && scatter() < .78) {
      const size = .65 + scatter()**2 * 2.95, f = .87 + .2*scatter();
      faces.push({ p: { x: x*f, y: level-.28*size, z: z*f-length/2*(1-f) },
        angle: [.21,scatter()*6,.16], scale: [size, size*(.51+scatter()*.6), size*1.18] });
    }
    for (let j = 0; j < 3; ++j) {
      const f = [.51,.84,1][j], stone = rand() < .5;
      const p = { x: x*f, y: [-2.7 - rand(), -.65-rand()*.52, .015][j], z: z*f - length/2*(1-f) };
      bed.vertex(p, j === 0 ? 0x16718a : j === 1 ? (stone ? 0x52baac : 0x298e90) : 0xbde9c1);
      water.vertex({ ...p, y: 0 }, 0xffffff, f);
    }
    for (let j = 0; j < 5; ++j) {
      const f = [1,1.046,1.14,1.22,1.35][j];
      const p = { x: x*f, y: level + [0,.35,bank,bank*.51,-74][j], z: z*f - length/2*(1-f) };
      const color = [0x556978,0xe0d6af,0x6a8659,0x798495,0x434d6a][j], v = [0,.16,.67,1.08,7][j];
      cliff.vertex(p, color, i*.81, v);
      if (!i) shore.push([p,color,count*.81,v]);
      if (j === 2 && Math.abs(x) > 14 && rand() < .76) {
        const h = 2 + rand()*6;
        trees.push({ p: { ...p, y: p.y-.6 }, angle: [0,rand()*6,.06], scale: [h,h,h], color: 0xdbe6dc });
      }
    }
  }
  for (const vertex of shore) cliff.vertex(...vertex);
  for (let i = 0; i < count; ++i) {
    const next = (i+1) % count;
    for (const b of [bed, water]) {
      const k = 1+i*3, n = 1+next*3;
      b.idx.push(center,k,n);
      b.quad(k,k+1,n+1,n); b.quad(k+1,k+2,n+2,n+1);
    }
    for (let j = 0; j < 4; ++j) {
      const k = first+i*5+j, n = k+5;
      cliff.quad(k,k+1,n+1,n);
    }
  }
  return { bed, water, level };
}

// Periodic nearest/second-nearest Voronoi distance plus two independent
// fBM channels. Two warped scrolls animate the refraction network without
// an inner search loop per fragment.
function ripples() {
  const size = 256, cells = 9, rand = random(597);
  const sites = Float32Array.from({ length: 2*cells*cells }, rand);
  const u = field(size,size,13), v = field(size,size,78);
  const data = new Uint8Array(size*size*4);
  for (let i = 0; i < u.length; i++) {
    const x = i%size * cells/size, y = Math.floor(i/size) * cells/size;
    let a = 9, b = 9;
    for (let j = Math.floor(y)-1; j <= y+1; ++j) for (let k = Math.floor(x)-1; k <= x+1; ++k) {
      const idx = 2 * ((j+cells)%cells * cells + (k+cells)%cells);
      const d = (k+sites[idx]-x)**2 + (j+sites[idx+1]-y)**2;
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    data[4*i] = 128 + 124*u[i]; data[4*i+1] = 128 + 124*v[i];
    data[4*i+2] = 255 * Math.max(0,1-8*(Math.sqrt(b)-Math.sqrt(a)))**2;
    data[4*i+3] = 255;
  }
  return dataMap(data,size,size);
}

const vertexShader = `
  uniform mat4 reflected;
  varying vec3 eye, tint;
  varying vec2 bedUV;
  varying vec4 projected;
  varying float shore;
  void main() {
    vec4 p = modelMatrix * vec4(position,1.);
    projected = reflected * p;
    gl_Position = projectionMatrix * viewMatrix * p;
    eye = cameraPosition - p.xyz;
    bedUV = position.xz;
    tint = color;
    shore = uv.x;
  }`;
const common = `
  uniform float clock;
  uniform sampler2D waves;
  uniform vec3 sun;
  varying vec3 eye, tint;
  varying vec2 bedUV;
  varying float shore;
  ${mist}
  void main() {
    vec2 st = bedUV * .087;
    vec3 a = texture2D(waves,st + clock*vec2(.025,.041)).rgb;
    vec3 b = texture2D(waves,st.yx*1.39 + a.rg*.17 - clock*vec2(.053,.023)).rgb;
    vec2 ripple = a.rg + b.gr - 1.;
    vec3 L = mat3(viewMatrix)*sun;
    vec3 viewEye = mat3(viewMatrix)*eye;`;
const output = `
    gl_FragColor = vec4(aerial(rgb,viewEye,L),alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const shallows = common + `
    float net = texture2D(waves,st + b.gr*.129 + clock*vec2(.02,.03)).b;
    float caustic = pow(net+b.b,1.82) * (.25 + a.g);
    vec3 rgb = tint * (.94 + ripple.x*.5) + caustic * vec3(.19,.64,.58);
    float alpha = 1.;` + output;
const mirror = `uniform sampler2D lake;
  uniform float planeY;
  varying vec4 projected;` + common + `
    vec3 N = normalize(vec3(ripple.x*.23,1.,ripple.y*.23));
    vec3 V = normalize(eye);
    float fresnel = pow(1.-clamp(dot(N,V),0.,1.),4.);
    vec2 uv = projected.xy / max(projected.w,.01)*.5 + .5 + ripple*.017;
    float edge = max(abs(uv.x-.5),abs(uv.y-.5));
    float activePlane = 1.-step(.03,abs(cameraPosition.y-eye.y-planeY));
    float weight = activePlane * (1.-smoothstep(.44,.5,edge)) * (1.-smoothstep(67.,109.,length(eye)));
    vec3 sky = mix(vec3(.11,.36,.56), texture2D(lake,uv).rgb,weight);
    float glint = pow(max(0.,dot(reflect(-V,N),sun)),230.);
    float foam = smoothstep(.935,1.02,shore+.033*ripple.x) * (.55+a.b);
    vec3 rgb = mix(vec3(.008,.24,.3), sky*vec3(.67,.91,.98), .81+.19*fresnel)
      + vec3(5.,3.7,1.96)*glint + foam*vec3(.44,.87,.82);
    float alpha = .73+.21*fresnel - .26*smoothstep(.62,.97,shore);` + output;

// Reflect the complete camera basis (including rider roll), then replace
// the near plane with the water plane. Submerged geometry cannot leak in.
const direction = new T.Vector3(), plane = new T.Plane(), clip = new T.Vector4(), corner = new T.Vector4();
export function reflectCamera(camera, reflected, y) {
  reflected.position.copy(camera.position);
  reflected.position.y = 2*y - camera.position.y;
  camera.getWorldDirection(direction); direction.y *= -1;
  reflected.up.set(0,1,0).applyQuaternion(camera.quaternion); reflected.up.y *= -1;
  reflected.lookAt(direction.add(reflected.position));
  reflected.updateMatrixWorld();
  const projection = reflected.projectionMatrix.copy(camera.projectionMatrix);
  plane.setComponents(0,1,0,-y).applyMatrix4(reflected.matrixWorldInverse);
  clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
  corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse);
  clip.multiplyScalar(2 / clip.dot(corner));
  const e = projection.elements;
  e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
  reflected.projectionMatrixInverse.copy(projection).invert();
}

export function tarns(renderer, scene, compact) {
  const target = new T.WebGLRenderTarget(1,1), camera = new T.PerspectiveCamera();
  camera.layers.set(2); // Sky, viaduct, pines, bridge and banks. Never the water itself.
  const uniforms = {
    reflected: { value: new T.Matrix4() }, lake: { value: target.texture }, planeY: { value: -10000 },
    sun: { value: SUN }, waves: { value: ripples() }, clock: { value: 0 },
  };
  const bed = new T.ShaderMaterial({ vertexColors: true, vertexShader, uniforms, fragmentShader: shallows });
  const water = new T.ShaderMaterial({ vertexColors: true, vertexShader, uniforms, fragmentShader: mirror,
    transparent: true, depthWrite: false });
  const lastPosition = new T.Vector3();
  let lastId, lastBase, level, skip = 0;
  return {
    bed, water, target,
    resize(w,h) {
      const scale = Math.min(.38,(compact ? 180 : 384) / Math.max(w,h));
      target.setSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
      skip = 0;
    },
    render(view,s,time,base,quality) {
      uniforms.clock.value = time % 1000; // all scroll rates wrap on this period
      const c = chunk(sector(s)), id = s > c.lip + c.gap + 8 ? c.id+1 : c.id;
      if (lastId !== id || lastBase !== base.z) {
        level = basinLevel(chunk(id)) - base.y;
        lastId = id; lastBase = base.z; skip = 0;
      }
      if (view.position.y <= level || id*CHUNK - s > 69) {
        uniforms.planeY.value = -10000; skip = 0; return;
      }
      // Reproject through the last mirror matrix between refreshes, never
      // through the current eye. Refresh after cuts, seeks and origin shifts.
      if (skip-- > 0 && lastPosition.distanceToSquared(view.position) < 16) return;
      lastPosition.copy(view.position);
      skip = compact ? 4 : quality < .8 ? 2 : 1;
      reflectCamera(view,camera,level);
      uniforms.reflected.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      uniforms.planeY.value = level;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
    },
    dispose() { target.dispose(); bed.dispose(); water.dispose(); uniforms.waves.value.dispose(); },
  };
}
