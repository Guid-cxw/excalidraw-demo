import {
  designAssistantCanvasStacking,
} from "./designAssistantCanvasStacking";

import type { CSSProperties } from "react";

export const IMAGE_ADJUST_PANEL_GAP_PX = 12;
export const IMAGE_ADJUST_PANEL_WIDTH_PX = 260;
export const IMAGE_ADJUST_PANEL_HEIGHT_PX = 400;
/** 挂 body 的 Tooltip 须高于调整面板（--zIndex-design-assistant-canvas-floating-panel） */
export const IMAGE_ADJUST_PANEL_TOOLTIP_Z_INDEX = "var(--zIndex-popup)";

export type ImageAdjustPanelAnchorLayout = {
  imageMaskLeft: number;
  imageMaskTop: number;
  imageMaskWidth: number;
  imageMaskHeight: number;
};

export function computeImageAdjustPanelFixedStyle(
  anchor: ImageAdjustPanelAnchorLayout,
): CSSProperties {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const panelWidth = Math.min(IMAGE_ADJUST_PANEL_WIDTH_PX, vw - 24);
  const leftRaw =
    anchor.imageMaskLeft + anchor.imageMaskWidth + IMAGE_ADJUST_PANEL_GAP_PX;
  const left = Math.min(Math.max(8, leftRaw), Math.max(8, vw - panelWidth - 8));
  const heightCap = Math.min(IMAGE_ADJUST_PANEL_HEIGHT_PX, vh - 24);
  const top = Math.max(8, Math.min(anchor.imageMaskTop, vh - heightCap - 8));
  const panelHeight = Math.min(IMAGE_ADJUST_PANEL_HEIGHT_PX, vh - top - 16);

  return {
    position: "fixed",
    left,
    top,
    width: panelWidth,
    height: panelHeight,
    zIndex: designAssistantCanvasStacking.floatingPanel,
  };
}
