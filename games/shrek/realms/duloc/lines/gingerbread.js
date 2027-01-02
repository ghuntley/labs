// The Gingerbread Man. Original dialogue.
export default {
  'dunk.1': { who: "gingy", text: "You'll get nothing out of me!", mood: "determined", power: 0.8, dir: "Sputtering through milk, tiny but ferocious.", to: "thelonius" },
  'dunk.2': { who: "farquaad", text: "That will do. I think he's softened up.", mood: "smug", power: 0.6, dir: "Silky entrance, amused by his own pun." },

  'table.1': { who: "farquaad", text: "Ahem.", mood: "embarrassed", power: 0.5, dir: "Pointed throat-clear from below the tabletop.", to: "thelonius" },
  'table.2': { who: "farquaad", text: "Run, run, as fast as you can? Not without these.", mood: "sarcastic", power: 0.7, dir: "Taunting, waggling the broken legs.", to: "gingy", anim: "laugh" },

  'defy.1': { who: "gingy", text: "You're a monster!", mood: "angry", power: 0.8, dir: "Hoarse, furious squeak.", to: "farquaad" },
  'defy.2': { who: "farquaad", text: "Me? You fairy vermin foul my perfect kingdom!", mood: "disgusted", power: 0.7, dir: "Offended, then venomous.", to: "gingy", anim: "dismiss" },
  'defy.3': { who: "farquaad", text: "Now where are the rest hiding?", mood: "shouting", power: 0.8, dir: "Slams close, demanding.", to: "gingy", shot: "close" },

  'spit.1': { who: "gingy", text: "Take a bite!", mood: "determined", power: 0.9, dir: "Maximum tiny defiance before spitting.", to: "farquaad" },
  'spit.2': { who: "gingy", text: "Can't hear you from down there!", mood: "smug", power: 0.6, dir: "Needling him about his height.", to: "farquaad" },
  'spit.3': { who: "farquaad", text: "Ugh! Insolent biscuit!", mood: "disgusted", power: 0.8, dir: "Spluttering, wiping milk from his eye.", anim: "wipe_face" },

  'buttons.1': { who: "farquaad", text: "Perhaps I pluck off one of these...", mood: "menacing", power: 0.8, dir: "Slow and cruel, reaching for a button.", to: "gingy" },
  'buttons.2': { who: "gingy", text: "No! Anything but my gumdrops!", mood: "panicked", power: 1, dir: "Courage collapses into a shriek.", to: "farquaad" },
  'buttons.3': { who: "farquaad", text: "Then talk. Who hides them?", mood: "sly", power: 0.6, dir: "Soft and satisfied.", to: "gingy" },

  'muffin.1': { who: "gingy", text: "All right. Are you familiar with... the Muffin Man?", mood: "guilty", power: 0.6, dir: "Broken whisper, as if betraying a great secret.", to: "farquaad" },
  'muffin.2': { who: "farquaad", text: "The Muffin Man?", mood: "confused", power: 0.6, dir: "Leaning in, baffled.", to: "gingy" },
  'muffin.3': { who: "gingy", text: "The Muffin Man!", mood: "determined", power: 0.7, dir: "Urgent confirmation.", to: "farquaad" },
  'muffin.4': { who: "farquaad", text: "The one on Drury Lane?", mood: "excited", power: 0.6, dir: "Caught up in the rhythm despite himself.", to: "gingy" },
  'muffin.5': { who: "gingy", text: "Well, she married the Muffin Man!", mood: "shouting", power: 0.8, dir: "Triumphant nonsense, full voice.", to: "farquaad" },
  'muffin.6': { who: "farquaad", text: "She married the Muffin Man?!", mood: "confused", power: 0.8, dir: "Shrieking along, totally lost.", to: "gingy", anim: "hands_out" },

  'found.1': { who: "captain", text: "Sire! We've recovered it!", mood: "excited", power: 0.7, dir: "Bursting in, out of breath.", to: "farquaad" },
  'found.2': { who: "gingy", text: "Tell him nothing!", mood: "shouting", power: 0.9, dir: "Desperate warning.", to: "mirror" },
  'found.3': { who: "gingy", text: "Nooo!", mood: "panicked", power: 0.8, dir: "Falling wail, cut short by a lid.", fx: "muffled" },

  'mirror.1': { who: "farquaad", text: "Mirror! Is this not the most perfect kingdom?", mood: "pompous", power: 0.6, dir: "Preening, expecting flattery.", to: "mirror", anim: "present" },
  'mirror.2': { who: "mirror", text: "Strictly speaking, sire, you aren't a king.", mood: "awkward", power: 0.5, dir: "Delicate correction, clearing throat.", to: "farquaad", fx: "magic" },
  'mirror.3': { who: "farquaad", text: "Thelonius?", mood: "sly", power: 0.5, dir: "Casual menace without looking away.", to: "thelonius" },
  'mirror.4': { who: "mirror", text: "Yet! Marry a princess and you will be!", mood: "nervous", power: 0.7, dir: "Hasty recovery.", to: "farquaad", fx: "magic" },

  'show.1': { who: "mirror", text: "Sit back, my lord, and meet today's bachelorettes!", mood: "showman", power: 0.8, dir: "Instant switch to a booming game-show host.", fx: "magic" },
  'show.2': { who: "mirror", text: "Number one scrubs floors for two wicked sisters. Cinderella!", mood: "showman", power: 0.7, dir: "Glossy patter, racing through the red flags.", fx: "magic" },
  'show.3': { who: "mirror", text: "Number two lives with seven men and naps in a box. Snow White!", mood: "showman", power: 0.7, dir: "Winking enthusiasm.", fx: "magic" },
  'show.4': { who: "mirror", text: "Number three, a fiery redhead behind a dragon and a moat of lava. Princess Fiona!", mood: "showman", power: 0.8, dir: "Biggest sell of the night.", fx: "magic" },
  'show.5': { who: "mirror", text: "So, my lord. One, two, or three?", mood: "showman", power: 0.7, dir: "Drumroll cadence.", fx: "magic", to: "farquaad" },

  'pick.1': { who: "guards", text: "Two! Three! Pick two!", mood: "excited", power: 0.8, dir: "Overexcited guards calling numbers.", fx: "crowd" },
  'pick.2': { who: "thelonius", text: "Three, sire! Choose three!", mood: "excited", power: 0.8, dir: "Deep, slow, holding up the wrong number of fingers.", to: "farquaad" },
  'pick.3': { who: "mirror", text: "Ah, she is unavailable. Perhaps number three?", mood: "nervous", power: 0.6, dir: "Steering him, sweating behind the smile.", to: "farquaad", fx: "magic" },

  'chosen.1': { who: "farquaad", text: "Number three!", mood: "excited", power: 0.8, dir: "Decisive blurt.", to: "mirror", anim: "point" },
  'chosen.2': { who: "farquaad", text: "Fiona. Flawless.", mood: "dreamy", power: 0.6, dir: "Smitten sigh.", to: "mirror", shot: "close" },
  'chosen.3': { who: "mirror", text: "One small caveat. When the sun goes down, she...", mood: "awkward", power: 0.5, dir: "Reluctant disclosure.", to: "farquaad", fx: "magic" },
  'chosen.4': { who: "farquaad", text: "Enough!", mood: "shouting", power: 0.8, dir: "Cutting him off.", to: "mirror", anim: "dismiss" },
  'chosen.5': { who: "farquaad", text: "With her as queen, I shall be the perfect king!", mood: "triumphant", power: 0.8, dir: "Grand proclamation.", to: "mirror", anim: "fist_pump" },
  'chosen.6': { who: "farquaad", text: "Captain! Gather your best knights. We shall hold a tournament.", mood: "pompous", power: 0.7, dir: "Commanding, with a wicked smile.", to: "captain" },
};
