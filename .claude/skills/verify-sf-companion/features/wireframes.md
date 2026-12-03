# Wireframes

Wireframes is the index of quick HTML drafts, layouts and clickable wireframes from any repo, newest first, and each row opens the stored draft.

Covers: section:wireframes

Code paths: apps/web/src/content/hub.ts, apps/web/src/content/item.ts, apps/web/src/features/page.ts, apps/web/src/features/route.ts, apps/web/src/entry.server.ts

## Sub-features

- `wireframes-index` lists every wireframe with its project and date, and Primary navigation marks Wireframes as the open page.
- `wireframes-index-empty` says the index holds nothing when no wireframe is stored.
- `wireframes-index-trailing-slash` serves the same index at `/wireframes/` with the trailing slash.
- `wireframes-item` opens one stored wireframe from its index row.
- `wireframes-scope` keeps report and exploration items off the index.

## How to get to it (user POV)

- Open `/wireframes`.
- Choose Wireframes in Primary navigation.
- Choose `All 3` under the Wireframes heading on Home.

## Driving it with Playwright

Preconditions:

- Run `../run.sh`. `fixture-hub/` supplies three wireframes beside the ten explorations and ten reports.

- Index. Choose Wireframes in Primary navigation. Require the `Wireframes` heading, `3 items.`, the rows `yeo-ux · 2026-11-28` and `hypertask · 2026-11-21`, and `aria-current="page"` on the Wireframes navigation link.
- Trailing slash. `GET /wireframes/` must answer 200 with `3 items.` and `Hub nav layout`, not a 400.
- Item. Choose the `Hub nav layout` row. Require `Fixture hub nav body.` at HTTP 200 and no site navigation. Save `hub-wireframe-item-<case>.png` and `hub-wireframe-item-<case>.aria.txt`.
- Scope. Require no `Client pricing review` and no `Motion study` link on the index.
- Empty (`wireframes-index-empty`). In the empty launch, require `No wireframes yet.` and `0 items.`

## Gotchas

- Wireframes are stored under the `w/` prefix of the same content store as `x/` explorations and `r/` reports. `tools/yeoshare --wireframe` publishes one.
- A checkout whose `Section` literal in `apps/web/src/content/item.ts` has no `wireframes` skips these journeys with that reason, so a base revision still proves the rest.
