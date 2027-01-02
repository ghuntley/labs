// Score sheet and meters for the HUD. Drawing code only runs in the browser.
import { sheet, turn } from './score.js';
import { SPOTS, LANE, SPEC } from './lane.js';
import { BT } from './tuning.js';

const CSS = `
.blsheet{border-collapse:collapse;width:100%;table-layout:fixed;font-variant-numeric:tabular-nums;text-align:center}
#panel .blsheet td,#panel .blsheet th{border:1px solid rgba(246,232,200,.2);padding:1px 0;text-align:center;font-weight:600;overflow:hidden;white-space:nowrap}
#panel .blsheet th{font-size:.72em;opacity:.6;font-weight:700;border-color:transparent}
#panel .blsheet td.n,#panel .blsheet th.n{width:24%;text-align:left;padding-left:4px;text-overflow:ellipsis;font-weight:700}
#panel .blsheet td.t{width:13%;color:#e8a92c;font-weight:800;font-size:1.05em}
#panel .blsheet i{display:block;font-style:normal;font-size:.78em;letter-spacing:.04em;opacity:.85;min-height:1.25em;border-bottom:1px solid rgba(246,232,200,.12)}
#panel .blsheet i u{text-decoration:none;color:#e8a92c;font-weight:800}
#panel .blsheet b{display:block;font-size:.86em;min-height:1.3em}
#panel .blsheet td.now{background:rgba(232,169,44,.22)}
#panel .blsheet tr.me td.n{color:#e8a92c}
#panel .blsheet tr.off{opacity:.45}
#panel .blsheet tr.win td{background:rgba(232,169,44,.16)}
#panel .blsheet s{display:inline-block;width:.6em;height:.6em;border-radius:50%;margin-right:4px;vertical-align:baseline;box-shadow:0 0 0 1px rgba(255,255,255,.4)}
#panel.wide:has(.blsheet){width:auto;min-width:0;max-width:min(560px,60vw);padding:6px 8px}
#panel .blsheet{width:auto;table-layout:auto}
#panel .blsheet td{min-width:2.3em;padding:0 3px}
#panel .blsheet td.n,#panel .blsheet th.n{width:auto;max-width:8em;min-width:5em;padding-right:6px}
#panel .blsheet td.t{width:auto;min-width:2.4em}
#panel .blsheet.many i{font-size:.72em;min-height:1.15em;line-height:1.15}
#panel .blsheet.many b{font-size:.8em;min-height:1.2em;line-height:1.2}
.blfoot{margin-top:3px;font-size:.8em;display:flex;justify-content:space-between;gap:8px;opacity:.85;font-size:.9em}
@media (max-width:640px),(max-height:500px){#panel.wide:has(.blsheet){max-width:70vw;padding:4px}#panel .blsheet{font-size:.8em}#panel .blsheet .far{display:none}}
`;
function style() { if (typeof document === 'undefined' || document.getElementById('blsheet-css')) return; const s = document.createElement('style'); s.id = 'blsheet-css'; s.textContent = CSS; document.head.append(s); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// rows: [{ name, rolls, total, me, color, off }]
export function sheetPanel(rows, count, { title = '', foot = '' } = {}) {
  const key = 'bl' + count + title + foot + rows.map(r => `${r.name}:${r.rolls.join('.')}:${r.total}:${r.off ? 1 : 0}${r.win ? 1 : 0}`).join('|');
  return {
    kind: 'draw', wide: true, key, title,
    draw(el) {
      style();
      const focus = rows.find(r => r.me) || rows[0], now = Math.min(count - 1, turn(focus.rolls, count).frame);
      const f0 = Math.max(0, Math.min(count - 5, now - 2)), far = i => (count > 5 && (i < f0 || i >= f0 + 5) ? 'far' : '');
      let h = `<table class="blsheet${rows.length > 1 ? ' many' : ''}"><tr><th class="n"></th>`;
      for (let i = 0; i < count; i++) h += `<th class="${far(i)}">${i + 1}</th>`;
      h += '<th></th></tr>';
      for (const r of rows) {
        const S = sheet(r.rolls, count), t = turn(r.rolls, count);
        h += `<tr class="${r.me ? 'me' : ''}${r.off ? ' off' : ''}${r.win ? ' win' : ''}"><td class="n">${r.color ? `<s style="background:${esc(r.color)}"></s>` : ''}${esc(r.name)}</td>`;
        S.forEach((f, i) => { h += `<td class="${!t.done && i === t.frame ? 'now' : ''}${far(i)}"><i>${f.marks.map(m => (m === 'X' || m === '/' ? `<u>${m}</u>` : m)).join(' ')}</i><b>${f.total ?? ''}</b></td>`; });
        h += `<td class="t">${r.total ?? 0}</td></tr>`;
      }
      el.insertAdjacentHTML('beforeend', h + '</table>' + (foot ? `<div class="blfoot">${foot}</div>` : ''));
    },
  };
}

const rr = (x, a, b, w, h, c, r = 5) => { x.fillStyle = c; x.beginPath(); if (x.roundRect) x.roundRect(a, b, Math.max(0, w), h, r); else x.rect(a, b, w, h); x.fill(); };

// The little triangle of pins.
export function pinMap(x, cx, cy, s, rack, C, fallen) {
  for (let i = 0; i < 10; i++) {
    const [px, d] = SPOTS[i], X = cx + px / 0.3048 * s, Y = cy + (1.5 - (d - LANE.length) / 0.264) * s * 0.86, on = rack.includes(i + 1);
    x.beginPath(); x.arc(X, Y, s * 0.36, 0, 7);
    if (on) { x.fillStyle = fallen?.includes(i + 1) ? C.rust : C.cream; x.fill(); } else { x.strokeStyle = C.dim; x.lineWidth = 1.5; x.stroke(); }
  }
}

function meter(x, X, W, H, C, m, sweet, zone) {
  const y = H * 0.3, h = H * 0.4;
  rr(x, X, y, W, h, C.dim);
  const g = x.createLinearGradient(X, 0, X + W, 0); g.addColorStop(0, 'rgba(212,88,42,.5)'); g.addColorStop(sweet, 'rgba(232,169,44,.15)'); g.addColorStop(1, 'rgba(212,88,42,.5)');
  rr(x, X, y, W, h, g);
  rr(x, X + (sweet - zone) * W, y - 3, zone * 2 * W, h + 6, 'rgba(154,168,58,.6)', 4);
  x.strokeStyle = C.cream; x.lineWidth = 1.5; x.setLineDash([4, 3]); x.strokeRect(X + (sweet - zone) * W, y - 3, zone * 2 * W, h + 6); x.setLineDash([]);
  rr(x, X + sweet * W - 2, y - 3, 4, h + 6, C.mustard, 2);
  const nx = X + Math.max(0, Math.min(1, m)) * W;
  rr(x, nx - 3, 3, 6, H - 6, C.cream, 3);
  x.fillStyle = C.cream; x.beginPath(); x.moveTo(nx - 7, 0); x.lineTo(nx + 7, 0); x.lineTo(nx, 8); x.fill();
}

export function controlTrack(c) {
  const T = { label: '', draw(x, W, H, C) {
    const s = H / 4.2, mapW = s * 4.6; pinMap(x, mapW / 2, H / 2, s, c.rack, C);
    const X = mapW + 10, MW = W - X - 6;
    if (c.phase === 'power') return meter(x, X, MW, H, C, c.m, BT.powerSweet, c.zoneP);
    if (c.phase === 'hook') {
      meter(x, X, MW, H, C, c.m, c.hookSweet, c.zoneH);
      x.strokeStyle = C.cream; x.lineWidth = 2; x.beginPath(); x.moveTo(X + 8, H - 8); x.lineTo(X + 8, 8); x.stroke();
      x.beginPath(); x.moveTo(X + MW - 6, H - 8); x.quadraticCurveTo(X + MW - 4, 10, X + MW - 20, 8); x.stroke();
      return;
    }
    if (c.phase === 'easy') return meter(x, X, MW, H, C, c.m, 0.5, BT.easyZone * c.win / 2);
    // aiming: the lane seen end on, with where you stand and where the ball will arrive
    const y = H * 0.5, toX = v => X + (v / (SPEC.half * 1.15) * 0.5 + 0.5) * MW;
    rr(x, X, y - H * 0.22, MW, H * 0.44, 'rgba(214,160,96,.35)', 3);
    x.fillStyle = 'rgba(246,232,200,.25)'; for (let i = 1; i < 8; i++) { const bx = toX((i - 4) * 5 * SPEC.board); x.beginPath(); x.moveTo(bx, y - 6); x.lineTo(bx + 4, y + 4); x.lineTo(bx - 4, y + 4); x.fill(); }
    for (const n of c.rack) { x.fillStyle = 'rgba(246,232,200,.7)'; x.beginPath(); x.arc(toX(SPOTS[n - 1][0]), y - H * 0.3 + (3 - Math.floor((SPOTS[n - 1][1] - LANE.length) / 0.26)) * 2, 2.5, 0, 7); x.fill(); }
    const fx = toX(c.I.from), tx = toX(c.I.target);
    x.strokeStyle = C.mustard; x.lineWidth = 2.5; x.beginPath(); x.moveTo(fx, H - 6); x.quadraticCurveTo(fx + (tx - fx) * 0.5 + c.I.hook * MW * 0.35, y, tx, 8); x.stroke();
    x.fillStyle = c.feet ? C.mustard : C.cream; x.beginPath(); x.arc(fx, H - 7, 6, 0, 7); x.fill();
    x.strokeStyle = c.feet ? C.cream : C.mustard; x.lineWidth = 3; x.beginPath(); x.arc(tx, 9, 6, 0, 7); x.stroke();
  } };
  T.sync = () => {
    const board = Math.round((SPEC.half - c.I.from) / SPEC.board);
    T.label = { aim: c.feet ? `Move your feet · board ${board}` : 'Aim your line', power: 'Power', hook: 'Hook', easy: 'Roll when the needle is centred' }[c.phase] || '';
    return T;
  };
  return T.sync();
}
