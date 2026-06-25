import { useCallback, useEffect, useLayoutEffect, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  collectDesignAssistantImageAdjustPreviews,
  type DesignAssistantImageAdjustPreviewTarget,
} from "../../../lib/app/designAssistantImageAdjust";
import { getDesignAssistantImageAdjustPortalHost } from "../../../lib/design-assistant/imageAdjustPanel";
import { DesignAssistantImageAdjustPreview } from "../DesignAssistantImageAdjustPreview/DesignAssistantImageAdjustPreview";

type DesignAssistantImageAdjustOverlaysProps = {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
};

/**
 * 对已调整的设计助手图片挂 DOM 滤镜预览（选中/失焦一致）。
 * 预览层插在 static 与 interactive 画布之间，不遮挡四角拖拽手柄。
 */
export const DesignAssistantImageAdjustOverlays = ({
  excalidrawAPI,
}: DesignAssistantImageAdjustOverlaysProps) => {
  const [targets, setTargets] = useState<
    DesignAssistantImageAdjustPreviewTarget[]
  >([]);

  const refresh = useCallback(() => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed) {
      setTargets([]);
      return;
    }
    setTargets(collectDesignAssistantImageAdjustPreviews(api));
  }, [excalidrawAPI]);

  useLayoutEffect(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      return;
    }
    getDesignAssistantImageAdjustPortalHost();
    refresh();
  }, [excalidrawAPI, refresh]);

  useEffect(() => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed) {
      return;
    }
    const unsubChange = api.onChange(() => {
      refresh();
    });
    const unsubScroll = api.onScrollChange(() => {
      refresh();
    });
    const unsubZoom = api.onStateChange("zoom", () => {
      refresh();
    });
    return () => {
      unsubChange();
      unsubScroll();
      unsubZoom();
    };
  }, [excalidrawAPI, refresh]);

  if (!excalidrawAPI || excalidrawAPI.isDestroyed || targets.length === 0) {
    return null;
  }

  return (
    <>
      {targets.map(({ layout, values }) => (
        <DesignAssistantImageAdjustPreview
          key={layout.elementId}
          excalidrawAPI={excalidrawAPI}
          layout={layout}
          values={values}
        />
      ))}
    </>
  );
};
