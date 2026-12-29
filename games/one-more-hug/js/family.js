import { cream, gold, ink, star } from './paint.js';
import { clamp, ease, mix, T } from './tuning.js';

const dark = '#56293c', sleeve = '#537ac2';
const wood = '#9288bd', edge = '#ffddbc';
const slat = '#776fa6';

export function cot(p) {
  p.begin(-438, -104, -.1);
  p.box(0, 0, 358, 202, 15, '#473e71', ink, 8);
  for (let x = 14; x < 350; x += 36) p.box(x, 8, 16, 177, 7, slat, '#332956', 4);
  p.box(-7, -9, 376, 27, 10, wood, ink);
  p.box(-7, -9, 374, 11, 6, edge);
  p.box(336, -20, 28, 136, 9, '#a79dcc', ink);
  p.oval(350, -16, 14, 7, edge);
  p.end();
  p.path('M-92 -136L40 -45V152H-84Z', '#645887', ink);
  p.line('M-88 -136L41 -44', ink, 25);
  p.line('M-88 -136L41 -44', wood, 16);
  p.line('M-85 -140L42 -50', edge, 6);
  p.path('M-433 12L-65 -32L46 60L-343 122Z', '#9c92c3', ink);
  p.oval(-206, 49, 146, 49, '#ffe4c6', '#544370', 6, -.13);
  // A floppy rabbit propped up in the far corner.
  p.begin(-357, -72, -.19);
  p.oval(0, 48, 35, 47, '#b7909e', ink);
  for (const side of [-1, 1]) {
    p.oval(side * 19, -41, 12, 35, '#e9b99f', ink, 5, side * .19);
    p.oval(side * 19, -42, 5, 23, '#d28d8a', null, 0, side * .19);
  }
  p.oval(0, 0, 40, 34, '#f6cead', ink);
  for (const x of [-16, 15]) p.oval(x, 0, 3, 5, ink);
  p.line('M-3 6l6 4l5 -5M3 10v5', '#6c425c', 3);
  p.path('M-25 35L-16 55L2 43L25 55L25 31L1 37Z', '#d97982', ink, 4);
  p.end();
}

function railing(p) {
  p.begin(-346, 102, -.114);
  p.box(0, 8, 390, 80, 8, '#605287', ink, 6);
  for (let x = 29; x < 392; x += 39) {
    p.box(x, 8, 17, 81, 6, wood, '#3b305f', 4);
    p.box(x + 1, 14, 5, 68, 2, '#e8bfd1');
  }
  p.box(-10, 73, 416, 29, 8, '#9791c3', ink);
  p.box(-8, 74, 412, 8, 4, '#cfbace');
  p.box(-8, -12, 414, 31, 9, '#bd9fb8', ink, 6);
  p.box(-6, -10, 410, 12, 6, edge);
  p.end();
  p.path('M-447 113L-342 201V163L-447 78Z', '#7669a2', ink);
  for (let i = 0; i < 4; i++) p.box(-441 + i * 26, -80 + i * 27, 15, 179, 5, slat, '#352b59', 3);
  p.line('M-434 -92L-340 12', ink, 34);
  p.line('M-434 -92L-340 12', wood, 23);
  p.line('M-434 -99L-337 8', edge, 7);
  for (const [x, y, end] of [[-436, -110, 150], [46, -39, 184], [-343, -4, 230]]) {
    p.box(x - 15, y, 30, end - y, 9, p.grad(y, end, '#e4b6b7', '#a393c2', '#7166a4'), ink, 6);
    p.box(x - 12, y + 4, 6, end - y - 14, 2, '#ffdeb981');
    p.oval(x, y + 1, 15, 9, edge, ink, 4);
    p.oval(x, y + 21, 3.5, 3.5, '#8b6885');
  }
  p.stamp(star, -343, 5, 1.2, gold, -.14, '#5b3c5b', 3);
}

