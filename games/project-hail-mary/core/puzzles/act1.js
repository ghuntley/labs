import { objs, tools, seq, any, ask, P, lab, dial, scan, path, beat, bank } from './dsl.js';

export default {
  explore: P('The round room', 'Find out where you are. Look around, then try the only way out.',
    path('Look around the room, then climb to the hatch.', {
      theme: 'cabin', map: ['..b..', '#...#', 'a.S.c', '.....', '..G..'],
      items: { a: { name: 'Hammock bed', look: 'bed', cue: 'bed' }, b: { name: 'Robot arms', look: 'arms', cue: 'arms' }, c: { name: 'The other beds', look: 'shroud', cue: 'crew' } },
      goalLook: 'hatch', goalName: 'Hatch', notYet: 'Have a proper look around first.', cues: { end: 'hatch' },
    })),

  droptest: P('Measuring gravity', 'Drop a test tube from the table and stop the watch as it lands. One drop proves nothing, so take several.',
    beat('Stop the watch the instant the tube lands.', {
      theme: 'drop', no: 'Too sloppy. Drop it again.',
      rounds: [{ n: 2, kind: 'stop', speed: 0.9, cue: 'again', say: 'The table is 91 cm high.' }, { n: 3, kind: 'stop', speed: 1, cue: 'done' }],
    }),
    lab('Work out what the timing means.', {
      theme: 'bench', objs: objs('t:Test tube:tube', 'w:Stopwatch:watch', 'm:Tape measure:tape'),
      asks: [ask('A fall of 0.91 m took 0.348 s. g = 2d / t². What is g?', ['About 15 m/s²', 'About 9.8 m/s²', 'About 5 m/s²'], { why: { 1: 'That is Earth. Check the arithmetic: 1.82 / 0.121.', 2: 'You forgot to square the time.' }, say: 'Fifteen. Half again as heavy as home.' })],
    })),

  pendulum: P('The pendulum', 'A swinging weight keeps better time than your thumb. Count its swings upstairs, then again one deck down.',
    beat('Tap each time the pendulum passes the middle.', {
      theme: 'pendulum', no: 'Lost count. Pick up the rhythm again.',
      rounds: [{ n: 4, kind: 'tap', speed: 0.8, cue: 'half', say: 'In the lab.' }, { n: 4, kind: 'tap', speed: 0.8, cue: 'low', say: 'Four and a half metres lower.' }],
    }),
    lab('What does the same count on both decks tell you?', {
      theme: 'board', objs: objs('p:Pendulum:pendulum', 'c:Centrifuge sketch:ring'),
      asks: [ask('In a centrifuge, what should happen further from the hub?', ['Gravity gets stronger', 'Gravity gets weaker', 'Nothing changes'], { why: { 1: 'Spin gravity grows with radius: a = ω²r.', 2: 'Only real gravity, or thrust, is the same everywhere.' } }),
        ask('So the pull you feel is…', ['Not from any centrifuge people could build', 'From a small spinning room', 'Ordinary Earth gravity'], { say: 'The centrifuge idea is dead.' })],
    })),

  arclight: P('ArcLight at Venus', 'Steer the probe through the Petrova line and study what its microscope sends home.',
    scan('Sweep through the line and collect samples.', {
      theme: 'sky', cues: { end: 'move' },
      kinds: { dust: { name: 'a dust mote', look: 'mote', n: 7, soft: 1, no: 'Ordinary dust, drifting with the solar wind.' }, dot: { name: 'Black dot', look: 'dot', n: 3, want: 1, move: 1, say: ['A perfectly black speck.', 'Another. Exactly the same size.', 'A third. They are all ten microns.'] } },
    }),
    lab('Decide what the specks are.', {
      theme: 'scope', objs: objs('d:Black dots:dots'),
      steps: seq(['d', 'Frame one: a loose scatter.', { st: 'on', fx: 'look' }], ['d', 'Frame two: every dot has shifted.', { fx: 'look' }], ['d', 'Frame three: they moved in different directions.', { fx: 'look' }]),
      asks: [ask('Dust drifts together. These go their own ways. Why?', ['They are propelling themselves', 'The camera shook', 'The solar wind pushed them'], { cue: 'done', why: { 1: 'A shaken camera moves every dot the same way.', 2: 'Wind pushes everything downwind.' } })],
    })),

  quiz: P('Lightning round', 'Toss the beanbag to whoever has the right answer. Or the cheekiest.',
    lab('Who gets the beanbag?', {
      theme: 'class', objs: objs('j:Jeff:kid', 'l:Larry:kid2', 'a:Abby:kid3'),
      asks: [ask('What is the real name of the North Star?', ['Jeff: "Polaris!"', 'Larry: "Sirius!"', 'Abby: "Betelgeuse!"'], { cue: 'a1', why: { 1: 'Sirius is the brightest, not the northern one.', 2: 'Betelgeuse is in Orion.' } }),
        ask('Name three kinds of rock.', ['Larry: "Igneous, sedentary, metamorphic!"', 'Jeff: "Big, small and medium!"', 'Abby: "Pass!"'], { cue: ['a2', 'q3', 'a3'], say: 'Sedimentary. Close enough for partial credit.' }),
        ask('Which star is closest to Earth?', ['Larry: "The sun!"', 'Abby: "Alpha Centauri!"', 'Jeff: "The moon!"'], { cue: ['a3b', 'q4'], why: { 1: 'Four light-years. There is one eight light-minutes away.', 2: 'The moon only borrows its light.' } }),
        ask('Who can tell me the radius of the Earth?', ['Abby has her hand up', 'Jeff is hiding', 'Larry is asleep'], { cue: 'a4' })],
      cues: { 0: 'q1', 1: 'q2' },
    })),

  probe: P('Fourteen latches', 'Open the sample and find out what these dots are made of.',
    beat('Release the latches on the sample container.', { theme: 'latch', rounds: [{ n: 4, kind: 'tap', speed: 0.8, zone: 1.3 }], no: 'The latch sticks. Try again.' }),
    lab('Test the dots with every instrument.', {
      theme: 'bench', objs: objs('d:Sample:dots'),
      tools: tools('x:X-rays:ray', 'h:Heat to 2000°:flame', 'l:Light:lamp', 'm:Weigh:weight'),
      steps: any(['x>d', 'Nothing passes through. The dots are opaque to x-rays.', { cue: 'xray', fx: 'zap', fact: 'Opaque to x-rays' }],
        ['h>d', 'Unharmed at two thousand degrees.', { cue: 'heat', fx: 'heat', fact: 'Survives 2000 °C' }],
        ['l>d', 'It darts off, leaving an infrared glow behind it.', { cue: 'light', fx: 'glow', st: 'on', fact: 'Moves by emitting infrared' }],
        ['m>d', 'Twenty picograms. Far too light for the energy it throws around.', { fx: 'look', fact: 'Mass 20 picograms' }]),
      asks: [ask('Where could that much energy come from in so little mass?', ['Converting mass itself into energy', 'Burning stored fat', 'A tiny battery'], { why: { 1: 'Chemistry falls short by a factor of millions.', 2: 'No battery comes close.' } })],
    })),

  sunspots: P('Sunspots', 'Track a group of sunspots across the face of the star to learn how fast it turns.',
    scan('Mark the same sunspot group in each image.', {
      theme: 'sun', waves: [0, 1, 2].map(i => ({ say: i ? `Image ${i + 1}, taken ${i * 6} hours later.` : 'Image 1. Find the dark group of spots.', kinds: { g: { name: 'Spot group', look: 'spot', want: 1, at: [300 + i * 190, 280], say: ['Marked.', 'It has moved a long way in six hours.', 'Nearly at the limb already.'] }, f: { name: 'a flare', look: 'flare', n: 4, no: 'That is a bright flare. Find the dark group.' } } })),
    }),
    dial('Fit a rotation period to your marks.', {
      theme: 'sun', ...bank(['Rotation period', 1, 30, 25, 'days']),
      goals: [{ want: [2], tol: 0, done: 'One turn every two days. Our sun takes about twenty-five.' }], cues: { end: 'done' },
    })),

  needle: P('A scientific stick', 'Nothing gets through the shell. Try the oldest tool in science: poke it.',
    scan('Catch a moving cell with the nanosyringe.', {
      theme: 'scope', skill: 'tap', cues: { bad: 'miss', end: 'done' },
      kinds: { c: { name: 'Cell', look: 'dot', n: 3, want: 1, move: 1, say: ['It went clear!', 'Another one, punctured.', 'Three for three.'] }, b: { name: 'an air bubble', look: 'bubble', n: 5, no: 'Just an air bubble.' } },
    }),
    lab('Analyse what leaked out.', {
      theme: 'bench', objs: objs('s:Lysed cell:vial'), tools: tools('a:Spectrometer:ray'),
      steps: seq(['a>s', 'Hydrogen and oxygen, two to one, with traces of carbon.', { fx: 'zap', st: 'on' }]),
      asks: [ask('What is the cell mostly made of?', ['Water', 'Ammonia', 'Liquid methane'], { why: { 1: 'Ammonia would show nitrogen.', 2: 'There is hardly any carbon.' } })],
    })),

  shipcheck: P('Ship\'s inventory', 'Read the status panels and work out what kind of mission this is.',
    lab('Inspect the ship\'s systems.', {
      theme: 'panel', objs: objs('f:Fuel:gauge', 'b:Beetles:beetle', 's:Storage:chip', 'h:Hull:ship'),
      steps: [...any(['f', '20,906 kg of Astrophage, burning 6.045 g every second.', { cue: 'fuel', st: 'on', fact: 'About 40 days of fuel' }], ['b', 'Four unmanned probes in the nose.', { cue: 'beetles', st: 'on' }], ['h', 'Every hull sensor reads 96.415 °C.', { st: 'on', info: 1 }]),
        { do: 's', id: 'st', if: 'a1', say: 'Five terabytes each and nothing else aboard.', cue: 'store', st: 'on', wait: 'Open the beetle panel first.' }],
      asks: [ask('Forty days of fuel, and four probes full of memory. What is the plan?', ['The probes go home. The crew does not.', 'Refuel here and fly home', 'Wait for a rescue ship'], { why: { 1: 'There is no refinery aboard.', 2: 'Nobody else has a ship like this.' } })],
    })),

  lure: P('Why Venus?', 'In a pitch-dark closet, offer your three cells different things Venus has and see which one they chase.',
    lab('Find what attracts Astrophage.', {
      theme: 'closet', objs: objs('c:Three cells:dots'),
      tools: tools('l:Visible LED:lamp', 'h:462° bulb:flame', 'f:CO₂ filter:filter', 'm:Magnet:magnet'),
      steps: seq(['l>c', 'They sit perfectly still.', { cue: 'led', fx: 'glow' }], ['h>c', 'Venus is hot, but heat alone does not tempt them.', { cue: 'hot', fx: 'heat' }], ['f>c', 'All three race toward the carbon dioxide signature!', { cue: 'co2', fx: 'zap', st: 'on' }]),
      traps: { 'm>c': 'A magnet steers them near the sun. It is not what Venus offers.' }, early: 'Rule out the obvious things first: light, then heat.', soft: 1,
    })),

  shemp: P('Counting in the dark', 'Your cells have escaped into the closet. Sweep the walls with infrared goggles.',
    scan('Find every warm speck.', {
      theme: 'ir', cues: { 1: 'one', 3: 'three', 4: 'four' },
      kinds: { c: { name: 'Warm speck', look: 'ember', n: 4, want: 1, say: ['Larry.', 'Curly.', 'Moe.', '…and one more.'] }, n: { name: 'sensor noise', look: 'noise', n: 9, no: 'Noise in the goggles. Look for a steady glow.' } },
    }),
    lab('Put the life cycle in order.', {
      theme: 'board', objs: objs('a:Charge at the sun:star', 'b:Ride out from the pole:pole', 'c:Seek carbon dioxide:planet', 'd:Divide in two:dots', 'e:Fly back to bright light:lamp'),
      steps: seq(['a', 'Soak up energy on the sun.', { st: 'on' }], ['b', 'Follow the magnetic field out of the pole.', { st: 'on' }], ['c', 'Home in on the CO₂ signature.', { st: 'on' }], ['d', 'Breed.', { st: 'on' }], ['e', 'Head home to recharge.', { st: 'on' }]),
      early: 'That comes later in the cycle.', shuffle: 1,
    })),

  cluster: P('The spreading dark', 'Follow the infection from star to star. It never jumps more than eight light-years.',
    path('Trace the infection through the cluster to the one healthy star.', {
      theme: 'stars', map: ['S.a..#.', '.#.#.#.', '.b.#.c.', '.#...#.', '#..d..G'],
      items: { a: { name: 'Wilted star', look: 'sick', cue: 'spread' }, b: { name: 'Sirius', look: 'sick', say: 'Sirius dimmed next.' }, c: { name: 'Epsilon Eridani', look: 'sick', say: 'And on to Epsilon Eridani.' }, d: { name: 'Dimmed neighbour', look: 'sick', say: 'Every neighbour is infected.' } },
      goalLook: 'star', goalName: 'Healthy star', cues: { end: 'found' }, notYet: 'Trace the whole spread first.',
    })),

  drift: P('Zero g', 'Everything you left lying around is now floating. Push off gently and gather it up.',
    path('Collect the drifting clutter.', {
      theme: 'float', map: ['a...#..', '.#..#.b', '...S...', '.#.##..', 'c....d.'],
      items: { a: { name: 'Notebook', look: 'book' }, b: { name: 'Wrench', look: 'wrench' }, c: { name: 'Food pouch', look: 'pouch' }, d: { name: 'Jumpsuit', look: 'suit' } },
      cues: { 1: 'first', 2: 'bump', end: 'done' },
    })),

  petrova: P('Petrovascope', 'Mask the glare of Tau Ceti and look for the telltale infrared.',
    dial('Slide the occluder over the star.', { theme: 'ir', ...bank(['Occluder X', 0, 10, 1, ''], ['Occluder Y', 0, 10, 8, '']), goals: [{ want: [6, 4], done: 'The glare is gone.' }] }),
    scan('Search the darkened field.', {
      theme: 'ir', waves: [
        { kinds: { a: { name: 'Infrared arc', look: 'arc', want: 1, at: [560, 260], cue: 'arc' }, n: { name: 'noise', look: 'noise', n: 6, soft: 1, no: 'Background noise.' } } },
        { say: 'Keep watching.', kinds: { f: { name: 'Flash', look: 'flash', want: 1, at: [700, 220], cue: 'flash' }, n: { name: 'noise', look: 'noise', n: 5, soft: 1 } } },
        { kinds: { f: { name: 'Brighter flash', look: 'flash', want: 1, at: [690, 230], size: 1.6, cue: 'flash2' }, n: { name: 'noise', look: 'noise', n: 5, soft: 1 } } },
        { kinds: { c: { name: 'Cut-off arc', look: 'cut', want: 1, at: [640, 250], cue: 'cut' } } },
      ],
    })),
};
