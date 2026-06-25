import clsx from "clsx";
import React, { useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import {
  isDesignAssistantAnimationsDisabled,
  useCreditsBadgeAnchor,
  useDesignAssistantPanelSlideContext,
} from "../lib";

import { AppCreditsBadge } from "./AppCreditsBadge";

import "./AppCanvasCreditsBadge.scss";

export const AppCanvasCreditsBadge: React.FC = () => {
  const placeholderRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLDivElement>(null);
  const { mounted, expanded, exiting } = useDesignAssistantPanelSlideContext();
  const layout = useCreditsBadgeAnchor(placeholderRef, mounted);
  const animationsDisabled = isDesignAssistantAnimationsDisabled();

  const slideExpanded = mounted && expanded && !exiting;

  return (
    <>
      <div
        ref={placeholderRef}
        className="app-credits-badge app-credits-badge--placeholder app-canvas-credits-badge--placeholder"
        aria-hidden
      />
      {layout
        ? createPortal(
            <div className="excalidraw app-canvas-credits-badge-portal">
              <AppCreditsBadge
                ref={badgeRef}
                className={clsx(
                  "app-canvas-credits-badge--floating",
                  mounted && "app-canvas-credits-badge--slide-active",
                  slideExpanded && "app-canvas-credits-badge--slide-expanded",
                  animationsDisabled &&
                    "app-canvas-credits-badge--animations-disabled",
                )}
                popoverPlacement="below"
                style={
                  {
                    "--app-canvas-credits-anchor-top": `${layout.top}px`,
                    "--app-canvas-credits-anchor-right": `${layout.closedRight}px`,
                    "--app-canvas-credits-slide-delta": `${layout.slideDelta}px`,
                  } as CSSProperties
                }
              />
            </div>,
            document.body,
          )
        : null}
    </>
  );
};
