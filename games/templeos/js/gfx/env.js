// Skies, sun, image-based light and the look of each setting.
import * as THREE from './three.js';
import { SKIES } from './skies.js';
import { tex, pixels, ready } from './assets.js';
import { defaultLook } from './post.js';
import { L, syncLook } from './shade.js';
import { LOOK } from '../../core/tuning.js';

const SKY_FS = `
uniform sampler2D tSky; uniform float uMax,uRot,uGain,uTime,uMode,uStars; uniform vec3 uSunD,uSunC,uGround,uTintS; uniform sampler2D tNoise;
varying vec3 vD;
float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 stars(vec3 d,float k){ vec3 g=d*k; vec3 i=floor(g); float h=h31(i); vec3 f=fract(g)-.5; return vec3(.8,.9,1.)*step(.985,h)*smoothstep(.35,0.,length(f))*(h-.985)*60.; }
void main(){
  vec3 d=normalize(vD); vec3 c;
  if(uMode>1.5){ // deep space
    vec2 uv=vec2(atan(d.z,d.x)/6.2832,d.y*.5);
    float n=texture2D(tNoise,uv*vec2(2.,1.)).r, m=texture2D(tNoise,uv*vec2(4.,2.)+.3).g, o=texture2D(tNoise,uv+.6).b;
    c=vec3(.003,.005,.012)+vec3(.08,.035,.12)*smoothstep(.4,.9,n)*o*1.3+vec3(.02,.07,.12)*smoothstep(.45,.95,m);
    c+=stars(d,180.)*1.5+stars(d,320.)*.8;
    float s=max(dot(d,uSunD),0.); c+=uSunC*(smoothstep(.9990,.9994,s)*40.+pow(s,300.)*3.+pow(s,20.)*.25+pow(s,4.)*.04);
  } else {
    float u=fract(atan(d.z,d.x)/6.2831853+uRot); float v=(.5-asin(clamp(d.y,-1.,1.))/3.14159265)/.625;
    c=pow(texture2D(tSky,vec2(u,clamp(v,.002,.99))).rgb,vec3(2.6))*uMax*uGain*uTintS;
    float s=max(dot(d,uSunD),0.);
    c+=uSunC*(smoothstep(.99985,.99995,s)*30.+pow(s,900.)*.6);
    if(uStars>0.) c+=stars(d,260.)*uStars*smoothstep(0.,.3,d.y);
    c=mix(c,uGround,smoothstep(0.,-.12,d.y));
  }
  gl_FragColor=vec4(c,1.);
}`;
const SKY_VS = 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }';

