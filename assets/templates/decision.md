---
id: {{id}}
title: {{title}}
status: proposed
proposed: {{ts}}
decided:
decided_by:
---
# {{id}} · {{title}}

## Question
<!-- fill: one line: what has to be decided. -->

## Option A
<!-- fill: name it in the heading if useful ("## Option A · Drizzle"). Then:
- Why it would be better:
- What could go wrong:
-->

## Option B
<!-- fill: same shape as Option A. Add "## Option C" if there is a third real option. -->

## Recommendation
<!-- fill: which option the agent recommends and why, with evidence (file:line, docs URL, command output). -->

## Human decision
<!-- written by: tracking.mjs decide {{id}} accepted|rejected --by "Name" --quote "their words" -->

## Affects
<!-- fill when accepted: the code this decision changes, one path per line as "- path/to/file-or-folder" (mark a deleted path "(removed)"), or "none: <reason>". check verifies the paths exist. Mark the non-obvious spot in the code with a comment "decision: {{id}}". -->

## Consequences
<!-- fill after the decision: what changes, what it rules out, when to revisit. -->
