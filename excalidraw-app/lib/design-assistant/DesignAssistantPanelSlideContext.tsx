import clsx from "clsx";
import React, {
  createContext,
  useContext,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";

import {
  isDesignAssistantAnimationsDisabled,
  useDesignAssistantPanelInset,
  useDesignAssistantPanelSlide,
  type DesignAssistantPanelSlideState,
} from "./designAssistantPanelHooks";

type DesignAssistantPanelSlideContextValue = DesignAssistantPanelSlideState & {
  /** 设计助手 `.design-assistant` 面板根节点，供滑入/滑出 transitionend 检测 */
  slideTargetRef: RefObject<HTMLDivElement | null>;
};

const DesignAssistantPanelSlideContext =
  createContext<DesignAssistantPanelSlideContextValue | null>(null);

export function DesignAssistantPanelSlideProvider({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  const slideTargetRef = useRef<HTMLDivElement | null>(null);
  const slide = useDesignAssistantPanelSlide(open, slideTargetRef);
  const value = useMemo(
    () => ({ ...slide, slideTargetRef }),
    [slide.mounted, slide.expanded, slide.exiting, slideTargetRef],
  );

  return (
    <DesignAssistantPanelSlideContext.Provider value={value}>
      {children}
    </DesignAssistantPanelSlideContext.Provider>
  );
}

export function useDesignAssistantPanelSlideContext(): DesignAssistantPanelSlideContextValue {
  const value = useContext(DesignAssistantPanelSlideContext);
  if (!value) {
    throw new Error(
      "useDesignAssistantPanelSlideContext must be used within DesignAssistantPanelSlideProvider",
    );
  }
  return value;
}

/** 画布根壳层：注入工具栏随侧栏滑动的 CSS 变量与 class */
export function DesignAssistantAppShell({
  isCollaborating,
  children,
}: {
  isCollaborating: boolean;
  children: ReactNode;
}) {
  const { mounted, expanded, exiting } = useDesignAssistantPanelSlideContext();
  const panelInset = useDesignAssistantPanelInset(mounted);
  const panelExpanded = mounted && expanded && !exiting;

  return (
    <div
      style={
        {
          height: "100%",
          position: "relative",
          "--design-assistant-panel-inset": `${panelInset}px`,
        } as CSSProperties
      }
      className={clsx("excalidraw-app", {
        "is-collaborating": isCollaborating,
        "design-assistant-panel-slide-active": mounted,
        "design-assistant-panel-expanded": panelExpanded,
        "design-assistant-panel-animations-disabled":
          isDesignAssistantAnimationsDisabled(),
      })}
    >
      {children}
    </div>
  );
}