// sky, azimuth the sun is turned to (deg), sun elevation override, sun colour, strength, env strength, look.
// vol: haze lit by the sun. rim: edge light on figures. dust, moss: how surfaces weather.
export const ENVS = {
  day: { vol: .5, rim: .8, dust: [.3, .25, .18], moss: .5, sky: 'day', az: 35, sun: [1, .95, .86], I: 3.2, env: 1.0, ground: [.16, .14, .1], look: { exp: .85, fog: [.0016, .02, 0, 1500], fogS: [.5, .42, .3], shaft: .12, sat: 1.08 } },
  desert: { vol: .6, rim: .8, dust: [.5, .38, .24], moss: 0, sky: 'day', az: 60, el: 38, sun: [1, .9, .76], I: 3.4, env: .95, ground: [.4, .3, .2], look: { exp: .8, fog: [.0022, .015, 0, 1500], fogC: [.78, .72, .66], fogS: [.6, .45, .28], shaft: .12, tint: [1.04, 1, .95], sat: 1.05 } },
  golden: { vol: .8, rim: 1, dust: [.36, .28, .19], moss: .25, sky: 'golden', az: 200, el: 13, sun: [1, .66, .36], I: 3.6, env: 1.5, gain: 1.1, ground: [.2, .14, .1], look: { exp: 1.0, fog: [.0028, .02, 0, 1500], fogC: [.55, .45, .42], fogS: [1.3, .7, .3], shaft: .35, shaftC: [1, .7, .4], bloom: .45, sat: 1.1, lift: [.004, .004, .012] } },
  warm: { vol: .8, rim: .9, dust: [.4, .32, .22], moss: .15, sky: 'warm', az: 150, el: 20, sun: [1, .82, .6], I: 3.2, env: .8, gain: .8, ground: [.25, .2, .14], look: { exp: .8, fog: [.0018, .015, 0, 1500], fogC: [.8, .78, .74], fogS: [.8, .6, .35], shaft: .2 } },
  dusk: { vol: .8, rim: 1.1, dust: [.3, .24, .2], moss: .2, sky: 'dusk', az: 210, el: 10, sun: [1, .55, .35], I: 2.0, env: 1.8, gain: 1.1, ground: [.1, .08, .1], look: { exp: 1.25, fog: [.004, .03, 0, 1500], fogC: [.36, .3, .38], fogS: [1.1, .5, .25], shaft: .35, shaftC: [1, .6, .4], bloom: .5, lift: [.006, .004, .014] } },
  night: { vol: .8, rim: 1.3, dust: [.2, .18, .15], moss: .6, sky: 'night', az: 200, el: 32, sun: [.55, .68, 1], I: 1.1, env: 5, gain: 2.2, stars: 1, ground: [.02, .025, .04], look: { exp: 2.2, fog: [.006, .04, 0, 800], fogC: [.03, .045, .08], fogS: [.05, .07, .12], bloom: .6, thresh: 1.0, sat: .95, vig: .5, lift: [.002, .004, .012] } },
  overcast: { vol: .3, rim: .7, dust: [.25, .23, .2], moss: .7, sky: 'overcast', az: 40, el: 50, sun: [.9, .93, 1], I: 1.3, env: 1.5, ground: [.15, .15, .15], look: { exp: 1.0, fog: [.004, .02, 0, 1200], fogC: [.5, .53, .58], sat: .95 } },
  snow: { vol: .5, rim: .6, dust: [.7, .74, .8], moss: 0, sky: 'day', az: 50, el: 30, sun: [1, .95, .9], I: 2.8, env: 1.1, ground: [.6, .65, .75], look: { exp: .7, fog: [.002, .01, 0, 1500], fogC: [.75, .82, .95], fogS: [.3, .28, .25], shaft: .1, sat: 1.05 } },
  snownight: { vol: .8, rim: 1.2, dust: [.7, .74, .8], moss: 0, sky: 'night', az: 160, el: 35, sun: [.6, .72, 1], I: .9, env: 3, gain: 2.5, stars: 1, ground: [.1, .12, .18], look: { exp: 1.15, fog: [.006, .03, 0, 800], fogC: [.05, .07, .12], fogS: [.06, .08, .14], bloom: .6, thresh: 1.0, vig: .45 } },
  space: { vol: 0, rim: 1.3, dust: [.2, .2, .22], moss: 0, probe: 'space', sky: null, mode: 2, az: 60, el: 25, sun: [1, .95, .9], I: 4, env: 1, look: { exp: 1, bloom: .6, thresh: 1, fog: [0, 0, 0, 0], vig: .4 } },
  sea: { vol: .4, rim: .8, dust: [.3, .3, .28], moss: .3, sky: 'day', az: 120, el: 40, sun: [1, .96, .9], I: 3.2, env: 1.1, ground: [.05, .12, .18], look: { exp: .85, fog: [.0009, .01, 0, 2500], fogS: [.4, .35, .28], shaft: .1, sat: 1.1 } },
  indoor: { vol: .5, rim: 1, dust: [.25, .19, .13], moss: 0, inside: 1, sky: null, mode: 1, az: 30, el: 60, sun: [1, .85, .65], I: 1.2, env: 1, probe: 'warmroom', look: { exp: 1.2, bloom: .5, thresh: 1.1, vig: .45, fog: [.01, .0, 0, 100], fogC: [.05, .035, .025] } },
  dungeon: { vol: .6, rim: 1.4, dust: [.16, .14, .12], moss: .8, inside: 1, sky: null, mode: 1, az: 30, el: 65, sun: [.6, .7, 1], I: .9, env: 1, probe: 'cold', look: { exp: 1.5, bloom: .6, thresh: 1, vig: .55, fog: [.03, .0, 0, 100], fogC: [.012, .014, .022], sat: 1.0 } },
  studio: { vol: .25, rim: 1.1, dust: [.2, .2, .22], moss: 0, inside: 1, clean: 1, sky: null, mode: 1, az: 40, el: 55, sun: [1, .97, .92], I: 2.4, env: 1, probe: 'studio', bg: [.03, .035, .045], look: { exp: 1, bloom: .35, vig: .4, fog: [.012, 0, 0, 200], fogC: [.03, .035, .045] } },
  arena: { vol: .5, rim: 1, dust: [.3, .24, .18], moss: .1, sky: 'night', az: 40, el: 60, sun: [1, .95, .88], I: 2.6, env: 6, gain: 2, stars: .6, ground: [.05, .05, .06], look: { exp: 1.1, bloom: .5, fog: [.003, .02, 0, 800], fogC: [.04, .05, .08] } },
};

