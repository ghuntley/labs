import { stage, THREE, TX, instances } from './kit.js';
import { foliage, named, extend, FILM } from './pbr.js';
import { bokeh } from './bokeh.js';

const night = () => TX.once('rnight', () => TX.canvas(1024, 512, (x, w, h) => {
  const r = TX.rng(8), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#020606'); g.addColorStop(0.7, '#081a16'); g.addColorStop(1, '#040a08'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    const bw = 30 + r() * 60, bh = 120 + r() * 300, bx = r() * w; x.fillStyle = `rgb(${6 + r() * 8},${14 + r() * 12},${14 + r() * 10})`; x.fillRect(bx, h - bh, bw, bh);
    for (let j = 8; j < bh; j += 9) for (let q = 4; q < bw - 4; q += 7) if (r() < 0.12) { x.fillStyle = r() < 0.5 ? 'rgba(255,210,150,.5)' : 'rgba(140,230,200,.5)'; x.fillRect(bx + q, h - bh + j, 3, 4); }
  }
  for (let i = 0; i < 30; i++) { const c = ['255,220,160', '160,255,210', '255,255,240'][i % 3], px = r() * w, py = 200 + r() * 300, s = 4 + r() * 14, q = x.createRadialGradient(px, py, 0, px, py, s); q.addColorStop(0, `rgba(${c},.7)`); q.addColorStop(1, `rgba(${c},0)`); x.fillStyle = q; x.fillRect(px - s, py - s, s * 2, s * 2); }
}, { repeat: true }));
const art = () => TX.once('rart', () => TX.canvas(256, 160, (x, w, h) => { const r = TX.rng(12); for (let i = 0; i < 2; i++) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, i ? '#3a4a3a' : '#5a4a30'); g.addColorStop(1, '#14180f'); x.fillStyle = g; x.fillRect(i * 128, 0, 128, h); for (let j = 0; j < 80; j++) { x.fillStyle = `hsla(${30 + r() * 80},25%,${15 + r() * 30}%,.35)`; x.beginPath(); x.ellipse(i * 128 + r() * 128, r() * h, 10 + r() * 25, 4 + r() * 10, r() * 3, 0, 7); x.fill(); } } }));

// Tables beyond the five with diners, and where the harp stands (build_restaurant.py HARP).
const SPARE = [[-7, -6.5], [2.6, 7.0], [-1.6, -6.9], [-7.6, -4.4], [-1.4, -5.0], [2.2, -6.2], [-4.6, -7.2]];

// Cloth shade lit from inside: hottest low in the middle, falling off toward both rims.
function shadeMat(S, color, k) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), side: THREE.DoubleSide });
  const u = { shK: { value: k } }; m.userData.k = u.shK; m.userData.base = k;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec2 shU; varying float shF;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      shU=uv; vec4 wp=vec4(transformed,1.); vec3 wn=normal;
      #ifdef USE_INSTANCING
      wp=instanceMatrix*wp; wn=mat3(instanceMatrix)*wn;
      #endif
      shF=abs(dot(normalize(mat3(modelViewMatrix)*wn),normalize(-mvPosition.xyz)));`);
    sh.fragmentShader = 'uniform float shK; varying vec2 shU; varying float shF;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float v=1.-shU.y, hot=exp(-pow((v-.4)*2.6,2.)); float pl=.9+.1*sin(shU.x*200.);
        diffuseColor.rgb*=shK*(.25+.95*hot)*(.35+.65*shF)*pl*mix(vec3(1.,.7,.45),vec3(1.),hot); }`);
  };
  m.customProgramCacheKey = () => 'tr-shade';
  return m;
}

