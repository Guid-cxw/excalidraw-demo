import { ROUNDNESS, assertNever } from "@excalidraw/common";

import { pointsEqual } from "@excalidraw/math";

import type { ElementOrToolType } from "@excalidraw/excalidraw/types";

import type { MarkNonNullable } from "@excalidraw/common/utility-types";

import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
  ExcalidrawEmbeddableElement,
  ExcalidrawLinearElement,
  ExcalidrawBindableElement,
  ExcalidrawFreeDrawElement,
  InitializedExcalidrawImageElement,
  ExcalidrawImageElement,
  ExcalidrawTextElementWithContainer,
  ExcalidrawTextContainer,
  ExcalidrawFrameElement,
  RoundnessType,
  ExcalidrawFrameLikeElement,
  ExcalidrawElementType,
  ExcalidrawIframeElement,
  ExcalidrawIframeLikeElement,
  ExcalidrawMagicFrameElement,
  ExcalidrawArrowElement,
  ExcalidrawElbowArrowElement,
  ExcalidrawLineElement,
  ExcalidrawFlowchartNodeElement,
  ExcalidrawLinearElementSubType,
} from "./types";

export const isInitializedImageElement = (
  element: ExcalidrawElement | null,
): element is InitializedExcalidrawImageElement => {
  return !!element && element.type === "image" && !!element.fileId;
};

export const isImageElement = (
  element: ExcalidrawElement | null,
): element is ExcalidrawImageElement => {
  return !!element && element.type === "image";
};

export const isEmbeddableElement = (
  element: ExcalidrawElement | null | undefined,
): element is ExcalidrawEmbeddableElement => {
  return !!element && element.type === "embeddable";
};

/** 与 excalidraw-app `designAssistantCanvasImage` 写入的 `customData` 键一致 */
export const DESIGN_ASSISTANT_IMAGE_MARK = "designAssistantImage" as const;

/** 设计助手成视频（embeddable + 设计助手 mark），选区需贴边无额外 padding */
export const isDesignAssistantEmbeddableVideoElement = (
  element: ExcalidrawElement | null | undefined,
): element is ExcalidrawEmbeddableElement => {
  if (!isEmbeddableElement(element)) {
    return false;
  }
  const raw = element.customData?.[DESIGN_ASSISTANT_IMAGE_MARK];
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const mark = raw as { embedAsVideo?: boolean; sourceImageUrl?: string };
  if (mark.embedAsVideo === true) {
    return true;
  }
  // 上传/历史场景：仅有 sourceImageUrl、未写 embedAsVideo 时仍视为成视频
  return typeof mark.sourceImageUrl === "string" && mark.sourceImageUrl.trim().length > 0;
};

/** 设计助手成视频的播放地址（存于 `customData`，不占用 `element.link`） */
export const getDesignAssistantEmbeddableVideoSrc = (
  element: ExcalidrawElement | null | undefined,
): string | null => {
  if (!isDesignAssistantEmbeddableVideoElement(element)) {
    return null;
  }
  const raw = element.customData?.[DESIGN_ASSISTANT_IMAGE_MARK];
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const url = (raw as { sourceImageUrl?: string }).sourceImageUrl?.trim();
  return url || null;
};

/** 清绘画布 Markdown 块（embeddable + `qinghuiCanvasMd`） */
export const QINGHUI_CANVAS_MD_EMBEDDABLE_LINK = "qinghui://canvas-md" as const;

export const QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY = "qinghuiCanvasMd" as const;

export type QinghuiCanvasMdCustomData = {
  markdown: string;
  /** 画布 MD 块左上角展示名 */
  title?: string;
  /** 锁定场景外框尺寸，预览态不做内容自适应缩小 */
  lockSceneSize?: boolean;
  lockedSceneWidth?: number;
  lockedSceneHeight?: number;
};

export const isQinghuiCanvasMdEmbeddableLink = (
  link: string | null | undefined,
): boolean => {
  if (!link) {
    return false;
  }
  return (
    link === QINGHUI_CANVAS_MD_EMBEDDABLE_LINK ||
    link.startsWith(`${QINGHUI_CANVAS_MD_EMBEDDABLE_LINK}/`)
  );
};

