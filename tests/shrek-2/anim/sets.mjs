// Fixed sets of review strips, one per area of animation. `ref` is a film second showing similar motion.
export const COLS = 8;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const gait = (name, ref, o) => ({ name, ref, cells: range(COLS, i => ({ yaw: 65, ...o, ph: i / COLS, label: i ? '' : name })) });
const seq = (name, ref, o, ts) => ({ name, ref, cells: ts.map((t, i) => (i ? { next: 1, t, label: `${t}s` } : { warm: 10, ...o, t, label: name })) });
const move = (name, ref, o, a = 0.08, b = 0.92) => ({ name, ref, cells: range(COLS, i => { const u = +(a + ((b - a) * i) / (COLS - 1)).toFixed(2); return { ...o, u, label: i ? `${u}` : name }; }) });
const grid = (name, ref, list) => ({ name, ref, cells: list.map(o => ({ label: `${o.ref} ${o.move || o.say || o.pose || ''}`, ...o })) });
const lens = (r, u, f, look = 0.55, fov = 40) => `({ pos: p.at(${r}, ${u}, ${f}), look: p.at(0, p.height * ${look}, 0), fov: ${fov} })`;

export const SETS = {
  loco: {
    rows: [
      gait('Shrek walks', 1981, { ref: 'shrek', speed: 1.7 }),
      gait('Shrek runs', 2030, { ref: 'shrek', speed: 4.6 }),
      gait('human Shrek runs', 3451, { ref: 'shrek:human', speed: 4.6 }),
      gait('Puss struts', 2028, { ref: 'puss', speed: 1.0 }),
      gait('Harold walks', 861, { ref: 'harold', speed: 1.7 }),
      seq('start from rest', 3450, { ref: 'shrek:human', yaw: 80, script: [[0, 'drive', 4.6, 0]] }, [0.02, 0.08, 0.14, 0.2, 0.26, 0.32, 0.4, 0.5]),
      seq('stop from a run', 2034, { ref: 'shrek', yaw: 80, script: [[0, 'drive', 4.6, 0], [1, 'drive', 0]] }, [1.0, 1.07, 1.14, 1.21, 1.3, 1.4, 1.55, 1.8]),
      seq('turn on the spot', 1994, { ref: 'charming', yaw: 30, script: [[0.1, 'turn', 2.6]] }, [0.1, 0.18, 0.26, 0.34, 0.42, 0.5, 0.65, 0.9]),
    ],
    game: [{ id: 'loco-walk', stage: 'palace-front', cast: 'shrek,fiona,puss', ref: 1981, at: 1.6, warm: 1.6,
      eval: `const p = g.player; p.place([0, 0, 10, 0]); g.actor('npc0').place([2, 0, 9, 0]); g.actor('npc1').place([-1.6, 0, 10.5, 0]); p.go([0, 0, 30], { direct: true }); g.actor('npc0').go([2, 0, 30], { direct: true }); g.actor('npc1').go([-1.6, 0, 30], { direct: true, speed: 1.7 });`,
      lens: lens(-3.5, 1.4, 5.5) }],
  },
};
