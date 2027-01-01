// Worlds, stages, foes, foe programs and lessons. Shared with the hub.

// Foe chassis. beh drives movement; shells and cores are layered on top.
export const FOES = {
  mite: { name: 'Mite', hp: 20, r: 0.5, speed: 4.8, beh: 'chase', dmg: 8, mass: 0.6 },
  spitter: { name: 'Spitter', hp: 26, r: 0.65, speed: 3.2, beh: 'shoot', dmg: 10, mass: 1, keep: 8 },
  charger: { name: 'Charger', hp: 40, r: 0.8, speed: 3.4, beh: 'charge', dmg: 16, mass: 1.5 },
  mortar: { name: 'Lobber', hp: 34, r: 0.8, speed: 2.4, beh: 'lob', dmg: 14, mass: 1.5, keep: 10 },
  guard: { name: 'Keeper', hp: 1, r: 1.05, speed: 2.3, beh: 'script', dmg: 14, mass: 3 },
  brute: { name: 'Enforcer', hp: 1, r: 1.4, speed: 2.0, beh: 'script', dmg: 18, mass: 5 },
  vault: { name: 'Vault', hp: 1, r: 1.1, speed: 0, beh: 'script', dmg: 12, mass: 99 },
  boss: { name: 'Boss', hp: 1, r: 2.6, speed: 2.2, beh: 'script', dmg: 20, mass: 99 },
};
export const FOE_IDS = Object.keys(FOES);

// Shells decide which science opens a foe.
// 1 N pole, 2 S pole, 3 iron, 4 live casing, 5 ice, 6 water, 7 gloom, 8 firewall
export const SHELL = { none: 0, N: 1, S: 2, iron: 3, volt: 4, ice: 5, water: 6, gloom: 7, firewall: 8 };

// Attack scripts. The same table prints as code and runs in the simulation.
const R = (n, ...body) => ({ rep: n, body });
const IF = (cond, a, b) => ({ cond, a, b });
export const CONDS = { close: 'distance() < 6' };
export const SCRIPTS = {
  sentry: ['shoot()', 'wait(2)'],
  twin: [R(2, 'shoot()'), 'wait(2)'],
  slammer: ['chase(2)', 'slam()', 'wait(1)'],
  lobber: ['lob()', 'wait(2)'],
  brute1: [R(3, 'shoot()'), 'rest(4)'],
  brute2: [R(2, 'charge()'), 'rest(4)'],
  brute3: [IF('close', ['slam()'], [R(2, 'lob()')]), 'rest(4)'],
  brute4: [R(3, 'lob()'), IF('close', ['slam()'], ['shoot()']), 'rest(4)'],
  vault: ['wait(2)', 'shoot()', 'wait(2)'],
  // bosses: [phase 1, phase 2]
  mag1: [R(2, 'shoot()'), 'slam()', 'rest(3)'],
  mag2: [R(2, 'charge()'), 'ring()', 'summon()', 'rest(3)'],
  volt1: [R(2, 'lob()'), 'ring()', 'rest(3)'],
  volt2: [IF('close', ['slam()', 'ring()'], [R(3, 'lob()')]), 'summon()', 'rest(3)'],
  rime1: ['ring()', R(2, 'charge()'), 'rest(3)'],
  rime2: [R(2, 'lob()'), IF('close', ['slam()'], ['ring()']), 'summon()', 'rest(3)'],
  lux1: [R(2, 'shoot()'), 'sweep()', 'rest(3)'],
  lux2: [IF('close', ['ring()'], ['sweep()']), R(2, 'charge()'), 'summon()', 'rest(3)'],
};
export const SCRIPT_IDS = Object.keys(SCRIPTS);

