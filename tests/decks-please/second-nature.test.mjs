import test from 'node:test';
import assert from 'node:assert/strict';
import { dealFlow } from '../../games/decks-please/deals.js';
import { createDeskInput } from '../../games/decks-please/input.js';
import { locations, selectEvidence } from '../../games/decks-please/inspection.js';
import { adjudicate, pages, rules } from '../../games/decks-please/rules.js';
import { tuning, verdictTiming } from '../../games/decks-please/tuning.js';

const epsilonSec = .001;
const { repeatDelaySec, repeatIntervalSec } = tuning.arrows;
const { repeatWindowSec, radiusPx } = tuning.tapGuard;
const { slopPx, travelPx, flickPx, flickSec } = tuning.swipe;
const [chips, , pension] = dealFlow(51);

test('press moves immediately, independent of OS key repeat; releasing before the deadline cancels it', () => {
  const input = createDeskInput();
  assert.ok(input.press('ArrowRight'));
  assert.equal(input.step(repeatDelaySec - epsilonSec), undefined);
  assert.equal(input.press('ArrowRight'), false);
  assert.equal(input.step(2 * epsilonSec), 'ArrowRight');
  assert.equal(input.step(repeatIntervalSec - 2 * epsilonSec), undefined);
  assert.equal(input.step(2 * epsilonSec), 'ArrowRight');
  input.release('ArrowRight');
  assert.equal(input.repeating, false);
  input.press('ArrowUp');
  input.step(repeatDelaySec - epsilonSec);
  input.release('ArrowUp');
  assert.equal(input.step(repeatDelaySec), undefined);
});

test('newest held arrow wins and a long stall never bursts through a document', () => {
  const input = createDeskInput();
  input.press('ArrowRight');
  input.press('ArrowLeft');
  assert.equal(input.step(repeatDelaySec), 'ArrowLeft');
  input.release('ArrowLeft');
  assert.equal(input.step(repeatIntervalSec), 'ArrowRight');
  assert.equal(input.step(5), 'ArrowRight');
  assert.equal(input.step(0), undefined);
});

for (const hz of [30, 60, 144]) test(`held navigation has the same cadence at ${hz} Hz`, () => {
  const input = createDeskInput();
  const dtSec = 1 / hz;
  let dueSec = repeatDelaySec;
  input.press('ArrowDown');
  for (let t = dtSec; t <= 1 + epsilonSec; t += dtSec) {
    if (input.step(dtSec)) {
      assert.ok(t >= dueSec - epsilonSec && t <= dueSec + dtSec + epsilonSec, `${t} vs ${dueSec}`);
      dueSec += repeatIntervalSec;
    }
  }
  assert.ok(dueSec > 1 && dueSec <= 1 + repeatIntervalSec);
});

test('same-spot guard catches both tray handoffs and evidence bounce, not quick deliberate taps', () => {
  for (const [from, to] of [['pass', 'next'], ['next', 'wire'], ['next', 'advance'], ['stage', 'stage'], ['inspect', 'inspect']]) {
    for (const [dtSec, dx, accepted] of [[repeatWindowSec - epsilonSec, radiusPx, false],
      [repeatWindowSec + epsilonSec, 0, true], [epsilonSec, radiusPx + 1, true]]) {
      const input = createDeskInput();
      assert.equal(input.acceptTap(from, 0, 0, 0), true);
      if (from !== to) input.reset(true); // New tray but the same thumb position.
      assert.equal(input.acceptTap(to, dx, 0, dtSec), accepted, `${from} to ${to}`);
    }
  }
  const input = createDeskInput();
  assert.ok(input.acceptTap('stage', 20, 20, 0));
  assert.ok(input.acceptTap('revenue', 20, 21, epsilonSec));
});

