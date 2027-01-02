// Wordless advertising art, drawn once into an atlas. The words of the feed stay at the edges of the screen.
import * as THREE from './three.js';
import { rng } from '../util.js';
import { U } from './materials.js';

export const AD_COLORS = [['#ff2e88', '#ffb020'], ['#20c0ff', '#7040ff'], ['#ff5020', '#ffd020'], ['#30e080', '#1080c0'], ['#a040ff', '#ff40c0'], ['#ffd020', '#ff6020']];
const W = 512, H = 288, COLS = 4, ROWS = 4;

function star(c, x, y, r, n = 12, k = 0.75) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, q = i % 2 ? r * k : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath();
}
const ICONS = [
  // sneaker
  c => { c.beginPath(); c.moveTo(-90, 40); c.lineTo(-85, -40); c.quadraticCurveTo(-50, -20, -25, -55); c.quadraticCurveTo(10, -5, 80, 5); c.quadraticCurveTo(105, 15, 100, 40); c.closePath(); c.fill(); c.fillStyle = '#0006'; c.fillRect(-92, 28, 194, 14); c.lineWidth = 8; c.strokeStyle = '#0006'; c.beginPath(); c.moveTo(-50, 15); c.quadraticCurveTo(0, 10, 40, -5); c.stroke(); },
  // can
  c => { c.beginPath(); c.roundRect ? c.roundRect(-42, -85, 84, 170, 16) : c.rect(-42, -85, 84, 170); c.fill(); c.fillStyle = '#0005'; c.beginPath(); c.moveTo(-42, 10); c.bezierCurveTo(-10, -30, 10, 40, 42, 0); c.lineTo(42, 30); c.bezierCurveTo(10, 70, -10, 0, -42, 40); c.fill(); c.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(60 + (i % 2) * 25, 50 - i * 25, 6 + i * 2, 0, 7); c.fill(); } },
  // upcar
  c => { c.beginPath(); c.moveTo(-120, 20); c.quadraticCurveTo(-120, -10, -60, -15); c.quadraticCurveTo(-20, -60, 40, -50); c.quadraticCurveTo(80, -40, 100, -15); c.quadraticCurveTo(130, -10, 125, 20); c.closePath(); c.fill(); c.fillStyle = '#0007'; c.beginPath(); c.moveTo(-45, -18); c.quadraticCurveTo(-10, -48, 35, -42); c.quadraticCurveTo(65, -35, 80, -18); c.fill(); c.fillStyle = '#fff'; for (const x of [-70, 70]) { c.beginPath(); c.ellipse(x, 45, 30, 7, 0, 0, 7); c.fill(); } },
  // burger
  c => { c.beginPath(); c.arc(0, -5, 85, Math.PI, 0); c.fill(); c.fillRect(-88, 8, 176, 22); c.fillRect(-82, 42, 164, 30); c.fillStyle = '#0005'; for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(-50 + i * 17, -40 - (i % 2) * 18, 6, 3, i, 0, 7); c.fill(); } },
  // planet
  c => { c.beginPath(); c.arc(0, 0, 60, 0, 7); c.fill(); c.lineWidth = 12; c.strokeStyle = '#fff'; c.beginPath(); c.ellipse(0, 0, 115, 28, -0.3, 0, 7); c.stroke(); c.fillStyle = '#0004'; c.beginPath(); c.arc(-20, -15, 14, 0, 7); c.arc(20, 20, 9, 0, 7); c.fill(); },
  // gift
  c => { c.fillRect(-70, -20, 140, 100); c.fillRect(-80, -50, 160, 34); c.fillStyle = '#0005'; c.fillRect(-14, -50, 28, 130); c.lineWidth = 12; c.strokeStyle = '#fff'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 28, -68, 26, 16, s * 0.4, 0, 7); c.stroke(); } },
  // smiley
  c => { c.beginPath(); c.arc(0, 0, 85, 0, 7); c.fill(); c.fillStyle = '#000a'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 30, -22, 11, 18, 0, 0, 7); c.fill(); } c.strokeStyle = '#000a'; c.lineWidth = 12; c.beginPath(); c.arc(0, 5, 50, 0.2, Math.PI - 0.2); c.stroke(); },
  // game pad
  c => { c.beginPath(); c.ellipse(0, 0, 110, 60, 0, 0, 7); c.fill(); c.fillStyle = '#0008'; c.fillRect(-75, -10, 55, 18); c.fillRect(-56, -29, 18, 56); for (const [x, y] of [[45, -15], [70, 5], [45, 22]]) { c.beginPath(); c.arc(x, y, 10, 0, 7); c.fill(); } },
  // bolt
  c => { c.beginPath(); c.moveTo(20, -100); c.lineTo(-55, 15); c.lineTo(-5, 15); c.lineTo(-25, 100); c.lineTo(60, -20); c.lineTo(8, -20); c.closePath(); c.fill(); },
  // doughnut
  c => { c.lineWidth = 50; c.strokeStyle = '#fff'; c.beginPath(); c.arc(0, 0, 58, 0, 7); c.stroke(); c.lineWidth = 6; c.strokeStyle = '#0006'; for (let i = 0; i < 14; i++) { const a = i * 0.45, r = 50 + (i % 3) * 9; c.beginPath(); c.moveTo(Math.cos(a) * r, Math.sin(a) * r); c.lineTo(Math.cos(a + 0.1) * (r + 8), Math.sin(a + 0.1) * (r + 8)); c.stroke(); } },
  // music
  c => { c.beginPath(); c.ellipse(-50, 55, 30, 22, -0.3, 0, 7); c.ellipse(50, 40, 30, 22, -0.3, 0, 7); c.fill(); c.fillRect(-32, -60, 14, 115); c.fillRect(68, -80, 14, 120); c.beginPath(); c.moveTo(-32, -60); c.lineTo(82, -85); c.lineTo(82, -55); c.lineTo(-32, -30); c.fill(); },
  // shirt
  c => { c.beginPath(); c.moveTo(-30, -80); c.quadraticCurveTo(0, -55, 30, -80); c.lineTo(95, -45); c.lineTo(75, -5); c.lineTo(50, -18); c.lineTo(50, 85); c.lineTo(-50, 85); c.lineTo(-50, -18); c.lineTo(-75, -5); c.lineTo(-95, -45); c.closePath(); c.fill(); c.fillStyle = '#0005'; star(c, 0, 15, 28, 5, 0.45); c.fill(); },
  // eye
  c => { c.beginPath(); c.moveTo(-120, 0); c.quadraticCurveTo(0, -110, 120, 0); c.quadraticCurveTo(0, 110, -120, 0); c.fill(); c.fillStyle = '#000a'; c.beginPath(); c.arc(0, 0, 38, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(12, -12, 11, 0, 7); c.fill(); },
  // brain-ish spiral
  c => { c.lineWidth = 14; c.strokeStyle = '#fff'; c.beginPath(); for (let a = 0; a < 18; a += 0.1) c.lineTo(Math.cos(a) * a * 5, Math.sin(a) * a * 5); c.stroke(); },
  // house
  c => { c.beginPath(); c.moveTo(-100, -5); c.lineTo(0, -90); c.lineTo(100, -5); c.closePath(); c.fill(); c.fillRect(-70, -10, 140, 95); c.fillStyle = '#0007'; c.fillRect(-18, 25, 36, 60); c.fillRect(30, 10, 26, 26); },
  // crown
  c => { c.beginPath(); c.moveTo(-90, 60); c.lineTo(-100, -50); c.lineTo(-45, 0); c.lineTo(0, -75); c.lineTo(45, 0); c.lineTo(100, -50); c.lineTo(90, 60); c.closePath(); c.fill(); },
];
export const AD_COUNT = ICONS.length;