function quilt(p, fold, pat, breath) {
  p.begin(-69, 27 + pat * 6 + breath, -.12);
  const x = -27 - 63 * fold;
  const cut = new Path2D(`M${x} -40Q0 -73 57 -32Q104 -37 108 31L92 49H-221Q-225 14 ${x - 30} 14Z`);
  p.paint(cut, p.grad(-50, 55, '#8ee0d0', '#54aebe', '#386a9b'), '#2a345d', 6);
  p.c.save(); p.c.clip(cut);
  for (let i = 0; i < 7; i++) {
    const u = x + i * 50;
    p.line(`M${u} -55l-26 110`, '#ffffff34', 2);
    for (let y = -30; y < 50; y += 38) p.stamp(star, u + 9 - y * .26, y + i % 2 * 15, .46, '#ffedafce', i - y);
  }
  p.line('M-151 30Q-65 -30 13 18M34 -7Q58 -16 80 13', '#26598352', 10);
  p.c.restore();
  p.line(`M${x + 2} -40Q${x + 4} -9 ${x - 37} 17`, '#2e567c', 23);
  p.line(`M${x + 1} -43Q${x} -11 ${x - 37} 14`, '#b2efe0', 17);
  p.end();
}

function tailAndFeet(p, shift, sway) {
  p.begin(258, 176);
  p.box(-132, -60, 256, 117, 47, p.grad(-57, 51, '#d38476', '#a65270', '#65365c'), ink, 7);
  p.oval(-5, -40, 124, 39, '#e0927e', '#702e51', 5);
  for (let x = -94; x < 109; x += 21) p.line(`M${x} -7q${x * .18} 20 0 ${49 - Math.abs(x) * .1}`, '#642c5087', 5);
  p.end();
  p.begin(310, 110, sway * .035);
  p.path('M-33 -23Q55 12 58 -62Q56 -132 123 -160Q110 -137 123 -107C200 44 52 121 -23 58Z',
    p.grad(-141, 78, '#ffaf53', '#ed6437', '#af3c43'), ink, 8);
  p.path('M61 -55Q56 -126 117 -154Q106 -132 118 -104L134 -63L103 -82L98 -54L81 -78Z', cream);
  p.line('M24 57Q110 60 130 -14', '#a12f4359', 12);
  p.end();
  // Crossed socked feet, then the bends of his knees.
  for (const side of [-1, 1]) {
    const x = side < 0 ? 112 : 202, y = side < 0 ? 91 : 106;
    const foot = x + (side < 0 ? -12 : 23 - 76 * shift);
    p.begin(foot, y + 128, .13 * side);
    p.path('M-34 -45L29 -45V0Q30 28 -24 26H-51Q-83 23 -68 0L-37 -16Z', '#ffdfae', ink, 7);
    p.line('M-34 -17L22 -12M-34 -30L23 -25', '#db6672', 7);
    p.path('M-38 -13Q-19 -5 -25 22H-52Q-84 17 -61 0Z', '#d77776');
    p.end();
    const leg = `M${249 + side * 26} 109Q${x - 2} ${y - 37} ${x} ${y + 6}L${foot} ${y + 82}`;
    p.line(leg, ink, 85);
    p.line(leg, side < 0 ? '#32365f' : '#39436e', 71);
    p.line(`M${x - 18} ${y}Q${x} ${y - 37} ${x + 58} ${y - 12}`, '#576395', 7);
    p.line(`M${foot - 30} ${y + 87}l62 -5`, '#222546', 12);
  }
}

