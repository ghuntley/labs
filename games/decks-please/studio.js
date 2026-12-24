// Integer scanlines throughout: even the tiny frames are drawn on the same
// pixel grid. No scaled vector edges, external images or per-frame art loop.
const ink = '#181921';
const dark = '#29232a';
const gold = '#ffcf75';
const cream = '#fff0be';
const round = Math.round;
function paint(canvas, w, h) {
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  let seed = 404, ox = 0, oy = 0;
  const rand = n => (seed = seed * 16807 % 2147483647) % n;
  const origin = (x = 0, y = 0) => { ox = round(x); oy = round(y); };
  function box(c, x, y, width = 1, height = 1) {
    ctx.fillStyle = c;
    ctx.fillRect(ox + round(x), oy + round(y), round(width), round(height));
  }
  function oval(c, x, y, rx, ry) {
    for (let i = -ry; i <= ry; i++) {
      const r = round(rx * Math.sqrt(1 - i * i / ((ry + .3) ** 2)));
      box(c, x - r, y + i, r * 2 + 1);
    }
  }
  function line(c, x, y, a, b, size = 1) {
    const n = Math.max(Math.abs(a - x), Math.abs(b - y), 1);
    for (let i = 0; i <= n; i++) box(c, x + i / n * (a - x), y + i / n * (b - y), size, size);
  }
  function shape(c, ...xy) {
    const ys = xy.filter((v, i) => i % 2);
    const end = Math.max(...ys);
    for (let y = Math.min(...ys); y < end; y++) {
      const edges = [];
      for (let i = 0, j = xy.length - 2; i < xy.length; j = i, i += 2) {
        const a = xy[i + 1], b = xy[j + 1];
        if ((a <= y) === (b <= y)) continue;
        edges.push(round(xy[i] + (xy[j] - xy[i]) * ((y - a) / (b - a))));
      }
      edges.sort((a, b) => a - b);
      for (let i = 0; i < edges.length; i += 2) box(c, edges[i], y, edges[i + 1] - edges[i]);
    }
  }
  function dots(c, x, y, width, height) {
    for (let i = 0; i < height; i++) for (let j = i % 2; j < width; j += 2) box(c, x + j, y + i);
  }
  return { box, oval, line, shape, dots, origin, rand, w, h };
}

