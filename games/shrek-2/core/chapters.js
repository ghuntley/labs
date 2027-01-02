// Campaign order. film = [start, end] seconds (provisional until aligned with the keyframes).
// scene refers to the numbered scenes of the reference transcript.
export const ACTS = [
  { id: 'arrival', title: 'Meet the Parents' },
  { id: 'potion', title: 'Happily Ever After' },
  { id: 'ball', title: 'The Royal Ball' },
];
export const CHAPTERS = [
  { id: "prologue", act: "arrival", title: "Once Upon a Time", hero: "charming:armor", film: [0, 170], scene: "1", blurb: "Ride through blizzard and desert as the bravest, handsomest prince in all the land." },
  { id: "honeymoon", act: "arrival", title: "The Honeymoon", hero: "shrek", film: [170, 320], scene: "2a", blurb: "Gingerbread cottages, a beach picnic, a forged ring and an angry mob." },
  { id: "homecoming", act: "arrival", title: "Home Sweet Swamp", hero: "shrek", film: [320, 450], scene: "2b", blurb: "Someone has been looking after the swamp. Badly." },
  { id: "invitation", act: "arrival", title: "The Royal Invitation", hero: "shrek", film: [450, 570], scene: "3", blurb: "A summons from Far Far Away. Shrek is definitely not going." },
  { id: "journey", act: "arrival", title: "Are We There Yet?", hero: "shrek", film: [570, 690], scene: "3-4a", blurb: "Seven hundred miles in an onion carriage with Donkey." },
  { id: "arrival", act: "arrival", title: "Welcome to Far Far Away", hero: "shrek", film: [690, 900], scene: "4b", blurb: "The kingdom turns out to greet its princess and her new husband." },
  { id: "dinner", act: "arrival", title: "Family Dinner", hero: "shrek", film: [900, 1110], scene: "5", blurb: "Mind your manners at the royal table. Or don't." },
  { id: "godmother", act: "arrival", title: "Fairy Godmother", hero: "fiona", film: [1110, 1380], scene: "6", blurb: "One tear brings a visitor with a wand and a very full sales pitch." },
  { id: "deal", act: "arrival", title: "The Deal", hero: "harold", film: [1380, 1620], scene: "7a", blurb: "A midnight carriage ride the king cannot refuse." },
  { id: "poison-apple", act: "arrival", title: "The Poison Apple", hero: "harold:cloak", film: [1620, 1740], scene: "7b", blurb: "Slip into the roughest tavern in the kingdom and hire some help." },
  { id: "diary", act: "potion", title: "Dear Diary", hero: "shrek", film: [1740, 1880], scene: "8", blurb: "A sleepless night in Fiona's childhood bedroom." },
  { id: "ambush", act: "potion", title: "Ambush in the Woods", hero: "shrek", film: [1880, 2110], scene: "9a", blurb: "A morning hunt goes wrong when a small, well-dressed assassin strikes." },
  { id: "teardrop", act: "potion", title: "One Teardrop", hero: "shrek", film: [2110, 2260], scene: "9b", blurb: "Make Donkey cry, and try to resist a pair of enormous eyes." },
  { id: "morning", act: "potion", title: "Where Is Shrek?", hero: "fiona", film: [2260, 2380], scene: "10", blurb: "Chase your evasive father around the palace gardens." },
  { id: "factory", act: "potion", title: "The Potion Factory", hero: "shrek", film: [2380, 2620], scene: "11a", blurb: "Talk your way inside and ask the Fairy Godmother for help." },
  { id: "heist", act: "potion", title: "The Great Potion Heist", hero: "puss", film: [2620, 2860], scene: "11b", blurb: "Climb the shelves, steal a happy ending and get out." },
  { id: "potion", act: "potion", title: "Happily Ever After", hero: "shrek", film: [2860, 3100], scene: "12", blurb: "One sip for you and your true love. What could go wrong?" },
  { id: "handsome", act: "potion", title: "The New Shrek", hero: "shrek:human_baggy", film: [3100, 3330], scene: "13", blurb: "Wake up gorgeous, find some clothes and beat the midnight deadline." },
  { id: "impostor", act: "potion", title: "The Impostor", hero: "shrek:human", film: [3330, 3600], scene: "14", blurb: "Race back to Fiona before someone else claims your name." },
  { id: "eavesdrop", act: "ball", title: "Overheard", hero: "shrek:human", film: [3600, 3790], scene: "15", blurb: "Drown your sorrows at the Poison Apple and uncover a plot." },
  { id: "red-carpet", act: "ball", title: "Red Carpet", hero: "fiona:human", film: [3790, 3900], scene: "16a", blurb: "Fairy-tale celebrities arrive for the royal ball." },
  { id: "knights", act: "ball", title: "Knights on Patrol", hero: "shrek:human", film: [3900, 4010], scene: "16b", blurb: "Outrun the law while your friends watch it all on the Magic Mirror." },
  { id: "tea", act: "ball", title: "A Cup of Tea", hero: "harold", film: [4010, 4100], scene: "16c", blurb: "The king carries two cups to his daughter." },
  { id: "jailbreak", act: "ball", title: "Jailbreak", hero: "gingy", film: [4100, 4260], scene: "17a", blurb: "Break into the island prison and free your friends." },
  { id: "mongo", act: "ball", title: "Mongo", hero: "mongo", film: [4260, 4380], scene: "17b", blurb: "Bake something enormous and stomp through the city." },
  { id: "siege", act: "ball", title: "Storming the Castle", hero: "shrek:human", film: [4380, 4640], scene: "18", blurb: "Dodge fireballs and hot milk while Fiona dodges a kiss." },
  { id: "showdown", act: "ball", title: "Stop the Kiss", hero: "shrek:human", film: [4640, 4830], scene: "19a", blurb: "Crash the ball and keep the wand away from the Fairy Godmother." },
  { id: "midnight", act: "ball", title: "Midnight", hero: "fiona:ball", film: [4830, 4990], scene: "19b-21", blurb: "A father's secret, a blessing, and one last choice before the clock strikes." },
  { id: "fiesta", act: "ball", title: "Fiesta", hero: "donkey", film: [4990, 5200], scene: "22-23", blurb: "Dance the night away, then meet some surprising new arrivals." },
];
export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id);
export const chapterInfo = id => CHAPTERS.find(c => c.id === id);
