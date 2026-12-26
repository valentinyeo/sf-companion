import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Exit, Option, Schema } from "effect";
import {
  expect as expectElement,
  given,
  role,
  scene,
  Subscription,
  text,
} from "foldkit/scene";

import { Message } from "../src/client/app/message.js";
import { initialModel } from "../src/client/app/model.js";
import { update } from "../src/client/app/update.js";
import { BurnReport } from "../src/content/burn.js";
import { decodeFeed } from "../src/content/feed.js";
import { valueVsSpend } from "../src/content/plan-value.js";
import { view } from "../src/features/page.js";
import { SiteRoute } from "../src/features/route.js";

const fixturePath = "content/feed/factory.json";

const link = (name: string) =>
  role("link", { name: `Open ${name} usage page` });

const usageFeed = {
  generatedAt: "2026-11-15T00:41:07Z",
  kpis: {
    notes: [],
    tiles: [
      {
        details: ["Board 15 / Product Lead, 1d: 29"],
        display: "29 / day · 87 / week",
        id: "delivered",
        label: "Tickets delivered",
        source: "Hypertask boards 15, 2060, 11514 · sectionChangedAt",
        state: null,
        window: "Rolling 24h and 7d",
      },
    ],
  },
  usage: {
    burn: {
      "1h": {
        claude: { gbp: 0, pricedPts: 0, pts: 2, todayUsd: null },
      },
    },
    cards: [
      {
        creditAsOf: null,
        creditReadAt: null,
        creditSubLabel: null,
        creditUsd: null,
        loadText: "41 chats · 3 runners",
        mode: "percent",
        name: "Fixture Plan",
        note: null,
        paceDelta: 13.2,
        plan: "claude",
        primaryWindow: "week",
        resetsText: "Sun 18:00",
        reviewer: { known: true, show: false, tip: "" },
        runnersLive: true,
        runnersText: "0 runners",
        skip: null,
        tone: "warm",
        usedPct: 67,
        windows: [{ label: "Weekly", usedPct: 67 }],
      },
      {
        creditAsOf: " · as of 1h ago",
        creditReadAt: "2026-11-14T23:41:00Z",
        creditSubLabel: "estimate",
        creditUsd: 6.2,
        loadText: "2 runners",
        mode: "credit",
        name: "OpenCode",
        note: "Anchored credit estimate (lane-credits.json)",
        paceDelta: null,
        plan: "opencode",
        primaryWindow: "month",
        resetsText: null,
        reviewer: { known: true, show: false, tip: "" },
        runnersLive: true,
        runnersText: "2 DeepSeek 4.1 Flash medium",
        skip: null,
        tone: "plain",
        usedPct: null,
        windows: [],
      },
      {
        creditAsOf: null,
        creditReadAt: null,
        creditSubLabel: null,
        creditUsd: null,
        loadText: "idle",
        mode: "none",
        name: "Idle Plan",
        note: null,
        paceDelta: null,
        plan: "vercel",
        primaryWindow: "week",
        resetsText: null,
        reviewer: { known: true, show: false, tip: "" },
        runnersLive: true,
        runnersText: "0 runners",
        skip: null,
        tone: "plain",
        usedPct: null,
        windows: [],
      },
    ],
  },
};

const subscriptionFixture = [
  {
    effectiveDate: null,
    effectiveNote: null,
    id: "claude",
    monthlyGbp: 180,
    name: "Claude Code",
    nextMonthlyGbp: null,
    payer: "Yeo UX",
    plan: "claude",
    status: "active",
  },
  {
    effectiveDate: null,
    effectiveNote: "Down to Pro on 8 Dec",
    id: "opencode",
    monthlyGbp: 200,
    name: "OpenCode",
    nextMonthlyGbp: 20,
    payer: "Yeo UX",
    plan: "opencode",
    status: "downgrading",
  },
  {
    effectiveDate: null,
    effectiveNote: "Ends 30 Dec",
    id: "vercel",
    monthlyGbp: 190,
    name: "Vercel Token Pass",
    nextMonthlyGbp: 0,
    payer: "Yeo UX",
    plan: "vercel",
    status: "cancelling",
  },
  {
    effectiveDate: "2026-12-30",
    effectiveNote: null,
    id: "duplicate-ultra",
    monthlyGbp: 190,
    name: "Duplicate Ultra",
    nextMonthlyGbp: null,
    payer: "Yeo UX",
    plan: null,
    status: "cancelled",
  },
];

