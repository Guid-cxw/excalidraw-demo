import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ChatModelSkillIcon,
  useCloseOnPointerDownOutside,
} from "../../../components/composer";
import { ChevronDownIcon } from "../../../components/icons";
import {
  useChatSkillsForMediaType,
  type ModelPreferenceTab,
} from "../../../lib/app/hbTemplateDictionaries";

type HomeHeroModelPickerProps = {
  mediaMode: ModelPreferenceTab;
  value: string;
  onChange: (model: string) => void;
};

export const HomeHeroModelPicker: React.FC<HomeHeroModelPickerProps> = ({
  mediaMode,
  value,
  onChange,
}) => {
  const listboxId = useId();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const skills = useChatSkillsForMediaType(mediaMode);

  const selected = useMemo(
    () => skills.find((skill) => skill.value === value) ?? skills[0],
    [skills, value],
  );

  const closeMenu = useCallback(() => setIsOpen(false), []);

  useCloseOnPointerDownOutside(isOpen, anchorRef, menuRef, closeMenu);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        anchorRef.current?.blur();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (skills.length === 0) {
      return;
    }
    if (!skills.some((skill) => skill.value === value)) {
      onChange(skills[0]!.value);
    }
  }, [skills, value, onChange]);

  const handleSelect = (model: string) => {
    onChange(model);
    setIsOpen(false);
    anchorRef.current?.blur();
  };

  const displayLabel =
    selected?.title ??
    (value.trim() || (skills.length === 0 ? "加载中..." : "选择模型"));

  return (
    <div className="home-entry-hero__model-picker-wrap">
      <button
        ref={anchorRef}
        type="button"
        className={clsx(
          "home-entry-hero__model-trigger",
          isOpen && "home-entry-hero__model-trigger--open",
        )}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        onClick={() => setIsOpen((open) => !open)}
        disabled={skills.length === 0}
      >
        <span className="home-entry-hero__model-trigger-icon" aria-hidden>
          {selected ? (
            <ChatModelSkillIcon
              skill={selected}
              className="home-entry-hero__model-icon-img"
            />
          ) : null}
        </span>
        <span className="home-entry-hero__model-trigger-focus">
          <span className="home-entry-hero__model-trigger-label">
            {displayLabel}
          </span>
          <span
            className={clsx(
              "home-entry-hero__model-trigger-chevron",
              isOpen && "home-entry-hero__model-trigger-chevron--open",
            )}
          >
            <ChevronDownIcon />
          </span>
        </span>
      </button>

      {isOpen && skills.length > 0 && (
        <div
          ref={menuRef}
          id={listboxId}
          className="home-entry-hero__model-menu"
          role="listbox"
          aria-label="选择模型"
        >
          <span className="home-entry-hero__model-menu-caret" aria-hidden />
          <ul className="home-entry-hero__model-menu-list">
            {skills.map((skill) => {
              const isSelected = skill.value === value;
              return (
                <li key={skill.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={clsx(
                      "home-entry-hero__model-menu-item",
                      isSelected &&
                        "home-entry-hero__model-menu-item--selected",
                    )}
                    onClick={() => handleSelect(skill.value)}
                  >
                    <span className="home-entry-hero__model-menu-item-text">
                      <span className="home-entry-hero__model-menu-item-title">
                        {skill.title}
                      </span>
                      {skill.description ? (
                        <span
                          className="home-entry-hero__model-menu-item-desc"
                          title={skill.description}
                        >
                          {skill.description}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className="home-entry-hero__model-menu-item-icon"
                      aria-hidden
                    >
                      <ChatModelSkillIcon
                        skill={skill}
                        className="home-entry-hero__model-icon-img"
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
