// The performers: jointed, cel-shaded violinists and their backing band.
// Local space: feet at y=0, about 420 units tall, facing the audience.
import { TAU, clamp, lerp, damp, mix, rgba, lin, rad, circle, ell, poly, limb, ik, blob, line, rrect } from './paint.js';

export const LOOKS = [
  { name: 'Vesna', skin: '#f0c2a0', hair: '#b3202e', hair2: '#ff6a4d', style: 'long', coat: '#1d1b2e', coat2: '#3a3560', trim: '#f2c14e', shirt: '#f4ece0', legs: '#17151f', dress: false, wood: '#b8501c', eyes: '#3b1d14' },
  { name: 'Dario', skin: '#c68a62', hair: '#1c1420', hair2: '#4a3a5a', style: 'slick', coat: '#7a1028', coat2: '#b3203c', trim: '#f2c14e', shirt: '#17131c', legs: '#17131c', wood: '#8e3a16', eyes: '#1a0f0c', tails: true },
  { name: 'Juno', skin: '#8d5a3c', hair: '#241a3a', hair2: '#7d5cff', style: 'bun', coat: '#0f6f78', coat2: '#19a7a8', trim: '#ffe08a', shirt: '#f6e7c8', legs: '#0c4a55', dress: true, wood: '#c46a22', eyes: '#1a0f0c' },
  { name: 'Kit', skin: '#f3cdb4', hair: '#e8e4f4', hair2: '#ffffff', style: 'spiky', coat: '#2a2f3a', coat2: '#4b5568', trim: '#39e6ff', shirt: '#c8ff3d', legs: '#1b1e27', wood: '#e9eef7', electric: true, eyes: '#23406b' },
  { name: 'Maeve', skin: '#f6d0b8', hair: '#d9661f', hair2: '#ffab4d', style: 'curly', coat: '#1f5a3a', coat2: '#2f8a55', trim: '#e8c36a', shirt: '#f3e6c9', legs: '#3b2a22', dress: true, wood: '#a8481a', eyes: '#2c5a2c' },
  { name: 'Orsino', skin: '#e2b394', hair: '#cfcfd8', hair2: '#ffffff', style: 'mane', coat: '#121016', coat2: '#2c2634', trim: '#ff3b3b', shirt: '#e9e2e2', legs: '#121016', wood: '#5a1a12', eyes: '#5a0d0d', tails: true },
];

// Outline of a violin body, length 100 along +x from the tail (0) to the neck joint (100).
const BODY = [0, 0, 2, -14, 10, -25, 24, -29, 36, -25, 42, -19, 45, -21, 50, -14, 58, -13, 64, -18, 66, -15, 74, -22, 86, -22, 96, -14, 100, 0];
function bodyPath(g) {
  const pts = [];
  for (let i = 0; i < BODY.length; i += 2) pts.push(BODY[i], BODY[i + 1]);
  for (let i = BODY.length - 4; i >= 2; i -= 2) pts.push(BODY[i], -BODY[i + 1]);
  blob(g, pts, true, 0.8);
}
// Draws a violin seen from above. Origin at the chin end, scroll toward +x, total length ~165.
export function drawViolin(g, look, { squash = 1, lit = 0, glowCol = '#ffd27a' } = {}) {
  g.save(); g.scale(1, squash);
  const w = look.wood;
  if (look.electric) {
    bodyPath(g); g.lineWidth = 5; g.strokeStyle = w; g.stroke();
    g.lineWidth = 2; g.strokeStyle = look.trim; g.stroke();
    rrect(g, 0, -7, 104, 14, 6); g.fillStyle = w; g.fill();
  } else {
    g.save(); g.translate(-1, 5); bodyPath(g); g.fillStyle = mix(w, '#000000', 0.6); g.fill(); g.restore();
    bodyPath(g); g.fillStyle = rad(g, 40, -6, 2, 70, mix(w, '#ffcf7a', 0.45), w, mix(w, '#2a0800', 0.65)); g.fill();
    g.lineWidth = 1.6; g.strokeStyle = 'rgba(40,10,0,.8)'; g.stroke();
    g.strokeStyle = 'rgba(30,8,0,.85)'; g.lineWidth = 2.2;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(40, s * 9); g.bezierCurveTo(48, s * 6, 52, s * 13, 62, s * 10); g.stroke(); }
    ell(g, 24, -15, 12, 4, 'rgba(255,240,210,.35)', -0.2);
  }
  poly(g, [96, -5, 150, -3.5, 150, 3.5, 96, 5], look.electric ? '#c9d2e0' : mix(w, '#000000', 0.25));
  poly(g, [62, -6.5, 146, -3.5, 146, 3.5, 62, 6.5], '#17121a');
  poly(g, [6, -6, 34, -8, 34, 8, 6, 6], '#17121a');
  ell(g, 12, 14, 10, 8, '#17121a');
  circle(g, 156, 0, 7, look.electric ? w : mix(w, '#000000', 0.2)); circle(g, 156, 0, 3, 'rgba(0,0,0,.4)');
  for (const s of [-1, 1]) { line(g, 146, s * 3, 146, s * 10, '#17121a', 3); line(g, 151, s * 3, 151, s * 10, '#17121a', 3); }
  line(g, 46, -9, 46, 9, '#f1dcb0', 3);
  g.strokeStyle = lit > 0 ? rgba(glowCol, 0.6 + lit * 0.4) : 'rgba(255,245,225,.55)'; g.lineWidth = 0.9;
  for (let i = -1.5; i <= 1.5; i++) { g.beginPath(); g.moveTo(32, i * 3.4); g.lineTo(146, i * 1.7); g.stroke(); }
  g.restore();
}

