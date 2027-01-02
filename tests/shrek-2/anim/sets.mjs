// Fixed sets of review strips, one per area of animation. `ref` is a film second showing similar motion.
export const COLS = 8;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const gait = (name, ref, o) => ({ name, ref, cells: range(COLS, i => ({ yaw: 65, ...o, ph: i / COLS, label: i ? '' : name })) });
const seq = (name, ref, o, ts) => ({ name, ref, cells: ts.map((t, i) => (i ? { next: 1, t, label: `${t}s` } : { warm: 10, ...o, t, label: name })) });
const move = (name, ref, o, a = 0.08, b = 0.92) => ({ name, ref, cells: range(COLS, i => { const u = +(a + ((b - a) * i) / (COLS - 1)).toFixed(2); return { ...o, u, label: i ? `${u}` : name }; }) });
const grid = (name, ref, list) => ({ name, ref, cells: list.map(o => ({ label: `${o.ref} ${o.move || o.say || o.pose || ''}`, ...o })) });
const lens = (r, u, f, look = 0.55, fov = 40) => `({ pos: p.at(${r}, ${u}, ${f}), look: p.at(0, p.height * ${look}, 0), fov: ${fov} })`;

const TS = [0.3, 0.6, 0.9, 1.3, 1.8, 2.3, 2.9, 3.6];
const say = (name, ref, who, mood, text, o = {}) => seq(name, ref, { ref: who, yaw: 25, zoom: 1.2, ...o, script: [[0, 'say', mood, text, o.power ?? 0.8]] }, o.ts || TS);
const hear = (name, ref, who, other, mood, text, o = {}) => seq(name, ref, { ref: who, pair: other, gap: 1.8, yaw: 50, zoom: 1.25, at: [0, 1.05, -0.9], look: 1, ...o, script: [[0, 'say2', mood, text, 0.9]] }, [0.2, 0.5, 0.8, 1.1, 1.4, 1.8, 2.4, 3.2]);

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
  act: {
    rows: [
      say('Shrek, angry', 1349, 'shrek', 'angry', 'I never asked for this! You dragged me all the way here, and now you want me to change?'),
      say('Fiona, pleading', 486, 'fiona', 'pleading', 'Please, just give them one chance. They are my family, and I really want this to work.'),
      say('Charming, grandiose', 4269, 'charming', 'grandiose', 'Behold! The greatest hero in the whole kingdom has finally arrived to claim his prize!'),
      say('Harold, anxious', 1936, 'harold', 'anxious', 'Oh dear, what am I going to do? She will find out everything, and then we are all finished!'),
      say('Puss, smug', 2076, 'puss', 'smug', 'Fear me, if you dare. No one escapes the blade of the famous outlaw, my large green friend.'),
      say('seated, annoyed', 1000, 'harold', 'annoyed', 'That is quite enough of your manners at my table, young man. Put that down at once!', { pose: 'sit_table' }),
      hear('Fiona listens to anger', 1369, 'fiona', 'shrek', 'furious', 'Enough! I am done with this castle and everyone in it! We are leaving right now!'),
      hear('human Shrek listens to a joke', 3366, 'shrek:human', 'charming', 'joking', 'Ha! Look at you, my friend. That ridiculous outfit is the funniest thing I have ever seen!'),
      say('face over a line', 334, 'shrek', 'surprised', 'What? My own mother would never believe how beautiful this whole place looks today!', { frame: 'face', yaw: 15, ts: [0.1, 0.22, 0.35, 0.5, 0.9, 1.6, 2.6, 4.2] }),
      say('lip shapes', 4010, 'fiona:human', 'warm', 'Maybe we should go home soon, before the moon comes up over the old oak tree.', { frame: 'face', yaw: 10, ts: [0.08, 0.16, 0.26, 0.4, 0.55, 0.7, 0.95, 1.2] }),
    ],
    game: [
      { id: 'act-quarrel', ch: 'godmother', scene: 4, line: 'fight2.3', at: 1.0, ref: 1369 },
      { id: 'act-garden', ch: 'morning', scene: 1, line: 'carpets.8', at: 1.0, ref: 2329 },
    ],
  },
};
