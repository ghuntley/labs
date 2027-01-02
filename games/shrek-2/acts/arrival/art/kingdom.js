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
