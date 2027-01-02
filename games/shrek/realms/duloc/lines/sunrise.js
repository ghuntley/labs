// The Deed. Original dialogue.
export default {
  'petals.1': { who: "fiona", text: "Confess... conceal... confess... conceal...", mood: "nervous", power: 0.5, dir: "Whispering over each plucked petal." },
  'petals.2': { who: "fiona", text: "Confess.", mood: "determined", power: 0.7, dir: "The last petal decides it." },
  'petals.3': { who: "fiona", text: "Shrek! I have something to tell...", mood: "determined", power: 0.8, dir: "Rushing outside, stopping short at the sunrise." },

  'bitter.1': { who: "fiona", text: "Shrek? Is something wrong?", mood: "nervous", power: 0.5, dir: "Faltering at his expression.", to: "shrek" },
  'bitter.2': { who: "shrek", text: "Never better!", mood: "sarcastic", power: 0.7, dir: "Brittle, too bright.", to: "fiona" },
  'bitter.3': { who: "fiona", text: "There's something you should know.", mood: "awkward", power: 0.6, dir: "Hesitant.", to: "shrek" },
  'bitter.4': { who: "shrek", text: "Save it. I heard plenty last night.", mood: "angry", power: 0.6, dir: "Cold.", to: "fiona" },
  'bitter.5': { who: "fiona", text: "You heard?", mood: "afraid", power: 0.7, dir: "Stricken.", to: "shrek" },
  'bitter.6': { who: "shrek", text: "\"Who could ever adore such a hideous beast?\"", mood: "angry", power: 0.7, dir: "Quoting her with quiet fury.", to: "fiona", shot: "close" },
  'bitter.7': { who: "fiona", text: "I thought that, of all people, you wouldn't mind.", mood: "sad", power: 0.7, dir: "Bewildered hurt.", to: "shrek" },
  'bitter.8': { who: "shrek", text: "Well, I do.", mood: "angry", power: 0.8, dir: "Clipped and final.", to: "fiona" },

  'arrive.1': { who: "shrek", text: "Punctual. I've a wee surprise for you.", mood: "smug", power: 0.5, dir: "Icy, looking past her.", to: "fiona" },
  'arrive.2': { who: "donkey", text: "What happened? What'd I miss?", mood: "surprised", power: 0.7, dir: "Jolting awake." },
  'arrive.3': { who: "donkey", text: "Nobody heard that. Donkeys can't talk.", mood: "whisper", power: 0.6, dir: "Hasty mutter at the sight of soldiers." },

  'deed.1': { who: "farquaad", text: "Princess Fiona.", mood: "pompous", power: 0.6, dir: "Grand greeting from the saddle.", to: "fiona" },
  'deed.2': { who: "shrek", text: "Delivered. Now pay up.", mood: "grumpy", power: 0.6, dir: "Holding out a hand.", to: "farquaad" },
  'deed.3': { who: "farquaad", text: "The deed to your swamp. Now begone.", mood: "smug", power: 0.6, dir: "Tossing it over with distaste.", to: "shrek", anim: "give" },

  'short.1': { who: "farquaad", text: "Forgive my intrusion. Such radiance quite dazzles me.", mood: "tender", power: 0.6, dir: "Rehearsed gallantry.", to: "fiona" },
  'short.2': { who: "fiona", text: "Forgive me, my lord. I was merely bidding a brief... farewell.", mood: "awkward", power: 0.6, dir: "Faltering as he is lowered to waist height.", to: "farquaad" },
  'short.3': { who: "farquaad", text: "Waste no courtesy on that. It has no feelings.", mood: "smug", power: 0.6, dir: "Dismissive.", to: "fiona", anim: "dismiss" },
  'short.4': { who: "fiona", text: "No. I don't believe it has.", mood: "deadpan", power: 0.6, dir: "Wounded, turning cold.", to: "shrek" },

  'propose.1': { who: "farquaad", text: "Flawless Fiona, will you be the perfect bride of a perfect groom?", mood: "pompous", power: 0.7, dir: "Kneeling stiffly.", to: "fiona" },
  'propose.2': { who: "fiona", text: "I accept.", mood: "weary", power: 0.5, dir: "Hollow duty.", to: "farquaad" },
  'propose.3': { who: "farquaad", text: "Splendid! Tomorrow we marry!", mood: "triumphant", power: 0.8, dir: "Steamrolling on.", to: "fiona" },
  'propose.4': { who: "fiona", text: "No! Why delay? Today. Before sunset.", mood: "panicked", power: 0.8, dir: "Urgent, then covering with sweetness.", to: "farquaad" },
  'propose.5': { who: "farquaad", text: "Eager! Captain, fetch some guests!", mood: "smug", power: 0.7, dir: "Flattered and barking orders.", to: "captain", anim: "snap" },
  'propose.6': { who: "fiona", text: "Farewell, ogre.", mood: "sad", power: 0.5, dir: "Quiet, from horseback.", to: "shrek" },

  'parting.1': { who: "donkey", text: "Shrek! You're letting her ride off? There's something about her...", mood: "pleading", power: 0.8, dir: "Chasing after him.", to: "shrek" },
  'parting.2': { who: "shrek", text: "Such good pals. Go follow her, then!", mood: "angry", power: 0.7, dir: "Snarling.", to: "donkey" },
  'parting.3': { who: "donkey", text: "I want to come home with you.", mood: "sad", power: 0.7, dir: "Small and pleading.", to: "shrek" },
  'parting.4': { who: "shrek", text: "I live alone! My swamp! Nobody else! Least of all some jabbering donkey!", mood: "furious", power: 1, dir: "Explosive, cruel, hurting.", to: "donkey" },
  'parting.5': { who: "donkey", text: "But I thought we...", mood: "heartbroken", power: 0.6, dir: "Voice breaking.", to: "shrek" },
  'parting.6': { who: "shrek", text: "Then stop thinking.", mood: "angry", power: 0.8, dir: "Slamming the door on the friendship.", to: "donkey" },
  'parting.7': { who: "donkey", text: "Shrek...", mood: "heartbroken", power: 0.6, dir: "Barely audible, left behind.", to: "shrek" },
};
