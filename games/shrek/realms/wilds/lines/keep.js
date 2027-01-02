// Looking for Stairs. Original dialogue.
export default {
  'enter.1': { who: "donkey", text: "Are you scared?", mood: "whisper", power: 0.6, dir: "Tiny, shaky whisper in the dark; stress \"scared\". Hoping Shrek says yes first.", stress: "scared", to: "shrek" },
  'enter.2': { who: "shrek", text: "No.", mood: "whisper", power: 0.4, dir: "Low, curt and immediate; stress \"No\". Eyes on the shadows.", stress: "No", to: "donkey" },
  'enter.3': { who: "donkey", text: "Good. Neither am I. Because there's nothing wrong with being scared. Fear is a sensible way to react somewhere unfamiliar.", mood: "nervous", power: 0.6, dir: "Babbling faster and faster; stress \"wrong\". Reassuring nobody but himself.", stress: "wrong", to: "shrek" },
  'enter.4': { who: "donkey", text: "Somewhere unfamiliar and deadly, with a dragon that eats knights and breathes fire. A little fear doesn't make you a coward. 'Cause I know I'm no coward.", mood: "nervous", power: 0.7, dir: "Spiralling whisper-ramble; stress \"deadly\". Protesting far too much.", stress: "deadly", to: "shrek" },
  'enter.5': { who: "shrek", text: "Donkey, two things. Shut. Up.", mood: "annoyed", power: 0.7, dir: "Slow, deliberate and quiet; stress \"Up\". Counting off one syllable at a time.", stress: "Up", to: "donkey", anim: "shush" },

  'helmet.1': { who: "shrek", text: "Well, he won't be needing this.", mood: "smug", power: 0.5, dir: "Offhand mutter as he borrows a fallen knight's helmet; stress \"needing\". Gallows practicality.", stress: "needing" },

  'split.1': { who: "shrek", text: "Head off that way and hunt down some stairs.", mood: "determined", power: 0.5, dir: "Brisk, low instruction; stress \"stairs\". Mostly keen to get some quiet.", stress: "stairs", to: "donkey", anim: "point" },
  'split.2': { who: "donkey", text: "Stairs? Aren't we here for the princess?", mood: "confused", power: 0.6, dir: "Genuinely puzzled whisper; stress \"princess\". Missing the connection entirely.", stress: "princess", to: "shrek" },
  'split.3': { who: "shrek", text: "She lives upstairs, in the topmost chamber of the highest tower.", mood: "deadpan", power: 0.5, dir: "Reciting from memory, flat and certain; stress \"highest\". The storybook from the outhouse.", stress: "highest", to: "donkey" },
  'split.4': { who: "donkey", text: "How can you be so sure?", mood: "confused", power: 0.5, dir: "Drawn-out sceptical squint; stress \"sure\". Challenging the expert.", stress: "sure", to: "shrek" },
  'split.5': { who: "shrek", text: "I came across it in a book once.", mood: "smug", power: 0.5, dir: "Dry toss over his shoulder; stress \"book\". Leaving out what he did with the page.", stress: "book", to: "donkey" },

  'stairs.1': { who: "donkey", text: "Fine by me. You take the dragon. I'll take the stairs.", mood: "determined", power: 0.7, dir: "Quick, relieved agreement; stress \"stairs\". Delighted with this division of labour.", stress: "stairs" },
  'stairs.2': { who: "donkey", text: "Those stairs had better watch out. I'm about to take drastic steps.", mood: "determined", power: 0.6, dir: "Brisk, swaggering self-talk in the gloom; stress \"drastic\". Puns as a shield against fear.", stress: "drastic" },
  'stairs.3': { who: "donkey", text: "Step right up! I'm always one step ahead. Give me a single step and I'll step all over it.", mood: "nervous", power: 0.6, dir: "Rambling on, voice thinning; stress \"ahead\". The bravado is wearing through.", stress: "ahead" },
  'stairs.4': { who: "donkey", text: "That sure is a lot of empty armour.", mood: "afraid", power: 0.6, dir: "Slow and gulping; stress \"empty\". Doing grim arithmetic about previous visitors.", stress: "empty" },

  'wake.1': { who: "shrek", text: "Well, there's the princess. But where could the...", mood: "warm", power: 0.5, dir: "Thoughtful murmur, cut off mid-word; stress \"princess\". Tempting fate.", stress: "princess" },
  'wake.2': { who: "donkey", text: "Dragon!", mood: "panicked", power: 1, dir: "Ear-splitting scream from across the hall; stress \"Dragon\". Finishing Shrek's sentence.", stress: "Dragon", fx: "echo" },

  'flee.1': { who: "shrek", text: "Donkey, watch out!", mood: "shouting", power: 0.9, dir: "Urgent bellow as he dives in; stress \"watch\". Instinct to protect his friend.", stress: "watch", to: "donkey" },
  'flee.2': { who: "shrek", text: "Got you!", mood: "determined", power: 0.8, dir: "Triumphant grunt, grabbing the tail; stress \"Got\". Confidence that lasts two seconds.", stress: "Got" },

  'cornered.1': { who: "donkey", text: "No. Oh no, no, no!", mood: "afraid", power: 0.9, dir: "Rising whimpers as he backs to the edge; stress \"no\". Nowhere left to run.", stress: "no", to: "dragon" },
  'cornered.2': { who: "donkey", text: "Oh my, what huge teeth you have!", mood: "afraid", power: 0.7, dir: "Trembling fairy-tale gasp; stress \"huge\". The worst possible thing to say.", stress: "huge", to: "dragon" },

  'charm.1': { who: "donkey", text: "I mean pearly white teeth! I bet your lunch tells you this all the time, but you must scrub them, because that is one dazzling smile. Is that a hint of mint?", mood: "nervous", power: 0.7, dir: "Frantic flattery at breakneck speed; stress \"pearly\". Improvising his way off the menu.", stress: "pearly", to: "dragon" },
  'charm.2': { who: "donkey", text: "You don't want me! I'm all gristle and stringy bits!", mood: "afraid", power: 0.7, dir: "Rapid, high-pitched plea; stress \"stringy\". Underselling himself as a meal.", stress: "stringy", to: "dragon" },
  'charm.3': { who: "donkey", text: "Who's a good dragon? Sit! Stay!", mood: "giddy", power: 0.7, dir: "Manic, coaxing baby talk; stress \"Sit\". Treating a monster like a puppy.", stress: "Sit", to: "dragon" },
  'charm.4': { who: "donkey", text: "And another thing! You're... you're a lady dragon!", mood: "amazed", power: 0.7, dir: "Scrambling for anything, then a jolt of discovery. Stress \"lady\".", stress: "lady", to: "dragon" },
  'charm.5': { who: "donkey", text: "Well, naturally you are. You're practically oozing feminine charm.", mood: "sly", power: 0.7, dir: "Slow, overcorrected smoothness; stress \"naturally\". Laying it on with a shovel.", stress: "naturally", to: "dragon" },
  'charm.6': { who: "donkey", text: "What's wrong? Have you got a speck in your eye?", mood: "confused", power: 0.6, dir: "Innocent concern, slowing down; stress \"eye\". Completely misreading the fluttering lashes.", stress: "eye", to: "dragon" },
  'charm.7': { who: "donkey", text: "Oh. Ohhh no.", mood: "awkward", power: 0.7, dir: "Slow, sinking realisation; stress \"no\". The flattery worked far too well.", stress: "no", to: "dragon" },

  'taken.1': { who: "donkey", text: "Listen, I'd love to stay, but I've got very weak lungs, and I doubt this would work out with you blowing smoke rings.", mood: "nervous", power: 0.8, dir: "Coughing through a hurried excuse; stress \"work\". Trying to let a dragon down gently.", stress: "work", to: "dragon" },
  'taken.2': { who: "donkey", text: "Shrek! No! Shreeek!", mood: "panicked", power: 1, dir: "Wailing as he's carried off; stress \"Shreeek\". His voice stretching into the distance.", stress: "Shreeek", fx: "echo" },
};