/** 用户可见的超链接；MD 内部标识链接不算 */
export const getElementUserFacingLink = (
  element: ExcalidrawElement,
): string | null => {
  if (!element.link || isQinghuiCanvasMdEmbeddableLink(element.link)) {
    return null;
  }
  return element.link;
};

export const isQinghuiCanvasMdEmbeddableElement = (
  element: ExcalidrawElement | null | undefined,
): element is ExcalidrawEmbeddableElement => {
  if (!isEmbeddableElement(element)) {
    return false;
  }
  if (element.link === QINGHUI_CANVAS_MD_EMBEDDABLE_LINK) {
    return true;
  }
  const raw = element.customData?.[QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY];
  return (
    raw != null &&
    typeof raw === "object" &&
    typeof (raw as QinghuiCanvasMdCustomData).markdown === "string"
  );
};

/** 仅返回 boolean；用于否定条件，避免 TS 误收窄 embeddable 联合类型 */
export const isQinghuiCanvasMdEmbeddableElementMatch = (
  element: ExcalidrawElement | null | undefined,
): boolean => isQinghuiCanvasMdEmbeddableElement(element);

export const readQinghuiCanvasMdMarkdown = (
  element: ExcalidrawElement | null | undefined,
): string => {
  if (!isQinghuiCanvasMdEmbeddableElement(element)) {
    return "";
  }
  const raw = element.customData?.[QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY];
  if (raw && typeof raw === "object") {
    const md = (raw as QinghuiCanvasMdCustomData).markdown;
    if (typeof md === "string") {
      return md;
    }
  }
  return "";
};

export const readQinghuiCanvasMdTitle = (
  element: ExcalidrawElement | null | undefined,
): string => {
  if (!isQinghuiCanvasMdEmbeddableElement(element)) {
    return "";
  }
  const raw = element.customData?.[QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY];
  if (raw && typeof raw === "object") {
    const title = (raw as QinghuiCanvasMdCustomData).title;
    if (typeof title === "string") {
      return title.trim();
    }
  }
  return "";
};

/** 是否在画布上展示 Excalidraw 外链/链接手柄（设计助手成视频默认不展示） */
export const shouldShowElementLinkHandle = (
  element: ExcalidrawElement,
): boolean => {
  if (isDesignAssistantEmbeddableVideoElement(element)) {
    return false;
  }
  if (isQinghuiCanvasMdEmbeddableElement(element)) {
    return false;
  }
  return !!getElementUserFacingLink(element);
};

/**
 * 选中图元时是否自动打开 Hyperlink 浮层。
 * 设计助手成视频与 image 一致：仅当已配置 `element.link` 时打开；其它 embeddable 保持原逻辑。
 */
export const shouldAutoOpenHyperlinkPopupOnSelect = (
  element: ExcalidrawElement | null | undefined,
): boolean => {
  if (!element) {
    return false;
  }
  if (isQinghuiCanvasMdEmbeddableElement(element)) {
    return false;
  }
  if (element.link) {
    return true;
  }
  if (isDesignAssistantEmbeddableVideoElement(element)) {
    return false;
  }
  return isEmbeddableElement(element);
};

/** 拖拽缩放时默认锁定宽高比（与 `image` 一致；按住 Shift 可自由拉伸） */
export const shouldLockResizeAspectRatio = (
  element: ExcalidrawElement | null | undefined,
): boolean => {
  if (!element) {
    return false;
  }
  return (
    isImageElement(element) || isDesignAssistantEmbeddableVideoElement(element)
  );
};

export const isIframeElement = (
  element: ExcalidrawElement | null,
): element is ExcalidrawIframeElement => {
  return !!element && element.type === "iframe";
};

export const isIframeLikeElement = (
  element: ExcalidrawElement | null,
): element is ExcalidrawIframeLikeElement => {
  return (
    !!element && (element.type === "iframe" || element.type === "embeddable")
  );
};

export const isTextElement = (
  element: ExcalidrawElement | null,
): element is ExcalidrawTextElement => {
  return element != null && element.type === "text";
};

export const isFrameElement = (
  element: ExcalidrawElement | null,
): element is ExcalidrawFrameElement => {
  return element != null && element.type === "frame";
};

export const isMagicFrameElement = (
  element: ExcalidrawElement | null,
): element is ExcalidrawMagicFrameElement => {
  return element != null && element.type === "magicframe";
};

