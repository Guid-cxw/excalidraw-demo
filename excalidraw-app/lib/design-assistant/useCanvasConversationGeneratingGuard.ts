import { useEffect } from "react";

import {
  CANVAS_CONVERSATION_HISTORY_GUARD_STATE,
  confirmLeaveCanvasWhileGenerating,
  isCanvasConversationGenerating,
  resetCanvasConversationGeneratingGuard,
  subscribeCanvasConversationGenerating,
} from "./canvasConversationGenerating";

/**
 * 画布页：对话生成中拦截刷新、浏览器回退与路由离开。
 * 使用 history 占位 + popstate，兼容 BrowserRouter（无需 data router）。
 */
export const useCanvasConversationGeneratingGuard = (): void => {
  useEffect(() => {
    resetCanvasConversationGeneratingGuard();

    let trapPushed = false;

    const pushHistoryTrap = () => {
      if (trapPushed) {
        return;
      }
      window.history.pushState(
        CANVAS_CONVERSATION_HISTORY_GUARD_STATE,
        "",
        window.location.href,
      );
      trapPushed = true;
    };

    const clearHistoryTrap = () => {
      trapPushed = false;
    };

    const syncHistoryTrap = (generating: boolean) => {
      if (generating) {
        pushHistoryTrap();
      } else {
        clearHistoryTrap();
      }
    };

    syncHistoryTrap(isCanvasConversationGenerating());

    const onPopState = () => {
      if (!isCanvasConversationGenerating()) {
        clearHistoryTrap();
        return;
      }

      clearHistoryTrap();

      if (confirmLeaveCanvasWhileGenerating()) {
        window.history.back();
        return;
      }

      pushHistoryTrap();
    };

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isCanvasConversationGenerating()) {
        return;
      }
      event.preventDefault();
      event.returnValue = "";
    };

    const unsubscribeGenerating = subscribeCanvasConversationGenerating(
      syncHistoryTrap,
    );

    window.addEventListener("popstate", onPopState);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      unsubscribeGenerating();
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);
};
