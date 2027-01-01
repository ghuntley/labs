// The invasion ladder. Each line: name | prop | taunt.
const RAW = `
A Single Menacing Whisker|wisp|It twitches. You have never been so afraid, or so curious.
Possessed Cucumber|cucumber|Placed behind you without consent. The ancient enemy.
Kevin, Intern of the Pit|tie|“Is this where I submit my TPS reports? In blood?”
Hairball with Ambitions|fuzz|It has a five-year plan and a vision board.
The Laser Pointer|orb|You know it’s a trick. You chase it anyway.
Mildred, Who Smells of Soup|fuzz|“I was napping on that warm portal, dear.”
Three Kittens in a Trenchcoat|trench|“One adult ticket to the apocalypse, please.”
Sir Hissington|tophat|Communicates exclusively in punctuation: “!!!!”
The Roomba Revenant|fuzz|It mapped your house. Now it maps your doom.
Croissant Golem|beret|Flaky in combat. Flakier as a friend.
Barista of Broken Dreams|apron|Spelled your name “Dork” on the cup. Deliberately.
Lord Fluffington’s Understudy|monocle|“The lead is ill. I poisoned him.”
Tabby Tabitha Tabitha|shades|Her parents ran out of names halfway through.
The Concept of Bath Time|wisp|Wet. Inevitable. Smells of lavender betrayal.
Gremlin in a Fruit Cart|basket|“Fresh mangoes! Fresh curses! Two for one!”
Meowzart|beret|Composed a symphony of knocking glasses off pianos.
The Velvet Rope|shades|“You’re not on the list. There is no list.”
Purrgatory’s Receptionist|phones|“Your suffering is important to us. Please hold.”
A Very Large Moth|wisp|Not a demon. Just in the wrong place with great confidence.
Chairman of the Scratching Post|tie|Has liquidated three sofas this quarter.
Sphinx Without a Riddle|nemes|“What’s my password? No, really. I’m locked out.”
Captain Yarnbeard|tricorn|“Yarrr-meow. That sounded better in rehearsal.”
The Understudy’s Understudy|monocle|This goes deeper than anyone expected.
Inland Revenue Incubus|tie|Claims 40% of your soul and none of your receipts.
Disco Inferno (Literally)|phones|The floor is lava. The lava is dancing.
Soggy Biscuit|bucket|Was left in the rain. Holds you personally responsible.
Count Spatula|tophat|Flips prophecies. Burns most of them.
Madame Fortuna’s Other Cat|witch|“I see a tall dark stranger. He wants his ball back.”
The HOA President|crown|Your howling exceeds acceptable decibels after dusk.
Twelve Bees in a Cat Costume|fuzz|The costume is convincing. The buzzing is not.
Big Tony Two-Tails|shades|“Nice kennel. Shame if something happened to it.”
Professor Clawsworth|grad|Tenured in violence. Publishes or perishes. Mostly perishes.
The Mime|beret|Trapped in an invisible box. Somehow you are too.
Gluten-Free Beelzebub|apron|“I can’t eat souls after 6 p.m.”
Feral Aerobics Instructor|warmers|“And HISSS! And CLAW! Feel the burn of the abyss!”
The Tax Return of Dorian Gray|tie|It ages so that its owner doesn’t have to.
Meowcrowave|goggles|Beeps three times before every apocalypse.
Baroness von Side-Eye|tiara|Has never looked at anything directly. Devastating.
A Haunted Saxophone|wisp|Only knows one solo. It’s a really good solo.
King of the Cargo Shorts|bucket|Forty pockets. Every one contains a smaller cat.
The Lifeguard of Lethe|goggles|“No running. No swimming. No remembering.”
Admiral Snoozington|tricorn|“All hands on deck! After a brief lie-down.”
Sultana of Snacks|crown|Demands tribute in the form of the food you are eating.
DJ Drop The Bass (Fish)|phones|Slaps you with an actual sea bass.
The Ghost of Dial-Up|wisp|Ksshhhhh-ding-ding-drrrrr. You feel old.
Paws of Fury’s Lawyer|monocle|“My client was merely stretching. At your face.”
Cheddar Golem|fuzz|Aged twelve centuries in the caves of spite.
Influencer Imp|shades|“Smash that like button or I smash you. Link in bio.”
The Cartographer of Nowhere|pith|Every map leads back to the same sunbeam.
Grim Reaper’s Temp|hood|Scythe rented. Robe itchy. Shift ends never.
Darth Mittenius|cape|“I am your father’s brother’s nephew’s former roommate’s cat.”
Lunch Lady of the Damned|apron|Today’s special: consequences, with tater tots.
The Algorithm|visor|Knows you want a squeaky toy before you do.
Archduke Anchovy|crown|Small. Salty. Starts wars at parties.
Thunderpaws McGraw|cowboy|This town has room for exactly one dramatic entrance.
Sister Scratch|hood|Took a vow of silence. Kept the claws.
Flat-Pack Poltergeist|wisp|Comes with 400 parts and no instructions.
Buff Cupid|wings|“Love hurts.” *flexes*
Grand Vizier of Vigorously Napping|nemes|Has delegated the entire war to a houseplant.
Cat-astrophe Bond Underwriter|tie|Insured against you specifically.
Neon Pharaoh|visor|Walks like an Egyptian. Moonwalks, specifically.
The Last Video Store Clerk|phones|“Be kind. Rewind. Or perish.”
Mecha-Mittens|goggles|Powered by spite and two AA batteries.
Queen of Passive Aggression|tiara|“No, it’s FINE. Invade without me. I’m FINE.”
The Fog|wisp|Just fog. Extremely judgmental fog.
Wolfgang Amadeus Meowzart’s Rival|beret|Salieri, but fluffier and with a grudge in C minor.
Executive Producer of Explosions|shades|“Can we get more fire? More! MORE fire!”
The Substitute Teacher|grad|Put on a movie about volcanoes. Summoned one.
Goblin Mode Lich|hood|Hasn’t left this crypt since the soft launch.
Pandemonium Panda|fuzz|Not a cat. Nobody has had the heart to tell him.
Saint Purrtrice of Perpetual Brunch|halo|Mimosas at eleven. Reckoning at noon.
The Bouncer at the End of Time|shades|Checks your ID. You are twelve in dog years.
Lord of the Onion Rings|cowboy|“Yeehaw,” he weeps. Everyone weeps.
Catnip Chemist|goggles|“This batch is 99% pure. The other 1% is glitter.”
Hecate’s House Sitter|witch|Was told not to open the portal. Opened the portal.
The Final Boss (Self-Proclaimed)|crown|Printed his own business cards.
Interdimensional Parking Inspector|visor|Clamps your paws. Clamps your spirit.
Behemoth, but Approachable|bowtie|“Just call me Bem. Destroyer Bem.”
The Duchess’s Evil Twin|tiara|Also evil. They argue about who is the reference twin.
Ragnarok, Scheduled for Tuesday|horns|Moved from Monday due to a conflict.
Monsieur Croque|beret|A sandwich that achieved sentience and then malice.
The Spreadsheet|wisp|Forty thousand rows. One circular reference to Hell.
Overlord Fluffernutter|cape|Conquered nine realms before second breakfast.
Galactic Zoning Board|nemes|Your planet is not zoned for this much barking.
The Embodiment of Mondays|fuzz|Even the demons hit snooze.
Yog-Sothoth’s Emotional Support Cat|wings|Has seen beyond the veil. Wants to go back to bed.
Prime Minister Paws|tophat|Reshuffles the cabinet by sitting in it.
The Audit of the Audit|tie|Gary sends his regards. And an invoice.
Just Clive|cowboy|Clive wandered in from accounting. Clive is furious.
Seraph of the Squeaky Choir|halo|Six wings. One note. Infinite sustain.
The Heat Death of the Universe|wisp|“Take your time. I have literally forever. Oh wait.”
Director’s Cut|visor|Four hours longer. Same ending. More brooding.
Empress’s Bodyguard, Linda|shades|Linda has never lost a fight or enjoyed a party.
The Stunt Double|goggles|Does all the Empress’s falling. None of the credit.
Harbinger of the Third Act|cape|“Things were going too well. I’m here to fix that.”
Sahira’s Shadow|hood|It got away from her in 1982 and started a band.
The Penultimate Peril|crown|Furious about the billing.
Opening Act for the Apocalypse|phones|“Are you ready to ROCK? That was rhetorical. Perish.”
The Gatekeeper of Nine|nemes|Nine doors. Eight are painted on.
Sahira’s Favourite Cushion|fuzz|The true power behind the throne. Smothering.
`;
export const BOSSES = RAW.trim().split('\n').map(l => { const [n, prop, taunt] = l.split('|'); return { name: n, prop, taunt }; });

const PRE = ['Dread', 'Giga', 'Ultra', 'Mega', 'Elder', 'Neon', 'Cosmic', 'Feral', 'Gilded', 'Uncut'];
const POST = ['Remastered', 'Reloaded', 'in 3D', 'Unplugged', 'the Sequel', 'Director’s Cut', 'on Ice', 'Returns'];
export function bossInfo(n) {
  if (n <= BOSSES.length) return BOSSES[n - 1];
  const b = BOSSES[(n * 37) % BOSSES.length], k = n - BOSSES.length;
  return { name: `${PRE[k % 10]} ${b.name.replace(/^(The|A|An) /, '')} ${POST[Math.floor(k / 10) % 8]}`, prop: b.prop, taunt: b.taunt };
}
