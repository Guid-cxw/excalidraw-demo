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
  type ChatPanelGenerationOptions,
  type ChatStreamNewApiResponse,
  type ChatStreamNewUserQuoteMdItem,
  type ChatStreamWbfhApiResponse,
  type ChatStreamWbfhRequestBody,
  type HbSkillBookItem,
  uploadSimpleImage,
  v1JsonRequestHeaders,
} from "../../../api/v1";
import { API_V1 } from "../../../api/v1Endpoints";
import {
  isV1UnauthorizedRedirectError,
  v1Fetch,
} from "../../../lib/app/v1Unauthorized";
import {
  isSupportedCanvasVideoUploadFile,
  resolveHbProjectIdForApi,
  updateAppV1UserBalanceFromApi,
} from "../../../lib";
import {
  buildCanvasMdSkillTextSceneFrame,
  insertCanvasMdBlock,
  insertDesignAssistantGeneratingPlaceholder,
  removeDesignAssistantCanvasPlaceholder,
  replaceDesignAssistantCanvasMediaFromStream,
  resolveCanvasMdSkillTextSceneFrame,
  resolveDesignAssistantStreamReplaceOptions,
} from "../../../lib";

import {
  activeGenerationSize,
  buildChatStreamNewRequestBody,
  modelPreferenceKindLabel,
  normalizeGenerationOptionsForActiveModel,
  patchGenerationSizeForMediaType,
  useChatAspectRatioOptionsForMediaType,
  useChatDurationOptionsForMediaType,
  useChatModelPreferenceSections,
  useChatResolutionOptionsForMediaType,
  useChatSkillsForMediaType,
  useHbSkillBookItems,
  type ModelPreferenceTab,
} from "../../../lib/app/hbTemplateDictionaries";
import {
  CHAT_VIDEO_PLACEHOLDER_RESOLUTION,
  resolveChatApiErrorMessage,
  resolveGenerationStreamNewFailureMessage,
  buildAssistantView,
  buildQuestionPlainTextFromSegments,
  outputTypeFromChatStreamNewApiType,
  resolveSkillBookApplyModelAndMediaType,
  resolveSkillBookStreamSendContext,
  getTextSkillSendCreditCost,
  isVideoStoryboardSkillBook,
  skillBookComposerPlaceholder,
  useSkillBookComposerState,
  type ChatTurn,
  type NewStreamPayload,
  type UserMessageSegment,
  type WbfhPayload,
} from "../../../lib";
import {
  formatDesignAssistantCnDate,
  modelTitleFromGenerationOptions,
  resolveAssistantReplyModelLabel,
} from "../../../lib";
import {
  ChatModelSkillIcon,
  ComposerCreditCostBadge,
  ComposerTextLengthCounter,
  SkillBookPopoverWrap,
  useComposerDraftSyncControls,
  useComposerSendCreditCost,
} from "../../composer";
import {
  AspectRatioShapeIcon,
  GenerationConfigToolIcon,
  PaperclipIcon,
  SendIcon,
  SkillBookIcon,
  ToolbarChevronDownIcon,
} from "../../icons";
import {
  resolveCanvasComposerMdRefByElementId,
  resolveFocusedCanvasComposerMdRef,
} from "../../../lib";
import {
  resolveCanvasMediaUploadForApi,
  resolveFocusedCanvasComposerMediaRef,
} from "../../../lib";
import {
  assertImagePixelAspectRatioWithinLimit,
  notifyImageUploadError,
  notifyImageUploadSuccess,
} from "../../../lib";

import {
  attachmentAcceptFromFileExts,
  attachmentFileMatchesExts,
  attachmentKindFromFileExts,
  attachInlineImageChipHoverPreview,
  attachInlineImageChipClearButton,
  attachInlineMdChipClearButton,
  wireComposerInlineImageChipRemoveControls,
  detachInlineImageChipClearButton,
  detachInlineMdChipClearButton,
  type DesignAssistantFooterAttachment,
  buildGhostCanvasImageChip,
  buildGhostCanvasMdChip,
  buildSolidCanvasMdChip,
  canInsertComposerInlineImageChip,
  canInsertComposerGhostImageChip,
  canInsertComposerMdChip,
  countComposerInlineImageChips,
  listComposerInlineImageChips,
  listComposerInlineMdChips,
  composerUserQuoteMdFromDom,
  detachInlineImageChipHoverPreview,
  findComposerGhostImageChip,
  findComposerGhostMdChip,
  findInlineImageChipAfterCaret,
  findInlineImageChipBeforeCaret,
  findInlineMdChipAfterCaret,
  findInlineMdChipBeforeCaret,
  findInlineMdChipsIntersectingSelection,
  deleteTextInComposerSelection,
  findInlineImageChipsIntersectingSelection,
  focusCaretAfterRemovingComposerChip,
  focusCaretInTail,
  composerAttachmentImagePairFromDom,
  COMPOSER_CARET_TAIL_CLASS,
  COMPOSER_MAX_TEXT_LENGTH,
  createComposerCaretTailElement,
  ensureComposerCaretTailAfterChip,
  getComposerDraftText,
  insertComposerAttachmentChip,
  insertComposerMdChip,
  insertComposerSegmentsAtSavedRange,
  insertComposerSegmentsIntoEmptyComposer,
  normalizeComposerTextWhenEmpty,
  parseComposerSegmentsFromClipboardData,
  readComposerChipMediaType,
  shouldShowComposerPlaceholder,
  truncateTextToComposerRemainingCapacity,
  userMessageSegmentsToPlainCopyText,
  removeComposerGhostImageChips,
  removeComposerGhostMdChips,
  removeInlineImagePreview,
  resetComposerWithCaretTail,
  resolveAttachmentUploadCount,
  snapshotComposerSegments,
  truncateFileName,
  normalizeAttachmentFileExts,
  isSupportedImageAttachmentFile,
  fileExtsAllowImage,
  fileExtsAllowVideo,
  inferAttachmentMediaTypeFromFile,
  filterComposerSegmentsForAttachmentRules,
  hasComposerSegmentsContent,
  isComposerSelectionValid,
  type ComposerAttachmentMediaType,
} from "../../../lib";

const COMPOSER_PLACEHOLDER = "请输入你的设计需求";

const TEXT_ONLY_COMPOSER_INPUT_TYPES = new Set([
  "insertText",
  "insertCompositionText",
  "insertReplacementText",
  "insertLineBreak",
  "insertParagraph",
  "deleteContentBackward",
  "deleteContentForward",
  "deleteWordBackward",
  "deleteWordForward",
  "deleteSoftLineBackward",
  "deleteSoftLineForward",
  "deleteHardLineBackward",
  "deleteHardLineForward",
]);

function isTextOnlyComposerInput(event: React.FormEvent<HTMLDivElement>) {
  const inputType = (event.nativeEvent as InputEvent).inputType;
  return (
    TEXT_ONLY_COMPOSER_INPUT_TYPES.has(inputType) ||
    inputType.startsWith("delete")
  );
}

function cloneComposerSelectionRange(
  composer: HTMLElement,
  mutatingNode?: Node,
): Range | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) {
    return null;
  }
  const range = sel.getRangeAt(0);
  if (
    !composer.contains(range.commonAncestorContainer) ||
    !composer.contains(range.startContainer) ||
    !composer.contains(range.endContainer)
  ) {
    return null;
  }
  if (
    mutatingNode &&
    (mutatingNode.contains(range.startContainer) ||
      mutatingNode.contains(range.endContainer))
  ) {
    return null;
  }
  return range.cloneRange();
}

function shouldRestoreComposerSelectionAfterChipMutation(
  range: Range | null,
  isComposing: boolean,
): boolean {
  return !!range && (isComposing || !range.collapsed);
}

function restoreComposerSelectionRange(
  composer: HTMLElement,
  savedRangeRef: React.MutableRefObject<Range | null>,
  range: Range | null,
): boolean {
  if (
    !range ||
    !range.startContainer.isConnected ||
    !range.endContainer.isConnected ||
    !composer.contains(range.commonAncestorContainer) ||
    !composer.contains(range.startContainer) ||
    !composer.contains(range.endContainer)
  ) {
    return false;
  }

  const sel = window.getSelection();
  if (!sel) {
    return false;
  }

  composer.focus({ preventScroll: true });
  sel.removeAllRanges();
  sel.addRange(range);
  savedRangeRef.current = range.cloneRange();
  return true;
}

function restoreComposerDraftTextIfCleared(
  composer: HTMLElement,
  savedRangeRef: React.MutableRefObject<Range | null>,
  draftTextBeforeMutation: string,
): boolean {
  if (!draftTextBeforeMutation || getComposerDraftText(composer).length > 0) {
    return false;
  }

  const hadFocus = document.activeElement === composer;
  const imageChips = listComposerInlineImageChips(composer);
  const mdChips = listComposerInlineMdChips(composer);

  composer.replaceChildren();
  for (const chip of imageChips) {
    composer.appendChild(chip);
  }
  for (const chip of mdChips) {
    composer.appendChild(chip);
  }
  composer.appendChild(document.createTextNode(draftTextBeforeMutation));
  const tail = createComposerCaretTailElement();
  composer.appendChild(tail);

  if (hadFocus) {
    composer.focus({ preventScroll: true });
    focusCaretInTail(tail, savedRangeRef);
  }

  return true;
}

