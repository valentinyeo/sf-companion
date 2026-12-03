import * as stylex from "@stylexjs/stylex";

import { reader, surface } from "./tokens.stylex.js";

export const hubStyles = stylex.create({
  chip: {
    alignItems: "center",
    borderColor: surface.line,
    borderRadius: surface.radius,
    borderStyle: "solid",
    borderWidth: 1,
    display: "inline-flex",
    minHeight: "2.75rem",
    paddingInline: "1.5ch",
  },
  chipCurrent: {
    backgroundColor: surface.wash,
    fontWeight: 700,
    textDecorationLine: "none",
  },
  chips: {
    display: "flex",
    flexWrap: "wrap",
    fontSize: reader.fontSmall,
    gap: reader.spaceTight,
    listStyle: "none",
    marginBlock: `0 ${reader.spaceSection}`,
    padding: 0,
  },
  current: {
    fontWeight: 700,
    textDecorationLine: "none",
  },
  empty: {
    color: surface.muted,
    marginBlock: reader.spaceSmall,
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
