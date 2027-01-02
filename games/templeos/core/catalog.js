// Every program in the temple. The order is permanent: saves and the network refer to it.
export const CATS = [
  ['core', 'The Temple', 'Shell, oracle, scripture of the system'],
  ['egypt', 'AfterEgypt', 'Lead the people through the wilderness'],
  ['action', 'Action', 'Guns, tanks and starships'],
  ['speed', 'Speed & flight', 'Race, ski and soar'],
  ['explore', 'Exploration', 'Dungeons, herds and winter nights'],
  ['arcade', 'Arcade', 'Quick hands'],
  ['physics', 'Physics', 'Springs, rockets and bridges'],
  ['board', 'Strategy', 'Boards and battlefields'],
  ['apps', 'Applications', 'The working tools of ::/Apps'],
];

// id, title, cat, source, blurb, controls, [module, export]
const L = [
  ['shell', 'HolyC Shell', 'core', 'Kernel', 'The command line where every line is compiled as you type it.', 'Type HolyC and press Enter. F7 for a word, Ctrl-M for the menu.'],
  ['oracle', 'The Oracle', 'core', 'Adam/God', 'Ask for words, passages, songs and doodles drawn from the timing of your key press.', 'Press Space or tap to latch the timer.'],
  ['library', 'Library', 'core', 'Doc', 'The documentation of TempleOS, from the Charter to the RedSea file system.', 'Choose a page. Alt-T shows the DolDoc source.'],
  ['demos', 'Demo Gallery', 'core', 'Demo', 'Graphics, code and curiosities from ::/Demo.', 'Pick a demo. Many respond to the pointer.'],
  ['jukebox', 'JukeBox', 'core', 'Apps/Psalmody/JukeBox.HC', 'Terry\'s hymns, with words, ratings and a reward from the oracle.', 'Choose a hymn. Keys 0-9 rate it.'],
  ['psalmody', 'Psalmody', 'core', 'Apps/Psalmody', 'Compose a hymn on the staff and hear it played.', 'Click keys or type notes. Space rests, Backspace deletes.'],
  ['files', 'File Manager', 'core', 'Kernel/BlkDev', 'Browse the whole TempleOS source tree.', 'Open folders and files. Runnable files launch.'],
  ['egypt', 'AfterEgypt', 'egypt', 'Apps/AfterEgypt', 'As Moses, guide the camp from Egypt toward Canaan: speak with God on Horeb, bring water from the rock, hold up your hands in battle.', 'Move with WASD or the stick. Space acts, E opens the camp menu.', ['egypt', 'default']],

  ['titanium', 'Titanium', 'action', 'Apps/Titanium', 'Fly close air support over a desert battlefield and bring the blue squads home.', 'Left/right steer, hold Space to fire, E launches a missile.', ['war', 'Titanium']],
  ['xcaliber', 'X-Caliber', 'action', 'Apps/X-Caliber', 'Drift and duel among the stars. Turn your back on solar storms.', 'Arrows rotate and thrust, down steadies, Space fires, E missile, Q spacewalk.', ['war', 'XCaliber']],
  ['zoneout', 'ZoneOut', 'action', 'Demo/Games/ZoneOut.HC', 'A tank duel across an alien plain.', 'Arrows drive, Space fires.', ['war', 'ZoneOut']],
  ['thedead', 'TheDead', 'action', 'Demo/Games/TheDead.HC', 'Hold the cemetery fence against the walking dead.', 'Up/down move, hold Space to fire.', ['war', 'TheDead']],
  ['battlelines', 'BattleLines', 'action', 'Demo/Games/BattleLines.HC', 'Command a hundred troopers with nothing but attraction and repulsion.', 'Hold click to gather, right-click to scatter, wheel for force, 1 time lapse, 2 tap mode.', ['war', 'BattleLines']],
  ['flattops', 'FlatTops', 'action', 'Demo/Games/FlatTops.HC', 'Carrier warfare: launch squadrons, sink the enemy fleet.', 'Click to send planes, Space or right-click launches, E recalls, Q changes speed.', ['war', 'FlatTops']],
  ['bigguns', 'BigGuns', 'action', 'Demo/Games/BigGuns.HC', 'Lob shells over the hills and allow for the wind.', 'Left/right angle, up/down powder, Space fires.', ['war', 'BigGuns']],

  ['varoom', 'Varoom', 'speed', 'Demo/Games/Varoom.HC', 'Two laps of Terry\'s own circuit against seven rivals.', 'Up or Space accelerates, down brakes, left/right steer.', ['race', 'Varoom']],
  ['talons', 'Talons', 'speed', 'Demo/Games/Talons.HC', 'Soar as an eagle over a mountain lake and snatch ten fish.', 'Left/right bank, up dives, down climbs.', ['race', 'Talons']],
  ['blackdiamond', 'BlackDiamond', 'speed', 'Demo/Games/BlackDiamond.HC', 'Ski a black run through pines, rocks and wolves.', 'Left/right carve, up tucks, down brakes.', ['race', 'BlackDiamond']],
  ['halogen', 'Halogen', 'speed', 'Demo/Games/Halogen.HC', 'A night drive by headlight alone.', 'Up accelerates, down brakes, left/right steer.', ['race', 'Halogen']],
  ['bombergolf', 'BomberGolf', 'speed', 'Demo/Games/BomberGolf.HC', 'Clear the range in as few keystrokes as you can.', 'Tap arrows to turn or change speed, Space drops.', ['race', 'BomberGolf']],

  ['castle', 'Castle Frankenstein', 'explore', 'Demo/Games/CastleFrankenstein.HC', 'Hunt ten monsters through torchlit halls, on the original floor plan.', 'Arrows or WASD move, drag to look, Space or click casts.', ['roam', 'Castle']],
  ['dungen', 'DunGen', 'explore', 'Demo/Games/DunGen.HC', 'A tile-by-tile dungeon crawl.', 'Arrows step, Space strikes.', ['roam', 'DunGen']],
  ['wenceslas', 'Wenceslas', 'explore', 'Demo/Games/Wenceslas.HC', 'Lead freezing peasants home through the snow in your warm footsteps.', 'Move with WASD, Space lights a tree.', ['roam', 'Wenceslas']],
  ['rawhide', 'RawHide', 'explore', 'Demo/Games/RawHide.HC', 'Ride out and drive a hundred head of cattle into the corral.', 'Ride with WASD or hold the pointer. Space whoops.', ['roam', 'RawHide']],
  ['maze', 'Maze', 'explore', 'Demo/Games/Maze.HC', 'Find your way through a hedge maze, or watch the solver do it.', 'Move with WASD, Space solves, E shows the overview.', ['roam', 'Maze']],
  ['elephant', 'Elephant Walk', 'explore', 'Demo/Games/ElephantWalk.HC', 'The smallest TempleOS game, grown into a stroll for fruit.', 'Move with WASD, Space trumpets.', ['roam', 'Elephant']],
  ['chardemo', 'CharDemo', 'explore', 'Demo/Games/CharDemo.HC', 'Sail an archipelago grown by random walks, in 3D or in text.', 'Move with WASD, Space switches to text.', ['roam', 'CharDemo']],

  ['keepaway', 'KeepAway', 'arcade', 'Apps/KeepAway', 'Three-on-three basketball with no hoops. Passes score.', 'Move with WASD, Space or click passes, E jumps.', ['arcade', 'KeepAway']],
  ['flapbat', 'FlapBat', 'arcade', 'Demo/Games/FlapBat.HC', 'Flap through the dusk eating fireflies.', 'Tap Space or click to flap, hold to glide.', ['arcade', 'FlapBat']],
  ['zing', 'Zing', 'arcade', 'Demo/Games/Zing.HC', 'Draw the bow and hit moving targets.', 'Drag back and release, or aim with arrows and hold Space.', ['arcade', 'Zing']],
  ['stadium', 'Stadium', 'arcade', 'Demo/Games/Stadium', 'Toss baseballs to the cheering fans.', 'Click a fan, or aim with arrows and press Space.', ['arcade', 'Stadium']],
  ['whap', 'Whap', 'arcade', 'Demo/Games/Whap.HC', 'Swing a tethered ball to guard your base.', 'Move the pointer or use WASD.', ['arcade', 'Whap']],
  ['collision', 'Collision', 'arcade', 'Demo/Games/Collision.HC', 'Sixty-four colliding balls and six pockets.', 'Move the pointer, click or Space for a blast.', ['arcade', 'Collision']],
  ['digits', 'Digits', 'arcade', 'Demo/Games/Digits.HC', 'A memory test in resistor colours.', 'Type the digits or tap the keys.', ['arcade', 'Digits']],
  ['circletrace', 'CircleTrace', 'arcade', 'Demo/Games/CircleTrace.HC', 'Trace a perfect circle, as Giotto once did.', 'Hold and drag around the circle.', ['arcade', 'CircleTrace']],

  ['rocket', 'Rocket', 'physics', 'Demo/Games/Rocket.HC', 'Hop a rocket from pad to pad.', 'Up or Space thrusts, left/right tilt, E steadies.', ['physics', 'Rocket']],
  ['rocketscience', 'Rocket Science', 'physics', 'Demo/Games/RocketScience.HC', 'Tune a guidance loop and intercept passing jets.', 'Left/right set the gain, Space launches.', ['physics', 'RocketScience']],
  ['span', 'Span', 'physics', 'Apps/Span', 'Build the cheapest bridge that holds.', 'Pick a material and drag between joints. E tests.', ['physics', 'Span']],
  ['strut', 'Strut', 'physics', 'Apps/Strut', 'Assemble a spacecraft from struts and thrusters, then fly it.', 'Space thrusts, left/right turn, E drops the stage, Q dampens.', ['physics', 'Strut']],
  ['massspring', 'Mass Spring', 'physics', 'Demo/Games/MassSpring.HC', 'Tie masses together with springs and give them a shake.', 'Click to add or link masses, Q shakes.', ['physics', 'MassSpring']],
  ['squirt', 'Squirt', 'physics', 'Demo/Games/Squirt.HC', 'Wrestle a garden hose.', 'Aim with the pointer and hold, or use arrows and Space.', ['physics', 'Squirt']],
  ['raindrops', 'RainDrops', 'physics', 'Demo/Games/RainDrops.HC', 'Work two sluice gates to fill the rain barrel.', 'Hold 1 or Space for the upper gate, 2 or E for the lower.', ['physics', 'RainDrops']],

  ['tothefront', 'ToTheFront', 'board', 'Apps/ToTheFront', 'Hex-grid warfare with artillery, armour and infantry.', 'Click units and targets. E ends the phase, Q plays it for you.', ['board', 'ToTheFront']],
  ['treecheckers', 'TreeCheckers', 'board', 'Demo/Games/TreeCheckers.HC', 'Cut the links that hold your rival\'s tree together.', 'Click a piece, then a cell. U undoes.', ['board', 'TreeCheckers']],
  ['tictactoe', 'TicTacToe', 'board', 'Demo/Games/TicTacToe.HC', 'Three in a row, against the house or another pilgrim.', 'Click a square.', ['board', 'TicTacToe']],

  ['vocab', 'Vocabulary', 'apps', 'Apps/Vocabulary', 'Definitions from the dictionary bundled with TempleOS.', 'Choose with 1-4 or click.', ['apps', 'Vocab']],
  ['logic', 'Logic', 'apps', 'Apps/Logic', 'Find the gates that produce a truth table.', 'Click to change gates and inputs.', ['apps', 'Logic']],
  ['budget', 'Budget', 'apps', 'Apps/Budget', 'Keep a double-entry ledger.', 'Click the source account, then the destination.', ['apps', 'Budget']],
  ['timeclock', 'TimeClock', 'apps', 'Apps/TimeClock', 'Punch in and out on schedule.', 'Space or click to punch.', ['apps', 'TimeClock']],
  ['models', 'GrModels', 'apps', 'Apps/GrModels', 'Pose a jointed figure to match the model.', 'Click to bend each joint.', ['apps', 'Models']],
];

