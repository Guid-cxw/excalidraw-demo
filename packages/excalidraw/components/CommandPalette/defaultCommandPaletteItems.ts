import { actionToggleTheme } from "../../actions";

import type { CommandPaletteItem } from "./types";

export const toggleTheme: CommandPaletteItem = {
  ...actionToggleTheme,
  /** 与 {@link DEFAULT_CATEGORIES.editor} 一致（「Editor」分组） */
  category: "Editor",
  label: "Toggle theme",
  perform: ({ actionManager }) => {
    actionManager.executeAction(actionToggleTheme, "commandPalette");
  },
};