// Compile to text lines and a tiny op list.
function build(body) {
  const lines = [], ops = [];
  const emit = (list, ind) => {
    for (const s of list) {
      const pad = '    '.repeat(ind);
      if (typeof s === 'string') {
        const m = /^(\w+)\((\d*)\)$/.exec(s);
        lines.push(pad + s); ops.push({ op: m[1], n: +m[2] || 0, line: lines.length - 1 });
      } else if (s.rep) {
        lines.push(`${pad}repeat ${s.rep}:`);
        const at = ops.length; ops.push({ op: 'loop', n: s.rep, line: lines.length - 1 });
        emit(s.body, ind + 1); ops.push({ op: 'next', to: at, line: ops[at].line }); ops[at].end = ops.length;
      } else {
        lines.push(`${pad}if ${CONDS[s.cond]}:`);
        const at = ops.length; ops.push({ op: 'if', cond: s.cond, line: lines.length - 1 });
        emit(s.a, ind + 1);
        const j = ops.length; ops.push({ op: 'jmp', line: lines.length });
        ops[at].to = ops.length; lines.push(`${pad}else:`);
        emit(s.b, ind + 1); ops[j].to = ops.length;
      }
    }
  };
  emit(body, 0);
  return { lines, ops, rests: ops.some(o => o.op === 'rest') };
}
export const PROGRAMS = SCRIPT_IDS.map(id => build(SCRIPTS[id]));
export const progIndex = id => SCRIPT_IDS.indexOf(id);

// ---------------------------------------------------------------- waves
// f: fodder budget by type. c: list of cores [topic, shell?, chassis?, script?]
// Each wave: { fodder: {type: count}, cores: [[topic, opts]], alive }
const w = (fodder, cores, extra = {}) => ({ fodder, cores, ...extra });
const rep = (n, topic, o = {}) => Array.from({ length: n }, () => ({ topic, ...o }));

