// Fighters, and everything Davo from the commentary box has to say.
export const FIGHTERS = [
  {
    id: "kev", name: "Kev", title: "The Backyard Bully", arena: "backyard",
    blurb: "Pale as a Pom in July. Red eyes. Will hold your arm and stare into your soul.",
    fur: 0xc9c6c2, belly: 0xf1eee8, dark: 0x5a4d45, eye: 0x7a1414, innerEar: 0xb08a86,
    scale: 1.0, muscle: 1.0, hp: 160, aggro: 0.35, windup: 1.05, speed: 1.0, wear: [],
  },
  {
    id: "shazza", name: "Shazza", title: "Queen of the Servo", arena: "servo",
    blurb: "Runs the night shift. Has never once let you use the toilet key.",
    fur: 0x8f877e, belly: 0xd8cfc2, dark: 0x3b322c, eye: 0x1a0d08,
    scale: 0.97, muscle: 1.1, hp: 200, aggro: 0.5, windup: 0.95, speed: 1.1, wear: ["hivis"],
  },
  {
    id: "trev", name: "Big Trev", title: "Thunder Thighs", arena: "pub",
    blurb: "Banned from every RSL from Wagga to Woy Woy. Drinks schooners through the bag.",
    fur: 0xa5532f, belly: 0xe2c3a6, dark: 0x4a2312, eye: 0x1a0d08,
    scale: 1.12, muscle: 1.6, hp: 240, aggro: 0.6, windup: 0.85, speed: 1.15, wear: ["singlet"],
  },
  {
    id: "gazza", name: "Gazza", title: "The Hardware Bouncer", arena: "bunnings",
    blurb: "Guards the sausage sizzle. Onion on top or you're going home in an ambo.",
    fur: 0x7e7a74, belly: 0xcbc5bb, dark: 0x2e2a26, eye: 0x1a0d08,
    scale: 1.05, muscle: 1.35, hp: 280, aggro: 0.72, windup: 0.75, speed: 1.25, wear: ["apron"],
  },
  {
    id: "rog", name: "Rog", title: "The Absolute Unit", arena: "beach",
    blurb: "Crushes buckets for fun. Bench presses lifeguards. Final boss of the whole bloody continent.",
    fur: 0xb4562c, belly: 0xebcfb2, dark: 0x3e1a0c, eye: 0x2a0505, eyeGlow: 0xff2200,
    scale: 1.28, muscle: 2.1, hp: 360, aggro: 0.85, windup: 0.62, speed: 1.35, scowl: 0.5, wear: ["corkhat", "chain", "sweatband"],
  },
];

