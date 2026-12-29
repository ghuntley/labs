import { chalk, teams, random } from './tuning.js';
import { grain, oval, ramp, surface } from './paint.js';

// Single-line signwriting. Build up a broken edge from repeated light passes,
// then lift flecks out of the middle as if drawn over rough asphalt.
const white = '#fffceb', yellow = '#ffdf61', pink = '#ff8eaf', blue = '#83e4fe';
const letters = {
  C: [60, 'M53 17 C47 -9 6 5 5 46 S40 86 53 65'],
  h: [49, 'M5 1L6 80 M6 56 C17 13 44 12 40 56 L40 80'],
  a: [50, 'M40 43 C39 15 5 25 5 59 C5 92 36 82 41 50 M41 29 L43 80'],
  l: [19, 'M8 1 Q6 69 10 79'],
  k: [51, 'M6 1 L5 80 M45 28 L7 58 M23 46 L47 81'],
  W: [81, 'M3 3 L16 79 Q20 84 39 24 Q42 16 56 79 Q61 86 77 2'],
  D: [62, 'M6 4L7 81 M4 4 C70 -2 71 82 7 80'],
  r: [37, 'M5 29L6 80 M6 55 Q14 23 31 28'],
  g: [52, 'M41 46 C39 13 3 27 5 61 C7 90 35 80 41 47 M42 29 L42 83 Q39 125 8 102'],
  t: [36, 'M16 9 L16 64 Q17 88 32 77 M2 33 L33 31'],
  o: [49, 'M25 28 C-1 28 -3 81 23 81 C49 81 52 26 23 28'],
  c: [44, 'M38 36 C14 11 -5 53 9 74 Q19 90 39 72'],
  u: [49, 'M6 28 Q-2 116 41 58 M41 26 L41 80'],
  ' ': [20, ''],
};
function lettering(canvas, w, h, draw) {
  canvas.width = w * 2; canvas.height = h * 2;
  const c = canvas.getContext('2d'), r = random(491);
  c.scale(2, 2); c.lineCap = c.lineJoin = 'round';
  function line(path, size, colour) {
    const p = new Path2D(path);
    c.strokeStyle = colour;
    for (let j = 0; j < 11; j++) {
      c.save();
      c.translate((r() - .5) * size * .31, (r() - .5) * size * .28);
      c.lineWidth = size * (j ? .7 + r() * .39 : .95);
      c.globalAlpha = j ? .22 : .85; c.stroke(p); c.restore();
    }
  }
  function word(text, x, y, scale, size, colour) {
    c.save(); c.translate(x, y); c.scale(scale, scale); c.transform(1, 0, -.075, 1, 0, 0);
    for (const letter of text) {
      const [width, path] = letters[letter];
      c.save(); c.translate(0, 5 * (r() - .5)); c.rotate(.096 * (r() - .5));
      line(path, size, colour); c.restore(); c.translate(width + size * .51, 0);
    }
    c.restore();
  }
  draw(c, line, word);
  const im = c.getImageData(0, 0, w * 2, h * 2);
  for (let i = 3; i < im.data.length; i += 4) {
    if (im.data[i] && r() < .26) im.data[i] *= .08 + .92 * r();
  }
  c.putImageData(im, 0, 0);
}
export function kit() {
  const el = id => document.getElementById(id);
  lettering(el('logo'), 340, 274, (c, line, word) => {
    c.translate(12, 35); c.rotate(-.103);
    word('Chalk', 21, 5, 1.04, 17, white);
    word('Walk', 51, 110, 1.04, 18, yellow);
    line('M28 218 Q104 195 272 212 Q161 212 70 229', 7, pink);
    line('M6 14 L-2 4 M7 36 L-7 32 M22 0 L19 -12', 5, yellow);
    line('M289 106 L303 99 M293 122 L312 124 M291 139 L304 148', 5, blue);
    line('M23 119 Q26 138 38 139 Q23 143 23 159 Q20 142 9 139 Q22 136 23 119Z', 3.8, blue);
    line('M298 174 L298 198 M287 185 L310 186', 4, white);
  });
  lettering(el('hint'), 336, 145, (c, line, word) => {
    c.translate(8, 31); c.rotate(-.085);
    word('Drag to colour', 7, 0, .48, 11.8, white);
    line('M279 57 C295 100 227 125 174 127 M189 107 L171 127 L197 139', 4.3, white);
  });
  lettering(el('rays'), 84, 32, (_, line) => {
    line('M16 27 L5 15 M41 18 L40 4 M65 25 L77 12', 4, white);
  });
  const box = el('box');
  const tray = surface(1060, 219), r = random(242);
  for (const [x, y, radius, stops] of [
    [0, 0, 55, ['#fff2c6', '#dc9d62', '#99613e']], [2, 1, 54, ['#fff4d6', '#ffe2ac', '#efb97b']],
    [19, 18, 38, ['#a66b42', '#bc8051', '#fff3c2']], [22, 24, 35, ['#73472f', '#b37c50', '#d9a86e']],
  ]) {
    tray.fillStyle = ramp(tray, 0, 208, [[0, stops[0]], [.6, stops[1]], [1, stops[2]]]);
    tray.beginPath(); tray.roundRect(x, y, 1060 - 2 * x, 219 - y * 2 - (x ? 12 : 0), radius); tray.fill();
  }
  for (let i = 0; i < 1450; i++) {
    const x = 32 + r() * 996;
    oval(tray, x, 35 + r() * 130, r() * 3, r() * 2.4, chalk[Math.floor(x / 145) % 6][1] + '85');
  }
  grain(tray, r, 23);
  box.width = 1060; box.height = 219; box.getContext('2d').drawImage(tray.canvas, 0, 0);
  for (let i = 0; i <= chalk.length; i++) {
    const button = document.createElement('button'), name = chalk[i]?.[0] ?? 'Rainbow';
    button.id = `chalk${i}`; button.title = `${name} (${i + 1})`;
    button.setAttribute('aria-label', name);
    button.style.setProperty('--tilt', `${[-7, 4, -3, 6, -5, 3, 8][i]}deg`);
    const stick = makeStick(i, r, i === chalk.length);
    stick.setAttribute('aria-hidden', 'true');
    button.append(stick);
    el('tray').append(button);
  }
}

