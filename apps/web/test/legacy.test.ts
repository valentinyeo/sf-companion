import { describe, expect, it } from "@effect/vitest";
import { Effect, Option } from "effect";

import type { HubStore } from "../src/content/hub.js";
import {
  isLegacyHost,
  legacyRedirect,
  legacySection,
  legacySlug,
} from "../src/content/legacy.js";

const storeHolding = (keys: readonly string[]): HubStore => {
  const held = new Set(keys);

  return {
    get: () => Effect.succeed(Option.none()),
    has: (section, slug) => Effect.succeed(held.has(`${section}/${slug}`)),
    list: Effect.succeed([]),
    put: () => Effect.void,
    remove: () => Effect.succeed(false),
  };
};

const redirect = (store: HubStore, path: string) =>
  legacyRedirect(store, new URL(`https://admin.yeoux.net${path}`));

const PRICING = "reports/4b7c1d2e-client-pricing.html";

describe("the legacy admin host", () => {
  it("matches admin.yeoux.net alone", () => {
    expect(isLegacyHost(new URL("https://admin.yeoux.net/p/x.html"))).toBe(
      true
    );
    expect(isLegacyHost(new URL("https://ADMIN.yeoux.net/"))).toBe(true);
    expect(isLegacyHost(new URL("https://yeoux.net/p/x.html"))).toBe(false);
    expect(isLegacyHost(new URL("https://admin.yeoux.net.evil.com/"))).toBe(
      false
    );
  });
});

describe("the legacy key", () => {
  it("becomes a hash prefixed hub slug", () => {
    const slug = Option.getOrNull(
      legacySlug("p/4b7c1d2e/Client pricing review.html")
    );

    expect(slug).toBe("4b7c1d2e-Client-pricing-review.html");
  });

  it("keeps a short extension", () => {
    const slug = Option.getOrNull(legacySlug("p/4b7c1d2e/q3 & q4.PDF"));

    expect(slug).toBe("4b7c1d2e-q3-q4.PDF");
  });

  it("drops an extension longer than six characters", () => {
    const slug = Option.getOrNull(legacySlug("p/4b7c1d2e/notes.longer"));

    expect(slug).toBe("4b7c1d2e-notes.longer");
  });

  it("trims the dashes a stem ends on", () => {
    const slug = Option.getOrNull(legacySlug("p/4b7c1d2e/report-.html"));

    expect(slug).toBe("4b7c1d2e-report.html");
  });

  it("falls back to file when the name holds nothing safe", () => {
    expect(Option.getOrNull(legacySlug("p/4b7c1d2e/*"))).toBe("4b7c1d2e-file");
  });

  it("holds the whole slug in one hundred and ten characters", () => {
    const long = "a".repeat(200);
    const slug = Option.getOrNull(legacySlug(`p/4b7c1d2e/${long}.html`));

    expect(slug).toBe(`4b7c1d2e-${"a".repeat(105)}.html`);
  });

  it("rejects a key outside the legacy layout", () => {
    expect(Option.isNone(legacySlug("p/4b7c1d2e/"))).toBe(true);
    expect(Option.isNone(legacySlug("reports/client.html"))).toBe(true);
    expect(Option.isNone(legacySlug("p/zzzzzzzz/report.html"))).toBe(true);
  });
});

describe("the legacy section", () => {
  it("reads a report shaped name as a report", () => {
    expect(legacySection("p/4b7c1d2e/weekly-status.html")).toBe("reports");
    expect(legacySection("p/4b7c1d2e/Audit.html")).toBe("reports");
    expect(legacySection("p/4b7c1d2e/summary")).toBe("reports");
  });

  it("reads every other name as an exploration", () => {
    expect(legacySection("p/2a5e8f4d/motion-study.html")).toBe("explorations");
    expect(legacySection("p/2a5e8f4d/latency.html")).toBe("explorations");
  });
});

describe("a legacy redirect", () => {
  it.effect("sends the legacy root to yeoux.net", () =>
    Effect.gen(function* redirectRoot() {
      const response = yield* redirect(storeHolding([]), "/");

      expect(response.status).toBe(301);
      expect(response.headers.get("location")).toBe("https://yeoux.net/");
    })
  );

  it.effect("sends a stored report to its reports URL", () =>
    Effect.gen(function* redirectReport() {
      const path = "/p/4b7c1d2e/client-pricing.html";
      const response = yield* redirect(storeHolding([PRICING]), path);

      expect(response.status).toBe(301);
      expect(response.headers.get("location")).toBe(
        "https://yeoux.net/reports/4b7c1d2e-client-pricing.html"
      );
    })
  );

  it.effect("sends a stored exploration to its explorations URL", () =>
    Effect.gen(function* redirectExploration() {
      const path = "/p/2a5e8f4d/motion-study.html";
      const held = "explorations/2a5e8f4d-motion-study.html";
      const response = yield* redirect(storeHolding([held]), path);

      expect(response.status).toBe(301);
      expect(response.headers.get("location")).toBe(
        "https://yeoux.net/explorations/2a5e8f4d-motion-study.html"
      );
    })
  );

  it.effect("falls past the preferred section to a wireframe", () =>
    Effect.gen(function* redirectWireframe() {
      const path = "/p/5d2a8c41/hub-nav-layout.html";
      const held = "wireframes/5d2a8c41-hub-nav-layout.html";
      const response = yield* redirect(storeHolding([held]), path);

      expect(response.status).toBe(301);
      expect(response.headers.get("location")).toBe(
        "https://yeoux.net/wireframes/5d2a8c41-hub-nav-layout.html"
      );
    })
  );

  it.effect("answers 404 for a key no section holds", () =>
    Effect.gen(function* missStoredKey() {
      const response = yield* redirect(storeHolding([PRICING]), "/p/00/x.html");

      expect(response.status).toBe(404);
      expect(yield* Effect.promise(() => response.text())).toBe("Not found");
    })
  );

  it.effect("answers 404 for a path outside the legacy layout", () =>
    Effect.gen(function* missLegacyKey() {
      const response = yield* redirect(storeHolding([PRICING]), "/a/b.html");

      expect(response.status).toBe(404);
      expect(yield* Effect.promise(() => response.text())).toBe("Not found");
    })
  );
});
