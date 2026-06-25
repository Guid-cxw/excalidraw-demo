import { KEYS, viewportCoordsToSceneCoords } from "@excalidraw/common";
import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { copyTextToSystemClipboard } from "@excalidraw/excalidraw/clipboard";

import {
  attachInlineImageChipHoverPreview,
  detachInlineImageChipHoverPreview,
  downloadUrlAsFile,
  insertDesignAssistantImageFromApiDataUrlAtScene,
  markdownToHtml,
  showAppToast,
  triggerAnchorDownload,
  truncateFileName,
  tryDownloadDesignAssistantApiDataUrl,
  writeUserMessageSegmentsToClipboard,
} from "../../../lib";
import type {
  AssistantViewState,
  ChatTurn,
  GeneratedOutputType,
  UserMessageSegment,
} from "../../../lib";
import type { ModelPreferenceTab } from "../../../lib/app/hbTemplateDictionaries";
import {
  DownloadImageIcon,
  ModelMetaEyeIcon,
  UserMessageCopyIcon,
} from "../../icons";

import "../DesignAssistantDialog/DesignAssistantDialog.scss";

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

function aspectRatioStyleFromSize(
  size: string | null | undefined,
): React.CSSProperties {
  const normalized = size?.trim() ?? "";
  if (normalized.toLowerCase() === "auto") {
    return { aspectRatio: "3 / 4" };
  }
  const match = /^(\d+)\s*:\s*(\d+)$/.exec(normalized);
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
            variant: "error",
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
  outputType,
  mediaUrl,
  canvasApiDataUrl,
  fileId,
  titleHint,
  imageAspect,
  excalidrawAPI,
}: {
  outputType: GeneratedOutputType;
  mediaUrl: string;
  canvasApiDataUrl?: string;
  fileId?: string;
  titleHint?: string;
  imageAspect: string;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) {
  if (outputType === "markdown") {
    return <AssistantGeneratedMarkdown markdown={mediaUrl} />;
  }

  if (outputType === "video") {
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

function AssistantGeneratedMarkdown({ markdown }: { markdown: string }) {
  const html = useMemo(() => markdownToHtml(markdown), [markdown]);
  const onCopyClick = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        await copyTextToSystemClipboard(markdown);
        showAppToast("Markdown 原文已复制", "success");
      } catch {
        showAppToast("复制失败", "error");
      }
    },
    [markdown],
  );

  return (
    <div className="design-assistant__assistant-markdown">
      <div
        className="design-assistant__assistant-markdown-content"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <button
        type="button"
        className="design-assistant__assistant-markdown-copy-btn"
        aria-label="复制 Markdown 原文"
        title="复制 Markdown 原文"
        onClick={onCopyClick}
      >
        <UserMessageCopyIcon />
      </button>
    </div>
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
            variant: "error",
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
                variant: "error",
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
                  variant: "error",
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
  mediaType,
}: {
  viewPath: string;
  fileName: string;
  mediaType?: "image" | "video";
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    if (mediaType === "video") {
      return;
    }
    attachInlineImageChipHoverPreview(el, viewPath);
    return () => {
      detachInlineImageChipHoverPreview(el);
    };
  }, [mediaType, viewPath]);

  return (
    <span
      ref={ref}
      className="design-assistant__inline-image-chip design-assistant__inline-image-chip--ready"
      contentEditable={false}
      data-da-view-path={viewPath}
      {...(mediaType === "video" ? { "data-da-media-type": "video" } : {})}
    >
      <span className="design-assistant__inline-image-chip__thumb-wrap">
        {mediaType === "video" ? (
          <span
            className="design-assistant__inline-image-chip__video-badge"
            aria-hidden="true"
          >
            ▶
          </span>
        ) : (
          <img
            className="design-assistant__inline-image-chip__thumb"
            src={viewPath}
            alt=""
            draggable={false}
          />
        )}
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

function UserBubbleMdChip({ mdName }: { mdName: string }) {
  return (
    <span
      className="design-assistant__inline-md-chip design-assistant__inline-md-chip--ready"
      contentEditable={false}
    >
      <span className="design-assistant__inline-md-chip__thumb-wrap">
        <span
          className="design-assistant__inline-md-chip__glyph"
          aria-hidden="true"
        >
          MD
        </span>
      </span>
      <span
        className="design-assistant__inline-md-chip__name"
        title={mdName}
      >
        {truncateFileName(mdName)}
      </span>
    </span>
  );
}

function UserMessageBubble({ segments }: { segments: UserMessageSegment[] }) {
  const displaySegments = useMemo(
    () =>
      segments.filter(
        (segment) =>
          (segment.type === "chip" && segment.viewPath.trim().length > 0) ||
          (segment.type === "mdChip" &&
            (segment.mdName.trim().length > 0 ||
              segment.mdTxt.trim().length > 0)) ||
          (segment.type === "text" && segment.text.trim().length > 0),
      ),
    [segments],
  );
  const hasCopyableContent = useMemo(
    () =>
      displaySegments.some(
        (s) =>
          s.type === "chip" ||
          s.type === "mdChip" ||
          (s.type === "text" && s.text.trim()),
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
        showAppToast("已复制，可在输入框粘贴（含参考图）", "success");
      } catch {
        showAppToast("复制失败", "error");
      }
    },
    [displaySegments, hasCopyableContent],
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
              ) : s.type === "mdChip" ? (
                <UserBubbleMdChip key={`md-${s.mdName}-${i}`} mdName={s.mdName} />
              ) : (
                <UserBubbleImageChip
                  key={`${s.viewPath}-${i}`}
                  viewPath={s.viewPath}
                  fileName={s.fileName}
                  mediaType={s.mediaType}
                />
              ),
            )}
          </div>
        </div>
        {hasCopyableContent ? (
          <button
            type="button"
            className="design-assistant__user-copy-btn"
            aria-label="复制"
            title="复制"
            onClick={onCopyClick}
          >
            <UserMessageCopyIcon />
          </button>
        ) : null}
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
        <div className="design-assistant__assistant-body">
          {state.text01 ? (
            <p className="design-assistant__assistant-lead">{state.text01}</p>
          ) : null}
          <div className="design-assistant__assistant-error" role="alert">
            {state.error}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="design-assistant__msg-row design-assistant__msg-row--assistant">
      {state.phase !== "typing" && state.dateLabel ? (
        <div className="design-assistant__assistant-date">
          {state.dateLabel}
        </div>
      ) : null}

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
      ) : (
        <div className="design-assistant__assistant-body">
          {state.text01 ? (
            <p className="design-assistant__assistant-lead">{state.text01}</p>
          ) : null}

          {state.phase === "await_image" ? (
            <div className="design-assistant__assistant-media-block">
              <div
                className="design-assistant__image-skeleton"
                style={ratioStyle}
                aria-hidden
              />
            </div>
          ) : null}

          {state.phase === "complete" ? (
            <div className="design-assistant__assistant-media-block">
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
                outputType={state.outputType}
                mediaUrl={state.imageUrl}
                canvasApiDataUrl={state.apiDataUrl}
                fileId={state.fileId}
                titleHint={state.text02}
                imageAspect={imageAspect}
                excalidrawAPI={excalidrawAPI}
              />
            </div>
          ) : null}

          {state.phase === "complete" && state.text03 ? (
            <p className="design-assistant__assistant-footer">{state.text03}</p>
          ) : null}
        </div>
      )}
    </div>
  );
}

