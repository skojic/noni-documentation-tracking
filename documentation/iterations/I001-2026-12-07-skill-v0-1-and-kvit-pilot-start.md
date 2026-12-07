---
id: I001
title: Skill v0.1 and kvit pilot start
status: done
started: 2026-12-07T19:35:57+01:00
finished: 2026-12-07T19:36:28+01:00
---
# I001 · Skill v0.1 and kvit pilot start

## Goal
Build noni-documentation-tracking v0.1 as a portable Agent Skill (SKILL.md, templates, a dependency-free checker script, an optional Claude Code Stop hook), test it, install it for Claude Code, and start the pilot on kvit with a baseline.

## Steps
- reconstructed · Checked the Agent Skills spec at agentskills.io/specification: name ≤64 chars, lowercase and hyphens, matches the folder; description ≤1024 chars; SKILL.md under 500 lines · followed
- reconstructed · Checked the Claude Code hooks reference: Stop input has `stop_hook_active` and `cwd`; `{"decision":"block","reason":...}` blocks; skill-frontmatter hooks are documented but Stop in skill frontmatter is not · hook written as a settings-registered adapter
- reconstructed · Wrote `scripts/tracking.mjs`, templates, `SKILL.md`, `adapters/claude-code/stop-hook.mjs`, 15 tests · 15/15 pass
- reconstructed · Linked the folder to `~/.claude/skills/noni-documentation-tracking` · skill listed by Claude Code
- reconstructed · First pilot command in kvit printed nothing: run through the symlink, the script's entry check compared a resolved path with the link path · fixed with realpath, regression test added, 16/16 pass
- reconstructed · kvit: `init`, baseline I001, risk R001, state report, pointer line in `AGENTS.md` · `check` PASS

## Current state
v0.1 works end to end on kvit (init, record, risk, report, check). Modes decide and challenge are tested only by unit tests, not yet with a real human answer. The Stop hook is written and tested but not registered anywhere (D001). Nothing is committed in either repository.

## Decisions
D001 (proposed), D002 (proposed).

## Risks
R001, R002.

## Challenges
The script runs from a symlinked folder in Claude Code; the first real run found an entry-point bug the unit tests had not covered, because they imported the module instead of running the CLI through a link.

## Bottlenecks
Decisions D001 and D002 wait on the owner; the hook cannot be measured until it is registered.

## Proposals for improvement
Add a CLI test through a symlink for every install path (done for Claude Code). Measure overhead per iteration during the kvit pilot (minutes and tokens) so the article has a number for cost, not only for benefit.

## Evidence
- `node --test --test-reporter=spec tests/tracking.test.mjs` → `ℹ tests 16 · ℹ pass 16 · ℹ fail 0`
- kvit: `tracking.mjs check` → `PASS`, exit 0
- `ls -la ~/.claude/skills/noni-documentation-tracking` → symlink to /Users/srki/projects/noni-documentation-tracking
- Bug: `node <link>/scripts/tracking.mjs now` → no output, exit 0, before the fix.
