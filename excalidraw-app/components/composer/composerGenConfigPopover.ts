import type { MutableRefObject } from "react";

/** 画幅 / 清晰度 / 模型工具条弹层：面板与触发按钮（点击时不视为「外部」） */
export const COMPOSER_GEN_CONFIG_POPOVER_INTERIOR_SELECTOR =
  ".composer-gen-config__model-popover, .composer-gen-config__config-popover, .composer-gen-config__aspect-popover, .composer-gen-config__resolution-popover, .composer-gen-config__tool-btn";

export function isComposerGenConfigPopoverInterior(
  target: EventTarget | null,
): boolean {
  return (
    target instanceof Element &&
    !!target.closest(COMPOSER_GEN_CONFIG_POPOVER_INTERIOR_SELECTOR)
  );
}

export type ComposerToolbarPopoverCloseRefs = {
  closeModelMenuRef: MutableRefObject<(() => void) | null>;
  closeGenConfigMenusRef: MutableRefObject<(() => void) | null>;
};

export function dismissComposerToolbarPopoversUnlessInterior(
  target: EventTarget | null,
  refs: ComposerToolbarPopoverCloseRefs,
): void {
  if (isComposerGenConfigPopoverInterior(target)) {
    return;
  }
  refs.closeModelMenuRef.current?.();
  refs.closeGenConfigMenusRef.current?.();
}
