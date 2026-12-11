import * as stylex from "@stylexjs/stylex";
import { Array } from "effect";
import type { Document, Html, HtmlBuilder } from "foldkit/html";

import { Message } from "../client/app/message.js";
import type { AppMessage } from "../client/app/message.js";
import type { AppModel } from "../client/app/model.js";
import {
  itemsForProject,
  itemsIn,
  projectsOf,
  titleFromSlug,
} from "../content/item.js";
import type { ItemValue, SectionValue } from "../content/item.js";
import { burnView } from "./burn.js";
import { chatsView } from "./chats.js";
import { factoryView } from "./factory.js";
import { hubStyles } from "./hub.stylex.js";
import { readerStyles } from "./reader.stylex.js";
import {
  chatsRouter,
  entryPath,
  factoryRouter,
  homeRouter,
  listPath,
  SiteRoute,
  usageRouter,
} from "./route.js";
import type { SiteRouteValue } from "./route.js";
import { usageView } from "./usage.js";

const SITE_NAME = "Software Factory Companion";

const HOME_LIMIT = 5;

const SECTION_TEXT: Readonly<
  Record<
    SectionValue,
    { readonly blurb: string; readonly empty: string; readonly name: string }
  >
> = {
  explorations: {
    blurb: "Research, plans and experiments, newest first.",
    empty: "No explorations yet.",
    name: "Explorations",
  },
  reports: {
    blurb: "Finished reports and status pages, newest first.",
    empty: "No reports yet.",
    name: "Reports",
  },
  wireframes: {
    blurb: "Quick HTML drafts, layouts and clickable wireframes, newest first.",
    empty: "No wireframes yet.",
    name: "Wireframes",
  },
};

const LIBRARY: readonly SectionValue[] = [
  "explorations",
  "reports",
  "wireframes",
];

type NavTarget = SectionValue | "chats" | "factory" | "none" | "usage";

interface OpsLink {
  readonly href: string;
  readonly name: string;
  readonly target: NavTarget;
}

const OPS_LINKS: readonly OpsLink[] = [
  { href: factoryRouter(), name: "Factory", target: "factory" },
  { href: usageRouter(), name: "Usage", target: "usage" },
  { href: chatsRouter(), name: "Chats", target: "chats" },
];

const className = (...styles: readonly stylex.StyleXStyles[]) =>
  stylex.props(...styles).className ?? "";

const navTargetOf = (route: SiteRouteValue): NavTarget =>
  SiteRoute.match(route, {
    Burn: (): NavTarget => "usage",
    Chats: (): NavTarget => "chats",
    Entry: ({ section }): NavTarget => section,
    Factory: (): NavTarget => "factory",
    Home: (): NavTarget => "none",
    List: ({ section }): NavTarget => section,
    NotFound: (): NavTarget => "none",
    Usage: (): NavTarget => "usage",
  });

const navLink = (
  name: string,
  href: string,
  current: boolean,
  h: HtmlBuilder<AppMessage>
): Html =>
  h.li(
    [],
    [
      h.a(
        current
          ? [
              h.Href(href),
              h.AriaCurrent("page"),
              h.Class(className(hubStyles.current)),
            ]
          : [h.Href(href)],
        [name]
      ),
    ]
  );

const libraryLinks = (active: NavTarget, h: HtmlBuilder<AppMessage>): Html =>
  h.ul(
    [],
    LIBRARY.map((section) =>
      navLink(
        SECTION_TEXT[section].name,
        listPath(section),
        active === section,
        h
      )
    )
  );

const opsLinks = (active: NavTarget, h: HtmlBuilder<AppMessage>): Html =>
  h.ul(
    [h.Class(className(hubStyles.ops))],
    OPS_LINKS.map((link) =>
      navLink(link.name, link.href, active === link.target, h)
    )
  );

const layoutName = (wide: boolean): string => (wide ? "wide" : "bounded");

const layoutStyle = (wide: boolean): stylex.StyleXStyles =>
  wide ? readerStyles.wide : readerStyles.bounded;

