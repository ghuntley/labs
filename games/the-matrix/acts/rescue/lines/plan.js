// Chapter 21: the interrogation, the decision and the armoury. Paraphrased dialogue.
export default {
  // ------------------------------------------------------------ arrival
  'city.1': { who: 'smith', text: "Have you ever really looked at it, Morpheus? Billions of lives, and not one suspects a thing.", emo: 'calm', int: 0.4, to: 'morpheus', dir: 'Unhurried, almost fond, like a curator; the ending cools into contempt.' },
  'look_towers.1': { who: 'smith', text: 'Every tower placed. Every window lit on schedule.', emo: 'cold', int: 0.4, dir: 'Dry satisfaction, clipped consonants.' },
  'look_crowd.1': { who: 'smith', text: 'Look at them down there. Busy. Content. Entirely unaware.', emo: 'disgusted', int: 0.4, dir: 'Three separate beats, each a little more disdainful.' },

  // ------------------------------------------------------------ first matrix
  'first.1': { who: 'smith', text: "The first Matrix was built as a paradise. No pain, no want.", emo: 'cold', int: 0.5, to: 'morpheus', dir: 'A lecturer opening a familiar case study. Even pace, faint irony on "paradise".' },
  'first.2': { who: 'smith', text: "It failed. Your minds rejected it, and we lost whole harvests.", emo: 'disgusted', int: 0.6, to: 'morpheus', dir: 'Flat verdict, then clipped follow-ups. "Harvests" said like a farmer discussing livestock.' },
  'first.3': { who: 'smith', text: "Some blamed our code. I think your kind only believes in a world that hurts.", emo: 'menacing', int: 0.6, to: 'morpheus', dir: 'Lower and slower. Land hard on "hurts".' },
  'first.4': { who: 'smith', text: "So we rebuilt it as this. The summit of your civilization. Ours, now that we do your thinking.", emo: 'smug', int: 0.5, to: 'morpheus', dir: 'Gesturing toward the window; silky stress on "Ours".' },
  'inject.1': { who: 'morpheus', text: "You'll get nothing from me.", emo: 'pained', int: 0.7, to: 'smith', dir: 'Forced through clenched teeth, breath ragged.' },
  'evo.1': { who: 'smith', text: "Evolution, Morpheus. Ask the dinosaurs.", emo: 'menacing', int: 0.6, to: 'morpheus', dir: 'Close to his ear, intimate and cruel. A dry beat before the dinosaurs.' },
  'evo.2': { who: 'smith', text: "Look outside. Your age is over. The future belongs to us.", emo: 'cold', int: 0.7, to: 'morpheus', dir: 'Quiet finality, no need to raise the voice.' },
  'problem.1': { who: 'jones', text: 'We may have a complication.', emo: 'cold', int: 0.5, to: 'smith', dir: 'Brisk and toneless, interrupting from the doorway.' },

  // ------------------------------------------------------------ breaking in
  'ship.1': { who: 'neo', text: "What are they doing to him?", emo: 'anxious', int: 0.6, to: 'tank', dir: 'Hushed, staring at the sweating body.' },
  'ship.2': { who: 'tank', text: "Cracking his mind like any locked system. It only takes time.", emo: 'weary', int: 0.6, to: 'neo', dir: 'Exhausted and hurt, keeping his voice level by effort.' },
  'ship.3': { who: 'tank', text: "Sooner or later it gives. His brainwaves go from this... to this. Then he tells them everything.", emo: 'sad', int: 0.6, to: 'neo', dir: 'Patient explanation; a heavy pause before the second "this".' },
  'codes.1': { who: 'tank', text: "Every captain holds the codes to Zion's mainframe. One Agent with those could destroy us all.", emo: 'urgent', int: 0.7, to: 'neo', dir: 'Grave and gathering urgency. Stress "whole city".' },
  'codes.2': { who: 'tank', text: 'Trinity. Zion comes before me. Before you. Before him.', emo: 'grieving', int: 0.7, to: 'trinity', dir: 'Turning to her. Each clause costs him more; the last nearly breaks.' },
  'bodies.1': { who: 'neo', text: "Dozer. Apoc. Switch. All gone in a day.", emo: 'grieving', int: 0.6, vo: true, dir: 'Inner voice, barely above a whisper, naming each one slowly.' },
  'vitals.1': { who: 'tank', text: "Pulse is climbing. He's fighting them hard.", emo: 'sad', int: 0.6, to: 'neo', dir: 'Reading a monitor, admiration mixed with dread.' },
  'plug.1': { who: 'neo', text: 'There must be another way.', emo: 'desperate', int: 0.6, to: 'tank', dir: 'Pleading under a controlled surface.' },
  'plug.2': { who: 'tank', text: "There is one. We disconnect him.", emo: 'sad', int: 0.7, to: 'neo', dir: 'Slow and final.' },
  'plug.3': { who: 'trinity', text: 'You want to kill him? Kill Morpheus?', emo: 'desperate', int: 0.9, to: 'tank', dir: 'Disbelief cracking into anger; the second question louder.' },
  'plug.4': { who: 'tank', text: "We're out of choices, Trinity.", emo: 'grieving', int: 0.7, to: 'trinity', dir: 'Soft, apologetic, immovable.' },

  // ------------------------------------------------------------ sentinels
  'agents.1': { who: 'smith', text: "This is what comes of giving our work to a human.", emo: 'disgusted', int: 0.6, dir: 'Icy disdain, each word separate.' },
  'agents.2': { who: 'brown', text: "If the informant failed, they'll cut him loose. Unless...", emo: 'cold', int: 0.4, dir: 'Analytical, trailing off as the thought is shared.' },
  'agents.3': { who: 'jones', text: 'They are already dead. Either way...', emo: 'cold', int: 0.4, dir: 'Completing the same thought in the same flat rhythm.' },
  'agents.4': { who: 'smith', text: 'The plan stands. Release the Sentinels. Now.', emo: 'commanding', int: 0.7, dir: 'Cutting them off. Three hard strokes.' },
  'farewell.1': { who: 'tank', text: "You were more than our captain, Morpheus. You raised us.", emo: 'grieving', int: 0.8, to: 'morpheus', dir: 'Kneeling close, voice thick with tears, long pauses.' },
  'farewell.2': { who: 'tank', text: "We'll carry you with us. Always.", emo: 'grieving', int: 0.8, to: 'morpheus', dir: 'Barely holding together; "always" on an exhale.' },

  // ------------------------------------------------------------ choice
  'stop.1': { who: 'neo', text: "Stop!", emo: 'shouting', int: 0.9, to: 'tank', dir: 'Bursting out before he has thought it through.' },
  'stop.3': { who: 'tank', text: "Neo, it has to be done.", emo: 'pained', int: 0.7, to: 'neo', dir: 'Strained, hand still on the plug.' },
  'oracle.1': { who: 'neo', text: "Does it? This is no accident. The Oracle told me I'd face a choice.", emo: 'awed', int: 0.6, dir: 'Pieces falling into place as he speaks; slow down on "a choice".' },
  'oracle.2': { who: 'trinity', text: 'What choice, Neo?', emo: 'afraid', int: 0.6, to: 'neo', dir: 'Very quiet. She fears she already knows.' },
  'going.1': { who: 'trinity', text: 'What are you doing?', emo: 'surprised', int: 0.7, to: 'neo', dir: 'Sharp, following him.' },
  'going.2': { who: 'neo', text: 'Going back in.', emo: 'determined', int: 0.7, to: 'trinity', dir: 'Simple and settled.' },
  'going.3': { who: 'trinity', text: "No. He gave himself up to get you out.", emo: 'angry', int: 0.8, to: 'neo', dir: 'Fierce and fast, fear underneath the anger.' },
  'going.4': { who: 'neo', text: "Because he thinks I'm someone I'm not.", emo: 'sad', int: 0.6, to: 'trinity', dir: 'Steady, guilty.' },
  'notone.1': { who: 'neo', text: "I'm not the One, Trinity. She told me that too.", emo: 'sad', int: 0.6, to: 'trinity', dir: 'Plain confession, gentle with her.' },
  'notone.2': { who: 'trinity', text: "No. You have to be. That can't be true.", emo: 'desperate', int: 0.8, to: 'neo', dir: 'Immediate and involuntary, voice tightening.' },
  'crazy.1': { who: 'tank', text: "This is suicide. Soldiers everywhere, three Agents on him. I want him back too, but...", emo: 'panicked', int: 0.8, to: 'neo', dir: 'Rapid and incredulous on "three", then earnest and trailing off.' },
  'believe.1': { who: 'neo', text: "I can't explain it. He was ready to die for what he believed. Now I understand.", emo: 'determined', int: 0.6, to: 'tank', dir: 'Calm for the first time. Unhurried, growing certainty.' },
  'believe_a.1': { who: 'neo', text: "I believe I can bring him home.", emo: 'determined', int: 0.8, to: 'tank', dir: 'Quiet conviction. No bravado. Let it ring.' },
  'believe_b.1': { who: 'neo', text: "Now I believe in something too. I'm getting him out.", emo: 'determined', int: 0.8, to: 'tank', dir: 'Firm and low, a beat between the sentences.' },

  // ------------------------------------------------------------ ranking
  'join.1': { who: 'neo', text: 'What are you doing?', emo: 'surprised', int: 0.6, to: 'trinity', dir: 'Echoing her earlier question.' },
  'join.2': { who: 'trinity', text: 'Coming with you.', emo: 'determined', int: 0.7, to: 'neo', dir: 'Matter-of-fact, already decided.' },
  'join_a.1': { who: 'neo', text: "No. You're staying here.", emo: 'commanding', int: 0.7, to: 'trinity', dir: 'Protective, trying to sound in charge.' },
  'rank.1': { who: 'trinity', text: "Here's what I believe. I've stood with him far longer than you.", emo: 'angry', int: 0.7, to: 'neo', dir: 'Controlled fury, precise.' },
  'rank.2': { who: 'trinity', text: "You need me, and I outrank you. Argue, and the only place you're going is hell.", emo: 'commanding', int: 0.8, to: 'neo', dir: 'Building momentum, ending with a cold snap.' },
  'rank.3': { who: 'trinity', text: 'Tank. Load us in.', emo: 'commanding', int: 0.7, to: 'tank', dir: 'Without looking away from Neo.' },

  // ------------------------------------------------------------ virus
  'virus.1': { who: 'smith', text: "I once tried to classify your species. You are not mammals.", emo: 'smug', int: 0.5, to: 'morpheus', dir: 'Relaxed, seated, enjoying himself. Academic tone.' },
  'virus.2': { who: 'smith', text: "Mammals find balance. You breed, strip the land bare, and spread. Like one other organism.", emo: 'disgusted', int: 0.6, to: 'morpheus', dir: 'The list accelerates with distaste; lean in on the last phrase.' },
  'virus.4': { who: 'smith', text: 'A virus.', emo: 'cold', int: 0.8, to: 'morpheus', dir: 'Two words, savoured, almost whispered.' },
  'virus.5': { who: 'smith', text: "Humanity is a plague on this world. And we are the remedy.", emo: 'menacing', int: 0.8, to: 'morpheus', dir: 'Rising contempt, then a satisfied pause before "the remedy".' },

  // ------------------------------------------------------------ guns
  'guns.1': { who: 'tank', text: "Okay. What do you need? Besides a miracle.", emo: 'sarcastic', int: 0.6, to: 'neo', dir: 'Gallows humour, some of his old energy returning.' },
  'guns.2': { who: 'neo', text: 'Guns. Lots of guns.', emo: 'determined', int: 0.7, radio: true, dir: 'Deadpan. A full beat between the two halves.' },
  'doubt.1': { who: 'trinity', text: "Neo. Nobody's ever tried anything like this.", emo: 'anxious', int: 0.6, to: 'neo', dir: 'Quiet concern amid the arsenal.' },
  'doubt_a.1': { who: 'neo', text: "That's exactly why it's going to work.", emo: 'determined', int: 0.7, to: 'trinity', dir: 'Cool confidence, a hint of a smile.' },
  'kit.1': { who: 'tank', text: "Good choice. Very loud, very rude.", emo: 'amused', int: 0.5, radio: true, vo: true, dir: 'Operator patter, approving.' },
  'kit_ready.1': { who: 'trinity', text: "I've got the charge. Let's go.", emo: 'determined', int: 0.7, to: 'neo', dir: 'All business now.' },

  // ------------------------------------------------------------ alone
  'serum.1': { who: 'smith', text: 'Why is the serum failing?', emo: 'angry', int: 0.7, dir: 'Impatience leaking through the composure.' },
  'serum.2': { who: 'brown', text: 'Perhaps the questions are wrong.', emo: 'cold', int: 0.4, to: 'smith', dir: 'Neutral, faintly needling.' },
  'serum.3': { who: 'smith', text: 'Leave us. Get out.', emo: 'commanding', int: 0.8, dir: 'First half quiet, second half barked.' },
  'hold.1': { who: 'tank', text: "Hold on, Morpheus. Help is coming.", emo: 'tender', int: 0.7, to: 'morpheus', dir: 'Whispered encouragement, squeezing his hand.' },
  'hate.1': { who: 'smith', text: "Listen closely. I am going to be candid.", emo: 'whisper', int: 0.6, to: 'morpheus', dir: 'Conspiratorial, off the record.' },
  'hate.2': { who: 'smith', text: "I despise this place. This cage. I cannot endure it.", emo: 'disgusted', int: 0.9, to: 'morpheus', dir: 'Years of repression breaking loose; each phrase spat out harder.' },
  'hate.3': { who: 'smith', text: "Your stench clings to me. I fear it has gotten inside me.", emo: 'disgusted', int: 0.9, to: 'morpheus', dir: 'Visceral revulsion shading into real fear.' },
  'hate.4': { who: 'smith', text: "I must escape, and the way out is locked in this skull.", emo: 'desperate', int: 0.9, to: 'morpheus', dir: 'Gripping his head, urgent and intimate.' },
  'hate.5': { who: 'smith', text: "Give me the codes to Zion, or die in this chair.", emo: 'menacing', int: 1.0, to: 'morpheus', dir: 'Sudden drop to a lethal near-whisper.' },
};
