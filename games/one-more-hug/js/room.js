import { cream, glint, gold, ink, star } from './paint.js';

// A still layer for the monitor. Paint once at the actual viewport size, so a
// rotation reveals more of the room rather than stretching the family.
export function room(p, w, h) {
  const edge = w / 2;
  let seed = 41;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  p.box(-w, -h, w * 2, h * 2, 0, p.grad(-h * .55, 150, '#101735', '#26356a', '#675078'));
  p.glow(-250, -170, 640, '#548dee42');
  for (let y = 5; y > -h; y -= 103) {
    for (let x = -w; x < w; x += 93) {
      p.stamp(glint, x + random() * 70, y - random() * 65, .18 + random() * .34, '#b8b9f445');
      p.oval(x + random() * 79, y - random() * 85, 2.5, 2.5, '#fff0d040');
    }
  }
  p.box(-w, -22, w * 2, 145, 0, p.grad(-22, 123, '#443360', '#252348'));
  for (let x = -Math.ceil(w / 74) * 74; x < w; x += 74) {
    p.box(x, -12, 67, 117, 3, '#6d54841e', '#241c423b', 4);
  }
  for (const y of [-25, 106]) p.box(-w, y, w * 2, 19, 0, p.grad(y, y + 19, '#85668d', '#35284f'), '#251c41', 4);
  p.box(-w, 127, w * 2, h, 0, p.grad(127, h * .57, '#312445', '#563c5d', '#1e193c'));
  for (let x = -w; x <= w; x += 185) p.line(`M${x} 127l${x * 2} ${h}`, '#21163777', 4);
  for (let y = 165; y < h; y = y * 1.46) p.box(-w, y, 2 * w, 4, 0, '#24183d99', '#8c668b36', 2);

  const tall = Math.max(0, h - 1060);
  p.begin(-Math.min(576, edge * .83), -265 - tall * .24);
  windowArch(p, random);
  p.end();
  p.begin(Math.min(580, .86 * edge + 61), -35);
  nightstand(p);
  p.end();
  p.begin(Math.min(490, edge * .74), -350 - tall * .29, .08);
  p.line('M-72 -32L0 -98L72 -32', '#c69bad', 3);
  p.oval(0, -98, 6, 6, '#edab86');
  p.box(-104, -63, 208, 155, 12, '#34234e', '#201939', 6);
  p.box(-104, -69, 208, 152, 12, '#cd8c8b', '#5d4069', 6);
  p.box(-85, -51, 170, 116, 2, p.grad(-53, 65, '#634e93', '#ef8f98'), '#ffc49c');
  p.oval(44, -14, 22, 22, '#ffcd87');
  p.path('M-85 30L-33 -25L5 18L23 4L85 42V65H-85Z', '#72619c');
  p.path('M-56 0L-33 -25L-14 -4L-31 -11L-40 -3L-44 -7Z', '#f1b3ba');
  p.path('M-85 39Q-56 26 -30 39Q18 64 85 19V65H-85Z', '#41416e');
  p.end();

  // Braided rug, pool of light and shadows.
  p.glow(-390, 180, 345, '#7a98ff2b');
  p.oval(-4, 222, 597, 137, '#1c173dd4');
  p.oval(-4, 211, 588, 134, p.grad(110, 340, '#473661', '#925477', '#743c63'), '#2d214c', 6);
  p.oval(-4, 211, 556, 117, null, '#d7858580', 7);
  p.c.setLineDash([15, 13]);
  p.oval(-4, 211, 526, 106, null, '#face9390', 5);
  p.c.setLineDash([]);
  p.oval(-4, 211, 486, 91, '#493b65', '#583357', 9);
  p.oval(-136, 196, 321, 47, '#211b42be');
  p.oval(247, 219, 199, 48, '#231639bf');
  blocks(p);
  // Edge falloff, leaving the middle open for the actors.
  const shade = p.c.createRadialGradient(0, 0, 240, 0, 0, Math.max(edge * 1.3, h * .65));
  shade.addColorStop(0, '#12133400'); shade.addColorStop(1, '#070e29e6');
  p.box(-w, -h, w * 2, h * 2, 0, shade);
}

