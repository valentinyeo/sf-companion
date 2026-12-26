# Usage page

Usage lives at its own URL, `/usage`, and has its own primary navigation entry. It shows one data age line under the title, one verdict line, one `Burn next:` line, and three hairline lists: `Weekly` on top, `Monthly` below it, and `5h windows` third. Each percent row has the plan name linked to its provider's usage page, a pacing bar, the used percent, and the time left, always worded as `48m left`, `25h left`, `5d left` or `resetting`. A pool counts as behind when its used percent trails the elapsed percent of its window by 15 points or more; the needle and the striped gap in its bar show how far. Each list has one header row: the section heading, then `Cost`, `Burn vs time (| = now)`, `Used` and `Resets in`. At 640px and below those four labels are hidden and the bar sits under the name, cost, percent and time left. Antigravity draws one row per pool, `Google Gemini` and `Google Claude/GPT`, or `Antigravity` in both lists when only Gemini windows exist. Plans whose only subscription entries are `cancelled` or `paused` are hidden from the active lists. A plan with a credit balance or only a note gets one plain line at the end of `Monthly` (or `Weekly` when no monthly pool exists). When the feed carries both a burn report and a paid subscription, a `Value vs spend (30d)` table sets the API list price of the last 30 days of usage against each plan's monthly cost. An optional subscriptions block adds a `Subscriptions` section with monthly totals and a billing table; it is absent when the host has no subscriptions file. There are no plan cards, burn lines, load lines or window pickers. The Factory page keeps the export stamp, the shipping chart, and the KPI tiles.

Covers: route:Usage

Code paths: apps/web/src/features/usage.ts, apps/web/src/features/cue.ts, apps/web/src/features/factory.ts, apps/web/src/features/factory.stylex.ts, apps/web/src/features/page.ts, apps/web/src/features/route.ts, apps/web/src/client/app/model.ts, apps/web/src/client/app/message.ts, apps/web/src/client/app/subscription.ts, apps/web/src/client/app/update.ts, apps/web/src/content/feed.ts, apps/web/src/content/burn.ts, apps/web/src/content/plan-value.ts, apps/web/src/entry.server.ts

## Sub-features

- `usage-entry` loads `/usage` directly and reaches it from primary navigation.
- `usage-updated` shows one data age line under the title, `Updated HH:MM (N min ago)`, where `HH:MM` is the feed's `generatedAt` in the viewer's local time and `N` is the whole minutes since that stamp. The line is client-rendered and `N` re-reads the browser clock every 30 seconds without a reload.
- `usage-cards` shows every `Weekly` row on top and every `Monthly` row below it (with balance rows last), soonest reset first: used percent, time left, the `no 5h cap` tag where needed, and the provider link. Below `5h windows`, `Value vs spend (30d)` shows one summary line and a table of plan, paid, 30d API value and return. The page then ends with one `Subscriptions` section: the `Current` and `After changes` monthly totals plus a table of plan, state, cost, billed-to and change-or-renewal for every entry.
- `usage-burn` shows the verdict line and the `Burn next:` line naming the two most urgent pools, with no window picker buttons or copy about them.
- `usage-details` shows every `5h windows` row, soonest reset first, with its used percent and time left.

## How to get to it (user POV)

- Open `/usage` directly.
- Choose Usage in Primary navigation.
- Choose `Open` in the Usage section on Home.
- Choose the Usage link on Factory.

## Driving it with Playwright

Preconditions:

- Run `../run.sh`. These actions run for each seeded viewport and color scheme. The fixture carries seven cards covering far-behind, behind, on-pace and ahead pools, a credit balance, both Antigravity pools, and one legacy card (Vercel Token Pass) with no `elapsedPct`, whose clock comes from `paceDelta`.

