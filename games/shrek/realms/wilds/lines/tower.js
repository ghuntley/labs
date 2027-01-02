// The Highest Room. Original dialogue.
export default {
  'scramble.1': { who: "fiona", text: "A knight! At last!", mood: "surprised", power: 0.7, dir: "Gasped whisper, jolting awake." },
  'scramble.2': { who: "fiona", text: "Hair. Dress. Flowers! Look enchanted.", mood: "whisper", power: 0.7, dir: "Frantic whispered checklist to herself." },

  'wake.1': { who: "shrek", text: "Rise and shine!", mood: "shouting", power: 0.7, dir: "Rough, shaking her by the shoulders.", to: "fiona" },
  'wake.2': { who: "fiona", text: "What?!", mood: "surprised", power: 0.8, dir: "Outraged squawk.", to: "shrek" },
  'wake.3': { who: "shrek", text: "Princess Fiona?", mood: "determined", power: 0.5, dir: "Brisk, checking a delivery.", to: "fiona" },
  'wake.4': { who: "fiona", text: "'Tis I, awaiting the valiant knight who would deliver me.", mood: "dreamy", power: 0.6, dir: "Instantly slipping into flowery recital.", to: "shrek", anim: "present" },
  'wake.5': { who: "shrek", text: "Lovely. Off we go.", mood: "deadpan", power: 0.5, dir: "Zero ceremony.", to: "fiona", anim: "beckon" },

  'moment.1': { who: "fiona", text: "But soft, sir knight! Ought this not be tender and romantic?", mood: "pleading", power: 0.6, dir: "Clutching at the script she rehearsed.", to: "shrek" },
  'moment.2': { who: "shrek", text: "Sorry, miss. Busy day.", mood: "annoyed", power: 0.5, dir: "Clipped.", to: "fiona" },
  'moment.3': { who: "fiona", text: "You must carry me out through the window, down a rope, onto your gallant steed!", mood: "annoyed", power: 0.7, dir: "Reciting the plan in one breath.", to: "shrek", anim: "point" },
  'moment.4': { who: "shrek", text: "Planned this for a while, have you?", mood: "sarcastic", power: 0.6, dir: "Dry.", to: "fiona" },
  'moment.5': { who: "fiona", text: "Mm-hm.", mood: "embarrassed", power: 0.5, dir: "Small proud nod.", to: "shrek", anim: "nod" },

  'favour.1': { who: "fiona", text: "At least grant me a verse! An ode? A sonnet? A limerick?", mood: "pleading", power: 0.7, dir: "Bargaining downward while being dragged.", to: "shrek" },
  'favour.2': { who: "shrek", text: "Pass.", mood: "deadpan", power: 0.5, dir: "Blunt.", to: "fiona" },
  'favour.3': { who: "fiona", text: "Then tell me thy name, my champion.", mood: "hopeful", power: 0.5, dir: "Gathering her dignity.", to: "shrek" },
  'favour.4': { who: "shrek", text: "Shrek.", mood: "awkward", power: 0.4, dir: "Grudging.", to: "fiona" },
  'favour.5': { who: "fiona", text: "Sir Shrek. Pray accept this token of my thanks.", mood: "tender", power: 0.6, dir: "Formal and gracious, offering a handkerchief.", to: "shrek", anim: "give" },

  'wipe.1': { who: "shrek", text: "Cheers. Just what I needed.", mood: "warm", power: 0.5, dir: "Oblivious, mopping his face with it.", anim: "wipe_face" },

  'alive.1': { who: "fiona", text: "You haven't slain the dragon?!", mood: "surprised", power: 0.9, dir: "Shocked that the dragon still roars.", to: "shrek" },
  'alive.2': { who: "shrek", text: "It's on the list. Move!", mood: "sarcastic", power: 0.6, dir: "Hurried.", to: "fiona" },

  'run.1': { who: "fiona", text: "This is all wrong! Knights charge in with banners high! The others did!", mood: "annoyed", power: 0.7, dir: "Protesting at a run.", to: "shrek" },
  'run.2': { who: "shrek", text: "Right before they got roasted.", mood: "deadpan", power: 0.6, dir: "Grim and quick.", to: "fiona" },

  'door.1': { who: "fiona", text: "Where are you going? The way out is there!", mood: "confused", power: 0.7, dir: "Pointing the other way.", to: "shrek", anim: "point" },
  'door.2': { who: "shrek", text: "Left my better half behind. Well, my louder half.", mood: "determined", power: 0.6, dir: "Resolute, with a grumble.", to: "fiona" },
  'door.3': { who: "fiona", text: "What manner of knight are you?", mood: "annoyed", power: 0.7, dir: "Hands on hips, exasperated.", to: "shrek" },
  'door.4': { who: "shrek", text: "Limited edition.", mood: "smug", power: 0.6, dir: "Smirk in the voice.", to: "fiona" },
};
