// The pose vector every clip writes. Lengths are in limb lengths, angles in radians, sides mirrored
// so that +x always points away from the body for hands and feet.
const CH = [];
const DEF = [];
const def = (names, vals) => names.split(' ').forEach((n, i) => { CH.push(n); DEF.push(vals[i] ?? 0); });
// body: whole-figure offset (leg lengths) and rotation about the hips; hips offset and rotation
def('gx gy gz grx gry grz', [0, 0, 0, 0, 0, 0]);
def('hx hy hz hrx hry hrz', [0, 0, 0, 0, 0, 0]);
// spine (x fwd bend, y twist to the left, z lean to the right... see solver), chest, head
def('sx sy sz cx cy cz nx ny nz', [0, 0, 0, 0, 0, 0, 0, 0, 0]);
def('shrugL shrugR fwdL fwdR', [0, 0, 0, 0]);
for (const s of 'LR') {
  // hand target from the shoulder in arm lengths; pole; wrist bend/twist/dev; curl, spread(point), thumb; space blend to body
  def(`ax${s} ay${s} az${s} ex${s} ey${s} ez${s} wb${s} wt${s} wd${s} cu${s} pt${s} th${s} aw${s}`, [0.16, -0.93, 0.06, 0.35, -0.1, -1, 0.1, 0, 0, 0.35, 0, 0.2, 0]);
}
for (const s of 'LR') {
  // foot target offset from rest in leg lengths (x outward), pitch (toes down +), yaw (toes out +), roll, knee out, ground lock
  def(`fx${s} fy${s} fz${s} fp${s} fw${s} fr${s} kn${s}`, [0.02, 0, 0, 0, 0.12, 0, 0.15]);
}
// extras: jaw, eyes closed, look weight, breath, tail raise/wag, ear perk, wing open/flap, ground contact, squash, free legs (feet relative to hips)
def('jaw shut look tailUp wag ear wing flap plant sq air glow tongue spin pivY seatK', [0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
// quadruped channels (ignored by bipeds). qRaw=1 turns off reinterpretation of the biped channels.
def('gaitW qRaw qRear qY qZ qX qPitch qRoll qArch qBend qChest qNeck qNeckY qHead qTilt qAir qLie qSit qTuck qStamp qPawL qPawR', []);
for (const s of 'LR') def(`qFx${s} qFy${s} qFz${s} qBx${s} qBy${s} qBz${s}`, []);

export const N = CH.length;
export const C = Object.fromEntries(CH.map((n, i) => [n, i]));
export const NAMES = CH;
export const SIDE = { L: {}, R: {} };
for (const n of CH) { const s = n[n.length - 1]; if ((s === 'L' || s === 'R') && C[n.slice(0, -1) + (s === 'L' ? 'R' : 'L')] !== undefined) SIDE[s][n.slice(0, -1)] = C[n]; }
// channels belonging to the upper body
export const UPPER = new Uint8Array(N);
CH.forEach((n, i) => { if (/^(s[xyz]|c[xyz]|n[xyz]|shrug|fwd|[ae][xyz][LR]|w[btd][LR]|cu|pt|th[LR]|aw|jaw|shut|look|ear|glow|tongue|qNeck|qHead|qTilt|qPaw|qChest)/.test(n)) UPPER[i] = 1; });
// upper-body mask for creatures: neck, head, front legs and a share of the torso
export const UPPERQ = new Float32Array(N);
CH.forEach((n, i) => { UPPERQ[i] = UPPER[i] || /^(qF|qStamp|wing|flap|wag|tailUp)/.test(n) ? 1 : /^(qPitch|qZ|qRear|qBend|qArch|qChest|hx|hz|hy|hrx|qRaw)/.test(n) ? 0.6 : 0; });
export const ARM = { L: new Uint8Array(N), R: new Uint8Array(N) };
for (const s of 'LR') for (const k of ['ax', 'ay', 'az', 'ex', 'ey', 'ez', 'wb', 'wt', 'wd', 'cu', 'pt', 'th', 'aw', 'shrug', 'fwd']) ARM[s][C[k + s]] = 1;

export const newPose = () => Float32Array.from(DEF);
export const resetPose = P => { P.set(DEF); return P; };
export function blend(out, A, B, t) { if (t <= 0) { if (out !== A) out.set(A); return out; } if (t >= 1) { if (out !== B) out.set(B); return out; } for (let i = 0; i < N; i++) out[i] = A[i] + (B[i] - A[i]) * t; return out; }
export function blendMask(out, B, t, mask) { if (t <= 0) return out; for (let i = 0; i < N; i++) if (mask[i]) out[i] += (B[i] - out[i]) * t * mask[i]; return out; }

// ---- writing helpers. Angles: +x bends forward / looks down, +y turns toward the figure's left, +z tilts toward its right.
export const set = (P, o) => { for (const k in o) P[C[k]] = o[k]; return P; };
export function hips(P, x = 0, y = 0, z = 0) { P[C.hx] = x; P[C.hy] = y; P[C.hz] = z; }
export function hipR(P, x = 0, y = 0, z = 0) { P[C.hrx] = x; P[C.hry] = y; P[C.hrz] = z; }
export function spine(P, x = 0, y = 0, z = 0) { P[C.sx] = x; P[C.sy] = y; P[C.sz] = z; }
export function chest(P, x = 0, y = 0, z = 0) { P[C.cx] = x; P[C.cy] = y; P[C.cz] = z; }
export function head(P, x = 0, y = 0, z = 0) { P[C.nx] = x; P[C.ny] = y; P[C.nz] = z; }
export function body(P, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { P[C.gx] = x; P[C.gy] = y; P[C.gz] = z; P[C.grx] = rx; P[C.gry] = ry; P[C.grz] = rz; }
export function arm(P, s, x, y, z) { const S = SIDE[s]; P[S.ax] = x; P[S.ay] = y; P[S.az] = z; return P; }
export function pole(P, s, x, y, z) { const S = SIDE[s]; P[S.ex] = x; P[S.ey] = y; P[S.ez] = z; return P; }
export function wrist(P, s, b = 0, t = 0, d = 0) { const S = SIDE[s]; P[S.wb] = b; P[S.wt] = t; P[S.wd] = d; return P; }
export function grip(P, s, cu, pt = 0, th = cu * 0.7) { const S = SIDE[s]; P[S.cu] = cu; P[S.pt] = pt; P[S.th] = th; return P; }
export function foot(P, s, x, y, z, pitch = 0, yaw) { const S = SIDE[s]; P[S.fx] = x; P[S.fy] = y; P[S.fz] = z; P[S.fp] = pitch; if (yaw !== undefined) P[S.fw] = yaw; return P; }
export function arms(P, x, y, z) { arm(P, 'L', x, y, z); arm(P, 'R', x, y, z); return P; }
export function poles(P, x, y, z) { pole(P, 'L', x, y, z); pole(P, 'R', x, y, z); return P; }
export function grips(P, cu, pt = 0, th) { grip(P, 'L', cu, pt, th); grip(P, 'R', cu, pt, th); return P; }
export function wrists(P, b, t = 0, d = 0) { wrist(P, 'L', b, t, d); wrist(P, 'R', b, t, d); return P; }
export function feet(P, x, y, z, pitch = 0, yaw) { foot(P, 'L', x, y, z, pitch, yaw); foot(P, 'R', x, y, z, pitch, yaw); return P; }
export function shrug(P, v, f = 0) { P[C.shrugL] = P[C.shrugR] = v; P[C.fwdL] = P[C.fwdR] = f; }
// hand anchored in body space: aw=1 means the target ignores... (reserved) ; `reach` mixes toward an absolute frame
export const other = s => (s === 'L' ? 'R' : 'L');

// Mirror a pose left<->right in place-safe fashion.
const SWAP = [], NEG = ['gx', 'gry', 'grz', 'hx', 'hry', 'hrz', 'sy', 'sz', 'cy', 'cz', 'ny', 'nz', 'spin', 'qX', 'qRoll', 'qBend', 'qNeckY', 'qTilt'].map(n => C[n]);
for (const k in SIDE.L) SWAP.push([SIDE.L[k], SIDE.R[k]]);
export function mirror(P) { for (const [a, b] of SWAP) { const t = P[a]; P[a] = P[b]; P[b] = t; } for (const i of NEG) P[i] = -P[i]; return P; }
// Channels that may accumulate whole turns; blending takes the short way round.
export const TURNS = ['grx', 'gry', 'grz', 'spin', 'qPitch'].map(n => C[n]);
export function unwind(A, ref) { for (const i of TURNS) { const d = A[i] - ref[i]; if (d > 3.5 || d < -3.5) A[i] -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; } }