export class Player {
  constructor(look = 0, seed = 0) {
    this.look = typeof look === 'number' ? LOOKS[look % LOOKS.length] : look;
    this.seed = seed; this.t = seed * 1.7;
    this.bow = 0.3; this.bowV = 0; this.dir = 1; this.speed = 0; this.left = 0; // bow 0 = frog at string, 1 = tip
    this.lane = 1.5; this.laneS = 1.5; this.pos = 0.3; this.posS = 0.3;
    this.energy = 0.3; this.act = 0; this.vib = 0; this.vibOn = false; this.kick = 0; this.lean = 0; this.leanV = 0;
    this.mood = 0; this.moodS = 0; // -1 dejected .. 1 triumphant
    this.hair = [0, 1, 2, 3, 4].map(() => ({ x: 0, y: 0, vx: 0, vy: 0 }));
    this.sway = 0; this.power = 0; this.powerS = 0; this.idle = 0; this.pizz = 0; this.lift = 0; this.cheer = 0; this.cheerS = 0;
    this.beat = 0; this.slump = 0;
  }
  // Begin a stroke lasting `dur` seconds.
  stroke(dir, dur, lane = 1.5, pitch = 72, accent = false) {
    this.dir = dir; this.lane = lane; this.pos = clamp((pitch - 55) / 36);
    const use = clamp(0.18 + dur * 0.55, 0.16, 0.85);
    let target = clamp(this.bow + dir * use, 0.04, 0.96);
    if (Math.abs(target - this.bow) < use * 0.5) { this.bow = clamp(this.bow - dir * use * 0.6, 0.04, 0.96); target = clamp(this.bow + dir * use, 0.04, 0.96); }
    this.left = Math.max(0.08, dur); this.speed = (target - this.bow) / this.left;
    this.act = 1; this.idle = 0; this.kick = Math.min(1.2, this.kick + (accent ? 0.9 : 0.35));
    this.leanV += dir * (accent ? 2.2 : 0.7);
    this.pizz = 0;
  }
  finger(lane, pitch) { this.lane = lane; this.pos = clamp((pitch - 55) / 36); this.act = 1; this.idle = 0; }
  pluck(lane, pitch) { this.finger(lane, pitch); this.pizz = 1; this.kick = 0.5; }
  stop() { this.left = 0; this.vibOn = false; }
  update(dt, beat = 0, energy = 0.5) {
    this.t += dt; this.beat = beat; this.idle += dt;
    if (this.left > 0) { const s = Math.min(dt, this.left); this.bow = clamp(this.bow + this.speed * s); this.left -= dt; }
    else { this.act = damp(this.act, this.idle > 1.2 ? 0 : 0.6, 3, dt); if (this.idle > 1.5) this.bow = damp(this.bow, 0.35, 1.5, dt); }
    this.energy = damp(this.energy, energy, 2, dt);
    this.laneS = damp(this.laneS, this.lane, 16, dt); this.posS = damp(this.posS, this.pos, 14, dt);
    this.vib = damp(this.vib, this.vibOn ? 1 : 0, 10, dt);
    this.kick = damp(this.kick, 0, 7, dt); this.pizz = damp(this.pizz, 0, 5, dt);
    this.moodS = damp(this.moodS, this.mood, 3, dt); this.powerS = damp(this.powerS, this.power, 5, dt); this.cheerS = damp(this.cheerS, this.cheer, 6, dt);
    // spring for the torso
    const target = Math.sin(beat * Math.PI / 2 + this.seed) * (0.25 + this.energy * 0.6) * (0.4 + this.act * 0.6) + (this.bow - 0.5) * -0.5 * this.act;
    const k = 60, c = 9, h = Math.min(dt, 0.033);
    this.leanV += ((target - this.lean) * k - this.leanV * c) * h; this.lean += this.leanV * h;
    // follow-through chain
    let px = this.lean * 30 + this.kick * 4, py = this.kick * 8;
    for (let i = 0; i < this.hair.length; i++) {
      const q = this.hair[i], kk = 140 - i * 18;
      q.vx += ((px - q.x) * kk - q.vx * 11) * h; q.vy += ((py - q.y) * kk - q.vy * 11) * h;
      q.x += q.vx * h; q.y += q.vy * h; px = q.x; py = q.y;
    }
  }

