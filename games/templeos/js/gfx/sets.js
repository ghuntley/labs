// Custom scenery for particular programs.
import * as THREE from './three.js';
import { tex, ready } from './assets.js';
import { U, models, scatter } from './models.js';
import { surface, terrain, block, boxGeo } from './world.js';
import { light, glf, L } from './shade.js';
import { probe } from './env.js';
import { rng, fbm, ridged, smooth, damp } from '../../core/util.js';
import { HALL } from '../../core/hub.js';
import { Desktop } from '../screen.js';

const noise = () => tex('noise', { srgb: false });
const VS = 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
const glowMat = (fs, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'uniform float uTime; uniform sampler2D tN; uniform vec3 uC; varying vec2 vUv; varying vec3 vW;\n' + fs,
  uniforms: { uTime: U.uTime, tN: { value: noise() }, uC: { value: new THREE.Color(1, 1, 1) }, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o });

/** A soft shaft of light from a to b. */
function shaft(scene, a, b, r0, r1, color, k = 1) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const g = new THREE.CylinderGeometry(r0, r1, L, 20, 1, true); g.translate(0, -L / 2, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, tN: { value: noise() }, uC: { value: new THREE.Color(color) }, uK: { value: k } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform float uTime,uK; uniform sampler2D tN; uniform vec3 uC; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float f=abs(dot(normalize(vN),normalize(vV))); f=f*f*f;
        float n=texture2D(tN,vec2(vUv.x*2.+uTime*.01,vUv.y*.4-uTime*.02)).r; float n2=texture2D(tN,vec2(vUv.x*5.,.3+uTime*.004)).g;
        float a=smoothstep(0.,.45,vUv.y)*smoothstep(1.,.9,vUv.y)*smoothstep(1.,5.,length(vV));
        gl_FragColor=vec4(uC*f*a*(.35+n)*( .5+n2)*uK,1.); }`,
  }));
  m.position.copy(A); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), B.sub(A).normalize()); m.renderOrder = 4; scene.add(m); return m;
}
function pool(scene, x, y, z, r, color, k = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), glowMat('void main(){ float d=length(vUv-.5)*2.; float a=max(0.,1.-d); gl_FragColor=vec4(uC*a*a,1.); }'));
  m.material.uniforms.uC.value.set(color).multiplyScalar(k); m.position.set(x, y, z); m.renderOrder = 3; scene.add(m); return m;
}
function canvasTex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

/** Give a painted canvas relief: its brightness becomes a normal and roughness map. */
function emboss(src, { depth = 2, rough = .5, vary = .3, weave = 0 } = {}) {
  const cv = src.image, w = cv.width, h = cv.height, px = cv.getContext('2d').getImageData(0, 0, w, h).data, H = new Float32Array(w * h), r = rng(11);
  for (let i = 0; i < w * h; i++) { const v = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255; const x = i % w, y = (i / w) | 0; H[i] = v + (weave ? (((x >> 1) + (y >> 1)) & 1 ? weave : 0) + r() * weave : r() * .03); }
  const out = document.createElement('canvas'); out.width = w; out.height = h; const x2 = out.getContext('2d'), im = x2.createImageData(w, h);
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, dx = (at(x + 1, y) - at(x - 1, y)) * depth, dy = (at(x, y + 1) - at(x, y - 1)) * depth, l = Math.hypot(dx, dy, 1);
    // canvas rows run down; three flips canvas textures, so +v is up the canvas
    im.data[i] = (-dx / l * .5 + .5) * 255; im.data[i + 1] = (dy / l * .5 + .5) * 255; im.data[i + 2] = 255; im.data[i + 3] = 255;
  }
  x2.putImageData(im, 0, 0);
  const rc = document.createElement('canvas'); rc.width = w; rc.height = h; const x3 = rc.getContext('2d'), rm = x3.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = Math.min(1, Math.max(.05, rough + (.6 - H[i]) * vary + (r() - .5) * .08)) * 255; rm.data[i * 4] = rm.data[i * 4 + 1] = v; rm.data[i * 4 + 2] = 255; rm.data[i * 4 + 3] = 255; }
  x3.putImageData(rm, 0, 0);
  const mk = c => { const t = new THREE.CanvasTexture(c); t.wrapS = src.wrapS; t.wrapT = src.wrapT; t.repeat.copy(src.repeat); t.anisotropy = 4; return t; };
  return { normalMap: mk(out), roughnessMap: mk(rc), roughness: 1 };
}
/** Age a standard material: smudges, scuffs, grime, and the shared light. */
function aged(m, { scale = .5, wear = 1, grime = .5, scatter = 0, trans = 0, sheen = 0, worn = 0 } = {}) {
  const key = `aged${scale},${wear},${grime},${scatter},${trans},${sheen},${worn}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    sh.uniforms.tWear = { value: tex('wear', { srgb: false }) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAW; varying vec3 vAN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{ mat4 mm=modelMatrix;
#ifdef USE_INSTANCING
 mm=modelMatrix*instanceMatrix;
#endif
 vAW=(mm*vec4(transformed,1.)).xyz; vAN=normalize(mat3(mm)*objectNormal); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tWear; varying vec3 vAW; varying vec3 vAN;')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        { vec3 an=abs(vAN); vec2 p=(an.y>an.x&&an.y>an.z?vAW.xz:an.x>an.z?vAW.zy:vAW.xy)*${glf(scale)};
          vec3 w=texture2D(tWear,p).rgb, w2=texture2D(tWear,p*3.1+.5).rgb; float k=${glf(wear)}*uLook.x;
          roughnessFactor=clamp(roughnessFactor+((w.r-.5)*.2+(w2.r-.5)*.1+w2.g*.2)*k,.05,1.);
          diffuseColor.rgb*=1.+(w.r-.5)*.15*k;
          float g=${glf(grime)}*uLook.y*clamp(smoothstep(.5,.8,w.b)*.5+(1.-smoothstep(0.,1.2,vAW.y+(w.r-.5)))*.8,0.,1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*uDust.rgb*1.5,g); roughnessFactor=mix(roughnessFactor,.85,g*.6); metalnessFactor*=1.-g*.4;
          ${worn ? `diffuseColor.a*=1.-smoothstep(.55,.75,w2.r*.6+w.r*.4+w2.g*.5)*${glf(worn)}*uLook.z;` : ''}
          gScatter=vec3(${glf(scatter)}); gTrans=${glf(trans)}; gSheen=${glf(sheen)}; }`);
    light(sh, { sss: !!(scatter || trans), sheen: !!sheen });
  };
  return m;
}

const GROUND0 = () => 0;
// ------------------------------------------------------------------ temple
async function temple(V, sim) {
  const S = V.scene, q = V.R.q, { w, front, veil, back, h } = HALL, env = V.env, waits = [];
  const warm = await probe(V.R, 'temple-in', { probe: 'temple' });
  const outEnv = S.environment, outI = env.E.env, look = env.look, base = { exp: look.exp, fog: [...look.fog], fogC: [...look.fogC], fogS: [...look.fogS], bloom: look.bloom, shaft: look.shaft, vig: look.vig, vol: look.vol, rim: L.uRimL.value.clone() };
  const add = (m, o) => { waits.push(m.userData.ready); return m; };

  // clerestory windows and the light they throw
  const inside = new THREE.Group(); S.add(inside);
  const winMat = new THREE.MeshBasicMaterial({ map: canvasTex(128, 256, (x, W, H) => {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffe9c0'); g.addColorStop(1, '#ffb060'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#3a2410'; x.lineWidth = 7; for (let i = -H; i < H * 2; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i + W); x.moveTo(W, i); x.lineTo(0, i + W); x.stroke(); }
    x.lineWidth = 16; x.strokeRect(0, 0, W, H);
  }) });
  winMat.color.setScalar(3.2);
  const shafts = [];
  for (let z = veil + 6.9; z < front - 2; z += 7.8) for (const s of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 3.6), winMat); win.position.set(s * (w - .13), 9.3, z); win.rotation.y = -s * Math.PI / 2; inside.add(win);
    if (s < 0) {
      if (q.fancy || z > -10) shafts.push(shaft(inside, [s * (w - .3), 9.6, z], [1.5, 0, z - 3.5], 1.1, 2.4, 0xffb868, .22));
      pool(inside, 1.2, .07, z - 3.4, 3.2, 0xffa850, .35);
    }
  }
  // gold coffers and a frieze
  const frieze = new THREE.MeshStandardMaterial({ map: canvasTex(512, 128, (x, W, H) => {
    x.fillStyle = '#c89438'; x.fillRect(0, 0, W, H); x.strokeStyle = '#6a4410'; x.lineWidth = 5;
    x.strokeRect(0, 8, W, H - 16);
    for (let i = 0; i < 4; i++) { const cx = 64 + i * 128; x.beginPath(); x.arc(cx, 64, 34, 0, 7); x.stroke(); for (let k = 0; k < 8; k++) { x.beginPath(); x.ellipse(cx + Math.cos(k * .785) * 18, 64 + Math.sin(k * .785) * 18, 12, 6, k * .785, 0, 7); x.stroke(); } x.beginPath(); x.arc(cx + 64, 64, 8, 0, 7); x.fillStyle = '#7a4c14'; x.fill(); }
  }), metalness: .85, roughness: .38 });
  frieze.map.wrapS = THREE.RepeatWrapping;
  Object.assign(frieze, emboss(frieze.map, { depth: 5, rough: .36, vary: .5 })); aged(frieze, { scale: .3, grime: .3 });
  const band = (len, x, y, z, ry, ht = 1.1) => { const g = new THREE.PlaneGeometry(len, ht), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / (ht * 4)); const m = new THREE.Mesh(g, frieze); m.position.set(x, y, z); m.rotation.y = ry; S.add(m); return m; };
  for (const s of [-1, 1]) { band(front - back, s * (w - .14), 12.1, (front + back) / 2, -s * Math.PI / 2); band(front - back, s * (w - .14), 5.65, (front + back) / 2, -s * Math.PI / 2, .9); band(front - back + 4, s * (w + 2.03), 14.2, (front + back) / 2, s * Math.PI / 2, 1.2); band(front - back - 6, s * (w + 6.03), 7.2, (front + back) / 2 - 2, s * Math.PI / 2, .9); }
  band(21.5, 0, 20, front + 9.03, 0, 2.2); for (const s of [-1, 1]) band(5, s * 5.75, 11.2, front + 2.53, 0, 1);
  // gold leaf over the holy of holies
  const leaf = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (x, W, H) => { const r = rng(5); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 150 + r() * 40 | 0; x.fillStyle = `rgb(${v},${v * .78 | 0},${v * .4 | 0})`; x.fillRect(i * 32, j * 32, 32, 32); } x.strokeStyle = 'rgba(80,50,10,.5)'; for (let i = 0; i <= 256; i += 32) { x.strokeRect(i, 0, 0, 256); x.strokeRect(0, i, 256, 0); } }), metalness: 1, roughness: .5 });
  leaf.map.wrapS = leaf.map.wrapT = THREE.RepeatWrapping;
  Object.assign(leaf, emboss(leaf.map, { depth: 1.5, rough: .48, vary: .4 })); aged(leaf, { scale: .25, wear: .5, grime: .3 });
  const gilt = (W, H, x, y, z, ry) => { const g = new THREE.PlaneGeometry(W, H), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 3, uv.getY(i) * H / 3); const m = new THREE.Mesh(g, leaf); m.position.set(x, y, z); m.rotation.y = ry; S.add(m); return m; };
  gilt(w * 2, h, 0, h / 2, back + .12, 0); for (const s of [-1, 1]) { gilt(veil - back, h, s * (w - .12), h / 2, (veil + back) / 2, -s * Math.PI / 2); gilt(4.5, h, s * 6.75, h / 2, veil + .32, 0); gilt(4.5, h, s * 6.75, h / 2, veil - .32, Math.PI); }
  gilt(9, 4, 0, 11, veil + .32, 0); gilt(9, 4, 0, 11, veil - .32, Math.PI);
  const ceil = gilt(w * 2, veil - back, 0, h - .02, (veil + back) / 2, 0); ceil.rotation.x = Math.PI / 2;

  // carpet
  const rug = canvasTex(128, 512, (x, W, H) => { x.fillStyle = '#6e1018'; x.fillRect(0, 0, W, H); x.strokeStyle = '#d8a848'; x.lineWidth = 4; x.strokeRect(10, -10, W - 20, H + 20); x.lineWidth = 2; x.strokeRect(18, -10, W - 36, H + 20); for (let i = 0; i < 4; i++) { const y = 64 + i * 128; x.beginPath(); x.moveTo(64, y - 44); x.lineTo(96, y); x.lineTo(64, y + 44); x.lineTo(32, y); x.closePath(); x.stroke(); x.beginPath(); x.arc(64, y, 10, 0, 7); x.stroke(); } });
  rug.wrapT = THREE.RepeatWrapping; rug.repeat.set(1, (front - veil) / 12);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(3, front - veil).rotateX(-Math.PI / 2), aged(new THREE.MeshStandardMaterial({ map: rug, ...emboss(rug, { depth: 3, rough: .92, vary: .1, weave: .12 }) }), { scale: .4, grime: 0, sheen: .4 })); carpet.position.set(0, .05, (front + veil) / 2); carpet.receiveShadow = true; S.add(carpet);

  // glory over the ark
  const glory = shaft(inside, [0, h, -33], [0, 1, -33], 1.2, 3.6, 0xffd890, .9);
  const gloryPool = pool(inside, 0, .62, -33, 4, 0xffc870, .8);
  const beams = [];
  for (let i = 0; i < (q.fancy ? 6 : 0); i++) { const a = i / 6 * 6.283; beams.push(shaft(inside, [0, 3.4, -33], [Math.cos(a) * 8, 3.4 + 5 + (i % 2) * 3, -33 + Math.sin(a) * 6], .2, 1.6, 0xffc870, .25)); }

  // the computer
  const desk = new Desktop(); desk.draw(0);
  const st = new THREE.CanvasTexture(desk.cv); st.colorSpace = THREE.SRGBColorSpace; st.magFilter = THREE.NearestFilter;
  const sc = sim.screen, sg = new THREE.PlaneGeometry(sc.w, sc.h, 12, 9), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) { const u = sp.getX(i) / sc.w * 2, v = sp.getY(i) / sc.h * 2; sp.setZ(i, .035 * (1 - (u * u + v * v) / 2)); }
  const crt = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: st })); crt.material.color.setScalar(1.25); crt.position.set(sc.x, sc.y, sc.z); S.add(crt);
  pool(inside, 0, .07, -3.6, 3, 0x8090ff, .3);

  // candles
  const men = models.get('menorah').lights || [[0, 1.92, 0]], flames = [];
  for (const p of sim.props) if (p.m === 'menorah') for (const l of men) { const c = Math.cos(p.ry), s = Math.sin(p.ry); flames.push([p.x + (l[0] * c + l[2] * s) * p.s, p.y + l[1] * p.s + .08, p.z + (-l[0] * s + l[2] * c) * p.s]); }
  const flameC = [6, 3, 1];
  for (const p of sim.props) if (p.m === 'menorah') pool(inside, p.x, .07, p.z, 4, 0xffa040, .5);

  // gates
  const gates = sim.gates.map(g => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 4.25), glowMat(`uniform float uK;
      void main(){ vec2 p=(vUv-.5)*vec2(1.,1.5); float r=length(p), a=atan(p.y,p.x);
        float n=texture2D(tN,vec2(a/6.283*2.+r*.8-uTime*.12,r*.6-uTime*.2)).r; float n2=texture2D(tN,vUv*1.3+vec2(0.,-uTime*.08)).g;
        vec2 e=min(vUv,1.-vUv); float edge=smoothstep(.12,0.,min(e.x,e.y*1.5));
        float core=smoothstep(.8,0.,r);
        gl_FragColor=vec4(uC*((n*n*1.6+n2*.4)*(.4+core)+edge*1.2+core*core*.5)*uK,1.); }`, { uK: { value: 1.4 } }));
    m.material.uniforms.uC.value.set(g.c); m.position.set(g.x, 2.125, g.z); m.rotation.y = g.r; m.renderOrder = 4; S.add(m);
    pool(S, g.x - Math.sign(g.x) * 1.2, .03, g.z, 3.5, g.c, .6);
    return { g, m };
  });

  // water in the molten sea
  const sea = new THREE.Mesh(new THREE.CircleGeometry(2.85, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1c4a58, roughness: .08, metalness: .6, normalMap: tex('water_n', { srgb: false }) }));
  sea.position.set(12, 4.03, 44); S.add(sea);

  // banners on the court walls and facade
  const cloth = canvasTex(64, 256, (x, W, H) => { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#c8c8c8'; for (let i = 0; i < 8; i++) x.fillRect(i * 8, 0, 3, H); x.fillStyle = '#ffe08a'; x.fillRect(6, 0, 4, H); x.fillRect(W - 10, 0, 4, H); x.beginPath(); x.moveTo(32, 70); x.lineTo(48, 100); x.lineTo(32, 130); x.lineTo(16, 100); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.moveTo(0, H); x.lineTo(32, H - 30); x.lineTo(W, H); x.fill(); });
  const weave = emboss(cloth, { depth: 2, rough: .9, vary: .1, weave: .1 }), cloths = new Map(), rods = []; let hangers;
  const clothMat = c => cloths.get(c) || cloths.set(c, aged(new THREE.MeshStandardMaterial({ map: cloth, ...weave, color: c, alphaTest: .5, side: THREE.DoubleSide }), { scale: .5, grime: .2, scatter: .25, trans: .3, sheen: .4 })).get(c);
  const banner = (x, y, z, ry, c, W = 1.6, H = 6) => { const g = new THREE.PlaneGeometry(W, H, 8, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = .5 - p.getY(i) / H; p.setZ(i, Math.sin(p.getX(i) * 6) * (.04 + .05 * v) + .02); } g.computeVertexNormals(); const m = new THREE.Mesh(g, clothMat(c)); m.position.set(x, y - H / 2, z); m.rotation.y = ry; m.castShadow = true; S.add(m); rods.push([x, y, z, ry, W]); };
  const cols = [0x2a3c9a, 0x7a1c5a, 0xa01c1c];
  for (const s of [-1, 1]) { banner(s * 9.5, 17.4, front + 9.12, 0, cols[s > 0 ? 0 : 2], 1.8, 9); banner(s * 6.3, 9.8, front + 2.62, 0, cols[1], 1.8, 7); for (let i = 0; i < 5; i++) banner(s * 28.85, 5.6, 21 + i * 10, -s * Math.PI / 2, cols[i % 3], 1.4, 4.2); for (let i = 0; i < 5; i++) banner(s * (w + 6.15), 6.6, -34 + i * 10, s * Math.PI / 2, cols[(i + 1) % 3], 1.6, 5); }
  { // rods the banners hang from
    const g = new THREE.CylinderGeometry(.05, .05, 1, 8).rotateZ(Math.PI / 2), im = new THREE.InstancedMesh(g, aged(new THREE.MeshStandardMaterial({ color: 0xb07a3a, metalness: 1, roughness: .35 })), rods.length), o = new THREE.Object3D();
    rods.forEach(([x, y, z, ry, W], i) => { o.position.set(x + Math.sin(ry) * .04, y + .04, z + Math.cos(ry) * .04); o.rotation.y = ry; o.scale.set(W + .4, 1, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; S.add(im); hangers = im;
  }
  // paved way and steps up to the house
  const mo = { color: 0xd8c8b0, rough: .6 }; add(surface('marble', mo));
  block(S, 'marble', mo, 6, .04, 42, 0, .02, 47, 0, { noShadow: true }, GROUND0);
  for (const s of [-1, 1]) block(S, '#d9a441', {}, .15, .06, 42, s * 3.05, .03, 47, 0, { noShadow: true, metal: 1, rough: .3 }, GROUND0);
  // distant city on the hills
  const r = rng(77), houses = new THREE.InstancedMesh(boxGeo(1, 1, 1), add(surface('ashlar', { color: 0xd8c0a0, tri: true })), 220), M4 = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; i < 2500 && n < 220; i++) { const a = r() * 6.283, d = r.range(130, 300), x = Math.sin(a) * d, z = 10 + Math.cos(a) * d; if (fbm(x * .008, z * .008, 2, 3) < .56 || z > 60 && Math.abs(x) < 40) continue; const hw = r.range(6, 12), hh = r.range(3, 7); M4.makeRotationY(r() * 3).scale(new THREE.Vector3(hw, hh + 8, hw * r.range(.7, 1.3))).setPosition(x, sim.h(x, z) + hh / 2 - 4, z); houses.setMatrixAt(n++, M4); }
  houses.count = n; S.add(houses);
  // parapets and roof rooms break up the skyline
  const tops = new THREE.InstancedMesh(houses.geometry, houses.material, n * 2), M5 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { houses.getMatrixAt(i, M4); const k = r();
    tops.setMatrixAt(i * 2, M5.makeScale(1.06, .06, 1.06).setPosition(0, .5, 0).premultiply(M4));
    tops.setMatrixAt(i * 2 + 1, M5.makeScale(.4 * k + .2, .25 + k * .2, .45).setPosition(.2 * (k - .5) * 2, .6, -.15).premultiply(M4)); }
  S.add(tops);

  let k = -1, wasIn = null;
  return {
    ready: Promise.all(waits),
    update(dt) {
      const c = V.camPos, t = V.time;
      const target = Math.abs(c.x) < w + 1 && c.y < h && c.z > back - 1 ? smooth((front + 6 - c.z) / 8) : 0;
      k = k < 0 || dt === 0 ? target : damp(k, target, 4, dt);
      inside.visible = k > .02 || c.z < front + 30;
      S.environment = k > .5 ? warm : outEnv;
      if (wasIn !== k > .5) { wasIn = k > .5; if (wasIn) { env.bounce([.5, .32, .16], 0, .5); L.uRimL.value.set(1.25, .95, .65, base.rim.w); } else { env.bounce([.36, .28, .2], 0); L.uRimL.value.copy(base.rim); } V.R.post.light.inside = wasIn; }
      for (const l of V.lamps) l.air = (l.z < front) === wasIn; // walls keep each lamp's glow on its own side
      look.vol = base.vol * (1 - k); look.glow = 1 - k * .4;
      S.environmentIntensity = k > .5 ? 1.25 : outI * (1 - k);
      look.exp = base.exp + (1.1 - base.exp) * k; look.bloom = base.bloom + .05 * k; look.shaft = base.shaft * (1 - k); look.vig = base.vig + .15 * k;
      look.fog = [base.fog[0] + .002 * k, base.fog[1] * (1 - k), 0, 2000];
      look.fogC = base.fogC.map((v, i) => v + ([.16, .1, .05][i] - v) * k); look.fogS = base.fogS.map(v => v * (1 - k));
      const G = sim.gloryK || 0;
      glory.material.uniforms.uK.value = .4 + Math.sin(t * 1.3) * .08 + G * 1.2;
      gloryPool.material.uniforms.uC.value.setRGB(1, .75, .4).multiplyScalar(.35 + G);
      beams.forEach((b, i) => { b.material.uniforms.uK.value = .1 + .06 * Math.sin(t * .7 + i * 2) + G * .6; });
      if (inside.visible) {
        if (desk.draw(t)) st.needsUpdate = true;
        flames.forEach((f, i) => V.fx.glow(f[0], f[1], f[2], .16 + .03 * Math.sin(t * 13 + i * 7), flameC, 1, 0, 1.8));
      }
      for (const { g, m } of gates) m.material.uniforms.uK.value = damp(m.material.uniforms.uK.value, sim.near && sim.near.lx === g.x && sim.near.lz === g.z ? 3 : 1.5, 5, dt || 1);
    },
    dispose() { st.dispose(); houses.geometry.dispose(); houses.dispose(); tops.dispose(); hangers.geometry.dispose(); hangers.material.dispose(); hangers.dispose(); for (const m of [winMat, frieze, leaf]) m.map.dispose(); for (const t of [frieze.normalMap, frieze.roughnessMap, leaf.normalMap, leaf.roughnessMap, carpet.material.normalMap, carpet.material.roughnessMap, weave.normalMap, weave.roughnessMap]) t.dispose(); rug.dispose(); cloth.dispose(); },
  };
}

// ------------------------------------------------------------------ road
function ribbon(pts, loop, o0, o1, y0 = 0, y1 = 0, filter, colorAt) {
  const P = [], UV = [], C = [], I = [], n = pts.length, N = loop ? n + 1 : n; let d = 0;
  for (let i = 0; i < N; i++) {
    const p = pts[i % n], a = pts[loop ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[loop ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (i) { const q = pts[(i - 1) % n]; d += Math.hypot(p.x - q.x, p.z - q.z); }
    const y = p.y || 0;
    P.push(p.x - dz * o0, y + y0, p.z + dx * o0, p.x - dz * o1, y + y1, p.z + dx * o1); UV.push(o0, d, o1, d);
    if (colorAt) { const c = colorAt(i); C.push(...c, ...c); }
    if (i < N - 1 && (!filter || filter(i))) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  if (colorAt) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { g.setIndex(I.reverse()); g.computeVertexNormals(); }
  return g;
}
let rubberM;
function rubber(g) {
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, i % 2, .5);
  if (!rubberM) {
    const t = canvasTex(64, 4, (x, W, H) => { const gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.5, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, W, H); });
    rubberM = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .55, map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); rubberM.userData.keep = true;
  }
  return g;
}
function road(V, sim) {
  const { pts, half, loop, kerb } = sim.world.road, S = V.scene;
  const put = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; S.add(o); return o; };
  const asph = surface('asphalt', { color: 0x9a9a9a, rough: .9 });
  put(ribbon(pts, loop, -half, half, .02, .02), asph);
  const verge = surface('dirt', { color: 0x8a8070 });
  put(ribbon(pts, loop, half, half + 3, .01, -.5), verge); put(ribbon(pts, loop, -half - 3, -half, -.5, .01), verge);
  const line = c => aged(new THREE.MeshStandardMaterial({ color: c, roughness: .6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { scale: .6, grime: 0, worn: .5 });
  const paint = line(0xd8d8d0);
  // rubber laid down along the racing line
  if (kerb) for (const o of [-2.2, 2.2]) put(rubber(ribbon(pts, loop, o - 1.3, o + 1.3, .025, .025)), rubberM).renderOrder = 1;
  for (const s of [-1, 1]) { const o = s * (half - .6); put(ribbon(pts, loop, o - .12, o + .12, .03, .03), paint); }
  if (!kerb) put(ribbon(pts, loop, -.1, .1, .03, .03, i => i % 3 === 0), line(0xd8a020));
  else {
    const n = pts.length, bend = i => { const a = pts[(i - 3 + n) % n].ry, b = pts[(i + 3) % n].ry; return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > .12; };
    const km = aged(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), { scale: .8, grime: 0 });
    // kerbs need unshared vertices per segment for hard colour edges
    for (const s of [-1, 1]) {
      const g = ribbon(pts, loop, s > 0 ? half - .3 : -half - 1.1, s > 0 ? half + 1.1 : -half + .3, .06, .06, bend).toNonIndexed(), c = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < c.length / 18; i++) for (let v = 0; v < 6; v++) c.set(i % 2 ? [.8, .8, .8] : [.6, .04, .03], (i * 6 + v) * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); put(g, km);
    }
    const chk = canvasTex(128, 32, (x) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#eee'; x.fillRect(i * 8, j * 8, 8, 8); } }); chk.magFilter = THREE.NearestFilter;
    const p = pts[0], m = put(new THREE.PlaneGeometry(half * 2, 3).rotateX(-Math.PI / 2), aged(new THREE.MeshStandardMaterial({ map: chk, roughness: .7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), { scale: .8, grime: 0 }));
    m.position.set(p.x, p.y + .05, p.z); m.rotation.y = p.ry;
  }
  return { ready: Promise.all([asph.userData.ready, verge.userData.ready]) };
}

// ------------------------------------------------------------------ planet
function planet(V, sim) {
  const R = 900, env = V.env;
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.ShaderMaterial({
    uniforms: { tN: { value: noise() }, uSun: { value: env.dir }, uTime: U.uTime },
    vertexShader: 'varying vec3 vN; varying vec3 vW; varying vec3 vO; void main(){ vO=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform sampler2D tN; uniform vec3 uSun; uniform float uTime; varying vec3 vN; varying vec3 vW; varying vec3 vO;
      vec3 tri(vec3 p){ vec3 w=pow(abs(normalize(p)),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(tN,p.zy).rgb*w.x+texture2D(tN,p.xz).rgb*w.y+texture2D(tN,p.xy).rgb*w.z; }
      void main(){ vec3 N=normalize(vN), V=normalize(cameraPosition-vW), o=normalize(vO);
        float hgt=tri(o*.7).r*.65+tri(o*2.3).g*.25+tri(o*7.).b*.1;
        float land=smoothstep(.52,.535,hgt);
        vec3 ground=mix(vec3(.06,.12,.04),vec3(.32,.25,.15),smoothstep(.45,.6,tri(o*1.7+3.).r)); ground=mix(ground,vec3(.3,.28,.26),smoothstep(.6,.68,hgt));
        ground=mix(ground,vec3(.8),smoothstep(.75,.85,abs(o.y)+hgt*.2-.1));
        vec3 sea=mix(vec3(.005,.02,.06),vec3(.01,.08,.12),smoothstep(.45,.52,hgt));
        vec3 alb=mix(sea,ground,land);
        vec3 co=o+vec3(uTime*.002,0.,0.); float cl=smoothstep(.55,.8,tri(co*1.1+7.).r*.5+tri(co*3.7).g*.3+tri(co*11.).b*.2);
        float d=dot(N,uSun), lit=smoothstep(-.1,.5,d);
        vec3 c=mix(alb,vec3(.75),cl*.85)*(.03+lit*1.3);
        c+=vec3(1.,.9,.7)*pow(max(dot(reflect(-uSun,N),V),0.),40.)*(1.-land)*(1.-cl)*lit*1.5;
        c+=vec3(1.,.6,.25)*land*smoothstep(.72,.85,tri(o*23.).r)*smoothstep(.5,.65,tri(o*3.).b)*(1.-smoothstep(-.2,.05,d))*.35*(1.-cl);
        float f=pow(1.-max(dot(N,V),0.),3.);
        c+=vec3(.15,.4,1.)*(f*1.4+.06)*smoothstep(-.3,.4,d);
        gl_FragColor=vec4(c*.55,1.); }`,
  }));
  m.position.set(-250, -R - 420, -500); m.rotation.set(.4, 1, .2);
  const atm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 64, 48), new THREE.ShaderMaterial({
    uniforms: { uSun: { value: env.dir } }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform vec3 uSun; varying vec3 vN; varying vec3 vW; void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vW); float f=clamp(-dot(N,V)/.33,0.,1.); gl_FragColor=vec4(vec3(.2,.5,1.2)*f*f*f*smoothstep(-.4,.4,dot(N,uSun))*1.5,1.); }',
  }));
  atm.position.copy(m.position);
  V.scene.add(m, atm);
  V.R.camera.far = 6000; V.R.camera.near = .5; V.R.camera.updateProjectionMatrix();
  // drifting dust gives a sense of motion
  const r = rng(3), dust = Array.from({ length: 120 }, () => [r.sym(150), r.range(-40, -5), r.sym(150)]);
  return { update(dt) { m.rotation.y += dt * .004; const c = V.camAt; for (const d of dust) { const x = ((d[0] - c.x) % 300 + 450) % 300 - 150 + c.x, z = ((d[2] - c.z) % 300 + 450) % 300 - 150 + c.z; V.fx.glow(x, d[1], z, .5, DUST, .8); } } };
}
const DUST = [.5, .6, .9];

