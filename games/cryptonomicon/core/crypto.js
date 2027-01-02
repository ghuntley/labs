// The ciphers themselves. Historical and toy systems only.
export const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const num = c => c.charCodeAt(0) - 65;
export const chr = n => A[((n % 26) + 26) % 26];
export const isL = c => c >= 'A' && c <= 'Z';
export const letters = s => s.toUpperCase().replace(/[^A-Z]/g, '');
export const mapL = (s, f) => { let i = 0, o = ''; for (const c of s) o += isL(c) ? f(c, i++) : c; return o; };

export const shift = (s, k) => mapL(s, c => chr(num(c) + k));
export const vigenere = (s, key, dir = 1) => mapL(s, (c, i) => chr(num(c) + dir * num(key[i % key.length])));
// one-time pad as the book does it: A=1 ... Z=26, modulo 26
export const padAdd = (p, k) => chr(num(p) + num(k) + 1);
export const padSub = (c, k) => chr(num(c) - num(k) - 1);

export const FREQ = 'ETAOINSHRDLCUMWFGYPBVKJXQZ';
export function frequencies(s) {
  const f = {}; for (const c of letters(s)) f[c] = (f[c] || 0) + 1;
  return Object.entries(f).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}
export function substKey(r) {
  for (;;) { const k = r.shuffle([...A]).join(''); if ([...k].every((c, i) => c !== A[i])) return k; }
}
export const subst = (s, key) => mapL(s, c => key[num(c)]);

// ---------------------------------------------------------------- Enigma I
const ROTORS = [['EKMFLGDQVZNTOWYHXUSPAIBRCJ', 'Q'], ['AJDKSIRUXBLHWTMCQGZNPYFVOE', 'E'], ['BDFHJLCPRTXVZNYEIWGAKMUSQO', 'V']];
const REFL = 'YRUHQSLDPXNGOKMIEBFZCWVJAT';
export function enigma(text, pos) {
  const p = [...pos];
  const thru = (i, c, dir) => { const w = ROTORS[i][0], x = (c + p[i] + 26) % 26; return ((dir > 0 ? num(w[x]) : w.indexOf(A[x])) - p[i] + 26) % 26; };
  return mapL(text, ch => {
    if (p[1] === num(ROTORS[1][1])) { p[1] = (p[1] + 1) % 26; p[0] = (p[0] + 1) % 26; } else if (p[2] === num(ROTORS[2][1])) p[1] = (p[1] + 1) % 26;
    p[2] = (p[2] + 1) % 26;
    let c = num(ch);
    c = thru(2, c, 1); c = thru(1, c, 1); c = thru(0, c, 1); c = num(REFL[c]); c = thru(0, c, -1); c = thru(1, c, -1); c = thru(2, c, -1);
    return A[c];
  });
}

// ---------------------------------------------------------------- Morse and Baudot
export const MORSE = Object.fromEntries('A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--..'.split(' ').map(s => [s[0], s.slice(1)]));
export const UNMORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
// ITA2 letters, bit 1 first
export const BAUDOT = { A: '11000', B: '10011', C: '01110', D: '10010', E: '10000', F: '10110', G: '01011', H: '00101', I: '01100', J: '11010', K: '11110', L: '01001', M: '00111', N: '00110', O: '00011', P: '01101', Q: '11101', R: '01010', S: '10100', T: '00001', U: '11100', V: '01111', W: '11001', X: '10111', Y: '10101', Z: '10001' };

// ---------------------------------------------------------------- Solitaire (Pontifex)
// Cards 1..52, joker A = 53, joker B = 54.
export const JA = 53, JB = 54;
export const freshDeck = () => Array.from({ length: 54 }, (_, i) => i + 1);
export const cardVal = c => Math.min(c, 53);
export const cardName = c => (c === JA ? 'A★' : c === JB ? 'B★' : ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][(c - 1) % 13] + '♣♦♥♠'[Math.floor((c - 1) / 13)]);
function moveDown(d, card, n) {
  for (let k = 0; k < n; k++) { const i = d.indexOf(card); if (i === 53) { d.pop(); d.splice(1, 0, card); } else { d[i] = d[i + 1]; d[i + 1] = card; } }
  return d;
}
export const SOL = {
  a: d => moveDown([...d], JA, 1),
  b: d => moveDown([...d], JB, 2),
  triple(d) { const i = d.indexOf(JA), j = d.indexOf(JB), x = Math.min(i, j), y = Math.max(i, j); return [...d.slice(y + 1), ...d.slice(x, y + 1), ...d.slice(0, x)]; },
  count(d, n = cardVal(d[53])) { return [...d.slice(n, 53), ...d.slice(0, n), d[53]]; },
  out(d) { const c = d[cardVal(d[0])]; return c > 52 ? 0 : ((c - 1) % 26) + 1; },
};
export const SOL_STEPS = ['a', 'b', 'triple', 'count'];
export function solNext(d) {
  for (;;) { for (const s of SOL_STEPS) d = SOL[s](d); const o = SOL.out(d); if (o) return { d, o }; }
}
export function solKey(pass) {
  let d = freshDeck();
  for (const c of letters(pass)) { for (const s of SOL_STEPS) d = SOL[s](d); d = SOL.count(d, num(c) + 1); }
  return d;
}
export function solStream(d, n) { let s = ''; for (let i = 0; i < n; i++) { const r = solNext(d); d = r.d; s += chr(r.o - 1); } return s; }

// ---------------------------------------------------------------- small number theory
export const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export const lcm = (a, b) => a / gcd(a, b) * b;
export const isPrime = n => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
// digits of zeta(s) by direct summation, enough for a puzzle
export function zetaDigits(s, n = 12) {
  const N = 2000; let z = 0; for (let k = 1; k < N; k++) z += 1 / k ** s;
  z += 1 / ((s - 1) * N ** (s - 1)) + 0.5 / N ** s;
  return z.toFixed(n).replace('.', '').slice(0, n);
}