// The same silhouette at two scales. The cub looks right, back at Dad.
function fox(p, x, y, angle, scale, eyes, smile, cub) {
  p.begin(x, y, angle, cub ? -scale : scale, scale);
  const coat = p.grad(-109, 84, cub ? '#ffc360' : '#ffae50', cub ? '#ff9841' : '#fc7339', '#cf4741');
  for (const side of [-1, 1]) {
    p.begin(0, 0, 0, side, 1);
    p.path('M36 -65Q75 -149 95 -129Q117 -113 96 -14Z', coat, ink, 7);
    p.path('M55 -63Q84 -121 91 -107Q98 -88 90 -41Z', '#a43645');
    p.path('M61 -59L87 -94L86 -68L95 -77L88 -37Z', '#ff8b77');
    p.line('M64 -101Q77 -121 89 -122', '#ffdda0', 5);
    p.end();
  }
  p.path('M-103 0C-97 -71 -53 -79 -32 -81L-51 -95Q-28 -101 -7 -93L-18 -110Q15 -106 30 -86Q86 -77 100 -10L115 -17L109 7L123 10Q109 69 26 80Q-56 96 -114 36L-126 13L-111 13L-118 -6Z', coat, ink, 7);
  p.line('M-94 -26Q-85 -61 -53 -69M-9 -102Q12 -98 19 -87', '#ffce78', 6);
  p.path('M-115 18Q-90 -9 -53 22Q18 -14 81 7L107 0L100 16L116 14Q94 73 5 78Q-86 86 -115 18Z',
    p.grad(0, 81, '#fff5d8', '#ffe0ae'));
  p.path('M-58 20Q-26 5 -4 16L-13 21L8 26Q-20 53 -61 44Z', '#fff5d7');
  p.oval(-86, 17, 13, 7, '#ff877d9c');
  p.oval(28, 14, 21, 10, '#ff887bbf');
  for (const eye of [-81, -4]) {
    if (eyes > .2) {
      p.oval(eye, -9, 9, 17 * eyes, ink);
      p.oval(eye - 3, -16 * eyes, 3.4, 4 * eyes, '#fff7c3');
    } else p.line(`M${eye - 12} -9q11 ${smile ? -14 : 14} 23 -1`, '#3f2135', 6.5);
    p.line(`M${eye - 9} -36q9 -6 16 ${cub ? -1 : -5}`, '#ffecbc', 7);
  }
  p.path('M-74 18Q-73 9 -49 16Q-45 25 -60 30Q-70 30 -74 18Z', ink);
  p.line('M-68 18l5 -1', '#ffb5a0', 3);
  if (smile) p.line('M-60 30q1 15 17 9q10 14 24 1', dark, 4);
  else p.line('M-60 30q1 12 15 9q10 6 18 0', dark, 4);
  for (const dx of [0, 12, 24]) p.oval(41 + dx, 34 - dx * .3, 2.6, 2.6, '#d6856d');
  p.end();
}

function arm(p, x, y, elbowX, elbowY, handX, handY, front) {
  const a = `M${x} ${y}Q${elbowX} ${elbowY} ${handX} ${handY}`;
  const angle = Math.atan2(handY - elbowY, handX - elbowX);
  p.line(a, ink, 68);
  p.line(a, front ? sleeve : '#405893', 56);
  p.line(a, front ? '#678bd2' : '#48639f', 39);
  p.begin(handX, handY, angle);
  p.box(-21, -28, 22, 56, 7, '#82b4de', ink, 4);
  p.oval(16, 0, 25, 23, '#81394a', ink, 5);
  p.line('M25 1l10 0M27 -8l7 -2', dark, 3);
  if (front) {
    p.box(-41, -31, 19, 62, 5, '#272240', ink, 4);
    p.box(-47, -9, 31, 32, 10, '#d29074', ink, 4);
    p.box(-41, -4, 19, 21, 5, '#30426b');
    p.line('M-32 1v6l6 3', '#b9ead9', 3);
  }
  p.end();
}