function sunset(p, width, bottom) {
  const { box, oval, line, shape, rand } = p;
  const sun = width - round(bottom * .27);
  const horizon = round(bottom * .65);
  const bands = ['#765764', '#9e6363', '#bd6b5c', '#dc7957', '#ee925e', '#fba758', '#ffbe65', '#ffcc71', '#ffdb87'];
  bands.forEach((color, i) => box(color, 0, bottom * i / 15, width, bottom));
  oval('#ffda77', sun, horizon - 19, 24, 24);
  oval('#ffed93', sun, horizon - 19, 19, 19);
  oval('#fff4be', sun, horizon - 19, 16, 16);
  for (let i = 0; i < width / 3; i++) {
    const x = rand(width), y = rand(horizon - 4);
    const c = y > horizon / 2 ? '#ffb75d' : '#d27860';
    box(c, x, y, 5 + rand(25));
    if (i % 4) continue;
    box(c, x + 6, y - 2, 15, 3); box(c, x + 12, y - 5, 7, 3);
    box('#ffc076', x - 1, y + 1, 24);
  }
  for (let i = 0; i < 10; i++) {
    const x = rand(width), y = rand(horizon - 18) + 9;
    line('#774655', x, y, x + 3, y + 2); line('#774655', x + 3, y + 2, x + 5, y);
  }
  for (let i = 0; i < 2; i++) for (let x = -40; x < width; x += 15) {
    const y = horizon + i * 8 + rand(10);
    shape(i ? '#c87057' : '#e69059', x - 25, bottom, x - 25, y + 9, x, y, x + 36, y + 8, x + 36, bottom);
  }
  box('#f4a755', 0, horizon + 16, width, bottom - horizon);
  for (let i = 0; i < 100; i++) box(i % 2 ? '#e58750' : gold, rand(width), horizon + 16 + rand(19), rand(12));
  // Bridge, distant downtown and a second, silhouetted ridge of rooftops.
  const pier = sun - 9;
  for (const x of [pier - 83, pier]) {
    for (let l = -42; l <= 42; l++) {
      const rise = round((1 - Math.abs(l) / 42) ** 2 * 30);
      box('#a94f3c', x + l, horizon + 10 - rise, 1, l % 4 ? 1 : rise + 4);
    }
    box('#a84635', x - 2, horizon - 21, 2, 50);
    box('#8e433a', x + 2, horizon - 21, 2, 50);
    for (let j = -19; j < 13; j += 7) box('#a34836', x - 2, horizon + j, 6, 2);
  }
  box('#92443c', 0, horizon + 13, width, 3);
  for (let layer = 0; layer < 3; layer++) {
    for (let x = -5; x < width;) {
      const bw = 6 + rand(12) + layer * 2;
      const y = bottom - rand(34) - 24 + layer * 14 + (Math.abs(x - pier) < 36 ? 24 : 0);
      const c = ['#9f5150', '#64404a', '#392f3b'][layer];
      box(c, x, y, bw, 78); box(c, x + 3, y - 2, 4, 4);
      if (!rand(4)) box(c, x + 4, y - 9, 1, 10);
      box('#ffa35d', x + bw - 1, y, 1, 18);
      for (let j = y + 3; j < bottom; j += 4) for (let k = x + 2; k < x + bw - 2; k += 4) {
        if (!rand(3)) box(rand(3) ? '#f69b51' : gold, k, j, 2, 2);
      }
      x += bw;
    }
  }
  // Venetian blinds and a heavy sash.
  for (let j = 0; j < 3; j++) {
    box(dark, 0, j * 6, width, 3); box('#794441', 0, 3 + j * 6, width);
  }
  box(dark, 12, 0, 2, 52); box(dark, 11, 50, 4, 6);
  box(ink, width - 6, 0, 14, bottom); box('#b3643a', width - 6, 0, 2, bottom);
  box('#673a33', width + 3, 0, 7, bottom); box('#a45434', width + 5, 0, 1, bottom);
  box(ink, 0, bottom - 5, width + 10, 10); box('#c87d42', 0, bottom - 6, width + 8, 2);
}

function panels(p) {
  const { box, rand, w, h } = p;
  box('#703e32', 0, 0, w, h);
  for (let x = 0; x < w; x += 23) {
    box(['#884933', '#955136', '#814430'][rand(3)], x + 1, 0, 21, h);
    box('#432931', x, 0, 2, h); box('#bb6b3b', x + 2, 0, 1, h);
    for (let i = 0; i < 36; i++) box(i % 2 ? '#3a18252e' : '#ffb75820', x + rand(19) + 3, rand(h), 1, rand(32));
  }
  for (let i = 0; i < 6; i++) box('#1a0e2438', 0, 0, w, 8 + i * 7);
}

function framedChart(p, x, y) {
  const { box, line } = p;
  box('#3c2126', x + 2, y + 3, 58, 43); box('#261d24', x, y, 58, 43);
  box('#ca8248', x + 2, y + 2, 54, 39); box('#553236', x + 3, y + 3, 52, 37);
  box('#263235', x + 5, y + 5, 48, 33);
  for (let i = 0; i < 6; i++) box('#46504a', x + 9 + 7 * i, y + 32 - 3 * i, 4, 3 + 3 * i);
  const path = [9, 30, 15, 24, 22, 26, 32, 15, 36, 18, 47, 8];
  for (let i = 2; i < path.length; i += 2) line(gold, x + path[i-2], y + path[i-1], x + path[i], y + path[i+1], 2);
  box(gold, x + 41, y + 8, 8, 2); box(gold, x + 47, y + 8, 2, 8);
}

