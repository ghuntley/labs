// 2. Tied the Room Together. A worked example of the scene interface; replace it.
export default {
  standin: true,
  lines: `
#rug
walter [pompous | grave and deliberate, as if opening a eulogy]: That rug meant something, Dude.
*dude [wistful | [sighs] fond and mournful]: It held the whole place together, man.
~ 0.8
donny [innocent | brightly, arriving late to the conversation]: Held what together?
walter [exasperated | through his teeth]: Were you anywhere near this conversation?
>dude [weary | stepping in before it escalates]: Walter. Walter, let it go.
@stand
!close walter
walter [outraged | rising to a righteous bellow]: Somebody has to answer for this!
=donny [confused | small and sincere]: Answer for what?

#who
*dude [curious | half interested]: So who do I send the bill to?
walter [scheming | savouring the reveal]: The other Lebowski. The rich one.

#shrug
dude [mellow | letting it drift away]: Eh. It's only a rug.
walter [incredulous | wounded on the rug's behalf]: Only a rug?

#rant
walter [outraged | building steam, unstoppable]: This is about drawing a line. You draw a line, and nobody crosses that line.
walter [furious | hammering every word]: Am I wrong? Am I wrong here?

#strike
donny [excited | whooping]: Look at that! I'm on fire tonight!
`,
  scenes: [{
    id: 'lanes', title: 'The lanes', set: 'alley', look: 'night', inside: 'lounge', music: 'lounge', amb: 'alley',
    me: ['dude', 'seat1', 'sit', { hold: 'drink' }],
    cast: { walter: ['seat2', 'sit'], donny: ['foul0', 'idle'], b1: ['lane4', 'idle', { model: 'bowler', extra: true }] },
    *run(g) {
      const walter = g.a('walter'), donny = g.a('donny');
      yield g.bowl({ who: 'donny', lane: 0, cpu: 1, force: 'strike', quick: true });
      g.say('strike');
      yield donny.walk('seat3', { then: 'sit' });
      g.mark('talk');
      yield g.talk('rug', { stand() { walter.stand('seat2@0,0.7'); walter.face('me'); g.shake(0.2); } });
      yield g.choose([{ say: 'who', q: 2 }, { say: 'shrug', q: 1 }], { who: 'walter' });
      g.mark('rant');
      yield g.abide({ say: 'rant', goal: 'Let Walter blow off steam', onJab() { walter.act('point', 1); } });
      g.mark('roll');
      g.me.hold(null).stand('seat1@0,0.7');
      yield g.use('ret', 'Pick up your ball', { goal: 'Get your ball' });
      yield g.bowl({ frames: 1, goal: 'Roll a frame' });
    },
  }],
};
