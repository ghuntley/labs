import { objs, tools, seq, ask, P, talk, lab, dial, scan, path, fly, hear, speak, make } from './dsl.js';

export default {
  blackpanel: P('Blackpanel', 'Assemble Redell\'s breeder: a sheet of black foil, a pane of glass and a few cheap tricks.', { partner: 'redell' },
    lab('Build one blackpanel from the bottom up.', {
      theme: 'bench', objs: objs('f:Frame:frame'), tools: tools('b:Black foil:foil', 'g:Glass:plate', 'm:Magnet:magnet', 'i:IR filter:filter', 'c:Cooling fan:gear'),
      steps: seq(['b>f', 'Foil lines the tray and drinks the sunlight.', { fx: 'use', st: 'dark' }], ['g>f', 'Glass seals the heat inside.', { cue: 'foil', st: 'on' }], ['m>f', 'A weak magnet gives the cells a pole to follow.', { fx: 'zap' }], ['i>f', 'A filtered pinhole mimics a CO₂ atmosphere.', { cue: 'magnet', fx: 'glow' }]),
      traps: { 'c>f': 'Cooling defeats the purpose. It has to pass 100 °C.' }, early: 'Redell sighs. Layers go on in order.', list: 1,
      asks: [ask('Half a microgram per square metre each day. For 1000 kg a day you need…', ['Two trillion square metres', 'Two billion square metres', 'Two million square metres'], { cue: 'done', why: { 1: '1000 kg is a trillion micrograms. Divide by a half.', 2: 'Off by a factor of a million.' } })],
    })),

  explain: P('Explaining radiation', 'Rocky has no word for radiation. Build the idea out of words you share.', { partner: 'rocky' },
    talk('Explain what killed his crew.', [
      speak('small many', 'Start small: space is full of countless tiny particles.', ['big', 'air', 'eat'], { cue: 'a' }),
      speak('small go time small', 'They move incredibly fast: "small go, time small".', ['big', 'sleep', 'heat'], { cue: 'b', alt: ['small go small time'] }),
      hear('no see', ['no air', 'big see'], { mean: { 'no see': 'I cannot perceive them.', 'no air': 'There is no air.', 'big see': 'I see something big.' } }),
      make('radiation', 'Coin a word for radiation.', ['life', 'heat', 'stop'], { cue: 'c' }),
      speak('radiation cell die', 'Tell him radiation kills cells.', ['good', 'sleep', 'make']),
    ])),

  shield: P('Shielding the workshop', 'Pack Astrophage around Rocky\'s workshop so that no cosmic ray finds a way in. You spot the gaps; Rocky fills them.', { partner: 'rocky' },
    scan('Mark each gap in the shielding for Rocky to fill.', {
      theme: 'shield', layout: 'ring', guide: 1, split: 1, lead: 1, me: 0, cues: { 0: 'start', 1: 'gap', end: 'done' },
      kinds: { g: { name: 'Gap', look: 'gap', n: 4, want: 1 }, w: { name: 'solid shielding', look: 'block', n: 8, no: 'That section is already shielded.' } },
    })),

  hearlight: P('Hearing light', 'Rocky has just worked out something impossible about you.', { partner: 'rocky' },
    talk('Explain sight to someone who has never had it.', [
      hear('you see light ask', ['you make light ask', 'you see me ask'], { cue: 'a', mean: { 'you see light ask': 'Do you perceive light?', 'you make light ask': 'Do you make light?', 'you see me ask': 'Can you perceive me?' } }),
      speak('yes me see', 'Yes, you can see.', ['no', 'sleep', 'eat'], { cue: 'b' }),
      make('amaze', 'Catch his word for astonishment: a big thought.', ['small', 'sleep', 'bad'], { cue: 'c' }),
      hear('light go you see', ['light stop me see', 'light bad'], { cue: 'd', mean: { 'light go you see': 'Light passed through that panel, so you chose it.', 'light stop me see': 'I chose it because it stops light.', 'light bad': 'Light is harmful.' } }),
    ])),

  ball: P('A room for one', 'Help Rocky design a vessel that lets him visit your side of the wall.', { partner: 'rocky' },
    lab('Fit out the travel ball. You choose; Rocky builds.', {
      theme: 'tunnel', split: 1, objs: objs('b:Ball:ball', 'h:Air inside:gauge'),
      tools: tools('p:Pick a shape:hand:0', 'x:Xenonite panels:plate:1', 'c:Astrophage cooler:cooler:1', 'm:Magnets:magnet:1'),
      steps: seq(['p>b', 'Twelve pentagons around a cooler core: strong and nearly round.', { st: 'on', cue: 'cool' }], ['x>b', 'Rocky fuses twelve clear panels.', { cue: 'panel', fx: 'clunk' }], ['c>h', 'A cooler soaks up the excess heat.', { st: 'on', fx: 'cool' }], ['m>b', 'Magnets inside and out let him roll it along.', { cue: 'done', fx: 'zap' }]),
      early: 'That part has to wait.',
    })),

  tour: P('The grand tour', 'Show your guest around the lab. He wants to know what everything is.', { partner: 'rocky' },
    path('Lead Rocky to the instruments, then on toward the next room.', {
      theme: 'float', map: ['S..#...', '.#...#b', '.#.a.#.', '...#..G'],
      items: { a: { name: 'Microscope', look: 'scope', cue: ['scope', 'scope2'] }, b: { name: '3D printer', look: 'printer', cue: ['printer', 'printer2'] } },
      goalLook: 'hatch', goalName: 'Next room', cues: { end: 'more' }, notYet: 'He has not seen everything yet.',
    })),

  haul: P('Moving day', 'Rocky travels light, for a given value of light. Haul his bags to the dormitory, two at a time.', { partner: 'rocky' },
    path('Carry every bag home. You can manage two at once.', {
      theme: 'float', carry: 2, map: ['H..#..a', '...#.b.', '.S.....', '...#c.d'],
      items: { a: { name: 'Duffel', look: 'bag' }, b: { name: 'Heavy duffel', look: 'bag' }, c: { name: 'Tool roll', look: 'bag' }, d: { name: 'Another duffel', look: 'bag' } },
      cues: { 1: 'bag1', 2: 'bag2', 3: 'bag3', 4: 'bag4', end: 'done' }, full: 'Two is plenty. Drop these off first.',
    })),

  gift: P('A one-way trip', 'Sooner or later you have to tell Rocky that you are not going home.', { partner: 'rocky' },
    talk('Tell Rocky the truth about your mission.', [
      make('fuel', 'Find a word for fuel: what a ship eats.', ['sleep', 'air', 'big']),
      speak('no fuel home', 'Tell him you have no fuel for the trip home.', ['many', 'good', 'sleep'], { cue: 'a' }),
      hear('why you go', ['where you go', 'why me go'], { cue: ['b', 'c'], mean: { 'why you go': 'Why did you come at all?', 'where you go': 'Where are you going?', 'why me go': 'Why should I leave?' } }),
      hear('you good', ['you bad', 'me good'], { cue: ['d', 'e', 'f'], mean: { 'you good': 'You are a good human.', 'you bad': 'You are a bad human.', 'me good': 'I am well.' } }),
      hear('me give fuel', ['me eat fuel', 'you give fuel'], { cue: 'g', mean: { 'me give fuel': 'I can give you fuel.', 'me eat fuel': 'I eat fuel.', 'you give fuel': 'You should give me fuel.' } }),
    ])),

  course: P('Plotting a course', 'Six planets circle Tau Ceti. Find the one the Astrophage visits and fly there.', { partner: 'rocky' },
    scan('Which planet does the Petrova line reach?', { theme: 'stars', layout: 'row', cues: { 0: 'scan' }, kinds: { p: { name: 'a barren planet', look: 'rock', n: 5, no: 'No infrared trail leads there.' }, e: { name: 'Tau Ceti e', look: 'green', want: 1, slot: 2, say: 'The third planet. The line ends there.' } } }),
    fly('Burn, coast, and brake into orbit.', { theme: 'orbit', from: [8, 48], to: [[40, 30, 7], [84, 18, 7]], slow: 3, cues: { 1: 'plot', end: ['check', 'done'] }, says: ['Coasting.'] })),

  spectrum: P('Reading the air', 'Match the absorption lines in Adrian\'s light to known gases.', { partner: 'rocky' },
    lab('Identify each set of lines.', {
      theme: 'panel', objs: objs('a:Strongest lines:lines1', 'b:Second lines:lines2', 'c:Faint lines:lines3'),
      steps: seq(['a', 'Deep bands at 4.26 and 15 microns.', { st: 'on' }], ['b', 'A clear band at 3.3 and 7.7 microns.', { st: 'on', if: 'q0' }], ['c', 'A trace of something inert.', { st: 'on', if: 'q1' }]),
      asks: [ask('The dominant gas is…', ['Carbon dioxide', 'Oxygen', 'Nitrogen'], { if: 's0', cue: 'co2', ref: [[0.29, 0.77, 0.54], [0.1, 0.62], [0.4, 0.9]] }), ask('And seven percent is…', ['Methane', 'Helium', 'Water vapour'], { if: 's1', cue: ['ch4', 'ar'], ref: [[0.14, 0.61], [0.35, 0.85], [0.25, 0.45, 0.8]] }), ask('The last one percent?', ['Argon', 'Hydrogen', 'Chlorine'], { if: 's2', ref: [[0.86, 0.41], [0.2, 0.5, 0.7], [0.3, 0.65]], say: 'Argon. An unremarkable leftover beside a remarkable amount of methane.' })],
    })),

  sampler: P('Go get', 'The sampler sits out on the hull. Try not to spend all day admiring the view.', { partner: 'rocky' },
    path('Fetch the sampler and bring it back inside.', {
      theme: 'hullgreen', tether: 3, carry: 1, map: ['H..~...', '.#.~.#.', '...a..s', '.#...#.'],
      items: { a: { name: 'The view', look: 'green', opt: 1, cue: ['look', 'look2', 'push'] }, s: { name: 'Sampler', look: 'sampler', skill: 'hold', cue: 'got' } },
      hurt: 'Nothing to hold there.',
    })),

  count: P('Headcount', 'Compare the Astrophage in the sampler with the kind you know, then tally which way it was flying.', { partner: 'rocky' },
    lab('Run the comparison.', {
      theme: 'bench', objs: objs('s:Sample:vial', 'o:Outbound:countout', 'i:Inbound:countin'), tools: tools('d:DNA test:chip', 'c:Counter:ray'),
      steps: [{ do: 'd>s', id: 'd', say: 'The markers match perfectly.', cue: 'dna', st: 'on', fx: 'zap' }, { do: 'c>o', id: 'o', if: 'd', say: 'Outbound: 4,210 cells.', st: 'on' }, { do: 'c>i', id: 'i', if: 'd', say: 'Inbound: 4,190 cells.', st: 'on' }],
      traps: { 'c>s': 'Count each direction separately.', 'd>o': 'Test the sample itself.', 'd>i': 'Test the sample itself.' },
      asks: [ask('Each cell that reaches Adrian should return as two. What do equal counts mean?', ['Half the returning cells are going missing', 'The counter is broken', 'They stopped breeding'], { cue: ['count', 'count2'], why: { 1: 'You checked it twice.', 2: 'Then the population would be collapsing, and the line is steady.' } })],
    })),

  microbes: P('Teeming', 'Look closer at the sampler residue.', { partner: 'rocky' },
    scan('Find each new kind of living thing.', {
      theme: 'scope', cues: { 1: 'c1', 2: 'c2', 3: 'c3' },
      kinds: { a: { name: 'Swimmer', look: 'swimmer', want: 1, move: 1, say: 'Something with a tail, swimming.' }, b: { name: 'Spiral', look: 'spiral', want: 1, move: 1, say: 'A corkscrew, turning as it goes.' }, c: { name: 'Cluster', look: 'cluster', want: 1, move: 1, say: 'A cluster of cells holding together.' }, d: { name: 'plain Astrophage', look: 'dot', n: 10, no: 'Ordinary Astrophage. Look for something else.' } },
    }),
    talk('Work out with Rocky what all this life means.', [
      speak('life make air', 'Tell him living things are making the methane.', ['star', 'stop', 'cold'], { cue: 'c4' }),
      hear('life eat astrophage', ['astrophage eat life', 'life make astrophage'], { cue: 'c5', mean: { 'life eat astrophage': 'Some of this life eats Astrophage.', 'astrophage eat life': 'Astrophage eats this life.', 'life make astrophage': 'This life makes Astrophage.' } }),
      make('predator', 'Coin a word for a predator: an eater of life.', ['make', 'stop', 'small']),
    ])),

  altitude: P('How deep?', 'Measure the height of the infrared glow in Adrian\'s clouds. You aim one sight line and read the other; Rocky does the reverse.', { partner: 'rocky' },
    dial('Triangulate the glow together. Follow Rocky\'s calls and call his.', {
      theme: 'atmo', split: 1, blind: 1, cues: { 0: 'glow', end: 'done' },
      dials: [{ name: 'Sight line A', min: 0, max: 12, at: 3, role: 0 }, { name: 'Sight line B', min: 0, max: 12, at: 9, role: 1 }],
      gauges: [{ name: 'Error on A', mix: [1, 0], base: -8, unit: '°', see: 1 }, { name: 'Error on B', mix: [0, 1], base: -5, unit: '°', see: 0 }],
      goals: [{ want: [0, 0], done: 'The breeding layer sits at 91.2 km.' }],
    })),

  plan: P('Gone fishing?', 'The predator lives nine kilometres below the lowest safe orbit. Work out how to reach it.', { partner: 'rocky' },
    talk('Talk the plan through with Rocky.', [
      hear('ship down', ['ship up', 'ship stop'], { cue: 'fall', mean: { 'ship down': 'If we slow down, the ship falls.', 'ship up': 'The ship climbs away.', 'ship stop': 'The ship just stops.' } }),
      speak('no down', 'Agree: we must not fly down there.', ['go', 'ship', 'yes']),
      hear('heat air danger', ['cold air good', 'heat ship good'], { cue: 'burn', mean: { 'heat air danger': 'Engine heat in the air is dangerous.', 'cold air good': 'Cold air is fine.', 'heat ship good': 'Warming the ship is good.' } }),
    ]),
    dial('Tilt the ship so its thrust holds it up without burning the line.', {
      theme: 'tilt', dials: [{ name: 'Tilt', min: 0, max: 9, at: 0 }, { name: 'Throttle', min: 0, max: 10, at: 3 }],
      gauges: [{ name: 'Lift', mix: [-1, 2], unit: '' }, { name: 'Line clearance', mix: [2, 0], unit: 'm' }],
      goals: [{ want: [9, 6], cue: 'tilt', done: 'Thirty degrees off vertical. The exhaust misses the chain.' }],
    }),
    talk('Ask Rocky for a line.', [speak('make many same', 'Ask him to make a chain: "make many same".', ['eat', 'big', 'stop'], { cue: ['chain', 'done'] })])),
};
