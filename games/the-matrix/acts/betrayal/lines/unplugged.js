// Unplugged (5108–5488 s)
export default {

  // Cypher calls
  'cy.1': { who: 'tank', text: "Operator.", emo: 'surprised', int: 0.6, dir: "Answering fast, startled that anyone is calling." },
  'cy.2': { who: 'cypher', text: "Get me an exit. Right now!", emo: 'panicked', int: 0.9, dir: "Performed panic, breathless and oversold." },
  'cy.3': { who: 'cypher', text: "A crash. The van just blew. Boom!", emo: 'panicked', int: 0.8, dir: "Babbling a rehearsed story with fake shock." },
  'cy.4': { who: 'cypher', text: "Guess my luck's holding.", emo: 'amused', int: 0.6, dir: "A shaky laugh; the mask slips for an instant." },
  'cy.6': { who: 'tank', text: "Franklin and Erie. An old TV repair shop.", emo: 'urgent', int: 0.8, dir: "Rapid directions." },

  // Trinity calls
  'tr.2': { who: 'trinity', text: "Tank. It's Trinity.", emo: 'urgent', int: 0.8, dir: "Breathless, walking fast." },
  'tr.3': { who: 'neo', text: "Ask him if Morpheus made it.", emo: 'anxious', int: 0.8, dir: "Pressing in close.", to: "trinity" },
  'tr.4': { who: 'trinity', text: "Tank, did Morpheus survive?", emo: 'desperate', int: 0.8, dir: "Demanding, dreading it." },
  'tr.5': { who: 'tank', text: "He did. They're taking him somewhere I can't see.", emo: 'anxious', int: 0.7, dir: "Hurried, scanning." },
  'tr.7': { who: 'trinity', text: "We need a way out.", emo: 'commanding', int: 0.8, dir: "Hard focus." },
  'tr.8': { who: 'tank', text: "Cypher's just ahead of you.", emo: 'surprised', int: 0.6, dir: "Still amazed himself." },
  'tr.9': { who: 'trinity', text: "Cypher got out?", emo: 'surprised', int: 0.8, dir: "Incredulous." },
  'tr.10': { who: 'tank', text: "I know. Head for Franklin and Erie.", emo: 'urgent', int: 0.7, dir: "No time to explain; brisk directions." },
  'run.1': { who: 'apoc', text: "Sirens. Keep to the alleys.", emo: 'urgent', int: 0.7, dir: "Low warning on the move." },

  // Cypher returns
  'wake.1': { who: 'tank', text: "Pulled him through.", emo: 'triumphant', int: 0.6, dir: "Satisfied keystroke." },
  'wake.5': { who: 'cypher', text: "Perfect.", emo: 'smug', int: 0.5, dir: "Quiet menace as Tank readies the next exit." },
  'rifle.1': { who: 'cypher', text: "End of the line, operator.", emo: 'whisper', int: 0.6, dir: "Murmured as he raises the rifle." },

  // The dead line
  'first.2': { who: 'trinity', text: "Neo. You go.", emo: 'commanding', int: 0.6, dir: "Nodding him to the phone.", to: "neo" },
  'zap.1': { who: 'cypher', text: "Damn it!", emo: 'angry', int: 0.8, dir: "Snarling at a missed shot." },
  'zap.2': { who: 'dozer', text: "Tank!", emo: 'shouting', int: 1.0, dir: "A brother's bellow across the deck." },
  'zap.3': { who: 'dozer', text: "No!", emo: 'furious', int: 1.0, dir: "Charging, full of rage and grief." },
  'dead.1': { who: 'neo', text: "It cut out. There's nothing there.", emo: 'confused', int: 0.7, dir: "Staring at the silent receiver." },
  'dead.2': { who: 'trinity', text: "Pick up. Come on, pick up.", emo: 'anxious', int: 0.8, dir: "Muttering into her cell as it rings out." },

  // The confession
  'hello.1': { who: 'cypher', text: "Well, hello, Trinity.", emo: 'smug', int: 0.7, dir: "Slow, intimate, enjoying himself." },
  'hello.2': { who: 'trinity', text: "Cypher? Put Tank on.", emo: 'confused', int: 0.8, dir: "Thrown, then sharp." },
  'love.1': { who: 'cypher', text: "I used to think I loved you. I dreamed of you.", emo: 'tender', int: 0.6, dir: "Creepy, wistful intimacy inches from her sleeping face." },
  'love.3': { who: 'trinity', text: "You murdered them.", emo: 'disgusted', int: 0.8, dir: "Cold realisation." },
  'love.5': { who: 'switch', text: "Oh God.", emo: 'afraid', int: 0.8, dir: "A horrified whisper." },
  'tired.1': { who: 'cypher', text: "I'm sick of it. This war, this cold ship, the same slop every day.", emo: 'weary', int: 0.8, dir: "Years of resentment pouring out, building speed." },
  'tired.2': { who: 'cypher', text: "And sick of him and his preaching.", emo: 'disgusted', int: 0.9, dir: "Venom aimed at Morpheus." },
  'gloat.1': { who: 'cypher', text: "Surprise, captain! Missed that in the prophecy?", emo: 'smug', int: 0.9, dir: "Gloating down at Morpheus's body." },
  'gloat.2': { who: 'cypher', text: "I wish I could watch them break you, so you'd know it was me.", emo: 'menacing', int: 0.8, dir: "Low, lingering cruelty." },
  'sold.1': { who: 'trinity', text: "You handed Morpheus to them.", emo: 'disgusted', int: 0.9, dir: "Each word an accusation." },
  'sold.2': { who: 'cypher', text: "He lied to us! Had we known, we'd have told him to keep his pill!", emo: 'furious', int: 1.0, dir: "Exploding, spittle and fury." },
  'sold.3': { who: 'trinity', text: "That's a lie. He freed us.", emo: 'angry', int: 0.8, dir: "Fierce loyalty." },
  'sold.4': { who: 'cypher', text: "Free? I just follow orders. I'll take the Matrix.", emo: 'sarcastic', int: 0.8, dir: "Bitter laugh turning hard." },
  'sold.5': { who: 'trinity', text: "None of it is real!", emo: 'angry', int: 0.8, dir: "Insistent." },
  'sold.6': { who: 'cypher', text: "I think the Matrix is more real than this.", emo: 'cold', int: 0.7, dir: "Suddenly calm, which is worse." },

  // Apoc
  'apoc.1': { who: 'cypher', text: "One tug here, and over there Apoc drops dead in front of you.", emo: 'menacing', int: 0.8, dir: "Leisurely demonstration." },
  'apoc.2': { who: 'apoc', text: "Trinity?", emo: 'afraid', int: 0.7, dir: "A frightened question, his last word." },
  'apoc.3': { who: 'cypher', text: "How's that for reality?", emo: 'smug', int: 0.8, dir: "Glib, tossing the cable aside." },

  // Switch
  'deal.1': { who: 'trinity', text: "You can't go back in, Cypher.", emo: 'desperate', int: 0.8, dir: "Grasping for leverage." },
  'deal.2': { who: 'cypher', text: "They promised to reinsert me. I won't remember a thing.", emo: 'smug', int: 0.7, dir: "Smug salesman." },
  'deal.3': { who: 'cypher', text: "Any last words for Switch? Now's the time.", emo: 'menacing', int: 0.8, dir: "Offhand cruelty." },
  'deal.4': { who: 'trinity', text: "Cypher, please. Don't do this.", emo: 'pleading', int: 1.0, dir: "Begging openly now." },
  'deal.5': { who: 'switch', text: "Not this way. Anything but this.", emo: 'afraid', int: 0.9, dir: "Her composure shatters; trembling disbelief." },
  'deal.7': { who: 'trinity', text: "Damn you, Cypher!", emo: 'furious', int: 1.0, dir: "Raw scream of grief and rage." },

  // Neo's plug
  'proof.1': { who: 'cypher', text: "Don't blame the messenger. Let me prove it.", emo: 'calm', int: 0.7, dir: "Mock-reasonable." },
  'proof.2': { who: 'cypher', text: "If he's the One, some miracle will stop me pulling this plug.", emo: 'smug', int: 0.8, dir: "Theatrical reasoning." },
  'proof.4': { who: 'cypher', text: "You never told me. Do you believe it? Yes or no.", emo: 'menacing', int: 0.7, dir: "Coaxing, insistent." },
  'proof.5': { who: 'cypher', text: "Look into his eyes and tell me.", emo: 'menacing', int: 0.8, dir: "Slow and coaxing, savouring her torment." },
  'yes.1': { who: 'trinity', text: "Yes.", emo: 'reverent', int: 0.8, dir: "One quiet word of absolute faith." },

  // Tank rises
  'rise.1': { who: 'cypher', text: "No! That's impossible!", emo: 'surprised', int: 1.0, dir: "Whirling around in disbelief." },
  'rise.2': { who: 'tank', text: "Possible or not, you're going to fry.", emo: 'furious', int: 1.0, dir: "Hoarse, burned, unstoppable." },

  // Home
  'home.1': { who: 'neo', text: "Your turn. Go first.", emo: 'tender', int: 0.6, dir: "Gentle, steady.", to: "trinity" },
  'home.2': { who: 'trinity', text: "Tank, look at you. You're burned.", emo: 'anxious', int: 0.7, dir: "Shock and concern on waking.", to: "tank" },
  'home.3': { who: 'tank', text: "I'll live.", emo: 'pained', int: 0.6, dir: "Through gritted teeth.", to: "trinity" },
  'home.4': { who: 'trinity', text: "And Dozer?", emo: 'afraid', int: 0.7, dir: "Barely daring to ask.", to: "tank" },
};