function lamp(p, x, y) {
  const { oval, shape, box, line } = p;
  oval('#ffac4222', x, y, 47, 47); oval('#ffad432a', x, y, 36, 35);
  box(dark, x - 2, y - 18, 5, 113); box('#d78a44', x - 1, y + 15, 1, 70);
  line(dark, x + 13, y + 12, x + 13, y + 39); oval(gold, x + 13, y + 38, 1, 2);
  shape(dark, x - 27, y + 16, x - 16, y - 17, x + 16, y - 17, x + 27, y + 16);
  shape('#e88037', x - 25, y + 14, x - 15, y - 15, x + 15, y - 15, x + 25, y + 14);
  shape('#ffb54c', x - 20, y + 14, x - 12, y - 15, x + 10, y - 15, x + 16, y + 14);
  shape('#ffdb77', x - 13, y + 14, x - 8, y - 15, x + 5, y - 15, x + 7, y + 14);
  box(cream, x - 24, y + 12, 48, 2); box(gold, x - 15, y - 15, 30);
  oval(cream, x, y + 16, 5, 2);
}

function plant(p, x, y) {
  const { line, shape, rand, box } = p;
  for (let i = 0; i < 18; i++) {
    const dx = rand(54) - 27, dy = rand(38) + 13;
    const tone = ['#252b2b', '#394136', '#545738', '#232529'][i % 4];
    line(tone, x, y, x + dx, y - dy, 2);
    shape(tone, x + dx, y - dy, x + dx - 6, y - dy - 9, x + dx - 4, y - dy - 16,
      x + dx + 3, y - dy - 8, x + dx + 2, y - dy);
    line('#b57540', x + dx - 4, y - dy - 16, x + dx + 2, y - dy - 9);
  }
  box(ink, x - 12, y, 24, 4); box('#754133', x - 10, y + 4, 20, 18);
}

function couch(p, x, y) {
  const { box, shape, dots, line, w } = p;
  box(ink, -x, y + 5, w, 184);
  for (let j = -5; j <= 4; j++) {
    const a = j * 100 - 47;
    box('#15232d', a, y + 2, 98, 116);
    box('#274453', a + 3, y + 3, 93, 75); box('#375866', a + 5, y, 88, 29);
    box('#588082', a + 5, y, 88, 3); box('#d1965d', a + 7, y, 73);
    dots('#2c4b57', a + 5, y + 22, 88, 8);
    for (let i = 0; i < 4; i++) line('#1b3442', a + 12 + i * 22, y + 42, a + 8 + i * 23, y + 65, 2);
    box('#1c3542', a + 40, y + 28, 8, 4); box('#51707a', a + 40, y + 32, 6);
  }
  // Slumped, piped cushion.
  shape('#121823', -95, 91, -77, 3, -59, 8, 57, 6, 75, 1, 90, 101);
  shape('#494245', -90, 85, -75, 6, -57, 11, 56, 9, 73, 4, 84, 88);
  shape('#67544b', -74, 6, -39, 13, 67, 8, 74, 32, 63, 21, -62, 39);
  shape('#373339', -89, 87, -65, 17, -49, 41, 37, 40, 69, 14, 79, 83);
  line('#e49b60', -75, 6, -51, 11); line('#9d7659', 73, 4, 49, 9, 2);
  line('#ad7552', -76, 7, -81, 34, 2); line('#836050', 73, 6, 74, 20);
  dots('#423a3e', -68, 26, 9, 22);
}

function hoodie(p) {
  const { shape, line, box } = p;
  shape('#10131e', -128, 180, -121, 103, -105, 84, -84, 78, -77, 59, -71, 54, -54, 52,
    53, 54, 68, 51, 77, 59, 86, 76, 107, 81, 125, 99, 140, 180);
  shape('#252734', -121, 132, -116, 105, -99, 87, -73, 78, -74, 64, -64, 56,
    -52, 55, -40, 78, -17, 91, -7, 103, -55, 94, -99, 112);
  shape('#303240', 16, 100, 48, 74, 64, 54, 73, 59, 80, 77, 62, 84, 99, 84, 116, 99, 68, 92);
  shape('#161b27', 36, 128, 78, 91, 111, 96, 125, 109, 134, 167);
  shape('#1b1d2a', -28, 96, -63, 70, -59, 61, -66, 65, -67, 79);
  line('#bc7448', -100, 85, -82, 79, 2); line('#97604a', -79, 68, -73, 57, 2);
  line('#48434a', -66, 82, -20, 95, 2); line('#56505a', 19, 97, 69, 80, 2);
  line('#11121b', -48, 91, -55, 129, 4); line('#777172', -48, 91, -52, 121);
  line('#10151e', 48, 91, 58, 129, 5); line('#756365', 49, 91, 55, 122);
  box('#3c3d47', 0, 96, 5, 49);
  for (let i = 0; i < 20; i++) box('#93877a', i % 2 * 2, 98 + i * 2, 2);
  box('#aba796', 0, 101, 5, 8); box('#4b4548', 1, 105, 3, 3);
}

