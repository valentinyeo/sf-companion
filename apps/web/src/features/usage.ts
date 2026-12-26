import * as stylex from "@stylexjs/stylex";
import { DateTime, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";

import type { AppMessage } from "../client/app/message.js";
import type { AppModel } from "../client/app/model.js";
import type {
  FactoryFeedValue,
  SubscriptionEntryValue,
  SubscriptionStatusValue,
  UsageCardValue,
} from "../content/feed.js";
import { valueVsSpend } from "../content/plan-value.js";
import type { PlanValue } from "../content/plan-value.js";
import { classes, cue } from "./cue.js";
import { factoryStyles } from "./factory.stylex.js";
import { burnRouter } from "./route.js";

const MILLIS_PER_MINUTE = 60_000;

const MILLIS_PER_HOUR = 3_600_000;

const COUNTDOWN_LIMIT_MILLIS = 6 * MILLIS_PER_HOUR;

const BEHIND_POINTS = -15;

const FAR_BEHIND_POINTS = -35;

const AHEAD_POINTS = 12;

const URGENCY_FLOOR_HOURS = 12;

const UNKNOWN_RESET_HOURS = 168;

type PaceTone = "bad" | "hot" | "ok" | "warm";

interface PoolRow {
  readonly clock: number | null;
  readonly hours: number | null;
  readonly name: string;
  readonly plan: UsageCardValue["plan"];
  readonly resetFallback: string;
  readonly tag: string | null;
  readonly used: number;
}

interface PacedPool extends PoolRow {
  readonly clock: number;
}

interface BalanceRow {
  readonly name: string;
  readonly plan: UsageCardValue["plan"];
  readonly reading: string;
}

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

const percent = (value: number): string => `${value.toFixed(0)}%`;

const dollars = (value: number): string =>
  `${value < 0 ? "-" : ""}$${Math.abs(value).toFixed(2)}`;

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

const afterMonthly = (entry: SubscriptionEntryValue): number =>
  entry.nextMonthlyGbp ??
  (entry.status === "cancelling" || entry.status === "cancelled"
    ? 0
    : (entry.monthlyGbp ?? 0));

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

const wholeDollars = (value: number): string =>
  `$${new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(value)}`;

const multiple = (value: number): string => `${value.toFixed(1)}x`;

const planValueText = (plan: PlanValue): string =>
  plan.valueUsd === null
    ? "unmeasured"
    : `${wholeDollars(plan.valueUsd)}${plan.partial ? "+" : ""}`;

const planValueRow = (plan: PlanValue, h: HtmlBuilder<AppMessage>): Html => {
  const cell = (content: Html | string): Html =>
    h.td(
      [
        h.Class(
          classes(factoryStyles.chartCell, factoryStyles.chartCellCompact)
        ),
      ],
      [content]
    );

  return h.tr(
    [h.Key(plan.id), h.Class(classes(factoryStyles.chartRow))],
    [
      h.th(
        [
          h.Scope("row"),
          h.Class(
            classes(factoryStyles.chartCell, factoryStyles.chartCellCompact)
          ),
        ],
        [plan.name]
      ),
      cell(`${pounds(plan.monthlyGbp)}/mo`),
      cell(planValueText(plan)),
      cell(
        plan.returnMultiple === null
          ? "–"
          : cue(
              plan.returnMultiple >= 1 ? "ok" : "warm",
              multiple(plan.returnMultiple),
              h
            )
      ),
    ]
  );
};

const valueSection = (
  feed: FactoryFeedValue,
  h: HtmlBuilder<AppMessage>
): readonly Html[] => {
  const { report, subscriptions } = feed.usage;

  if (report === undefined || subscriptions === undefined) {
    return [];
  }

  const value = valueVsSpend(report, subscriptions);

  if (value.plans.length === 0) {
    return [];
  }

  const unmeasured = value.excludesUnmeasured
    ? " · excludes unmeasured plans"
    : "";

  return [
    h.section(
      [h.Class(classes(factoryStyles.poolSection))],
      [
        h.h2(
          [h.Class(classes(factoryStyles.poolHeading))],
          ["Value vs spend (30d)"]
        ),
        ...(value.returnMultiple === null
          ? []
          : [
              h.p(
                [h.Class(classes(factoryStyles.small))],
                [
                  `${wholeDollars(value.valueUsd)} measured API value from ${pounds(value.spendGbp)}/mo paid (${multiple(value.returnMultiple)})${unmeasured}`,
                ]
              ),
            ]),
        h.table(
          [
            h.AriaLabel("Value vs spend table"),
            h.Class(
              classes(factoryStyles.chartTable, factoryStyles.chartTableCompact)
            ),
          ],
          [
            h.thead(
              [h.Class(classes(factoryStyles.chartHead))],
              [
                h.tr(
                  [h.Class(classes(factoryStyles.chartRow))],
                  ["Plan", "Paid", "30d API value", "Return"].map((label) =>
                    h.th(
                      [
                        h.Scope("col"),
                        h.Class(
                          classes(
                            factoryStyles.chartCell,
                            factoryStyles.chartCellCompact
                          )
                        ),
                      ],
                      [label]
                    )
                  )
                ),
              ]
            ),
            h.tbody(
              [h.Class(classes(factoryStyles.chartBody))],
              value.plans.map((plan) => planValueRow(plan, h))
            ),
          ]
        ),
      ]
    ),
  ];
};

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

const isPaced = (row: PoolRow): row is PacedPool => row.clock !== null;

const paceTone = (row: PoolRow): PaceTone => {
  if (row.clock === null) {
    return "ok";
  }

  const delta = row.used - row.clock;

  if (delta <= FAR_BEHIND_POINTS) {
    return "bad";
  }

  if (delta <= BEHIND_POINTS) {
    return "warm";
  }

  return delta >= AHEAD_POINTS ? "hot" : "ok";
};

const isBehind = (row: PoolRow): boolean => {
  const tone = paceTone(row);

  return tone === "bad" || tone === "warm";
};

const urgency = (row: PacedPool): number =>
  (row.clock - row.used) /
  Math.max(URGENCY_FLOOR_HOURS, row.hours ?? UNKNOWN_RESET_HOURS);

const elapsedHours = (
  generatedAt: string,
  nowMs: Option.Option<number>
): number =>
  Option.match(Option.all([DateTime.make(generatedAt), nowMs]), {
    onNone: () => 0,
    onSome: ([generated, measured]) => {
      const elapsed = measured - DateTime.toEpochMillis(generated);

      return elapsed >= 0 && elapsed <= COUNTDOWN_LIMIT_MILLIS
        ? elapsed / MILLIS_PER_HOUR
        : 0;
    },
  });

const countDown = (row: PoolRow, elapsed: number): PoolRow => ({
  ...row,
  hours: row.hours === null ? null : Math.max(0, row.hours - elapsed),
});

const timeLeft = (hours: number): string => {
  if (hours <= 0) {
    return "resetting";
  }

  if (hours < 1) {
    return `${Math.max(1, Math.round(hours * 60))}m left`;
  }

  if (hours < 10) {
    return `${hours.toFixed(1)}h left`;
  }

  return hours < 48
    ? `${hours.toFixed(0)}h left`
    : `${(hours / 24).toFixed(0)}d left`;
};

const windowRows = (
  card: UsageCardValue,
  label: string,
  name: string
): readonly PoolRow[] => {
  const reading = card.windows.find((entry) => entry.label === label);

  if (reading === undefined || reading.usedPct === null) {
    return [];
  }

  return [
    {
      clock: reading.elapsedPct ?? null,
      hours: reading.remainingHours ?? null,
      name,
      plan: card.plan,
      resetFallback: "",
      tag: null,
      used: reading.usedPct,
    },
  ];
};

const fiveHourRows = (card: UsageCardValue): readonly PoolRow[] => {
  if (card.plan !== "antigravity") {
    return windowRows(card, "5h", card.name);
  }

  const claudeGpt = windowRows(card, "claude/gpt 5h", "Google Claude/GPT");

  if (claudeGpt.length === 0) {
    return windowRows(card, "gemini 5h", card.name);
  }

  return [...windowRows(card, "gemini 5h", "Google Gemini"), ...claudeGpt];
};

const cardClock = (card: UsageCardValue, used: number): number | null => {
  const derived =
    card.paceDelta === null
      ? null
      : Math.min(100, Math.max(0, used - card.paceDelta));

  return card.elapsedPct ?? derived;
};

const cycleTag = (card: UsageCardValue): string | null =>
  card.plan === "claude" && fiveHourRows(card).length === 0
    ? "no 5h cap"
    : null;

const mainRows = (card: UsageCardValue): readonly PoolRow[] => {
  if (card.mode !== "percent" || card.usedPct === null) {
    return [];
  }

  if (card.plan === "antigravity") {
    const gemini = windowRows(card, "gemini week", "Google Gemini");
    const claudeGpt = windowRows(card, "claude/gpt week", "Google Claude/GPT");

    if (gemini.length > 0 && claudeGpt.length > 0) {
      return [...gemini, ...claudeGpt];
    }
  }

  return [
    {
      clock: cardClock(card, card.usedPct),
      hours: card.remainingHours ?? null,
      name: card.name,
      plan: card.plan,
      resetFallback: card.resetsText ?? "",
      tag: cycleTag(card),
      used: card.usedPct,
    },
  ];
};

const balanceReading = (card: UsageCardValue): string => {
  if (card.mode === "credit" && card.creditUsd !== null) {
    const estimate = card.creditSubLabel === "estimate" ? " (estimate)" : "";

    return `${dollars(card.creditUsd)} left${estimate}`;
  }

  return card.note ?? (card.loadText === "idle" ? "idle" : "no reading");
};

const balanceRows = (card: UsageCardValue): readonly BalanceRow[] =>
  mainRows(card).length > 0
    ? []
    : [{ name: card.name, plan: card.plan, reading: balanceReading(card) }];

const soonestFirst = (rows: readonly PoolRow[]): readonly PoolRow[] =>
  rows.toSorted(
    (left, right) =>
      (left.hours ?? Number.MAX_SAFE_INTEGER) -
      (right.hours ?? Number.MAX_SAFE_INTEGER)
  );

const providerLink = (
  name: string,
  plan: UsageCardValue["plan"],
  h: HtmlBuilder<AppMessage>
): Html =>
  h.a(
    [
      h.AriaLabel(`Open ${name} usage page`),
      h.Class(classes(factoryStyles.providerLink)),
      h.Href(USAGE_PAGES[plan]),
      h.Rel("noopener"),
      h.Target("_blank"),
    ],
    [name, h.small([h.AriaHidden(true)], [" ↗"])]
  );

const placedBar = (
  placed: ReturnType<typeof stylex.props>,
  h: HtmlBuilder<AppMessage>
): Html =>
  h.div([
    h.Class(placed.className ?? ""),
    h.Style(
      Object.fromEntries(
        Object.entries(placed.style ?? {}).map(([key, value]) => [
          key,
          String(value),
        ])
      )
    ),
  ]);

const fillStyles = {
  bad: factoryStyles.fillBad,
  hot: factoryStyles.fillHot,
  ok: factoryStyles.fillOk,
  warm: factoryStyles.fillWarm,
};

const cueStyles = {
  bad: factoryStyles.cueBad,
  hot: factoryStyles.cueHot,
  ok: factoryStyles.cueOk,
  warm: factoryStyles.cueWarm,
};

const pacingBar = (row: PoolRow, h: HtmlBuilder<AppMessage>): Html => {
  const tone = paceTone(row);
  const burned = `${row.name} ${percent(row.used)} burned`;

  return h.div(
    [
      h.AriaLabel(
        row.clock === null
          ? burned
          : `${burned} of ${percent(row.clock)} elapsed`
      ),
      h.Class(classes(factoryStyles.paceTrack)),
      h.Role("img"),
    ],
    [
      placedBar(
        stylex.props(
          factoryStyles.paceSegment,
          fillStyles[tone],
          factoryStyles.span(0, row.used)
        ),
        h
      ),
      ...(row.clock !== null && isBehind(row)
        ? [
            placedBar(
              stylex.props(
                factoryStyles.paceSegment,
                tone === "bad" ? factoryStyles.lagBad : factoryStyles.lagWarm,
                factoryStyles.span(row.used, row.clock - row.used)
              ),
              h
            ),
          ]
        : []),
      ...(row.clock === null
        ? []
        : [
            placedBar(
              stylex.props(
                factoryStyles.paceNeedle,
                factoryStyles.needleAt(row.clock)
              ),
              h
            ),
          ]),
    ]
  );
};

const planMonthlyCosts = (
  feed: FactoryFeedValue
): ReadonlyMap<string, number> => {
  const costs = new Map<string, number>();

  for (const entry of feed.usage.subscriptions ?? []) {
    if (
      entry.status === "cancelled" ||
      entry.plan === null ||
      entry.monthlyGbp === null
    ) {
      continue;
    }

    costs.set(entry.plan, (costs.get(entry.plan) ?? 0) + entry.monthlyGbp);
  }

  return costs;
};

const shortCost = (
  plan: UsageCardValue["plan"],
  costs: ReadonlyMap<string, number>
): string => {
  const gbp = costs.get(plan);

  return gbp === undefined ? "–" : `£${Math.round(gbp)}/mo`;
};

const poolRow = (
  row: PoolRow,
  costs: ReadonlyMap<string, number>,
  h: HtmlBuilder<AppMessage>
): Html => {
  const toneStyle = cueStyles[paceTone(row)];
  const left = row.hours === null ? row.resetFallback : timeLeft(row.hours);

  return h.li(
    [
      h.Key(row.name),
      h.Class(classes(factoryStyles.poolGrid, factoryStyles.poolRow)),
    ],
    [
      h.span(
        [h.Class(classes(factoryStyles.poolName))],
        [
          providerLink(row.name, row.plan, h),
          ...(row.tag === null
            ? []
            : [
                " ",
                h.small([h.Class(classes(factoryStyles.poolTag))], [row.tag]),
              ]),
        ]
      ),
      h.span(
        [h.Class(classes(factoryStyles.poolCost))],
        [shortCost(row.plan, costs)]
      ),
      pacingBar(row, h),
      h.span(
        [h.Class(classes(factoryStyles.poolPercent, toneStyle))],
        [percent(row.used)]
      ),
      h.span([h.Class(classes(factoryStyles.poolTail))], [left]),
    ]
  );
};

const balanceRow = (row: BalanceRow, h: HtmlBuilder<AppMessage>): Html =>
  h.li(
    [h.Key(row.name), h.Class(classes(factoryStyles.balanceRow))],
    [
      h.span(
        [h.Class(classes(factoryStyles.poolName))],
        [providerLink(row.name, row.plan, h)]
      ),
      h.span([h.Class(classes(factoryStyles.balance))], [row.reading]),
    ]
  );

const poolLabels = (h: HtmlBuilder<AppMessage>): readonly Html[] => [
  h.span(
    [h.Class(classes(factoryStyles.poolLabel, factoryStyles.poolLabelEnd))],
    ["Cost"]
  ),
  h.span([h.Class(classes(factoryStyles.poolLabel))], ["Burn vs time"]),
  ...["Used", "Resets in"].map((label) =>
    h.span(
      [h.Class(classes(factoryStyles.poolLabel, factoryStyles.poolLabelEnd))],
      [label]
    )
  ),
];

const poolSection = (
  title: string,
  pools: readonly PoolRow[],
  balances: readonly BalanceRow[],
  costs: ReadonlyMap<string, number>,
  h: HtmlBuilder<AppMessage>
): readonly Html[] =>
  pools.length + balances.length === 0
    ? []
    : [
        h.section(
          [h.Class(classes(factoryStyles.poolSection))],
          [
            h.div(
              [
                h.Class(
                  classes(factoryStyles.poolGrid, factoryStyles.poolHead)
                ),
              ],
              [
                h.h2([h.Class(classes(factoryStyles.poolHeading))], [title]),
                ...(pools.length === 0 ? [] : poolLabels(h)),
              ]
            ),
            h.ul(
              [h.Class(classes(factoryStyles.poolList))],
              [
                ...pools.map((row) => poolRow(row, costs, h)),
                ...balances.map((row) => balanceRow(row, h)),
              ]
            ),
          ]
        ),
      ];

const verdictTone = (behind: number, score: number): PaceTone => {
  if (behind === 0) {
    return "ok";
  }

  return score < 50 ? "bad" : "warm";
};

const burnTarget = (row: PoolRow): string => {
  const detail = [
    row.hours === null ? "" : timeLeft(row.hours),
    row.tag === "no 5h cap" ? row.tag : "",
  ]
    .filter((part) => part !== "")
    .join(", ");

  return detail === "" ? row.name : `${row.name} (${detail})`;
};

const coachLines = (
  rows: readonly PoolRow[],
  h: HtmlBuilder<AppMessage>
): readonly Html[] => {
  const paced = rows.filter(isPaced);

  if (paced.length === 0) {
    return [];
  }

  const ratios = paced.reduce(
    (sum, row) => sum + Math.min(1.1, row.used / Math.max(1, row.clock)),
    0
  );

  const score = (ratios / paced.length) * 100;

  const behind = paced
    .filter(isBehind)
    .toSorted((left, right) => urgency(right) - urgency(left));

  const target = `(${percent(score)} of target)`;

  const verdict =
    behind.length === 0
      ? `All plans on pace ${target}`
      : `${behind.length} of ${paced.length} plans behind pace ${target}`;

  const next = behind.slice(0, 2);

  return [
    h.p(
      [
        h.Class(
          classes(
            factoryStyles.verdict,
            cueStyles[verdictTone(behind.length, score)]
          )
        ),
      ],
      [verdict]
    ),
    h.p(
      [h.Class(classes(factoryStyles.coachLine))],
      next.length === 0
        ? ["Every pool is on track to finish near 100%."]
        : [
            h.strong(
              [h.Class(classes(factoryStyles.coachLead))],
              ["Burn next:"]
            ),
            ` ${next.map(burnTarget).join(" and ")}.`,
          ]
    ),
  ];
};

const activeUsageCards = (
  feed: FactoryFeedValue
): readonly UsageCardValue[] => {
  const subscriptions = feed.usage.subscriptions ?? [];

  const live = new Set(
    subscriptions
      .filter(
        (entry) =>
          entry.status !== "cancelled" &&
          entry.status !== "paused" &&
          entry.plan !== null
      )
      .map((entry) => entry.plan)
  );

  const retired = new Set(
    subscriptions
      .filter(
        (entry) =>
          (entry.status === "cancelled" || entry.status === "paused") &&
          entry.plan !== null &&
          !live.has(entry.plan)
      )
      .map((entry) => entry.plan)
  );

  return feed.usage.cards.filter((card) => !retired.has(card.plan));
};

const usageCoach = (
  feed: FactoryFeedValue,
  elapsed: number,
  h: HtmlBuilder<AppMessage>
): readonly Html[] => {
  const cards = activeUsageCards(feed);

  if (cards.length === 0) {
    return [
      h.section(
        [h.Class(classes(factoryStyles.section))],
        [h.p([], ["No plans yet."])]
      ),
    ];
  }

  const weekly = soonestFirst(
    cards.filter((card) => card.primaryWindow === "week").flatMap(mainRows)
  ).map((row) => countDown(row, elapsed));

  const monthly = soonestFirst(
    cards.filter((card) => card.primaryWindow === "month").flatMap(mainRows)
  ).map((row) => countDown(row, elapsed));

  const balances = cards.flatMap(balanceRows);
  const costs = planMonthlyCosts(feed);

  return [
    ...coachLines([...weekly, ...monthly], h),
    ...poolSection(
      "Weekly",
      weekly,
      monthly.length === 0 ? balances : [],
      costs,
      h
    ),
    ...poolSection(
      "Monthly",
      monthly,
      monthly.length > 0 ? balances : [],
      costs,
      h
    ),
    ...poolSection(
      "5h windows",
      soonestFirst(cards.flatMap(fiveHourRows)).map((row) =>
        countDown(row, elapsed)
      ),
      [],
      costs,
      h
    ),
  ];
};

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
        ...usageCoach(feed, elapsedHours(feed.generatedAt, model.nowMs), h),
        ...valueSection(feed, h),
        ...subscriptionsSection(feed, h),
      ];
    },
  });
