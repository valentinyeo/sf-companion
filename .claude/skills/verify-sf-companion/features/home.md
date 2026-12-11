# Home

Home is the hub front page: the site title, a project filter, an Explorations section, a Reports section, a Wireframes section, and Factory, Usage and Chats handoffs. Each hub section shows its five newest rows and a link to its full list. The project filter narrows every section to one repo through `?project=<name>`, and the same query narrows a section index.

Covers: route:Home

Code paths: apps/web/src/features/page.ts, apps/web/src/client/app/message.ts, apps/web/src/client/app/update.ts, apps/web/src/content/item.ts, apps/web/src/content/hub.ts, apps/web/src/features/route.ts, apps/web/src/entry.server.ts

## Sub-features

- `home-sections` shows every hub section with its newest rows and the Factory and Usage handoffs.
- `home-project-filter` shows one native Project dropdown of every project with its item count, keeps the chosen project selected, offers a Clear link, and keeps only that project's rows on Home and on a section index.
- `home-links` sends each row to its stored item and each section heading to its index.

## How to get to it (user POV)

- Open `/`.
- Choose the site name in Primary navigation from any page.

## Driving it with Playwright

Preconditions:

- Run `../run.sh`. `fixture-hub/` supplies ten explorations, ten reports and three wireframes. Home lists five per section.

- Seeded. Require the `Software Factory Companion` heading, the `Explorations`, `Reports`, `Factory`, and `Usage` headings, the newest report rows `Client pricing review`, `Verifier scope audit`, `Factory feed notes`, `Retainer summary`, `Build cost review`, and the newest exploration rows `Route parser notes`, `Feed schema sketch`, `Motion study`, `Hydration check`, `Style tokens study`.
- Hidden rows. Require no link to `Support volume report` or `Nightly run log`; those sit below the five-row limit.
- Counts. Require exactly two `All 10` links, one under Explorations and one under Reports, and `All 3` under Wireframes.
- Wireframes. Require the `Wireframes` heading and the rows `Hub nav layout`, `Checkout flow wireframe`, and `Settings drawer draft`.
- Rows. Require `yeo-ux · 2026-11-12` beside the pricing row.
- Section links. Choose `All 10` inside the Reports section and require the Reports index. Then choose `All 10` inside the Explorations section and require the Explorations index.
- Row links. Choose `Client pricing review` and require its stored body. Choose `Motion study` and require its stored body.
- Project filter (`home-project-filter`). On `/` require the `Project` dropdown showing `All projects` and no `Clear` link. Choose `yeo-ux`; require `?project=yeo-ux`, the dropdown showing `yeo-ux`, a `Clear` link, `Client pricing review` and `Hub nav layout`, and no `Factory feed notes` or `Checkout flow wireframe`. Then open `/reports?project=ezyfit` and require the dropdown showing `ezyfit`, `ezyfit · 2026-10-30`, and no `Client pricing review`. Save `hub-home-project-<case>.png`.
- Proof. Read `hub-home-<case>.png` for the front page.

## Gotchas

- Rows come from the hub content store. Local launches read `apps/web/content/hub/`, which stands in for the R2 bucket; a deployed Worker reads R2 through its `CONTENT` binding. `apps/web/src/content/hub.ts` picks the store, and `apps/web/src/entry.server.ts` hands its list to the Home renderer, so a change to either one changes this page.
- The seeded titles are synthetic. They are not client work.
- Rows are ordered by item date, newest first, and the limit is five per section, so an older title is absent by design, not broken.
- The project filter is a URL query the server renders into the page. The dropdown loads the chosen `?project=` URL, so a filtered view can still be shared and reloaded.
- Items with no project still show under `All projects` but under no project option.
- A `?project=` value that names no item still gets its own option, with a count of zero, so the dropdown can select it instead of failing to render.