// Low camera angle: tiny level eyes, receding sandy hair, heroic second chin.
function angel(p, mood) {
  const { box, line, shape, dots, oval } = p;
  hoodie(p);
  const outline = '#34232a', shadow = '#8f4f44', mid = '#c37758', skin = '#e69b6b', light = '#ffbd82';
  shape(outline, -54, 48, -51, 30, -42, 14, -21, 4, 4, 1, 29, 6, 42, 14, 52, 32, 58, 59,
    55, 73, 38, 86, 22, 94, 8, 98, -12, 97, -37, 88, -54, 73, -58, 59);
  shape(shadow, -52, 49, -46, 25, -31, 13, 2, 6, 36, 15, 48, 31, 53, 49, 55, 67, 44, 79,
    26, 89, 10, 95, -9, 95, -32, 86, -50, 72, -56, 60);
  shape(mid, -54, 56, -49, 30, -33, 15, 3, 7, 31, 14, 42, 28, 46, 42, 49, 61, 42, 75,
    24, 84, 12, 91, -11, 91, -34, 82, -50, 70);
  shape(skin, -51, 62, -47, 33, -34, 16, -3, 8, 26, 14, 35, 25, 38, 40, 43, 56, 37, 67,
    23, 76, 11, 85, -9, 84, -24, 77, -40, 74);
  shape(light, -45, 39, -41, 24, -27, 15, -8, 12, 11, 14, 18, 20, -1, 21, -15, 28, -35, 33,
    -31, 40, -19, 46, -34, 56, -33, 65, -41, 63, -47, 54);
  // Hair mass, high part, streaks of lamplight.
  shape('#694337', -53, 43, -51, 26, -41, 13, -29, 9, -22, 3, -6, 2, 2, 0, 18, 4, 24, 7,
    36, 9, 48, 21, 52, 33, 51, 44, 45, 33, 40, 21, 28, 15, 16, 11, -10, 10, -27, 13, -42, 24, -46, 36);
  shape('#b47b50', -51, 30, -42, 13, -28, 8, -18, 2, 4, 2, 18, 6, 30, 11, 4, 8, -21, 10, -39, 18);
  line('#d5975e', -42, 13, -25, 7, 2); line(gold, -41, 14, -32, 10);
  for (let i = 0; i < 11; i++) line(i % 3 ? '#e4af6c' : '#876249', -26 + i * 4, 7 - i % 3, -18 + i * 4, 1 + i % 4);
  line('#704332', 24, 7, 36, 14); line('#b17a53', 30, 10, 44, 18);
  line('#ae724a', 43, 18, 48, 30); line('#ffcd7f', -44, 17, -51, 32, 2);
  // Lower lids, asymmetrical brow and pale irises.
  for (const s of [-1, 1]) {
    const x = s * 19 - 1;
    const y = mood === 'pass' && s < 0 ? -3 : mood === 'wire' ? -1 : 0;
    oval(mid, x, 35, 14, 6);
    box('#b96c4e', x - 9, 30, 19, 3);
    line('#995740', x - s * 11, 28 + y, x - s * 2, 26 + y, 3);
    line('#995740', x - s * 2, 26 + y, x + s * 10, 29 + y, 2);
    line('#e3aa6a', x - s * 10, 26 + y, x - s * 2, 25 + y, 2);
    line('#efbb75', x - s * 2, 25 + y, x + s * 9, 27 + y, 2);
    box('#713c36', x - 9, 33, 18, 3); box('#553135', x - 7, 32, 14, 2);
    box('#ffdab0', x - 8, 35, 16, 2); box('#f9cb9c', x - 5, 37, 11);
    const look = mood === 'pass' ? -2 : 0;
    box('#393a3e', x - 4 + look, 33, 8, 4); box('#48606a', x - 3 + look, 35, 6, 3);
    box(ink, x - 2 + look, 33, 4, 4); box(cream, x - 2 + look, 34, 2);
    line('#ac5d48', x - 7, 38, x + 5, 39); line('#f7b47c', x - 5, 40, x + 6, 41);
    // Ear and white wireless earbud.
    oval(shadow, s * 53, 51, 5, 10); oval(mid, s * 54, 49, 4, 7);
    oval('#713936', s * 53, 51, 3, 4);
    oval(outline, s * 56, 51, 5, 5); box(outline, s * 59 - 3, 50, 6, 13);
    oval('#b7c5c0', s * 56, 51, 4, 4); box('#c0d1ce', s * 59 - 2, 51, 4, 10);
    oval('#fffbdf', s * 56, 50, 3, 3); box('#fff9de', s * 59 - 2, 51, 2, 9);
    box('#738084', s * 59 - 2, 60, 3, 2);
  }
  shape(mid, 1, 31, 6, 34, 10, 44, 14, 47, 10, 51, -7, 51, -13, 47, 0, 43);
  shape(light, -6, 34, -2, 31, 0, 40, 5, 44, -7, 46, -13, 45, -7, 42);
  oval(shadow, -8, 48, 4, 2); oval('#673333', -8, 48, 2, 1);
  oval(shadow, 7, 48, 4, 2); oval('#592d2b', 7, 48, 2, 1);
  box('#ad6046', -4, 50, 8, 2); box('#f5ac71', -4, 52, 7, 3);
  line(mid, -15, 50, -22, 59, 2); line(mid, 15, 50, 21, 59, 2);
  oval('#c1755a', -1, 61, 18, 4); box('#985043', -10, 58, 21, 3);
  box('#492b2d', -16, 60, 31, 2);
  if (mood === 'wire' || mood === 'talk') {
    box('#552c30', -12, 60, 23, 5); box('#ffdda8', -10, 60, 20, 2);
    box('#8e4942', -7, 64, 13); box('#60332e', 14, 59, 3, 2);
  } else if (mood === 'pass') { box('#60332e', -18, 62, 4, 2); box('#60332e', 13, 62, 4, 2); }
  box('#e79474', -9, 63, 16); box('#a65b48', -10, 66, 18);
  oval('#f1a778', -4, 72, 15, 4);
  line('#c77b5b', -18, 76, -10, 79); box('#c77b5b', -10, 79, 20);
  line('#bb7152', 10, 79, 19, 75); box('#efaa74', -10, 81, 17);
  dots('#a5675060', -26, 67, 9, 7); dots('#a5675070', 18, 66, 10, 8);
  dots('#96554580', -14, 85, 24, 4); dots('#77453770', 39, 64, 7, 7);
}

