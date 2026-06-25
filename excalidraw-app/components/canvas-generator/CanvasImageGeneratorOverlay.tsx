import { arrayToMap, sceneCoordsToViewportCoords } from "@excalidraw/common";
import { getElementBounds } from "@excalidraw/element";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  clearCanvasGeneratorTitleDraft,
  consumeCanvasGeneratorComposerFocus,
  isCanvasGeneratorElement,
  isCanvasGeneratorPlaceholderElement,
  isDesignAssistantGeneratingPlaceholderElement,
  readCanvasGeneratorKind,
  readDesignAssistantImageMark,
  registerCanvasGeneratorTitleDraft,
  updateCanvasGeneratorElementTitle,
  viewportAxisAlignedBoundsFromSceneAabb,
} from "../../lib";
import { CanvasAiGenerateImageIcon, CanvasAiGenerateVideoIcon } from "../icons";
import {
  CanvasElementMetaRow,
  useCanvasElementTitleEdit,
} from "../canvas-element-meta";

import { CanvasImageGeneratorComposer } from "./CanvasImageGeneratorComposer";

import "./CanvasImageGeneratorOverlay.scss";

const LABEL_GAP_ABOVE_PX = 6;
const COMPOSER_GAP_BELOW_PX = 12;
/** 输入框固定宽度 */
const COMPOSER_PANEL_WIDTH_PX = 520;
const VIEWPORT_EDGE_PAD_PX = 12;
const COMPOSER_Z_INDEX = 10046;
const LABELS_Z_INDEX = 10041;

type GeneratorLayout = {
  elementId: string;
  left: number;
  top: number;
  width: number;
  imageMaskLeft: number;
  imageMaskTop: number;
  imageMaskWidth: number;
  imageMaskHeight: number;
  title: string;
  dimW: number;
  dimH: number;
  mediaKind: "image" | "video";
  isGenerating: boolean;
  /** 未成图占位：展示生成器顶栏；成图后改由图片工具栏接管 */
  showGeneratorTopChrome: boolean;
};

function generatorLayoutsEqual(
  previousLayout: GeneratorLayout | null,
  nextLayout: GeneratorLayout | null,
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
    previousLayout.title === nextLayout.title &&
    previousLayout.dimW === nextLayout.dimW &&
    previousLayout.dimH === nextLayout.dimH &&
    previousLayout.mediaKind === nextLayout.mediaKind &&
    previousLayout.isGenerating === nextLayout.isGenerating &&
    previousLayout.showGeneratorTopChrome === nextLayout.showGeneratorTopChrome
  );
}

function computeGeneratorLayout(
  api: ExcalidrawImperativeAPI,
): GeneratorLayout | null {
  if (api.isDestroyed) {
    return null;
  }
  const appState = api.getAppState();
  if (appState.viewModeEnabled || appState.contextMenu || appState.newElement) {
    return null;
  }

  const selectedIds = Object.keys(appState.selectedElementIds).filter(
    (id) => appState.selectedElementIds[id],
  );
  if (selectedIds.length !== 1) {
    return null;
  }

  const el = api
    .getSceneElements()
    .find((e) => e.id === selectedIds[0] && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image" || !isCanvasGeneratorElement(el)) {
    return null;
  }

  const mediaKind = readCanvasGeneratorKind(el);
  if (!mediaKind) {
    return null;
  }

  const mark = readDesignAssistantImageMark(el.customData);
  const elementsMap = arrayToMap(api.getSceneElements());
  const [x1, y1, x2, y2] = getElementBounds(el, elementsMap);
  const tl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y1 }, appState);
  const tr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y1 }, appState);
  const mask = viewportAxisAlignedBoundsFromSceneAabb(appState, x1, y1, x2, y2);

  return {
    elementId: el.id,
    left: tl.x,
    top: tl.y - LABEL_GAP_ABOVE_PX,
    width: Math.max(1, tr.x - tl.x),
    imageMaskLeft: mask.left,
    imageMaskTop: mask.top,
    imageMaskWidth: mask.width,
    imageMaskHeight: mask.height,
    title: typeof mark?.title === "string" ? mark.title : "",
    dimW: Math.round(el.width),
    dimH: Math.round(el.height),
    mediaKind,
    isGenerating: isDesignAssistantGeneratingPlaceholderElement(el),
    showGeneratorTopChrome: isCanvasGeneratorPlaceholderElement(el),
  };
}

function computeComposerStyle(layout: GeneratorLayout): CSSProperties {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const width = Math.min(
    COMPOSER_PANEL_WIDTH_PX,
    vw - VIEWPORT_EDGE_PAD_PX * 2,
  );
  const anchorCenterX = layout.imageMaskLeft + layout.imageMaskWidth / 2;

  return {
    position: "fixed",
    left: anchorCenterX,
    top: layout.imageMaskTop + layout.imageMaskHeight + COMPOSER_GAP_BELOW_PX,
    width,
    minWidth: width,
    transform: "translateX(-50%)",
    zIndex: COMPOSER_Z_INDEX,
    pointerEvents: "auto",
    boxSizing: "border-box",
  };
}

