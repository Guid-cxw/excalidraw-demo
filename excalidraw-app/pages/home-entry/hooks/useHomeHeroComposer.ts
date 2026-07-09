import { KEYS } from "@excalidraw/common";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { uploadSimpleImage } from "../../../api/v1";
import { useComposerDraftSyncControls } from "../../../components/composer";
import {
  attachInlineImageChipHoverPreview,
  attachInlineImageChipClearButton,
  truncateTextToComposerRemainingCapacity,
  wireComposerInlineImageChipRemoveControls,
  canInsertComposerInlineImageChip,
  countComposerVideoFileChips,
  deleteTextInComposerSelection,
  detachInlineImageChipHoverPreview,
  detachInlineImageChipClearButton,
  findInlineImageChipAfterCaret,
  findInlineImageChipBeforeCaret,
  findInlineImageChipsIntersectingSelection,
  focusCaretAfterRemovingComposerChip,
  focusCaretInTail,
  insertComposerAttachmentChip,
  insertComposerSegmentsAtSavedRange,
  listComposerInlineImageChips,
  normalizeComposerTextWhenEmpty,
  parseComposerSegmentsFromClipboardData,
  removeComposerGhostImageChips,
  removeInlineImagePreview,
  resetComposerWithCaretTail,
  snapshotComposerSegments,
  truncateFileName,
  isAppUserLoggedIn,
  assertImagePixelAspectRatioWithinLimit,
  IMAGE_UPLOAD_SUCCESS_MESSAGE,
  requestOpenHomeLoginDialog,
  showAppToast,
  type DesignAssistantFooterAttachment,
  type ComposerAttachmentKind,
  type ComposerAttachmentMediaType,
  inferAttachmentMediaTypeFromFile,
  isAllowedAttachmentFile,
  filterComposerSegmentsForAttachmentRules,
  hasComposerSegmentsContent,
  userMessageSegmentsToPlainCopyText,
} from "../../../lib";

type HomeHeroComposerOptions = {
  attachmentKind: ComposerAttachmentKind;
  attachmentFileExts: readonly string[];
  maxComposerChips: number;
  requiresVideoAttachment: boolean;
};

