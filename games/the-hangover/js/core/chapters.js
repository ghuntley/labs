// The film in playing order. `script` is the range of lines in the reference transcript;
// `film` is the matching span in seconds.
export const ACTS = [
  { id: 'friday', title: "Friday", sub: "Two days earlier" },
  { id: 'morning', title: "Saturday morning", sub: "What happened last night?" },
  { id: 'afternoon', title: "Saturday afternoon", sub: "It gets worse" },
  { id: 'homecoming', title: "Saturday night to Sunday", sub: "Bring Doug home" },
];
export const CHAPTERS = [
  { id: 'cold-open', act: 'friday', title: "Five Hours to Go", lead: 'Tracy', script: [1, 46], film: [0, 218], blurb: "The wedding is set up, the groom is missing, and Phil finally calls." },
  { id: 'fitting', act: 'friday', title: "Brothers Now", lead: 'Doug', script: [47, 176], film: [218, 364], blurb: "Convince Alan he belongs on the trip and borrow the one car nobody should lend you." },
  { id: 'pickup', act: 'friday', title: "The Getaway", lead: 'Phil', script: [177, 295], film: [364, 556], blurb: "Escape the classroom and pry Stu loose for a quiet weekend of wine tasting." },
  { id: 'road-trip', act: 'friday', title: "Vegas, Baby", lead: 'Doug', script: [296, 423], film: [556, 826], blurb: "Four friends, one borrowed convertible and a long desert highway." },
  { id: 'check-in', act: 'friday', title: "The Villa", lead: 'Phil', script: [424, 609], film: [826, 1164], blurb: "Upgrade to the villa, keep up the wine-country story and admire a family heirloom." },
  { id: 'rooftop', act: 'friday', title: "The Wolf Pack", lead: 'Phil', script: [610, 753], film: [1164, 1386], blurb: "Sneak onto the roof for a toast to a night nobody will remember." },
  { id: 'wake-up', act: 'morning', title: "The Morning After", lead: 'Stu', script: [754, 871], film: [1386, 1727], blurb: "A wrecked suite, a missing tooth, a tiger in the bathroom and no Doug." },
  { id: 'clues', act: 'morning', title: "Empty Your Pockets", lead: 'Phil', script: [872, 957], film: [1727, 1899], blurb: "Piece together the last things anyone remembers over a queasy breakfast." },
  { id: 'cruiser', act: 'morning', title: "Your Car, Officers", lead: 'Phil', script: [958, 1032], film: [1899, 2042], blurb: "A mattress on a statue, and a very unexpected ride from the valet." },
  { id: 'hospital', act: 'morning', title: "Bedside Manner", lead: 'Phil', script: [1033, 1121], film: [2042, 2221], blurb: "Chase a busy doctor for answers about 2:45 a.m." },
  { id: 'chapel', act: 'morning', title: "Just Married", lead: 'Stu', script: [1122, 1361], film: [2221, 2568], blurb: "Eddie remembers last night fondly. Two strangers in the car park do not." },
  { id: 'jade', act: 'afternoon', title: "Meet the Wife", lead: 'Stu', script: [1362, 1461], film: [2568, 2748], blurb: "Return the baby to apartment 825 and meet the bride." },
  { id: 'lockup', act: 'afternoon', title: "Cut a Deal", lead: 'Phil', script: [1462, 1657], film: [2748, 3127], blurb: "Talk your way out of a weekend in jail, at a shocking price." },
  { id: 'trunk', act: 'afternoon', title: "Something in the Trunk", lead: 'Phil', script: [1658, 1822], film: [3127, 3468], blurb: "The car survived. Whatever is knocking inside it is less pleased." },
  { id: 'champ', act: 'afternoon', title: "Uninvited Guest", lead: 'Phil', script: [1823, 1922], film: [3468, 3667], blurb: "The tiger's owner is waiting in the villa, and he wants a chorus." },
  { id: 'tiger', act: 'afternoon', title: "Precious Cargo", lead: 'Stu', script: [1923, 2049], film: [3667, 3927], blurb: "Get a sleeping tiger out of the hotel and home before it wakes." },
  { id: 'footage', act: 'afternoon', title: "Caught on Camera", lead: 'Phil', script: [2050, 2133], film: [3927, 4086], blurb: "Security footage shows exactly how the tiger left home." },
  { id: 'ransom', act: 'homecoming', title: "Eighty Grand", lead: 'Stu', script: [2134, 2296], film: [4086, 4406], blurb: "A wrong turn, a swapped satchel and a ransom due at dawn." },
  { id: 'blackjack', act: 'homecoming', title: "Counting Cards", lead: 'Alan', script: [2297, 2378], film: [4406, 4662], blurb: "Turn ten thousand into eighty before the pit boss catches on." },
  { id: 'exchange', act: 'homecoming', title: "Big Rock", lead: 'Stu', script: [2379, 2546], film: [4662, 5007], blurb: "Hand over the money in the desert and get Doug back. Any Doug." },
  { id: 'found', act: 'homecoming', title: "Look Up", lead: 'Stu', script: [2547, 2700], film: [5007, 5305], blurb: "Race back to the one place nobody checked." },
  { id: 'race-home', act: 'homecoming', title: "Three and a Half Hours", lead: 'Phil', script: [2701, 2732], film: [5305, 5419], blurb: "Floor it to Los Angeles and get dressed on the way." },
  { id: 'wedding', act: 'homecoming', title: "The Reception", lead: 'Stu', script: [2733, 2900], film: [5419, 5982], blurb: "Vows, a long-overdue breakup and the photos nobody remembers taking." },
];
export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id);
