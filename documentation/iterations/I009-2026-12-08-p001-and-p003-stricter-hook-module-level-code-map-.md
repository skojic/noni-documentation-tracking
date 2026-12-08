---
id: I009
title: P001 and P003: stricter hook, module-level code map draft
status: done
started: 2026-12-08T10:15:07+01:00
finished: 2026-12-08T10:16:55+01:00
---
# I009 · P001 and P003: stricter hook, module-level code map draft

## Goal
Build the two open proposals as the owner asked ("go with all still open"): P001, a stricter stop hook, and P003, a code-map draft at module level that never lists build output. Done when both are built and tested, SKILL.md and README describe them, and the four records still pass the check.

## Steps
- 2026-12-08T10:16:55+01:00 · Owner: "go with all still open" · P001: the stop hook now says, when files changed and no iteration is in progress, to open one first, and names the open iterations otherwise (adapters/claude-code/stop-hook.mjs, openIterations in scripts/tracking.mjs); the other half of P001 ('changed files outnumber steps since the last step') is not built: steps since the last step are zero by definition, so the rule has no meaning as written
- 2026-12-08T10:16:55+01:00 · P003: new codemap drafts one row per source module, one per folder with at most one module, one per test subfolder, one per source folder when a top-level folder would give more than 40 rows; --top keeps the 0.2 behaviour; check refuses code-map rows in build or dependency folders; the no-git hook skips such rows · tests 40 pass, 0 fail
- 2026-12-08T10:16:55+01:00 · Replay on a scratch copy of agrapp-python (no documentation, .venv*, dist, build): draft 40 rows, hand-made map 36, 32 in both; draft-only: __init__.py and the split design/email-concepts/; hand-only: bot-config.toml, README.txt, TEST-PLAN.txt, design/email-concepts/ · check PASS in all four records

## Current state
- Stop hook: when files changed and no iteration is in progress, it blocks with "no iteration is in progress: open one"; otherwise it names the open iterations to record into.
- `T new codemap`: one row per source module; folders with at most one module, test subfolders and asset folders stay one row; a top-level folder over 40 rows is listed by source folder; `--top` gives the old one-row-per-entry draft. Build and dependency folders are never drafted, `check` refuses code-map rows in them, and the no-git hook skips them.
- Not built: P001's "changed files outnumber steps since the last step".
- SKILL.md and README updated. Not committed; the live skill runs from this working tree, so the changes already apply everywhere.

## Decisions
none: the owner asked for both proposals; the module rules are drafting defaults a human edits.

## Risks
none: R001–R003 unchanged.

## Challenges
- P001's first trigger has no meaning as written; built only the second.
- The first draft rule split single-module folders (kit/, probe/), which the hand-made agrapp map kept whole; added the one-module rule, which raised the match from 28 to 32 of 36.
- A comparison command failed on my own path typo ("no such file or directory"); rerun.

## Bottlenecks
none: nothing waited.

## Proposals for improvement
none: both open proposals are done.

## Evidence
- `node --test tests/tracking.test.mjs` → "ℹ tests 40", "ℹ pass 40", "ℹ fail 0" (was 36; 4 new, 1 changed).
- Replay: "draft rows: 40, hand rows: 36, in both: 32" (the 40 includes two scratch files of the comparison itself, hand.txt and new.s).
- `check` → PASS in noni-documentation-tracking, kvit, nonisoft_v3, agrapp-python.
