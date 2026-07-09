import { arrayToMap, sceneCoordsToViewportCoords } from "@excalidraw/common";
import {
  CaptureUpdateAction,
  getElementBounds,
  isInitializedImageElement,
  type MaybeTransformHandleType,
} from "@excalidraw/element";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FC,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";

import type {
  ExcalidrawElement,
  ExcalidrawImageElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  BinaryFileData,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  formatV1RequestError,
  postChatStreamKjgn,
  postChatStreamKjgnEditText,
  uploadSimpleImage,
  type KjgnEditTextEntry,
} from "../../../api/v1";
import {
  DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_LABEL_MARK,
  DESIGN_ASSISTANT_IMAGE_MARK,
  type DesignAssistantImageMark,
  computeDesignAssistantSceneFrameBesideElement,
  insertDesignAssistantGeneratingPlaceholder,
  isCanvasGeneratorCompletedImageElement,
  isCanvasGeneratorImageElement,
  isDesignAssistantGeneratingPlaceholder,
  isImageCropBlockedForCanvasElement,
  readDesignAssistantImageMark,
  readImageElementSceneFrame,
  removeDesignAssistantCanvasPlaceholder,
  replaceDesignAssistantCanvasImageFromDataUrl,
  resolveHbProjectIdForApi,
  resolveImageElementNaturalPixelSize,
  resolveImageElementNaturalPixelSizeAsync,
} from "../../../lib";
import {
  filenameWithDataUrlExtension,
  triggerAnchorDownload,
} from "../../../lib";
import {
  applyDesignAssistantImageAdjustToElement,
  getDesignAssistantImageExportDataUrl,
  readDesignAssistantImageAdjust,
} from "../../../lib";

import {
  useCloseOnPointerDownOutside,
  ComposerCreditCostBadge,
} from "../../composer";
import { useFlowMenuBelowAnchor } from "../hooks/useFlowMenuBelowAnchor";
import {
  isPointerInViewportRect,
  viewportAxisAlignedBoundsFromSceneAabb,
} from "../../../lib";
import { designAssistantCanvasStacking } from "../../../lib";
import { ImageAdjustPanel } from "../ImageAdjustPanel";
import {
  computeImageAdjustPanelFixedStyle,
  createDefaultImageAdjustValues,
  type ImageAdjustValues,
} from "../../../lib/design-assistant/imageAdjustPanel";
import {
  computeExpandTargetFrameSizeContainingImage,
  computeHdUpscalePlaceholderDisplaySize,
  EXPAND_ASPECT_SHAPE_CLASS,
  EXPAND_IMAGE_ASPECT_OPTIONS,
  flowMenuPortalFixedStyle,
  getKjgnActionCreditCost,
  getKjgnHdUpscaleCreditCost,
  KJGN_EXPAND_IMAGE_ID,
  KJGN_EXPAND_IMAGE_PROGRESS_OVERLAY_MESSAGE,
  KJGN_EXPAND_IMAGE_QUESTION,
  parseExpandAspectRatioWidthOverHeight,
  HD_UPSCALE_PRESETS,
  KJGN_APPLY_EDIT_RESULT_IMAGE_TITLE,
  KJGN_APPLY_EDIT_TEXT_ID,
  KJGN_EDIT_TEXT_EMPTY_RESULT_TOAST,
  type ExpandImageAspectKey,
  type HdUpscalePresetKey,
  type KjgnEditTextGroup2SessionRow,
  type KjgnToolbarActionConfig,
  assistantImageToolbarFlowHintAtom,
  resolveAssistantImageToolbarFlowHint,
} from "../../../lib";
import { useSetAtom } from "../../../app-jotai";
import {
  AspectRatioShapeIcon,
  CanvasImageLabelEditTextRowResetIcon,
  CanvasImageLabelEditTextRowTrashIcon,
  CanvasImageLabelGlyphIcon,
  CanvasImageLabelToolbarAdjustIcon,
  CanvasImageLabelToolbarCropIcon,
  CanvasImageLabelToolbarDownloadIcon,
  CanvasImageLabelToolbarPreviewIcon,
  CanvasImageLabelToolbarEditTextIcon,
  CanvasImageLabelToolbarExpandIcon,
  CanvasImageLabelToolbarHdUpscaleIcon,
  CanvasImageLabelToolbarRemoveBgIcon,
  MenuCheckIcon,
  ToolbarChevronDownIcon,
} from "../../icons";
import {
  CanvasElementMetaRow,
  useCanvasElementTitleEdit,
} from "../../canvas-element-meta";
import { AssistantImageLightbox } from "../AssistantImageLightbox";

import "./DesignAssistantCanvasImageLabels.scss";

const KJGN_TOOLBAR_ACTIONS: readonly KjgnToolbarActionConfig[] = [
  {
    id: "1",
    question: "变高清",
    label: "变高清",
    busyMessage: "图片高清中...",
    Icon: CanvasImageLabelToolbarHdUpscaleIcon,
  },
  {
    id: "2",
    question: "去背景",
    label: "移除背景",
    busyMessage: "移除背景中...",
    Icon: CanvasImageLabelToolbarRemoveBgIcon,
  },
  {
    id: "3",
    question: "编辑文字",
    label: "编辑文字",
    busyMessage: "文字提取中...",
    Icon: CanvasImageLabelToolbarEditTextIcon,
  },
  {
    id: KJGN_EXPAND_IMAGE_ID,
    question: KJGN_EXPAND_IMAGE_QUESTION,
    label: "扩图",
    busyMessage: KJGN_EXPAND_IMAGE_PROGRESS_OVERLAY_MESSAGE,
    Icon: CanvasImageLabelToolbarExpandIcon,
  },
  {
    id: "adjust",
    question: "",
    label: "调整",
    Icon: CanvasImageLabelToolbarAdjustIcon,
  },
  {
    id: "crop",
    question: "",
    label: "裁剪图片",
    Icon: CanvasImageLabelToolbarCropIcon,
    nativeCropOnly: true,
  },
];

const KJGN_EDIT_TEXT_APPLY_CREDIT_COST = getKjgnActionCreditCost(
  KJGN_APPLY_EDIT_TEXT_ID,
)!;
const KJGN_EXPAND_IMAGE_CREDIT_COST =
  getKjgnActionCreditCost(KJGN_EXPAND_IMAGE_ID)!;

const kjgnEditTextGroup2SessionCache = new Map<
  string,
  KjgnEditTextGroup2SessionRow[]
>();

function sessionRowsToKjgnEditTextEntries(
  rows: readonly KjgnEditTextGroup2SessionRow[],
): KjgnEditTextEntry[] {
  return rows.map((row) => ({
    position: row.position,
    text: row.text,
    editTxt: row.text,
  }));
}

function writeKjgnEditTextGroup2SessionCache(
  elementId: string,
  rows: readonly { position: string; text: string }[] | null,
): void {
  if (rows == null) {
    kjgnEditTextGroup2SessionCache.delete(elementId);
    return;
  }
  kjgnEditTextGroup2SessionCache.set(
    elementId,
    rows.map((r) => ({ position: r.position, text: r.text })),
  );
}

