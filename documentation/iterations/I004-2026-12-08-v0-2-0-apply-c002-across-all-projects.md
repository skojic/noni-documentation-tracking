---
id: I004
title: v0.2.0: apply C002 across all projects
status: done
started: 2026-12-08T02:59:43+01:00
finished: 2026-12-08T03:08:54+01:00
---
# I004 · v0.2.0: apply C002 across all projects

## Goal
Build v0.2.0 with every C002 point answered `change` (C002-1 to C002-7), with tests for each, then upgrade the four records (kvit, agrapp-python, nonisoft_v3, this repository) one at a time. Done when `node --test` passes, `T check` passes in all four projects after `T upgrade`, and SKILL.md and README describe the new behaviour.

## Steps
- 2026-12-08T02:59:50+01:00 · C002 answered (all 7: change, owner: "go with all your reccomendations"); I002 finished from its steps, summary sections marked as written afterwards · check PASS
- 2026-12-08T03:05:10+01:00 · scripts/tracking.mjs rewritten for schema 2 (marker, upgrade, --parallel, codemap, decide --after, proposals, path/Affects/marker checks, cross-project ids, record health, parseArgs) and templates updated · not yet tested
- 2026-12-08T03:06:58+01:00 · stop hook: acts only on marked records; without git compares file times (code-map paths or project minus hidden/dependency/build folders); 11 new tests, 3 old tests adjusted to the new rules · node --test: tests 31, pass 31, fail 0
- 2026-12-08T03:08:00+01:00 · SKILL.md v0.2.0 (marker trigger, --after rule, code linking section, Init code map and existing-docs roles, proposals, Recommendation per point, mode 6 Upgrade) and README (hook scope, upgrade section) · check PASS
- 2026-12-08T03:08:37+01:00 · upgraded the four records one at a time (this repo, nonisoft_v3, kvit, agrapp-python): each 'schema 1 → 2', T check PASS after each; README edits no longer make a report stale (test added) · node --test: pass 31, fail 0

## Current state
- v0.2.0 is built in the working tree: `scripts/tracking.mjs`, `adapters/claude-code/stop-hook.mjs`, `SKILL.md`, `README.md`, templates (`assets/templates/`, two new: code-map.md, proposals.md). Nothing is committed; the repository is public (D003), so the commit waits on the owner.
- All four records are at schema 2 and pass `T check`: this repository, nonisoft_v3, kvit, agrapp-python. Their only change is the marker line in `documentation/README.md` (uncommitted in kvit and nonisoft_v3; agrapp-python has no git).
- C002-2 is applied in its staged form: reporting (record health) and the no-git fallback are in; the stricter hook is P001.
- Not yet exercised on a real project: `T new codemap`, `Affects` on a real decision, `decision:` markers in real code, `decide --after`. They are covered only by unit tests.

## Decisions
none: the work applies C002, whose answers are recorded on the challenge; no new choice came up.

## Risks
none: R001–R003 unchanged. C002-5 adds per-point recommendations, which narrows R001 for blanket answers but does not close it.

## Challenges
- Writing C002, `check` failed on other projects' ids; that became C002-4 (e), the `project:D003` form.
- The marker scan flagged the test file's own fixtures; marker strings in tests are now built in pieces, and SKILL.md states the limit (markers inside string literals count).
- `upgrade` edits README.md, which made every report look stale until README edits were excluded from the staleness test.

## Bottlenecks
none: the work did not wait on anything; the owner answered C002 in one message.

## Proposals for improvement
P001 (stricter hook, if the reconstructed share stays high), P002 (align the global CLAUDE.md wording with the marker rule).

## Evidence
- `node --test tests/tracking.test.mjs` → "ℹ tests 31", "ℹ pass 31", "ℹ fail 0" (was 20/20 at 6f64b4c).
- `T upgrade` in each project → "schema 1 → 2 since 2026-12-08T03:08:1x+01:00"; `T check` → PASS in all four.
- Foreign folder: the C002-1 test runs the hook on a git repo with only `documentation/index.md` → empty output (was a block).
- Quote: the C002-5 test runs `decide ... --quote "--no, keep B"` → exit 0, quote stored (was `error: s.split is not a function`).
- `time node scripts/tracking.mjs check` in kvit → 0.207 s total, with the marker scan.
- `git diff --stat` → 10 files changed, 612 insertions(+), 92 deletions(-), plus 5 new files.
