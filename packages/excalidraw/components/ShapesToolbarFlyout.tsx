import clsx from "clsx";
import { HoverCard } from "radix-ui";
import { useCallback, useRef, useState } from "react";

import { capitalizeString } from "@excalidraw/common";

import { trackEvent } from "../analytics";
import { t } from "../i18n";

import { useExcalidrawContainer } from "./App";
import { getToolbarTools } from "./shapes";
import { ToolButton } from "./ToolButton";
import { usePreferToolbarTapFlyout } from "../hooks/usePreferToolbarTapFlyout";
import { useDismissTapFlyoutOnOutsidePointerDown } from "../hooks/useDismissTapFlyoutOnOutsidePointerDown";

import "./ShapesToolbarFlyout.scss";

import type { AppClassProperties, AppProps, UIAppState } from "../types";

/** 与「更多工具」浮层一致：sideOffset 8px + margin-top 0.375rem（见 Toolbar.scss） */
export const TOOLBAR_HOVER_FLYOUT_SIDE_OFFSET = 8;

/** 合并进同一 HoverCard 的工具（形状行 + 文本行：自由书写、橡皮） */
const FLYOUT_TOOLBAR_VALUES = [
  "rectangle",
  "diamond",
  "ellipse",
  "arrow",
  "line",
  "freedraw",
  "eraser",
] as const;

type FlyoutToolbarValue = typeof FLYOUT_TOOLBAR_VALUES[number];

const SHAPE_ROW_SET = new Set<string>(FLYOUT_TOOLBAR_VALUES.slice(0, 5));
const TEXT_ROW_SET = new Set<string>(FLYOUT_TOOLBAR_VALUES.slice(5));

type ToolbarToolEntry = ReturnType<typeof getToolbarTools>[number];

type FlyoutToolbarEntry = {
  readonly icon: ToolbarToolEntry["icon"];
  readonly value: FlyoutToolbarValue;
  readonly key: string | readonly string[] | null;
  readonly numericKey: string | null;
  readonly fillable: boolean;
};

const FLYOUT_GROUP_SET = new Set<string>(FLYOUT_TOOLBAR_VALUES);

function isFlyoutToolbarEntry(
  entry: ToolbarToolEntry,
): entry is ToolbarToolEntry & { value: FlyoutToolbarValue } {
  return FLYOUT_GROUP_SET.has(entry.value);
}

function toFlyoutToolbarEntry(
  entry: ToolbarToolEntry & { value: FlyoutToolbarValue },
): FlyoutToolbarEntry {
  return {
    icon: entry.icon,
    value: entry.value,
    key: entry.key as FlyoutToolbarEntry["key"],
    numericKey: entry.numericKey,
    fillable: entry.fillable,
  };
}

/** 名称保留：含形状 + 自由书写 + 橡皮，供 ShapesSwitcher 折叠主工具栏项 */
export function isBasicShapeToolbarGroupMember(value: string): boolean {
  return FLYOUT_GROUP_SET.has(value);
}

export function getBasicShapesToolbarFlyoutAnchorValue(
  app: AppClassProperties,
  UIOptions: AppProps["UIOptions"],
): string | null {
  return getFlyoutToolbarGroupEntries(app, UIOptions)[0]?.value ?? null;
}

function isToolbarFlyoutEntryVisible(
  value: string,
  toolbar: boolean | undefined,
  UIOptions: AppProps["UIOptions"],
): boolean {
  if (toolbar === false) {
    return false;
  }
  if (
    UIOptions.tools?.[
      value as keyof NonNullable<AppProps["UIOptions"]["tools"]>
    ] === false
  ) {
    return false;
  }
  return true;
}

/** 按主工具栏顺序：形状行 + 文本行（自由书写、橡皮） */
function getFlyoutToolbarGroupEntries(
  app: AppClassProperties,
  UIOptions: AppProps["UIOptions"],
): FlyoutToolbarEntry[] {
  const out: FlyoutToolbarEntry[] = [];
  for (const entry of getToolbarTools(app)) {
    if (!isFlyoutToolbarEntry(entry)) {
      continue;
    }
    if (!isToolbarFlyoutEntryVisible(entry.value, entry.toolbar, UIOptions)) {
      continue;
    }
    out.push(toFlyoutToolbarEntry(entry));
  }
  return out;
}

