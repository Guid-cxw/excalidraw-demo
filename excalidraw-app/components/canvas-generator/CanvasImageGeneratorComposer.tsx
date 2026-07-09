import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { uploadSimpleImage } from "../../api/v1";
import { LocalData } from "../../data/LocalData";
import {
  activeGenerationSize,
  normalizeGenerationOptionsForActiveModel,
  patchGenerationSizeForMediaType,
  resolveGenerationSizes,
  resolveResolutionForMediaType,
  useChatAspectRatioOptionsForMediaType,
  useChatDurationOptionsForMediaType,
  useChatResolutionOptionsForMediaType,
  useChatSkillsForMediaType,
  type ModelPreferenceTab,
} from "../../lib/app/hbTemplateDictionaries";
import {
  ComposerCreditCostBadge,
  ComposerGenerationConfigControls,
  ComposerTextLengthCounter,
  ComposerModelPicker,
  dismissComposerToolbarPopoversUnlessInterior,
  useComposerDraftSyncControls,
  useComposerSendCreditCost,
  type ComposerToolbarPopoverCloseRefs,
} from "../composer";
import { PaperclipIcon, SendIcon } from "../icons";
import {
  assertImagePixelAspectRatioWithinLimit,
  attachmentAcceptFromFileExts,
  attachmentKindFromFileExts,
  buildQuestionPlainTextFromSegments,
  CANVAS_GENERATOR_COMPOSER_PLACEHOLDER,
  filterComposerSegmentsForAttachmentRules,
  getDefaultGenerationOptionsFromDict,
  hasComposerSegmentsContent,
  isAllowedAttachmentFile,
  isAppUserLoggedIn,
  isCanvasGeneratorPlaceholderElement,
  modelPreferenceSkillFromGenerationOptions,
  normalizeAttachmentFileExts,
  buildCanvasGeneratorComposerDraftPayload,
  persistCanvasGeneratorComposerDraft,
  readCanvasGeneratorComposerDraft,
  readDesignAssistantImageMark,
  removeComposerGhostImageChips,
  requestOpenHomeLoginDialog,
  resolveCanvasGeneratorPlaceholderResolution,
  resolveAttachmentUploadCount,
  resolveSkillBookAttachmentRuleSource,
  resizeCanvasGeneratorElement,
  resolveSkillModelForMediaType,
  sendCanvasImageGenerator,
  showAppToast,
  snapshotComposerSegments,
  composerAttachmentImagePairFromDom,
  composerUserQuoteMdFromDom,
  attachInlineImageChipClearButton,
  attachInlineMdChipClearButton,
  wireComposerInlineImageChipRemoveControls,
  buildReadyInlineImageChipEl,
  canInsertComposerInlineImageChip,
  detachInlineImageChipClearButton,
  detachInlineMdChipClearButton,
  detachInlineImageChipHoverPreview,
  focusCaretAfterRemovingComposerChip,
  insertComposerAttachmentChip,
  insertComposerSegmentsAtSavedRange,
  insertComposerSegmentsIntoEmptyComposer,
  listComposerInlineImageChips,
  listComposerInlineMdChips,
  inferAttachmentMediaTypeFromFile,
  parseComposerSegmentsFromClipboardData,
  resetComposerWithCaretTail,
  truncateFileName,
  userMessageSegmentsToPlainCopyText,
  truncateTextToComposerRemainingCapacity,
} from "../../lib";

import "../../pages/home-entry/homeEntryComposer.scss";

import "./CanvasImageGeneratorComposer.scss";

import type { ChatPanelGenerationOptions } from "../../api/v1";
import type { ChatStreamNewUserQuoteMdItem } from "../../api/v1";

type CanvasImageGeneratorComposerProps = {
  excalidrawAPI: ExcalidrawImperativeAPI;
  elementId: string;
  mediaKind: ModelPreferenceTab;
  /** overlay 在 window capture 阶段调用，关闭工具栏弹层（composer 内 document 监听会被 stopPropagation 挡住） */
  toolbarPopoverDismissRef?: React.MutableRefObject<
    ((target: EventTarget | null) => void) | null
  >;
};

