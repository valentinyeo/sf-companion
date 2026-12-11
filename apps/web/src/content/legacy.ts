import { Effect, Option } from "effect";

import type { HubFailure, HubStore } from "./hub.js";
import type { SectionValue } from "./item.js";

const LEGACY_HOST = "admin.yeoux.net";

const LEGACY_KEY = /^p\/(?<hash>[0-9a-f]{8})\/(?<name>.+)$/u;

const UNSAFE_RUN = /[^A-Za-z0-9._-]+/gu;

const EDGE_DASHES = /^-+|-+$/gu;

const TRAILING_DASHES = /-+$/gu;

const REPORT_SEGMENT = /report|status|audit|review|summary|weekly|monthly/u;

const MAX_EXTENSION = 6;

const MAX_SLUG = 110;

const SECTION_ORDER: readonly SectionValue[] = [
  "reports",
  "explorations",
  "wireframes",
];

export const isLegacyHost = (url: URL): boolean =>
  url.hostname.toLowerCase() === LEGACY_HOST;

const notFound = (): Response => new Response("Not found", { status: 404 });

const movedTo = (location: string): Response =>
  new Response(null, { headers: { Location: location }, status: 301 });

const decodePath = (raw: string): string => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const cleanName = (raw: string): string => {
  const flattened = raw.replaceAll(UNSAFE_RUN, "-").replaceAll(EDGE_DASHES, "");

  return flattened === "" ? "file" : flattened;
};

export const legacySlug = (legacyKey: string): Option.Option<string> => {
  const match = LEGACY_KEY.exec(legacyKey);

  if (match === null) {
    return Option.none();
  }

  const hash = match.groups?.hash ?? "";
  const name = cleanName(match.groups?.name ?? "");
  const dot = name.lastIndexOf(".");
  const keepsExtension = dot > 0 && name.length - dot <= MAX_EXTENSION;
  const ext = keepsExtension ? name.slice(dot) : "";
  const head = keepsExtension ? name.slice(0, dot) : name;
  const trimmed = head.replaceAll(TRAILING_DASHES, "");

  const stem = (trimmed === "" ? "file" : trimmed).slice(
    0,
    MAX_SLUG - ext.length
  );

  return Option.some(`${hash}-${stem}${ext}`);
};

export const legacySection = (legacyKey: string): SectionValue => {
  const segment = legacyKey.split("/").at(-1) ?? "";

  return REPORT_SEGMENT.test(segment.toLowerCase())
    ? "reports"
    : "explorations";
};

const locate = (
  store: HubStore,
  preferred: SectionValue,
  slug: string
): Effect.Effect<Response, HubFailure> =>
  Effect.gen(function* locateStoredSection() {
    const ordered = [
      preferred,
      ...SECTION_ORDER.filter((section) => section !== preferred),
    ];

    for (const section of ordered) {
      if (yield* store.has(section, slug)) {
        return movedTo(`https://yeoux.net/${section}/${slug}`);
      }
    }

    return notFound();
  });

export const legacyRedirect = (
  store: HubStore,
  url: URL
): Effect.Effect<Response, HubFailure> => {
  if (url.pathname === "/") {
    return Effect.succeed(movedTo("https://yeoux.net/"));
  }

  const legacyKey = decodePath(url.pathname.slice(1));

  return Option.match(legacySlug(legacyKey), {
    onNone: () => Effect.succeed(notFound()),
    onSome: (slug) => locate(store, legacySection(legacyKey), slug),
  });
};
