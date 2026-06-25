import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";

import {
  ComposerCreditCostBadge,
  ComposerGenerationConfigControls,
  ComposerTextLengthCounter,
  SkillBookPopoverWrap,
  useComposerSendCreditCost,
} from "../../../components/composer";
import {
  attachmentAcceptFromFileExts,
  attachmentKindFromFileExts,
  showAppToast,
  submitHomeEntryToCanvasWithToast,
  hasComposerSegmentsContent,
  normalizeAttachmentFileExts,
  resolveAttachmentUploadCount,
  resolveSkillBookApplyModelAndMediaType,
  getTextSkillSendCreditCost,
  isVideoStoryboardSkillBook,
  skillBookComposerPlaceholder,
  useSkillBookComposerState,
} from "../../../lib";
import {
  activeGenerationSize,
  getDefaultGenerationOptionsFromDict,
  patchGenerationSizeForMediaType,
  resolveSkillModelForMediaType,
  useGenerationOptionsDictDefaults,
  type GenerationOptionsDictDefaults,
  type ModelPreferenceTab,
} from "../../../lib/app/hbTemplateDictionaries";
import {
  HomeFolderIcon,
  HomeSendIcon,
  SkillBookIcon,
} from "../../../components/icons";
import homeInputImage from "../../../static/image/home-input.png";
import { useHomeHeroComposer } from "../hooks/useHomeHeroComposer";
import {
  useHomeHeroTypewriterPlaceholder,
  HOME_HERO_STATIC_PLACEHOLDER,
} from "../hooks/useHomeHeroTypewriterPlaceholder";

import "../homeEntryComposer.scss";
import { HomeHeroModelPicker } from "./HomeHeroModelPicker";
import { HomeEntryTooltip } from "./HomeEntryTooltip";

import type { HbSkillBookItem } from "../../../api/v1";

