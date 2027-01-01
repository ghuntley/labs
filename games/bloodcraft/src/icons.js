// Painted ability and item icons, drawn once to small canvases.
const cache = new Map();
const HUES = { axe: 18, chain: 30, shield: 205, whirl: 8, heart: 350, lance: 352, burst: 345, siphon: 320, rain: 12, skull: 280, fangs: 275, drop: 355, step: 265, frenzy: 335,
  sun: 42, mend: 130, chalice: 0, bloom: 330, ward: 48, pact: 355, dodge: 190, flask: 350, recall: 215 };

function glyph(x, id) {
  const P = (pts, close = true) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); if (close) x.closePath(); };
  const circ = (a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, 7); };
  const drop = (a, b, s) => { x.beginPath(); x.moveTo(a, b - s * 1.5); x.bezierCurveTo(a + s * 0.4, b - s * 0.7, a + s, b - s * 0.2, a + s, b + s * 0.3); x.arc(a, b + s * 0.3, s, 0, Math.PI); x.bezierCurveTo(a - s, b - s * 0.2, a - s * 0.4, b - s * 0.7, a, b - s * 1.5); };
  const fill = () => { x.fill(); x.stroke(); };
  const line = (pts, w = 6) => { const o = x.lineWidth, st = x.strokeStyle; x.lineCap = 'round'; x.lineJoin = 'round'; P(pts, false); x.lineWidth = w + 5; x.stroke(); x.strokeStyle = x.fillStyle; x.lineWidth = w; x.stroke(); x.lineWidth = o; x.strokeStyle = st; };
  const arc = (a, b, r, s, e, w = 6) => { const o = x.lineWidth, st = x.strokeStyle; x.lineCap = 'round'; x.beginPath(); x.arc(a, b, r, s, e); x.lineWidth = w + 5; x.stroke(); x.strokeStyle = x.fillStyle; x.lineWidth = w; x.stroke(); x.lineWidth = o; x.strokeStyle = st; };
  const rot = (a, f) => { x.save(); x.translate(48, 48); x.rotate(a); x.translate(-48, -48); f(); x.restore(); };
  const blade = (len = 34, w = 6) => { P([[48, 48 - len], [48 + w, 48 - len + 12], [48 + w, 60], [48 - w, 60], [48 - w, 48 - len + 12]]); fill(); P([[34, 60], [62, 60], [62, 66], [34, 66]]); fill(); P([[45, 66], [51, 66], [51, 80], [45, 80]]); fill(); };
  const star = (a, b, r1, r2, n) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, t = (i / n) * Math.PI - Math.PI / 2; x.lineTo(a + Math.cos(t) * r, b + Math.sin(t) * r); } x.closePath(); };
  switch (id) {
    case 'axe': rot(0.7, () => { line([[48, 16], [48, 84]], 6); x.beginPath(); x.moveTo(50, 24); x.quadraticCurveTo(66, 22, 76, 12); x.quadraticCurveTo(86, 36, 76, 58); x.quadraticCurveTo(66, 46, 50, 44); x.closePath(); fill(); P([[46, 28], [30, 35], [46, 42]]); fill(); }); break;
    case 'chain': for (let i = 0; i < 4; i++) { x.save(); x.translate(24 + i * 16, 72 - i * 16); x.rotate(-0.785); x.beginPath(); x.ellipse(0, 0, 12, i % 2 ? 4 : 8, 0, 0, 7); const st = x.strokeStyle; x.lineWidth = 10; x.stroke(); x.strokeStyle = x.fillStyle; x.lineWidth = 5; x.stroke(); x.strokeStyle = st; x.lineWidth = 4; x.restore(); } break;
    case 'shield': x.beginPath(); x.moveTo(48, 12); x.lineTo(78, 22); x.quadraticCurveTo(78, 66, 48, 86); x.quadraticCurveTo(18, 66, 18, 22); x.closePath(); fill(); x.fillStyle = '#7a1020'; drop(48, 48, 11); x.fill(); break;
    case 'whirl': for (let i = 0; i < 3; i++) rot(i * 2.094, () => { x.beginPath(); x.arc(48, 48, 34, 0, 1.9); x.arc(56, 44, 26, 1.7, 0.1, true); x.closePath(); fill(); }); circ(48, 48, 7); fill(); break;
    case 'heart': x.beginPath(); x.moveTo(48, 82); x.bezierCurveTo(0, 50, 14, 8, 48, 30); x.bezierCurveTo(82, 8, 96, 50, 48, 82); fill(); x.strokeStyle = '#5a0010'; x.lineWidth = 5; P([[50, 30], [42, 46], [54, 54], [46, 72]], false); x.stroke(); break;
    case 'lance': rot(0.785, () => { P([[48, 4], [58, 34], [52, 60], [52, 90], [44, 90], [44, 60], [38, 34]]); fill(); }); line([[14, 60], [26, 48]], 3); line([[36, 84], [48, 72]], 3); break;
    case 'burst': star(48, 48, 40, 15, 9); fill(); x.fillStyle = '#8a0018'; circ(48, 48, 10); x.fill(); break;
    case 'siphon': x.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * 11, r = 4 + t * 32; x.lineTo(48 + Math.cos(a) * r, 48 + Math.sin(a) * r); } x.lineCap = 'round'; x.lineWidth = 12; x.stroke(); x.strokeStyle = x.fillStyle; x.lineWidth = 7; x.stroke(); break;
    case 'rain': for (const [a, b, s] of [[28, 34, 9], [62, 28, 10], [46, 62, 12], [74, 66, 8], [22, 70, 7]]) { drop(a, b, s); fill(); } break;
    case 'skull': x.beginPath(); x.arc(48, 42, 28, Math.PI * 0.8, Math.PI * 2.2); x.lineTo(62, 80); x.lineTo(34, 80); x.closePath(); fill(); x.fillStyle = '#2a0010'; circ(37, 46, 8); x.fill(); circ(59, 46, 8); x.fill(); P([[48, 54], [53, 64], [43, 64]]); x.fill(); for (const a of [41, 48, 55]) x.fillRect(a - 1.5, 70, 3, 10); break;
    case 'fangs': rot(0.6, () => blade(36, 6)); rot(-0.6, () => blade(36, 6)); break;
    case 'drop': drop(48, 50, 24); fill(); x.fillStyle = 'rgba(120,0,20,.7)'; x.beginPath(); x.arc(48, 58, 15, 0.2, 1.6); x.lineTo(48, 58); x.fill(); break;
    case 'step': x.globalAlpha = 0.45; circ(28, 30, 10); x.fill(); P([[16, 78], [20, 44], [36, 44], [40, 78]]); x.fill(); x.globalAlpha = 1; circ(64, 28, 11); fill(); P([[50, 82], [54, 44], [74, 44], [80, 82]]); fill(); line([[30, 58], [46, 58]], 4); break;
    case 'frenzy': for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(30 + i * 20, 12); x.quadraticCurveTo(44 + i * 20, 48, 18 + i * 20, 84); x.quadraticCurveTo(30 + i * 20, 48, 30 + i * 20, 12); fill(); } break;
    case 'sun': star(48, 48, 40, 22, 12); fill(); x.fillStyle = '#c85a00'; circ(48, 48, 13); x.fill(); break;
    case 'mend': P([[38, 16], [58, 16], [58, 38], [80, 38], [80, 58], [58, 58], [58, 80], [38, 80], [38, 58], [16, 58], [16, 38], [38, 38]]); fill(); break;
    case 'chalice': x.beginPath(); x.moveTo(24, 22); x.lineTo(72, 22); x.quadraticCurveTo(70, 54, 52, 56); x.lineTo(52, 70); x.lineTo(66, 80); x.lineTo(30, 80); x.lineTo(44, 70); x.lineTo(44, 56); x.quadraticCurveTo(26, 54, 24, 22); fill(); x.fillStyle = '#b00020'; x.fillRect(28, 26, 40, 9); break;
    case 'bloom': for (let i = 0; i < 6; i++) rot(i * 1.047, () => { x.beginPath(); x.ellipse(48, 28, 10, 18, 0, 0, 7); fill(); }); x.fillStyle = '#ffe080'; circ(48, 48, 10); fill(); break;
    case 'ward': arc(48, 48, 32, 0, 6.283, 5); P([[48, 22], [68, 60], [28, 60]]); x.lineWidth = 5; x.stroke(); circ(48, 48, 8); fill(); break;
    case 'pact': arc(36, 48, 20, 0, 6.283, 7); arc(60, 48, 20, 0, 6.283, 7); x.fillStyle = '#ff3050'; drop(48, 48, 9); fill(); break;
    case 'dodge': for (let i = 0; i < 3; i++) { x.globalAlpha = 0.4 + i * 0.3; line([[22 + i * 18, 24], [42 + i * 18, 48], [22 + i * 18, 72]], 8); } x.globalAlpha = 1; break;
    case 'flask': case 'recall': if (id === 'recall') { P([[48, 14], [80, 44], [70, 44], [70, 80], [26, 80], [26, 44], [16, 44]]); fill(); x.fillStyle = '#40202a'; x.fillRect(41, 56, 14, 24); break; }
    // falls through
    default:
      if (id === 'flask' || id === 'trinket') { if (id === 'trinket') { arc(48, 56, 20, 0, 6.283, 8); P([[48, 14], [60, 28], [48, 40], [36, 28]]); fill(); break; } P([[40, 14], [56, 14], [56, 34], [74, 70], [68, 82], [28, 82], [22, 70], [40, 34]]); fill(); x.fillStyle = '#c01030'; P([[33, 56], [63, 56], [71, 72], [66, 79], [30, 79], [25, 72]]); x.fill(); }
      else if (id === 'w0') glyph(x, 'axe');
      else if (id === 'w1' || id === 'w3') rot(0.785, () => { line([[48, 30], [48, 92]], 5); if (id === 'w1') { P([[48, 4], [60, 22], [48, 36], [36, 22]]); fill(); } else { arc(48, 22, 12, 0, 6.283, 5); } });
      else if (id === 'w2') rot(0.785, () => blade(38, 7));
      else if (id === 'head') { x.beginPath(); x.moveTo(22, 78); x.lineTo(22, 44); x.quadraticCurveTo(22, 14, 48, 14); x.quadraticCurveTo(74, 14, 74, 44); x.lineTo(74, 78); x.lineTo(56, 78); x.lineTo(56, 56); x.lineTo(40, 56); x.lineTo(40, 78); x.closePath(); fill(); x.fillStyle = '#1a1014'; x.fillRect(28, 42, 40, 8); }
      else if (id === 'chest') { P([[34, 16], [48, 26], [62, 16], [84, 30], [74, 48], [66, 44], [66, 82], [30, 82], [30, 44], [22, 48], [12, 30]]); fill(); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(30, 60, 36, 6); x.fillRect(46, 28, 4, 32); }
      else if (id === 'hands') { P([[30, 84], [26, 50], [18, 38], [26, 34], [34, 44], [34, 18], [42, 18], [43, 38], [45, 12], [53, 12], [54, 38], [56, 16], [64, 16], [64, 40], [67, 24], [74, 26], [70, 60], [62, 84]]); fill(); }
  }
}