/** 选中指定设计助手图片（编辑文字前恢复焦点） */
function selectCanvasAssistantImage(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): void {
  if (api.isDestroyed) {
    return;
  }
  const exists = api
    .getSceneElements()
    .some((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!exists) {
    return;
  }
  api.updateScene({
    appState: {
      selectedElementIds: { [elementId]: true },
    },
    captureUpdate: CaptureUpdateAction.EVENTUALLY,
  });
}

/** 选区与键盘焦点落到指定图元（如「应用修改」占位图） */
function focusCanvasAssistantImage(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): void {
  selectCanvasAssistantImage(api, elementId);
  requestAnimationFrame(() => {
    if (api.isDestroyed) {
      return;
    }
    document
      .querySelector<HTMLElement>(".excalidraw.excalidraw-container")
      ?.focus({ preventScroll: true });
  });
}

/** 标签行底边与选区顶边之间的空隙（设计图约 4–8px） */
const LABEL_GAP_ABOVE_IMAGE_PX = 6;

/** `appState.zoom.value` ≥ 此值视为画布 100% 及以上；低于 100% 时工具栏不收字，便于缩小画布后仍保持完整条带 */
const TOOLBAR_ZOOM_STABLE_AT = 1;

/** 视口选区宽度小于此值且 zoom ≥ 100% 时工具栏仅显示图标、隐藏文案 */
const TOOLBAR_COMPACT_MAX_VIEWPORT_WIDTH_PX = 240;

function isCornerTransformHandle(t: MaybeTransformHandleType): boolean {
  return t === "nw" || t === "ne" || t === "sw" || t === "se";
}

/** 边中点缩放时仍隐藏标签；旋转与四角缩放时继续展示 */
function shouldHideAssistantImageLabelsForResize(appState: AppState): boolean {
  if (!appState.resizingElement) {
    return false;
  }
  const h = appState.activeTransformHandleType;
  if (h === "rotation" || isCornerTransformHandle(h)) {
    return false;
  }
  return true;
}

function readAssistantImageMark(
  el: ExcalidrawElement,
): DesignAssistantImageMark | null {
  if (el.type !== "image" || el.isDeleted || !el.customData) {
    return null;
  }
  const raw = el.customData[DESIGN_ASSISTANT_IMAGE_MARK];
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const title =
    typeof (raw as DesignAssistantImageMark).title === "string"
      ? (raw as DesignAssistantImageMark).title
      : "";
  const surRaw = (raw as DesignAssistantImageMark).sourceImageUrl;
  const sur = typeof surRaw === "string" ? surRaw.trim() : "";
  const fidRaw = (raw as DesignAssistantImageMark).fileId;
  const fid = typeof fidRaw === "string" ? fidRaw.trim() : "";
  const nwRaw = (raw as DesignAssistantImageMark).naturalWidth;
  const nhRaw = (raw as DesignAssistantImageMark).naturalHeight;
  const nw =
    typeof nwRaw === "number" && Number.isFinite(nwRaw) && nwRaw > 0
      ? Math.round(nwRaw)
      : undefined;
  const nh =
    typeof nhRaw === "number" && Number.isFinite(nhRaw) && nhRaw > 0
      ? Math.round(nhRaw)
      : undefined;
  const mark: DesignAssistantImageMark = { title };
  const generatorKindRaw = (raw as DesignAssistantImageMark)
    .canvasGeneratorKind;
  if (generatorKindRaw === "image" || generatorKindRaw === "video") {
    mark.canvasGeneratorKind = generatorKindRaw;
  }
  if (sur) {
    mark.sourceImageUrl = sur;
  }
  if (fid) {
    mark.fileId = fid;
  }
  if (nw != null && nh != null) {
    mark.naturalWidth = nw;
    mark.naturalHeight = nh;
  }
  return mark;
}

/**
 * 构造 kjgn 请求体里的 `image`：有外链则复用，否则从画布二进制上传（与工具栏 kjgn / 高清占位流程一致）。
 * 调用方需已保证 `reuseUrl` 或 `dataURL` 至少其一可用。
 */
async function resolveKjgnImageFieldFromCanvasBinary(params: {
  reuseUrl: string | undefined;
  dataURL: string | undefined;
  bin: BinaryFileData | undefined;
}): Promise<string> {
  const trimmed = params.reuseUrl?.trim();
  if (trimmed) {
    return trimmed;
  }
  const blob = await (await fetch(params.dataURL as string)).blob();
  const mime = params.bin?.mimeType || blob.type || "image/png";
  const file = new File([blob], "design-assistant-canvas.png", {
    type: mime,
  });
  return (await uploadSimpleImage(file)).viewPath;
}

/** 为「生成中」占位图写入设计助手标记的默认标题（与完成后 replace 使用的名称一致） */
function stampDesignAssistantPlaceholderImageTitle(
  api: ExcalidrawImperativeAPI,
  placeholderElementId: string,
  title: string,
  generatingLabel?: string,
): void {
  if (api.isDestroyed) {
    return;
  }
  const phEl = api
    .getSceneElements()
    .find(
      (e) =>
        e.id === placeholderElementId && !e.isDeleted && e.type === "image",
    );
  if (!phEl || phEl.type !== "image") {
    return;
  }
  const prevCustom =
    phEl.customData && typeof phEl.customData === "object"
      ? { ...phEl.customData }
      : {};
  api.mutateElement(phEl, {
    customData: {
      ...prevCustom,
      ...(generatingLabel?.trim()
        ? {
            [DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_LABEL_MARK]:
              generatingLabel.trim(),
          }
        : {}),
      [DESIGN_ASSISTANT_IMAGE_MARK]: { title },
    },
  });
}

async function insertKjgnResultPlaceholderBesideSource(params: {
  api: ExcalidrawImperativeAPI;
  sourceElementId: string;
  sourceSize: { width: number; height: number };
  title: string;
  generatingLabel: string;
}): Promise<{
  placeholderId: string;
  sceneFrame: NonNullable<
    ReturnType<typeof computeDesignAssistantSceneFrameBesideElement>
  >;
} | null> {
  const placeholderSceneFrame = computeDesignAssistantSceneFrameBesideElement(
    params.api,
    params.sourceElementId,
    params.sourceSize,
  );
  if (!placeholderSceneFrame) {
    return null;
  }

  const aspectSize = `${params.sourceSize.width}:${params.sourceSize.height}`;
  const placeholderId = await insertDesignAssistantGeneratingPlaceholder(
    params.api,
    aspectSize,
    undefined,
    placeholderSceneFrame,
  );
  if (!placeholderId) {
    return null;
  }

  stampDesignAssistantPlaceholderImageTitle(
    params.api,
    placeholderId,
    params.title,
    params.generatingLabel,
  );
  return { placeholderId, sceneFrame: placeholderSceneFrame };
}

function resolveLivePlaceholderSceneFrame(
  api: ExcalidrawImperativeAPI,
  placeholderId: string,
  fallbackSceneFrame: NonNullable<
    ReturnType<typeof computeDesignAssistantSceneFrameBesideElement>
  >,
): NonNullable<ReturnType<typeof computeDesignAssistantSceneFrameBesideElement>> {
  const phAfter = api
    .getSceneElements()
    .find(
      (x) => x.id === placeholderId && !x.isDeleted && x.type === "image",
    );
  return phAfter && phAfter.type === "image"
    ? readImageElementSceneFrame(phAfter)
    : fallbackSceneFrame;
}

function resolveHdUpscaleToolbarDisplayDims(
  api: ExcalidrawImperativeAPI | null,
  elementId: string,
  preset: HdUpscalePresetKey,
): { width: number; height: number } | null {
  if (!api || api.isDestroyed) {
    return null;
  }
  const el = api
    .getSceneElements()
    .find((x) => x.id === elementId && !x.isDeleted && x.type === "image");
  if (!el || el.type !== "image") {
    return null;
  }
  const naturalSize = resolveImageElementNaturalPixelSize(el);
  return computeHdUpscalePlaceholderDisplaySize(
    naturalSize.width,
    naturalSize.height,
    preset,
  );
}

type OverlayLayout = {
  elementId: string;
  left: number;
  top: number;
  width: number;
  /** 选区图在视口中的轴对齐包围盒（用于处理中遮罩） */
  imageMaskLeft: number;
  imageMaskTop: number;
  imageMaskWidth: number;
  imageMaskHeight: number;
  /** 画布缩放系数，1 为 100% */
  zoomValue: number;
  title: string;
  dimW: number;
  dimH: number;
};

function overlayLayoutsEqual(
  previousLayout: OverlayLayout | null,
  nextLayout: OverlayLayout | null,
): boolean {
  if (previousLayout === nextLayout) {
    return true;
  }
  if (previousLayout == null || nextLayout == null) {
    return false;
  }
  return (
    previousLayout.elementId === nextLayout.elementId &&
    previousLayout.left === nextLayout.left &&
    previousLayout.top === nextLayout.top &&
    previousLayout.width === nextLayout.width &&
    previousLayout.imageMaskLeft === nextLayout.imageMaskLeft &&
    previousLayout.imageMaskTop === nextLayout.imageMaskTop &&
    previousLayout.imageMaskWidth === nextLayout.imageMaskWidth &&
    previousLayout.imageMaskHeight === nextLayout.imageMaskHeight &&
    previousLayout.zoomValue === nextLayout.zoomValue &&
    previousLayout.title === nextLayout.title &&
    previousLayout.dimW === nextLayout.dimW &&
    previousLayout.dimH === nextLayout.dimH
  );
}

function computeOverlay(
  api: ExcalidrawImperativeAPI,
  el: ExcalidrawElement,
): OverlayLayout | null {
  if (api.isDestroyed || el.type !== "image" || el.isDeleted) {
    return null;
  }
  const mark =
    readDesignAssistantImageMark(el.customData) ?? readAssistantImageMark(el);
  if (!mark) {
    return null;
  }
  if (
    isCanvasGeneratorImageElement(el) &&
    !isCanvasGeneratorCompletedImageElement(el)
  ) {
    return null;
  }

  const elements = api.getSceneElements();
  const elementsMap = arrayToMap(elements);
  const [x1, y1, x2, y2] = getElementBounds(el, elementsMap);
  const appState = api.getAppState();

  if (
    appState.contextMenu ||
    appState.newElement ||
    shouldHideAssistantImageLabelsForResize(appState) ||
    appState.openMenu ||
    appState.viewModeEnabled
  ) {
    return null;
  }

  const tl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y1 }, appState);
  const tr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y1 }, appState);
  const mask = viewportAxisAlignedBoundsFromSceneAabb(appState, x1, y1, x2, y2);

  return {
    elementId: el.id,
    left: tl.x,
    top: tl.y - LABEL_GAP_ABOVE_IMAGE_PX,
    width: Math.max(1, tr.x - tl.x),
    imageMaskLeft: mask.left,
    imageMaskTop: mask.top,
    imageMaskWidth: mask.width,
    imageMaskHeight: mask.height,
    zoomValue: appState.zoom.value,
    title: mark.title,
    dimW: Math.round(el.width),
    dimH: Math.round(el.height),
  };
}

/** kjgn 处理遮罩：按图元当前包围盒换算视口矩形（随拖拽/缩放/滚动更新），与工具栏是否隐藏无关 */
function computeAssistantImageMaskViewportRect(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): { left: number; top: number; width: number; height: number } | null {
  if (api.isDestroyed) {
    return null;
  }
  const elements = api.getSceneElements();
  const el = elements.find(
    (e) => e.id === elementId && !e.isDeleted && e.type === "image",
  );
  if (!el || el.type !== "image") {
    return null;
  }
  if (!readAssistantImageMark(el)) {
    return null;
  }
  const elementsMap = arrayToMap(elements);
  const [x1, y1, x2, y2] = getElementBounds(el, elementsMap);
  const appState = api.getAppState();
  return viewportAxisAlignedBoundsFromSceneAabb(appState, x1, y1, x2, y2);
}

/** 扩图预览：由选区视口 mask 与画幅推算目标外框与九宫格几何 */
type ExpandPreviewGeom = {
  expandFrameLeft: number;
  expandFrameTop: number;
  expandFrameW: number;
  expandFrameH: number;
  expandImgRelX: number;
  expandImgRelY: number;
  imgW: number;
  imgH: number;
};

function computeExpandPreviewGeomFromMaskRect(
  mask: { left: number; top: number; width: number; height: number },
  aspectKey: ExpandImageAspectKey,
): ExpandPreviewGeom | null {
  const expandTargetRatio = parseExpandAspectRatioWidthOverHeight(aspectKey);
  const { frameW: expandFrameW, frameH: expandFrameH } =
    computeExpandTargetFrameSizeContainingImage(
      mask.width,
      mask.height,
      expandTargetRatio,
    );
  if (expandFrameW <= 0 || expandFrameH <= 0) {
    return null;
  }
  const expandFrameCenterX = mask.left + mask.width / 2;
  const expandFrameCenterY = mask.top + mask.height / 2;
  const expandFrameLeft = expandFrameCenterX - expandFrameW / 2;
  const expandFrameTop = expandFrameCenterY - expandFrameH / 2;
  return {
    expandFrameLeft,
    expandFrameTop,
    expandFrameW,
    expandFrameH,
    expandImgRelX: mask.left - expandFrameLeft,
    expandImgRelY: mask.top - expandFrameTop,
    imgW: mask.width,
    imgH: mask.height,
  };
}

function getExpandPreviewGeomForElement(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  aspectKey: ExpandImageAspectKey,
): ExpandPreviewGeom | null {
  const rect = computeAssistantImageMaskViewportRect(api, elementId);
  if (!rect) {
    return null;
  }
  return computeExpandPreviewGeomFromMaskRect(rect, aspectKey);
}

/** 扩图 kjgn 成功后 `replaceDesignAssistantCanvasImageFromDataUrl` 的 `sceneFrame` 选项 */
function buildExpandKjgnReplaceOptions(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  aspectKey: ExpandImageAspectKey,
): {
  sceneFrame: {
    centerX: number;
    centerY: number;
    width: number;
    height: number;
  };
} | null {
  const elAfter = api
    .getSceneElements()
    .find((x) => x.id === elementId && !x.isDeleted && x.type === "image");
  if (!elAfter || elAfter.type !== "image") {
    return null;
  }
  const elementsMapAfter = arrayToMap(api.getSceneElements());
  const [bx1, by1, bx2, by2] = getElementBounds(elAfter, elementsMapAfter);
  const sceneIW = Math.max(1, bx2 - bx1);
  const sceneIH = Math.max(1, by2 - by1);
  const expandTargetRatio = parseExpandAspectRatioWidthOverHeight(aspectKey);
  const { frameW: sceneFrameW, frameH: sceneFrameH } =
    computeExpandTargetFrameSizeContainingImage(
      sceneIW,
      sceneIH,
      expandTargetRatio,
    );
  return {
    sceneFrame: {
      centerX: (bx1 + bx2) / 2,
      centerY: (by1 + by2) / 2,
      width: sceneFrameW,
      height: sceneFrameH,
    },
  };
}

/** kjgn 进行中仅持久化提示文案；遮罩几何每帧用 {@link computeAssistantImageMaskViewportRect} 计算 */
type KjgnProcessingMaskEntry = {
  message: string;
  /** 为 true 时不绘制图片区处理遮罩，改在扩图目标画幅 portal 上全框提示 */
  expandProgressOverlay?: boolean;
};

/** 画布「编辑文字」浮层：接口 `Group2` 解析后的条目（含 `editTxt`） */
type EditTextPanelState = {
  elementId: string;
  entries: KjgnEditTextEntry[];
};