export const isFrameLikeElement = (
  element: ExcalidrawElement | null,
): element is ExcalidrawFrameLikeElement => {
  return (
    element != null &&
    (element.type === "frame" || element.type === "magicframe")
  );
};

export const isFreeDrawElement = (
  element?: ExcalidrawElement | null,
): element is ExcalidrawFreeDrawElement => {
  return element != null && isFreeDrawElementType(element.type);
};

export const isFreeDrawElementType = (
  elementType: ExcalidrawElementType,
): boolean => {
  return elementType === "freedraw";
};

export const isLinearElement = (
  element?: ExcalidrawElement | null,
): element is ExcalidrawLinearElement => {
  return element != null && isLinearElementType(element.type);
};

export const isLineElement = (
  element?: ExcalidrawElement | null,
): element is ExcalidrawLineElement => {
  return element != null && element.type === "line";
};

export const isArrowElement = (
  element?: ExcalidrawElement | null,
): element is ExcalidrawArrowElement => {
  return element != null && element.type === "arrow";
};

export const isElbowArrow = (
  element?: ExcalidrawElement,
): element is ExcalidrawElbowArrowElement => {
  return isArrowElement(element) && element.elbowed;
};

/**
 * sharp or curved arrow, but not elbow
 */
export const isSimpleArrow = (
  element?: ExcalidrawElement,
): element is ExcalidrawArrowElement => {
  return isArrowElement(element) && !element.elbowed;
};

export const isSharpArrow = (
  element?: ExcalidrawElement,
): element is ExcalidrawArrowElement => {
  return isArrowElement(element) && !element.elbowed && !element.roundness;
};

export const isCurvedArrow = (
  element?: ExcalidrawElement,
): element is ExcalidrawArrowElement => {
  return (
    isArrowElement(element) && !element.elbowed && element.roundness !== null
  );
};

export const isLinearElementType = (
  elementType: ElementOrToolType,
): boolean => {
  return (
    elementType === "arrow" || elementType === "line" // || elementType === "freedraw"
  );
};

export const isBindingElement = (
  element?: ExcalidrawElement | null,
  includeLocked = true,
): element is ExcalidrawArrowElement => {
  return (
    element != null &&
    (!element.locked || includeLocked === true) &&
    isBindingElementType(element.type)
  );
};

export const isBindingElementType = (
  elementType: ElementOrToolType,
): boolean => {
  return elementType === "arrow";
};

export const isBindableElement = (
  element: ExcalidrawElement | null | undefined,
  includeLocked = true,
): element is ExcalidrawBindableElement => {
  return (
    element != null &&
    (!element.locked || includeLocked === true) &&
    (element.type === "rectangle" ||
      element.type === "diamond" ||
      element.type === "ellipse" ||
      element.type === "image" ||
      element.type === "iframe" ||
      element.type === "embeddable" ||
      element.type === "frame" ||
      element.type === "magicframe" ||
      (element.type === "text" && !element.containerId))
  );
};

export const isRectanguloidElement = (
  element?: ExcalidrawElement | null,
): element is ExcalidrawBindableElement => {
  return (
    element != null &&
    (element.type === "rectangle" ||
      element.type === "diamond" ||
      element.type === "image" ||
      element.type === "iframe" ||
      element.type === "embeddable" ||
      element.type === "frame" ||
      element.type === "magicframe" ||
      (element.type === "text" && !element.containerId))
  );
};

// TODO: Remove this when proper distance calculation is introduced
// @see binding.ts:distanceToBindableElement()
export const isRectangularElement = (
  element?: ExcalidrawElement | null,
): element is ExcalidrawBindableElement => {
  return (
    element != null &&
    (element.type === "rectangle" ||
      element.type === "image" ||
      element.type === "text" ||
      element.type === "iframe" ||
      element.type === "embeddable" ||
      element.type === "frame" ||
      element.type === "magicframe" ||
      element.type === "freedraw")
  );
};

export const isTextBindableContainer = (
  element: ExcalidrawElement | null,
  includeLocked = true,
): element is ExcalidrawTextContainer => {
  return (
    element != null &&
    (!element.locked || includeLocked === true) &&
    (element.type === "rectangle" ||
      element.type === "diamond" ||
      element.type === "ellipse" ||
      isArrowElement(element))
  );
};

