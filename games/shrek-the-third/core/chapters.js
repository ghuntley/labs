// Campaign order. film = [start, end] in seconds of the 2007 film; script = screenplay scenes.
// owner names the folder under story/ that holds the chapter.
export const FILM_PROVISIONAL = false;
export const ACTS = [
  { id: "crown", title: "Heavy Is the Crown" },
  { id: "heir", title: "The Heir" },
  { id: "woods", title: "Lost in the Woods" },
  { id: "revolt", title: "Taking Back the Kingdom" },
  { id: "show", title: "Showtime" },
];
export const OWNERS = ['crown', 'quest'];
export const CHAPTERS = [
  { id: "dinner-theatre", act: "crown", owner: "crown", title: "Dinner Theatre", hero: "Prince Charming", cast: "charming", film: [0, 227], script: "1–3", blurb: "Charming's cheap stage show falls apart, and he swears to take the throne." },
  { id: "royal-duties", act: "crown", owner: "crown", title: "Royal Duties", hero: "Shrek", cast: "shrek", film: [227, 332], script: "4–7", blurb: "Stand in for the ailing king at a knighting and a ship launch. What could go wrong?" },
  { id: "the-ball", act: "crown", owner: "crown", title: "Dressed for Disaster", hero: "Shrek", cast: "shrek", film: [332, 487], script: "8–10", blurb: "Survive a royal makeover and a grand entrance that brings the house down." },
  { id: "frog-king", act: "crown", owner: "crown", title: "The Frog King", hero: "Shrek", cast: "shrek", film: [487, 857], script: "11–16", blurb: "King Harold's last wish names an heir nobody has met." },
  { id: "poisoned-apple", act: "crown", owner: "crown", title: "The Poisoned Apple", hero: "Prince Charming", cast: "charming", film: [857, 1075], script: "17–18", blurb: "Win over a tavern full of sore losers with the promise of a happy ending." },
  { id: "farewell", act: "crown", owner: "crown", title: "Bon Voyage", hero: "Shrek", cast: "shrek", film: [1075, 1267], script: "19", blurb: "Say goodbye at the docks. Fiona has one last thing to shout across the water." },
  { id: "nightmare", act: "heir", owner: "crown", title: "Bad Dream at Sea", hero: "Shrek", cast: "shrek", film: [1267, 1537], script: "20–25", blurb: "A flood of ogre babies overruns the swamp in Shrek's sleep." },
  { id: "worcestershire", act: "heir", owner: "quest", title: "Worcestershire Academy", hero: "Shrek", cast: "shrek", film: [1537, 1743], script: "26–29", blurb: "Search a medieval high school for the future king." },
  { id: "pep-rally", act: "heir", owner: "quest", title: "The New Mascot", hero: "Shrek", cast: "shrek", film: [1743, 1960], script: "30–31", blurb: "Bluff your way into the pep rally and find Artie hanging from the hoop." },
  { id: "baby-shower", act: "heir", owner: "crown", title: "Baby Shower", hero: "Fiona", cast: "fiona", film: [1960, 2088], script: "32", blurb: "Open presents and fend off unsolicited advice from the princesses." },
  { id: "invasion", act: "heir", owner: "crown", title: "Villains Invade", hero: "Fiona", cast: "fiona", film: [2088, 2239], script: "33–38", blurb: "Witches fill the sky. Barricade the library and get everyone out." },
  { id: "gingy", act: "heir", owner: "crown", title: "Gingy's Life Flashes By", hero: "Gingy", cast: "gingy", film: [2239, 2340], script: "39–47", blurb: "Relive a gingerbread life, then dodge every question as Pinocchio." },
  { id: "shipwreck", act: "woods", owner: "quest", title: "Mutiny at the Helm", hero: "Shrek", cast: "shrek", film: [2340, 2590], script: "48–49", blurb: "Artie learns what kings really face and grabs the wheel." },
  { id: "merlin", act: "woods", owner: "quest", title: "Merlin's Retreat", hero: "Shrek", cast: "shrek", film: [2590, 2765], script: "50–51", blurb: "Chase Artie up the mountain to the camp of a very retired wizard." },
  { id: "fire-of-truth", act: "woods", owner: "quest", title: "The Fire of Truth", hero: "Shrek", cast: "shrek", film: [2765, 2974], script: "52", blurb: "Read the shapes in the smoke and have the talk neither of you wanted." },
  { id: "betrayal", act: "woods", owner: "crown", title: "Through the Catacombs", hero: "Fiona", cast: "fiona", film: [2974, 3139], script: "53–54", blurb: "Lead the princesses under the castle and straight into a trap." },
  { id: "pirates", act: "woods", owner: "quest", title: "Pirate Ambush", hero: "Shrek", cast: "shrek", film: [3139, 3266], script: "55", blurb: "Captain Hook attacks at dawn with pirates, evil trees and a piano." },
  { id: "body-swap", act: "woods", owner: "quest", title: "Side Effects", hero: "Artie", cast: "artie", film: [3266, 3458], script: "56–57", blurb: "Talk Merlin into one last spell and land in the wrong bodies." },
  { id: "go-go-away", act: "revolt", owner: "crown", title: "Go Go Away", hero: "Shrek", cast: "shrek", film: [3458, 3588], script: "58", blurb: "Far Far Away has been trashed. Bluff past the guards like a star." },
  { id: "dressing-room", act: "revolt", owner: "quest", title: "Charming's Dressing Room", hero: "Shrek", cast: "shrek", film: [3588, 3831], script: "59–64", blurb: "Confront Charming and tell a cruel lie to save Artie." },
  { id: "jailbreak", act: "revolt", owner: "quest", title: "Jailbreak", hero: "Fiona", cast: "fiona", film: [3831, 3975], script: "65", blurb: "Nobody is coming to rescue the princesses, so they rescue themselves." },
  { id: "rescue", act: "revolt", owner: "quest", title: "Storm the Castle", hero: "Fiona", cast: "fiona", film: [3975, 4255], script: "66–76", blurb: "Free the captives and fight your way through the gardens to the stage." },
  { id: "showtime", act: "show", owner: "quest", title: "Showtime", hero: "Shrek", cast: "shrek", film: [4255, 4531], script: "77–82", blurb: "Heckle Charming's musical from your chains until help crashes the stage." },
  { id: "happily", act: "show", owner: "quest", title: "Happily Ever After", hero: "Artie", cast: "artie", film: [4531, 4828], script: "82", blurb: "Swing down from the rafters and talk an army of villains out of villainy." },
  { id: "triplets", act: "show", owner: "crown", title: "Home in the Swamp", hero: "Shrek", cast: "shrek", film: [4828, 4967], script: "83–88", blurb: "Feed, change and chase three ogre babies through one long day at home." },
];
export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id);
export const chapterInfo = id => CHAPTERS.find(c => c.id === id);
