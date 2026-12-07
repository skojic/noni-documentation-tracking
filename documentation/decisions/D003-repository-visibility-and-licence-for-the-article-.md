---
id: D003
title: Repository visibility and licence for the article download
status: accepted
proposed: 2026-12-07T20:19:35+01:00
decided: 2026-12-07T20:19:35+01:00
decided_by: Srdjan Kojic
---
# D003 · Repository visibility and licence for the article download

## Question
The noni-soft.com article links to github.com/skojic/noni-documentation-tracking so anyone can download the skill. The repository is private and SKILL.md says "Proprietary". Make it public, and under which licence?

## Option A
Public, MIT licence, with documentation/ included
- Why it would be better: the article link works; anyone may use, change and share the skill; the pilot record is a worked example of the skill on itself.
- What could go wrong: public content can be cached or forked even if made private later; the record shows the owner's name, quoted decisions and a local path; it adds a second link between noni-soft.com and a personal account (the 24 Oct 2026 brand note named the byline as the only one).

## Option B
Public without documentation/, or keep private
- Why it would be better: less personal detail in public, or nothing public at all.
- What could go wrong: without the record the repository loses its worked example; kept private, the article's download link returns 404.

## Option C
Apache-2.0 or keep proprietary
- Why it would be better: Apache-2.0 adds an explicit patent grant; proprietary keeps all rights.
- What could go wrong: Apache-2.0 is longer for a small tool; proprietary contradicts "free to download" in the article.

## Recommendation
Option A with MIT: the shortest licence that lets anyone use the skill, and the record shows the skill working on itself.

## Human decision
> Visibility: Make it public (Recommended). Licence: MIT (Recommended).

— Srdjan Kojic, 2026-12-07T20:19:35+01:00

## Consequences
LICENSE (MIT) added, SKILL.md and README name MIT, repository made public. The article links to it from the "Get the skill" block.
