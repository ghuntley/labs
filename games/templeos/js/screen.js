// Paints 16-colour device contexts and text onto canvases.
import { CGA, DC, font } from '../core/dc.js';

const PAL = new Uint32Array(CGA.map(h => (255 << 24 | parseInt(h.slice(5, 7), 16) << 16 | parseInt(h.slice(3, 5), 16) << 8 | parseInt(h.slice(1, 3), 16)) >>> 0));
export function blit(dc, cv) {
  if (cv.width !== dc.w || cv.height !== dc.h) { cv.width = dc.w; cv.height = dc.h; cv._img = null; }
  const x = cv._x ||= cv.getContext('2d'); cv._img ||= x.createImageData(dc.w, dc.h);
  const o = cv._img32 && cv._img32.buffer === cv._img.data.buffer ? cv._img32 : (cv._img32 = new Uint32Array(cv._img.data.buffer));
  for (let i = 0; i < dc.px.length; i++) o[i] = PAL[dc.px[i] & 15];
  x.putImageData(cv._img, 0, 0); return cv;
}

/** A mock TempleOS desktop for the CRT in the temple. */
export class Desktop {
  constructor() { this.dc = new DC(320, 240); this.cv = document.createElement('canvas'); this.lines = []; this.n = -1; }
  draw(t) {
    const k = Math.floor(t * 6); if (k === this.n) return false; this.n = k; const d = this.dc;
    d.fill(15); for (let y = 0; y < 240; y += 2) for (let x = (y >> 1) & 1; x < 320; x += 2) d.px[y * 320 + x] = 9;
    d.color = 15; d.rect(0, 0, 320, 18); d.color = 1; const now = new Date();
    d.print(2, 1, `${now.toLocaleDateString('en-US', { weekday: 'short' })} ${now.toLocaleTimeString('en-GB')} FPS:30`); d.print(2, 9, 'Mem:2A3F0000  CPU  TempleOS V5.03');
    const win = (x, y, w, h, title) => { d.color = 15; d.rect(x, y, w, h); d.color = 1; d.border(x + 2, y + 4, x + w - 3, y + h - 3); d.border(x + 4, y + 6, x + w - 5, y + h - 5); d.color = 15; d.rect(x + 60, y, title.length * 8 + 8, 9); d.color = 1; d.print(x + 64, y + 1, title); d.print(x + 8, y + 1, 'MENU'); };
    win(4, 22, 312, 110, 'Adam'); win(4, 136, 312, 100, 'Terminal');
    const src = ['U0 DrawIt(CTask *,CDC *dc)', '{', '  dc->color=RED;', '  for (i=0;i<480;i+=20)', '    GrLine(dc,i,0,0,480-i);', '}', '//God said 640x480 16 color', 'Fs->draw_it=&DrawIt;'];
    src.forEach((s, i) => { d.color = s.startsWith('//') ? 2 : i === 0 ? 4 : 1; d.print(10, 34 + i * 11, s); });
    d.color = 4; for (let i = 0; i < 60; i += 6) d.line(250 + i, 60, 250, 120 - i + ((k % 6)));
    const cmd = ['T:/Home>', '"Hello World\\n";', 'Hello World', 'T:/Home>GodWord;', 'glory wisdom light', 'T:/Home>Dir;'];
    const shown = Math.min(cmd.length, 2 + ((k / 8) | 0) % 8);
    for (let i = 0; i < shown; i++) { d.color = i === 4 ? 4 : i === 2 ? 0 : 1; d.print(10, 148 + i * 12, cmd[i]); }
    if (k & 2) { d.color = 1; d.rect(10 + cmd[shown - 1].length * 8, 148 + (shown - 1) * 12, 8, 9); }
    blit(d, this.cv); return true;
  }
}

/** CharDemo's character view. */
const WAVES = [[0x44, 0xAA, 0x11, 0, 0x44, 0xAA, 0x11, 0], [0x88, 0x55, 0x22, 0, 0x88, 0x55, 0x22, 0], [0x11, 0xAA, 0x44, 0, 0x11, 0xAA, 0x44, 0], [0x22, 0x55, 0x88, 0, 0x22, 0x55, 0x88, 0]];
const TREE = [0x18, 0x3c, 0x3c, 0x7e, 0x7e, 0x18, 0x18, 0];
let tdc;
export function textView(v, cv) {
  const C = 48, R = 32; tdc ||= new DC(C * 8, R * 8);
  const cell = (cx, cy, g, fg, bg) => { for (let r = 0; r < 8; r++) for (let i = 0; i < 8; i++) tdc.px[(cy * 8 + r) * C * 8 + cx * 8 + i] = g[r] >> i & 1 ? fg : bg; };
  const G = c => font.subarray(c * 8, c * 8 + 8);
  for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
    const i = v.cx - C / 2 + x, j = v.cy - R / 2 + y;
    if (i < -1 || j < -1 || i > v.w || j > v.h) { cell(x, y, G(32), 0, 0); continue; }
    if (i < 0 || j < 0 || i === v.w || j === v.h) { cell(x, y, G(j < 0 || j === v.h ? 205 : 186), 4, 1); continue; }
    const m = v.map[j * v.w + i]; if (!m) cell(x, y, WAVES[v.frame & 3], 9, 1); else if (m === 2) cell(x, y, TREE, 2, 14); else cell(x, y, G(32), 0, 14);
  }
  for (const [i, j] of v.marks) { const x = i - v.cx + C / 2, y = j - v.cy + R / 2; if (x >= 0 && y >= 0 && x < C && y < R) cell(x, y, G(4), v.frame & 1 ? 13 : 12, 0); }
  cell(C / 2, R / 2, G(2), 15, 4);
  return blit(tdc, cv);
}
