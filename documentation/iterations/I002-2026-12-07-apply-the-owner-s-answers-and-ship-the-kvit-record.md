---
id: I002
title: Apply the owner's answers and ship the kvit record
status: in-progress
started: 2026-12-07T19:41:00+01:00
finished:
---
# I002 · Apply the owner's answers and ship the kvit record

## Goal
<!-- fill: one or two sentences: what this iteration delivers and how we know it is done. -->

## Steps
- reconstructed · D001, D002 accepted and C001-1..4 answered with the owner's words ("accept all recommended decisions for all the questions"); C001 outcomes keep, keep, defer (R003), change · recorded with decide/answer
- reconstructed · `init` now writes `documentation/.gitignore` for `check-log.jsonl` (every check run changes it; kvit's gate refuses a dirty tree) · test added
- reconstructed · D001 applied: Stop hook merged into ~/.claude/settings.json; pipe test in kvit returned a block naming AGENTS.md, edited after the last record update · existing PreToolUse and UserPromptSubmit hooks intact (jq)
- reconstructed · D002 applied: "Build record" section added to ~/.claude/CLAUDE.md; kvit AGENTS.md pointer was added in I001
- reconstructed · C001-4 baseline counted in kvit (see Evidence) · 4 explicit revisions
- reconstructed · I typed step times by hand in kvit I002 and in this repo's I001, two of them later than the moment they were written; `check` did not validate step lines · added `step` command, step-time validation (full ISO, not in the future) and the `reconstructed` marker counted by `metrics`; 19/19 tests pass; the check then failed both records (14 problems) until fixed
- reconstructed · kvit change/build-record committed as d2f0f74 (author Srdjan Kojic), `npm run gate:change -- --ci` local checks passed, pushed, PR #58 opened
- 2026-12-07T19:45:08+01:00 · waiting for PR #58's gate check on GitHub Actions before merging (kvit docs/qa/RULES.md step 4)
- 2026-12-07T19:45:24+01:00 · SKILL.md init mode now adds the AGENTS.md pointer line (consequence of D002) · SKILL.md updated
- 2026-12-07T19:50:50+01:00 · PR #58 checks all passed (e2e, qa 1-3, gate); merge into main was refused by the session's permission check, because merging deploys to production and the request was commit and push · waiting for the owner
- 2026-12-07T20:00:46+01:00 · owner asked for the deploy; PR #58 squash-merged as 7aedd00 on the gated head d2f0f74; npm run smoke:prod: 'production serves 7aedd00 and every check passed'
- 2026-12-07T20:19:35+01:00 · D003 accepted (public, MIT): LICENSE added, SKILL.md and README name MIT; repository about to be made public for the article's download link
- 2026-12-07T20:36:07+01:00 · nonisoft C001-3 (owner: "yes to all"): local home path in I001 evidence replaced with ~/; git grep /Users/ finds nothing. Earlier commits still contain it (history not rewritten)
- 2026-12-07T20:36:08+01:00 · step now refuses an iteration that is done (a stray line was accepted on nonisoft I002); new test; node --test: pass 20, fail 0

## Current state
<!-- fill: what works now, what does not, what is half-done. Facts a new session can act on. -->

## Decisions
<!-- fill: ids of decisions made or proposed in this iteration (D00N), or "none: <reason>". -->

## Risks
<!-- fill: ids of risks opened or changed (R00N), or "none: <reason>". -->

## Challenges
<!-- fill: what was hard or surprising, and what it cost. -->

## Bottlenecks
<!-- fill: what slowed the work or will slow the next iteration (waits, slow tests, missing access, unclear requirements). -->

## Proposals for improvement
<!-- fill: concrete changes to the product or the way of working, each one actionable. -->

## Evidence
<!-- fill: commands run and their results, test runs, commits, files. Quote the line that proves it. -->
