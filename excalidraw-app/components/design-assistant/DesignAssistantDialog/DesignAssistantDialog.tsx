import { KEYS } from "@excalidraw/common";
import { useCreatePortalContainer } from "@excalidraw/excalidraw/hooks/useCreatePortalContainer";
import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  chatTurnFromHistoryDetailItem,
  HB_ACTIVE_PROJECT_ID_CHANGED,
  isAbortError,
  resolveHbProjectIdForApi,
  waitForNextPaint,
  isDesignAssistantAnimationsDisabled,
  useDesignAssistantPanelSlideContext,
  hasComposerSegmentsContent,
  removeInlineImagePreview,
  setCanvasConversationGenerating,
} from "../../../lib";
import {
  getDefaultGenerationOptionsFromDict,
  normalizeGenerationOptionsForActiveModel,
  resolveSkillModelForMediaType,
  useGenerationOptionsDictDefaults,
  type GenerationOptionsDictDefaults,
} from "../../../lib/app/hbTemplateDictionaries";

import {
  type ChatMouseLogHistoryDetailData,
  type ChatMouseLogHistoryItem,
  type ChatMouseLogHistoryListData,
  type ChatMouseLogHistoryListRequestBody,
  type ChatPanelGenerationOptions,
  isChatMouseLogHistoryListRedirectError,
  deleteChatMouseLogHistory,
  fetchChatMouseLogHistoryDetail,
  fetchChatMouseLogHistoryList,
} from "../../../api/v1";
import { isV1UnauthorizedRedirectError } from "../../../lib/app/v1Unauthorized";
import { useChatNearBottomPin } from "../hooks/useChatNearBottomPin";
import { LeftSidebarLayoutIcon } from "../../icons";

import { DesignAssistantChatTurnRow } from "../DesignAssistantChatReplay/DesignAssistantChatReplay";

import {
  DesignAssistantFooter,
  type DesignAssistantFooterHandle,
} from "./DesignAssistantFooter";

import { DesignAssistantHeader } from "./DesignAssistantHeader";
import { DesignAssistantHistoryLoading } from "./DesignAssistantHistoryLoading";
import { DesignAssistantNewConversationWelcome } from "./DesignAssistantNewConversationWelcome";

import "./DesignAssistantDialog.scss";

import type {
  ChatTurn,
  UserMessageSegment,
  NewConversationWelcomeCard,
} from "../../../lib";

export type {
  AssistantViewState,
  ChatTurn,
  UserMessageSegment,
} from "../../../lib";

const HISTORY_CHAT_IMAGE_LOAD_TIMEOUT_MS = 800;
const HISTORY_CONVERSATION_IMAGE_LOAD_TIMEOUT_MS = 500;
const HISTORY_LIST_PAGE = 1;
/** 历史菜单列表每页条数（滚动加载更多） */
const HISTORY_MENU_PAGE_SIZE = 10;

const buildHistoryListRequestBody = (
  page: number,
  hbProjectId: string,
): ChatMouseLogHistoryListRequestBody => ({
  page,
  page_size: HISTORY_MENU_PAGE_SIZE,
  hbProjectId,
});
/** 会话详情每页条数（单会话内消息） */
const HISTORY_DETAIL_PAGE_SIZE = 10;
/** 聊天区滚到顶部附近时加载更早的历史轮次 */
const HISTORY_DETAIL_LOAD_MORE_TOP_THRESHOLD_PX = 64;

type HistoryDetailPagination = {
  conversationId: string;
  page: number;
  total: number;
};

const EMPTY_HISTORY_LIST_ITEMS: readonly ChatMouseLogHistoryItem[] = [];

function historyDetailHasMorePages(
  pagination: HistoryDetailPagination,
): boolean {
  return pagination.page * HISTORY_DETAIL_PAGE_SIZE < pagination.total;
}

export const DesignAssistantToggle: React.FC<{
  open: boolean;
  onToggle: () => void;
}> = ({ open, onToggle }) => (
  <button
    type="button"
    className="design-assistant-fab"
    aria-label="设计助手"
    aria-pressed={open}
    title="设计助手"
    onClick={onToggle}
  >
    <LeftSidebarLayoutIcon />
  </button>
);

