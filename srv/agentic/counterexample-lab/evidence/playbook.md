# Make an agent try to disprove one change

Copy the assignment below into a coding agent. Supply the bracketed terms yourself.
Keep your normal tests, a disposable checkout and a local test runner. No Tree Lab code required.

## Assignment

Investigate [one function, exact revision] in a disposable local copy.
The rule is [explicit precondition and required result including first error and side effects].
Use [trusted command or independent fixture] as the oracle. Keep it unchanged.
Start with [known success] and [known refusal]. Record exact bytes, exit code,
output files and diagnostics. Stop if the baseline fails or you cannot isolate effects.

Before editing, predict which existing test will fail if you remove [one guard].
Make only that mutation in a private test variant. Show me the diff. Run the
original suite unchanged. Distinguish a caught mutant, surviving mutant,
equivalent variant, real defect in the original and broken test harness.

Generate [finite domain] within [budget]. Save the first concrete disagreement
before minimizing it. Recreate state for each trial. Retain a simplification
only when [precise discrepancy] still holds. Report a failed simplification too.
Do not count a crash, timeout, different error or missing fixture as the same failure.

Replay the original and reduced inputs on reference, candidate and repair.
Keep an unaffected control and add one fresh case. Report the first disagreement,
the smallest observed input and the scope of minimality. Return a regression test
that fails on the faulty version and passes on the reference or independently
confirmed repair. Remove the experimental fault from the deliverable.
Do not commit, publish, access live services or change acceptance criteria.

## Concrete assignment for an incremental build

Pick a function used by one caller. Change its required arguments without
editing the caller. Compare a cold build with a warm build from the last good
revision. The warm build must fail with the same first type error and cannot
supply an old artifact as a successful result. In an isolated variant remove
the dependency check only. Keep the caller text and signature checks.

Control: give another caller a local parameter with the same name as the
changed function. That caller must still work. Compare outputs, not just how
many functions were skipped.

Reduce to the changed function and one direct caller. Keep the warm/cold
history intact. Restore the last valid revision explicitly and compare a
fresh build. If you needed to choose the recovery checkpoint by hand, say so.

## Concrete assignment for a parser

Check exactly-one-request handling. Freeze one valid, LF-terminated request.
Append another valid line. The reference must refuse without an answer or
completion. Try an empty line and a line containing a tab. Then delete one
byte at a time from the extra line, keeping the LF and the first request fixed.
Use node challenge.js ./reader.cjs for a synchronous local ASCII adapter.
A false acceptance exits 1. A rejected suffix alone is not proof of safety.

## Keep a small evidence directory

    cases/<rule>/contract.md       # rules, assumptions, exact scope
    cases/<rule>/control.bin       # known good
    cases/<rule>/original.bin      # failing input before shrinking
    cases/<rule>/reduced.bin       # smallest observed failure
    cases/<rule>/change.diff       # experimental change only
    cases/<rule>/observations.json # version, command, exit, stdout, stderr, effects
    cases/<rule>/regression.test   # executable assertion in your test runner

Keep original bytes. Do not trim whitespace. Redact or restrict sensitive data.
The filename alone does not establish what was run. Record exact source and
dependency revisions plus the comparison rule. Link the incident to the
responsible implementation, not just the fixture named by the failing input.
