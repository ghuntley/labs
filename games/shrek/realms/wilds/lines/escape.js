// Run!. Original dialogue.
export default {
  'woo.1': { who: "donkey", text: "Whoa, easy there, sweetheart. I prefer to get acquainted nice and slowly. Guess I'm just old-fashioned!", mood: "nervous", power: 0.7, dir: "Nervous chuckle and placating patter; stress \"slowly\". Stalling a lovestruck dragon.", stress: "slowly", to: "dragon" },
  'woo.2': { who: "donkey", text: "I'm not prepared for anything this serious. Or this... roomy. Roomy's the word.", mood: "awkward", power: 0.7, dir: "Groping for a tactful word while eyeing her size; stress \"roomy\". Insulting her by accident.", stress: "roomy", to: "dragon" },
  'woo.3': { who: "donkey", text: "Let's ease into it. Friends first. Or pen pals! I travel a lot, but I adore getting postcards.", mood: "hopeful", power: 0.7, dir: "Rapid, desperate sales pitch; stress \"pen pals\". Offering the most distant relationship possible.", stress: "pen pals", to: "dragon" },
  'woo.4': { who: "donkey", text: "Hey! Hands off! That's my private tail!", mood: "panicked", power: 0.8, dir: "Indignant squawk as she tugs him back; stress \"private\". Outraged on behalf of his tail.", stress: "private", to: "dragon" },
  'woo.5': { who: "donkey", text: "Why are you puckering? Oh no. No, no, no!", mood: "panicked", power: 0.9, dir: "Dread accelerating into panic as the giant lips close in. Stress \"no\".", stress: "no", to: "dragon" },

  'sneak.1': { who: "shrek", text: "What in the world has he got into?", mood: "whisper", power: 0.5, dir: "Bewildered mutter from the shadows; stress \"got\". He leaves Donkey alone for five minutes.", stress: "got" },
  'sneak.2': { who: "shrek", text: "Hold tight, Donkey.", mood: "whisper", power: 0.5, dir: "Barely breathed while creeping past the gold; stress \"tight\". Grim focus.", stress: "tight" },

  'swing.1': { who: "shrek", text: "Missed!", mood: "annoyed", power: 0.7, dir: "Strangled groan as he sails straight past; stress \"Missed\". Heroic entrance ruined.", stress: "Missed" },
  'swing.2': { who: "shrek", text: "Now there's a thought.", mood: "sly", power: 0.6, dir: "Quick, low aside glancing up at the chandelier; stress \"there's\". Plan B arrives.", stress: "there's" },

  'grab.1': { who: "donkey", text: "Hello, Princess!", mood: "joyful", power: 0.8, dir: "Chirpy and casual mid-sprint; stress \"Princess\". Socialising in a life-or-death dash.", stress: "Princess", to: "fiona" },
  'grab.2': { who: "fiona", text: "It can speak!", mood: "surprised", power: 0.9, dir: "Astonished gasp while being hauled along; stress \"speak\". Another impossibility today.", stress: "speak", to: "shrek" },
  'grab.3': { who: "shrek", text: "Aye, and making it stop is the tricky bit!", mood: "sarcastic", power: 0.7, dir: "Shouted over his shoulder at full tilt; stress \"stop\". Weary expertise.", stress: "stop", to: "fiona" },

  'chase.1': { who: "donkey", text: "Faster! She's right behind us!", mood: "panicked", power: 0.9, dir: "Shrill and breathless from under Shrek's arm; stress \"behind\". Pure backseat driving.", stress: "behind", to: "shrek" },
  'chase.2': { who: "shrek", text: "Ooooh...", mood: "sad", power: 0.9, dir: "High, strangled whimper after the bump on the slide; stress \"Ooooh\". Eyes crossing in agony.", stress: "Ooooh" },

  'sword.1': { who: "shrek", text: "Right, you two make for the exit. Leave the dragon to me.", mood: "determined", power: 0.8, dir: "Firm, urgent command; stress \"me\". Stepping up as the unlikely hero.", stress: "me", to: "fiona" },
  'sword.2': { who: "shrek", text: "That should hold her.", mood: "determined", power: 0.8, dir: "Grunted as the sword bites into the chain; stress \"hold\". Hoping he's right.", stress: "hold" },
  'sword.3': { who: "shrek", text: "Run!", mood: "shouting", power: 1, dir: "Enormous bellow that fills the hall; stress \"Run\". Every ounce of urgency.", stress: "Run", fx: "echo" },

  'bridge.1': { who: "donkey", text: "The bridge is on fire!", mood: "panicked", power: 1, dir: "Hysterical shriek at a gallop; stress \"fire\". His worst fear, now upgraded.", stress: "fire" },
  'bridge.2': { who: "shrek", text: "Hang on!", mood: "determined", power: 0.9, dir: "Roared as the ropes give way; stress \"Hang\". Holding everyone together.", stress: "Hang" },

  'after.1': { who: "donkey", text: "You know, I feel a little sorry for her.", mood: "sad", power: 0.4, dir: "Quiet and wistful, glancing back; stress \"little\". A first flicker of fondness.", stress: "little" },
};
