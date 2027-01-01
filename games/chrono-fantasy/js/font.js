// An original proportional pixel typeface, packed into a TrueType file at
// boot so the DOM and the canvas share the same crisp lettering.
// Each glyph: rows from the cap line (row 0) to descenders (row 8). Baseline under row 6.
const G = {
  A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.', C: '.###.|#...#|#....|#....|#....|#...#|.###.',
  D: '####.|#...#|#...#|#...#|#...#|#...#|####.', E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.####', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#', I: '###|.#.|.#.|.#.|.#.|.#.|###',
  J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..', K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|##..#|#.#.#|#..##|#...#|#...#|#...#', O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  P: '####.|#...#|#...#|####.|#....|#....|#....', Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..', U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
  V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..', W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  a: '....|....|.##.|...#|.###|#..#|.###', b: '#...|#...|###.|#..#|#..#|#..#|###.', c: '....|....|.###|#...|#...|#...|.###',
  d: '...#|...#|.###|#..#|#..#|#..#|.###', e: '....|....|.##.|#..#|####|#...|.###', f: '..##|.#..|###.|.#..|.#..|.#..|.#..',
  g: '....|....|.###|#..#|#..#|#..#|.###|...#|###.', h: '#...|#...|###.|#..#|#..#|#..#|#..#', i: '#|.|#|#|#|#|#',
  j: '..#|...|..#|..#|..#|..#|..#|..#|##.', k: '#...|#...|#..#|#.#.|##..|#.#.|#..#', l: '#.|#.|#.|#.|#.|#.|.#',
  m: '.....|.....|####.|#.#.#|#.#.#|#.#.#|#.#.#', n: '....|....|###.|#..#|#..#|#..#|#..#', o: '....|....|.##.|#..#|#..#|#..#|.##.',
  p: '....|....|###.|#..#|#..#|#..#|###.|#...|#...', q: '....|....|.###|#..#|#..#|#..#|.###|...#|...#', r: '...|...|#.#|##.|#..|#..|#..',
  s: '....|....|.###|#...|.##.|...#|###.', t: '...|.#.|###|.#.|.#.|.#.|..#', u: '....|....|#..#|#..#|#..#|#..#|.###',
  v: '.....|.....|#...#|#...#|.#.#.|.#.#.|..#..', w: '.....|.....|#...#|#...#|#.#.#|#.#.#|.#.#.', x: '....|....|#..#|#..#|.##.|#..#|#..#',
  y: '....|....|#..#|#..#|#..#|#..#|.###|...#|.##.', z: '....|....|####|...#|.##.|#...|####',
  0: '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', 1: '.#.|##.|.#.|.#.|.#.|.#.|###', 2: '.###.|#...#|....#|..##.|.#...|#....|#####',
  3: '####.|....#|....#|.###.|....#|....#|####.', 4: '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.', 5: '#####|#....|####.|....#|....#|#...#|.###.',
  6: '.###.|#....|#....|####.|#...#|#...#|.###.', 7: '#####|....#|...#.|..#..|.#...|.#...|.#...', 8: '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
  9: '.###.|#...#|#...#|.####|....#|....#|.###.',
  ' ': '...', '.': '.|.|.|.|.|.|#', ',': '..|..|..|..|..|..|.#|.#|#.', '!': '#|#|#|#|#|.|#', '?': '.###.|#...#|....#|...#.|..#..|.....|..#..',
  "'": '#|#', '"': '#.#|#.#', ':': '.|.|#|.|.|.|#', ';': '..|..|.#|..|..|..|.#|#.', '-': '....|....|....|####', '+': '.....|..#..|..#..|#####|..#..|..#..',
  '=': '....|....|####|....|####', '/': '....#|....#|...#.|..#..|.#...|#....|#....', '(': '.#|#.|#.|#.|#.|#.|.#', ')': '#.|.#|.#|.#|.#|.#|#.',
  '[': '##|#.|#.|#.|#.|#.|##', ']': '##|.#|.#|.#|.#|.#|##', '%': '##..#|##..#|...#.|..#..|.#...|#..##|#..##', '&': '.##..|#..#.|.##..|.#...|#.#.#|#..#.|.##.#',
  '#': '.#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.', '*': '.....|#.#.#|.###.|#####|.###.|#.#.#', '<': '...#|..#.|.#..|#...|.#..|..#.|...#', '>': '#...|.#..|..#.|...#|..#.|.#..|#...',
  '_': '.....|.....|.....|.....|.....|.....|.....|#####', '|': '#|#|#|#|#|#|#|#', '~': '.....|.....|.#..#|#.#.#|#..#.', '@': '.###.|#...#|#.###|#.#.#|#.###|#....|.###.',
  '—': '.......|.......|.......|#######', '–': '.....|.....|.....|#####', '…': '.....|.....|.....|.....|.....|.....|#.#.#', '·': '.|.|.|#', '×': '.....|.....|#...#|.#.#.|..#..|.#.#.|#...#',
  '’': '.#|#.', '‘': '#.|.#', '“': '.#.#|#.#.', '”': '.#.#|#.#.',
  '♥': '.....|##.##|#####|#####|.###.|..#..', '♪': '..##.|..#.#|..#..|..#..|###..|###..', '★': '..#..|..#..|#####|.###.|.###.|##.##|#...#',
  '▶': '#...|##..|###.|####|###.|##..|#...', '▼': '.....|.....|#####|.###.|..#..', '▲': '.....|..#..|..#..|.###.|.###.|#####|#####', '◆': '..#..|.###.|#####|#####|.###.|..#..',
  '❄': '..#..|#.#.#|.###.|#####|.###.|#.#.#|..#..', 'ϟ': '...##|..##.|.##..|#####|..##.|.##..|##...', '✦': '..#..|..#..|.###.|#####|.###.|..#..|..#..',
  '☾': '..###|.##..|##...|##...|##...|.##..|..###', '→': '.....|..#..|...#.|#####|...#.|..#..', '←': '.....|..#..|.#...|#####|.#...|..#..', '↑': '..#..|.###.|#.#.#|..#..|..#..|..#..', '↓': '.....|..#..|..#..|..#..|#.#.#|.###.|..#..',
  '✓': '.....|....#|...##|#.##.|###..|.#...', 'é': '..#.|.#..|.##.|#..#|####|#...|.###', '∞': '.......|.......|.##.##.|#..#..#|#..#..#|.##.##.',
};
export const GLYPHS = {};
for (const [ch, src] of Object.entries(G)) {
  const rows = src.split('|');
  GLYPHS[ch] = { w: ch === ' ' ? 2 : Math.max(...rows.map(r => r.length)), rows };
}

