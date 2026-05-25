import { KEYS, viewportCoordsToSceneCoords } from "@excalidraw/common";
import { useCreatePortalContainer } from "@excalidraw/excalidraw/hooks/useCreatePortalContainer";
import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { insertDesignAssistantImageFromApiDataUrlAtScene } from "../../../utils/designAssistantCanvasImage";
import {
  APP_V1_API_KEY_CONFIGURED_EVENT,
  downloadUrlAsFile,
  isAppV1ApiKeyConfigured,
  triggerAnchorDownload,
  tryDownloadDesignAssistantApiDataUrl,
} from "../../../utils/appClientUtils";
import {
  type ChatMouseLogHistoryDetailData,
  type ChatMouseLogHistoryItem,
  type ChatMouseLogHistoryListData,
  type ChatPanelGenerationOptions,
  deleteChatMouseLogHistory,
  fetchChatMouseLogHistoryDetail,
  fetchChatMouseLogHistoryList,
} from "../../../api/v1";

import {
  DEFAULT_GENERATION_OPTIONS,
  type AssistantViewState,
  type ChatHistoryUserUploadFilePayload,
  type ChatTurn,
  type ModelPreferenceTab,
  type UserMessageSegment,
  expandUserMessageSegmentsWithPlaceholderFiles,
  normalizeGenerationErrorMessage,
} from "../lib/generationOptions";
import { useChatNearBottomPin } from "../hooks/useChatNearBottomPin";
import { chatTurnFromHistoryDetailItem } from "../lib/historyChatTurn";
import { isAbortError } from "../lib/isAbortError";
import { waitForNextPaint } from "../lib/waitForNextPaint";
import {
  DownloadImageIcon,
  LeftSidebarLayoutIcon,
  ModelMetaEyeIcon,
  RightSidebarLayoutIcon,
  UserMessageCopyIcon,
} from "../shared/DesignAssistantIcons";

import {
  DesignAssistantFooter,
  type DesignAssistantFooterHandle,
} from "./DesignAssistantFooter";
import {
  attachInlineImageChipHoverPreview,
  detachInlineImageChipHoverPreview,
  truncateFileName,
  writeUserMessageSegmentsToClipboard,
} from "./composerDom";

import { DesignAssistantHeader } from "./DesignAssistantHeader";
import { DesignAssistantHistoryLoading } from "./DesignAssistantHistoryLoading";
import { DesignAssistantNewConversationWelcome } from "./DesignAssistantNewConversationWelcome";

import "./DesignAssistantDialog.scss";

import type { NewConversationWelcomeCard } from "../lib/newConversationStylePresets";

const ASSISTANT_IMAGE_LONG_PRESS_MS = 150;

/** 指针下是否落在设计助手弹窗面板内（松手在此区域则不插入画布） */
function clientIsOverDesignAssistantDialog(
  clientX: number,
  clientY: number,
): boolean {
  for (const node of document.elementsFromPoint(clientX, clientY)) {
    if (!(node instanceof Element)) {
      continue;
    }
    if (
      node.classList.contains("design-assistant__drag-ghost") ||
      node.closest(".design-assistant__drag-ghost")
    ) {
      continue;
    }
    if (node.closest(".design-assistant")) {
      return true;
    }
  }
  return false;
}

function clientOverInteractiveExcalidrawCanvas(
  clientX: number,
  clientY: number,
): boolean {
  for (const node of document.elementsFromPoint(clientX, clientY)) {
    if (!(node instanceof Element)) {
      continue;
    }
    if (
      node.classList.contains("design-assistant__drag-ghost") ||
      node.closest(".design-assistant__drag-ghost")
    ) {
      continue;
    }
    if (
      node instanceof HTMLCanvasElement &&
      node.classList.contains("excalidraw__canvas") &&
      node.classList.contains("interactive")
    ) {
      return true;
    }
  }
  return false;
}

export { LeftSidebarLayoutIcon, RightSidebarLayoutIcon };
export type {
  AssistantViewState,
  ChatTurn,
  UserMessageSegment,
} from "../lib/generationOptions";

/** 仅作 transitionend 未触发时的兜底（应大于 SCSS 中 transition 时长） */
const PANEL_SLIDE_FALLBACK_MS = 400;

const HISTORY_CHAT_IMAGE_LOAD_TIMEOUT_MS = 800;
const HISTORY_CONVERSATION_IMAGE_LOAD_TIMEOUT_MS = 500;
const HISTORY_LIST_PAGE = 1;
/** 历史菜单列表每页条数（滚动加载更多） */
const HISTORY_MENU_PAGE_SIZE = 10;
/** 会话详情每页条数（单会话内消息） */
const HISTORY_DETAIL_PAGE_SIZE = 10;
/** 聊天区滚到顶部附近时加载更早的历史轮次 */
const HISTORY_DETAIL_LOAD_MORE_TOP_THRESHOLD_PX = 64;

type HistoryDetailPagination = {
  conversationId: string;
  page: number;
  total: number;
};

const EMPTY_HISTORY_LIST_ITEMS: readonly ChatMouseLogHistoryItem[] = [];

function historyDetailHasMorePages(
  pagination: HistoryDetailPagination,
): boolean {
  return pagination.page * HISTORY_DETAIL_PAGE_SIZE < pagination.total;
}

function aspectRatioStyleFromSize(size: string): React.CSSProperties {
  const match = /^(\d+)\s*:\s*(\d+)$/.exec(size.trim());
  if (match) {
    const widthUnits = Number(match[1]);
    const heightUnits = Number(match[2]);
    if (widthUnits > 0 && heightUnits > 0) {
      return { aspectRatio: `${widthUnits} / ${heightUnits}` };
    }
  }
  return { aspectRatio: "3 / 4" };
}

function inferFilenameFromUrl(
  url: string,
  fallbackBase: string,
  defaultExt = ".png",
): string {
  try {
    const u = new URL(url, window.location.origin);
    const last = u.pathname.split("/").filter(Boolean).pop();
    if (last && /\.(png|jpe?g|gif|webp|avif|mp4|webm|mov|m4v)$/i.test(last)) {
      return decodeURIComponent(last);
    }
  } catch {
    // ignore
  }
  const safe = fallbackBase.replace(/[^\w\u4e00-\u9fa5-]+/g, "_").slice(0, 60);
  const ext = defaultExt.startsWith(".") ? defaultExt : `.${defaultExt}`;
  return `${safe || "excalidraw-design"}-${Date.now()}${ext}`;
}