export const PROGRAMS = L.map(([id, title, cat, src, blurb, keys, mod], i) => ({ id, title, cat, src, blurb, keys, mod, i, app: !mod }));
export const byId = Object.assign(Object.create(null), Object.fromEntries(PROGRAMS.map(p => [p.id, p])));
export const bySource = path => { const p = path.replace(/^:*\/?/, '').replace(/\.Z$/, ''); return PROGRAMS.find(q => q.mod && (p === q.src || p === q.src + '.HC' || p.startsWith(q.src + '/') || p + '.HC' === q.src)); };

/** The guided tour. */
export const TOUR = [
  ['shell', 'Sit at the computer and run a line of HolyC.'],
  ['oracle', 'Consult the oracle between the cherubim.'],
  ['egypt', 'Walk with Moses out of Egypt.'],
  ['library', 'Read about the system in the library.'],
  ['jukebox', 'Listen to Terry\'s hymns.'],
  ['talons', 'Take wing in Talons.'],
  ['varoom', 'Race a Grand Prix in Varoom.'],
  ['demos', 'Browse the demo gallery.'],
  ['wenceslas', 'Bring warmth to the peasants in Wenceslas.'],
  ['xcaliber', 'Duel among the stars in X-Caliber.'],
  ['psalmody', 'Compose a hymn of your own.'],
  ['castle', 'Brave Castle Frankenstein.'],
];

const MODS = { egypt: () => import('./games/egypt.js'), war: () => import('./games/war.js'), race: () => import('./games/race.js'), roam: () => import('./games/roam.js'), arcade: () => import('./games/arcade.js'), physics: () => import('./games/physics.js'), board: () => import('./games/board.js'), apps: () => import('./games/apps.js') };
export async function loadSim(id) { const p = byId[id]; if (!p?.mod) return null; return (await MODS[p.mod[0]]())[p.mod[1]]; }
