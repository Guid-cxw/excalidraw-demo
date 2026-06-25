import clsx from "clsx";
import React, { useCallback, useEffect, useId, useRef, useState } from "react";

import { useAtomValue } from "../../app-jotai";
import {
  chatDurationOptionsAtom,
  chatResolutionOptionsAtom,
  useChatAspectRatioOptionsForMediaType,
  type ModelPreferenceTab,
} from "../../lib/app/hbTemplateDictionaries";
import {
  AspectRatioShapeIcon,
  AspectRatioToolIcon,
  DurationToolIcon,
  ResolutionToolIcon,
} from "../icons";

import "./ComposerGenerationConfigControls.scss";

export type ComposerGenerationConfigControlsProps = {
  mediaType: ModelPreferenceTab;
  size: string;
  resolution: string;
  time: number;
  onSizeChange: (value: string) => void;
  onResolutionChange: (value: string) => void;
  onTimeChange: (value: number) => void;
  className?: string;
  /** 供兄弟控件（模型选择）在打开时关闭本弹层 */
  closeMenusRef?: React.MutableRefObject<(() => void) | null>;
  /** 画幅/清晰度弹层打开时通知兄弟控件 */
  onAnyMenuOpenChange?: (open: boolean) => void;
};

/** 画幅 / 清晰度（图）/ 时长（视频），与设计助手输入区工具条一致 */
export const ComposerGenerationConfigControls: React.FC<
  ComposerGenerationConfigControlsProps