function laptop(p, x, y) {
  const { shape, box, line } = p;
  p.origin(x, y);
  shape(ink, -72, 3, -70, 0, 59, 0, 62, 2, 76, 72, -57, 72);
  shape('#8e8880', -69, 3, 59, 3, 72, 69, -55, 69);
  shape('#5c5b5c', -67, 5, 58, 5, 71, 69, -53, 69);
  shape('#74706b', -67, 4, 32, 4, -35, 68, -54, 68);
  shape('#807871', -63, 4, -2, 4, -55, 59);
  box('#e8b774', -68, 2, 125); line('#e0ac71', -70, 3, -56, 67);
  box(ink, -58, 69, 151, 5); box('#84776a', -56, 69, 146, 2);
  // Winged dollar, cast into the lid.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) box('#39363c', s < 0 ? -24 + 4 * i : 11, 27 + i * 4, 14 - i * 4, 3);
  }
  box('#39363c', -6, 25, 13, 3); box('#39363c', -7, 26, 4, 8); box('#39363c', -6, 32, 13, 3);
  box('#39363c', 4, 33, 4, 8); box('#39363c', -6, 39, 13, 3); box('#39363c', -1, 22, 3, 23);
  box('#3d3535', 42, 50, 19, 13); box('#d86636', 43, 51, 17, 11);
  line(cream, 46, 58, 49, 55, 2); line(cream, 49, 55, 52, 57, 2); line(cream, 52, 57, 56, 53, 2);
  p.origin();
}