const reportRow = {
  account: "fixture account",
  attribution: "unknown",
  cacheRead: 0,
  cacheWrite: 0,
  chat: "Fixture chat",
  chatId: "fixture-chat",
  hour: "2026-11-14T00:00:00Z",
  input: 10,
  listCostUsd: 100,
  model: "fixture-model",
  output: 1,
  plan: "claude",
  requests: 1,
  ticket: "unassigned",
  tokensKnown: true,
};

const reportFixture = {
  generatedAt: usageFeed.generatedAt,
  notes: [],
  plans: [],
  rows: [
    { ...reportRow, listCostUsd: 357.2 },
    { ...reportRow, hour: "2026-10-16T01:00:00Z", plan: "claude (Hetzner)" },
    { ...reportRow, hour: "2026-10-16T00:00:00Z", listCostUsd: 9000 },
    { ...reportRow, listCostUsd: 127, plan: "opencode" },
    { ...reportRow, listCostUsd: null, plan: "opencode" },
    { ...reportRow, listCostUsd: null, plan: "antigravity" },
    { ...reportRow, listCostUsd: 5000, plan: "commandcode" },
  ],
};

const [claudeSubscription, openCodeSubscription, , cancelledSubscription] =
  subscriptionFixture;

const valueSubscriptions = [
  {
    ...claudeSubscription,
    id: "ultra",
    monthlyGbp: 30,
    name: "Google AI Ultra",
    plan: "antigravity",
  },
  openCodeSubscription,
  claudeSubscription,
  cancelledSubscription,
];

const decodeReport = Schema.decodeUnknownEffect(BurnReport);

const valueHeading = role("heading", { name: "Value vs spend (30d)" });

