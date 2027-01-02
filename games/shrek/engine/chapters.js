// The story in film order.
// `realm` is the team folder under realms/ that builds the chapter; `part` groups chapters in the menu.
// `film` is [start, end] in seconds of the 2001 film. `pages` are pages of the reference transcript.

export const PARTS = [
  { id: 'home', title: 'Once Upon a Swamp' },
  { id: 'kingdom', title: 'The Perfect Kingdom' },
  { id: 'keep', title: "The Dragon's Keep" },
  { id: 'road', title: 'The Long Way Back' },
  { id: 'mill', title: 'By Night One Way' },
  { id: 'ever', title: 'Happily Ever After' },
];

export const REALMS = ['swamp', 'duloc', 'wilds'];

const ch = (id, part, realm, hero, film, pages, title, blurb) => ({ id, part, realm, hero, film, pages, title, blurb });

export const CHAPTERS = [
  ch('storybook', 'home', 'swamp', 'shrek', [0, 215], '2', 'Once Upon a Time', 'Tear out the last page and spend a gloriously filthy day in the swamp.'),
  ch('mob', 'home', 'swamp', 'shrek', [215, 290], '2–3', 'Torches and Pitchforks', 'A mob has come for the ogre. Give them the welcome they expect.'),
  ch('bounty', 'home', 'swamp', 'donkey', [290, 440], '3–5', 'Fairy Tales for Sale', 'Keep your mouth shut at the bounty table, then make a break for it.'),
  ch('tagalong', 'home', 'swamp', 'shrek', [440, 640], '6–10', 'An Unwanted Friend', 'Walk home. Try, and fail, to lose the talking donkey.'),
  ch('squatters', 'home', 'swamp', 'shrek', [640, 830], '10–14', 'Get Out of My Swamp', 'Uninvited guests have overrun the house and the whole swamp.'),
  ch('gingerbread', 'kingdom', 'duloc', 'gingy', [830, 1060], '14–17', 'The Gingerbread Man', 'Hold out under questioning while a tiny lord shops for a bride.'),
  ch('duloc', 'kingdom', 'duloc', 'shrek', [1060, 1190], '17–19', 'Welcome to DuLoc', 'Cross the empty car park and find out where everyone has gone.'),
  ch('tournament', 'kingdom', 'duloc', 'shrek', [1190, 1450], '19–22', 'The Tournament', 'Flatten a field of knights and strike a bargain for your swamp.'),
  ch('onions', 'kingdom', 'swamp', 'shrek', [1450, 1620], '22–24', 'Layers', 'Explain ogres with an onion on the long road to the keep.'),
  ch('bridge', 'keep', 'wilds', 'shrek', [1620, 1810], '24–27', 'Over the Lava', 'Climb the volcano and coax a terrified donkey across the bridge.'),
  ch('keep', 'keep', 'wilds', 'donkey', [1810, 2040], '27–30', 'Looking for Stairs', 'Search the ruined keep and talk your way out of becoming lunch.'),
  ch('tower', 'keep', 'wilds', 'shrek', [2040, 2230], '30–32', 'The Highest Room', 'Wake the princess. Skip the poetry.'),
  ch('escape', 'keep', 'wilds', 'shrek', [2230, 2440], '32–33', 'Run!', 'Snatch Donkey back and outrun a lovesick, furious dragon.'),
  ch('unmasked', 'keep', 'wilds', 'shrek', [2440, 2660], '33–37', 'Take Off the Helmet', 'The princess demands to see the face of her rescuer.'),
  ch('stars', 'road', 'swamp', 'shrek', [2660, 2960], '37–43', 'Stories in the Stars', 'Make camp before sunset and read the ogre constellations.'),
  ch('songbird', 'road', 'wilds', 'fiona', [2960, 3100], '43–44', 'Breakfast in the Woods', 'Greet the morning with a song and cook an apology.'),
  ch('merrymen', 'road', 'wilds', 'fiona', [3100, 3300], '44–46', 'Monsieur Hood', 'An outlaw and his band have picked the wrong princess.'),
  ch('arrow', 'road', 'wilds', 'fiona', [3300, 3500], '47–50', 'Blue Flower, Red Thorns', 'Remove one arrow from one very uncooperative ogre.'),
  ch('courtship', 'road', 'wilds', 'shrek', [3500, 3620], '50', 'Swamp Romance', 'Trade increasingly revolting gifts on the road to DuLoc.'),
  ch('supper', 'mill', 'duloc', 'shrek', [3620, 3830], '50–54', 'Supper at the Windmill', 'Find any excuse to stay one more night.'),
  ch('secret', 'mill', 'duloc', 'donkey', [3830, 4110], '54–58', "Fiona's Secret", 'Step inside the dark windmill and learn what happens after sunset.'),
  ch('sunrise', 'mill', 'duloc', 'fiona', [4110, 4340], '58–61', 'The Deed', 'Morning brings a misunderstanding and a very short groom.'),
  ch('alone', 'ever', 'swamp', 'shrek', [4340, 4470], '61', 'Alone Again', 'The swamp is yours again. It has never felt so empty.'),
  ch('apology', 'ever', 'swamp', 'shrek', [4470, 4650], '62–65', 'Half a Swamp', 'Make it up to Donkey and catch a ride to the wedding.'),
  ch('objection', 'ever', 'duloc', 'shrek', [4650, 4830], '65–69', 'I Object', 'Crash the royal wedding before the sun goes down.'),
  ch('trueform', 'ever', 'duloc', 'shrek', [4830, 4990], '69–72', "Love's True Form", 'Say the three words and let the spell run its course.'),
  ch('everafter', 'ever', 'swamp', 'donkey', [4990, 5100], '72', 'Happily Ever After', 'Throw the loudest wedding party the swamp has ever seen.'),
];

export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id);
