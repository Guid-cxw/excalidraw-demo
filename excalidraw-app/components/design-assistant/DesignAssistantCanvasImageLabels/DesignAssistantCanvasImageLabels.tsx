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
  postChatStreamKjgn,
  postChatStreamKjgnEditText,
  uploadSimpleImage,
  type KjgnEditTextEntry,
} from "../../../api/v1";
import {
  DESIGN_ASSISTANT_IMAGE_MARK,
  type DesignAssistantImageMark,
  computeDesignAssistantSceneFrameBesideElement,
  insertDesignAssistantGeneratingPlaceholder,
  isDesignAssistantGeneratingPlaceholder,
  readImageElementSceneFrame,
  removeDesignAssistantCanvasPlaceholder,
  replaceDesignAssistantCanvasImageFromDataUrl,
} from "../../../utils/designAssistantCanvasImage";
import { triggerAnchorDownload } from "../../../utils/appClientUtils";

import { useFlowMenuBelowAnchor } from "../hooks/useFlowMenuBelowAnchor";
import {
  buildHdUpscaleKjgnQuestion,
  buildKjgnApplyEditQuestion,
  computeExpandTargetFrameSizeContainingImage,
  computeHdUpscaleSquareOutput,
  EXPAND_ASPECT_SHAPE_CLASS,
  EXPAND_IMAGE_ASPECT_OPTIONS,
  flowMenuPortalFixedStyle,
  getHdUpscalePresetDef,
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
} from "../lib/generationOptions";
import { AssistantImageToolbarFlowHint } from "../shared/AssistantImageToolbarFlowHint";
import {
  AspectRatioShapeIcon,
  CanvasImageLabelEditTextRowResetIcon,
  CanvasImageLabelEditTextRowTrashIcon,
  CanvasImageLabelGlyphIcon,
  CanvasImageLabelToolbarCropIcon,
  CanvasImageLabelToolbarDownloadIcon,
  CanvasImageLabelToolbarEditTextIcon,
  CanvasImageLabelToolbarExpandIcon,
  CanvasImageLabelToolbarHdUpscaleIcon,
  CanvasImageLabelToolbarRemoveBgIcon,
} from "../shared/DesignAssistantIcons";

import "./DesignAssistantCanvasImageLabels.scss";

const KJGN_TOOLBAR_ACTIONS: readonly KjgnToolbarActionConfig[] = [
  {
    id: "1",
    question: "变高清",
    label: "变高清",
    busyMessage: "图片高清中…",
    Icon: CanvasImageLabelToolbarHdUpscaleIcon,
  },
  {
    id: "2",
    question: "去背景",
    label: "移除背景",
    busyMessage: "移除背景中…",
    Icon: CanvasImageLabelToolbarRemoveBgIcon,
  },
  {
    id: "3",
    question: "编辑文字",
    label: "编辑文字",
    busyMessage: "文字提取中…",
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
    id: "crop",
    question: "",
    label: "裁剪图片",
    Icon: CanvasImageLabelToolbarCropIcon,
    nativeCropOnly: true,
  },
];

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

/** 选区在视口中的宽度小于此值时隐藏尺寸，仅展示名称 */
const MIN_VIEWPORT_WIDTH_FOR_DIMS_PX = 120;

/** `appState.zoom.value` ≥ 此值视为画布 100% 及以上；低于 100% 时工具栏不收字，便于缩小画布后仍保持完整条带 */
const TOOLBAR_ZOOM_STABLE_AT = 1;

/** 视口选区宽度小于此值且 zoom ≥ 100% 时工具栏仅显示图标、隐藏文案 */
const TOOLBAR_COMPACT_MAX_VIEWPORT_WIDTH_PX = 240;

/** 名称/输入区右缘与选区水平中线之间保留的 px（旋转钮在中线附近，过小易误挡） */
const LABEL_ROTATION_RESERVE_PX = 4;