  // rim: colour of the stage light catching the silhouette.
  draw(g, x, y, s, { rim = '#ffcf8a', rim2 = '#7ab8ff', flip = false, light = 1 } = {}) {
    const L = this.look, t = this.t;
    g.save(); g.translate(x, y); g.scale(flip ? -s : s, s);
    g.lineJoin = 'round'; g.lineCap = 'round';
    const bounce = (Math.cos(this.beat * TAU) * 0.5 + 0.5) * this.energy * 5 * (0.3 + this.act);
    const breathe = Math.sin(t * 1.8) * 1.5;
    const sad = clamp(-this.moodS), joy = this.cheerS;
    const hipX = this.lean * 7, hipY = -205 + bounce + sad * 6 + breathe * 0.5;
    const tilt = this.lean * 0.07 + 0.03 - this.powerS * 0.06 + sad * 0.06 - this.kick * 0.015;
    const skinD = mix(L.skin, '#5a2a2a', 0.35), coatD = mix(L.coat, '#000000', 0.45);
    const hx = i => (this.hair[i].x - this.lean * 30) * 0.9, hy = i => this.hair[i].y * 0.8;

    // contact shadow
    ell(g, 0, 2, 80, 13, 'rgba(0,0,0,.45)');

    const up = (fn) => { g.save(); g.translate(hipX, hipY); g.rotate(tilt); fn(); g.restore(); };
    const shY = -112 + sad * 8; // shoulders in torso space
    const headX = 4 + sad * 4, headY = shY - 46 + sad * 10 + this.kick * 2;

    // ---- back hair & coat tails
    up(() => {
      if (L.tails) {
        for (const sd of [-1, 1]) {
          const sw = -hx(3) * 1.2 - this.lean * 8 - this.powerS * 14;
          g.beginPath(); g.moveTo(sd * 4 - 10, -30); g.lineTo(sd * 32, -20); g.quadraticCurveTo(sd * 44 + sw * 0.5, 60, sd * 40 + sw * 1.8 - 8, 150); g.lineTo(sd * 22 + sw * 1.4 - 12, 138); g.quadraticCurveTo(sd * 6, 60, -sd * 6, -20); g.closePath();
          g.fillStyle = sd < 0 ? coatD : mix(L.coat, '#000000', 0.25); g.fill();
          g.strokeStyle = rgba(L.trim, 0.35); g.lineWidth = 1.5; g.stroke();
        }
      }
      this.backHair(g, headX, headY, hx, hy);
    });

    // ---- legs
    const stance = 30 + this.energy * 12 + this.powerS * 10;
    const feet = [[-stance - 6, 0], [stance, -4]];
    if (L.dress) {
      for (const [fx, fy] of feet) { limb(g, fx * 0.5 + hipX, -90, fx, fy - 8, 9, 6, skinD); ell(g, fx + 6, fy - 4, 15, 7, '#15101a'); }
      const sw = -hx(4) * 1.5 - this.lean * 10, fl = 62 + this.energy * 14 + joy * 10;
      const pts = [hipX - 30, hipY - 30, hipX + 30, hipY - 30, hipX + 48, hipY + 50, fl + sw, -34 + Math.sin(t * 3) * 3, sw * 0.6 + 10, -24, -fl + sw, -30 - Math.sin(t * 3) * 3, hipX - 50, hipY + 50];
      blob(g, pts, true, 0.7); g.fillStyle = lin(g, -fl, 0, fl, 0, coatD, L.coat, L.coat2, L.coat); g.fill();
      g.strokeStyle = rgba(L.trim, 0.8); g.lineWidth = 3; g.beginPath(); g.moveTo(-fl + sw + 4, -36); g.quadraticCurveTo(sw, -22, fl + sw - 4, -40); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 5;
      for (const k of [-0.5, 0, 0.45]) { g.beginPath(); g.moveTo(hipX + k * 30, hipY); g.quadraticCurveTo(hipX + k * 60, hipY + 90, k * fl * 1.5 + sw, -40); g.stroke(); }
    } else {
      feet.forEach(([fx, fy], i) => {
        const sd = i ? 1 : -1, ax = hipX + sd * 17, ay = hipY + 6;
        const kx2 = (ax + fx) / 2 + sd * (5 + bounce), ky2 = (ay + fy) / 2;
        limb(g, ax, ay, kx2, ky2, 19, 13.5, i ? L.legs : mix(L.legs, '#000000', 0.3));
        limb(g, kx2, ky2, fx, fy - 14, 13.5, 10, i ? L.legs : mix(L.legs, '#000000', 0.3));
        line(g, kx2 + sd * 11, ky2, fx + sd * 8, fy - 18, rgba(i ? rim : rim2, 0.35), 2.5);
        blob(g, [fx - 12, fy - 20, fx + 10, fy - 20, fx + 14 + (i ? 16 : 0), fy - 6, fx + 12 + (i ? 18 : 2), fy + 2, fx - 14 - (i ? 0 : 12), fy + 2, fx - 14 - (i ? 0 : 8), fy - 8], true, 0.6);
        g.fillStyle = '#100c12'; g.fill();
        line(g, fx - 6, fy - 15, fx + 8, fy - 13, 'rgba(255,255,255,.25)', 2.5);
      });
    }

    up(() => {
      // ---- far (left) arm upper segment is behind the violin; compute violin frame
      const rest = 1 - clamp(this.act * 1.6 + (this.idle < 2.5 ? 0.6 : 0));
      const away = Math.max(rest * 0.85, joy);
      const vAng = lerp(0.24 - this.powerS * 0.14 - this.kick * 0.05 - this.posS * 0.04 + Math.sin(t * 1.3) * 0.015, 0.5, away);
      const vx = 16 + away * 16, vy = shY - 12 + away * 40;
      const vs = 1.08;
      const ca = Math.cos(vAng), sa = Math.sin(vAng);
      const V = (u, w = 0) => [vx + (u * ca - w * sa) * vs, vy + (u * sa + w * ca) * vs];

      // torso
      const wS = L.dress ? 36 : 43, wW = L.dress ? 24 : 31, wH = L.dress ? 32 : 34;
      // left arm (behind violin)
      const handU = lerp(138, 96, this.posS) + Math.sin(t * TAU * 6) * 2.2 * this.vib;
      let [lhx, lhy] = V(handU, 12);
      const lsx = wS - 6, lsy = shY + 10;
      const [lex, ley] = ik(lsx, lsy, lhx, lhy + 8, 74, 76, 1);
      limb(g, lsx, lsy, lex, ley, 13, 10.5, L.dress ? skinD : coatD);
      limb(g, lex, ley, lhx, lhy + 8, 10.5, 8, L.dress ? L.skin : L.coat);

      // neck
      limb(g, 4, shY + 4, headX - 2, headY + 14, 11, 10, skinD);
      // chest
      blob(g, [-wH, 14, -wW, -34, -wS, shY + 22, -wS + 8, shY, -12, shY - 8, 16, shY - 8, wS - 6, shY, wS, shY + 22, wW + 2, -34, wH, 14, 0, 22], true, 0.7);
      g.fillStyle = lin(g, -wS, 0, wS, 0, coatD, L.coat, L.coat2); g.fill();
      if (L.dress) {
        blob(g, [-wS + 6, shY + 4, -12, shY - 8, 16, shY - 8, wS - 4, shY + 4, 20, shY + 26, 4, shY + 34, -14, shY + 26], true, 0.8);
        g.fillStyle = L.skin; g.fill();
        g.strokeStyle = L.trim; g.lineWidth = 3; g.beginPath(); g.moveTo(-wS + 8, shY + 12); g.quadraticCurveTo(4, shY + 52, wS - 6, shY + 12); g.stroke();
        g.fillStyle = L.trim; g.fillRect(-wW - 1, -44, wW * 2 + 4, 7);
        circle(g, 4, shY + 12, 4, L.trim);
      } else {
        poly(g, [-12, shY - 8, 20, shY - 8, 8, shY + 62], L.shirt);
        poly(g, [-14, shY - 8, -24, shY + 26, -12, shY + 30, -16, shY + 40, 8, shY + 70, 6, shY + 50], mix(L.coat, '#000000', 0.25), rgba(L.trim, 0.7), 1.8);
        poly(g, [22, shY - 8, 30, shY + 24, 20, shY + 30, 24, shY + 40, 8, shY + 70, 9, shY + 50], L.coat2, rgba(L.trim, 0.7), 1.8);
        if (L.tails) { poly(g, [5, shY + 2, -6, shY - 4, -6, shY + 9], L.trim); poly(g, [5, shY + 2, 16, shY - 4, 16, shY + 9], L.trim); }
        else line(g, 5, shY + 6, 7, shY + 40, L.trim, 5);
        for (let i = 0; i < 3; i++) circle(g, 12, shY + 78 + i * 13, 2.6, L.trim);
        line(g, -wS + 2, shY + 6, -wS + 22, shY - 3, L.trim, 4); // epaulette
      }
      // rim light on torso
      g.strokeStyle = rgba(rim2, 0.55 * light); g.lineWidth = 3;
      g.beginPath(); g.moveTo(-wH + 1, 8); g.quadraticCurveTo(-wW + 1, -34, -wS + 1, shY + 24); g.stroke();

      // ---- head
      g.save(); g.translate(headX, headY); g.rotate(0.2 * (1 - away) + this.kick * 0.05 - this.powerS * 0.12 - joy * 0.15 + sad * 0.25 + this.lean * 0.03); g.scale(1.12, 1.12);
      this.head(g, rim, rim2);
      g.restore();

      // ---- violin
      g.save(); g.translate(vx, vy); g.rotate(vAng); g.scale(vs, vs);
      drawViolin(g, L, { squash: 0.62, lit: this.powerS, glowCol: '#ffe9a8' });
      g.restore();
      // left hand fingers over the neck
      const [fx, fy] = V(handU, 4);
      ell(g, fx, fy + 7, 10, 9, L.skin, vAng);
      for (let i = 0; i < 4; i++) {
        const tap = this.act > 0.5 && Math.sin(t * 23 + i * 2) > 0.3 ? 2 : 0;
        const [ax, ay] = V(handU - 9 + i * 6, 8), [bx, by] = V(handU - 10 + i * 6, -5 - tap);
        limb(g, ax, ay, bx, by, 3.2, 2.6, i % 2 ? L.skin : mix(L.skin, '#7a3a2a', 0.15));
      }

      // ---- bow and right arm
      const [cx, cy] = V(60, -8);
      // Frog-to-tip direction. Lower strings stand the bow up, higher ones lay it down.
      let bAng = -0.62 + (this.laneS - 1.5) * 0.1 - this.powerS * 0.12;
      const bl = 185;
      const along = lerp(30, bl - 58, this.bow);
      let dx = Math.cos(bAng), dy = Math.sin(bAng);
      let gx = cx - dx * along, gy = cy - dy * along;
      const off = Math.max(rest, this.pizz > 0.05 ? 0.25 * this.pizz : 0);
      if (off > 0.01) { gx = lerp(gx, -58, off); gy = lerp(gy, -6, off); bAng = lerp(bAng, -1.25, off); }
      if (joy > 0.01) { gx = lerp(gx, -78, joy); gy = lerp(gy, shY - 62, joy); bAng = lerp(bAng, -1.75 + Math.sin(t * 8) * 0.15, joy); }
      dx = Math.cos(bAng); dy = Math.sin(bAng);
      const rsx = -wS + 8, rsy = shY + 12;
      let [rex, rey] = ik(rsx, rsy, gx, gy, 76, 78, 1);
      // The bowing elbow rides out to the side and lifts with the stroke.
      const lift = (1 - this.bow) * (1 - away);
      rex = lerp(rex, Math.min(rex, rsx - 34 - lift * 22), 0.75); rey = lerp(rey, Math.max(gy + 6, rsy + 62 - lift * 44 - (1.5 - this.laneS) * 8), 0.6 * (1 - away));
      const sleeve = L.dress ? L.skin : L.coat;
      // bow behind the hand
      const tx = gx + dx * bl, ty = gy + dy * bl, nx = -dy * 6, ny = dx * 6;
      if (this.powerS > 0.05) { g.save(); g.globalCompositeOperation = 'lighter'; line(g, gx, gy, tx, ty, rgba('#ffcf5a', 0.35 * this.powerS), 14); g.restore(); }
      line(g, gx + nx + dx * 8, gy + ny + dy * 8, tx + nx * 0.5, ty + ny * 0.5, 'rgba(255,250,235,.9)', 2.2);
      line(g, gx - dx * 8, gy - dy * 8, tx, ty, L.electric ? '#20242e' : '#5a2410', 4);
      line(g, gx - dx * 8 - nx * 0.2, gy - dy * 8 - ny * 0.2, tx, ty, 'rgba(255,190,140,.5)', 1.2);
      line(g, gx, gy + 0, gx + dx * 14 + nx * 0.5, gy + dy * 14 + ny * 0.5, '#111111', 8);
      limb(g, rsx, rsy, rex, rey, 14, 11, L.dress ? L.skin : mix(L.coat, L.coat2, 0.3));
      limb(g, rex, rey, gx, gy, 11, 8.5, sleeve);
      if (!L.dress) { const ux = (gx - rex), uy = (gy - rey), d = Math.hypot(ux, uy) || 1; limb(g, gx - ux / d * 16, gy - uy / d * 16, gx - ux / d * 12, gy - uy / d * 12, 9.5, 9.5, L.trim); }
      else limb(g, lerp(rex, gx, 0.3), lerp(rey, gy, 0.3), lerp(rex, gx, 0.9), lerp(rey, gy, 0.9), 10, 8.5, L.coat);
      line(g, rsx - 10, rsy - 4, rex - 9, rey, rgba(rim2, 0.5 * light), 2.5);
      circle(g, gx, gy, 9.5, L.skin);
      line(g, gx - 5, gy - 3, gx + 6, gy + 2, skinD, 2); line(g, gx - 5, gy + 2, gx + 5, gy + 6, skinD, 2);
      this.tip = [cx, cy];
    });
    // remember where the strings are, in world space, for particles
    if (this.tip) {
      const c = Math.cos(tilt), sn = Math.sin(tilt), [px, py] = this.tip;
      const wx = hipX + px * c - py * sn, wy = hipY + px * sn + py * c;
      this.wx = x + wx * s * (flip ? -1 : 1); this.wy = y + wy * s;
    }
    g.restore();
  }

