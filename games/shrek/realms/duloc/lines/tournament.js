// The Tournament. Original dialogue.
export default {
  'speech.1': { who: "farquaad", text: "Gallant knights! You are the finest in all the realm. Today, one of you will prove himself...", mood: "pompous", power: 0.7, dir: "Grand, projected oratory drifting down the tunnel; stress \"finest\". A speech he rehearsed in the mirror.", stress: "finest", fx: "echo" },
  'speech.2': { who: "shrek", text: "Keep that up and you're headed for a smacked backside.", mood: "annoyed", power: 0.6, dir: "Low, warning growl while walking; stress \"smacked\". That jingle is driving him mad.", stress: "smacked", to: "donkey" },
  'speech.3': { who: "donkey", text: "My mistake.", mood: "guilty", power: 0.5, dir: "Quick and sheepish; stress \"mistake\". The tune is still stuck in his head.", stress: "mistake", to: "shrek" },
  'speech.4': { who: "farquaad", text: "Our victor will earn the honour... no, the privilege of saving fair Princess Fiona from the dragon's blazing keep!", mood: "pompous", power: 0.7, dir: "Lofty and self-correcting; stress \"privilege\". Dressing a suicide mission up as a prize.", stress: "privilege", anim: "present" },
  'speech.5': { who: "farquaad", text: "If he should fail, the runner-up will go in his place, and so on. A few of you may perish, but that is a price I am willing to pay.", mood: "smug", power: 0.6, dir: "Brisk housekeeping, then solemn nobility; stress \"I\". Utterly sincere about sacrificing other people.", stress: "I", anim: "shrug" },
  'speech.6': { who: "farquaad", text: "Let the games commence!", mood: "shouting", power: 0.8, dir: "Ringing proclamation; stress \"commence\". Cueing the applause he demands.", stress: "commence", anim: "fist_pump" },

  'spotted.1': { who: "farquaad", text: "Ugh! What is that? It's grotesque!", mood: "disgusted", power: 0.9, dir: "Shrill recoil mid-ceremony; stress \"is\". His perfect pageant has been spoiled.", stress: "is", to: "shrek", anim: "recoil" },
  'spotted.2': { who: "shrek", text: "Now, that's a bit rude. He's only a donkey.", mood: "annoyed", power: 0.5, dir: "Easy and mildly reproachful after glancing at Donkey; stress \"rude\". Deadpan mischief.", stress: "rude", to: "farquaad", anim: "shrug" },
  'spotted.3': { who: "farquaad", text: "Quite so. Knights, change of plan! My champion shall be whichever of you slays the ogre!", mood: "sly", power: 0.7, dir: "Cold beat, then a gleeful snap of command; stress \"champion\". Turning an embarrassment into sport.", stress: "champion", anim: "point" },

  'pint.1': { who: "shrek", text: "Whoa there, lads! Now hold on a moment!", mood: "nervous", power: 0.6, dir: "Hurried and placating as spears close in; stress \"on\". Backing toward the drinks table.", stress: "on", anim: "hands_out" },
  'pint.2': { who: "shrek", text: "Why don't we sort this out over a drink?", mood: "warm", power: 0.6, dir: "Chummy and hopeful, raising a tankard; stress \"drink\". A long shot worth trying.", stress: "drink", anim: "toast" },
  'pint.3': { who: "crowd", text: "Slay the monster!", mood: "angry", power: 0.9, dir: "Bloodthirsty roar from the stands; stress \"Slay\". The answer is a firm no.", stress: "Slay", fx: "crowd" },
  'pint.4': { who: "shrek", text: "No? Have it your way, then. Come on!", mood: "determined", power: 0.7, dir: "A shrug, then a relish-filled challenge; stress \"your\". Secretly glad they refused.", stress: "your" },

  'fight.1': { who: "donkey", text: "Look out below! I can't stop this thing!", mood: "giddy", power: 0.9, dir: "Whooping panic atop a runaway barrel; stress \"stop\". Half terrified, half thrilled.", stress: "stop" },
  'fight.2': { who: "donkey", text: "Shrek! Over here! Tag me in!", mood: "excited", power: 0.9, dir: "Bouncing at the ropes at full volume; stress \"Tag\". Desperate for his turn in the ring.", stress: "Tag", to: "shrek" },
  'fight.3': { who: "shrek", text: "Is that the best you've got?", mood: "showman", power: 0.8, dir: "Booming to the stands from the ropes; stress \"best\". The villain has become the crowd favourite.", stress: "best", anim: "flex" },
  'fight.4': { who: "fan", text: "The chair! Hit him with the chair!", mood: "shouting", power: 0.9, dir: "Frenzied shriek from the front row; stress \"chair\". A respectable lady gone feral.", stress: "chair", actor: "fan" },

  'won.1': { who: "shrek", text: "Oh, thank you! Thank you kindly! I'm here all week, so try the mutton!", mood: "showman", power: 0.8, dir: "Basking, lounge-singer patter with a laugh; stress \"week\". Milking the applause.", stress: "week", anim: "wave" },

  'deal.1': { who: "captain", text: "Shall I give the word, my lord?", mood: "determined", power: 0.6, dir: "Clipped and eager; stress \"word\". Crossbows ready and waiting.", stress: "word", to: "farquaad" },
  'deal.2': { who: "farquaad", text: "No. I've thought of something better.", mood: "sly", power: 0.6, dir: "Slow and calculating; stress \"better\". An idea has just hatched.", stress: "better", to: "captain" },
  'deal.3': { who: "farquaad", text: "Citizens of DuLoc, behold our champion!", mood: "showman", power: 0.8, dir: "Sudden booming showmanship; stress \"champion\". Rewriting the rules in public.", stress: "champion", anim: "present" },
  'deal.4': { who: "shrek", text: "Your what?", mood: "confused", power: 0.7, dir: "Blunt double take; stress \"what\". His triumph evaporates.", stress: "what", to: "farquaad" },
  'deal.5': { who: "farquaad", text: "Congratulations, ogre. You have won the right to undertake a grand and noble quest.", mood: "pompous", power: 0.6, dir: "Oily congratulations from on high; stress \"noble\". Laying on the flattery.", stress: "noble", to: "shrek" },
  'deal.6': { who: "shrek", text: "A quest? I've already got one. I'm trying to get my swamp back!", mood: "angry", power: 0.7, dir: "Heated and blunt, jabbing a finger upward; stress \"already\". He's come a long way to say this.", stress: "already", to: "farquaad", anim: "point" },
  'deal.7': { who: "farquaad", text: "Your swamp?", mood: "confused", power: 0.5, dir: "Blank, faintly distasteful echo; stress \"swamp\". He has no idea what this creature means.", stress: "swamp", to: "shrek" },
  'deal.8': { who: "shrek", text: "Aye, my swamp! The place where you dumped all those fairy tale creatures!", mood: "angry", power: 0.8, dir: "Faster and hotter; stress \"dumped\". Spelling out the grievance for the whole arena.", stress: "dumped", to: "farquaad" },
  'deal.9': { who: "farquaad", text: "I see. Very well, ogre, I'll offer you a bargain. Undertake my quest, and I'll return your swamp.", mood: "sly", power: 0.6, dir: "Smooth and measured; stress \"bargain\". A dealmaker who holds all the cards.", stress: "bargain", to: "shrek" },
  'deal.10': { who: "shrek", text: "Exactly how it used to be?", mood: "sly", power: 0.6, dir: "Slow and wary; stress \"Exactly\". Checking for the catch.", stress: "Exactly", to: "farquaad" },
  'deal.11': { who: "farquaad", text: "Right down to the last slimy mushroom.", mood: "smug", power: 0.6, dir: "Drawn-out, silky distaste; stress \"slimy\". Picturing the slime with a shudder.", stress: "slimy", to: "shrek" },
  'deal.12': { who: "shrek", text: "What about the squatters?", mood: "sly", power: 0.6, dir: "Quick follow-up; stress \"squatters\". Nailing down every term.", stress: "squatters", to: "farquaad" },
  'deal.13': { who: "farquaad", text: "Consider them gone.", mood: "smug", power: 0.5, dir: "Airy and immediate; stress \"gone\". Flicked away like crumbs.", stress: "gone", to: "shrek", anim: "dismiss" },
  'deal.14': { who: "shrek", text: "What sort of quest?", mood: "weary", power: 0.6, dir: "After a grudging pause; stress \"sort\". He knows he'll regret asking.", stress: "sort", to: "farquaad", shot: "close" },
};
