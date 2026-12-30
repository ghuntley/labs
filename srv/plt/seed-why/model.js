export function scenario(mode) {
  const s = mode === 'sydney' || mode === 'both'
  const m = mode === 'melbourne' || mode === 'both'
  const count = Number(s) + Number(m)
  return {
    s, m, count,
    observed: 'Offline · 1 unit reported · ' + Number(m) + ' Melbourne rights before the request.',
    decision: 'Reservation 8421 · ' + (m ? 'Confirmed locally. One right spent.' : 'Pending. No local right to spend.'),
    verdict: [
      '0 promises. Both depots must wait.',
      '1 promise for 1 unit. ' + (s ? 'Melbourne' : 'Sydney') + ' must wait.',
      'Violation! 2 promises for 1 unit. Both local checks passed.'
    ][count]
  }
}
export function answer(command, state) {
  switch (command.trim().replace(/^seed +/, '')) {
    case 'why warehouse.example.com':
      return 'Warehouse / Reservations\nREQ17    Never promise a unit twice.\nLaw      ExclusiveAllocation\nPolicy   Preallocate one right per unit for offline sales.\nActions  reserve, reconcile, release\nAccess   inspect and simulate'
    case 'why reservation/8421':
      return state.decision + '\n' + state.observed + '\nRule    reserve → spendRight → ExclusiveAllocation → REQ17\nCheck   ' + state.verdict
    case 'query stock':
      return 'Unit A17 · last shared stock snapshot\nSydney       ' + Number(state.s) + ' right\nMelbourne    ' + Number(state.m) + ' right\nAfter both requests    ' + state.count + ' confirmed'
    case 'check ExclusiveAllocation':
      return (state.count > 1 ? 'FALSIFIED · A17 promised to orders 8420 and 8421.' : 'HOLDS for these two requests only.') + '\n' + state.verdict
    case 'simulate melbourne':
      return 'Hypothetical rerun from before either order.\nIssue the only right to Melbourne.\nSydney 8420 pending · Melbourne 8421 confirmed.\nNo change to the original scenario.'
    case 'invoke reserve':
      return 'Permission denied. This session cannot reserve stock.\nNo write attempted.'
    case 'help':
      return 'seed why warehouse.example.com\nseed why reservation/8421\nseed query stock\nseed check ExclusiveAllocation\nseed simulate melbourne\nseed invoke reserve'
    default: return 'Unknown example. Type help to see the supported commands.'
  }
}
