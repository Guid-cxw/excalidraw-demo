import { createPortal } from "react-dom";

export type AssistantImageToolbarFlowHintProps = {
  /** 如「选择放大倍数」「选择扩展倍数」 */
  message: string;
};

/** 画布设计助手图片流程条顶部提示（Esc 退出）；叠放见 `DesignAssistantCanvasImageLabels.scss` 中 `__toolbar-flow-hint` */
export function AssistantImageToolbarFlowHint({
  message,
}: AssistantImageToolbarFlowHintProps) {
  return createPortal(
    <div
      className="design-assistant-canvas-image-labels__toolbar-flow-hint"
      role="status"
      aria-live="polite"
    >
      <span className="design-assistant-canvas-image-labels__toolbar-flow-hint-text">
        {message}
      </span>
      <kbd
        className="design-assistant-canvas-image-labels__toolbar-flow-hint-kbd"
        aria-hidden
      >
        Esc
      </kbd>
      <span className="design-assistant-canvas-image-labels__toolbar-flow-hint-text">
        退出
      </span>
    </div>,
    document.body,
  );
}