/** 非编辑：整块 name-hit（含图标）右缘 ≤ 中线 − 预留 */
function maxWidthNameHitBeforeRotationPx(barWidthPx: number): number {
  const half = barWidthPx / 2;
  return Math.max(28, half - LABEL_ROTATION_RESERVE_PX);
}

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
      [DESIGN_ASSISTANT_IMAGE_MARK]: { title },
    },
  });
}

function fileExtensionFromMime(mime: string | undefined): string {
  const m = (mime ?? "").toLowerCase();
  if (m.includes("jpeg")) {
    return "jpg";
  }
  if (m.includes("png")) {
    return "png";
  }
  if (m.includes("webp")) {
    return "webp";
  }
  if (m.includes("gif")) {
    return "gif";
  }
  if (m.includes("svg")) {
    return "svg";
  }
  return "png";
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

/** 场景坐标轴对齐盒 → 视口轴对齐包围矩形（设计助手图遮罩与 `computeOverlay` 中 imageMask* 一致） */
function viewportAxisAlignedBoundsFromSceneAabb(
  appState: AppState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { left: number; top: number; width: number; height: number } {
  const tl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y1 }, appState);
  const tr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y1 }, appState);
  const pBl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y2 }, appState);
  const pBr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y2 }, appState);
  const xs = [tl.x, tr.x, pBl.x, pBr.x];
  const ys = [tl.y, tr.y, pBl.y, pBr.y];
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - left);
  const height = Math.max(1, Math.max(...ys) - top);
  return { left, top, width, height };
}