function stillLife(p, top, mobile) {
  const { w, h, box, line, oval, shape, rand } = p;
  box(ink, 0, top, w, h);
  box('#673931', 0, top + 2, w, h); box('#ab6039', 0, top + 2, w, 2);
  for (let i = 0; i < 220; i++) box(i % 3 ? '#36202a70' : '#f89a5340', rand(w), top + rand(75), rand(40), 1);
  p.origin(w - (mobile ? 19 : 33), top);
  oval('#301e25', 0, 9, 28, 6);
  // Ceramic mug and blocky steam.
  oval(ink, 12, -6, 10, 10); oval('#c89966', 12, -6, 8, 8); oval('#29212a', 12, -6, 5, 5);
  box(ink, -15, -20, 29, 29); oval(ink, -1, 8, 13, 3);
  box('#c9986a', -13, -19, 25, 26); box('#855849', 7, -18, 5, 26);
  box('#e3b576', -13, -17, 5, 22); box(cream, -12, -17, 2, 11);
  oval('#ffcf86', -1, -19, 13, 3); oval('#4d2e28', -1, -19, 11, 2);
  oval(ink, -2, -6, 6, 6); box('#ebae64', -5, -7, 2, 2); box('#ebae64', 0, -7, 2, 2); box('#ebae64', -4, -3, 5);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 17; i++) box('#ffdb973e', Math.sin(i / 3) * 2 - 6 + j * 8, -24 - i * (j ? 1.5 : 1), 3, 2);
  p.origin();
}

function paperwork(p, top) {
  const { w, box, line, oval, shape } = p;
  // A lead pencil on the pile spilling off the left of the desk.
  p.origin(-20, top);
  shape(ink, 0, 10, 49, 18, 61, 24, 78, 27, 67, 60, 0, 60);
  shape('#cf8b45', 0, 13, 47, 20, 51, 25, 75, 29, 60, 60, 0, 60);
  shape('#854630', 0, 25, 62, 34, 50, 60, 0, 60);
  shape('#e6bd80', 0, 22, 59, 30, 46, 60, 0, 60);
  for (let i = 0; i < 5; i++) line('#a47250', 0, 28 + i * 4, 46 - 3 * i, 34 + i * 4);
  line(ink, 38, 26, 10, 51, 5); line('#d4873d', 38, 26, 10, 51, 3);
  line(gold, 38, 26, 10, 51); line('#7f4335', 37, 27, 33, 31, 3);
  // Crooked stack of forms and the desk's big red stamp.
  p.origin(w - 88, top + 30);
  for (let i = 0; i < 6; i++) {
    const y = 22 - i * 3, x = (i % 2) * 4;
    shape(ink, x, y, x + 88, y - 8, x + 114, y + 20, x + 19, y + 31);
    shape(i === 4 ? '#da8d3b' : '#cc9961', x + 2, y + 1, x + 88, y - 7, x + 114, y + 19, x + 20, y + 29);
  }
  for (let i = 0; i < 4; i++) line('#865443', 47 + i * 2, 10 + i * 3, 86 + i * 2, 6 + i * 3);
  box(ink, 5, -3, 34, 13); box('#86392f', 7, -2, 30, 9); box('#fc7846', 8, -2, 27, 3);
  box(ink, 15, -17, 14, 15); box('#862731', 17, -12, 10, 10);
  oval(ink, 22, -18, 11, 10); oval('#ab352b', 22, -18, 9, 8); oval('#ee5833', 20, -20, 7, 5);
  box('#ffab5a', 17, -24, 6, 2); box('#ffb859', 15, -22, 3, 2);
  p.origin();
}

