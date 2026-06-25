type CanvasConversationGuardPhase = "idle" | "generating" | "leaving";

let guardPhase: CanvasConversationGuardPhase = "idle";

export const CANVAS_CONVERSATION_GENERATING_CHANGE_EVENT =
  "excalidraw-canvas-conversation-generating-change" as const;

export const CANVAS_CONVERSATION_GENERATING_LEAVE_MESSAGE =
  "当前对话正在生成中，离开或刷新页面后生成结果不会被保存。确定要离开吗？";

/** 回退拦截用的 history.state 标记 */
export const CANVAS_CONVERSATION_HISTORY_GUARD_STATE = {
  canvasConversationGeneratingGuard: true,
} as const;

const emitGeneratingChange = (generating: boolean): void => {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(
    new CustomEvent(CANVAS_CONVERSATION_GENERATING_CHANGE_EVENT, {
      detail: generating,
    }),
  );
};

/** 画布重新挂载时恢复（例如确认离开但 history 未真正跳走） */
export const resetCanvasConversationGeneratingGuard = (): void => {
  if (guardPhase !== "leaving") {
    return;
  }
  guardPhase = "idle";
};

export const setCanvasConversationGenerating = (generating: boolean): void => {
  if (guardPhase === "leaving") {
    return;
  }
  const next: CanvasConversationGuardPhase = generating ? "generating" : "idle";
  if (guardPhase === next) {
    return;
  }
  guardPhase = next;
  emitGeneratingChange(generating);
};

export const isCanvasConversationGenerating = (): boolean =>
  guardPhase === "generating";

export const subscribeCanvasConversationGenerating = (
  listener: (generating: boolean) => void,
): (() => void) => {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  listener(isCanvasConversationGenerating());

  const handler = (event: Event) => {
    listener((event as CustomEvent<boolean>).detail);
  };
  window.addEventListener(CANVAS_CONVERSATION_GENERATING_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener(
      CANVAS_CONVERSATION_GENERATING_CHANGE_EVENT,
      handler,
    );
  };
};

const acknowledgeCanvasConversationLeave = (): void => {
  if (guardPhase !== "generating") {
    return;
  }
  guardPhase = "leaving";
  emitGeneratingChange(false);
};

/** 未在生成时直接放行；生成中则弹出确认，确认后解除拦截避免 beforeunload 二次弹窗 */
export const confirmLeaveCanvasWhileGenerating = (): boolean => {
  if (!isCanvasConversationGenerating()) {
    return true;
  }
  const confirmed = window.confirm(
    CANVAS_CONVERSATION_GENERATING_LEAVE_MESSAGE,
  );
  if (confirmed) {
    acknowledgeCanvasConversationLeave();
  }
  return confirmed;
};