function AssistantImageLightbox({
  imageUrl,
  onClose,
}: {
  imageUrl: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === KEYS.ESCAPE) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, { capture: true });
    return () =>
      document.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose]);

  return createPortal(
    <div
      className="design-assistant__image-lightbox-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="design-assistant__image-lightbox-panel"
        role="dialog"
        aria-modal="true"
        aria-label="图片预览"
      >
        <img
          className="design-assistant__image-lightbox-img"
          src={imageUrl}
          alt=""
        />
      </div>
    </div>,
    document.body,
  );
}

function AssistantGeneratedVideo({
  videoUrl,
  apiDataUrl,
  titleHint,
  imageAspect,
  excalidrawAPI,
}: {
  videoUrl: string;
  apiDataUrl?: string;
  titleHint?: string;
  imageAspect: string;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) {
  const excalidrawAPIRef = useRef(excalidrawAPI);
  excalidrawAPIRef.current = excalidrawAPI;
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const filename = useMemo(
    () => inferFilenameFromUrl(videoUrl, titleHint ?? "", ".mp4"),
    [videoUrl, titleHint],
  );

  const framePlaceholderStyle = useMemo(
    () => aspectRatioStyleFromSize(imageAspect),
    [imageAspect],
  );

  const onDownloadClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (tryDownloadDesignAssistantApiDataUrl(apiDataUrl, filename)) {
        return;
      }
      void downloadUrlAsFile(videoUrl, filename).then((ok) => {
        if (ok) {
          return;
        }
        const api = excalidrawAPIRef.current;
        if (api && !api.isDestroyed) {
          api.setToast({
            message: "下载失败，请检查网络或视频链接",
            closable: true,
          });
        }
      });
    },
    [apiDataUrl, filename, videoUrl],
  );

  return (
    <>
      <div className="design-assistant__assistant-image-wrap">
        <div
          className={clsx(
            "design-assistant__assistant-image-frame",
            "design-assistant__assistant-image-frame--video",
            !mediaLoaded && "design-assistant__assistant-image-frame--loading",
          )}
          style={
            mediaLoaded
              ? undefined
              : {
                  ...framePlaceholderStyle,
                  width: "min(12.5rem, 100%)",
                }
          }
        >
          <div
            className="design-assistant__assistant-video-shell"
            role="group"
            aria-label="预览视频"
          >
            <video
              className="design-assistant__assistant-video-inner"
              src={videoUrl}
              controls
              playsInline
              preload="metadata"
              onLoadedData={() => {
                setMediaLoaded(true);
              }}
              onError={() => {
                setMediaLoaded(true);
              }}
            />
            <button
              type="button"
              className="design-assistant__assistant-image-dlbtn"
              aria-label="下载视频"
              title="下载"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onDownloadClick(e);
              }}
            >
              <DownloadImageIcon />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function AssistantGeneratedMedia({
  mediaType,
  mediaUrl,
  canvasApiDataUrl,
  fileId,
  titleHint,
  imageAspect,
  excalidrawAPI,
}: {
  mediaType: ModelPreferenceTab;
  mediaUrl: string;
  canvasApiDataUrl?: string;
  fileId?: string;
  titleHint?: string;
  imageAspect: string;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) {
  if (mediaType === "video") {
    return (
      <AssistantGeneratedVideo
        videoUrl={mediaUrl}
        apiDataUrl={canvasApiDataUrl}
        titleHint={titleHint}
        imageAspect={imageAspect}
        excalidrawAPI={excalidrawAPI}
      />
    );
  }

  return (
    <AssistantGeneratedImage
      imageUrl={mediaUrl}
      canvasApiDataUrl={canvasApiDataUrl}
      fileId={fileId}
      titleHint={titleHint}
      imageAspect={imageAspect}
      excalidrawAPI={excalidrawAPI}
    />
  );
}

function AssistantGeneratedImage({
  imageUrl,
  canvasApiDataUrl,
  fileId,
  titleHint,
  imageAspect,
  excalidrawAPI,
}: {
  imageUrl: string;
  /** 接口 `data.dataUrl` 原文；有值时拖入画布仅用此数据（不用外链 url） */
  canvasApiDataUrl?: string;
  fileId?: string;
  titleHint?: string;
  /** 与出图尺寸一致，在图片字节未到前为预览区预留高度，避免 fit-content 塌成 0 */
  imageAspect: string;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [sourceDimmed, setSourceDimmed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const filename = useMemo(
    () => inferFilenameFromUrl(imageUrl, titleHint ?? ""),
    [imageUrl, titleHint],
  );

  const dragPhaseRef = useRef<"idle" | "pending" | "dragging">("idle");
  const lastPtRef = useRef({ x: 0, y: 0 });
  const longPressTimerRef = useRef<number | null>(null);
  const ghostElRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const excalidrawAPIRef = useRef(excalidrawAPI);
  excalidrawAPIRef.current = excalidrawAPI;
  const imageUrlRef = useRef(imageUrl);
  imageUrlRef.current = imageUrl;
  const canvasApiDataUrlRef = useRef(canvasApiDataUrl);
  canvasApiDataUrlRef.current = canvasApiDataUrl;
  const fileIdRef = useRef(fileId);
  fileIdRef.current = fileId;
  const titleHintRef = useRef(titleHint ?? "");
  titleHintRef.current = titleHint ?? "";

  const removeGhost = useCallback(() => {
    ghostElRef.current?.remove();
    ghostElRef.current = null;
  }, []);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current != null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const endWindowListenersRef = useRef<(() => void) | null>(null);

  const teardownDragSession = useCallback(() => {
    clearLongPressTimer();
    endWindowListenersRef.current?.();
    endWindowListenersRef.current = null;
    const z = zoomRef.current;
    const pid = activePointerIdRef.current;
    if (z && pid != null) {
      try {
        if (z.hasPointerCapture(pid)) {
          z.releasePointerCapture(pid);
        }
      } catch {
        // ignore
      }
    }
    activePointerIdRef.current = null;
    removeGhost();
    dragPhaseRef.current = "idle";
    setSourceDimmed(false);
  }, [clearLongPressTimer, removeGhost]);

  useEffect(() => {
    return () => {
      teardownDragSession();
    };
  }, [teardownDragSession]);

  const framePlaceholderStyle = useMemo(
    () => aspectRatioStyleFromSize(imageAspect),
    [imageAspect],
  );

  useLayoutEffect(() => {
    setImgLoaded(false);
    const el = imgRef.current;
    if (el?.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    }
  }, [imageUrl]);

  const downloadFromLoadedImage = useCallback((): boolean => {
    const img = imgRef.current;
    if (!img || img.naturalWidth < 1 || img.naturalHeight < 1) {
      return false;
    }
    try {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return false;
      }
      ctx.drawImage(img, 0, 0);
      const outName = filename.includes(".")
        ? filename.replace(/\.[^.]+$/, ".png")
        : `${filename}.png`;
      triggerAnchorDownload(canvas.toDataURL("image/png"), outName);
      return true;
    } catch {
      return false;
    }
  }, [filename]);

  const onDownloadClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (
        tryDownloadDesignAssistantApiDataUrl(
          canvasApiDataUrlRef.current,
          filename,
        ) ||
        downloadFromLoadedImage()
      ) {
        return;
      }
      void downloadUrlAsFile(imageUrl, filename).then((ok) => {
        if (ok) {
          return;
        }
        const api = excalidrawAPIRef.current;
        if (api && !api.isDestroyed) {
          api.setToast({
            message: "下载失败，请检查网络或图片链接",
            closable: true,
          });
        }
      });
    },
    [downloadFromLoadedImage, filename, imageUrl],
  );

  const beginDragging = useCallback((clientX: number, clientY: number) => {
    dragPhaseRef.current = "dragging";
    lastPtRef.current = { x: clientX, y: clientY };
    setSourceDimmed(true);

    const pid = activePointerIdRef.current;
    const z = zoomRef.current;
    if (pid != null && z) {
      try {
        z.setPointerCapture(pid);
      } catch {
        // 部分环境（无主指针等）不支持，忽略
      }
    }

    const ghost = document.createElement("div");
    ghost.className = "design-assistant__drag-ghost";
    ghost.setAttribute("aria-hidden", "true");
    const img = document.createElement("img");
    img.draggable = false;
    img.alt = "";

    const GHOST_MAX_PX = 140;
    const fitGhostToNaturalSize = () => {
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      if (nw < 1 || nh < 1) {
        return;
      }
      const scale = Math.min(1, GHOST_MAX_PX / nw, GHOST_MAX_PX / nh);
      const dw = Math.max(1, Math.round(nw * scale));
      const dh = Math.max(1, Math.round(nh * scale));
      ghost.style.width = `${dw}px`;
      ghost.style.height = `${dh}px`;
    };

    const onImgLoad = () => {
      fitGhostToNaturalSize();
    };
    img.addEventListener("load", onImgLoad, { once: true });
    img.addEventListener(
      "error",
      () => {
        ghost.style.width = "120px";
        ghost.style.height = "120px";
      },
      { once: true },
    );
    img.src = imageUrlRef.current;
    if (img.complete && img.naturalWidth > 0) {
      onImgLoad();
    }

    ghost.appendChild(img);
    document.body.appendChild(ghost);
    ghostElRef.current = ghost;
    ghost.style.left = `${clientX}px`;
    ghost.style.top = `${clientY}px`;
  }, []);

  const onZoomPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) {
        return;
      }
      e.preventDefault();
      teardownDragSession();
      dragPhaseRef.current = "pending";
      activePointerIdRef.current = e.pointerId;
      lastPtRef.current = { x: e.clientX, y: e.clientY };

      const capOpts = { capture: true } as const;

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== activePointerIdRef.current) {
          return;
        }
        lastPtRef.current = { x: ev.clientX, y: ev.clientY };
        if (dragPhaseRef.current === "dragging") {
          const g = ghostElRef.current;
          if (g) {
            g.style.left = `${ev.clientX}px`;
            g.style.top = `${ev.clientY}px`;
          }
        }
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== activePointerIdRef.current) {
          return;
        }
        const z = zoomRef.current;
        const pid = activePointerIdRef.current;
        if (z && pid != null) {
          try {
            if (z.hasPointerCapture(pid)) {
              z.releasePointerCapture(pid);
            }
          } catch {
            // ignore
          }
        }
        activePointerIdRef.current = null;

        clearLongPressTimer();
        if (dragPhaseRef.current === "pending") {
          dragPhaseRef.current = "idle";
        } else if (dragPhaseRef.current === "dragging") {
          suppressClickRef.current = true;
          const api = excalidrawAPIRef.current;
          const cx = ev.clientX;
          const cy = ev.clientY;
          const overCanvas = clientOverInteractiveExcalidrawCanvas(cx, cy);
          const overDialog = clientIsOverDesignAssistantDialog(cx, cy);
          removeGhost();
          setSourceDimmed(false);
          dragPhaseRef.current = "idle";
          if (api && !api.isDestroyed && overCanvas && !overDialog) {
            const appState = api.getAppState();
            const { x: sx, y: sy } = viewportCoordsToSceneCoords(
              { clientX: cx, clientY: cy },
              appState,
            );
            const rawData = canvasApiDataUrlRef.current?.trim();
            if (!rawData) {
              api.setToast({
                message: "无法插入图片：缺少图片数据",
                closable: true,
              });
              return;
            }
            const urlHint = imageUrlRef.current?.trim();
            const fileIdHint = fileIdRef.current?.trim();
            void insertDesignAssistantImageFromApiDataUrlAtScene(
              api,
              rawData,
              sx,
              sy,
              titleHintRef.current,
              urlHint || undefined,
              fileIdHint || undefined,
            ).then((ok) => {
              if (!ok && !api.isDestroyed) {
                api.setToast({
                  message: "图片插入画布失败",
                  closable: true,
                });
              }
            });
          }
        }
        document.removeEventListener("pointermove", onMove, capOpts);
        document.removeEventListener("pointerup", onUp, capOpts);
        document.removeEventListener("pointercancel", onUp, capOpts);
        endWindowListenersRef.current = null;
      };

      document.addEventListener("pointermove", onMove, capOpts);
      document.addEventListener("pointerup", onUp, capOpts);
      document.addEventListener("pointercancel", onUp, capOpts);
      endWindowListenersRef.current = () => {
        document.removeEventListener("pointermove", onMove, capOpts);
        document.removeEventListener("pointerup", onUp, capOpts);
        document.removeEventListener("pointercancel", onUp, capOpts);
      };

      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        if (dragPhaseRef.current !== "pending") {
          return;
        }
        beginDragging(lastPtRef.current.x, lastPtRef.current.y);
      }, ASSISTANT_IMAGE_LONG_PRESS_MS);
    },
    [beginDragging, clearLongPressTimer, removeGhost, teardownDragSession],
  );

  const onZoomClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setLightboxOpen(true);
  }, []);

  return (
    <>
      <div className="design-assistant__assistant-image-wrap">
        <div
          className={clsx(
            "design-assistant__assistant-image-frame",
            !imgLoaded && "design-assistant__assistant-image-frame--loading",
          )}
          style={
            imgLoaded
              ? undefined
              : {
                  ...framePlaceholderStyle,
                  width: "min(12.5rem, 100%)",
                }
          }
        >
          <div
            ref={zoomRef}
            className={clsx(
              "design-assistant__assistant-image-zoom",
              sourceDimmed &&
                "design-assistant__assistant-image-zoom--source-dim",
            )}
            role="group"
            tabIndex={0}
            aria-label="预览大图"
            onPointerDown={onZoomPointerDown}
            onClick={onZoomClick}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setLightboxOpen(true);
              }
            }}
          >
            <img
              ref={imgRef}
              className="design-assistant__assistant-image-inner"
              src={imageUrl}
              alt=""
              draggable={false}
              onLoad={() => {
                setImgLoaded(true);
              }}
              onError={() => {
                setImgLoaded(true);
              }}
            />
            <button
              type="button"
              className="design-assistant__assistant-image-dlbtn"
              aria-label="下载图片"
              title="下载"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onDownloadClick(e);
              }}
            >
              <DownloadImageIcon />
            </button>
          </div>
        </div>
      </div>
      {lightboxOpen ? (
        <AssistantImageLightbox
          imageUrl={imageUrl}
          onClose={() => setLightboxOpen(false)}
        />
      ) : null}
    </>
  );
}

