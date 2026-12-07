---
id: D004
title: Author credit line in the skill
status: accepted
proposed: 2026-12-07T23:21:38+01:00
decided: 2026-12-07T23:21:54+01:00
decided_by: Srdjan Kojic
---
# D004 · Author credit line in the skill

## Question
Where and how the skill carries its author credit, so it travels with every copy.

## Option A · Credit in SKILL.md and README
- Why it would be better: SKILL.md is the file every agent loads and every copy carries; a `metadata.author` / `metadata.credit` key is machine-readable, and a closing line in the body survives tools that strip frontmatter. README shows it on GitHub.
- What could go wrong: the body line costs a few tokens per load; agents could repeat it to users (it is plain text, not an instruction).

## Option B · Credit in LICENSE and README only
- Why it would be better: zero cost in the agent's context.
- What could go wrong: an installed copy shows no credit to the agent or anyone reading SKILL.md; LICENSE already names the copyright holder but not nonisoft or the "for everybody" intent.

## Recommendation
Option A: the owner asked for the credit to be embedded in the skill itself. Wording follows the owner's words; "nonisoft" spelled as on noni-soft.com (147 occurrences of `nonisoft` in nonisoft_v3).

## Human decision
> can you make sure in the skill somewhere it is embeded, that skill is made by Srdjan Kojic via Nonisoft to be used for everybody with love or something like that.

— Srdjan Kojic, 2026-12-07T23:21:54+01:00

## Consequences
Every installed copy carries the credit (all tools link to this folder). Not yet committed or pushed, so the public GitHub copy does not show it until the owner asks for a commit. Revisit if the brand wording for nonisoft changes.
