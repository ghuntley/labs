// Welcome to DuLoc. Original dialogue.
export default {
  'arrive.1': { who: "donkey", text: "There it is! DuLoc! Told you I'd find it!", mood: "excited", power: 0.8, dir: "Proud and bouncy, bursting out of the crops.", to: "shrek" },
  'arrive.2': { who: "shrek", text: "So that's Farquaad's castle.", mood: "surprised", power: 0.4, dir: "Craning his neck up and up.", to: "donkey" },
  'arrive.3': { who: "shrek", text: "Reckon he's making up for something?", mood: "cheeky", power: 0.6, dir: "Sly nudge, chuckling at his own joke.", to: "donkey", anim: "laugh" },
  'arrive.4': { who: "shrek", text: "...Never mind.", mood: "weary", power: 0.5, dir: "The joke dies in silence.", to: "donkey" },

  'lot.1': { who: "donkey", text: "Wait for me, Shrek!", mood: "excited", power: 0.6, dir: "Trotting across the empty lot.", to: "shrek" },
  'lot.2': { who: "townsman", text: "Quickly, dear, we'll miss it!", mood: "nervous", power: 0.6, dir: "Hurried passer-by in the distance.", vo: true },

  'mascot.1': { who: "shrek", text: "Oi! You there!", mood: "warm", power: 0.5, dir: "Calling out, almost friendly.", anim: "wave" },
  'mascot.2': { who: "mascot", text: "Aaaieee!", mood: "panicked", power: 1, dir: "High muffled shriek inside a giant costume head.", fx: "muffled" },
  'mascot.3': { who: "shrek", text: "Relax! I'm not here to eat anybody!", mood: "weary", power: 0.6, dir: "Calling after him, arms out.", anim: "hands_out" },
  'mascot.4': { who: "shrek", text: "I'm not doing the maze.", mood: "grumpy", power: 0.5, dir: "Flat decision before ploughing straight through." },

  'gate.1': { who: "donkey", text: "I think that gate was built for somebody smaller.", mood: "playful", power: 0.6, dir: "Teasing, having slipped through easily.", to: "shrek" },
  'gate.2': { who: "shrek", text: "Budge, you rotten contraption!", mood: "grumpy", power: 0.6, dir: "Grunting, wedged in a turnstile." },

  'empty.1': { who: "shrek", text: "Quiet. Far too quiet.", mood: "sly", power: 0.5, dir: "Low, wary, scanning the empty street.", to: "donkey", anim: "look_around" },
  'empty.2': { who: "shrek", text: "Where has everyone gone?", mood: "confused", power: 0.5, dir: "Echoing slightly in the empty square.", to: "donkey" },
  'empty.3': { who: "donkey", text: "Ooh! A lever!", mood: "excited", power: 0.8, dir: "Irresistibly drawn to it.", to: "shrek" },

  'song.1': { who: "puppets", text: "Hello, friend, come on in, wipe your boots and wear a grin!", mood: "singing", power: 0.7, dir: "Bright, chirpy wind-up choir, perfectly in step.", sung: true },
  'song.2': { who: "puppets", text: "Here in DuLoc rules are fun, follow each and every one!", mood: "singing", power: 0.7, dir: "Mechanical cheer with a hint of threat.", sung: true },
  'song.3': { who: "puppets", text: "Trim your hedge and mind your manners, smile beneath our lordship's banners!", mood: "singing", power: 0.7, dir: "Bouncy and relentless.", sung: true },
  'song.4': { who: "puppets", text: "DuLoc, DuLoc, shiny, neat and small! DuLoc is the perfect place for all!", mood: "singing", power: 0.8, dir: "Big squeaky finale, holding the last note.", sung: true },

  'again.1': { who: "donkey", text: "Incredible! One more time!", mood: "giddy", power: 0.9, dir: "Dazzled, already turning back to the lever.", to: "shrek" },
  'again.2': { who: "shrek", text: "No. No, no, no. Absolutely not.", mood: "annoyed", power: 0.8, dir: "Grabbing a tail, firm and fast.", to: "donkey" },

  'hunt.1': { who: "shrek", text: "Spotless. Not a speck of mud anywhere. Horrible.", mood: "sarcastic", power: 0.5, dir: "Disgusted tourist." },
  'hunt.2': { who: "donkey", text: "They've got his face on the cups!", mood: "amazed", power: 0.6, dir: "Delighted by merchandise.", to: "shrek" },
  'hunt.3': { who: "shrek", text: "Hear that? Trumpets.", mood: "determined", power: 0.5, dir: "Perking up at a distant fanfare.", to: "donkey" },
};
