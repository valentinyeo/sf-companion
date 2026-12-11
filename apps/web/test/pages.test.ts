import { describe, expect, it } from "@effect/vitest";
import { Effect, Option, Schema } from "effect";
import {
  expect as expectElement,
  given,
  role,
  scene,
  text,
} from "foldkit/scene";

import { Message } from "../src/client/app/message.js";
import { initialModel } from "../src/client/app/model.js";
import { update } from "../src/client/app/update.js";
import { contentTypeOf, isValidSlug } from "../src/content/hub.js";
import {
  Item,
  itemOf,
  itemsForProject,
  itemsIn,
  projectsOf,
  titleFromSlug,
} from "../src/content/item.js";
import type { ItemValue } from "../src/content/item.js";
import { view } from "../src/features/page.js";
import { SiteRoute } from "../src/features/route.js";

const financeReport = itemOf(
  "reports",
  "7a7420f9-finance-triage-2026-11-19.html",
  {
    date: "2026-11-19",
    project: "finance",
    title: "Finance triage 2026-11-19",
  },
  "2026-11-19T09:00:00.000Z"
);

const quoteReport = itemOf(
  "reports",
  "5ee43a0a-matt-quote.html",
  { date: "2026-10-29", project: "clickshades", title: "Matt rebrand quote" },
  "2026-10-29T09:00:00.000Z"
);

const exploration = itemOf(
  "explorations",
  "1f3069d2-shipping.html",
  { date: "2026-11-08", project: "" },
  "2026-11-08T09:00:00.000Z"
);

const wireframe = itemOf(
  "wireframes",
  "3b9c2e71-checkout-flow.html",
  { date: "2026-12-01", project: "finance", title: "Checkout flow draft" },
  "2026-12-01T09:00:00.000Z"
);

const listed: readonly ItemValue[] = [
  financeReport,
  quoteReport,
  exploration,
  wireframe,
];