// ------------------------------------------------------------------ islands
function islands(V) {
  const I = [[-60, -330, 110, 50], [150, 320, 90, 35], [480, -260, 140, 70], [-520, 240, 130, 60], [60, -150, 30, 8], [-40, 170, 26, 6], [420, 300, 100, 40]];
  const h = (x, z) => { let y = -12; for (const [cx, cz, r, ht] of I) { const d = Math.hypot(x - cx, z - cz) / r + (fbm(x * .02, z * .02, 3, 5) - .5) * .7; if (d < 1.3) y = Math.max(y, (1 - d) * 14 + smooth(1 - d) * ht * (.4 + ridged(x * .015, z * .015, 3, 2))); } return Math.max(-12, y); };
  const t = terrain({ size: 1500, seg: Math.round(V.R.q.terrain * 1.4), h, kind: 'grass', over: { sand: 4 } }); V.scene.add(t);
  const r = rng(9), L = [];
  for (let i = 0; i < 500 * V.R.q.density; i++) { const [cx, cz, R] = I[i % I.length], x = cx + r.sym(R), z = cz + r.sym(R), y = h(x, z); if (y > 4) L.push({ m: y < 12 ? 'palm' : 'pinefar', x, y, z, s: r.range(1.8, 3), ry: r() * 6 }); }
  const herd = scatter(V.scene, L, false);
  return { ready: t.userData.ready, dispose: () => herd.dispose() };
}

