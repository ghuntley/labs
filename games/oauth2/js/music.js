// A pocket jazz combo. Each song renders as two seamless stereo stems:
// the rhythm section, and a lift layer that fades in when things heat up.
import { I, RATE } from './synth.js';
import { rng } from './util.js';

const CH = { maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], m7b5: [0, 3, 6, 10], m9: [0, 3, 10, 14], maj9: [0, 4, 11, 14], 9: [0, 4, 10, 14], 13: [0, 4, 10, 21] };
const c = (r, q) => ({ r, q: CH[q] });

// Melodies: [step, midi, len] in eighths over the form; written per song.
export const SONGS = [
  { name: 'Lobby Bossa', bpm: 112, swing: 0, style: 'bossa', lead: 'whistle', comp: 'keys',
    form: [c(53, 'maj7'), c(53, 'maj7'), c(55, '9'), c(55, '9'), c(55, 'm7'), c(48, '9'), c(53, 'maj7'), c(48, '7'), c(57, 'm7'), c(50, '7'), c(55, 'm7'), c(48, '9'), c(57, 'm7'), c(50, 'm7'), c(55, 'm7'), c(48, '7')],
    mel: '0:76:3 3:74:1 4:72:2 6:69:2 10:72:2 12:76:4 16:77:3 19:76:1 20:74:2 22:71:4 28:74:2 30:76:2 32:77:3 35:74:1 36:70:4 40:76:3 43:74:1 44:70:2 46:67:2 48:69:6 58:72:2 60:74:2 62:76:2 64:79:3 67:76:1 68:72:4 72:78:3 75:76:1 76:74:2 78:72:2 80:74:4 84:70:2 86:74:2 88:76:6 96:76:2 98:79:2 100:81:4 104:77:3 107:76:1 108:74:4 112:70:2 114:74:2 116:77:3 120:76:4 124:72:2' },
  { name: 'Promenade Swing', bpm: 138, swing: 0.16, style: 'swing', lead: 'reed', comp: 'keys',
    form: [c(48, '6'), c(57, '7'), c(50, 'm7'), c(55, '7'), c(52, 'm7'), c(57, '7'), c(50, 'm7'), c(55, '7'), c(53, 'maj7'), c(53, 'm6'), c(52, 'm7'), c(57, '7'), c(50, 'm7'), c(55, '7'), c(48, '6'), c(55, '7')],
    mel: '0:67:1 1:72:1 2:76:2 4:79:3 7:76:1 8:73:2 10:76:2 12:79:2 16:77:1 17:76:1 18:74:2 20:69:3 23:71:1 24:74:4 28:71:2 30:67:2 32:71:2 34:74:2 36:79:3 39:78:1 40:76:2 42:73:2 44:69:4 48:72:1 49:74:1 50:77:2 52:81:3 55:79:1 56:77:2 58:74:2 60:71:4 64:81:3 67:79:1 68:77:2 70:76:2 72:80:3 75:79:1 76:77:2 78:74:2 80:79:3 83:76:1 84:74:2 86:71:2 88:73:4 92:76:2 94:79:2 96:77:2 98:76:2 100:74:2 102:72:2 104:71:2 106:74:2 108:77:2 110:74:2 112:72:6 122:67:1 123:69:1 124:71:2' },
  { name: 'Velvet Rope', bpm: 104, swing: 0.14, style: 'sneak', lead: 'vibe', comp: 'pluck',
    form: [c(57, 'm6'), c(57, 'm6'), c(50, 'm7'), c(52, '7'), c(57, 'm6'), c(57, 'm6'), c(53, 'maj7'), c(52, '7'), c(50, 'm9'), c(55, '9'), c(48, 'maj7'), c(53, 'maj7'), c(59, 'm7b5'), c(52, '7'), c(57, 'm6'), c(52, '7')],
    mel: '0:69:1 2:72:1 3:76:1 6:75:1 7:76:2 11:72:1 12:69:2 16:74:1 18:77:1 19:81:1 22:80:1 23:81:1 24:80:2 27:76:1 28:74:2 30:71:2 32:69:1 34:72:1 35:76:1 38:76:1 39:78:3 43:76:1 44:72:3 48:77:2 50:76:1 51:72:2 54:69:2 56:68:3 59:71:1 60:76:4 64:77:3 67:76:1 68:74:2 70:77:2 72:81:3 75:79:1 76:77:4 80:76:3 83:74:1 84:71:2 86:72:2 88:76:6 96:74:2 98:77:2 100:81:3 103:80:1 104:80:2 106:77:2 108:76:2 110:74:2 112:72:2 114:71:1 115:69:4 124:68:2 126:71:2' },
  { name: 'Grand Rush', bpm: 150, swing: 0.08, style: 'drive', lead: 'brass', comp: 'keys',
    form: [c(50, 'm7'), c(50, 'm7'), c(55, '9'), c(55, '9'), c(46, 'maj7'), c(48, '9'), c(53, 'maj7'), c(57, '7'), c(50, 'm7'), c(50, 'm7'), c(55, '9'), c(55, '9'), c(46, 'maj7'), c(48, '9'), c(57, 'm7'), c(57, '7')],
    mel: '0:74:2 2:77:1 3:81:2 5:79:1 6:77:2 8:74:1 10:72:1 11:74:3 16:71:2 18:74:1 19:77:2 21:76:1 22:74:2 24:79:1 26:77:1 27:76:3 32:74:3 35:77:3 38:81:2 40:79:3 43:76:3 46:72:2 48:77:2 50:76:2 52:72:4 56:73:2 58:76:2 60:79:2 62:76:2 64:86:2 66:84:1 67:81:2 69:79:1 70:81:2 74:77:1 75:81:3 80:83:2 82:81:1 83:79:2 85:77:1 86:79:2 90:74:1 91:77:3 96:82:3 99:81:3 102:77:2 104:79:3 107:76:3 110:79:2 112:81:6 120:79:2 122:76:2 124:73:2 126:76:2' },
];