  backHair(g, x, y, hx, hy) {
    const L = this.look, col = mix(L.hair, '#000000', 0.3);
    g.fillStyle = col;
    const flow = (len, wid, n = 5) => {
      for (let i = 0; i < n; i++) {
        const o = (i / (n - 1) - 0.5) * wid, k = 0.7 + ((i * 37) % 10) / 22;
        const pts = [x + o * 0.5 - 12, y - 20];
        let px = x + o * 0.6, py = y - 10;
        const L2 = [px - 14, py];
        const R2 = [px + 14, py];
        for (let j = 1; j <= 4; j++) {
          px = x + o * (0.6 + j * 0.22) + hx(j) * j * 0.45 - j * 3 - this.powerS * j * 5; py = y - 10 + len * k * j / 4 + hy(j) * 0.5 - this.powerS * j * 4;
          const w = 15 * (1 - j / 5);
          L2.push(px - w, py); R2.push(px + w, py);
        }
        void pts;
        const all = [...L2, px, py + 12];
        for (let j = R2.length - 2; j >= 0; j -= 2) all.push(R2[j], R2[j + 1]);
        blob(g, all); g.fillStyle = i % 2 ? col : mix(L.hair, '#000000', 0.15); g.fill();
      }
    };
    if (L.style === 'long') flow(150, 62);
    if (L.style === 'mane') flow(95, 70, 6);
    if (L.style === 'curly') for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, j = 1 + (i % 4); circle(g, x + Math.cos(a) * 36 + hx(j) * 0.8 - 4, y + 22 + Math.sin(a) * 48 + (i % 3) * 8, 20, i % 2 ? col : L.hair); }
    if (L.style === 'bun') { circle(g, x - 12, y - 40, 19, col); circle(g, x - 15, y - 44, 12, L.hair); g.strokeStyle = L.hair2; g.lineWidth = 3; g.beginPath(); g.arc(x - 12, y - 40, 19, 0.2, 2.6); g.stroke();
      // trailing ribbon
      g.strokeStyle = L.trim; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 24, y - 34); g.bezierCurveTo(x - 50 + hx(1), y - 20, x - 50 + hx(3) * 2, y + 10 + hy(3), x - 64 + hx(4) * 3 - this.powerS * 20, y + 30 - this.powerS * 30); g.stroke(); }
  }

  head(g, rim, rim2) {
    const L = this.look, skinD = mix(L.skin, '#6a2a2a', 0.3), t = this.t;
    const closed = this.vib > 0.4 || this.powerS > 0.5 || (this.act > 0.5 && this.left > 0.5) || this.cheerS > 0.5;
    // cranium & jaw, three-quarter view toward +x
    ell(g, -3, -6, 25, 28, mix(L.hair, '#000000', 0.3));
    blob(g, [-20, -14, -14, -30, 6, -33, 22, -20, 24, 0, 21, 14, 12, 27, 3, 29, -9, 21, -18, 6]);
    g.fillStyle = lin(g, -20, 0, 24, 0, skinD, L.skin, mix(L.skin, '#fff4e0', 0.25)); g.fill();
    ell(g, -15, 4, 5, 8, skinD);
    // blush
    ell(g, 15, 10, 5, 3, 'rgba(230,90,90,.22)'); ell(g, -4, 10, 5, 3, 'rgba(230,90,90,.22)');
    const blink = (t % 3.7) < 0.12;
    const sad = this.moodS < -0.4;
    g.strokeStyle = '#1c1014'; g.lineWidth = 2.4;
    for (const [ex, sc] of [[-1, 1], [15, 0.8]]) {
      if (closed || blink) { g.beginPath(); g.moveTo(ex - 5 * sc, 1); g.quadraticCurveTo(ex, this.cheerS > 0.5 ? -4 : 4, ex + 5 * sc, 1); g.stroke(); }
      else {
        ell(g, ex, 1, 5 * sc, 3.6, '#fffaf5'); circle(g, ex + 1.2, 1, 2.9, L.eyes); circle(g, ex + 2, 0, 1, '#ffffff');
        g.beginPath(); g.moveTo(ex - 6 * sc, 0); g.quadraticCurveTo(ex, -5, ex + 6 * sc, -1); g.stroke();
      }
      const inner = ex < 5 ? 1 : -1, fur = this.act > 0.5 && this.energy > 0.6 ? 2.5 : 0;
      const by = sad ? -3 : fur;
      line(g, ex - 6 * sc * inner, -8, ex + 5 * sc * inner, -8 + by, mix(L.hair, '#000000', 0.4), 2.6);
    }
    line(g, 9, 3, 11, 11, skinD, 2.2); line(g, 11, 11, 8, 12, skinD, 2);
    g.strokeStyle = '#7a2a2a'; g.lineWidth = 2.2; g.beginPath();
    if (this.cheerS > 0.4 || this.powerS > 0.6) { blob(g, [2, 16, 14, 16, 11, 22, 6, 22]); g.fillStyle = '#6a1420'; g.fill(); g.fillStyle = '#fff'; g.fillRect(4, 16, 9, 2); }
    else if (sad) { g.moveTo(3, 20); g.quadraticCurveTo(8, 16, 13, 20); g.stroke(); }
    else { g.moveTo(3, 18); g.quadraticCurveTo(9, 21.5 - this.act * 2, 14, 17); g.stroke(); }

    // front hair
    const H = L.hair, H2 = L.hair2, sw = (this.hair[1].x - this.lean * 30) * 0.25;
    const cap = (pts) => { blob(g, pts, true, 0.9); g.fillStyle = lin(g, -25, -40, 20, 10, mix(H, '#000000', 0.25), H, mix(H, H2, 0.5)); g.fill(); };
    const shine = (a = 0) => { g.strokeStyle = rgba(H2, 0.7); g.lineWidth = 3; g.beginPath(); g.arc(0, -10, 24, -2.2 + a, -1.3 + a); g.stroke(); };
    switch (L.style) {
      case 'long':
        cap([-26, 22, -28, -14, -14, -36, 10, -38, 28, -22, 28, 0, 20, -16, 8, -22, -6, -12, -14, 4, -16 + sw, 34]);
        blob(g, [22, -20, 30, -6, 30 + sw, 30, 24 + sw, 44, 22, 10]); g.fillStyle = mix(H, '#000000', 0.2); g.fill(); shine(); break;
      case 'slick':
        cap([-24, 6, -28, -16, -16, -36, 8, -42, 28, -32, 30, -20, 18, -22, 0, -20, -12, -12, -16, 6]);
        blob(g, [10, -36, 30, -30, 30 + sw, -8, 24, -18]); g.fillStyle = H; g.fill(); shine(0.2);
        g.fillStyle = 'rgba(30,15,20,.25)'; blob(g, [-12, 14, 4, 30, 14, 27, 22, 14, 10, 24, 2, 22]); g.fill(); break;
      case 'bun':
        cap([-25, 8, -27, -16, -12, -35, 10, -36, 26, -22, 26, -6, 18, -18, 2, -22, -12, -12, -18, 10]); shine();
        circle(g, -15, 14, 3.5, L.trim); break;
      case 'spiky':
        poly(g, [-26, 10, -36, -8, -28, -14, -38, -30, -20, -30, -20, -48, -4, -36, 6, -52, 14, -36, 32, -42, 26, -24, 36, -14, 24, -12, 22 + sw, 2, 14, -14, 6 + sw, -4, 0, -16, -10, -6, -14, 8], lin(g, 0, -50, 0, 10, H2, H, mix(H, '#5050a0', 0.5)));
        poly(g, [6, -52, 14, -36, 8, -18, 2, -34], L.trim); break;
      case 'curly':
        for (let i = 0; i < 9; i++) { const a = -3.3 + i * 0.36; circle(g, Math.cos(a) * 24 + 1, Math.sin(a) * 24 - 10, 11, i % 2 ? H : mix(H, H2, 0.35)); }
        circle(g, -20, 6, 10, H); break;
      case 'mane':
        cap([-30, 26, -34, -14, -18, -40, 8, -44, 30, -30, 32, -8, 22, -24, 6, -26, -8, -18, -16, 0, -20 + sw, 36]);
        poly(g, [-8, -38, 4, -42, -6, -20, -14, -8], '#2a2430'); shine(0.3);
        poly(g, [2, 26, 12, 25, 6, 38], mix(H, '#000000', 0.2)); break;
    }
    g.strokeStyle = rgba(rim, 0.6); g.lineWidth = 2.5; g.beginPath(); g.arc(0, -8, 29, -1.2, -0.2); g.stroke();
    g.strokeStyle = rgba(rim2, 0.45); g.beginPath(); g.arc(-2, -8, 28, 3.3, 4.2); g.stroke();
  }
}

