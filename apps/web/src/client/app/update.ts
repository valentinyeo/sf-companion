import { Effect, Option, Schema } from "effect";
import { Command, Navigation } from "foldkit";
import type { Update } from "foldkit";

import { Message } from "./message.js";
import type { AppMessage } from "./message.js";
import type { AppModel } from "./model.js";

type UpdateReturn = Update.Return<AppModel, AppMessage>;

const NavigateProject = Command.define("NavigateProject", {
  args: { href: Schema.String },
  execute: ({ href }) =>
    Navigation.load(href).pipe(Effect.as(Message.CompletedProjectNavigation())),
  messages: [Message.CompletedProjectNavigation],
});

export const update = (model: AppModel, message: AppMessage): UpdateReturn =>
  Message.match<UpdateReturn>(message, {
    SelectedBurnRange: ({ range }) => ({
      model: { ...model, burn: { ...model.burn, range, chatId: "" } },
    }),
    SelectedBurnPlan: ({ plan }) => ({
      model: { ...model, burn: { ...model.burn, plan, chatId: "" } },
    }),
    SelectedBurnChat: ({ chatId }) => ({
      model: { ...model, burn: { ...model.burn, chatId } },
    }),
    ChangedBurnStart: ({ value }) => ({
      model: { ...model, burn: { ...model.burn, start: value } },
    }),
    ChangedBurnEnd: ({ value }) => ({
      model: { ...model, burn: { ...model.burn, end: value } },
    }),
    SelectedKpiWindow: ({ window }) => ({
      model: { ...model, kpiWindow: window },
    }),
    TickedClock: ({ nowMs }) => ({
      model: { ...model, nowMs: Option.some(nowMs) },
    }),
    SelectedProject: ({ path, project }) => ({
      commands: [
        NavigateProject({
          href:
            project === ""
              ? path
              : `${path}?project=${encodeURIComponent(project)}`,
        }),
      ],
      model: { ...model, project },
    }),
    CompletedProjectNavigation: () => ({ model }),
  });
