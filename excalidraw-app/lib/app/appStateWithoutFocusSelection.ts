import type { AppState } from "@excalidraw/excalidraw/types";

/** 从存储恢复的场景载入画布时不保留选中/裁剪等焦点状态（如 F5 刷新后）。 */
export const appStateWithoutFocusSelection = <T extends Partial<AppState>>(
  appState: T,
): T => ({
  ...appState,
  selectedElementIds: {},
  selectedGroupIds: {},
  previousSelectedElementIds: {},
  selectedLinearElement: null,
  croppingElementId: null,
  isCropping: false,
  editingGroupId: null,
});