export const WORLDS = [
  {
    id: 'garden', name: 'Lodestone Gardens', sci: 'magnet', sciName: 'Magnetism', mathName: 'Number skills', codeName: 'Sequences & loops',
    blurb: 'Pull, push and crash haywire garden bots.',
    modes: [{ id: 1, name: 'North', key: 'N' }, { id: 2, name: 'South', key: 'S' }],
    color: '#ff5d5d', tier: 0, lines: 8,
    boss: { name: 'Polaris, the Lodestone Stag', progs: ['mag1', 'mag2'], shells: ['N', 'S', 'iron', 'N'], topics: ['break20', 'times10', 'break20', 'times10'] },
    quick: [['Magnets', 'Opposite poles attract. Same poles repel.', ['Fire South at an N shell, North at an S shell.', 'Same pole? Foes go flying into walls.']], ['Crack the core', 'Fire the answer that solves the sum.', ['Big cores must reach exactly 0.', 'Each dot is one shot. Plan ahead!']], ['Loops', 'Bit repeats your code all battle.', ['repeat 6: runs the lines inside 6 times.', 'Open the editor any time to reprogram Bit.']]],
    lessons: {
      sci: ['Magnets', 'Every magnet has a north (N) and a south (S) pole. Like poles repel and opposite poles attract. Iron and steel are attracted to either pole; aluminium, wood and plastic are not.', 'Fire the opposite pole to yank a magnetic shell off. Fire the same pole to fling bots into walls and each other.'],
      math: ['Number bonds', 'Splitting a number into friendly parts makes subtraction easy. To clear 16 using 10s and 6s: 16 − 10 = 6, then 6 − 6 = 0. Knowing pairs that make 10 and 20 speeds this up.', 'Hit sums like 7 × 8 with the answer. Bring plain numbers to exactly 0 before the charges (dots) run out.'],
      code: ['Loops', 'Bit runs your program from top to bottom, then starts again. A loop repeats the lines indented under it, so repeat 4: replaces four copies. In Python the same loop is written for i in range(4):.', 'Try repeat 6: with laser() and turn(60) for a full circle of beams: 6 × 60° = 360°.'],
    },
  },
  {
    id: 'works', name: 'Copperline Works', sci: 'circuit', sciName: 'Electricity', mathName: 'Factors & multiples', codeName: 'if / else decisions',
    blurb: 'Send current racing through copper and crack casings.',
    modes: [{ id: 1, name: 'Surge', key: 'ϟ' }],
    color: '#ffb02e', tier: 1, lines: 10,
    boss: { name: 'Ohmega, the Dynamo', progs: ['volt1', 'volt2'], shells: ['volt', 'volt', 'volt', 'volt'], topics: ['factor2', 'factor3', 'factorBig', 'factor3'] },
    quick: [['Conductors', 'Current flows through copper and salty water. Rubber blocks it.', ['Stand on copper and Surge to shock everything connected.', 'Dash into couplers to bridge gaps.']], ['Factors', 'Split cores with their factors.', ['Divide with no remainder until 1 is left.', '42 ÷ 7 = 6, 6 ÷ 3 = 2, 2 ÷ 2 = 1']], ['Decisions', 'if lets Bit choose what to do.', ['if health() < 60: shield()', 'Enemies run code too. Strike at rest().']]],
    lessons: {
      sci: ['Conductors & circuits', 'Electric current flows easily through conductors such as copper, iron and salty water. Insulators such as rubber, plastic and glass block it. Current stops at a gap, which is how an open switch turns things off. A real circuit needs a complete loop for a steady current to flow.', 'Stand on copper or in salty water and surge to shock every bot on the connected conductors. Dash into a coupler to bridge a gap. Rubber-coated bots ignore shocks.'],
      math: ['Factors', 'A factor divides a number exactly, with no remainder. Keep dividing until one is left: 42 ÷ 7 = 6, 6 ÷ 3 = 2, 2 ÷ 2 = 1. A prime number, like 7, has exactly two factors: 1 and itself.', 'Choose a division that leaves no remainder.'],
      code: ['Decisions', 'An if statement runs its block only when the condition is true; otherwise the else block runs. Sensors such as enemies() and health() let Bit react to the fight.', 'Enforcers run code too. Read it: their armour drops when they reach rest().'],
    },
  },
  {
    id: 'caldera', name: 'Rimefire Caldera', sci: 'thermal', sciName: 'Heat & states of matter', mathName: 'Negative numbers', codeName: 'Variables & while',
    blurb: 'Melt ice armour, freeze surging water, mind the slippery bits.',
    modes: [{ id: 1, name: 'Heat', key: '▲' }, { id: 2, name: 'Cool', key: '▼' }],
    color: '#59c8ff', tier: 2, lines: 12,
    boss: { name: 'Absolute, the Twin Furnace', progs: ['rime1', 'rime2'], shells: ['ice', 'water', 'ice', 'water'], topics: ['zero2', 'negMul', 'zero3', 'zero3'] },
    quick: [['Heat & cold', 'Heating melts ice. Cooling freezes water.', ['Heat melts ice armour.', 'Cool freezes water shields solid.']], ['Below zero', 'Temperatures can be negative.', ['Add to warm a core up toward 0 °C.', '−8 + 5 = −3, then −3 + 3 = 0']], ['Variables', 'Store a number and change it as you go.', ['n = 1, then n += 1 makes n equal 2.', 'while keeps looping while a test is true.']]],
    lessons: {
      sci: ['Changes of state', 'Heating gives particles energy: at 0 °C ice melts to water and at 100 °C (at sea level) water boils to vapour. Cooling takes energy away, so vapour condenses and water freezes. Thermal energy always flows from hotter things to colder ones.', 'Heat melts ice armour. Cool freezes water shields so you can shatter them. Ice on the floor has little friction, so you slide.'],
      math: ['Negative numbers', 'Numbers below zero work like temperatures. Adding moves up, subtracting moves down: −3 − 5 = −8, and −8 + 10 = 2. Subtracting a negative is the same as adding: 4 − (−3) = 7. A negative times a negative is positive.', 'Add to climb from below zero; subtract to come down from above.'],
      code: ['Variables & while', 'A variable is a named box holding a value: n = 1, then n += 1 makes it 2. A while loop keeps repeating for as long as its condition is true.', 'while enemies() > 2: nova() keeps blasting until the crowd thins.'],
    },
  },
  {
    id: 'prism', name: 'Prism Observatory', sci: 'light', sciName: 'Light & reflection', mathName: 'Fractions & algebra', codeName: 'Functions',
    blurb: 'Bend beams off mirrors to reach what hides in shadow.',
    modes: [{ id: 1, name: 'Beam', key: '✦' }],
    color: '#c08bff', tier: 3, lines: 14,
    boss: { name: 'Umbra, the Eclipse Engine', progs: ['lux1', 'lux2'], shells: ['gloom', 'gloom', 'gloom', 'gloom', 'gloom'], topics: ['fracUnlike', 'eq1', 'eq2', 'fracMixed', 'eq3'] },
    quick: [['Reflection', 'Light bounces off mirrors at an equal angle.', ['Beam away the gloom.', 'Vaults hide behind screens: bank your shot.']], ['Fractions', 'Take away pieces until nothing is left.', ['Use a common denominator:', '3/4 − 1/2 = 3/4 − 2/4 = 1/4']], ['Functions', 'Name a set of steps and reuse it.', ['def fan(n): defines it. fan(5) runs it.', 'Parameters change what it does.']]],
    lessons: {
      sci: ['Reflection', 'Light travels in straight lines. When it reflects off a flat mirror, the angle of incidence equals the angle of reflection, both measured from the normal (the line at 90° to the mirror). Opaque objects block light and cast shadows.', 'Fire your beam to burn away gloom. Vaults hide behind screens and only accept reflected light, so find a bank shot.'],
      math: ['Fractions & finding x', 'To subtract fractions, give them a common denominator: 3/4 − 1/3 = 9/12 − 4/12 = 5/12. To solve for x, undo each operation on both sides: for 3x + 2 = 14, subtract 2 (3x = 12), then divide by 3 (x = 4).', 'An unknown, x, is just a number waiting to be found. Check by substituting it back.'],
      code: ['Functions', 'def names a set of steps so you can reuse them. Parameters pass values in: def fan(n): can draw any spread of lasers. Functions keep programs short and easy to fix.', 'Write the pattern once, call it many times.'],
    },
  },
];

