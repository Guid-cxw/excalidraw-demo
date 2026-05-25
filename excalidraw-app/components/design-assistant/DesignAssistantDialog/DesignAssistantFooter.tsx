import { KEYS } from "@excalidraw/common";
import clsx from "clsx";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  API_V1,
  type ChatPanelGenerationOptions,
  type ChatStreamNewApiResponse,
  type ChatStreamNewRequestBody,
  type ChatStreamWbfhApiResponse,
  type ChatStreamWbfhRequestBody,
  uploadSimpleImage,
  v1JsonRequestHeaders,
} from "../../../api/v1";
import {
  isAppV1ApiKeyConfigured,
  requestOpenAppV1ApiKeyConfig,
} from "../../../utils/appClientUtils";
import {
  insertDesignAssistantGeneratingPlaceholder,
  readImageElementSceneFrame,
  removeDesignAssistantCanvasPlaceholder,
  replaceDesignAssistantCanvasMediaFromStream,
} from "../../../utils/designAssistantCanvasImage";

import {
  ALL_CHAT_MODEL_PREFERENCE_SKILLS,
  CHAT_ASPECT_RATIO_OPTIONS,
  CHAT_DURATION_OPTIONS,
  CHAT_IMAGE_SKILLS,
  CHAT_MODEL_PREFERENCE_SECTIONS,
  CHAT_RESOLUTION_OPTIONS,
  CHAT_VIDEO_PLACEHOLDER_RESOLUTION,
  CHAT_VIDEO_SKILLS,
  generationStreamNoCanvasDataMessage,
  generationStreamNoUrlMessage,
  modelPreferenceKindLabel,
  normalizeGenerationErrorMessage,
  resolveChatApiErrorMessage,
  buildAssistantView,
  buildQuestionWithImagePlaceholders,
  assistantText02ForCanvas,
  composerMaxInlineImageChips,
  type ChatTurn,
  type ModelPreferenceTab,
  type NewStreamPayload,
  type UserMessageSegment,
  type WbfhPayload,
} from "../lib/generationOptions";
import {
  formatDesignAssistantCnDate,
  modelTitleFromGenerationOptions,
} from "../lib/chatFormat";
import {
  AspectRatioShapeIcon,
  AspectRatioToolIcon,
  CubeIcon,
  DurationToolIcon,
  PaperclipIcon,
  ResolutionToolIcon,
  SendIcon,
} from "../shared/DesignAssistantIcons";
import {
  resolveCanvasImageUploadForApi,
  resolveFocusedCanvasComposerImageRef,
} from "../lib/canvasComposerImageRef";
import {
  assertImagePixelAspectRatioWithinLimit,
  notifyImageUploadError,
  notifyImageUploadSuccess,
} from "../../../utils/imagePixelAspectRatio";

import {
  attachInlineImageChipHoverPreview,
  type DesignAssistantFooterAttachment,
  buildGhostCanvasImageChip,
  canInsertComposerInlineImageChip,
  countComposerInlineImageChips,
  listComposerInlineImageChips,
  detachInlineImageChipHoverPreview,
  findComposerGhostImageChip,
  findInlineImageChipAfterCaret,
  findInlineImageChipBeforeCaret,
  deleteTextInComposerSelection,
  findInlineImageChipsIntersectingSelection,
  focusCaretAfterRemovingComposerChip,
  focusCaretInTail,
  composerAttachmentImagePairFromDom,
  getComposerDraftText,
  insertComposerNodeAtSavedRange,
  insertComposerSegmentsAtSavedRange,
  normalizeComposerTextWhenEmpty,
  parseComposerSegmentsFromClipboardData,
  shouldShowComposerPlaceholder,
  removeComposerGhostImageChips,
  removeInlineImagePreview,
  snapshotComposerSegments,
  truncateFileName,
} from "./composerDom";

const COMPOSER_PLACEHOLDER = "请输入你的设计需求";

export type WelcomeCardApplyConfig = Pick<
  ChatPanelGenerationOptions,
  "model" | "resolution" | "size"
> & {
  prompt: string;
};

export type DesignAssistantFooterHandle = {
  consumeEscape: () => boolean;
  /** 将提示词写入底部输入框并聚焦 */
  setComposerPrompt: (text: string) => void;
  /** 欢迎卡片点击：同步提示词与模型/清晰度/画幅配置 */
  applyWelcomeCardConfig: (config: WelcomeCardApplyConfig) => void;
};

export type DesignAssistantFooterProps = {
  panelOpen: boolean;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  generationOptions: ChatPanelGenerationOptions;
  onGenerationOptionsChange: React.Dispatch<
    React.SetStateAction<ChatPanelGenerationOptions>
  >;
  onChatTurnsChange: React.Dispatch<React.SetStateAction<ChatTurn[]>>;
  chatScrollEndRef: React.RefObject<HTMLDivElement | null>;
  /** 聊天内容更新后滚到底（等待绘制与图片加载） */
  onScrollChatAfterUpdate?: (
    behavior?: ScrollBehavior,
    options?: { force?: boolean },
  ) => void | Promise<void>;
  /** 发送态变化时通知父级（用于禁用历史会话切换等） */
  onIsSendingChange?: (isSending: boolean) => void;
  /** `stream/new` 入参无会话 id 时，成功后刷新历史列表 */
  onRefreshHistoryList?: () => void | Promise<void>;
};

export const DesignAssistantFooter = forwardRef<
  DesignAssistantFooterHandle,
  DesignAssistantFooterProps