// ---------------------------------------------------------------- backing band
// Darker, simpler figures that live in the midground.
export function drawDrummer(g, x, y, s, beat, energy, col, rim, t) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  const hitL = Math.abs(Math.sin(beat * Math.PI)), hitR = Math.abs(Math.sin(beat * Math.PI * 2 + 1));
  const bob = (1 - hitL) * 5 * energy;
  const body = '#15111c';
  // player
  limb(g, 0, -90, 0, -150 + bob, 30, 34, body);
  circle(g, 0, -200 + bob, 24, body); circle(g, 2, -214 + bob, 25, '#0c0a10');
  g.strokeStyle = rgba(rim, 0.7); g.lineWidth = 3; g.beginPath(); g.arc(2, -212 + bob, 25, -2.6, -0.6); g.stroke();
  for (const sd of [-1, 1]) {
    const h = sd < 0 ? hitL : hitR, lift = h * 40 * (0.3 + energy);
    const hx = sd * 62, hy = -120 - lift;
    const [ex, ey] = ik(sd * 30, -160 + bob, hx, hy, 44, 44, sd);
    limb(g, sd * 30, -160 + bob, ex, ey, 11, 9, body); limb(g, ex, ey, hx, hy, 9, 7, body);
    line(g, hx, hy, hx + sd * 34, hy - 6 - lift * 0.6, '#d8c0a0', 4);
  }
  // cymbals
  for (const [cx, cy, k] of [[-105, -175, 0], [110, -190, 1], [-120, -120, 2]]) {
    line(g, cx, cy, cx, 0, '#2a2632', 4);
    const w = Math.sin(t * 30 + k) * 0.08 * energy * (1 - ((beat + k * 0.5) % 1));
    ell(g, cx, cy, k === 2 ? 28 : 42, 8, '#b8892e', w + (cx < 0 ? 0.15 : -0.15)); ell(g, cx - 6, cy - 2, 20, 3, '#ffe6a0', w);
  }
  // toms & kick
  for (const sd of [-1, 1]) { rrect(g, sd * 42 - 28, -140, 56, 40, 8); g.fillStyle = mix(col, '#000000', 0.5); g.fill(); ell(g, sd * 42, -140, 28, 8, '#cfc8d8'); }
  circle(g, 0, -58, 60, mix(col, '#000000', 0.4)); circle(g, 0, -58, 52, '#1a1622');
  g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.arc(0, -58, 52, 0, TAU); g.stroke();
  const pulse = 1 - (beat % 1);
  g.globalAlpha *= 0.4 + pulse * 0.6 * energy; star5(g, 0, -58, 26 + pulse * 5 * energy, col);
  g.restore();
}
function star5(g, x, y, r, col) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fillStyle = col; g.fill(); }

