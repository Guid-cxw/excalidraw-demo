import type { KeyboardEvent } from "react";

/** 将 Enter / Space 当作点击（用于 role="button" 的非 button 容器） */
export const onActionKeyDown = (
  event: KeyboardEvent,
  action: () => void,
): void => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    action();
  }
};