export function family(p, game, clock, motion, title) {
  const t = game.t, wave = Math.sin(clock * 2 * Math.PI / T.breathSec) * motion;
  const breath = wave * 3.3;
  const blink = clock % T.blinkSec < T.blinkLengthSec && motion;
  const times = game.chart.poses;
  const rub = !title && t < times.stirSec ? Math.sin(Math.PI * clamp(t % T.rubPeriodSec / T.rubLengthSec)) * motion : 0;
  const pose = ([start, up, down, end]) => ease(t, start, up) - ease(t, down, end);
  const sit = title ? 1 : ease(t, times.sitSec, times.sitEndSec) - ease(t, times.lieSec, times.lieEndSec);
  const turn = title ? 1 : ease(t, times.turnSec, times.turnEndSec) - ease(t, ...times.sitBackSec);
  const hug = title ? .96 : game.hug;
  const nuzzle = title ? .15 : pose(times.nuzzleSec);
  const tuck = pose(times.leanSec);
  const tired = ease(t, ...times.facepalmSec);
  const pat = Math.sin(Math.PI * clamp((t - game.patAt) / game.patSec)) * (motion || .45);
  const stretch = motion * (Math.sin((t - times.sitSec) * 9) * sit * (1 - sit) * 3 + pat * .4) * T.squashRatio;
  const slump = tired * 24 + (1 - turn) * (wave * 4 + 4);
  const dadX = 190 - turn * 29 - hug * 67 - tuck * 43 + nuzzle * hug * 14;
  const dadY = -111 - turn * 21 - hug * 9 + slump - nuzzle * 17 + breath + tuck * 38;
  const kidX = -225 + sit * 143 + hug * 57 - hug * nuzzle * 14;
  const kidY = -20 - sit * 107 - hug * 10 - nuzzle * 12 + breath - pat * 3;
  const fold = title ? 0 : 1 - ease(t, times.stirSec, times.sitEndSec) + game.quilt;
  const shoulder = dadX + 48;
  tailAndFeet(p, pose(times.feetSec), wave);
  // Curved hoodie, the rim of the hood and the drawstrings.
  p.path(`M${dadX - 43} ${dadY + 45}Q${dadX - 82} 35 153 101Q231 151 334 116Q342 32 ${shoulder + 40} ${dadY + 61}Z`,
    p.grad(-42, 112, '#739ddd', '#435fa9'), ink, 8);
  p.oval(shoulder, dadY + 78, 98, 52, '#334b89', ink, 7, -.25);
  p.oval(shoulder, dadY + 64, 95, 44, '#749adb', '#302852', 6, -.25);
  p.line(`M${dadX - 18} ${dadY + 72}l13 73m9 -67l21 54`, '#ffdbbc', 6);
  const handX = -16 - fold * 26 - pat * 7;
  const handY = -29 + breath + pat * 16;
  // Draw the supporting arm behind the cub once they sit up, and above
  // the blanket (but still behind Dad's face) when patting.
  if (sit < .5) {
    p.begin(kidX + 40, kidY + 65, -.12);
    p.oval(0, 0, 92, 36, '#ffda8e', ink);
    p.stamp(star, -24, -9, .48, '#dd765c');
    p.end();
    quilt(p, fold, pat, breath);
  }
  arm(p, dadX + 34, dadY + 117, 73, -63, mix(handX, kidX - 8, sit), mix(handY, -53, sit), false);

  p.begin(kidX, kidY, 0, (1 - stretch) * sit, (1 + stretch) * sit);
  p.path('M-57 46Q-98 84 -80 153L40 150Q68 72 42 37Z', '#ffda8e', ink, 6);
  for (const [x, y] of [[-42, 69], [18, 78], [-12, 114], [-62, 128]]) p.stamp(star, x, y, .47, '#dd765c');
  p.end();
  fox(p, dadX, dadY, -.13 + turn * .09 - hug * .22 + tired * -.16, 1,
    blink || hug > .25 || tired ? 0 : turn || pat > .15 ? .86 : 0, turn > .5 || hug > .25, false);
  fox(p, kidX, kidY, .3 * (1 - sit) + hug * .13, .636 * (1 + stretch),
    blink || hug > .4 ? 0 : sit > .5 || t >= times.peekSec || t > times.stirSec && t < times.sitEndSec ? 1 : 0, hug > .2 || sit > .6, true);
  if (sit > .1) {
    const reach = mix(kidX + 34, dadX + 36, hug);
    const y = kidY + 83 - sit * 15;
    const d = `M${kidX + 3} ${y}Q${kidX + 19} ${y + 42} ${reach} ${y - 2}`;
    p.line(d, ink, 35); p.line(d, '#ffdf97', 25);
    p.oval(reach, y - 3, 17, 15, dark, ink, 4);
  }
  if (sit >= .5) quilt(p, fold, pat, breath);
  railing(p);
  // Watch hand: cheek -> catch around the cub -> smooth the quilt -> facepalm.
  const reachX = mix(3 + 38 * (1 - sit) - game.quilt * 122, kidX - 23, sit);
  const reachY = mix(12 - pat * 14 + breath, kidY + 92, sit);
  const palmX = mix(dadX - 35 + tired * 39, reachX, turn);
  const palmY = mix(dadY + 56 - tired * 72 - rub * T.rubHeightPx, reachY, turn);
  const elbowX = mix(shoulder - 5, 148 - tuck * 50, turn);
  const elbowY = mix(183, 107 - sit * 38, turn);
  arm(p, shoulder + 13, dadY + 112, elbowX, elbowY, palmX, palmY, true);
  if (tired > 0) {
    for (let i = -1; i <= 2; i++) {
      const d = `M${palmX + i * 9} ${palmY - 13}l${i * 13 - 7} ${-39 * tired}`;
      p.line(d, dark, 15); p.line(d, '#884251', 10);
    }
  }
  return { x: kidX, y: kidY, handX: handX - 24, handY: handY - 8 };
}