let atlas = null, mat = null;
export function adAtlas() {
  if (atlas) return atlas;
  const cv = document.createElement('canvas'); cv.width = W * COLS; cv.height = H * ROWS;
  const c = cv.getContext('2d'), r = rng(11);
  ICONS.forEach((icon, i) => {
    const [a, b] = AD_COLORS[i % 6], x = (i % COLS) * W, y = Math.floor(i / COLS) * H;
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const cx = i % 2 ? W * 0.36 : W * 0.64, cy = H / 2;
    c.fillStyle = '#ffffff22';
    if (i % 3 === 0) for (let k = 0; k < 16; k++) { c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, 600, k * 0.3927, k * 0.3927 + 0.2); c.fill(); }
    else if (i % 3 === 1) for (let k = 0; k < 90; k++) { c.beginPath(); c.arc(r() * W, r() * H, 3 + r() * 10, 0, 7); c.fill(); }
    else for (let k = -10; k < 20; k++) { c.beginPath(); c.moveTo(k * 50, 0); c.lineTo(k * 50 + 22, 0); c.lineTo(k * 50 - 120, H); c.lineTo(k * 50 - 142, H); c.fill(); }
    // blocks that read as a headline from afar
    const bx = i % 2 ? W * 0.64 : W * 0.08;
    c.fillStyle = '#ffffffd0';
    for (let k = 0; k < 3; k++) { const w = 80 + r() * 70; c.fillRect(bx, 70 + k * 44, w, k ? 18 : 30); }
    c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect ? c.roundRect(bx, 205, 110, 36, 18) : c.rect(bx, 205, 110, 36); c.fill();
    c.fillStyle = a; c.beginPath(); c.moveTo(bx + 45, 213); c.lineTo(bx + 68, 223); c.lineTo(bx + 45, 233); c.fill();
    c.save(); c.translate(cx, cy); c.rotate((r() - 0.5) * 0.3); c.fillStyle = '#fff'; c.shadowColor = '#0007'; c.shadowBlur = 18; c.shadowOffsetY = 8; icon(c); c.restore();
    c.fillStyle = '#fff200'; star(c, i % 2 ? 60 : W - 60, 58, 42, 14, 0.78); c.fill();
    c.fillStyle = '#e01040'; star(c, i % 2 ? 60 : W - 60, 58, 20, 5, 0.45); c.fill();
    c.strokeStyle = '#ffffffaa'; c.lineWidth = 8; c.strokeRect(4, 4, W - 8, H - 8);
    c.restore();
  });
  atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  return atlas;
}

