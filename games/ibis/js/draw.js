// Procedural canvas art: golden-hour Circular Quay and its residents.
import { tuning } from "./tuning.js";

export const H = 540;
export const GROUND = 470;
export const WORLD = 2800;
export const NEST = { x0: 40, x1: 250, y: 262 };

const TAU = Math.PI * 2;
const ell = (g, x, y, rx, ry, r = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, r, 0, TAU);
};

// Backdrop -----------------------------------------------------------------

export function drawSky(g, W, t) {
  const sky = g.createLinearGradient(0, 0, 0, 330);
  sky.addColorStop(0, "#3b2d5c");
  sky.addColorStop(0.45, "#e0706a");
  sky.addColorStop(0.8, "#f7b267");
  sky.addColorStop(1, "#ffd98e");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, 340);
  const sx = W * 0.7, sy = 250;
  const glow = g.createRadialGradient(sx, sy, 10, sx, sy, 220);
  glow.addColorStop(0, "rgba(255,240,180,0.9)");
  glow.addColorStop(1, "rgba(255,200,120,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, 340);
  g.fillStyle = "#fff4c8";
  ell(g, sx, sy, 34, 34);
  g.fill();
  g.fillStyle = "rgba(255,225,200,0.35)";
  for (let i = 0; i < 5; i++) {
    const x = ((i * 397 + t * 6) % (W + 300)) - 150;
    ell(g, x, 60 + i * 28, 90, 9);
    g.fill();
  }
}

export function drawSkyline(g, W, cam) {
  const off = -cam * 0.15;
  g.save();
  g.translate(off, 0);
  // City towers behind.
  g.fillStyle = "#7a4f6d";
  for (let i = 0; i < 40; i++) {
    const x = i * 55 - 200, h = 40 + ((i * 73) % 90);
    g.fillRect(x, 320 - h, 44, h);
  }
  // Harbour Bridge.
  const bx = 120, bw = 760, top = 150, deck = 255;
  g.strokeStyle = "#3d2b44";
  g.fillStyle = "#3d2b44";
  g.lineWidth = 7;
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const u = i / 40, x = bx + 90 + u * (bw - 180);
    const y = deck - (deck - top) * Math.sin(Math.PI * u);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  g.lineWidth = 2;
  for (let i = 1; i < 20; i++) {
    const u = i / 20, x = bx + 90 + u * (bw - 180);
    const y = deck - (deck - top) * Math.sin(Math.PI * u);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, deck);
    g.stroke();
  }
  g.fillRect(bx, deck, bw, 8);
  for (const px of [bx + 40, bx + bw - 80]) {
    g.fillRect(px, deck - 70, 40, 120);
    g.fillRect(px + 6, deck - 80, 28, 10);
  }
  // Opera House sails.
  const ox = 1150, oy = 318;
  g.fillStyle = "#c9a98a";
  g.fillRect(ox - 20, oy - 12, 300, 14);
  g.fillStyle = "#fff6e6";
  const sail = (x, w, h, lean) => {
    g.beginPath();
    g.moveTo(x, oy - 12);
    g.quadraticCurveTo(x + w * 0.1 + lean, oy - h, x + w + lean, oy - h * 1.05);
    g.quadraticCurveTo(x + w * 0.75, oy - h * 0.4, x + w, oy - 12);
    g.closePath();
    g.fill();
  };
  sail(ox, 70, 80, 10);
  sail(ox + 40, 70, 95, 12);
  sail(ox + 85, 60, 72, 8);
  sail(ox + 160, 55, 60, 6);
  sail(ox + 195, 55, 70, 8);
  g.strokeStyle = "rgba(160,120,100,0.5)";
  g.lineWidth = 1;
  g.restore();
}

export function drawWater(g, W, cam, t, ferries, reduced) {
  const wg = g.createLinearGradient(0, 320, 0, 430);
  wg.addColorStop(0, "#d88a6b");
  wg.addColorStop(1, "#2f5871");
  g.fillStyle = wg;
  g.fillRect(0, 320, W, 120);
  g.strokeStyle = "rgba(255,230,170,0.55)";
  g.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    const y = 330 + ((i * 37) % 95);
    const x = ((i * 131 - cam * 0.3 + Math.sin(t + i) * 8) % (W + 80) + W + 80) % (W + 80) - 40;
    const w = 10 + (i % 5) * 6 * (1 - (y - 320) / 140);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.stroke();
  }
  for (const f of ferries) drawFerry(g, f.x - cam * 0.3, 372, f.dir, reduced ? 0 : f.flash, t);
}

