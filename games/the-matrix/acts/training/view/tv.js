// Animated picture for the Construct television. channel: 0 off, 1 city, 2 ruins, 3 static, 4 towers.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng, once } from './tex.js';

function still(kind) {
  return once('tv' + kind, () => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), r = rng(kind * 9);
    const g = x.createLinearGradient(0, 0, 0, 256);
    const pal = { 1: ['#5d7a6c', '#b8c8b0', '#2c3a34'], 2: ['#0c1418', '#4a6670', '#0a0e10'], 4: ['#061418', '#1c4a50', '#0a1a1e'] }[kind];
    g.addColorStop(0, pal[0]); g.addColorStop(0.8, pal[1]); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    if (kind === 2) for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(10,16,20,${r() * .5})`; x.beginPath(); x.ellipse(r() * 512, r() * 120, 60 + r() * 60, 15 + r() * 20, 0, 0, 7); x.fill(); }
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 26; i++) {
      const w = 14 + r() * 30, h = 50 + r() * 150 - layer * 30, px = r() * 512;
      x.fillStyle = layer === 2 ? pal[2] : kind === 1 ? `rgb(${90 - layer * 30},${110 - layer * 30},${100 - layer * 30})` : `rgb(${40 - layer * 14},${60 - layer * 18},${66 - layer * 18})`;
      for (const o of [0, -512]) {
        x.beginPath(); x.moveTo(px + o, 256); x.lineTo(px + o, 256 - h);
        if (kind === 2) { x.lineTo(px + o + w * .3, 256 - h - 14); x.lineTo(px + o + w * .5, 256 - h + 20); x.lineTo(px + o + w * .8, 256 - h + 4); }
        x.lineTo(px + o + w, 256 - h + (kind === 2 ? 30 : 0)); x.lineTo(px + o + w, 256); x.fill();
      }
      for (let j = 0; j < h - 10; j += kind === 4 ? 8 : 7) { x.fillStyle = kind === 4 ? 'rgba(255,80,90,.8)' : 'rgba(220,240,220,.35)'; if (kind === 4) x.fillRect(px - 3, 256 - h + j, w + 6, 2); else if (kind === 1) for (let q = 3; q < w - 4; q += 6) x.fillRect(px + q, 256 - h + j + 4, 3, 4); }
    }
    return c;
  });
}

export function tvScreen() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192; const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  let acc = 1, last = -1;
  const noise = x.createImageData(128, 96), nc = document.createElement('canvas'); nc.width = 128; nc.height = 96; const nx = nc.getContext('2d');
  mat.userData.draw = (chan, t, dt) => {
    chan = chan > 0 && chan <= 4 ? chan : chan > 4 ? 3 : 0; acc += dt; if (acc < 1 / 15 && chan === last) return; acc = 0; last = chan;
    if (!chan) { const g = x.createLinearGradient(0, 0, 256, 192); g.addColorStop(0, '#3a403c'); g.addColorStop(1, '#121513'); x.fillStyle = g; x.fillRect(0, 0, 256, 192); }
    else {
      if (chan === 3) { for (let i = 0; i < noise.data.length; i += 4) { const v = Math.random() * 255; noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = v; noise.data[i + 3] = 255; } nx.putImageData(noise, 0, 0); x.drawImage(nc, 0, 0, 256, 192); }
      else { const s = still(chan) , o = (t * 12) % 170; x.drawImage(s, o, 0, 340, 256, 0, 0, 256, 192); if (chan === 2 && Math.sin(t * 2.3) > 0.97) { x.fillStyle = 'rgba(180,220,255,.5)'; x.fillRect(0, 0, 256, 192); } }
      x.fillStyle = 'rgba(0,0,0,.22)'; for (let j = 0; j < 192; j += 3) x.fillRect(0, j, 256, 1);
      x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(0, (t * 40) % 192, 256, 14);
    }
    const v = x.createRadialGradient(128, 96, 60, 128, 96, 170); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.75)'); x.fillStyle = v; x.fillRect(0, 0, 256, 192);
    tex.needsUpdate = true;
  };
  mat.userData.draw(0, 0, 1);
  mat.addEventListener('dispose', () => tex.dispose());
  return mat;
}
