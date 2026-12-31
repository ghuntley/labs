// Cached gouache/glass sprites. Artwork uses logical pixels throughout.
import { T } from './tuning.js';

export const pigments = [
  null,
  ['#ffcac8', '#ff5b79', '#ec224e', '#951641', '#560f37', '#fff0da'],
  ['#c5ffef', '#4cdeb2', '#0aaf86', '#00696c', '#053c50', '#e4ffcf'],
  ['#b1efff', '#46bdfd', '#2582ee', '#2941b8', '#162862', '#ebfaff'],
  ['#fffad0', '#ffd453', '#ff9419', '#cc4913', '#792042', '#fff7cc'],
  ['#f4dbff', '#c283ff', '#9852e0', '#5f2292', '#3d195b', '#ffedde'],
  ['#fff8c5', '#ffde65', '#ff8c2f', '#d13025', '#700f3e', '#fff4ac'],
];
function stops(g, list) {
  list.forEach((c, i) => g.addColorStop(i / (list.length - 1), c));
  return g;
}
export function oval(c, x, y, w, h, paint, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
  c.fillStyle = paint;
  c.fill();
}
function line(c, p, stroke, width = 1, fill) {
  const path = new Path2D(p);
  if (fill) {
    c.fillStyle = fill;
    c.fill(path);
  }
  if (width) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(path);
  }
}
export function star(c, x, y, r, paint) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  line(c, 'M0 -1Q.09 -.09 .8 0Q.09 .09 0 1Q-.09 .09 -.8 0Q-.09 -.09 0 -1Z', null, 0, paint);
  c.restore();
}
export function glow(c, x, y, r, hue) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hue);
  g.addColorStop(1, hue.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function emblem(c, i, ink, edge) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (i === 1) {
    for (let j = 0; j < 5; j++) {
      line(c, 'M0 1C-5 -1 -6 -8 -2 -11L0 -9L2 -11C6 -8 5 -1 0 1', edge, 0.5, ink);
      c.rotate(Math.PI * 0.4);
    }
    oval(c, 0, 0, 2.6, 2.6, '#ffac56');
    oval(c, 0, 0, 1.45, 1.45, '#ffec9c');
  } else if (i === 2) {
    line(c, 'M-7 7Q-12 -6 1 -8Q7 -8 10 -11Q12 9 -4 9L6 -6Q1 -4 -7 7Z', edge, 0.7, ink);
    line(c, 'M-8 10L-2 3', ink, 1.7);
  } else if (i === 3) {
    line(c, 'M0 -12C-4 -6 -9 -2 -9 3A9 8 0 1 0 9 3C9 -2 4 -6 0 -12Z', edge, 1, ink);
    line(c, 'M-5 2Q-6 6 -1 7', '#58adff', 2.5);
  } else if (i === 4) {
    line(c, 'M0 -12L3.9 -4.2L12 -3L6 3L7 11L0 7L-7 11L-6 3L-12 -3L-4 -4Z', edge, 1.1, ink);
  } else if (i === 5) {
    line(c, 'M0 -11A11 11 0 1 0 11 2A9 9 0 0 1 0 -11Z', edge, 1, ink);
    star(c, 6, -6, 4.2, ink);
  } else {
    line(c, 'M-5 -10C-11 -8 -11 6 -5 8H5C11 6 11 -8 5 -10Z', '#992335', 1.6, '#ff5327');
    line(c, 'M-2 -10Q-6 -1 -2 8H2Q6 -1 2 -10Z', '#ffac38', 1.5, ink);
    line(c, 'M-8 -5H8M-9 -1H9M-8 3H8M0 8V14', '#a62325', 1.1);
    line(c, 'M-5 -11H5M-5 9H5', '#59203b', 3);
  }
}
export function makeOrb(i) {
  const img = document.createElement('canvas');
  img.width = img.height = 192;
  const c = img.getContext('2d'),
    [f, hi, mid, lo, border, ink] = pigments[i];
  c.setTransform(4, 0, 0, 4, 96, 96);
  oval(c, 0, 1, 22.6, 22.6, '#0e082ba3');
  oval(c, 0, 0, 22, 22, i === 6 ? '#ffd97b' : border);
  oval(c, 0, 0, 21, 21, stops(c.createLinearGradient(0, -21, 0, 21), [f, hi, lo, hi, f]));
  oval(c, 0, 0, 19.9, 19.9, stops(c.createRadialGradient(-5, -11, 1, 0, -2, 23), [f, hi, mid, mid, lo]));
  // Transmitted light and little curved meniscus.
  c.globalCompositeOperation = 'screen';
  oval(c, 1, 10, 17.1, 9, stops(c.createRadialGradient(0, 15, 0, 1, 10, 17), [hi, mid + '82', lo + '00']));
  line(c, 'M-15 8Q-2 26 16 7Q9 20 0 19Q-11 18 -15 8', null, 0, hi + 'ab');
  c.globalCompositeOperation = 'source-over';
  oval(c, 0, 1, 14, 14, lo + '39');
  c.save();
  c.translate(0, 1);
  c.shadowColor = border;
  c.shadowBlur = 5;
  c.shadowOffsetY = 3;
  emblem(c, i, ink, lo + 'aa');
  c.restore();
  line(c, 'M-17 -6C-16 -13 -10 -18 1 -19Q13 -19 17 -9C8 -17 -4 -12 -17 -6', null, 0, '#fff8dc55');
  oval(c, -9.8, -12.8, 5.35, 2.55, '#ffffffed', -0.56);
  oval(c, -15.6, -6, 1.75, 1.96, '#fffaffde');
  oval(c, 12, 11.4, 1.7, 3.25, '#fff8dbac', 0.89);
  oval(c, 14, -9, 1, 1, '#fff6d6dd');
  return img;
}
export function paintFrame(el) {
  const c = el.getContext('2d');
  c.setTransform(3, 0, 0, 3, 0, 0);
  c.clearRect(0, 0, T.widthPx, T.heightPx);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const gilt = stops(c.createLinearGradient(14, 0, 482, 0), [
    '#b46337',
    '#ffd99a',
    '#b26643',
    '#ffcd7d',
    '#ffe4a0',
    '#d67943',
  ]);
  const face = stops(c.createLinearGradient(0, 7, 0, 94), ['#533046', '#30223c', '#261e38', '#171831']);
  for (let i = 0; i < 2; i++) {
    c.save();
    if (i) {
      c.translate(480, 0);
      c.scale(-1, 1);
    }
    const post = stops(c.createLinearGradient(0, 91, 0, 575), [
      '#bb603e',
      '#42233b',
      '#371e37',
      '#34213cc7',
      '#411c3a00',
    ]);
    const wire = stops(c.createLinearGradient(0, 90, 0, 576), [
      '#ffe0a2',
      '#e6a760',
      '#f7bd79',
      '#ffc16a88',
      '#f6ae5c00',
    ]);
    line(c, 'M14 72V580', post, 11);
    line(c, 'M10 75V578M18 79V573', wire, 1.5);
    line(c, 'M15 90V550', wire, 0.68);
    for (const y of [113, 259, 405, 550]) {
      c.save();
      c.translate(14, y);
      line(c, 'M0 -12L6 0L0 12L-6 0Z', '#eba766', 1.1, '#632740');
      star(c, 0, 0, 7, '#ffdd89');
      c.restore();
    }
    line(c, 'M-32 41L11 43L11 63L-29 55Z', '#3e1d32', 4, '#9e3b32');
    line(c, 'M-29 42L10 45M-30 54L9 58', '#ffbd69', 2);
    c.restore();
  }
  line(c, 'M15 91H465', '#29112d', 13);
  line(c, 'M15 91H465', '#9b402f', 9);
  line(c, 'M14 94H466', gilt, 2.2);
  const border = 'M25 10H455Q459 22 470 24V71Q457 74 455 86H25Q22 74 10 71V24Q21 22 25 10Z';
  line(c, border, '#1b1229', 11, face);
  line(c, border, '#843a31', 7);
  line(c, border, gilt, 2.6);
  c.save();
  c.clip(new Path2D(border));
  for (let row = 0; row < 6; row++)
    for (let i = 0; i < 16; i++)
      for (let r = 3; r <= 16; r += 4) {
        c.beginPath();
        c.arc(i * 32 + (row % 2) * 16, 21 + row * 14, r, Math.PI, 2 * Math.PI);
        c.strokeStyle = '#edb07312';
        c.stroke();
      }
  c.restore();
  line(c, 'M29 15H451Q454 25 465 28V67Q454 70 451 81H29Q26 70 15 67V28Q26 25 29 15Z', '#e9a36188', 0.8);
  for (const x of [161, 314]) {
    line(c, `M${x} 26v16m0 12v16`, '#f6bc7377', 1);
    star(c, x, 48, 7, '#ffcf7c');
  }
  for (const x of [198, 282]) star(c, x, 59, 4.3, '#ffcd76');
  for (const x of [16, 464]) {
    c.save();
    c.translate(x, 47);
    line(c, 'M0 -25L7 -15V14L0 24L-7 14V-15Z', '#552130', 2, '#a54934');
    line(c, 'M0 -18L5 0L0 18L-5 0Z', gilt, 1.5, '#512137');
    star(c, 0, 0, 7, '#ffc975');
    c.restore();
  }
  // Swap cradle, with two opposed arrows.
  c.save();
  c.translate(T.nextXpx, T.nextYpx);
  c.shadowColor = '#211434b3';
  c.shadowBlur = 14;
  c.shadowOffsetY = 8;
  oval(c, 0, 0, 45, 45, '#211732');
  c.shadowBlur = c.shadowOffsetY = 0;
  oval(c, 0, 0, 43, 43, gilt);
  oval(c, 0, 0, 41, 41, face);
  oval(c, 0, 0, 31, 31, '#15142e');
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.arc(0, 0, 35, -0.87, 1.06);
    c.strokeStyle = '#ffdb86';
    c.lineWidth = 3;
    c.stroke();
    line(c, 'M13 32L22 22L25 33Z', '#ffdb86', 1, '#ffdb86');
    c.rotate(Math.PI);
  }
  line(c, 'M-30 -64Q0 -72 30 -64L30 -43Q0 -50 -30 -43Z', '#e9ac65', 1, '#271a36');
  c.font = '700 16px Barlow, sans-serif';
  c.fillStyle = '#ffe2a0';
  c.textAlign = 'center';
  c.fillText('NEXT', 0, -51);
  c.restore();
}