const S = (world, name, intro, waves, extra = {}) => ({ world, name, intro, waves, ...extra });
const ch = (text, test) => ({ text, test });

// Challenge tests are evaluated on the client from run stats and program info.
export const STAGES = [
  S(0, 'First Sparks', 'Opposites attract. Likes repel.', [
    w({ mite: 6 }, [...rep(3, 'add10')], { calm: 1 }),
    w({ mite: 8 }, [...rep(2, 'sub20'), ...rep(2, 'add10', { shell: 'mag' })]),
    w({ mite: 8, spitter: 2 }, [...rep(3, 'break10', { shell: 'mag' }), ...rep(1, 'sub20')]),
  ], { goal: ch('Use a repeat loop in Bit\'s code', 'loop'), teach: 'magnet' }),
  S(0, 'Iron Orchard', 'Iron is drawn to either pole.', [
    w({ mite: 8, spitter: 2 }, [...rep(2, 'times5'), ...rep(2, 'break10', { shell: 'iron' })]),
    w({ mite: 8, charger: 2 }, [...rep(3, 'break20', { shell: 'mag' }), ...rep(1, 'times5', { shell: 'iron' })]),
    w({ mite: 10, spitter: 2, charger: 1 }, [...rep(2, 'times10', { shell: 'mag' }), { topic: 'break20', body: 'brute', prog: 'brute1' }, ...rep(1, 'break50')]),
  ], { goal: ch('Hit 3 bots in a single run of Bit\'s program', 'multi3'), relays: 1 }),
  S(0, 'The Lodestone Stag', 'Read its code. Strike when it rests.', [
    w({ mite: 8, spitter: 2 }, rep(2, 'times10', { shell: 'mag' })),
  ], { boss: 1, goal: ch('Land 6 laser hits with Bit', 'laser6') }),

  S(1, 'Live Wires', 'Copper carries current. Rubber stops it.', [
    w({ mite: 8 }, [...rep(2, 'divide'), ...rep(2, 'times10', { shell: 'volt' })], { calm: 1 }),
    w({ mite: 10, spitter: 2 }, [...rep(3, 'factor2', { shell: 'volt' }), ...rep(1, 'divide')]),
    w({ mite: 10, spitter: 2, charger: 2 }, [...rep(2, 'factor2', { shell: 'volt' }), { topic: 'factor2', body: 'brute', prog: 'brute2' }, ...rep(2, 'times12')]),
  ], { goal: ch('Use if in Bit\'s code', 'if'), teach: 'circuit' }),
  S(1, 'Bridge the Gap', 'Close the gap and the whole floor bites.', [
    w({ mite: 10, spitter: 2 }, [...rep(2, 'factor2', { shell: 'volt' }), ...rep(2, 'missing', { shell: 'firewall' })]),
    w({ mite: 10, mortar: 2, charger: 1 }, [...rep(2, 'factor3', { shell: 'volt' }), ...rep(2, 'order')]),
    w({ mite: 12, spitter: 3, charger: 2 }, [{ topic: 'factor3', body: 'brute', prog: 'brute3' }, ...rep(2, 'factorBig', { shell: 'volt' }), ...rep(1, 'order', { shell: 'firewall' })]),
  ], { goal: ch('Have Bit hack a relay or firewall', 'hack'), relays: 2 }),
  S(1, 'Ohmega Rising', 'Keep the current on your side.', [
    w({ mite: 10, charger: 2 }, rep(2, 'factor2', { shell: 'volt' })),
  ], { boss: 1, goal: ch('Cast shield() with Bit', 'shield') }),

  S(2, 'Thaw', 'Below zero, adding warms you up.', [
    w({ mite: 8, spitter: 1 }, [...rep(2, 'negAdd'), ...rep(2, 'negAdd', { shell: 'ice' })], { calm: 1 }),
    w({ mite: 10, spitter: 2 }, [...rep(2, 'negSub', { shell: 'water' }), ...rep(2, 'zero2', { shell: 'ice' })]),
    w({ mite: 10, charger: 2, mortar: 1 }, [...rep(3, 'zero2', { shell: 'thermo' }), { topic: 'zero2', body: 'brute', prog: 'brute2' }]),
  ], { goal: ch('Use a variable in Bit\'s code', 'var'), teach: 'thermal' }),
  S(2, 'Black Ice', 'Less friction, less control.', [
    w({ mite: 10, spitter: 2 }, [...rep(2, 'negMul', { shell: 'thermo' }), ...rep(2, 'zero2', { shell: 'firewall' })]),
    w({ mite: 12, mortar: 2, charger: 2 }, [...rep(2, 'zero3', { shell: 'thermo' }), ...rep(2, 'negSub2')]),
    w({ mite: 12, spitter: 3, mortar: 2 }, [{ topic: 'zero3', body: 'brute', prog: 'brute4' }, { topic: 'negMul', body: 'brute', prog: 'brute3' }, ...rep(2, 'negSub2', { shell: 'thermo' })]),
  ], { goal: ch('Use a while loop in Bit\'s code', 'while'), relays: 2 }),
  S(2, 'Absolute Zero', 'Fire and frost take turns.', [
    w({ mite: 10, spitter: 2, charger: 1 }, rep(2, 'zero2', { shell: 'thermo' })),
  ], { boss: 1, goal: ch('Hit 4 bots in a single run of Bit\'s program', 'multi4') }),

  S(3, 'Angle of Incidence', 'The angle in equals the angle out.', [
    w({ mite: 8, spitter: 1 }, [...rep(2, 'fracSame'), ...rep(1, 'fracOf', { shell: 'gloom' }), { topic: 'fracOf', body: 'vault', shell: 'gloom' }], { calm: 1 }),
    w({ mite: 10, spitter: 2 }, [...rep(2, 'fracSame', { shell: 'gloom' }), ...rep(2, 'fracUnlike'), { topic: 'percent', body: 'vault', shell: 'gloom' }]),
    w({ mite: 10, charger: 2, mortar: 2 }, [...rep(2, 'fracUnlike', { shell: 'gloom' }), { topic: 'fracMixed', body: 'brute', prog: 'brute3' }, { topic: 'fracOf', body: 'vault', shell: 'gloom' }]),
  ], { goal: ch('Define and call a function in Bit\'s code', 'def'), teach: 'light' }),
  S(3, 'The Unknown x', 'Whatever you do to one side, do to the other.', [
    w({ mite: 10, spitter: 2 }, [...rep(3, 'eq1', { shell: 'gloom' }), ...rep(1, 'squares')]),
    w({ mite: 12, mortar: 2, charger: 2 }, [...rep(2, 'eq2', { shell: 'gloom' }), ...rep(1, 'fracMixed'), { topic: 'eq2', body: 'vault', shell: 'gloom' }, ...rep(1, 'percent', { shell: 'firewall' })]),
    w({ mite: 12, spitter: 3, charger: 2 }, [{ topic: 'eq3', body: 'brute', prog: 'brute4' }, { topic: 'eq2', body: 'brute', prog: 'brute2' }, ...rep(2, 'eq3', { shell: 'gloom' }), { topic: 'eq2', body: 'vault', shell: 'gloom' }]),
  ], { goal: ch('Have Bit hack a relay or firewall', 'hack'), relays: 3 }),
  S(3, 'Totality', 'Bring back the light.', [
    w({ mite: 10, spitter: 2, mortar: 1 }, [...rep(1, 'eq2', { shell: 'gloom' }), ...rep(1, 'fracUnlike', { shell: 'gloom' })]),
  ], { boss: 1, goal: ch('Land 10 laser hits with Bit', 'laser10') }),
];