// ---- minimal TrueType writer
export function buildTTF(name = 'AeonPixel', bold = false) {
  const U = 100, chars = Object.keys(GLYPHS).sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0));
  const glyphs = [{ adv: 600, rects: [] }];
  for (const ch of chars) {
    const g = GLYPHS[ch], rects = [];
    g.rows.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        if (row[x] !== '#') { x++; continue; }
        let e = x; while (row[e] === '#') e++;
        rects.push([x * U, (6 - y) * U, e * U + (bold ? 50 : 0), (7 - y) * U]);
        x = e;
      }
    });
    glyphs.push({ adv: (g.w + 1) * U + (bold ? 50 : 0), rects });
  }
  const buf = () => { const a = []; return { a, u8: v => a.push(v & 255), u16: v => a.push((v >> 8) & 255, v & 255), u32(v) { this.u16(v >>> 16); this.u16(v & 0xffff); }, tag(s) { for (const c of s) a.push(c.charCodeAt(0)); } }; };
  const glyf = buf(), loca = buf(), hmtx = buf();
  let maxC = 0;
  for (const g of glyphs) {
    loca.u32(glyf.a.length);
    hmtx.u16(g.adv); hmtx.u16(0);
    if (!g.rects.length) continue;
    const n = g.rects.length; maxC = Math.max(maxC, n);
    const x0 = Math.min(...g.rects.map(r => r[0])), y0 = Math.min(...g.rects.map(r => r[1])), x1 = Math.max(...g.rects.map(r => r[2])), y1 = Math.max(...g.rects.map(r => r[3]));
    [n, x0, y0, x1, y1].forEach(v => glyf.u16(v));
    for (let i = 0; i < n; i++) glyf.u16(i * 4 + 3);
    glyf.u16(0);
    for (let i = 0; i < n * 4; i++) glyf.u8(1);
    const pts = g.rects.flatMap(([a, b, c, d]) => [[a, b], [a, d], [c, d], [c, b]]);
    let px = 0, py = 0;
    for (const [x] of pts) { glyf.u16(x - px); px = x; }
    for (const [, y] of pts) { glyf.u16(y - py); py = y; }
  }
  loca.u32(glyf.a.length);
  const asc = 900, desc = 300, n = glyphs.length, maxAdv = Math.max(...glyphs.map(g => g.adv));
  const head = buf();
  head.u32(0x10000); head.u32(0x10000); head.u32(0); head.u32(0x5f0f3cf5); head.u16(3); head.u16(1000);
  for (let i = 0; i < 4; i++) head.u32(0);
  [0, -200, 800, 800].forEach(v => head.u16(v)); head.u16(bold ? 1 : 0); head.u16(8); head.u16(2); head.u16(1); head.u16(0);
  const hhea = buf();
  hhea.u32(0x10000); [asc, -desc, 0, maxAdv, 0, 0, 800, 1, 0, 0, 0, 0, 0, 0, 0, n].forEach(v => hhea.u16(v));
  const maxp = buf();
  maxp.u32(0x10000); [n, maxC * 4, maxC, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0].forEach(v => maxp.u16(v));
  // cmap format 4, one segment per contiguous run
  const segs = [];
  chars.forEach((ch, i) => { const c = ch.charCodeAt(0), s = segs[segs.length - 1]; if (s && s.e === c - 1) s.e = c; else segs.push({ s: c, e: c, d: i + 1 - c }); });
  segs.push({ s: 0xffff, e: 0xffff, d: 1 });
  const sc = segs.length, es = Math.floor(Math.log2(sc)), sr = 2 ** es * 2;
  const cmap = buf();
  [0, 1, 3, 1].forEach(v => cmap.u16(v)); cmap.u32(12);
  [4, 16 + sc * 8, 0, sc * 2, sr, es, sc * 2 - sr].forEach(v => cmap.u16(v));
  segs.forEach(s => cmap.u16(s.e)); cmap.u16(0); segs.forEach(s => cmap.u16(s.s)); segs.forEach(s => cmap.u16(s.d & 0xffff)); segs.forEach(() => cmap.u16(0));
  const os2 = buf();
  [4, 500, bold ? 700 : 400, 5, 0].forEach(v => os2.u16(v));
  for (let i = 0; i < 10; i++) os2.u16(i === 8 ? 50 : i === 9 ? 300 : 100);
  os2.u16(0); for (let i = 0; i < 10; i++) os2.u8(0);
  os2.u32(1); os2.u32(0); os2.u32(0); os2.u32(0); os2.tag('AEON');
  [bold ? 32 : 64, 32, 0x266a, asc, -desc, 0, asc, desc].forEach(v => os2.u16(v));
  os2.u32(1); os2.u32(0); [500, 700, 0, 32, 1].forEach(v => os2.u16(v));
  const post = buf(); post.u32(0x30000); post.u32(0); post.u16(-100); post.u16(50); for (let i = 0; i < 5; i++) post.u32(0);
  const style = bold ? 'Bold' : 'Regular';
  const names = [[1, name], [2, style], [3, name + style], [4, name + ' ' + style], [6, name + '-' + style]];
  const nm = buf(); nm.u16(0); nm.u16(names.length); nm.u16(6 + names.length * 12);
  let off = 0; const strs = [];
  for (const [id, s] of names) { [3, 1, 0x409, id, s.length * 2, off].forEach(v => nm.u16(v)); off += s.length * 2; strs.push(s); }
  for (const s of strs) for (const c of s) nm.u16(c.charCodeAt(0));
  const tables = [['OS/2', os2], ['cmap', cmap], ['glyf', glyf], ['head', head], ['hhea', hhea], ['hmtx', hmtx], ['loca', loca], ['maxp', maxp], ['name', nm], ['post', post]];
  const dir = buf(); const nt = tables.length;
  dir.u32(0x10000); [nt, 128, 3, nt * 16 - 128].forEach(v => dir.u16(v));
  let pos = 12 + nt * 16; const body = [];
  for (const [tag, t] of tables) {
    const len = t.a.length; while (t.a.length % 4) t.a.push(0);
    let sum = 0; for (let i = 0; i < t.a.length; i += 4) sum = (sum + (((t.a[i] << 24) | (t.a[i + 1] << 16) | (t.a[i + 2] << 8) | t.a[i + 3]) >>> 0)) >>> 0;
    dir.tag(tag); dir.u32(sum); dir.u32(pos); dir.u32(len); pos += t.a.length; body.push(t.a);
  }
  const outB = new Uint8Array(pos); outB.set(dir.a); let o = dir.a.length;
  for (const b of body) { outB.set(b, o); o += b.length; }
  return outB.buffer;
}

