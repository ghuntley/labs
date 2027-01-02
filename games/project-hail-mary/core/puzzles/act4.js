import { objs, tools, seq, ask, P, talk, lab, dial, scan, path, fly, beat, grow, hear, speak, make, bank } from './dsl.js';

export default {
  hover: P('Hovering on fire', 'Stand the ship on its tail above Adrian and hold it there while the chain pays out.', { partner: 'rocky' },
    fly('Brake hard and bring the ship to the hover point.', { theme: 'atmo', from: [6, 14], v: [6, 0], pull: [0, 1], to: [[50, 26, 8]], cues: { 0: 'burn', end: 'glow' } }),
    fly('Hold position inside the band. Gravity keeps pulling you down.', { theme: 'atmo', mode: 'hold', from: [50, 26], zone: [50, 28, 9], pull: [0, 1], hold: 8, gusts: 1, cues: { 1: ['glow2', 'warn'], 3: 'ignore', 5: 'hold' } }),
    beat('Release the spools one after another.', { theme: 'spool', rounds: [{ n: 3, kind: 'tap', speed: 0.9, pre: 'drop', cue: 'spool' }, { n: 3, kind: 'tap', speed: 1.1, cue: 'closed' }], no: 'The spool snags. Release on the beat.' })),

  winch: P('Reeling in', 'Cross the hull under thrust and haul ten kilometres of chain back aboard.', { partner: 'rocky' },
    path('Haul yourself to the winch.', { theme: 'hullfire', tether: 2, map: ['S...~..', '.~~.~.G', '......~'], hurt: 'The hull is scorching there.', goalLook: 'winch', goalName: 'Winch', cues: { 0: 'climb', end: 'start' } }),
    beat('Keep the winch in its safe band.', { theme: 'winch', no: 'The chain judders. Ease back into the band.', rounds: [{ n: 3, kind: 'hold', speed: 0.8, cue: 'fast' }, { n: 3, kind: 'hold', speed: 1.2, cue: ['near', 'calm', 'calm2'] }, { n: 2, kind: 'stop', speed: 0.7, zone: 1.2, say: 'Slow down for the sampler.', cue: 'got' }] })),

  breach: P('Runaway fuel', 'Something is still pushing the ship. Find it and cut it loose.', { partner: 'rocky' },
    scan('Search the hull cameras for damage.', { theme: 'hullcam', cues: { end: ['look', 'why'] }, kinds: { h: { name: 'Breach', look: 'breach', want: 1, at: [330, 360] }, p: { name: 'intact plating', look: 'plating', n: 8, no: 'Plating intact there.' } } }),
    lab('Jettison the breached bays.', {
      theme: 'panel', objs: objs('a:Bay 1:fuel', 'b:Bay 2:fuel:bad', 'c:Bay 3:fuel', 'd:Bay 4:fuel'), tools: tools('j:Jettison:switch'),
      steps: seq(['j>b', 'Bay 2 falls away. Now bay 4 is venting too.', { cue: ['jett2', 'more'], st: { b: 'gone', d: 'bad' }, fx: 'clunk' }], ['j>d', 'Bay 4 is away too.', { st: 'gone', fx: 'clunk' }]),
      cues: { 0: 'jett' }, traps: { 'j>a': 'Bay 1 is sound. Keep that fuel.', 'j>c': 'Bay 3 is sound. Keep that fuel.' }, early: 'Bay 2 first!',
    })),

  rescue: P('Through the fire', 'You are Rocky. Grace is pinned and the only way to him runs through air that burns.', { partner: 'rocky', solo: 'rocky' },
    path('Break out and reach Grace.', { theme: 'rescue', lead: 1, map: ['S.~....', '..~.~~.', '....~..', '~~~.~.G', '.......'], hurt: 'Wreckage blocks the way. Find another.', goalLook: 'grace', goalName: 'Grace', cues: { 0: 'r1' }, marks: { 3: 'r2', 8: 'r3' } }),
    beat('Heave the seat off him.', { theme: 'lift', lead: 1, rounds: [{ n: 3, kind: 'hold', speed: 0.8, zone: 1.3 }], no: 'It slips. Lift again.' })),

  carry: P('Carry him home', 'Drag Rocky through the capsized ship to his airlock.', { solo: 1 },
    path('Get Rocky to the dormitory airlock.', { theme: 'wreck', map: ['S..#....', '.~.#.~~.', '...#..~.', '~.....#G'], hurt: 'Torn metal. You cannot drag him over that.', goalLook: 'hatch', goalName: 'Airlock', cues: { 0: 'lift', end: 'lock' }, marks: { 5: 'drag' } })),

  adrianair: P('A jar of Adrian', 'Recreate the air of Adrian\'s clouds so the sample survives.',
    dial('Mix the gases, then set temperature and pressure.', {
      theme: 'mix', cues: { 0: 'read', end: 'open' },
      ...bank(['CO₂', 0, 20, 0, '%', 5], ['Methane', 0, 10, 0, '%', 1], ['Chiller', 0, 10, 0, '°C', -10, 20]),
      goals: [{ want: [90, 7, null], pre: 'mix', done: 'Ninety percent CO₂, seven methane, argon to fill.' }, { want: [90, 7, -50], say: 'Now chill it to about −51 °C.', done: 'Cold enough. The sampler opens.' }],
    })),

  drill: P('Drilling blind', 'Bore into Rocky\'s enclosure and blow the soot out of his vents.',
    beat('Drill slowly through the xenonite.', { theme: 'drill', rounds: [{ n: 4, kind: 'hold', speed: 0.9, pre: 'drill', cue: 'cam' }], no: 'The bit overheats. Back off.' }),
    scan('The camera is dead. Feel for the jet by watching the levers.', { theme: 'blind', layout: 'grid', cols: 5, cues: { end: 'find' }, kinds: { j: { name: 'Twitching lever', look: 'twitch', want: 1 }, l: { name: 'Still lever', look: 'lever', n: 9, soft: 1, no: 'Nothing moves.' } } }),
    beat('Puff air through each vent.', { theme: 'puff', rounds: [{ n: 5, kind: 'tap', speed: 0.9, zone: 1.2, cue: 'blow' }], no: 'Too gentle.' })),

  awake: P('Back from the brink', 'Rocky is awake, and he wants to know what happened.', { partner: 'rocky' },
    talk('Catch Rocky up on what he missed.', [
      hear('why me home', ['why you sleep', 'where ship go'], { cue: 'a', mean: { 'why me home': 'Why am I back in my own air?', 'why you sleep': 'Why are you asleep?', 'where ship go': 'Where is the ship going?' } }),
      speak('me save you', 'Tell him you carried him to safety.', ['sleep', 'eat', 'stop'], { cue: 'b' }),
      hear('danger you thanks', ['danger me stop', 'thanks ship'], { cue: ['c', 'd', 'e'], mean: { 'danger you thanks': 'You risked yourself for me. Thank you.', 'danger me stop': 'I am in danger. Stop.', 'thanks ship': 'Thank the ship.' } }),
      hear('you make air ask', ['you make ship ask', 'me make air ask'], { cue: ['f', 'g'], mean: { 'you make air ask': 'Did you blow air through me?', 'you make ship ask': 'Did you build a ship?', 'me make air ask': 'Should I make air?' } }),
      hear('me make fix', ['me make eat', 'fix ship good'], { cue: 'h', mean: { 'me make fix': 'My body made that to heal itself.', 'me make eat': 'My body made that to eat.', 'fix ship good': 'The ship is fixed.' } }),
    ])),

  glovebox: P('Five-handed engineering', 'You are Rocky. While the human sleeps, build him a way into his own sample.', { partner: 'rocky', solo: 'rocky' },
    lab('Build the glovebox.', {
      theme: 'tunnel', lead: 1, objs: objs('b:Chamber:box'), tools: tools('x:Xenonite shell:plate', 's:Seal:ring', 'g:Stiff gloves:hand', 'j:Jointed gloves:gear'),
      steps: seq(['x>b', 'A clear shell around the chamber.', { cue: 'g1', st: 'on', fx: 'clunk' }], ['s>b', 'Sealed against both atmospheres.', { fx: 'clunk' }], ['g>b', 'Too stiff at this pressure.', { cue: 'g2' }], ['j>b', 'Segmented joints. Much better.', { cue: 'g3', fx: 'clunk' }]),
      early: 'Wrong order. Think like an engineer.', list: 1,
    })),

  predator: P('Caught in the act', 'Dozens of species share this drop. Watch for the one that eats Astrophage.', { partner: 'rocky' },
    scan('Watch the slide and catch a hunter feeding.', {
      theme: 'scope', cues: { 0: 'p1' }, waves: [
        { cue: 'p3', kinds: { a: { name: 'Amoeba feeding', look: 'feeding', want: 1, move: 1, cue: 'p2' }, b: { name: 'a grazer', look: 'swimmer', n: 5, move: 1, no: 'That one ignores the Astrophage.' }, c: { name: 'a drifting spore', look: 'spiral', n: 4, move: 1, no: 'Just drifting.' }, d: { name: 'Astrophage', look: 'dot', n: 8, soft: 1, no: 'Astrophage, uneaten.' } } },
        { say: 'Isolate the hunters.', need: 3, kinds: { a: { name: 'Amoeba', look: 'amoeba', n: 3, want: 1, move: 1, cue: ['p4'] }, b: { name: 'a grazer', look: 'cluster', n: 6, move: 1, no: 'Wrong species.' } } },
      ],
    })),

  worlds: P('Two other skies', 'Prepare test atmospheres for Venus and Threeworld. You mix; Rocky handles the cold side.', { partner: 'rocky' },
    dial('Mix Venus air, then Threeworld air.', {
      theme: 'mix', split: 1, cues: { 0: ['o2', 'o2b'], end: ['o2c', 'o2d', 'wait'] },
      dials: [{ name: 'Nitrogen', min: 0, max: 10, at: 0, role: 0 }, { name: 'Sulfur dioxide', min: 0, max: 6, at: 0, role: 0 }, { name: 'Chiller', min: 0, max: 12, at: 0, role: 1 }],
      gauges: [{ name: 'Nitrogen', mix: [1, 0, 0], unit: '%' }, { name: 'SO₂', mix: [0, 1, 0], unit: '%' }, { name: 'Temperature', mix: [0, 0, -10], base: 20, unit: '°C' }],
      goals: [{ want: [4, 0, -100], cue: 'venus', say: 'Venus: a little nitrogen, no sulfur dioxide, −100 °C.' }, { want: [8, 4, -80], cue: 'three', say: 'Threeworld: 8% nitrogen, 4% sulfur dioxide, about −80 °C.' }],
    })),

  darkwalk: P('In the dark', 'The ship is black. Rocky can hear the way to the ladder. Follow his calls.', { partner: 'rocky' },
    path('Follow Rocky\'s directions to the ladder.', { theme: 'dark', dark: 1, split: 1, map: ['..G#...', '#.####.', '#....#.', '.###...', '...#S..'], goalLook: 'ladder', goalName: 'Ladder', cues: { 0: 'd1', end: 'd4' }, marks: { 4: 'd2', 7: 'd3' } })),

  generator: P('Six small doors', 'The generators hide behind panels in the storage room. Rocky can hear which ones hum.', { partner: 'rocky' },
    scan('Open the panels Rocky points out.', { theme: 'panels', layout: 'grid', cols: 3, guide: 1, split: 1, cues: { 0: 's1', 1: 's2', 2: 's3', end: 's4' }, kinds: { g: { name: 'Generator panel', look: 'hatchp', n: 3, want: 1 }, e: { name: 'an empty locker', look: 'hatchp', n: 3, no: 'Empty locker.' } } })),

  power: P('Keeping the lights on', 'Weigh the ways to power a dead ship.', { partner: 'rocky' },
    lab('Find a power source that works.', {
      theme: 'bench', split: 1, objs: objs('g:Generator:gen:bad', 'm:Methane idea:flask'), tools: tools('c:Calculate:chip:0', 'f:Clean and reseal:wrench:1', 'a:Rocky\'s fuel:vial:1'),
      steps: seq(['c>m', 'Burning methane gives a pitiful fraction of the thrust needed.', { cue: 'm2', st: 'bad' }], ['f>g', 'Rocky scours the generator clean.', { cue: 'm3', st: '', fx: 'clunk' }], ['a>g', 'Fresh Astrophage. The lights steady.', { st: 'on', fx: 'glow' }]),
      cues: { 0: 'm1' }, idle: 'That will not help here.', early: 'One thing at a time.',
    })),

  beetles: P('Beetle harvest', 'Climb the nose of the spinning ship and unbolt all four probes.', { partner: 'rocky' },
    path('Unbolt the four beetles and bring them in.', {
      theme: 'hullgreen', carry: 4, tether: 3, map: ['..a.b..', '.#...#.', 'c..S..d', '.#.~.#.'],
      items: { a: { name: 'John', look: 'beetle', skill: 'tap' }, b: { name: 'Paul', look: 'beetle', skill: 'tap' }, c: { name: 'George', look: 'beetle', skill: 'tap' }, d: { name: 'Ringo', look: 'beetle', skill: 'tap' } },
      cues: { 0: ['b1', 'b2'], 2: ['b3', 'b4'], 3: ['b5', 'b6'], end: 'b7' }, hurt: 'A slick patch of hull.',
    })),

  mount: P('Borrowed engines', 'Angle three beetles on the hull so their thrust can both push and turn the ship. Rocky sets one while you set the others.', { partner: 'rocky' },
    dial('Set the mounting angles with Rocky.', {
      theme: 'mount', split: 1, cues: { 0: 'k1', end: 'k2' },
      dials: [{ name: 'John', min: 0, max: 6, at: 0, role: 0 }, { name: 'Paul', min: 0, max: 6, at: 6, role: 1 }, { name: 'Ringo', min: 0, max: 6, at: 1, role: 0 }],
      gauges: [{ name: 'John', mix: [15, 0, 0], unit: '°' }, { name: 'Paul', mix: [0, 15, 0], unit: '°' }, { name: 'Net twist', mix: [15, -15, 15], base: -45, unit: '°' }],
      goals: [{ want: [45, 45, 0], done: 'All three canted at forty-five degrees.' }],
    })),

  despin: P('Killing the spin', 'You are Rocky. Grace has blacked out. Fire the beetles against the spin until the ship is still.', { partner: 'rocky', solo: 'rocky' },
    fly('Cancel the roll.', { theme: 'spin', mode: 'spin', lead: 1, v: [4, -2], cues: { 0: 'c1', end: 'c2' } }),
    fly('And the tumble that follows.', { theme: 'spin', mode: 'spin', lead: 1, v: [-3, 5], cues: { end: 'c3' } })),

  steer: P('Flying by voice', 'Only Rocky can command the beetles. Call each burn and he will fire it.', { partner: 'rocky' },
    fly('Call the burns that bring you onto the heading for the Blip-A.', {
      theme: 'space', relay: 1, split: 1, from: [10, 46], to: [[36, 36, 7], [62, 30, 7], [88, 16, 8]], cues: { 0: ['s1', 's2'], 1: ['s3', 's4'], 2: 's5', end: 's6' },
      engines: [{ name: 'John', v: [1, -2], w: 'up' }, { name: 'Paul', v: [1, 2], w: 'down' }, { name: 'Ringo', v: [-2, 0], w: 'left' }, { name: 'All three', v: [3, 0], w: 'right' }, { name: 'Coast', v: [0, 0], w: 'wait' }],
    })),

  limits: P('What kills Taumoeba?', 'Change one condition at a time until you find the killer.', { partner: 'rocky' },
    lab('Test each condition on a fresh culture.', {
      theme: 'bench', objs: objs('t:Culture:dish'), tools: tools('c:Chill to −180°:cooler', 'h:Heat to 107°:flame', 'v:Vacuum:gauge', 'n:Remove CO₂:filter', 'x:Add nitrogen:flask'),
      steps: [{ do: 'c>t', id: 'c', say: 'Alive.', fx: 'cool', fact: 'Survives −180 °C' }, { do: 'h>t', id: 'h', say: 'Alive.', fx: 'heat', fact: 'Survives 107 °C' }, { do: 'v>t', id: 'v', if: ['c', 'h'], say: 'Mostly alive.', cue: 'l1', fact: 'Tolerates vacuum', wait: 'Finish the temperature tests first.' }, { do: 'n>t', id: 'n', if: 'v', say: 'They dwindle slowly.', cue: 'l2', st: 'dim', fact: 'Needs CO₂', wait: 'Physical stresses first: cold, heat, vacuum.' }, { do: 'x>t', id: 'x', if: 'n', say: 'Every cell bursts at once.', cue: ['l3', 'l4'], st: 'bad', fx: 'zap', fact: 'Nitrogen is lethal', wait: 'Take something away before adding something new.' }],
      soft: 1,
      asks: [ask('What do Venus and Threeworld share that Adrian\'s breeding layer lacks?', ['Nitrogen', 'Carbon dioxide', 'Cold'], { cue: 'l5' })],
    })),

  evolve: P('A loophole', 'You cannot change a planet. Explain to Rocky how a microbe can change instead.', { partner: 'rocky' },
    talk('Explain selective breeding.', [
      speak('life many', 'Start with a great many Taumoeba.', ['one', 'star', 'stop']),
      make('predator', 'Remind him what Taumoeba is.', ['make', 'small', 'air']),
      speak('small bad', 'Give them just a little poison.', ['big', 'good', 'heat'], { cue: 'e1' }),
      hear('life same many', ['life stop', 'same ship'], { mean: { 'life same many': 'The survivors make more like themselves.', 'life stop': 'All life ends.', 'same ship': 'It is the same ship.' } }),
      speak('make many', 'Ask Rocky to build lots of tanks. Fast.', ['sleep', 'eat', 'one'], { cue: ['e2', 'e3'] }),
    ])),

  breed: P('Generation by generation', 'Raise the nitrogen a little each generation. Push too hard and you lose the tank.', { partner: 'rocky' },
    grow('Breed a strain that survives 0.6% nitrogen.', { tanks: 5, gens: 8, from: 0, to: 0.6, unit: '%', lucky: 2, split: 1, marks: [[0.3, 'v1'], [0.6, ['v2', 'v3']]], cues: { end: 'v4' } })),

  beacon: P('The beacon', 'Somewhere out there the Blip-A is flashing. Catch the flash and call the bearing.', { partner: 'rocky' },
    scan('Find the flash in the starfield.', { theme: 'stars', cues: { 0: 'f1', end: 'f2' }, kinds: { f: { name: 'Beacon flash', look: 'blink', want: 1, at: [720, 170] }, s: { name: 'a star', look: 'star', n: 22, no: 'A steady star.' } } }),
    talk('Tell Rocky which way to turn.', [speak('turn right up', 'The flash was up and to the right: "turn right up".', ['left', 'down', 'stop'], { pre: 'f3', cue: 'f4', alt: ['turn up right'] })])),
};