function readInitialGenerationOptions(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  mediaKind: ModelPreferenceTab,
): ChatPanelGenerationOptions {
  const defaults = getDefaultGenerationOptionsFromDict();
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  const mark =
    el && el.type === "image"
      ? readDesignAssistantImageMark(el.customData)
      : null;
  const model =
    mark?.canvasGeneratorComposerModel?.trim() ||
    resolveSkillModelForMediaType(mediaKind, defaults.model);
  const type = mediaKind;
  return normalizeGenerationOptionsForActiveModel({
    ...defaults,
    type,
    model,
    ...resolveGenerationSizes(
      defaults,
      mediaKind,
      model,
      mark?.canvasGeneratorSize,
    ),
    resolution: resolveResolutionForMediaType(
      type,
      model,
      mark?.canvasGeneratorResolution || defaults.resolution || "2K",
    ),
    time: mark?.canvasGeneratorComposerTime ?? defaults.time,
  });
}

function removeComposerChipAndRestoreFocus(
  composer: HTMLElement,
  savedRangeRef: { current: Range | null },
  chipEl: HTMLElement,
) {
  const preferredRange = savedRangeRef.current?.cloneRange();
  const insertAfter = chipEl.previousSibling;
  const insertBefore = chipEl.nextSibling;
  const tail = chipEl.nextElementSibling;
  chipEl.remove();
  if (
    tail?.isConnected &&
    tail.classList.contains("design-assistant__composer-caret-tail") &&
    tail.textContent === "\u200b"
  ) {
    tail.remove();
  }
  focusCaretAfterRemovingComposerChip(
    composer,
    savedRangeRef,
    insertAfter,
    insertBefore,
    preferredRange,
  );
}

export const CanvasImageGeneratorComposer: React.FC<
  CanvasImageGeneratorComposerProps