function firstKeyLetter(
  key: string | readonly string[] | null | undefined,
): string | undefined {
  if (key == null) {
    return undefined;
  }
  if (typeof key === "string") {
    return capitalizeString(key);
  }
  if (key.length === 0) {
    return undefined;
  }
  return capitalizeString(key[0]!);
}

/** 与主工具栏 ToolButton 的 title / aria-keyshortcuts 文案规则对齐 */
export function getToolbarShortcutParts(entry: {
  key: string | readonly string[] | null | undefined;
  numericKey: string | null;
}): { shortcut: string; keybindingLabel: string | null } {
  const letter = firstKeyLetter(entry.key);
  const nk = entry.numericKey;
  const shortcut =
    letter && nk != null
      ? `${letter} ${t("helpDialog.or")} ${nk}`
      : letter ?? `${nk ?? ""}`;
  const keybindingLabel = nk || letter || null;
  return { shortcut, keybindingLabel };
}

function partitionFlyoutRows(entries: readonly FlyoutToolbarEntry[]): {
  shapeEntries: FlyoutToolbarEntry[];
  textEntries: FlyoutToolbarEntry[];
} {
  const shapeEntries: FlyoutToolbarEntry[] = [];
  const textEntries: FlyoutToolbarEntry[] = [];
  for (const e of entries) {
    if (SHAPE_ROW_SET.has(e.value)) {
      shapeEntries.push(e);
    } else if (TEXT_ROW_SET.has(e.value)) {
      textEntries.push(e);
    }
  }
  return { shapeEntries, textEntries };
}

function renderFlyoutRowToolButton(
  entry: FlyoutToolbarEntry,
  activeToolType: string,
  app: AppClassProperties,
  onAfterSelect?: () => void,
) {
  const label = t(`toolBar.${entry.value}`);
  const { shortcut, keybindingLabel } = getToolbarShortcutParts(entry);

  return (
    <ToolButton
      key={entry.value}
      className={clsx("Shape", {
        fillable: entry.fillable,
      })}
      type="button"
      icon={entry.icon}
      title={`${capitalizeString(label)} — ${shortcut}`}
      keyBindingLabel={keybindingLabel}
      aria-label={capitalizeString(label)}
      aria-keyshortcuts={shortcut}
      data-testid={`toolbar-${entry.value}`}
      selected={activeToolType === entry.value}
      onClick={() => {
        if (app.state.activeTool.type !== entry.value) {
          trackEvent("toolbar", entry.value, "ui");
        }
        app.setActiveTool({ type: entry.value });
        onAfterSelect?.();
      }}
    />
  );
}

function renderFlyoutSection(
  headingKey: "toolBar.shapeToolsFlyout" | "toolBar.textToolsFlyout",
  entries: readonly FlyoutToolbarEntry[],
  activeToolType: string,
  app: AppClassProperties,
  sectionClassName?: string,
  onAfterSelect?: () => void,
) {
  if (entries.length === 0) {
    return null;
  }
  return (
    <div className={clsx("ShapesToolbarFlyout__section", sectionClassName)}>
      <div className="ShapesToolbarFlyout__heading">{t(headingKey)}</div>
      <div className="ShapesToolbarFlyout__row">
        {entries.map((entry) =>
          renderFlyoutRowToolButton(
            entry,
            activeToolType,
            app,
            onAfterSelect,
          ),
        )}
      </div>
    </div>
  );
}

type ShapesToolbarFlyoutProps = {
  app: AppClassProperties;
  activeTool: UIAppState["activeTool"];
  UIOptions: AppProps["UIOptions"];
};