function UserBubbleImageChip({
  viewPath,
  fileName,
}: {
  viewPath: string;
  fileName: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    attachInlineImageChipHoverPreview(el, viewPath);
    return () => {
      detachInlineImageChipHoverPreview(el);
    };
  }, [viewPath]);

  return (
    <span
      ref={ref}
      className="design-assistant__inline-image-chip design-assistant__inline-image-chip--ready"
      contentEditable={false}
      data-da-view-path={viewPath}
    >
      <span className="design-assistant__inline-image-chip__thumb-wrap">
        <img
          className="design-assistant__inline-image-chip__thumb"
          src={viewPath}
          alt=""
          draggable={false}
        />
      </span>
      <span
        className="design-assistant__inline-image-chip__name"
        title={fileName}
      >
        {truncateFileName(fileName)}
      </span>
    </span>
  );
}

function UserMessageBubble({
  segments,
  placeholderFiles,
  excalidrawAPI,
}: {
  segments: UserMessageSegment[];
  placeholderFiles?: readonly ChatHistoryUserUploadFilePayload[];
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) {
  const displaySegments = useMemo(
    () =>
      placeholderFiles != null && placeholderFiles.length > 0
        ? expandUserMessageSegmentsWithPlaceholderFiles(
            segments,
            placeholderFiles,
          )
        : segments,
    [segments, placeholderFiles],
  );
  const hasCopyableContent = useMemo(
    () =>
      displaySegments.some(
        (s) => s.type === "chip" || (s.type === "text" && s.text.trim()),
      ),
    [displaySegments],
  );
  const onCopyClick = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!hasCopyableContent) {
        return;
      }
      try {
        await writeUserMessageSegmentsToClipboard(displaySegments);
        if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
          excalidrawAPI.setToast({
            message: "已复制，可在输入框粘贴（含参考图）",
            variant: "success",
            closable: true,
          });
        }
      } catch {
        if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
          excalidrawAPI.setToast({
            message: "复制失败",
            closable: true,
          });
        }
      }
    },
    [displaySegments, excalidrawAPI, hasCopyableContent],
  );
  if (displaySegments.length === 0) {
    return null;
  }
  return (
    <div className="design-assistant__msg-row design-assistant__msg-row--user">
      <div className="design-assistant__user-msg-wrap">
        <div className="design-assistant__user-bubble">
          <div className="design-assistant__user-bubble__inner">
            {displaySegments.map((s, i) =>
              s.type === "text" ? (
                <span key={i} className="design-assistant__user-bubble__text">
                  {s.text}
                </span>
              ) : (
                <UserBubbleImageChip
                  key={`${s.viewPath}-${i}`}
                  viewPath={s.viewPath}
                  fileName={s.fileName}
                />
              ),
            )}
          </div>
        </div>
        <button
          type="button"
          className="design-assistant__user-copy-btn"
          aria-label="复制"
          title="复制"
          onClick={onCopyClick}
        >
          <UserMessageCopyIcon />
        </button>
      </div>
    </div>
  );
}