export function icon(id, hue = HUES[id] ?? 0, sat = 80) {
  const key = `${id}${hue}${sat}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(40, 36, 4, 48, 48, 70);
  g.addColorStop(0, `hsl(${hue},${sat}%,46%)`); g.addColorStop(0.55, `hsl(${hue},${sat}%,22%)`); g.addColorStop(1, `hsl(${hue + 20},${sat}%,7%)`);
  x.fillStyle = g; x.fillRect(0, 0, 96, 96);
  let s = id.length * 7 + hue; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) { x.fillStyle = `hsla(${hue + r() * 40 - 20},${sat}%,${30 + r() * 40}%,.13)`; x.beginPath(); x.ellipse(r() * 96, r() * 96, 8 + r() * 22, 3 + r() * 6, r() * 3, 0, 7); x.fill(); }
  const f = x.createLinearGradient(0, 10, 0, 86); f.addColorStop(0, '#fffaf0'); f.addColorStop(0.5, `hsl(${hue},90%,80%)`); f.addColorStop(1, `hsl(${hue},70%,52%)`);
  x.save(); x.shadowColor = `hsl(${hue},100%,60%)`; x.shadowBlur = 14; x.fillStyle = f; x.strokeStyle = 'rgba(20,4,8,.9)'; x.lineWidth = 4; x.lineJoin = 'round';
  x.translate(9.6, 9.6); x.scale(0.8, 0.8); glyph(x, id); x.restore();
  const v = x.createRadialGradient(48, 48, 30, 48, 48, 68); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = v; x.fillRect(0, 0, 96, 96);
  const url = c.toDataURL(); cache.set(key, url); return url;
}
const RH = [[30, 10], [125, 55], [210, 75], [275, 70], [28, 95]];
export const itemIcon = (it, cls) => icon(it.slot === 0 ? 'w' + cls : ['', 'head', 'chest', 'hands', 'trinket'][it.slot], ...RH[it.rarity]);
