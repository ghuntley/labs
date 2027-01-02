// The Highest Room. Original dialogue.
export default {
  'scramble.1': { who: "fiona", text: "A knight! Finally!", mood: "surprised", power: 0.7, dir: "Gasped in disbelief; stress \"Finally\". Years of waiting suddenly over.", stress: "Finally" },
  'scramble.2': { who: "fiona", text: "Fix the dress. The flowers! Now look enchanted.", mood: "whisper", power: 0.7, dir: "Hurried stage whisper to herself; stress \"enchanted\". Frantically arranging the perfect scene.", stress: "enchanted" },

  'wake.1': { who: "shrek", text: "Wakey wakey!", mood: "shouting", power: 0.7, dir: "Loud and rough as he shakes her; stress \"Wakey\". Zero ceremony.", stress: "Wakey", to: "fiona" },
  'wake.2': { who: "fiona", text: "What?!", mood: "surprised", power: 0.8, dir: "Jolted, indignant yelp; stress \"What\". That was not the kiss she rehearsed.", stress: "What", to: "shrek" },
  'wake.3': { who: "shrek", text: "You Princess Fiona?", mood: "determined", power: 0.5, dir: "Clipped and practical; stress \"Fiona\". Checking a name off a delivery list.", stress: "Fiona", to: "fiona" },
  'wake.4': { who: "fiona", text: "I am she, awaiting some gallant knight to deliver me.", mood: "dreamy", power: 0.6, dir: "Recovering into a breathy, rehearsed lilt; stress \"deliver\". Back on script.", stress: "deliver", to: "shrek", anim: "present" },
  'wake.5': { who: "shrek", text: "How nice. Let's shift.", mood: "deadpan", power: 0.5, dir: "Flat and brisk; stress \"shift\". Brushing the poetry aside.", stress: "shift", to: "fiona", anim: "beckon" },

  'moment.1': { who: "fiona", text: "But soft, Sir Knight! We meeteth for the first time. Oughtn't it be a magical, romantic moment?", mood: "pleading", power: 0.6, dir: "Ornate, wobbly old-world diction; stress \"magical\". Clinging to the fantasy.", stress: "magical", to: "shrek" },
  'moment.2': { who: "shrek", text: "Sorry, miss. No time.", mood: "annoyed", power: 0.5, dir: "Gruff and hurried; stress \"time\". Already heading for the door.", stress: "time", to: "fiona" },
  'moment.3': { who: "fiona", text: "Unhand me! You're meant to whisk me off through yonder window, down a rope and onto your noble charger!", mood: "annoyed", power: 0.7, dir: "Indignant rush, the poise cracking; stress \"charger\". Reciting her dream escape.", stress: "charger", to: "shrek", anim: "point" },
  'moment.4': { who: "shrek", text: "Had plenty of time to work that out, I see.", mood: "sarcastic", power: 0.6, dir: "Dry, slow observation; stress \"work\". Mildly impressed by the detail.", stress: "work", to: "fiona" },
  'moment.5': { who: "fiona", text: "Mm-hm.", mood: "embarrassed", power: 0.5, dir: "Small, bashful hum with a smile; stress \"Mm-hm\". Caught daydreaming.", stress: "Mm-hm", to: "shrek", anim: "nod" },

  'favour.1': { who: "fiona", text: "We ought to cherish this! Recite me an epic. A ballad? A sonnet? Even a limerick!", mood: "pleading", power: 0.7, dir: "Bargaining downward faster and faster while being towed along. Stress \"cherish\".", stress: "cherish", to: "shrek" },
  'favour.2': { who: "shrek", text: "I doubt it.", mood: "deadpan", power: 0.5, dir: "Blunt and immediate; stress \"doubt\". Not breaking stride.", stress: "doubt", to: "fiona" },
  'favour.3': { who: "fiona", text: "May I at least learn my champion's name?", mood: "hopeful", power: 0.5, dir: "Slower and softer, a last modest request; stress \"name\". Digging in her heels.", stress: "name", to: "shrek" },
  'favour.4': { who: "shrek", text: "Er... Shrek.", mood: "awkward", power: 0.4, dir: "Grudging grunt; stress \"Shrek\". Unused to being called a champion.", stress: "Shrek", to: "fiona" },
  'favour.5': { who: "fiona", text: "Sir Shrek. Pray accept this favour, in token of my thanks.", mood: "tender", power: 0.6, dir: "Clearing her throat into full courtly grace; stress \"thanks\". Determined to salvage one ritual.", stress: "thanks", to: "shrek", anim: "give" },

  'wipe.1': { who: "shrek", text: "Ta very much!", mood: "warm", power: 0.5, dir: "Brisk, cheery and oblivious as he mops his face with it; stress \"Ta\". Genuinely grateful for a rag.", stress: "Ta", anim: "wipe_face" },

  'alive.1': { who: "fiona", text: "You never slew the dragon?!", mood: "surprised", power: 0.9, dir: "Shocked shriek at the roar; stress \"slew\". The rescue is going off the rails.", stress: "slew", to: "shrek" },
  'alive.2': { who: "shrek", text: "It's on my list of chores. Now run!", mood: "sarcastic", power: 0.6, dir: "Harried sarcasm snapping into command; stress \"chores\". Grabbing her hand.", stress: "chores", to: "fiona" },

  'run.1': { who: "fiona", text: "But this is all wrong! You were supposed to storm in with your sword out and your banner streaming. All the other knights did!", mood: "annoyed", power: 0.7, dir: "Breathless scolding on the run; stress \"wrong\". Outraged on behalf of tradition.", stress: "wrong", to: "shrek" },
  'run.2': { who: "shrek", text: "Aye, just before they went up in flames.", mood: "deadpan", power: 0.6, dir: "Brisk and bone-dry on the move; stress \"flames\". A fact she can't argue with.", stress: "flames", to: "fiona" },
  'run.3': { who: "fiona", text: "That's beside the point!", mood: "annoyed", power: 0.6, dir: "Huffy and quick; stress \"beside\". Losing the argument and refusing to concede.", stress: "beside", to: "shrek" },

  'door.1': { who: "fiona", text: "Wait! The way out is over there!", mood: "confused", power: 0.7, dir: "Alarmed and sharp; stress \"there\". Pointing the opposite way.", stress: "there", to: "shrek", anim: "point" },
  'door.2': { who: "shrek", text: "Well, I've got to rescue my ass.", mood: "determined", power: 0.6, dir: "Matter-of-fact and urgent; stress \"ass\". Enjoying the double meaning.", stress: "ass", to: "fiona" },
  'door.3': { who: "fiona", text: "What sort of knight are you?", mood: "annoyed", power: 0.7, dir: "Rising, scandalised disbelief; stress \"sort\". Her storybook hero is nothing of the kind.", stress: "sort", to: "shrek" },
  'door.4': { who: "shrek", text: "The only one of my kind.", mood: "smug", power: 0.6, dir: "Cocky and unhurried before charging in; stress \"kind\". A hero on his own terms.", stress: "kind", to: "fiona" },
};
