// Everything Kazza from the Quay has to say about it.
const LINES = {
  start: ["Day one at the Quay. Tourists, chips, no supervision. Beautiful.", "G'day, bin chook. Go get your hot chips.", "The Great Circular Quay Chip Heist is ON."],
  steal: ["Absolute grub. Love it.", "Nicked it clean off the plate!", "Daylight robbery, and the light's golden.", "Straight outta the cone. Pure class.", "He'll be telling his mates about this in Dusseldorf."],
  bigsteal: ["A whole {item}. Mate. Mate.", "Snatched the {item}! Bloody legend!", "A {item}?! That's a three-course meal for a bin chook."],
  swat: ["Swatted! Should've waited for the selfie.", "Copped a thong to the noggin.", "Tourist's fighting back! Retreat!"],
  bank: ["Banked in the fig tree. Nest egg sorted.", "Into the nest! The chicks are eating tonight.", "Deposit received. The Reserve Bank of Bin."],
  combo: ["{n}x streak! Untouchable!", "{n}x! Somebody stop this bird!", "{n}x multiplier. Bin chook's on fire."],
  full: ["Beak's full. Get back to the nest.", "Can't fit any more chips, mate. Bank it."],
  gullSteal: ["Gull's nicked one! Flying rat!", "MINE! said the seagull. Cheeky mongrel."],
  gullScare: ["Scared off the gull. Get out of it!", "Gull's had a gutful."],
  honk: ["HONK. Absolute unit of a noise.", "Tourists are dropping their chips in fright!", "Honked so loud the Opera House heard."],
  ranger: ["Council ranger! He's got a net!", "Here comes the fun police.", "Ranger's blown the whistle. Leg it!"],
  caught: ["Netted! Relocated to the Royal Botanic Garden. Again.", "The ranger got ya. Fine's in the mail."],
  escape: ["Lost the ranger. He's off to write a parking ticket.", "Ranger's given up. Smoko time."],
  ferry: ["FERRY HORN! Tuck your head in!", "Manly ferry's coming through! Brace!"],
  ferryHit: ["Blasted by the ferry horn. Seeing stars.", "That horn rattled your feathers loose."],
  ferryOk: ["Head under the wing. Too easy.", "Tucked and unbothered. Pro move."],
  cockatoo: ["Cockatoo's dobbed you in!", "Up there screaming like a car alarm. Tourists are onto you."],
  cockatooSays: ["OI! BIN BIRD! OVER HERE!", "SCREEEECH! THIEF! THIEF!", "GET A JOB, YA BIN CHOOK!", "HELLO COCKY! HE'S STEALING!"],
  bin: ["Tipped the bin! Smorgasbord!", "Bin's over. Dinner is served."],
  wave: ["Quota smashed. Another day at the office.", "Day done! Same time tomorrow, Quay."],
  over: ["That's a wrap. Back to the bins.", "Game over, chook. The Quay has won this round.", "Rack off, says the ranger. Fair enough."],
  quota: ["Missed the quota. The chicks are on Weet-Bix tonight."],
};

export function pick(key, vars = {}) {
  const pool = LINES[key];
  return pool[Math.floor(Math.random() * pool.length)].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}
