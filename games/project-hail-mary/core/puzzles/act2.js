import { objs, tools, seq, any, ask, P, talk, lab, dial, scan, path, beat, echo, hear, speak, make, count, write, bank } from './dsl.js';

export default {
  pulse: P('Blinking hello', 'You have no radio, but you have an engine. Flash it and see whether the stranger answers.',
    beat('Pulse the engine. Tap for short, hold for long.', {
      theme: 'pulse', rounds: [{ pat: 's', cue: 'echo', say: 'One short pulse.' }, { pat: 'sssls', cue: 'pattern', say: 'Now something no accident could copy: short, short, short, long, short.' }], cues: { end: 'done' },
    })),

  catch: P('Special delivery', 'A cylinder is drifting your way. Cross the hull on your tethers and be there to meet it.',
    path('Work along the hull to the catch point. Clip on every three moves.', {
      theme: 'hull', tether: 3, map: ['S..a...', '.##.##.', '...~..G'],
      items: { a: { name: 'Thick ring', look: 'anchor', cue: 'ring' } }, hurt: 'No handholds over that gap.', goalLook: 'cyl', goalName: 'Catch point', cues: { 0: 'clip' },
    }),
    beat('Close your glove around the cylinder gently.', { theme: 'catch', rounds: [{ n: 1, kind: 'stop', speed: 0.6, zone: 1.4, pre: 'wait', cue: 'got' }], no: 'You nudged it. Steady, and try again.' })),

  spinup: P('Centrifuge', 'Split the ship, turn the crew section around and spin up to one g.',
    lab('Run the separation sequence.', {
      theme: 'panel', objs: objs('a:Release clamps:switch', 'b:Pay out cable:cable', 'c:Rotate crew section:ship', 'd:Spin thrusters:engine'),
      steps: seq(['a', 'Clamps open.', { cue: 'split', st: 'on', fx: 'clunk' }], ['b', 'The two halves drift apart on Zylon cables.', { st: 'on' }], ['c', 'The crew section swings end over end.', { cue: 'flip', st: 'on' }], ['d', 'Thrusters lit.', { st: 'on', fx: 'heat' }]),
      early: 'Out of sequence. The computer refuses.', list: 1,
    }),
    dial('Balance cable length and spin to reach 1 g.', {
      theme: 'spin', dials: [{ name: 'Cable length', min: 2, max: 12, at: 4 }, { name: 'Spin rate', min: 1, max: 10, at: 2 }],
      gauges: [{ name: 'Radius', mix: [10, 0], unit: 'm' }, { name: 'Gravity', mix: [5, 10], base: -20, unit: '% g' }],
      goals: [{ want: [100, 100], cue: 'done', done: 'A hundred metres out, one full g.' }],
    })),

  starmap: P('The wire stars', 'Thirty-one beads on wires. Turn the model until it lines up with your star catalogue.',
    dial('Rotate the model to match the catalogue.', {
      theme: 'orrery', dials: [{ name: 'Turn', min: 0, max: 11, at: 2, wrap: 1 }, { name: 'Tilt', min: 0, max: 8, at: 7 }],
      gauges: [{ name: 'Turn error', mix: [30, 0], base: -210, unit: '°' }, { name: 'Tilt error', mix: [0, 10], base: -30, unit: '°' }],
      goals: [{ want: [0, 0], pre: 'align', cue: 'match' }],
    }),
    scan('Follow the fine filament from the centre to its other end.', { theme: 'stars', kinds: { e: { name: '40 Eridani', look: 'linked', want: 1, at: [760, 190], cue: 'home' }, s: { name: 'another star', look: 'star', n: 12, no: 'No filament leads there.' } } }),
    lab('Add your own address.', { theme: 'bench', objs: objs('m:Star model:orrery'), tools: tools('w:Solder wire:wrench', 'x:Wax:blob'), steps: seq(['w>m', 'A wire from Tau Ceti to Sol.', { fx: 'zap' }], ['x>m', 'A blob of wax for our own Petrova line.', { st: 'on' }]), early: 'The wax needs a wire to sit on.' })),

  hullsample: P('Hull sample', 'Cut a disc from an empty tank for your neighbours to study.',
    beat('Chisel around the circle.', { theme: 'chisel', rounds: [{ n: 4, kind: 'tap', speed: 0.9, pre: 'cut', cue: 'slip' }], no: 'The chisel skids.' }),
    path('The disc is drifting off. Go after it.', { theme: 'void', map: ['S...~..', '.~~.~.G', '....~..', '.~~....'], hurt: 'You would tumble past it that way.', goalLook: 'disc', goalName: 'Drifting disc', cues: { end: 'leap' } }),
    beat('Throw it across, then answer the robot.', { theme: 'throw', rounds: [{ n: 1, kind: 'hold', speed: 0.8, zone: 1.4, say: 'A firm, friendly throw.' }, { n: 2, kind: 'tap', speed: 0.7, zone: 1.5, say: 'Wave back.', cue: 'wave' }] })),

  spindrive: P('Spin drive', 'Dimitri\'s engine is a three-sided revolver. Walk it through one cycle.', { partner: 'dimitri' },
    lab('Run one cycle of the spin drive.', {
      theme: 'drive', objs: objs('r:Rotor:rotor'), tools: tools('l:Dim IR:lamp', 't:Turn 120°:gear', 'f:Bright IR:ray', 'c:Squeegee:filter'),
      steps: seq(['l>r', 'Astrophage settles on the first face.', { cue: 'load', st: 'on', fx: 'glow' }], ['t>r', 'The loaded face swings to the exhaust.', { cue: 'turn', fx: 'clunk' }], ['f>r', 'Thrust!', { cue: 'fire', fx: 'heat' }], ['c>r', 'Spent cells wiped away.', { cue: 'clean', st: '' }]),
      early: 'Dimitri wags a finger. Wrong step.', list: 1,
    })),

  seal: P('Testing the seal', 'Let air into the alien tunnel a little at a time and watch whether the pressure holds.',
    dial('Raise the tunnel pressure in stages.', {
      theme: 'gauge', ...bank(['Relief valve', 0, 10, 0, '% atm', 10]),
      goals: [{ want: [20], cue: 'hiss', say: 'Crack the valve. Just a fifth of an atmosphere.' }, { want: [40], cue: 'hold', say: 'Bring it up to match the airlock: 40 percent.' }],
    })),

  hexwall: P('Forty samples', 'The divider is a patchwork of materials. Find the one you can see through.',
    scan('Tap the panels and find the clear one.', {
      theme: 'hex', layout: 'hex', cols: 8, cues: { 0: 'tap', end: 'found' },
      kinds: { a: { name: 'Bronze hex', look: 'hex1', n: 8, soft: 1, no: 'Dull bronze. Rings like a bell.' }, b: { name: 'Grey hex', look: 'hex2', n: 8, soft: 1, no: 'Rough and grey. Opaque.' }, c: { name: 'Green hex', look: 'hex3', n: 7, soft: 1, no: 'Glassy green, but cloudy.' }, d: { name: 'Clear hex', look: 'hex0', n: 1, want: 1 } },
    })),

  beads: P('Molecules in beads', 'Your neighbour is holding up bead models. Each bead stands for one proton.', { partner: 'rocky' },
    lab('Identify each model.', {
      theme: 'tunnel', objs: objs('o:Two rings of eight:beads8', 'n:Seven and three ones:beads7', 'm:The whole set:beadsmany'),
      steps: seq(['o', 'Eight protons in each of two linked rings.', { st: 'on' }], ['n', 'A ring of seven joined to three single beads.', { st: 'on', if: 'q0' }], ['m', 'Twenty-nine of his models beside one of yours.', { st: 'on', if: 'q1' }]),
      asks: [ask('Two linked rings of eight beads. What is it?', ['Oxygen, O₂', 'Water', 'Nitrogen'], { if: 's0', cue: 'o2', why: { 1: 'Water would have two single beads on one ring.', 2: 'Nitrogen has seven protons.' } }),
        ask('Seven protons holding three hydrogens?', ['Ammonia, NH₃', 'Methane', 'Carbon dioxide'], { if: 's1', cue: 'nh3' }),
        ask('Twenty-nine ammonia models for every oxygen model. Meaning?', ['His air is 29 times denser', 'He has 29 friends', 'He likes the number 29'], { if: 's2', cue: 'count' })],
    })),

  clock: P('Six fingers of time', 'The alien clock has five rotors and only six symbols. Learn to read them.', { partner: 'rocky' },
    talk('Read the Eridian numerals.', [
      count(3, [2, 4], { cue: 'base', ask: 'The symbols run ℓ I V λ + ∀ and then roll over.' }),
      count(6, [10, 5], { ask: 'Two rotors now. What comes after five?' }),
      count(8, [12, 7], { cue: 'tick' }),
      count(14, [22, 16]),
      write(9, { ask: 'Show him nine.', cue: 'done' }),
    ])),

  sonar: P('Behind the sheet', 'Test whether Rocky needs light to perceive things.', { partner: 'rocky' },
    lab('Hide a gesture behind different screens.', {
      theme: 'tunnel', objs: objs('a:Aluminium sheet:plate', 'b:Wooden board:board', 'c:Thick foam:foam'), tools: tools('f:Hold up fingers:hand'),
      steps: seq(['f>a', 'He answers with two fingers, straight through the metal.', { st: 'on', fx: 'ping' }], ['f>b', 'Three fingers. He gets that too.', { st: 'on', fx: 'ping', if: [] }], ['f>c', 'Behind sound-deadening foam, he hesitates.', { st: 'on', fx: 'ping', if: [] }]), cues: { 1: 'one', 2: 'two', 3: 'three' },
      asks: [ask('How does Rocky perceive the world?', ['With sound, like passive sonar', 'With infrared eyes', 'By sensing magnetic fields'], { why: { 1: 'Infrared does not pass through aluminium.', 2: 'Foam would not block a magnetic field.' } })],
    })),

  fourier: P('Fingerprints of sound', 'Each Eridian word is a chord. Pull the chords apart into their notes.',
    talk('Match each recorded chord on the keys.', [echo('me', { cue: 'one', learn: [] }), echo('good', { cue: 'two', learn: [] }), echo('sleep', { learn: [] }), echo('life', { cue: 'done', learn: [] })], { theme: 'wave', hidden: 1 })),

  vocab: P('First words', 'Trade your first words. Play each chord back so the translator remembers it.', { partner: 'rocky' },
    talk('Build a shared vocabulary.', [
      echo('one'), echo('two'), echo('three', { cue: 'num' }),
      hear('two', ['one', 'three']),
      echo('yes', { cue: 'yes' }),
      echo('no', { pre: 'no', cue: 'nono' }),
      hear('no', ['yes']), hear('yes', ['no']),
      speak('me good', 'Tell him that you are well.', ['you', 'bad']),
    ])),

  common: P('The same trouble', 'Your translator has a handful of words. Find out why he came.', { partner: 'rocky' },
    talk('Hold your first real conversation.', [
      make('astrophage', 'Name the thing in the vial: the star eater.', ['good', 'no', 'you'], { cue: 'a' }),
      hear('astrophage star bad', ['star eat good', 'me star yes'], { cue: ['b', 'c'], mean: { 'astrophage star bad': 'Astrophage is on my star too, and it is bad.', 'star eat good': 'My star eats well.', 'me star yes': 'Yes, that is my star.' } }),
      hear('where you', ['ask good me', 'where astrophage'], { learn: ['where'], cue: 'd', mean: { 'where you': 'Where do you come from?', 'ask good me': 'Am I well?', 'where astrophage': 'Where is the Astrophage?' } }),
      speak('sol good', 'Tell him your star is Sol, and that all is well.', ['me', 'bad', 'eat'], { learn: ['sol'], cue: ['e', 'f'] }),
      speak('me sleep', 'Tell him you need to sleep.', ['you', 'think', 'star'], { cue: ['g', 'h'] }),
    ])),

  mass: P('Weighing without weight', 'Scales are useless in free fall. Spin the mystery ball against a known mass of water and find the balance point.',
    dial('Slide the pivot and adjust the water until the rig spins true.', {
      theme: 'balance', cues: { 0: 'spin', end: 'done' },
      dials: [{ name: 'Water', min: 1, max: 8, at: 2 }, { name: 'Arm ratio', min: 1, max: 4, at: 1 }],
      gauges: [{ name: 'Torque balance', mix: [50, 75], base: -325, unit: 'g·arm' }, { name: 'Water used', mix: [50, 0], unit: 'g' }],
      goals: [{ want: [0, 250], done: 'Balanced. The ball is 325 grams.' }],
    })),
};