> = ({
  mediaType,
  size,
  resolution,
  time,
  onSizeChange,
  onResolutionChange,
  onTimeChange,
  className,
  closeMenusRef,
  onAnyMenuOpenChange,
}) => {
  const aspectMenuId = useId();
  const aspectPopoverTitleId = useId();
  const resolutionMenuId = useId();
  const resolutionPopoverTitleId = useId();

  const [aspectMenuOpen, setAspectMenuOpen] = useState(false);
  const [resolutionMenuOpen, setResolutionMenuOpen] = useState(false);

  const aspectWrapRef = useRef<HTMLDivElement | null>(null);
  const resolutionWrapRef = useRef<HTMLDivElement | null>(null);

  const aspectRatioOptions = useChatAspectRatioOptionsForMediaType(mediaType);
  const resolutionOptions = useAtomValue(chatResolutionOptionsAtom);
  const durationOptions = useAtomValue(chatDurationOptionsAtom);
  const isVideoModel = mediaType === "video";

  const activeAspectLabel =
    aspectRatioOptions.find((option) => option.value === size)?.label ?? size;

  const hasAspectValue = aspectRatioOptions.some(
    (option) => option.value === size,
  );

  const activeResolutionLabel =
    resolutionOptions.find((option) => option.value === resolution)?.label ??
    resolution;

  const hasResolutionValue = resolutionOptions.some(
    (option) => option.value === resolution,
  );

  const activeDurationLabel =
    durationOptions.find((option) => option.value === time)?.label ??
    `${time}秒`;

  const hasDurationValue = durationOptions.some(
    (option) => option.value === time,
  );

  useEffect(() => {
    setResolutionMenuOpen(false);
  }, [isVideoModel]);

  const closeOtherMenus = useCallback(
    (except?: "aspect" | "resolution") => {
      if (except !== "aspect") {
        setAspectMenuOpen(false);
      }
      if (except !== "resolution") {
        setResolutionMenuOpen(false);
      }
      if (except == null) {
        onAnyMenuOpenChange?.(false);
      }
    },
    [onAnyMenuOpenChange],
  );

  const closeAllMenus = useCallback(() => {
    closeOtherMenus();
  }, [closeOtherMenus]);

  useEffect(() => {
    if (!aspectMenuOpen && !resolutionMenuOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        aspectWrapRef.current?.contains(target) ||
        resolutionWrapRef.current?.contains(target)
      ) {
        return;
      }
      closeOtherMenus();
    };
    document.addEventListener("pointerdown", onPointerDown, { capture: true });
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, {
        capture: true,
      });
  }, [aspectMenuOpen, closeOtherMenus, resolutionMenuOpen]);

  useEffect(() => {
    if (!closeMenusRef) {
      return;
    }
    closeMenusRef.current = closeAllMenus;
    return () => {
      closeMenusRef.current = null;
    };
  }, [closeAllMenus, closeMenusRef]);

  const toggleAspectMenu = () => {
    closeOtherMenus("aspect");
    setAspectMenuOpen((open) => {
      const next = !open;
      if (next) {
        onAnyMenuOpenChange?.(true);
      }
      return next;
    });
  };

  const toggleResolutionMenu = () => {
    closeOtherMenus("resolution");
    setResolutionMenuOpen((open) => {
      const next = !open;
      if (next) {
        onAnyMenuOpenChange?.(true);
      }
      return next;
    });
  };

  return (
    <div
      className={clsx("composer-gen-config", className)}
      role="group"
      aria-label="生成参数"
    >
      <div className="composer-gen-config__aspect-wrap" ref={aspectWrapRef}>
        {aspectMenuOpen && (
          <div className="composer-gen-config__aspect-popover">
            <div
              id={aspectPopoverTitleId}
              className="composer-gen-config__aspect-popover-title"
            >
              选择画幅
            </div>
            <div
              id={aspectMenuId}
              className="composer-gen-config__aspect-grid"
              role="listbox"
            >
              {aspectRatioOptions.map((opt) => {
                const selected = size === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={clsx(
                      "composer-gen-config__aspect-cell",
                      selected && "composer-gen-config__aspect-cell--selected",
                    )}
                    onClick={() => {
                      onSizeChange(opt.value);
                      setAspectMenuOpen(false);
                    }}
                  >
                    <span
                      className="composer-gen-config__aspect-cell-icon"
                      aria-hidden
                    >
                      <AspectRatioShapeIcon ratioValue={opt.value} />
                    </span>
                    <span className="composer-gen-config__aspect-cell-label">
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
            "composer-gen-config__tool",
            aspectMenuOpen && "composer-gen-config__tool--popover-open",
          )}
        >
          <button
            type="button"
            className={clsx(
              "composer-gen-config__tool-btn",
              (aspectMenuOpen || hasAspectValue) &&
                "composer-gen-config__tool-btn--active",
            )}
            aria-expanded={aspectMenuOpen}
            aria-haspopup="listbox"
            aria-controls={aspectMenuOpen ? aspectMenuId : undefined}
            aria-label="画幅"
            onClick={toggleAspectMenu}
          >
            <AspectRatioToolIcon />
          </button>
          <span className="composer-gen-config__tool-tip" aria-hidden>
            {activeAspectLabel}
          </span>
        </div>
      </div>

      <div
        className="composer-gen-config__resolution-wrap"
        ref={resolutionWrapRef}
      >
        {resolutionMenuOpen && (
          <div className="composer-gen-config__resolution-popover">
            <div
              id={resolutionPopoverTitleId}
              className="composer-gen-config__resolution-popover-title"
            >
              {isVideoModel ? "选择时长" : "选择清晰度"}
            </div>
            <div
              id={resolutionMenuId}
              className="composer-gen-config__resolution-option-list"
              role="listbox"
              aria-labelledby={resolutionPopoverTitleId}
            >
              {isVideoModel
                ? durationOptions.map((opt) => {
                    const selected = time === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={clsx(
                          "composer-gen-config__resolution-option",
                          selected &&
                            "composer-gen-config__resolution-option--selected",
                        )}
                        onClick={() => {
                          onTimeChange(opt.value);
                          setResolutionMenuOpen(false);
                        }}
                      >
                        <span className="composer-gen-config__resolution-option-title">
                          {opt.label}
                        </span>
                        <span
                          className="composer-gen-config__resolution-option-desc"
                          title={opt.description}
                        >
                          {opt.description}
                        </span>
                      </button>
                    );
                  })
                : resolutionOptions.map((opt) => {
                    const selected = resolution === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={clsx(
                          "composer-gen-config__resolution-option",
                          selected &&
                            "composer-gen-config__resolution-option--selected",
                        )}
                        onClick={() => {
                          onResolutionChange(opt.value);
                          setResolutionMenuOpen(false);
                        }}
                      >
                        <span className="composer-gen-config__resolution-option-title">
                          {opt.label}
                        </span>
                        <span
                          className="composer-gen-config__resolution-option-desc"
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
            "composer-gen-config__tool",
            resolutionMenuOpen && "composer-gen-config__tool--popover-open",
          )}
        >
          <button
            type="button"
            className={clsx(
              "composer-gen-config__tool-btn",
              (resolutionMenuOpen ||
                (isVideoModel ? hasDurationValue : hasResolutionValue)) &&
                "composer-gen-config__tool-btn--active",
            )}
            aria-expanded={resolutionMenuOpen}
            aria-haspopup="listbox"
            aria-controls={resolutionMenuOpen ? resolutionMenuId : undefined}
            aria-label={isVideoModel ? "时长" : "清晰度"}
            onClick={toggleResolutionMenu}
          >
            {isVideoModel ? <DurationToolIcon /> : <ResolutionToolIcon />}
          </button>
          <span className="composer-gen-config__tool-tip" aria-hidden>
            {isVideoModel ? activeDurationLabel : activeResolutionLabel}
          </span>
        </div>
      </div>
    </div>
  );
};