export function atmosphere(el) {
  const c = el.getContext('2d');
  // Reproducible even when capture is split across page loads. Keep this
  // stream independent of the shared bubble draw.
  let seed = 205;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const motes = Array.from({ length: 85 }, () => ({ x: rand(), y: rand(), v: rand() + 0.2 }));
  let last = -1;
  return (time, still) => {
    const { clientWidth: w, clientHeight: h } = el;
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
      last = -1;
    }
    if (last >= 0 && (still || time - last < 1 / 32)) return;
    last = time;
    c.clearRect(0, 0, w, h);
    // Slender brush strokes on the water. Keep these in the two banks,
    // outside the board, so reflected light can never look like an aim dot.
    if (document.body.dataset.compact === 'false') {
      for (let i = 0; i < 70; i++) {
        const x = w * ([0.104, 0.209, 0.267, 0.81, 0.865, 0.934][i % 6] + Math.sin(i * 13) * 0.019);
        const y = h * (0.65 + 0.12 * (i / 70) ** 2);
        c.globalAlpha = 0.31 + 0.24 * Math.sin(i + time * 2.6);
        oval(c, x + 3 * Math.sin(i + time), y, 2 + Math.abs(Math.sin(i * 0.2 + time)) * 9, 0.75, '#ffcd7d');
      }
      for (let i = 0; i < 19; i++) {
        const v = (time * 0.105 + i / 19) % 1;
        const x = w * (i % 2 ? 0.905 : 0.812) + h * 0.023 * Math.sin(v * 6 + (i % 2)) - h * 0.018 * v;
        c.globalAlpha = 0.048 * Math.sin(v * Math.PI);
        glow(c, x, h * (0.37 - 0.16 * v), h * (0.025 + v * 0.052), '#ffeadd');
      }
    }
    for (const [i, m] of motes.entries()) {
      const phase = m.v * time + i,
        petal = i % 5 === 0;
      const x = (m.x * w + time * m.v * (petal ? 11 : 2) + 12 * Math.sin(phase * 0.9) + w) % w;
      const y = (((m.y * h + time * m.v * (petal ? 16 : -7)) % h) + h) % h;
      c.globalAlpha = 0.66 + 0.3 * Math.sin(phase * 2);
      if (petal) oval(c, x, y, 4.6 * m.v, 0.5 + Math.abs(Math.cos(phase)) * 2, '#ffbfcb', phase * 0.7);
      else {
        glow(c, x, y, 12 * m.v, '#ffb442b8');
        oval(c, x, y, 1.65 * m.v, 1.65 * m.v, '#fff4bf');
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = w * [0.08, 0.25, 0.75, 0.91][i] + 14 * Math.sin(time * 0.5 + i),
        y = h * (0.7 + (i % 2) * 0.093) + 7 * Math.sin(time + i);
      c.globalAlpha = 0.58 + 0.27 * Math.sin(time + i);
      glow(c, x, y, 26, '#adf5ffb0');
      c.save();
      c.translate(x, y);
      line(c, 'M-6 1C-6 -4 3 -6 1 -13Q11 -1 5 4Q-1 10 -6 1', null, 0, '#ccfff7');
      oval(c, -2, 0, 1, 1.6, '#273550');
      oval(c, 2, 0, 1, 1.6, '#273550');
      c.restore();
    }
  };
}
