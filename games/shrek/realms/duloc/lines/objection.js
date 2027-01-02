// I Object. Original dialogue.
export default {
  'fly.1': { who: "donkey", text: "Now this is travelling!", mood: "giddy", power: 0.9, dir: "Whooping over the wind." },
  'fly.2': { who: "shrek", text: "Faster! The sun's dropping!", mood: "determined", power: 0.8, dir: "Leaning into the wind, urgent.", to: "dragon" },
  'fly.3': { who: "donkey", text: "Watch the treetops! Treetops!", mood: "nervous", power: 0.7, dir: "Ducking." },

  'altar.1': { who: "bishop", text: "Dearly beloved, we are assembled on this day...", mood: "pompous", power: 0.4, dir: "Droning, glacial ceremony.", fx: "echo" },
  'altar.2': { who: "fiona", text: "Pardon me. Might we hurry along to the vows?", mood: "nervous", power: 0.7, dir: "Strained politeness, glancing at the window.", to: "bishop" },
  'altar.3': { who: "farquaad", text: "Indulge her.", mood: "smug", power: 0.5, dir: "Amused chuckle.", to: "bishop", anim: "dismiss" },

  'land.1': { who: "donkey", text: "Go play, sweetheart. I'll whistle if we need you.", mood: "warm", power: 0.6, dir: "Fond pat for the dragon.", to: "dragon" },

  'wait.1': { who: "donkey", text: "Hold it! You want to do this properly?", mood: "determined", power: 0.8, dir: "Blocking his path.", to: "shrek" },
  'wait.2': { who: "shrek", text: "Out of the way!", mood: "annoyed", power: 0.7, dir: "Impatient.", to: "donkey" },
  'wait.3': { who: "donkey", text: "There's a cue! The preacher asks for objections, and boom, you object!", mood: "showman", power: 0.7, dir: "Directing like a stage manager.", to: "shrek" },
  'wait.4': { who: "shrek", text: "I've no time for cues!", mood: "annoyed", power: 0.7, dir: "Growling.", to: "donkey" },

  'pep.1': { who: "donkey", text: "Do you love her?", mood: "determined", power: 0.7, dir: "Rapid-fire coach.", to: "shrek" },
  'pep.2': { who: "shrek", text: "Aye!", mood: "determined", power: 0.7, dir: "No hesitation.", to: "donkey" },
  'pep.3': { who: "donkey", text: "Want to be with her?", mood: "excited", power: 0.8, dir: "Building.", to: "shrek" },
  'pep.4': { who: "shrek", text: "Aye!", mood: "shouting", power: 0.9, dir: "Louder.", to: "donkey" },
  'pep.5': { who: "donkey", text: "Then bring her a little bit of sweetness, oh yeah!", mood: "singing", power: 0.9, dir: "Sudden soulful belt.", to: "shrek", sung: true },
  'pep.6': { who: "shrek", text: "Enough! Check where they're up to.", mood: "annoyed", power: 0.7, dir: "Snapping out of it.", to: "donkey" },

  'toss.1': { who: "shrek", text: "What can you see?", mood: "nervous", power: 0.6, dir: "Calling up as he throws.", to: "donkey" },
  'toss.2': { who: "donkey", text: "Whole town's packed in!", mood: "determined", power: 0.7, dir: "Glimpsed mid-air.", to: "shrek" },
  'toss.3': { who: "donkey", text: "They're at the front!", mood: "determined", power: 0.8, dir: "Second glimpse.", to: "shrek" },
  'toss.4': { who: "bishop", text: "I hereby declare you wed, king and queen.", mood: "pompous", power: 0.5, dir: "Solemn pronouncement inside.", fx: "echo", vo: true },
  'toss.5': { who: "donkey", text: "Mother of molasses! He skipped it!", mood: "panicked", power: 0.9, dir: "Aghast at the top of the arc.", to: "shrek" },

  'object.1': { who: "shrek", text: "I object!", mood: "shouting", power: 1, dir: "Doors crash open; it rings down the nave.", fx: "echo" },
  'object.2': { who: "fiona", text: "Shrek?", mood: "surprised", power: 0.8, dir: "Disbelief and a flicker of hope.", to: "shrek" },
  'object.3': { who: "farquaad", text: "What now?", mood: "annoyed", power: 0.7, dir: "Petulant sigh." },

  'aisle.1': { who: "shrek", text: "Evening, all. Lovely turnout. Very tidy town.", mood: "awkward", power: 0.7, dir: "Cringing small talk while walking the aisle.", anim: "wave" },
  'aisle.2': { who: "fiona", text: "What are you doing here?", mood: "annoyed", power: 0.7, dir: "Guarded.", to: "shrek" },
  'aisle.3': { who: "farquaad", text: "Crashing a royal wedding. How very ogrish.", mood: "sarcastic", power: 0.7, dir: "Sneering.", to: "shrek" },

  'talk.1': { who: "shrek", text: "Fiona, we need to talk.", mood: "pleading", power: 0.7, dir: "Earnest.", to: "fiona" },
  'talk.2': { who: "fiona", text: "Now you want to talk? You've missed your moment.", mood: "angry", power: 0.7, dir: "Turning away, hurt.", to: "shrek" },
  'talk.3': { who: "shrek", text: "You can't marry him!", mood: "pleading", power: 0.8, dir: "Blurting.", to: "fiona" },
  'talk.4': { who: "fiona", text: "Give me one reason.", mood: "angry", power: 0.7, dir: "Challenging.", to: "shrek" },
};
