import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import {
  getVisibleSceneBounds,
  isDesignAssistantEmbeddableVideoElement,
  isQinghuiCanvasMdEmbeddableElement,
  newElementWith,
} from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  isDesignAssistantEphemeralCanvasElement,
  readDesignAssistantImageMark,
} from "./designAssistantCanvasImage";

export type CanvasOrganizeMediaKind = "image" | "video" | "md";

const ELEMENT_GAP = 32;
const SECTION_GAP = 120;
const VIEWPORT_PADDING = 40;
const MD_MAX_COLUMNS = 1;

const SECTION_ORDER: CanvasOrganizeMediaKind[] = ["image", "video", "md"];

function classifyCanvasOrganizeElement(
  element: ExcalidrawElement,
): CanvasOrganizeMediaKind | null {
  if (element.isDeleted || element.locked) {
    return null;
  }
  if (isDesignAssistantEphemeralCanvasElement(element)) {
    return null;
  }
  if (isQinghuiCanvasMdEmbeddableElement(element)) {
    return "md";
  }
  if (isDesignAssistantEmbeddableVideoElement(element)) {
    return "video";
  }
  if (element.type === "image") {
    const kind =
      readDesignAssistantImageMark(element.customData)?.canvasGeneratorKind;
    if (kind === "video") {
      return "video";
    }
    return "image";
  }
  return null;
}

function sortByScenePosition(elements: ExcalidrawElement[]): ExcalidrawElement[] {
  return [...elements].sort((a, b) => a.y - b.y || a.x - b.x);
}

function getViewportSceneWidth(appState: AppState): number {
  const [x1, , x2] = getVisibleSceneBounds(appState);
  return x2 - x1;
}

/** 根据视口宽度，计算一行最多能放下多少个元素（保证整行在可见区域内） */
function computeColumnsFittingViewport(
  elements: ExcalidrawElement[],
  viewportSceneWidth: number,
): number {
  if (elements.length === 0) {
    return 1;
  }

  const availableWidth = Math.max(
    1,
    viewportSceneWidth - VIEWPORT_PADDING * 2,
  );
  let usedWidth = 0;
  let columnCount = 0;

  for (const el of elements) {
    const nextWidth =
      columnCount === 0 ? el.width : usedWidth + ELEMENT_GAP + el.width;
    if (nextWidth > availableWidth && columnCount > 0) {
      break;
    }
    usedWidth = nextWidth;
    columnCount++;
  }

  return Math.max(1, Math.min(columnCount, elements.length));
}

/**
 * 横平竖列网格：同行顶对齐，同列左对齐（列宽取该列最宽元素）
 */
function layoutAlignedSectionGrid(
  elements: ExcalidrawElement[],
  startX: number,
  startY: number,
  columnCount: number,
): { positions: Map<string, { x: number; y: number }>; height: number } {
  const positions = new Map<string, { x: number; y: number }>();
  if (elements.length === 0) {
    return { positions, height: 0 };
  }

  const sorted = sortByScenePosition(elements);
  const cols = Math.min(columnCount, sorted.length);
  const rows = Math.ceil(sorted.length / cols);

  const colWidths = new Array<number>(cols).fill(0);
  const rowHeights = new Array<number>(rows).fill(0);

  for (let index = 0; index < sorted.length; index++) {
    const el = sorted[index]!;
    const col = index % cols;
    const row = Math.floor(index / cols);
    colWidths[col] = Math.max(colWidths[col], el.width);
    rowHeights[row] = Math.max(rowHeights[row], el.height);
  }

  const colOffsets = new Array<number>(cols).fill(0);
  for (let col = 1; col < cols; col++) {
    colOffsets[col] = colOffsets[col - 1]! + colWidths[col - 1]! + ELEMENT_GAP;
  }

  const rowOffsets = new Array<number>(rows).fill(0);
  for (let row = 1; row < rows; row++) {
    rowOffsets[row] = rowOffsets[row - 1]! + rowHeights[row - 1]! + ELEMENT_GAP;
  }

  for (let index = 0; index < sorted.length; index++) {
    const el = sorted[index]!;
    const col = index % cols;
    const row = Math.floor(index / cols);
    positions.set(el.id, {
      x: startX + colOffsets[col]!,
      y: startY + rowOffsets[row]!,
    });
  }

  const totalHeight =
    rowHeights.reduce((sum, h) => sum + h, 0) +
    Math.max(0, rows - 1) * ELEMENT_GAP;

  return { positions, height: totalHeight };
}

function resolveViewportLayoutOrigin(
  api: ExcalidrawImperativeAPI,
): { startX: number; startY: number; viewportSceneWidth: number } {
  const appState = api.getAppState();
  const [x1, y1] = getVisibleSceneBounds(appState);
  return {
    startX: x1 + VIEWPORT_PADDING,
    startY: y1 + VIEWPORT_PADDING,
    viewportSceneWidth: getViewportSceneWidth(appState),
  };
}

export type OrganizeCanvasElementsResult = {
  arrangedCount: number;
  arrangedElementIds: string[];
};

/** 将画布上的图片、视频、MD 块按类型分区排列（图片置顶，视口内横平竖列） */
export function organizeCanvasElementsByMediaType(
  api: ExcalidrawImperativeAPI,
): OrganizeCanvasElementsResult {
  if (api.isDestroyed) {
    return { arrangedCount: 0, arrangedElementIds: [] };
  }

  const groups: Record<CanvasOrganizeMediaKind, ExcalidrawElement[]> = {
    image: [],
    video: [],
    md: [],
  };

  for (const element of api.getSceneElements()) {
    const kind = classifyCanvasOrganizeElement(element);
    if (kind) {
      groups[kind].push(element);
    }
  }

  const allToArrange = SECTION_ORDER.flatMap((kind) => groups[kind]);
  if (allToArrange.length === 0) {
    return { arrangedCount: 0, arrangedElementIds: [] };
  }

  const { startX, startY, viewportSceneWidth } = resolveViewportLayoutOrigin(api);
  const positionUpdates = new Map<string, { x: number; y: number }>();
  let currentY = startY;

  for (const kind of SECTION_ORDER) {
    const sectionElements = groups[kind];
    if (sectionElements.length === 0) {
      continue;
    }

    const columnCount =
      kind === "md"
        ? MD_MAX_COLUMNS
        : computeColumnsFittingViewport(sectionElements, viewportSceneWidth);

    const { positions, height } = layoutAlignedSectionGrid(
      sectionElements,
      startX,
      currentY,
      columnCount,
    );

    for (const [id, pos] of positions) {
      positionUpdates.set(id, pos);
    }

    currentY += height + SECTION_GAP;
  }

  const nextElements = api.getSceneElements().map((el) => {
    const pos = positionUpdates.get(el.id);
    if (!pos) {
      return el;
    }
    return newElementWith(el, pos);
  });

  api.updateScene({
    elements: nextElements,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  const arrangedElementIds = allToArrange.map((el) => el.id);
  const arrangedElements = nextElements.filter((el) =>
    arrangedElementIds.includes(el.id),
  );
  api.setViewport({
    target: arrangedElements,
    fit: "contain",
    animation: true,
    offsets: { ui: true },
  });

  return {
    arrangedCount: arrangedElementIds.length,
    arrangedElementIds,
  };
}