function windowArch(p, random) {
  p.glow(0, 0, 425, '#6c8eff47');
  const arch = 'M-159 180V-45A159 159 0 1 1 159 -45V180Z';
  p.path(arch, p.grad(-196, 180, '#1f2664', '#435bb1', '#db92af'), '#19183c', 40);
  p.begin(0, 0);
  p.c.clip(new Path2D(arch));
  for (let i = 0; i < 43; i++) p.stamp(glint, random() * 306 - 153, random() * 296 - 195, random() * .39 + .1, '#ffedd6');
  p.glow(-57, -65, 116, '#ffefa757');
  p.path('M-41 -110A47 47 0 1 0 -10 -48Q-78 -39 -41 -110Z', '#fff2b8');
  p.path('M-185 30Q-159 3 -126 12Q-112 -5 -76 19L-50 30ZM25 -29Q40 -39 60 -39Q92 -72 127 -48Q174 -70 190 -29Z', '#acb9f755');
  for (const depth of [0, 1]) {
    for (let x = -191; x < 191; x += 53) {
      const y = random() * 48 + depth * 58 + 38;
      p.begin(x, y);
      p.path('M-4 0L26 -31L39 -18V-28H46V-12L57 0H51V135H0V0Z', depth ? '#272854' : '#464581');
      for (let j = 0; j < 4; j++) p.box(10 + j % 2 * 19, 9 + Math.floor(j / 2) * 24, 10, 13, 2, random() < .4 ? '#ffce89' : '#66558d');
      p.end();
    }
  }
  p.end();
  p.path(arch, null, '#8a86c1', 13);
  p.line('M13 -200V173M-151 12H152', '#393364', 16);
  p.line('M17 -200V173M-151 8H152', '#8c89c2', 4);
  p.box(-205, 170, 410, 27, 10, p.grad(170, 194, '#b1a0d8', '#413465'), '#231e47');
  for (const side of [-1, 1]) {
    p.begin(0, 0, 0, side, 1);
    p.path('M78 -221Q90 -58 182 58Q144 120 131 218Q156 246 183 223Q214 246 253 227L231 61L261 -218Z',
      p.grad(-195, 218, '#5e5495', '#393373', '#574578'), '#27204c');
    p.line('M86 -216Q97 -39 185 53M176 87Q154 130 147 206', '#9182c5', 8);
    p.line('M135 -215Q145 -54 194 27M207 -207Q190 -52 215 37M203 95L190 204', '#29245e99', 18);
    p.path('M166 45L236 30L239 58L175 71Z', '#d07e77', '#392350');
    p.line('M178 52L230 40M182 73L194 104', '#ffc187', 4);
    p.path('M195 94L185 123Q199 130 212 116Z', '#ffad77');
    p.end();
  }
  p.box(-275, -236, 550, 19, 10, '#a77a98', '#30234a');
  for (const x of [-277, 277]) p.oval(x, -226, 16, 16, '#e8a587', ink);
}

function nightstand(p) {
  p.oval(20, 188, 206, 23, '#261835a6');
  for (const x of [-116, 122]) p.box(x, 110, 29, 78, 12, '#784360', ink);
  p.box(-140, -10, 299, 169, 16, '#723d5b', ink, 7);
  for (const y of [8, 82]) {
    p.box(-125, y, 265, 63, 11, p.grad(y, y + 62, '#bf6d77', '#844767'), '#482342');
    p.line(`M-110 ${y + 6}h235`, '#ffbf9085', 3);
    p.oval(8, y + 33, 14, 11, '#ef9c69', '#4d2949');
  }
  p.box(-155, -27, 326, 31, 11, '#bc6873', '#422040');
  p.box(-153, -31, 322, 14, 7, '#ffb77f');
  p.glow(-17, -103, 272, '#ff78568f');
  for (const [y, color] of [[-42, '#8177b4'], [-62, '#e18070']]) p.box(42, y, 97, 18, 4, color, '#693b57', 3);
  // Sleepy mushroom night light.
  p.glow(-24, -123, 156, '#ffbe4eac');
  p.path('M-65 -119Q-62 -89 -73 -60C-92 -9 41 -9 20 -65L6 -118Z', p.grad(-107, -27, '#ff9e50', '#fff4a6'), '#ffcd65');
  p.line('M-55 -64q6 8 12 0M-20 -64q6 8 12 0', '#a55449', 4);
  p.path('M-117 -107C-117 -139 -72 -193 -30 -193C25 -193 70 -140 61 -105C56 -81 -116 -78 -117 -107Z',
    p.grad(-185, -91, '#ffab63', '#ff6952', '#fe8a52'), '#ffc677');
  for (const [x, y, r] of [[-80, -134, 11], [-30, -157, 17], [26, -126, 12], [-12, -107, 7]]) p.oval(x, y, r, r, '#ffde92');
  p.glow(-23, -78, 120, '#ffc66262');
}

function blocks(p) {
  for (const [x, y, angle, color] of [[-490, 248, -.15, '#ed957e'], [-431, 247, .06, '#72aed2'], [-466, 191, .18, '#eeb068']]) {
    p.begin(x, y, angle);
    p.box(-28, -28, 58, 58, 8, color, ink);
    p.box(-20, -20, 41, 41, 5, null, '#ffebbd94', 3);
    p.stamp(star, 0, 0, .73, cream); p.end();
  }
  p.begin(441, 264, .095);
  p.oval(2, 19, 73, 16, '#16143383');
  p.box(-39, -35, 61, 37, 12, '#e57865', ink);
  p.box(5, -61, 43, 63, 4, '#eba25f', ink);
  p.box(1, -67, 51, 14, 6, '#eb776a', ink, 4);
  p.box(15, -45, 23, 20, 3, '#5375a4', ink, 4);
  p.box(-34, -54, 21, 21, 5, '#e6a260', ink);
  p.box(-55, -4, 114, 16, 6, '#6298b1', ink);
  for (const x of [-34, 2, 38]) {
    p.oval(x, 12, 14, 14, '#925975', ink);
    p.oval(x, 12, 6, 6, gold);
  }
  p.end();
}
