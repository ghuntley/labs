// The symbols of the pattern games, as SVG. Each set is told apart by shape alone.
const f = v => +v.toFixed(1);
const svg = (body, vb = '0 0 100 100', cls = '') => `<svg class="glyph ${cls}" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const P = d => `<path d="${d}"/>`;
const C = (x, y, r, fill) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"${fill ? ' class="fill"' : ''}/>`;
const poly = (pts, close = true) => P('M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + (close ? 'Z' : ''));
const ngon = (n, r, a0 = -Math.PI / 2, cx = 50, cy = 50) => Array.from({ length: n }, (_, i) => [cx + Math.cos(a0 + i * Math.PI * 2 / n) * r, cy + Math.sin(a0 + i * Math.PI * 2 / n) * r]);

// Invented script: a frame and a mark, twelve in all.
const SCRIPT = [
  () => P('M25 20V80M25 50H70M70 30V70') + C(70, 20, 6, 1),
  () => P('M20 75Q50 0 80 75M35 62H65') + C(50, 82, 5, 1),
  () => C(50, 50, 28) + P('M50 12V88M38 40L62 60'),
  () => P('M20 30H80L50 55L80 80H20') + C(28, 55, 6, 1),
  () => poly(ngon(3, 34)) + P('M50 50V88') + C(50, 52, 5, 1),
  () => P('M30 18C80 25 20 75 70 82M22 50H78'),
  () => P('M22 22H78V78H22ZM22 50H50V78') + C(64, 36, 7, 1),
  () => P('M50 15L80 50L50 85L20 50ZM35 50H65') + C(50, 36, 4, 1),
  () => P('M25 85V35A25 25 0 0 1 75 35V85M40 85V55H60V85'),
  () => P('M18 40Q34 15 50 40T82 40M18 65Q34 40 50 65T82 65') + C(50, 82, 5, 1),
  () => P('M50 15V85M50 35L25 20M50 35L75 20M50 65L28 80M50 65L72 80'),
  () => C(36, 40, 18) + C(64, 62, 18) + P('M20 85L80 15'),
];
const SCRIPT_NAMES = ['barred stem', 'arch', 'crossed ring', 'zigzag', 'triangle on a stem', 'crossed curve', 'divided square', 'diamond', 'gateway', 'double wave', 'branches', 'twin rings'];

// Klüver's form constants.
const KLUVER = [
  () => [0, 1, 2, 3].map(i => P(`M${20 + i * 20} 10V90M10 ${20 + i * 20}H90`)).join(''),
  () => ngon(8, 42).map(p => P(`M50 50L${f(p[0])} ${f(p[1])}`)).join('') + [14, 26, 38].map(r => poly(ngon(8, r))).join(''),
  () => [8, 16, 25, 34, 43].map(r => C(50, 50, r)).join(''),
  () => poly(Array.from({ length: 90 }, (_, i) => { const a = i * 0.22, r = 2 + i * 0.46; return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r]; }), false),
  () => [[0, 0], [1, 0], [-1, 0], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1]].map(([i, j]) => poly(ngon(6, 14, -Math.PI / 2, 50 + i * 25, 50 + j * 21.5))).join(''),
  () => [22, 42, 62, 82].map(y => poly(Array.from({ length: 9 }, (_, i) => [10 + i * 10, y + (i % 2 ? -12 : 4)]), false)).join(''),
];
const KLUVER_NAMES = ['lattice', 'cobweb', 'tunnel', 'spiral', 'honeycomb', 'zigzags'];

const SHAPES = [
  () => C(50, 50, 32),
  () => poly(ngon(3, 38, -Math.PI / 2, 50, 56)),
  () => poly(ngon(4, 38, Math.PI / 4)),
  () => poly(ngon(5, 36)),
  () => poly(ngon(6, 36, 0)),
  () => poly(Array.from({ length: 10 }, (_, i) => ngon(10, i % 2 ? 16 : 40)[i])),
  () => P('M38 15H62V38H85V62H62V85H38V62H15V38H38Z'),
  () => P('M62 14A37 37 0 1 0 86 62A30 30 0 0 1 62 14Z'),
];
const SHAPE_NAMES = ['circle', 'triangle', 'square', 'pentagon', 'hexagon', 'star', 'cross', 'crescent'];

// A Necker cube with one face brought forward. 0: lower left, 1: upper right.
function cube(front) {
  const A = [[14, 38], [62, 38], [62, 86], [14, 86]], B = A.map(([x, y]) => [x + 24, y - 24]);
  const [F, R] = front ? [B, A] : [A, B];
  return svg(`<g class="back">${poly(R)}</g>${A.map((p, i) => P(`M${p[0]} ${p[1]}L${B[i][0]} ${B[i][1]}`)).join('')}<g class="front">${poly(F)}</g>`, '0 0 100 100', 'cube');
}
// Terms of a sequence as clusters of pulses.
function dots(seq) {
  const W = 70;
  const cells = seq.map((n, i) => {
    const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), s = Math.min(13, 52 / cols), x0 = i * W + W / 2 - (cols - 1) * s / 2, y0 = 38 - (rows - 1) * s / 2;
    return Array.from({ length: n }, (_, k) => C(x0 + (k % cols) * s, y0 + Math.floor(k / cols) * s, s * 0.32, 1)).join('') + `<text x="${i * W + W / 2}" y="90">${n}</text>`;
  }).join('');
  return svg(cells + `<text class="q" x="${seq.length * W + W / 2}" y="52">?</text>`, `0 0 ${(seq.length + 1) * W} 98`, 'dots');
}

export function glyph([set, v]) {
  switch (set) {
    case 'cube': return cube(v);
    case 'dots': return dots(v);
    case 'num': return `<b class="num">${v}</b>`;
    case 'glyph': return svg(SCRIPT[v % SCRIPT.length]());
    case 'kluver': return svg(KLUVER[v % KLUVER.length](), undefined, 'kluver');
    case 'shape': return svg(SHAPES[v % SHAPES.length](), undefined, 'shape');
  }
  return '';
}
export function glyphName([set, v]) {
  return { cube: v ? 'Cube with the upper right face in front' : 'Cube with the lower left face in front', dots: `Sequence ${v}`, num: String(v), glyph: SCRIPT_NAMES[v], kluver: KLUVER_NAMES[v], shape: SHAPE_NAMES[v] }[set] || '';
}
