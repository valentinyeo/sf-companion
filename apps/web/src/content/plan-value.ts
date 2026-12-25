import type { BurnReportValue, BurnRowValue } from "./burn.js";
import type { SubscriptionEntryValue } from "./feed.js";

const USD_PER_GBP = 1.27;

const WINDOW_MS = 30 * 86_400_000;

export interface PlanValue {
  readonly id: string;
  readonly monthlyGbp: number;
  readonly name: string;
  readonly partial: boolean;
  readonly returnMultiple: number | null;
  readonly valueUsd: number | null;
}

export interface ValueVsSpend {
  readonly excludesUnmeasured: boolean;
  readonly plans: readonly PlanValue[];
  readonly returnMultiple: number | null;
  readonly spendGbp: number;
  readonly valueUsd: number;
}

const basePlan = (plan: string): string => plan.split(" (")[0] ?? plan;

const returnOn = (valueUsd: number, spendGbp: number): number =>
  valueUsd / (spendGbp * USD_PER_GBP);

const recentRows = (report: BurnReportValue): readonly BurnRowValue[] => {
  const end = Date.parse(report.generatedAt);

  return report.rows.filter((row) => {
    const hour = Date.parse(row.hour);

    return hour >= end - WINDOW_MS && hour <= end;
  });
};

const pricedUsd = (rows: readonly BurnRowValue[]): number | null =>
  rows.some((row) => row.listCostUsd !== null && row.requests > 0)
    ? rows.reduce((sum, row) => sum + (row.listCostUsd ?? 0), 0)
    : null;

const isPaid = (entry: SubscriptionEntryValue): boolean =>
  entry.status !== "cancelled" &&
  entry.status !== "paused" &&
  (entry.monthlyGbp ?? 0) > 0;

export const valueVsSpend = (
  report: BurnReportValue,
  subscriptions: readonly SubscriptionEntryValue[]
): ValueVsSpend => {
  const rows = recentRows(report);
  const paid = subscriptions.filter(isPaid);

  const plans = paid.map((entry): PlanValue => {
    const planRows = rows.filter((row) => basePlan(row.plan) === entry.plan);
    const valueUsd = pricedUsd(planRows);
    const monthlyGbp = entry.monthlyGbp ?? 0;

    return {
      id: entry.id,
      monthlyGbp,
      name: entry.name,
      partial: planRows.some((row) => row.listCostUsd === null),
      returnMultiple: valueUsd === null ? null : returnOn(valueUsd, monthlyGbp),
      valueUsd,
    };
  });

  const continuing = paid.filter((entry) => entry.status !== "cancelling");

  const continuingIds = new Set(continuing.map((entry) => entry.id));

  const continuingPlans = new Set<string | null>(
    continuing.map((entry) => entry.plan)
  );

  const total =
    pricedUsd(rows.filter((row) => continuingPlans.has(basePlan(row.plan)))) ??
    0;

  const spendGbp = continuing.reduce(
    (sum, entry) => sum + (entry.monthlyGbp ?? 0),
    0
  );

  return {
    excludesUnmeasured: plans.some(
      (plan) => plan.valueUsd === null && continuingIds.has(plan.id)
    ),
    plans: plans.toSorted(
      (left, right) => (right.valueUsd ?? -1) - (left.valueUsd ?? -1)
    ),
    returnMultiple: spendGbp === 0 ? null : returnOn(total, spendGbp),
    spendGbp,
    valueUsd: total,
  };
};