export function drawOffice(canvas) {
  if (!canvas.clientWidth || !canvas.clientHeight) return;
  const aspect = canvas.clientWidth / canvas.clientHeight;
  const mobile = aspect < 1;
  const h = mobile ? 394 : round(Math.max(248, 368 / aspect));
  const w = round(aspect * h);
  const p = paint(canvas, w, h);
  const x = round(w * (mobile ? .52 : .745)), y = round(h * (mobile ? .305 : .246));
  const sash = round(w * (mobile ? .72 : .583));
  panels(p);
  sunset(p, sash, y + 19);
  if (!mobile) framedChart(p, sash + 17, 11);
  lamp(p, w - (mobile ? 15 : 39), y - (mobile ? 4 : 17));
  plant(p, 5, y + 54); plant(p, w - 3, y + 65);
  p.origin(x, y);
  couch(p, x, -10); angel(p, 'idle');
  p.origin();
  const top = y + (mobile ? 136 : 140) + round((h - (mobile ? 394 : 248)) * .46);
  stillLife(p, top, mobile);
  laptop(p, x - (mobile ? 10 : 34), top - (mobile ? 41 : 42));
  if (!mobile) paperwork(p, top);
}

export function drawAngel(canvas, mood) {
  if (!canvas.clientWidth || !canvas.clientHeight) return;
  const ratio = canvas.clientWidth / canvas.clientHeight;
  const h = Math.max(112, round(128 / ratio)), w = round(h * ratio);
  const p = paint(canvas, w, h);
  panels(p);
  lamp(p, w - 19, 10);
  p.origin(w / 2, 9 + (h - 112) / 2);
  couch(p, round(w / 2), 2); angel(p, mood);
}

