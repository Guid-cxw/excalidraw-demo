import clsx from "clsx";
import React from "react";

import type { HbSkillBookItem } from "../../api/v1";
import {
  SKILL_BOOK_TYPE_FILTERS,
  skillBookEmptyListMessage,
  type SkillBookTypeFilter,
} from "../../lib/design-assistant/skillBook";
import { SkillBookIcon } from "../icons";

export type SkillBookPopoverAnchor = "start" | "end" | "center";
export type SkillBookPopoverPlacement = "above" | "below";

export type SkillBookPopoverPanelProps = {
  menuId: string;
  popoverTitleId: string;
  typeFilter: SkillBookTypeFilter;
  onTypeFilterChange: (filter: SkillBookTypeFilter) => void;
  items: readonly HbSkillBookItem[];
  selectedId: string | null;
  onSelect: (item: HbSkillBookItem) => void;
  /** 画布 / 首页 composer：相对触发按钮居中 */
  anchor?: SkillBookPopoverAnchor;
  /** 弹层相对触发按钮的展开方向，默认向上 */
  placement?: SkillBookPopoverPlacement;
};

/** skills 技能书浮层内容（与画布 design-assistant 共用样式类名） */
export const SkillBookPopoverPanel: React.FC<SkillBookPopoverPanelProps> = ({
  menuId,
  popoverTitleId,
  typeFilter,
  onTypeFilterChange,
  items,
  selectedId,
  onSelect,
  anchor = "start",
  placement = "above",
}) => (
  <div
    className={clsx(
      "design-assistant__skill-popover",
      "design-assistant__skill-book-popover",
      placement === "below" && "design-assistant__skill-book-popover--below",
      anchor === "end" && "design-assistant__skill-book-popover--anchor-end",
      anchor === "center" &&
        "design-assistant__skill-book-popover--anchor-center",
    )}
  >
    <div
      id={popoverTitleId}
      className="design-assistant__skill-popover-title"
    >
      skills
    </div>
    <div
      className="design-assistant__skill-pref-tabs"
      role="tablist"
      aria-label="skills 类型"
    >
      {SKILL_BOOK_TYPE_FILTERS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={typeFilter === value}
          className={clsx(
            "design-assistant__skill-pref-tab",
            typeFilter === value && "design-assistant__skill-pref-tab--active",
          )}
          onClick={() => onTypeFilterChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
    <div
      id={menuId}
      className="design-assistant__skill-pref-scroll"
      role="listbox"
      aria-labelledby={popoverTitleId}
    >
      {items.length > 0 ? (
        items.map((item) => {
          const selected = selectedId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={selected}
              className={clsx(
                "design-assistant__skill-option",
                selected && "design-assistant__skill-option--selected",
              )}
              onClick={() => onSelect(item)}
            >
              <div className="design-assistant__skill-option-text">
                <span className="design-assistant__skill-option-title">
                  {item.name}
                </span>
                <span className="design-assistant__skill-option-desc">
                  {item.intro}
                </span>
              </div>
              <span
                className="design-assistant__skill-option-icon"
                aria-hidden
              >
                {item.file_id_url ? (
                  <img
                    src={item.file_id_url}
                    alt=""
                    className="design-assistant__skill-option-icon-img"
                    draggable={false}
                  />
                ) : (
                  <SkillBookIcon />
                )}
              </span>
            </button>
          );
        })
      ) : (
        <div className="design-assistant__skill-book-empty">
          {skillBookEmptyListMessage(typeFilter)}
        </div>
      )}
    </div>
  </div>
);

export type SkillBookPopoverWrapProps = {
  wrapRef?: React.RefObject<HTMLDivElement | null>;
  menuOpen: boolean;
  children: React.ReactNode;
} & SkillBookPopoverPanelProps;

/** 带定位容器的 skills 弹窗（面板 + 触发器 slot） */
export const SkillBookPopoverWrap: React.FC<SkillBookPopoverWrapProps> = ({
  wrapRef,
  menuOpen,
  children,
  ...panelProps
}) => (
  <div
    className={clsx(
      "design-assistant__skill-book-wrap",
      menuOpen && "design-assistant__skill-book-wrap--popover-open",
    )}
    ref={wrapRef}
  >
    {menuOpen && <SkillBookPopoverPanel {...panelProps} />}
    {children}
  </div>
);