export function adMaterial() {
  if (mat) return mat;
  mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { tA: { value: adAtlas() }, uTime: U.uTime, uGlow: U.uGlow, uBeat: U.uBeat },
    vertexShader: `attribute float seed; varying vec2 vU; varying vec2 vL; varying float vS;
      void main(){ vU=uv; vL=normal.xy; vS=seed; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tA; uniform float uTime,uGlow,uBeat; varying vec2 vU; varying vec2 vL; varying float vS;
      void main(){ vec3 c=texture2D(tA,vU).rgb;
        float sweep=smoothstep(.12,0.,abs(fract(vL.x*.6+vL.y*.3-uTime*.25+vS)-.5));
        float scan=.88+.12*sin(vL.y*240.);
        float fl=.92+.08*sin(uTime*3.+vS*40.);
        gl_FragColor=vec4((c*scan*fl+sweep*.25)*(1.25+uBeat*.4)*min(uGlow,1.3),1.); }`,
  });
  return mat;
}

// One mesh for many signs.
export function signs(list) {
  const P = [], N = [], T = [], S = [], I = [];
  list.forEach((s, i) => {
    const k = ((s.kind % AD_COUNT) + AD_COUNT) % AD_COUNT, u0 = (k % COLS) / COLS, v0 = 1 - (Math.floor(k / COLS) + 1) / ROWS;
    const c = Math.cos(s.ry), n = Math.sin(s.ry), e = 0.004;
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v]) => {
      const lx = (u - 0.5) * s.w;
      P.push(s.x + lx * c, s.y + (v - 0.5) * s.h, s.z - lx * n); N.push(u, v, 0); S.push((i * 0.618) % 1);
      T.push(u0 + e + u * (1 / COLS - 2 * e), v0 + e + v * (1 / ROWS - 2 * e));
    });
    const o = i * 4; I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('seed', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, adMaterial()); m.userData.own = true;
  return m;
}

// A single loose card, one metre wide.
const cardGeo = new THREE.PlaneGeometry(1, 0.5625), cards = new Map(); let cardMat = null;
export function card(kind) {
  const k = kind % AD_COUNT;
  if (!cards.has(k)) {
    const g = cardGeo.clone(), uv = g.attributes.uv, u0 = (k % COLS) / COLS, v0 = 1 - (Math.floor(k / COLS) + 1) / ROWS;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + 0.004 + uv.getX(i) * (1 / COLS - 0.008), v0 + 0.004 + uv.getY(i) * (1 / ROWS - 0.008));
    cards.set(k, g);
  }
  cardMat ||= new THREE.MeshBasicMaterial({ map: adAtlas(), side: THREE.DoubleSide, color: new THREE.Color(1.4, 1.4, 1.4) });
  return new THREE.Mesh(cards.get(k), cardMat);
}
