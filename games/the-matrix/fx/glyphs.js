// Hand-drawn glyph set for the digital rain: angular kana-like marks, digits and signs.
// Each glyph is a list of strokes on a 10x10 grid (x right, y down); a point is two digits "xy".
// Rasterised in plain JS so it needs no font and no canvas.

const KANA = [
  '1181 63|4145 4729', '8253 25|5359', '4042|1282 8578 49|1215', '1272|4248|0888', '1383|5159 48|5346 18',
  '1383 8778 68|4045 3619', '2262|0585|3159', '3013|2373|6366 49', '1272 78|0878', '1383|3135|6165 5739',
  '1232|0434|1958 83', '1272 5539 19|5579', '0473|3138 4979', '1132|7157 3819',
  '3014|2272 7557 29|3455', '7113|0585|4346 29', '1113|4143|8185 6729', '1272|0585|4447 29', '4029|2968 87|6689',
  '1131|0484|4049|6226', '2128 4969 89|7325', '8185 5739', '4016 08|6086 88', '2128 4979 89|1464', '1171 7457 29',
  '0532 86', '1383|4149 39|2518|6578', '1171 5243|3557', '1131 72|1464|1779', '4043|1272 4529|4449|6587',
  '1411 8184 7759', '1272|0585|5557 39', '2125|7175 5739', '3136 2519|6169 87', '2129 6886', '1272 78|1878',
  '1363 68|0888', '1272 78|1575|1878', '7112|0484 8658 39', '0585 66|3236 59', '2262|0484|3139 4989',
  '2029|2466', '1232|1958 8683', '1118 7871 11', '3141 89|1353', '0282|2226|6266 49',
];
const DIGITS = [
  '2161 7278 6929 1812 21', '3151 59|3979', '1221 6172 7428 1989', '2161 7263 44 64 8578 6919', '5951 0686',
  '7121 1464 8578 6919', '7231 1418 2969 7886 6515', '1181 7349', '2161 7263 2413 1221|2464 8578 6929 1816 24', '6525 1412 2161 7276 5929',
];
const SIGNS = ['1181 1989', '0383|0686', '4148|1474', '4148|2266|6226', '7115 79', '4243|4647', '0484', '0888', '2123|6163', '1131 3919'];

export const GLYPH_COUNT = 64;
export const GLYPH_COLS = 8;
export const DIGIT_START = 44;

function parse(s) { return s.split('|').map(st => st.replace(/\s+/g, '').match(/../g).map(p => [+p[0], +p[1]])); }
const clean = a => a.map(parse);
const kana = clean(KANA).slice(0, DIGIT_START), digits = clean(DIGITS), signs = clean(SIGNS);
// [strokes, mirrored]
export const GLYPHS = [...kana.map(g => [g, true]), ...digits.map(g => [g, false]), ...signs.map(g => [g, true])].slice(0, GLYPH_COUNT);
while (GLYPHS.length < GLYPH_COUNT) GLYPHS.push(GLYPHS[GLYPHS.length % 10]);

// Rasterise into an atlas. Returns {data: Uint8Array RGBA, size}. R = crisp stroke, G = soft glow.
export function rasterGlyphs(cell = 48) {
  const size = cell * GLYPH_COLS, data = new Uint8Array(size * size * 4);
  const gw = cell * 0.56, gh = cell * 0.74, ox = (cell - gw) / 2, oy = (cell - gh) / 2, hw = cell * 0.042;
  GLYPHS.forEach(([strokes, mirror], gi) => {
    const segs = [];
    for (const st of strokes) for (let i = 0; i < st.length - 1; i++) {
      const P = p => [ox + ((mirror ? 10 - p[0] : p[0]) - 1) / 8 * gw, oy + p[1] / 9 * gh];
      segs.push([...P(st[i]), ...P(st[i + 1])]);
    }
    const cx = (gi % GLYPH_COLS) * cell, cy = Math.floor(gi / GLYPH_COLS) * cell;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      let best = 1e9; const px = x + 0.5, py = y + 0.5;
      for (const [ax, ay, bx, by] of segs) {
        const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
        const ex = px - ax - dx * t, ey = py - ay - dy * t, d = ex * ex + ey * ey; if (d < best) best = d;
      }
      const d = Math.sqrt(best), k = ((cy + y) * size + cx + x) * 4;
      const edge = Math.min(1, Math.min(x, y, cell - 1 - x, cell - 1 - y) / (cell * 0.1));
      data[k] = 255 * Math.max(0, Math.min(1, hw - d + 0.5));
      data[k + 1] = 255 * Math.exp(-Math.max(0, d - hw) / (cell * 0.07)) * edge;
      data[k + 2] = 255 * Math.max(0, Math.min(1, 0.5 - (d - hw) / (cell * 0.25)));
      data[k + 3] = 255;
    }
  });
  return { data, size, cell };
}
