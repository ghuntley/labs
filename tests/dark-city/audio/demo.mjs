// Thirty seconds that exercise most of the runtime: a walk, midnight, the city moving, a struggle, dawn.
export function demoCues() {
  const c = [], at = (t, type, id, o) => c.push({ t, type, id, o });
  at(0, 'listener', [0, 1.6, 0], [0, 0, 1]);
  at(0, 'ambience', 'rain', { fade: 1 });
  at(0, 'music', 'noir', { fade: 1.5, intensity: 0.3 });
  for (let i = 0; i < 9; i++) at(0.6 + i * 0.55, 'sfx', i % 4 === 3 ? 'stepWater' : 'step', { pos: [i % 2 ? -0.3 : 0.3, 0, 1.5] });
  at(2.5, 'sfx', 'phoneRing', { pos: [9, 1.5, 6], h: 1 });
  at(4.6, 'stop', 1, 0.1);
  at(4.6, 'sfx', 'phonePick', { pos: [2, 1.5, 2] });
  at(5, 'duck', 1); at(7, 'duck', 0);
  at(7, 'sfx', 'clockChime');
  at(8.5, 'sfx', 'switchThrow'); at(8.7, 'ambience', 'frozen'); at(8.7, 'music', 'silence', { fade: 0.3 });
  at(10.5, 'sfx', 'machineStart'); at(11, 'music', 'tuning', { fade: 2, intensity: 0.2 }); at(11, 'reverb', 'street');
  at(12, 'loop', 'city', { h: 2, vol: 0.7, power: 0.3 });
  at(12.5, 'sfx', 'rise', { pos: [30, 10, 40] });
  at(14, 'sfx', 'groan', { pos: [-35, 10, 30] });
  at(15, 'intensity', 0.9); at(15, 'set', 2, { power: 1, glide: 1 });
  at(15.5, 'sfx', 'tuneStart'); at(15.6, 'loop', 'tuneHum', { h: 3, power: 0 });
  for (let i = 1; i <= 20; i++) at(15.6 + i * 0.15, 'set', 3, { power: i / 20 });
  at(18.7, 'stop', 3); at(18.7, 'sfx', 'tuneRelease'); at(18.9, 'sfx', 'clash', { pos: [0, 5, 20] });
  at(19.5, 'music', 'battle', { fade: 0.5, intensity: 1 });
  at(20.5, 'sfx', 'tunePush'); at(21.3, 'sfx', 'glassBreak', { pos: [-6, 3, 8] }); at(22, 'sfx', 'collapse', { pos: [20, 10, 60] });
  at(23.5, 'muffle', 0.8, 0.4); at(24.5, 'stopAll', null, 0.6);
  at(25, 'ambience', 'beach', { fade: 1.5 }); at(25, 'music', 'dawn', { fade: 1.5, intensity: 0.7 });
  at(26, 'sfx', 'gull', { vol: 0.6 });
  return c;
}
