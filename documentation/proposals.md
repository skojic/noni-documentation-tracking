# Proposals

Proposals for improvement that outlive the iteration they came from. Rows are written by `tracking.mjs proposal add` and `tracking.mjs proposal set`. Status: open, adopted, done, rejected.

| ID | Proposal | Status | From | Opened | Updated | Note |
|---|---|---|---|---|---|---|
| P001 | Stricter Stop hook (C002-2 a): block when changed files outnumber steps since the last step, or when there is work but no iteration in progress; adopt only if the reconstructed share stays high now that reports show it | open | C002 | 2026-12-08T03:08:37+01:00 | 2026-12-08T03:08:37+01:00 |  |
| P002 | Align the Build record rule in ~/.claude/CLAUDE.md ('Every project with a documentation/ folder') with the marker rule, so the global instruction matches C002-1; the owner's file, change only with their go-ahead | done | C002 | 2026-12-08T03:08:54+01:00 | 2026-12-08T09:26:43+01:00 | owner: "yes to all" (2026-12-08); ~/.claude/CLAUDE.md Build record now names the marker and says an unmarked documentation/ folder gets a record only when the owner asks (I005) |
| P003 | T new codemap drafts top-level entries only; offer one row per module inside source packages (agrapp-python had to split bot/ by hand into 15 rows), and refuse or warn when a listed path is a build-output folder, which the no-git hook would walk | open | agrapp-python:I005 | 2026-12-08T03:22:26+01:00 | 2026-12-08T03:22:26+01:00 |  |
