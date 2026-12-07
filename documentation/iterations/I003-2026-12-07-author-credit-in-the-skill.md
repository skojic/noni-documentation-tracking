---
id: I003
title: Author credit in the skill
status: done
started: 2026-12-07T23:21:38+01:00
finished: 2026-12-07T23:22:05+01:00
---
# I003 · Author credit in the skill

## Goal
Embed the author credit (Srdjan Kojic, via nonisoft, free for everybody, with love) in the skill. Done when SKILL.md and README carry it and tests still pass.

## Steps
- 2026-12-07T23:21:54+01:00 · credit added: SKILL.md metadata.author + metadata.credit and a closing line; README '## Made by' section · frontmatter parses (ruby YAML.safe_load), node --test: pass 20, fail 0

## Current state
SKILL.md has metadata.author, metadata.credit and a closing credit line; README has a "Made by" section. Uncommitted in the working tree.

## Decisions
D004 accepted.

## Risks
none: text-only change, no behaviour change.

## Challenges
None. The repo's own build record had I002 still open from earlier work, so this change got its own iteration rather than a step on I002.

## Bottlenecks
Commit and push wait on the owner.

## Proposals for improvement
none: a one-off text change, nothing to improve in the way of working.

## Evidence
`ruby -ryaml` parse of the frontmatter printed `"credit"=>"Made with love by Srdjan Kojic via nonisoft (https://noni-soft.com), free for everybody to use."`; `node --test tests/tracking.test.mjs`: `pass 20`, `fail 0`.