export function drawFounder(canvas, id, talking) {
  if (!canvas.clientWidth || !canvas.clientHeight) return;
  const h = 91, w = round(h * canvas.clientWidth / canvas.clientHeight);
  const p = paint(canvas, w, h);
  const { box, oval, shape, line, dots } = p;
  const [face, lit, shade] = [
    ['#e69a68', '#ffbf80', '#a45240'], ['#bc6e4b', '#e49a62', '#773c34'], ['#efaf76', '#ffcf8c', '#bd6d50'],
    ['#975542', '#b87656', '#5d3435'], ['#dc8758', '#f7b56c', '#92473d'],
  ][id % 5];
  const [hair, shine] = [
    ['#5c3127', '#955135'], ['#29222b', '#563337'], ['#703525', '#af592d'],
    ['#cab081', '#f7d695'], ['#25232a', '#48404a'], ['#792d36', '#b9463c'],
  ][id % 6];
  const shirt = ['#427477', '#9c4240', '#584968', '#d28a38', '#304a5a', '#834743', '#4f6753'][id % 7];
  const style = id % 8;
  const glasses = id % 3 === 0 || style === 6;
  // Every founder has the same coworking space and a slightly different lease.
  box(['#635d50', '#545160', '#465452'][id % 3], 0, 0, w, h);
  box('#2f3538', w - 44, 0, 45, h); box('#9ea877', w - 42, 0, 42, 68);
  for (let y = 0; y < 61; y += 6) { box('#646f5e', w - 42, y, 42, 3); box('#c6c086', w - 42, y + 3, 42); }
  box('#464847', w - 19, 0, 2, 60); box(dark, 0, 43, 44, 4);
  for (let i = 0; i < 8; i++) {
    const bh = 11 + p.rand(10);
    box(['#813734', '#385152', '#a57944', '#3e353a'][p.rand(4)], i * 5, 43 - bh, 4, bh);
    box('#c29c59', i * 5, 45 - bh, 4);
  }
  plant(p, w - 7, 85);
  p.origin(w / 2, 0);
  if (style === 1 || style === 5) {
    oval(ink, 0, 40, 30, 37); box(hair, -28, 32, 56, 44);
    if (style === 1) oval(hair, 0, 11, 15, 11);
  }
  shape(ink, -48, h, -39, 73, -12, 62, 12, 62, 39, 73, 48, h);
  shape(shirt, -45, h, -37, 75, -11, 64, 11, 64, 37, 75, 45, h);
  shape('#242131aa', -22, 69, -11, 64, 8, 64, 28, 71, 13, 74, 3, 86, -6, 86);
  box(ink, -10, 53, 20, 18); box(shade, -8, 55, 16, 16); oval(face, 0, 70, 7, 3);
  if (id % 3 === 0) {
    line(ink, -19, 72, -6, 85, 3); line(ink, 17, 72, 3, 85, 3);
    box('#e6d2a4', -10, 80, 2, 11); box('#e6d2a4', 8, 80, 2, 11);
  } else if (id % 3 === 1) {
    shape('#ebc792', -18, 68, -11, 63, 0, 75, -8, 81); shape('#ebc792', 18, 68, 11, 63, 0, 75, 8, 81);
  }
  const jaw = 8 + id % 5;
  for (const s of [-1, 1]) {
    oval(ink, s * 22, 43, 6, 7); oval(face, s * 22, 43, 5, 5); box(shade, s * 24 - 1, 41, 2, 5);
    if (style === 1 || style === 5) box(gold, s * 25 - 1, 48, 2, 6);
  }
  shape(ink, -24, 28, -16, 13, 16, 13, 24, 28, 22, 54, jaw, 65, -jaw, 65, -22, 54);
  shape(shade, -22, 26, -14, 15, 14, 15, 22, 26, 20, 53, jaw, 63, -jaw, 63, -20, 53);
  shape(face, -22, 28, -16, 15, 11, 15, 19, 28, 16, 51, 7, 61, -8, 61, -20, 52);
  shape(lit, -19, 31, -9, 19, 4, 20, -2, 28, -15, 41, -15, 53, -20, 49);
  for (const s of [-1, 1]) {
    const x = s * 10;
    line(hair, x - 6, 33 + s, x + 4, 33 - s, 2); box(shade, x - 5, 38, 10, 4);
    box(cream, x - 4, 38, 8, 3); box(ink, x - 2, 37, 4, 5); box('#fff', x - 1, 38);
    if (glasses) {
      box(ink, x - 9, 35, 18, 2); box(ink, x - 7, 44, 14, 2);
      box(ink, x - 9, 36, 2, 8); box(ink, x + 7, 36, 2, 8);
      line('#ffffffa3', x - 6, 40, x - 3, 37);
    }
  }
  if (glasses) box(ink, -2, 37, 4, 2);
  shape(shade, 1, 40, 4, 48, -4, 48, -3, 46); box(lit, -3, 44, 3, 2);
  if (style === 2 || style === 4) {
    shape(hair, -21, 44, -13, 54, -7, 50, 8, 50, 13, 54, 21, 44, 19, 57, 8, 66, -9, 66, -19, 57);
    dots(shine, -7, 60, 14, 4);
  }
  box(dark, -7, 53, 14, talking ? 5 : 3); box(cream, -6, 53, 12, 2);
  box(shade, -4, 58, 8);
  if (style === 3) {
    oval(ink, 0, 18, 25, 14); oval(shirt, 0, 18, 23, 13); box(ink, -29, 23, 53, 5);
    box(gold, -6, 12, 10, 7);
  } else if (style === 0 || style === 2 || style === 7) {
    for (let i = 0; i < 16; i++) {
      const x = (i % 8) * 6 - 21, y = 11 + (i > 7 ? 8 : 0) + p.rand(6);
      oval(ink, x, y, 8, 8); oval(hair, x, y, 7, 7); line(shine, x - 4, y - 3, x, y - 6, 2);
    }
    box(hair, -24, 25, 4, 12); box(hair, 20, 24, 4, 12);
  } else {
    shape(hair, -25, 38, -26, 18, -13, 6, 6, 5, 25, 14, 25, 39, 18, 28, 15, 17, 1, 24, -15, 28, -19, 34);
    for (let i = 0; i < 3; i++) line(shine, -22, 20 + i * 3, -4, 7 + i * 4);
  }
}