describe("hub pages", () => {
  it.effect("lists every kept report on its own index", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: listed, route: SiteRoute.List({ section: "reports" }) },
            Option.none()
          )
        ),
        expectElement(role("heading", { name: "Reports" })).toExist(),
        expectElement(text("2 items.", { exact: false })).toExist(),
        expectElement(
          role("link", { name: "Finance triage 2026-11-19" })
        ).toExist(),
        expectElement(role("link", { name: "Matt rebrand quote" })).toExist(),
        expectElement(text("finance · 2026-11-19")).toExist()
      );
    })
  );

  it.effect("keeps explorations off the reports index", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            {
              items: listed,
              route: SiteRoute.List({ section: "explorations" }),
            },
            Option.none()
          )
        ),
        expectElement(role("heading", { name: "Explorations" })).toExist(),
        expectElement(role("link", { name: "Shipping" })).toExist(),
        expectElement(
          role("link", { name: "Matt rebrand quote" })
        ).not.toExist()
      );
    })
  );

  it.effect("shows both sections and their newest rows on the home page", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: listed, route: SiteRoute.Home() },
            Option.none()
          )
        ),
        expectElement(
          role("heading", { name: "Software Factory Companion" })
        ).toExist(),
        expectElement(role("combobox", { name: "Project" })).toHaveValue(""),
        expectElement(role("link", { name: "Clear" })).not.toExist(),
        expectElement(role("heading", { name: "Explorations" })).toExist(),
        expectElement(role("heading", { name: "Reports" })).toExist(),
        expectElement(role("heading", { name: "Factory" })).toExist(),
        expectElement(role("heading", { name: "Usage" })).toExist(),
        expectElement(
          role("link", { name: "Finance triage 2026-11-19" })
        ).toExist(),
        expectElement(role("link", { name: "All 2" })).toExist()
      );
    })
  );

  it.effect("links Usage from primary navigation on an index page", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.List({ section: "reports" }) },
            Option.none()
          )
        ),
        expectElement(
          role("navigation", { name: "Primary navigation" })
        ).toExist(),
        expectElement(role("link", { name: "Usage" })).toExist(),
        expectElement(role("link", { name: "Factory" })).toExist()
      );
    })
  );

  it.effect("says so when a section holds nothing", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.List({ section: "reports" }) },
            Option.none()
          )
        ),
        expectElement(text("No reports yet.")).toExist()
      );
    })
  );

  it.effect("lists wireframes on their own index and nothing else", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: listed, route: SiteRoute.List({ section: "wireframes" }) },
            Option.none()
          )
        ),
        expectElement(role("heading", { name: "Wireframes" })).toExist(),
        expectElement(text("1 items.", { exact: false })).toExist(),
        expectElement(role("link", { name: "Checkout flow draft" })).toExist(),
        expectElement(
          role("link", { name: "Finance triage 2026-11-19" })
        ).not.toExist(),
        expectElement(role("link", { name: "Shipping" })).not.toExist()
      );
    })
  );

  it.effect("keeps wireframes off the reports and explorations indexes", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: listed, route: SiteRoute.List({ section: "reports" }) },
            Option.none()
          )
        ),
        expectElement(
          role("link", { name: "Checkout flow draft" })
        ).not.toExist()
      );
      scene(
        { update, view },
        given(
          initialModel(
            {
              items: listed,
              route: SiteRoute.List({ section: "explorations" }),
            },
            Option.none()
          )
        ),
        expectElement(
          role("link", { name: "Checkout flow draft" })
        ).not.toExist()
      );
    })
  );

  it.effect("says so when the wireframes index holds nothing", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.List({ section: "wireframes" }) },
            Option.none()
          )
        ),
        expectElement(text("No wireframes yet.")).toExist(),
        expectElement(text("0 items.", { exact: false })).toExist()
      );
    })
  );

  it.effect("shows wireframes beside the other sections on the home page", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: listed, route: SiteRoute.Home() },
            Option.none()
          )
        ),
        expectElement(role("heading", { name: "Wireframes" })).toExist(),
        expectElement(role("link", { name: "Checkout flow draft" })).toExist(),
        expectElement(role("heading", { name: "Chats" })).toExist()
      );
    })
  );

  it.effect("groups the library and ops links and marks the open one", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: [], route: SiteRoute.List({ section: "wireframes" }) },
            Option.none()
          )
        ),
        expectElement(
          role("link", { current: "page", name: "Wireframes" })
        ).toExist(),
        expectElement(
          role("link", { current: "page", name: "Reports" })
        ).not.toExist(),
        expectElement(role("link", { name: "Explorations" })).toExist(),
        expectElement(role("link", { name: "Chats" })).toExist()
      );
      scene(
        { update, view },
        given(
          initialModel({ items: [], route: SiteRoute.Burn() }, Option.none())
        ),
        expectElement(
          role("link", { current: "page", name: "Usage" })
        ).toExist()
      );
      scene(
        { update, view },
        given(
          initialModel({ items: [], route: SiteRoute.Home() }, Option.none())
        ),
        expectElement(
          role("link", { current: "page", name: "Factory" })
        ).not.toExist()
      );
    })
  );

  it.effect("filters the home page to the chosen project", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: listed, project: "finance", route: SiteRoute.Home() },
            Option.none()
          )
        ),
        expectElement(role("combobox", { name: "Project" })).toHaveValue(
          "finance"
        ),
        expectElement(role("option", { name: "All projects (4)" })).toExist(),
        expectElement(role("option", { name: "finance (2)" })).toExist(),
        expectElement(role("option", { name: "clickshades (1)" })).toExist(),
        expectElement(role("link", { name: "Clear" })).toExist(),
        expectElement(
          role("link", { name: "Finance triage 2026-11-19" })
        ).toExist(),
        expectElement(role("link", { name: "Checkout flow draft" })).toExist(),
        expectElement(
          role("link", { name: "Matt rebrand quote" })
        ).not.toExist(),
        expectElement(role("link", { name: "Shipping" })).not.toExist()
      );
    })
  );

  it.effect("filters a section index to the chosen project", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            {
              items: listed,
              project: "clickshades",
              route: SiteRoute.List({ section: "reports" }),
            },
            Option.none()
          )
        ),
        expectElement(
          text("1 items in clickshades.", { exact: false })
        ).toExist(),
        expectElement(role("combobox", { name: "Project" })).toHaveValue(
          "clickshades"
        ),
        expectElement(role("option", { name: "All projects (2)" })).toExist(),
        expectElement(role("option", { name: "clickshades (1)" })).toExist(),
        expectElement(role("option", { name: "finance (1)" })).toExist(),
        expectElement(role("link", { name: "Clear" })).toExist(),
        expectElement(role("link", { name: "Matt rebrand quote" })).toExist(),
        expectElement(
          role("link", { name: "Finance triage 2026-11-19" })
        ).not.toExist()
      );
    })
  );

  it.effect("keeps a project the page does not list selectable", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            { items: listed, project: "oldrepo", route: SiteRoute.Home() },
            Option.none()
          )
        ),
        expectElement(role("combobox", { name: "Project" })).toHaveValue(
          "oldrepo"
        ),
        expectElement(role("option", { name: "oldrepo (0)" })).toExist(),
        expectElement(role("link", { name: "Clear" })).toExist()
      );
    })
  );

  it.effect("hides the project filter when no item names a project", () =>
    Effect.sync(() => {
      scene(
        { update, view },
        given(
          initialModel(
            {
              items: listed,
              route: SiteRoute.List({ section: "explorations" }),
            },
            Option.none()
          )
        ),
        expectElement(role("combobox", { name: "Project" })).not.toExist()
      );
    })
  );

  it.effect("navigates when a project is chosen and when it is cleared", () =>
    Effect.sync(() => {
      const model = initialModel(
        { items: listed, route: SiteRoute.Home() },
        Option.none()
      );

      const chosen = update(
        model,
        Message.SelectedProject({ path: "/", project: "finance" })
      );

      expect(chosen.model.project).toBe("finance");
      expect(chosen.commands?.[0]?.name).toBe("NavigateProject");
      expect(chosen.commands?.[0]?.args).toEqual({ href: "/?project=finance" });

      const cleared = update(
        chosen.model,
        Message.SelectedProject({ path: "/", project: "" })
      );

      expect(cleared.model.project).toBe("");
      expect(cleared.commands?.[0]?.args).toEqual({ href: "/" });
    })
  );

  it.effect("names an item from its slug when metadata has no title", () =>
    Effect.sync(() => {
      expect(titleFromSlug("7a7420f9-finance-triage-2026-11-19.html")).toBe(
        "Finance triage 2026 11 19"
      );
      expect(itemsIn(listed, "reports").length).toBe(2);
      expect(financeReport.project).toBe("finance");
      expect(projectsOf(listed)).toEqual(["clickshades", "finance"]);
      expect(itemsForProject(listed, "")).toEqual(listed);
      expect(itemsForProject(listed, "finance")).toEqual([
        financeReport,
        wireframe,
      ]);
    })
  );

  it.effect("decodes the item schema the flags carry", () =>
    Effect.gen(function* decodeItem() {
      const decoded = yield* Schema.decodeEffect(Item)(financeReport);

      expect(decoded.slug).toBe(financeReport.slug);
      expect(decoded.date).toBe("2026-11-19");
    })
  );

  it.effect("serves only slugs the share surface accepts", () =>
    Effect.sync(() => {
      expect(isValidSlug("7a7420f9-finance-triage-2026-11-19.html")).toBe(true);
      expect(isValidSlug("../secret")).toBe(false);
      expect(isValidSlug("a/b")).toBe(false);
      expect(contentTypeOf("a.html")).toBe("text/html; charset=utf-8");
      expect(contentTypeOf("a.bin")).toBeUndefined();
    })
  );
});