// Starter programs and lesson templates offered in the editor.
export const TEMPLATES = [
  { tier: 0, name: 'Starter', code: 'zap()\nzap()\nwait(1)' },
  { tier: 0, name: 'Laser star', code: 'repeat 6:\n    laser()\n    turn(60)' },
  { tier: 0, name: 'Patrol square', code: 'repeat 4:\n    move(4)\n    zap()\n    turn(90)' },
  { tier: 0, name: 'Sweep', code: 'repeat 8:\n    zap()\n    turn(45)\n    laser()' },
  { tier: 0, name: 'Relay runner', code: 'hack()\nhack()\nhack()\nrepeat 4:\n    zap()' },
  { tier: 1, name: 'Bodyguard', code: 'if health() < 60:\n    shield()\nelif enemies(5) > 2:\n    nova()\nelse:\n    aim()\n    laser()' },
  { tier: 1, name: 'Shield up', code: 'shield()\nrepeat 3:\n    if distance() < 12:\n        aim()\n        laser()\n    else:\n        zap()' },
  { tier: 1, name: 'Hacker', code: 'if relays() > 0:\n    hack()\nelse:\n    repeat 3:\n        zap()' },
  { tier: 2, name: 'Crowd control', code: 'while enemies(6) > 3:\n    nova()\nrepeat 3:\n    aim()\n    laser()' },
  { tier: 2, name: 'Spiral', code: 'step = 1\nwhile step < 6:\n    move(step)\n    laser()\n    turn(90)\n    step += 1' },
  { tier: 3, name: 'Fan function', code: 'def fan(n, spread):\n    turn(-spread * n / 2)\n    repeat n:\n        turn(spread)\n        laser()\n\naim()\nfan(5, 20)' },
  { tier: 3, name: 'Guardian', code: 'def strike(n):\n    repeat n:\n        aim()\n        laser()\n\nif relays() > 0:\n    hack()\nif health() < 50:\n    shield()\nstrike(3)' },
];