export function renderSong(idx, { bars } = {}) {
  const S = SONGS[idx], r = rng(idx * 101 + 7);
  const nb = bars ?? S.form.length, e8 = 60 / S.bpm / 2, len = nb * 8 * e8;
  const N = Math.round(len * RATE), tail = Math.round(2.5 * RATE);
  const mk = () => [new Float32Array(N + tail), new Float32Array(N + tail), new Float32Array(N + tail)];
  const A = mk(), B = mk(); // left-ish, centre, right-ish buses
  const at = s => { const i = Math.floor(s), fr = s - i; return (i + fr + (i % 2 ? S.swing : 0)) * e8; };
  const mel = S.mel.split(' ').map(x => x.split(':').map(Number));

  for (let b = 0; b < nb; b++) {
    const ch = S.form[b % S.form.length], nx = S.form[(b + 1) % S.form.length], s0 = b * 8;
    let root = ch.r; while (root > 47) root -= 12; while (root < 38) root += 12;
    let nroot = nx.r; while (nroot > 47) nroot -= 12; while (nroot < 38) nroot += 12;
    const voic = ch.q.map(q => { let m = ch.r + q; while (m < 55) m += 12; while (m > 70) m -= 12; return m; }).sort((x, y) => x - y);
    const comp = (s, d, v = 0.11) => voic.forEach((m, i) => I[S.comp](A[i % 2 ? 0 : 2], at(s0 + s) + i * 0.006, m, v, d * e8 + 0.15));
    const bass = (s, m, d, v = 0.42) => I.bass(A[1], at(s0 + s), m, v, d * e8);
    const fifth = root + 7 > 52 ? root - 5 : root + 7;
    switch (S.style) {
      case 'bossa':
        bass(0, root, 3); bass(3, fifth, 1, 0.3); bass(4, fifth, 3); bass(7, root, 1, 0.3);
        (b % 2 ? [2, 4, 7] : [0, 3, 6]).forEach(s => comp(s, 1.6));
        I.kick(A[1], at(s0), 0.32); I.kick(A[1], at(s0 + 4), 0.28);
        (b % 2 ? [2, 4] : [0, 3, 6]).forEach(s => I.rim(A[2], at(s0 + s), 0.09));
        for (let s = 0; s < 8; s++) I.shaker(A[0], at(s0 + s), s % 2 ? 0.05 : 0.08, s + b);
        for (let s = 0; s < 8; s++) I.pluck(B[s % 2 ? 0 : 2], at(s0 + s), voic[[0, 2, 1, 3, 2, 1, 3, 2][s]] + 12, 0.1, 0.25);
        I.clap(B[1], at(s0 + 2), 0.12); I.clap(B[1], at(s0 + 6), 0.12);
        break;
      case 'swing': {
        const walk = [root, root + ch.q[1], root + 7 > 54 ? root - 5 : root + 7, nroot + (r() < 0.5 ? 1 : -1)];
        walk.forEach((m, i) => bass(i * 2, m, 1.9));
        (b % 2 ? [[0, 1.5], [3, 1.5]] : [[1, 1], [4, 2]]).forEach(([s, d]) => comp(s, d, 0.1));
        [0, 2, 3, 4, 6, 7].forEach(s => I.hat(A[2], at(s0 + s), s % 4 === 2 ? 0.09 : 0.06, 0.12, s));
        I.brush(A[0], at(s0 + 2), 0.16, 0.2, b); I.brush(A[0], at(s0 + 6), 0.16, 0.2, b + 40);
        I.kick(A[1], at(s0), 0.22); I.kick(A[1], at(s0 + 4), 0.18);
        I.kick(B[1], at(s0), 0.4); I.kick(B[1], at(s0 + 4), 0.4); I.snare(B[1], at(s0 + 2), 0.2, b); I.snare(B[1], at(s0 + 6), 0.22, b + 9);
        if (b % 4 === 3) [5, 7].forEach(s => I.snare(B[1], at(s0 + s), 0.16, s));
        (b % 2 ? [3, 6] : [0, 3]).forEach((s, i) => voic.slice(1).forEach(m => I.brass(B[i ? 2 : 0], at(s0 + s), m, 0.05, 0.22)));
        break;
      }
      case 'sneak':
        bass(0, root, 1.2, 0.5); bass(3, root, 0.8, 0.35); bass(4, fifth, 1.2, 0.42); bass(6, root + ch.q[1] + 12 > 60 ? root + ch.q[1] : root + ch.q[1] + 12, 0.8, 0.3); if (b % 2) bass(7, nroot - 1, 0.8, 0.3);
        [1, 4].forEach(s => comp(s + (b % 2), 1, 0.13));
        I.clap(A[0], at(s0 + 2), 0.1); I.clap(A[0], at(s0 + 6), 0.1);
        for (let s = 0; s < 8; s += 1) if (s % 2 || s === 4) I.hat(A[2], at(s0 + s), 0.05, 0.04, s + b);
        voic.slice(0, 3).forEach(m => I.pad(A[1], at(s0), m, 0.035, 8 * e8 + 0.3));
        I.kick(B[1], at(s0), 0.5); I.kick(B[1], at(s0 + 3), 0.35); I.kick(B[1], at(s0 + 4), 0.4); I.snare(B[1], at(s0 + 2), 0.22, b); I.snare(B[1], at(s0 + 6), 0.22, b + 3);
        for (let s = 0; s < 16; s++) I.hat(B[s % 2], at(s0) + s * e8 / 2, 0.05, 0.03, s);
        break;
      case 'drive':
        [0, 1.5, 3, 4, 5.5, 7].forEach((s, i) => bass(s, i === 2 || i === 4 ? root + 12 : i === 5 ? fifth : root, 1.2, 0.4));
        [0, 3, 6].forEach(s => comp(s, 1.2, 0.1)); if (b % 2) comp(7, 0.8, 0.08);
        for (let s = 0; s < 8; s += 2) I.kick(A[1], at(s0 + s), 0.42);
        I.clap(A[1], at(s0 + 2), 0.2); I.clap(A[1], at(s0 + 6), 0.2);
        for (let s = 1; s < 8; s += 2) I.hat(A[2], at(s0 + s), 0.09, 0.09, s + b);
        for (let s = 0; s < 16; s++) I.shaker(A[0], at(s0) + (s * e8) / 2, 0.035, s);
        for (let s = 0; s < 16; s++) I.pluck(B[s % 2 ? 0 : 2], at(s0) + (s * e8) / 2, voic[[0, 1, 2, 3, 2, 1, 2, 3][s % 8]] + 12, 0.075, 0.16);
        I.snare(B[1], at(s0 + 2), 0.2, b); I.snare(B[1], at(s0 + 6), 0.2, b + 5);
        if (b % 4 === 3) [4, 5, 6, 6.5, 7, 7.5].forEach((s, i) => I.snare(B[1], at(s0 + s), 0.1 + i * 0.03, i));
        if (b % 2 === 0) voic.forEach(m => I.brass(B[0], at(s0), m + 12, 0.03, 0.5));
        break;
    }
  }
  const lv = { whistle: 0.13, reed: 0.13, vibe: 0.26, brass: 0.12 }[S.lead];
  for (const [s, m, d] of mel) {
    if (s >= nb * 8) continue;
    const dur = S.lead === 'vibe' ? Math.max(0.7, d * e8 * 1.5) : d * e8 * 0.95 + 0.05;
    I[S.lead](A[1], at(s), m, lv, dur);
    // the lift layer doubles the tune
    if (S.lead === 'brass') I.vibe(B[2], at(s), m + 12, 0.07, 0.4);
    else I.marimba(B[0], at(s), m + 12, 0.13, 0.3);
  }
  const mixdown = (buses, peak) => {
    const L = new Float32Array(N), R = new Float32Array(N);
    const g = [[0.9, 0.35], [0.7, 0.7], [0.35, 0.9]];
    // fold the tail over the head so the loop is seamless; add a little room
    const d1 = Math.round(e8 * 1.5 * RATE), d2 = Math.round(e8 * 0.75 * RATE);
    for (let k = 0; k < 3; k++) { const s = buses[k]; for (let i = 0; i < N + tail; i++) { const j = i % N; L[j] += s[i] * g[k][0]; R[j] += s[i] * g[k][1]; } }
    const wl = new Float32Array(N), wr = new Float32Array(N);
    let lp1 = 0, lp2 = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {
      const a = (i - d1 + N) % N, b = (i - d2 + N) % N;
      lp1 += ((R[a] + wr[a] * 0.3) - lp1) * 0.25; lp2 += ((L[b] + wl[b] * 0.3) - lp2) * 0.25;
      wl[i] = lp1; wr[i] = lp2;
    }
    let m = 1e-6;
    for (let i = 0; i < N; i++) { L[i] += wl[i] * 0.22; R[i] += wr[i] * 0.18; m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); }
    return { L, R, m, peak };
  };
  const a = mixdown(A, 0.7), b = mixdown(B, 0.62);
  const norm = ({ L, R, m, peak }) => { const k = peak / m; for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * k * 1.1) / 1.1 * 1.05; R[i] = Math.tanh(R[i] * k * 1.1) / 1.1 * 1.05; } return [L, R]; };
  return { base: norm(a), lift: norm(b), bar: e8 * 8, len };
}
