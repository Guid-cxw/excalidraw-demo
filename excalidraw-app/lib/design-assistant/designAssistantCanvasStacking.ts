/**
 * 设计助手画布 Portal 叠放（与 `packages/excalidraw/css/styles.scss` 中 `:root` 变量一致）。
 * 调整预览挂在编辑器容器内、低于 interactive 画布；其余多为 body Portal。
 */
export const designAssistantCanvasStacking = {
  imageAdjustPreview:
    "var(--zIndex-design-assistant-canvas-image-adjust-preview)",
  expandPreview: "var(--zIndex-design-assistant-canvas-expand-preview)",
  processingMask: "var(--zIndex-design-assistant-canvas-processing-mask)",
  labelsChrome: "var(--zIndex-design-assistant-canvas-labels-chrome)",
  floatingPanel: "var(--zIndex-design-assistant-canvas-floating-panel)",
  toolbarHoverFlyout: "var(--zIndex-toolbar-hover-flyout)",
} as const;

/** @deprecated 使用 {@link designAssistantCanvasStacking.floatingPanel} */
export const IMAGE_ADJUST_PANEL_Z_INDEX =
  designAssistantCanvasStacking.floatingPanel;