const probes = new Map();
function dataTex(w, h, f) {
  const a = new Uint16Array(w * h * 4), c = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // row 0 is the bottom for DataTexture equirects
    const el = ((y + .5) / h - .5) * Math.PI, az = ((x + .5) / w - .5) * 2 * Math.PI;
    f(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az), c, x, y);
    for (let k = 0; k < 3; k++) a[(y * w + x) * 4 + k] = THREE.DataUtils.toHalfFloat(Math.min(c[k], 200));
    a[(y * w + x) * 4 + 3] = 15360;
  }
  const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// Photographed interiors (assets/room_*.png), graded by tests/templeos/art/textures.py.
// The value is each probe's mean colour.
export const ROOMS = { warmroom: [.24, .165, .1], cold: [.057, .064, .091], studio: [.5, .504, .523], temple: [.45, .3, .16], space: [.05, .053, .09] };
const ROOM_LUT = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 3 * 16);

export async function probe(R, key, E, rot = 0) {
  const id = key;
  if (!probes.has(id)) probes.set(id, (async () => {
    let t;
    if (E.sky) {
      const S = SKIES[E.sky], img = await pixels(`sky_${E.sky}_e.png`), { width: w, height: h, data } = img;
      t = dataTex(w, h, (x, y, z, c) => {
        const u = ((Math.atan2(z, x) / (2 * Math.PI) + rot) % 1 + 1) % 1, v = .5 - Math.asin(y) / Math.PI;
        const i = (Math.min(h - 1, v * h | 0) * w + Math.min(w - 1, u * w | 0)) * 4, m = data[i + 3] / 255 * S.rng * (E.gain || 1) / 255;
        const g = Math.min(1, Math.max(0, -y / .15));
        for (let k = 0; k < 3; k++) c[k] = data[i + k] * m * (1 - g) + E.ground[k] * (E.I * .25 + .1) * g / (E.env > 3 ? 3 : 1);
      });
    } else {
      const { width: w, height: h, data } = await pixels(`room_${ROOMS[E.probe] ? E.probe : 'space'}.png`);
      t = dataTex(w, h, (x, y, z, c, i, j) => { const s = ((h - 1 - j) * w + i) * 4; for (let k = 0; k < 3; k++) c[k] = ROOM_LUT[data[s + k]]; });
    }
    const rt = R.pmrem.fromEquirectangular(t); t.dispose(); return rt.texture;
  })());
  return probes.get(id);
}