function AssistantReplyBlock({
  state,
  mediaType,
  imageAspect,
  excalidrawAPI,
}: {
  state: AssistantViewState;
  mediaType: ModelPreferenceTab;
  imageAspect: string;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) {
  const ratioStyle = aspectRatioStyleFromSize(imageAspect);

  if (state.phase === "error") {
    return (
      <div className="design-assistant__msg-row design-assistant__msg-row--assistant">
        {state.dateLabel ? (
          <div className="design-assistant__assistant-date">
            {state.dateLabel}
          </div>
        ) : null}
        {state.text01 ? (
          <p className="design-assistant__assistant-lead">{state.text01}</p>
        ) : null}
        <div className="design-assistant__assistant-error" role="alert">
          {normalizeGenerationErrorMessage(state.error, mediaType)}
        </div>
      </div>
    );
  }

  return (
    <div className="design-assistant__msg-row design-assistant__msg-row--assistant">
      {state.phase === "typing" ? (
        <div
          className="design-assistant__typing"
          aria-live="polite"
          aria-busy="true"
        >
          <span className="design-assistant__typing-dot" />
          <span className="design-assistant__typing-dot" />
          <span className="design-assistant__typing-dot" />
        </div>
      ) : null}

      {state.phase !== "typing" && state.dateLabel ? (
        <div className="design-assistant__assistant-date">
          {state.dateLabel}
        </div>
      ) : null}

      {state.phase !== "typing" ? (
        <p className="design-assistant__assistant-lead">{state.text01}</p>
      ) : null}

      {state.phase === "await_image" ? (
        <div
          className="design-assistant__image-skeleton"
          style={ratioStyle}
          aria-hidden
        />
      ) : null}

      {state.phase === "complete" ? (
        <>
          <div className="design-assistant__assistant-model">
            <ModelMetaEyeIcon />
            <span>{state.modelLabel}</span>
          </div>
          {state.text02 ? (
            <h3 className="design-assistant__assistant-title">
              {state.text02}
            </h3>
          ) : null}
          <AssistantGeneratedMedia
            mediaType={mediaType}
            mediaUrl={state.imageUrl}
            canvasApiDataUrl={state.apiDataUrl}
            fileId={state.fileId}
            titleHint={state.text02}
            imageAspect={imageAspect}
            excalidrawAPI={excalidrawAPI}
          />
          {state.text03 ? (
            <p className="design-assistant__assistant-footer">{state.text03}</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export const DesignAssistantToggle: React.FC<{
  open: boolean;
  onToggle: () => void;
}> = ({ open, onToggle }) => (
  <button
    type="button"
    className="design-assistant-fab"
    aria-label="设计助手"
    aria-pressed={open}
    title="设计助手"
    onClick={onToggle}
  >
    <LeftSidebarLayoutIcon />
  </button>
);

export const DesignAssistantModal: React.FC<{
  open: boolean;
  onClose: () => void;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}> = ({ open, onClose, excalidrawAPI }) => {
  const portalRoot = useCreatePortalContainer({
    className: "excalidraw-modal-container design-assistant-mount",
  });
  const animationsDisabledRef = useRef(
    typeof document !== "undefined" &&
      document.body.classList.contains("excalidraw-animations-disabled"),
  );

  const titleId = useId();
  const footerRef = useRef<DesignAssistantFooterHandle>(null);
  const [generationOptions, setGenerationOptions] =
    useState<ChatPanelGenerationOptions>(DEFAULT_GENERATION_OPTIONS);
  const [shouldRender, setShouldRender] = useState(open);
  const [panelVisible, setPanelVisible] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const panelBoxRef = useRef<HTMLDivElement | null>(null);
  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  const chatScrollEndRef = useRef<HTMLDivElement | null>(null);
  const prevHistoryConversationLoadingRef = useRef(false);
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [historyConversationLoading, setHistoryConversationLoading] =
    useState(false);
  const [composerSending, setComposerSending] = useState(false);
  /** 挂载时拉取 `/chat/mouse/log/history/list`，供历史菜单与首屏会话恢复 */
  const [mouseLogHistoryListData, setMouseLogHistoryListData] =
    useState<ChatMouseLogHistoryListData | null>(null);
  const [historyListLoadingMore, setHistoryListLoadingMore] = useState(false);
  const historyListLoadingMoreRef = useRef(false);
  const [historyDetailPagination, setHistoryDetailPagination] =
    useState<HistoryDetailPagination | null>(null);
  const [historyDetailLoadingMore, setHistoryDetailLoadingMore] =
    useState(false);
  const historyDetailLoadingMoreRef = useRef(false);
  const historyDetailPaginationRef = useRef<HistoryDetailPagination | null>(
    null,
  );
  /** 用于区分用户上滑与程序滚到底，避免初次定位误触加载更多 */
  const historyDetailLastScrollTopRef = useRef(0);
  /** 配置 API Key 后递增，触发与挂载相同的历史列表 + 首条会话恢复 */
  const [historyBootstrapToken, setHistoryBootstrapToken] = useState(0);
  const chatTurnsRef = useRef(chatTurns);
  const activeConversationIdRef = useRef("");
  /** 弹窗关闭后保留聊天区滚动位置；`null` 表示尚未有过可恢复的记录 */
  const savedChatScrollTopRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    chatTurnsRef.current = chatTurns;
  }, [chatTurns]);

  useLayoutEffect(() => {
    activeConversationIdRef.current =
      generationOptions.conversationId?.trim() ?? "";
  }, [generationOptions.conversationId]);

  useLayoutEffect(() => {
    historyDetailPaginationRef.current = historyDetailPagination;
  }, [historyDetailPagination]);

  const {
    scrollContainerRef,
    canAutoScrollChat,
    setNearBottom,
    syncNearBottom,
  } = useChatNearBottomPin(open && shouldRender);

  const persistChatScrollPosition = useCallback(() => {
    const body = chatBodyRef.current;
    if (body) {
      savedChatScrollTopRef.current = body.scrollTop;
    }
  }, []);

  const restoreChatScrollPosition = useCallback(() => {
    const body = chatBodyRef.current;
    const savedScrollTop = savedChatScrollTopRef.current;
    if (!body || savedScrollTop == null) {
      return;
    }
    const maxScrollTop = Math.max(0, body.scrollHeight - body.clientHeight);
    body.scrollTop = Math.min(savedScrollTop, maxScrollTop);
  }, []);

  const setChatBodyRef = useCallback(
    (el: HTMLDivElement | null) => {
      chatBodyRef.current = el;
      scrollContainerRef(el);
      if (el) {
        restoreChatScrollPosition();
      }
    },
    [scrollContainerRef, restoreChatScrollPosition],
  );

  const applyHistoryDetailData = useCallback(
    (
      data: ChatMouseLogHistoryDetailData | undefined,
      conversationId: string,
    ) => {
      const cid = (data?.conversation_id ?? conversationId).trim();
      if (data?.items?.length) {
        setChatTurns(
          [...data.items]
            .reverse()
            .map((row) => chatTurnFromHistoryDetailItem(row)),
        );
        setHistoryDetailPagination({
          conversationId: cid,
          page: data.page,
          total: data.total,
        });
      } else {
        setChatTurns([]);
        setHistoryDetailPagination(
          cid
            ? {
                conversationId: cid,
                page: data?.page ?? HISTORY_LIST_PAGE,
                total: data?.total ?? 0,
              }
            : null,
        );
      }
      if (cid) {
        setGenerationOptions((prev) => ({ ...prev, conversationId: cid }));
      }
    },
    [],
  );

  const prependHistoryDetailPage = useCallback(
    (data: ChatMouseLogHistoryDetailData) => {
      const body = chatBodyRef.current;
      const prevScrollHeight = body?.scrollHeight ?? 0;
      const prevScrollTop = body?.scrollTop ?? 0;
      const cid = (data.conversation_id ?? "").trim();

      const newTurns = [...data.items]
        .reverse()
        .map((row) => chatTurnFromHistoryDetailItem(row));

      setChatTurns((prev) => {
        const seen = new Set(prev.map((turn) => turn.id));
        const toPrepend = newTurns.filter((turn) => !seen.has(turn.id));
        return [...toPrepend, ...prev];
      });

      setHistoryDetailPagination((prev) => {
        if (!prev || prev.conversationId !== cid) {
          return prev;
        }
        return {
          conversationId: cid,
          page: data.page,
          total: data.total,
        };
      });

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = chatBodyRef.current;
          if (!el) {
            return;
          }
          el.scrollTop = prevScrollTop + (el.scrollHeight - prevScrollHeight);
          historyDetailLastScrollTopRef.current = el.scrollTop;
        });
      });
    },
    [],
  );

  const syncHistoryDetailScrollTopRef = useCallback(() => {
    const body = chatBodyRef.current;
    if (body) {
      historyDetailLastScrollTopRef.current = body.scrollTop;
    }
  }, []);

  const loadMoreHistoryDetail = useCallback(async () => {
    const pagination = historyDetailPaginationRef.current;
    if (
      !pagination ||
      historyDetailLoadingMoreRef.current ||
      !historyDetailHasMorePages(pagination)
    ) {
      return;
    }
    const activeCid = activeConversationIdRef.current;
    if (!activeCid || pagination.conversationId !== activeCid) {
      return;
    }

    const nextPage = pagination.page + 1;
    historyDetailLoadingMoreRef.current = true;
    setHistoryDetailLoadingMore(true);
    try {
      const detailJson = await fetchChatMouseLogHistoryDetail({
        conversation_id: pagination.conversationId,
        page: nextPage,
        page_size: HISTORY_DETAIL_PAGE_SIZE,
      });
      const data = detailJson.data;
      if (!data?.items.length) {
        return;
      }
      prependHistoryDetailPage(data);
    } catch (err) {
      // eslint-disable-next-line no-console -- 联调：历史详情加载更多失败
      console.error("[mouse/log/history] load more detail failed", err);
      if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
        excalidrawAPI.setToast({
          message: err instanceof Error ? err.message : "加载更早的对话失败",
          closable: true,
        });
      }
    } finally {
      historyDetailLoadingMoreRef.current = false;
      setHistoryDetailLoadingMore(false);
    }
  }, [excalidrawAPI, prependHistoryDetailPage]);

  const scrollChatBodyToTop = useCallback(() => {
    const body = chatBodyRef.current;
    if (body) {
      body.scrollTop = 0;
      savedChatScrollTopRef.current = 0;
      historyDetailLastScrollTopRef.current = 0;
    }
  }, []);

  const scrollChatToEnd = useCallback((behavior: ScrollBehavior = "smooth") => {
    chatScrollEndRef.current?.scrollIntoView({
      block: "end",
      behavior,
    });
  }, []);

  /** 历史会话图片加载（含超时），避免骨架高度未定就滚动 */
  const waitForHistoryChatImages = useCallback(
    (root: HTMLElement, maxMs: number) => {
      const images = Array.from(root.querySelectorAll<HTMLImageElement>("img"));
      const pending = images.filter(
        (img) => !img.complete || img.naturalWidth === 0,
      );
      if (pending.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) {
            return;
          }
          settled = true;
          resolve();
        };
        const timer = window.setTimeout(finish, maxMs);
        let remaining = pending.length;
        const onImageSettled = () => {
          remaining -= 1;
          if (remaining <= 0) {
            window.clearTimeout(timer);
            finish();
          }
        };
        for (const img of pending) {
          img.addEventListener("load", onImageSettled, { once: true });
          img.addEventListener("error", onImageSettled, { once: true });
        }
      });
    },
    [],
  );

  /** 等 React 绘制与聊天区图片就绪后再滚到底（发送回流、出图） */
  const scrollChatToEndAfterUpdate = useCallback(
    async (
      behavior: ScrollBehavior = "smooth",
      options?: { force?: boolean },
    ) => {
      const shouldScroll = () => options?.force || canAutoScrollChat();
      if (!shouldScroll()) {
        return;
      }
      await waitForNextPaint();
      if (!shouldScroll()) {
        return;
      }
      const chatRoot = chatBodyRef.current?.querySelector(
        ".design-assistant__chat",
      );
      if (chatRoot instanceof HTMLElement) {
        await waitForHistoryChatImages(
          chatRoot,
          HISTORY_CHAT_IMAGE_LOAD_TIMEOUT_MS,
        );
      }
      await waitForNextPaint();
      if (!shouldScroll()) {
        return;
      }
      scrollChatToEnd(behavior);
      setNearBottom(true);
    },
    [
      canAutoScrollChat,
      scrollChatToEnd,
      setNearBottom,
      waitForHistoryChatImages,
    ],
  );

  useEffect(() => {
    if (!open || !shouldRender || !panelVisible) {
      return;
    }
    const body = chatBodyRef.current;
    if (!body) {
      return;
    }
    const onScroll = () => {
      persistChatScrollPosition();
      if (historyConversationLoading) {
        return;
      }

      const pagination = historyDetailPaginationRef.current;
      const scrollTop = body.scrollTop;

      if (
        !pagination ||
        historyDetailLoadingMoreRef.current ||
        composerSending ||
        pagination.conversationId !== activeConversationIdRef.current ||
        !historyDetailHasMorePages(pagination)
      ) {
        historyDetailLastScrollTopRef.current = scrollTop;
        return;
      }

      const scrolledUp = scrollTop < historyDetailLastScrollTopRef.current - 2;
      historyDetailLastScrollTopRef.current = scrollTop;

      if (
        scrolledUp &&
        scrollTop <= HISTORY_DETAIL_LOAD_MORE_TOP_THRESHOLD_PX
      ) {
        void loadMoreHistoryDetail();
      }
    };
    body.addEventListener("scroll", onScroll, { passive: true });
    return () => body.removeEventListener("scroll", onScroll);
  }, [
    composerSending,
    historyConversationLoading,
    loadMoreHistoryDetail,
    open,
    panelVisible,
    persistChatScrollPosition,
    shouldRender,
  ]);

  useLayoutEffect(() => {
    if (open) {
      return;
    }
    persistChatScrollPosition();
  }, [open, persistChatScrollPosition]);

  useLayoutEffect(() => {
    if (!open || !shouldRender || !panelVisible) {
      return;
    }
    restoreChatScrollPosition();
    syncNearBottom();

    let cancelled = false;
    void (async () => {
      await waitForNextPaint();
      if (cancelled) {
        return;
      }
      restoreChatScrollPosition();
      syncNearBottom();

      const chatRoot = chatBodyRef.current?.querySelector(
        ".design-assistant__chat",
      );
      if (chatRoot instanceof HTMLElement) {
        await waitForHistoryChatImages(
          chatRoot,
          HISTORY_CHAT_IMAGE_LOAD_TIMEOUT_MS,
        );
      }
      if (cancelled) {
        return;
      }
      restoreChatScrollPosition();
      syncNearBottom();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    open,
    shouldRender,
    panelVisible,
    restoreChatScrollPosition,
    syncNearBottom,
    waitForHistoryChatImages,
  ]);

  useEffect(() => {
    if (historyConversationLoading) {
      historyDetailLastScrollTopRef.current = 0;
      scrollChatBodyToTop();
    }
  }, [historyConversationLoading, scrollChatBodyToTop]);

  useEffect(() => {
    const wasLoading = prevHistoryConversationLoadingRef.current;
    prevHistoryConversationLoadingRef.current = historyConversationLoading;
    if (
      !wasLoading ||
      historyConversationLoading ||
      chatTurnsRef.current.length === 0
    ) {
      return;
    }

    let cancelled = false;

    void (async () => {
      await waitForNextPaint();
      if (cancelled) {
        return;
      }

      const chatRoot = chatBodyRef.current?.querySelector(
        ".design-assistant__chat",
      );
      if (chatRoot instanceof HTMLElement) {
        await waitForHistoryChatImages(
          chatRoot,
          HISTORY_CONVERSATION_IMAGE_LOAD_TIMEOUT_MS,
        );
      }
      if (cancelled) {
        return;
      }

      await waitForNextPaint();
      if (cancelled) {
        return;
      }

      scrollChatToEnd("auto");
      await waitForNextPaint();
      if (cancelled) {
        return;
      }
      syncHistoryDetailScrollTopRef();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    historyConversationLoading,
    scrollChatToEnd,
    syncHistoryDetailScrollTopRef,
    waitForHistoryChatImages,
  ]);

  useEffect(() => {
    if (!isAppV1ApiKeyConfigured()) {
      setMouseLogHistoryListData(null);
      setHistoryConversationLoading(false);
      return;
    }

    const ac = new AbortController();
    let cancelled = false;
    void (async () => {
      try {
        const json = await fetchChatMouseLogHistoryList(
          { page: HISTORY_LIST_PAGE, page_size: HISTORY_MENU_PAGE_SIZE },
          { signal: ac.signal },
        );
        if (cancelled) {
          return;
        }
        if (json.data) {
          setMouseLogHistoryListData(json.data);
          const items = json.data.items ?? [];
          if (items.length === 0) {
            return;
          }
          const conversationId = items[0]!.conversation_id;
          if (!cancelled) {
            setHistoryConversationLoading(true);
          }
          try {
            const detailJson = await fetchChatMouseLogHistoryDetail(
              {
                conversation_id: conversationId,
                page: HISTORY_LIST_PAGE,
                page_size: HISTORY_DETAIL_PAGE_SIZE,
              },
              { signal: ac.signal },
            );
            if (cancelled) {
              return;
            }
            const data = detailJson.data;
            if (data?.items?.length) {
              applyHistoryDetailData(
                data,
                data.conversation_id ?? data.items[0]!.conversation_id,
              );
            }
          } catch (detailErr) {
            if (cancelled || isAbortError(detailErr)) {
              return;
            }
            // eslint-disable-next-line no-console -- 联调：详情请求失败
            console.error("[mouse/log/history] request failed", detailErr);
          } finally {
            if (!cancelled) {
              setHistoryConversationLoading(false);
            }
          }
        }
      } catch (error) {
        if (cancelled || isAbortError(error)) {
          return;
        }
        if (!cancelled) {
          setMouseLogHistoryListData(null);
        }
      }
    })();
    return () => {
      cancelled = true;
      ac.abort();
      setHistoryConversationLoading(false);
    };
  }, [applyHistoryDetailData, historyBootstrapToken]);

  /** 刷新历史列表（新建会话后更新侧栏标题与历史菜单） */
  const refreshMouseLogHistoryList = useCallback(async () => {
    if (!isAppV1ApiKeyConfigured()) {
      return;
    }
    try {
      const json = await fetchChatMouseLogHistoryList({
        page: HISTORY_LIST_PAGE,
        page_size: HISTORY_MENU_PAGE_SIZE,
      });
      if (json.data) {
        setMouseLogHistoryListData(json.data);
      }
    } catch (err) {
      // eslint-disable-next-line no-console -- 联调：列表刷新失败
      console.error("[mouse/log/history/list] refresh failed", err);
    }
  }, []);

  const historyListHasMore = useMemo(() => {
    if (!mouseLogHistoryListData) {
      return false;
    }
    return mouseLogHistoryListData.items.length < mouseLogHistoryListData.total;
  }, [mouseLogHistoryListData]);

  const loadMoreHistoryList = useCallback(async () => {
    if (!isAppV1ApiKeyConfigured()) {
      return;
    }
    if (
      historyListLoadingMoreRef.current ||
      !mouseLogHistoryListData ||
      mouseLogHistoryListData.items.length >= mouseLogHistoryListData.total
    ) {
      return;
    }
    const nextPage = mouseLogHistoryListData.page + 1;
    historyListLoadingMoreRef.current = true;
    setHistoryListLoadingMore(true);
    try {
      const json = await fetchChatMouseLogHistoryList({
        page: nextPage,
        page_size: HISTORY_MENU_PAGE_SIZE,
      });
      const data = json.data;
      if (!data?.items.length) {
        return;
      }
      setMouseLogHistoryListData((prev) => {
        if (!prev) {
          return data;
        }
        const seen = new Set(
          prev.items.map((item) => item.conversation_id || item.id),
        );
        const appended = data.items.filter((item) => {
          const key = item.conversation_id || item.id;
          if (!key || seen.has(key)) {
            return false;
          }
          seen.add(key);
          return true;
        });
        return {
          ...data,
          items: [...prev.items, ...appended],
        };
      });
    } catch (err) {
      // eslint-disable-next-line no-console -- 联调：列表加载更多失败
      console.error("[mouse/log/history/list] load more failed", err);
    } finally {
      historyListLoadingMoreRef.current = false;
      setHistoryListLoadingMore(false);
    }
  }, [mouseLogHistoryListData]);

  useEffect(() => {
    const onApiKeyConfigured = () => {
      if (
        chatTurnsRef.current.length === 0 &&
        !activeConversationIdRef.current
      ) {
        setHistoryBootstrapToken((token) => token + 1);
        return;
      }
      void refreshMouseLogHistoryList();
    };
    window.addEventListener(
      APP_V1_API_KEY_CONFIGURED_EVENT,
      onApiKeyConfigured,
    );
    return () => {
      window.removeEventListener(
        APP_V1_API_KEY_CONFIGURED_EVENT,
        onApiKeyConfigured,
      );
    };
  }, [refreshMouseLogHistoryList]);

  const loadHistoryConversation = useCallback(
    async (conversationId: string) => {
      const cid = conversationId.trim();
      if (!cid || historyConversationLoading || composerSending) {
        return;
      }
      historyDetailLastScrollTopRef.current = 0;
      setHistoryDetailPagination(null);
      setHistoryConversationLoading(true);
      try {
        const detailJson = await fetchChatMouseLogHistoryDetail({
          conversation_id: cid,
          page: HISTORY_LIST_PAGE,
          page_size: HISTORY_DETAIL_PAGE_SIZE,
        });
        const data = detailJson.data;
        if (data?.items?.length) {
          applyHistoryDetailData(
            data,
            data.conversation_id ?? data.items[0]!.conversation_id,
          );
        } else {
          setChatTurns([]);
          setGenerationOptions((prev) => ({ ...prev, conversationId: cid }));
        }
      } catch (err) {
        // eslint-disable-next-line no-console -- 联调：切换会话失败
        console.error("[mouse/log/history] load conversation failed", err);
      } finally {
        setHistoryConversationLoading(false);
      }
    },
    [applyHistoryDetailData, composerSending, historyConversationLoading],
  );

  const historyListItems = useMemo(
    () => mouseLogHistoryListData?.items ?? EMPTY_HISTORY_LIST_ITEMS,
    [mouseLogHistoryListData],
  );

  const activeConversationId = useMemo(
    () => generationOptions.conversationId?.trim() ?? "",
    [generationOptions.conversationId],
  );

  const deleteHistoryConversation = useCallback(
    async (conversationId: string) => {
      const cid = conversationId.trim();
      if (!cid || cid === activeConversationId) {
        return;
      }
      try {
        await deleteChatMouseLogHistory({ conversation_id: cid });
        setMouseLogHistoryListData((prev) => {
          if (!prev) {
            return prev;
          }
          const items = prev.items.filter(
            (item) => item.conversation_id !== cid,
          );
          return {
            ...prev,
            items,
            total: Math.max(0, prev.total - 1),
          };
        });
      } catch (err) {
        // eslint-disable-next-line no-console -- 联调：删除历史会话失败
        console.error("[mouse/log/history/delete] failed", err);
        if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
          excalidrawAPI.setToast({
            message: err instanceof Error ? err.message : "删除历史对话失败",
            closable: true,
          });
        }
      }
    },
    [activeConversationId, excalidrawAPI],
  );

  const isNewConversation = !activeConversationId && chatTurns.length === 0;

  const startNewConversation = useCallback(() => {
    if (isNewConversation || historyConversationLoading || composerSending) {
      return;
    }
    setGenerationOptions((prev) => ({ ...prev, conversationId: "" }));
    setChatTurns([]);
    setHistoryDetailPagination(null);
    historyDetailLastScrollTopRef.current = 0;
    footerRef.current?.setComposerPrompt("");
    scrollChatBodyToTop();
    requestAnimationFrame(() => syncNearBottom());
  }, [
    composerSending,
    historyConversationLoading,
    isNewConversation,
    scrollChatBodyToTop,
    syncNearBottom,
  ]);

  const showNewConversationWelcome =
    isNewConversation && !historyConversationLoading;

  const handleSelectWelcomeCard = useCallback(
    (card: NewConversationWelcomeCard) => {
      footerRef.current?.applyWelcomeCardConfig({
        prompt: card.prompt,
        model: card.model,
        resolution: card.resolution,
        size: card.size,
      });
    },
    [],
  );

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    setShouldRender(true);
    setIsExiting(false);
    setPanelVisible(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setPanelVisible(true));
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  useLayoutEffect(() => {
    if (open || !shouldRender) {
      return;
    }
    setIsExiting(true);
    setPanelVisible(false);
  }, [open, shouldRender]);

  useEffect(() => {
    if (!open || !shouldRender) {
      return;
    }
    const onDocKeyDown = (e: KeyboardEvent) => {
      if (e.key !== KEYS.ESCAPE) {
        return;
      }
      if (footerRef.current?.consumeEscape()) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("keydown", onDocKeyDown, { capture: true });
    return () =>
      document.removeEventListener("keydown", onDocKeyDown, { capture: true });
  }, [open, shouldRender]);

  useEffect(() => {
    if (!isExiting) {
      return;
    }
    const el = panelBoxRef.current;
    const finish = () => {
      setShouldRender(false);
      setIsExiting(false);
    };

    if (!el) {
      finish();
      return;
    }

    const onTransitionEnd = (e: TransitionEvent) => {
      if (e.target !== el || e.propertyName !== "transform") {
        return;
      }
      el.removeEventListener("transitionend", onTransitionEnd);
      finish();
    };

    el.addEventListener("transitionend", onTransitionEnd);
    const t = window.setTimeout(() => {
      el.removeEventListener("transitionend", onTransitionEnd);
      finish();
    }, PANEL_SLIDE_FALLBACK_MS);

    return () => {
      el.removeEventListener("transitionend", onTransitionEnd);
      window.clearTimeout(t);
    };
  }, [isExiting]);

  if (!open && !shouldRender) {
    return null;
  }

  if (!portalRoot) {
    return null;
  }

  return createPortal(
    <div
      ref={panelBoxRef}
      className={clsx(
        "design-assistant",
        panelVisible && !isExiting && "design-assistant--visible",
        isExiting && "design-assistant--exiting",
        animationsDisabledRef.current &&
          "design-assistant--animations-disabled",
      )}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
    >
      <DesignAssistantHeader
        titleId={titleId}
        historyItems={historyListItems}
        activeConversationId={activeConversationId}
        historyConversationLoading={historyConversationLoading}
        composerSending={composerSending}
        isNewConversation={isNewConversation}
        onSelectHistoryConversation={loadHistoryConversation}
        onDeleteHistoryConversation={deleteHistoryConversation}
        historyListHasMore={historyListHasMore}
        historyListLoadingMore={historyListLoadingMore}
        onLoadMoreHistoryList={loadMoreHistoryList}
        onStartNewConversation={startNewConversation}
        onClose={onClose}
      />

      <div className="design-assistant__content">
        {historyConversationLoading ? <DesignAssistantHistoryLoading /> : null}
        <div ref={setChatBodyRef} className="design-assistant__body">
          <div
            className={clsx(
              "design-assistant__chat",
              showNewConversationWelcome &&
                "design-assistant__chat--welcome-layout",
            )}
          >
            {showNewConversationWelcome ? (
              <DesignAssistantNewConversationWelcome
                onSelectCard={handleSelectWelcomeCard}
              />
            ) : null}
            {historyDetailLoadingMore ? (
              <div
                className="design-assistant__history-detail-load-more"
                role="status"
                aria-live="polite"
                aria-label="正在加载更早的对话"
              >
                <span
                  className="design-assistant__history-loading-spinner"
                  aria-hidden
                />
              </div>
            ) : null}
            {chatTurns.map((turn) => (
              <div key={turn.id} className="design-assistant__turn">
                <UserMessageBubble
                  segments={turn.user}
                  placeholderFiles={turn.userPlaceholderFiles}
                  excalidrawAPI={excalidrawAPI}
                />
                <AssistantReplyBlock
                  state={turn.assistant}
                  mediaType={turn.mediaType}
                  imageAspect={turn.imageAspect}
                  excalidrawAPI={excalidrawAPI}
                />
              </div>
            ))}
            <div
              ref={chatScrollEndRef}
              className="design-assistant__chat-anchor"
            />
          </div>
        </div>

        <DesignAssistantFooter
          ref={footerRef}
          panelOpen={open && shouldRender}
          excalidrawAPI={excalidrawAPI}
          generationOptions={generationOptions}
          onGenerationOptionsChange={setGenerationOptions}
          onChatTurnsChange={setChatTurns}
          chatScrollEndRef={chatScrollEndRef}
          onScrollChatAfterUpdate={scrollChatToEndAfterUpdate}
          onIsSendingChange={setComposerSending}
          onRefreshHistoryList={refreshMouseLogHistoryList}
        />
      </div>
    </div>,
    portalRoot,
  );
};
