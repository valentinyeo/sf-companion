import ratCss from "../client/rat.css?raw";

const HTML_TYPE = /^text\/html(?:\s*;|\s*$)/iu;

const CHARSET = /charset\s*=\s*"?(?<charset>[^";\s]+)/iu;

const UTF8_OR_ASCII = /^(?:utf-?8|us-ascii)$/iu;

const THEME_MARKERS = [
  "data-rat-report",
  "@layer rat-base",
  'class="site-nav"',
  "class='site-nav'",
];

const VIEWPORT =
  '<meta name="viewport" content="width=device-width,initial-scale=1">';

const VIEWPORT_META = /<meta[^>]+name=["']?viewport/iu;

const BODY_OPEN = /<body\b[^>]*>/iu;

const BODY_CLOSE = /<\/body>/iu;

const HEAD_CLOSE = /<\/head>/iu;

const MAIN_OPEN = /<main\b/iu;

const HEADER_HTML =
  '<header class="rat-report-header" data-rat-report-nav><nav aria-label="Primary navigation" class="site-nav"><a class="brand" href="/"><strong>Software Factory Companion</strong></a><div class="site-links"><ul><li><a href="/explorations">Explorations</a></li><li><a href="/reports" aria-current="page">Reports</a></li><li><a href="/wireframes">Wireframes</a></li></ul><ul class="rat-ops"><li><a href="/factory">Factory</a></li><li><a href="/usage">Usage</a></li><li><a href="/chats">Chats</a></li></ul></div></nav></header>';

const OVERRIDES = `
html {
  font: 16px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

body {
  background: #fff;
  color: #4c4f69;
  margin: 0;
  max-width: none;
  padding-block: 1rem;
  padding-inline: 0;
}

a {
  color: #1e66f5;
}

.callout {
  border-inline-start: 2px solid var(--accent);
  margin-block: 1rem;
  padding: 0.75rem 1rem;
}

.meta {
  font-size: 0.875rem;
  margin-block-end: 1rem;
  opacity: 0.85;
}

header.rat-report-header {
  margin-block-end: 0.75rem;
}

header.rat-report-header .rat-ops {
  border-inline-start: 1px solid #ccd0da;
  padding-inline-start: 3ch;
}

header.rat-report-header a[aria-current="page"] {
  font-weight: bold;
  text-decoration: none;
}

table,
th,
td {
  border-color: #ccd0da;
}

@media (prefers-color-scheme: dark) {
  body {
    background: #1e1e2e;
    color: #cdd6f4;
  }

  a {
    color: #89b4fa;
  }

  header.rat-report-header .rat-ops {
    border-inline-start-color: #45475a;
  }

  table,
  th,
  td {
    background: transparent !important;
    border-color: #45475a !important;
    color: inherit !important;
  }
}
`;

const STYLE_BLOCK = `<style data-rat-report>${ratCss}${OVERRIDES}</style>`;

export const isHtmlContentType = (contentType?: string): boolean => {
  if (contentType === undefined || !HTML_TYPE.test(contentType)) {
    return false;
  }

  const declared = CHARSET.exec(contentType);

  const charset =
    declared === null ? "utf-8" : (declared.groups?.charset ?? "utf-8");

  return UTF8_OR_ASCII.test(charset);
};

export const isAlreadyThemed = (source: string): boolean =>
  THEME_MARKERS.some((marker) => source.includes(marker));

export const styleReportHtml = (source: string): string => {
  if (isAlreadyThemed(source)) {
    return source;
  }

  const bodyOpen = BODY_OPEN.exec(source);
  const bodyClose = BODY_CLOSE.exec(source);

  if (
    bodyOpen === null ||
    bodyClose === null ||
    bodyClose.index < bodyOpen.index + bodyOpen[0].length
  ) {
    return source;
  }

  const headClose = HEAD_CLOSE.exec(source);
  const headAt = headClose === null ? bodyOpen.index : headClose.index;
  const bodyAt = bodyOpen.index + bodyOpen[0].length;
  const inner = source.slice(bodyAt, bodyClose.index);

  const body = MAIN_OPEN.test(inner)
    ? `${HEADER_HTML}${inner}`
    : `${HEADER_HTML}<main>${inner}</main>`;

  const viewport = VIEWPORT_META.test(source) ? "" : VIEWPORT;
  const preamble = `${viewport}${STYLE_BLOCK}`;
  const head = source.slice(0, headAt);
  const opening = source.slice(headAt, bodyAt);
  const rest = source.slice(bodyClose.index);

  return `${head}${preamble}${opening}${body}${rest}`;
};
