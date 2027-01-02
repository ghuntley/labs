// Shorthand for writing chapters. Everything returned is plain data for the director.
const L = c => (c == null ? [] : Array.isArray(c) ? c : [c]);

// ---- beats
export const cut = (...cmds) => ({ k: 'cut', cmds: cmds.flat() });
export const run = (...cmds) => ({ k: 'do', cmds: cmds.flat() });
export const talk = (g, o = {}) => ({ k: 'cut', cmds: [{ say: g, ...o }] });
export const go = (at, goal, o) => ({ k: 'go', at, goal, ...o });
// items: [at, label, cmds, opts]
const item = it => (Array.isArray(it) ? { at: it[0], label: it[1], cmds: L(it[2]), ...(it[3] || {}) } : { ...it, cmds: L(it.cmds) });
export const find = (goal, items, o) => ({ k: 'find', goal, items: items.map(item), ...o });
export const use = (at, label, goal, cmds, o) => ({ k: 'find', goal: goal || label, items: [item([at, label, cmds, o?.item])], ...o });
export const choose = (q, opts, o) => ({ k: 'choose', q, opts: opts.map(([text, cmds, flag, x]) => ({ text, cmds: L(cmds), flag, ...(x || {}) })), ...o });
export const tune = (at, goal, o) => ({ k: 'tune', at, goal, ...o });
export const shape = (goal, targets, o) => ({ k: 'shape', goal, targets, ...o });
export const oppose = (goal, fronts, o) => ({ k: 'oppose', goal, fronts, ...o });
export const fight = (goal, foes, o) => ({ k: 'fight', goal, foes, ...o });
export const sneak = (at, goal, o) => ({ k: 'sneak', at, goal, ...o });
export const chase = (at, goal, o) => ({ k: 'chase', at, goal, ...o });
export const follow = (who, path, goal, o) => ({ k: 'follow', who, path, goal, ...o });
export const clash = (foe, goal, o) => ({ k: 'clash', foe, goal, ...o });
export const rhythm = (goal, o) => ({ k: 'rhythm', goal, ...o });
export const balance = (goal, o) => ({ k: 'balance', goal, ...o });
export const solve = (goal, rounds, o) => ({ k: 'solve', goal, rounds, ...o });
export const maze = (goal, o) => ({ k: 'maze', goal, ...o });
export const travel = (th, path, goal, o) => ({ k: 'travel', th, path, goal, ...o });
export const watch = (goal, points, o) => ({ k: 'watch', goal, points: points.map(item), ...o });
export const duel = (goal, o) => ({ k: 'duel', goal, ...o });
export const custom = (goal, o) => ({ k: 'custom', goal, ...o });
export const when = (c, beat) => ({ ...beat, when: c });
export const then = (beat, ...cmds) => ({ ...beat, then: cmds.flat() });

// ---- commands
export const say = (g, o) => ({ say: g, ...o });
export const over = g => ({ over: g });
export const move = (who, to, o) => ({ move: [who, to], ...o });
export const walk = (who, to, o) => ({ move: [who, to], bg: true, ...o });
export const place = (who, to, o) => ({ place: [who, to], ...o });
export const face = (who, to) => ({ face: [who, to] });
export const look = (who, to) => ({ look: [who, to] });
export const pose = (who, p = null) => ({ pose: [who, p] });
export const act = (who, a, o) => ({ act: [who, a], ...o });
export const touch = (who, spec = null) => ({ touch: [who, spec] });
export const shotLight = (l = null) => ({ shotLight: l });
export const hold = (who, i = null) => ({ hold: [who, i] });
export const show = (id, at) => ({ show: id, at });
export const hide = id => ({ hide: id });
export const cam = (c, o) => ({ cam: c, ...o });
export const on = (who, kind = 'mid', o) => ({ cam: { on: who, kind, ...(o || {}) } });
export const set = (id, v, dur = 0.6, o) => ({ set: [id, v], dur, ...o });
export const ease = (id, v, dur = 0.6) => ({ set: [id, v], dur, bg: true }); // without waiting
export const shift = (id, to, dur = 1, o) => ({ shift: [id, to], dur, ...o });
export const city = (id, to, dur = 4, o) => ({ city: [id, to], dur, ...o });
export const sfx = (id, at, vol) => ({ sfx: id, at, vol });
export const fx = (name, at, scale = 1, o) => ({ fx: [name, at], scale, ...o });
export const music = m => ({ music: m });
export const amb = a => ({ amb: a });
export const all = (...c) => ({ all: c });
export const seq = (...c) => ({ seq: c.flat() });
export const side = (...c) => ({ side: c.flat() });
export const fadeOut = (dur = 0.6) => ({ fade: 1, dur });
export const fadeIn = (dur = 0.8) => ({ fade: 0, dur });
export const clue = (t, x) => ({ clue: [t, x] });
export const note = (t, dur) => ({ note: t, dur });
export const kind = (v = 10) => ({ soul: v });
export const cruel = (v = 10) => ({ soul: -v });
export const flag = (f, v = true) => ({ flag: f, v });
export const iff = (c, a, b) => ({ if: c, then: L(a), else: L(b) });
export const sleep = (id, o) => ({ sleep: id, ...o });
export const wake = (id, o) => ({ wake: id, ...o });
export const post = (p, dur = 0.6) => ({ post: p, dur });
export const shake = k => ({ shake: k });
export const flash = (k = 0.6, color) => ({ flash: k, color });
export const grade = (g, dur) => ({ grade: g, dur });
export const swap = (who, m) => ({ swap: [who, m] });
export const ride = (who, th, seat, p) => ({ ride: [who, th, seat], pose: p });
export const along = (id, path, o) => ({ along: [id, path], ...o });
export const debris = (at, kind = 'brick', count = 16, size, o) => ({ debris: at, kind, count, size, ...o });
export const shatter = (id, kind = 'glass', o) => ({ shatter: id, kind, ...o });
export const lift = (who, y, dur = 1.2, o) => ({ lift: [who, y], dur, ...o });
export const glide = (who, to, dur = 1.5, o) => ({ glide: [who, to], dur, ...o });
export const heard = { heard: true };
export const strain = (who, k = 1) => ({ tuning: [who, k] });
// A remembered instant: the picture burns warm and the world ripples.
export const memory = (...cmds) => [sfx('whooshMemory'), flash(0.7, 0xffe0b0), post({ memory: 1 }, 0.3), ...cmds.flat(), post({ memory: 0 }, 0.8)];

export const scene = (id, set, o, beats) => ({ id, set, ...o, beats: beats.flat().filter(Boolean) });
export const chapter = (id, o, scenes) => ({ id, power: 1, ...o, scenes });
