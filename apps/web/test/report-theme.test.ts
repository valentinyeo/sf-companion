import { describe, expect, it } from "@effect/vitest";
import { Effect, Option } from "effect";

import type { HubStore } from "../src/content/hub.js";
import {
  isAlreadyThemed,
  isHtmlContentType,
  styleReportHtml,
} from "../src/content/report-theme.js";
import { serveItem } from "../src/content/share.js";

const HTML = "text/html; charset=utf-8";

const PLAIN = [
  "<!doctype html>",
  '<html lang="en">',
  "<head><title>Plain</title></head>",
  "<body><h1>Plain report</h1><p>Body.</p></body>",
  "</html>",
].join("");

const WITH_MAIN = [
  "<!doctype html>",
  '<html lang="en">',
  "<head><title>Framed</title></head>",
  "<body><main><h1>Framed</h1></main></body>",
  "</html>",
].join("");

const WITH_VIEWPORT = [
  "<!doctype html>",
  '<html lang="en">',
  '<head><meta name="viewport" content="width=device-width"></head>',
  "<body><p>Narrow ready</p></body>",
  "</html>",
].join("");

const THEMED = [
  "<!doctype html>",
  '<html lang="en">',
  "<head><style data-rat-report>@layer rat-base</style></head>",
  "<body><main><p>Themed</p></main></body>",
  "</html>",
].join("");

const bufferOf = (text: string): ArrayBuffer => {
  const encoded = new TextEncoder().encode(text);
  const buffer = new ArrayBuffer(encoded.byteLength);

  new Uint8Array(buffer).set(encoded);

  return buffer;
};

const byteLengthOf = (text: string): number =>
  new TextEncoder().encode(text).byteLength;

const storeWith = (
  bytes: ArrayBuffer,
  contentType: string | undefined
): HubStore => ({
  get: () => Effect.succeed(Option.some({ bytes, contentType })),
  has: () => Effect.succeed(true),
  list: Effect.succeed([]),
  put: () => Effect.void,
  remove: () => Effect.succeed(false),
});

describe("the report content type", () => {
  it("accepts HTML declared as UTF-8, US-ASCII, or not at all", () => {
    expect(isHtmlContentType("text/html; charset=utf-8")).toBe(true);
    expect(isHtmlContentType("text/html;charset=UTF-8")).toBe(true);
    expect(isHtmlContentType("text/html; charset=us-ascii")).toBe(true);
    expect(isHtmlContentType("text/html")).toBe(true);
  });

  it("rejects another charset or another type", () => {
    expect(isHtmlContentType("text/html; charset=latin1")).toBe(false);
    expect(isHtmlContentType("text/markdown; charset=utf-8")).toBe(false);
    expect(isHtmlContentType()).toBe(false);
  });
});

describe("the report theme", () => {
  it("wraps plain HTML in the site shell", () => {
    const styled = styleReportHtml(PLAIN);

    expect(styled).toContain("data-rat-report");
    expect(styled).toContain("Primary navigation");
    expect(styled).toContain('<meta name="viewport"');
    expect(styled).toContain("<main><h1>Plain report</h1>");
  });

  it("keeps a report that already holds a main", () => {
    const styled = styleReportHtml(WITH_MAIN);

    expect(styled.split("<main").length).toBe(2);
    expect(styled).toContain('<header class="rat-report-header"');
  });

  it("skips the viewport meta a report already declares", () => {
    const styled = styleReportHtml(WITH_VIEWPORT);

    expect(styled.split('name="viewport"').length).toBe(2);
  });

  it("leaves an already themed report untouched", () => {
    expect(isAlreadyThemed(THEMED)).toBe(true);
    expect(styleReportHtml(THEMED)).toBe(THEMED);
  });

  it("is idempotent on the page it produces", () => {
    const styled = styleReportHtml(PLAIN);

    expect(styleReportHtml(styled)).toBe(styled);
  });

  it("leaves a fragment without a body untouched", () => {
    expect(styleReportHtml("<p>No shell</p>")).toBe("<p>No shell</p>");
  });

  it("recognises each theme marker", () => {
    expect(isAlreadyThemed("@layer rat-base {}")).toBe(true);
    expect(isAlreadyThemed("class='site-nav'")).toBe(true);
    expect(isAlreadyThemed(PLAIN)).toBe(false);
    expect(isAlreadyThemed(WITH_MAIN)).toBe(false);
  });
});

describe("serving a stored item", () => {
  it.effect("styles a report and reports its served length", () =>
    Effect.gen(function* serveStyledReport() {
      const store = storeWith(bufferOf(PLAIN), HTML);
      const response = yield* serveItem(store, "reports", "a.html", false);
      const html = yield* Effect.promise(() => response.text());
      const length = response.headers.get("content-length");

      expect(html).toContain("Primary navigation");
      expect(length).toBe(String(byteLengthOf(html)));
    })
  );

  it.effect("reports the same length for HEAD and sends no body", () =>
    Effect.gen(function* serveReportHead() {
      const store = storeWith(bufferOf(PLAIN), HTML);
      const get = yield* serveItem(store, "reports", "a.html", false);
      const head = yield* serveItem(store, "reports", "a.html", true);
      const body = yield* Effect.promise(() => head.text());

      expect(body).toBe("");
      expect(head.headers.get("content-length")).toBe(
        get.headers.get("content-length")
      );
    })
  );

  it.effect("serves an exploration verbatim", () =>
    Effect.gen(function* serveExploration() {
      const store = storeWith(bufferOf(PLAIN), HTML);
      const item = yield* serveItem(store, "explorations", "a.html", false);
      const html = yield* Effect.promise(() => item.text());

      expect(html).toBe(PLAIN);
    })
  );

  it.effect("serves a wireframe verbatim", () =>
    Effect.gen(function* serveWireframe() {
      const store = storeWith(bufferOf(PLAIN), HTML);
      const item = yield* serveItem(store, "wireframes", "a.html", false);
      const html = yield* Effect.promise(() => item.text());

      expect(html).toBe(PLAIN);
    })
  );

  it.effect("serves a PNG under a report URL verbatim", () =>
    Effect.gen(function* servePng() {
      const bytes = bufferOf("PNG bytes");
      const store = storeWith(bytes, "image/png");
      const item = yield* serveItem(store, "reports", "a.png", false);
      const served = yield* Effect.promise(() => item.arrayBuffer());
      const length = item.headers.get("content-length");

      expect(item.headers.get("content-type")).toBe("image/png");
      expect(served.byteLength).toBe(bytes.byteLength);
      expect(length).toBe(String(bytes.byteLength));
    })
  );
});
