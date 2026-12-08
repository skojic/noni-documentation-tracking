---
id: I007
title: Parallel sessions: report source and parallel iterations
status: done
started: 2026-12-08T09:56:30+01:00
finished: 2026-12-08T09:59:50+01:00
---
# I007 · Parallel sessions: report source and parallel iterations

## Goal
Fix the two problems seen when two sessions worked in agrapp-python's record at once (owner: "fix those two things as well"): (1) `T report` compiled Current state, Bottlenecks and Proposals from the newest iteration, which belonged to the other session; (2) `new iteration --parallel` creates a state that `check` then fails ("2 iterations in progress"), and nothing records which iteration runs alongside which. Done when a report names its source iteration and shows parallel work separately, parallel iterations pass the check when declared, tests cover both, and SKILL.md says what to do when another session's iteration is open.

## Steps
- 2026-12-08T09:56:40+01:00 · Diagnosis from agrapp-python: state-report-2026-12-08-0941.md had 'Current state (from agrapp-python:I008)' (another session's empty in-progress iteration) and Bottlenecks/Proposals from agrapp-python:I007 (also the other session's), because report() uses its[its.length-1] and the latest done iteration (scripts/tracking.mjs:579-580); agrapp-python:I007 opened at 09:37:13 while agrapp-python:I006 was in progress and was closed 23 s later, consistent with check() failing on two in-progress iterations even though create() allows --parallel · no code changed yet
- 2026-12-08T09:58:55+01:00 · scripts/tracking.mjs: --parallel writes parallel_with; check accepts declared parallel iterations and fails on two undeclared ones or a parallel_with naming no iteration; report [--from I00N] takes Current state, Bottlenecks and Proposals from one source (default: latest finished, never an empty open one), adds 'Other iterations in progress' and 'Ran alongside <source>' (strict time overlap), source_iteration and in_progress in its header; status marks parallel iterations and says to record only into one's own · node --test: tests 36, pass 36, fail 0
- 2026-12-08T09:59:50+01:00 · SKILL.md: Resume says not to write into another session's open iteration; Record explains --parallel and re-reading shared files; State report uses --from · check PASS
- 2026-12-08T09:59:50+01:00 · Replayed on a scratch copy of agrapp-python's record: report --from I006 → 'Current state (from I006)', 'Ran alongside I006' lists agrapp-python:I007 and agrapp-python:I008; and agrapp-python's suites after agrapp-python:I008 changed runner.py (09:41:59): 'ALL UNIT TESTS PASSED', 'ALL E-MAIL TESTS PASSED'

## Current state
- `new iteration --parallel` records `parallel_with: <open ids>`; `check` accepts declared parallel iterations and fails on two undeclared ones or a `parallel_with` that names no iteration.
- `report [--from I00N]` takes Current state, Bottlenecks and Proposals from one source iteration (default: the latest finished, never an empty open one), lists other open iterations and those that ran alongside the source in their own sections, and names `source_iteration` and `in_progress` in its header.
- `status` marks parallel iterations and says to record only into one's own.
- SKILL.md modes 0, 2 and 5 say what to do when another session's iteration is open.
- Not done: the record cannot tell which session opened an iteration; agents learn it from their own conversation. Uncommitted in the working tree; the live skill already runs this code.

## Decisions
none: the owner asked for the fix directly; the design choices (strict time overlap, latest finished as default source) are explained in Challenges.

## Risks
none: R001–R003 unchanged.

## Challenges
- Time overlap with `<=` would mark an ordinary handover (finish, then new iteration in the same second) as parallel; kept strict `<` and pinned it with a test.
- Timestamps have one-second resolution, so the test fixture needed explicit times to model overlap.
- My first step text cited agrapp-python's iterations 7 and 8 as bare ids; check caught the 8, and the 7 would have silently pointed at this repository's own iteration 7 (the same slip happened once more while writing this section). Rewritten as agrapp-python:I007 and agrapp-python:I008.

## Bottlenecks
none: nothing waited.

## Proposals for improvement
none new. Recording which session opened an iteration would need a stable session id that agents can read; none is assumed here.

## Evidence
- `node --test tests/tracking.test.mjs` → "ℹ tests 36", "ℹ pass 36", "ℹ fail 0" (was 31; 5 new tests, 1 changed).
- Replay on a scratch copy of agrapp-python's record: `report --from I006` → `source_iteration: I006`, "## Current state (from I006)", "## Ran alongside I006" with both of the other session's iterations.
- agrapp-python after agrapp-python:I008: tests/unit/run_all.py → "ALL UNIT TESTS PASSED"; tests/email/run_all.py → (agrapp-python's paths, so not in backticks) "ALL E-MAIL TESTS PASSED" (runner.py changed 09:41:59, tests run 09:59).