function drawFerry(g, x, y, dir, flash, t) {
  g.save();
  g.translate(x, y + Math.sin(t * 2) * 1.5);
  g.scale(dir, 1);
  g.fillStyle = "#1f6b3a";
  g.beginPath();
  g.moveTo(-90, 0);
  g.lineTo(90, 0);
  g.lineTo(78, 16);
  g.lineTo(-78, 16);
  g.closePath();
  g.fill();
  g.fillStyle = "#f2d27a";
  g.fillRect(-70, -22, 140, 22);
  g.fillStyle = "#1f6b3a";
  g.fillRect(-50, -36, 100, 14);
  g.fillStyle = "#3a3330";
  for (let i = 0; i < 9; i++) g.fillRect(-64 + i * 15, -16, 9, 8);
  g.fillStyle = "#f2d27a";
  g.fillRect(-8, -50, 16, 14);
  if (flash > 0) {
    g.strokeStyle = `rgba(255,255,255,${flash})`;
    g.lineWidth = 3;
    for (let r = 1; r <= 3; r++) {
      g.beginPath();
      g.arc(0, -50, r * 18 + (1 - flash) * 30, -2.4, -0.7);
      g.stroke();
    }
  }
  g.fillStyle = "rgba(255,255,255,0.6)";
  ell(g, -96, 14, 14, 3);
  g.fill();
  g.restore();
}

// Foreground (world space) --------------------------------------------------

export function drawPromenade(g, cam, W) {
  // Sandstone wall + railing.
  g.fillStyle = "#c58b57";
  g.fillRect(cam - 10, 425, W + 20, 18);
  g.fillStyle = "#3a2c2a";
  g.fillRect(cam - 10, 404, W + 20, 3);
  const s = Math.floor(cam / 40) * 40;
  for (let x = s; x < cam + W + 40; x += 40) g.fillRect(x, 404, 3, 22);
  const pg = g.createLinearGradient(0, 440, 0, H);
  pg.addColorStop(0, "#b79a7a");
  pg.addColorStop(1, "#8c6c55");
  g.fillStyle = pg;
  g.fillRect(cam - 10, 440, W + 20, H - 440);
  g.strokeStyle = "rgba(80,50,40,0.25)";
  g.lineWidth = 1;
  for (let x = Math.floor(cam / 60) * 60; x < cam + W + 60; x += 60) {
    g.beginPath();
    g.moveTo(x, 440);
    g.lineTo(x - 30, H);
    g.stroke();
  }
}

export function drawFig(g) {
  g.fillStyle = "#4a3326";
  g.beginPath();
  g.moveTo(110, GROUND);
  g.bezierCurveTo(130, 380, 100, 330, 140, 250);
  g.lineTo(170, 250);
  g.bezierCurveTo(150, 330, 190, 400, 190, GROUND);
  g.fill();
  g.fillRect(NEST.x0, NEST.y, NEST.x1 - NEST.x0, 9);
  g.fillStyle = "#2f4f2a";
  for (const [x, y, r] of [[60, 200, 70], [150, 160, 90], [240, 200, 70], [110, 120, 60], [200, 110, 60]]) {
    ell(g, x, y, r, r * 0.8);
    g.fill();
  }
  g.fillStyle = "#3d6633";
  for (const [x, y, r] of [[90, 180, 40], [180, 140, 50], [230, 190, 35]]) {
    ell(g, x, y, r, r * 0.7);
    g.fill();
  }
  // The nest.
  g.fillStyle = "#7a5634";
  ell(g, 150, NEST.y, 52, 12);
  g.fill();
  g.strokeStyle = "#5a3d22";
  g.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    g.beginPath();
    g.moveTo(102 + i * 10, NEST.y - 6);
    g.lineTo(110 + i * 10, NEST.y + 8);
    g.stroke();
  }
  g.fillStyle = "#fff";
  g.font = "bold 13px system-ui, sans-serif";
  g.textAlign = "center";
  g.fillText("NEST · BANK HERE", 150, NEST.y + 32);
}