export const CanvasImageGeneratorOverlay: React.FC<{
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}> = ({ excalidrawAPI }) => {
  const [layout, setLayout] = useState<GeneratorLayout | null>(null);
  const trackedElementIdRef = useRef<string | null>(null);
  const composerShellRef = useRef<HTMLDivElement | null>(null);
  const toolbarPopoverDismissRef = useRef<
    ((target: EventTarget | null) => void) | null
  >(null);
  const editingElementIdRef = useRef<string | null>(null);

  const {
    editingTitle,
    draftTitle,
    setDraftTitle,
    titleInputRef,
    skipBlurCommitRef,
    beginTitleEdit: beginTitleEditBase,
    commitTitle,
    exitTitleEdit: exitTitleEditBase,
  } = useCanvasElementTitleEdit({
    title: layout?.title ?? "",
    active: layout != null,
    onCommit: (nextTitle) => {
      const api = excalidrawAPI;
      const targetId = editingElementIdRef.current;
      if (!api || api.isDestroyed || !targetId) {
        return;
      }
      updateCanvasGeneratorElementTitle(api, targetId, nextTitle);
      clearCanvasGeneratorTitleDraft(targetId);
      editingElementIdRef.current = null;
    },
    onDraftChange: (nextTitle) => {
      const targetId = editingElementIdRef.current;
      if (targetId) {
        registerCanvasGeneratorTitleDraft(targetId, nextTitle);
      }
    },
  });

  const exitTitleEdit = useCallback(
    (clearDraft: boolean) => {
      const targetId = editingElementIdRef.current;
      if (clearDraft && targetId) {
        clearCanvasGeneratorTitleDraft(targetId);
      }
      exitTitleEditBase();
      editingElementIdRef.current = null;
    },
    [exitTitleEditBase],
  );

  const cancelTitleEdit = useCallback(() => {
    skipBlurCommitRef.current = true;
    exitTitleEdit(true);
  }, [exitTitleEdit, skipBlurCommitRef]);

  const beginTitleEdit = useCallback(() => {
    if (!layout) {
      return;
    }
    editingElementIdRef.current = layout.elementId;
    registerCanvasGeneratorTitleDraft(layout.elementId, layout.title);
    beginTitleEditBase();
  }, [beginTitleEditBase, layout]);

  const refreshLayout = useCallback(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      setLayout(null);
      exitTitleEdit(true);
      return;
    }
    const next = computeGeneratorLayout(excalidrawAPI);
    setLayout((previous) =>
      generatorLayoutsEqual(previous, next) ? previous : next,
    );
    if (!next) {
      trackedElementIdRef.current = null;
      exitTitleEdit(true);
      return;
    }

    if (
      editingElementIdRef.current != null &&
      next.elementId !== editingElementIdRef.current
    ) {
      exitTitleEdit(true);
    }

    if (trackedElementIdRef.current !== next.elementId) {
      trackedElementIdRef.current = next.elementId;
      consumeCanvasGeneratorComposerFocus(next.elementId);
    }
  }, [excalidrawAPI, exitTitleEdit]);

  useLayoutEffect(() => {
    refreshLayout();
  }, [refreshLayout]);

  useEffect(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      return;
    }
    const unsubscribe = excalidrawAPI.onChange(() => {
      refreshLayout();
    });
    const onViewportChange = () => refreshLayout();
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      unsubscribe();
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [excalidrawAPI, refreshLayout]);

  useEffect(() => {
    const shell = composerShellRef.current;
    if (!shell || !layout) {
      return;
    }
    const onPointerDownCapture = (event: PointerEvent) => {
      toolbarPopoverDismissRef.current?.(event.target);
      if (shell.contains(event.target as Node)) {
        event.stopPropagation();
      }
    };
    window.addEventListener("pointerdown", onPointerDownCapture, {
      capture: true,
    });
    return () =>
      window.removeEventListener("pointerdown", onPointerDownCapture, {
        capture: true,
      });
  }, [layout?.elementId]);

  if (!layout || !excalidrawAPI || excalidrawAPI.isDestroyed) {
    return null;
  }

  const displayTitle = layout.title.trim();

  const labelStyle: CSSProperties = {
    position: "fixed",
    left: layout.left,
    top: layout.top,
    width: layout.width,
    transform: "translateY(-100%)",
    zIndex: LABELS_Z_INDEX,
    pointerEvents: "none",
  };

  return createPortal(
    <>
      {layout.showGeneratorTopChrome ? (
        <div
          className="canvas-image-generator-overlay"
          style={labelStyle}
        >
          <CanvasElementMetaRow
            icon={
              layout.mediaKind === "video" ? (
                <CanvasAiGenerateVideoIcon />
              ) : (
                <CanvasAiGenerateImageIcon />
              )
            }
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
            titleAriaLabel={
              layout.mediaKind === "video" ? "视频名称" : "图片名称"
            }
          />
        </div>
      ) : null}
      {!layout.isGenerating ? (
        <div
          ref={composerShellRef}
          className="canvas-image-generator-composer-shell"
          style={computeComposerStyle(layout)}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <CanvasImageGeneratorComposer
            key={layout.elementId}
            excalidrawAPI={excalidrawAPI}
            elementId={layout.elementId}
            mediaKind={layout.mediaKind}
            toolbarPopoverDismissRef={toolbarPopoverDismissRef}
          />
        </div>
      ) : null}
    </>,
    document.body,
  );
};