export const useHomeHeroComposer = ({
  attachmentKind,
  attachmentFileExts,
  maxComposerChips,
  requiresVideoAttachment,
}: HomeHeroComposerOptions) => {
  const composerRef = useRef<HTMLDivElement | null>(null);
  const attachmentFileInputRef = useRef<HTMLInputElement | null>(null);
  const savedComposerRangeRef = useRef<Range | null>(null);
  const composerAttachmentRef = useRef<DesignAssistantFooterAttachment | null>(
    null,
  );

  const [draft, setDraft] = useState("");
  const [composerTextEmpty, setComposerTextEmpty] = useState(true);
  const [composerChipCount, setComposerChipCount] = useState(0);
  const [composerVideoChipCount, setComposerVideoChipCount] = useState(0);
  const [composerLoadingAttachmentCount, setComposerLoadingAttachmentCount] =
    useState(0);

  const composerAtChipLimit = composerChipCount >= maxComposerChips;

  const applySyncResult = useCallback(
    (result: {
      draftText: string;
      showPlaceholder: boolean;
      inlineImageChipCount: number;
      videoFileChipCount: number;
    }) => {
      setDraft(result.draftText);
      setComposerTextEmpty(result.showPlaceholder);
      setComposerChipCount(result.inlineImageChipCount);
      setComposerVideoChipCount(result.videoFileChipCount);
    },
    [],
  );

  const hidePlaceholderDuringIme = useCallback(() => {
    setComposerTextEmpty(false);
  }, []);

  const {
    syncDraftFromComposer,
    handleComposerBeforeInput,
    handleComposerCompositionStart,
    handleComposerCompositionEnd,
    handleComposerBlur,
  } = useComposerDraftSyncControls({
    composerRef,
    savedComposerRangeRef,
    applySyncResult,
    hidePlaceholderDuringIme,
  });

  useEffect(() => () => removeInlineImagePreview(), []);

  const composerAttachment = useMemo<DesignAssistantFooterAttachment>(() => {
    const removeChip = (chipEl: HTMLElement) => {
      detachInlineImageChipHoverPreview(chipEl);
      detachInlineImageChipClearButton(chipEl);
      if (
        chipEl.classList.contains(
          "design-assistant__inline-image-chip--loading",
        )
      ) {
        setComposerLoadingAttachmentCount((n) => Math.max(0, n - 1));
      }
      if (!chipEl.isConnected) {
        syncDraftFromComposer();
        return;
      }
      const composer = composerRef.current;
      const preferredRange = savedComposerRangeRef.current?.cloneRange();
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
      if (composer) {
        focusCaretAfterRemovingComposerChip(
          composer,
          savedComposerRangeRef,
          insertAfter,
          insertBefore,
          preferredRange,
        );
      }
      syncDraftFromComposer();
    };

    const wireChipRemoveControl = (chipEl: HTMLElement) => {
      attachInlineImageChipClearButton(chipEl, removeChip);
    };

    return {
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

        const tail = insertComposerAttachmentChip(
          composer,
          savedComposerRangeRef,
          chip,
        );
        if (!tail) {
          syncDraftFromComposer();
          return null;
        }

        wireChipRemoveControl(chip);
        syncDraftFromComposer();
        setComposerLoadingAttachmentCount((n) => n + 1);
        return chip;
      },

      replaceWithUploadedImage: (
        chipEl: HTMLElement,
        viewPath: string,
        fileName: string,
        fileId?: string,
        mediaType: ComposerAttachmentMediaType = "image",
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
        chipEl.setAttribute("data-da-media-type", mediaType);
        if (fileId?.trim()) {
          chipEl.setAttribute("data-da-file-id", fileId.trim());
        } else {
          chipEl.removeAttribute("data-da-file-id");
        }

        const thumbWrap = document.createElement("span");
        thumbWrap.className = "design-assistant__inline-image-chip__thumb-wrap";

        if (mediaType === "video") {
          const videoBadge = document.createElement("span");
          videoBadge.className =
            "design-assistant__inline-image-chip__video-badge";
          videoBadge.setAttribute("aria-hidden", "true");
          videoBadge.textContent = "▶";
          thumbWrap.appendChild(videoBadge);
        } else {
          const img = document.createElement("img");
          img.className = "design-assistant__inline-image-chip__thumb";
          img.alt = "";
          img.draggable = false;
          img.src = viewPath;
          thumbWrap.appendChild(img);
        }

        const nameEl = document.createElement("span");
        nameEl.className = "design-assistant__inline-image-chip__name";
        nameEl.textContent = truncateFileName(fileName);
        nameEl.title = fileName;

        chipEl.append(thumbWrap, nameEl);

        if (mediaType === "image") {
          attachInlineImageChipHoverPreview(chipEl, viewPath);
        }

        wireChipRemoveControl(chipEl);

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

      removeChip,
    };
  }, [maxComposerChips, syncDraftFromComposer]);
  composerAttachmentRef.current = composerAttachment;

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
    trimComposerInlineChipsToMax(maxComposerChips);
  }, [maxComposerChips, trimComposerInlineChipsToMax]);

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
      const r = sel.getRangeAt(0);
      if (composer.contains(r.commonAncestorContainer)) {
        savedComposerRangeRef.current = r.cloneRange();
      }
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", onSelectionChange);
  }, []);

  const uploadAttachmentImage = useCallback(async (file: File) => {
    await assertImagePixelAspectRatioWithinLimit(file);
    return uploadSimpleImage(file);
  }, []);

  const uploadAttachmentFile = useCallback(
    async (file: File) => {
      if (inferAttachmentMediaTypeFromFile(file) === "image") {
        return uploadAttachmentImage(file);
      }
      return uploadSimpleImage(file);
    },
    [uploadAttachmentImage],
  );

  const onAttachmentFilesSelected = useCallback(
    async (files: File[]) => {
      if (!isAppUserLoggedIn()) {
        requestOpenHomeLoginDialog();
        return;
      }

      if (maxComposerChips <= 0) {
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

      const bridge = composerAttachment;
      let uploadedCount = 0;

      for (const file of attachmentFiles) {
        const composer = composerRef.current;
        if (
          !composer ||
          !canInsertComposerInlineImageChip(composer, maxComposerChips)
        ) {
          if (composerChipCount >= maxComposerChips) {
            showAppToast(
              `聊天框参考文件不超过${maxComposerChips}个`,
              "warning",
            );
          }
          break;
        }
        const chip = bridge.insertLoadingChip(file.name);
        if (!chip) {
          break;
        }
        try {
          const uploaded = await uploadAttachmentFile(file);
          const mediaType = inferAttachmentMediaTypeFromFile(file);
          bridge.replaceWithUploadedImage(
            chip,
            uploaded.viewPath,
            file.name,
            uploaded.fileId,
            mediaType,
          );
          uploadedCount += 1;
        } catch (err) {
          const message =
            err instanceof Error && err.message.trim()
              ? err.message
              : attachmentKind === "mixed"
              ? "附件上传失败"
              : attachmentKind === "video"
              ? "视频上传失败"
              : "图片上传失败";
          showAppToast(message, "error");
          bridge.removeChip(chip);
        }
      }

      if (uploadedCount > 0) {
        showAppToast(
          attachmentKind === "mixed"
            ? uploadedCount > 1
              ? `已上传 ${uploadedCount} 个附件`
              : "附件上传成功"
            : attachmentKind === "video"
            ? "视频上传成功"
            : IMAGE_UPLOAD_SUCCESS_MESSAGE,
          "success",
        );
      }
    },
    [
      attachmentFileExts,
      attachmentKind,
      composerAttachment,
      composerChipCount,
      maxComposerChips,
      uploadAttachmentFile,
    ],
  );

  const handleAttachmentInputChange = useCallback(
    (input: HTMLInputElement) => {
      const files = Array.from(input.files ?? []);
      input.value = "";
      if (files.length > 0) {
        void onAttachmentFilesSelected(files);
      }
    },
    [onAttachmentFilesSelected],
  );

  const openAttachmentPicker = useCallback(() => {
    if (maxComposerChips <= 0) {
      showAppToast("当前配置不支持附件", "warning");
      return;
    }
    if (composerAtChipLimit) {
      showAppToast(`聊天框参考文件不超过${maxComposerChips}个`, "warning");
      return;
    }
    attachmentFileInputRef.current?.click();
  }, [composerAtChipLimit, maxComposerChips]);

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
          }
          return;
        }
        const inserted = insertComposerSegmentsAtSavedRange(
          composer,
          allowedSegments,
          savedComposerRangeRef,
          {
            maxChips: maxComposerChips,
            ignoreChipLimit: true,
          },
        );
        if (inserted) {
          wireComposerInlineImageChipRemoveControls(composer, (chipEl) => {
            composerAttachmentRef.current?.removeChip(chipEl);
          });
          syncDraftFromComposer();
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
          const f = dt.files[i];
          if (isAllowedAttachmentFile(f, attachmentKind, attachmentFileExts)) {
            attachmentFiles.push(f);
          }
        }
      }

      if (attachmentFiles.length === 0) {
        return;
      }

      e.preventDefault();
      await onAttachmentFilesSelected(attachmentFiles);
    },
    [
      attachmentFileExts,
      attachmentKind,
      maxComposerChips,
      onAttachmentFilesSelected,
      syncDraftFromComposer,
    ],
  );

  const createComposerKeyDownHandler = useCallback(
    (onSubmit: () => void) => (e: React.KeyboardEvent<HTMLDivElement>) => {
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
        composerLoadingAttachmentCount > 0 ||
        composerRef.current?.querySelector(
          ".design-assistant__inline-image-chip--loading",
        )
      ) {
        return;
      }
      const hasText = draft.trim().length > 0;
      const hasVideoAttachment =
        composerRef.current != null &&
        countComposerVideoFileChips(composerRef.current) > 0;
      if (requiresVideoAttachment ? !hasVideoAttachment : !hasText) {
        return;
      }
      e.preventDefault();
      onSubmit();
    },
    [
      composerAttachment,
      composerLoadingAttachmentCount,
      draft,
      requiresVideoAttachment,
      syncDraftFromComposer,
    ],
  );

  const buildPendingComposerSegments = useCallback(() => {
    const composer = composerRef.current;
    if (!composer) {
      return [];
    }
    return snapshotComposerSegments(composer);
  }, []);

  const hasUploading =
    composerLoadingAttachmentCount > 0 ||
    Boolean(
      composerRef.current?.querySelector(
        ".design-assistant__inline-image-chip--loading",
      ),
    );

  /** 有文字或参考图且附件未在上传中时可发送 */
  const canSend =
    !hasUploading &&
    (requiresVideoAttachment
      ? composerVideoChipCount > 0
      : draft.trim().length > 0);
  const hasComposerVideoAttachment = composerVideoChipCount > 0;

  const resetComposer = useCallback(() => {
    const composer = composerRef.current;
    if (composer) {
      resetComposerWithCaretTail(composer, savedComposerRangeRef);
    }
    if (attachmentFileInputRef.current) {
      attachmentFileInputRef.current.value = "";
    }
    setDraft("");
    setComposerTextEmpty(true);
    setComposerChipCount(0);
    setComposerVideoChipCount(0);
    setComposerLoadingAttachmentCount(0);
  }, []);

  return {
    composerRef,
    attachmentFileInputRef,
    composerTextEmpty,
    composerTextLength: draft.length,
    composerAtChipLimit,
    maxComposerChips,
    hasComposerVideoAttachment,
    canSend,
    syncDraftFromComposer,
    openAttachmentPicker,
    handleAttachmentInputChange,
    handleComposerPaste,
    handleComposerBeforeInput,
    handleComposerCompositionStart,
    handleComposerCompositionEnd,
    handleComposerBlur,
    createComposerKeyDownHandler,
    buildPendingComposerSegments,
    hasUploading,
    resetComposer,
  };
};