// Seared crust and cut grain, finer than the vertices carry.
function foodMat() {
  const m = named(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), 'food', false);
  return extend(m, { key: 'food', uniforms: { fdN: { value: TX.noise4() } }, pars: 'uniform sampler2D fdN; vec3 fdB;\n',
    surf: `{ vec2 q=pbP.xz+pbP.y*vec2(.7,1.3); vec4 a=texture2D(fdN,q*22.), b=texture2D(fdN,q*70.+.3);
      float raw=smoothstep(.25,.6,diffuseColor.r/max(diffuseColor.g,.01)*.25-.2);
      float fib=texture2D(fdN,vec2(q.x*30.,q.y*120.)).g;
      diffuseColor.rgb*=mix(.55+.9*a.g*(.6+.8*b.r),.85+.3*fib+.25*a.b,raw);
      roughnessFactor=mix(.38+.3*b.g,.3+.15*fib,raw);
      fdB=vec3(a.g-.5,b.r-.5,b.g-.5)*mix(.9,.35,raw); }`,
    normal: 'normal=normalize(normal+fdB);' });
}

function glassMat() {
  const m = new THREE.MeshStandardMaterial({ ...FILM.params, name: 'crystal', color: 0x101010, roughness: 0.06, metalness: 0, side: THREE.DoubleSide });
  m.userData.atmosphere = false; m.userData.finish = false;
  return extend(m, { key: 'crystal', pars: FILM.pars, surf: 'pbCover=.06; pbSpec=1.6;',
    // a faint warm edge, so the outline survives in the dark
    emit: 'totalEmissiveRadiance+=vec3(.05,.035,.02)*pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),3.);', post: FILM.post, fog: FILM.fog });
}

