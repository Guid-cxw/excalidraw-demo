import { arrayToMap } from "@excalidraw/common";
import { getElementBounds } from "@excalidraw/element";
import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  isDesignAssistantGeneratingPlaceholderElement,
  readDesignAssistantGeneratingPlaceholderLabel,
  viewportAxisAlignedBoundsFromSceneAabb,
} from "../../../lib";

import "./DesignAssistantCanvasGeneratingStatusOverlay.scss";

type GeneratingStatusLayout = {
  elementId: string;
  left: number;
  top: number;
  width: number;
  height: number;
  label: string;
  labelFontPx: number;
  labelOffsetYPx: number;
};

const DEFAULT_GENERATING_LABEL = "生成中";
/** 与占位 SVG `minEdge × 0.066` 一致 */
const GENERATING_LABEL_SIZE_RATIO = 0.066;
/** 正常倍率下绝对字号上限（原 28 在缩小画布时相对占位过大） */
const GENERATING_LABEL_MAX_PX = 20;

const ZOOM_FILL_LOW = 0.03;
const ZOOM_FILL_MID = 0.1;
const ZOOM_FILL_HIGH = 0.15;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 在宽度允许范围内的「舒适」字号（占可容纳宽度比例）。
 * 占位越小比例越低，避免框缩小时字反而显得顶满。
 */
function computeGeneratingLabelWidthComfortRatio(zoom: number): number {
  if (zoom >= ZOOM_FILL_HIGH) {
    return 0.48;
  }
  if (zoom <= ZOOM_FILL_LOW) {
    return 0.34;
  }
  if (zoom < ZOOM_FILL_MID) {
    const t = (zoom - ZOOM_FILL_LOW) / (ZOOM_FILL_MID - ZOOM_FILL_LOW);
    return lerp(0.34, 0.4, t);
  }
  const t = (zoom - ZOOM_FILL_MID) / (ZOOM_FILL_HIGH - ZOOM_FILL_MID);
  return lerp(0.4, 0.48, t);
}

/** 随 zoom 降低绝对字号上限 */
function computeGeneratingLabelZoomCap(zoom: number): number {
  if (zoom >= ZOOM_FILL_HIGH) {
    return GENERATING_LABEL_MAX_PX;
  }
  if (zoom <= ZOOM_FILL_LOW) {
    return 7;
  }
  if (zoom < ZOOM_FILL_MID) {
    const t = (zoom - ZOOM_FILL_LOW) / (ZOOM_FILL_MID - ZOOM_FILL_LOW);
    return Math.round(lerp(7, 13, t));
  }
  const t = (zoom - ZOOM_FILL_MID) / (ZOOM_FILL_HIGH - ZOOM_FILL_MID);
  return Math.round(lerp(13, GENERATING_LABEL_MAX_PX, t));
}

function computeGeneratingLabelMetrics(
  width: number,
  height: number,
  zoom: number,
  label: string,
): { labelFontPx: number; labelOffsetYPx: number } {
  const minEdge = Math.min(width, height);
  const longEdge = Math.max(width, height);
  const labelWidthEm = Math.max(1, Array.from(label).length * 1.08);
  const maxByWidth = Math.floor(width / labelWidthEm);
  if (maxByWidth < 1) {
    return { labelFontPx: 0, labelOffsetYPx: Math.round(longEdge * 0.038) };
  }
  const proportional = Math.round(minEdge * GENERATING_LABEL_SIZE_RATIO);
  const widthComfort = Math.round(
    maxByWidth * computeGeneratingLabelWidthComfortRatio(zoom),
  );
  const byHeight = Math.round(height * 0.052);
  const labelFontPx = Math.min(
    maxByWidth,
    computeGeneratingLabelZoomCap(zoom),
    byHeight,
    Math.max(proportional, widthComfort),
  );
  const labelOffsetYPx = Math.round(longEdge * 0.038);
  return { labelFontPx, labelOffsetYPx };
}

function computeGeneratingStatusLayouts(
  api: ExcalidrawImperativeAPI,
): GeneratingStatusLayout[] {
  if (api.isDestroyed) {
    return [];
  }
  const appState = api.getAppState();
  if (appState.viewModeEnabled) {
    return [];
  }

  const elementsMap = arrayToMap(api.getSceneElements());
  const layouts: GeneratingStatusLayout[] = [];

  for (const el of api.getSceneElements()) {
    if (!isDesignAssistantGeneratingPlaceholderElement(el)) {
      continue;
    }
    const label =
      readDesignAssistantGeneratingPlaceholderLabel(el.customData) ||
      DEFAULT_GENERATING_LABEL;
    const [x1, y1, x2, y2] = getElementBounds(el, elementsMap);
    const mask = viewportAxisAlignedBoundsFromSceneAabb(appState, x1, y1, x2, y2);
    const { labelFontPx, labelOffsetYPx } = computeGeneratingLabelMetrics(
      mask.width,
      mask.height,
      appState.zoom.value,
      label,
    );

    layouts.push({
      elementId: el.id,
      left: mask.left,
      top: mask.top,
      width: mask.width,
      height: mask.height,
      label,
      labelFontPx,
      labelOffsetYPx,
    });
  }

  return layouts;
}

function generatingStatusLayoutsEqual(
  a: GeneratingStatusLayout[],
  b: GeneratingStatusLayout[],
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    const left = a[i]!;
    const right = b[i]!;
    if (
      left.elementId !== right.elementId ||
      left.label !== right.label ||
      left.left !== right.left ||
      left.top !== right.top ||
      left.width !== right.width ||
      left.height !== right.height ||
      left.labelFontPx !== right.labelFontPx ||
      left.labelOffsetYPx !== right.labelOffsetYPx
    ) {
      return false;
    }
  }
  return true;
}

/** 生成中占位上的「生成中」文案（HTML 层，不随 SVG 换帧闪烁） */
export const DesignAssistantCanvasGeneratingStatusOverlay: React.FC<{
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}> = ({ excalidrawAPI }) => {
  const [layouts, setLayouts] = useState<GeneratingStatusLayout[]>([]);

  const refreshLayouts = useCallback(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      setLayouts([]);
      return;
    }
    const next = computeGeneratingStatusLayouts(excalidrawAPI);
    setLayouts((previous) =>
      generatingStatusLayoutsEqual(previous, next) ? previous : next,
    );
  }, [excalidrawAPI]);

  useLayoutEffect(() => {
    refreshLayouts();
  }, [refreshLayouts]);

  useEffect(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      return;
    }
    const unsubscribe = excalidrawAPI.onChange(refreshLayouts);
    const onViewportChange = () => refreshLayouts();
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      unsubscribe();
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [excalidrawAPI, refreshLayouts]);

  if (layouts.length === 0) {
    return null;
  }

  return createPortal(
    <>
      {layouts.map((layout) => (
        <div
          key={layout.elementId}
          className="design-assistant-canvas-generating-status"
          style={{
            left: layout.left,
            top: layout.top,
            width: layout.width,
            height: layout.height,
          }}
        >
          <span
            className="design-assistant-canvas-generating-status__label"
            style={{
              fontSize: layout.labelFontPx,
              transform: `translateY(-${layout.labelOffsetYPx}px)`,
            }}
          >
            {layout.labelFontPx > 0 ? layout.label : null}
          </span>
        </div>
      ))}
    </>,
    document.body,
  );
};