export function drawLamp(g, x, top) {
  g.fillStyle = "#2b2b2b";
  g.fillRect(x - 3, top, 6, GROUND - top);
  g.fillRect(x - 12, top - 4, 24, 6);
  g.fillStyle = "#ffe9a8";
  ell(g, x, top - 12, 8, 10);
  g.fill();
}

export function drawBin(g, b, reduced) {
  g.save();
  g.translate(b.x, GROUND);
  if (b.tipped) g.rotate(-1.35);
  else if (!reduced) g.rotate(Math.sin(b.wobble * 30) * b.wobble * 0.6);
  g.fillStyle = "#2e6b3e";
  g.fillRect(-16, -50, 32, 50);
  g.fillStyle = "#c33";
  g.fillRect(-18, -56, 36, 8);
  g.fillStyle = "rgba(255,255,255,0.15)";
  g.fillRect(-12, -46, 5, 42);
  g.restore();
}

export const ITEMS = {
  chips: { name: "HOT CHIPS", value: 10 },
  scallop: { name: "POTATO SCALLOP", value: 15 },
  sanga: { name: "SANGA", value: 25 },
  snag: { name: "SNAG IN BREAD", value: 30 },
  pie: { name: "MEAT PIE", value: 40 },
};

export function drawItem(g, kind, x, y, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  switch (kind) {
    case "chips":
      g.fillStyle = "#e8c04a";
      for (let i = -2; i <= 2; i++) g.fillRect(i * 3 - 1, -10 - Math.abs(i) * 1.5, 3, 12);
      g.fillStyle = "#d33";
      g.beginPath();
      g.moveTo(-8, -3);
      g.lineTo(8, -3);
      g.lineTo(5, 7);
      g.lineTo(-5, 7);
      g.fill();
      break;
    case "scallop":
      g.fillStyle = "#d9a441";
      ell(g, 0, 0, 9, 6);
      g.fill();
      break;
    case "sanga":
      g.fillStyle = "#f3dfb0";
      g.beginPath();
      g.moveTo(-9, 6);
      g.lineTo(9, 6);
      g.lineTo(0, -8);
      g.fill();
      g.fillStyle = "#6bb24a";
      g.fillRect(-7, 2, 14, 2);
      break;
    case "snag":
      g.fillStyle = "#f0d8a0";
      ell(g, 0, 2, 11, 4);
      g.fill();
      g.fillStyle = "#8a3b23";
      ell(g, 0, -1, 10, 3);
      g.fill();
      g.fillStyle = "#c22";
      g.fillRect(-6, -4, 12, 1.5);
      break;
    case "pie":
      g.fillStyle = "#a8662c";
      ell(g, 0, 0, 10, 6);
      g.fill();
      g.fillStyle = "#c98a45";
      ell(g, 0, -2, 9, 4);
      g.fill();
      g.fillStyle = "#c22";
      ell(g, 2, -4, 3, 1.5);
      g.fill();
      break;
  }
  g.restore();
}

// People ---------------------------------------------------------------------

const SHIRTS = ["#3f7cc4", "#e05c4b", "#f0c23b", "#58a868", "#b061b8", "#f7f7f7", "#ff8c42"];
const SKIN = ["#f1c7a5", "#d9a47c", "#a86b47", "#6b4430", "#f5d6bb"];

export function drawTable(g, x) {
  g.fillStyle = "#555";
  g.fillRect(x - 2, 430, 4, GROUND - 430);
  g.fillRect(x - 14, GROUND - 3, 28, 3);
  g.fillStyle = "#e9e3d8";
  ell(g, x, 430, 30, 5);
  g.fill();
}

