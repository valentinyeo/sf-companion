import * as stylex from "@stylexjs/stylex";

import { reader, surface } from "./tokens.stylex.js";

export const hubStyles = stylex.create({
  current: {
    fontWeight: 700,
    textDecorationLine: "none",
  },
  empty: {
    color: surface.muted,
    marginBlock: reader.spaceSmall,
  },
  filterClear: {
    fontSize: reader.fontSmall,
  },
  filterForm: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    gap: reader.spaceSmall,
    marginBlock: `0 ${reader.spaceSection}`,
  },
  filterLabel: {
    color: surface.muted,
    fontSize: reader.fontSmall,
  },
  filterSelect: {
    backgroundColor: surface.wash,
    borderColor: surface.line,
    borderRadius: surface.radius,
    borderStyle: "solid",
    borderWidth: 1,
    color: "inherit",
    fontFamily: reader.fontFamily,
    fontSize: reader.fontSmall,
    maxWidth: "100%",
    minHeight: "2.5rem",
    paddingBlock: "0.375rem",
    paddingInline: "0.75rem",
  },
  heading: {
    alignItems: "baseline",
    display: "flex",
    flexWrap: "wrap",
    gap: "0.5rem 2ch",
    justifyContent: "space-between",
    marginBlockEnd: reader.spaceSmall,
  },
  lede: {
    color: surface.muted,
    marginBlockEnd: reader.spaceSection,
  },
  meta: {
    color: surface.muted,
    fontSize: "0.875rem",
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  ops: {
    borderInlineStartColor: surface.line,
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: 1,
    paddingInlineStart: "3ch",
  },
  row: {
    alignItems: "baseline",
    borderBlockEnd: `1px solid ${surface.line}`,
    display: "grid",
    gap: "0.25rem 2ch",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    paddingBlock: reader.spaceSmall,
  },
  rows: {
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  section: {
    marginBlockEnd: reader.spaceSection,
  },
  title: {
    minWidth: 0,
    overflowWrap: "anywhere",
  },
});
