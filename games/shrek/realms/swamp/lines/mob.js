// Torches and Pitchforks. Original dialogue.
export default {
  'gather.1': { who: "villager", text: "Quiet, lads. The beast's lair is just ahead.", mood: "whisper", power: 0.6, dir: "Hoarse stage whisper, trying to sound in command.", actor: "v0", name: "Mob Leader", anim: "shush" },
  'gather.2': { who: "man2", text: "It's awfully dark. Should we come back at lunchtime?", mood: "nervous", power: 0.6, dir: "Trembling, hopeful that someone agrees.", actor: "v1", name: "Farmer" },
  'gather.3': { who: "man3", text: "Hold your nerve! There's twelve of us and one of it!", mood: "determined", power: 0.6, dir: "Bravado pitched a little too high.", actor: "v2", name: "Woodcutter", anim: "fist_pump" },

  'creep.1': { who: "shrek", text: "Visitors. How thoughtful.", mood: "whisper", power: 0.5, dir: "Amused murmur to himself, creeping closer." },

  'plot.1': { who: "villager", text: "You reckon it's home?", mood: "nervous", power: 0.6, dir: "Hushed, peering at the house.", actor: "v0", name: "Mob Leader", to: "v1" },
  'plot.2': { who: "man2", text: "Right! In we go!", mood: "determined", power: 0.7, dir: "Too loud, eager to get it over with.", actor: "v1", name: "Farmer", to: "v0", anim: "point" },
  'plot.3': { who: "villager", text: "Wait, wait! Have you heard what that creature does to folk?", mood: "afraid", power: 0.6, dir: "Urgent hiss, grabbing his friend's arm.", actor: "v0", name: "Mob Leader", to: "v1", anim: "hands_out" },
  'plot.4': { who: "man3", text: "I heard it grinds your bones up to bake its bread!", mood: "afraid", power: 0.7, dir: "Wide-eyed, relishing the horror a little.", actor: "v2", name: "Woodcutter", to: "v0" },

  'worse.1': { who: "shrek", text: "Beg pardon, but you're thinking of giants.", mood: "deadpan", power: 0.5, dir: "Polite correction from the shadows, conversational, enjoying himself.", to: "v0", anim: "point" },
  'worse.2': { who: "shrek", text: "Ogres are far nastier. We stitch our winter coats out of villagers.", mood: "menacing", power: 0.7, dir: "Slow, savouring every word, leaning in.", to: "v0", shot: "low" },
  'worse.3': { who: "crowd", text: "No!", mood: "afraid", power: 0.8, dir: "Chorus of horrified gasps.", fx: "crowd" },
  'worse.4': { who: "shrek", text: "We pickle your toes. We scoop out your eyeballs for jam.", mood: "sinister", power: 0.7, dir: "Building with ghoulish glee, hands clawing.", to: "v0", anim: "hands_out" },
  'worse.5': { who: "shrek", text: "Lovely on a scone, mind.", mood: "warm", power: 0.5, dir: "Sudden cosy aside, like sharing a recipe.", to: "v0", anim: "shrug", shot: "close" },

  'torch.1': { who: "villager", text: "Stay back, monster! Back! I'm warning you!", mood: "panicked", power: 0.9, dir: "Voice cracking, waving a torch wildly.", actor: "v0", name: "Mob Leader", to: "shrek", anim: "thrust" },
  'torch.2': { who: "shrek", text: "Right then.", mood: "deadpan", power: 0.4, dir: "Unimpressed, after snuffing the flame. One slow breath in.", to: "v0" },

  'run.1': { who: "shrek", text: "This is where you lot start running.", mood: "whisper", power: 0.6, dir: "Leaning close, a gentle helpful whisper after the enormous roar.", to: "v0", shot: "close" },
  'run.2': { who: "crowd", text: "Run for your lives!", mood: "panicked", power: 1, dir: "Mob shrieking and scattering.", fx: "crowd" },
  'run.3': { who: "shrek", text: "And don't come back!", mood: "shouting", power: 0.9, dir: "Bellowed after them, half laughing.", anim: "fist_pump", fx: "echo" },

  'poster.1': { who: "shrek", text: "\"Reward offered for fairy tale creatures.\"", mood: "confused", power: 0.4, dir: "Reading slowly, puzzled, a frown in the voice." },
  'poster.2': { who: "shrek", text: "Not my problem.", mood: "weary", power: 0.5, dir: "A heavy sigh, tossing it away.", anim: "shrug" },

  'gag.1': { who: "shrek", text: "Dropped his pitchfork. And one boot.", mood: "smug", power: 0.5, dir: "Dry amusement, inspecting abandoned gear." },
};
