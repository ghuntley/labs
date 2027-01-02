// What each chapter asks you to do between study and Dialog.
// kind selects an engine in praxis.js; the rest dresses it.

export const KINDS = {
  race: 'course', traverse: 'course', navigate: 'course', climb: 'course', drift: 'course', escape: 'course', crevasse: 'course',
  stealth: 'stealth', harvest: 'gather', serve: 'gather', vlor: 'vlor',
  wind: 'rhythm', bells: 'rhythm', scribe: 'rhythm', observe: 'track', pin: 'track', trace: 'track',
  align: 'align', orbit: 'orbit', weigh: 'judge', sort: 'judge', tracks: 'judge', memory: 'memory',
  teglon: 'teglon', graph: 'graph', cake: 'cake', duel: 'duel', faction: 'faction',
};

const A = (title, brief, o = {}) => ({ title, brief, ...o });

export const ACTS = {
  0: A('Take down the interview', 'Strike each word as it reaches the line. An amanuensis misses nothing.', { words: ['shamans', 'stilts', 'speel in', 'Farspark', 'moving picture', 'jeejah', 'Quin', 'Provener'], lanes: 2, bpm: 84 }),
  1: A('Race Lio to Provener', 'Beat Lio through the gates to the meadow door.', { race: true, gates: ['Scriptorium', 'Old Library', 'Cloister', 'Apple tree', 'Clover', 'Beehives', 'Meadow door'] }),
  2: A('Wind the clock', 'Push the capstan on the beat of the Anathem.', { words: ['Push', 'Push', 'Turn', 'Push'], lanes: 2, bpm: 76, sound: 'chant' }),
  3: A('Weigh the evidence', "Is each sign a routine change, or something Orolo didn't expect?", { bins: ['Routine', 'Look closer'], items: [
    ['Slang for the network changed again', 0, 'Names change every decade.'], ['A new power claims to come from the concent', 1, 'The Warden of Heaven is new and borrows the math\'s authority.'],
    ['Jacket tags now show moving pictures', 0, 'Mere bulshytt for market share.'], ['Flec wants to film Provener', 1, 'He follows the Warden of Heaven\'s casts.'],
    ['Magistrates still roam at the new moon', 0, 'An old system of justice.'], ['A speelycaptor that sees through the screens', 1, 'That is why Flec was turned away.']] }),
  4: A('Supper for the Refectory', 'Gather the vegetables and bring them to the kitchen table.', { item: 'carrot', dest: 'Kitchen table', carry: 3 }),
  5: A('Name the iconography', 'Match each Saecular belief to its iconography.', { bins: ['Temnestrian', 'Doxan', 'Yorran', 'Moshianic'], items: [
    ['"Clowns at first, corrupters later."', 0, "From Temnestra's comedy The Cloud-weaver."], ['"Brilliant, but they need a common-sense leader."', 1, 'Useful yet crippled by their gifts.'],
    ['"They are secretly plotting to rule the world."', 2, 'Yorr always schemes.'], ['"They will come forth to usher in a new age."', 3, 'The creed ascendant in the Warden of Heaven.'],
    ['"Admirable minds, poor souls, so cold."', 1, 'Curious and patronizing.'], ['"Guardians of Cnoüs\'s secrets who will save us."', 3, 'Klevan wisdom joined to Penthabrian guardianship.']] }),
  6: A('Ring in Apert', 'Pull each bell-rope as the changes come round.', { lanes: 3, bpm: 96, sound: 'bell', words: ['I', 'II', 'III'] }),
  7: A('Walk the fauxburbs', 'Cross town to the shelter where you grew up.', { race: true, gates: ['Junk by the wall', 'The casinos', 'The prophet', 'Median of blithe', 'Down the hill', 'Two shelter modules', "Jesry's house"] }),
  8: A('Five axes', 'Keep the cutter on the moving curve.', { style: 'trace', label: 'Parametric curve' }),
  9: A('Climb the Praesidium', 'Lead Cord up through the tower to the starhenge.', { race: true, gates: ['Tower stair', 'Portcullis', 'Flying buttress', 'Chronochasm', 'Behind the dials', 'Starhenge', 'The Pinnacle'] }),
  10: A('Follow the light', 'Hold the telescope on the climbing ray.', { style: 'ray', label: 'The ray' }),
  11: A('The pure triangle', 'Turn the rings until the forms of Cnoüs line up.', { style: 'tri' }),
  12: A('Cut eight servings', 'Guide Dath to a square that feeds exactly eight.'),
  13: A('Stand with Lio', 'Read each wind-up and answer from the matching side.', { foe: 'sline' }),
  14: A('Memorize the Book', 'Watch the sequence, then recite it back.', { glyphs: ['3', '1', '4', '5'] }),
  15: A('Slip past the watch', 'Plant the tablet without being seen. Hold sneak to stay quiet.', { goals: ['Dark laboratory', "Clesthyra's Eye", 'Tomb of Amnectrus'], guard: 'gredick' }),
  16: A('The digits of pi', 'Recite the digits for Spelikon\'s panel.', { glyphs: ['9', '2', '6', '5'], rounds: 4 }),
  17: A('Above the pole', 'Set the inclination so the orbit passes where the telescope points.', { rounds: [{ ask: 'An asteroid near the ecliptic', inc: 10, ecc: 0.2 }, { ask: 'Over the pole, where Orolo aimed', inc: 90, ecc: 0.05 }, { ask: 'A captured rock, loosely held', inc: 60, ecc: 0.6 }] }),
  18: A("Barb's orbital elements", 'Shape each orbit by its elements.', { rounds: [{ ask: 'A circular, low-inclination orbit', inc: 20, ecc: 0 }, { ask: 'A long ellipse', inc: 30, ecc: 0.7 }, { ask: 'A polar ellipse', inc: 85, ecc: 0.4 }] }),
  19: A('Sketch the weed war', 'Mark each front in time with the week.', { words: ['starblossom', 'slashberry', 'cavalry', 'infantry', 'flank', 'Trantae'], lanes: 2, bpm: 92 }),
  20: A('Retrieve the tablet', 'Reach the Eye and the great telescope unseen.', { goals: ["Clesthyra's Eye", 'Great telescope', 'Back down'], guard: 'spelikon' }),
  21: A('Natural or made?', 'Sort what you know of the object.', { bins: ['Fits a rock', 'Points to a craft'], items: [
    ['It circles Arbre', 0, 'Captured rocks can orbit for a while.'], ['Its orbit is polar', 1, 'Polar orbits are unnatural.'], ['It is small and faint', 0, 'That alone says nothing.'],
    ['It changed orbital planes', 1, 'Plane changes cost enormous energy.'], ['It reflects sunlight', 0, 'Rocks shine too.'], ['Orolo risked his vow over it', 1, 'He would not do that for a Saecular satellite.']] }),
  22: A('Census of birds', 'Track the satellite across the tablet.', { style: 'stars', label: 'Satellite' }),
  23: A('Spar with Lio', 'Counter each strike from the side it comes.', { foe: 'lio' }),
  24: A('Pin the sparks', 'Pin each spark as it flares near the sun.', { style: 'pin', label: 'Spark' }),
  25: A('Phase Two', 'Find the new orbit.', { rounds: [{ ask: 'Reconnaissance: polar', inc: 90, ecc: 0.05 }, { ask: 'The turn of about forty-five degrees', inc: 45, ecc: 0.1 }, { ask: 'Over Saunt Edhar at 51.3° north', inc: 51, ecc: 0.05 }] }),
  26: A('Sight along the beam', 'Follow the red beam back to its source.', { style: 'beam', label: 'Red point' }),
  27: A('Navigate without satellites', 'Only the next mark is visible. Find the way to the machine hall.', { blind: true, gates: ['Day Gate', 'Olde Market', 'Casino', 'Hardware stall', 'Canal road', 'Rail fence', 'Machine hall'] }),
  28: A('Resolve the icosahedron', "Turn the rings until Orolo's image comes clear.", { style: 'ico' }),
  29: A('One shared model', 'Align what the fly sees, the bat hears and the worm feels.', { style: 'sense' }),
  30: A('Draw the Wick', 'Send the flow from up-Wick to down-Wick. Arrows may never loop.', { graphs: ['arrow', 'train', 'wick'] }),
  31: A('Over the pass', 'Follow the road north, one mark at a time.', { blind: true, gates: ['Mountain tarn', 'Purple wall', 'Truck stop', 'Norslof', 'Outfitters', 'The pass', 'North road'] }),
  32: A('Into the Deep Ruins', "Keep pace with Yul through the snow.", { race: true, gates: ["Yul's fetch", 'Hardware store', 'Grocery', 'Canyon', 'Dead city', 'Salvage yard', 'Ice trench'] }),
  33: A('Choose your tendency', 'The old war between Rhetors and Incanters is waking. Where do you stand?'),
  34: A('Jump the sledge train', 'Cross the sledges before the inspectors board.', { race: true, hazard: 'ice', gates: ['Eighty-three North', 'Galley sledge', 'Bunk sledge', 'Cargo', 'Coupling', 'Tail sledge', "Smuggler's sledge"] }),
  35: A('Probe the glacier', 'Keep to the probed line and avoid the cracking snow.', { hazard: 'crack', gates: ['Abandoned sledge', 'Rope up', 'Probed line', 'The crevasse', 'Ratchet up', 'Tow Laro', 'Safe ground'] }),
  36: A('Emergence', 'Hold off the mob beside Fraa Osa.', { foe: 'sline' }),
  37: A('Read the Geometers', 'Does each clue suggest strength or scarcity?', { bins: ['Strength', 'Scarcity'], items: [
    ['The pusher plate faces the capsule', 0, 'Shielded and threatening.'], ['It avoids another plane change', 1, 'Plane changes are expensive.'],
    ['It can jam the envoy\'s radio', 0, 'A show of control.'], ['Its lasers mark three stockpiles', 1, 'It came looking for fuel.'],
    ['It crossed between stars', 0, 'Or between cosmi.'], ['Its drive burns through charges', 1, 'Every burn spends fuel.']] }),
  38: A('The Teglon', 'Lay one unbroken path across the tiles, touching every one.'),
  39: A('Plausible worldtracks', 'Which continuations cohere?', { bins: ['Coherent', 'Incoherent'], items: [
    ['A thrown ball keeps its arc', 0, 'The child catches it without theorics.'], ['A pink dragon appears from nowhere', 1, 'Nothing led up to it.'],
    ['Two crossing blips each hold course', 0, 'The most plausible track.'], ['Distant theors reach the same proof', 0, 'They watch the same cloud.'],
    ['A blip reverses instantly', 1, 'No plausible track does that.'], ['A plaid, spotted, striped monster', 1, 'The mind rejects the whole profusion.']] }),
  40: A('Escape the caldera', 'Run for the aircraft. Keep clear of falling fire.', { hazard: 'fire', gates: ['Decagon', 'Spiral ramp', 'Orchard', 'Old trees', 'The gates', 'Landing field', 'Last aircraft'] }),
  41: A('Same matter or other?', 'Weigh what the Geometer revealed.', { bins: ['Like us', 'Unlike us'], items: [
    ['Her body looks nearly human', 0, 'Nearly human in form.'], ['The laser matched no known line', 1, 'All newmatter.'], ['Her capsule used ordinary bolts', 0, 'Right-handed threads.'],
    ['Every nucleus is built differently', 1, 'Another cosmos\'s matter.'], ['Her scent reached your nose', 0, 'Their molecules touch our senses.'], ['Her germs cannot infect us', 1, 'Incompatible chemistry.']] }),
  42: A('Computational chant', 'Sing each note of the Orithenan automaton.', { lanes: 3, bpm: 100, sound: 'chant', words: ['Ah', 'Oh', 'Ee'] }),
  43: A('Face Lodoghir', 'A Periklynian Dialog. Answer before he does.'),
  44: A('Serve the messal', 'Carry each course from the sideboard to the doyns.', { item: 'bowl', dest: 'The doyns', carry: 2 }),
  45: A('Compossible?', 'Does each state carry a consistent history?', { bins: ['Compossible', 'Impossible'], items: [
    ['Ice in a star, with a shield and a launch pad behind it', 0, 'The records agree.'], ['Ice in a star that no one put there', 1, 'No history leads there.'],
    ['A feint that forces the ship to turn', 0, 'Cause and effect hold.'], ['Shoring lumber for a ramp that never sagged', 1, 'Ripples without the splash.'],
    ['A particle decays and leaves its trace', 0, 'One fork of many.'], ['Memories of a war that left no ruins', 1, 'The records contradict.']] }),
  46: A('Down-Wick of Arbre', 'Build up to the full Wick, where Arbre feeds other worlds.', { graphs: ['squad', 'delta', 'wick'] }),
  47: A('Model the Hedron', 'Match the orbits the Convox computes.', { rounds: [{ ask: 'The feint: a diving approach', inc: 70, ecc: 0.75 }, { ask: 'The Hedron holds its plane', inc: 51, ecc: 0.05 }, { ask: 'A costly change it will not make', inc: 100, ecc: 0.3 }] }),
  48: A('Steer the Narratives', 'Which signals should consciousness amplify?', { bins: ['Amplify', 'Let fade'], items: [
    ['A theorem many minds converge on', 0, 'An attractor, or nothing less.'], ['A future with no path to it', 1, 'Nothing to steer toward.'],
    ['Crosstalk from neighboring selves', 0, 'The bright center of the searchlight.'], ['A stray, incoherent flicker', 1, 'Weak noise.'],
    ['A healthy cell one fork away', 0, 'The praxis against aging.'], ['A dragon of yet another color', 1, 'Rejected with all the rest.']] }),
  49: A('Follow the badge', 'Break out through the breaches to the coach.', { hazard: 'blast', gates: ['Cut the mesh', 'First breach', 'Rubble', 'Second breach', 'Courtyard', 'The coach'] }),
  50: A('The fourth solution', 'Lay a new path through the Teglon.', { hard: true }),
  51: A('Catch the reactor', 'Drift through the debris and bring the reactor in.', { hazard: 'debris', gates: ['Chaff', 'Decoy balloon', 'Cargo pod', 'Crossing point', 'Reactor', 'Hold still', 'Burn home'] }),
  52: A('Trim the Mirror', 'Tilt the cold black mirror until no light returns.', { style: 'mirror' }),
  53: A('Board the Daban Urnud', 'Cross the rubble face to the vertex.', { hazard: 'debris', gates: ['Grapple', 'Rubble face', 'Strut', 'Vertex', 'Observatory', 'Valve', 'Hatch'] }),
  54: A('Which Narrative?', 'Sort what you remember.', { bins: ['This Narrative', 'Another Narrative'], items: [
    ['You sit before Gan Odru', 0, 'You are here as amanuensis.'], ['Jad guessed the code', 1, 'In that branch you died.'],
    ['Jad is absent from many cosmi', 0, 'He says so himself.'], ['You fell above Orb One', 1, 'A memory from elsewhere.'],
    ['Eshwar sensed terrible danger', 0, 'Perhaps as a nightmare.'], ['The device inside you woke', 1, 'That world ended in white.']] }),
  55: A('Walk the Orbstack', 'Find your friends and the places you remember.', { race: true, gates: ['Hospital', 'Rooftop garden', 'Houseboats', 'The Core', 'The keypad', 'Five hampers', 'Orb Four'] }),
  56: A('The tally', 'One last exchange with Lodoghir.'),
  57: A('Raise the cornerstone', 'Haul in time as the Anathem swells.', { words: ['Haul', 'Haul', 'Hold', 'Haul'], lanes: 2, bpm: 80, sound: 'chant' }),
  58: A('Cut the cake', 'Find the square of eight servings, then prove it again.', { hard: true }),
  59: A('Trajectories in Hemn space', 'Link each configuration to the next.', { graphs: ['hemn', 'hemn2', 'train'] }),
  60: A('Varieties of Protism', "Build Criscan's diagrams.", { graphs: ['arrow', 'squad', 'strider'] }),
};
export const actOf = ch => ({ kind: KINDS[ch.act], act: ch.act, ...ACTS[ch.id] });
