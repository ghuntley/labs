# Tree Lab · Falsification worksheet

Use in an isolated development copy. Never install the faulty alternative.

## Before running
- Subject, revision and caller:
- Proposed optimization and reason:
- Claim, permitted inputs and assumptions:
- Independent reference, revision, dependency closure and toolchain:
- Required observations (status, first diagnostic, output, missing artifact, effects):
- Budget and stop rule:

## Challenge
1. Save an ordinary passing case. Check the original against the reference.
2. Change one assumption in an isolated candidate. Record the exact diff.
3. Enumerate or generate inputs that cross the suspected boundary. Save the generator version, order, seed if any, and full inputs.
4. Compare observations. Preserve raw streams, identities and outcomes before cleanup. Separate harness failures from candidate failures.
5. Remove one input element at a time. Retain a reduction only when it preserves the declared failure. State the domain of any minimality claim.
6. Replay original and reduced inputs against both versions. Test the repair on unaffected cases and fresh inputs. Do not execute invalid products.
7. Attach the witness to the subject and law. Record independent checks, cost, gaps, and what would change the conclusion.

## Decision
- Original witness and reduced witness:
- Candidate vs reference:
- Repair and independent replay:
- Scope and remaining uncertainty:
- Next regression to run:

## Suggested agent request
In an isolated copy, challenge [claim] for [caller]. Freeze [reference] first.
Change only [assumption]. Compare [observations] over [domain] within [budget].
Keep a passing control and an independent oracle. Preserve the original failure
and reduce it without changing [failure predicate]. Return the smallest observed
case, raw records, independent comparison and remaining gaps. If no failure is
found report the tested scope. Do not promote any candidate.