export const isExcalidrawElement = (
  element: any,
): element is ExcalidrawElement => {
  const type: ExcalidrawElementType | undefined = element?.type;
  if (!type) {
    return false;
  }
  switch (type) {
    case "text":
    case "diamond":
    case "rectangle":
    case "iframe":
    case "embeddable":
    case "ellipse":
    case "arrow":
    case "freedraw":
    case "line":
    case "frame":
    case "magicframe":
    case "image":
    case "selection": {
      return true;
    }
    default: {
      assertNever(type, null);
      return false;
    }
  }
};

export const isFlowchartNodeElement = (
  element: ExcalidrawElement,
): element is ExcalidrawFlowchartNodeElement => {
  return (
    element.type === "rectangle" ||
    element.type === "ellipse" ||
    element.type === "diamond"
  );
};

export const hasBoundTextElement = (
  element: ExcalidrawElement | null,
): element is MarkNonNullable<ExcalidrawBindableElement, "boundElements"> => {
  return (
    isTextBindableContainer(element) &&
    !!element.boundElements?.some(({ type }) => type === "text")
  );
};

export const isBoundToContainer = (
  element: ExcalidrawElement | null,
): element is ExcalidrawTextElementWithContainer => {
  return (
    element !== null &&
    "containerId" in element &&
    element.containerId !== null &&
    isTextElement(element)
  );
};

export const isArrowBoundToElement = (element: ExcalidrawArrowElement) => {
  return !!element.startBinding || !!element.endBinding;
};

export const isUsingAdaptiveRadius = (type: string) =>
  type === "rectangle" ||
  type === "embeddable" ||
  type === "iframe" ||
  type === "image";

export const isUsingProportionalRadius = (type: string) =>
  type === "line" || type === "arrow" || type === "diamond";

export const canApplyRoundnessTypeToElement = (
  roundnessType: RoundnessType,
  element: ExcalidrawElement,
) => {
  if (
    (roundnessType === ROUNDNESS.ADAPTIVE_RADIUS ||
      // if legacy roundness, it can be applied to elements that currently
      // use adaptive radius
      roundnessType === ROUNDNESS.LEGACY) &&
    isUsingAdaptiveRadius(element.type)
  ) {
    return true;
  }
  if (
    roundnessType === ROUNDNESS.PROPORTIONAL_RADIUS &&
    isUsingProportionalRadius(element.type)
  ) {
    return true;
  }

  return false;
};

export const getDefaultRoundnessTypeForElement = (
  element: ExcalidrawElement,
) => {
  if (isUsingProportionalRadius(element.type)) {
    return {
      type: ROUNDNESS.PROPORTIONAL_RADIUS,
    };
  }

  if (isUsingAdaptiveRadius(element.type)) {
    return {
      type: ROUNDNESS.ADAPTIVE_RADIUS,
    };
  }

  return null;
};

export const getLinearElementSubType = (
  element: ExcalidrawLinearElement,
): ExcalidrawLinearElementSubType => {
  if (isSharpArrow(element)) {
    return "sharpArrow";
  }
  if (isCurvedArrow(element)) {
    return "curvedArrow";
  }
  if (isElbowArrow(element)) {
    return "elbowArrow";
  }
  return "line";
};

/**
 * Checks if current element points meet all the conditions for polygon=true
 * (this isn't a element type check, for that use isLineElement).
 *
 * If you want to check if points *can* be turned into a polygon, use
 *  canBecomePolygon(points).
 */
export const isValidPolygon = (
  points: ExcalidrawLineElement["points"],
): boolean => {
  return points.length > 3 && pointsEqual(points[0], points[points.length - 1]);
};

export const canBecomePolygon = (
  points: ExcalidrawLineElement["points"],
): boolean => {
  return (
    points.length > 3 ||
    // 3-point polygons can't have all points in a single line
    (points.length === 3 && !pointsEqual(points[0], points[points.length - 1]))
  );
};

export const isEligibleFrameChildType = (type: ElementOrToolType) => {
  switch (type) {
    case "rectangle":
    case "diamond":
    case "ellipse":
    case "arrow":
    case "line":
    case "freedraw":
    case "text":
    case "image":
    case "frame":
    case "embeddable": {
      return true;
    }
    default: {
      return false;
    }
  }
};