export const LINES = {
  intro: [
    "G'day and welcome to the fight of the century. Well, of the arvo.",
    "Strewth, look at the size of the unit. Fair dinkum, he's built like a brick dunny.",
    "Yeah nah, this is not a petting zoo, mate. This roo is here to destroy you.",
    "Kangaroos don't muck around. They're here to end your bloodline.",
    "Grab your thongs and say your prayers, it's on for young and old.",
  ],
  round: ["Round {n}! Carn!", "Round {n}. Have a sip of your VB and get back in there.", "Round {n}. She'll be right. Probably. Nah, she won't."],
  jab: ["Nice little jab!", "Bit of a tickle, that.", "Pop pop! Lovely.", "Like a mozzie with a mean streak."],
  hook: ["OH, RIGHT ON THE SNOOT!", "Deadset belter!", "That's gonna leave a mark, Skip.", "Ripper of a hook!", "He felt that one in his pouch."],
  counter: ["COUNTER! Caught him with his tail down!", "Punished! Never lean back on a legend!", "Right in the middle of his wind-up. Beautiful."],
  combo: ["{n}-hit combo! Absolute scenes!", "{n} in a row! Somebody call his mum!", "{n}-piece feed! Get around it!"],
  blocked: ["Blocked. Roo's got a guard like a servo security grille.", "Yeah nah, didn't get through.", "Paws up, nothing doing."],
  whiff: ["Swing and a miss!", "Fanned the air, mate.", "He's slipped it like a greased Vegemite jar."],
  telegraph: ["HE'S ON THE TAIL! GET OUT OF THERE!", "Leaning back... oh no. OH NO.", "Tail's planted! Dodge, ya drongo!", "Here comes the double-barrel!"],
  kickHit: ["OH! Both feet! Right in the guts!", "You've been kicked into next week, mate!", "That's a Medicare claim right there.", "Strewth! Flat out like a lizard drinking!"],
  kickBlocked: ["Took it on the gloves, but geez, that rattled the fillings.", "Blocked it, but you're sliding back like a trolley in a carpark."],
  kickDodge: ["DODGED! Like a sickie on a Monday!", "Ooh, swing and a miss from the hind legs!", "Too quick! He's kicked thin air!"],
  swipe: ["Raking claws! Watch the face!", "He's having a go with the paws!", "Slapped like a wet thong!"],
  grab: ["He's got your arm! He's got your arm!", "Roo's in a clinch, he's having a nibble!", "Shove him off! He's chewing your wrist like a Chiko Roll!"],
  grabEscape: ["Shoved him off! Get out of it!", "Broke the clinch. Strong as a Mallee bull!"],
  taunt: ["He's puffing up the chest. What a show-off.", "Look at him flexing. Thinks he's at Muscle Beach.", "He's giving you the side-eye. Disrespectful.", "Turned his head away. Too good for ya, apparently."],
  tauntPunish: ["Punished the posing! Get stuffed, ya flog!", "Should've kept his guard up instead of perving at his own biceps."],
  cheap: ["CHEAP SHOT! Total grub move!", "He faked the hop-off and came straight back! Dog act!", "Unsportsmanlike! Fair go, Skip!"],
  hurtPlayer: ["You're cactus, mate.", "Ooh, you're seeing galahs.", "Somebody get this bloke a cold one.", "Ya look like a stunned mullet."],
  lowHp: ["Getting a bit dicey there. Eat a pie, for God's sake.", "You're on your last legs. Not even good ones."],
  enrage: ["Uh oh. He's cranky now. Properly cranky.", "Eyes have gone red. That's not a good sign, mate.", "You've done it now. He's spewin'!"],
  pie: ["Smashing a servo pie mid-fight. Legend.", "Meat pie! Sauce everywhere! Health restored!"],
  vegemite: ["Spoonful of Vegemite straight up. Absolute psychopath. Stamina maxed!", "Vegemite rush! He's flying!"],
  thong: ["THONG TO THE HEAD! Thwack!", "Thong yeeted! Bullseye!", "Hit him with the double-plugger!"],
  thongMiss: ["Thong's gone into the neighbour's yard. Classic."],
  esky: ["Pulled out the Esky! Built like a brick dunny, that Esky.", "Esky shield up! Keep the tinnies cold and the roo out!"],
  eskyBreak: ["Esky's cactus! Ice everywhere!", "RIP the Esky. 2009 to now."],
  gift: ["Some legend in the crowd chucked you a {item}!", "Crowd's thrown in a {item}! Bloody oath!"],
  magpie: ["SWOOPING SEASON! DUCK!", "Magpie's on the warpath! Get down!"],
  magpieHit: ["Magpie got ya! Should've worn the ice-cream container.", "Pecked! Right on the scone!"],
  magpieMiss: ["Ducked the maggie! Spring's not getting you this year!"],
  dropbear: ["DROP BEAR! DROP BEAR! I told you they were real!", "Drop bear from the gum tree! Right on his noggin!"],
  ko: ["HE'S DOWN! HE'S DOWN! Flat out like a lizard drinking!", "Lights out, Skip! Absolute scenes!", "KNOCKOUT! Pack him in the Esky! Carn!", "He's gone to have a lie down in the dam. Unreal!"],
  playerKo: ["You've been absolutely rooted, mate.", "Down for the count. Get up, ya galah! ...Nah, stay down.", "Kicked into the next postcode. Unlucky."],
  decisionWin: ["Judges give it to you! Went the distance like a road train!"],
  decisionLose: ["Judges give it to the roo. Fair enough, he's got better cardio."],
  final: ["You've beaten every roo in the country. Go have a lie down, legend.", "Undisputed Roo Boxing Champion of Straya. Shout the bar!"],
};

export function pick(key, vars = {}) {
  const pool = LINES[key];
  const s = pool[Math.floor(Math.random() * pool.length)];
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}
