# Direction for lines the script leaves untagged. Matched on the opening words.
NOTES = {
'wry': ["In the other bed", "After a hurried breakfast", "Ed Smith claims", "Rick parted the thick", "Battery fine", "Then came the great", "The compressor died",
  "A photograph of the shop", "The poster promised", "Pins marked", "Van Ness Pet Hospital", "An advertisement for Mountibank", "The chorus had come",
  "They took his brain", "Paperwork, bored", "Crams glanced over", "Bryant tells me", "He signed the detention"],
'tired': ["The living room still", "So dial 3", "Nothing more here", "He's right. I'm not", "Rick packed the apparatus", "All right. Welcome aboard", "That evening Rick"],
'sad': ["Iran's console", "Beyond the blinds", "Half the windows", "John Isidore had been", "A pole lamp", "Below the glass", "Behind her the chairs", "Too late.",
  "The margarine had gone", "Rick checked the trace", "He set it gently", "The tether lay", "Do you know how long"],
'tense': ["At his console", "Ever think of selling", "Clutching the cube", "How many andys", "Is the owl genuine", "In the carrying cage", "Rick aimed out",
  "Reaching for the fallen", "The moment the door", "For a moment Rick stood", "Then sell me the colt", "Heavy build", "She's marked up", "What did it tell you", "Pris? It's Roy"],
'grave': ["Nobody remembered", "Back in his apartment", "Rick Deckard.", "The wave rolled", "They flew on", "He found that it made", "Isidore said nothing", "She's human.",
  "For three years you took", "I've allowed for him", "He brushed the grit"],
'warm': ["One detainee", "Graveson's hen", "Mister Sloat treats", "Frank and Cora", "A Nubian goat", "Routine screening", "Kipple is useless", "Where'd you come here", "Three customers waiting",
  "A taxi dropped", "How was the flight", "Which role are you", "Iran knelt", "They ordered coffee", "I'd like a pound", "A toad.", "On the bench lay"],
'awe': ["Then he was no longer", "The others are here", "A red fox watched", "The hill rose ahead"],
'joy': ["Higher. Today"],
'nervous': ["Who throws the stones", "Wait. I'll need you", "Yes?", "I can't see it", "Garland said they only"],
'doubt': ["I only want to know", "Kessler, Anton", "How much of your output", "Then why fight it", "Luba Luft, of Vienna", "What have we here", "Never heard of them",
  "Polokov. The big fellow", "What's the white stuff", "Is that empathy", "Hello?"],
'hushed': ["He shut the door again", "Match folders", "Boards over the glass", "The set was still warm", "The costume of an innocent", "Nobody looked up", "Below, a few lights",
  "Her bag sagged", "Hauling Pris's", "A donkey stood", "A thousand dead windows", "He reached to dial", "Curious, Iran", "That stopped him"],
'stern': ["Hold still while", "This disc reads", "State your name", "Half an hour", "One more thing", "Bounty hunter, out of", "How long have you run", "Empathic response",
  "What test does your", "Can I take Dave's"],
'cold': ["We hope to find", "Three oh four", "Suspected homicide", "You may make one call", "Send in one of the hunters", "Inspector, the lab report", "I've heard her records",
  "Only in the collected", "Resch only stared", "I'll get my tools", "Roy hung a small", "In my bag", "We tried to stop you", "Pris moved the scissors", "Where are you coming"],
'smug': ["Inspector Garland. This", "Phil Resch, Rick Deckard"],

}

NOTES['warm'] += ['What do you do for a living', 'How long did the flight']
NOTES['grave'] += ['A grimy roof']
NOTES['stern'] += ["Kadalyi's here already"]
NOTES['cold'] += ['Here we are']
NOTES['wry'] += ['At the sight of the groceries']

NOTES['cold'] += ['Of course. Exactly', 'Moderately. Visibility', 'A standard ration', 'It is adequate for']
NOTES['flat'] = ['Twenty, seventeen, fourteen, eleven']
NOTES['wry'] += ['Kids do that.', 'Shame about the statue', 'Litter. Somebody']

_IDX = sorted(((p, m) for m, ps in NOTES.items() for p in ps), key=lambda x: -len(x[0]))
def note(text):
    for p, m in _IDX:
        if text.startswith(p): return m
    return None