- Entry. `page.goto('/usage')` must return 200 and show `getByRole('heading', {name: 'Usage', exact: true})`, with the `Software Factory Companion` link in Primary navigation. Then choose the site name, then `Usage` in `getByRole('navigation', {name: 'Primary navigation'})`. Then from Home choose `Open` in the Usage section, and from `/factory` choose the `Usage` link in the page body. Each one must land on the Usage heading.
- Weekly and Monthly. Inside `Weekly` require list rows in this order: `Google Gemini` (`6%`, `27h left`), `Google Claude/GPT` (`0%`, `27h left`), `Codex` (`52%`), and `Claude Code` (`6%`, `no 5h cap`). Inside `Monthly` require list rows in this order: `OpenCode` (`45%`, `5d left`), `CommandCode` (`5%`, `28d left`), `Vercel Token Pass` (`81%`, `5 Dec`), and `OpenRouter` (`-$0.20 left`, with its leading minus sign). No `Grok`, `DeepSeek` or `Cursor` row. The Claude/GPT bar is named `Google Claude/GPT 0% burned of 84% elapsed`. Capture `seeded-<width>-<theme>-before.png` on `/usage`.
- Value vs spend. Between `5h windows` and `Subscriptions`, require the line `$585 measured API value from £380/mo paid (1.2x)` and table rows in this order: `Claude Code` (`£180/mo`, `$457+`, `2.0x`), `Codex` (`£200/mo`, `$128`, `0.5x`), `Duplicate Ultra` (`£190/mo`, `unmeasured`, `–`). The fixture has a $9,000 Claude row older than 30 days that must not count, and a `claude (Hetzner)` row that must. The sparse launch has no subscriptions, so `usage-no-plans` requires that this heading is absent.
- Subscriptions. The page shows the `Subscriptions` heading, the line `Current £570/mo · After changes £200/mo`, and table rows for `Duplicate Ultra` and `Cancellation confirmed`. No `Subscriptions` heading appears when the feed has no subscriptions block.
- Row links. Every row's link shows the `↗` cue, is named `Open <plan> usage page`, underlines on hover, and opens a new tab with `rel` `noopener`. Require these exact `href` values: Claude Code `https://claude.ai/new#settings/usage`, Codex `https://chatgpt.com/settings/usage?tab=overview`, both Google rows `https://antigravity.google/`, OpenCode `https://opencode.ai/console/wrk_01KF5VZPS53BNVE2RR9QAYJSB4/go`, Vercel Token Pass `https://vercel.com/hypertaskai/~/ai-gateway/token-pass`, OpenRouter `https://openrouter.ai/settings/credits`, and CommandCode `https://commandcode.ai/`.
- Data age. Under the `Usage` heading require one line matching `Updated HH:MM (N min ago)`. `N` must equal the whole minutes between the feed's `generatedAt` and the browser's `Date.now()` within one minute, which proves the line is client-rendered from the viewer's clock rather than baked into the static page. No reload happens between the page load and the line appearing.
- Verdict. Require `5 of 7 plans behind pace (48% of target)` and `Burn next: Google Claude/GPT (27h left) and Google Gemini (27h left).`, no `Usage window` group, and no `The buttons change the burn window only.` line.
- 5h windows. Inside that section require rows in this order: `Codex` (`25%`, `36m left`), `OpenCode`, `Google Gemini`, `Google Claude/GPT`, `CommandCode`.
- Labels. In all three lists require `Cost`, `Burn vs time (| = now)`, `Used` and `Resets in` visible at 1280 and hidden at 390, and no clock percent such as `/ 83%` or hourly rate such as `3.5%/h` in the section text.
- Proof. `seeded-<width>-<theme>-before.png` captures `/usage` showing the verdict, both lists and the Subscriptions table.

## Gotchas

- A plan can appear in both lists, so scope every locator to its section first.
- Being ahead of the clock is good here. Only pools behind the clock are flagged.
- `+` after a value means some requests in the window had no known price, so the real value is higher. The summary line leaves out plans being cancelled, which keep their own row. Its £ total still includes active plans whose usage is unmeasured, and the line then ends with `· excludes unmeasured plans`.
- The data age line is absent from the static HTML the build writes, because no server knows the viewer's timezone or clock. It only appears after hydration, so a missing line means the client subscription is not running, not that the feed is stale.
- Time left counts down with the browser clock only while the feed is at most 6 hours old. An older feed keeps the hours it was exported with, which is why the November fixture still shows fixed readings. `apps/web/test/usage.test.ts` covers both cases.
- Rows come from the feed cards and their windows, so a missing row usually means a feed decode failure, not a rendering bug.
- `/usage` must be in `apps/infra/alchemy.local.ts` `hubRoutes`, or the old Worker answers that path in production.
