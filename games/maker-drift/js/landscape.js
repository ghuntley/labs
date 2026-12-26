import * as T from '../../skyspine/vendor/three.module.min.js';
import { clamp, CONTACT, height, random, rocks, TAU, WALL } from './desert.js';

// Nested grids, from contact detail to the horizon. The camera can sit
// behind the Shield Wall in high view, so keep a full-detail apron too.
const CELL = 1.5, HALF = 64, LEVELS = 5, SNAP = CELL * 2 ** (LEVELS - 1);
const APRON = WALL + 64, SKIRT = 144, EXTENT = APRON + SKIRT;
export const FAR = HALF * SNAP + 320;

// Tileable value noise at three scales plus raw grain. One shared, mipmapped
// fetch replaces a stack of hashes in the sand, rock, shell and spray shaders.
function grain() {
  const rand = random(791), n = 512, data = new Uint8Array(n * n * 4);
  for (let i = 0; i < data.length; i += 4) data[i] = rand() * 256;
  const at = (x, y) => data[4 * ((y & 511) * n + (x & 511))];
  for (let c = 1; c <= 3; c++) {
    const k = 1 << (c * 2);
    for (let j = 0; j < n; j++) {
      const y = j & -k, v = (j - y) / k, b = v * v * (3 - 2 * v);
      for (let i = 0; i < n; i++) {
        const x = i & -k, u = (i - x) / k, a = u * u * (3 - 2 * u);
        data[(j * n + i) * 4 + c] = (at(x, y) * (1 - a) + at(x + k, y) * a) * (1 - b) +
          (at(x, y + k) * (1 - a) + at(x + k, y + k) * a) * b;
      }
    }
  }
  const map = new T.DataTexture(data, n, n);
  map.minFilter = T.LinearMipMapLinearFilter; map.magFilter = T.LinearFilter;
  map.generateMipmaps = true; map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

// The palette is authored in display space throughout, down to the fog.
export const atmosphere = `
uniform sampler2D grit;
uniform vec3 sun;
uniform float time, poster;
float sat(float v){return clamp(v,0.,1.);}
float fbm(vec4 v){return dot(v,vec4(.065,.135,.28,.52));}
float film(){return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;}
vec3 horizon(float warmth){
  return vec3(1.036,.708,.412)+vec3(.37,.35,.25)*pow(warmth,5.);
}
vec3 mist(vec3 col,vec3 p){
  vec3 dir=p-cameraPosition;
  float d=length(dir), warmth=max(0.,dot(dir/d,sun));
  float dust=1.-exp(-max(d-9.,0.)*(.00215+.0055*poster)*(.68+.38*sat(1.-p.y*.025)));
  vec3 air=mix(vec3(.945,.605,.372),vec3(1.04,.84,.535),pow(warmth,5.));
  vec3 lit=mix(col,air,dust)+vec3(.23,.094,.024)*pow(warmth,14.)*smoothstep(8.,185.,d);
  return mix(lit,horizon(warmth),smoothstep(640.,1100.,d))+film()*.021;
}`;
export function lighting() {
  return { grit: { value: grain() }, sun: { value: new T.Vector3(-0.45, 0.36, -1).normalize() },
    time: { value: 0 }, poster: { value: 0 }, gust: { value: 0 } };
}

function sky(scene, uniforms) {
  const material = new T.ShaderMaterial({ uniforms, side: T.BackSide, depthWrite: false,
    vertexShader: `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
    fragmentShader: `${atmosphere}
    varying vec3 ray;
    uniform float gust;
    float moon(vec3 r, vec3 center, float rad){
      vec3 delta=(r-normalize(center))/rad;
      float d=length(delta);
      float n=fbm(texture2D(grit,delta.xy*.24));
      return (1.-smoothstep(.975,1.005,d))*(.43+.65*sqrt(max(0.,1.-d*d))-.44*delta.x)*(.6+.45*n);
    }
    void main(){
      vec3 r=normalize(ray);
      float a=length(r-sun), h=max(0.,r.y), s=mix(.05,.068,poster);
      float glow=exp(-a*3.2);
      vec3 color=mix(vec3(1.,.699,.39),vec3(.83,.423,.207),smoothstep(-.09,.4,h));
      color=mix(color,vec3(.123,.157,.204),smoothstep(.041,.66,h));
      color+=vec3(.15,.232,.232)*moon(r,vec3(.511,.276,-1.),.062);
      color+=vec3(.28,.311,.252)*moon(r,vec3(.395,.329,-1.),.019);
      vec2 uv=r.xz/(h+.14)*vec2(.081,.207);
      float cloud=fbm(texture2D(grit,uv+time*.0019))+fbm(texture2D(grit,uv*.44+time*.0008))*.65;
      color+=vec3(.19,.187,.137)*(smoothstep(.63,1.21,cloud)-.27)*(.65+gust)*smoothstep(.0,.26,h);
      color+=vec3(.33,.34,.205)*glow+vec3(.4,.34,.22)*exp(-abs(a-s)*8.);
      color+=vec3(.44,.48,.52)*(1.-smoothstep(s-.001,s+.002,a));
      color+=vec3(.28,.21,.174)*(1.-smoothstep(-.06,.125,h));
      color=mix(horizon(max(0.,dot(r,sun))),color,smoothstep(.025,.135,h));
      gl_FragColor=vec4(color+film()*.021,1.);
    }` });
  const dome = new T.Mesh(new T.SphereGeometry(FAR - 64, 36, 18), material);
  dome.frustumCulled = false; dome.renderOrder = 9;
  scene.add(dome);
}

const vertex = `
varying vec3 pos, norm;
varying float shade;
uniform float time, poster;
#ifdef DUNES
uniform sampler2D terrain;
#endif
void main(){
  #ifdef DUNES
  // Snap all levels together. Across each transition, odd vertices slide
  // onto their coarse neighbours *before* the grid advances. The two
  // levels then share identical world positions, even on a diagonal seam.
  float cell=position.y;
  vec2 origin=floor(cameraPosition.xz/${SNAP}.+.5)*${SNAP}.;
  vec2 grid=position.xz;
  vec2 offset=abs(grid+(origin-cameraPosition.xz)/cell);
  float morph=cell<${SNAP}. ? smoothstep(38.,54.,max(offset.x,offset.y)) : 0.;
  pos.xz=origin+(grid-mod(grid,2.)*morph)*cell;
  // Stretch only the unplayable skirt out to infinity. All ridable
  // contacts sample the same fixed 1.5 m lattice as the baked heightfield.
  vec2 extra=max(abs(pos.xz)-${APRON}.,vec2(0.));
  vec2 scale=${SKIRT}./(${SKIRT}.+extra);
  vec2 sampleAt=pos.xz-sign(pos.xz)*extra*(1.-scale);
  vec4 field=texture2D(terrain,.5+sampleAt/${2 * EXTENT + CELL});
  pos.y=field.r*32.-16.;
  vec2 slope=(field.gb-.5)*4.*scale*scale;
  norm=normalize(vec3(slope.x,1.,slope.y)); shade=field.a;
  #else
  pos=position;
  #endif
  pos.y-=poster*max(0.,pos.y)*.66*smoothstep(70.,160.,length(pos.xz));
  vec4 view=viewMatrix*vec4(pos,1.);
  // Refraction is confined to the far horizon; it never moves contacts.
  view.y+=smoothstep(158.,620.,-view.z)*.45*sin(view.x*1.65+pos.y*2.+time*3.1);
  gl_Position=projectionMatrix*view;
}`;
const sand = `${atmosphere}
varying vec3 pos, norm;
varying float shade;
uniform float gust;
void main(){
  vec3 V=cameraPosition-pos;
  float d=length(V); V/=d;
  vec2 p=pos.xz;
  vec4 warp=texture2D(grit,p*.032);
  vec4 fine=texture2D(grit,p*.139);
  float spin=dot(p,vec2(4.7,13.8)) + 4.8*warp.a+2.1*warp.b+2.09*fine.a+.94*fine.b;
  float fade=1.-smoothstep(.45,3.4,fwidth(spin));
  float ripple=(sin(spin)+.45*sin(2.*spin+.4))*fade;
  vec3 n=normalize(norm+vec3(.048*ripple,0.,.114*ripple)+.055*(fine.grb-.5));
  float ndl=dot(n,sun), diff=smoothstep(-.136,.61,ndl);
  float light=diff*(.46+.54*shade);
  vec3 shadow=mix(vec3(.324,.128,.098),vec3(.694,.289,.134),smoothstep(-.32,.26,ndl));
  vec3 color=mix(shadow,vec3(1.029,.747,.416),light);
  color+=.116*(warp.a-.5)+.081*(warp.b-.5)+.048*(fine.g-.5)+.023*ripple;
  float fres=pow(1.-sat(dot(n,V)),3.);
  float glint=pow(sat(dot(normalize(V+sun),n)),16.);
  color+=vec3(1.,.81,.46)*shade*(.32*glint*(.55+fres)+.1*fres);
  float flake=texture2D(grit,p*.054+vec2(.0,.011*sin(time*2.3+p.y))).r;
  color+=vec3(1.,.87,.47)*3.*smoothstep(.932,1.,flake)*smoothstep(.45,.8,warp.a);
  float wall=${WALL}.-length(p);
  float edge=(1.-smoothstep(0.,42.,abs(wall)))*(1.-poster);
  float pulse=.5+.5*cos(wall*.95-time*3.6)*(1.-smoothstep(1.,4.,fwidth(wall)));
  color=mix(color,vec3(1.07,.267,.036),edge*(.29+.48*pulse));
  color+=vec3(1.,.63,.18)*edge*(1.-smoothstep(.5,2.2,abs(wall-${CONTACT})));
  float scud=fbm(texture2D(grit,p*vec2(.004,.029)-time*.015));
  color=mix(color,vec3(1.,.755,.437),(.12+gust*.42)*smoothstep(.51,.86,scud));
  gl_FragColor=vec4(mist(color,pos),1.);
}`;

// One RGBA8 vertex fetch: elevation, surface gradient and soft shadow. Bake
// once at load, not per tile or frame. No float texture extensions needed.
function heightfield() {
  const width = 2 * EXTENT / CELL + 1;
  const y = new Float32Array(width * width), data = new Uint8Array(y.length * 4);
  for (let v = 0; v < width; v++) for (let u = 0; u < width; u++) {
    y[v * width + u] = height(u * CELL - EXTENT, v * CELL - EXTENT);
  }
  for (let v = 0; v < width; v++) for (let u = 0; u < width; u++) {
    const i = v * width + u;
    let shade = 1;
    for (let j = 2; j < 46 && j <= v && u >= j * .45 && shade > 0; j += 2) {
      const rise = y[i - j * width - Math.round(.45 * j)] - y[i];
      shade = Math.min(shade, .5 - (rise - j * .45) / (.62 + .09 * j));
    }
    data[i * 4] = Math.round((y[i] + 16) * 255 / 32);
    const dx = u && u < width - 1 ? y[i - 1] - y[i + 1] : 0;
    const dz = v && v < width - 1 ? y[i - width] - y[i + width] : 0;
    data[i * 4 + 1] = Math.round(255 * clamp(.5 + dx / (8 * CELL)));
    data[i * 4 + 2] = Math.round(255 * clamp(.5 + dz / (8 * CELL)));
    data[i * 4 + 3] = 255 * clamp(shade);
  }
  // Stamp only the shadow footprint of each outcrop.
  for (const rock of rocks) {
    for (let v = Math.ceil((rock.z + EXTENT) / CELL); v * CELL - EXTENT < rock.z + rock.h * 1.45; v++) {
      const dz = v * CELL - EXTENT - rock.z, center = rock.x + dz * .45;
      const r = rock.r * (1 - dz / (rock.h * 1.9));
      for (let u = Math.floor((center - r - 3 + EXTENT) / CELL); u * CELL - EXTENT < center + r + 3; u++) {
        const i = (v * width + u) * 4 + 3;
        data[i] = Math.min(data[i], 255 * clamp((Math.abs(u * CELL - EXTENT - center) - r) / 3));
      }
    }
  }
  const map = new T.DataTexture(data, width, width);
  map.minFilter = map.magFilter = T.LinearFilter; map.needsUpdate = true;
  return map;
}

function dunes(scene, uniforms) {
  const mat = new T.ShaderMaterial({ defines: { DUNES: 1 }, vertexShader: vertex, fragmentShader: sand,
    uniforms: { ...uniforms, terrain: { value: heightfield() } } });
  // A solid centre and four hollow rings, in a single fixed-cost draw.
  const width = HALF * 2 + 1, pos = new Float32Array(LEVELS * width * width * 3);
  const index = new Uint32Array((4 + 3 * (LEVELS - 1)) * HALF * HALF * 6);
  let i = 0, k = 0;
  for (let level = 0; level < LEVELS; level++) {
    for (let z = -HALF; z <= HALF; z++) for (let x = -HALF; x <= HALF; x++, i++) {
      pos[i * 3] = x; pos[i * 3 + 1] = CELL * 2 ** level; pos[i * 3 + 2] = z;
      if (x === -HALF || z === -HALF) continue;
      if (level && x > -HALF / 2 && x <= HALF / 2 && z > -HALF / 2 && z <= HALF / 2) continue;
      index[k++] = i - width - 1; index[k++] = i - 1; index[k++] = i - width;
      index[k++] = i; index[k++] = i - width; index[k++] = i - 1;
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setIndex(new T.BufferAttribute(index, 1));
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
}

function mesas(scene, uniforms) {
  const rand = random(4129), positions = [], index = [];
  function spire(x, z, y, r, h, lean, sides = 10) {
    const base = positions.length / 3, start = rand() * 2;
    for (let j = 0; j < 6; j++) {
      const f = [0, 0.3, 0.45, 0.88, 0.96, 1][j], scale = [1.5, 0.89, 0.76, 0.69, 0.59, 0][j];
      for (let i = 0; i < sides; i++) {
        const a = start + i * TAU / sides, rad = r * scale * (0.84 + rand() * 0.28);
        positions.push(x + rad * Math.cos(a) + f * lean, y + h * (f + (rand() - 0.5) * 0.046), z + rad * Math.sin(a));
        if (j === 0) continue;
        const k = base + j * sides + i, next = k + (i === sides - 1 ? 1 - sides : 1);
        index.push(k, next, k - sides, next, next - sides, k - sides);
      }
    }
  }
  // Tangential clusters beyond the kill line never obstruct a playable pass.
  for (let i = 0; i < 116; i++) {
    const a = i * TAU / 116, r = WALL + 120 + 246 * rand(), l = 32 + 54 * rand();
    const dx = Math.cos(a), dz = Math.sin(a), h = 44 + 104 * rand() ** 2;
    for (let j = 0; j < 4; j++) {
      const offset = (rand() - .5) * l;
      spire(dx * r - dz * offset, dz * r + dx * offset, -26, l * (.19 + rand() * .46), h * (.46 + rand() * .55), -h * .16, 7);
    }
  }
  for (const p of rocks) {
    const y = height(p.x, p.z) - 9;
    spire(p.x, p.z, y, p.r, p.h, -p.h * .14);
    for (let i = 0; i < 10; i++) {
      const a = TAU * rand(), d = p.r * 0.75;
      spire(p.x + d * Math.sin(a), p.z + d * Math.cos(a), y, p.r * (.19 + .31 * rand()), p.h * (.35 + .49 * rand()), -3);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3)); geo.setIndex(index);
  const mat = new T.ShaderMaterial({ uniforms, side: T.DoubleSide, vertexShader: vertex,
    fragmentShader: `${atmosphere}
    varying vec3 pos;
    void main(){
      vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
      vec4 rock=texture2D(grit,vec2((pos.x+pos.z)*.016,pos.y*.053));
      float strata=fract(.43*pos.y+rock.a*.4+sin(pos.x*.13));
      float lit=smoothstep(-.2,.82,dot(n,sun)+.24*(rock.g-.5));
      vec3 c=mix(vec3(.205,.081,.059),vec3(.74,.376,.171),lit)*(.85+.27*rock.b-.21*step(.85,strata));
      c+=.046*rock.r+vec3(.17,.112,.059)*smoothstep(.45,.95,n.y);
      gl_FragColor=vec4(mist(c,pos),1.);
    }` });
  scene.add(new T.Mesh(geo, mat));
}
export function landscape(scene, uniforms) {
  sky(scene, uniforms); dunes(scene, uniforms); mesas(scene, uniforms);
}
