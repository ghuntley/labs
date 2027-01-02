// Falling code behind the title screen. Glyphs are drawn from strokes, so no font is needed.
function atlas(n, s) {
  const c = document.createElement('canvas'); c.width = s * n; c.height = s; const x = c.getContext('2d');
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  x.strokeStyle = '#fff'; x.lineWidth = s * 0.11; x.lineCap = 'square';
  for (let i = 0; i < n; i++) {
    x.save(); x.translate(i * s + s / 2, s / 2); x.scale(-1, 1); const u = s * 0.3; x.beginPath();
    const P = () => [Math.round(r() * 2 - 1) * u * 0.8, Math.round(r() * 2 - 1) * u];
    const k = 3 + ((r() * 3) | 0);
    for (let j = 0; j < k; j++) { const [a, b] = P(); let [c2, d] = P(); if (r() < 0.6) { if (r() < 0.5) c2 = a; else d = b; } if (a === c2 && b === d) d = -b || u; x.moveTo(a, b); x.lineTo(c2, d); }
    x.stroke(); x.restore();
  }
  const tint = col => { const t = document.createElement('canvas'); t.width = c.width; t.height = s; const y = t.getContext('2d'); y.drawImage(c, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, t.width, s); return t; };
  return { head: tint('#d8ffe6'), body: tint('#35e07f'), dim: tint('#128a48') };
}

export class Rain {
  constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.n = 40; this.A = atlas(this.n, 32); this.on = false; this.t = 0; }
  size() {
    const k = Math.min(devicePixelRatio || 1, 1.5); this.cv.width = innerWidth * k; this.cv.height = innerHeight * k;
    this.layers = [[12, 0.45, 0.5], [18, 0.75, 0.8], [28, 1, 1.15]].map(([s, a, sp]) => {
      s *= k; const cols = Math.ceil(this.cv.width / s), rows = Math.ceil(this.cv.height / s);
      return { s, a, rows, cols: Array.from({ length: cols }, (_, i) => ({ i, y: Math.random() * rows * 1.5, v: (6 + Math.random() * 14) * sp, len: 8 + Math.random() * 22, g: Array.from({ length: rows }, () => (Math.random() * this.n) | 0), skip: Math.random() < 0.1 })) };
    });
  }
  start(still) { this.size(); this.on = true; this.still = still; let last = performance.now(); const f = now => { if (!this.on) return; const dt = Math.min(0.05, (now - last) / 1000); if (dt > 1 / 32 || still) { last = now; this.draw(still ? 0 : dt); } if (!still) this.raf = requestAnimationFrame(f); }; cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(f); }
  stop() { this.on = false; cancelAnimationFrame(this.raf); }
  draw(dt) {
    const x = this.x, W = this.cv.width, H = this.cv.height; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    for (const L of this.layers) for (const c of L.cols) {
      if (c.skip) continue; c.y += c.v * dt; if (c.y - c.len > L.rows) { c.y = -Math.random() * 10; c.v = 6 + Math.random() * 16; }
      const head = Math.floor(c.y);
      for (let j = 0; j < c.len; j++) {
        const r = head - j; if (r < 0 || r >= L.rows) continue;
        if (dt && Math.random() < 0.01) c.g[r] = (Math.random() * this.n) | 0;
        x.globalAlpha = L.a * (1 - j / c.len) ** 1.5;
        x.drawImage(j === 0 ? this.A.head : j < 6 ? this.A.body : this.A.dim, c.g[r] * 32, 0, 32, 32, c.i * L.s, r * L.s, L.s, L.s);
      }
    }
    x.globalAlpha = 1;
  }
}
