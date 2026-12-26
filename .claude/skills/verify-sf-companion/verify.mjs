#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream } from "node:fs";
import {
  copyFile,
  cp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const positional = args.filter((value) => !value.startsWith("--"));
const [site, playwrightModule] = positional;
const live = args.includes("--live");
const journeysArgument = args.find((value) => value.startsWith("--journeys="));
const journeys =
  journeysArgument === undefined
    ? []
    : journeysArgument.slice("--journeys=".length).split(",").filter(Boolean);
const selected = new Set(journeys);
const allJourneys = selected.size === 0;
const routeSource = await readFile(
  join(site, "apps/web/src/features/route.ts"),
  "utf8"
).catch(() => "");
const declaredRoutes =
  routeSource === ""
    ? null
    : new Set(
        [...routeSource.matchAll(/^ {2}([A-Z][A-Za-z0-9]*):/gmu)].map(
          (match) => match[1]
        )
      );
const journeyRoutes = {
  "burn-drilldown": "Burn",
  "burn-ranges": "Burn",
  "burn-missing": "Burn",
  "chats-age": "Chats",
  "chats-empty": "Chats",
  "chats-entry": "Chats",
  "chats-not-connected": "Chats",
  "chats-rows": "Chats",
  "usage-burn": "Usage",
  "usage-cards": "Usage",
  "usage-details": "Usage",
  "usage-empty": "Usage",
  "usage-entry": "Usage",
  "usage-updated": "Usage",
};
const itemSource = await readFile(
  join(site, "apps/web/src/content/item.ts"),
  "utf8"
).catch(() => "");
const sectionLiterals = itemSource.match(
  /export const Section = Schema\.Literals\(\[([^\]]*)\]\)/u
);
const hubSections =
  sectionLiterals === null
    ? ["explorations", "reports"]
    : [...sectionLiterals[1].matchAll(/"([a-z0-9-]+)"/gu)].map(
        (match) => match[1]
      );
const projectFilter = itemSource.includes("export const itemsForProject");
const journeySections = {
  "wireframes-index": "wireframes",
  "wireframes-index-empty": "wireframes",
  "wireframes-index-trailing-slash": "wireframes",
  "wireframes-item": "wireframes",
  "wireframes-scope": "wireframes",
};
const absentJourneys = new Map([
  ...Object.entries(journeyRoutes)
    .filter(
      ([journey, route]) =>
        (allJourneys || selected.has(journey)) &&
        declaredRoutes !== null &&
        !declaredRoutes.has(route)
    )
    .map(([journey, route]) => [
      journey,
      `apps/web/src/features/route.ts declares no ${route} route on this revision, so there is no page to drive.`,
    ]),
  ...Object.entries(journeySections)
    .filter(
      ([journey, section]) =>
        (allJourneys || selected.has(journey)) && !hubSections.includes(section)
    )
    .map(([journey, section]) => [
      journey,
      `apps/web/src/content/item.ts declares no ${section} section on this revision, so there is no index to drive.`,
    ]),
  ...((allJourneys || selected.has("home-project-filter")) && !projectFilter
    ? [
        [
          "home-project-filter",
          "apps/web/src/content/item.ts has no project filter on this revision, so there is no filter to drive.",
        ],
      ]
    : []),
]);
const wants = (journey) =>
  (allJourneys || selected.has(journey)) && !absentJourneys.has(journey);
const usagePage = declaredRoutes === null || declaredRoutes.has("Usage");
const shareToken = "verify-share-token";
process.env.SF_SHARE_TOKEN = shareToken;
const seededFactoryJourneys = [
  "burn-drilldown",
  "burn-ranges",
  "burn-missing",
  "chats-entry",
  "chats-rows",
  "chats-age",
  "factory-entry",
  "factory-layout",
  "factory-timestamp",
  "usage-entry",
  "usage-updated",
  "usage-cards",
  "usage-burn",
  "usage-details",
  "kpi-tiles",
  "kpi-windows",
  "kpi-details",
  "shipping-chart",
  "shipping-source",
  "shipping-omission",
];
const seededHubJourneys = [
  "explorations-index",
  "explorations-index-trailing-slash",
  "explorations-item",
  "explorations-scope",
  "home-links",
  "home-project-filter",
  "home-sections",
  "reports-index",
  "reports-index-trailing-slash",
  "reports-item",
  "reports-scope",
  "wireframes-index",
  "wireframes-index-trailing-slash",
  "wireframes-item",
  "wireframes-scope",
  "items-serve",
  "items-head",
  "items-missing",
  "items-invalid",
  "items-invalid-slug",
];
const shareJourneys = [
  "share-publish",
  "share-delete",
  "share-auth",
  "share-validate",
];
const seededJourneys = [
  ...seededFactoryJourneys,
  ...seededHubJourneys,
  ...shareJourneys,
];
const sparseJourneys = [
  "chats-not-connected",
  "shipping-missing",
  "kpi-unavailable",
  "usage-no-plans",
];
const runSeeded = seededJourneys.some(wants);
const runEmpty = [
  "chats-empty",
  "factory-empty",
  "usage-empty",
  "home-empty",
  "reports-index-empty",
  "explorations-index-empty",
  "wireframes-index-empty",
  "not-found",
].some(wants);
const runSparse = sparseJourneys.some(wants);
const runWindows = ["usage-burn", "kpi-windows"].some(wants);
const runShare = shareJourneys.some(wants);
const untraced = JSON.parse(
  await readFile(
    fileURLToPath(new URL("./untraced.json", import.meta.url)),
    "utf8"
  )
);
const untracedJourneys = new Set(Object.keys(untraced));
const cliJourneys = ["verifier-selection"];
const runCli = cliJourneys.some(wants);
const runLive = wants("access-anonymous");
const actionlessJourneys = new Set(["access-anonymous"]);
const expectedNotFound = "/no-such-page";
let expectingMissingPage = false;
const exportTime = "Numbers from 2026-11-15 00:41 UTC";
const feedGeneratedAt = "2026-11-15T00:41:07Z";
const usageLinks = [
  ["Claude Code", "https://claude.ai/new#settings/usage"],
  ["Codex", "https://chatgpt.com/settings/usage?tab=overview"],
  ["Google Gemini", "https://antigravity.google/"],
  ["Google Claude/GPT", "https://antigravity.google/"],
  ["OpenCode", "https://opencode.ai/console/wrk_01KF5VZPS53BNVE2RR9QAYJSB4/go"],
  [
    "Vercel Token Pass",
    "https://vercel.com/hypertaskai/~/ai-gateway/token-pass",
  ],
  ["OpenRouter", "https://openrouter.ai/settings/credits"],
  ["CommandCode", "https://commandcode.ai/"],
];
const shippingCostWindow = "2026-11-15 00:00 UTC to 2026-11-16 00:00 UTC";
const shippingUnavailable =
  "Daily shipping data unavailable. This feed predates the daily collector.";
const kpiUnavailableNotes = [
  "Cost per delivered ticket unavailable. Dated deliveries are blocked by HYCI-9390. Not a measured zero.",
  "Escapes unavailable. The exporter login cannot read all three boards. Not a measured zero.",
];
const { chromium, request } = await import(
  pathToFileURL(playwrightModule).href
);
const proof = process.env.PROOF_DIR;
const fixture = fileURLToPath(new URL("./fixture.json", import.meta.url));
const fixtureHub = fileURLToPath(new URL("./fixture-hub", import.meta.url));
const fixtureChats = fileURLToPath(
  new URL("./fixture-chats.json", import.meta.url)
);
const result = {
  skipped: [...absentJourneys.entries()].map(([journey, reason]) => ({
    journey,
    reason,
  })),
  status: "running",
  cases: [],
  live: "skipped",
  journeys: allJourneys ? "all" : [...selected].sort(),
};
const children = new Set();
let journeyIds = [];

function traceIndex() {
  const journeys = {};
  for (const entry of result.cases) {
    if (entry.trace === undefined) continue;
    for (const action of entry.actions) {
      if (action.journey === null) continue;
      journeys[action.journey] ??= [];
      if (!journeys[action.journey].includes(entry.trace)) {
        journeys[action.journey].push(entry.trace);
      }
    }
  }
  const expected = (
    allJourneys ? journeyIds : journeyIds.filter((id) => selected.has(id))
  ).filter((id) => journeys[id] === undefined);
  const excused = expected
    .filter((id) => untracedJourneys.has(id))
    .map((id) => ({ journey: id, reason: untraced[id] }));
  return {
    status: result.status,
    revision: result.revision,
    journeys,
    untraced: excused,
  };
}

async function featureJourneyIds() {
  const directory = fileURLToPath(new URL("./features/", import.meta.url));
  const names = (await readdir(directory)).filter((name) =>
    name.endsWith(".md")
  );
  const ids = new Set();
  for (const name of names) {
    const text = await readFile(join(directory, name), "utf8");
    for (const [, id] of text.matchAll(/^- `([a-z0-9][a-z0-9-]*)`/gmu)) {
      ids.add(id);
    }
  }
  return [...ids].sort();
}