test('short flicks need speed, long swipes do not, and neither can also select a row', () => {
  const input = createDeskInput();
  const drag = (dx, dy, dtSec) => {
    input.startSwipe(7, 'deck', 0, 0, 0);
    return input.endSwipe(7, dx, dy, dtSec);
  };
  assert.deepEqual(drag(-flickPx, 0, flickSec - epsilonSec), { paper: 'deck', direction: 1 });
  assert.equal(drag(-flickPx, 0, flickSec + epsilonSec).direction, 0);
  assert.equal(drag(flickPx - 1, 0, epsilonSec).direction, 0);
  assert.equal(drag(travelPx, 0, 2).direction, -1);
  assert.equal(drag(travelPx, travelPx, epsilonSec).direction, 0);
  assert.equal(drag(slopPx, 0, epsilonSec), undefined); // A tap, not a drag.
  input.startSwipe(7, 'deck', 0, 0, 0);
  assert.equal(input.moveSwipe(slopPx, 0), false);
  assert.equal(input.moveSwipe(0, travelPx), false); // Vertical scroll remains native.
  assert.equal(input.moveSwipe(travelPx, 0), true);
  assert.equal(input.endSwipe(8, 0, 0, epsilonSec), undefined);
  assert.equal(input.endSwipe(7, 0, 0, epsilonSec).direction, 0);
  assert.equal(input.endSwipe(7, travelPx, 0, epsilonSec), undefined); // Already released.
  input.startSwipe(9, 'deck', 0, 0, 0);
  input.cancelSwipe(9);
  assert.equal(input.endSwipe(9, travelPx, 0, epsilonSec), undefined);
});

test('pause and abandon/retry clear held keys, half swipes and tap history; a new deck drops held inputs too', () => {
  for (const keepTap of [false, true]) {
    const input = createDeskInput();
    input.press('ArrowLeft');
    input.step(repeatDelaySec - epsilonSec);
    input.startSwipe(1, 'memo', 0, 0, 0);
    input.acceptTap('next', 20, 30, 0);
    input.reset(keepTap);
    assert.equal(input.step(2 * epsilonSec), undefined);
    assert.equal(input.endSwipe(1, -travelPx, 0, epsilonSec), undefined);
    assert.equal(input.acceptTap('pass', 20, 30, epsilonSec), !keepTap);
    assert.ok(input.press('ArrowLeft'));
    assert.equal(input.step(repeatDelaySec - epsilonSec), undefined);
  }
});

test('retry keeps the first clue without inventing a finding or double-counting a bonus', () => {
  const retry = selectEvidence(chips, 51, ['stage'], 'r2', []);
  assert.deepEqual(retry, { kind: 'unrelated', picked: ['stage'] });
  const found = selectEvidence(chips, 51, retry.picked, 'r1', []);
  assert.equal(found.finding.id, 1);
  assert.deepEqual(selectEvidence(chips, 51, found.picked, 'stage', []).picked, ['r1']);
  assert.deepEqual(selectEvidence(chips, 51, ['stage'], 'stage', []).picked, []);
  assert.deepEqual(selectEvidence(chips, 51, ['r1'], 'stage', [1]), { kind: 'recorded', picked: ['r1'] });
  assert.equal(adjudicate(chips, 51, false, [found.finding.id]).bonus, 250);
  assert.deepEqual(selectEvidence(pension, 51, ['stage'], 'r1', []), { kind: 'match', picked: ['stage'] });
  assert.equal(selectEvidence(pension, 51, ['r3'], 'diligence', []).kind, 'verified');
});

test('pins point back to every field and to the actual printed week of each rule', () => {
  pages.forEach((doc, i) => doc.forEach(([, ...fields], page) => {
    for (const field of fields) assert.deepEqual(locations.get(field), { doc: i, page });
  }));
  for (const r of rules) assert.deepEqual(locations.get(`r${r.id}`), { doc: 2, page: r.week - 51 });
});

test('stamp hits within 50 ms, then the whole slip is readable within 300 ms', () => {
  const { contactSec, printDelaySec, printSec } = verdictTiming();
  assert.ok(contactSec > 0 && contactSec < .05);
  assert.ok(printDelaySec >= contactSec && printDelaySec + printSec < .3);
});

test('each pattern can be switched off without changing the underlying rules', () => {
  const input = createDeskInput({ arrows: { enabled: false }, tapGuard: { enabled: false }, swipe: { enabled: false } });
  assert.equal(input.press('ArrowLeft'), false);
  assert.equal(input.step(1), undefined);
  input.acceptTap('pass', 0, 0, 0);
  assert.ok(input.acceptTap('next', 0, 0, epsilonSec));
  input.startSwipe(1, 'deck', 0, 0, 0);
  assert.equal(input.endSwipe(1, -travelPx, 0, epsilonSec), undefined);
  assert.deepEqual(selectEvidence(chips, 51, ['stage'], 'r2', [], false).picked, []);
  assert.equal(selectEvidence(chips, 51, ['stage'], 'r1', [], false).finding.id, 1);
  const original = verdictTiming({ ...tuning.quickVerdict, enabled: false });
  assert.equal(original.printSec, tuning.quickVerdict.original.printSec);
});
