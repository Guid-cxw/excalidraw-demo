import { useCallback, useEffect, useRef, useState } from "react";

/** 距聊天区底部在此范围内视为「贴底」，发送后可自动滚动 */
export const CHAT_SCROLL_BOTTOM_SAFE_MARGIN_PX = 50;

export function isChatScrollNearBottom(
  el: HTMLElement,
  marginPx = CHAT_SCROLL_BOTTOM_SAFE_MARGIN_PX,
): boolean {
  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
  return distanceFromBottom <= marginPx;
}

/**
 * 侦听聊天区滚轮/滚动，维护是否跟随底部（供发送回流是否自动滚到底）。
 * 使用 callback ref 挂载监听，避免首帧 ref 为空导致侦听未绑定。
 */
export function useChatNearBottomPin(enabled: boolean) {
  const scrollElRef = useRef<HTMLElement | null>(null);
  const lastScrollTopRef = useRef(0);
  const followTailRef = useRef(false);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);

  const syncNearBottom = useCallback(() => {
    const el = scrollElRef.current;
    if (!el) {
      return;
    }
    const near = isChatScrollNearBottom(el);
    if (near) {
      followTailRef.current = true;
    } else if (el.scrollTop < lastScrollTopRef.current - 2) {
      // 仅在上滑（scrollTop 减小）时取消跟随；内容增高导致「离底变远」不算上滑
      followTailRef.current = false;
    }
    lastScrollTopRef.current = el.scrollTop;
  }, []);

  const scrollContainerRef = useCallback((el: HTMLElement | null) => {
    scrollElRef.current = el;
    setScrollEl(el);
    if (el) {
      lastScrollTopRef.current = el.scrollTop;
      followTailRef.current = isChatScrollNearBottom(el);
    }
  }, []);

  useEffect(() => {
    if (!enabled || !scrollEl) {
      return;
    }

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) {
        followTailRef.current = false;
      }
      requestAnimationFrame(syncNearBottom);
    };
    const onScroll = () => {
      syncNearBottom();
    };

    scrollEl.addEventListener("wheel", onWheel, { passive: true });
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    syncNearBottom();

    return () => {
      scrollEl.removeEventListener("wheel", onWheel);
      scrollEl.removeEventListener("scroll", onScroll);
    };
  }, [enabled, scrollEl, syncNearBottom]);

  const canAutoScrollChat = useCallback(() => {
    const el = scrollElRef.current;
    if (!el) {
      return false;
    }
    syncNearBottom();
    return followTailRef.current;
  }, [syncNearBottom]);

  const setNearBottom = useCallback((nearBottom: boolean) => {
    followTailRef.current = nearBottom;
    const el = scrollElRef.current;
    if (el) {
      lastScrollTopRef.current = el.scrollTop;
    }
  }, []);

  return {
    scrollContainerRef,
    canAutoScrollChat,
    setNearBottom,
    syncNearBottom,
  };
}