export const DesignAssistantModal: React.FC<{
  open: boolean;
  onClose: () => void;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  /** 从首页带入的画幅 / 清晰度 / 时长 / 模型等，合并进 generationOptions 后清除 */
  initialGenerationOptions?: Partial<ChatPanelGenerationOptions>;
  onInitialGenerationOptionsApplied?: () => void;
  /** 从首页带入的图文片段（与输入区顺序一致） */
  initialComposerSegments?: readonly UserMessageSegment[];
  onInitialComposerSegmentsApplied?: () => void;
  /** 从首页带入的 skills 配置 id */
  initialSelectedSkillBookId?: string;
  onInitialSelectedSkillBookIdApplied?: () => void;
  /** 从首页带入的 skills 名称（技能列表未加载时用于实时展示） */
  initialSelectedSkillBookName?: string;
  onInitialSelectedSkillBookNameApplied?: () => void;
  /** 首页提交后自动触发发送 */
  initialComposerAutoSend?: boolean;
  onInitialComposerAutoSendApplied?: () => void;
  /**
   * 首屏 `history/list` 或画布 hydrate / 清临时占位未完成前为 true；
   * 首页 autoSend 须等其为 false，避免生成占位 decoy 残留为灰底 ×。
   */
  initialHistoryListGatePending?: boolean;
  /** 首屏 `history/list` 请求进行中（用于全页加载遮罩） */
  onInitialHistoryListLoadingChange?: (loading: boolean) => void;
}> = ({
  open,
  onClose,
  excalidrawAPI,
  initialGenerationOptions,
  onInitialGenerationOptionsApplied,
  initialComposerSegments,
  onInitialComposerSegmentsApplied,
  initialSelectedSkillBookId,
  onInitialSelectedSkillBookIdApplied,
  initialSelectedSkillBookName,
  onInitialSelectedSkillBookNameApplied,
  initialComposerAutoSend,
  onInitialComposerAutoSendApplied,
  initialHistoryListGatePending = false,
  onInitialHistoryListLoadingChange,
}) => {
  const portalRoot = useCreatePortalContainer({
    className: "excalidraw-modal-container design-assistant-mount",
  });
  const animationsDisabled = isDesignAssistantAnimationsDisabled();

  const titleId = useId();
  const footerRef = useRef<DesignAssistantFooterHandle>(null);
  const [generationOptions, setGenerationOptions] =
    useState<ChatPanelGenerationOptions>(getDefaultGenerationOptionsFromDict);

  const applyGenerationDictDefaults = useCallback(
    (defaults: GenerationOptionsDictDefaults) => {
      setGenerationOptions((prev) => ({ ...prev, ...defaults }));
    },
    [],
  );
  useGenerationOptionsDictDefaults(applyGenerationDictDefaults);
  const {
    mounted: shouldRender,
    expanded: panelVisible,
    exiting: isExiting,
    slideTargetRef,
  } = useDesignAssistantPanelSlideContext();
  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  const chatScrollEndRef = useRef<HTMLDivElement | null>(null);
  const prevHistoryConversationLoadingRef = useRef(false);
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [historyConversationLoading, setHistoryConversationLoading] =
    useState(false);
  const [composerSending, setComposerSending] = useState(false);

  useLayoutEffect(() => {
    setCanvasConversationGenerating(composerSending);
    return () => setCanvasConversationGenerating(false);
  }, [composerSending]);

  /** 挂载时拉取 `/chat/mouse/log/history/list`，供历史菜单与首屏会话恢复 */
  const [mouseLogHistoryListData, setMouseLogHistoryListData] =
    useState<ChatMouseLogHistoryListData | null>(null);
  const [historyListLoadingMore, setHistoryListLoadingMore] = useState(false);
  const historyListLoadingMoreRef = useRef(false);
  const [historyDetailPagination, setHistoryDetailPagination] =
    useState<HistoryDetailPagination | null>(null);
  const [historyDetailLoadingMore, setHistoryDetailLoadingMore] =
    useState(false);
  const historyDetailLoadingMoreRef = useRef(false);
  const historyDetailPaginationRef = useRef<HistoryDetailPagination | null>(
    null,
  );
  /** 用于区分用户上滑与程序滚到底，避免初次定位误触加载更多 */
  const historyDetailLastScrollTopRef = useRef(0);
  const [historyProjectEpoch, setHistoryProjectEpoch] = useState(0);
  const historyListBootstrapGenRef = useRef(0);
  const chatTurnsRef = useRef(chatTurns);
  const activeConversationIdRef = useRef("");
  /** 弹窗关闭后保留聊天区滚动位置；`null` 表示尚未有过可恢复的记录 */
  const savedChatScrollTopRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    chatTurnsRef.current = chatTurns;
  }, [chatTurns]);

  useLayoutEffect(() => {
    activeConversationIdRef.current =
      generationOptions.conversationId?.trim() ?? "";
  }, [generationOptions.conversationId]);

  useLayoutEffect(() => {
    historyDetailPaginationRef.current = historyDetailPagination;
  }, [historyDetailPagination]);

  useEffect(() => () => removeInlineImagePreview(), []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const segments = initialComposerSegments;
    if (!hasComposerSegmentsContent(segments ?? [])) {
      return;
    }
    if (
      initialComposerAutoSend &&
      (!excalidrawAPI || initialHistoryListGatePending)
    ) {
      return;
    }

    const markInitialComposerHydrated = () => {
      onInitialComposerSegmentsApplied?.();
      onInitialSelectedSkillBookIdApplied?.();
      onInitialSelectedSkillBookNameApplied?.();
    };

    let cancelled = false;
    void (async () => {
      await waitForNextPaint();
      if (cancelled) {
        return;
      }
      footerRef.current?.applyInitialHomeComposer({
        segments: segments!,
        selectedSkillBookId: initialSelectedSkillBookId,
        selectedSkillBookName: initialSelectedSkillBookName,
      });
      if (!initialComposerAutoSend) {
        markInitialComposerHydrated();
        return;
      }
      await waitForNextPaint();
      if (cancelled) {
        return;
      }
      footerRef.current?.submitComposer();
      onInitialComposerAutoSendApplied?.();
      onInitialGenerationOptionsApplied?.();
      markInitialComposerHydrated();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    open,
    initialComposerSegments,
    initialSelectedSkillBookId,
    initialSelectedSkillBookName,
    initialComposerAutoSend,
    excalidrawAPI,
    initialHistoryListGatePending,
    onInitialComposerSegmentsApplied,
    onInitialSelectedSkillBookIdApplied,
    onInitialSelectedSkillBookNameApplied,
    onInitialComposerAutoSendApplied,
    onInitialGenerationOptionsApplied,
  ]);

  useEffect(() => {
    if (!open || !initialGenerationOptions) {
      return;
    }
    setGenerationOptions((prev) => {
      const type = initialGenerationOptions.type ?? prev.type;
      const model = initialGenerationOptions.model
        ? resolveSkillModelForMediaType(type, initialGenerationOptions.model)
        : initialGenerationOptions.type != null
        ? resolveSkillModelForMediaType(type, prev.model)
        : prev.model;
      return normalizeGenerationOptionsForActiveModel({
        ...prev,
        ...initialGenerationOptions,
        type,
        model,
      });
    });
    if (!initialComposerAutoSend) {
      onInitialGenerationOptionsApplied?.();
    }
  }, [
    open,
    initialGenerationOptions,
    initialComposerAutoSend,
    onInitialGenerationOptionsApplied,
  ]);

  const {
    scrollContainerRef,
    canAutoScrollChat,
    setNearBottom,
    syncNearBottom,
  } = useChatNearBottomPin(open && shouldRender);

  const persistChatScrollPosition = useCallback(() => {
    const body = chatBodyRef.current;
    if (body) {
      savedChatScrollTopRef.current = body.scrollTop;
    }
  }, []);

  const restoreChatScrollPosition = useCallback(() => {
    const body = chatBodyRef.current;
    const savedScrollTop = savedChatScrollTopRef.current;
    if (!body || savedScrollTop == null) {
      return;
    }
    const maxScrollTop = Math.max(0, body.scrollHeight - body.clientHeight);
    body.scrollTop = Math.min(savedScrollTop, maxScrollTop);
  }, []);

  const setChatBodyRef = useCallback(
    (el: HTMLDivElement | null) => {
      chatBodyRef.current = el;
      scrollContainerRef(el);
      if (el) {
        restoreChatScrollPosition();
      }
    },
    [scrollContainerRef, restoreChatScrollPosition],
  );

  const applyHistoryDetailData = useCallback(
    (
      data: ChatMouseLogHistoryDetailData | undefined,
      conversationId: string,
    ) => {
      const cid = (data?.conversation_id ?? conversationId).trim();
      if (data?.items?.length) {
        setChatTurns(
          [...data.items]
            .reverse()
            .map((row) => chatTurnFromHistoryDetailItem(row)),
        );
        setHistoryDetailPagination({
          conversationId: cid,
          page: data.page,
          total: data.total,
        });
      } else {
        setChatTurns([]);
        setHistoryDetailPagination(
          cid
            ? {
                conversationId: cid,
                page: data?.page ?? HISTORY_LIST_PAGE,
                total: data?.total ?? 0,
              }
            : null,
        );
      }
      if (cid) {
        setGenerationOptions((prev) => ({ ...prev, conversationId: cid }));
      }
    },
    [],
  );

  const prependHistoryDetailPage = useCallback(
    (data: ChatMouseLogHistoryDetailData) => {
      const body = chatBodyRef.current;
      const prevScrollHeight = body?.scrollHeight ?? 0;
      const prevScrollTop = body?.scrollTop ?? 0;
      const cid = (data.conversation_id ?? "").trim();

      const newTurns = [...data.items]
        .reverse()
        .map((row) => chatTurnFromHistoryDetailItem(row));

      setChatTurns((prev) => {
        const seen = new Set(prev.map((turn) => turn.id));
        const toPrepend = newTurns.filter((turn) => !seen.has(turn.id));
        return [...toPrepend, ...prev];
      });

      setHistoryDetailPagination((prev) => {
        if (!prev || prev.conversationId !== cid) {
          return prev;
        }
        return {
          conversationId: cid,
          page: data.page,
          total: data.total,
        };
      });

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = chatBodyRef.current;
          if (!el) {
            return;
          }
          el.scrollTop = prevScrollTop + (el.scrollHeight - prevScrollHeight);
          historyDetailLastScrollTopRef.current = el.scrollTop;
        });
      });
    },
    [],
  );

  const syncHistoryDetailScrollTopRef = useCallback(() => {
    const body = chatBodyRef.current;
    if (body) {
      historyDetailLastScrollTopRef.current = body.scrollTop;
    }
  }, []);

  const loadMoreHistoryDetail = useCallback(async () => {
    const pagination = historyDetailPaginationRef.current;
    if (
      !pagination ||
      historyDetailLoadingMoreRef.current ||
      !historyDetailHasMorePages(pagination)
    ) {
      return;
    }
    const activeCid = activeConversationIdRef.current;
    if (!activeCid || pagination.conversationId !== activeCid) {
      return;
    }

    const nextPage = pagination.page + 1;
    historyDetailLoadingMoreRef.current = true;
    setHistoryDetailLoadingMore(true);
    try {
      const detailJson = await fetchChatMouseLogHistoryDetail({
        conversation_id: pagination.conversationId,
        page: nextPage,
        page_size: HISTORY_DETAIL_PAGE_SIZE,
      });
      const data = detailJson.data;
      if (!data?.items.length) {
        return;
      }
      prependHistoryDetailPage(data);
    } catch (err) {
      // eslint-disable-next-line no-console -- 联调：历史详情加载更多失败
      console.error("[mouse/log/history] load more detail failed", err);
      if (
        excalidrawAPI &&
        !excalidrawAPI.isDestroyed &&
        !isV1UnauthorizedRedirectError(err)
      ) {
        excalidrawAPI.setToast({
          message: err instanceof Error ? err.message : "加载更早的对话失败",
          variant: "error",
          closable: true,
        });
      }
    } finally {
      historyDetailLoadingMoreRef.current = false;
      setHistoryDetailLoadingMore(false);
    }
  }, [excalidrawAPI, prependHistoryDetailPage]);

  const scrollChatBodyToTop = useCallback(() => {
    const body = chatBodyRef.current;
    if (body) {
      body.scrollTop = 0;
      savedChatScrollTopRef.current = 0;
      historyDetailLastScrollTopRef.current = 0;
    }
  }, []);

  const scrollChatToEnd = useCallback((behavior: ScrollBehavior = "smooth") => {
    chatScrollEndRef.current?.scrollIntoView({
      block: "end",
      behavior,
    });
  }, []);

  /** 历史会话图片加载（含超时），避免骨架高度未定就滚动 */
  const waitForHistoryChatImages = useCallback(
    (root: HTMLElement, maxMs: number) => {
      const images = Array.from(root.querySelectorAll<HTMLImageElement>("img"));
      const pending = images.filter(
        (img) => !img.complete || img.naturalWidth === 0,
      );
      if (pending.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) {
            return;
          }
          settled = true;
          resolve();
        };
        const timer = window.setTimeout(finish, maxMs);
        let remaining = pending.length;
        const onImageSettled = () => {
          remaining -= 1;
          if (remaining <= 0) {
            window.clearTimeout(timer);
            finish();
          }
        };
        for (const img of pending) {
          img.addEventListener("load", onImageSettled, { once: true });
          img.addEventListener("error", onImageSettled, { once: true });
        }
      });
    },
    [],
  );

  /** 等 React 绘制与聊天区图片就绪后再滚到底（发送回流、出图） */
  const scrollChatToEndAfterUpdate = useCallback(
    async (
      behavior: ScrollBehavior = "smooth",
      options?: { force?: boolean },
    ) => {
      const shouldScroll = () => options?.force || canAutoScrollChat();
      if (!shouldScroll()) {
        return;
      }
      await waitForNextPaint();
      if (!shouldScroll()) {
        return;
      }
      const chatRoot = chatBodyRef.current?.querySelector(
        ".design-assistant__chat",
      );
      if (chatRoot instanceof HTMLElement) {
        await waitForHistoryChatImages(
          chatRoot,
          HISTORY_CHAT_IMAGE_LOAD_TIMEOUT_MS,
        );
      }
      await waitForNextPaint();
      if (!shouldScroll()) {
        return;
      }
      scrollChatToEnd(behavior);
      setNearBottom(true);
    },
    [
      canAutoScrollChat,
      scrollChatToEnd,
      setNearBottom,
      waitForHistoryChatImages,
    ],
  );

  useEffect(() => {
    if (!open || !shouldRender || !panelVisible) {
      return;
    }
    const body = chatBodyRef.current;
    if (!body) {
      return;
    }
    const onScroll = () => {
      persistChatScrollPosition();
      if (historyConversationLoading) {
        return;
      }

      const pagination = historyDetailPaginationRef.current;
      const scrollTop = body.scrollTop;

      if (
        !pagination ||
        historyDetailLoadingMoreRef.current ||
        composerSending ||
        pagination.conversationId !== activeConversationIdRef.current ||
        !historyDetailHasMorePages(pagination)
      ) {
        historyDetailLastScrollTopRef.current = scrollTop;
        return;
      }

      const scrolledUp = scrollTop < historyDetailLastScrollTopRef.current - 2;
      historyDetailLastScrollTopRef.current = scrollTop;

      if (
        scrolledUp &&
        scrollTop <= HISTORY_DETAIL_LOAD_MORE_TOP_THRESHOLD_PX
      ) {
        void loadMoreHistoryDetail();
      }
    };
    body.addEventListener("scroll", onScroll, { passive: true });
    return () => body.removeEventListener("scroll", onScroll);
  }, [
    composerSending,
    historyConversationLoading,
    loadMoreHistoryDetail,
    open,
    panelVisible,
    persistChatScrollPosition,
    shouldRender,
  ]);

  useLayoutEffect(() => {
    if (open) {
      return;
    }
    persistChatScrollPosition();
  }, [open, persistChatScrollPosition]);

  useLayoutEffect(() => {
    if (!open || !shouldRender || !panelVisible) {
      return;
    }
    restoreChatScrollPosition();
    syncNearBottom();

    let cancelled = false;
    void (async () => {
      await waitForNextPaint();
      if (cancelled) {
        return;
      }
      restoreChatScrollPosition();
      syncNearBottom();

      const chatRoot = chatBodyRef.current?.querySelector(
        ".design-assistant__chat",
      );
      if (chatRoot instanceof HTMLElement) {
        await waitForHistoryChatImages(
          chatRoot,
          HISTORY_CHAT_IMAGE_LOAD_TIMEOUT_MS,
        );
      }
      if (cancelled) {
        return;
      }
      restoreChatScrollPosition();
      syncNearBottom();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    open,
    shouldRender,
    panelVisible,
    restoreChatScrollPosition,
    syncNearBottom,
    waitForHistoryChatImages,
  ]);

  useEffect(() => {
    if (historyConversationLoading) {
      historyDetailLastScrollTopRef.current = 0;
      scrollChatBodyToTop();
    }
  }, [historyConversationLoading, scrollChatBodyToTop]);

  useEffect(() => {
    const wasLoading = prevHistoryConversationLoadingRef.current;
    prevHistoryConversationLoadingRef.current = historyConversationLoading;
    if (
      !wasLoading ||
      historyConversationLoading ||
      chatTurnsRef.current.length === 0
    ) {
      return;
    }

    let cancelled = false;

    void (async () => {
      await waitForNextPaint();
      if (cancelled) {
        return;
      }

      const chatRoot = chatBodyRef.current?.querySelector(
        ".design-assistant__chat",
      );
      if (chatRoot instanceof HTMLElement) {
        await waitForHistoryChatImages(
          chatRoot,
          HISTORY_CONVERSATION_IMAGE_LOAD_TIMEOUT_MS,
        );
      }
      if (cancelled) {
        return;
      }

      await waitForNextPaint();
      if (cancelled) {
        return;
      }

      scrollChatToEnd(animationsDisabled ? "auto" : "smooth");
      await waitForNextPaint();
      if (cancelled) {
        return;
      }
      syncHistoryDetailScrollTopRef();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    animationsDisabled,
    historyConversationLoading,
    scrollChatToEnd,
    syncHistoryDetailScrollTopRef,
    waitForHistoryChatImages,
  ]);

  useEffect(() => {
    const bumpHistoryProjectEpoch = () => {
      setHistoryProjectEpoch((n) => n + 1);
    };

    let syncedProjectId = resolveHbProjectIdForApi();

    const onPopState = () => {
      const nextProjectId = resolveHbProjectIdForApi();
      if (nextProjectId === syncedProjectId) {
        return;
      }
      syncedProjectId = nextProjectId;
      bumpHistoryProjectEpoch();
    };

    const onActiveProjectChanged = () => {
      syncedProjectId = resolveHbProjectIdForApi();
      bumpHistoryProjectEpoch();
    };

    window.addEventListener(
      HB_ACTIVE_PROJECT_ID_CHANGED,
      onActiveProjectChanged,
    );
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener(
        HB_ACTIVE_PROJECT_ID_CHANGED,
        onActiveProjectChanged,
      );
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  useEffect(() => {
    const finishCanvasGate = (gen: number) => {
      if (gen === historyListBootstrapGenRef.current) {
        onInitialHistoryListLoadingChange?.(false);
      }
    };

    const hbProjectId = resolveHbProjectIdForApi();
    if (!hbProjectId) {
      onInitialHistoryListLoadingChange?.(false);
      return;
    }

    const ac = new AbortController();
    let cancelled = false;
    const gen = ++historyListBootstrapGenRef.current;
    void (async () => {
      try {
        const json = await fetchChatMouseLogHistoryList(
          buildHistoryListRequestBody(HISTORY_LIST_PAGE, hbProjectId),
          { signal: ac.signal },
        );
        if (!cancelled) {
          finishCanvasGate(gen);
        }
        if (cancelled) {
          return;
        }
        if (json.data) {
          setMouseLogHistoryListData(json.data);
          const items = json.data.items ?? [];
          if (items.length === 0) {
            return;
          }
          const conversationId = items[0]!.conversation_id;
          if (!cancelled) {
            setHistoryConversationLoading(true);
          }
          try {
            const detailJson = await fetchChatMouseLogHistoryDetail(
              {
                conversation_id: conversationId,
                page: HISTORY_LIST_PAGE,
                page_size: HISTORY_DETAIL_PAGE_SIZE,
              },
              { signal: ac.signal },
            );
            if (cancelled) {
              return;
            }
            const data = detailJson.data;
            if (data?.items?.length) {
              applyHistoryDetailData(
                data,
                data.conversation_id ?? data.items[0]!.conversation_id,
              );
            }
          } catch (detailErr) {
            if (cancelled || isAbortError(detailErr)) {
              return;
            }
            // eslint-disable-next-line no-console -- 联调：详情请求失败
            console.error("[mouse/log/history] request failed", detailErr);
          } finally {
            if (!cancelled) {
              setHistoryConversationLoading(false);
            }
          }
        }
      } catch (error) {
        if (cancelled || isAbortError(error)) {
          return;
        }
        if (
          !isChatMouseLogHistoryListRedirectError(error) &&
          !isV1UnauthorizedRedirectError(error)
        ) {
          finishCanvasGate(gen);
        }
        if (!cancelled) {
          setMouseLogHistoryListData(null);
        }
      }
    })();
    return () => {
      cancelled = true;
      ac.abort();
      setHistoryConversationLoading(false);
    };
  }, [
    applyHistoryDetailData,
    historyProjectEpoch,
    onInitialHistoryListLoadingChange,
  ]);

  /** 刷新历史列表（新建会话后更新侧栏标题与历史菜单） */
  const refreshMouseLogHistoryList = useCallback(async () => {
    const hbProjectId = resolveHbProjectIdForApi();
    if (!hbProjectId) {
      return;
    }
    try {
      const json = await fetchChatMouseLogHistoryList(
        buildHistoryListRequestBody(HISTORY_LIST_PAGE, hbProjectId),
      );
      if (json.data) {
        setMouseLogHistoryListData(json.data);
      }
    } catch (err) {
      // eslint-disable-next-line no-console -- 联调：列表刷新失败
      console.error("[mouse/log/history/list] refresh failed", err);
    }
  }, []);

  const historyListHasMore = useMemo(() => {
    if (!mouseLogHistoryListData) {
      return false;
    }
    return mouseLogHistoryListData.items.length < mouseLogHistoryListData.total;
  }, [mouseLogHistoryListData]);

  const loadMoreHistoryList = useCallback(async () => {
    if (
      historyListLoadingMoreRef.current ||
      !mouseLogHistoryListData ||
      mouseLogHistoryListData.items.length >= mouseLogHistoryListData.total
    ) {
      return;
    }
    const nextPage = mouseLogHistoryListData.page + 1;
    historyListLoadingMoreRef.current = true;
    setHistoryListLoadingMore(true);
    const hbProjectId = resolveHbProjectIdForApi();
    if (!hbProjectId) {
      return;
    }
    try {
      const json = await fetchChatMouseLogHistoryList(
        buildHistoryListRequestBody(nextPage, hbProjectId),
      );
      const data = json.data;
      if (!data?.items.length) {
        return;
      }
      setMouseLogHistoryListData((prev) => {
        if (!prev) {
          return data;
        }
        const seen = new Set(
          prev.items.map((item) => item.conversation_id || item.id),
        );
        const appended = data.items.filter((item) => {
          const key = item.conversation_id || item.id;
          if (!key || seen.has(key)) {
            return false;
          }
          seen.add(key);
          return true;
        });
        return {
          ...data,
          items: [...prev.items, ...appended],
        };
      });
    } catch (err) {
      // eslint-disable-next-line no-console -- 联调：列表加载更多失败
      console.error("[mouse/log/history/list] load more failed", err);
    } finally {
      historyListLoadingMoreRef.current = false;
      setHistoryListLoadingMore(false);
    }
  }, [mouseLogHistoryListData]);

  const loadHistoryConversation = useCallback(
    async (conversationId: string) => {
      const cid = conversationId.trim();
      if (!cid || historyConversationLoading || composerSending) {
        return;
      }
      historyDetailLastScrollTopRef.current = 0;
      setHistoryDetailPagination(null);
      setHistoryConversationLoading(true);
      try {
        const detailJson = await fetchChatMouseLogHistoryDetail({
          conversation_id: cid,
          page: HISTORY_LIST_PAGE,
          page_size: HISTORY_DETAIL_PAGE_SIZE,
        });
        const data = detailJson.data;
        if (data?.items?.length) {
          applyHistoryDetailData(
            data,
            data.conversation_id ?? data.items[0]!.conversation_id,
          );
        } else {
          setChatTurns([]);
          setGenerationOptions((prev) => ({ ...prev, conversationId: cid }));
        }
      } catch (err) {
        // eslint-disable-next-line no-console -- 联调：切换会话失败
        console.error("[mouse/log/history] load conversation failed", err);
      } finally {
        setHistoryConversationLoading(false);
      }
    },
    [applyHistoryDetailData, composerSending, historyConversationLoading],
  );

  const historyListItems = useMemo(
    () => mouseLogHistoryListData?.items ?? EMPTY_HISTORY_LIST_ITEMS,
    [mouseLogHistoryListData],
  );

  const activeConversationId = useMemo(
    () => generationOptions.conversationId?.trim() ?? "",
    [generationOptions.conversationId],
  );

  const deleteHistoryConversation = useCallback(
    async (conversationId: string) => {
      const cid = conversationId.trim();
      if (!cid || cid === activeConversationId) {
        return;
      }
      try {
        await deleteChatMouseLogHistory({ conversation_id: cid });
        setMouseLogHistoryListData((prev) => {
          if (!prev) {
            return prev;
          }
          const items = prev.items.filter(
            (item) => item.conversation_id !== cid,
          );
          return {
            ...prev,
            items,
            total: Math.max(0, prev.total - 1),
          };
        });
      } catch (err) {
        // eslint-disable-next-line no-console -- 联调：删除历史会话失败
        console.error("[mouse/log/history/delete] failed", err);
        if (
          excalidrawAPI &&
          !excalidrawAPI.isDestroyed &&
          !isV1UnauthorizedRedirectError(err)
        ) {
          excalidrawAPI.setToast({
            message: err instanceof Error ? err.message : "删除历史对话失败",
            variant: "error",
            closable: true,
          });
        }
      }
    },
    [activeConversationId, excalidrawAPI],
  );

  const isNewConversation = !activeConversationId && chatTurns.length === 0;

  const startNewConversation = useCallback(() => {
    if (isNewConversation || historyConversationLoading || composerSending) {
      return;
    }
    setGenerationOptions((prev) => ({ ...prev, conversationId: "" }));
    setChatTurns([]);
    setHistoryDetailPagination(null);
    historyDetailLastScrollTopRef.current = 0;
    footerRef.current?.setComposerPrompt("");
    scrollChatBodyToTop();
    requestAnimationFrame(() => syncNearBottom());
  }, [
    composerSending,
    historyConversationLoading,
    isNewConversation,
    scrollChatBodyToTop,
    syncNearBottom,
  ]);

  const showNewConversationWelcome =
    isNewConversation && !historyConversationLoading;

  const handleSelectWelcomeCard = useCallback(
    (card: NewConversationWelcomeCard) => {
      footerRef.current?.applyWelcomeCardConfig({
        prompt: card.prompt,
        model: card.model,
        resolution: card.resolution,
        imageSize: card.imageSize,
      });
    },
    [],
  );

  useEffect(() => {
    if (!open || !shouldRender) {
      return;
    }
    const onDocKeyDown = (e: KeyboardEvent) => {
      if (e.key !== KEYS.ESCAPE) {
        return;
      }
      if (footerRef.current?.consumeEscape()) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("keydown", onDocKeyDown, { capture: true });
    return () =>
      document.removeEventListener("keydown", onDocKeyDown, { capture: true });
  }, [open, shouldRender]);

  if (!open && !shouldRender) {
    return null;
  }

  if (!portalRoot) {
    return null;
  }

  return createPortal(
    <div
      ref={slideTargetRef}
      className={clsx(
        "design-assistant",
        panelVisible && !isExiting && "design-assistant--visible",
        isExiting && "design-assistant--exiting",
        animationsDisabled && "design-assistant--animations-disabled",
      )}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
    >
      <DesignAssistantHeader
        titleId={titleId}
        historyItems={historyListItems}
        activeConversationId={activeConversationId}
        historyConversationLoading={historyConversationLoading}
        composerSending={composerSending}
        isNewConversation={isNewConversation}
        onSelectHistoryConversation={loadHistoryConversation}
        onDeleteHistoryConversation={deleteHistoryConversation}
        historyListHasMore={historyListHasMore}
        historyListLoadingMore={historyListLoadingMore}
        onLoadMoreHistoryList={loadMoreHistoryList}
        onStartNewConversation={startNewConversation}
        onClose={onClose}
      />

      <div className="design-assistant__content">
        {historyConversationLoading ? <DesignAssistantHistoryLoading /> : null}
        <div ref={setChatBodyRef} className="design-assistant__body">
          <div
            className={clsx(
              "design-assistant__chat",
              showNewConversationWelcome &&
                "design-assistant__chat--welcome-layout",
            )}
          >
            {showNewConversationWelcome ? (
              <DesignAssistantNewConversationWelcome
                onSelectCard={handleSelectWelcomeCard}
              />
            ) : null}
            {historyDetailLoadingMore ? (
              <div
                className="design-assistant__history-detail-load-more"
                role="status"
                aria-live="polite"
                aria-label="正在加载更早的对话"
              >
                <span
                  className="design-assistant__history-loading-spinner"
                  aria-hidden
                />
              </div>
            ) : null}
            {chatTurns.map((turn) => (
              <DesignAssistantChatTurnRow
                key={turn.id}
                turn={turn}
                excalidrawAPI={excalidrawAPI}
              />
            ))}
            <div
              ref={chatScrollEndRef}
              className="design-assistant__chat-anchor"
            />
          </div>
        </div>

        <DesignAssistantFooter
          ref={footerRef}
          panelOpen={open && shouldRender}
          excalidrawAPI={excalidrawAPI}
          generationOptions={generationOptions}
          onGenerationOptionsChange={setGenerationOptions}
          onChatTurnsChange={setChatTurns}
          chatScrollEndRef={chatScrollEndRef}
          onScrollChatAfterUpdate={scrollChatToEndAfterUpdate}
          onIsSendingChange={setComposerSending}
          onRefreshHistoryList={refreshMouseLogHistoryList}
        />
      </div>
    </div>,
    portalRoot,
  );
};