const siteHeader = (
  route: SiteRouteValue,
  wide: boolean,
  h: HtmlBuilder<AppMessage>
): Html =>
  h.header(
    [
      h.DataAttribute("layout", layoutName(wide)),
      h.Class(className(layoutStyle(wide), readerStyles.header)),
    ],
    [
      h.nav(
        [h.AriaLabel("Primary navigation"), h.Class("site-nav")],
        [
          h.a(
            [h.Class("brand"), h.Href(homeRouter())],
            [h.strong([], [SITE_NAME])]
          ),
          h.div(
            [h.Class("site-links")],
            [
              libraryLinks(navTargetOf(route), h),
              opsLinks(navTargetOf(route), h),
            ]
          ),
        ]
      ),
    ]
  );

const siteFooter = (wide: boolean, h: HtmlBuilder<AppMessage>): Html =>
  h.footer(
    [
      h.DataAttribute("layout", layoutName(wide)),
      h.Class(className(layoutStyle(wide))),
    ],
    [h.hr([]), h.p([], ["Built with Foldkit, Effect, Alchemy, and StyleX."])]
  );

const itemRow = (item: ItemValue, h: HtmlBuilder<AppMessage>): Html =>
  h.li(
    [h.Key(`${item.section}/${item.slug}`), h.Class(className(hubStyles.row))],
    [
      h.a(
        [
          h.Class(className(hubStyles.title)),
          h.Href(entryPath(item.section, item.slug)),
        ],
        [item.title]
      ),
      h.span(
        [h.Class(className(hubStyles.meta))],
        [item.project === "" ? item.date : `${item.project} · ${item.date}`]
      ),
    ]
  );

const emptyLine = (section: SectionValue, h: HtmlBuilder<AppMessage>): Html =>
  h.p([h.Class(className(hubStyles.empty))], [SECTION_TEXT[section].empty]);

const withProject = (path: string, project: string): string =>
  project === "" ? path : `${path}?project=${encodeURIComponent(project)}`;

const projectClear = (
  path: string,
  model: AppModel,
  h: HtmlBuilder<AppMessage>
): readonly Html[] =>
  model.project === ""
    ? []
    : [
        h.a(
          [h.Href(path), h.Class(className(hubStyles.filterClear))],
          ["Clear"]
        ),
      ];

const projectScopes = (
  projects: readonly string[],
  project: string
): readonly string[] =>
  project === "" || projects.includes(project)
    ? projects
    : [...projects, project];

const projectFilter = (
  path: string,
  items: readonly ItemValue[],
  model: AppModel,
  h: HtmlBuilder<AppMessage>
): readonly Html[] =>
  Array.match(projectsOf(items), {
    onEmpty: () => [],
    onNonEmpty: (projects) => [
      h.form(
        [
          h.Action(path),
          h.Method("get"),
          h.AriaLabel("Project filter"),
          h.Class(className(hubStyles.filterForm)),
        ],
        [
          h.label(
            [
              h.For("project-filter"),
              h.Class(className(hubStyles.filterLabel)),
            ],
            ["Project"]
          ),
          h.select(
            [
              h.Id("project-filter"),
              h.Name("project"),
              h.Value(model.project),
              h.Class(className(hubStyles.filterSelect)),
              h.OnChange((project) =>
                Message.SelectedProject({ path, project })
              ),
            ],
            [
              h.option(
                [h.Value(""), h.Selected(model.project === "")],
                [`All projects (${items.length})`]
              ),
              ...projectScopes(projects, model.project).map((project) =>
                h.option(
                  [h.Value(project), h.Selected(model.project === project)],
                  [`${project} (${itemsForProject(items, project).length})`]
                )
              ),
            ]
          ),
          ...projectClear(path, model, h),
        ]
      ),
    ],
  });

const sectionHeading = (
  section: SectionValue,
  items: readonly ItemValue[],
  project: string,
  h: HtmlBuilder<AppMessage>
): Html =>
  h.div(
    [h.Class(className(hubStyles.heading))],
    [
      h.h2([], [SECTION_TEXT[section].name]),
      h.a(
        [h.Href(withProject(listPath(section), project))],
        [`All ${items.length}`]
      ),
    ]
  );

const homeSection = (
  section: SectionValue,
  model: AppModel,
  h: HtmlBuilder<AppMessage>
): Html => {
  const present = itemsForProject(itemsIn(model.items, section), model.project);

  return h.section(
    [h.Class(className(hubStyles.section))],
    [
      sectionHeading(section, present, model.project, h),
      Array.match(present, {
        onEmpty: () => emptyLine(section, h),
        onNonEmpty: (listed) =>
          h.ul(
            [h.Class(className(hubStyles.rows))],
            listed.slice(0, HOME_LIMIT).map((item) => itemRow(item, h))
          ),
      }),
    ]
  );
};