export function makeStick(i, r, rainbow = false) {
  const c = surface(132, 240);
  const colour = rainbow ? pink : teams[i][1];
  c.save();
  c.beginPath(); c.moveTo(9, 31);
  for (let y = 35; y < 203; y += 4) c.lineTo(10 + r() * 2, y);
  c.bezierCurveTo(8, 240, 121, 240, 121, 203);
  for (let y = 203; y > 30; y -= 4) c.lineTo(121 + r() * 2, y);
  c.closePath(); c.clip();
  c.fillStyle = colour; c.fillRect(0, 0, 132, 240);
  if (rainbow) {
    c.rotate(-.32);
    for (let j = 0; j < 6; j++) {
      c.fillStyle = chalk[j][1]; c.fillRect(-100, 24 + j * 35, 260, 37);
    }
  }
  c.fillStyle = ramp(c, 132, 0, [[0, '#67302f90'], [.15, '#ffe6b600'], [.29, '#fffde39f'], [.46, '#fffde34a'],
    [.65, '#ffe4c700'], [.88, '#4616237d'], [1, '#401b24ba']]);
  c.fillRect(0, 0, 132, 240);
  for (let j = 0; j < 400; j++) {
    c.fillStyle = r() < .7 ? '#fffeed3b' : '#5d1b3719';
    c.fillRect(11 + r() * 109, 45 + r() * 172, r() * 3, r() * 13);
  }
  c.restore();
  oval(c, 66, 33, 57, 26, '#fff8e4');
  oval(c, 66, 32, 56, 24, colour);
  oval(c, 66, 32, 55, 24, '#fffef469');
  for (let j = 0; j < 170; j++) oval(c, 30 + r() * 71, 16 + r() * 32, r() * 2, r() * 2, '#fffdeb80');
  grain(c, r, 39);
  return c.canvas;
}