export type DesignAssistantChatTurnRowProps = {
  turn: ChatTurn;
  excalidrawAPI?: ExcalidrawImperativeAPI | null;
  active?: boolean;
  turnRef?: (el: HTMLDivElement | null) => void;
};

export const DesignAssistantChatTurnRow: React.FC<
  DesignAssistantChatTurnRowProps
> = ({ turn, excalidrawAPI = null, active = false, turnRef }) => (
  <div
    ref={turnRef}
    className={clsx(
      "design-assistant__turn",
      active && "design-assistant__turn--active",
    )}
  >
    <UserMessageBubble segments={turn.user} />
    <AssistantReplyBlock
      state={turn.assistant}
      mediaType={turn.mediaType}
      imageAspect={turn.imageAspect}
      excalidrawAPI={excalidrawAPI}
    />
  </div>
);

export type DesignAssistantChatReplayPanelProps = {
  turns: readonly ChatTurn[];
  activeTurnId?: string | null;
  excalidrawAPI?: ExcalidrawImperativeAPI | null;
  className?: string;
  historyReplayClassName?: string;
  bodyClassName?: string;
  emptyMessage?: string;
};

export const DesignAssistantChatReplayPanel: React.FC<
  DesignAssistantChatReplayPanelProps
> = ({
  turns,
  activeTurnId = null,
  excalidrawAPI = null,
  className,
  historyReplayClassName,
  bodyClassName,
  emptyMessage = "暂无对话记录",
}) => {
  const turnRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    if (!activeTurnId) {
      return;
    }
    const turnEl = turnRefs.current.get(activeTurnId);
    turnEl?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeTurnId, turns]);

  return (
    <div className={clsx("excalidraw", className)}>
      <div
        className={clsx(
          "design-assistant__history-replay",
          historyReplayClassName,
        )}
      >
        <div className={clsx("design-assistant__body", bodyClassName)}>
          {turns.length === 0 ? (
            <p className="design-assistant__history-replay__empty">
              {emptyMessage}
            </p>
          ) : (
            <div className="design-assistant__chat">
              {turns.map((turn) => (
                <DesignAssistantChatTurnRow
                  key={turn.id}
                  turn={turn}
                  excalidrawAPI={excalidrawAPI}
                  active={activeTurnId === turn.id}
                  turnRef={(el) => {
                    if (el) {
                      turnRefs.current.set(turn.id, el);
                    } else {
                      turnRefs.current.delete(turn.id);
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