const homeView = (
  model: AppModel,
  h: HtmlBuilder<AppMessage>
): readonly Html[] => [
  h.h1([], [SITE_NAME]),
  h.p(
    [],
    [
      "Explorations, reports, quick HTML drafts, and wireframes across repos, plus Software Factory ops.",
    ]
  ),
  ...projectFilter(homeRouter(), model.items, model, h),
  ...LIBRARY.map((section) => homeSection(section, model, h)),
  h.section(
    [h.Class(className(hubStyles.section))],
    [
      h.div(
        [h.Class(className(hubStyles.heading))],
        [h.h2([], ["Factory"]), h.a([h.Href(factoryRouter())], ["Open"])]
      ),
      h.p(
        [h.Class(className(hubStyles.empty))],
        ["PRs shipped versus plan burn, and the output and waste tiles."]
      ),
    ]
  ),
  h.section(
    [h.Class(className(hubStyles.section))],
    [
      h.div(
        [h.Class(className(hubStyles.heading))],
        [h.h2([], ["Usage"]), h.a([h.Href(usageRouter())], ["Open"])]
      ),
      h.p(
        [h.Class(className(hubStyles.empty))],
        ["Plan cards, 1h burn and reset lines."]
      ),
    ]
  ),
  h.section(
    [h.Class(className(hubStyles.section))],
    [
      h.div(
        [h.Class(className(hubStyles.heading))],
        [h.h2([], ["Chats"]), h.a([h.Href(chatsRouter())], ["Open"])]
      ),
      h.p(
        [h.Class(className(hubStyles.empty))],
        ["Every live chat on both servers, with its harness, model and effort."]
      ),
    ]
  ),
];

const listView = (
  section: SectionValue,
  model: AppModel,
  h: HtmlBuilder<AppMessage>
): readonly Html[] => {
  const inSection = itemsIn(model.items, section);
  const present = itemsForProject(inSection, model.project);
  const scope = model.project === "" ? "" : ` in ${model.project}`;

  return [
    h.h1([], [SECTION_TEXT[section].name]),
    h.p(
      [h.Class(className(hubStyles.lede))],
      [`${present.length} items${scope}. ${SECTION_TEXT[section].blurb}`]
    ),
    ...projectFilter(listPath(section), inSection, model, h),
    Array.match(present, {
      onEmpty: () => emptyLine(section, h),
      onNonEmpty: (listed) =>
        h.ul(
          [h.Class(className(hubStyles.rows))],
          listed.map((item) => itemRow(item, h))
        ),
    }),
  ];
};

const missingView = (h: HtmlBuilder<AppMessage>): readonly Html[] => [
  h.h1([], ["Page not found"]),
  h.p([], [h.a([h.Href(homeRouter())], ["Go to the home page."])]),
];

const titleOf = (route: SiteRouteValue): string =>
  SiteRoute.match(route, {
    Burn: () => "Token burn",
    Chats: () => "Chats",
    Entry: ({ slug }) => titleFromSlug(slug),
    Factory: () => "Factory",
    Home: () => SITE_NAME,
    List: ({ section }) => SECTION_TEXT[section].name,
    NotFound: () => "Page not found",
    Usage: () => "Usage",
  });

const bodyOf = (
  route: SiteRouteValue,
  model: AppModel,
  h: HtmlBuilder<AppMessage>
): readonly Html[] =>
  SiteRoute.match(route, {
    Burn: () => burnView(model, h),
    Chats: () => chatsView(model, h),
    Entry: () => missingView(h),
    Factory: () => factoryView(model, h),
    Home: () => homeView(model, h),
    List: ({ section }) => listView(section, model, h),
    NotFound: () => missingView(h),
    Usage: () => usageView(model, h),
  });

export const view = (model: AppModel, h: HtmlBuilder<AppMessage>): Document => {
  const wide = SiteRoute.guards.Burn(model.route);

  return {
    body: h.div(
      [h.Class(className(readerStyles.shell))],
      [
        siteHeader(model.route, wide, h),
        h.main(
          [
            h.DataAttribute("layout", layoutName(wide)),
            h.Class(className(layoutStyle(wide))),
          ],
          bodyOf(model.route, model, h)
        ),
        siteFooter(wide, h),
      ]
    ),
    title: titleOf(model.route),
  };
};
