// Canvas-painted surface detail for aircraft and structures.

function rng(seed) { let s = seed; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

function toTex(G, c, { srgb = false, wrap = 'repeat' } = {}) {
  const gl = G.gl;
  const t = G.texture(c.width, c.height, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, { mips: true, wrap, aniso: 8 });
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
  return G.mip(t);
}

// Tileable plating. R: panel seams (1 = clean), G: per-plate tone, B: grime.
export function platingTexture(G, size = 1024) {
  const r = rng(99);
  const layers = [0, 1, 2].map(() => canvas(size, size));
  const [seam, tone, grime] = layers.map(l => l[1]);
  seam.fillStyle = '#fff'; seam.fillRect(0, 0, size, size);
  const rects = [];
  const split = (x, y, w, h, d) => {
    if (d > 5 || (d > 2 && r() < 0.22) || w < size / 14 || h < size / 14) { rects.push([x, y, w, h]); return; }
    const f = 0.3 + r() * 0.4;
    if (w > h * (0.8 + r() * 0.5)) { const c = Math.round(w * f); split(x, y, c, h, d + 1); split(x + c, y, w - c, h, d + 1); }
    else { const c = Math.round(h * f); split(x, y, w, c, d + 1); split(x, y + c, w, h - c, d + 1); }
  };
  split(0, 0, size, size, 0);
  const u = size / 1024;
  for (const [x, y, w, h] of rects) {
    const t = 90 + r() * 76 | 0;
    tone.fillStyle = `rgb(${t},${t},${t})`; tone.fillRect(x, y, w, h);
    seam.strokeStyle = 'rgba(0,0,0,.85)'; seam.lineWidth = 2.6 * u; seam.strokeRect(x, y, w, h);
    // rivets
    seam.fillStyle = 'rgba(0,0,0,.35)';
    if (r() < 0.7) for (let i = 6 * u; i < w - 4 * u; i += 7 * u) { seam.fillRect(x + i, y + 4 * u, 1.5 * u, 1.5 * u); seam.fillRect(x + i, y + h - 5 * u, 1.5 * u, 1.5 * u); }
    if (r() < 0.5) for (let i = 6 * u; i < h - 4 * u; i += 7 * u) seam.fillRect(x + 4 * u, y + i, 1.5 * u, 1.5 * u);
    const k = r();
    if (k < 0.18 && w > 50 * u && h > 40 * u) { // access hatch
      seam.strokeStyle = 'rgba(0,0,0,.5)'; seam.lineWidth = 1.2 * u;
      seam.beginPath(); seam.roundRect ? seam.roundRect(x + w * .2, y + h * .2, w * .6, h * .6, 6 * u) : seam.rect(x + w * .2, y + h * .2, w * .6, h * .6); seam.stroke();
      seam.fillStyle = 'rgba(0,0,0,.6)';
      for (const [a, b] of [[.25, .27], [.75, .27], [.25, .73], [.75, .73]]) { seam.beginPath(); seam.arc(x + w * a, y + h * b, 1.8 * u, 0, 7); seam.fill(); }
    } else if (k < 0.26 && w > 40 * u) { // louvres
      seam.fillStyle = 'rgba(0,0,0,.7)';
      for (let i = 0; i < 6; i++) seam.fillRect(x + w * .25, y + h * .25 + i * h * .09, w * .5, Math.max(1.5, h * .04));
    }
  }
  grime.fillStyle = '#808080'; grime.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = r() * size, y = r() * size, l = (20 + r() * 160) * u, w = (1 + r() * 6) * u, dark = r() < 0.7;
    for (const o of [0, -size]) {
      const g = grime.createLinearGradient(0, y + o, 0, y + o + l);
      g.addColorStop(0, dark ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(128,128,128,0)');
      grime.fillStyle = g; grime.fillRect(x, y + o, w, l);
    }
  }
  for (let i = 0; i < 160; i++) {
    const x = r() * size, y = r() * size, rad = (20 + r() * 90) * u;
    const g = grime.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, r() < .5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(128,128,128,0)');
    grime.fillStyle = g; grime.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const [c, x] = canvas(size, size);
  const A = seam.getImageData(0, 0, size, size).data, B = tone.getImageData(0, 0, size, size).data, C = grime.getImageData(0, 0, size, size).data;
  const out = x.createImageData(size, size);
  for (let i = 0; i < A.length; i += 4) { out.data[i] = A[i]; out.data[i + 1] = B[i]; out.data[i + 2] = C[i]; out.data[i + 3] = 255; }
  x.putImageData(out, 0, 0);
  return toTex(G, c);
}

export const LIVERIES = [
  { name: 'Ghost', a: [0.20, 0.22, 0.245], b: [0.105, 0.12, 0.14], c: [0.62, 0.12, 0.02] },
  { name: 'Tide', a: [0.11, 0.17, 0.25], b: [0.05, 0.08, 0.13], c: [0.75, 0.48, 0.04] },
  { name: 'Ember', a: [0.27, 0.22, 0.16], b: [0.14, 0.10, 0.07], c: [0.04, 0.36, 0.45] },
  { name: 'Viper', a: [0.14, 0.17, 0.13], b: [0.065, 0.08, 0.065], c: [0.62, 0.62, 0.58] },
  { name: 'Onyx', a: [0.07, 0.075, 0.085], b: [0.035, 0.037, 0.042], c: [0.9, 0.35, 0.02] },
];

// Hero markings in model metres (22 m across each half).
// Left: top view. Right: two side views (starboard above, port below).
// R = camouflage, G = accent paint, B = pale stencil.
export function markingsTexture(G, size = 1024) {
  const [c, x] = canvas(size * 2, size);
  x.fillStyle = '#000'; x.fillRect(0, 0, size * 2, size);
  x.globalCompositeOperation = 'lighter';
  const r = rng(7);
  // ---- top view
  const S = size / 22; // px per metre (uniform), x centred in left half
  x.save(); x.beginPath(); x.rect(0, 0, size, size); x.clip();
  x.setTransform(S, 0, 0, S, size / 2, size / 2);
  // splinter camouflage
  x.fillStyle = '#f00';
  for (let i = 0; i < 26; i++) {
    const cx = (r() - .5) * 16, cz = (r() - .5) * 20, s = 1.2 + r() * 2.6;
    x.beginPath();
    const n = 4 + (r() * 3 | 0);
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + r() * .6, d = s * (.5 + r() * .8); x.lineTo(cx + Math.cos(a) * d * 1.3, cz + Math.sin(a) * d); }
    x.fill();
  }
  for (const sd of [1, -1]) {
    x.save(); x.scale(sd, 1);
    // accent wing bands
    x.fillStyle = '#0f0';
    x.beginPath(); x.moveTo(5.75, 1.0); x.lineTo(6.05, 1.0); x.lineTo(6.05, 5.2); x.lineTo(5.75, 5.2); x.fill();
    x.beginPath(); x.moveTo(5.25, 1.0); x.lineTo(5.4, 1.0); x.lineTo(5.4, 5.2); x.lineTo(5.25, 5.2); x.fill();
    x.fillRect(4.3, 6.5, 0.18, 3.5);
    // walkway lines
    x.strokeStyle = 'rgb(0,0,150)'; x.lineWidth = 0.05; x.setLineDash([0.3, 0.15]);
    x.beginPath(); x.moveTo(2.9, 0.6); x.lineTo(2.9, 3.6); x.lineTo(4.2, 3.6); x.stroke(); x.setLineDash([]);
    // roundel: original chevron-in-ring
    x.save(); x.translate(4.3, 2.3);
    x.strokeStyle = '#00f'; x.lineWidth = 0.09; x.beginPath(); x.arc(0, 0, 0.55, 0, 7); x.stroke();
    x.fillStyle = '#00f'; x.beginPath(); x.moveTo(0, -0.42); x.lineTo(0.36, 0.3); x.lineTo(0, 0.12); x.lineTo(-0.36, 0.3); x.fill();
    x.fillRect(-1.0, -0.06, 0.36, 0.12); x.fillRect(0.64, -0.06, 0.36, 0.12);
    x.restore();
    x.restore();
  }
  // stencils
  x.fillStyle = 'rgb(0,0,170)';
  const label = (t, px, pz, h, rot = 0) => { x.save(); x.translate(px, pz); x.rotate(rot); x.scale(h / 20, h / 20); x.font = 'bold 20px sans-serif'; x.textAlign = 'center'; x.fillText(t, 0, 7); x.restore(); };
  label('NO STEP', 3.4, 4.3, 0.22); label('NO STEP', -3.4, 4.3, 0.22); label('NO STEP', 3.3, 7.9, 0.2); label('NO STEP', -3.3, 7.9, 0.2);
  label('27', -1.45, -1.6, 0.6);
  // spine stripe
  x.fillStyle = '#0f0'; x.fillRect(-0.07, 0.5, 0.14, 5);
  x.beginPath(); x.moveTo(-0.8, -7.25); x.lineTo(0.8, -7.25); x.lineTo(0.8, -7.05); x.lineTo(-0.8, -7.05); x.fill();
  x.restore();

  for (const sd of [1, -1]) {
  const rr = rng(21), cy = sd > 0 ? size * 0.25 : size * 0.75;
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.beginPath(); x.rect(size, cy - size / 4, size, size / 2); x.clip();
  // seen from starboard, screen-right is -z
  x.setTransform(-sd * S, 0, 0, -S, size * 1.5, cy + S * 1.5);
  x.fillStyle = '#f00';
  for (let i = 0; i < 22; i++) {
    const cx = (rr() - .5) * 20, cz = (rr() - .3) * 5, s = 1 + rr() * 2;
    x.beginPath();
    for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283 + rr() * .6, d = s * (.5 + rr() * .8); x.lineTo(cx + Math.cos(a) * d * 1.5, cz + Math.sin(a) * d * .7); }
    x.fill();
  }
  // tail flash
  x.fillStyle = '#0f0';
  x.beginPath(); x.moveTo(4.2, 1.0); x.lineTo(5.0, 1.0); x.lineTo(8.6, 3.4); x.lineTo(7.8, 3.4); x.fill();
  x.beginPath(); x.moveTo(5.3, 1.0); x.lineTo(5.55, 1.0); x.lineTo(9.15, 3.4); x.lineTo(8.9, 3.4); x.fill();
  x.fillRect(-7.25, -2, 0.2, 4);
  x.beginPath(); x.moveTo(-3.6, -0.2); x.lineTo(1.5, 0.05); x.lineTo(1.5, -0.05); x.lineTo(-3.6, -0.45); x.fill();
  const side = (t, pz, py, h, col = '#00f') => { x.save(); x.translate(pz, py); x.scale(-sd * h / 40, -h / 40); x.font = 'italic 900 40px sans-serif'; x.textAlign = 'center'; x.fillStyle = col; x.fillText(t, 0, 14); x.restore(); };
  side('27', -6.3, 0.05, 0.5);
  side('RESCUE', -4.6, 0.42, 0.13, 'rgb(0,0,200)');
  side('DANGER', -2.6, -0.55, 0.16, 'rgb(0,0,200)');
  x.restore();
  }
  return toTex(G, c, { wrap: 'clamp' });
}
