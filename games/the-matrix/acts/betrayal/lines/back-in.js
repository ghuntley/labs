// Back Inside (4028–4248 s)
export default {

  // Aboard the ship, before jacking in
  'deck.1': { who: 'morpheus', text: "Your chair, Neo. Today we go back in.", emo: 'calm', int: 0.5, dir: "Unhurried and certain; a captain sending someone home to a place that no longer is.", to: "neo" },
  'opt_mouse.1': { who: 'mouse', text: "Tell her I'm still single.", emo: 'joking', int: 0.6, dir: "Cheeky, quick, grinning from his chair.", to: "neo" },
  'opt_cypher.1': { who: 'cypher', text: "Big day. Enjoy the sunshine.", emo: 'sarcastic', int: 0.5, dir: "Offhand smirk with something nervous underneath; eyes slide away.", to: "neo" },
  'opt_trinity.1': { who: 'trinity', text: "Stay close to me in there.", emo: 'warm', int: 0.4, dir: "Quiet, private, meant for him alone.", to: "neo" },
  'flight.1': { who: 'tank', text: "Folks, buckle up. This is a non-smoking flight.", emo: 'joking', int: 0.7, dir: "Mock airline-captain drawl over a headset, relishing the bit." },
  'flight.2': { who: 'tank', text: "Relax and have a smooth trip.", emo: 'amused', int: 0.7, dir: "Same breezy captain voice, finishing on a grin as he hits the key." },

  // Arrival in the hotel
  'arrive.1': { who: 'morpheus', text: "We're inside.", emo: 'calm', int: 0.5, dir: "Two low words into an old receiver. Business as usual." },

  // Daylight in the alley
  'day.1': { who: 'neo', text: "It's so bright.", emo: 'awed', int: 0.5, dir: "Squinting, breathy, almost to himself." },
  'day.2': { who: 'trinity', text: "Your eyes will adjust. Come on.", emo: 'calm', int: 0.4, dir: "Brisk but kind, already moving.", to: "neo" },
  'hour.1': { who: 'morpheus', text: "Hold this door. One hour, no more.", emo: 'commanding', int: 0.5, dir: "A clipped order over his shoulder.", to: "apoc" },
  'hour.2': { who: 'apoc', text: "We'll be here.", emo: 'neutral', int: 0.4, dir: "Short and steady.", anim: "nod" },

  // Cypher's drop
  'drop.1': { who: 'cypher', text: "Nobody looking. Good.", emo: 'whisper', int: 0.6, dir: "Under his breath, tight and furtive." },
  'drop.2': { who: 'cypher', text: "Ring away, sweetheart.", emo: 'smug', int: 0.4, dir: "A private murmur down into the trash, pleased with himself." },

  // The drive
  'drive.1': { who: 'morpheus', text: "Hard to take in, isn't it?", emo: 'calm', int: 0.5, dir: "From the front seat, without turning fully; knowing and gentle.", to: "neo" },
  'drive.2': { who: 'neo', text: "Oh, man.", emo: 'surprised', int: 0.6, dir: "A sudden catch of breath as something familiar slides past." },
  'drive.3': { who: 'trinity', text: "What is it?", emo: 'neutral', int: 0.4, dir: "Quick glance, mildly alert.", to: "neo" },
  'drive.4': { who: 'neo', text: "That noodle shop. I practically lived there.", emo: 'awed', int: 0.5, dir: "Wistful, trailing off as the shopfront falls behind." },
  'mem_club.1': { who: 'neo', text: "My old shortcut home.", emo: 'whisper', int: 0.4, dir: "Murmuring to the glass." },
  'mem_office.1': { who: 'neo', text: "My desk was somewhere up there.", emo: 'sad', int: 0.4, dir: "Hollow, looking up at a tower." },
  'memory.1': { who: 'neo', text: "I remember my whole life.", emo: 'confused', int: 0.6, dir: "Slow, searching for the words, low under the engine noise.", to: "trinity" },
  'memory.2': { who: 'neo', text: "Every bit of it invented.", emo: 'sad', int: 0.6, dir: "The sentence lands heavily on \"invented\".", to: "trinity" },
  'ask_mean.1': { who: 'neo', text: "What does that make me?", emo: 'anxious', int: 0.6, dir: "Earnest, turning to face her.", to: "trinity" },
  'ask_mean.2': { who: 'trinity', text: "Proof that this place can't decide who you are.", emo: 'calm', int: 0.6, dir: "Firm and quiet, a conviction she has carried for years.", to: "neo" },
  'ask_oracle.1': { who: 'neo', text: "But some fortune teller does?", emo: 'sarcastic', int: 0.4, dir: "A sceptical edge, eyebrows up.", to: "trinity" },
  'ask_oracle.2': { who: 'trinity', text: "She's something else.", emo: 'neutral', int: 0.5, dir: "Curt; she won't be drawn into that.", to: "neo" },
  'ask_you.1': { who: 'neo', text: "Have you been to see her?", emo: 'neutral', int: 0.5, dir: "Softer now, genuinely curious.", to: "trinity" },
  'ask_you.2': { who: 'trinity', text: "Once.", emo: 'calm', int: 0.4, dir: "A single guarded word after a beat.", to: "neo" },
  'ask_what.1': { who: 'neo', text: "What did she say to you?", emo: 'neutral', int: 0.5, dir: "Leaning in slightly.", to: "trinity" },
  'ask_what.2': { who: 'trinity', text: "She said that I...", emo: 'tender', int: 0.6, dir: "Starts carefully, then the breath leaves her and the words stop.", to: "neo" },
  'ask_what.3': { who: 'neo', text: "That you what?", emo: 'confused', int: 0.4, dir: "Gently prompting into the silence.", to: "trinity" },
  'here.1': { who: 'morpheus', text: "This is our stop. Neo, with me.", emo: 'commanding', int: 0.5, dir: "Decisive, cutting across the moment from the front seat." },

  // Lobby
  'opt_blind.1': { who: 'oldman', text: "Elevator's that way. She's expecting you.", emo: 'amused', int: 0.5, dir: "Gravelly, unbothered, a blind man who sees plenty.", name: "Old Man" },

  // Elevator
  'lift.1': { who: 'neo', text: "She made the prophecy?", emo: 'anxious', int: 0.5, dir: "Hesitant, arms folded, breaking the hum of the elevator.", to: "morpheus" },
  'lift.2': { who: 'morpheus', text: "Yes. She has guided the Resistance since it began.", emo: 'reverent', int: 0.5, dir: "Measured, eyes forward." },
  'q_know.1': { who: 'neo', text: "And she can see everything?", emo: 'sarcastic', int: 0.4, dir: "Sceptical, half challenging.", to: "morpheus" },
  'q_know.2': { who: 'morpheus', text: "She'd tell you she sees enough.", emo: 'amused', int: 0.4, dir: "A faint smile in the voice.", to: "neo" },
  'q_wrong.1': { who: 'neo', text: "Does she ever get it wrong?", emo: 'neutral', int: 0.5, dir: "Direct, probing.", to: "morpheus" },
  'q_wrong.2': { who: 'morpheus', text: "Forget right and wrong. She's a guide to the path.", emo: 'calm', int: 0.6, dir: "Patient teacher, slowing down on \"guides\".", to: "neo" },
  'q_you.3': { who: 'neo', text: "And what did she tell you?", emo: 'anxious', int: 0.5, dir: "Pressing gently, afraid of the answer.", to: "morpheus" },
  'q_you.4': { who: 'morpheus', text: "That the One would be found. By me.", emo: 'reverent', int: 0.7, dir: "Slow, with total faith; he turns to look at Neo as the doors open.", to: "neo" },

  // Hallway and door
  'door.1': { who: 'morpheus', text: "My part ends at this door. The next step belongs to you.", emo: 'calm', int: 0.6, dir: "Low and grave in the long hallway.", to: "neo" },
  'door_doubt.1': { who: 'neo', text: "What if I don't like what she tells me?", emo: 'anxious', int: 0.6, dir: "Hand hovering, voice tight.", to: "morpheus" },
  'door_doubt.2': { who: 'morpheus', text: "Then you will still have heard it.", emo: 'calm', int: 0.5, dir: "Unmoved, compassionate.", to: "neo" },
  'door.2': { who: 'priestess', text: "Hello, Neo. Punctual as ever.", emo: 'warm', int: 0.5, dir: "Serene, smiling, as if greeting an expected guest.", to: "neo" },
};
