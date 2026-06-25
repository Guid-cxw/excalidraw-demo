import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { ModelPreferenceToolIcon } from "../icons";
import {
  useChatSkillsForMediaType,
  type ModelPreferenceTab,
} from "../../lib/app/hbTemplateDictionaries";

import { ChatModelSkillIcon } from "./ChatModelSkillIcon";
import { useCloseOnPointerDownOutside } from "./useCloseOnPointerDownOutside";

import "./ComposerModelPicker.scss";

export type ComposerModelPickerProps = {
  mediaMode: ModelPreferenceTab;
  value: string;
  onChange: (model: string) => void;
  className?: string;
  /** 供兄弟控件（画幅/清晰度）在打开时关闭本弹层 */
  closeMenuRef?: React.MutableRefObject<(() => void) | null>;
  /** 本弹层开关变化时通知兄弟控件 */
  onMenuOpenChange?: (open: boolean) => void;
};

/** 模型选择：圆形图标按钮 + 悬停提示 + 下拉列表，与画幅/清晰度控件一致 */
export const ComposerModelPicker: React.FC<ComposerModelPickerProps> = ({
  mediaMode,
  value,
  onChange,
  className,
  closeMenuRef,
  onMenuOpenChange,
}) => {
  const menuId = useId();
  const popoverTitleId = useId();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const skills = useChatSkillsForMediaType(mediaMode);

  const selected = useMemo(
    () => skills.find((skill) => skill.value === value) ?? skills[0],
    [skills, value],
  );

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    onMenuOpenChange?.(false);
  }, [onMenuOpenChange]);

  useEffect(() => {
    if (!closeMenuRef) {
      return;
    }
    closeMenuRef.current = closeMenu;
    return () => {
      closeMenuRef.current = null;
    };
  }, [closeMenu, closeMenuRef]);

  const toggleMenu = useCallback(() => {
    setMenuOpen((open) => {
      const next = !open;
      onMenuOpenChange?.(next);
      return next;
    });
    anchorRef.current?.blur();
  }, [onMenuOpenChange]);

  useCloseOnPointerDownOutside(menuOpen, anchorRef, menuRef, closeMenu);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
        anchorRef.current?.blur();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeMenu, menuOpen]);

  useEffect(() => {
    if (skills.length === 0) {
      return;
    }
    if (!skills.some((skill) => skill.value === value)) {
      onChange(skills[0]!.value);
    }
  }, [skills, value, onChange]);

  const activeLabel =
    selected?.title ??
    (value.trim() || (skills.length === 0 ? "加载中..." : "选择模型"));

  const hasModelValue = skills.some((skill) => skill.value === value);

  const handleSelect = (model: string) => {
    onChange(model);
    closeMenu();
    anchorRef.current?.blur();
  };

  return (
    <div className={clsx("composer-gen-config__model-wrap", className)}>
      {menuOpen && skills.length > 0 && (
        <div ref={menuRef} className="composer-gen-config__model-popover">
          <div
            id={popoverTitleId}
            className="composer-gen-config__model-popover-title"
          >
            选择模型
          </div>
          <div
            id={menuId}
            className="composer-gen-config__model-option-list"
            role="listbox"
            aria-labelledby={popoverTitleId}
          >
            {skills.map((skill) => {
              const isSelected = skill.value === value;
              return (
                <button
                  key={skill.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={clsx(
                    "composer-gen-config__model-option",
                    isSelected && "composer-gen-config__model-option--selected",
                  )}
                  onClick={() => handleSelect(skill.value)}
                >
                  <span className="composer-gen-config__model-option-text">
                    <span className="composer-gen-config__model-option-title">
                      {skill.title}
                    </span>
                    {skill.description ? (
                      <span
                        className="composer-gen-config__model-option-desc"
                        title={skill.description}
                      >
                        {skill.description}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className="composer-gen-config__model-option-icon"
                    aria-hidden
                  >
                    <ChatModelSkillIcon
                      skill={skill}
                      className="composer-gen-config__model-option-icon-img"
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
          "composer-gen-config__tool",
          menuOpen && "composer-gen-config__tool--popover-open",
        )}
      >
        <button
          ref={anchorRef}
          type="button"
          className={clsx(
            "composer-gen-config__tool-btn",
            (menuOpen || hasModelValue) &&
              "composer-gen-config__tool-btn--active",
          )}
          aria-expanded={menuOpen}
          aria-haspopup="listbox"
          aria-controls={menuOpen ? menuId : undefined}
          aria-label="模型"
          disabled={skills.length === 0}
          onClick={toggleMenu}
        >
          <ModelPreferenceToolIcon />
        </button>
        <span className="composer-gen-config__tool-tip" aria-hidden>
          {activeLabel}
        </span>
      </div>
    </div>
  );
};
