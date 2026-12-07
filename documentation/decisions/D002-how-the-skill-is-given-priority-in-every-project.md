---
id: D002
title: How the skill is given priority in every project
status: accepted
proposed: 2026-12-07T19:35:57+01:00
decided: 2026-12-07T19:41:01+01:00
decided_by: Srdjan Kojic
---
# D002 · How the skill is given priority in every project

## Question
How is the skill made the first choice in every project, in Claude Code and in other agents?

## Option A
A line in the global `~/.claude/CLAUDE.md` plus the skill description
- Why it would be better: loaded in every Claude Code session; one place.
- What could go wrong: only Claude Code reads that file; other tools need their own equivalent.

## Option B
A line in each project's `AGENTS.md` plus the skill description
- Why it would be better: `AGENTS.md` is read by many agents, not only Claude Code; done for kvit already.
- What could go wrong: every new project needs the line; easy to forget.

## Option C
Both
- Why it would be better: Claude Code everywhere via the global file; other agents per project via AGENTS.md.
- What could go wrong: two places to keep in step (one sentence each).

## Recommendation
Option C. The kvit pointer is already in `AGENTS.md` ("Read before you change"); the proposed global line: "Every project with a documentation/ folder keeps its build record with the noni-documentation-tracking skill; read the newest state report first; it takes priority over other ways of recording decisions."

## Human decision
> accept all recommended decisions for all the questions

— Srdjan Kojic, 2026-12-07T19:41:01+01:00

## Consequences
Option C applied on 2026-12-07: a "Build record" section in ~/.claude/CLAUDE.md for Claude Code, and the pointer in each project's AGENTS.md for other agents (kvit done). Every new project needs the AGENTS.md line at init.
