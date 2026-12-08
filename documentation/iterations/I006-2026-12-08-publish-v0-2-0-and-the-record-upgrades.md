---
id: I006
title: Publish v0.2.0 and the record upgrades
status: done
started: 2026-12-08T03:18:43+01:00
finished: 2026-12-08T03:18:43+01:00
---
# I006 · Publish v0.2.0 and the record upgrades

## Goal
Merge and publish v0.2.0 and the schema-2 upgrades in the three git repositories, following each repository's own rules, and bring this record up to date. Done when each main equals origin/main with the changes, deploys are verified, and this record is pushed.

## Steps
- 2026-12-08T03:18:43+01:00 · Owner: "merge and publish" · this repository: main fast-forwarded to 1547215 and pushed (6f64b4c..1547215); node --test pass 31, fail 0
- 2026-12-08T03:18:43+01:00 · nonisoft_v3: main fast-forwarded to 80e119c and pushed (810ce94..80e119c, deploys); production / and /about byte-identical to site/index.html and site/about.html (curl | cmp)
- 2026-12-08T03:18:43+01:00 · kvit, by its change flow (docs/qa/RULES.md): branch renamed change/record-schema-2; npm run gate:change -- --ci passed (210 pass, 0 fail); PR #59 checks e2e, qa 1-3, gate all pass; squash-merged at the gated head as 002d5dd; npm run smoke:prod: 'production serves 002d5dd and every check passed'
- 2026-12-08T03:18:43+01:00 · Owner: "yes, do it now" (bring the record up to date) · I006 and a state report written; record commit and push follow this step

## Current state
- This repository: v0.2.0 on main and GitHub (1547215); the record commit for I006 is pushed after this file is written.
- nonisoft_v3: 80e119c on main and deployed; site unchanged.
- kvit: 002d5dd on main (PR #59) and deployed; smoke passed.
- agrapp-python: schema 2 in its working tree (no git).
- I005's Current state says "not merged, not pushed"; that was true when written and is superseded by this iteration.

## Decisions
none: the owner asked for the merge and publish directly; each repository's merge path is fixed by its own rules (kvit docs/qa/RULES.md, nonisoft_v3 README Deploying).

## Risks
none: R001–R003 unchanged.

## Challenges
- kvit requires `change/<slug>` branches; the local branch had to be renamed before the gate.
- The first nonisoft check compared an empty body: `/index.html` answers 307 to `/`; comparing `/` passed.

## Bottlenecks
- kvit's CI for PR #59 (about 2 minutes of jobs) before the merge was allowed.

## Proposals for improvement
P001 stays open. Recording a commit inside the commit it describes is impossible, so the record always trails the last push by one step; the next session's Resume should read `git log` for it.

## Evidence
- `git push origin main` → "6f64b4c..1547215  main -> main" (this repository), "810ce94..80e119c  main -> main" (nonisoft_v3).
- kvit: "gate: passed (change) change/record-schema-2 @ 650681c0"; `gh pr checks 59` → gate pass, e2e pass, qa 1/3–3/3 pass; `gh pr view 59` → "MERGED 002d5dd"; `npm run smoke:prod` → "production serves 002d5dd and every check passed".
- nonisoft_v3: `curl -sI https://noni-soft.com/index.html` → "HTTP/2 307", location /; `curl -sL https://noni-soft.com/ | cmp - site/index.html` → no difference.
