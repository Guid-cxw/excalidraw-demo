import { useMemo } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { DesignAssistantImageAdjustPreviewLayout } from "../../../lib/app/designAssistantImageAdjust";
import {
  getDesignAssistantImageAdjustPortalHost,
  imageAdjustValuesToCssFilter,
  isImageAdjustValuesDefault,
  type ImageAdjustValues,
} from "../../../lib/design-assistant/imageAdjustPanel";

import "./DesignAssistantImageAdjustPreview.scss";

type DesignAssistantImageAdjustPreviewProps = {
  excalidrawAPI: ExcalidrawImperativeAPI;
  layout: DesignAssistantImageAdjustPreviewLayout;
  values: ImageAdjustValues;
};

/**
 * 在画布图片上方叠一层带 CSS filter 的预览图，保证滑块拖动时立即可见。
 * 挂在 static / interactive 画布之间，pointer-events 穿透，不挡四角手柄。
 */
export function DesignAssistantImageAdjustPreview({
  excalidrawAPI,
  layout,
  values,
}: DesignAssistantImageAdjustPreviewProps) {
  const filter = useMemo(() => imageAdjustValuesToCssFilter(values), [values]);

  if (filter == null || isImageAdjustValuesDefault(values)) {
    return null;
  }

  const el = excalidrawAPI
    .getSceneElements()
    .find(
      (e) => e.id === layout.elementId && !e.isDeleted && e.type === "image",
    );
  if (!el || el.type !== "image" || el.fileId == null) {
    return null;
  }

  const file = excalidrawAPI.getFiles()[el.fileId];
  const src = file?.dataURL;
  if (!src) {
    return null;
  }

  const vpW = Math.max(1, el.width * layout.zoomValue);
  const vpH = Math.max(1, el.height * layout.zoomValue);

  return createPortal(
    <div
      className="design-assistant-image-adjust-preview"
      style={{
        left: layout.imageMaskLeft,
        top: layout.imageMaskTop,
        width: layout.imageMaskWidth,
        height: layout.imageMaskHeight,
      }}
      aria-hidden
    >
      <img
        className="design-assistant-image-adjust-preview__img"
        src={src}
        alt=""
        draggable={false}
        style={{
          filter,
          width: vpW,
          height: vpH,
          transform: `translate(-50%, -50%) rotate(${el.angle}rad)`,
        }}
      />
    </div>,
    getDesignAssistantImageAdjustPortalHost(),
  );
}
