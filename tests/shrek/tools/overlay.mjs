// Finds overlay text drawn in the middle of the screen, off screen or too small.
// node tests/shrek/tools/overlay.mjs [chapter|realm|all]
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { clearZone } from '../../../games/shrek/engine/layout.js';

const SIZES = [[1280, 720, 'keys'], [1920, 1080, 'keys'], [390, 844, 'touch'], [844, 390, 'touch'], [820, 1180, 'touch'], [1180, 820, 'touch']];

export function recorder() {
  const calls = [], st = { font: '10px sans', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1 };
  let M = [1, 0, 0, 1, 0, 0]; const stack = [];
  const px = () => +(/(\d+(?:\.\d+)?)px/.exec(st.font)?.[1] || 10);
  const width = s => String(s).length * px() * 0.52;
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const grad = { addColorStop() {} };
  const api = {
    save() { stack.push([{ ...st }, M]); }, restore() { const s = stack.pop(); if (s) { Object.assign(st, s[0]); M = s[1]; } },
    translate(x, y) { M = mul(M, [1, 0, 0, 1, x, y]); }, scale(x, y) { M = mul(M, [x, 0, 0, y, 0, 0]); }, rotate(a) { M = mul(M, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); },
    setTransform(a, b, c, d, e, f) { M = [a, b, c, d, e, f]; }, resetTransform() { M = [1, 0, 0, 1, 0, 0]; }, transform(...m) { M = mul(M, m); },
    measureText: s => ({ width: width(s), actualBoundingBoxAscent: px() * 0.8, actualBoundingBoxDescent: px() * 0.2 }),
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad, getLineDash: () => [],
    fillText(s, x, y, max) {
      s = String(s); if (!s.trim() || st.globalAlpha < 0.05) return;
      const w = Math.min(width(s), max ?? Infinity), h = px(), k = Math.hypot(M[0], M[1]);
      const ox = st.textAlign === 'center' ? -w / 2 : /right|end/.test(st.textAlign) ? -w : 0, oy = st.textBaseline === 'middle' ? -h / 2 : /top|hanging/.test(st.textBaseline) ? 0 : -h * 0.8;
      const X = M[0] * (x + ox) + M[2] * (y + oy) + M[4], Y = M[1] * (x + ox) + M[3] * (y + oy) + M[5];
      calls.push({ s, x: X, y: Y, w: w * k, h: h * k });
    },
  };
  const ctx = new Proxy(st, { get: (t, k) => api[k] || (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  return { ctx, calls };
}

export function inspect(draw, state, g) {
  const out = [];
  for (const [w, h, device] of SIZES) {
    const keep = [g.input.device, g.aspect]; g.input.device = device; g.aspect = w / h;
    const { ctx, calls } = recorder(), Z = clearZone(w, h, device === 'touch');
    try { draw(ctx, w, h, state, g); calls.length = 0; draw(ctx, w, h, state, g); } catch (e) { out.push(`${w}x${h}: throws ${e.message}`); }
    [g.input.device, g.aspect] = keep;
    for (const c of calls) {
      if ([...c.s.trim()].length < 2) continue;
      const tag = `${w}x${h} "${c.s.slice(0, 40)}"`;
      if (!state.fullFrame && c.x < Z.r - 4 && c.x + c.w > Z.x + 4 && c.y < Z.b - 4 && c.y + c.h > Z.y + 4) out.push(`${tag} is in the middle`);
      if (c.x < -4 || c.y < -4 || c.x + c.w > w + 4 || c.y + c.h > h + 4) out.push(`${tag} runs off screen`);
      if (c.h < 11) out.push(`${tag} is ${c.h.toFixed(0)}px`);
    }
  }
  return out;
}

export async function audit(id) {
  const found = new Set(); let n = 0;
  await autoplay(id, { limit: 600, dt: 1 / 20, each(g) {
    if (n++ % 15) return;
    for (const s of [g.ui.card, g.ui.game]) if (s?.draw) for (const m of inspect(s.draw, s, g)) found.add(`${id}/${g.scene.id}: ${m}`);
  } });
  return [...found];
}
if (process.argv[1] === import.meta.filename) {
  const sel = process.argv[2] || 'all'; let bad = 0;
  for (const c of CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.realm === sel)) { const f = await audit(c.id); bad += f.length; console.log(f.length ? f.slice(0, 30).join('\n') : `ok ${c.id}`); }
  process.exit(bad ? 1 : 0);
}