export const HomeHeroSearch: React.FC = () => {
  const navigate = useNavigate();
  const skillBookMenuId = useId();
  const skillBookPopoverTitleId = useId();
  const skillBookWrapRef = useRef<HTMLDivElement | null>(null);
  const pendingVideoStoryboardAttachmentPickerRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const [composerKey, setComposerKey] = useState(0);
  const initialGenerationDefaults = getDefaultGenerationOptionsFromDict();
  const [mediaMode, setMediaMode] = useState<ModelPreferenceTab>("image");
  const [model, setModel] = useState(initialGenerationDefaults.model);
  const [imageSize, setImageSize] = useState(
    initialGenerationDefaults.imageSize,
  );
  const [videoSize, setVideoSize] = useState(
    initialGenerationDefaults.videoSize,
  );
  const [resolution, setResolution] = useState(
    initialGenerationDefaults.resolution,
  );
  const [time, setTime] = useState(initialGenerationDefaults.time);

  const applyGenerationDictDefaults = useCallback(
    (defaults: GenerationOptionsDictDefaults) => {
      setModel(defaults.model);
      setImageSize(defaults.imageSize);
      setVideoSize(defaults.videoSize);
      setResolution(defaults.resolution);
      setTime(defaults.time);
    },
    [],
  );
  useGenerationOptionsDictDefaults(applyGenerationDictDefaults);

  const activeSize = useMemo(
    () => activeGenerationSize({ type: mediaMode, imageSize, videoSize }),
    [mediaMode, imageSize, videoSize],
  );
  const handleSizeChange = useCallback(
    (value: string) => {
      const patch = patchGenerationSizeForMediaType(mediaMode, value, {
        imageSize,
        videoSize,
      });
      setImageSize(patch.imageSize);
      setVideoSize(patch.videoSize);
    },
    [mediaMode, imageSize, videoSize],
  );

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
    lockedMediaType,
    isVideoStoryboardSkillSelected,
    attachmentRuleSource,
    toggleSkillBookMenu,
    textSkillSendCreditCost,
    setTextSkillSendCreditCost,
  } = useSkillBookComposerState({ model });

  const attachmentFileExts = useMemo(
    () => normalizeAttachmentFileExts(attachmentRuleSource?.fileExts),
    [attachmentRuleSource?.fileExts],
  );
  const attachmentKind = attachmentKindFromFileExts(attachmentFileExts);
  const attachmentAccept = attachmentAcceptFromFileExts(attachmentFileExts);
  const maxComposerChips = resolveAttachmentUploadCount(
    attachmentRuleSource?.fileUploadCount,
  );
  const composerPlaceholder = skillBookComposerPlaceholder(
    selectedSkillBook,
    HOME_HERO_STATIC_PLACEHOLDER,
  );

  const {
    composerRef,
    attachmentFileInputRef,
    composerTextEmpty,
    composerTextLength,
    composerAtChipLimit,
    hasComposerVideoAttachment,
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
    canSend,
    resetComposer,
  } = useHomeHeroComposer({
    attachmentKind,
    attachmentFileExts,
    maxComposerChips,
    requiresVideoAttachment: isVideoStoryboardSkillSelected,
  });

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

  const showTypewriterPlaceholder = composerTextEmpty && !composerFocused;
  const typewriterPlaceholder = useHomeHeroTypewriterPlaceholder(
    showTypewriterPlaceholder && !selectedSkillBook,
  );
  const visiblePlaceholder = selectedSkillBook
    ? composerPlaceholder
    : typewriterPlaceholder;

  useEffect(() => {
    if (!skillBookMenuOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!skillBookWrapRef.current?.contains(target)) {
        setSkillBookMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, { capture: true });
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, {
        capture: true,
      });
  }, [skillBookMenuOpen]);

  const handleMediaModeChange = useCallback(
    (mode: ModelPreferenceTab) => {
      if (lockedMediaType && lockedMediaType !== mode) {
        return;
      }
      setMediaMode(mode);
      setModel((current) => resolveSkillModelForMediaType(mode, current));
    },
    [lockedMediaType],
  );

  const removeSelectedSkillBook = useCallback(() => {
    resetComposer();
    setComposerFocused(false);
    setSelectedSkillBookId(null);
    setComposerKey((key) => key + 1);
  }, [resetComposer]);

  const applySkillBookItem = useCallback(
    (item: HbSkillBookItem) => {
      const { model: nextModel, mediaType: nextMediaType } =
        resolveSkillBookApplyModelAndMediaType(item);

      if (nextModel) {
        setModel(nextModel);
      } else if (nextMediaType) {
        setModel((current) =>
          resolveSkillModelForMediaType(nextMediaType, current),
        );
      }
      if (nextMediaType) {
        setMediaMode(nextMediaType);
      }

      resetComposer();
      setTextSkillSendCreditCost(getTextSkillSendCreditCost(item));
      setSelectedSkillBookId(item.id);
      setSkillBookMenuOpen(false);
      if (isVideoStoryboardSkillBook(item)) {
        pendingVideoStoryboardAttachmentPickerRef.current = true;
      }
    },
    [resetComposer, setSelectedSkillBookId, setTextSkillSendCreditCost],
  );

  const buildPendingPayload = useCallback(() => {
    const composerSegments = buildPendingComposerSegments();
    if (!hasComposerSegmentsContent(composerSegments)) {
      return undefined;
    }
    return {
      composerSegments,
      model,
      type: mediaMode,
      imageSize,
      videoSize,
      resolution,
      time,
      selectedSkillBookId: selectedSkillBook?.id.trim() || undefined,
      selectedSkillBookName: selectedSkillBook?.name.trim() || undefined,
    };
  }, [
    buildPendingComposerSegments,
    mediaMode,
    model,
    resolution,
    selectedSkillBook,
    imageSize,
    videoSize,
    time,
  ]);

  const handleSubmit = useCallback(async () => {
    if (isSubmitting) {
      return;
    }
    if (hasUploading) {
      showAppToast("附件上传中，请稍候", "warning");
      return;
    }
    if (isVideoStoryboardSkillSelected && !hasComposerVideoAttachment) {
      showAppToast("请先上传视频文件", "warning");
      openAttachmentPicker();
      return;
    }
    if (!canSend) {
      return;
    }
    const pendingPrompt = buildPendingPayload();
    if (!pendingPrompt) {
      return;
    }
    setIsSubmitting(true);
    try {
      const projectId = await submitHomeEntryToCanvasWithToast(
        navigate,
        pendingPrompt,
      );
      if (projectId) {
        resetComposer();
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    buildPendingPayload,
    canSend,
    hasUploading,
    hasComposerVideoAttachment,
    isVideoStoryboardSkillSelected,
    isSubmitting,
    navigate,
    openAttachmentPicker,
    resetComposer,
  ]);

  const handleComposerKeyDown = createComposerKeyDownHandler(handleSubmit);

  const { sendCreditCost, sendAriaLabel } = useComposerSendCreditCost(
    {
      mediaType: mediaMode,
      model,
      resolution,
      time,
      quality: "medium",
    },
    textSkillSendCreditCost,
  );

  return (
    <section className="home-entry-hero">
      <div className="home-entry-hero__header">
        <div className="home-entry-hero__mascot" aria-hidden>
          <img
            className="home-entry-hero__input-decoration"
            src={homeInputImage}
            alt=""
            draggable={false}
          />
        </div>
        <div className="home-entry-hero__headline">
          <h1 className="home-entry-hero__title">清绘，让创作更简单～</h1>
          <p className="home-entry-hero__subtitle">
            懂你的设计助手，帮你实现每一个灵感
          </p>
        </div>
      </div>
      <div className="home-entry-hero__composer-wrap">
        <div className="home-entry-hero__composer">
          <input
            ref={attachmentFileInputRef}
            type="file"
            className="home-entry-hero__attachment-file-input"
            accept={attachmentAccept}
            multiple
            aria-hidden
            tabIndex={-1}
            onChange={(e) => {
              if (e.target) {
                handleAttachmentInputChange(e.target);
              }
            }}
          />
          <div className="home-entry-hero__input-shell">
            <div
              className={clsx(
                "home-entry-hero__composer-field",
                selectedSkillBook &&
                  "home-entry-hero__composer-field--with-skill",
              )}
            >
              {showTypewriterPlaceholder ? (
                <span
                  className="home-entry-hero__typewriter-placeholder"
                  aria-hidden
                >
                  {visiblePlaceholder}
                </span>
              ) : null}
              {selectedSkillBook && (
                <div className="home-entry-hero__skill-pill">
                  <button
                    type="button"
                    className="home-entry-hero__skill-pill-remove"
                    aria-label="移除已选 skills"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      removeSelectedSkillBook();
                    }}
                  >
                    ×
                  </button>
                  <span className="home-entry-hero__skill-pill-label">
                    {selectedSkillBook.name}
                  </span>
                </div>
              )}
              <div
                key={composerKey}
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
                suppressContentEditableWarning
                onInput={() => {
                  syncDraftFromComposer();
                }}
                onFocus={() => {
                  setComposerFocused(true);
                  syncDraftFromComposer();
                }}
                onBlur={() => {
                  setComposerFocused(false);
                  handleComposerBlur();
                }}
                onKeyDown={handleComposerKeyDown}
                onBeforeInput={handleComposerBeforeInput}
                onCompositionStart={handleComposerCompositionStart}
                onCompositionEnd={handleComposerCompositionEnd}
                onPaste={(e) => {
                  void handleComposerPaste(e);
                }}
              />
            </div>
            <ComposerTextLengthCounter length={composerTextLength} />
          </div>
          <div className="home-entry-hero__toolbar">
            <div className="home-entry-hero__toolbar-left">
              {!isTextSkillBookSelected && (
                <>
                  <div className="home-entry-hero__mode-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mediaMode === "image"}
                      aria-disabled={
                        lockedMediaType != null && lockedMediaType !== "image"
                      }
                      className={clsx(
                        "home-entry-hero__mode-tab",
                        mediaMode === "image" &&
                          "home-entry-hero__mode-tab--active",
                        lockedMediaType != null &&
                          lockedMediaType !== "image" &&
                          "home-entry-hero__mode-tab--disabled",
                      )}
                      onClick={() => handleMediaModeChange("image")}
                    >
                      图像
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mediaMode === "video"}
                      aria-disabled={
                        lockedMediaType != null && lockedMediaType !== "video"
                      }
                      className={clsx(
                        "home-entry-hero__mode-tab",
                        mediaMode === "video" &&
                          "home-entry-hero__mode-tab--active",
                        lockedMediaType != null &&
                          lockedMediaType !== "video" &&
                          "home-entry-hero__mode-tab--disabled",
                      )}
                      onClick={() => handleMediaModeChange("video")}
                    >
                      视频
                    </button>
                  </div>
                  <HomeHeroModelPicker
                    mediaMode={mediaMode}
                    value={model}
                    onChange={setModel}
                  />
                  <ComposerGenerationConfigControls
                    className="home-entry-hero__generation-config"
                    mediaType={mediaMode}
                    size={activeSize}
                    resolution={resolution}
                    time={time}
                    onSizeChange={handleSizeChange}
                    onResolutionChange={setResolution}
                    onTimeChange={setTime}
                  />
                </>
              )}
            </div>
            <div className="home-entry-hero__toolbar-right">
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
                <HomeEntryTooltip placement="above" label="skills">
                  <button
                    type="button"
                    className={clsx(
                      "home-entry-hero__icon-btn",
                      (skillBookMenuOpen || selectedSkillBook) &&
                        "home-entry-hero__icon-btn--active",
                    )}
                    aria-label="skills"
                    aria-expanded={skillBookMenuOpen}
                    aria-haspopup="listbox"
                    aria-controls={
                      skillBookMenuOpen ? skillBookMenuId : undefined
                    }
                    onClick={(e) => {
                      toggleSkillBookMenu();
                      e.currentTarget.blur();
                    }}
                  >
                    <SkillBookIcon />
                  </button>
                </HomeEntryTooltip>
              </SkillBookPopoverWrap>
              <HomeEntryTooltip
                placement="above"
                label={
                  composerAtChipLimit
                    ? maxComposerChips <= 0
                      ? "当前配置不支持附件"
                      : `聊天框参考文件不超过${maxComposerChips}个`
                    : "上传附件"
                }
              >
                <button
                  type="button"
                  className={clsx(
                    "home-entry-hero__icon-btn",
                    maxComposerChips <= 0 &&
                      "home-entry-hero__icon-btn--disabled",
                    isVideoStoryboardSkillSelected &&
                      !hasComposerVideoAttachment &&
                      !hasUploading &&
                      "home-entry-hero__icon-btn--needs-attachment",
                  )}
                  aria-label="上传附件"
                  aria-disabled={composerAtChipLimit}
                  onClick={(e) => {
                    openAttachmentPicker();
                    e.currentTarget.blur();
                  }}
                >
                  <HomeFolderIcon size={17} />
                </button>
              </HomeEntryTooltip>
              <span className="home-entry-hero__toolbar-divider" aria-hidden />
              <button
                type="button"
                className={clsx(
                  "home-entry-hero__send",
                  sendCreditCost != null && "home-entry-hero__send--with-cost",
                  canSend && "home-entry-hero__send--active",
                )}
                aria-label={sendAriaLabel}
                disabled={!canSend || isSubmitting}
                onClick={() => void handleSubmit()}
              >
                {sendCreditCost != null ? (
                  <ComposerCreditCostBadge cost={sendCreditCost} />
                ) : (
                  <HomeSendIcon size={16} />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
