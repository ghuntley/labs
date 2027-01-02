// Roger's plotting table: a ruled map of London on which each reported strike is marked.
import * as THREE from '../gfx/three.js';
import { rng } from '../core/util.js';

export class Board {
  constructor(scene, t) {
    this.t = t; const W = 1024, H = 732;
    this.base = document.createElement('canvas'); this.base.width = W; this.base.height = H;
    this.cv = document.createElement('canvas'); this.cv.width = W; this.cv.height = H; this.g = this.cv.getContext('2d');
    this.drawMap(this.base.getContext('2d'), W, H);
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.52, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicNodeMaterial({ map: this.tex, color: new THREE.Color(0.85, 0.85, 0.85) }));
    this.mesh.position.set(t.c.x, t.c.y + 0.012, t.c.z); scene.add(this.mesh);
    this.pops = []; this.acc = 1; this.time = 0;
  }
  drawMap(g, W, H) {
    const r = rng(1944);
    g.fillStyle = '#d9ccae'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(120,90,50,${r() * 0.05})`; g.beginPath(); g.arc(r() * W, r() * H, 10 + r() * 60, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(110,130,90,.35)'; for (let i = 0; i < 9; i++) g.fillRect(r() * W, r() * H, 40 + r() * 70, 30 + r() * 50);
    g.strokeStyle = 'rgba(90,70,50,.28)';
    for (let i = 0; i < 160; i++) { g.lineWidth = r() < 0.15 ? 3 : 1; let x = r() * W, y = r() * H, a = r() * 6.3; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { a += (r() - 0.5) * 0.8; x += Math.cos(a) * 40; y += Math.sin(a) * 40; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = 'rgba(80,110,130,.6)'; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); g.moveTo(-20, H * 0.8);
    g.bezierCurveTo(W * 0.2, H * 0.95, W * 0.25, H * 0.5, W * 0.42, H * 0.5); g.bezierCurveTo(W * 0.6, H * 0.48, W * 0.6, H * 0.7, W * 0.72, H * 0.62); g.bezierCurveTo(W * 0.82, H * 0.5, W * 0.9, H * 0.75, W + 20, H * 0.6); g.stroke();
    const N = this.t.N; g.strokeStyle = 'rgba(40,50,80,.55)'; g.lineWidth = 2;
    for (let i = 0; i <= N; i++) { g.beginPath(); g.moveTo(i * W / N, 0); g.lineTo(i * W / N, H); g.moveTo(0, i * H / N); g.lineTo(W, i * H / N); g.stroke(); }
    g.strokeStyle = '#3a2c20'; g.lineWidth = 8; g.strokeRect(0, 0, W, H);
  }
  plot(o) { this.pops.push({ i: o.i, t: 0 }); }
  update(dt, hover) {
    this.time += dt; this.acc += dt; for (const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 0.5);
    if (this.acc < 1 / 30) return; this.acc = 0;
    const g = this.g, t = this.t, W = this.cv.width, H = this.cv.height, cw = W / t.N, ch = H / t.N, C = i => [(i % t.N + 0.5) * cw, (((i / t.N) | 0) + 0.5) * ch];
    g.drawImage(this.base, 0, 0);
    t.cells.forEach((n, i) => {
      if (!n) return; const [x, y] = C(i);
      g.fillStyle = `rgba(150,30,20,${0.1 + n * 0.12})`; g.fillRect(x - cw / 2, y - ch / 2, cw, ch);
      for (let k = 0; k < n; k++) { const a = k * 2.4 + i, d = k ? 16 : 0; g.fillStyle = '#8e1c14'; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,220,200,.7)'; g.beginPath(); g.arc(x + Math.cos(a) * d - 3, y + Math.sin(a) * d - 3, 3, 0, 7); g.fill(); }
    });
    for (const l of t.live) {
      const [x, y] = C(l.i), u = 1 - l.t / l.life, hot = hover === l.id;
      g.fillStyle = `rgba(230,60,30,${0.25 + 0.15 * Math.sin(this.time * 10)})`; g.fillRect(x - cw / 2, y - ch / 2, cw, ch);
      g.strokeStyle = hot ? '#fff' : '#c02010'; g.lineWidth = 7; g.beginPath(); g.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2); g.stroke();
      g.fillStyle = '#c02010'; g.beginPath(); g.moveTo(x, y - 18); g.lineTo(x + 16, y); g.lineTo(x, y + 18); g.lineTo(x - 16, y); g.fill();
    }
    for (const p of this.pops) { const [x, y] = C(p.i); g.strokeStyle = `rgba(140,20,10,${1 - p.t * 2})`; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 12 + p.t * 90, 0, 7); g.stroke(); }
    if (t.manual && !t.hist) { const [x, y] = C(t.cur[1] * t.N + t.cur[0]); g.strokeStyle = '#1c2a50'; g.lineWidth = 5; g.strokeRect(x - cw / 2 + 4, y - ch / 2 + 4, cw - 8, ch - 8); }
    this.tex.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); }
}
