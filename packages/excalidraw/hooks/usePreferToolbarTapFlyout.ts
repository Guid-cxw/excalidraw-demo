import { useEditorInterface } from "../components/App";

/** 无 hover 环境（H5 / 触控屏）下，工具栏 flyout 应改为点击切换 */
export const usePreferToolbarTapFlyout = (): boolean => {
  const editorInterface = useEditorInterface();

  if (
    editorInterface.isTouchScreen ||
    editorInterface.userAgent.isMobileDevice
  ) {
    return true;
  }

  if (typeof matchMedia !== "undefined") {
    return matchMedia("(hover: none) and (pointer: coarse)").matches;
  }

  return false;
};
