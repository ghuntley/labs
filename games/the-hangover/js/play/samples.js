// Example specs, used when a set piece is opened on its own with ?game=<kind>.
export function sample(g, kind) {
  const me = g.me, others = [...g.actors.values()].filter(a => a !== me).map(a => a.id), ahead = d => me.at(0, 0, d);
  switch (kind) {
    case 'search': return { items: { one: { at: me.at(3, 0, 5), label: 'Check' }, two: { at: me.at(-3, 0, 6), label: 'Look', hidden: true } } };
    case 'inspect': return { title: 'Cash receipt', spots: [{ label: 'Time: 11:05', x: 0.3, y: 0.3 }, { label: 'Amount: $800', x: 0.7, y: 0.65 }] };
    case 'deduce': return { events: [{ text: 'Toasts on the roof', time: '8 pm' }, { text: 'Steak dinner', time: '9 pm' }, { text: 'Craps', time: '10 pm' }] };
    case 'bluff': return { with: others[0], rounds: [1, 2].map(() => ({ q: 'Where were you last night?', options: [{ text: 'Wine tasting, obviously', heat: -0.3, need: 'phil' }, { text: 'No comment', heat: 0.6 }] })) };
    case 'dodge': return { from: others[0] };
    case 'scuffle': return { foes: others };
    case 'sneak': return { to: ahead(14), watchers: others.map(actor => ({ actor, sweep: 0.8 })) };
    case 'toss': return { item: 'steak', at: ahead(6), count: 2 };
    case 'catch': return { from: others[0] };
    case 'haul': g.thing('cart', { model: 'covered_cart', at: ahead(2) }); return { thing: 'cart', path: [ahead(14)] };
    case 'rhythm': return { song: 'party' };
    case 'fiddle': return { kind: 'pack' };
    case 'ride': return { sec: 20 };
    default: return {};
  }
}