export function drawTourist(g, p, t, reduced) {
  const x = p.x, y = GROUND, d = p.side;
  g.save();
  g.translate(x, y);
  g.scale(d, 1);
  // Chair.
  g.fillStyle = "#6a6a6a";
  g.fillRect(-26, -48, 4, 48);
  g.fillRect(-26, -28, 26, 4);
  g.fillRect(-4, -28, 4, 28);
  // Legs and body (seated).
  g.fillStyle = "#334";
  g.fillRect(-18, -32, 26, 10);
  g.fillRect(2, -32, 8, 32);
  g.fillStyle = SHIRTS[p.look % SHIRTS.length];
  g.beginPath();
  g.moveTo(-22, -30);
  g.lineTo(-20, -78);
  g.lineTo(0, -80);
  g.lineTo(2, -30);
  g.fill();
  const skin = SKIN[p.look % SKIN.length];
  // Head.
  const hx = -8 + (p.state === "alert" ? 3 : 0);
  g.fillStyle = skin;
  ell(g, hx, -92, 11, 12);
  g.fill();
  g.fillStyle = p.look % 3 === 0 ? "#2a1d14" : p.look % 3 === 1 ? "#d8b36a" : "#5a3a22";
  g.beginPath();
  g.arc(hx, -95, 11, Math.PI, 0);
  g.fill();
  if (p.look % 2) {
    // Bucket hat.
    g.fillStyle = "#eee0b8";
    g.fillRect(hx - 15, -101, 30, 3);
    g.fillRect(hx - 9, -110, 18, 10);
  }
  g.fillStyle = "#111";
  if (p.state === "alert") {
    g.fillRect(hx + 2, -95, 4, 3);
    g.fillRect(hx + 1, -100, 7, 2);
  } else {
    g.fillRect(hx + 3, -94, 3, 2);
  }
  // Arm.
  g.strokeStyle = skin;
  g.lineWidth = 6;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(-8, -72);
  if (p.state === "selfie") {
    g.lineTo(-24, -96);
    g.lineTo(-30, -118);
    g.stroke();
    g.fillStyle = "#222";
    g.fillRect(-36, -132, 12, 18);
    if (!reduced && Math.sin(t * 9 + p.look) > 0.92) {
      g.fillStyle = "rgba(255,255,255,0.9)";
      ell(g, -30, -126, 12, 12);
      g.fill();
    }
  } else if (p.state === "alert") {
    const a = p.swat > 0 ? 1 - p.swat / 0.35 : 0;
    g.lineTo(6 + a * 26, -96 + a * 50);
    g.lineTo(18 + a * 34, -110 + a * 70);
    g.stroke();
    g.fillStyle = "#3a7bd5";
    ell(g, 18 + a * 34, -110 + a * 70, 5, 9, 0.4);
    g.fill();
  } else {
    const bob = Math.sin(t * 4 + p.look) * 6;
    g.lineTo(10, -60);
    g.lineTo(2, -84 + bob);
    g.stroke();
  }
  g.restore();
  if (p.food) drawItem(g, p.food, x + d * 30, 424);
  if (p.state === "alert") {
    g.fillStyle = "#ffe14a";
    g.font = "bold 20px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText("!", x - d * 8, -120 + y);
  }
}

export function drawRanger(g, r, t) {
  g.save();
  g.translate(r.x, GROUND);
  g.scale(r.face, 1);
  const w = Math.sin(r.step) * 10;
  g.strokeStyle = "#5b4a2f";
  g.lineWidth = 8;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, -60);
  g.lineTo(w, -2);
  g.moveTo(0, -60);
  g.lineTo(-w, -2);
  g.stroke();
  g.fillStyle = "#b5a36a";
  g.fillRect(-13, -118, 26, 60);
  g.fillStyle = "#2a5a3a";
  g.fillRect(-14, -96, 28, 6);
  g.fillStyle = "#d9a47c";
  ell(g, 0, -130, 11, 12);
  g.fill();
  g.fillStyle = "#6b5a32";
  g.fillRect(-20, -140, 40, 4);
  g.fillRect(-11, -152, 22, 13);
  // Net on a pole.
  const swing = r.windup > 0 ? -1.4 * (r.windup / 0.5) : r.swingT > 0 ? 0.9 : -0.3;
  g.save();
  g.translate(8, -100);
  g.rotate(swing);
  g.strokeStyle = "#8a6a3a";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(70, 0);
  g.stroke();
  g.strokeStyle = "rgba(230,230,230,0.8)";
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(88, 0, 18, 0, TAU);
  g.stroke();
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(80 + i * 4, -17);
    g.lineTo(84 + i * 4, 17);
    g.stroke();
  }
  g.restore();
  if (r.whistle > 0) {
    g.fillStyle = "#fff";
    g.font = "bold 16px system-ui, sans-serif";
    g.fillText("FWEEET!", 14, -150);
  }
  g.restore();
}