>(
  (
    {
      panelOpen,
      excalidrawAPI,
      generationOptions,
      onGenerationOptionsChange,
      onChatTurnsChange,
      chatScrollEndRef,
      onScrollChatAfterUpdate,
      onIsSendingChange,
      onRefreshHistoryList,
    },
    ref,
  ) => {
    const [draft, setDraft] = useState("");
    const [composerTextEmpty, setComposerTextEmpty] = useState(true);
    const [composerChipCount, setComposerChipCount] = useState(0);
    const [isSending, setIsSending] = useState(false);

    useEffect(() => {
      onIsSendingChange?.(isSending);
    }, [isSending, onIsSendingChange]);

    useEffect(
      () => () => {
        onIsSendingChange?.(false);
      },
      [onIsSendingChange],
    );
    const [composerSession, setComposerSession] = useState(0);
    const composerRef = useRef<HTMLDivElement | null>(null);
    const savedComposerRangeRef = useRef<Range | null>(null);
    const [composerLoadingAttachmentCount, setComposerLoadingAttachmentCount] =
      useState(0);
    const aspectMenuId = useId();
    const aspectPopoverTitleId = useId();
    const resolutionMenuId = useId();
    const resolutionPopoverTitleId = useId();
    const skillMenuId = useId();
    const skillPopoverTitleId = useId();

    const [aspectMenuOpen, setAspectMenuOpen] = useState(false);
    const [resolutionMenuOpen, setResolutionMenuOpen] = useState(false);
    const [skillMenuOpen, setSkillMenuOpen] = useState(false);
    const [skillPrefType, setSkillPrefType] =
      useState<ModelPreferenceTab>("image");

    const aspectWrapRef = useRef<HTMLDivElement | null>(null);
    const resolutionWrapRef = useRef<HTMLDivElement | null>(null);
    const skillWrapRef = useRef<HTMLDivElement | null>(null);
    const attachmentFileInputRef = useRef<HTMLInputElement | null>(null);
    const solidifyCanvasGhostInFlightRef = useRef(false);
    /** 用户用退格等删掉画布虚化/固化胶囊后，在同一次选中内不再自动插回 */
    const dismissedCanvasComposerElementIdsRef = useRef<Set<string>>(new Set());
    const lastCanvasComposerSelectionIdRef = useRef<string | null>(null);
    const aspectMenuOpenRef = useRef(false);
    const resolutionMenuOpenRef = useRef(false);
    const skillMenuOpenRef = useRef(false);

    useEffect(() => {
      aspectMenuOpenRef.current = aspectMenuOpen;
    }, [aspectMenuOpen]);

    useEffect(() => {
      resolutionMenuOpenRef.current = resolutionMenuOpen;
    }, [resolutionMenuOpen]);

    useEffect(() => {
      skillMenuOpenRef.current = skillMenuOpen;
    }, [skillMenuOpen]);

    useEffect(() => {
      if (!panelOpen) {
        setAspectMenuOpen(false);
        setResolutionMenuOpen(false);
        setSkillMenuOpen(false);
      }
    }, [panelOpen]);

    useEffect(() => {
      if (!aspectMenuOpen && !resolutionMenuOpen && !skillMenuOpen) {
        return;
      }
      const onPointerDown = (e: PointerEvent) => {
        const target = e.target as Node;
        const aspectNode = aspectWrapRef.current;
        const resolutionNode = resolutionWrapRef.current;
        const skillNode = skillWrapRef.current;
        if (aspectMenuOpen && aspectNode && !aspectNode.contains(target)) {
          setAspectMenuOpen(false);
        }
        if (
          resolutionMenuOpen &&
          resolutionNode &&
          !resolutionNode.contains(target)
        ) {
          setResolutionMenuOpen(false);
        }
        if (skillMenuOpen && skillNode && !skillNode.contains(target)) {
          setSkillMenuOpen(false);
        }
      };
      document.addEventListener("pointerdown", onPointerDown, {
        capture: true,
      });
      return () =>
        document.removeEventListener("pointerdown", onPointerDown, {
          capture: true,
        });
    }, [aspectMenuOpen, resolutionMenuOpen, skillMenuOpen]);

    const activeSkillTitle = modelTitleFromGenerationOptions(
      generationOptions.model,
    );

    const hasModelSkillValue = ALL_CHAT_MODEL_PREFERENCE_SKILLS.some(
      (skill) => skill.value === generationOptions.model,
    );

    const activeSkillKindLabel = modelPreferenceKindLabel(
      generationOptions.model,
    );

    const skillPrefSkills = useMemo(
      () => (skillPrefType === "video" ? CHAT_VIDEO_SKILLS : CHAT_IMAGE_SKILLS),
      [skillPrefType],
    );

    useEffect(() => {
      if (!skillMenuOpen) {
        return;
      }
      setSkillPrefType(generationOptions.type);
    }, [skillMenuOpen, generationOptions.type]);

    const activeAspectLabel =
      CHAT_ASPECT_RATIO_OPTIONS.find(
        (option) => option.value === generationOptions.size,
      )?.label ?? generationOptions.size;

    const hasAspectValue = CHAT_ASPECT_RATIO_OPTIONS.some(
      (option) => option.value === generationOptions.size,
    );

    const activeResolutionLabel =
      CHAT_RESOLUTION_OPTIONS.find(
        (option) => option.value === generationOptions.resolution,
      )?.label ?? generationOptions.resolution;

    const hasResolutionValue = CHAT_RESOLUTION_OPTIONS.some(
      (option) => option.value === generationOptions.resolution,
    );

    const isVideoModel = generationOptions.type === "video";
    const maxComposerChips = composerMaxInlineImageChips(
      generationOptions.type,
    );

    const activeDurationLabel =
      CHAT_DURATION_OPTIONS.find(
        (option) => option.value === generationOptions.time,
      )?.label ?? `${generationOptions.time}秒`;

    const hasDurationValue = CHAT_DURATION_OPTIONS.some(
      (option) => option.value === generationOptions.time,
    );

    useEffect(() => {
      setResolutionMenuOpen(false);
    }, [isVideoModel]);

    const canSend =
      draft.trim().length > 0 && composerLoadingAttachmentCount === 0;

    const composerAtChipLimit = composerChipCount >= maxComposerChips;

    const syncDraftFromComposer = useCallback(() => {
      const el = composerRef.current;
      if (!el) {
        return;
      }
      normalizeComposerTextWhenEmpty(el, savedComposerRangeRef);
      setDraft(getComposerDraftText(el));
      setComposerTextEmpty(shouldShowComposerPlaceholder(el));
      setComposerChipCount(countComposerInlineImageChips(el));
    }, []);

    const setComposerPrompt = useCallback((text: string) => {
      const composer = composerRef.current;
      if (!composer) {
        return;
      }
      const prompt = text.trim();
      composer.replaceChildren();
      if (prompt) {
        composer.appendChild(document.createTextNode(prompt));
      }
      const tail = document.createElement("span");
      tail.className = "design-assistant__composer-caret-tail";
      tail.appendChild(document.createTextNode("\u200b"));
      composer.appendChild(tail);
      setDraft(prompt);
      setComposerTextEmpty(shouldShowComposerPlaceholder(composer));
      composer.focus({ preventScroll: true });
      focusCaretInTail(tail, savedComposerRangeRef);
    }, []);

    const applyWelcomeCardConfig = useCallback(
      (config: WelcomeCardApplyConfig) => {
        onGenerationOptionsChange((prev) => ({
          ...prev,
          model: config.model,
          type: "image",
          resolution: config.resolution,
          size: config.size,
        }));
        setComposerPrompt(config.prompt);
      },
      [onGenerationOptionsChange, setComposerPrompt],
    );

    useImperativeHandle(
      ref,
      () => ({
        consumeEscape: () => {
          if (aspectMenuOpenRef.current) {
            setAspectMenuOpen(false);
            return true;
          }
          if (resolutionMenuOpenRef.current) {
            setResolutionMenuOpen(false);
            return true;
          }
          if (skillMenuOpenRef.current) {
            setSkillMenuOpen(false);
            return true;
          }
          return false;
        },
        setComposerPrompt,
        applyWelcomeCardConfig,
      }),
      [applyWelcomeCardConfig, setComposerPrompt],
    );

    useEffect(() => {
      savedComposerRangeRef.current = null;
      setComposerLoadingAttachmentCount(0);
      dismissedCanvasComposerElementIdsRef.current.clear();
      lastCanvasComposerSelectionIdRef.current = null;
      setDraft("");
      setComposerTextEmpty(true);
      setComposerChipCount(0);
    }, [composerSession]);

    useEffect(() => {
      if (!panelOpen) {
        return;
      }
      const onSelectionChange = () => {
        const composer = composerRef.current;
        if (!composer) {
          return;
        }
        const sel = window.getSelection();
        if (!sel?.rangeCount) {
          return;
        }
        const r = sel.getRangeAt(0);
        if (composer.contains(r.commonAncestorContainer)) {
          savedComposerRangeRef.current = r.cloneRange();
        }
      };
      document.addEventListener("selectionchange", onSelectionChange);
      return () =>
        document.removeEventListener("selectionchange", onSelectionChange);
    }, [panelOpen, composerSession]);

    const composerAttachment = useMemo<DesignAssistantFooterAttachment>(
      () => ({
        insertLoadingChip: (fileName: string) => {
          const composer = composerRef.current;
          if (!composer) {
            return null;
          }
          if (!canInsertComposerInlineImageChip(composer, maxComposerChips)) {
            return null;
          }

          removeComposerGhostImageChips(composer);

          const chip = document.createElement("span");
          chip.className =
            "design-assistant__inline-image-chip design-assistant__inline-image-chip--loading";
          chip.contentEditable = "false";
          chip.setAttribute("data-da-inline-image", "1");

          const spinner = document.createElement("span");
          spinner.className = "design-assistant__inline-image-chip__spinner";
          spinner.setAttribute("aria-hidden", "true");

          const label = document.createElement("span");
          label.className = "design-assistant__inline-image-chip__name";
          label.textContent = truncateFileName(fileName);
          label.title = fileName;

          chip.append(spinner, label);

          const tail = insertComposerNodeAtSavedRange(
            composer,
            savedComposerRangeRef,
            chip,
          );
          if (!tail) {
            syncDraftFromComposer();
            return null;
          }

          syncDraftFromComposer();
          setComposerLoadingAttachmentCount((n) => n + 1);
          return chip;
        },

        replaceWithUploadedImage: (
          chipEl: HTMLElement,
          viewPath: string,
          fileName: string,
          fileId?: string,
        ) => {
          const composer = composerRef.current;
          if (!composer || !composer.contains(chipEl)) {
            return;
          }

          if (
            chipEl.classList.contains(
              "design-assistant__inline-image-chip--loading",
            )
          ) {
            setComposerLoadingAttachmentCount((n) => Math.max(0, n - 1));
          }

          chipEl.classList.remove(
            "design-assistant__inline-image-chip--loading",
            "design-assistant__inline-image-chip--ghost",
          );
          chipEl.replaceChildren();
          chipEl.setAttribute("data-da-view-path", viewPath);
          if (fileId?.trim()) {
            chipEl.setAttribute("data-da-file-id", fileId.trim());
          } else {
            chipEl.removeAttribute("data-da-file-id");
          }

          const thumbWrap = document.createElement("span");
          thumbWrap.className =
            "design-assistant__inline-image-chip__thumb-wrap";

          const img = document.createElement("img");
          img.className = "design-assistant__inline-image-chip__thumb";
          img.alt = "";
          img.draggable = false;
          img.src = viewPath;

          thumbWrap.appendChild(img);

          const nameEl = document.createElement("span");
          nameEl.className = "design-assistant__inline-image-chip__name";
          nameEl.textContent = truncateFileName(fileName);
          nameEl.title = fileName;

          chipEl.append(thumbWrap, nameEl);

          attachInlineImageChipHoverPreview(chipEl, viewPath);

          let tail = chipEl.nextElementSibling as HTMLElement | null;
          if (
            !tail?.classList.contains("design-assistant__composer-caret-tail")
          ) {
            tail = document.createElement("span");
            tail.className = "design-assistant__composer-caret-tail";
            tail.appendChild(document.createTextNode("\u200b"));
            chipEl.after(tail);
          }

          composer.focus({ preventScroll: true });
          if (tail) {
            focusCaretInTail(tail, savedComposerRangeRef);
          }
          syncDraftFromComposer();
        },

        removeChip: (chipEl: HTMLElement) => {
          detachInlineImageChipHoverPreview(chipEl);
          const canvasElementId =
            chipEl.getAttribute("data-da-canvas-element-id")?.trim() ??
            chipEl.dataset.daCanvasElementId?.trim() ??
            "";
          if (canvasElementId) {
            dismissedCanvasComposerElementIdsRef.current.add(canvasElementId);
          }
          if (
            chipEl.classList.contains(
              "design-assistant__inline-image-chip--loading",
            )
          ) {
            setComposerLoadingAttachmentCount((n) => Math.max(0, n - 1));
          }
          const viewPath =
            chipEl.getAttribute("data-da-view-path")?.trim() ??
            chipEl.dataset.daViewPath?.trim() ??
            "";
          if (viewPath) {
            onGenerationOptionsChange((prev) => {
              const idx = prev.image.indexOf(viewPath);
              if (idx === -1) {
                return prev;
              }
              const nextImage = [...prev.image];
              nextImage.splice(idx, 1);
              const nextFileIds = [...prev.user_upload_file_ids];
              if (idx < nextFileIds.length) {
                nextFileIds.splice(idx, 1);
              }
              return {
                ...prev,
                image: nextImage,
                user_upload_file_ids: nextFileIds,
              };
            });
          }
          if (!chipEl.isConnected) {
            syncDraftFromComposer();
            return;
          }
          const composer = composerRef.current;
          const insertAfter = chipEl.previousSibling;
          const tail = chipEl.nextElementSibling;
          chipEl.remove();
          if (
            tail?.isConnected &&
            tail.classList.contains("design-assistant__composer-caret-tail") &&
            tail.textContent === "\u200b"
          ) {
            tail.remove();
          }
          if (composer) {
            focusCaretAfterRemovingComposerChip(
              composer,
              savedComposerRangeRef,
              insertAfter,
            );
          }
          syncDraftFromComposer();
        },
      }),
      [maxComposerChips, onGenerationOptionsChange, syncDraftFromComposer],
    );

    const trimComposerInlineChipsToMax = useCallback(
      (maxChips: number) => {
        const composer = composerRef.current;
        if (!composer) {
          return;
        }
        const chips = listComposerInlineImageChips(composer);
        for (let i = maxChips; i < chips.length; i++) {
          composerAttachment.removeChip(chips[i]);
        }
      },
      [composerAttachment],
    );

    useEffect(() => {
      if (generationOptions.type !== "video") {
        return;
      }
      trimComposerInlineChipsToMax(composerMaxInlineImageChips("video"));
    }, [generationOptions.type, trimComposerInlineChipsToMax]);

    const appendSolidifiedViewPath = useCallback(
      (viewPath: string, fileId?: string) => {
        const vp = viewPath.trim();
        if (!vp) {
          return;
        }
        onGenerationOptionsChange((prev) => {
          const idx = prev.image.indexOf(vp);
          if (idx !== -1) {
            return prev;
          }
          const fid = fileId?.trim() ?? "";
          return {
            ...prev,
            image: [...prev.image, vp],
            user_upload_file_ids: [...prev.user_upload_file_ids, fid],
          };
        });
      },
      [onGenerationOptionsChange],
    );

    const notifyAttachmentUploadError = useCallback(
      (err: unknown) => notifyImageUploadError(excalidrawAPI, err),
      [excalidrawAPI],
    );

    const notifyAttachmentUploadSuccess = useCallback(() => {
      notifyImageUploadSuccess(excalidrawAPI);
    }, [excalidrawAPI]);

    const uploadAttachmentImage = useCallback(async (file: File) => {
      await assertImagePixelAspectRatioWithinLimit(file);
      return uploadSimpleImage(file);
    }, []);

    const solidifyCanvasGhostChips = useCallback(async () => {
      const composer = composerRef.current;
      if (!composer || solidifyCanvasGhostInFlightRef.current) {
        return;
      }
      const ghosts = Array.from(
        composer.querySelectorAll<HTMLElement>(
          ".design-assistant__inline-image-chip--ghost",
        ),
      );
      if (ghosts.length === 0) {
        return;
      }

      solidifyCanvasGhostInFlightRef.current = true;
      try {
        for (const ghost of ghosts) {
          if (!composer.contains(ghost)) {
            continue;
          }
          const elementId =
            ghost.getAttribute("data-da-canvas-element-id")?.trim() ??
            ghost.dataset.daCanvasElementId?.trim() ??
            "";
          const nameEl = ghost.querySelector(
            ".design-assistant__inline-image-chip__name",
          );
          const fileName =
            nameEl?.getAttribute("title")?.trim() ||
            nameEl?.textContent?.trim() ||
            "画布图片";

          let viewPath =
            ghost.getAttribute("data-da-view-path")?.trim() ??
            ghost.dataset.daViewPath?.trim() ??
            "";
          let fileId =
            ghost.getAttribute("data-da-file-id")?.trim() ??
            ghost.dataset.daFileId?.trim() ??
            "";

          if (
            !viewPath &&
            elementId &&
            excalidrawAPI &&
            !excalidrawAPI.isDestroyed
          ) {
            ghost.classList.add("design-assistant__inline-image-chip--loading");
            ghost.classList.remove(
              "design-assistant__inline-image-chip--ghost",
            );
            ghost.replaceChildren();
            const spinner = document.createElement("span");
            spinner.className = "design-assistant__inline-image-chip__spinner";
            spinner.setAttribute("aria-hidden", "true");
            const label = document.createElement("span");
            label.className = "design-assistant__inline-image-chip__name";
            label.textContent = truncateFileName(fileName);
            label.title = fileName;
            ghost.append(spinner, label);
            setComposerLoadingAttachmentCount((n) => n + 1);

            try {
              const resolved = await resolveCanvasImageUploadForApi(
                excalidrawAPI,
                elementId,
              );
              viewPath = resolved?.viewPath.trim() ?? "";
              fileId = resolved?.fileId.trim() ?? "";
            } catch {
              composerAttachment.removeChip(ghost);
              continue;
            }
          }

          if (!viewPath) {
            ghost.remove();
            syncDraftFromComposer();
            continue;
          }

          if (elementId) {
            ghost.setAttribute("data-da-canvas-element-id", elementId);
          }

          composerAttachment.replaceWithUploadedImage(
            ghost,
            viewPath,
            fileName,
            fileId || undefined,
          );
          appendSolidifiedViewPath(viewPath, fileId || undefined);
        }
      } finally {
        solidifyCanvasGhostInFlightRef.current = false;
      }
    }, [
      appendSolidifiedViewPath,
      composerAttachment,
      excalidrawAPI,
      syncDraftFromComposer,
    ]);

    const syncCanvasGhostChip = useCallback(() => {
      const composer = composerRef.current;
      if (!panelOpen || !composer) {
        return;
      }

      const canvasRef = resolveFocusedCanvasComposerImageRef(excalidrawAPI);
      if (!canvasRef) {
        if (lastCanvasComposerSelectionIdRef.current) {
          dismissedCanvasComposerElementIdsRef.current.delete(
            lastCanvasComposerSelectionIdRef.current,
          );
          lastCanvasComposerSelectionIdRef.current = null;
        }
        removeComposerGhostImageChips(composer);
        syncDraftFromComposer();
        return;
      }

      if (lastCanvasComposerSelectionIdRef.current !== canvasRef.elementId) {
        lastCanvasComposerSelectionIdRef.current = canvasRef.elementId;
      }

      if (
        dismissedCanvasComposerElementIdsRef.current.has(canvasRef.elementId)
      ) {
        removeComposerGhostImageChips(composer);
        syncDraftFromComposer();
        return;
      }

      const solidForElement = composer.querySelector<HTMLElement>(
        `.design-assistant__inline-image-chip--ready[data-da-canvas-element-id="${canvasRef.elementId}"]`,
      );
      if (solidForElement) {
        removeComposerGhostImageChips(composer);
        syncDraftFromComposer();
        return;
      }

      const composerFocused = document.activeElement === composer;
      if (composerFocused) {
        void solidifyCanvasGhostChips();
        syncDraftFromComposer();
        return;
      }

      const existing = findComposerGhostImageChip(
        composer,
        canvasRef.elementId,
      );
      if (existing) {
        syncDraftFromComposer();
        return;
      }

      if (!canInsertComposerInlineImageChip(composer, maxComposerChips)) {
        syncDraftFromComposer();
        return;
      }

      removeComposerGhostImageChips(composer);

      const chip = buildGhostCanvasImageChip({
        elementId: canvasRef.elementId,
        previewSrc: canvasRef.previewSrc,
        fileName: canvasRef.fileName,
        viewPath: canvasRef.viewPath,
        fileId: canvasRef.fileId,
      });
      insertComposerNodeAtSavedRange(composer, savedComposerRangeRef, chip, {
        deleteRangeContents: false,
        focusComposer: false,
      });
      syncDraftFromComposer();
    }, [
      excalidrawAPI,
      maxComposerChips,
      panelOpen,
      solidifyCanvasGhostChips,
      syncDraftFromComposer,
    ]);

    useEffect(() => {
      if (!panelOpen || !excalidrawAPI || excalidrawAPI.isDestroyed) {
        return;
      }
      syncCanvasGhostChip();
      const unsubChange = excalidrawAPI.onChange(() => {
        syncCanvasGhostChip();
      });
      return () => {
        unsubChange();
      };
    }, [excalidrawAPI, panelOpen, syncCanvasGhostChip, composerSession]);

    const onAttachmentFilesSelected = useCallback(
      async (e: React.ChangeEvent<HTMLInputElement>) => {
        const input = e.target;
        const files = Array.from(input.files ?? []).filter((f) =>
          f.type.startsWith("image/"),
        );
        input.value = "";
        if (files.length === 0) {
          return;
        }

        const bridge = composerAttachment;
        if (bridge) {
          let uploadedCount = 0;
          for (const file of files) {
            const composer = composerRef.current;
            if (
              !composer ||
              !canInsertComposerInlineImageChip(composer, maxComposerChips)
            ) {
              break;
            }
            const chip = bridge.insertLoadingChip(file.name);
            if (!chip) {
              break;
            }
            try {
              const uploaded = await uploadAttachmentImage(file);
              const viewPath = uploaded.viewPath;
              const fid = uploaded.fileId.trim();
              bridge.replaceWithUploadedImage(
                chip,
                viewPath,
                file.name,
                uploaded.fileId,
              );
              onGenerationOptionsChange((prev) => ({
                ...prev,
                image: [...prev.image, viewPath],
                user_upload_file_ids: [...prev.user_upload_file_ids, fid],
              }));
              uploadedCount += 1;
            } catch (err) {
              notifyAttachmentUploadError(err);
              bridge.removeChip(chip);
            }
          }
          if (uploadedCount > 0) {
            notifyAttachmentUploadSuccess();
          }
          return;
        }

        try {
          const viewPaths: string[] = [];
          const fileIds: string[] = [];
          for (const file of files) {
            const uploaded = await uploadAttachmentImage(file);
            viewPaths.push(uploaded.viewPath);
            fileIds.push(uploaded.fileId.trim());
          }
          onGenerationOptionsChange((prev) => ({
            ...prev,
            image: [...prev.image, ...viewPaths],
            user_upload_file_ids: [...prev.user_upload_file_ids, ...fileIds],
          }));
          notifyAttachmentUploadSuccess();
        } catch (err) {
          notifyAttachmentUploadError(err);
        }
      },
      [
        composerAttachment,
        maxComposerChips,
        notifyAttachmentUploadError,
        notifyAttachmentUploadSuccess,
        onGenerationOptionsChange,
        uploadAttachmentImage,
      ],
    );

    const handleComposerPaste = useCallback(
      async (e: React.ClipboardEvent<HTMLDivElement>) => {
        const dt = e.clipboardData;
        if (!dt) {
          return;
        }

        const composer = composerRef.current;
        const pastedSegments = parseComposerSegmentsFromClipboardData(dt);
        if (pastedSegments?.length && composer) {
          e.preventDefault();
          const inserted = insertComposerSegmentsAtSavedRange(
            composer,
            pastedSegments,
            savedComposerRangeRef,
            maxComposerChips,
          );
          if (inserted) {
            for (const seg of pastedSegments) {
              if (seg.type === "chip") {
                appendSolidifiedViewPath(seg.viewPath, seg.fileId);
              }
            }
            syncDraftFromComposer();
          }
          return;
        }

        const imageFiles: File[] = [];
        if (dt.items?.length) {
          for (let i = 0; i < dt.items.length; i++) {
            const item = dt.items[i];
            if (item.kind !== "file") {
              continue;
            }
            const file = item.getAsFile();
            if (file?.type.startsWith("image/")) {
              imageFiles.push(file);
            }
          }
        }
        if (imageFiles.length === 0 && dt.files?.length) {
          for (let i = 0; i < dt.files.length; i++) {
            const f = dt.files[i];
            if (f.type.startsWith("image/")) {
              imageFiles.push(f);
            }
          }
        }

        if (imageFiles.length === 0) {
          e.preventDefault();
          const text = dt.getData("text/plain");
          document.execCommand("insertText", false, text);
          return;
        }

        e.preventDefault();
        const bridge = composerAttachment;
        let uploadedCount = 0;
        for (const file of imageFiles) {
          const composer = composerRef.current;
          if (
            !composer ||
            !canInsertComposerInlineImageChip(composer, maxComposerChips)
          ) {
            break;
          }
          let chip: HTMLElement | null = null;
          try {
            chip = bridge.insertLoadingChip(file.name);
            if (!chip) {
              break;
            }
            const uploaded = await uploadAttachmentImage(file);
            if (composerRef.current?.contains(chip)) {
              bridge.replaceWithUploadedImage(
                chip,
                uploaded.viewPath,
                file.name,
                uploaded.fileId,
              );
            }
            onGenerationOptionsChange((prev) => ({
              ...prev,
              image: [...prev.image, uploaded.viewPath],
              user_upload_file_ids: [
                ...prev.user_upload_file_ids,
                uploaded.fileId.trim(),
              ],
            }));
            uploadedCount += 1;
          } catch (err) {
            notifyAttachmentUploadError(err);
            if (chip) {
              bridge.removeChip(chip);
            }
          }
        }
        if (uploadedCount > 0) {
          notifyAttachmentUploadSuccess();
        }
      },
      [
        appendSolidifiedViewPath,
        composerAttachment,
        maxComposerChips,
        notifyAttachmentUploadError,
        notifyAttachmentUploadSuccess,
        onGenerationOptionsChange,
        syncDraftFromComposer,
        uploadAttachmentImage,
      ],
    );
    const handleSend = useCallback(async () => {
      if (isSending) {
        return;
      }

      const composer = composerRef.current;
      if (
        composer?.querySelector(".design-assistant__inline-image-chip--loading")
      ) {
        return;
      }

      if (composer) {
        await solidifyCanvasGhostChips();
      }
      if (
        composer?.querySelector(".design-assistant__inline-image-chip--loading")
      ) {
        return;
      }

      const snapped = composer ? snapshotComposerSegments(composer) : [];
      const textFromSegments = snapped
        .filter((s): s is { type: "text"; text: string } => s.type === "text")
        .map((s) => s.text)
        .join("")
        .trim();
      const draftTrim = draft.trim();
      const userSegments: UserMessageSegment[] =
        snapped.length > 0
          ? snapped
          : [{ type: "text", text: textFromSegments || draftTrim }];

      const apiQuestion =
        buildQuestionWithImagePlaceholders(userSegments).trim();
      const composerRefs = composer
        ? composerAttachmentImagePairFromDom(composer)
        : {
            image: generationOptions.image,
            user_upload_file_ids: generationOptions.user_upload_file_ids,
          };
      const hasToolbarRefs = composerRefs.image.length > 0;
      if (!apiQuestion && !hasToolbarRefs) {
        return;
      }

      if (!isAppV1ApiKeyConfigured()) {
        requestOpenAppV1ApiKeyConfig();
        return;
      }

      const turnId = crypto.randomUUID();
      const imageAspectAtSend = generationOptions.size;
      const imageResolutionAtSend = generationOptions.resolution;
      const modelAtSend = generationOptions.model;
      const mediaTypeAtSend = generationOptions.type;
      const conversationIdAtSend =
        generationOptions.conversationId?.trim() ?? "";

      setIsSending(true);
      onChatTurnsChange((prev) => [
        ...prev,
        {
          id: turnId,
          user: userSegments,
          assistant: { phase: "typing" },
          mediaType: mediaTypeAtSend,
          imageAspect: imageAspectAtSend,
        },
      ]);

      const scrollChatToEnd = () => {
        if (onScrollChatAfterUpdate) {
          void onScrollChatAfterUpdate("smooth");
          return;
        }
        queueMicrotask(() => {
          chatScrollEndRef.current?.scrollIntoView({
            block: "end",
            behavior: "smooth",
          });
        });
      };
      scrollChatToEnd();

      const newBody: ChatStreamNewRequestBody = {
        question: apiQuestion,
        ...generationOptions,
        image: composerRefs.image,
        user_upload_file_ids: composerRefs.user_upload_file_ids,
      };

      flushSync(() => {
        setDraft("");
        setComposerSession((n) => n + 1);
      });

      const placeholderResolutionAtSend =
        mediaTypeAtSend === "video"
          ? CHAT_VIDEO_PLACEHOLDER_RESOLUTION
          : imageResolutionAtSend;

      const canvasPlaceholderId = !excalidrawAPI
        ? null
        : await insertDesignAssistantGeneratingPlaceholder(
            excalidrawAPI,
            imageAspectAtSend,
            placeholderResolutionAtSend,
          );

      const removeCanvasPlaceholder = () => {
        if (canvasImageReady) {
          return;
        }
        if (canvasPlaceholderId && excalidrawAPI) {
          removeDesignAssistantCanvasPlaceholder(
            excalidrawAPI,
            canvasPlaceholderId,
          );
        }
      };

      let canvasImageReady = false;
      let wbfhPayload: WbfhPayload | null = null;
      let newStreamPayload: NewStreamPayload | null = null;
      let wbfhSentOk = false;
      let newSentOk = false;
      let mouseLogIdForWriting: string | undefined;
      let wbfhDataForWritingLog: ChatStreamWbfhApiResponse["data"] | undefined;

      const flushAssistant = () => {
        onChatTurnsChange((prev) =>
          prev.map((turn) =>
            turn.id === turnId
              ? {
                  ...turn,
                  assistant: buildAssistantView(wbfhPayload, newStreamPayload),
                }
              : turn,
          ),
        );
        scrollChatToEnd();
      };

      try {
        await Promise.all([
          (async () => {
            try {
              const wbfhBody: ChatStreamWbfhRequestBody = {
                question: apiQuestion,
              };
              const wbfhRes = await fetch(API_V1.CHAT_STREAM_WBFH, {
                method: "POST",
                headers: v1JsonRequestHeaders(),
                body: JSON.stringify(wbfhBody),
              });
              const wbfhResponseJson =
                (await wbfhRes.json()) as ChatStreamWbfhApiResponse;
              wbfhSentOk = wbfhRes.ok && wbfhResponseJson.success === true;
              if (!wbfhRes.ok || wbfhResponseJson.success !== true) {
                wbfhPayload = {
                  ok: false,
                  message: resolveChatApiErrorMessage(wbfhResponseJson.message),
                };
                flushAssistant();
                removeCanvasPlaceholder();
                return;
              }
              if (!wbfhResponseJson.data) {
                wbfhPayload = {
                  ok: false,
                  message: resolveChatApiErrorMessage(wbfhResponseJson.message),
                };
                flushAssistant();
                removeCanvasPlaceholder();
                return;
              }
              const wbfhResponseData = wbfhResponseJson.data;
              wbfhDataForWritingLog = wbfhResponseData;
              wbfhPayload = {
                ok: true,
                dateLabel: formatDesignAssistantCnDate(),
                text01: wbfhResponseData.text01,
                text02: wbfhResponseData.text02,
                text03: wbfhResponseData.text03,
              };
              flushAssistant();
            } catch {
              wbfhPayload = {
                ok: false,
                message: resolveChatApiErrorMessage(null),
              };
              flushAssistant();
              removeCanvasPlaceholder();
            }
          })(),
          (async () => {
            try {
              const newRes = await fetch(API_V1.CHAT_STREAM_NEW, {
                method: "POST",
                headers: v1JsonRequestHeaders(),
                body: JSON.stringify(newBody),
              });
              const newStreamResponseJson =
                (await newRes.json()) as ChatStreamNewApiResponse;
              newSentOk = newRes.ok && newStreamResponseJson.success === true;

              if (
                !newRes.ok ||
                newStreamResponseJson.success !== true ||
                !newStreamResponseJson.data
              ) {
                newStreamPayload = {
                  ok: false,
                  message: resolveChatApiErrorMessage(
                    newStreamResponseJson.message,
                  ),
                };
                flushAssistant();
                removeCanvasPlaceholder();
                return;
              }

              const newStreamResponseData = newStreamResponseJson.data;
              onGenerationOptionsChange((prev) => ({
                ...prev,
                conversationId: newStreamResponseData.conversationId,
              }));

              const mouseLogIdRaw = newStreamResponseData.mouseLogId ?? "";
              if (mouseLogIdRaw) {
                mouseLogIdForWriting = mouseLogIdRaw;
              }
              const dataUrlRaw = newStreamResponseData.dataUrl;
              const urlRaw = newStreamResponseData.url;

              if (!urlRaw) {
                newStreamPayload = {
                  ok: false,
                  message: normalizeGenerationErrorMessage(
                    newStreamResponseJson.message ??
                      generationStreamNoUrlMessage(mediaTypeAtSend),
                    mediaTypeAtSend,
                  ),
                };
                flushAssistant();
                removeCanvasPlaceholder();
                return;
              }

              const modelLabel = modelTitleFromGenerationOptions(modelAtSend);
              const streamFileId = newStreamResponseData.fileId;
              newStreamPayload = {
                ok: true,
                imageUrl: urlRaw,
                modelLabel,
                ...(mediaTypeAtSend === "image" && dataUrlRaw
                  ? { apiDataUrl: dataUrlRaw }
                  : {}),
                ...(streamFileId ? { fileId: streamFileId } : {}),
              };
              const mergedCanvasTitle = assistantText02ForCanvas(wbfhPayload);

              try {
                if (canvasPlaceholderId && excalidrawAPI) {
                  const phEl = excalidrawAPI
                    .getSceneElements()
                    .find(
                      (x) =>
                        x.id === canvasPlaceholderId &&
                        !x.isDeleted &&
                        x.type === "image",
                    );
                  const replaceOptions =
                    phEl && phEl.type === "image"
                      ? { sceneFrame: readImageElementSceneFrame(phEl) }
                      : undefined;
                  await replaceDesignAssistantCanvasMediaFromStream(
                    excalidrawAPI,
                    canvasPlaceholderId,
                    mediaTypeAtSend,
                    urlRaw,
                    dataUrlRaw,
                    mergedCanvasTitle,
                    streamFileId,
                    replaceOptions,
                  );
                  canvasImageReady = true;
                } else if (!dataUrlRaw && mediaTypeAtSend !== "video") {
                  removeCanvasPlaceholder();
                  if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
                    excalidrawAPI.setToast({
                      message: normalizeGenerationErrorMessage(
                        newStreamResponseJson.message ??
                          generationStreamNoCanvasDataMessage(mediaTypeAtSend),
                        mediaTypeAtSend,
                      ),
                      closable: true,
                    });
                  }
                }
              } catch {
                removeCanvasPlaceholder();
                if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
                  excalidrawAPI.setToast({
                    message:
                      mediaTypeAtSend === "video"
                        ? "视频插入画布失败"
                        : "图片插入画布失败",
                    closable: true,
                  });
                }
              }
              flushAssistant();
            } catch (error) {
              console.error(error);
              newStreamPayload = {
                ok: false,
                message: resolveChatApiErrorMessage(null),
              };
              flushAssistant();
              removeCanvasPlaceholder();
            }
          })(),
        ]);

        if (mouseLogIdForWriting && wbfhDataForWritingLog) {
          void fetch(API_V1.CHAT_MOUSE_LOG_WRITING, {
            method: "POST",
            headers: v1JsonRequestHeaders(),
            body: JSON.stringify({
              mouseLogId: mouseLogIdForWriting,
              writing: JSON.stringify(wbfhDataForWritingLog),
            }),
          }).catch(() => {});
        }

        if (!conversationIdAtSend && newSentOk) {
          void onRefreshHistoryList?.();
        }

        const sentOk = wbfhSentOk || newSentOk;
        if (sentOk) {
          onGenerationOptionsChange((prev) => ({
            ...prev,
            image: [],
            user_upload_file_ids: [],
          }));
        }
      } finally {
        setIsSending(false);
      }
    }, [
      draft,
      excalidrawAPI,
      generationOptions,
      isSending,
      onChatTurnsChange,
      onGenerationOptionsChange,
      onRefreshHistoryList,
      onScrollChatAfterUpdate,
      chatScrollEndRef,
      solidifyCanvasGhostChips,
    ]);

    const handleComposerKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.nativeEvent.isComposing) {
          return;
        }

        const composer = composerRef.current;
        if (composer && (e.key === KEYS.BACKSPACE || e.key === KEYS.DELETE)) {
          const selectedChips =
            findInlineImageChipsIntersectingSelection(composer);
          if (selectedChips.length > 0) {
            e.preventDefault();
            deleteTextInComposerSelection(composer);
            for (const chip of selectedChips) {
              if (chip.isConnected) {
                composerAttachment.removeChip(chip);
              }
            }
            normalizeComposerTextWhenEmpty(composer, savedComposerRangeRef);
            syncDraftFromComposer();
            return;
          }

          const chip =
            e.key === KEYS.BACKSPACE
              ? findInlineImageChipBeforeCaret(composer)
              : findInlineImageChipAfterCaret(composer);
          if (chip) {
            e.preventDefault();
            composerAttachment.removeChip(chip);
            return;
          }
        }

        if (e.key !== KEYS.ENTER || e.shiftKey) {
          return;
        }
        if (
          isSending ||
          draft.trim().length === 0 ||
          composerLoadingAttachmentCount > 0
        ) {
          return;
        }
        if (
          composerRef.current?.querySelector(
            ".design-assistant__inline-image-chip--loading",
          )
        ) {
          return;
        }
        e.preventDefault();
        void handleSend();
      },
      [
        composerAttachment,
        composerLoadingAttachmentCount,
        draft,
        handleSend,
        isSending,
        syncDraftFromComposer,
      ],
    );

    useEffect(() => {
      if (!panelOpen) {
        removeInlineImagePreview();
      }
    }, [panelOpen]);
    return (
      <footer className="design-assistant__footer">
        <div className="design-assistant__input-shell">
          <div
            key={composerSession}
            ref={composerRef}
            className={clsx(
              "design-assistant__editable",
              composerTextEmpty && "design-assistant__editable--empty",
            )}
            contentEditable
            data-type="wysiwyg"
            role="textbox"
            aria-multiline="true"
            aria-placeholder={COMPOSER_PLACEHOLDER}
            data-placeholder={COMPOSER_PLACEHOLDER}
            suppressContentEditableWarning
            onInput={(e) => {
              const el = e.currentTarget;
              syncDraftFromComposer();
              const { image: imagePaths, user_upload_file_ids: fileIds } =
                composerAttachmentImagePairFromDom(el);
              onGenerationOptionsChange((prev) => {
                const sameImage =
                  prev.image.length === imagePaths.length &&
                  prev.image.every((p, i) => p === imagePaths[i]);
                const sameIds =
                  prev.user_upload_file_ids.length === fileIds.length &&
                  prev.user_upload_file_ids.every((p, i) => p === fileIds[i]);
                if (sameImage && sameIds) {
                  return prev;
                }
                return {
                  ...prev,
                  image: imagePaths,
                  user_upload_file_ids: fileIds,
                };
              });
            }}
            onFocus={() => {
              void solidifyCanvasGhostChips();
              syncDraftFromComposer();
            }}
            onBlur={() => {
              syncDraftFromComposer();
            }}
            onKeyDown={handleComposerKeyDown}
            onPaste={(e) => {
              void handleComposerPaste(e);
            }}
          />
          <div className="design-assistant__input-toolbar">
            <div className="design-assistant__composer-generation-root">
              <input
                ref={attachmentFileInputRef}
                type="file"
                className="design-assistant__attachment-file-input"
                accept="image/*"
                multiple
                aria-hidden
                tabIndex={-1}
                onChange={(e) => {
                  void onAttachmentFilesSelected(e);
                }}
              />
              <div className="design-assistant__composer-config-anchor design-assistant__composer-config-anchor--start">
                <div
                  className={clsx(
                    "design-assistant__composer-tool",
                    composerAtChipLimit &&
                      "design-assistant__composer-tool--chip-limit",
                  )}
                >
                  <button
                    type="button"
                    className={clsx(
                      "design-assistant__tool-btn",
                      composerAtChipLimit &&
                        "design-assistant__tool-btn--chip-limit",
                    )}
                    aria-disabled={composerAtChipLimit}
                    onClick={(e) => {
                      if (composerAtChipLimit) {
                        if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
                          excalidrawAPI.setToast({
                            message: `聊天框参考文件不超过${maxComposerChips}个`,
                            variant: "warning",
                            closable: true,
                          });
                        }
                        return;
                      }
                      setAspectMenuOpen(false);
                      setResolutionMenuOpen(false);
                      setSkillMenuOpen(false);
                      attachmentFileInputRef.current?.click();
                      e.currentTarget.blur();
                    }}
                  >
                    <PaperclipIcon />
                  </button>
                  <span
                    className="design-assistant__composer-tool-tip"
                    aria-hidden="true"
                  >
                    {composerAtChipLimit
                      ? `聊天框参考文件不超过${maxComposerChips}个`
                      : "附件"}
                  </span>
                </div>
              </div>

              <div className="design-assistant__composer-config-anchor design-assistant__composer-config-anchor--end">
                <div className="design-assistant__composer-config">
                  <div
                    className="design-assistant__aspect-wrap"
                    ref={aspectWrapRef}
                  >
                    {aspectMenuOpen && (
                      <div className="design-assistant__aspect-popover">
                        <div
                          id={aspectPopoverTitleId}
                          className="design-assistant__aspect-popover-title"
                        >
                          选择画幅
                        </div>
                        <div
                          id={aspectMenuId}
                          className="design-assistant__aspect-grid"
                          role="listbox"
                        >
                          {CHAT_ASPECT_RATIO_OPTIONS.map((opt) => {
                            const selected =
                              generationOptions.size === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                className={clsx(
                                  "design-assistant__aspect-cell",
                                  selected &&
                                    "design-assistant__aspect-cell--selected",
                                )}
                                onClick={() => {
                                  onGenerationOptionsChange((prev) => ({
                                    ...prev,
                                    size: opt.value,
                                  }));
                                  setAspectMenuOpen(false);
                                }}
                              >
                                <span
                                  className="design-assistant__aspect-cell-icon"
                                  aria-hidden
                                >
                                  <AspectRatioShapeIcon
                                    ratioValue={opt.value}
                                  />
                                </span>
                                <span className="design-assistant__aspect-cell-label">
                                  {opt.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div
                      className={clsx(
                        "design-assistant__composer-tool",
                        aspectMenuOpen &&
                          "design-assistant__composer-tool--popover-open",
                      )}
                    >
                      <button
                        type="button"
                        className={clsx(
                          "design-assistant__tool-btn",
                          (aspectMenuOpen || hasAspectValue) &&
                            "design-assistant__tool-btn--active",
                        )}
                        aria-expanded={aspectMenuOpen}
                        aria-haspopup="listbox"
                        aria-controls={
                          aspectMenuOpen ? aspectMenuId : undefined
                        }
                        onClick={() => {
                          setSkillMenuOpen(false);
                          setResolutionMenuOpen(false);
                          setAspectMenuOpen((v) => !v);
                        }}
                      >
                        <AspectRatioToolIcon />
                      </button>
                      <span
                        className="design-assistant__composer-tool-tip"
                        aria-hidden="true"
                      >
                        {activeAspectLabel}
                      </span>
                    </div>
                  </div>

                  {isVideoModel ? (
                    <div
                      className="design-assistant__resolution-wrap"
                      ref={resolutionWrapRef}
                    >
                      {resolutionMenuOpen && (
                        <div className="design-assistant__resolution-popover">
                          <div
                            id={resolutionPopoverTitleId}
                            className="design-assistant__resolution-popover-title"
                          >
                            选择时长
                          </div>
                          <div
                            id={resolutionMenuId}
                            className="design-assistant__resolution-option-list"
                            role="listbox"
                            aria-labelledby={resolutionPopoverTitleId}
                          >
                            {CHAT_DURATION_OPTIONS.map((opt) => {
                              const selected =
                                generationOptions.time === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  className={clsx(
                                    "design-assistant__resolution-option",
                                    selected &&
                                      "design-assistant__resolution-option--selected",
                                  )}
                                  onClick={() => {
                                    onGenerationOptionsChange((prev) => ({
                                      ...prev,
                                      time: opt.value,
                                    }));
                                    setResolutionMenuOpen(false);
                                  }}
                                >
                                  <span className="design-assistant__resolution-option-title">
                                    {opt.label}
                                  </span>
                                  <span
                                    className="design-assistant__resolution-option-desc"
                                    title={opt.description}
                                  >
                                    {opt.description}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      <div
                        className={clsx(
                          "design-assistant__composer-tool",
                          resolutionMenuOpen &&
                            "design-assistant__composer-tool--popover-open",
                        )}
                      >
                        <button
                          type="button"
                          className={clsx(
                            "design-assistant__tool-btn",
                            (resolutionMenuOpen || hasDurationValue) &&
                              "design-assistant__tool-btn--active",
                          )}
                          aria-expanded={resolutionMenuOpen}
                          aria-haspopup="listbox"
                          aria-controls={
                            resolutionMenuOpen ? resolutionMenuId : undefined
                          }
                          onClick={() => {
                            setAspectMenuOpen(false);
                            setSkillMenuOpen(false);
                            setResolutionMenuOpen((v) => !v);
                          }}
                        >
                          <DurationToolIcon />
                        </button>
                        <span
                          className="design-assistant__composer-tool-tip"
                          aria-hidden="true"
                        >
                          {activeDurationLabel}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="design-assistant__resolution-wrap"
                      ref={resolutionWrapRef}
                    >
                      {resolutionMenuOpen && (
                        <div className="design-assistant__resolution-popover">
                          <div
                            id={resolutionPopoverTitleId}
                            className="design-assistant__resolution-popover-title"
                          >
                            选择清晰度
                          </div>
                          <div
                            id={resolutionMenuId}
                            className="design-assistant__resolution-option-list"
                            role="listbox"
                            aria-labelledby={resolutionPopoverTitleId}
                          >
                            {CHAT_RESOLUTION_OPTIONS.map((opt) => {
                              const selected =
                                generationOptions.resolution === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  className={clsx(
                                    "design-assistant__resolution-option",
                                    selected &&
                                      "design-assistant__resolution-option--selected",
                                  )}
                                  onClick={() => {
                                    onGenerationOptionsChange((prev) => ({
                                      ...prev,
                                      resolution: opt.value,
                                    }));
                                    setResolutionMenuOpen(false);
                                  }}
                                >
                                  <span className="design-assistant__resolution-option-title">
                                    {opt.label}
                                  </span>
                                  <span
                                    className="design-assistant__resolution-option-desc"
                                    title={opt.description}
                                  >
                                    {opt.description}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      <div
                        className={clsx(
                          "design-assistant__composer-tool",
                          resolutionMenuOpen &&
                            "design-assistant__composer-tool--popover-open",
                        )}
                      >
                        <button
                          type="button"
                          className={clsx(
                            "design-assistant__tool-btn",
                            (resolutionMenuOpen || hasResolutionValue) &&
                              "design-assistant__tool-btn--active",
                          )}
                          aria-expanded={resolutionMenuOpen}
                          aria-haspopup="listbox"
                          aria-controls={
                            resolutionMenuOpen ? resolutionMenuId : undefined
                          }
                          onClick={() => {
                            setAspectMenuOpen(false);
                            setSkillMenuOpen(false);
                            setResolutionMenuOpen((v) => !v);
                          }}
                        >
                          <ResolutionToolIcon />
                        </button>
                        <span
                          className="design-assistant__composer-tool-tip"
                          aria-hidden="true"
                        >
                          {activeResolutionLabel}
                        </span>
                      </div>
                    </div>
                  )}

                  <div
                    className="design-assistant__skill-wrap"
                    ref={skillWrapRef}
                  >
                    {skillMenuOpen && (
                      <div className="design-assistant__skill-popover">
                        <div
                          id={skillPopoverTitleId}
                          className="design-assistant__skill-popover-title"
                        >
                          模型偏好
                        </div>
                        <div
                          className="design-assistant__skill-pref-tabs"
                          role="tablist"
                          aria-label="模型类型"
                        >
                          {CHAT_MODEL_PREFERENCE_SECTIONS.map(
                            ({ type, label }) => (
                              <button
                                key={type}
                                type="button"
                                role="tab"
                                aria-selected={skillPrefType === type}
                                className={clsx(
                                  "design-assistant__skill-pref-tab",
                                  skillPrefType === type &&
                                    "design-assistant__skill-pref-tab--active",
                                )}
                                onClick={() => setSkillPrefType(type)}
                              >
                                {label}
                              </button>
                            ),
                          )}
                        </div>
                        <div
                          id={skillMenuId}
                          className="design-assistant__skill-pref-scroll"
                          role="listbox"
                          aria-labelledby={skillPopoverTitleId}
                        >
                          {skillPrefSkills.map((skill) => {
                            const selected =
                              generationOptions.model === skill.value;
                            return (
                              <button
                                key={skill.value}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                className={clsx(
                                  "design-assistant__skill-option",
                                  selected &&
                                    "design-assistant__skill-option--selected",
                                )}
                                onClick={() => {
                                  onGenerationOptionsChange((prev) => ({
                                    ...prev,
                                    model: skill.value,
                                    type: skillPrefType,
                                  }));
                                  setSkillMenuOpen(false);
                                }}
                              >
                                <div className="design-assistant__skill-option-text">
                                  <span className="design-assistant__skill-option-title">
                                    {skill.title}
                                  </span>
                                  <span className="design-assistant__skill-option-desc">
                                    {skill.description}
                                  </span>
                                </div>
                                <span
                                  className="design-assistant__skill-option-icon"
                                  aria-hidden
                                >
                                  <CubeIcon />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div
                      className={clsx(
                        "design-assistant__composer-tool",
                        skillMenuOpen &&
                          "design-assistant__composer-tool--popover-open",
                      )}
                    >
                      <button
                        type="button"
                        className={clsx(
                          "design-assistant__tool-btn",
                          (skillMenuOpen || hasModelSkillValue) &&
                            "design-assistant__tool-btn--active",
                        )}
                        aria-expanded={skillMenuOpen}
                        aria-haspopup="listbox"
                        aria-controls={skillMenuOpen ? skillMenuId : undefined}
                        onClick={() => {
                          setAspectMenuOpen(false);
                          setResolutionMenuOpen(false);
                          setSkillMenuOpen((v) => !v);
                        }}
                      >
                        <CubeIcon />
                      </button>
                      <span
                        className={clsx(
                          "design-assistant__composer-tool-tip",
                          "design-assistant__composer-tool-tip--skill",
                        )}
                        aria-hidden="true"
                      >
                        {activeSkillKindLabel ? (
                          <span className="design-assistant__composer-tool-tip-meta">
                            {activeSkillKindLabel}
                          </span>
                        ) : null}
                        <span className="design-assistant__composer-tool-tip-row">
                          <span
                            className="design-assistant__composer-tool-tip-icon"
                            aria-hidden
                          >
                            <CubeIcon />
                          </span>
                          <span className="design-assistant__composer-tool-tip-line">
                            {activeSkillTitle}
                          </span>
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              className={clsx(
                "design-assistant__send",
                canSend && !isSending && "design-assistant__send--active",
              )}
              aria-label="发送"
              title="发送"
              disabled={!canSend || isSending}
              onClick={() => {
                if (isSending) {
                  return;
                }
                void handleSend();
              }}
            >
              <SendIcon />
            </button>
          </div>
        </div>
      </footer>
    );
  },
);

DesignAssistantFooter.displayName = "DesignAssistantFooter";