export async function loadFont() {
  if (typeof FontFace === 'undefined') return;
  try {
    const faces = [new FontFace('AeonPixel', buildTTF('AeonPixel'), { weight: '400' }), new FontFace('AeonPixel', buildTTF('AeonPixel', true), { weight: '700' })];
    for (const f of faces) { await f.load(); document.fonts.add(f); }
  } catch (e) { console.warn('pixel font unavailable', e); }
}

// Direct bitmap text for the low-res canvas (damage numbers, labels).
const tcache = new Map();
export function textWidth(s, sp = 1) { let w = 0; for (const ch of String(s)) w += (GLYPHS[ch] ?? GLYPHS['?']).w + sp; return Math.max(0, w - sp); }
export function textCanvas(s, color = '#fff', outline = '#1a1028', sp = 1) {
  const key = s + color + outline + sp;
  let c = tcache.get(key);
  if (c) return c;
  if (tcache.size > 600) tcache.clear();
  s = String(s);
  c = document.createElement('canvas'); c.width = textWidth(s, sp) + 4; c.height = 13;
  const g = c.getContext('2d');
  const plot = (ox, oy) => { let x = 2 + ox; for (const ch of s) { const gl = GLYPHS[ch] ?? GLYPHS['?']; gl.rows.forEach((r, y) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') g.fillRect(x + i, y + 2 + oy, 1, 1); }); x += gl.w + sp; } };
  if (outline) { g.fillStyle = outline; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1], [0, 2], [1, 2]]) plot(a, b); }
  if (Array.isArray(color)) { g.fillStyle = color[0]; plot(0, 0); g.globalCompositeOperation = 'source-atop'; }
  g.fillStyle = Array.isArray(color) ? color[0] : color; plot(0, 0);
  if (Array.isArray(color)) { g.globalCompositeOperation = 'source-over'; let x = 2; g.fillStyle = color[1]; for (const ch of s) { const gl = GLYPHS[ch] ?? GLYPHS['?']; gl.rows.forEach((r, y) => { if (y > 3) for (let i = 0; i < r.length; i++) if (r[i] === '#') g.fillRect(x + i, y + 2, 1, 1); }); x += gl.w + sp; } }
  tcache.set(key, c);
  return c;
}
