import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

type DesignAssistantImageAdjustOverlaysProps = {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
};

/**
 * 图片调整已改由 canvas 原生滤镜绘制。
 * 保留组件入口，避免应用层挂载结构变动。
 */
export const DesignAssistantImageAdjustOverlays = ({
  excalidrawAPI: _excalidrawAPI,
}: DesignAssistantImageAdjustOverlaysProps) => null;