// ------------------------------------------------------------------ clouds
/** Soft lit billboards for cloud masses. */
function cloudBank(scene, n, lit, shade) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const P = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage), A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iP', P); g.setAttribute('iA', A); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { tN: { value: noise() }, uTime: U.uTime, uLit: { value: new THREE.Color(...lit) }, uShade: { value: new THREE.Color(...shade) }, uWarm: { value: 0 } },
    vertexShader: 'attribute vec4 iP; attribute vec4 iA; varying vec2 vUv; varying vec4 vA; void main(){ vUv=position.xy; vA=iA; vec4 mv=viewMatrix*vec4(iP.xyz,1.); mv.xy+=position.xy*iP.w; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform sampler2D tN; uniform float uTime,uWarm; uniform vec3 uLit,uShade; varying vec2 vUv; varying vec4 vA;
      float f(vec2 p){ return texture2D(tN,p*.6).r*.65+texture2D(tN,p*1.9+.3).g*.27+texture2D(tN,p*5.1).b*.08; }
      void main(){ vec2 p=vUv*.35+vA.xy+vec2(uTime*.004,0.); float r=length(vUv)*2.; float n=f(p);
        float d=smoothstep(.0,.55,(1.-r)*1.1+(n-.5)*.9-.25);
        float l=clamp(.5+vUv.y*1.3+(n-f(p+vec2(.02,.04)))*3.+vA.w,0.,1.);
        vec3 c=mix(uShade,uLit,l)+vec3(1.,.7,.35)*uWarm*(1.-r)*.8;
        gl_FragColor=vec4(c,d*vA.z); }` }));
  m.frustumCulled = false; m.renderOrder = 3; scene.add(m);
  return { m, set(i, x, y, z, s, a, b, al, l) { P.array.set([x, y, z, s], i * 4); A.array.set([a, b, al, l], i * 4); }, flush() { P.needsUpdate = A.needsUpdate = true; } };
}
function clouds(V, sim) {
  const r = rng(21), per = Math.max(6, Math.round(14 * V.R.q.density));
  const puffs = [];
  [...sim.clouds].sort((a, b) => a.z - b.z).forEach(c => { for (let i = 0; i < per; i++) { const u = r.sym(1), y = r() * (1 - Math.abs(u) * .8); puffs.push({ c, x: u * c.s * 1.4, y: y * c.s * .5, z: r.sym(c.s * .3), s: c.s * r.range(.7, 1.2), a: r(), b: r(), l: y * .5 - .2 }); } });
  const bank = cloudBank(V.scene, puffs.length, [1.9, 1.85, 1.8], [.55, .62, .78]);
  const N = Math.round(90 * Math.max(.5, V.R.q.density)), col = Array.from({ length: N }, (_, i) => ({ u: i / N, a: r() * 6.283, d: r(), p: r(), q: r(), s: r.range(.8, 1.3) }));
  const pillar = cloudBank(V.scene, N, [2.1, 1.95, 1.75], [.6, .6, .72]); pillar.m.renderOrder = 4;
  const glow = shaft(V.scene, [0, 160, 0], [0, 0, 0], 10, 7, 0xffe0a0, .6);
  let k = 0;
  return {
    update(dt) {
      const t = V.time, P = sim.pillar; k = damp(k, P.on ? 1 : 0, 4, dt || 1);
      puffs.forEach((p, i) => bank.set(i, p.c.x + p.x, p.c.y + p.y, p.c.z + p.z, p.s, p.a, p.b, .9, p.l)); bank.flush();
      const g = sim.h(P.x, P.z);
      col.forEach((p, i) => { const u = (p.u + t * .03) % 1, a = p.a + t * .5 + u * 7, rad = (3 + u * 4 + smooth((u - .75) / .25) * 22) * (.3 + p.d * .7);
        pillar.set(i, P.x + Math.cos(a) * rad, g + u * 120, P.z + Math.sin(a) * rad, (13 + u * 16) * p.s, p.p, p.q, .85 * smooth(u * 14) * smooth((1 - u) * 6), Math.cos(a - 2.5) * .3); });
      pillar.flush(); pillar.m.material.uniforms.uWarm.value = .25 + k * .6;
      glow.position.set(P.x, g + 160, P.z); glow.material.uniforms.uK.value = .3 + k * .6;
    },
  };
}

export const SETS = { temple, road, planet, islands, clouds };