export function drawGull(g, b, t) {
  g.save();
  g.translate(b.x, b.y);
  g.scale(b.vx < 0 ? -1 : 1, 1);
  const f = Math.sin(t * 14 + b.seed) * 0.8;
  g.fillStyle = "#fafafa";
  ell(g, 0, 0, 16, 7);
  g.fill();
  ell(g, 13, -4, 6, 5);
  g.fill();
  g.fillStyle = "#d22";
  g.fillRect(18, -4, 7, 2);
  g.fillStyle = "#111";
  g.fillRect(14, -6, 2, 2);
  g.fillStyle = "#a9b1ba";
  for (const s of [1, -1]) {
    g.save();
    g.rotate(f * s * 0.3);
    g.beginPath();
    g.moveTo(-6, -2);
    g.lineTo(-24, -6 - f * 18 * s);
    g.lineTo(6, -2);
    g.fill();
    g.restore();
  }
  if (b.item) drawItem(g, b.item, 24, 4, 0.7);
  g.restore();
}

export function drawCockatoo(g, c, t) {
  g.save();
  g.translate(c.x, c.y);
  const sq = c.shout > 0 ? Math.sin(t * 40) * 2 : 0;
  g.fillStyle = "#f8f8f0";
  ell(g, 0, 0, 10, 16, 0.2);
  g.fill();
  ell(g, 3, -16 + sq, 8, 8);
  g.fill();
  g.fillStyle = "#ffd23a";
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(0 + i * 2, -22);
    g.lineTo(-8 + i * 3, -38 - (c.shout > 0 ? 6 : 0) + i * 2);
    g.lineTo(4 + i * 2, -22);
    g.fill();
  }
  g.fillStyle = "#333";
  ell(g, 10, -14 + sq, 3, 3);
  g.fill();
  g.fillRect(4, -18 + sq, 2, 2);
  g.restore();
}

// The ibis -------------------------------------------------------------------

const RAG = Array.from({ length: 22 }, (_, i) => 0.75 + ((i * 7919) % 13) / 30);

