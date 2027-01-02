// Welcome to DuLoc. Original dialogue.
export default {
  'arrive.1': { who: "donkey", text: "And there it is! That's DuLoc. I told you I'd find it!", mood: "excited", power: 0.8, dir: "Bursting out of the field at full speed; stress \"DuLoc\". Proud as a tour guide who got lucky.", stress: "DuLoc", to: "shrek" },
  'arrive.2': { who: "shrek", text: "So that must be where Lord Farquaad lives.", mood: "surprised", power: 0.4, dir: "Slow, craning upward; stress \"Farquaad\". Taking in a tower that just keeps going.", stress: "Farquaad", to: "donkey" },
  'arrive.3': { who: "shrek", text: "Do you suppose he's making up for something?", mood: "cheeky", power: 0.6, dir: "Sly nudge followed by a hearty chuckle; stress \"making up\". Very pleased with his own joke.", stress: "making up", to: "donkey", anim: "laugh" },
  'arrive.4': { who: "shrek", text: "...Forget it.", mood: "weary", power: 0.5, dir: "A deflated groan after dead silence; stress \"Forget\". The joke has sailed clean over Donkey's head.", stress: "Forget", to: "donkey" },

  'lot.1': { who: "donkey", text: "Hey, wait for me, Shrek!", mood: "excited", power: 0.6, dir: "Hurried and plaintive, trotting to catch up; stress \"wait\". Still puzzling over the joke.", stress: "wait", to: "shrek" },
  'lot.2': { who: "townsman", text: "Hurry, dear, we're late!", mood: "nervous", power: 0.6, dir: "Hushed, anxious urging in the distance; stress \"late\". Being late in DuLoc is dangerous.", stress: "late", vo: true },

  'mascot.1': { who: "shrek", text: "Oi! You there!", mood: "warm", power: 0.5, dir: "Loud, casual hail across the car park; stress \"there\". He thinks he's being friendly.", stress: "there", anim: "wave" },
  'mascot.2': { who: "mascot", text: "Aaaieee!", mood: "panicked", power: 1, dir: "Instant shrill shriek from inside a giant costume head; stress \"Aaaieee\". Pure terror.", stress: "Aaaieee", fx: "muffled" },
  'mascot.3': { who: "shrek", text: "Hold on a second! Look, I'm not going to eat you. I just...", mood: "weary", power: 0.6, dir: "Calling after him, then trailing off; stress \"eat\". This happens everywhere he goes.", stress: "eat", anim: "hands_out" },
  'mascot.4': { who: "shrek", text: "I am not going through that maze.", mood: "grumpy", power: 0.5, dir: "Flat mutter after a sigh; stress \"not\". Patience for theme-park queues is zero.", stress: "not" },

  'gate.1': { who: "shrek", text: "Shift, you miserable contraption!", mood: "grumpy", power: 0.6, dir: "Strained grunting as he forces his belly through; stress \"contraption\". Personally offended by a turnstile.", stress: "contraption" },
  'gate.2': { who: "donkey", text: "I reckon they built that gate for somebody smaller.", mood: "playful", power: 0.6, dir: "Leisurely, amused observation; stress \"smaller\". Enjoying the show from a safe distance.", stress: "smaller", to: "shrek" },

  'empty.1': { who: "shrek", text: "It's quiet in here. Too quiet.", mood: "sly", power: 0.5, dir: "Low and slow, scanning the empty street; stress \"Too\". Hamming up the suspense a little.", stress: "Too", to: "donkey", anim: "look_around" },
  'empty.2': { who: "shrek", text: "Where's everybody got to?", mood: "confused", power: 0.5, dir: "Puzzled and uneasy; stress \"got\". A spotless town with nobody in it feels wrong.", stress: "got", to: "donkey" },
  'empty.3': { who: "donkey", text: "Ooh, look at this!", mood: "excited", power: 0.8, dir: "Sudden bright squeak; stress \"this\". An unattended lever is irresistible.", stress: "this", to: "shrek" },

  'song.1': { who: "puppets", text: "The bell in the tower goes ding-a-ling-dong! We wind up our keys and go marching along.", mood: "singing", power: 0.7, dir: "Clockwork waltz in three-four time, bright and mechanical; stress \"marching\". Forced cheer from citizens run like toys.", stress: "marching", sung: true },
  'song.2': { who: "puppets", text: "At eight we eat porridge, at nine we salute, at ten we admire his magnificent boot.", mood: "singing", power: 0.7, dir: "Same lilting waltz, crisp on every beat; stress \"magnificent\". Absurd devotion delivered with painted smiles.", stress: "magnificent", sung: true },
  'song.3': { who: "puppets", text: "Ding-dong, ding-dong, the gears go around! No happier cogs in the land can be found!", mood: "singing", power: 0.8, dir: "Refrain, fuller and sweeter, holding the two bell notes; stress \"gears\". Relentless, slightly sinister happiness.", stress: "gears", sung: true },
  'song.4': { who: "puppets", text: "At noon we all laugh at his lordship's best joke. At one we report any muttering folk.", mood: "singing", power: 0.7, dir: "Same waltz, sugary throughout; stress \"muttering\". The threat slips by without a flicker of concern.", stress: "muttering", sung: true },
  'song.5': { who: "puppets", text: "At two we all measure how tall he has grown. The mightiest giant that ever was known!", mood: "singing", power: 0.7, dir: "Same waltz, swelling with reverence; stress \"tall\". A whopping lie sung as gospel.", stress: "tall", sung: true },
  'song.6': { who: "puppets", text: "Ding-dong, ding-dong, now stand very still! And smile for your portrait. You must, and you will!", mood: "singing", power: 0.8, dir: "Final refrain building to a big held chord; stress \"still\". A cheery command just before the flash.", stress: "still", sung: true },

  'again.1': { who: "donkey", text: "Wow! Let's do it again!", mood: "giddy", power: 0.9, dir: "Dazzled and immediate; stress \"again\". Already lunging back for the lever.", stress: "again", to: "shrek" },
  'again.2': { who: "shrek", text: "No. No, no, no. No!", mood: "annoyed", power: 0.8, dir: "Rapid-fire refusals while hauling him back by the tail; stress \"No\". Once was plenty.", stress: "No", to: "donkey" },

  'hunt.1': { who: "shrek", text: "Not one speck of mud anywhere. It's horrible.", mood: "disgusted", power: 0.5, dir: "Slow, appalled survey; stress \"anywhere\". Cleanliness offends him deeply.", stress: "anywhere" },
  'hunt.2': { who: "donkey", text: "Look, they sell little dolls of him!", mood: "amazed", power: 0.6, dir: "Quick, delighted discovery at the souvenir stall; stress \"dolls\". He would absolutely buy one.", stress: "dolls", to: "shrek" },
  'hunt.3': { who: "shrek", text: "Hear those trumpets? That way.", mood: "determined", power: 0.5, dir: "Brisk and decisive; stress \"That\". Finally a lead on where the town has gone.", stress: "That", to: "donkey" },
};