// kind: 'keys' | 'bass' | 'guitar' | 'cello' | 'accordion'
export function drawBandmate(g, kind, x, y, s, beat, energy, col, rim, t, flip = false) {
  g.save(); g.translate(x, y); g.scale(flip ? -s : s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  const body = '#17121f', body2 = mix('#17121f', col, 0.25);
  const ph = beat * Math.PI, bob = Math.abs(Math.cos(ph)) * 7 * energy, sw = Math.sin(ph / 2) * 0.06 * (0.3 + energy);
  ell(g, 0, 0, 70, 10, 'rgba(0,0,0,.4)');
  const seated = kind === 'cello' || kind === 'keys';
  const hip = seated ? -120 : -190 + bob;
  if (seated) { limb(g, -10, hip, 50, hip + 5, 18, 14, body); limb(g, 50, hip + 5, 55, -8, 14, 10, body); limb(g, -10, hip, 20, -8, 14, 10, body); g.fillStyle = '#0d0a12'; g.fillRect(-50, hip + 14, 70, 10); g.fillRect(-45, hip + 20, 8, -hip - 20); }
  else { limb(g, -14, hip, -40, -8, 18, 11, body); limb(g, 14, hip, 42, -8, 18, 11, body); ell(g, -44, -5, 18, 8, '#000000'); ell(g, 48, -5, 18, 8, '#000000'); }
  g.translate(0, hip); g.rotate(sw + (kind === 'keys' ? 0.12 : 0));
  const sh = -115;
  limb(g, 0, 0, 0, sh + 20, 30, 38, lin(g, -40, 0, 40, 0, body, body2));
  const nod = (kind === 'guitar' || kind === 'bass') ? Math.sin(ph * 2) * 6 * energy : bob * 0.4;
  circle(g, 6, sh - 30 + nod, 25, body2);
  if (kind === 'guitar' || kind === 'cello') { blob(g, [-22, sh - 40 + nod, 0, sh - 64 + nod, 32, sh - 44 + nod, 20, sh - 36 + nod, -10, sh - 30 + nod, -30 - nod, sh + 10]); g.fillStyle = '#0b0910'; g.fill(); }
  else { ell(g, 4, sh - 44 + nod, 27, 16, '#0b0910'); if (kind === 'bass' || kind === 'accordion') { ell(g, 8, sh - 50 + nod, 44, 7, '#0b0910'); g.fillStyle = '#0b0910'; g.fillRect(-14, sh - 76 + nod, 42, 28); g.fillStyle = col; g.fillRect(-14, sh - 58 + nod, 42, 5); } }
  g.strokeStyle = rgba(rim, 0.75); g.lineWidth = 3.5; g.beginPath(); g.arc(6, sh - 30 + nod, 26, -1.4, 0.3); g.stroke();
  g.beginPath(); g.moveTo(36, sh + 10); g.lineTo(30, -6); g.stroke();
  const arm = (sx, hx, hy, b = 1) => { const [ex, ey] = ik(sx, sh + 14, hx, hy, 62, 62, b); limb(g, sx, sh + 14, ex, ey, 12, 10, body2); limb(g, ex, ey, hx, hy, 10, 8, body2); circle(g, hx, hy, 9, mix(col, '#c09080', 0.5)); };
  const jig = Math.sin(ph * 4) * 6 * (0.3 + energy);
  if (kind === 'keys') {
    g.fillStyle = '#0e0b14'; poly(g, [40, -60, 230, -70, 230, -30, 60, -20], '#0e0b14', rgba(rim, 0.5), 2);
    poly(g, [60, -70, 220, -78, 250, -190, 150, -150], '#141020', rgba(rim, 0.5), 2);
    g.fillStyle = '#e8e0f0'; poly(g, [44, -62, 120, -66, 124, -56, 48, -52], '#e8e0f0');
    line(g, 80, -24, 80, 120, '#0e0b14', 10); line(g, 210, -30, 210, 120, '#0e0b14', 10);
    arm(-10, 70, -70 + jig, 1); arm(20, 96, -72 - jig, 1);
  } else if (kind === 'cello') {
    line(g, 70, 96, 71, 122, '#888888', 3);
    g.save(); g.translate(70, 100); g.rotate(-Math.PI / 2 - 0.05); g.scale(1.6, 1.6);
    drawViolin(g, { wood: mix('#8a3a14', col, 0.15) }, { squash: 0.85 }); g.restore();
    const bx = Math.sin(ph / 2) * 36;
    arm(20, 62, -120, -1); line(g, bx - 20, 8, bx + 160, 0, '#e8dcc8', 3); arm(-20, bx - 14, 8, 1);
  } else if (kind === 'accordion') {
    const w = 40 + Math.sin(ph / 2) * 18;
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#2a2030' : mix(col, '#000000', 0.3); g.fillRect(-w + i * w / 4 + 10, -100, w / 4 + 1, 70); }
    g.fillStyle = '#0e0b14'; g.fillRect(-w - 14, -106, 26, 82); g.fillRect(w + 8, -106, 26, 82);
    g.fillStyle = '#e8e0f0'; for (let i = 0; i < 6; i++) g.fillRect(w + 22, -100 + i * 12, 8, 8);
    arm(-28, -w - 8, -64, 1); arm(28, w + 30, -64, -1);
  } else {
    const long = kind === 'bass' ? 190 : 150;
    g.save(); g.translate(10, -30); g.rotate(-0.45 - (kind === 'guitar' ? energy * 0.1 : -0.1));
    line(g, 0, 0, long, 0, '#3a2a24', 11);
    blob(g, [-60, 0, -50, -34, -20, -28, 10, -30, 24, -12, 24, 14, 6, 26, -24, 30, -52, 32]); g.fillStyle = mix(col, '#000000', 0.35); g.fill(); g.strokeStyle = rgba(rim, 0.8); g.lineWidth = 2.5; g.stroke();
    g.restore();
    arm(24, 20 + Math.cos(-0.45) * (long * 0.7) + jig, -30 + Math.sin(-0.45) * long * 0.7, 1); arm(-26, 0, -30 + jig * 1.5, 1);
  }
  g.restore();
}
