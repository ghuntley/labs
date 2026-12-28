# Find a counterexample in your own project

No Tree Lab tools required. Start with your usual test runner, an isolated working copy and a small, deterministic operation. Work without an agent by following the same steps.

## A first exercise
Download challenge.js alongside this guide. Run node challenge.js with Node.js 18 or newer. Expect 18 failing request pairs out of 81 for the deliberately broken cache, then zero for the repair. The script exits successfully when it detects the mutation and checks the repair. The two tea requests are the regression fixture.

## Adapt the method
1. Pick a decision your code makes. Write the rule in one sentence. What observable difference would prove the change wrong?
2. Pick a reference. Use a simple trusted implementation, a specification with explicit expected values, or an independently reviewed fixture. Check it on hand-calculated examples. If comparing old and new code, shared mistakes can pass.
3. Run existing tests unmodified first. Record the revision and environment. If the baseline fails, isolate that failure before continuing.
4. In a disposable copy or injected test implementation, change one decision only. Never modify production, weaken live permissions or trigger real external effects.
5. Run the same tests. A failing test for the intended reason catches the mutant. If all pass, look for a missing boundary test, an equivalent change or unreachable code. A crash in setup is inconclusive.
6. Generate a bounded set of inputs. Use fresh state for each run. Preserve sequence order, repeated values, exact errors and relevant side effects. For time or randomness, supply a fixed clock or recorded choices.
7. Save the original input and both outcomes. Delete one row, character or operation and rerun from scratch. Accept the deletion only if the same failure persists. Repeat. Local irreducibility does not prove global minimality.
8. Add the reduced test to your normal suite. Confirm it fails on the mutant. Remove the mutant, or repair the real defect. Replay the original and reduced cases plus unaffected controls and fresh inputs. Keep the test and evidence. Discard the experimental variant from the product.

## Copy this request into your coding agent
Investigate [operation and revision] in a disposable copy. The contract is [rule].
Use [independent oracle] and compare [specific outputs, errors and effects].
Run [baseline command] first. Change only [one assumption] in an isolated test
variant. Do not change the oracle or existing tests. Use [input domain] within
[time/case limit]. No external writes or live services. If the baseline fails
or the harness breaks, stop and explain. Preserve the first disagreement and
minimize it while keeping [failure predicate]. Replay both examples on the
control, variant and repair with fresh state. Return a regression test, exact
commands, observations and remaining gaps. Do not ship the mutant. If no
difference is found, report the tested scope and possible explanations.

## Evidence template
- Subject, revision, environment and command:
- Rule, domain, independent reference and assumptions:
- Actual project defect / deliberate mutant / harness failure:
- Single change and diff:
- Cases, budget, generator and random seed if used:
- Unaffected control and result:
- Original failing input, expected result and actual result:
- Reduced input, retained failure and rejected reductions:
- Repair, regression test and fresh replay:
- Limits and unanswered questions:

Store a redacted fixture and the regression test with the project. Keep sensitive traces in approved restricted storage. Never copy credentials or customer data into a report.