export async function build(ctx) {
  const S = await stage(ctx, 'tr-restaurant', { rt: { night: () => new THREE.MeshBasicMaterial({ map: night(), color: new THREE.Color(0.5, 0.6, 0.55) }), art: () => named(new THREE.MeshStandardMaterial({ map: art(), roughness: 0.6 }), 'painting', false), leaf: S => foliage(S, 0x24402a),
    glass: glassMat, food: foodMat, shade: S => shadeMat(S, 0xfff0dc, 1.6), shade2: S => shadeMat(S, 0xc8f0d8, 0.9) } });
  S.ambient({ sky: 0x3a5a4a, ground: 0x1a140c, hemi: 0.4, env: 0.2, bg: 0x040605, fog: [0x060a08, 0.03] });
  const A = S.def.anchors, tables = [], chairs = [{ p: A.harp.slice(0, 3), yaw: A.harp[3] }];
  for (const d of ['d1', 'd2', 'd3', 'd4', 'd5']) { const [x, , z] = A[d]; tables.push({ p: [x, 0, z], yaw: Math.PI / 2 }); for (const s of [-1, 1]) chairs.push({ p: [x + s, 0, z], yaw: -s * Math.PI / 2 }); }
  for (const [x, z] of SPARE) { tables.push({ p: [x, 0, z], yaw: 0 }); chairs.push({ p: [x, 0, z - 1], yaw: 0 }, { p: [x, 0, z + 1], yaw: Math.PI }); }
  instances(S, 'table', tables); instances(S, 'chair', chairs, { shadow: true });
  const marks = S.marks(), of = k => marks.filter(m => m[0] === k).map(m => m.slice(1));
  const quiet = { volumetric: 0, fxShare: 0.2 };
  // The lamp on the table pools light on the linen; a narrow downlight picks out the plate.
  const [cx, cy, cz] = of('candle')[0] || [-0.3, 1.08, 0];
  S.light([cx, cy + 0.25, cz], 0xffc890, 0.45, 2.2, { flicker: 'candle', ...quiet });
  S.light([0.7, 2.2, 0.2], 0xffe8d8, 1.3, 5, { target: [0, 0.78, -0.42], angle: 0.14, penumbra: 0.9, shadow: true, only: 'world', beam: false, ...quiet });
  S.light([-0.4, 3.2, 0.2], 0xffd8b0, 1.6, 5, { target: [0, 0.78, 0.4], angle: 0.2, penumbra: 0.9, only: 'world', beam: false, ...quiet });
  // Kept for the gameplay camera and for lower tiers; shot lighting stands these down.
  const skin = { only: 'chars', bounce: 0, volumetric: 0, fxShare: 0, userData: { twin: true } };
  S.light([1.3, 1.7, -0.5], 0xffd8b0, 3, 4, { target: [0, 1.2, -1.05], angle: 0.45, ...skin });
  S.light([1.3, 1.7, 0.5], 0xffd8b0, 3, 4, { target: [0, 1.2, 1.05], angle: 0.45, ...skin });
  S.shotLight({ key: 0.9, rim: 0.9, fill: 0.08, color: '#ffd8b0', rimColor: '#ffd0a0', angle: 70, elevation: 16, flicker: 'candle',
    zone: p => (p[2] > 0.3 ? { key: 0.75, rim: 0.5, angle: 85, elevation: 24, rimColor: '#80c0a8', side: 'short' } : { side: 'short' }) });
  // Small pools over the other tables, and diners barely out of the dark.
  for (const t of tables) {
    const [x, , z] = t.p, near = Math.hypot(x, z) < 7.5;
    if (near) S.light([x, 2.6, z], 0xffd0a0, 5, 4, { target: [x, 0.8, z], angle: 0.6, penumbra: 0.9, beam: false, priority: 0.7, ...quiet });
    S.blob(t.p, 2.4, 2.4, 0.6);
  }
  S.blob([0, 0, 0], 2.6, 2.6, 0.6);
  for (const [x, y, z] of of('teal')) S.light([x - 0.3, 3.4, z - 0.6], 0x60c8b0, 7, 5, { target: [x + 0.4, y - 0.4, z + 1], angle: 0.6, penumbra: 1, beam: false, ...quiet });
  for (const [x, y, z] of of('harp')) S.light([x + 1.6, 3.4, z + 0.9], 0xffe0c0, 16, 6, { target: [x, 1, z], angle: 0.4, penumbra: 0.8, beam: false, ...quiet });
  S.light([7.5, 2.4, 0], 0xffb070, 4, 5, quiet);
  // Cold spill from the tall windows.
  S.light([-8, 2.6, -2.5], 0x50a890, 14, 8, quiet); S.light([-8.5, 2.6, 4], 0x50a890, 6, 8, quiet);
  // Faint green depth behind Cypher.
  S.light([-3.5, 2.6, -6.5], 0x58a088, 8, 6, quiet);
  S.light([-2.2, 2.8, -7.6], 0x58a890, 8, 5, { target: [-3.5, 1.2, -9], angle: 0.8, penumbra: 1, beam: false, ...quiet });
  // Out-of-focus highlights through the depth of the room.
  const r = TX.rng(5), B = [];
  for (const p of of('globe')) B.push([...p, 0xe8fff0, 2.2, 0.07]);
  for (const p of of('sconce')) B.push([...p, 0xffd8a8, 0.8, 0.06]);
  for (const t of tables) B.push([t.p[0], 1.09, t.p[2], 0xd8f4e0, 0.35, 0.06]);
  for (const [x, y, z] of of('chandelier')) for (let i = 0; i < 4; i++) B.push([x + Math.sin(i * 1.57) * 0.5, y, z + Math.cos(i * 1.57) * 0.5, 0xffc890, 0.6, 0.03]);
  for (let i = 0; i < 26; i++) { const w = i % 3, a = (r() - 0.5) * 16; B.push([w === 0 ? -9.7 : a, 1.0 + r() * 1.6, w === 0 ? a : w === 1 ? 8.7 : -8.7, i % 4 ? 0x50c0a0 : 0xffc890, 0.06 + r() * 0.12, 0.05]); }
  for (let i = 0; i < 12; i++) B.push([-6.5 + r() * 5, 0.9 + r() * 1.3, -8.6 + r() * 2.5, i % 5 ? 0x40b090 : 0xd8a070, 0.08 + r() * 0.14, 0.06]);
  for (let i = 0; i < 6; i++) B.push([-6.5 + r() * 3, 0.9 + r() * 1.2, 8.6 - r() * 2, 0x40b090, 0.08 + r() * 0.1, 0.06]);
  bokeh(S, B, { max: 0.045, boost: 3.5, gain: 1 });
  S.glow('flame', 0.5); S.glow('shade', 0.4);
  S.on(() => { const e = S.fb ? 1 : 1 / Math.max(0.5, S.R.steadyExposure || 1); for (const k of ['shade', 'shade2']) { const m = S.mats[k]; if (m) m.userData.k.value = m.userData.base * e; } });
  return S.done();
}
