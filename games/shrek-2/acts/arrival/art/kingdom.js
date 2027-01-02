// Landmarks of Far Far Away shared by the city and the night sky: the hillside sign and billboards.
import * as THREE from '../../../vendor/three.module.min.js';
import { canvasTex, fitText, SERIF } from './dress.js';
import { shade } from './mat.js';

// Big white letters on a hillside. Returns a group centred on the text, facing +Z.
export function hillsideSign(S, w = 160, lit = 0) {
  const t = canvasTex(2048, 256, (x, W, H) => { fitText(x, 'FAR FAR AWAY', W / 2, H / 2 + 8, W - 40, H - 20, { max: 400, color: '#ffffff', font: '"Arial Black", Impact, ' + SERIF, weight: '900' }); });
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(w, w / 8);
  const front = shade(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, color: '#ffffff', roughness: 0.6, emissive: '#fff4e0', emissiveMap: t, emissiveIntensity: 0.25 + lit }), { lite: true });
  const back = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, color: '#8a8478', roughness: 0.8 });
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geo, i ? back : front); m.position.z = -i * w * 0.004; g.add(m); }
  S.onDispose(() => { t.dispose(); geo.dispose(); front.dispose(); back.dispose(); });
  return g;
}

// An invented advertisement for the Fairy Godmother's services.
export function billboardTex() {
  return canvasTex(1024, 460, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a1a48'); gr.addColorStop(1, '#5a2a6a'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,230,255,${0.2 + (i % 5) * 0.12})`; x.beginPath(); x.arc((i * 197) % w, (i * 113) % h, 1 + (i % 4), 0, 7); x.fill(); }
    // wand and sparkle burst
    x.save(); x.translate(800, 230);
    const r = x.createRadialGradient(0, -60, 5, 0, -60, 200); r.addColorStop(0, 'rgba(255,220,255,0.9)'); r.addColorStop(1, 'rgba(255,120,220,0)'); x.fillStyle = r; x.fillRect(-220, -280, 440, 440);
    x.strokeStyle = '#f0e0c0'; x.lineWidth = 16; x.lineCap = 'round'; x.beginPath(); x.moveTo(-90, 170); x.lineTo(0, -60); x.stroke();
    x.fillStyle = '#ffe070'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 34 : 80; x.lineTo(Math.cos(a) * q, -60 + Math.sin(a) * q); } x.fill();
    for (const [bx, by, br] of [[-150, -120, 30], [120, 60, 40], [90, 150, 20], [-160, 40, 22]]) { x.strokeStyle = 'rgba(220,240,255,0.8)'; x.lineWidth = 4; x.beginPath(); x.arc(bx, by, br, 0, 7); x.stroke(); }
    x.restore();
    fitText(x, 'WISHES', 330, 120, 560, 150, { color: '#ff70b0', stroke: '#3a0a2a' });
    fitText(x, 'granted daily', 330, 235, 520, 100, { color: '#f8e8c0', style: 'italic' });
    fitText(x, 'by your Fairy Godmother', 330, 330, 520, 56, { color: '#e0c8ff', weight: 'normal' });
    fitText(x, 'Terms apply. Expires at midnight.', 330, 405, 420, 30, { color: '#b8a0d0', weight: 'normal' });
  });
}

// Round emblem of the drive-through.
export function friarTex() {
  return canvasTex(512, 512, (x, w, h) => {
    const g = x.createRadialGradient(256, 220, 20, 256, 256, 260); g.addColorStop(0, '#d8482e'); g.addColorStop(1, '#7a1e18'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#f4c850'; x.lineWidth = 14; x.beginPath(); x.arc(256, 256, 232, 0, 7); x.stroke();
    x.lineWidth = 4; x.beginPath(); x.arc(256, 256, 212, 0, 7); x.stroke();
    fitText(x, 'Friar', 256, 175, 330, 150, { color: '#ffe08a', stroke: '#4a100c', style: 'italic' });
    fitText(x, 'Tuck-In', 256, 300, 380, 130, { color: '#ffe08a', stroke: '#4a100c', style: 'italic' });
    fitText(x, 'FEASTS TO GO', 256, 395, 230, 40, { color: '#fff0d0' });
  });
}

// One panel of the glowing menu. i: 0 fries, 1 squire's meal, 2 nuggets.
export function menuTex(i) {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#f6e6c0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#a02a20'; x.lineWidth = 10; x.strokeRect(8, 8, w - 16, h - 16);
    const blob = (cx, cy, rx, ry, c) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fill(); };
    if (i === 0) {
      x.fillStyle = '#f0b830'; for (let k = 0; k < 9; k++) { x.save(); x.translate(84 + k * 11, 110); x.rotate((k - 4) * 0.06); x.fillRect(-5, -70 + (k % 3) * 10, 10, 80); x.restore(); }
      x.fillStyle = '#c8302a'; x.beginPath(); x.moveTo(76, 95); x.lineTo(180, 95); x.lineTo(165, 180); x.lineTo(91, 180); x.fill(); blob(128, 135, 16, 16, '#f4c850');
    } else if (i === 1) {
      x.fillStyle = '#c8302a'; x.beginPath(); x.moveTo(70, 90); x.lineTo(186, 90); x.lineTo(176, 180); x.lineTo(80, 180); x.fill();
      x.fillStyle = '#a8201c'; x.beginPath(); x.moveTo(70, 90); x.lineTo(100, 50); x.lineTo(156, 50); x.lineTo(186, 90); x.fill();
      x.fillStyle = '#f4c850'; x.beginPath(); x.moveTo(108, 108); x.lineTo(148, 108); x.lineTo(148, 140); x.lineTo(128, 162); x.lineTo(108, 140); x.fill();
      x.fillStyle = '#2c4a9a'; x.fillRect(124, 110, 8, 44); x.fillRect(110, 124, 36, 8);
    } else {
      blob(128, 165, 80, 18, '#c8b898');
      for (const [a, b] of [[85, 150], [128, 155], [170, 148], [105, 120], [150, 120], [128, 92]]) { blob(a, b, 26, 20, '#c87a28'); blob(a - 6, b - 6, 12, 7, '#e8a848'); }
      x.fillStyle = '#e84a20'; x.beginPath(); x.moveTo(128, 30); x.quadraticCurveTo(160, 60, 128, 72); x.quadraticCurveTo(96, 60, 128, 30); x.fill();
    }
    fitText(x, ['Ogre Fries', "Squire's Meal", 'Dragon Nuggets'][i], 128, 215, 220, 40, { color: '#7a1e18' });
  });
}