async function assertFeatureGates(ids) {
  const source = await readFile(fileURLToPath(import.meta.url), "utf8");
  const gated = new Set(
    [...source.matchAll(/wants\("([a-z0-9][a-z0-9-]*)"\)/gu)].map(
      (match) => match[1]
    )
  );
  const ungated = ids.filter((id) => !gated.has(id));
  assert.deepEqual(
    ungated,
    [],
    `Feature ids with no wants() gate in verify.mjs: ${ungated.join(", ")}`
  );
}

function assertJourneysRecorded(ids) {
  const recorded = new Set(
    result.cases
      .flatMap((entry) => entry.actions.map((action) => action.journey))
      .filter((journey) => journey !== null)
  );
  const expected = (
    allJourneys ? ids : ids.filter((id) => selected.has(id))
  ).filter((id) => !(actionlessJourneys.has(id) || absentJourneys.has(id)));
  const missing = expected.filter((id) => !recorded.has(id));
  assert.deepEqual(
    missing,
    [],
    `Journeys requested but never driven: ${missing.join(", ")}`
  );
}

function start(args, logName) {
  const log = createWriteStream(join(proof, logName));
  const child = spawn("pnpm", args, {
    cwd: site,
    detached: true,
    env: {
      ...process.env,
      NO_COLOR: "1",
      PORTLESS: "0",
      SF_SHARE_TOKEN: shareToken,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.add(child);
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  child.done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  child.done.catch(() => {});
  return child;
}

async function stop(child) {
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
  const force = setTimeout(() => {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch (error) {
      if (error.code !== "ESRCH") console.error(error);
    }
  }, 5000);
  try {
    await child.done;
  } finally {
    clearTimeout(force);
    children.delete(child);
  }
}

function chatsSnapshot(raw, notConnected = false) {
  const snapshot = JSON.parse(raw);
  const collectedAt = new Date(Date.now() - 3 * 60_000)
    .toISOString()
    .replace(/\.\d{3}Z$/u, "Z");
  snapshot.generatedAt = collectedAt;
  for (const line of snapshot.servers) {
    line.collectedAt = collectedAt;
    if (notConnected && line.server === "inne Hetzner") {
      line.state = "not-connected";
      line.collectedAt = null;
    }
  }
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}

function sparseFeed(raw) {
  const feed = JSON.parse(raw);
  feed.usage.cards = [];
  delete feed.usage.subscriptions;
  delete feed.kpis.shipping;
  return `${JSON.stringify(feed, null, 2)}\n`;
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function ready(child, url) {
  let timer;
  let onData;
  try {
    await new Promise((resolve, reject) => {
      let output = "";
      timer = setTimeout(
        () => reject(new Error(`Vite readiness timeout at ${url}`)),
        60000
      );
      onData = (data) => {
        output += data.toString();
        if (output.includes(url)) resolve();
      };
      child.stdout.on("data", onData);
      child.done.then(
        ({ code }) =>
          reject(new Error(`Vite exited before readiness: ${code}`)),
        reject
      );
    });
  } finally {
    clearTimeout(timer);
    child.stdout.off("data", onData);
  }
}

async function drive(browser, state, width, colorScheme, baseURL) {
  const id = `${state}-${width}-${colorScheme}`;
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height: width === 390 ? 844 : 900 },
    colorScheme,
  });
  const trace = `${id}.trace.zip`;
  await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(120000);
  const entry = { id, status: "running", actions: [], errors: [], trace };
  result.cases.push(entry);
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (expectingMissingPage && message.text().includes("404")) return;
    entry.errors.push(message.text());
  });
  page.on("pageerror", (error) => entry.errors.push(error.message));
  page.on("response", (response) => {
    if (!response.url().startsWith(baseURL) || response.status() < 400) return;
    const path = new URL(response.url()).pathname;
    const expected = response.status() === 404 && path === expectedNotFound;
    if (!expected) {
      entry.errors.push(`HTTP ${response.status()} ${response.url()}`);
    }
  });
  const widget = (name) =>
    page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
  const homeSection = (name) =>
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
  const poolRow = (section, name) =>
    homeSection(section)
      .getByRole("listitem")
      .filter({
        has: page.getByRole("link", {
          name: `Open ${name} usage page`,
          exact: true,
        }),
      });
  const poolNames = (section) =>
    homeSection(section)
      .getByRole("listitem")
      .getByRole("link")
      .allInnerTexts();
  async function assertPoolLabels(section) {
    for (const label of [
      "Cost",
      "Burn vs time (| = now)",
      "Used",
      "Resets in",
    ]) {
      assert.equal(
        await homeSection(section)
          .getByText(label, { exact: true })
          .isVisible(),
        width > 640,
        `${id}: the ${section} label ${label} has the wrong visibility`
      );
    }
    assert.doesNotMatch(
      await homeSection(section).innerText(),
      /\/ \d+%|%\/h/u,
      `${id}: ${section} still shows a clock percent or an hourly rate`
    );
  }
  async function awaitCount(locator, expected) {
    const deadline = Date.now() + 5000;
    let count = await locator.count();
    while (count !== expected && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      count = await locator.count();
    }
    assert.equal(
      count,
      expected,
      `${id}: expected ${expected} matches, saw ${count}`
    );
  }
  async function record(action, journey = null) {
    const dimensions = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
    entry.actions.push({ action, dimensions, journey, url: page.url() });
    assert.ok(
      dimensions.scroll <= dimensions.viewport,
      `${id}: horizontal overflow after ${action}`
    );
  }
  try {
    const response = await page.goto("/factory", { waitUntil: "networkidle" });
    assert.equal(response.status(), 200);
    await page.getByRole("heading", { name: "Factory", exact: true }).waitFor();
    await page
      .getByRole("link", { name: "Software Factory Companion", exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(
        () => matchMedia("(prefers-color-scheme: dark)").matches
      ),
      colorScheme === "dark"
    );
    await record("doctor: load /factory and confirm app identity");
    if (wants("factory-layout")) {
      await record(
        "factory: layout fits this viewport width and color scheme",
        "factory-layout"
      );
    }
    if (wants("factory-entry")) {
      await page
        .getByRole("link", { name: "Software Factory Companion", exact: true })
        .click();
      await page
        .getByRole("heading", {
          name: "Software Factory Companion",
          exact: true,
        })
        .waitFor();
      await homeSection("Factory")
        .getByRole("link", { name: "Open", exact: true })
        .click();
      await page
        .getByRole("heading", { name: "Factory", exact: true })
        .waitFor();
      await page
        .getByRole("link", { name: "Software Factory Companion", exact: true })
        .click();
      await page
        .getByRole("heading", {
          name: "Software Factory Companion",
          exact: true,
        })
        .waitFor();
      await page
        .getByRole("navigation", { name: "Primary navigation" })
        .getByRole("link", { name: "Factory", exact: true })
        .click();
      await page
        .getByRole("heading", { name: "Factory", exact: true })
        .waitFor();
      await record(
        "navigate home, open Factory from the Home section, then choose Factory in primary navigation",
        "factory-entry"
      );
    }
    if (state === "seeded") {
      if (wants("usage-entry")) {
        const direct = await page.goto("/usage", { waitUntil: "networkidle" });
        assert.equal(direct.status(), 200, `${id}: /usage status`);
        await page
          .getByRole("heading", { name: "Usage", exact: true })
          .waitFor();
        await page
          .getByRole("link", {
            name: "Software Factory Companion",
            exact: true,
          })
          .waitFor();
        await page.goto("/", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", {
            name: "Software Factory Companion",
            exact: true,
          })
          .waitFor();
        await page
          .getByRole("navigation", { name: "Primary navigation" })
          .getByRole("link", { name: "Usage", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Usage", exact: true })
          .waitFor();
        await page.goto("/", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", {
            name: "Software Factory Companion",
            exact: true,
          })
          .waitFor();
        await homeSection("Usage")
          .getByRole("link", { name: "Open", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Usage", exact: true })
          .waitFor();
        await page.goto("/factory", { waitUntil: "networkidle" });
        await page
          .getByRole("main")
          .getByRole("link", { name: "Usage", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Usage", exact: true })
          .waitFor();
        await record(
          "usage: /usage answers directly, and primary navigation, the Home section, and the Factory link all reach it",
          "usage-entry"
        );
      }
      if (wants("chats-entry")) {
        const direct = await page.goto("/chats", { waitUntil: "networkidle" });
        assert.equal(direct.status(), 200, `${id}: /chats status`);
        await page
          .getByRole("heading", { name: "Chats", exact: true })
          .waitFor();
        await page
          .getByRole("link", {
            name: "Software Factory Companion",
            exact: true,
          })
          .waitFor();
        await page.goto("/", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", {
            name: "Software Factory Companion",
            exact: true,
          })
          .waitFor();
        await homeSection("Chats")
          .getByRole("link", { name: "Open", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Chats", exact: true })
          .waitFor();
        await page
          .getByRole("link", {
            name: "Software Factory Companion",
            exact: true,
          })
          .click();
        await page
          .getByRole("heading", {
            name: "Software Factory Companion",
            exact: true,
          })
          .waitFor();
        await page
          .getByRole("navigation", { name: "Primary navigation" })
          .getByRole("link", { name: "Chats", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Chats", exact: true })
          .waitFor();
        await record(
          "load /chats directly, then open Chats from the Home section and from primary navigation",
          "chats-entry"
        );
      }
      if (wants("chats-rows")) {
        await page.goto("/chats", { waitUntil: "networkidle" });
        const sectionOf = (name) =>
          page.locator("section").filter({
            has: page.getByRole("heading", { name, exact: true }),
          });
        const contabo = sectionOf("Contabo");
        await contabo.getByText("53 live chats", { exact: true }).waitFor();
        const contaboTable = contabo.getByRole("region", {
          name: "Live chats",
        });
        assert.equal(
          await contaboTable.getByRole("row").count(),
          54,
          `${id}: Contabo row count`
        );
        const firstRow = contaboTable.getByRole("row").filter({
          has: page.getByRole("rowheader", { name: "HT Bugs", exact: true }),
        });
        assert.equal(
          await firstRow.count(),
          1,
          `${id}: the first Contabo chat row`
        );
        for (const field of [
          "hypertask",
          "Claude Code",
          "claude-opus-5-5",
          "high",
        ]) {
          assert.equal(
            await firstRow
              .getByRole("cell", { name: field, exact: true })
              .count(),
            1,
            `${id}: the HT Bugs row has no ${field} cell`
          );
        }
        const inner = sectionOf("inne Hetzner");
        await inner.getByText("20 live chats", { exact: true }).waitFor();
        assert.equal(
          await inner
            .getByRole("region", { name: "Live chats" })
            .getByRole("row")
            .count(),
          21,
          `${id}: inne Hetzner row count`
        );
        for (const harness of ["Cursor", "Antigravity", "Pi", "Codex"]) {
          assert.ok(
            await page
              .getByRole("cell", { name: harness, exact: true })
              .count(),
            `${id}: no chat runs ${harness}`
          );
        }
        assert.ok(
          await page
            .getByRole("cell", { name: "unknown", exact: true })
            .count(),
          `${id}: no row shows an unreadable model as unknown`
        );
        const body = await page.locator("body").innerText();
        assert.ok(
          !body.includes("/home/"),
          `${id}: a full home path reached the chats page`
        );
        assert.ok(
          !/[\w.+-]+@[\w-]+\.[\w.]+/u.test(body),
          `${id}: an email address reached the chats page`
        );
        await record(
          "chats: both servers list every live chat with its harness, model and effort, server and project only",
          "chats-rows"
        );
      }
      if (wants("chats-age")) {
        await page.goto("/chats", { waitUntil: "networkidle" });
        const age = page.getByText(/^Updated \d{2}:\d{2} \(\d+ min ago\)$/u);
        await age.waitFor();
        const shown = await age.innerText();
        const minutes = Number(/(\d+) min ago/u.exec(shown)[1]);
        assert.ok(
          minutes >= 1 && minutes <= 8,
          `${id}: the data age reads ${minutes} min, and the seeded snapshot is 3 min old`
        );
        await record(
          "chats: the data age is computed from the snapshot stamp and the browser clock",
          "chats-age"
        );
      }
      if (wants("usage-updated")) {
        await page.goto("/usage", { waitUntil: "networkidle" });
        const ageLine = page.getByText(/^Updated \d{2}:\d{2} \(\d+ min ago\)$/);
        await ageLine.waitFor();
        const driven = /^(?:Updated \d{2}:\d{2} \((\d+) min ago\))$/.exec(
          await ageLine.textContent()
        );
        assert.ok(
          driven !== null,
          `${id}: the data age line did not print Updated HH:MM (N min ago)`
        );
        const elapsed = await page.evaluate(
          (generatedAt) =>
            Math.floor((Date.now() - Date.parse(generatedAt)) / 60000),
          feedGeneratedAt
        );
        assert.ok(
          Math.abs(Number(driven[1]) - elapsed) <= 1,
          `${id}: the data age line said ${driven[1]} min ago, but the feed is ${elapsed} minutes old`
        );
        await record(
          "usage: one data age line under the title prints the feed time in the viewer's local time and the minutes since it",
          "usage-updated"
        );
      }
      if (wants("factory-timestamp")) {
        await page.goto("/factory", { waitUntil: "networkidle" });
        await page.getByText(exportTime, { exact: true }).waitFor();
        await record(
          "factory: the export time prints in UTC",
          "factory-timestamp"
        );
      }
      if (wants("usage-cards")) {
        await page.goto("/usage", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", { name: "Usage", exact: true })
          .waitFor();
        const weeklyRows = [
          ["Google Gemini", ["6%", "27h left"]],
          ["Google Claude/GPT", ["0%", "27h left"]],
          ["Codex", ["£200/mo", "52%", "31h left"]],
          ["Claude Code", ["£180/mo", "6%", "46h left", "no 5h cap"]],
        ];
        const monthlyRows = [
          ["OpenCode", ["45%", "5d left"]],
          ["CommandCode", ["5%", "28d left"]],
          ["Vercel Token Pass", ["81%", "5 Dec"]],
          ["OpenRouter", ["-$0.20 left"]],
        ];
        for (const [section, rows] of [
          ["Weekly", weeklyRows],
          ["Monthly", monthlyRows],
        ]) {
          for (const [name, readings] of rows) {
            for (const reading of readings) {
              await poolRow(section, name)
                .getByText(reading, { exact: true })
                .waitFor();
            }
          }
          assert.deepEqual(
            await poolNames(section),
            rows.map(([name]) => `${name} ↗`),
            `${id}: the ${section} rows are not ordered by soonest reset`
          );
          await assertPoolLabels(section);
        }
        await poolRow("Weekly", "Google Claude/GPT")
          .getByRole("img", {
            name: "Google Claude/GPT 0% burned of 84% elapsed",
            exact: true,
          })
          .waitFor();
        const weeklyNames = new Set(weeklyRows.map(([name]) => name));
        for (const [name, href] of usageLinks) {
          const section = weeklyNames.has(name) ? "Weekly" : "Monthly";
          const rowLink = poolRow(section, name).getByRole("link");
          await rowLink.waitFor();
          assert.equal(
            await rowLink.getAttribute("href"),
            href,
            `${id}: the ${name} row does not link to ${href}`
          );
          assert.equal(
            await rowLink.getAttribute("target"),
            "_blank",
            `${id}: the ${name} row link does not open a new tab`
          );
          assert.equal(
            await rowLink.getAttribute("rel"),
            "noopener",
            `${id}: the ${name} row link does not carry rel noopener`
          );
          await rowLink.hover();
          assert.equal(
            await rowLink.evaluate(
              (node) => getComputedStyle(node).textDecorationLine
            ),
            "underline",
            `${id}: the ${name} row link does not underline on hover`
          );
        }
        await page.mouse.move(0, 0);
        for (const name of ["Grok", "DeepSeek", "Cursor"]) {
          assert.equal(
            (await poolRow("Weekly", name).count()) +
              (await poolRow("Monthly", name).count()),
            0,
            `${id}: the retired ${name} plan is still on the page`
          );
        }
        for (const text of [
          "Current £570/mo · After changes £200/mo",
          "Duplicate Ultra",
          "Cancellation confirmed",
        ]) {
          await homeSection("Subscriptions")
            .getByText(text, { exact: true })
            .waitFor();
        }
        await page
          .getByText("$585 measured API value from £380/mo paid (1.2x)", {
            exact: true,
          })
          .waitFor();
        assert.deepEqual(
          await page
            .getByRole("table", { name: "Value vs spend table", exact: true })
            .getByRole("row")
            .evaluateAll((rows) =>
              rows.map((row) =>
                [...row.querySelectorAll("th, td")].map((cell) =>
                  cell.textContent.trim()
                )
              )
            ),
          [
            ["Plan", "Paid", "30d API value", "Return"],
            ["Claude Code", "£180/mo", "$457+", "2.0x"],
            ["Codex", "£200/mo", "$128", "0.5x"],
            ["Duplicate Ultra", "£190/mo", "unmeasured", "–"],
          ],
          `${id}: the value table does not match 30 days of fixture usage`
        );
        assert.deepEqual(
          (await page.getByRole("heading", { level: 2 }).allInnerTexts()).slice(
            -5
          ),
          [
            "Weekly",
            "Monthly",
            "5h windows",
            "Value vs spend (30d)",
            "Subscriptions",
          ],
          `${id}: the usage sections are not ordered Weekly, Monthly, 5h windows, Value vs spend (30d), Subscriptions`
        );
        await page.screenshot({
          path: join(proof, `${id}-before.png`),
          fullPage: true,
        });
        await record(
          "usage: every weekly and monthly pool shows a labeled used percent, time left and its provider link, soonest reset first, then 30-day API value against spend",
          "usage-cards"
        );
      }
      if (wants("kpi-tiles")) {
        await page.goto("/factory", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", { name: "Factory", exact: true })
          .waitFor();
        const tiles = [
          [
            "Tickets delivered",
            [
              "29 / day · 87 / week",
              "Hypertask boards 15, 2060, 11514 · sectionChangedAt",
              "Rolling 24h and 7d",
            ],
          ],
          ["Verifier first-pass rate", ["75%"]],
          ["Plan usage pace", ["2/3 over pace", "off target"]],
          ["Drain-loop health", ["3 loops fired in 45m", "on target"]],
          [
            "PR throughput and merge time",
            ["1 / day · 3 / week · 20.0 min median"],
          ],
          ["Chat identity sync", ["50%", "off target"]],
          [
            "CI health",
            [
              "– to live · 0% confirmed infra · 0% confirmed code · 50% unclassified",
            ],
          ],
        ];
        for (const [name, texts] of tiles) {
          for (const text of texts) {
            await widget(name).getByText(text, { exact: true }).waitFor();
          }
        }
        await record(
          "kpi: seven tiles show their displays, sources and state cues",
          "kpi-tiles"
        );
      }
      if (
        !wants("usage-cards") &&
        !wants("usage-burn") &&
        (wants("factory-layout") || wants("kpi-details"))
      ) {
        await page.screenshot({
          path: join(proof, `${id}-before.png`),
          fullPage: true,
        });
      }
      if (runWindows) {
        if (usagePage && wants("usage-burn")) {
          await page.goto("/usage", { waitUntil: "networkidle" });
          await page
            .getByRole("heading", { name: "Usage", exact: true })
            .waitFor();
          assert.equal(
            await page.getByRole("group", { name: "Usage window" }).count(),
            0,
            `${id}: the usage page still showed window buttons`
          );
          assert.equal(
            await page
              .getByText("The buttons change the burn window only.")
              .count(),
            0,
            `${id}: the usage page still mentioned window buttons`
          );
          for (const line of [
            "5 of 7 plans behind pace (48% of target)",
            "Burn next: Google Claude/GPT (27h left) and Google Gemini (27h left).",
          ]) {
            await page.getByText(line, { exact: true }).waitFor();
          }
          if (!wants("usage-cards")) {
            await page.screenshot({
              path: join(proof, `${id}-before.png`),
              fullPage: true,
            });
          }
          await record(
            "usage: the verdict counts plans behind pace and Burn next names the two most urgent, with no window picker",
            "usage-burn"
          );
        }
        if (wants("kpi-windows")) {
          await page.goto("/factory", { waitUntil: "networkidle" });
          await page
            .getByRole("heading", { name: "Factory", exact: true })
            .waitFor();
          await widget("Tickets delivered")
            .getByText("Rolling 24h and 7d", { exact: true })
            .waitFor();
          await widget("Drain-loop health")
            .getByText("Rolling 45m", { exact: true })
            .waitFor();
          if (usagePage) {
            assert.equal(
              await page.getByRole("group", { name: "Usage window" }).count(),
              0,
              `${id}: the factory page carried the usage window buttons`
            );
          }
          await record(
            "kpi: Factory keeps every tile on its own window",
            "kpi-windows"
          );
        }
      }
      if (wants("burn-drilldown")) {
        await page.goto("/usage", { waitUntil: "networkidle" });
        await page
          .getByRole("link", { name: "Where did the tokens go?" })
          .click();
        await page
          .getByRole("heading", {
            name: "Where did the tokens go?",
            exact: true,
          })
          .waitFor();
        await page
          .getByRole("button", {
            name: "Show chats for claude / claude fixture account",
            exact: true,
          })
          .click();
        await page
          .getByRole("button", {
            name: "Show tickets for Burn heavy chat",
            exact: true,
          })
          .click();
        const tickets = page.getByRole("table").last();
        await tickets
          .getByRole("rowheader", { name: "VSTA-329 (recorded)", exact: true })
          .waitFor();
        await tickets
          .getByRole("rowheader", { name: "VSTA-328 (inferred)", exact: true })
          .waitFor();
        await awaitCount(tickets.getByText("MUBO-45", { exact: false }), 0);
        await awaitCount(tickets.getByText("HTPR-9", { exact: false }), 0);
        await page
          .getByRole("button", { name: "All chats", exact: true })
          .click();
        await tickets
          .getByRole("rowheader", { name: "MUBO-45 (inferred)", exact: true })
          .waitFor();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth
        );
        assert.equal(overflow, false, `${id}: burn page overflows viewport`);
        await record(
          "usage: follow burn link, select Claude account, drill into heavy chat, then clear chat filter",
          "burn-drilldown"
        );
      }
      if (wants("burn-ranges")) {
        await page.goto("/usage/burn", { waitUntil: "networkidle" });
        const codexChat = page.getByRole("button", {
          name: "Show tickets for Codex older chat",
          exact: true,
        });
        await page.getByRole("button", { name: "24h", exact: true }).click();
        await awaitCount(codexChat, 0);
        await page.getByRole("button", { name: "7d", exact: true }).click();
        await codexChat.waitFor();
        await page
          .getByRole("button", { name: "This plan week", exact: true })
          .click();
        await awaitCount(codexChat, 0);
        await page
          .getByText(
            "antigravity: reset time unavailable; excluded from this plan week.",
            { exact: true }
          )
          .waitFor();
        await page.getByRole("button", { name: "Custom", exact: true }).click();
        await page.getByLabel("From (UTC)", { exact: true }).fill("2000-01-01");
        await page
          .getByLabel("Through (UTC)", { exact: true })
          .fill("2099-01-01");
        await page
          .getByRole("button", {
            name: "Show tickets for Historical chat",
            exact: true,
          })
          .waitFor();
        await page
          .getByRole("button", {
            name: "Show tickets for Request-only chat",
            exact: true,
          })
          .waitFor();
        await page.getByLabel("From (UTC)", { exact: true }).fill("2099-02-01");
        await page
          .getByRole("status")
          .getByText(
            "Choose a start and end date, with the end on or after the start.",
            { exact: true }
          )
          .waitFor();
        await record(
          "burn: compare 24h, 7d, plan-specific reset week, full-history custom dates, and an invalid range",
          "burn-ranges"
        );
      }
      if (wants("burn-missing")) {
        await page.goto("/usage/burn", { waitUntil: "networkidle" });
        await page.getByText("Coverage and limits", { exact: true }).click();
        await page
          .getByText("This server only.", { exact: true })
          .waitFor({ state: "visible" });
        await page
          .getByText(
            "Antigravity counts requests only; token usage unavailable.",
            { exact: true }
          )
          .waitFor({ state: "visible" });
        await page
          .getByRole("button", {
            name: "Show tickets for Request-only chat",
            exact: true,
          })
          .click();
        const claudePlans = page.getByRole("table").filter({
          has: page.getByRole("button", {
            name: "Show chats for claude / claude fixture account",
            exact: true,
          }),
        });
        await claudePlans
          .getByRole("cell", { name: "$3.75", exact: true })
          .waitFor();
        await claudePlans
          .getByText("4 of 34 requests unpriced", { exact: true })
          .waitFor();
        const providerTable = page.getByRole("table").filter({
          has: page.getByRole("rowheader", {
            name: "opencode / OpenCode fixture usage key",
            exact: true,
          }),
        });
        await providerTable
          .getByRole("cell", { name: "$0.12", exact: true })
          .waitFor();
        await awaitCount(
          page.getByRole("button", {
            name: "Show tickets for Provider total, not a chat",
            exact: true,
          }),
          0
        );
        await page
          .getByText(
            "openrouter: usage API unavailable (HTTP 403); last successful read: never.",
            { exact: true }
          )
          .waitFor();
        await page
          .getByRole("button", {
            name: "Show tickets for Pi fixture chat",
            exact: true,
          })
          .waitFor();
        const table = page.getByRole("table").last();
        await table
          .getByText("Includes requests without token counts", { exact: true })
          .waitFor();
        await awaitCount(
          table.getByRole("cell", { name: "Unknown", exact: true }),
          2
        );
        await record(
          "burn: inspect server coverage and request-only tokens and costs without fabricated zeros",
          "burn-missing"
        );
      }
      if (wants("usage-details")) {
        await page.goto("/usage", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", { name: "Usage", exact: true })
          .waitFor();
        const rows = [
          ["Codex", ["25%", "36m left"]],
          ["OpenCode", ["1%", "1.4h left"]],
          ["Google Gemini", ["4%", "1.8h left"]],
          ["Google Claude/GPT", ["0%", "1.8h left"]],
          ["CommandCode", ["1%", "2.2h left"]],
        ];
        for (const [name, readings] of rows) {
          for (const reading of readings) {
            await poolRow("5h windows", name)
              .getByText(reading, { exact: true })
              .waitFor();
          }
        }
        assert.deepEqual(
          await poolNames("5h windows"),
          rows.map(([name]) => `${name} ↗`),
          `${id}: the 5h rows are not ordered by soonest reset`
        );
        await assertPoolLabels("5h windows");
        await record(
          "usage: every 5h window shows a labeled used percent and time left, soonest reset first",
          "usage-details"
        );
      }
      if (wants("kpi-details")) {
        await page.goto("/factory", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", { name: "Factory", exact: true })
          .waitFor();
        const delivered = widget("Tickets delivered");
        const third = delivered.getByText(
          "Synthetic third measurement detail",
          { exact: true }
        );
        assert.equal(
          await third.isVisible(),
          false,
          `${id}: the third detail was visible before its disclosure opened`
        );
        await delivered
          .getByText("Measurement details", { exact: true })
          .click();
        await third.waitFor({ state: "visible" });
        const pace = widget("Plan usage pace");
        await pace.getByText("Measurement details", { exact: true }).click();
        await pace
          .getByText("grok: 0.98× · at pace", { exact: true })
          .waitFor({ state: "visible" });
        await record(
          "kpi: each measurement disclosure expands inside its own tile",
          "kpi-details"
        );
      }
      if (
        wants("shipping-chart") ||
        wants("shipping-source") ||
        wants("shipping-omission")
      ) {
        await page.goto("/factory", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", { name: "Factory", exact: true })
          .waitFor();
        await page
          .getByRole("heading", {
            name: "PRs shipped vs plan burn",
            exact: true,
          })
          .waitFor();
        const chart = page.getByRole("region", {
          name: "Daily shipping and burn chart",
        });
        if (wants("shipping-chart")) {
          await chart
            .getByText(
              "Last 30 UTC dates · fleet merges, observed weekly quota points and attributed £",
              { exact: true }
            )
            .waitFor();
          await chart
            .getByRole("rowheader", { name: "2026-11-15", exact: true })
            .waitFor();
          await chart
            .getByRole("rowheader", { name: "2026-10-17", exact: true })
            .waitFor();
          assert.equal(
            await chart.getByRole("rowheader").count(),
            30,
            `${id}: the chart did not render 30 dated rows`
          );
          await record(
            "shipping: 30 dated rows carry merges, burn, cost and cost per PR",
            "shipping-chart"
          );
        }
        if (wants("shipping-source")) {
          const newest = chart.getByRole("row").filter({
            has: page.getByRole("rowheader", {
              name: "2026-11-15",
              exact: true,
            }),
          });
          await newest.getByText("2 PRs", { exact: true }).click();
          await newest
            .getByText("GitHub search · fleet mergedAt", { exact: true })
            .waitFor({ state: "visible" });
          const opened = newest
            .locator("details[open]")
            .filter({ hasText: "GitHub search · fleet mergedAt" });
          assert.equal(
            await opened.getByText(shippingCostWindow, { exact: true }).count(),
            1,
            `${id}: the expanded shipping cell lost its UTC window`
          );
          await record(
            "shipping: a measured cell expands to its source and UTC window",
            "shipping-source"
          );
        }
        if (wants("shipping-omission")) {
          await page
            .getByText(
              "Grok, OpenCode omitted: pacing sampler retired on 2026-11-15.",
              { exact: true }
            )
            .waitFor();
          assert.equal(
            await chart.getByRole("columnheader", { name: "Grok pts" }).count(),
            0,
            `${id}: a plan with no readings still got a column`
          );
          await record(
            "shipping: plans with no readings are stated as omitted",
            "shipping-omission"
          );
        }
      }
    } else if (state === "sparse") {
      if (wants("shipping-missing")) {
        await page.goto("/factory", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", {
            name: "PRs shipped vs plan burn",
            exact: true,
          })
          .waitFor();
        await page.getByText(shippingUnavailable, { exact: true }).waitFor();
        assert.equal(
          await page
            .getByRole("region", { name: "Daily shipping and burn chart" })
            .count(),
          0,
          `${id}: a feed with no shipping block still drew a chart`
        );
        await record(
          "factory: a feed with no shipping block says so instead of drawing an empty chart",
          "shipping-missing"
        );
      }
      if (wants("kpi-unavailable")) {
        await page.goto("/factory", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", { name: "Output and waste", exact: true })
          .waitFor();
        for (const note of kpiUnavailableNotes) {
          await page.getByText(note, { exact: true }).waitFor();
        }
        await record(
          "factory: a KPI metric that cannot be measured prints its reason, not a zero",
          "kpi-unavailable"
        );
      }
      if (wants("chats-not-connected")) {
        await page.goto("/chats", { waitUntil: "networkidle" });
        await page
          .getByRole("heading", { name: "Chats", exact: true })
          .waitFor();
        const inner = page.locator("section").filter({
          has: page.getByRole("heading", {
            name: "inne Hetzner",
            exact: true,
          }),
        });
        await inner.getByText("not connected yet", { exact: true }).waitFor();
        await page.getByText("53 live chats", { exact: true }).waitFor();
        await record(
          "chats: a server that does not answer reads not connected yet while the other keeps its rows",
          "chats-not-connected"
        );
      }
      if (wants("usage-no-plans")) {
        const response = await page.goto("/usage", {
          waitUntil: "networkidle",
        });
        assert.equal(response.status(), 200, `${id}: /usage status`);
        await page
          .getByRole("heading", { name: "Usage", exact: true })
          .waitFor();
        await page.getByText("No plans yet.", { exact: true }).waitFor();
        assert.equal(
          await page
            .getByRole("link", {
              name: "Open Claude Code usage page",
              exact: true,
            })
            .count(),
          0,
          `${id}: a feed with no plan cards still drew a plan row`
        );
        assert.equal(
          await page
            .getByRole("heading", { name: "Value vs spend (30d)", exact: true })
            .count(),
          0,
          `${id}: a feed with no subscriptions still drew the value section`
        );
        await record(
          "usage: a feed with no plan cards says so instead of an empty list",
          "usage-no-plans"
        );
      }
    } else if (state === "empty") {
      if (wants("factory-empty")) {
        await page
          .getByText("No factory numbers yet.", { exact: true })
          .waitFor();
        assert.equal(
          await page.getByRole("group", { name: "Usage window" }).count(),
          0
        );
        assert.equal(
          await page.getByRole("heading", { name: "Output and waste" }).count(),
          0
        );
        assert.equal(
          await page
            .getByRole("heading", { name: "PRs shipped vs plan burn" })
            .count(),
          0
        );
        await record(
          "missing feed shows explicit empty state, not measured zeroes",
          "factory-empty"
        );
      }
      if (wants("chats-empty")) {
        const response = await page.goto("/chats", {
          waitUntil: "networkidle",
        });
        assert.equal(response.status(), 200, `${id}: empty /chats status`);
        await page
          .getByRole("heading", { name: "Chats", exact: true })
          .waitFor();
        await page
          .getByText("No chat snapshot yet.", { exact: true })
          .waitFor();
        await record(
          "chats: a missing snapshot says so instead of an empty table",
          "chats-empty"
        );
      }
      if (wants("usage-empty")) {
        const response = await page.goto("/usage", {
          waitUntil: "networkidle",
        });
        assert.equal(response.status(), 200, `${id}: empty /usage status`);
        await page
          .getByRole("heading", { name: "Usage", exact: true })
          .waitFor();
        await page
          .getByText("No usage numbers yet.", { exact: true })
          .waitFor();
        assert.equal(
          await page.getByRole("group", { name: "Usage window" }).count(),
          0,
          `${id}: the empty usage page still showed window buttons`
        );
        await record(
          "missing feed leaves Usage with an explicit empty line and no window buttons",
          "usage-empty"
        );
      }
    }
    await page.screenshot({ path: join(proof, `${id}.png`), fullPage: true });
    await writeFile(
      join(proof, `${id}.aria.txt`),
      await page.locator("body").ariaSnapshot()
    );
    await driveHub(page, state, record, id);
    await page.screenshot({
      path: join(proof, `${id}-final.png`),
      fullPage: true,
    });
    await writeFile(
      join(proof, `${id}-final.aria.txt`),
      await page.locator("body").ariaSnapshot()
    );
    assert.deepEqual(entry.errors, [], `${id}: browser errors`);
    entry.status = "passed";
  } catch (error) {
    entry.status = "failed";
    entry.error = error.stack;
    await page
      .screenshot({ path: join(proof, `${id}-failure.png`), fullPage: true })
      .catch(() => {});
    throw error;
  } finally {
    const traced = await context.tracing
      .stop({ path: join(proof, trace) })
      .then(
        () => true,
        () => false
      );
    if (!traced) delete entry.trace;
    await context.close();
    await writeFile(join(proof, `${id}.json`), JSON.stringify(entry, null, 2));
  }
}

async function openStoredItem(
  page,
  record,
  id,
  journey,
  link,
  path,
  body,
  name,
  expectNav
) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (candidate) => new URL(candidate.url()).pathname === path
    ),
    page.getByRole("link", { name: link, exact: true }).click(),
  ]);
  assert.equal(
    response.status(),
    200,
    `${id}: ${path} answered ${response.status()}`
  );
  await page.getByText(body, { exact: true }).waitFor();
  const navigation = page.getByRole("navigation", {
    name: "Primary navigation",
  });
  if (expectNav) {
    assert.equal(
      await navigation.count(),
      1,
      `${id}: ${path} lost its Software Factory Companion navigation`
    );
    assert.equal(
      await page.locator("style[data-rat-report]").count(),
      1,
      `${id}: ${path} lost the report stylesheet`
    );
  } else {
    assert.equal(
      await navigation.count(),
      0,
      `${id}: ${path} carried site navigation`
    );
  }
  await page.screenshot({
    path: join(proof, `hub-${name}-${id}.png`),
    fullPage: true,
  });
  await writeFile(
    join(proof, `hub-${name}-${id}.aria.txt`),
    await page.locator("body").ariaSnapshot()
  );
  await record(`hub: ${name} opens its stored artefact body`, journey);
}

async function driveItems(page, record, id) {
  if (wants("items-serve")) {
    const report = await page.request.get(
      "/reports/4b7c1d2e-client-pricing.html"
    );
    assert.equal(report.status(), 200, `${id}: item GET status`);
    assert.equal(
      report.headers()["content-type"],
      "text/html; charset=utf-8",
      `${id}: item GET content type`
    );
    const reportHtml = await report.text();
    assert.match(reportHtml, /Fixture client pricing body\./u);
    assert.match(
      reportHtml,
      /data-rat-report/u,
      `${id}: the report lost its Rat Stack stylesheet`
    );
    assert.match(
      reportHtml,
      /Primary navigation/u,
      `${id}: the report lost the site navigation`
    );
    const exploration = await page.request.get(
      "/explorations/2a5e8f4d-motion-study.html"
    );
    assert.equal(exploration.status(), 200, `${id}: exploration GET status`);
    assert.doesNotMatch(
      await exploration.text(),
      /data-rat-report/u,
      `${id}: the exploration carried the report stylesheet`
    );
    await record(
      "items: GET serves the stored bytes with their content type",
      "items-serve"
    );
  }
  if (wants("items-head")) {
    const head = await page.request.head(
      "/reports/4b7c1d2e-client-pricing.html"
    );
    assert.equal(head.status(), 200, `${id}: item HEAD status`);
    assert.ok(
      Number(head.headers()["content-length"]) > 0,
      `${id}: item HEAD lost its content length`
    );
    assert.equal((await head.body()).length, 0, `${id}: item HEAD sent a body`);
    await record("items: HEAD answers the headers and no body", "items-head");
  }
  if (wants("items-missing")) {
    const missing = await page.request.get("/reports/0000-missing.html");
    assert.equal(missing.status(), 404, `${id}: missing item status`);
    assert.equal(await missing.text(), "Not found", `${id}: missing item body`);
    await record(
      "items: a slug the store does not hold answers 404",
      "items-missing"
    );
  }
  if (wants("items-invalid")) {
    const invalid = await page.request.get("/reports/bad%24slug.html");
    assert.equal(invalid.status(), 400, `${id}: invalid slug status`);
    assert.deepEqual(
      await invalid.json(),
      { error: "Invalid slug" },
      `${id}: invalid slug body`
    );
    await record(
      "items: a slug outside the allowed characters answers 400",
      "items-invalid"
    );
  }
  if (wants("items-invalid-slug")) {
    for (const path of ["/reports/a/b", "/reports/%24", "/reports/%FF"]) {
      const rejected = await page.request.get(path);
      assert.equal(
        rejected.status(),
        400,
        `${id}: ${path} answered ${rejected.status()}, not 400`
      );
      assert.deepEqual(
        await rejected.json(),
        { error: "Invalid slug" },
        `${id}: ${path} body`
      );
    }
    await record(
      "items: a slug holding a slash or an undecodable slug answers 400",
      "items-invalid-slug"
    );
  }
}

async function driveHub(page, state, record, id) {
  const navigation = page.getByRole("navigation", {
    name: "Primary navigation",
  });
  const label = (name) => page.getByRole("link", { name, exact: true });
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const section = (name) =>
    page
      .getByRole("main")
      .locator("section")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });

  await page.goto("/", { waitUntil: "networkidle" });
  await heading("Software Factory Companion").waitFor();
  if (wants("home-sections")) {
    await heading("Explorations").waitFor();
    await heading("Reports").waitFor();
    await heading("Factory").waitFor();
    if (state === "seeded") {
      for (const name of [
        "Client pricing review",
        "Verifier scope audit",
        "Factory feed notes",
        "Retainer summary",
        "Build cost review",
        "Route parser notes",
        "Feed schema sketch",
        "Motion study",
        "Hydration check",
        "Style tokens study",
      ]) {
        await label(name).waitFor();
      }
      assert.equal(
        await label("Support volume report").count(),
        0,
        `${id}: home listed more than five reports`
      );
      assert.equal(
        await label("Nightly run log").count(),
        0,
        `${id}: home listed more than five explorations`
      );
      assert.equal(
        await label("All 10").count(),
        2,
        `${id}: home did not link both sections to their ten-item indexes`
      );
      await page.getByText("yeo-ux · 2026-11-12", { exact: true }).waitFor();
      if (hubSections.includes("wireframes")) {
        await heading("Wireframes").waitFor();
        for (const name of [
          "Hub nav layout",
          "Checkout flow wireframe",
          "Settings drawer draft",
        ]) {
          await label(name).waitFor();
        }
        await section("Wireframes")
          .getByRole("link", { name: "All 3", exact: true })
          .waitFor();
      }
      await page.screenshot({
        path: join(proof, `hub-home-${id}.png`),
        fullPage: true,
      });
    }
    await record(
      "hub: home shows every hub section with its newest rows",
      "home-sections"
    );
  }
  if (state === "seeded") {
    if (wants("home-links")) {
      await page.goto("/", { waitUntil: "networkidle" });
      await section("Reports")
        .getByRole("link", { name: "All 10", exact: true })
        .click();
      await heading("Reports").waitFor();
      await page.getByText("10 items.", { exact: false }).waitFor();
      await record(
        "hub: the home reports section link opens the reports index",
        "home-links"
      );
      await page.goto("/", { waitUntil: "networkidle" });
      await section("Explorations")
        .getByRole("link", { name: "All 10", exact: true })
        .click();
      await heading("Explorations").waitFor();
      await page.getByText("10 items.", { exact: false }).waitFor();
      await record(
        "hub: the home explorations section link opens the explorations index",
        "home-links"
      );
      await page.goto("/", { waitUntil: "networkidle" });
      await Promise.all([
        page.waitForResponse(
          (candidate) =>
            new URL(candidate.url()).pathname ===
            "/reports/4b7c1d2e-client-pricing.html"
        ),
        label("Client pricing review").click(),
      ]);
      await page
        .getByText("Fixture client pricing body.", { exact: true })
        .waitFor();
      await record(
        "hub: a home report row opens its stored item",
        "home-links"
      );
      await page.goto("/", { waitUntil: "networkidle" });
      await Promise.all([
        page.waitForResponse(
          (candidate) =>
            new URL(candidate.url()).pathname ===
            "/explorations/2a5e8f4d-motion-study.html"
        ),
        label("Motion study").click(),
      ]);
      await page.getByText("Fixture motion body.", { exact: true }).waitFor();
      await record(
        "hub: a home exploration row opens its stored item",
        "home-links"
      );
    }
    if (wants("reports-index")) {
      await page.goto("/", { waitUntil: "networkidle" });
      await navigation
        .getByRole("link", { name: "Reports", exact: true })
        .click();
      await heading("Reports").waitFor();
      await page.getByText("10 items.", { exact: false }).waitFor();
      await page.getByText("ezyfit · 2026-10-30", { exact: true }).waitFor();
      await page.getByText("yeo-ux · 2026-11-12", { exact: true }).waitFor();
      await page.screenshot({
        path: join(proof, `hub-reports-${id}.png`),
        fullPage: true,
      });
      await record(
        "hub: reports index lists every report with project and date",
        "reports-index"
      );
    }
    if (wants("reports-index-trailing-slash")) {
      const trailing = await page.request.get("/reports/");
      assert.equal(
        trailing.status(),
        200,
        `${id}: /reports/ answered ${trailing.status()}, not the index`
      );
      const body = await trailing.text();
      assert.match(
        body,
        /10 items\./u,
        `${id}: /reports/ served no reports index`
      );
      assert.match(
        body,
        /Client pricing review/u,
        `${id}: /reports/ served no reports index`
      );
      await record(
        "hub: the reports index keeps its trailing slash",
        "reports-index-trailing-slash"
      );
    }
    if (wants("reports-scope")) {
      if (!wants("reports-index")) {
        await page.goto("/reports", { waitUntil: "networkidle" });
        await heading("Reports").waitFor();
      }
      assert.equal(
        await label("Motion study").count(),
        0,
        `${id}: an exploration reached the reports index`
      );
      assert.equal(
        await label("Route parser notes").count(),
        0,
        `${id}: an exploration reached the reports index`
      );
      await record(
        "hub: reports index keeps exploration items off its list",
        "reports-scope"
      );
    }
    if (wants("reports-item")) {
      if (!wants("reports-index")) {
        await page.goto("/reports", { waitUntil: "networkidle" });
        await heading("Reports").waitFor();
      }
      await openStoredItem(
        page,
        record,
        id,
        "reports-item",
        "Client pricing review",
        "/reports/4b7c1d2e-client-pricing.html",
        "Fixture client pricing body.",
        "report-item",
        true
      );
    }
    if (wants("explorations-index")) {
      await page.goto("/", { waitUntil: "networkidle" });
      await navigation
        .getByRole("link", { name: "Explorations", exact: true })
        .click();
      await heading("Explorations").waitFor();
      await page.getByText("10 items.", { exact: false }).waitFor();
      await label("Motion study").waitFor();
      await page.getByText("2026-11-05", { exact: true }).waitFor();
      await page.screenshot({
        path: join(proof, `hub-explorations-${id}.png`),
        fullPage: true,
      });
      await record(
        "hub: explorations index lists every note with its date",
        "explorations-index"
      );
    }
    if (wants("explorations-index-trailing-slash")) {
      const trailing = await page.request.get("/explorations/");
      assert.equal(
        trailing.status(),
        200,
        `${id}: /explorations/ answered ${trailing.status()}, not the index`
      );
      const body = await trailing.text();
      assert.match(
        body,
        /10 items\./u,
        `${id}: /explorations/ served no explorations index`
      );
      assert.match(
        body,
        /Motion study/u,
        `${id}: /explorations/ served no explorations index`
      );
      await record(
        "hub: the explorations index keeps its trailing slash",
        "explorations-index-trailing-slash"
      );
    }
    if (wants("explorations-scope")) {
      if (!wants("explorations-index")) {
        await page.goto("/explorations", { waitUntil: "networkidle" });
        await heading("Explorations").waitFor();
      }
      assert.equal(
        await label("Retainer summary").count(),
        0,
        `${id}: a report reached the explorations index`
      );
      assert.equal(
        await label("Client pricing review").count(),
        0,
        `${id}: a report reached the explorations index`
      );
      await record(
        "hub: explorations index keeps report items off its list",
        "explorations-scope"
      );
    }
    if (wants("explorations-item")) {
      if (!wants("explorations-index")) {
        await page.goto("/explorations", { waitUntil: "networkidle" });
        await heading("Explorations").waitFor();
      }
      await openStoredItem(
        page,
        record,
        id,
        "explorations-item",
        "Motion study",
        "/explorations/2a5e8f4d-motion-study.html",
        "Fixture motion body.",
        "exploration-item",
        false
      );
    }
    if (wants("home-project-filter")) {
      await page.goto("/", { waitUntil: "networkidle" });
      const filter = page.getByRole("combobox", { name: "Project" });
      await filter.waitFor();
      assert.equal(
        await filter.inputValue(),
        "",
        `${id}: the unfiltered home did not start on All projects`
      );
      assert.equal(
        await page.getByRole("link", { name: "Clear" }).count(),
        0,
        `${id}: the unfiltered home shows a Clear link with nothing to clear`
      );
      await filter.selectOption("yeo-ux");
      await page.waitForURL(
        (url) => url.searchParams.get("project") === "yeo-ux"
      );
      assert.equal(
        await filter.inputValue(),
        "yeo-ux",
        `${id}: the project dropdown did not keep yeo-ux after choosing it`
      );
      await page.getByRole("link", { name: "Clear" }).waitFor();
      await label("Client pricing review").waitFor();
      await label("Hub nav layout").waitFor();
      assert.equal(
        await label("Factory feed notes").count(),
        0,
        `${id}: a hypertask report stayed on the yeo-ux home`
      );
      assert.equal(
        await label("Checkout flow wireframe").count(),
        0,
        `${id}: a hypertask wireframe stayed on the yeo-ux home`
      );
      await page.screenshot({
        path: join(proof, `hub-home-project-${id}.png`),
        fullPage: true,
      });
      await record(
        "hub: choosing a project from the dropdown filters every home section to it",
        "home-project-filter"
      );
      await page.goto("/reports?project=ezyfit", { waitUntil: "networkidle" });
      await heading("Reports").waitFor();
      await page.getByText("ezyfit · 2026-10-30", { exact: true }).waitFor();
      const reportsFilter = page.getByRole("combobox", { name: "Project" });

      assert.equal(
        await reportsFilter.inputValue(),
        "ezyfit",
        `${id}: the reports dropdown did not show ezyfit from the query`
      );
      assert.equal(
        await label("Client pricing review").count(),
        0,
        `${id}: a yeo-ux report stayed on the ezyfit reports index`
      );
      await record(
        "hub: a project query selects its option and filters a section index",
        "home-project-filter"
      );
    }
    if (wants("wireframes-index")) {
      await page.goto("/", { waitUntil: "networkidle" });
      await navigation
        .getByRole("link", { name: "Wireframes", exact: true })
        .click();
      await heading("Wireframes").waitFor();
      await page.getByText("3 items.", { exact: false }).waitFor();
      await page.getByText("yeo-ux · 2026-11-28", { exact: true }).waitFor();
      await page.getByText("hypertask · 2026-11-21", { exact: true }).waitFor();
      assert.equal(
        await navigation
          .getByRole("link", { name: "Wireframes", exact: true })
          .getAttribute("aria-current"),
        "page",
        `${id}: Primary navigation does not mark Wireframes as the open page`
      );
      await page.screenshot({
        path: join(proof, `hub-wireframes-${id}.png`),
        fullPage: true,
      });
      await record(
        "hub: wireframes index lists every draft with project and date",
        "wireframes-index"
      );
    }
    if (wants("wireframes-index-trailing-slash")) {
      const trailing = await page.request.get("/wireframes/");
      assert.equal(
        trailing.status(),
        200,
        `${id}: /wireframes/ answered ${trailing.status()}, not the index`
      );
      const body = await trailing.text();
      assert.match(
        body,
        /3 items\./u,
        `${id}: /wireframes/ served no wireframes index`
      );
      assert.match(
        body,
        /Hub nav layout/u,
        `${id}: /wireframes/ served no wireframes index`
      );
      await record(
        "hub: the wireframes index keeps its trailing slash",
        "wireframes-index-trailing-slash"
      );
    }
    if (wants("wireframes-scope")) {
      if (!wants("wireframes-index")) {
        await page.goto("/wireframes", { waitUntil: "networkidle" });
        await heading("Wireframes").waitFor();
      }
      for (const name of ["Client pricing review", "Motion study"]) {
        assert.equal(
          await label(name).count(),
          0,
          `${id}: ${name} reached the wireframes index`
        );
      }
      await record(
        "hub: wireframes index keeps report and exploration items off its list",
        "wireframes-scope"
      );
    }
    if (wants("wireframes-item")) {
      if (!wants("wireframes-index")) {
        await page.goto("/wireframes", { waitUntil: "networkidle" });
        await heading("Wireframes").waitFor();
      }
      await openStoredItem(
        page,
        record,
        id,
        "wireframes-item",
        "Hub nav layout",
        "/wireframes/5d2a8c41-hub-nav-layout.html",
        "Fixture hub nav body.",
        "wireframe-item",
        false
      );
    }
    await driveItems(page, record, id);
  } else {
    if (wants("home-empty")) {
      await page.getByText("No explorations yet.", { exact: true }).waitFor();
      await page.getByText("No reports yet.", { exact: true }).waitFor();
      assert.equal(await label("Motion study").count(), 0);
      assert.equal(await label("Client pricing review").count(), 0);
      assert.equal(await label("All 0").count(), hubSections.length);
      await record(
        "hub: empty home says a section holds nothing",
        "home-empty"
      );
    }
    if (wants("reports-index-empty")) {
      await page.goto("/reports", { waitUntil: "networkidle" });
      await heading("Reports").waitFor();
      await page.getByText("0 items.", { exact: false }).waitFor();
      await page.getByText("No reports yet.", { exact: true }).waitFor();
      await record(
        "hub: empty reports index says 0 items",
        "reports-index-empty"
      );
    }
    if (wants("wireframes-index-empty")) {
      await page.goto("/wireframes", { waitUntil: "networkidle" });
      await heading("Wireframes").waitFor();
      await page.getByText("0 items.", { exact: false }).waitFor();
      await page.getByText("No wireframes yet.", { exact: true }).waitFor();
      await record(
        "hub: empty wireframes index says 0 items",
        "wireframes-index-empty"
      );
    }
    if (wants("explorations-index-empty")) {
      await page.goto("/explorations", { waitUntil: "networkidle" });
      await heading("Explorations").waitFor();
      await page.getByText("0 items.", { exact: false }).waitFor();
      await page.getByText("No explorations yet.", { exact: true }).waitFor();
      await record(
        "hub: empty explorations index says 0 items",
        "explorations-index-empty"
      );
    }
    if (wants("not-found")) {
      expectingMissingPage = true;
      const response = await page.goto(expectedNotFound, {
        waitUntil: "networkidle",
      });
      assert.equal(
        response.status(),
        404,
        `${id}: an unknown URL answered ${response.status()}`
      );
      await page
        .getByRole("heading", { name: "Page not found", exact: true })
        .waitFor();
      await page
        .getByRole("link", { name: "Go to the home page.", exact: true })
        .click();
      await heading("Software Factory Companion").waitFor();
      expectingMissingPage = false;
      await record(
        "missing: an unknown URL answers 404 with a way home",
        "not-found"
      );
    }
  }
}

async function driveShare(baseURL) {
  const api = await request.newContext({ baseURL });
  const entry = {
    id: "seeded-share",
    status: "running",
    actions: [],
    errors: [],
  };
  result.cases.push(entry);
  const record = (action, journey, path) =>
    entry.actions.push({
      action,
      dimensions: null,
      journey,
      url: `${baseURL}${path}`,
    });
  const auth = { authorization: `Bearer ${shareToken}` };
  const html =
    '<!doctype html><html lang="en"><body><p>Verification publish body.</p></body></html>';
  const path = "/explorations/verify-publish.html";
  const url = "https://yeoux.net/explorations/verify-publish.html";
  try {
    if (wants("share-auth")) {
      const put = await api.put(path, {
        data: html,
        headers: { "content-type": "text/html" },
      });
      assert.equal(
        put.status(),
        401,
        "an unauthorised publish must answer 401"
      );
      const removal = await api.delete(path);
      assert.equal(
        removal.status(),
        401,
        "an unauthorised delete must answer 401"
      );
      record(
        "share: a write without the bearer token answers 401",
        "share-auth",
        path
      );
    }
    if (wants("share-validate")) {
      const date = await api.put(path, {
        data: html,
        headers: { ...auth, "x-date": "17/10/2026" },
      });
      assert.equal(date.status(), 400, "a malformed date must answer 400");
      assert.match(await date.text(), /X-Date must look like 2026-10-17/u);
      const project = await api.put(path, {
        data: html,
        headers: { ...auth, "x-project": "Yeo UX" },
      });
      assert.equal(
        project.status(),
        400,
        "a malformed project must answer 400"
      );
      assert.match(
        await project.text(),
        /X-Project must be lowercase letters, digits and dashes/u
      );
      const slug = await api.put("/reports/bad%24slug.html", {
        data: html,
        headers: auth,
      });
      assert.equal(slug.status(), 400, "an invalid slug must answer 400");
      assert.match(await slug.text(), /Invalid slug/u);
      record(
        "share: malformed date, project and slug answer 400 with the reason",
        "share-validate",
        path
      );
    }
    if (wants("share-publish") || wants("share-delete")) {
      const publish = await api.put(path, {
        data: html,
        headers: {
          ...auth,
          "content-type": "text/html",
          "x-date": "2026-11-16",
          "x-project": "verify",
          "x-title": "Verification publish",
        },
      });
      assert.equal(publish.status(), 200, "a valid publish must answer 200");
      assert.deepEqual(await publish.json(), { url });
      const listed = await (await api.get("/explorations")).text();
      assert.ok(listed.includes("Verification publish"), "publish is missing");
      assert.ok(
        listed.includes("verify · 2026-11-16"),
        "publish date is missing"
      );
      assert.ok(
        listed.includes("11 items."),
        "publish did not reach the index"
      );
      if (wants("share-publish")) {
        record(
          "share: a publish appears on the explorations index",
          "share-publish",
          path
        );
      }
      if (wants("share-delete")) {
        const removal = await api.delete(path, { headers: auth });
        assert.equal(removal.status(), 200, "a valid delete must answer 200");
        assert.deepEqual(await removal.json(), { deleted: true, url });
        const afterDelete = await (await api.get("/explorations")).text();
        assert.ok(
          !afterDelete.includes("Verification publish"),
          "the deleted item is still listed"
        );
        assert.ok(
          afterDelete.includes("10 items."),
          "the delete left the count"
        );
        const again = await api.delete(path, { headers: auth });
        assert.equal(again.status(), 404, "a second delete must answer 404");
        record(
          "share: a delete removes the item and its listing",
          "share-delete",
          path
        );
      }
    }
    entry.status = "passed";
  } catch (error) {
    entry.status = "failed";
    entry.error = error.stack;
    throw error;
  } finally {
    await api.dispose();
    await writeFile(
      join(proof, "seeded-share.json"),
      JSON.stringify(entry, null, 2)
    );
  }
}

let browser;
async function interrupted(signal) {
  result.status = "failed";
  result.error = `Verification interrupted by ${signal}`;
  await Promise.all([...children].map(stop));
  await browser?.close();
  await writeFile(join(proof, "result.json"), JSON.stringify(result, null, 2));
  process.exit(signal === "SIGINT" ? 130 : 143);
}
process.once("SIGTERM", () => {
  void interrupted("SIGTERM");
});
process.once("SIGINT", () => {
  void interrupted("SIGINT");
});
try {
  result.revision = (
    await readFile(join(proof, "revision.txt"), "utf8")
  ).trim();
  journeyIds = await featureJourneyIds();
  await assertFeatureGates(journeyIds);
  if (runSeeded || runEmpty || runSparse) browser = await chromium.launch();
  for (const state of ["seeded", "empty", "sparse"]) {
    const wanted = { empty: runEmpty, seeded: runSeeded, sparse: runSparse }[
      state
    ];
    if (!wanted) continue;
    const feed = join(site, "apps/web/content/feed/factory.json");
    const chatsFeed = join(site, "apps/web/content/feed/chats.json");
    const hub = join(site, "apps/web/content/hub");
    await mkdir(join(site, "apps/web/content/feed"), { recursive: true });
    await rm(hub, { recursive: true, force: true });
    if (state === "seeded") {
      await copyFile(fixture, feed);
      await cp(fixtureHub, hub, { recursive: true });
      await writeFile(
        chatsFeed,
        chatsSnapshot(await readFile(fixtureChats, "utf8"))
      );
    } else if (state === "sparse") {
      await writeFile(feed, sparseFeed(await readFile(fixture, "utf8")));
      await writeFile(
        chatsFeed,
        chatsSnapshot(await readFile(fixtureChats, "utf8"), true)
      );
    } else {
      await rm(feed, { force: true });
      await rm(chatsFeed, { force: true });
    }
    const build = start(
      ["--filter", "@sf-companion/web", "build"],
      `${state}-build.log`
    );
    const built = await build.done;
    children.delete(build);
    assert.equal(
      built.code,
      0,
      `${state} build failed; see ${state}-build.log`
    );
    await writeFile(
      join(site, "apps/web/verify.vite.config.ts"),
      `import { mergeConfig } from "vite";
import config from "./vite.config.ts";
export default mergeConfig(config, {
  optimizeDeps: { entries: ["src/client/entry.ts"] },
});
`
    );
    const port = await freePort();
    const url = `http://127.0.0.1:${port}`;
    const dev = start(
      [
        "--filter",
        "@sf-companion/web",
        "dev",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
        "--config",
        "verify.vite.config.ts",
      ],
      `${state}-dev.log`
    );
    try {
      await ready(dev, url);
      for (const width of [1280, 390]) {
        for (const theme of ["light", "dark"])
          await drive(browser, state, width, theme, url);
      }
      if (state === "seeded" && runShare) await driveShare(url);
    } finally {
      await stop(dev);
    }
  }
  if (live && runLive) {
    const context = await request.newContext();
    try {
      const response = await context.get("https://yeoux.net/factory/", {
        maxRedirects: 0,
      });
      assert.ok(
        [301, 302, 303, 307, 308].includes(response.status()),
        "Anonymous live request must redirect"
      );
      const location = new URL(response.headers().location);
      assert.ok(
        location.hostname.endsWith(".cloudflareaccess.com"),
        "Redirect must go to Cloudflare Access"
      );
      assert.ok(
        location.pathname.startsWith("/cdn-cgi/access/login"),
        "Redirect must be an Access login"
      );
      result.live = {
        status: response.status(),
        destination: `${location.origin}${location.pathname}`,
      };
    } finally {
      await context.dispose();
    }
  }
  if (runCli && wants("verifier-selection")) {
    const selection = spawnSync(
      "python3",
      [
        fileURLToPath(new URL("./verifier_selection.py", import.meta.url)),
        site,
      ],
      { encoding: "utf8", timeout: 300_000 }
    );
    const entry = JSON.parse(selection.stdout);
    result.cases.push(entry);
    await writeFile(
      join(proof, "verifier-selection.json"),
      JSON.stringify(entry, null, 2)
    );
    assert.equal(selection.status, 0, entry.error ?? selection.stderr);
    assert.equal(entry.status, "passed");
  }
  assertJourneysRecorded(journeyIds);
  result.status = "passed";
} catch (error) {
  result.status = "failed";
  result.error = error.stack;
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await Promise.all([...children].map(stop));
  await writeFile(join(proof, "result.json"), JSON.stringify(result, null, 2));
  await writeFile(
    join(proof, "traces.json"),
    JSON.stringify(traceIndex(), null, 2)
  );
}