describe("usage page", () => {
  it.effect("compares 30 days of API value with what each plan costs", () =>
    Effect.gen(function* showValue() {
      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: {
            ...usageFeed.usage,
            report: reportFixture,
            subscriptions: valueSubscriptions,
          },
        })
      );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(valueHeading).toExist(),
        expectElement(
          text(
            "$584 measured API value from £410/mo paid (1.1x) · excludes unmeasured plans"
          )
        ).toExist(),
        expectElement(role("columnheader", { name: "Paid" })).toExist(),
        expectElement(
          role("columnheader", { name: "30d API value" })
        ).toExist(),
        expectElement(role("columnheader", { name: "Return" })).toExist(),
        expectElement(text("$457")).toExist(),
        expectElement(text("2.0x")).toExist(),
        expectElement(text("$127+")).toExist(),
        expectElement(text("0.5x")).toExist(),
        expectElement(text("unmeasured")).toExist()
      );

      const report = yield* decodeReport(reportFixture);
      const value = valueVsSpend(report, feed.usage.subscriptions ?? []);

      expect(value.plans.map((plan) => plan.name)).toEqual([
        "Claude Code",
        "OpenCode",
        "Google AI Ultra",
      ]);
    })
  );

  it.effect("counts a plan's value once when two subscriptions share it", () =>
    Effect.gen(function* countOnce() {
      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: {
            ...usageFeed.usage,
            report: reportFixture,
            subscriptions: [
              claudeSubscription,
              { ...claudeSubscription, id: "claude-second" },
            ],
          },
        })
      );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(
          text("$457 measured API value from £360/mo paid (1.0x)")
        ).toExist()
      );
    })
  );

  it.effect(
    "keeps a cancelling plan's row but leaves it out of the total",
    () =>
      Effect.gen(function* showCancelling() {
        const feed = yield* decodeFeed(
          fixturePath,
          JSON.stringify({
            ...usageFeed,
            usage: {
              ...usageFeed.usage,
              report: reportFixture,
              subscriptions: [
                { ...cancelledSubscription, status: "cancelling" },
                claudeSubscription,
              ],
            },
          })
        );

        scene(
          { update, view },
          given(
            initialModel(
              { items: [], route: SiteRoute.Usage() },
              Option.some(feed)
            )
          ),
          expectElement(text("unmeasured")).toExist(),
          expectElement(
            text("$457 measured API value from £180/mo paid (2.0x)")
          ).toExist()
        );
      })
  );

  it.effect.each([
    { subscriptions: valueSubscriptions },
    { report: reportFixture },
    { report: reportFixture, subscriptions: [cancelledSubscription] },
  ])("hides value vs spend without both usage and a paid plan", (blocks) =>
    Effect.gen(function* hideValue() {
      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: { ...usageFeed.usage, ...blocks },
        })
      );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(valueHeading).not.toExist()
      );
    })
  );

  it.effect.each([
    { elapsedPct: -1 },
    { elapsedPct: 101 },
    { remainingHours: -1 },
  ])("rejects out-of-range progress %o", (progress) =>
    Effect.gen(function* rejectProgress() {
      const [base] = usageFeed.usage.cards;

      const cards = [
        { ...base, ...progress },
        {
          ...base,
          windows: [{ label: "week", usedPct: 1, ...progress }],
        },
      ];

      for (const card of cards) {
        const attempt = yield* Effect.exit(
          decodeFeed(
            fixturePath,
            JSON.stringify({
              ...usageFeed,
              usage: { ...usageFeed.usage, cards: [card] },
            })
          )
        );

        expect(Exit.isFailure(attempt)).toBe(true);
      }
    })
  );

  it.effect(
    "paces a legacy feed from its pace delta and keeps plans without a percent",
    () =>
      Effect.gen(function* showLegacyFeed() {
        const feed = yield* decodeFeed(fixturePath, JSON.stringify(usageFeed));

        scene(
          { update, view },
          given(
            initialModel(
              { items: [], route: SiteRoute.Usage() },
              Option.some(feed)
            )
          ),
          expectElement(role("heading", { name: "Usage" })).toExist(),
          expectElement(role("group", { name: "Usage window" })).not.toExist(),
          expectElement(text("All plans on pace (110% of target)")).toExist(),
          expectElement(
            text("Every pool is on track to finish near 100%.")
          ).toExist(),
          expectElement(role("heading", { name: "Weekly" })).toExist(),
          expectElement(role("heading", { name: "Monthly" })).not.toExist(),
          expectElement(role("heading", { name: "5h windows" })).not.toExist(),
          expectElement(
            role("img", { name: "Fixture Plan 67% burned of 54% elapsed" })
          ).toExist(),
          expectElement(text("Cost")).toExist(),
          expectElement(text("Burn vs time (| = now)")).toExist(),
          expectElement(text("Used")).toExist(),
          expectElement(text("Resets in")).toExist(),
          expectElement(text("67%")).toExist(),
          expectElement(text("no 5h cap")).toExist(),
          expectElement(text("Sun 18:00")).toExist(),
          expectElement(text("$6.20 left (estimate)")).toExist(),
          expectElement(text("idle")).toExist(),
          expectElement(text(/^Updated /u)).not.toExist(),
          expectElement(text("29 / day · 87 / week")).not.toExist()
        );
      })
  );

  it.effect(
    "names the two most urgent pools and splits both Google pools",
    () =>
      Effect.gen(function* showCoach() {
        const [base] = usageFeed.usage.cards;

        const feed = yield* decodeFeed(
          fixturePath,
          JSON.stringify({
            ...usageFeed,
            usage: {
              ...usageFeed.usage,
              cards: [
                {
                  ...base,
                  elapsedPct: 73,
                  name: "Claude",
                  remainingHours: 45.6,
                  usedPct: 6,
                  windows: [
                    {
                      elapsedPct: 73,
                      label: "week",
                      remainingHours: 45.6,
                      usedPct: 6,
                    },
                  ],
                },
                {
                  ...base,
                  elapsedPct: 82,
                  name: "Codex",
                  plan: "codex",
                  remainingHours: 30.6,
                  usedPct: 52,
                  windows: [
                    {
                      elapsedPct: 94,
                      label: "5h",
                      remainingHours: 0.3,
                      usedPct: 3,
                    },
                  ],
                },
                {
                  ...base,
                  elapsedPct: 84,
                  name: "Antigravity",
                  plan: "antigravity",
                  remainingHours: 27.4,
                  usedPct: 80,
                  windows: [
                    {
                      elapsedPct: 84,
                      label: "gemini week",
                      remainingHours: 27.4,
                      usedPct: 80,
                    },
                    {
                      elapsedPct: 84,
                      label: "claude/gpt week",
                      remainingHours: 27.4,
                      usedPct: 0,
                    },
                  ],
                },
              ],
            },
          })
        );

        scene(
          { update, view },
          given(
            initialModel(
              { items: [], route: SiteRoute.Usage() },
              Option.some(feed)
            )
          ),
          expectElement(
            text("3 of 4 plans behind pace (42% of target)")
          ).toExist(),
          expectElement(
            text(
              "Burn next: Google Claude/GPT (27h left) and Claude (46h left, no 5h cap)."
            )
          ).toExist(),
          expectElement(role("heading", { name: "5h windows" })).toExist(),
          expectElement(text("3%")).toExist(),
          expectElement(text("18m left")).toExist(),
          expectElement(text("31h left")).toExist(),
          expectElement(text("80%")).toExist(),
          expectElement(text("0%")).toExist(),
          expectElement(text(/\/ \d+%/u)).not.toExist(),
          expectElement(text(/%\/h/u)).not.toExist(),
          expectElement(link("Google Gemini")).toExist(),
          expectElement(link("Google Claude/GPT")).toExist(),
          expectElement(link("Antigravity")).not.toExist()
        );
      })
  );

  it.effect("counts time left down live while the feed is fresh", () =>
    Effect.gen(function* showCountdown() {
      const [base] = usageFeed.usage.cards;

      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: {
            ...usageFeed.usage,
            cards: [
              {
                ...base,
                elapsedPct: 82,
                name: "Codex",
                plan: "codex",
                remainingHours: 25.4,
                usedPct: 52,
                windows: [
                  {
                    elapsedPct: 84,
                    label: "5h",
                    remainingHours: 0.8,
                    usedPct: 25,
                  },
                ],
              },
              {
                ...base,
                elapsedPct: 60,
                name: "OpenCode",
                plan: "opencode",
                remainingHours: 120,
                usedPct: 60,
                windows: [],
              },
            ],
          },
        })
      );

      const generated = DateTime.toEpochMillis(
        DateTime.makeUnsafe(usageFeed.generatedAt)
      );

      const tick = (minutes: number) =>
        Subscription.emit(
          Message.TickedClock({ nowMs: generated + minutes * 60_000 })
        );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(text("48m left")).toExist(),
        expectElement(text("25h left")).toExist(),
        expectElement(text("5d left")).toExist(),
        expectElement(text("Burn next: Codex (25h left).")).toExist(),
        expectElement(text(/left left/u)).not.toExist(),
        tick(18),
        expectElement(text("30m left")).toExist(),
        tick(60),
        expectElement(text("resetting")).toExist(),
        expectElement(text("24h left")).toExist(),
        expectElement(text("Burn next: Codex (24h left).")).toExist(),
        tick(360),
        expectElement(text("19h left")).toExist(),
        tick(361),
        expectElement(text("48m left")).toExist(),
        expectElement(text("25h left")).toExist(),
        tick(-5),
        expectElement(text("48m left")).toExist()
      );
    })
  );

  it.effect("keeps the note of a plan whose quota is unknown", () =>
    Effect.gen(function* showNote() {
      const note = "Quota used up at 2026-11-24T00:46:05Z · limit unknown";

      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: {
            ...usageFeed.usage,
            cards: [
              {
                ...usageFeed.usage.cards[2],
                name: "Antigravity",
                note,
                plan: "antigravity",
              },
            ],
          },
        })
      );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(text(note)).toExist(),
        expectElement(text("Resets in")).not.toExist(),
        expectElement(link("Antigravity")).toExist(),
        expectElement(text(/of target/u)).not.toExist()
      );
    })
  );

  it.effect("says so when the feed carries no plans", () =>
    Effect.gen(function* showNoPlans() {
      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: { ...usageFeed.usage, cards: [] },
        })
      );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(text("No plans yet.")).toExist(),
        expectElement(role("heading", { name: "Weekly" })).not.toExist(),
        expectElement(role("heading", { name: "Monthly" })).not.toExist()
      );
    })
  );

  it.effect("shows one subscriptions overview", () =>
    Effect.gen(function* showSubscriptions() {
      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: { ...usageFeed.usage, subscriptions: subscriptionFixture },
        })
      );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(role("heading", { name: "Subscriptions" })).toExist(),
        expectElement(
          text("Current £760/mo · After changes £200/mo")
        ).toExist(),
        expectElement(text("Duplicate Ultra")).toExist(),
        expectElement(text("£190 -> £0/mo")).toExist(),
        expectElement(text("2026-12-30")).toExist(),
        expectElement(text("Billed to")).toExist(),
        expectElement(text("Change or renewal")).toExist()
      );
    })
  );

  it.effect(
    "keeps the page free of subscriptions when the host file is absent",
    () =>
      Effect.gen(function* hideSubscriptions() {
        const feed = yield* decodeFeed(fixturePath, JSON.stringify(usageFeed));

        scene(
          { update, view },
          given(
            initialModel(
              { items: [], route: SiteRoute.Usage() },
              Option.some(feed)
            )
          ),
          expectElement(
            role("heading", { name: "Subscriptions" })
          ).not.toExist(),
          expectElement(text("Current £", { exact: false })).not.toExist(),
          expectElement(text("active · ", { exact: false })).not.toExist()
        );
      })
  );

  it.effect("shows a negative credit as a negative balance", () =>
    Effect.gen(function* showNegativeCredit() {
      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: {
            ...usageFeed.usage,
            cards: [
              {
                ...usageFeed.usage.cards[1],
                creditAsOf: " · as of 3h ago",
                creditSubLabel: "credit",
                creditUsd: -0.2,
                name: "OpenRouter",
                plan: "openrouter",
                tone: "hot",
              },
            ],
          },
        })
      );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(text("-$0.20 left")).toExist(),
        expectElement(text("$-0.20 left")).not.toExist()
      );
    })
  );

  it.effect("links each row to that plan's own usage page", () =>
    Effect.gen(function* linkHeadings() {
      const linked = [
        ["claude", "Claude Code", "https://claude.ai/new#settings/usage"],
        ["codex", "Codex", "https://chatgpt.com/settings/usage?tab=overview"],
        [
          "vercel",
          "Vercel Token Pass",
          "https://vercel.com/hypertaskai/~/ai-gateway/token-pass",
        ],
        [
          "opencode",
          "OpenCode",
          "https://opencode.ai/console/wrk_01KF5VZPS53BNVE2RR9QAYJSB4/go",
        ],
        ["antigravity", "Antigravity", "https://antigravity.google/"],
        ["commandcode", "CommandCode", "https://commandcode.ai/"],
        ["openrouter", "OpenRouter", "https://openrouter.ai/settings/credits"],
      ] as const;

      const feed = yield* decodeFeed(
        fixturePath,
        JSON.stringify({
          ...usageFeed,
          usage: {
            ...usageFeed.usage,
            cards: linked.map(([plan, name]) => ({
              ...usageFeed.usage.cards[0],
              name,
              plan,
            })),
          },
        })
      );

      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          )
        ),
        expectElement(link("Claude Code")).toHaveText("Claude Code ↗"),
        expectElement(link("Claude Code")).toHaveAttr(
          "href",
          "https://claude.ai/new#settings/usage"
        ),
        expectElement(link("Claude Code")).toHaveAttr("target", "_blank"),
        expectElement(link("Claude Code")).toHaveAttr("rel", "noopener"),
        expectElement(link("Codex")).toHaveAttr(
          "href",
          "https://chatgpt.com/settings/usage?tab=overview"
        ),
        expectElement(link("Vercel Token Pass")).toHaveAttr(
          "href",
          "https://vercel.com/hypertaskai/~/ai-gateway/token-pass"
        ),
        expectElement(link("OpenCode")).toHaveAttr(
          "href",
          "https://opencode.ai/console/wrk_01KF5VZPS53BNVE2RR9QAYJSB4/go"
        ),
        expectElement(link("Antigravity")).toHaveAttr(
          "href",
          "https://antigravity.google/"
        ),
        expectElement(link("CommandCode")).toHaveAttr(
          "href",
          "https://commandcode.ai/"
        ),
        expectElement(link("OpenRouter")).toHaveAttr(
          "href",
          "https://openrouter.ai/settings/credits"
        )
      );
    })
  );

  it.effect("shows one data age line and updates it when the clock ticks", () =>
    Effect.gen(function* showAge() {
      const feed = yield* decodeFeed(fixturePath, JSON.stringify(usageFeed));

      const generated = DateTime.toEpochMillis(
        DateTime.makeUnsafe(usageFeed.generatedAt)
      );

      const at = (minutes: number) => Option.some(generated + minutes * 60_000);

      scene(
        { update, view },
        given({
          ...initialModel(
            { items: [], route: SiteRoute.Usage() },
            Option.some(feed)
          ),
          nowMs: at(5),
        }),
        expectElement(text(/^Updated \d{2}:\d{2} \(5 min ago\)$/u)).toExist(),
        Subscription.emit(
          Message.TickedClock({ nowMs: generated + 35 * 60_000 })
        ),
        expectElement(text(/^Updated \d{2}:\d{2} \(35 min ago\)$/u)).toExist()
      );
    })
  );

  it.effect("rejects a card for a retired plan", () =>
    Effect.gen(function* rejectRetiredPlan() {
      const retired = {
        ...usageFeed,
        usage: {
          ...usageFeed.usage,
          cards: usageFeed.usage.cards.map((card, index) =>
            index === 0 ? { ...card, plan: "grok" } : card
          ),
        },
      };

      const attempt = yield* Effect.exit(
        decodeFeed(fixturePath, JSON.stringify(retired))
      );

      expect(Exit.isFailure(attempt)).toBe(true);
    })
  );

  it.effect(
    "keeps Antigravity named consistently when only Gemini windows exist",
    () =>
      Effect.gen(function* keepAntigravityName() {
        const [base] = usageFeed.usage.cards;

        const feed = yield* decodeFeed(
          fixturePath,
          JSON.stringify({
            ...usageFeed,
            usage: {
              ...usageFeed.usage,
              cards: [
                {
                  ...base,
                  elapsedPct: 86,
                  name: "Antigravity",
                  paceDelta: -74,
                  plan: "antigravity",
                  remainingHours: 24,
                  usedPct: 12,
                  windows: [
                    {
                      elapsedPct: 86,
                      label: "gemini week",
                      remainingHours: 24,
                      usedPct: 12,
                    },
                    {
                      elapsedPct: 83,
                      label: "gemini 5h",
                      remainingHours: 0.8,
                      usedPct: 31,
                    },
                  ],
                },
              ],
            },
          })
        );

        scene(
          { update, view },
          given(
            initialModel(
              { items: [], route: SiteRoute.Usage() },
              Option.some(feed)
            )
          ),
          expectElement(role("heading", { name: "Weekly" })).toExist(),
          expectElement(role("heading", { name: "5h windows" })).toExist(),
          expectElement(link("Antigravity")).toExist(),
          expectElement(link("Google Gemini")).not.toExist(),
          expectElement(text("48m left")).toExist()
        );
      })
  );

  it.effect(
    "splits Monthly out from Weekly and hides cancelled plans from active rows",
    () =>
      Effect.gen(function* splitWeeklyAndMonthly() {
        const [base] = usageFeed.usage.cards;

        const feed = yield* decodeFeed(
          fixturePath,
          JSON.stringify({
            ...usageFeed,
            usage: {
              ...usageFeed.usage,
              cards: [
                {
                  ...base,
                  elapsedPct: 73,
                  name: "Claude",
                  paceDelta: -67,
                  plan: "claude",
                  primaryWindow: "week",
                  remainingHours: 46,
                  usedPct: 6,
                  windows: [
                    {
                      elapsedPct: 73,
                      label: "week",
                      remainingHours: 46,
                      usedPct: 6,
                    },
                  ],
                },
                {
                  ...base,
                  elapsedPct: 83,
                  name: "OpenCode",
                  paceDelta: -38,
                  plan: "opencode",
                  primaryWindow: "month",
                  remainingHours: 120,
                  usedPct: 45,
                  windows: [
                    {
                      elapsedPct: 83,
                      label: "month",
                      remainingHours: 120,
                      usedPct: 45,
                    },
                  ],
                },
                {
                  ...base,
                  loadText: "idle",
                  mode: "none",
                  name: "Vercel Token Pass",
                  paceDelta: null,
                  plan: "vercel",
                  primaryWindow: "month",
                  usedPct: null,
                  windows: [],
                },
                {
                  ...base,
                  creditUsd: -0.21,
                  loadText: "idle",
                  mode: "credit",
                  name: "OpenRouter",
                  paceDelta: null,
                  plan: "openrouter",
                  primaryWindow: "week",
                  usedPct: null,
                  windows: [],
                },
              ],
              subscriptions: [
                {
                  effectiveDate: "2027-01-06",
                  effectiveNote: null,
                  id: "claude-ultra",
                  monthlyGbp: 180,
                  name: "Claude Ultra",
                  nextMonthlyGbp: 180,
                  payer: "Yeo UX",
                  plan: "claude",
                  status: "active",
                },
                {
                  effectiveDate: "2026-12-30",
                  effectiveNote: null,
                  id: "opencode-go-plus",
                  monthlyGbp: 31.6,
                  name: "OpenCode Go Plus",
                  nextMonthlyGbp: 7.9,
                  payer: "Hypertask",
                  plan: "opencode",
                  status: "downgrading",
                },
                {
                  effectiveDate: "2026-12-01",
                  effectiveNote: "Old cancelled Claude plan",
                  id: "claude-old",
                  monthlyGbp: 90,
                  name: "Old Claude",
                  nextMonthlyGbp: 0,
                  payer: "Yeo UX",
                  plan: "claude",
                  status: "cancelled",
                },
                {
                  effectiveDate: "2026-12-05",
                  effectiveNote: "Unsubscribed Dec 5",
                  id: "vercel-token-pass",
                  monthlyGbp: 0,
                  name: "Vercel Token Pass",
                  nextMonthlyGbp: 0,
                  payer: "Hypertask",
                  plan: "vercel",
                  status: "cancelled",
                },
                {
                  effectiveDate: null,
                  effectiveNote: "Pay as you go paused",
                  id: "openrouter",
                  monthlyGbp: 0,
                  name: "OpenRouter",
                  nextMonthlyGbp: 0,
                  payer: "Yeo UX",
                  plan: "openrouter",
                  status: "paused",
                },
              ],
            },
          })
        );

        scene(
          { update, view },
          given(
            initialModel(
              { items: [], route: SiteRoute.Usage() },
              Option.some(feed)
            )
          ),
          expectElement(role("heading", { name: "Weekly" })).toExist(),
          expectElement(role("heading", { name: "Monthly" })).toExist(),
          expectElement(text("mo")).not.toExist(),
          expectElement(text("£180/mo")).toExist(),
          expectElement(text("£32/mo")).toExist(),
          expectElement(link("Claude")).toExist(),
          expectElement(link("OpenCode")).toExist(),
          expectElement(link("Vercel Token Pass")).not.toExist(),
          expectElement(link("OpenRouter")).not.toExist(),
          expectElement(role("heading", { name: "Subscriptions" })).toExist()
        );
      })
  );

  it.effect("says so when the feed is missing", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel({ items: [], route: SiteRoute.Usage() }, Option.none())
        ),
        expectElement(text("No usage numbers yet.")).toExist(),
        expectElement(role("group", { name: "Usage window" })).not.toExist()
      );
    })
  );
});