export function drawIbis(g, b, t, reduced) {
  g.save();
  g.translate(b.x, b.y);
  g.scale(b.face, 1);
  if (b.blink > 0) {
    const pulse = reduced ? 0 : Math.cos(t * TAU * Math.min(3, tuning.shieldPulseHz));
    g.globalAlpha = tuning.shieldOpacityRatio + tuning.shieldPulseDepthRatio * pulse;
  }
  const air = !b.ground;
  const ph = b.walk;
  const moving = Math.abs(b.vx) > tuning.walkThresholdPxPerSec && !air;
  const sway = moving ? Math.sin(ph * 2) * 2 : 0;
  const bob = moving ? Math.abs(Math.sin(ph)) * -3 : 0;

  // Legs: hip -> backward-bending ankle -> foot.
  g.strokeStyle = "#2b2626";
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = 3;
  for (const s of [0, Math.PI]) {
    let fx, fy, kx, ky;
    if (air) {
      fx = -18 - (s ? 6 : 0);
      fy = -26;
      kx = -6;
      ky = -22;
    } else {
      const p = ph + s;
      fx = moving ? Math.sin(p) * 12 : s ? -6 : 6;
      fy = moving ? -Math.max(0, Math.cos(p)) * 7 : 0;
      kx = fx * 0.4 - 4;
      ky = -18 + fy * 0.5;
    }
    g.beginPath();
    g.moveTo(-2, -36 + bob);
    g.lineTo(kx, ky);
    g.lineTo(fx, fy);
    g.lineTo(fx + 8, fy);
    g.moveTo(fx, fy);
    g.lineTo(fx - 5, fy + 1);
    g.stroke();
  }

  g.translate(sway, bob);
  const tuck = b.tuck;
  // Scraggly black tail plumes.
  g.strokeStyle = "#1d1a1c";
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(-18, -46);
    g.quadraticCurveTo(-34, -44 + i * 2, -40 - (i % 3) * 3, -32 + i * 2 + Math.sin(t * 3 + i) * 1.5);
    g.stroke();
  }
  // Body: ragged white oval with grubby shading.
  g.beginPath();
  for (let i = 0; i < RAG.length; i++) {
    const a = (i / RAG.length) * TAU;
    const r = i % 2 ? 1 : RAG[i];
    const x = -4 + Math.cos(a) * 25 * (i % 2 ? 1 : 0.96 + RAG[i] * 0.05);
    const y = -48 + Math.sin(a) * 16 * r;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
  const bg = g.createLinearGradient(0, -64, 0, -32);
  bg.addColorStop(0, "#fbf9f2");
  bg.addColorStop(1, "#cfc8b8");
  g.fillStyle = bg;
  g.fill();
  g.fillStyle = "rgba(170,140,70,0.35)";
  ell(g, -8, -38, 9, 4);
  g.fill();
  ell(g, 8, -40, 5, 3);
  g.fill();

  // Wing.
  g.save();
  g.translate(4, -54);
  let wa = 0;
  if (air) wa = b.glide ? -0.4 + Math.sin(t * 5) * 0.08 : Math.sin(b.flapT * 22) * 1.1 - 0.4;
  g.rotate(wa);
  g.fillStyle = "#f3efe4";
  g.beginPath();
  g.moveTo(4, 0);
  if (air) {
    g.quadraticCurveTo(-10, -30, -42, -22);
    g.lineTo(-34, -12);
    g.lineTo(-40, -6);
    g.quadraticCurveTo(-20, 6, 4, 0);
  } else {
    g.quadraticCurveTo(-8, -4, -30, 4);
    g.quadraticCurveTo(-10, 14, 6, 8);
  }
  g.fill();
  g.fillStyle = "#151313";
  g.beginPath();
  if (air) {
    g.moveTo(-28, -24);
    g.lineTo(-44, -22);
    g.lineTo(-36, -12);
    g.lineTo(-42, -6);
    g.lineTo(-28, -8);
  } else {
    g.moveTo(-18, 2);
    g.lineTo(-34, 6);
    g.lineTo(-20, 10);
  }
  g.fill();
  g.restore();

  // Neck and head. Peck lunges forward and down; tuck curls the head back.
  const pk = b.peckT > 0 ? Math.sin((1 - b.peckT / tuning.peckSec) * Math.PI) : 0;
  const nod = moving ? Math.sin(ph * 2) * 4 : Math.sin(t * 1.7) * 1.5;
  let hx = 22 + nod + pk * 22, hy = -80 + pk * 30;
  if (tuck) (hx = -2), (hy = -58);
  g.strokeStyle = "#ebe6da";
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(12, -54);
  g.quadraticCurveTo(tuck ? 10 : 22 + pk * 6, -62, (12 + hx) / 2 + 2, (hy - 56) / 2 + 2);
  g.stroke();
  g.strokeStyle = "#1b1718";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo((12 + hx) / 2 + 2, (hy - 56) / 2 + 2);
  g.lineTo(hx, hy);
  g.stroke();
  g.fillStyle = "#1b1718";
  ell(g, hx, hy, 7, 6.5);
  g.fill();
  g.fillStyle = b.stun > 0 ? "#fff" : "#7a2a2a";
  ell(g, hx + 2, hy - 2, 1.8, 1.8);
  g.fill();
  // Long decurved beak.
  const ba = tuck ? 2.2 : 0.15 + pk * 0.9;
  g.save();
  g.translate(hx + 5, hy + 1);
  g.rotate(ba);
  g.fillStyle = "#1b1718";
  g.beginPath();
  g.moveTo(0, -3);
  g.quadraticCurveTo(22, -4, 38, 12);
  g.quadraticCurveTo(20, 2, 0, 3);
  g.fill();
  b.carry.forEach((k, i) => drawItem(g, k, 34 - i * 6, 14 - i * 3, 0.75));
  g.restore();
  if (b.stun > 0) {
    g.fillStyle = "#ffe14a";
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * TAU) / 3;
      g.fillText("★", hx + Math.cos(a) * 14 - 4, hy - 16 + Math.sin(a) * 4);
    }
  }
  g.restore();
}