export const ShapesToolbarFlyout = ({
  app,
  activeTool,
  UIOptions,
}: ShapesToolbarFlyoutProps) => {
  const { container } = useExcalidrawContainer();
  const preferTapFlyout = usePreferToolbarTapFlyout();
  const [isFlyoutOpen, setIsFlyoutOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const allEntries = getFlyoutToolbarGroupEntries(app, UIOptions);

  const closeFlyout = useCallback(() => {
    setIsFlyoutOpen(false);
  }, []);

  useDismissTapFlyoutOnOutsidePointerDown({
    enabled: preferTapFlyout,
    isOpen: isFlyoutOpen,
    onClose: closeFlyout,
    triggerRef,
    contentSelector: ".ShapesToolbarFlyout-content",
  });

  if (allEntries.length === 0) {
    return null;
  }

  if (allEntries.length === 1) {
    const only = allEntries[0]!;
    const { value, icon, fillable } = only;
    const label = t(`toolBar.${value}`);
    const { shortcut, keybindingLabel } = getToolbarShortcutParts(only);

    return (
      <ToolButton
        className={clsx("Shape", { fillable })}
        key={value}
        type="radio"
        icon={icon}
        checked={activeTool.type === value}
        name="editor-current-shape"
        title={`${capitalizeString(label)} — ${shortcut}`}
        keyBindingLabel={keybindingLabel}
        aria-label={capitalizeString(label)}
        aria-keyshortcuts={shortcut}
        data-testid={`toolbar-${value}`}
        onPointerDown={({ pointerType }) => {
          if (!app.state.penDetected && pointerType === "pen") {
            app.togglePenMode(true);
          }
        }}
        onChange={() => {
          if (app.state.activeTool.type !== value) {
            trackEvent("toolbar", value, "ui");
          }
          app.setActiveTool({ type: value });
        }}
      />
    );
  }

  const { shapeEntries, textEntries } = partitionFlyoutRows(allEntries);

  const displayed =
    allEntries.find((e) => e.value === activeTool.type) ?? allEntries[0]!;
  const { shortcut, keybindingLabel } = getToolbarShortcutParts(displayed);
  const groupActive = allEntries.some((e) => e.value === activeTool.type);

  return (
    <HoverCard.Root
      open={preferTapFlyout ? isFlyoutOpen : undefined}
      onOpenChange={preferTapFlyout ? setIsFlyoutOpen : undefined}
      openDelay={preferTapFlyout ? 0 : 120}
      closeDelay={preferTapFlyout ? 0 : 80}
    >
      <HoverCard.Trigger asChild>
        <div
          ref={triggerRef}
          className="ShapesToolbarFlyout__trigger-wrap"
          onClick={
            preferTapFlyout
              ? (event) => {
                  event.stopPropagation();
                  setIsFlyoutOpen((open) => !open);
                }
              : undefined
          }
        >
          <ToolButton
            className={clsx("Shape", {
              fillable: displayed.fillable,
              active: groupActive,
            })}
            type="radio"
            icon={displayed.icon}
            checked={groupActive}
            name="editor-current-shape"
            showTooltip={!preferTapFlyout}
            keyBindingLabel={keybindingLabel}
            aria-label={t("toolBar.shapeTextToolsFlyout")}
            aria-keyshortcuts={shortcut}
            data-testid="toolbar-basic-shapes-flyout"
            onPointerDown={({ pointerType }) => {
              if (!app.state.penDetected && pointerType === "pen") {
                app.togglePenMode(true);
              }
            }}
            onChange={() => {
              if (preferTapFlyout) {
                return;
              }
              if (app.state.activeTool.type !== displayed.value) {
                trackEvent("toolbar", displayed.value, "ui");
              }
              app.setActiveTool({ type: displayed.value });
            }}
          />
        </div>
      </HoverCard.Trigger>
      {/* forceMount 会在关闭后仍挂载 Popper 层，与「更多工具」下拉同 z-index 时易挡住其可点区域 */}
      <HoverCard.Portal container={container ?? undefined}>
          <HoverCard.Content
            className="ShapesToolbarFlyout-content"
            side="bottom"
            align="center"
            sideOffset={TOOLBAR_HOVER_FLYOUT_SIDE_OFFSET}
            collisionPadding={8}
            collisionBoundary={container ?? undefined}
          >
          {renderFlyoutSection(
            "toolBar.shapeToolsFlyout",
            shapeEntries,
            activeTool.type,
            app,
            undefined,
            preferTapFlyout ? closeFlyout : undefined,
          )}
          {renderFlyoutSection(
            "toolBar.textToolsFlyout",
            textEntries,
            activeTool.type,
            app,
            shapeEntries.length > 0
              ? "ShapesToolbarFlyout__section--text"
              : undefined,
            preferTapFlyout ? closeFlyout : undefined,
          )}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
};
