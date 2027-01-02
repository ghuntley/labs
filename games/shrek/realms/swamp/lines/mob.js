// Torches and Pitchforks. Original dialogue.
export default {
  'gather.1': { who: "villager", text: "Quiet, lads. The beast's lair is just ahead.", mood: "whisper", power: 0.6, dir: "Hoarse, hurried stage whisper; stress \"ahead\". Trying to sound in command while his knees knock.", stress: "ahead", actor: "v0", name: "Mob Leader", anim: "shush" },
  'gather.2': { who: "man2", text: "It's awfully dark. Should we come back at lunchtime?", mood: "nervous", power: 0.6, dir: "Trembling and quick; stress \"lunchtime\". Hoping someone else will agree so he doesn't look like the coward.", stress: "lunchtime", actor: "v1", name: "Farmer" },

  'creep.1': { who: "shrek", text: "Visitors. How thoughtful.", mood: "sly", power: 0.5, dir: "Low and slow, to himself; stress \"thoughtful\". He is going to enjoy this.", stress: "thoughtful" },

  'plot.1': { who: "villager", text: "I reckon it's in there.", mood: "nervous", power: 0.6, dir: "Hushed and hesitant, peering at the house; stress \"there\". Suddenly less sure of the plan.", stress: "there", actor: "v0", name: "Mob Leader", to: "v1" },
  'plot.2': { who: "man2", text: "Right then! In we go!", mood: "determined", power: 0.7, dir: "Far too loud and eager; stress \"In\". Wants it over before he loses his nerve.", stress: "In", actor: "v1", name: "Farmer", to: "v0", anim: "point" },
  'plot.3': { who: "villager", text: "Wait, wait! Have you heard what that creature does to folk?", mood: "afraid", power: 0.6, dir: "Urgent hiss, grabbing his friend's arm; stress \"does\". Panic dressed up as caution.", stress: "does", actor: "v0", name: "Mob Leader", to: "v1", anim: "hands_out" },
  'plot.4': { who: "man3", text: "Aye! It grinds up your bones to bake its bread!", mood: "afraid", power: 0.7, dir: "Breathless and wide-eyed; stress \"bones\". Relishing the horror almost as much as he fears it.", stress: "bones", actor: "v2", name: "Woodcutter", to: "v0" },

  'worse.1': { who: "shrek", text: "Beg pardon, but I believe you're thinking of giants.", mood: "deadpan", power: 0.5, dir: "Easy, conversational correction from behind them; stress \"giants\". Impeccably polite and enjoying himself.", stress: "giants", to: "v0", anim: "point" },
  'worse.2': { who: "shrek", text: "Ogres are a good deal nastier. We stitch our winter coats out of villagers.", mood: "menacing", power: 0.7, dir: "Slow, savouring each word as he leans in; stress \"nastier\". Pure theatre meant to terrify.", stress: "nastier", to: "v0", shot: "low" },
  'worse.3': { who: "crowd", text: "No!", mood: "afraid", power: 0.8, dir: "A sharp chorus of horrified gasps; stress \"No!\". Every man picturing himself as a sleeve.", stress: "No!", fx: "crowd" },
  'worse.4': { who: "shrek", text: "We pickle your toes, and we scoop out your eyeballs for jam.", mood: "sinister", power: 0.7, dir: "Building speed with ghoulish glee, fingers clawing; stress \"jam\". Improvising worse and worse.", stress: "jam", to: "v0", anim: "hands_out" },
  'worse.5': { who: "shrek", text: "Lovely on a scone, mind.", mood: "warm", power: 0.5, dir: "Sudden cosy aside at an easy pace; stress \"scone\". Like swapping recipes with a neighbour.", stress: "scone", to: "v0", anim: "shrug", shot: "close" },

  'torch.1': { who: "villager", text: "Stay back, monster! Back! I'm warning you!", mood: "panicked", power: 0.9, dir: "Fast and cracking, waving the torch wildly; stress \"warning\". A threat nobody believes, least of all him.", stress: "warning", actor: "v0", name: "Mob Leader", to: "shrek", anim: "thrust" },
  'torch.2': { who: "shrek", text: "Right then.", mood: "deadpan", power: 0.5, dir: "Unhurried, after snuffing the flame; stress \"Right\". The calm before he fills his lungs.", stress: "Right", to: "v0" },

  'run.1': { who: "shrek", text: "This is where you lot start running.", mood: "whisper", power: 0.6, dir: "Slow, soft and helpful after the enormous roar; stress \"running\". Reminding them of their cue.", stress: "running", to: "v0", shot: "close" },
  'run.2': { who: "crowd", text: "Run for your lives!", mood: "panicked", power: 1, dir: "Shrill overlapping shrieks as the mob scatters; stress \"Run\". All bravery gone.", stress: "Run", fx: "crowd" },
  'run.3': { who: "shrek", text: "And don't come back!", mood: "shouting", power: 0.9, dir: "Bellowed after them with a laugh in it; stress \"back\". Victory and a good night's entertainment.", stress: "back", anim: "fist_pump", fx: "echo" },

  'poster.1': { who: "shrek", text: "\"Reward offered for fairy tale creatures.\"", mood: "confused", power: 0.4, dir: "Reading slowly and flatly; stress \"fairy tale\". Puzzled for half a second.", stress: "fairy tale" },
  'poster.2': { who: "shrek", text: "Not my problem.", mood: "weary", power: 0.5, dir: "On a heavy sigh as he tosses it away; stress \"my\". Determined to stay out of the world's business.", stress: "my", anim: "shrug" },

  'gag.1': { who: "shrek", text: "Dropped his pitchfork. And one boot.", mood: "sarcastic", power: 0.5, dir: "Dry, with a pause before the second item; stress \"boot\". Amused contempt for the mob.", stress: "boot" },
};
