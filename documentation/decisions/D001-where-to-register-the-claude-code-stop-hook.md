---
id: D001
title: Where to register the Claude Code Stop hook
status: accepted
proposed: 2026-12-07T19:35:57+01:00
decided: 2026-12-07T19:41:00+01:00
decided_by: Srdjan Kojic
---
# D001 · Where to register the Claude Code Stop hook

## Question
Where should the Stop hook (adapters/claude-code/stop-hook.mjs) be registered, so Claude Code cannot end a session with the record behind?

## Option A
User settings, `~/.claude/settings.json`
- Why it would be better: one line covers every project; the hook does nothing where there is no `documentation/` folder, so other projects are unaffected.
- What could go wrong: it runs a git status on every stop in every repository with a documentation/ folder, including ones not using this skill that happen to have that folder name.

## Option B
Per project, `<project>/.claude/settings.json`
- Why it would be better: opt-in per project; travels with the repository.
- What could go wrong: in kvit, `.claude/settings.json` holds the QA gates and AGENTS.md rule 10 says only the owner changes it; each new project needs the line added.

## Recommendation
Option A. The hook exits at once without `documentation/` (adapters/claude-code/stop-hook.mjs, line `if (!fs.existsSync(dir)) process.exit(0);`), and the owner wants this skill to take priority in every project. The registration shape `{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"node <path>"}]}]}}` follows the Claude Code hooks reference (code.claude.com/docs/en/hooks.md: Stop has no matcher).

## Human decision
> accept all recommended decisions for all the questions

— Srdjan Kojic, 2026-12-07T19:41:00+01:00

## Consequences
Option A applied on 2026-12-07: the Stop hook is in ~/.claude/settings.json and runs in every Claude Code session; it exits at once where there is no documentation/ folder. Kvit's own .claude/settings.json is unchanged. Revisit if the hook blocks sessions in projects that use a documentation/ folder for something else.