> = ({ excalidrawAPI, elementId, mediaKind, toolbarPopoverDismissRef }) => {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const removeAttachmentChipRef = useRef<(chipEl: HTMLElement) => void>(
    () => {},
  );
  const removeMdChipRef = useRef<(chipEl: HTMLElement) => void>(() => {});
  const restoredElementIdRef = useRef<string | null>(null);
  const isRestoringComposerRef = useRef(false);
  const generationOptionsRef = useRef<ChatPanelGenerationOptions | null>(null);
  /** 仅画幅/清晰度变更时同步占位尺寸；挂载/重新选中不重置用户拖拽后的外框 */
  const prevPlaceholderResizeParamsRef = useRef<{
    size: string;
    resolution: string;
  } | null>(null);
  const closeModelMenuRef = useRef<(() => void) | null>(null);
  const closeGenConfigMenusRef = useRef<(() => void) | null>(null);
  const toolbarPopoverCloseRefs = useRef<ComposerToolbarPopoverCloseRefs>({
    closeModelMenuRef,
    closeGenConfigMenusRef,
  });
  toolbarPopoverCloseRefs.current = {
    closeModelMenuRef,
    closeGenConfigMenusRef,
  };

  const dismissToolbarPopoversUnlessInterior = useCallback(
    (target: EventTarget | null) => {
      dismissComposerToolbarPopoversUnlessInterior(
        target,
        toolbarPopoverCloseRefs.current,
      );
    },
    [],
  );

  const closeGenConfigOnModelOpen = useCallback((open: boolean) => {
    if (open) {
      closeGenConfigMenusRef.current?.();
    }
  }, []);

  const closeModelOnGenConfigOpen = useCallback((open: boolean) => {
    if (open) {
      closeModelMenuRef.current?.();
    }
  }, []);

  useEffect(() => {
    if (!toolbarPopoverDismissRef) {
      return;
    }
    toolbarPopoverDismissRef.current = dismissToolbarPopoversUnlessInterior;
    return () => {
      toolbarPopoverDismissRef.current = null;
    };
  }, [dismissToolbarPopoversUnlessInterior, toolbarPopoverDismissRef]);

  const [composerSession, setComposerSession] = useState(0);
  const [composerTextEmpty, setComposerTextEmpty] = useState(true);
  const [composerTextLength, setComposerTextLength] = useState(0);
  const [hasComposerDraftText, setHasComposerDraftText] = useState(false);
  const [composerChipCount, setComposerChipCount] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [generationOptions, setGenerationOptions] =
    useState<ChatPanelGenerationOptions>(() =>
      readInitialGenerationOptions(excalidrawAPI, elementId, mediaKind),
    );
  const activeAspectRatioOptions = useChatAspectRatioOptionsForMediaType(
    generationOptions.type,
    generationOptions.model,
  );
  const activeResolutionOptions = useChatResolutionOptionsForMediaType(
    generationOptions.type,
    generationOptions.model,
  );
  const activeDurationOptions = useChatDurationOptionsForMediaType(
    generationOptions.type,
    generationOptions.model,
  );
  const activeSkills = useChatSkillsForMediaType(generationOptions.type);

  generationOptionsRef.current = generationOptions;

  const activeSize = activeGenerationSize(generationOptions);

  const placeholderResolution = resolveCanvasGeneratorPlaceholderResolution(
    generationOptions.type,
    generationOptions,
  );

  useEffect(() => {
    restoredElementIdRef.current = null;
    prevPlaceholderResizeParamsRef.current = null;
    setComposerSession((session) => session + 1);
    setGenerationOptions(
      readInitialGenerationOptions(excalidrawAPI, elementId, mediaKind),
    );
  }, [elementId, excalidrawAPI, mediaKind]);

  useEffect(() => {
    if (activeSkills.length === 0) {
      return;
    }
    setGenerationOptions((prev) => {
      const next = normalizeGenerationOptionsForActiveModel(prev);
      if (
        next.type === prev.type &&
        next.model === prev.model &&
        next.imageSize === prev.imageSize &&
        next.videoSize === prev.videoSize &&
        next.resolution === prev.resolution &&
        next.time === prev.time
      ) {
        return prev;
      }
      generationOptionsRef.current = next;
      return next;
    });
  }, [
    activeAspectRatioOptions,
    activeDurationOptions,
    activeResolutionOptions,
    activeSkills,
  ]);

  useEffect(() => {
    const el = excalidrawAPI
      .getSceneElements()
      .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
    if (!el || !isCanvasGeneratorPlaceholderElement(el)) {
      return;
    }
    const nextParams = {
      size: activeSize,
      resolution: placeholderResolution,
    };
    const prevParams = prevPlaceholderResizeParamsRef.current;
    prevPlaceholderResizeParamsRef.current = nextParams;
    if (
      !prevParams ||
      (prevParams.size === nextParams.size &&
        prevParams.resolution === nextParams.resolution)
    ) {
      return;
    }
    void resizeCanvasGeneratorElement(
      excalidrawAPI,
      elementId,
      nextParams.size,
      nextParams.resolution,
    );
  }, [excalidrawAPI, elementId, activeSize, placeholderResolution]);

  const applyComposerSyncResult = useCallback(
    (result: {
      draftText: string;
      showPlaceholder: boolean;
      inlineImageChipCount: number;
    }) => {
      setComposerTextLength(result.draftText.length);
      setComposerTextEmpty(result.showPlaceholder);
      setHasComposerDraftText(!result.showPlaceholder);
      setComposerChipCount(result.inlineImageChipCount);
      composerRef.current?.classList.toggle(
        "design-assistant__editable--empty",
        result.showPlaceholder,
      );
    },
    [],
  );

  const hideComposerPlaceholderDuringIme = useCallback(() => {
    setComposerTextEmpty(false);
  }, []);

  const {
    composerDomMutatingRef,
    syncDraftFromComposer,
    handleComposerBeforeInput,
    handleComposerCompositionStart,
    handleComposerCompositionEnd,
    handleComposerBlur,
  } = useComposerDraftSyncControls({
    composerRef,
    savedComposerRangeRef: savedRangeRef,
    applySyncResult: applyComposerSyncResult,
    hidePlaceholderDuringIme: hideComposerPlaceholderDuringIme,
  });

  const flushComposerDraft = useCallback(() => {
    const composer = composerRef.current;
    if (
      !composer ||
      excalidrawAPI.isDestroyed ||
      isRestoringComposerRef.current
    ) {
      return;
    }
    const options = generationOptionsRef.current;
    if (!options) {
      return;
    }
    persistCanvasGeneratorComposerDraft(
      excalidrawAPI,
      elementId,
      buildCanvasGeneratorComposerDraftPayload(
        snapshotComposerSegments(composer),
        options,
      ),
    );
    LocalData.flushSave();
  }, [elementId, excalidrawAPI]);

  const saveComposerDraftOnLeave = useCallback(() => {
    if (isRestoringComposerRef.current) {
      return;
    }
    handleComposerBlur();
    flushComposerDraft();
  }, [flushComposerDraft, handleComposerBlur]);

  useEffect(() => () => saveComposerDraftOnLeave(), [saveComposerDraftOnLeave]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) {
      return;
    }
    const onShellPointerDownCapture = (event: PointerEvent) => {
      dismissToolbarPopoversUnlessInterior(event.target);
    };
    const onShellFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && shell.contains(next)) {
        return;
      }
      saveComposerDraftOnLeave();
    };
    shell.addEventListener("pointerdown", onShellPointerDownCapture, true);
    shell.addEventListener("focusout", onShellFocusOut);
    return () => {
      shell.removeEventListener("pointerdown", onShellPointerDownCapture, true);
      shell.removeEventListener("focusout", onShellFocusOut);
    };
  }, [dismissToolbarPopoversUnlessInterior, saveComposerDraftOnLeave]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) {
      return;
    }
    const onPointerDownCapture = (event: PointerEvent) => {
      const target = event.target as Node;
      if (shell.contains(target)) {
        return;
      }
      saveComposerDraftOnLeave();
    };
    document.addEventListener("pointerdown", onPointerDownCapture, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDownCapture, true);
  }, [saveComposerDraftOnLeave]);

  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) {
      return;
    }
    composer.focus();
    syncDraftFromComposer();
  }, [composerSession, elementId, syncDraftFromComposer]);

  useEffect(() => {
    const onSelectionChange = () => {
      const composer = composerRef.current;
      if (!composer) {
        return;
      }
      const sel = window.getSelection();
      if (!sel?.rangeCount) {
        return;
      }
      const range = sel.getRangeAt(0);
      if (composer.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", onSelectionChange);
  }, []);

  const { sendCreditCost, sendAriaLabel } = useComposerSendCreditCost({
    mediaType: generationOptions.type,
    model: generationOptions.model,
    quality: generationOptions.quality,
    resolution: generationOptions.resolution,
    time: generationOptions.time,
  });

  const attachmentRuleSource = useMemo(
    () =>
      resolveSkillBookAttachmentRuleSource(
        null,
        modelPreferenceSkillFromGenerationOptions(generationOptions.model),
      ),
    [generationOptions.model],
  );
  const attachmentFileExts = useMemo(
    () => normalizeAttachmentFileExts(attachmentRuleSource?.fileExts),
    [attachmentRuleSource?.fileExts],
  );
  const attachmentKind = attachmentKindFromFileExts(attachmentFileExts);
  const attachmentAccept = attachmentAcceptFromFileExts(attachmentFileExts);
  const maxComposerChips = resolveAttachmentUploadCount(
    attachmentRuleSource?.fileUploadCount,
  );
  const attachmentDisabledByConfig = maxComposerChips <= 0;
  const composerAtChipLimit = composerChipCount >= maxComposerChips;

  const attachmentTooltipLabel = useMemo(() => {
    if (composerAtChipLimit) {
      return maxComposerChips <= 0
        ? "当前配置不支持附件"
        : `聊天框参考文件不超过${maxComposerChips}个`;
    }
    return "上传附件";
  }, [composerAtChipLimit, maxComposerChips]);

  useLayoutEffect(() => {
    const composer = composerRef.current;
    if (!composer || restoredElementIdRef.current === elementId) {
      return;
    }

    isRestoringComposerRef.current = true;
    resetComposerWithCaretTail(composer, savedRangeRef);
    const draft = readCanvasGeneratorComposerDraft(excalidrawAPI, elementId);
    if (draft?.model) {
      setGenerationOptions((prev) => ({
        ...prev,
        model: draft.model!,
        ...(typeof draft.time === "number" ? { time: draft.time } : {}),
      }));
    }

    if (draft && hasComposerSegmentsContent(draft.segments)) {
      const allowedSegments = filterComposerSegmentsForAttachmentRules(
        draft.segments,
        attachmentKind,
        attachmentFileExts,
        { maxChips: maxComposerChips },
      );
      if (hasComposerSegmentsContent(allowedSegments)) {
        insertComposerSegmentsIntoEmptyComposer(
          composer,
          allowedSegments,
          savedRangeRef,
          { maxChips: maxComposerChips, ignoreChipLimit: true },
        );
        wireComposerInlineImageChipRemoveControls(composer, (chipEl) => {
          removeAttachmentChipRef.current(chipEl);
        });
        for (const chip of listComposerInlineMdChips(composer)) {
          attachInlineMdChipClearButton(chip, (chipEl) => {
            removeMdChipRef.current(chipEl);
          });
        }
        const refs = composerAttachmentImagePairFromDom(composer);
        setGenerationOptions((prev) => ({
          ...prev,
          image: refs.image,
          user_upload_file_ids: refs.user_upload_file_ids,
        }));
      } else {
        setGenerationOptions((prev) => ({
          ...prev,
          image: [],
          user_upload_file_ids: [],
        }));
      }
    } else {
      setGenerationOptions((prev) => ({
        ...prev,
        image: [],
        user_upload_file_ids: [],
      }));
    }

    syncDraftFromComposer();
    restoredElementIdRef.current = elementId;
    isRestoringComposerRef.current = false;
  }, [
    attachmentFileExts,
    attachmentKind,
    composerSession,
    elementId,
    excalidrawAPI,
    maxComposerChips,
    syncDraftFromComposer,
  ]);

  const canSend = hasComposerDraftText && !isSending;

  const trimComposerInlineChipsToMax = useCallback(
    (maxChips: number) => {
      const composer = composerRef.current;
      if (!composer) {
        return;
      }
      const chips = listComposerInlineImageChips(composer);
      for (let i = maxChips; i < chips.length; i++) {
        detachInlineImageChipHoverPreview(chips[i]);
        chips[i].remove();
      }
      syncDraftFromComposer();
      flushComposerDraft();
    },
    [flushComposerDraft, syncDraftFromComposer],
  );

  useEffect(() => {
    trimComposerInlineChipsToMax(maxComposerChips);
  }, [maxComposerChips, trimComposerInlineChipsToMax]);

  const removeAttachmentChip = useCallback(
    (chipEl: HTMLElement) => {
      detachInlineImageChipHoverPreview(chipEl);
      detachInlineImageChipClearButton(chipEl);

      const viewPath =
        chipEl.getAttribute("data-da-view-path")?.trim() ??
        chipEl.dataset.daViewPath?.trim() ??
        "";

      if (viewPath) {
        setGenerationOptions((prev) => {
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
        flushComposerDraft();
        return;
      }

      const composer = composerRef.current;
      if (composer) {
        removeComposerChipAndRestoreFocus(composer, savedRangeRef, chipEl);
      } else {
        chipEl.remove();
      }
      syncDraftFromComposer();
      flushComposerDraft();
    },
    [flushComposerDraft, syncDraftFromComposer],
  );
  removeAttachmentChipRef.current = removeAttachmentChip;

  const removeMdChip = useCallback(
    (chipEl: HTMLElement) => {
      detachInlineMdChipClearButton(chipEl);

      if (!chipEl.isConnected) {
        syncDraftFromComposer();
        flushComposerDraft();
        return;
      }

      const composer = composerRef.current;
      if (composer) {
        removeComposerChipAndRestoreFocus(composer, savedRangeRef, chipEl);
      } else {
        chipEl.remove();
      }
      syncDraftFromComposer();
      flushComposerDraft();
    },
    [flushComposerDraft, syncDraftFromComposer],
  );
  removeMdChipRef.current = removeMdChip;

  const insertLoadingAttachmentChip = useCallback(
    (fileName: string) => {
      const composer = composerRef.current;
      if (
        !composer ||
        !canInsertComposerInlineImageChip(composer, maxComposerChips)
      ) {
        return null;
      }

      removeComposerGhostImageChips(composer);

      const chip = document.createElement("span");
      chip.className =
        "design-assistant__inline-image-chip design-assistant__inline-image-chip--loading";
      chip.contentEditable = "false";
      chip.setAttribute("data-da-inline-image", "1");

      const thumbWrap = document.createElement("span");
      thumbWrap.className = "design-assistant__inline-image-chip__thumb-wrap";

      const spinner = document.createElement("span");
      spinner.className = "design-assistant__inline-image-chip__spinner";
      spinner.setAttribute("aria-hidden", "true");
      thumbWrap.appendChild(spinner);

      const label = document.createElement("span");
      label.className = "design-assistant__inline-image-chip__name";
      label.textContent = truncateFileName(fileName);
      label.title = fileName;

      chip.append(thumbWrap, label);

      const tail = insertComposerAttachmentChip(composer, savedRangeRef, chip, {
        focusComposer: true,
      });
      if (!tail) {
        syncDraftFromComposer();
        flushComposerDraft();
        return null;
      }

      attachInlineImageChipClearButton(chip, removeAttachmentChip);
      syncDraftFromComposer();
      flushComposerDraft();
      return chip;
    },
    [
      flushComposerDraft,
      maxComposerChips,
      removeAttachmentChip,
      syncDraftFromComposer,
    ],
  );

  const openAttachmentPicker = useCallback(() => {
    if (attachmentDisabledByConfig) {
      showAppToast("当前配置不支持附件", "warning");
      return;
    }
    if (composerAtChipLimit) {
      showAppToast(`聊天框参考文件不超过${maxComposerChips}个`, "warning");
      return;
    }
    if (!isAppUserLoggedIn()) {
      requestOpenHomeLoginDialog();
      return;
    }
    attachmentInputRef.current?.click();
  }, [attachmentDisabledByConfig, composerAtChipLimit, maxComposerChips]);

  const uploadAttachmentFiles = useCallback(
    async (files: File[]) => {
      const composer = composerRef.current;
      if (files.length === 0 || !composer) {
        return;
      }

      if (!isAppUserLoggedIn()) {
        requestOpenHomeLoginDialog();
        return;
      }

      if (attachmentDisabledByConfig) {
        showAppToast("当前配置不支持附件", "warning");
        return;
      }

      const attachmentFiles = files.filter((file) =>
        isAllowedAttachmentFile(file, attachmentKind, attachmentFileExts),
      );
      if (attachmentFiles.length === 0) {
        showAppToast(
          attachmentKind === "mixed"
            ? "请上传图片或视频文件"
            : attachmentKind === "video"
            ? "请上传视频文件"
            : "请上传图片文件",
          "warning",
        );
        return;
      }

      let uploadedCount = 0;
      for (const file of attachmentFiles) {
        if (!canInsertComposerInlineImageChip(composer, maxComposerChips)) {
          if (composerChipCount + uploadedCount >= maxComposerChips) {
            showAppToast(
              `聊天框参考文件不超过${maxComposerChips}个`,
              "warning",
            );
          }
          break;
        }

        const chip = insertLoadingAttachmentChip(file.name);
        if (!chip) {
          break;
        }

        try {
          const mediaType = inferAttachmentMediaTypeFromFile(file);
          if (mediaType === "image") {
            await assertImagePixelAspectRatioWithinLimit(file);
          }
          const uploaded = await uploadSimpleImage(file);
          if (!composerRef.current?.contains(chip)) {
            continue;
          }

          const readyChip = buildReadyInlineImageChipEl({
            viewPath: uploaded.viewPath,
            fileName: file.name,
            fileId: uploaded.fileId,
            mediaType,
          });
          chip.replaceWith(readyChip);
          attachInlineImageChipClearButton(readyChip, removeAttachmentChip);
          setGenerationOptions((prev) => ({
            ...prev,
            image: [...prev.image, uploaded.viewPath],
            user_upload_file_ids: [
              ...prev.user_upload_file_ids,
              uploaded.fileId.trim(),
            ],
          }));
          uploadedCount += 1;
          syncDraftFromComposer();
          flushComposerDraft();
        } catch (err) {
          chip.remove();
          syncDraftFromComposer();
          flushComposerDraft();
          const message =
            err instanceof Error && err.message.trim()
              ? err.message
              : attachmentKind === "mixed"
              ? "附件上传失败"
              : attachmentKind === "video"
              ? "视频上传失败"
              : "图片上传失败";
          showAppToast(message, "error");
        }
      }

      if (uploadedCount > 0) {
        showAppToast(
          uploadedCount > 1 ? `已上传 ${uploadedCount} 个附件` : "附件上传成功",
          "success",
        );
      }
    },
    [
      attachmentDisabledByConfig,
      attachmentFileExts,
      attachmentKind,
      composerChipCount,
      insertLoadingAttachmentChip,
      maxComposerChips,
      removeAttachmentChip,
      flushComposerDraft,
      syncDraftFromComposer,
    ],
  );

  const handleComposerPaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      const dt = e.clipboardData;
      if (!dt) {
        return;
      }

      const composer = composerRef.current;
      const pastedSegments = parseComposerSegmentsFromClipboardData(dt);
      if (pastedSegments?.length && composer) {
        e.preventDefault();
        const allowedSegments = filterComposerSegmentsForAttachmentRules(
          pastedSegments,
          attachmentKind,
          attachmentFileExts,
          { maxChips: maxComposerChips },
        );
        if (!hasComposerSegmentsContent(allowedSegments)) {
          const text = truncateTextToComposerRemainingCapacity(
            userMessageSegmentsToPlainCopyText(allowedSegments),
            composer,
          );
          if (text) {
            document.execCommand("insertText", false, text);
            syncDraftFromComposer();
            flushComposerDraft();
          }
          return;
        }

        const inserted = insertComposerSegmentsAtSavedRange(
          composer,
          allowedSegments,
          savedRangeRef,
          {
            maxChips: maxComposerChips,
            ignoreChipLimit: true,
          },
        );
        if (inserted) {
          wireComposerInlineImageChipRemoveControls(composer, (chipEl) => {
            removeAttachmentChipRef.current(chipEl);
          });
          for (const chip of listComposerInlineMdChips(composer)) {
            attachInlineMdChipClearButton(chip, removeMdChip);
          }
          syncDraftFromComposer();
          flushComposerDraft();
        }
        return;
      }

      const attachmentFiles: File[] = [];
      if (dt.items?.length) {
        for (let i = 0; i < dt.items.length; i++) {
          const item = dt.items[i];
          if (item.kind !== "file") {
            continue;
          }
          const file = item.getAsFile();
          if (
            file &&
            isAllowedAttachmentFile(file, attachmentKind, attachmentFileExts)
          ) {
            attachmentFiles.push(file);
          }
        }
      }
      if (attachmentFiles.length === 0 && dt.files?.length) {
        for (let i = 0; i < dt.files.length; i++) {
          const file = dt.files[i];
          if (
            isAllowedAttachmentFile(file, attachmentKind, attachmentFileExts)
          ) {
            attachmentFiles.push(file);
          }
        }
      }

      if (attachmentFiles.length === 0) {
        return;
      }

      e.preventDefault();
      void uploadAttachmentFiles(attachmentFiles);
    },
    [
      attachmentFileExts,
      attachmentKind,
      flushComposerDraft,
      maxComposerChips,
      removeMdChip,
      syncDraftFromComposer,
      uploadAttachmentFiles,
    ],
  );

  const onAttachmentFilesSelected = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      await uploadAttachmentFiles(files);
    },
    [uploadAttachmentFiles],
  );

  const handleSend = useCallback(async () => {
    if (isSending) {
      return;
    }
    flushComposerDraft();
    const composer = composerRef.current;
    const segments = composer ? snapshotComposerSegments(composer) : [];
    const questionFromSegments =
      segments.length > 0
        ? buildQuestionPlainTextFromSegments(segments).trim()
        : "";
    const question =
      questionFromSegments ||
      segments.find((seg) => seg.type === "mdChip")?.mdName.trim() ||
      "";
    if (!question) {
      return;
    }
    const composerRefs = composer
      ? composerAttachmentImagePairFromDom(composer)
      : {
          image: generationOptions.image,
          video: [] as string[],
          user_upload_file_ids: generationOptions.user_upload_file_ids,
          file_id_names: generationOptions.image.map((_, index) => ({
            file_id: generationOptions.user_upload_file_ids[index] ?? "",
            file_name: "",
          })),
        };
    const userQuoteMd = composer
      ? composerUserQuoteMdFromDom(composer)
      : ([] as ChatStreamNewUserQuoteMdItem[]);

    setIsSending(true);
    try {
      await sendCanvasImageGenerator({
        api: excalidrawAPI,
        elementId,
        question,
        generationOptions: {
          ...generationOptions,
          image: composerRefs.image,
          user_upload_file_ids: composerRefs.user_upload_file_ids,
        },
        composerRefs: {
          ...composerRefs,
          user_quote_md: userQuoteMd,
        },
      });
    } finally {
      setIsSending(false);
    }
  }, [
    elementId,
    excalidrawAPI,
    generationOptions,
    isSending,
    flushComposerDraft,
  ]);

  return (
    <div
      ref={shellRef}
      className="canvas-image-generator-composer-root"
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onMouseDown={(event) => {
        event.stopPropagation();
      }}
    >
      <div className="home-entry-hero__composer-wrap">
        <div className="home-entry-hero__composer">
          <input
            ref={attachmentInputRef}
            type="file"
            className="home-entry-hero__attachment-file-input"
            accept={attachmentAccept}
            multiple
            aria-hidden
            tabIndex={-1}
            onChange={(event) => void onAttachmentFilesSelected(event)}
          />
          <div className="home-entry-hero__input-shell">
            <div className="home-entry-hero__composer-field">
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
                aria-placeholder={CANVAS_GENERATOR_COMPOSER_PLACEHOLDER}
                data-placeholder={CANVAS_GENERATOR_COMPOSER_PLACEHOLDER}
                suppressContentEditableWarning
                onInput={() => syncDraftFromComposer()}
                onFocus={() => syncDraftFromComposer()}
                onBlur={() => {
                  if (composerDomMutatingRef.current) {
                    return;
                  }
                  saveComposerDraftOnLeave();
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) {
                    return;
                  }
                  if (event.key !== "Enter" || event.shiftKey) {
                    return;
                  }
                  if (!canSend) {
                    return;
                  }
                  event.preventDefault();
                  void handleSend();
                }}
                onBeforeInput={handleComposerBeforeInput}
                onCompositionStart={handleComposerCompositionStart}
                onCompositionEnd={handleComposerCompositionEnd}
                onPaste={handleComposerPaste}
              />
            </div>
            <ComposerTextLengthCounter length={composerTextLength} />
          </div>
          <div className="home-entry-hero__toolbar canvas-image-generator-composer__toolbar">
            <div className="canvas-image-generator-composer__toolbar-start">
              <div
                className={clsx(
                  "design-assistant__composer-tool",
                  "canvas-image-generator-composer__attachment-tool",
                  composerAtChipLimit &&
                    "design-assistant__composer-tool--chip-limit",
                  attachmentDisabledByConfig &&
                    "design-assistant__composer-tool--attachment-disabled",
                )}
              >
                <button
                  type="button"
                  className={clsx(
                    "home-entry-hero__icon-btn",
                    (composerAtChipLimit || attachmentDisabledByConfig) &&
                      "home-entry-hero__icon-btn--disabled",
                  )}
                  aria-label={attachmentTooltipLabel}
                  aria-disabled={
                    composerAtChipLimit || attachmentDisabledByConfig
                  }
                  onPointerDown={(event) => {
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    openAttachmentPicker();
                    event.currentTarget.blur();
                  }}
                >
                  <PaperclipIcon />
                </button>
                <span
                  className="design-assistant__composer-tool-tip"
                  aria-hidden="true"
                >
                  {attachmentTooltipLabel}
                </span>
              </div>
            </div>
            <div className="canvas-image-generator-composer__toolbar-end">
              <ComposerGenerationConfigControls
                className="home-entry-hero__generation-config"
                mediaType={generationOptions.type}
                model={generationOptions.model}
                size={activeSize}
                resolution={generationOptions.resolution}
                time={generationOptions.time}
                onSizeChange={(size) =>
                  setGenerationOptions((prev) => ({
                    ...prev,
                    ...patchGenerationSizeForMediaType(
                      prev.type,
                      prev.model,
                      size,
                      prev,
                    ),
                  }))
                }
                onResolutionChange={(resolution) =>
                  setGenerationOptions((prev) => ({ ...prev, resolution }))
                }
                onTimeChange={(time) =>
                  setGenerationOptions((prev) => {
                    const next = { ...prev, time };
                    generationOptionsRef.current = next;
                    return next;
                  })
                }
                closeMenusRef={closeGenConfigMenusRef}
                onAnyMenuOpenChange={closeModelOnGenConfigOpen}
              />
              <ComposerModelPicker
                mediaMode={generationOptions.type}
                value={generationOptions.model}
                closeMenuRef={closeModelMenuRef}
                onMenuOpenChange={closeGenConfigOnModelOpen}
                onChange={(model) => {
                  setGenerationOptions((prev) => {
                    const next = normalizeGenerationOptionsForActiveModel({
                      ...prev,
                      model,
                    });
                    generationOptionsRef.current = next;
                    return next;
                  });
                }}
              />
              <button
                type="button"
                className={clsx(
                  "home-entry-hero__send",
                  sendCreditCost != null && "home-entry-hero__send--with-cost",
                  canSend && "home-entry-hero__send--active",
                )}
                aria-label={sendAriaLabel}
                disabled={!canSend}
                onClick={() => void handleSend()}
              >
                {sendCreditCost != null ? (
                  <ComposerCreditCostBadge cost={sendCreditCost} />
                ) : (
                  <SendIcon />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