/** 与「扩图条激活」等价：有 layout 且可展示助手工具栏且当前为扩图条目标图 */
function isExpandImageToolbarBarActive(
  layout: OverlayLayout | null,
  editingTitle: boolean,
  editTextPanel: EditTextPanelState | null,
  expandImageForElementId: string | null,
): boolean {
  if (layout == null || editingTitle) {
    return false;
  }
  if (editTextPanel != null && layout.elementId === editTextPanel.elementId) {
    return false;
  }
  if (isDesignAssistantGeneratingPlaceholder(layout.elementId)) {
    return false;
  }
  return expandImageForElementId === layout.elementId;
}

const EDIT_TEXT_PANEL_GAP_PX = 12;
/** 弹窗宽度：左右 padding 44 + 内容区最小 276 */
const EDIT_TEXT_PANEL_OUTER_WIDTH_PX = 44 + 276;
/** 弹窗最大高度（设计稿） */
const EDIT_TEXT_PANEL_MAX_HEIGHT_PX = 400;

export const DesignAssistantCanvasImageLabels: FC<{
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}> = ({ excalidrawAPI }) => {
  const [layout, setLayout] = useState<OverlayLayout | null>(null);
  const layoutRef = useRef<OverlayLayout | null>(null);
  layoutRef.current = layout;
  /** 每张图独立的 kjgn 处理遮罩，切换选区后其它图仍可操作工具栏并发请求 */
  const [kjgnProcessingByElementId, setKjgnProcessingByElementId] = useState<
    Record<string, KjgnProcessingMaskEntry>
  >({});
  const [editTextPanel, setEditTextPanel] = useState<EditTextPanelState | null>(
    null,
  );
  /** 「编辑文字」kjgn 按图进行中；请求期间不因失焦关该图弹窗，结束后由结果再选中并打开 */
  const [editTextKjgnInFlightByElementId, setEditTextKjgnInFlightByElementId] =
    useState<Record<string, true>>({});
  /** 点击「放大」后：当前图进入高清放大条，选倍数再点闪电提交 kjgn */
  const [hdUpscaleForElementId, setHdUpscaleForElementId] = useState<
    string | null
  >(null);
  const [hdUpscalePreset, setHdUpscalePreset] =
    useState<HdUpscalePresetKey>("4k");
  /** 档位自定义下拉（参考稿：白底圆角菜单 + 选中项浅灰底） */
  const [hdUpscalePresetMenuOpen, setHdUpscalePresetMenuOpen] = useState(false);
  const hdUpscalePresetAnchorRef = useRef<HTMLDivElement | null>(null);
  const hdUpscalePresetMenuRef = useRef<HTMLDivElement | null>(null);
  /** 点击「扩图」后：当前图进入扩图条，选画幅（消耗钮暂不接 kjgn） */
  const [expandImageForElementId, setExpandImageForElementId] = useState<
    string | null
  >(null);
  const [expandAspectRatio, setExpandAspectRatio] =
    useState<ExpandImageAspectKey>("1:1");
  const [expandPresetMenuOpen, setExpandPresetMenuOpen] = useState(false);
  const expandPresetAnchorRef = useRef<HTMLDivElement | null>(null);
  const expandPresetMenuRef = useRef<HTMLDivElement | null>(null);
  /** 点击「调整」后：当前图打开调整面板 */
  const [imageAdjustForElementId, setImageAdjustForElementId] = useState<
    string | null
  >(null);
  const [imagePreview, setImagePreview] = useState<{
    dataUrl: string;
    title: string;
  } | null>(null);
  const [imageAdjustValuesByElementId, setImageAdjustValuesByElementId] =
    useState<Record<string, ImageAdjustValues>>({});
  const imageAdjustForElementIdRef = useRef<string | null>(null);
  imageAdjustForElementIdRef.current = imageAdjustForElementId;
  const toolbarWrapRef = useRef<HTMLDivElement | null>(null);
  const imageAdjustPanelRef = useRef<HTMLDivElement | null>(null);
  /** 扩图请求已发出、工具栏已关：仍按该图 id + 画幅绘制九宫格遮罩直至接口结束（失焦也不断） */
  const [expandKjgnOverlayInFlight, setExpandKjgnOverlayInFlight] = useState<{
    elementId: string;
    expandAspectRatio: ExpandImageAspectKey;
  } | null>(null);
  const editTextApplyingRef = useRef(false);
  const kjgnResultPlaceholderBusySourceIdsRef = useRef<Set<string>>(
    new Set(),
  );
  const [, setKjgnResultPlaceholderBusyCount] = useState(0);
  const kjgnProcessingByElementIdRef = useRef<
    Record<string, KjgnProcessingMaskEntry>
  >({});
  kjgnProcessingByElementIdRef.current = kjgnProcessingByElementId;
  const hdUpscaleForElementIdRef = useRef<string | null>(null);
  hdUpscaleForElementIdRef.current = hdUpscaleForElementId;
  const expandImageForElementIdRef = useRef<string | null>(null);
  expandImageForElementIdRef.current = expandImageForElementId;
  const expandKjgnOverlayInFlightRef = useRef<{
    elementId: string;
    expandAspectRatio: ExpandImageAspectKey;
  } | null>(null);
  expandKjgnOverlayInFlightRef.current = expandKjgnOverlayInFlight;
  const editingElementIdRef = useRef<string | null>(null);

  const setKjgnResultPlaceholderBusyForSource = useCallback(
    (elementId: string, busy: boolean) => {
      const busyIds = kjgnResultPlaceholderBusySourceIdsRef.current;
      if (busy) {
        busyIds.add(elementId);
      } else {
        busyIds.delete(elementId);
      }
      setKjgnResultPlaceholderBusyCount(busyIds.size);
    },
    [],
  );

  const isCanvasImageCommandInFlightForElement = useCallback(
    (elementId: string | null | undefined) => {
      if (!elementId) {
        return false;
      }
      return (
        kjgnProcessingByElementIdRef.current[elementId] != null ||
        kjgnResultPlaceholderBusySourceIdsRef.current.has(elementId)
      );
    },
    [],
  );

  const {
    editingTitle,
    draftTitle,
    setDraftTitle,
    titleInputRef,
    skipBlurCommitRef,
    beginTitleEdit: beginTitleEditBase,
    commitTitle,
    cancelTitleEdit: cancelTitleEditBase,
    exitTitleEdit,
  } = useCanvasElementTitleEdit({
    title: layout?.title ?? "",
    active: layout != null,
    onCommit: (nextTitle) => {
      const api = excalidrawAPI;
      const targetId = editingElementIdRef.current;
      if (!api || api.isDestroyed || !targetId) {
        return;
      }
      const el = api
        .getSceneElements()
        .find((e) => e.id === targetId && !e.isDeleted && e.type === "image");
      if (el) {
        const prevCustom =
          el.customData && typeof el.customData === "object"
            ? { ...el.customData }
            : {};
        const prevMark = readAssistantImageMark(el);
        const nextMark: DesignAssistantImageMark = {
          title: nextTitle.trim(),
          ...(prevMark?.sourceImageUrl
            ? { sourceImageUrl: prevMark.sourceImageUrl }
            : {}),
          ...(prevMark?.fileId ? { fileId: prevMark.fileId } : {}),
          ...(prevMark?.naturalWidth != null && prevMark?.naturalHeight != null
            ? {
                naturalWidth: prevMark.naturalWidth,
                naturalHeight: prevMark.naturalHeight,
              }
            : {}),
        };
        api.mutateElement(el as ExcalidrawImageElement, {
          customData: {
            ...prevCustom,
            [DESIGN_ASSISTANT_IMAGE_MARK]: nextMark,
          },
        });
      }
      editingElementIdRef.current = null;
    },
  });

  const beginTitleEdit = useCallback(() => {
    if (!layout) {
      return;
    }
    editingElementIdRef.current = layout.elementId;
    beginTitleEditBase();
  }, [beginTitleEditBase, layout]);

  const cancelTitleEdit = useCallback(() => {
    cancelTitleEditBase();
    editingElementIdRef.current = null;
  }, [cancelTitleEditBase]);

  const expandPreviewDomId = useId().replace(/:/g, "");

  const closeHdPresetMenu = useCallback(() => {
    setHdUpscalePresetMenuOpen(false);
  }, []);

  const closeExpandPresetMenu = useCallback(() => {
    setExpandPresetMenuOpen(false);
  }, []);

  const closeImageAdjustPanel = useCallback(() => {
    setImageAdjustForElementId(null);
  }, []);

  const setAssistantImageToolbarFlowHint = useSetAtom(
    assistantImageToolbarFlowHintAtom,
  );

  useEffect(() => {
    setAssistantImageToolbarFlowHint(
      resolveAssistantImageToolbarFlowHint({
        layout,
        editingTitle,
        editTextPanel,
        hdUpscaleForElementId,
        expandImageForElementId,
        imageAdjustForElementId,
      }),
    );
    return () => setAssistantImageToolbarFlowHint(null);
  }, [
    layout,
    editingTitle,
    editTextPanel,
    hdUpscaleForElementId,
    expandImageForElementId,
    imageAdjustForElementId,
    setAssistantImageToolbarFlowHint,
  ]);

  const layoutMenuDeps: readonly unknown[] = [
    layout?.left,
    layout?.top,
    layout?.width,
    layout?.elementId,
    layout?.zoomValue,
    layout?.dimW,
    layout?.dimH,
  ];

  const { menuBox: hdUpscalePresetMenuBox } = useFlowMenuBelowAnchor(
    hdUpscalePresetMenuOpen,
    hdUpscalePresetAnchorRef,
    hdUpscalePresetMenuRef,
    closeHdPresetMenu,
    layoutMenuDeps,
  );

  const { menuBox: expandPresetMenuBox } = useFlowMenuBelowAnchor(
    expandPresetMenuOpen,
    expandPresetAnchorRef,
    expandPresetMenuRef,
    closeExpandPresetMenu,
    layoutMenuDeps,
  );

  /** 有 kjgn 进行中时随 refresh 递增，避免 layout 未变时遮罩几何不刷新 */
  const [kjgnProcessingMaskLayoutTick, setKjgnProcessingMaskLayoutTick] =
    useState(0);
  /** 与画布 `croppingElementId` 同步，便于仅裁剪态变化时工具栏仍重绘（如裁剪按钮选中） */
  const [sceneCroppingElementId, setSceneCroppingElementId] = useState<
    string | null
  >(null);
  /** Portal 在 body 上，需与画布 `.excalidraw.excalidraw-container.theme--dark` 同步以使用暗色 token */
  const [labelsPortalThemeDark, setLabelsPortalThemeDark] = useState(false);

  const refresh = useCallback(() => {
    const api = excalidrawAPI;
    let next: OverlayLayout | null = null;

    if (api && !api.isDestroyed) {
      const appState = api.getAppState();
      const cropId = appState.croppingElementId;
      setSceneCroppingElementId((prev) => (prev === cropId ? prev : cropId));
      const excalRoot = document.querySelector<HTMLElement>(
        ".excalidraw.excalidraw-container",
      );
      const editorDark = excalRoot?.classList.contains("theme--dark") ?? false;
      setLabelsPortalThemeDark((prev) =>
        prev === editorDark ? prev : editorDark,
      );
      const selectedIds = Object.keys(appState.selectedElementIds).filter(
        (id) => appState.selectedElementIds[id],
      );
      if (selectedIds.length === 1) {
        const elements = api.getSceneElements();
        const el = elements.find(
          (e) => e.id === selectedIds[0] && !e.isDeleted,
        );
        if (el && !isDesignAssistantGeneratingPlaceholder(el.id)) {
          next = computeOverlay(api, el);
        }
      }
    } else {
      setSceneCroppingElementId((prev) => (prev == null ? prev : null));
      setLabelsPortalThemeDark(false);
    }

    setLayout((prev) => (overlayLayoutsEqual(prev, next) ? prev : next));

    if (
      Object.keys(kjgnProcessingByElementIdRef.current).length > 0 ||
      expandKjgnOverlayInFlightRef.current != null
    ) {
      setKjgnProcessingMaskLayoutTick((n) => n + 1);
    }

    if (!next) {
      exitTitleEdit();
      editingElementIdRef.current = null;
      setHdUpscaleForElementId(null);
      setExpandImageForElementId(null);
      setImageAdjustForElementId(null);
      return;
    }

    if (
      imageAdjustForElementIdRef.current != null &&
      next.elementId !== imageAdjustForElementIdRef.current
    ) {
      setImageAdjustForElementId(null);
    }

    if (
      hdUpscaleForElementIdRef.current != null &&
      next.elementId !== hdUpscaleForElementIdRef.current
    ) {
      setHdUpscaleForElementId(null);
    }

    if (
      expandImageForElementIdRef.current != null &&
      next.elementId !== expandImageForElementIdRef.current
    ) {
      setExpandImageForElementId(null);
    }

    if (
      editingElementIdRef.current != null &&
      next.elementId !== editingElementIdRef.current
    ) {
      exitTitleEdit();
      editingElementIdRef.current = null;
    }
  }, [excalidrawAPI, exitTitleEdit]);

  useLayoutEffect(() => {
    refresh();
  }, [refresh]);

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

  /** 主题切换不一定会触发 `onChange`，用 class 监听保证 portal 上 token 与编辑器一致 */
  useEffect(() => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed) {
      return;
    }
    const syncFromContainer = () => {
      const root = document.querySelector<HTMLElement>(
        ".excalidraw.excalidraw-container",
      );
      const dark = root?.classList.contains("theme--dark") ?? false;
      setLabelsPortalThemeDark((prev) => (prev === dark ? prev : dark));
    };
    let observer: MutationObserver | null = null;
    const tryAttach = () => {
      if (observer) {
        return true;
      }
      const root = document.querySelector<HTMLElement>(
        ".excalidraw.excalidraw-container",
      );
      if (!root) {
        return false;
      }
      syncFromContainer();
      observer = new MutationObserver(syncFromContainer);
      observer.observe(root, { attributes: true, attributeFilter: ["class"] });
      return true;
    };
    if (!tryAttach()) {
      const raf = requestAnimationFrame(() => {
        tryAttach();
      });
      const t = window.setTimeout(() => {
        tryAttach();
      }, 400);
      return () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(t);
        observer?.disconnect();
      };
    }
    return () => {
      observer?.disconnect();
    };
  }, [excalidrawAPI]);

  useEffect(() => {
    if (!editTextPanel) {
      return;
    }
    if (editTextKjgnInFlightByElementId[editTextPanel.elementId]) {
      return;
    }
    if (!layout || layout.elementId !== editTextPanel.elementId) {
      setEditTextPanel(null);
      return;
    }
    const api = excalidrawAPI;
    if (!api || api.isDestroyed) {
      setEditTextPanel(null);
      return;
    }
    const el = api
      .getSceneElements()
      .find(
        (e) =>
          e.id === editTextPanel.elementId &&
          !e.isDeleted &&
          e.type === "image",
      );
    if (!el) {
      setEditTextPanel(null);
    }
  }, [editTextPanel, layout, excalidrawAPI, editTextKjgnInFlightByElementId]);

  useEffect(() => {
    if (hdUpscaleForElementId == null) {
      setHdUpscalePresetMenuOpen(false);
    }
  }, [hdUpscaleForElementId]);

  useEffect(() => {
    if (expandImageForElementId == null) {
      setExpandPresetMenuOpen(false);
    }
  }, [expandImageForElementId]);

  const imageAdjustPanelOpen =
    imageAdjustForElementId != null &&
    layout != null &&
    imageAdjustForElementId === layout.elementId;

  const keepImageAdjustPanelOpenOnPointerDown = useCallback(
    (event: PointerEvent) => {
      const current = layoutRef.current;
      if (!current) {
        return false;
      }
      return isPointerInViewportRect(event.clientX, event.clientY, {
        left: current.imageMaskLeft,
        top: current.imageMaskTop,
        width: current.imageMaskWidth,
        height: current.imageMaskHeight,
      });
    },
    [],
  );

  useCloseOnPointerDownOutside(
    imageAdjustPanelOpen,
    toolbarWrapRef,
    imageAdjustPanelRef,
    closeImageAdjustPanel,
    keepImageAdjustPanelOpenOnPointerDown,
  );

  useEffect(() => {
    if (
      !editTextPanel &&
      hdUpscaleForElementId == null &&
      expandImageForElementId == null &&
      imageAdjustForElementId == null &&
      expandKjgnOverlayInFlight == null &&
      !hdUpscalePresetMenuOpen &&
      !expandPresetMenuOpen
    ) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") {
        return;
      }
      if (editTextPanel) {
        setEditTextPanel(null);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (expandPresetMenuOpen) {
        closeExpandPresetMenu();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (hdUpscalePresetMenuOpen) {
        closeHdPresetMenu();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (imageAdjustForElementId != null) {
        setImageAdjustForElementId(null);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (expandImageForElementId != null) {
        if (
          kjgnProcessingByElementIdRef.current[expandImageForElementId]
            ?.expandProgressOverlay
        ) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        setExpandImageForElementId(null);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const expandFlight = expandKjgnOverlayInFlightRef.current;
      if (
        expandFlight != null &&
        kjgnProcessingByElementIdRef.current[expandFlight.elementId]
          ?.expandProgressOverlay
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (hdUpscaleForElementId != null) {
        setHdUpscaleForElementId(null);
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [
    editTextPanel,
    closeExpandPresetMenu,
    closeHdPresetMenu,
    expandImageForElementId,
    expandKjgnOverlayInFlight,
    expandPresetMenuOpen,
    hdUpscaleForElementId,
    hdUpscalePresetMenuOpen,
    imageAdjustForElementId,
  ]);

  const pushToast = useCallback(
    (message: string) => {
      if (!message.trim()) {
        return;
      }
      const api = excalidrawAPI;
      if (!api || api.isDestroyed) {
        return;
      }
      api.setToast({ message, variant: "error", closable: true });
    },
    [excalidrawAPI],
  );

  const closeHdUpscaleChrome = useCallback(() => {
    setHdUpscalePresetMenuOpen(false);
    setHdUpscaleForElementId(null);
  }, []);

  /** 收起高清条 / 扩图条 / 编辑文字 / 调整面板，避免与裁剪模式 UI 叠用 */
  const dismissAssistantImageToolbarModes = useCallback(() => {
    setHdUpscalePresetMenuOpen(false);
    setHdUpscaleForElementId(null);
    setExpandImageForElementId(null);
    setExpandPresetMenuOpen(false);
    setEditTextPanel(null);
    setImageAdjustForElementId(null);
  }, []);

  const toggleNativeImageCropForLayoutElement = useCallback(() => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed || !layout) {
      return;
    }
    const el = api
      .getSceneElements()
      .find(
        (x) => x.id === layout.elementId && !x.isDeleted && x.type === "image",
      );
    if (el && isImageCropBlockedForCanvasElement(el)) {
      return;
    }
    if (api.getAppState().croppingElementId === layout.elementId) {
      api.updateScene({
        appState: {
          croppingElementId: null,
          isCropping: false,
        },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      return;
    }
    if (!el || !isInitializedImageElement(el)) {
      pushToast("图片尚未加载完成，请稍后重试");
      return;
    }
    dismissAssistantImageToolbarModes();
    selectCanvasAssistantImage(api, layout.elementId);
    api.updateScene({
      appState: {
        croppingElementId: layout.elementId,
        isCropping: false,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  }, [dismissAssistantImageToolbarModes, excalidrawAPI, layout, pushToast]);

  const runKjgnCanvasAction = useCallback(
    async (params: { question: string; id: string; busyMessage: string }) => {
      const api = excalidrawAPI;
      if (!api || api.isDestroyed || !layout) {
        return;
      }
      if (isCanvasImageCommandInFlightForElement(layout.elementId)) {
        return;
      }
      const el = api
        .getSceneElements()
        .find(
          (x) =>
            x.id === layout.elementId && !x.isDeleted && x.type === "image",
        );
      if (!el || el.type !== "image" || !el.fileId) {
        pushToast("图片尚未加载完成，请稍后重试");
        return;
      }
      setImageAdjustForElementId(null);
      if (params.id !== "5") {
        setExpandImageForElementId(null);
      }
      if (params.id !== "3") {
        setEditTextPanel(null);
      }
      if (params.id !== "1") {
        setHdUpscaleForElementId(null);
      }
      const elementId = layout.elementId;
      const isEditTextKjgn = params.id === "3";

      if (isEditTextKjgn) {
        if (kjgnEditTextGroup2SessionCache.has(elementId)) {
          const cachedRows = kjgnEditTextGroup2SessionCache.get(elementId)!;
          if (cachedRows.length === 0) {
            pushToast(KJGN_EDIT_TEXT_EMPTY_RESULT_TOAST);
            return;
          }
          const entries = sessionRowsToKjgnEditTextEntries(cachedRows);
          selectCanvasAssistantImage(api, elementId);
          setEditTextPanel({ elementId, entries });
          return;
        }
      }

      const mark = readAssistantImageMark(el);
      const reuseUrl = mark?.sourceImageUrl?.trim();
      const bin = api.getFiles()[el.fileId];
      const dataURL = bin?.dataURL;
      if (!reuseUrl && (typeof dataURL !== "string" || !dataURL)) {
        pushToast("无法读取图片数据，请稍后重试");
        return;
      }

      const shouldInsertResultPlaceholder = params.id === "2";
      let resultPlaceholder: Awaited<
        ReturnType<typeof insertKjgnResultPlaceholderBesideSource>
      > = null;
      let processingElementId = elementId;
      if (shouldInsertResultPlaceholder) {
        setKjgnResultPlaceholderBusyForSource(elementId, true);
        resultPlaceholder = await insertKjgnResultPlaceholderBesideSource({
          api,
          sourceElementId: elementId,
          sourceSize: {
            width: Math.max(1, Math.round(el.width)),
            height: Math.max(1, Math.round(el.height)),
          },
          title: "移除背景",
          generatingLabel: "移除背景中",
        });
        if (!resultPlaceholder) {
          setKjgnResultPlaceholderBusyForSource(elementId, false);
          pushToast("无法插入占位图，请稍后重试");
          return;
        }
        processingElementId = resultPlaceholder.placeholderId;
        focusCanvasAssistantImage(api, resultPlaceholder.placeholderId);
      }

      if (isEditTextKjgn) {
        selectCanvasAssistantImage(api, elementId);
        setEditTextKjgnInFlightByElementId((prev) => ({
          ...prev,
          [elementId]: true,
        }));
      }
      if (!resultPlaceholder) {
        setKjgnProcessingByElementId((prev) => ({
          ...prev,
          [processingElementId]: { message: params.busyMessage },
        }));
      }
      try {
        const image = await resolveKjgnImageFieldFromCanvasBinary({
          reuseUrl,
          dataURL,
          bin,
        });
        const kjgnBody = {
          question: params.question,
          image,
          id: params.id,
          hbProjectId: resolveHbProjectIdForApi(),
        };
        if (params.id === "3") {
          const { entries } = await postChatStreamKjgnEditText(kjgnBody);
          writeKjgnEditTextGroup2SessionCache(elementId, entries);
          if (entries.length === 0) {
            pushToast(KJGN_EDIT_TEXT_EMPTY_RESULT_TOAST);
          } else {
            selectCanvasAssistantImage(api, elementId);
            setEditTextPanel({ elementId, entries });
          }
        } else {
          const kjgnData = await postChatStreamKjgn(kjgnBody);
          const replaceElementId =
            resultPlaceholder?.placeholderId ?? elementId;
          const livePlaceholderSceneFrame = resultPlaceholder
            ? resolveLivePlaceholderSceneFrame(
                api,
                resultPlaceholder.placeholderId,
                resultPlaceholder.sceneFrame,
              )
            : null;
          const replaceOptions = livePlaceholderSceneFrame
            ? { sceneFrame: livePlaceholderSceneFrame }
            : undefined;
          await replaceDesignAssistantCanvasImageFromDataUrl(
            api,
            replaceElementId,
            kjgnData.Group1DataUrl!,
            undefined,
            kjgnData.Group1 ?? undefined,
            kjgnData.fileId ?? undefined,
            replaceOptions,
          );
          if (resultPlaceholder) {
            focusCanvasAssistantImage(api, resultPlaceholder.placeholderId);
          }
        }
      } catch (err) {
        if (resultPlaceholder) {
          removeDesignAssistantCanvasPlaceholder(
            api,
            resultPlaceholder.placeholderId,
          );
        }
        const msg = formatV1RequestError(err, "处理失败，请稍后重试");
        pushToast(msg);
      } finally {
        setKjgnProcessingByElementId((prev) => {
          const next = { ...prev };
          delete next[processingElementId];
          return next;
        });
        if (shouldInsertResultPlaceholder) {
          setKjgnResultPlaceholderBusyForSource(elementId, false);
        }
        if (isEditTextKjgn) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              setEditTextKjgnInFlightByElementId((prev) => {
                const next = { ...prev };
                delete next[elementId];
                return next;
              });
            });
          });
        }
      }
    },
    [
      excalidrawAPI,
      isCanvasImageCommandInFlightForElement,
      layout,
      pushToast,
      setKjgnResultPlaceholderBusyForSource,
    ],
  );

  /** 扩图条「修改」：`id:5`、`question:扩图`、`size` 为画幅；遮罩在目标画幅 portal 上提示 */
  const runExpandImageKjgnSubmit = useCallback(async () => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed || !layout) {
      return;
    }
    const elementId = layout.elementId;
    if (expandImageForElementIdRef.current !== elementId) {
      return;
    }
    if (isCanvasImageCommandInFlightForElement(elementId)) {
      return;
    }
    const el = api
      .getSceneElements()
      .find((x) => x.id === elementId && !x.isDeleted && x.type === "image");
    if (!el || el.type !== "image" || !el.fileId) {
      pushToast("图片尚未加载完成，请稍后重试");
      return;
    }
    const mark = readAssistantImageMark(el);
    const reuseUrl = mark?.sourceImageUrl?.trim();
    const bin = api.getFiles()[el.fileId];
    const dataURL = bin?.dataURL;
    if (!reuseUrl && (typeof dataURL !== "string" || !dataURL)) {
      pushToast("无法读取图片数据，请稍后重试");
      return;
    }

    setHdUpscaleForElementId(null);
    setHdUpscalePresetMenuOpen(false);
    setExpandPresetMenuOpen(false);

    const aspectSnap = expandAspectRatio;
    setExpandImageForElementId(null);

    const expandFrameForSize = buildExpandKjgnReplaceOptions(
      api,
      elementId,
      aspectSnap,
    )?.sceneFrame;
    if (!expandFrameForSize) {
      pushToast("无法插入占位图，请稍后重试");
      return;
    }

    setKjgnResultPlaceholderBusyForSource(elementId, true);
    const resultPlaceholder = await insertKjgnResultPlaceholderBesideSource({
      api,
      sourceElementId: elementId,
      sourceSize: {
        width: expandFrameForSize.width,
        height: expandFrameForSize.height,
      },
      title: KJGN_EXPAND_IMAGE_QUESTION,
      generatingLabel: `${KJGN_EXPAND_IMAGE_QUESTION}中`,
    });
    if (!resultPlaceholder) {
      setKjgnResultPlaceholderBusyForSource(elementId, false);
      pushToast("无法插入占位图，请稍后重试");
      return;
    }
    const placeholderId = resultPlaceholder.placeholderId;
    focusCanvasAssistantImage(api, placeholderId);

    try {
      const image = await resolveKjgnImageFieldFromCanvasBinary({
        reuseUrl,
        dataURL,
        bin,
      });
      const kjgnBody = {
        question: KJGN_EXPAND_IMAGE_QUESTION,
        image,
        id: KJGN_EXPAND_IMAGE_ID,
        hbProjectId: resolveHbProjectIdForApi(),
        size: aspectSnap,
      };
      const kjgnData = await postChatStreamKjgn(kjgnBody);
      const liveSceneFrame = resolveLivePlaceholderSceneFrame(
        api,
        placeholderId,
        resultPlaceholder.sceneFrame,
      );
      await replaceDesignAssistantCanvasImageFromDataUrl(
        api,
        placeholderId,
        kjgnData.Group1DataUrl!,
        undefined,
        kjgnData.Group1 ?? undefined,
        kjgnData.fileId ?? undefined,
        { sceneFrame: liveSceneFrame },
      );
      focusCanvasAssistantImage(api, placeholderId);
    } catch (err) {
      removeDesignAssistantCanvasPlaceholder(api, placeholderId);
      const msg = formatV1RequestError(err, "处理失败，请稍后重试");
      pushToast(msg);
    } finally {
      setKjgnProcessingByElementId((prev) => {
        const next = { ...prev };
        delete next[placeholderId];
        return next;
      });
      setExpandKjgnOverlayInFlight(null);
      setKjgnResultPlaceholderBusyForSource(elementId, false);
    }
  }, [
    excalidrawAPI,
    expandAspectRatio,
    isCanvasImageCommandInFlightForElement,
    layout,
    pushToast,
    setKjgnResultPlaceholderBusyForSource,
  ]);

  /** 高清放大：关条 → 原图旁按源图像素比 + 档位查表插占位 → `id:1` + `size`（2k/4k）请求 → 替换占位 */
  const runHdUpscaleSubmitWithPlaceholder = useCallback(async () => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed || !layout) {
      return;
    }
    const sourceElementId = layout.elementId;
    if (isCanvasImageCommandInFlightForElement(sourceElementId)) {
      return;
    }
    const el = api
      .getSceneElements()
      .find(
        (x) => x.id === sourceElementId && !x.isDeleted && x.type === "image",
      );
    if (!el || el.type !== "image" || !el.fileId) {
      pushToast("图片尚未加载完成，请稍后重试");
      return;
    }

    const mark = readAssistantImageMark(el);
    const reuseUrl = mark?.sourceImageUrl?.trim();
    const bin = api.getFiles()[el.fileId];
    const dataURL = bin?.dataURL;
    if (!reuseUrl && (typeof dataURL !== "string" || !dataURL)) {
      pushToast("无法读取图片数据，请稍后重试");
      return;
    }

    setKjgnResultPlaceholderBusyForSource(sourceElementId, true);

    closeHdUpscaleChrome();

    let phId: string | null = null;
    let placeholderSceneFrame: ReturnType<
      typeof computeDesignAssistantSceneFrameBesideElement
    > = null;
    try {
      const naturalSize = await resolveImageElementNaturalPixelSizeAsync(
        el,
        dataURL,
      );
      const { width: outW, height: outH } =
        computeHdUpscalePlaceholderDisplaySize(
          naturalSize.width,
          naturalSize.height,
          hdUpscalePreset,
        );

      placeholderSceneFrame = computeDesignAssistantSceneFrameBesideElement(
        api,
        sourceElementId,
        { width: outW, height: outH },
      );
      if (!placeholderSceneFrame) {
        pushToast("无法插入占位图，请稍后重试");
        return;
      }

      // 已传入 sceneFrame 时画幅/档位参数不参与尺寸计算，仅占位 API 签名需要
      phId = await insertDesignAssistantGeneratingPlaceholder(
        api,
        "3:4",
        undefined,
        placeholderSceneFrame,
      );
      if (!phId) {
        pushToast("无法插入占位图，请稍后重试");
        return;
      }

      stampDesignAssistantPlaceholderImageTitle(
        api,
        phId,
        KJGN_APPLY_EDIT_RESULT_IMAGE_TITLE,
        "高清放大中",
      );

      focusCanvasAssistantImage(api, phId);

      const image = await resolveKjgnImageFieldFromCanvasBinary({
        reuseUrl,
        dataURL,
        bin,
      });
      const kjgnBody = {
        question: `放大（${hdUpscalePreset}）`,
        image,
        id: "1",
        hbProjectId: resolveHbProjectIdForApi(),
        size: hdUpscalePreset,
      };
      const kjgnData = await postChatStreamKjgn(kjgnBody);
      const liveSceneFrame = resolveLivePlaceholderSceneFrame(
        api,
        phId,
        placeholderSceneFrame,
      );
      await replaceDesignAssistantCanvasImageFromDataUrl(
        api,
        phId,
        kjgnData.Group1DataUrl!,
        KJGN_APPLY_EDIT_RESULT_IMAGE_TITLE,
        kjgnData.Group1 ?? undefined,
        kjgnData.fileId ?? undefined,
        { sceneFrame: liveSceneFrame },
      );
      focusCanvasAssistantImage(api, phId);
    } catch (err) {
      if (phId) {
        removeDesignAssistantCanvasPlaceholder(api, phId);
      }
      const msg = formatV1RequestError(err, "处理失败，请稍后重试");
      pushToast(msg);
    } finally {
      setKjgnResultPlaceholderBusyForSource(sourceElementId, false);
    }
  }, [
    closeHdUpscaleChrome,
    excalidrawAPI,
    hdUpscalePreset,
    isCanvasImageCommandInFlightForElement,
    layout,
    pushToast,
    setKjgnResultPlaceholderBusyForSource,
  ]);

  const applyKjgnEditTextChanges = useCallback(async () => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed) {
      return;
    }
    if (editTextApplyingRef.current) {
      return;
    }
    const panel = editTextPanel;
    if (!panel) {
      return;
    }
    const sourceElementId = panel.elementId;
    const changed = panel.entries.filter((row) => row.editTxt !== row.text);
    if (changed.length === 0) {
      return;
    }

    const sourceEl = api
      .getSceneElements()
      .find(
        (x) => x.id === sourceElementId && !x.isDeleted && x.type === "image",
      );
    if (!sourceEl || sourceEl.type !== "image" || !sourceEl.fileId) {
      pushToast("图片尚未加载完成，请稍后重试");
      return;
    }

    const mark = readAssistantImageMark(sourceEl);
    const reuseUrl = mark?.sourceImageUrl?.trim();
    const bin = api.getFiles()[sourceEl.fileId];
    const dataURL = bin?.dataURL;
    if (!reuseUrl && (typeof dataURL !== "string" || !dataURL)) {
      pushToast("无法读取图片数据，请稍后重试");
      return;
    }

    editTextApplyingRef.current = true;
    setKjgnResultPlaceholderBusyForSource(sourceElementId, true);
    setEditTextPanel(null);

    const sourceSize = {
      width: Math.max(1, Math.round(sourceEl.width)),
      height: Math.max(1, Math.round(sourceEl.height)),
    };
    const placeholderSceneFrame = computeDesignAssistantSceneFrameBesideElement(
      api,
      sourceElementId,
      sourceSize,
    );
    if (!placeholderSceneFrame) {
      pushToast("无法插入占位图，请稍后重试");
      editTextApplyingRef.current = false;
      setKjgnResultPlaceholderBusyForSource(sourceElementId, false);
      return;
    }

    let placeholderId: string | null = null;
    try {
      const aspectSize = `${sourceSize.width}:${sourceSize.height}`;
      placeholderId = await insertDesignAssistantGeneratingPlaceholder(
        api,
        aspectSize,
        undefined,
        placeholderSceneFrame,
      );
      if (!placeholderId) {
        pushToast("无法插入占位图，请稍后重试");
        return;
      }
      const phId = placeholderId;

      stampDesignAssistantPlaceholderImageTitle(
        api,
        phId,
        KJGN_APPLY_EDIT_RESULT_IMAGE_TITLE,
        "编辑文字中",
      );

      focusCanvasAssistantImage(api, phId);

      try {
        const image = await resolveKjgnImageFieldFromCanvasBinary({
          reuseUrl,
          dataURL,
          bin,
        });
        const editSegments = panel.entries
          .filter((row) => row.editTxt !== row.text)
          .map(
            (row) => `把${row.position}的“${row.text}”修改为“${row.editTxt}”`,
          );
        const kjgnBody = {
          question: `${editSegments.join("，")}，画面主体保持不变`,
          image,
          id: KJGN_APPLY_EDIT_TEXT_ID,
          hbProjectId: resolveHbProjectIdForApi(),
        };
        const kjgnData = await postChatStreamKjgn(kjgnBody);
        const liveSceneFrame = resolveLivePlaceholderSceneFrame(
          api,
          phId,
          placeholderSceneFrame,
        );
        await replaceDesignAssistantCanvasImageFromDataUrl(
          api,
          phId,
          kjgnData.Group1DataUrl!,
          KJGN_APPLY_EDIT_RESULT_IMAGE_TITLE,
          kjgnData.Group1 ?? undefined,
          kjgnData.fileId ?? undefined,
          { sceneFrame: liveSceneFrame },
        );
        focusCanvasAssistantImage(api, phId);
      } catch (err) {
        removeDesignAssistantCanvasPlaceholder(api, phId);
        const msg = formatV1RequestError(err, "处理失败，请稍后重试");
        pushToast(msg);
      }
    } finally {
      editTextApplyingRef.current = false;
      setKjgnResultPlaceholderBusyForSource(sourceElementId, false);
    }
  }, [
    excalidrawAPI,
    editTextPanel,
    pushToast,
    setKjgnResultPlaceholderBusyForSource,
  ]);

  const onToolbarDownload = useCallback(
    async (e: MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const api = excalidrawAPI;
      if (!api || api.isDestroyed || !layout) {
        return;
      }
      const el = api
        .getSceneElements()
        .find(
          (x) =>
            x.id === layout.elementId && !x.isDeleted && x.type === "image",
        );
      if (!el || el.type !== "image" || !el.fileId) {
        pushToast("图片尚未加载完成，请稍后重试");
        return;
      }
      const file = api.getFiles()[el.fileId];
      const rawDataURL = file?.dataURL;
      if (typeof rawDataURL !== "string" || !rawDataURL) {
        pushToast("无法读取图片数据，请稍后重试");
        return;
      }
      const base = layout.title.trim() || "design-assistant-image";
      try {
        const dataURL = await getDesignAssistantImageExportDataUrl(
          el,
          rawDataURL,
        );
        triggerAnchorDownload(
          dataURL,
          filenameWithDataUrlExtension(base, dataURL),
        );
      } catch {
        pushToast("导出图片失败，请稍后重试");
      }
    },
    [excalidrawAPI, layout, pushToast],
  );

  const onToolbarPreview = useCallback(
    async (e: MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const api = excalidrawAPI;
      if (!api || api.isDestroyed || !layout) {
        return;
      }
      const el = api
        .getSceneElements()
        .find(
          (x) =>
            x.id === layout.elementId && !x.isDeleted && x.type === "image",
        );
      if (!el || el.type !== "image" || !el.fileId) {
        pushToast("图片尚未加载完成，请稍后重试");
        return;
      }
      const file = api.getFiles()[el.fileId];
      const rawDataURL = file?.dataURL;
      if (typeof rawDataURL !== "string" || !rawDataURL) {
        pushToast("无法读取图片数据，请稍后重试");
        return;
      }
      try {
        const dataUrl = await getDesignAssistantImageExportDataUrl(
          el,
          rawDataURL,
        );
        setImagePreview({
          dataUrl,
          title: layout.title.trim() || "图片预览",
        });
      } catch {
        pushToast("预览图片失败，请稍后重试");
      }
    },
    [excalidrawAPI, layout, pushToast],
  );

  const kjgnBusyForCurrentImage =
    layout != null &&
    (kjgnProcessingByElementId[layout.elementId] != null ||
      kjgnResultPlaceholderBusySourceIdsRef.current.has(layout.elementId));
  const kjgnGenerateActionsDisabled = kjgnBusyForCurrentImage;

  const editTextPanelAnchorLayout =
    editTextPanel != null &&
    layout != null &&
    layout.elementId === editTextPanel.elementId
      ? layout
      : null;

  const editTextPanelFixedStyle: CSSProperties | undefined =
    editTextPanelAnchorLayout != null
      ? (() => {
          const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
          const vh = typeof window !== "undefined" ? window.innerHeight : 800;
          const panelWidth = Math.min(EDIT_TEXT_PANEL_OUTER_WIDTH_PX, vw - 24);
          const anchor = editTextPanelAnchorLayout;
          const leftRaw =
            anchor.imageMaskLeft +
            anchor.imageMaskWidth +
            EDIT_TEXT_PANEL_GAP_PX;
          const left = Math.min(
            Math.max(8, leftRaw),
            Math.max(8, vw - panelWidth - 8),
          );
          const maxHCap = Math.min(EDIT_TEXT_PANEL_MAX_HEIGHT_PX, vh - 24);
          const top = Math.max(
            8,
            Math.min(anchor.imageMaskTop, vh - maxHCap - 8),
          );
          const maxHeight = Math.min(
            EDIT_TEXT_PANEL_MAX_HEIGHT_PX,
            vh - top - 16,
          );
          return {
            position: "fixed",
            left,
            top,
            width: panelWidth,
            maxHeight,
            zIndex: designAssistantCanvasStacking.floatingPanel,
          } as CSSProperties;
        })()
      : undefined;

  const editTextPanelHasUnsavedChanges =
    editTextPanel != null &&
    editTextPanel.entries.some((row) => row.editTxt !== row.text);

  const imageAdjustPanelAnchorLayout =
    imageAdjustForElementId != null &&
    layout != null &&
    layout.elementId === imageAdjustForElementId
      ? layout
      : null;

  const imageAdjustPanelFixedStyle =
    imageAdjustPanelAnchorLayout != null
      ? computeImageAdjustPanelFixedStyle(imageAdjustPanelAnchorLayout)
      : undefined;

  const imageAdjustPanelPortal =
    imageAdjustPanelAnchorLayout != null && imageAdjustPanelFixedStyle != null
      ? createPortal(
          <ImageAdjustPanel
            ref={imageAdjustPanelRef}
            style={imageAdjustPanelFixedStyle}
            values={(() => {
              const elementId = imageAdjustPanelAnchorLayout.elementId;
              const fromState = imageAdjustValuesByElementId[elementId];
              if (fromState) {
                return fromState;
              }
              const el =
                excalidrawAPI && !excalidrawAPI.isDestroyed
                  ? excalidrawAPI
                      .getSceneElements()
                      .find(
                        (e) =>
                          e.id === elementId &&
                          !e.isDeleted &&
                          e.type === "image",
                      )
                  : undefined;
              return (
                readDesignAssistantImageAdjust(el?.customData) ??
                createDefaultImageAdjustValues()
              );
            })()}
            onValuesChange={(next) => {
              const elementId = imageAdjustPanelAnchorLayout.elementId;
              setImageAdjustValuesByElementId((prev) => ({
                ...prev,
                [elementId]: next,
              }));
              if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
                applyDesignAssistantImageAdjustToElement(
                  excalidrawAPI,
                  elementId,
                  next,
                );
              }
            }}
            onRequestClose={closeImageAdjustPanel}
          />,
          document.body,
        )
      : null;

  const editTextPanelPortal =
    editTextPanel != null && editTextPanelFixedStyle != null
      ? createPortal(
          <div
            className="design-assistant-canvas-image-labels__edit-text-panel"
            role="dialog"
            aria-labelledby="da-canvas-edit-text-title"
            style={editTextPanelFixedStyle}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="design-assistant-canvas-image-labels__edit-text-panel-header">
              <span className="design-assistant-canvas-image-labels__edit-text-panel-header-icon">
                <CanvasImageLabelToolbarEditTextIcon />
              </span>
              <h2
                id="da-canvas-edit-text-title"
                className="design-assistant-canvas-image-labels__edit-text-panel-title"
              >
                编辑文字
              </h2>
            </div>
            <div className="design-assistant-canvas-image-labels__edit-text-panel-scroll">
              <div className="design-assistant-canvas-image-labels__edit-text-panel-scroll-inner">
                {editTextPanel.entries.map((entry, index) => (
                  <div
                    key={`${editTextPanel.elementId}-${index}`}
                    className="design-assistant-canvas-image-labels__edit-text-row"
                  >
                    <div className="design-assistant-canvas-image-labels__edit-text-field">
                      <input
                        type="text"
                        className="design-assistant-canvas-image-labels__edit-text-field-input"
                        value={entry.editTxt}
                        aria-label={`文案 ${index + 1}`}
                        onChange={(e) => {
                          const v = e.target.value;
                          setEditTextPanel((prev) => {
                            if (!prev) {
                              return null;
                            }
                            const entries = prev.entries.map((row, i) =>
                              i === index ? { ...row, editTxt: v } : row,
                            );
                            return { ...prev, entries };
                          });
                        }}
                      />
                      <div className="design-assistant-canvas-image-labels__edit-text-field-actions">
                        {entry.editTxt !== entry.text ? (
                          <button
                            type="button"
                            className="design-assistant-canvas-image-labels__edit-text-field-action-btn"
                            aria-label="重置为识别原文"
                            title="重置为识别原文"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditTextPanel((prev) => {
                                if (!prev) {
                                  return null;
                                }
                                const entries = prev.entries.map((row, i) =>
                                  i === index
                                    ? { ...row, editTxt: row.text }
                                    : row,
                                );
                                return { ...prev, entries };
                              });
                            }}
                          >
                            <CanvasImageLabelEditTextRowResetIcon />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="design-assistant-canvas-image-labels__edit-text-field-action-btn"
                          aria-label="清空当前文案"
                          title="清空"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditTextPanel((prev) => {
                              if (!prev) {
                                return null;
                              }
                              const entries = prev.entries.map((row, i) =>
                                i === index ? { ...row, editTxt: "" } : row,
                              );
                              return { ...prev, entries };
                            });
                          }}
                        >
                          <CanvasImageLabelEditTextRowTrashIcon />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="design-assistant-canvas-image-labels__edit-text-panel-footer">
              <button
                type="button"
                className="design-assistant-canvas-image-labels__edit-text-panel-btn design-assistant-canvas-image-labels__edit-text-panel-btn--cancel"
                onClick={() => setEditTextPanel(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="design-assistant-canvas-image-labels__edit-text-panel-btn design-assistant-canvas-image-labels__edit-text-panel-btn--apply"
                disabled={!editTextPanelHasUnsavedChanges}
                aria-label={`应用修改，消耗 ${KJGN_EDIT_TEXT_APPLY_CREDIT_COST} 积分`}
                onClick={() => {
                  void applyKjgnEditTextChanges();
                }}
              >
                <ComposerCreditCostBadge
                  cost={KJGN_EDIT_TEXT_APPLY_CREDIT_COST}
                />
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  const kjgnProcessingMaskEntries = Object.entries(
    kjgnProcessingByElementId,
  ).filter(([, ov]) => !ov.expandProgressOverlay);
  const processingMaskApi = excalidrawAPI;
  const processingMaskPortal =
    kjgnProcessingMaskEntries.length > 0 &&
    processingMaskApi != null &&
    !processingMaskApi.isDestroyed
      ? createPortal(
          <>
            {kjgnProcessingMaskEntries.map(([maskElementId, ov]) => {
              const rect = computeAssistantImageMaskViewportRect(
                processingMaskApi,
                maskElementId,
              );
              if (!rect) {
                return null;
              }
              return (
                <div
                  key={maskElementId}
                  className="design-assistant-canvas-image-labels__processing-mask"
                  style={{
                    position: "fixed",
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                  }}
                >
                  <span className="design-assistant-canvas-image-labels__processing-mask-text">
                    {ov.message}
                  </span>
                </div>
              );
            })}
          </>,
          document.body,
        )
      : null;

  const expandBarActive = isExpandImageToolbarBarActive(
    layout,
    editingTitle,
    editTextPanel,
    expandImageForElementId,
  );

  /** 订阅 layout tick，使扩图 portal 在滚动/缩放后随 `refresh` 重算几何 */
  void kjgnProcessingMaskLayoutTick;

  const expandPreviewPortal = (() => {
    const api = excalidrawAPI;
    if (api == null || api.isDestroyed) {
      return null;
    }
    let geom: ExpandPreviewGeom | null = null;
    let overlayElementId: string | null = null;

    if (expandBarActive && layout != null) {
      overlayElementId = layout.elementId;
      geom = computeExpandPreviewGeomFromMaskRect(
        {
          left: layout.imageMaskLeft,
          top: layout.imageMaskTop,
          width: layout.imageMaskWidth,
          height: layout.imageMaskHeight,
        },
        expandAspectRatio,
      );
    } else if (expandKjgnOverlayInFlight != null) {
      overlayElementId = expandKjgnOverlayInFlight.elementId;
      geom = getExpandPreviewGeomForElement(
        api,
        overlayElementId,
        expandKjgnOverlayInFlight.expandAspectRatio,
      );
    }

    if (geom == null || overlayElementId == null) {
      return null;
    }

    const showExpandProgressOverlay =
      kjgnProcessingByElementId[overlayElementId]?.expandProgressOverlay ===
      true;

    const {
      expandFrameLeft,
      expandFrameTop,
      expandFrameW,
      expandFrameH,
      expandImgRelX,
      expandImgRelY,
      imgW,
      imgH,
    } = geom;
    const expandPatternId = `da-expand-dots-${expandPreviewDomId}`;
    const expandMaskId = `da-expand-mask-${expandPreviewDomId}`;
    const frameGx1 = expandFrameW / 3;
    const frameGx2 = (expandFrameW * 2) / 3;
    const frameGy1 = expandFrameH / 3;
    const frameGy2 = (expandFrameH * 2) / 3;

    return createPortal(
      <div
        className="design-assistant-canvas-image-labels__expand-preview"
        style={{
          position: "fixed",
          left: expandFrameLeft,
          top: expandFrameTop,
          width: expandFrameW,
          height: expandFrameH,
        }}
      >
        <svg
          aria-hidden
          className="design-assistant-canvas-image-labels__expand-preview-svg"
          width="100%"
          height="100%"
          viewBox={`0 0 ${expandFrameW} ${expandFrameH}`}
          preserveAspectRatio="none"
        >
          <defs>
            <pattern
              id={expandPatternId}
              width="10"
              height="10"
              patternUnits="userSpaceOnUse"
            >
              <rect width="10" height="10" fill="rgba(229, 231, 235, 0.92)" />
              <circle cx="1.5" cy="1.5" r="0.9" fill="rgba(55, 65, 81, 0.12)" />
            </pattern>
            <mask id={expandMaskId} maskUnits="userSpaceOnUse">
              <rect
                x="0"
                y="0"
                width={expandFrameW}
                height={expandFrameH}
                fill="#ffffff"
              />
              <rect
                x={expandImgRelX}
                y={expandImgRelY}
                width={imgW}
                height={imgH}
                fill="#000000"
              />
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width={expandFrameW}
            height={expandFrameH}
            fill={`url(#${expandPatternId})`}
            mask={`url(#${expandMaskId})`}
          />
          <g
            className="design-assistant-canvas-image-labels__expand-preview-grid"
            stroke="rgba(255, 255, 255, 0.92)"
            strokeWidth="1.25"
            vectorEffect="nonScalingStroke"
          >
            <line x1={frameGx1} y1="0" x2={frameGx1} y2={expandFrameH} />
            <line x1={frameGx2} y1="0" x2={frameGx2} y2={expandFrameH} />
            <line x1="0" y1={frameGy1} x2={expandFrameW} y2={frameGy1} />
            <line x1="0" y1={frameGy2} x2={expandFrameW} y2={frameGy2} />
          </g>
          <rect
            x="0.5"
            y="0.5"
            width={expandFrameW - 1}
            height={expandFrameH - 1}
            fill="none"
            stroke="rgba(209, 213, 219, 0.95)"
            strokeWidth="1.25"
            vectorEffect="nonScalingStroke"
          />
          <g fill="rgba(255, 255, 255, 0.95)">
            <circle cx="0" cy="0" r="3.5" />
            <circle cx={expandFrameW} cy="0" r="3.5" />
            <circle cx={expandFrameW} cy={expandFrameH} r="3.5" />
            <circle cx="0" cy={expandFrameH} r="3.5" />
          </g>
        </svg>
        {showExpandProgressOverlay ? (
          <div
            className="design-assistant-canvas-image-labels__expand-preview-progress"
            role="status"
            aria-live="polite"
          >
            <span className="design-assistant-canvas-image-labels__expand-preview-progress-text">
              {KJGN_EXPAND_IMAGE_PROGRESS_OVERLAY_MESSAGE}
            </span>
          </div>
        ) : null}
      </div>,
      document.body,
    );
  })();

  if (!layout || isDesignAssistantGeneratingPlaceholder(layout.elementId)) {
    return (
      <>
        {processingMaskPortal}
        {editTextPanelPortal}
        {expandPreviewPortal}
      </>
    );
  }

  const zoomGte100 = layout.zoomValue >= TOOLBAR_ZOOM_STABLE_AT;
  /** 仅在高倍率且选区很窄时收字为图标；缩小画布时保持完整条带（相对画布即「放大」） */
  const toolbarCompact =
    layout.width < TOOLBAR_COMPACT_MAX_VIEWPORT_WIDTH_PX &&
    layout.zoomValue >= TOOLBAR_ZOOM_STABLE_AT;
  const displayTitle = layout.title;

  const rootToolbarZoomClass = !editingTitle
    ? zoomGte100
      ? " design-assistant-canvas-image-labels--toolbar-zoom-gte-100"
      : " design-assistant-canvas-image-labels--toolbar-zoom-lt-100"
    : "";

  const hideToolbarForEditText =
    editTextPanel != null && layout.elementId === editTextPanel.elementId;
  const isGeneratingPlaceholderSelected =
    isDesignAssistantGeneratingPlaceholder(layout.elementId);
  /** 含普通 kjgn 条、高清条、下载；编辑文字源图 /「生成中」占位选中时不展示 */
  const showAssistantImageToolbar =
    !editingTitle &&
    !hideToolbarForEditText &&
    !isGeneratingPlaceholderSelected;

  const hdUpscaleBarActive =
    showAssistantImageToolbar && hdUpscaleForElementId === layout.elementId;

  const expandProgressMaskActive =
    expandKjgnOverlayInFlight != null &&
    kjgnProcessingByElementId[expandKjgnOverlayInFlight.elementId]
      ?.expandProgressOverlay === true;

  const raiseAssistantLabelsOverExpandPreview =
    expandBarActive || expandProgressMaskActive;

  const rootStyle = {
    left: layout.left,
    top: layout.top,
    width: layout.width,
  } as CSSProperties;

  const hdUpscaleCreditCost = getKjgnHdUpscaleCreditCost(hdUpscalePreset);
  const hdUpscaleDisplayDims = hdUpscaleBarActive
    ? resolveHdUpscaleToolbarDisplayDims(
        excalidrawAPI,
        layout.elementId,
        hdUpscalePreset,
      )
    : null;

  const hdUpscalePresetMenuPortal =
    hdUpscaleBarActive &&
    hdUpscalePresetMenuOpen &&
    hdUpscalePresetMenuBox != null
      ? createPortal(
          <div
            ref={hdUpscalePresetMenuRef}
            className="design-assistant-canvas-image-labels__hd-preset-menu"
            style={flowMenuPortalFixedStyle(hdUpscalePresetMenuBox)}
            role="listbox"
            aria-label="放大倍数"
          >
            {HD_UPSCALE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                role="option"
                aria-selected={preset === hdUpscalePreset}
                className={`design-assistant-canvas-image-labels__hd-preset-menu-item${
                  preset === hdUpscalePreset
                    ? " design-assistant-canvas-image-labels__hd-preset-menu-item--selected"
                    : ""
                }`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHdUpscalePreset(preset);
                  setHdUpscalePresetMenuOpen(false);
                }}
              >
                {preset}
              </button>
            ))}
          </div>,
          document.body,
        )
      : null;

  const expandPresetMenuPortal =
    expandBarActive && expandPresetMenuOpen && expandPresetMenuBox != null
      ? createPortal(
          <div
            ref={expandPresetMenuRef}
            className="design-assistant-canvas-image-labels__expand-format-menu"
            style={flowMenuPortalFixedStyle(expandPresetMenuBox)}
            role="listbox"
            aria-label="扩图画幅"
          >
            <div
              className="design-assistant-canvas-image-labels__expand-format-menu-head"
              aria-hidden
            >
              格式
            </div>
            <div className="design-assistant-canvas-image-labels__expand-format-menu-list">
              {EXPAND_IMAGE_ASPECT_OPTIONS.map((ratioKey) => (
                <button
                  key={ratioKey}
                  type="button"
                  role="option"
                  aria-selected={ratioKey === expandAspectRatio}
                  className={`design-assistant-canvas-image-labels__expand-format-menu-row${
                    ratioKey === expandAspectRatio
                      ? " design-assistant-canvas-image-labels__expand-format-menu-row--selected"
                      : ""
                  }`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setExpandAspectRatio(ratioKey);
                    setExpandPresetMenuOpen(false);
                  }}
                >
                  <span className="design-assistant-canvas-image-labels__expand-format-menu-row-shape">
                    <AspectRatioShapeIcon
                      ratioValue={ratioKey}
                      svgClassName={EXPAND_ASPECT_SHAPE_CLASS}
                    />
                  </span>
                  <span className="design-assistant-canvas-image-labels__expand-format-menu-row-label">
                    {ratioKey}
                  </span>
                  <span
                    className="design-assistant-canvas-image-labels__expand-format-menu-row-check"
                    aria-hidden
                  >
                    {ratioKey === expandAspectRatio ? (
                      <MenuCheckIcon className="design-assistant-canvas-image-labels__expand-format-menu-check-icon" />
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {processingMaskPortal}
      {imageAdjustPanelPortal}
      {editTextPanelPortal}
      {expandPreviewPortal}
      {hdUpscalePresetMenuPortal}
      {expandPresetMenuPortal}
      {createPortal(
        <div
          className={`design-assistant-canvas-image-labels${
            raiseAssistantLabelsOverExpandPreview
              ? " design-assistant-canvas-image-labels--expand-stacking"
              : ""
          }${
            toolbarCompact
              ? " design-assistant-canvas-image-labels--toolbar-compact"
              : ""
          }${rootToolbarZoomClass}${
            labelsPortalThemeDark ? " theme--dark" : ""
          }`}
          style={rootStyle}
        >
          {showAssistantImageToolbar && !imageAdjustPanelOpen ? (
            <div
              ref={toolbarWrapRef}
              className="design-assistant-canvas-image-labels__toolbar-wrap"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div
                className={`design-assistant-canvas-image-labels__toolbar${
                  hdUpscaleBarActive
                    ? " design-assistant-canvas-image-labels__toolbar--hd-upscale"
                    : ""
                }${
                  expandBarActive
                    ? " design-assistant-canvas-image-labels__toolbar--expand-image"
                    : ""
                }`}
              >
                {hdUpscaleBarActive ? (
                  <>
                    <div
                      className="design-assistant-canvas-image-labels__toolbar-hd-brand"
                      aria-hidden
                    >
                      <CanvasImageLabelToolbarHdUpscaleIcon />
                      <span className="design-assistant-canvas-image-labels__toolbar-hd-brand-label">
                        高清放大
                      </span>
                    </div>
                    <div
                      className="design-assistant-canvas-image-labels__toolbar-hd-preset"
                      ref={hdUpscalePresetAnchorRef}
                    >
                      <button
                        type="button"
                        className={`design-assistant-canvas-image-labels__toolbar-hd-trigger${
                          hdUpscalePresetMenuOpen
                            ? " design-assistant-canvas-image-labels__toolbar-hd-trigger--open"
                            : ""
                        }`}
                        aria-haspopup="listbox"
                        aria-expanded={hdUpscalePresetMenuOpen}
                        aria-label="放大倍数"
                        disabled={kjgnGenerateActionsDisabled}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setHdUpscalePresetMenuOpen((isOpen) => !isOpen);
                        }}
                      >
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-trigger-value">
                          {hdUpscalePreset}
                        </span>
                        <ToolbarChevronDownIcon className="design-assistant-canvas-image-labels__toolbar-hd-trigger-chevron" />
                      </button>
                    </div>
                    {hdUpscaleDisplayDims ? (
                      <span
                        className="design-assistant-canvas-image-labels__toolbar-hd-dims"
                        aria-live="polite"
                      >
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-wh">
                          <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-k">
                            W
                          </span>
                          <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-v">
                            {hdUpscaleDisplayDims.width}
                          </span>
                        </span>
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-wh">
                          <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-k">
                            H
                          </span>
                          <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-v">
                            {hdUpscaleDisplayDims.height}
                          </span>
                        </span>
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className="design-assistant-canvas-image-labels__toolbar-hd-run"
                      disabled={kjgnGenerateActionsDisabled}
                      aria-label={`高清放大，消耗 ${hdUpscaleCreditCost} 积分`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void runHdUpscaleSubmitWithPlaceholder();
                      }}
                    >
                      <ComposerCreditCostBadge cost={hdUpscaleCreditCost} />
                    </button>
                  </>
                ) : expandBarActive ? (
                  <>
                    <div
                      className="design-assistant-canvas-image-labels__toolbar-hd-brand"
                      aria-hidden
                    >
                      <CanvasImageLabelToolbarExpandIcon />
                      <span className="design-assistant-canvas-image-labels__toolbar-hd-brand-label">
                        扩图
                      </span>
                    </div>
                    <div
                      className="design-assistant-canvas-image-labels__toolbar-hd-preset"
                      ref={expandPresetAnchorRef}
                    >
                      <button
                        type="button"
                        className={`design-assistant-canvas-image-labels__toolbar-hd-trigger${
                          expandPresetMenuOpen
                            ? " design-assistant-canvas-image-labels__toolbar-hd-trigger--open"
                            : ""
                        }`}
                        aria-haspopup="listbox"
                        aria-expanded={expandPresetMenuOpen}
                        aria-label="扩图画幅"
                        disabled={kjgnGenerateActionsDisabled}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setExpandPresetMenuOpen((isOpen) => !isOpen);
                        }}
                      >
                        <span className="design-assistant-canvas-image-labels__toolbar-expand-trigger-shape-wrap">
                          <AspectRatioShapeIcon
                            ratioValue={expandAspectRatio}
                            svgClassName={EXPAND_ASPECT_SHAPE_CLASS}
                          />
                        </span>
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-trigger-value">
                          {expandAspectRatio}
                        </span>
                        <ToolbarChevronDownIcon className="design-assistant-canvas-image-labels__toolbar-hd-trigger-chevron" />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="design-assistant-canvas-image-labels__toolbar-hd-run"
                      aria-label={`扩图，消耗 ${KJGN_EXPAND_IMAGE_CREDIT_COST} 积分`}
                      disabled={kjgnGenerateActionsDisabled}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void runExpandImageKjgnSubmit();
                      }}
                    >
                      <ComposerCreditCostBadge
                        cost={KJGN_EXPAND_IMAGE_CREDIT_COST}
                      />
                    </button>
                  </>
                ) : (
                  <>
                    {KJGN_TOOLBAR_ACTIONS.map((action) => {
                      const { Icon } = action;
                      const cropToolbarActive =
                        Boolean(action.nativeCropOnly) &&
                        layout != null &&
                        sceneCroppingElementId === layout.elementId;
                      const adjustToolbarActive =
                        action.id === "adjust" &&
                        imageAdjustForElementId === layout.elementId;
                      const disableToolbarAction =
                        action.id !== "adjust" &&
                        !action.nativeCropOnly &&
                        kjgnGenerateActionsDisabled;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          className={`design-assistant-canvas-image-labels__toolbar-item${
                            cropToolbarActive || adjustToolbarActive
                              ? " design-assistant-canvas-image-labels__toolbar-item--active"
                              : ""
                          }`}
                          aria-pressed={
                            action.nativeCropOnly
                              ? cropToolbarActive
                              : action.id === "adjust"
                              ? adjustToolbarActive
                              : undefined
                          }
                          disabled={disableToolbarAction}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (action.id === "adjust") {
                              if (
                                imageAdjustForElementId === layout.elementId
                              ) {
                                setImageAdjustForElementId(null);
                                return;
                              }
                              setHdUpscaleForElementId(null);
                              setHdUpscalePresetMenuOpen(false);
                              setExpandImageForElementId(null);
                              setExpandPresetMenuOpen(false);
                              setImageAdjustForElementId(layout.elementId);
                              setImageAdjustValuesByElementId((prev) => {
                                const api = excalidrawAPI;
                                const fromElement =
                                  api && !api.isDestroyed
                                    ? readDesignAssistantImageAdjust(
                                        api
                                          .getSceneElements()
                                          .find(
                                            (e) =>
                                              e.id === layout.elementId &&
                                              !e.isDeleted &&
                                              e.type === "image",
                                          )?.customData,
                                      )
                                    : null;
                                const values =
                                  prev[layout.elementId] ??
                                  fromElement ??
                                  createDefaultImageAdjustValues();
                                if (prev[layout.elementId] === values) {
                                  return prev;
                                }
                                return {
                                  ...prev,
                                  [layout.elementId]: values,
                                };
                              });
                              return;
                            }
                            if (action.nativeCropOnly) {
                              toggleNativeImageCropForLayoutElement();
                              return;
                            }
                            if (action.id === KJGN_EXPAND_IMAGE_ID) {
                              setImageAdjustForElementId(null);
                              setHdUpscaleForElementId(null);
                              setHdUpscalePresetMenuOpen(false);
                              setExpandAspectRatio("1:1");
                              setExpandImageForElementId(layout.elementId);
                              return;
                            }
                            if (action.id === "1") {
                              setImageAdjustForElementId(null);
                              setExpandImageForElementId(null);
                              setExpandPresetMenuOpen(false);
                              setHdUpscaleForElementId(layout.elementId);
                              setHdUpscalePreset("4k");
                              return;
                            }
                            void runKjgnCanvasAction({
                              question: action.question,
                              id: action.id,
                              busyMessage: action.busyMessage ?? action.label,
                            });
                          }}
                        >
                          <Icon />
                          <span className="design-assistant-canvas-image-labels__toolbar-label">
                            {action.label}
                          </span>
                        </button>
                      );
                    })}
                    <div className="design-assistant-canvas-image-labels__toolbar-secondary">
                      <div
                        className="design-assistant-canvas-image-labels__toolbar-divider"
                        role="separator"
                        aria-orientation="vertical"
                      />
                      <button
                        type="button"
                        className="design-assistant-canvas-image-labels__toolbar-btn design-assistant-canvas-image-labels__toolbar-btn--preview"
                        aria-label="预览图片"
                        onClick={onToolbarPreview}
                      >
                        <CanvasImageLabelToolbarPreviewIcon />
                      </button>
                      <button
                        type="button"
                        className="design-assistant-canvas-image-labels__toolbar-btn design-assistant-canvas-image-labels__toolbar-btn--download"
                        aria-label="下载图片"
                        onClick={onToolbarDownload}
                      >
                        <CanvasImageLabelToolbarDownloadIcon />
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : null}

          <CanvasElementMetaRow
            icon={<CanvasImageLabelGlyphIcon />}
            displayTitle={displayTitle}
            dimW={layout.dimW}
            dimH={layout.dimH}
            viewportBarWidth={layout.width}
            editingTitle={editingTitle}
            draftTitle={draftTitle}
            onDraftTitleChange={setDraftTitle}
            titleInputRef={titleInputRef}
            onCommitTitle={commitTitle}
            onCancelTitleEdit={cancelTitleEdit}
            onBeginTitleEdit={beginTitleEdit}
            skipBlurCommitRef={skipBlurCommitRef}
            titleAriaLabel="图片名称"
            themeDark={labelsPortalThemeDark}
          />
        </div>,
        document.body,
      )}
      {imagePreview ? (
        <AssistantImageLightbox
          imageUrl={imagePreview.dataUrl}
          alt={imagePreview.title}
          downloadFilename={imagePreview.title}
          backdropVariant="strong"
          onClose={() => setImagePreview(null)}
        />
      ) : null}
    </>
  );
};
