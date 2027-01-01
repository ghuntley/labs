import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { PAD, padSDF, PAD_BOUNDS, padTop } from './shapes.js';
import { sdfGeo, rbox, lathe, slab, roundRect, mesh, tube, smoothProfile } from './geo.js';
import { box, smax, extrude } from './sdf.js';

let shared;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Two-tone shell: the black core is cut analytically per fragment so the
// seam stays crisp at any distance.
const SHELL_GLSL = `
varying vec3 vObj; varying vec3 vObjN;
float sdRB(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
// Signed distance (mm) to the black core, negative inside.
float coreMask(vec3 p){
  float x = abs(p.x), z = p.z;
  // The seam leaves the touchpad corner, sweeps over the stick and runs down the grip.
  float u = clamp((z+13.)/75., 0., 1.);
  float lim = 24.5 + 19.*smoothstep(0.,0.36,u) + 19.*smoothstep(0.18,1.05,u);
  float side = (x - lim)*0.85;
  float front = (-12.5 - z);
  float d = max(side, front);
  // soften the corner
  float k = 4.; float hh = clamp(.5+.5*(side-front)/k,0.,1.); d = mix(front, side, hh)+k*hh*(1.-hh);
  // the lower shell is black across the middle and under the grips' inner half
  float under = smoothstep(0., -12., p.y + 20.*clamp((z+10.)/60.,0.,1.)*smoothstep(28.,48.,x));
  return d - under*9.0;
}
float touchMask(vec2 p){
  // trapezoid, wider at the front
  float w = mix(27.5, 23.5, clamp((p.y+46.)/34.,0.,1.));
  return sdRB(vec2(p.x, p.y+29.), vec2(w, 17.), 4.5);
}
`;

function shellMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.35 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position*1000.; vObjN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SHELL_GLSL)
      .replace('#include <color_fragment>', `
        float cm = coreMask(vObj);
        float aa = fwidth(cm)*0.8+0.05;
        float core = 1.-smoothstep(-aa, aa, cm);
        vec3 white = vec3(0.80,0.81,0.83);
        vec3 black = vec3(0.018,0.019,0.023);
        // fine grip texture on the black core
        vec2 gp = vObj.xz*1.6; float grip = (sin(gp.x*3.1)*sin(gp.y*3.1))*0.5+0.5;
        grip *= 1.-smoothstep(0.3,1.2,fwidth(gp.x));
        vec3 col = mix(white, black*(0.85+0.5*grip), core);
        float seam = 1.-smoothstep(0.0, 0.7+aa, abs(cm));
        col *= 1.-0.6*seam;
        // parting line around the shell
        float tg = clamp((vObj.z+10.)/60.,0.,1.2)*smoothstep(28.,48.,abs(vObj.x));
        float part = 1.-smoothstep(0.0,0.45+fwidth(vObj.y), abs(vObj.y - (4. - 20.*(tg*tg*.55+tg*.45))));
        col *= 1.-0.35*part*(1.-core);
        // touchpad outline
        float tm = touchMask(vObj.xz);
        float onTop = smoothstep(8., 12., vObj.y);
        float tseam = (1.-smoothstep(0.1, 0.6+fwidth(tm), abs(tm)))*onTop;
        float inT = (1.-smoothstep(-0.3,0.3,tm))*onTop;
        col = mix(col, col*vec3(0.97,0.97,0.98), inT);
        col *= 1.-0.75*tseam;
        // speaker grille
        vec2 sp = vObj.xz - vec2(0., -5.);
        vec2 cell = vec2(2.6, 2.3); vec2 gi = floor(sp/cell+0.5);
        vec2 sc = sp - gi*cell; sc.x -= 0.;
        float inG = step(abs(gi.x)+abs(gi.y)*0.9, 3.6)*step(abs(gi.y),1.1);
        float hole = (1.-smoothstep(0.55,0.85,length(sc)))*inG*onTop;
        col = mix(col, vec3(0.0), hole*0.9);
        // stick well darkening
        float well = 1.-smoothstep(11.,13.,length(vec2(abs(vObj.x)-25.5, vObj.z-12.)));
        col *= 1.-0.7*well*smoothstep(19.,15.,vObj.y);
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.34, 0.42+0.2*grip, core); roughnessFactor = mix(roughnessFactor, 0.5, inT);');
  };
  m.customProgramCacheKey = () => 'padshell';
  return m;
}

function glyph(kind) {
  return canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#c9ccd2'; c.fillRect(0, 0, w, h);
    const g = c.createRadialGradient(64, 64, 10, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(120,125,135,.4)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#5d6470'; c.lineWidth = 9; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath();
    if (kind === 0) { c.moveTo(64, 34); c.lineTo(94, 86); c.lineTo(34, 86); c.closePath(); }
    if (kind === 1) c.arc(64, 64, 27, 0, Math.PI * 2);
    if (kind === 2) { c.moveTo(42, 42); c.lineTo(86, 86); c.moveTo(86, 42); c.lineTo(42, 86); }
    if (kind === 3) c.rect(40, 40, 48, 48);
    c.stroke();
  });
}

function build(detail) {
  const h = detail === 'lite' ? 0.005 : detail ? 0.0016 : 0.003;
  detail = detail === true;
  const body = sdfGeo(padSDF, PAD_BOUNDS[0], PAD_BOUNDS[1], h);
  // stick
  const stick = lathe([[0, 0.002], [0.0112, 0.002], [0.0112, 0.0045], [0.0104, 0.0068], [0.0086, 0.0088], [0.0062, 0.0102], [0.0046, 0.0108], [0.0043, 0.0118], [0.0043, 0.0136], [0.0052, 0.0142], [0.0088, 0.0148], [0.0097, 0.0156], [0.0099, 0.0172], [0.0096, 0.0182], [0.0088, 0.0186], [0.0078, 0.0185], [0.007, 0.0179], [0.005, 0.0175], [0, 0.0173]], detail ? 40 : 16);
  // trigger: local to hinge
  const trigF = (x, y, z) => {
    x *= 1000; y *= 1000; z *= 1000;
    // a curved paddle hanging from the hinge
    const w = 10 - 2.2 * Math.min(1, Math.max(0, (-y - 6) / 14));
    // side profile: quarter disc around the hinge, hollowed for the fingertip
    let prof = len(y + 2, z + 2) - 19.5;
    prof = smax(prof, -(len(y + 6, z + 46) - 28.5), 3);
    prof = smax(prof, y - 1, 3);
    prof = smax(prof, z - 0, 3);
    prof = smax(prof, -(y + 21) , 4);
    const d = extrude(prof, x, w, 3.5);
    return d / 1000;
  };
  const len = Math.hypot;
  const trig = sdfGeo(trigF, [-0.013, -0.025, -0.025], [0.013, 0.004, 0.003], detail ? 0.0012 : 0.003);
  const bumpF = (x, y, z) => {
    x *= 1000; y *= 1000; z *= 1000;
    const bend = (x * x) / 45;
    return box(x, y + bend * 0.3, z - bend, 12.5, 4.3, 5.5, 3.6) / 1000;
  };
  const bumper = sdfGeo(bumpF, [-0.015, -0.008, -0.008], [0.015, 0.007, 0.012], detail ? 0.001 : 0.003);
  const btn = lathe([[0, -0.002], [0.0051, -0.002], [0.0051, 0.0018], [0.0048, 0.0026], [0.0041, 0.003], [0, 0.0032]], 28);
  // planar uv for glyph
  const p = btn.attributes.position, uv = btn.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.0104 + 0.5, -p.getZ(i) / 0.0104 + 0.5);
  // d-pad key pointing toward -y in shape space (toward centre)
  const s = new THREE.Shape();
  s.moveTo(0, -0.0055); s.lineTo(0.0042, -0.0015); s.lineTo(0.0042, 0.0045); s.quadraticCurveTo(0.0042, 0.0055, 0.0032, 0.0055);
  s.lineTo(-0.0032, 0.0055); s.quadraticCurveTo(-0.0042, 0.0055, -0.0042, 0.0045); s.lineTo(-0.0042, -0.0015); s.closePath();
  const dpad = slab(s, 0.005, 0.0011, 6); dpad.rotateX(-Math.PI / 2);
  const pill = slab(roundRect(0.0042, 0.0085, 0.002), 0.003, 0.0008, 6); pill.rotateX(-Math.PI / 2);
  const home = slab(roundRect(0.011, 0.0065, 0.003), 0.003, 0.0008, 6); home.rotateX(-Math.PI / 2);
  const mute = slab(roundRect(0.009, 0.0026, 0.0012), 0.002, 0.0005, 4); mute.rotateX(-Math.PI / 2);

  // light strips hugging the touchpad
  const strip = side => {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const z = -40 + i * 2.9, w = 27.5 + (23.5 - 27.5) * Math.min(1, Math.max(0, (z + 46) / 34)) + 1.3;
      pts.push([side * w / 1000, surfaceY(side * w, z) / 1000 + 0.0002, z / 1000]);
    }
    return tube(pts, 0.0009, 20, 6);
  };
  const strips = [strip(-1), strip(1)];
  const mats = {
    shell: shellMaterial(),
    dark: new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.55 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1c1d21, roughness: 0.8 }),
    trig: new THREE.MeshPhysicalMaterial({ color: 0x1a1b20, roughness: 0.35, clearcoat: 0.4 }),
    clear: new THREE.MeshPhysicalMaterial({ color: 0xaeb3bc, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 }),
    glyphs: [0, 1, 2, 3].map(k => new THREE.MeshPhysicalMaterial({ map: glyph(k), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 })),
  };
  return { body, stick, trig, bumper, btn, dpad, pill, home, mute, strips, mats };
}

export function surfaceY(x, z) { // mm, top surface height
  let y = 26;
  for (let i = 0; i < 60; i++) { const d = padSDF(x / 1000, y / 1000, z / 1000) * 1000; if (d < 0.02) break; y -= d; }
  return y;
}

// Face button offsets: 0 triangle (up), 1 circle (right), 2 cross (down), 3 square (left)
export const FACE_DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function makeController(detail = true, lightColor = 0x2f7bff) {
  shared ??= {};
  const S = (shared[detail] ??= build(detail));
  const g = new THREE.Group();
  mesh(S.body, S.mats.shell, 0, 0, 0, g);
  const sticks = [], trigs = [], bumpers = [], buttons = [], dpad = [];
  for (const s of [-1, 1]) {
    const st = new THREE.Group(); st.position.set(s * PAD.stick[0], PAD.stick[1], PAD.stick[2]); g.add(st);
    mesh(S.stick, S.mats.rubber, 0, 0, 0, st); sticks.push(st);
    const tr = new THREE.Group(); tr.position.set(s * PAD.trig[0], PAD.trig[1], PAD.trig[2]); g.add(tr);
    mesh(S.trig, S.mats.trig, 0, 0, 0, tr); trigs.push(tr);
    bumpers.push(mesh(S.bumper, S.mats.trig, s * PAD.bumper[0], PAD.bumper[1], PAD.bumper[2], g));
    const py = surfaceY(33.5, -33) / 1000;
    const pl = mesh(S.pill, S.mats.clear, s * 0.0335, py, -0.033, g); pl.rotation.z = -s * 0.12;
  }
  FACE_DIRS.forEach(([dx, dz], i) => {
    const x = PAD.face[0] + dx * PAD.faceGap, z = PAD.face[2] + dz * PAD.faceGap;
    const y = surfaceY(x * 1000, z * 1000) / 1000 - 0.0008;
    const b = mesh(S.btn, S.mats.glyphs[i], x, y, z, g); b.userData.y = y; buttons.push(b);
    const x2 = -PAD.face[0] + dx * 0.0095, z2 = PAD.face[2] + dz * 0.0095;
    const y2 = surfaceY(x2 * 1000, z2 * 1000) / 1000 - 0.0002;
    const k = mesh(S.dpad, S.mats.clear, x2, y2, z2, g); k.rotation.y = -i * Math.PI / 2; k.userData.y = y2; dpad.push(k);
  });
  mesh(S.home, S.mats.trig, 0, surfaceY(0, 8) / 1000 - 0.0003, 0.008, g);
  mesh(S.mute, S.mats.clear, 0, surfaceY(0, 15.5) / 1000 - 0.0004, 0.0155, g);
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(lightColor), toneMapped: false });
  for (const st of S.strips) { const m = mesh(st, light, 0, 0, 0, g); m.castShadow = false; }
  const base = new THREE.Color(lightColor);
  const api = {
    group: g, sticks, trigs, buttons,
    set({ lx = 0, ly = 0, rx = 0, ry = 0, lt = 0, rt = 0, btn = -1, press = 0, glow = 1 }) {
      sticks[0].rotation.set(-ly * PAD.stickTilt, 0, -lx * PAD.stickTilt);
      sticks[1].rotation.set(-ry * PAD.stickTilt, 0, -rx * PAD.stickTilt);
      trigs[0].rotation.x = -lt * PAD.trigSwing; trigs[1].rotation.x = -rt * PAD.trigSwing;
      buttons.forEach((b, i) => { b.position.y = b.userData.y - (i === btn ? press * 0.0016 : 0); });
      light.color.copy(base).multiplyScalar(0.08 + glow * 2.2);
    },
  };
  api.set({ glow: 0 });
  return api;
}