function computeOverlay(
  api: ExcalidrawImperativeAPI,
  el: ExcalidrawElement,
): OverlayLayout | null {
  if (api.isDestroyed || el.type !== "image" || el.isDeleted) {
    return null;
  }
  const mark = readAssistantImageMark(el);
  if (!mark) {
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
/** 弹窗宽度：左右 padding + 输入条 276 + 与滚动条间距 10 + 滚动条约 8 */
const EDIT_TEXT_PANEL_OUTER_WIDTH_PX = 44 + 276 + 10 + 8;
/** 弹窗最大高度（设计稿） */
const EDIT_TEXT_PANEL_MAX_HEIGHT_PX = 400;

export const DesignAssistantCanvasImageLabels: FC<{
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}> = ({ excalidrawAPI }) => {
  const [layout, setLayout] = useState<OverlayLayout | null>(null);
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
  /** 扩图请求已发出、工具栏已关：仍按该图 id + 画幅绘制九宫格遮罩直至接口结束（失焦也不断） */
  const [expandKjgnOverlayInFlight, setExpandKjgnOverlayInFlight] = useState<{
    elementId: string;
    expandAspectRatio: ExpandImageAspectKey;
  } | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const editingElementIdRef = useRef<string | null>(null);
  const skipBlurCommitRef = useRef(false);
  const editTextApplyingRef = useRef(false);
  const hdUpscaleSubmitBusyRef = useRef(false);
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

  const expandPreviewDomId = useId().replace(/:/g, "");

  const closeHdPresetMenu = useCallback(() => {
    setHdUpscalePresetMenuOpen(false);
  }, []);

  const closeExpandPresetMenu = useCallback(() => {
    setExpandPresetMenuOpen(false);
  }, []);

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
        if (el) {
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
      setEditingTitle(false);
      editingElementIdRef.current = null;
      setHdUpscaleForElementId(null);
      setExpandImageForElementId(null);
      return;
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
      setEditingTitle(false);
      editingElementIdRef.current = null;
    }
  }, [excalidrawAPI]);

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

  useEffect(() => {
    if (
      !editTextPanel &&
      hdUpscaleForElementId == null &&
      expandImageForElementId == null &&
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
  ]);

  const commitTitle = useCallback(() => {
    const api = excalidrawAPI;
    const targetId = editingElementIdRef.current;
    if (!api || api.isDestroyed || !targetId) {
      setEditingTitle(false);
      editingElementIdRef.current = null;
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
        title: draftTitle.trim(),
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
    setEditingTitle(false);
    editingElementIdRef.current = null;
  }, [draftTitle, excalidrawAPI]);

  const cancelTitleEdit = useCallback(() => {
    skipBlurCommitRef.current = true;
    setEditingTitle(false);
    editingElementIdRef.current = null;
  }, []);

  const beginTitleEdit = useCallback(() => {
    if (!layout) {
      return;
    }
    editingElementIdRef.current = layout.elementId;
    setDraftTitle(layout.title);
    setEditingTitle(true);
  }, [layout]);

  const pushToast = useCallback(
    (message: string) => {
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

  /** 收起高清条 / 扩图条 / 编辑文字浮层，避免与裁剪模式 UI 叠用 */
  const dismissAssistantImageToolbarModes = useCallback(() => {
    setHdUpscalePresetMenuOpen(false);
    setHdUpscaleForElementId(null);
    setExpandImageForElementId(null);
    setExpandPresetMenuOpen(false);
    setEditTextPanel(null);
  }, []);

  const toggleNativeImageCropForLayoutElement = useCallback(() => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed || !layout) {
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
    const el = api
      .getSceneElements()
      .find(
        (x) => x.id === layout.elementId && !x.isDeleted && x.type === "image",
      );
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
      if (kjgnProcessingByElementIdRef.current[layout.elementId]) {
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
      if (isEditTextKjgn) {
        selectCanvasAssistantImage(api, elementId);
        setEditTextKjgnInFlightByElementId((prev) => ({
          ...prev,
          [elementId]: true,
        }));
      }
      setKjgnProcessingByElementId((prev) => ({
        ...prev,
        [elementId]: { message: params.busyMessage },
      }));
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
          await replaceDesignAssistantCanvasImageFromDataUrl(
            api,
            elementId,
            kjgnData.Group1DataUrl!,
            undefined,
            kjgnData.Group1 ?? undefined,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "处理失败，请稍后重试";
        pushToast(msg);
      } finally {
        setKjgnProcessingByElementId((prev) => {
          const next = { ...prev };
          delete next[elementId];
          return next;
        });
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
    [excalidrawAPI, layout, pushToast],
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
    if (kjgnProcessingByElementIdRef.current[elementId]) {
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
    setExpandKjgnOverlayInFlight({
      elementId,
      expandAspectRatio: aspectSnap,
    });
    setExpandImageForElementId(null);

    setKjgnProcessingByElementId((prev) => ({
      ...prev,
      [elementId]: {
        message: KJGN_EXPAND_IMAGE_PROGRESS_OVERLAY_MESSAGE,
        expandProgressOverlay: true,
      },
    }));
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
        size: aspectSnap,
      };
      const kjgnData = await postChatStreamKjgn(kjgnBody);
      const replaceOpts = buildExpandKjgnReplaceOptions(
        api,
        elementId,
        aspectSnap,
      );
      if (replaceOpts == null) {
        throw new Error("图片已不存在");
      }
      await replaceDesignAssistantCanvasImageFromDataUrl(
        api,
        elementId,
        kjgnData.Group1DataUrl!,
        undefined,
        kjgnData.Group1 ?? undefined,
        undefined,
        replaceOpts,
      );
      focusCanvasAssistantImage(api, elementId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "处理失败，请稍后重试";
      pushToast(msg);
    } finally {
      setKjgnProcessingByElementId((prev) => {
        const next = { ...prev };
        delete next[elementId];
        return next;
      });
      setExpandKjgnOverlayInFlight(null);
    }
  }, [excalidrawAPI, expandAspectRatio, layout, pushToast]);

  /** 高清放大：关条 → 原图旁按 `size`（2k/4k）插占位 → `id:1` 请求 → 替换占位 */
  const runHdUpscaleSubmitWithPlaceholder = useCallback(async () => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed || !layout) {
      return;
    }
    if (hdUpscaleSubmitBusyRef.current) {
      return;
    }
    const sourceElementId = layout.elementId;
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

    hdUpscaleSubmitBusyRef.current = true;

    closeHdUpscaleChrome();

    const def = getHdUpscalePresetDef(hdUpscalePreset);
    const { outW, outH } = computeHdUpscaleSquareOutput(def.squareSide);
    const aspectSize = `${outW}:${outH}`;

    let phId: string | null = null;
    let placeholderSceneFrame: ReturnType<
      typeof computeDesignAssistantSceneFrameBesideElement
    > = null;
    try {
      placeholderSceneFrame = computeDesignAssistantSceneFrameBesideElement(
        api,
        sourceElementId,
        { width: outW, height: outH },
      );
      if (!placeholderSceneFrame) {
        pushToast("无法插入占位图，请稍后重试");
        return;
      }

      phId = await insertDesignAssistantGeneratingPlaceholder(
        api,
        aspectSize,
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
      );

      focusCanvasAssistantImage(api, phId);

      const image = await resolveKjgnImageFieldFromCanvasBinary({
        reuseUrl,
        dataURL,
        bin,
      });
      const q = buildHdUpscaleKjgnQuestion(def.label, outW, outH);
      const kjgnBody = {
        question: q,
        image,
        id: "1",
        size: hdUpscalePreset,
      };
      const kjgnData = await postChatStreamKjgn(kjgnBody);
      const phAfter = api
        .getSceneElements()
        .find((x) => x.id === phId && !x.isDeleted && x.type === "image");
      const liveSceneFrame =
        phAfter && phAfter.type === "image"
          ? readImageElementSceneFrame(phAfter)
          : placeholderSceneFrame;
      await replaceDesignAssistantCanvasImageFromDataUrl(
        api,
        phId,
        kjgnData.Group1DataUrl!,
        KJGN_APPLY_EDIT_RESULT_IMAGE_TITLE,
        kjgnData.Group1 ?? undefined,
        undefined,
        { sceneFrame: liveSceneFrame },
      );
      focusCanvasAssistantImage(api, phId);
    } catch (err) {
      if (phId) {
        removeDesignAssistantCanvasPlaceholder(api, phId);
      }
      const msg = err instanceof Error ? err.message : "处理失败，请稍后重试";
      pushToast(msg);
    } finally {
      hdUpscaleSubmitBusyRef.current = false;
    }
  }, [closeHdUpscaleChrome, excalidrawAPI, layout, pushToast, hdUpscalePreset]);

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
      );

      focusCanvasAssistantImage(api, phId);

      try {
        const image = await resolveKjgnImageFieldFromCanvasBinary({
          reuseUrl,
          dataURL,
          bin,
        });
        const kjgnBody = {
          question: buildKjgnApplyEditQuestion(panel.entries),
          image,
          id: KJGN_APPLY_EDIT_TEXT_ID,
        };
        const kjgnData = await postChatStreamKjgn(kjgnBody);
        const phAfter = api
          .getSceneElements()
          .find((x) => x.id === phId && !x.isDeleted && x.type === "image");
        const liveSceneFrame =
          phAfter && phAfter.type === "image"
            ? readImageElementSceneFrame(phAfter)
            : placeholderSceneFrame;
        await replaceDesignAssistantCanvasImageFromDataUrl(
          api,
          phId,
          kjgnData.Group1DataUrl!,
          KJGN_APPLY_EDIT_RESULT_IMAGE_TITLE,
          kjgnData.Group1 ?? undefined,
          undefined,
          { sceneFrame: liveSceneFrame },
        );
        focusCanvasAssistantImage(api, phId);
      } catch (err) {
        removeDesignAssistantCanvasPlaceholder(api, phId);
        const msg = err instanceof Error ? err.message : "处理失败，请稍后重试";
        pushToast(msg);
      }
    } finally {
      editTextApplyingRef.current = false;
    }
  }, [excalidrawAPI, editTextPanel, pushToast]);

  const onToolbarDownload = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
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
      const dataURL = file?.dataURL;
      if (typeof dataURL !== "string" || !dataURL) {
        pushToast("无法读取图片数据，请稍后重试");
        return;
      }
      const base = layout.title.trim() || "design-assistant-image";
      const ext = fileExtensionFromMime(file?.mimeType);
      triggerAnchorDownload(dataURL, `${base}.${ext}`);
    },
    [excalidrawAPI, layout, pushToast],
  );

  useLayoutEffect(() => {
    if (!editingTitle) {
      return;
    }
    const input = titleInputRef.current;
    if (!input) {
      return;
    }
    input.focus();
    input.select();
  }, [editingTitle]);

  const kjgnBusyForCurrentImage =
    layout != null && kjgnProcessingByElementId[layout.elementId] != null;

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
            zIndex: 10046,
          } as CSSProperties;
        })()
      : undefined;

  const editTextPanelHasUnsavedChanges =
    editTextPanel != null &&
    editTextPanel.entries.some((row) => row.editTxt !== row.text);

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
                onClick={() => {
                  void applyKjgnEditTextChanges();
                }}
              >
                应用修改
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

  if (!layout) {
    return (
      <>
        {processingMaskPortal}
        {editTextPanelPortal}
        {expandPreviewPortal}
      </>
    );
  }

  const showDims = layout.width >= MIN_VIEWPORT_WIDTH_FOR_DIMS_PX;
  const zoomGte100 = layout.zoomValue >= TOOLBAR_ZOOM_STABLE_AT;
  /** 仅在高倍率且选区很窄时收字为图标；缩小画布时保持完整条带（相对画布即「放大」） */
  const toolbarCompact =
    layout.width < TOOLBAR_COMPACT_MAX_VIEWPORT_WIDTH_PX &&
    layout.zoomValue >= TOOLBAR_ZOOM_STABLE_AT;
  const displayTitle = layout.title.trim();
  const nameHitMaxPx = maxWidthNameHitBeforeRotationPx(layout.width);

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
    "--da-name-hit-max": `${nameHitMaxPx}px`,
  } as CSSProperties;

  const hdUpscalePresetDef = getHdUpscalePresetDef(hdUpscalePreset);
  const { outW: hdOutW, outH: hdOutH } = computeHdUpscaleSquareOutput(
    hdUpscalePresetDef.squareSide,
  );

  const flowHint =
    hdUpscaleBarActive || expandBarActive ? (
      <AssistantImageToolbarFlowHint
        message={hdUpscaleBarActive ? "选择放大倍数" : "选择扩展倍数"}
      />
    ) : null;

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
            {HD_UPSCALE_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                role="option"
                aria-selected={p.key === hdUpscalePreset}
                className={`design-assistant-canvas-image-labels__hd-preset-menu-item${
                  p.key === hdUpscalePreset
                    ? " design-assistant-canvas-image-labels__hd-preset-menu-item--selected"
                    : ""
                }`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHdUpscalePreset(p.key);
                  setHdUpscalePresetMenuOpen(false);
                }}
              >
                {p.label}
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
                      <svg
                        className="design-assistant-canvas-image-labels__expand-format-menu-check-icon"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden
                      >
                        <path
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.25"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M20 6L9 17l-5-5"
                        />
                      </svg>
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
      {editTextPanelPortal}
      {expandPreviewPortal}
      {flowHint}
      {hdUpscalePresetMenuPortal}
      {expandPresetMenuPortal}
      {createPortal(
        <div
          className={`design-assistant-canvas-image-labels${
            raiseAssistantLabelsOverExpandPreview
              ? " design-assistant-canvas-image-labels--expand-stacking"
              : ""
          }${showDims ? "" : " design-assistant-canvas-image-labels--no-dims"}${
            editingTitle
              ? " design-assistant-canvas-image-labels--editing-title"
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
          {showAssistantImageToolbar ? (
            <div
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
                        disabled={kjgnBusyForCurrentImage}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setHdUpscalePresetMenuOpen((isOpen) => !isOpen);
                        }}
                      >
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-trigger-value">
                          {hdUpscalePresetDef.label}
                        </span>
                        <svg
                          className="design-assistant-canvas-image-labels__toolbar-hd-trigger-chevron"
                          width="11"
                          height="11"
                          viewBox="0 0 24 24"
                          aria-hidden
                        >
                          <path
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M6 9l6 6 6-6"
                          />
                        </svg>
                      </button>
                    </div>
                    <span
                      className="design-assistant-canvas-image-labels__toolbar-hd-dims"
                      aria-live="polite"
                    >
                      <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-wh">
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-k">
                          W
                        </span>
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-v">
                          {hdOutW}
                        </span>
                      </span>
                      <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-wh">
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-k">
                          H
                        </span>
                        <span className="design-assistant-canvas-image-labels__toolbar-hd-dims-v">
                          {hdOutH}
                        </span>
                      </span>
                    </span>
                    <button
                      type="button"
                      className="design-assistant-canvas-image-labels__toolbar-hd-run"
                      disabled={kjgnBusyForCurrentImage}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void runHdUpscaleSubmitWithPlaceholder();
                      }}
                    >
                      <span className="design-assistant-canvas-image-labels__toolbar-hd-run-label">
                        修改
                      </span>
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
                        disabled={kjgnBusyForCurrentImage}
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
                        <svg
                          className="design-assistant-canvas-image-labels__toolbar-hd-trigger-chevron"
                          width="11"
                          height="11"
                          viewBox="0 0 24 24"
                          aria-hidden
                        >
                          <path
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M6 9l6 6 6-6"
                          />
                        </svg>
                      </button>
                    </div>
                    <button
                      type="button"
                      className="design-assistant-canvas-image-labels__toolbar-hd-run"
                      aria-label="修改"
                      disabled={kjgnBusyForCurrentImage}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void runExpandImageKjgnSubmit();
                      }}
                    >
                      <span className="design-assistant-canvas-image-labels__toolbar-hd-run-label">
                        修改
                      </span>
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
                      return (
                        <button
                          key={action.id}
                          type="button"
                          className={`design-assistant-canvas-image-labels__toolbar-item${
                            cropToolbarActive
                              ? " design-assistant-canvas-image-labels__toolbar-item--active"
                              : ""
                          }`}
                          aria-pressed={
                            action.nativeCropOnly
                              ? cropToolbarActive
                              : undefined
                          }
                          disabled={kjgnBusyForCurrentImage}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (action.nativeCropOnly) {
                              toggleNativeImageCropForLayoutElement();
                              return;
                            }
                            if (action.id === KJGN_EXPAND_IMAGE_ID) {
                              setHdUpscaleForElementId(null);
                              setHdUpscalePresetMenuOpen(false);
                              setExpandAspectRatio("1:1");
                              setExpandImageForElementId(layout.elementId);
                              return;
                            }
                            if (action.id === "1") {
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
                    <button
                      type="button"
                      className="design-assistant-canvas-image-labels__toolbar-btn design-assistant-canvas-image-labels__toolbar-btn--download"
                      aria-label="下载图片"
                      onClick={onToolbarDownload}
                    >
                      <CanvasImageLabelToolbarDownloadIcon />
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : null}

          <div className="design-assistant-canvas-image-labels__meta-row">
            <div className="design-assistant-canvas-image-labels__left">
              {editingTitle ? (
                <>
                  <CanvasImageLabelGlyphIcon />
                  <div className="design-assistant-canvas-image-labels__title-input-wrap">
                    <input
                      ref={titleInputRef}
                      type="text"
                      className="design-assistant-canvas-image-labels__title-input"
                      value={draftTitle}
                      aria-label="图片名称"
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitTitle();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          cancelTitleEdit();
                        }
                      }}
                      onBlur={() => {
                        if (skipBlurCommitRef.current) {
                          skipBlurCommitRef.current = false;
                          return;
                        }
                        commitTitle();
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                    />
                  </div>
                </>
              ) : (
                <div
                  className="design-assistant-canvas-image-labels__name-hit"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    beginTitleEdit();
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <CanvasImageLabelGlyphIcon />
                  <span
                    className={`design-assistant-canvas-image-labels__title${
                      !displayTitle
                        ? " design-assistant-canvas-image-labels__title--placeholder"
                        : ""
                    }`}
                  >
                    {displayTitle || "双击编辑名称"}
                  </span>
                </div>
              )}
            </div>
            {showDims && !editingTitle ? (
              <span className="design-assistant-canvas-image-labels__dims">
                {layout.dimW} × {layout.dimH}
              </span>
            ) : null}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};
