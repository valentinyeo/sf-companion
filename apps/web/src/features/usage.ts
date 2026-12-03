import type * as stylex from "@stylexjs/stylex";
import { DateTime, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";

import type { AppMessage } from "../client/app/message.js";
import type { AppModel } from "../client/app/model.js";
import type {
  BurnByWindowValue,
  FactoryFeedValue,
  SubscriptionEntryValue,
  SubscriptionStatusValue,
  ToneValue,
  UsageCardValue,
  WindowReadingValue,
} from "../content/feed.js";
import { classes, cue } from "./cue.js";
import { factoryStyles } from "./factory.stylex.js";
import { burnRouter } from "./route.js";

const BURN_WINDOW = "1h";

const MILLIS_PER_MINUTE = 60_000;

const USAGE_PAGES: Readonly<Record<UsageCardValue["plan"], string>> = {
  antigravity: "https://antigravity.google/",
  claude: "https://claude.ai/new#settings/usage",
  codex: "https://chatgpt.com/settings/usage?tab=overview",
  commandcode: "https://commandcode.ai/",
  opencode: "https://opencode.ai/console/wrk_01KF5VZPS53BNVE2RR9QAYJSB4/go",
  openrouter: "https://openrouter.ai/settings/credits",
  vercel: "https://vercel.com/hypertaskai/~/ai-gateway/token-pass",
};

const trimmed = (value: number): string => {
  const fixed = value.toFixed(2);

  if (fixed.endsWith(".00")) {
    return fixed.slice(0, -3);
  }

  return fixed.endsWith("0") ? fixed.slice(0, -1) : fixed;
};

const signed = (value: number): string =>
  `${value >= 0 ? "+" : ""}${trimmed(value)}`;

const percent = (value: number): string => `${value.toFixed(0)}%`;

const toneStyle = (tone: ToneValue): stylex.StyleXStyles | null => {
  if (tone === "hot") {
    return factoryStyles.bigValueHot;
  }

  return tone === "warm" ? factoryStyles.bigValueWarm : null;
};

const toneWord = (tone: ToneValue): string => {
  if (tone === "hot") {
    return "well over pace";
  }

  return tone === "warm" ? "over pace" : "at pace";
};

const dollars = (value: number): string =>
  `${value < 0 ? "-" : ""}$${Math.abs(value).toFixed(2)}`;

const bigNumber = (card: UsageCardValue): string => {
  if (card.mode === "credit" && card.creditUsd !== null) {
    return `${dollars(card.creditUsd)} left`;
  }

  return card.mode === "percent" && card.usedPct !== null
    ? percent(card.usedPct)
    : "no reading";
};

const resetLine = (card: UsageCardValue): string => {
  if (card.resetsText === null) {
    if (card.mode !== "credit") {
      return "";
    }

    if (card.creditSubLabel === "estimate") {
      return `estimate${card.creditAsOf ?? ""}`;
    }

    return card.creditAsOf === null ? "" : card.creditAsOf.replace(/^ · /u, "");
  }

  const prefix =
    card.mode === "credit" && card.creditSubLabel !== null
      ? `${card.creditSubLabel} · `
      : "";

  return `${prefix}resets ${card.resetsText}${card.creditAsOf ?? ""}`;
};

const burnLine = (card: UsageCardValue, burn: BurnByWindowValue): string => {
  const cell = burn[BURN_WINDOW]?.[card.plan];

  if (cell === undefined) {
    return "–";
  }

  const { gbp, pts } = cell;

  if ((pts === null || pts === 0) && (gbp === null || gbp === 0)) {
    return "–";
  }

  const dropPercent = !(card.mode === "credit" && card.plan === "opencode");

  const parts: readonly string[] = [
    dropPercent && pts !== null ? `+${trimmed(pts)}%` : "",
    gbp === null ? "" : `£${gbp.toFixed(2)}`,
  ].filter((part) => part !== "");

  const body = parts.join(" · ");

  const runners =
    cell.pricedPts === null || cell.pricedPts === pts ? "" : " on runners";

  const today =
    dropPercent || cell.todayUsd === null
      ? ""
      : ` · $${cell.todayUsd.toFixed(2)} today`;

  return `${body === "" ? "" : `${body} `}in ${BURN_WINDOW}${runners}${today}`;
};

const subscriptionOf = (
  feed: FactoryFeedValue,
  plan: UsageCardValue["plan"]
): SubscriptionEntryValue | null =>
  (feed.usage.subscriptions ?? []).find((entry) => entry.plan === plan) ?? null;

const statusTone = (status: SubscriptionStatusValue): "ok" | "warm" =>
  status === "downgrading" || status === "cancelling" ? "warm" : "ok";

const pounds = (value: number): string => `£${trimmed(value)}`;

const subscriptionCost = (entry: SubscriptionEntryValue): string => {
  if (entry.monthlyGbp === null) {
    return "";
  }

  const current = pounds(entry.monthlyGbp);

  return entry.nextMonthlyGbp === null ||
    entry.nextMonthlyGbp === entry.monthlyGbp
    ? `${current}/mo`
    : `${current} -> ${pounds(entry.nextMonthlyGbp)}/mo`;
};

const subscriptionNote = (entry: SubscriptionEntryValue): string =>
  (entry.status === "downgrading" || entry.status === "cancelling") &&
  entry.effectiveNote !== null
    ? entry.effectiveNote
    : "";

const afterMonthly = (entry: SubscriptionEntryValue): number =>
  entry.nextMonthlyGbp ??
  (entry.status === "cancelling" || entry.status === "cancelled"
    ? 0
    : (entry.monthlyGbp ?? 0));

const subscriptionLine = (
  card: UsageCardValue,
  feed: FactoryFeedValue,
  h: HtmlBuilder<AppMessage>
): Html | null => {
  const entry = subscriptionOf(feed, card.plan);

  if (entry === null) {
    return null;
  }

  const detail = [subscriptionCost(entry), entry.payer, subscriptionNote(entry)]
    .filter((part) => part !== "")
    .join(" · ");

  const status = cue(statusTone(entry.status), entry.status, h);

  return h.p(
    [h.Class(classes(factoryStyles.small))],
    detail === "" ? [status] : [status, ` · ${detail}`]
  );
};

const subscriptionTable = (
  subscriptions: readonly SubscriptionEntryValue[],
  h: HtmlBuilder<AppMessage>
): Html => {
  const head = (label: string): Html =>
    h.th([h.Scope("col"), h.Class(classes(factoryStyles.chartCell))], [label]);

  return h.div(
    [
      h.Role("region"),
      h.AriaLabel("Subscriptions table"),
      h.Tabindex(0),
      h.Class(classes(factoryStyles.chartScroll)),
    ],
    [
      h.table(
        [h.Class(classes(factoryStyles.chartTable))],
        [
          h.thead(
            [h.Class(classes(factoryStyles.chartHead))],
            [
              h.tr(
                [h.Class(classes(factoryStyles.chartRow))],
                ["Plan", "State", "Cost", "Billed to", "Change or renewal"].map(
                  head
                )
              ),
            ]
          ),
          h.tbody(
            [h.Class(classes(factoryStyles.chartBody))],
            subscriptions.map((entry) => {
              const cost = subscriptionCost(entry);

              return h.tr(
                [h.Key(entry.id), h.Class(classes(factoryStyles.chartRow))],
                [
                  h.th(
                    [h.Scope("row"), h.Class(classes(factoryStyles.chartCell))],
                    [entry.name]
                  ),
                  h.td(
                    [h.Class(classes(factoryStyles.chartCell))],
                    [cue(statusTone(entry.status), entry.status, h)]
                  ),
                  h.td(
                    [h.Class(classes(factoryStyles.chartCell))],
                    [cost === "" ? "–" : cost]
                  ),
                  h.td(
                    [h.Class(classes(factoryStyles.chartCell))],
                    [entry.payer]
                  ),
                  h.td(
                    [h.Class(classes(factoryStyles.chartCell))],
                    [entry.effectiveNote ?? entry.effectiveDate ?? "–"]
                  ),
                ]
              );
            })
          ),
        ]
      ),
    ]
  );
};

const subscriptionsSection = (
  feed: FactoryFeedValue,
  h: HtmlBuilder<AppMessage>
): readonly Html[] => {
  const subscriptions = feed.usage.subscriptions ?? [];

  if (subscriptions.length === 0) {
    return [];
  }

  const current = subscriptions.reduce(
    (sum, entry) => sum + (entry.monthlyGbp ?? 0),
    0
  );

  const after = subscriptions.reduce(
    (sum, entry) => sum + afterMonthly(entry),
    0
  );

  return [
    h.section(
      [h.Class(classes(factoryStyles.section))],
      [
        h.h2([], ["Subscriptions"]),
        h.p(
          [h.Class(classes(factoryStyles.small))],
          [`Current ${pounds(current)}/mo · After changes ${pounds(after)}/mo`]
        ),
        subscriptionTable(subscriptions, h),
      ]
    ),
  ];
};

const paceLine = (
  card: UsageCardValue,
  h: HtmlBuilder<AppMessage>
): Html | null => {
  if (card.paceDelta === null || card.mode === "credit") {
    return null;
  }

  return h.p(
    [h.Class(classes(factoryStyles.small))],
    [
      `${signed(card.paceDelta)} vs pace · `,
      cue(card.tone === "plain" ? "ok" : card.tone, toneWord(card.tone), h),
    ]
  );
};

const windowsDetails = (
  windows: readonly WindowReadingValue[],
  h: HtmlBuilder<AppMessage>
): Html | null =>
  windows.length === 0
    ? null
    : h.details(
        [h.Class(classes(factoryStyles.details))],
        [
          h.summary([], ["Windows"]),
          h.ul(
            [h.Class(classes(factoryStyles.windowsList))],
            windows.map((reading) =>
              h.li(
                [h.Key(reading.label)],
                [
                  `${reading.label} ${
                    reading.usedPct === null ? "–" : percent(reading.usedPct)
                  }`,
                ]
              )
            )
          ),
        ]
      );

const skipLine = (card: UsageCardValue): string | null =>
  card.skip === null
    ? null
    : `Skipped until ${card.skip.untilText} (${card.skip.reason})`;

const updatedText = (generatedAt: string, nowMs: number): string | null =>
  Option.match(DateTime.make(generatedAt), {
    onNone: () => null,
    onSome: (generated) => {
      const minutes = Math.floor(
        Math.max(0, nowMs - DateTime.toEpochMillis(generated)) /
          MILLIS_PER_MINUTE
      );

      const clock = DateTime.formatLocal(generated, {
        hour: "2-digit",
        hourCycle: "h23",
        locale: "en-GB",
        minute: "2-digit",
      });

      return `Updated ${clock} (${minutes} min ago)`;
    },
  });

const updatedLine = (
  generatedAt: string,
  nowMs: Option.Option<number>,
  h: HtmlBuilder<AppMessage>
): Html | null =>
  Option.match(nowMs, {
    onNone: () => null,
    onSome: (measured) => {
      const line = updatedText(generatedAt, measured);

      return line === null
        ? null
        : h.p([h.Class(classes(factoryStyles.small))], [line]);
    },
  });

const usageCard = (
  card: UsageCardValue,
  feed: FactoryFeedValue,
  h: HtmlBuilder<AppMessage>
): Html => {
  const reset = resetLine(card);
  const summary = bigNumber(card);
  const pace = paceLine(card, h);
  const skip = skipLine(card);
  const details = windowsDetails(card.windows, h);
  const subscription = subscriptionLine(card, feed, h);

  return h.li(
    [h.Key(card.plan), h.Class(classes(factoryStyles.card))],
    [
      h.div(
        [h.Class(classes(factoryStyles.cardTop))],
        [
          h.h3(
            [h.AriaLabel(card.name), h.Class(classes(factoryStyles.cardName))],
            [
              h.a(
                [
                  h.AriaLabel(`Open ${card.name} usage page`),
                  h.Class(classes(factoryStyles.cardLink)),
                  h.Href(USAGE_PAGES[card.plan]),
                  h.Rel("noopener"),
                  h.Target("_blank"),
                ],
                [card.name, h.small([h.AriaHidden(true)], [" ↗"])]
              ),
            ]
          ),
          ...(reset === ""
            ? []
            : [h.p([h.Class(classes(factoryStyles.reset))], [reset])]),
        ]
      ),
      ...(subscription === null ? [] : [subscription]),
      h.p(
        [h.Class(classes(factoryStyles.bigValue, toneStyle(card.tone)))],
        [summary]
      ),
      ...(pace === null ? [] : [pace]),
      ...(skip === null
        ? []
        : [h.p([h.Class(classes(factoryStyles.small))], [skip])]),
      ...(card.note === null
        ? []
        : [h.p([h.Class(classes(factoryStyles.small))], [card.note])]),
      h.p(
        [h.Class(classes(factoryStyles.small))],
        [burnLine(card, feed.usage.burn)]
      ),
      ...(details === null ? [] : [details]),
      h.p([h.Class(classes(factoryStyles.loadLine))], [card.loadText]),
      h.p([h.Class(classes(factoryStyles.small))], [card.runnersText]),
    ]
  );
};

const usageCards = (
  feed: FactoryFeedValue,
  h: HtmlBuilder<AppMessage>
): readonly Html[] =>
  feed.usage.cards.length === 0
    ? [h.p([], ["No plans yet."])]
    : [
        h.ul(
          [h.Class(classes(factoryStyles.cards))],
          feed.usage.cards.map((card) => usageCard(card, feed, h))
        ),
      ];

export const usageView = (
  model: AppModel,
  h: HtmlBuilder<AppMessage>
): readonly Html[] =>
  Option.match(model.feed, {
    onNone: () => [
      h.h1([], ["Usage"]),
      h.p([], ["No usage numbers yet."]),
      h.p([], [h.a([h.Href(burnRouter())], ["Where did the tokens go?"])]),
    ],
    onSome: (feed) => {
      const age = updatedLine(feed.generatedAt, model.nowMs, h);

      return [
        h.h1([], ["Usage"]),
        h.p([], [h.a([h.Href(burnRouter())], ["Where did the tokens go?"])]),
        ...(age === null ? [] : [age]),
        h.section(
          [h.Class(classes(factoryStyles.section))],
          usageCards(feed, h)
        ),
        ...subscriptionsSection(feed, h),
      ];
    },
  });