function resolveUserQuoteMdForSend(
  composer: HTMLElement,
  excalidrawAPI: ExcalidrawImperativeAPI | null,
): ChatStreamNewUserQuoteMdItem[] {
  const fromDom = composerUserQuoteMdFromDom(composer);
  if (fromDom.length === 0) {
    return [];
  }
  const item = fromDom[0]!;
  const elementId =
    listComposerInlineMdChips(composer)
      .find(
        (chip) =>
          !chip.classList.contains("design-assistant__inline-md-chip--ghost"),
      )
      ?.getAttribute("data-da-canvas-element-id")
      ?.trim() ?? "";
  if (elementId && excalidrawAPI && !excalidrawAPI.isDestroyed) {
    const ref = resolveCanvasComposerMdRefByElementId(excalidrawAPI, elementId);
    if (ref) {
      return [{ md_name: ref.mdName, md_txt: ref.mdTxt }];
    }
  }
  return [item];
}

export type WelcomeCardApplyConfig = Pick<
  ChatPanelGenerationOptions,
  "model" | "resolution" | "imageSize"
> & {
  prompt: string;
};

export type DesignAssistantFooterHandle = {
  consumeEscape: () => boolean;
  /** 将提示词写入底部输入框并聚焦 */
  setComposerPrompt: (text: string) => void;
  /** 欢迎卡片点击：同步提示词与模型/清晰度/尺寸配置 */
  applyWelcomeCardConfig: (config: WelcomeCardApplyConfig) => void;
  /** 首页带入：按输入区 DOM 顺序还原文本、附件与 MD 胶囊 */
  applyInitialHomeComposer: (params: {
    segments: readonly UserMessageSegment[];
    selectedSkillBookId?: string;
    selectedSkillBookName?: string;
  }) => void;
  /** 触发与点击发送相同的发送流程 */
  submitComposer: () => void;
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
    const [composerVideoChipCount, setComposerVideoChipCount] = useState(0);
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
    const lockedComposerScrollTopRef = useRef<number | null>(null);
    const skipComposerCaretScrollRef = useRef(false);
    const composerScrollReviewModeRef = useRef(false);
    const composerPointerDownInScrollbarRef = useRef(false);
    const composerInlineImageChipCountRef = useRef(0);
    const composerAttachmentRefsRef = useRef({
      image: generationOptions.image,
      user_upload_file_ids: generationOptions.user_upload_file_ids,
    });

    useEffect(() => {
      composerAttachmentRefsRef.current = {
        image: generationOptions.image,
        user_upload_file_ids: generationOptions.user_upload_file_ids,
      };
    }, [generationOptions.image, generationOptions.user_upload_file_ids]);

    const restoreLockedComposerScrollTop = useCallback(() => {
      const composer = composerRef.current;
      const lockedScrollTop = lockedComposerScrollTopRef.current;
      if (!isSending || !composer || lockedScrollTop == null) {
        return;
      }
      const maxScrollTop = Math.max(
        0,
        composer.scrollHeight - composer.clientHeight,
      );
      composer.scrollTop = Math.min(lockedScrollTop, maxScrollTop);
    }, [isSending]);

    const scheduleLockedComposerScrollTopRestore = useCallback(() => {
      if (!isSending || lockedComposerScrollTopRef.current == null) {
        return;
      }
      requestAnimationFrame(() => {
        restoreLockedComposerScrollTop();
        window.setTimeout(restoreLockedComposerScrollTop, 50);
        window.setTimeout(restoreLockedComposerScrollTop, 150);
      });
    }, [isSending, restoreLockedComposerScrollTop]);

    const enterComposerScrollReviewMode = useCallback(
      (composer: HTMLDivElement) => {
        if (!isSending) {
          return;
        }
        composerScrollReviewModeRef.current = true;
        skipComposerCaretScrollRef.current = true;
        if (document.activeElement === composer) {
          composer.blur();
          window.getSelection()?.removeAllRanges();
        }
      },
      [isSending],
    );

    const handleComposerWheel = useCallback(
      (composer: HTMLDivElement, event: WheelEvent) => {
        event.stopPropagation();
        if (!isSending) {
          return;
        }

        const maxScrollTop = Math.max(
          0,
          composer.scrollHeight - composer.clientHeight,
        );
        if (maxScrollTop <= 0) {
          return;
        }

        event.preventDefault();
        enterComposerScrollReviewMode(composer);
        const deltaY =
          event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? event.deltaY * composer.clientHeight
            : event.deltaMode === WheelEvent.DOM_DELTA_LINE
            ? event.deltaY * 16
            : event.deltaY;
        const nextScrollTop = Math.min(
          maxScrollTop,
          Math.max(0, composer.scrollTop + deltaY),
        );
        composer.scrollTop = nextScrollTop;
        lockedComposerScrollTopRef.current = nextScrollTop;
        scheduleLockedComposerScrollTopRestore();
      },
      [
        enterComposerScrollReviewMode,
        isSending,
        scheduleLockedComposerScrollTopRestore,
      ],
    );

    const handleComposerPointerDown = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isSending) {
          return;
        }
        const composer = e.currentTarget;
        if (composer.scrollHeight <= composer.clientHeight) {
          return;
        }
        const rect = composer.getBoundingClientRect();
        if (e.clientX >= rect.right - 18) {
          composerPointerDownInScrollbarRef.current = true;
          enterComposerScrollReviewMode(composer);
          window.setTimeout(() => {
            composerPointerDownInScrollbarRef.current = false;
          }, 0);
          return;
        }
        composerPointerDownInScrollbarRef.current = false;
      },
      [enterComposerScrollReviewMode, isSending],
    );

    const handleComposerScroll = useCallback(
      (e: React.UIEvent<HTMLDivElement>) => {
        if (!isSending || !composerScrollReviewModeRef.current) {
          return;
        }
        lockedComposerScrollTopRef.current = e.currentTarget.scrollTop;
        skipComposerCaretScrollRef.current = true;
      },
      [isSending],
    );

    useEffect(() => {
      if (!isSending) {
        lockedComposerScrollTopRef.current = null;
        skipComposerCaretScrollRef.current = false;
        composerScrollReviewModeRef.current = false;
      }
    }, [isSending]);

    const resetComposerScrollLock = useCallback(() => {
      lockedComposerScrollTopRef.current = null;
      skipComposerCaretScrollRef.current = false;
      composerScrollReviewModeRef.current = false;
    }, []);

    useEffect(() => {
      const composer = composerRef.current;
      if (!composer) {
        return;
      }

      const onWheel = (event: WheelEvent) => {
        handleComposerWheel(composer, event);
      };

      composer.addEventListener("wheel", onWheel, { passive: false });
      return () => {
        composer.removeEventListener("wheel", onWheel);
      };
    }, [composerSession, handleComposerWheel]);

    const applyComposerSyncResult = useCallback(
      (result: {
        draftText: string;
        showPlaceholder: boolean;
        inlineImageChipCount: number;
        videoFileChipCount: number;
      }) => {
        composerInlineImageChipCountRef.current = result.inlineImageChipCount;
        setDraft(result.draftText);
        setComposerTextEmpty(result.showPlaceholder);
        setComposerChipCount(result.inlineImageChipCount);
        setComposerVideoChipCount(result.videoFileChipCount);
      },
      [],
    );
    const hideComposerPlaceholderDuringIme = useCallback(() => {
      setComposerTextEmpty(false);
    }, []);
    const {
      composerImeComposingRef,
      composerDomMutatingRef,
      syncDraftFromComposer,
      handleComposerBeforeInput,
      handleComposerCompositionStart,
      handleComposerCompositionEnd,
      handleComposerBlur,
    } = useComposerDraftSyncControls({
      composerRef,
      savedComposerRangeRef,
      applySyncResult: applyComposerSyncResult,
      hidePlaceholderDuringIme: hideComposerPlaceholderDuringIme,
      skipCaretScrollRef: skipComposerCaretScrollRef,
    });
    const syncComposerAttachmentRefsFromDom = useCallback(
      (
        composer: HTMLElement,
        options?: {
          textOnlyInput?: boolean;
          currentInlineImageChipCount?: number;
          previousInlineImageChipCount?: number;
        },
      ) => {
        const currentInlineImageChipCount =
          options?.currentInlineImageChipCount ??
          countComposerInlineImageChips(composer);
        const previousInlineImageChipCount =
          options?.previousInlineImageChipCount ??
          composerInlineImageChipCountRef.current;
        const cachedRefs = composerAttachmentRefsRef.current;
        if (
          options?.textOnlyInput &&
          currentInlineImageChipCount === previousInlineImageChipCount &&
          !(
            currentInlineImageChipCount === 0 &&
            (cachedRefs.image.length > 0 ||
              cachedRefs.user_upload_file_ids.length > 0)
          )
        ) {
          return;
        }

        const nextRefs =
          currentInlineImageChipCount === 0
            ? { image: [], user_upload_file_ids: [] }
            : composerAttachmentImagePairFromDom(composer);
        const sameImage =
          cachedRefs.image.length === nextRefs.image.length &&
          cachedRefs.image.every((p, i) => p === nextRefs.image[i]);
        const sameIds =
          cachedRefs.user_upload_file_ids.length ===
            nextRefs.user_upload_file_ids.length &&
          cachedRefs.user_upload_file_ids.every(
            (p, i) => p === nextRefs.user_upload_file_ids[i],
          );
        if (sameImage && sameIds) {
          return;
        }

        composerAttachmentRefsRef.current = {
          image: nextRefs.image,
          user_upload_file_ids: nextRefs.user_upload_file_ids,
        };
        onGenerationOptionsChange((prev) => {
          const prevSameImage =
            prev.image.length === nextRefs.image.length &&
            prev.image.every((p, i) => p === nextRefs.image[i]);
          const prevSameIds =
            prev.user_upload_file_ids.length ===
              nextRefs.user_upload_file_ids.length &&
            prev.user_upload_file_ids.every(
              (p, i) => p === nextRefs.user_upload_file_ids[i],
            );
          if (prevSameImage && prevSameIds) {
            return prev;
          }
          return {
            ...prev,
            image: nextRefs.image,
            user_upload_file_ids: nextRefs.user_upload_file_ids,
          };
        });
      },
      [onGenerationOptionsChange],
    );
    const composerAttachmentRef =
      useRef<DesignAssistantFooterAttachment | null>(null);
    const [composerLoadingAttachmentCount, setComposerLoadingAttachmentCount] =
      useState(0);
    const configMenuId = useId();
    const skillMenuId = useId();
    const skillPopoverTitleId = useId();
    const skillBookMenuId = useId();
    const skillBookPopoverTitleId = useId();

    const [configMenuOpen, setConfigMenuOpen] = useState(false);
    const [skillMenuOpen, setSkillMenuOpen] = useState(false);
    const [skillPrefType, setSkillPrefType] =
      useState<ModelPreferenceTab>("image");

    const {
      skillBookMenuOpen,
      setSkillBookMenuOpen,
      selectedSkillBookId,
      setSelectedSkillBookId,
      skillBookTypeFilter,
      setSkillBookTypeFilter,
      selectedSkillBook,
      filteredSkillBookItems,
      isTextSkillBookSelected,
      lockedMediaType: lockedModelPreferenceType,
      isVideoStoryboardSkillSelected,
      attachmentRuleSource,
      toggleSkillBookMenu,
      textSkillSendCreditCost,
      setTextSkillSendCreditCost,
    } = useSkillBookComposerState({ model: generationOptions.model });
    const skillBookItems = useHbSkillBookItems();

    const configWrapRef = useRef<HTMLDivElement | null>(null);
    const skillWrapRef = useRef<HTMLDivElement | null>(null);
    const skillBookWrapRef = useRef<HTMLDivElement | null>(null);
    const attachmentFileInputRef = useRef<HTMLInputElement | null>(null);
    const handleSendRef = useRef<() => Promise<void>>(async () => {});
    const pendingVideoStoryboardAttachmentPickerRef = useRef(false);
    const pendingSkillBookNameRef = useRef<string | null>(null);
    const solidifyCanvasGhostInFlightRef = useRef(false);
    /** 用户用退格等删掉画布虚化/固化胶囊后，在同一次选中内不再自动插回 */
    const dismissedCanvasComposerElementIdsRef = useRef<Set<string>>(new Set());
    const lastCanvasComposerSelectionIdRef = useRef<string | null>(null);
    const lastCanvasComposerMdSelectionIdRef = useRef<string | null>(null);
    const configMenuOpenRef = useRef(false);
    const skillMenuOpenRef = useRef(false);
    const skillBookMenuOpenRef = useRef(false);
    /** 发送/删占位期间始终用最新 API，避免闭包 api 已销毁导致 decoy 残留 */
    const excalidrawAPIRef = useRef(excalidrawAPI);
    excalidrawAPIRef.current = excalidrawAPI;

    useEffect(() => {
      configMenuOpenRef.current = configMenuOpen;
    }, [configMenuOpen]);

    useEffect(() => {
      skillMenuOpenRef.current = skillMenuOpen;
    }, [skillMenuOpen]);

    useEffect(() => {
      skillBookMenuOpenRef.current = skillBookMenuOpen;
    }, [skillBookMenuOpen]);

    useEffect(() => {
      if (!panelOpen) {
        setConfigMenuOpen(false);
        setSkillMenuOpen(false);
        setSkillBookMenuOpen(false);
      }
    }, [panelOpen, setSkillBookMenuOpen]);

    useEffect(() => {
      if (!configMenuOpen && !skillMenuOpen && !skillBookMenuOpen) {
        return;
      }
      const onPointerDown = (e: PointerEvent) => {
        const target = e.target as Node;
        const configNode = configWrapRef.current;
        const skillNode = skillWrapRef.current;
        const skillBookNode = skillBookWrapRef.current;
        if (configMenuOpen && configNode && !configNode.contains(target)) {
          setConfigMenuOpen(false);
        }
        if (skillMenuOpen && skillNode && !skillNode.contains(target)) {
          setSkillMenuOpen(false);
        }
        if (
          skillBookMenuOpen &&
          skillBookNode &&
          !skillBookNode.contains(target)
        ) {
          setSkillBookMenuOpen(false);
        }
      };
      document.addEventListener("pointerdown", onPointerDown, {
        capture: true,
      });
      return () =>
        document.removeEventListener("pointerdown", onPointerDown, {
          capture: true,
        });
    }, [
      configMenuOpen,
      setSkillBookMenuOpen,
      skillMenuOpen,
      skillBookMenuOpen,
    ]);

    const activeSkillTitle = modelTitleFromGenerationOptions(
      generationOptions.model,
    );

    const modelPreferenceSections = useChatModelPreferenceSections();
    const skillPrefSkills = useChatSkillsForMediaType(skillPrefType);
    const activeModelSkills = useChatSkillsForMediaType(generationOptions.type);

    const attachmentFileExts = useMemo(
      () => normalizeAttachmentFileExts(attachmentRuleSource?.fileExts),
      [attachmentRuleSource?.fileExts],
    );
    const attachmentKind = attachmentKindFromFileExts(attachmentFileExts);
    const attachmentAccept = attachmentAcceptFromFileExts(attachmentFileExts);
    const allowsCanvasMediaAttachment =
      fileExtsAllowImage(attachmentFileExts) ||
      fileExtsAllowVideo(attachmentFileExts);
    const composerPlaceholder = skillBookComposerPlaceholder(
      selectedSkillBook,
      COMPOSER_PLACEHOLDER,
    );

    const activeSkillKindLabel = modelPreferenceKindLabel(
      generationOptions.model,
    );
    const modelTypeButtonLabel =
      activeSkillKindLabel ??
      modelPreferenceSections.find(
        (section) => section.type === generationOptions.type,
      )?.label ??
      "图像";

    useEffect(() => {
      if (!skillMenuOpen) {
        return;
      }
      setSkillPrefType(lockedModelPreferenceType ?? generationOptions.type);
    }, [skillMenuOpen, generationOptions.type, lockedModelPreferenceType]);

    useEffect(() => {
      if (!lockedModelPreferenceType) {
        return;
      }
      setSkillPrefType(lockedModelPreferenceType);
    }, [lockedModelPreferenceType]);

    const aspectRatioOptions = useChatAspectRatioOptionsForMediaType(
      generationOptions.type,
      generationOptions.model,
    );
    const resolutionOptions = useChatResolutionOptionsForMediaType(
      generationOptions.type,
      generationOptions.model,
    );
    const durationOptions = useChatDurationOptionsForMediaType(
      generationOptions.type,
      generationOptions.model,
    );

    const activeGenerationSizeValue = useMemo(
      () => activeGenerationSize(generationOptions),
      [generationOptions],
    );

    const activeAspectLabel =
      aspectRatioOptions.find(
        (option) => option.value === activeGenerationSizeValue,
      )?.label ?? activeGenerationSizeValue;

    const hasAspectValue = aspectRatioOptions.some(
      (option) => option.value === activeGenerationSizeValue,
    );

    const activeResolutionLabel =
      resolutionOptions.find(
        (option) => option.value === generationOptions.resolution,
      )?.label ?? generationOptions.resolution;

    const hasResolutionValue = resolutionOptions.some(
      (option) => option.value === generationOptions.resolution,
    );

    const isVideoModel = generationOptions.type === "video";
    const maxComposerChips = resolveAttachmentUploadCount(
      attachmentRuleSource?.fileUploadCount,
    );

    const activeDurationLabel =
      durationOptions.find((option) => option.value === generationOptions.time)
        ?.label ?? `${generationOptions.time}秒`;

    const hasDurationValue = durationOptions.some(
      (option) => option.value === generationOptions.time,
    );
    const activeConfigLabel = isVideoModel
      ? [activeAspectLabel, activeResolutionLabel, activeDurationLabel]
          .filter(Boolean)
          .join(" / ")
      : [activeAspectLabel, activeResolutionLabel].filter(Boolean).join(" / ");
    const hasConfigValue = isVideoModel
      ? hasAspectValue || hasResolutionValue || hasDurationValue
      : hasAspectValue || hasResolutionValue;
    const attachmentDisabledByConfig = maxComposerChips <= 0;

    useEffect(() => {
      if (activeModelSkills.length === 0) {
        return;
      }
      onGenerationOptionsChange((prev) => {
        const next = normalizeGenerationOptionsForActiveModel(prev);
        return next.type === prev.type &&
          next.model === prev.model &&
          next.imageSize === prev.imageSize &&
          next.videoSize === prev.videoSize &&
          next.resolution === prev.resolution &&
          next.time === prev.time
          ? prev
          : next;
      });
    }, [
      aspectRatioOptions,
      activeModelSkills,
      durationOptions,
      onGenerationOptionsChange,
      resolutionOptions,
    ]);

    useEffect(() => {
      if (!isTextSkillBookSelected) {
        return;
      }
      setConfigMenuOpen(false);
      setSkillMenuOpen(false);
    }, [isTextSkillBookSelected]);

    const hasComposerVideoAttachment = composerVideoChipCount > 0;
    const canSendWithVideoAttachmentOnly =
      fileExtsAllowVideo(attachmentFileExts) && hasComposerVideoAttachment;
    const shouldPromptVideoAttachment =
      isVideoStoryboardSkillSelected &&
      maxComposerChips > 0 &&
      !hasComposerVideoAttachment &&
      composerLoadingAttachmentCount === 0;
    const canSend =
      composerLoadingAttachmentCount === 0 &&
      (isVideoStoryboardSkillSelected
        ? hasComposerVideoAttachment
        : draft.trim().length > 0 || canSendWithVideoAttachmentOnly);

    const { sendCreditCost, sendAriaLabel } = useComposerSendCreditCost(
      {
        mediaType: generationOptions.type,
        model: generationOptions.model,
        resolution: generationOptions.resolution,
        time: generationOptions.time,
        quality: generationOptions.quality,
      },
      textSkillSendCreditCost,
    );

    const composerAtChipLimit = composerChipCount >= maxComposerChips;

    const openAttachmentPicker = useCallback(() => {
      if (maxComposerChips <= 0) {
        if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
          excalidrawAPI.setToast({
            message: "当前配置不支持附件",
            variant: "warning",
            closable: true,
          });
        }
        return;
      }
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
      setConfigMenuOpen(false);
      setSkillMenuOpen(false);
      setSkillBookMenuOpen(false);
      attachmentFileInputRef.current?.click();
    }, [
      composerAtChipLimit,
      excalidrawAPI,
      maxComposerChips,
      setSkillBookMenuOpen,
    ]);

    useEffect(() => {
      if (!pendingVideoStoryboardAttachmentPickerRef.current) {
        return;
      }
      if (!isVideoStoryboardSkillSelected) {
        return;
      }
      pendingVideoStoryboardAttachmentPickerRef.current = false;
      openAttachmentPicker();
    }, [isVideoStoryboardSkillSelected, openAttachmentPicker]);

    const setComposerPrompt = useCallback((text: string) => {
      const composer = composerRef.current;
      if (!composer) {
        return;
      }
      const prompt = text.trim().slice(0, COMPOSER_MAX_TEXT_LENGTH);
      composer.replaceChildren();
      if (prompt) {
        composer.appendChild(document.createTextNode(prompt));
      }
      const tail = createComposerCaretTailElement();
      composer.appendChild(tail);
      setDraft(prompt);
      setComposerTextEmpty(shouldShowComposerPlaceholder(composer));
      composer.focus({ preventScroll: true });
      focusCaretInTail(tail, savedComposerRangeRef);
    }, []);

    const clearComposerDraftAndAttachments = useCallback(() => {
      const composer = composerRef.current;
      if (composer) {
        for (const chip of listComposerInlineImageChips(composer)) {
          detachInlineImageChipHoverPreview(chip);
        }
        for (const chip of listComposerInlineMdChips(composer)) {
          detachInlineMdChipClearButton(chip);
        }
        resetComposerWithCaretTail(composer, savedComposerRangeRef);
      }
      removeInlineImagePreview();
      setComposerLoadingAttachmentCount(0);
      composerInlineImageChipCountRef.current = 0;
      composerAttachmentRefsRef.current = {
        image: [],
        user_upload_file_ids: [],
      };
      setDraft("");
      setComposerTextEmpty(true);
      setComposerChipCount(0);
      setComposerVideoChipCount(0);
      onGenerationOptionsChange((prev) => ({
        ...prev,
        image: [],
        user_upload_file_ids: [],
      }));
    }, [onGenerationOptionsChange]);

    const removeSelectedSkillBook = useCallback(() => {
      clearComposerDraftAndAttachments();
      setSelectedSkillBookId(null);
      flushSync(() => {
        setComposerSession((n) => n + 1);
      });
    }, [clearComposerDraftAndAttachments, setSelectedSkillBookId]);

    const applySkillBookItem = useCallback(
      (item: HbSkillBookItem) => {
        const { model: nextModel, mediaType: nextMediaType } =
          resolveSkillBookApplyModelAndMediaType(item, modelPreferenceSections);

        if (nextModel || nextMediaType) {
          onGenerationOptionsChange((prev) => ({
            ...prev,
            ...(nextModel ? { model: nextModel } : {}),
            ...(nextMediaType ? { type: nextMediaType } : {}),
          }));
        }

        clearComposerDraftAndAttachments();
        setTextSkillSendCreditCost(getTextSkillSendCreditCost(item));
        setSelectedSkillBookId(item.id);
        setSkillBookMenuOpen(false);
        if (isVideoStoryboardSkillBook(item)) {
          pendingVideoStoryboardAttachmentPickerRef.current = true;
        }
      },
      [
        clearComposerDraftAndAttachments,
        modelPreferenceSections,
        onGenerationOptionsChange,
        setSkillBookMenuOpen,
        setSelectedSkillBookId,
        setTextSkillSendCreditCost,
      ],
    );

    const applyWelcomeCardConfig = useCallback(
      (config: WelcomeCardApplyConfig) => {
        onGenerationOptionsChange((prev) => ({
          ...prev,
          model: config.model,
          type: "image",
          resolution: config.resolution,
          imageSize: config.imageSize,
        }));
        setComposerPrompt(config.prompt);
      },
      [onGenerationOptionsChange, setComposerPrompt],
    );

    useEffect(() => {
      savedComposerRangeRef.current = null;
      setComposerLoadingAttachmentCount(0);
      composerInlineImageChipCountRef.current = 0;
      composerAttachmentRefsRef.current = {
        image: [],
        user_upload_file_ids: [],
      };
      dismissedCanvasComposerElementIdsRef.current.clear();
      lastCanvasComposerSelectionIdRef.current = null;
      setDraft("");
      setComposerTextEmpty(true);
      setComposerChipCount(0);
      setComposerVideoChipCount(0);
      setSelectedSkillBookId(null);
      setSkillBookTypeFilter(1);
    }, [composerSession, setSelectedSkillBookId, setSkillBookTypeFilter]);

    useEffect(() => {
      if (!panelOpen) {
        return;
      }
      const onSelectionChange = () => {
        if (composerDomMutatingRef.current) {
          return;
        }
        const composer = composerRef.current;
        if (!composer) {
          return;
        }
        const sel = window.getSelection();
        if (!sel?.rangeCount) {
          return;
        }
        const r = sel.getRangeAt(0);
        if (!composer.contains(r.commonAncestorContainer)) {
          return;
        }
        if (!isComposerSelectionValid(composer)) {
          return;
        }
        savedComposerRangeRef.current = r.cloneRange();
      };
      document.addEventListener("selectionchange", onSelectionChange);
      return () =>
        document.removeEventListener("selectionchange", onSelectionChange);
    }, [composerDomMutatingRef, panelOpen, composerSession]);

    const composerAttachment = useMemo<DesignAssistantFooterAttachment>(() => {
      const removeChip = (chipEl: HTMLElement) => {
        detachInlineImageChipHoverPreview(chipEl);
        detachInlineImageChipClearButton(chipEl);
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
        resetComposerScrollLock();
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
          thumbWrap.className =
            "design-assistant__inline-image-chip__thumb-wrap";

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
            resetComposerScrollLock();
            syncDraftFromComposer();
            return null;
          }

          wireChipRemoveControl(chip);
          resetComposerScrollLock();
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
          const preservedRange = cloneComposerSelectionRange(composer, chipEl);
          const draftTextBeforeMutation = getComposerDraftText(composer);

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
          thumbWrap.className =
            "design-assistant__inline-image-chip__thumb-wrap";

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

          const restoredClearedText = restoreComposerDraftTextIfCleared(
            composer,
            savedComposerRangeRef,
            draftTextBeforeMutation,
          );
          const shouldRestoreSelection =
            shouldRestoreComposerSelectionAfterChipMutation(
              preservedRange,
              composerImeComposingRef.current,
            );
          if (
            !restoredClearedText &&
            (!shouldRestoreSelection ||
              !restoreComposerSelectionRange(
                composer,
                savedComposerRangeRef,
                preservedRange,
              )) &&
            tail
          ) {
            composer.focus({ preventScroll: true });
            focusCaretInTail(tail, savedComposerRangeRef);
          }
          resetComposerScrollLock();
          syncDraftFromComposer();
        },

        removeChip,
      };
    }, [
      composerImeComposingRef,
      maxComposerChips,
      onGenerationOptionsChange,
      resetComposerScrollLock,
      syncDraftFromComposer,
    ]);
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

    const isAllowedAttachmentFile = useCallback(
      (file: File): boolean => {
        if (!attachmentFileMatchesExts(file, attachmentFileExts)) {
          return false;
        }
        if (attachmentKind === "video") {
          return isSupportedCanvasVideoUploadFile(file);
        }
        if (attachmentKind === "mixed") {
          return (
            isSupportedCanvasVideoUploadFile(file) ||
            isSupportedImageAttachmentFile(file)
          );
        }
        if (attachmentKind === "image") {
          return isSupportedImageAttachmentFile(file);
        }
        return false;
      },
      [attachmentFileExts, attachmentKind],
    );

    const uploadAttachmentFile = useCallback(async (file: File) => {
      if (inferAttachmentMediaTypeFromFile(file) === "image") {
        await assertImagePixelAspectRatioWithinLimit(file);
      }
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
          const ghostMediaType = readComposerChipMediaType(ghost);
          const isVideoGhost = ghostMediaType === "video";
          const fileName =
            nameEl?.getAttribute("title")?.trim() ||
            nameEl?.textContent?.trim() ||
            (isVideoGhost ? "画布视频" : "画布图片");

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
            const thumbWrap = document.createElement("span");
            thumbWrap.className =
              "design-assistant__inline-image-chip__thumb-wrap";
            const spinner = document.createElement("span");
            spinner.className = "design-assistant__inline-image-chip__spinner";
            spinner.setAttribute("aria-hidden", "true");
            thumbWrap.appendChild(spinner);
            const label = document.createElement("span");
            label.className = "design-assistant__inline-image-chip__name";
            label.textContent = truncateFileName(fileName);
            label.title = fileName;
            ghost.append(thumbWrap, label);
            setComposerLoadingAttachmentCount((n) => n + 1);

            try {
              const resolved = await resolveCanvasMediaUploadForApi(
                excalidrawAPI,
                elementId,
                ghostMediaType,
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

          const solidMediaType: ComposerAttachmentMediaType = ghostMediaType;
          composerAttachment.replaceWithUploadedImage(
            ghost,
            viewPath,
            fileName,
            fileId || undefined,
            solidMediaType,
          );
          if (solidMediaType === "image") {
            appendSolidifiedViewPath(viewPath, fileId || undefined);
          }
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

    const removeMdChip = useCallback(
      (chipEl: HTMLElement) => {
        detachInlineMdChipClearButton(chipEl);
        const canvasElementId =
          chipEl.getAttribute("data-da-canvas-element-id")?.trim() ??
          chipEl.dataset.daCanvasElementId?.trim() ??
          "";
        if (canvasElementId) {
          dismissedCanvasComposerElementIdsRef.current.add(canvasElementId);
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
      },
      [syncDraftFromComposer],
    );

    const applyInitialHomeComposer = useCallback(
      (params: {
        segments: readonly UserMessageSegment[];
        selectedSkillBookId?: string;
        selectedSkillBookName?: string;
      }) => {
        const composer = composerRef.current;
        if (!composer || params.segments.length === 0) {
          return;
        }

        if (params.selectedSkillBookId?.trim()) {
          setSelectedSkillBookId(params.selectedSkillBookId.trim());
        }
        if (params.selectedSkillBookName?.trim()) {
          pendingSkillBookNameRef.current = params.selectedSkillBookName.trim();
        }

        insertComposerSegmentsIntoEmptyComposer(
          composer,
          params.segments,
          savedComposerRangeRef,
          {
            maxChips: maxComposerChips,
            ignoreChipLimit: true,
          },
        );

        wireComposerInlineImageChipRemoveControls(composer, (chipEl) => {
          composerAttachmentRef.current?.removeChip(chipEl);
        });
        for (const chip of listComposerInlineMdChips(composer)) {
          attachInlineMdChipClearButton(chip, removeMdChip);
        }

        const refs = composerAttachmentImagePairFromDom(composer);
        onGenerationOptionsChange((prev) => ({
          ...prev,
          image: refs.image,
          user_upload_file_ids: refs.user_upload_file_ids,
        }));
        syncDraftFromComposer();
        composer.focus({ preventScroll: true });
        const caretTail = composer.querySelector(
          `.${COMPOSER_CARET_TAIL_CLASS}`,
        );
        if (caretTail) {
          focusCaretInTail(caretTail as HTMLElement, savedComposerRangeRef);
        }
      },
      [
        maxComposerChips,
        onGenerationOptionsChange,
        removeMdChip,
        setSelectedSkillBookId,
        syncDraftFromComposer,
      ],
    );

    useImperativeHandle(
      ref,
      () => ({
        consumeEscape: () => {
          if (configMenuOpenRef.current) {
            setConfigMenuOpen(false);
            return true;
          }
          if (skillMenuOpenRef.current) {
            setSkillMenuOpen(false);
            return true;
          }
          if (skillBookMenuOpenRef.current) {
            setSkillBookMenuOpen(false);
            return true;
          }
          return false;
        },
        setComposerPrompt,
        applyWelcomeCardConfig,
        applyInitialHomeComposer,
        submitComposer: () => {
          void handleSendRef.current();
        },
      }),
      [
        applyInitialHomeComposer,
        applyWelcomeCardConfig,
        setComposerPrompt,
        setSkillBookMenuOpen,
      ],
    );

    const solidifyCanvasMdGhostChips = useCallback(() => {
      const composer = composerRef.current;
      if (!composer) {
        return;
      }
      const ghosts = Array.from(
        composer.querySelectorAll<HTMLElement>(
          ".design-assistant__inline-md-chip--ghost",
        ),
      );
      if (ghosts.length === 0) {
        return;
      }

      for (const ghost of ghosts) {
        if (!composer.contains(ghost)) {
          continue;
        }
        const elementId =
          ghost.getAttribute("data-da-canvas-element-id")?.trim() ??
          ghost.dataset.daCanvasElementId?.trim() ??
          "";
        let mdName =
          ghost.getAttribute("data-da-md-name")?.trim() ??
          ghost.dataset.daMdName?.trim() ??
          "";
        let mdTxt =
          ghost.getAttribute("data-da-md-txt") ?? ghost.dataset.daMdTxt ?? "";

        if (elementId && excalidrawAPI && !excalidrawAPI.isDestroyed) {
          const ref = resolveCanvasComposerMdRefByElementId(
            excalidrawAPI,
            elementId,
          );
          if (ref) {
            mdName = ref.mdName;
            mdTxt = ref.mdTxt;
          }
        }

        if (!mdName && !mdTxt.trim()) {
          ghost.remove();
          syncDraftFromComposer();
          continue;
        }

        const preservedRange = cloneComposerSelectionRange(composer, ghost);
        const draftTextBeforeMutation = getComposerDraftText(composer);
        const solid = buildSolidCanvasMdChip({
          elementId,
          mdName: mdName || "MD文档",
          mdTxt,
        });
        attachInlineMdChipClearButton(solid, removeMdChip);
        ghost.replaceWith(solid);
        const tail = ensureComposerCaretTailAfterChip(solid);
        const restoredClearedText = restoreComposerDraftTextIfCleared(
          composer,
          savedComposerRangeRef,
          draftTextBeforeMutation,
        );
        if (document.activeElement === composer) {
          const shouldRestoreSelection =
            shouldRestoreComposerSelectionAfterChipMutation(
              preservedRange,
              composerImeComposingRef.current,
            );
          if (
            !restoredClearedText &&
            (!shouldRestoreSelection ||
              !restoreComposerSelectionRange(
                composer,
                savedComposerRangeRef,
                preservedRange,
              ))
          ) {
            focusCaretInTail(tail, savedComposerRangeRef);
          }
        }
      }
      syncDraftFromComposer();
    }, [
      composerImeComposingRef,
      excalidrawAPI,
      removeMdChip,
      syncDraftFromComposer,
    ]);

    const syncCanvasMdGhostChip = useCallback(() => {
      const composer = composerRef.current;
      if (!panelOpen || !composer) {
        return;
      }

      const mdRef = resolveFocusedCanvasComposerMdRef(excalidrawAPI);
      if (!mdRef) {
        if (lastCanvasComposerMdSelectionIdRef.current) {
          dismissedCanvasComposerElementIdsRef.current.delete(
            lastCanvasComposerMdSelectionIdRef.current,
          );
          lastCanvasComposerMdSelectionIdRef.current = null;
        }
        removeComposerGhostMdChips(composer);
        syncDraftFromComposer();
        return;
      }

      if (lastCanvasComposerMdSelectionIdRef.current !== mdRef.elementId) {
        dismissedCanvasComposerElementIdsRef.current.delete(mdRef.elementId);
        lastCanvasComposerMdSelectionIdRef.current = mdRef.elementId;
      }

      if (dismissedCanvasComposerElementIdsRef.current.has(mdRef.elementId)) {
        removeComposerGhostMdChips(composer);
        syncDraftFromComposer();
        return;
      }

      const solidForElement = composer.querySelector<HTMLElement>(
        `.design-assistant__inline-md-chip--ready[data-da-canvas-element-id="${mdRef.elementId}"]`,
      );
      if (solidForElement) {
        removeComposerGhostMdChips(composer);
        syncDraftFromComposer();
        return;
      }

      const composerFocused = document.activeElement === composer;
      if (composerFocused) {
        const pendingGhost = findComposerGhostMdChip(composer, mdRef.elementId);
        if (pendingGhost) {
          solidifyCanvasMdGhostChips();
          syncDraftFromComposer();
          return;
        }
      }

      const existing = findComposerGhostMdChip(composer, mdRef.elementId);
      if (existing) {
        syncDraftFromComposer();
        return;
      }

      if (!canInsertComposerMdChip(composer)) {
        syncDraftFromComposer();
        return;
      }

      removeComposerGhostMdChips(composer);

      const chip = buildGhostCanvasMdChip({
        elementId: mdRef.elementId,
        mdName: mdRef.mdName,
        mdTxt: mdRef.mdTxt,
      });
      insertComposerMdChip(composer, savedComposerRangeRef, chip, {
        focusComposer: false,
      });
      syncDraftFromComposer();
    }, [
      excalidrawAPI,
      panelOpen,
      solidifyCanvasMdGhostChips,
      syncDraftFromComposer,
    ]);

    const syncCanvasGhostChip = useCallback(() => {
      const composer = composerRef.current;
      if (!panelOpen || !composer) {
        return;
      }

      if (!allowsCanvasMediaAttachment) {
        removeComposerGhostImageChips(composer);
        syncDraftFromComposer();
        return;
      }

      const canvasRef =
        attachmentKind === "mixed"
          ? resolveFocusedCanvasComposerMediaRef(excalidrawAPI, "video") ??
            resolveFocusedCanvasComposerMediaRef(excalidrawAPI, "image")
          : resolveFocusedCanvasComposerMediaRef(excalidrawAPI, attachmentKind);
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
        // 切换到另一张画布图时，允许为新选中项重新展示虚化胶囊（同一张图内在删除后仍保持 dismissed）
        dismissedCanvasComposerElementIdsRef.current.delete(
          canvasRef.elementId,
        );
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
        const pendingGhost = findComposerGhostImageChip(
          composer,
          canvasRef.elementId,
        );
        if (pendingGhost) {
          void solidifyCanvasGhostChips();
          syncDraftFromComposer();
          return;
        }
      }

      const existing = findComposerGhostImageChip(
        composer,
        canvasRef.elementId,
      );
      if (existing) {
        syncDraftFromComposer();
        return;
      }

      if (!canInsertComposerGhostImageChip(composer, maxComposerChips)) {
        syncDraftFromComposer();
        return;
      }

      removeComposerGhostImageChips(composer);

      const chip = buildGhostCanvasImageChip({
        elementId: canvasRef.elementId,
        fileName: canvasRef.fileName,
        viewPath: canvasRef.viewPath,
        fileId: canvasRef.fileId,
        mediaType: canvasRef.mediaType,
        ...(canvasRef.mediaType === "image"
          ? { previewSrc: canvasRef.previewSrc }
          : {}),
      });
      insertComposerAttachmentChip(composer, savedComposerRangeRef, chip, {
        focusComposer: false,
      });
      syncDraftFromComposer();
    }, [
      allowsCanvasMediaAttachment,
      attachmentKind,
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
      syncCanvasMdGhostChip();
      const unsubChange = excalidrawAPI.onChange(() => {
        syncCanvasGhostChip();
        syncCanvasMdGhostChip();
      });
      return () => {
        unsubChange();
      };
    }, [
      excalidrawAPI,
      panelOpen,
      syncCanvasGhostChip,
      syncCanvasMdGhostChip,
      composerSession,
    ]);

    const onAttachmentFilesSelected = useCallback(
      async (e: React.ChangeEvent<HTMLInputElement>) => {
        const input = e.target;
        const files = Array.from(input.files ?? []).filter(
          isAllowedAttachmentFile,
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
              const uploaded = await uploadAttachmentFile(file);
              if (!composerRef.current?.contains(chip)) {
                continue;
              }
              const viewPath = uploaded.viewPath;
              const fid = uploaded.fileId.trim();
              const mediaType = inferAttachmentMediaTypeFromFile(file);
              bridge.replaceWithUploadedImage(
                chip,
                viewPath,
                file.name,
                uploaded.fileId,
                mediaType,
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
            const uploaded = await uploadAttachmentFile(file);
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
        isAllowedAttachmentFile,
        maxComposerChips,
        notifyAttachmentUploadError,
        notifyAttachmentUploadSuccess,
        onGenerationOptionsChange,
        uploadAttachmentFile,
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
            for (const seg of allowedSegments) {
              if (seg.type === "chip") {
                appendSolidifiedViewPath(seg.viewPath, seg.fileId);
              }
            }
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
            if (file && isAllowedAttachmentFile(file)) {
              attachmentFiles.push(file);
            }
          }
        }
        if (attachmentFiles.length === 0 && dt.files?.length) {
          for (let i = 0; i < dt.files.length; i++) {
            const f = dt.files[i];
            if (isAllowedAttachmentFile(f)) {
              attachmentFiles.push(f);
            }
          }
        }

        if (attachmentFiles.length === 0) {
          e.preventDefault();
          if (!composer) {
            return;
          }
          const text = truncateTextToComposerRemainingCapacity(
            dt.getData("text/plain"),
            composer,
          );
          if (text) {
            document.execCommand("insertText", false, text);
            syncDraftFromComposer();
          }
          return;
        }

        e.preventDefault();
        const bridge = composerAttachment;
        let uploadedCount = 0;
        for (const file of attachmentFiles) {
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
            const uploaded = await uploadAttachmentFile(file);
            if (composerRef.current?.contains(chip)) {
              const mediaType = inferAttachmentMediaTypeFromFile(file);
              bridge.replaceWithUploadedImage(
                chip,
                uploaded.viewPath,
                file.name,
                uploaded.fileId,
                mediaType,
              );
            } else {
              continue;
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
        attachmentFileExts,
        attachmentKind,
        composerAttachment,
        isAllowedAttachmentFile,
        maxComposerChips,
        notifyAttachmentUploadError,
        notifyAttachmentUploadSuccess,
        onGenerationOptionsChange,
        syncDraftFromComposer,
        uploadAttachmentFile,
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
        syncDraftFromComposer({ force: true });
        await solidifyCanvasGhostChips();
        solidifyCanvasMdGhostChips();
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
        buildQuestionPlainTextFromSegments(userSegments).trim();
      const composerRefs = composer
        ? composerAttachmentImagePairFromDom(composer)
        : {
            image: generationOptions.image,
            video: [],
            user_upload_file_ids: generationOptions.user_upload_file_ids,
            file_id_names: generationOptions.image.map((_, index) => ({
              file_id: generationOptions.user_upload_file_ids[index] ?? "",
              file_name: "",
            })),
          };
      const hasAttachmentRefs =
        composerRefs.image.length > 0 || composerRefs.video.length > 0;
      const userQuoteMd = composer
        ? resolveUserQuoteMdForSend(composer, excalidrawAPI)
        : [];
      if (!apiQuestion && !hasAttachmentRefs) {
        return;
      }

      const turnId = crypto.randomUUID();
      const sizeAtSend = activeGenerationSize(generationOptions);
      const imageResolutionAtSend = generationOptions.resolution;
      const modelAtSend = generationOptions.model;
      const mediaTypeAtSend = generationOptions.type;
      const conversationIdAtSend =
        generationOptions.conversationId?.trim() ?? "";
      const {
        skillsConfigId: skillsConfigIdAtSend,
        skillName: skillNameAtSend,
      } = resolveSkillBookStreamSendContext(
        selectedSkillBookId,
        selectedSkillBook,
        skillBookItems,
        pendingSkillBookNameRef.current,
      );
      pendingSkillBookNameRef.current = null;
      const isTextSkillAtSend = isTextSkillBookSelected;
      const selectedSkillTypeAtSend = selectedSkillBook?.skill_type ?? null;
      const modelLabelAtSend = resolveAssistantReplyModelLabel(modelAtSend, {
        skillsName: skillNameAtSend,
        skillsType: selectedSkillTypeAtSend,
      });

      setIsSending(true);
      onChatTurnsChange((prev) => [
        ...prev,
        {
          id: turnId,
          user: userSegments,
          assistant: { phase: "typing" },
          mediaType: mediaTypeAtSend,
          imageAspect: sizeAtSend,
          modelMeta: {
            mediaType: mediaTypeAtSend,
            skillsType: selectedSkillTypeAtSend,
            size: sizeAtSend,
            resolution: generationOptions.resolution,
            durationSeconds:
              mediaTypeAtSend === "video" ? generationOptions.time : undefined,
          },
        },
      ]);

      const scrollChatToEnd = (options?: { force?: boolean }) => {
        if (onScrollChatAfterUpdate) {
          void Promise.resolve(
            onScrollChatAfterUpdate("smooth", options),
          ).finally(scheduleLockedComposerScrollTopRestore);
          return;
        }
        queueMicrotask(() => {
          chatScrollEndRef.current?.scrollIntoView({
            block: "end",
            behavior: "smooth",
          });
          scheduleLockedComposerScrollTopRestore();
        });
      };
      scrollChatToEnd({ force: true });

      const newBody = buildChatStreamNewRequestBody(generationOptions, {
        question: apiQuestion,
        chat_type: 1,
        skillsConfigId: skillsConfigIdAtSend,
        video: composerRefs.video,
        file_id_names: composerRefs.file_id_names,
        user_quote_md: userQuoteMd,
        hbProjectId: resolveHbProjectIdForApi(),
        image: composerRefs.image,
        user_upload_file_ids: composerRefs.user_upload_file_ids,
      });

      flushSync(() => {
        setDraft("");
        setComposerSession((n) => n + 1);
      });

      const placeholderResolutionAtSend =
        mediaTypeAtSend === "video"
          ? CHAT_VIDEO_PLACEHOLDER_RESOLUTION
          : imageResolutionAtSend;

      const placeholderInsertApi = excalidrawAPIRef.current;
      const textSkillPlaceholderSceneFrame =
        isTextSkillAtSend && placeholderInsertApi
          ? resolveCanvasMdSkillTextSceneFrame(placeholderInsertApi)
          : undefined;
      const canvasPlaceholderId = placeholderInsertApi
        ? await insertDesignAssistantGeneratingPlaceholder(
            placeholderInsertApi,
            isTextSkillAtSend ? "1:1" : sizeAtSend,
            isTextSkillAtSend ? undefined : placeholderResolutionAtSend,
            textSkillPlaceholderSceneFrame,
          )
        : null;

      let canvasImageReady = false;

      const resolveCanvasApi = (): ExcalidrawImperativeAPI | null => {
        const fromRef = excalidrawAPIRef.current;
        if (fromRef && !fromRef.isDestroyed) {
          return fromRef;
        }
        if (placeholderInsertApi && !placeholderInsertApi.isDestroyed) {
          return placeholderInsertApi;
        }
        return null;
      };

      const removeCanvasPlaceholder = () => {
        if (canvasImageReady || !canvasPlaceholderId) {
          return;
        }
        const run = () => {
          removeDesignAssistantCanvasPlaceholder(
            resolveCanvasApi(),
            canvasPlaceholderId,
          );
        };
        run();
        queueMicrotask(run);
      };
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
                  modelMeta:
                    newStreamPayload && newStreamPayload.ok
                      ? {
                          mediaType: turn.modelMeta?.mediaType ?? turn.mediaType,
                          size: turn.modelMeta?.size,
                          resolution: turn.modelMeta?.resolution,
                          durationSeconds: turn.modelMeta?.durationSeconds,
                          skillsType:
                            newStreamPayload.skillsType ??
                            turn.modelMeta?.skillsType,
                        }
                      : turn.modelMeta,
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
                hbProjectId: resolveHbProjectIdForApi(),
              };
              const wbfhRes = await v1Fetch(API_V1.CHAT_STREAM_WBFH, {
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
            } catch (error) {
              if (isV1UnauthorizedRedirectError(error)) {
                return;
              }
              wbfhPayload = {
                ok: false,
                message: resolveChatApiErrorMessage(null),
              };
              flushAssistant();
              removeCanvasPlaceholder();
            }
          })(),
          (async () => {
            let newStreamResponse: Response | undefined;
            try {
              newStreamResponse = await v1Fetch(API_V1.CHAT_STREAM_NEW, {
                method: "POST",
                headers: v1JsonRequestHeaders(),
                body: JSON.stringify(newBody),
              });
              const newStreamResponseJson =
                (await newStreamResponse.json()) as ChatStreamNewApiResponse;
              newSentOk =
                newStreamResponse.ok && newStreamResponseJson.success === true;

              if (
                !newStreamResponse.ok ||
                newStreamResponseJson.success !== true ||
                !newStreamResponseJson.data
              ) {
                newStreamPayload = {
                  ok: false,
                  message: resolveGenerationStreamNewFailureMessage({
                    httpStatus: newStreamResponse.status,
                    apiMessage: newStreamResponseJson.message,
                  }),
                };
                flushAssistant();
                removeCanvasPlaceholder();
                return;
              }

              const newStreamResponseData = newStreamResponseJson.data;
              updateAppV1UserBalanceFromApi({
                balance: newStreamResponseData.balance,
                balance_points: newStreamResponseData.balance_points,
              });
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
              const outputType = outputTypeFromChatStreamNewApiType(
                newStreamResponseData.type,
              );

              if (!urlRaw) {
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

              const modelLabel = resolveAssistantReplyModelLabel(modelAtSend, {
                skillsName: newStreamResponseData.skillsName ?? skillNameAtSend,
                skillsType:
                  newStreamResponseData.skillsType ?? selectedSkillTypeAtSend,
              });
              const streamFileId = newStreamResponseData.fileId;
              newStreamPayload = {
                ok: true,
                imageUrl: urlRaw,
                outputType,
                modelLabel: modelLabel || modelLabelAtSend,
                skillsType:
                  newStreamResponseData.skillsType ?? selectedSkillTypeAtSend,
                ...(outputType === "image" && dataUrlRaw
                  ? { apiDataUrl: dataUrlRaw }
                  : {}),
                ...(streamFileId ? { fileId: streamFileId } : {}),
              };
              const wbfhForCanvasTitle = wbfhPayload as WbfhPayload | null;
              const mergedCanvasTitle = wbfhForCanvasTitle?.ok
                ? wbfhForCanvasTitle.text02.trim()
                : "";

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
                      ? resolveDesignAssistantStreamReplaceOptions(
                          sizeAtSend,
                          phEl,
                        )
                      : undefined;
                  const textSkillMdInsertOptions = isTextSkillAtSend
                    ? {
                        sceneFrame:
                          phEl && phEl.type === "image"
                            ? buildCanvasMdSkillTextSceneFrame(
                                phEl.x + phEl.width / 2,
                                phEl.y + phEl.height / 2,
                              )
                            : textSkillPlaceholderSceneFrame,
                        lockSceneSize: true as const,
                      }
                    : replaceOptions;
                  if (outputType === "markdown") {
                    removeCanvasPlaceholder();
                    insertCanvasMdBlock(
                      excalidrawAPI,
                      urlRaw,
                      textSkillMdInsertOptions,
                    );
                  } else {
                    await replaceDesignAssistantCanvasMediaFromStream(
                      excalidrawAPI,
                      canvasPlaceholderId,
                      outputType,
                      urlRaw,
                      dataUrlRaw,
                      mergedCanvasTitle,
                      streamFileId,
                      replaceOptions,
                    );
                  }
                  canvasImageReady = true;
                } else if (outputType === "markdown") {
                  removeCanvasPlaceholder();
                  if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
                    insertCanvasMdBlock(
                      excalidrawAPI,
                      urlRaw,
                      isTextSkillAtSend
                        ? {
                            sceneFrame: textSkillPlaceholderSceneFrame,
                            lockSceneSize: true,
                          }
                        : undefined,
                    );
                    canvasImageReady = true;
                  }
                } else if (!dataUrlRaw && outputType !== "video") {
                  removeCanvasPlaceholder();
                  if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
                    excalidrawAPI.setToast({
                      message: resolveChatApiErrorMessage(
                        newStreamResponseJson.message,
                      ),
                      variant: "error",
                      closable: true,
                    });
                  }
                }
              } catch {
                removeCanvasPlaceholder();
                if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
                  excalidrawAPI.setToast({
                    message:
                      outputType === "markdown"
                        ? "MD 文本插入画布失败"
                        : outputType === "video"
                        ? "视频插入画布失败"
                        : "图片插入画布失败",
                    variant: "error",
                    closable: true,
                  });
                }
              }
              flushAssistant();
            } catch (error) {
              if (isV1UnauthorizedRedirectError(error)) {
                return;
              }
              newStreamPayload = {
                ok: false,
                message: resolveGenerationStreamNewFailureMessage({
                  httpStatus: newStreamResponse?.status,
                  error,
                }),
              };
              flushAssistant();
              removeCanvasPlaceholder();
            }
          })(),
        ]);

        if (mouseLogIdForWriting && wbfhDataForWritingLog) {
          void v1Fetch(API_V1.CHAT_MOUSE_LOG_WRITING, {
            method: "POST",
            headers: v1JsonRequestHeaders(),
            body: JSON.stringify({
              mouseLogId: mouseLogIdForWriting,
              writing: JSON.stringify(wbfhDataForWritingLog),
            }),
          }).catch((error) => {
            if (isV1UnauthorizedRedirectError(error)) {
            }
          });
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
        if (!canvasImageReady && canvasPlaceholderId) {
          removeCanvasPlaceholder();
        }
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
      scheduleLockedComposerScrollTopRestore,
      selectedSkillBook,
      selectedSkillBookId,
      skillBookItems,
      isTextSkillBookSelected,
      chatScrollEndRef,
      solidifyCanvasGhostChips,
      solidifyCanvasMdGhostChips,
      syncDraftFromComposer,
    ]);
    handleSendRef.current = handleSend;

    const handleComposerKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.nativeEvent.isComposing) {
          return;
        }

        const composer = composerRef.current;
        if (composer && (e.key === KEYS.BACKSPACE || e.key === KEYS.DELETE)) {
          const selectedMdChips =
            findInlineMdChipsIntersectingSelection(composer);
          if (selectedMdChips.length > 0) {
            e.preventDefault();
            deleteTextInComposerSelection(composer);
            for (const chip of selectedMdChips) {
              if (chip.isConnected) {
                removeMdChip(chip);
              }
            }
            normalizeComposerTextWhenEmpty(composer, savedComposerRangeRef);
            syncDraftFromComposer();
            return;
          }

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

          const mdChip =
            e.key === KEYS.BACKSPACE
              ? findInlineMdChipBeforeCaret(composer)
              : findInlineMdChipAfterCaret(composer);
          if (mdChip) {
            e.preventDefault();
            removeMdChip(mdChip);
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
        if (isSending || !canSend || composerLoadingAttachmentCount > 0) {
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
        canSend,
        composerAttachment,
        composerLoadingAttachmentCount,
        handleSend,
        isSending,
        removeMdChip,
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
          {selectedSkillBook && (
            <div className="design-assistant__selected-skill-book-row">
              <div className="design-assistant__selected-skill-book-pill">
                <button
                  type="button"
                  className="design-assistant__selected-skill-book-remove"
                  aria-label="移除已选 skills"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    removeSelectedSkillBook();
                  }}
                >
                  x
                </button>
                <span className="design-assistant__selected-skill-book-title">
                  {selectedSkillBook.name}
                </span>
              </div>
            </div>
          )}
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
            aria-placeholder={composerPlaceholder}
            data-placeholder={composerPlaceholder}
            suppressContentEditableWarning
            onInput={(e) => {
              lockedComposerScrollTopRef.current = null;
              skipComposerCaretScrollRef.current = false;
              const el = e.currentTarget;
              const previousInlineImageChipCount =
                composerInlineImageChipCountRef.current;
              const syncResult = syncDraftFromComposer();
              if (!syncResult) {
                return;
              }
              syncComposerAttachmentRefsFromDom(el, {
                textOnlyInput: isTextOnlyComposerInput(e),
                currentInlineImageChipCount: syncResult.inlineImageChipCount,
                previousInlineImageChipCount,
              });
            }}
            onFocus={() => {
              if (composerPointerDownInScrollbarRef.current) {
                return;
              }
              lockedComposerScrollTopRef.current = null;
              skipComposerCaretScrollRef.current = false;
              composerScrollReviewModeRef.current = false;
              void solidifyCanvasGhostChips();
              solidifyCanvasMdGhostChips();
              syncDraftFromComposer();
            }}
            onBlur={() => {
              if (composerDomMutatingRef.current) {
                return;
              }
              handleComposerBlur();
              syncCanvasGhostChip();
              syncCanvasMdGhostChip();
            }}
            onKeyDown={handleComposerKeyDown}
            onPointerDown={handleComposerPointerDown}
            onScroll={handleComposerScroll}
            onBeforeInput={handleComposerBeforeInput}
            onCompositionStart={handleComposerCompositionStart}
            onCompositionEnd={handleComposerCompositionEnd}
            onPaste={(e) => {
              void handleComposerPaste(e);
            }}
          />
          <ComposerTextLengthCounter length={draft.length} />
          <div className="design-assistant__input-toolbar">
            <div className="design-assistant__composer-generation-root">
              <input
                ref={attachmentFileInputRef}
                type="file"
                className="design-assistant__attachment-file-input"
                accept={attachmentAccept}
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
                    attachmentDisabledByConfig &&
                      "design-assistant__composer-tool--attachment-disabled",
                    shouldPromptVideoAttachment &&
                      "design-assistant__composer-tool--needs-attachment",
                  )}
                >
                  <button
                    type="button"
                    className={clsx(
                      "design-assistant__tool-btn",
                      composerAtChipLimit &&
                        "design-assistant__tool-btn--chip-limit",
                      attachmentDisabledByConfig &&
                        "design-assistant__tool-btn--attachment-disabled",
                      shouldPromptVideoAttachment &&
                        "design-assistant__tool-btn--needs-attachment",
                    )}
                    aria-disabled={
                      composerAtChipLimit || attachmentDisabledByConfig
                    }
                    onClick={(e) => {
                      openAttachmentPicker();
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
                      ? maxComposerChips <= 0
                        ? "当前配置不支持附件"
                        : `聊天框参考文件不超过${maxComposerChips}个`
                      : "上传附件"}
                  </span>
                </div>
                <SkillBookPopoverWrap
                  wrapRef={skillBookWrapRef}
                  menuOpen={skillBookMenuOpen}
                  menuId={skillBookMenuId}
                  popoverTitleId={skillBookPopoverTitleId}
                  typeFilter={skillBookTypeFilter}
                  onTypeFilterChange={setSkillBookTypeFilter}
                  items={filteredSkillBookItems}
                  selectedId={selectedSkillBookId}
                  onSelect={applySkillBookItem}
                  anchor="center"
                >
                  <div
                    className={clsx(
                      "design-assistant__composer-tool",
                      skillBookMenuOpen &&
                        "design-assistant__composer-tool--popover-open",
                    )}
                  >
                    <button
                      type="button"
                      className={clsx(
                        "design-assistant__tool-btn",
                        (skillBookMenuOpen || selectedSkillBook) &&
                          "design-assistant__tool-btn--active",
                      )}
                      aria-expanded={skillBookMenuOpen}
                      aria-haspopup="listbox"
                      aria-controls={
                        skillBookMenuOpen ? skillBookMenuId : undefined
                      }
                      aria-label="skills"
                      onClick={() => {
                        setConfigMenuOpen(false);
                        setSkillMenuOpen(false);
                        toggleSkillBookMenu();
                      }}
                    >
                      <SkillBookIcon />
                    </button>
                    <span
                      className="design-assistant__composer-tool-tip"
                      aria-hidden="true"
                    >
                      skills
                    </span>
                  </div>
                </SkillBookPopoverWrap>
              </div>

              <div
                className={clsx(
                  "design-assistant__composer-config-anchor",
                  "design-assistant__composer-config-anchor--end",
                  isTextSkillBookSelected &&
                    "design-assistant__composer-config-anchor--hidden",
                )}
                aria-hidden={isTextSkillBookSelected}
              >
                <div className="design-assistant__composer-config">
                  <div
                    className="design-assistant__config-wrap"
                    ref={configWrapRef}
                  >
                    {configMenuOpen && (
                      <div
                        id={configMenuId}
                        className="design-assistant__config-popover"
                        role="dialog"
                        aria-label="生成设置"
                      >
                        <section className="design-assistant__config-section">
                          <div className="design-assistant__config-section-title">
                            尺寸
                          </div>
                          <div className="design-assistant__config-aspect-grid">
                            {aspectRatioOptions.map((opt) => {
                              const selected =
                                activeGenerationSizeValue === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  aria-pressed={selected}
                                  className={clsx(
                                    "design-assistant__config-aspect-card",
                                    opt.value === "auto" &&
                                      "design-assistant__config-aspect-card--auto",
                                    selected &&
                                      "design-assistant__config-aspect-card--selected",
                                  )}
                                  onClick={() => {
                                    onGenerationOptionsChange((prev) => ({
                                      ...prev,
                                      ...patchGenerationSizeForMediaType(
                                        prev.type,
                                        prev.model,
                                        opt.value,
                                        prev,
                                      ),
                                    }));
                                  }}
                                >
                                  {opt.value !== "auto" && (
                                    <span
                                      className="design-assistant__config-aspect-card-icon"
                                      aria-hidden
                                    >
                                      <AspectRatioShapeIcon
                                        ratioValue={opt.value}
                                        svgClassName="design-assistant__config-aspect-shape"
                                      />
                                    </span>
                                  )}
                                  <span className="design-assistant__config-aspect-card-label">
                                    {opt.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </section>

                        <section className="design-assistant__config-section">
                          <div className="design-assistant__config-section-title">
                            清晰度
                          </div>
                          <div className="design-assistant__config-chip-grid design-assistant__config-chip-grid--resolution">
                            {resolutionOptions.map((opt) => {
                              const selected =
                                generationOptions.resolution === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  aria-pressed={selected}
                                  className={clsx(
                                    "design-assistant__config-chip",
                                    selected &&
                                      "design-assistant__config-chip--selected",
                                  )}
                                  onClick={() => {
                                    onGenerationOptionsChange((prev) => ({
                                      ...prev,
                                      resolution: opt.value,
                                    }));
                                  }}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </section>

                        {isVideoModel && (
                          <section className="design-assistant__config-section">
                            <div className="design-assistant__config-section-title">
                              时长
                            </div>
                            <div className="design-assistant__config-chip-grid design-assistant__config-chip-grid--duration">
                              {durationOptions.map((opt) => {
                                const selected =
                                  generationOptions.time === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    aria-pressed={selected}
                                    className={clsx(
                                      "design-assistant__config-chip",
                                      selected &&
                                        "design-assistant__config-chip--selected",
                                    )}
                                    onClick={() => {
                                      onGenerationOptionsChange((prev) => ({
                                        ...prev,
                                        time: opt.value,
                                      }));
                                    }}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </section>
                        )}
                      </div>
                    )}
                    <div
                      className={clsx(
                        "design-assistant__composer-tool",
                        configMenuOpen &&
                          "design-assistant__composer-tool--popover-open",
                      )}
                    >
                      <button
                        type="button"
                        className={clsx(
                          "design-assistant__tool-btn",
                          (configMenuOpen || hasConfigValue) &&
                            "design-assistant__tool-btn--active",
                        )}
                        aria-expanded={configMenuOpen}
                        aria-haspopup="dialog"
                        aria-controls={
                          configMenuOpen ? configMenuId : undefined
                        }
                        aria-label="生成设置"
                        onClick={() => {
                          setSkillMenuOpen(false);
                          setSkillBookMenuOpen(false);
                          setConfigMenuOpen((v) => !v);
                        }}
                      >
                        <GenerationConfigToolIcon />
                      </button>
                      <span
                        className="design-assistant__composer-tool-tip"
                        aria-hidden="true"
                      >
                        {activeConfigLabel}
                      </span>
                    </div>
                  </div>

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
                          {modelPreferenceSections.map(({ type, label }) => {
                            const disabled =
                              lockedModelPreferenceType != null &&
                              lockedModelPreferenceType !== type;
                            return (
                              <button
                                key={type}
                                type="button"
                                role="tab"
                                aria-selected={skillPrefType === type}
                                aria-disabled={disabled}
                                className={clsx(
                                  "design-assistant__skill-pref-tab",
                                  skillPrefType === type &&
                                    "design-assistant__skill-pref-tab--active",
                                  disabled &&
                                    "design-assistant__skill-pref-tab--disabled",
                                )}
                                onClick={() => {
                                  if (disabled) {
                                    return;
                                  }
                                  setSkillPrefType(type);
                                }}
                              >
                                {label}
                              </button>
                            );
                          })}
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
                                  const nextType =
                                    lockedModelPreferenceType ?? skillPrefType;
                                  onGenerationOptionsChange((prev) =>
                                    normalizeGenerationOptionsForActiveModel({
                                      ...prev,
                                      model: skill.value,
                                      type: nextType,
                                    }),
                                  );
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
                                  <ChatModelSkillIcon
                                    skill={skill}
                                    className="design-assistant__skill-option-icon-img"
                                  />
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
                        "design-assistant__composer-tool--model",
                        skillMenuOpen &&
                          "design-assistant__composer-tool--popover-open",
                      )}
                    >
                      <button
                        type="button"
                        className={clsx(
                          "design-assistant__tool-btn",
                          "design-assistant__tool-btn--model-pill",
                          skillMenuOpen &&
                            "design-assistant__tool-btn--model-pill-open",
                        )}
                        aria-expanded={skillMenuOpen}
                        aria-haspopup="listbox"
                        aria-controls={skillMenuOpen ? skillMenuId : undefined}
                        aria-label={`模型：${activeSkillTitle}`}
                        onClick={(e) => {
                          setConfigMenuOpen(false);
                          setSkillBookMenuOpen(false);
                          setSkillMenuOpen((v) => !v);
                          e.currentTarget.blur();
                        }}
                      >
                        <span className="design-assistant__model-pref-trigger-label">
                          {modelTypeButtonLabel}
                        </span>
                        <ToolbarChevronDownIcon
                          className={clsx(
                            "design-assistant__model-pref-trigger-chevron",
                            skillMenuOpen &&
                              "design-assistant__model-pref-trigger-chevron--open",
                          )}
                        />
                      </button>
                      <span
                        className="design-assistant__composer-tool-tip"
                        aria-hidden="true"
                      >
                        {activeSkillTitle}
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
                sendCreditCost != null && "design-assistant__send--with-cost",
                canSend && !isSending && "design-assistant__send--active",
              )}
              aria-label={sendAriaLabel}
              title={sendAriaLabel}
              disabled={!canSend || isSending}
              onClick={() => {
                if (isSending) {
                  return;
                }
                void handleSend();
              }}
            >
              {sendCreditCost != null ? (
                <ComposerCreditCostBadge cost={sendCreditCost} />
              ) : (
                <SendIcon />
              )}
            </button>
          </div>
        </div>
      </footer>
    );
  },
);

DesignAssistantFooter.displayName = "DesignAssistantFooter";