/** Light a scene. Returns {sun, follow(target), setShadow(radius)}. */
export async function applyEnv(R, scene, key, over = {}) {
  const E = { ...ENVS[key], ...over }, S = E.sky ? SKIES[E.sky] : null;
  const az = THREE.MathUtils.degToRad(E.az), el = THREE.MathUtils.degToRad(E.el ?? S?.el ?? 45);
  const dir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  const rot = S ? S.u - az / (2 * Math.PI) : 0;
  const look = { ...defaultLook(), ...E.look, ...(over.look || {}) };
  if (S && !E.look?.fogC && !over.look?.fogC) look.fogC = S.hor.map(v => v * (E.gain || 1));
  look.bloom = Math.min(look.bloom * LOOK.bloom, LOOK.bloomMax);
  const own = (ENVS[key] || {}).look || {};
  if (E.mode !== 2 && !(look.fog[0] > 0)) { look.fog = [LOOK.fogMin, ...look.fog.slice(1)]; if (!S && !E.look?.fogC && own.fogC) look.fogC = own.fogC; }
  look.vol = over.look?.vol ?? E.vol ?? .5; look.glow = over.look?.glow ?? E.glow ?? 1;
  const sunC = new THREE.Color(...E.sun);

  let sky = null;
  if (E.mode !== 1) {
    const t = S ? tex('sky_' + E.sky, { srgb: false, repeat: false }) : null;
    if (t) { t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    const noise = tex('noise', { srgb: false });
    await ready(t, noise);
    const skyDir = S ? new THREE.Vector3(Math.cos(THREE.MathUtils.degToRad(S.el)) * Math.cos(az), Math.sin(THREE.MathUtils.degToRad(S.el)), Math.cos(THREE.MathUtils.degToRad(S.el)) * Math.sin(az)) : dir;
    sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false,
      uniforms: { tSky: { value: t }, tNoise: { value: noise }, uMax: { value: S?.max || 1 }, uRot: { value: rot }, uGain: { value: E.gain || 1 }, uTime: { value: 0 }, uMode: { value: E.mode || 0 }, uStars: { value: E.stars || 0 },
        uSunD: { value: E.mode === 2 ? dir : skyDir }, uSunC: { value: sunC.clone().multiplyScalar(E.sky === 'overcast' ? 0 : E.sky === 'night' ? .05 : E.mode === 2 ? 1.5 : 1) }, uGround: { value: new THREE.Color(...look.fogC) }, uTintS: { value: new THREE.Color(1, 1, 1) } },
    }));
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  } else scene.background = new THREE.Color(...(E.bg || look.fogC));

  scene.environment = await probe(R, key + (over.az ?? ''), E, rot);
  scene.environmentIntensity = E.env;

  const sun = new THREE.DirectionalLight(sunC, E.I);
  let rad = E.shadow || 30;
  if (R.q.shadow) {
    sun.castShadow = true; sun.shadow.mapSize.set(R.q.shadow, R.q.shadow); sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
  }
  const setShadow = r => { rad = r; const c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = r * 6 + 100; c.updateProjectionMatrix(); sun.shadow.normalBias = r / 600; };
  setShadow(rad);
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, dir), tmp = new THREE.Vector3();
  const follow = p => {
    const px = rad * 2 / (R.q.shadow || 1024);
    const a = Math.round(p.dot(right) / px) * px, b = Math.round(p.dot(up) / px) * px, c = p.dot(dir);
    tmp.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(dir, c);
    sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(dir, rad * 3 + 40); sun.target.updateMatrixWorld();
  };
  follow(new THREE.Vector3());
  scene.add(sun, sun.target);
  R.post.look = look; R.post.sun.copy(dir);
  R.post.light = { sun, color: sunC.clone().multiplyScalar(E.I), reach: () => rad, inside: !!E.inside };

  // shared light for materials
  syncLook();
  const amb = (S ? S.hor.map((v, i) => (v * .4 + S.zen[i] * .6) * (E.gain || 1)) : ROOMS[E.probe] || ROOMS.space).map(v => v * E.env);
  const ambL = amb[0] * .3 + amb[1] * .59 + amb[2] * .11;
  L.uSunW.value.copy(dir);
  L.uDust.value.set(...(E.dust || [.3, .26, .2]), E.moss || 0); L.uWet.value = 0;
  if (E.clean) { L.uLook.value.y *= .3; L.uLook.value.w *= .5; }
  // rim light: the sky's colour warmed by the sun, held to a steady share of the exposure
  const rimC = new THREE.Vector3(...amb).multiplyScalar(1 / Math.max(ambL, 1e-3)).lerp(new THREE.Vector3(sunC.r, sunC.g, sunC.b), .5);
  L.uRimL.value.set(rimC.x, rimC.y, rimC.z, (E.rim ?? 1) * LOOK.rim * .55 / look.exp);
  /** Colour of the ground underfoot sets the bounced light. */
  const bounce = (tint, floor = 0, k = 1) => {
    // the probe already carries some light from below, so only part of the bounce is added here
    const g = LOOK.bounce * k * (tint ? 1 : 0), t = tint || [0, 0, 0], tl = t[0] * .3 + t[1] * .59 + t[2] * .11, sc = [sunC.r, sunC.g, sunC.b];
    const sun = E.I * Math.max(dir.y, .15) * .5, sky = Math.min(ambL, 1.2) * 1.2;
    const b = [0, 1, 2].map(i => (t[i] * .7 + tl * .3) * (sc[i] * sun + amb[i] / Math.max(ambL, 1e-3) * sky) * g * .45);
    const cap = Math.min(1, .5 / look.exp / Math.max(b[0] * .3 + b[1] * .59 + b[2] * .11, 1e-4));
    L.uBounce.value.set(b[0] * cap, b[1] * cap, b[2] * cap, 1 / LOOK.bounceReachM);
    const w = E.I * (1 - dir.y * .6) * .22 * g;
    L.uBounce2.value.set((t[0] * .5 + .15) * sc[0] * w, (t[1] * .5 + .13) * sc[1] * w, (t[2] * .5 + .11) * sc[2] * w, floor);
  };
  bounce(E.ground || null);
  return { E, sun, dir, sky, look, follow, setShadow, sunC, bounce, amb };
}
