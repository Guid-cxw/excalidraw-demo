import clsx from "clsx";
import React, { useCallback, useEffect, useId, useRef, useState } from "react";

import {
  useChatDurationOptionsForMediaType,
  useChatAspectRatioOptionsForMediaType,
  useChatResolutionOptionsForMediaType,
  type ModelPreferenceTab,
} from "../../lib/app/hbTemplateDictionaries";
import {
  AspectRatioShapeIcon,
  GenerationConfigToolIcon,
} from "../icons";

import "./ComposerGenerationConfigControls.scss";
import { useComposerGenConfigPopoverStyle } from "./useComposerGenConfigPopoverStyle";

export type ComposerGenerationConfigControlsProps = {
  mediaType: ModelPreferenceTab;
  model: string;
  size: string;
  resolution: string;
  time: number;
  onSizeChange: (value: string) => void;
  onResolutionChange: (value: string) => void;
  onTimeChange: (value: number) => void;
  className?: string;
  /** 弹层向下展开并限制在视口内（首页输入框） */
  clampPopoversToViewport?: boolean;
  /** 供兄弟控件（模型选择）在打开时关闭本弹层 */
  closeMenusRef?: React.MutableRefObject<(() => void) | null>;
  /** 尺寸/清晰度弹层打开时通知兄弟控件 */
  onAnyMenuOpenChange?: (open: boolean) => void;
};

/** 尺寸 / 清晰度（图像、视频）/ 时长（视频），与设计助手输入区工具条一致 */
export const ComposerGenerationConfigControls: React.FC<
  ComposerGenerationConfigControlsProps
> = ({
  mediaType,
  model,
  size,
  resolution,
  time,
  onSizeChange,
  onResolutionChange,
  onTimeChange,
  className,
  clampPopoversToViewport = false,
  closeMenusRef,
  onAnyMenuOpenChange,
}) => {
  const configMenuId = useId();

  const [configMenuOpen, setConfigMenuOpen] = useState(false);

  const configWrapRef = useRef<HTMLDivElement | null>(null);
  const configPopoverRef = useRef<HTMLDivElement | null>(null);

  const configPopoverStyle = useComposerGenConfigPopoverStyle(
    clampPopoversToViewport && configMenuOpen,
    configWrapRef,
    configPopoverRef,
  );

  const aspectRatioOptions = useChatAspectRatioOptionsForMediaType(
    mediaType,
    model,
  );
  const resolutionOptions = useChatResolutionOptionsForMediaType(
    mediaType,
    model,
  );
  const durationOptions = useChatDurationOptionsForMediaType(mediaType, model);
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

  const activeConfigLabel = isVideoModel
    ? [activeAspectLabel, activeResolutionLabel, activeDurationLabel]
        .filter(Boolean)
        .join(" / ")
    : [activeAspectLabel, activeResolutionLabel].filter(Boolean).join(" / ");
  const hasConfigValue = isVideoModel
    ? hasAspectValue || hasResolutionValue || hasDurationValue
    : hasAspectValue || hasResolutionValue;

  useEffect(() => {
    setConfigMenuOpen(false);
  }, [isVideoModel]);

  const closeOtherMenus = useCallback(() => {
    setConfigMenuOpen(false);
  }, []);

  const closeAllMenus = useCallback(() => {
    closeOtherMenus();
  }, [closeOtherMenus]);

  useEffect(() => {
    if (!configMenuOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (configWrapRef.current?.contains(target)) {
        return;
      }
      closeOtherMenus();
    };
    document.addEventListener("pointerdown", onPointerDown, { capture: true });
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, {
        capture: true,
      });
  }, [closeOtherMenus, configMenuOpen]);

  useEffect(() => {
    if (!closeMenusRef) {
      return;
    }
    closeMenusRef.current = closeAllMenus;
    return () => {
      closeMenusRef.current = null;
    };
  }, [closeAllMenus, closeMenusRef]);

  useEffect(() => {
    onAnyMenuOpenChange?.(configMenuOpen);
  }, [configMenuOpen, onAnyMenuOpenChange]);

  const toggleConfigMenu = () => {
    setConfigMenuOpen((open) => !open);
  };

  return (
    <div
      className={clsx("composer-gen-config", className)}
      role="group"
      aria-label="生成参数"
    >
      <div className="composer-gen-config__config-wrap" ref={configWrapRef}>
        {configMenuOpen && (
          <div
            id={configMenuId}
            ref={configPopoverRef}
            className="composer-gen-config__config-popover"
            role="dialog"
            aria-label="生成设置"
            style={configPopoverStyle}
          >
            <section className="composer-gen-config__config-section">
              <div className="composer-gen-config__config-section-title">
                尺寸
              </div>
              <div className="composer-gen-config__config-aspect-grid">
                {aspectRatioOptions.map((opt) => {
                  const selected = size === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      className={clsx(
                        "composer-gen-config__config-aspect-card",
                        opt.value === "auto" &&
                          "composer-gen-config__config-aspect-card--auto",
                        selected &&
                          "composer-gen-config__config-aspect-card--selected",
                      )}
                      onClick={() => {
                        onSizeChange(opt.value);
                      }}
                    >
                      {opt.value !== "auto" && (
                        <span
                          className="composer-gen-config__config-aspect-card-icon"
                          aria-hidden
                        >
                          <AspectRatioShapeIcon
                            ratioValue={opt.value}
                            svgClassName="composer-gen-config__config-aspect-shape"
                          />
                        </span>
                      )}
                      <span className="composer-gen-config__config-aspect-card-label">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="composer-gen-config__config-section">
              <div className="composer-gen-config__config-section-title">
                清晰度
              </div>
              <div className="composer-gen-config__config-chip-grid composer-gen-config__config-chip-grid--resolution">
                {resolutionOptions.map((opt) => {
                  const selected = resolution === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      className={clsx(
                        "composer-gen-config__config-chip",
                        selected &&
                          "composer-gen-config__config-chip--selected",
                      )}
                      onClick={() => {
                        onResolutionChange(opt.value);
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {isVideoModel && (
              <section className="composer-gen-config__config-section">
                <div className="composer-gen-config__config-section-title">
                  时长
                </div>
                <div className="composer-gen-config__config-chip-grid composer-gen-config__config-chip-grid--duration">
                  {durationOptions.map((opt) => {
                    const selected = time === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={selected}
                        className={clsx(
                          "composer-gen-config__config-chip",
                          selected &&
                            "composer-gen-config__config-chip--selected",
                        )}
                        onClick={() => {
                          onTimeChange(opt.value);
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
            "composer-gen-config__tool",
            configMenuOpen && "composer-gen-config__tool--popover-open",
          )}
        >
          <button
            type="button"
            className={clsx(
              "composer-gen-config__tool-btn",
              (configMenuOpen || hasConfigValue) &&
                "composer-gen-config__tool-btn--active",
            )}
            aria-expanded={configMenuOpen}
            aria-haspopup="dialog"
            aria-controls={configMenuOpen ? configMenuId : undefined}
            aria-label="生成设置"
            onClick={toggleConfigMenu}
          >
            <GenerationConfigToolIcon />
          </button>
          <span className="composer-gen-config__tool-tip" aria-hidden>
            {activeConfigLabel}
          </span>
        </div>
      </div>
    </div>
  );
};
