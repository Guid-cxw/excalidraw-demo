import { Tooltip } from "@excalidraw/excalidraw/components/Tooltip";
import clsx from "clsx";
import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useCloseOnPointerDownOutside } from "../hooks/useCloseOnPointerDownOutside";
import { formatDesignAssistantHistoryQuestionLabel } from "../lib/generationOptions";
import {
  CloseXIcon,
  HistoryDeleteIcon,
  HistoryIcon,
  PlusIcon,
} from "../shared/DesignAssistantIcons";

import type { ChatMouseLogHistoryItem } from "../../../api/v1";

/** 高于 --zIndex-design-assistant-mount，否则全局 tooltip 会被侧栏遮住 */
const HEADER_TOOLTIP_Z_INDEX = "var(--zIndex-design-assistant-inline-preview)";

type HistoryListEntry = {
  key: string;
  conversationId: string;
  label: string;
  isActive: boolean;
};

const HistorySearchIcon = () => (
  <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden>
    <path
      fill="currentColor"
      d="M7.333 1.333a6 6 0 1 1 0 12 6 6 0 0 1 0-12m0 1.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6m7.94 9.26a.6.6 0 0 1 .848.848l-1.414 1.415a.6.6 0 0 1-.848-.849z"
    />
  </svg>
);

type HistoryDeleteConfirmTarget = {
  conversationId: string;
  label: string;
};

const HistoryDeleteConfirmAlertIcon = () => (
  <span className="design-assistant__history-delete-confirm-icon" aria-hidden>
    !
  </span>
);

export type DesignAssistantHeaderProps = {
  titleId: string;
  historyItems: readonly ChatMouseLogHistoryItem[];
  activeConversationId: string;
  /** 正在拉取历史会话详情 */
  historyConversationLoading?: boolean;
  /** 消息发送中，接口尚未全部返回 */
  composerSending?: boolean;
  /** 已是新对话（无会话 id 且无聊天记录），禁止再次新建 */
  isNewConversation?: boolean;
  onSelectHistoryConversation: (conversationId: string) => void | Promise<void>;
  onDeleteHistoryConversation: (conversationId: string) => void | Promise<void>;
  historyListHasMore?: boolean;
  historyListLoadingMore?: boolean;
  onLoadMoreHistoryList?: () => void | Promise<void>;
  onStartNewConversation: () => void;
  onClose: () => void;
};

const HISTORY_LIST_LOAD_MORE_THRESHOLD_PX = 48;

const DesignAssistantHeaderComponent = ({
  titleId,
  historyItems,
  activeConversationId,
  historyConversationLoading = false,
  composerSending = false,
  isNewConversation = false,
  onSelectHistoryConversation,
  onDeleteHistoryConversation,
  historyListHasMore = false,
  historyListLoadingMore = false,
  onLoadMoreHistoryList,
  onStartNewConversation,
  onClose,
}: DesignAssistantHeaderProps) => {
  const historySwitchDisabled = historyConversationLoading || composerSending;
  const newConversationDisabled = isNewConversation || historySwitchDisabled;

  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
  const [historySearchQuery, setHistorySearchQuery] = useState("");
  const [deletingConversationId, setDeletingConversationId] = useState<
    string | null
  >(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] =
    useState<HistoryDeleteConfirmTarget | null>(null);
  const historyMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const historyMenuRef = useRef<HTMLDivElement | null>(null);
  const historyListRef = useRef<HTMLUListElement | null>(null);
  const historyListLoadMoreLockRef = useRef(false);

  const closeHistoryMenu = useCallback(() => {
    setHistoryMenuOpen(false);
  }, []);

  useCloseOnPointerDownOutside(
    historyMenuOpen,
    historyMenuBtnRef,
    historyMenuRef,
    closeHistoryMenu,
  );

  useEffect(() => {
    if (!historyMenuOpen) {
      setHistorySearchQuery("");
      setDeleteConfirmTarget(null);
    }
  }, [historyMenuOpen]);

  useEffect(() => {
    if (historySwitchDisabled && historyMenuOpen) {
      setHistoryMenuOpen(false);
    }
  }, [historySwitchDisabled, historyMenuOpen]);

  /** 当前会话在历史列表中的 question 展示文案（与列表项 label 同源） */
  const historyQuestionLabel = useMemo(() => {
    if (!activeConversationId) {
      return "新对话";
    }
    const item = historyItems.find(
      (historyItem) => historyItem.conversation_id === activeConversationId,
    );
    return formatDesignAssistantHistoryQuestionLabel(item?.question, "新对话");
  }, [activeConversationId, historyItems]);

  const historyListEntries = useMemo((): HistoryListEntry[] => {
    const q = historySearchQuery.trim().toLowerCase();
    const entries: HistoryListEntry[] = [];
    for (const item of historyItems) {
      const conversationId = item.conversation_id;
      const label = formatDesignAssistantHistoryQuestionLabel(
        item.question,
        "未命名对话",
      );
      if (q && !label.toLowerCase().includes(q)) {
        continue;
      }
      entries.push({
        key: item.id || conversationId || label,
        conversationId,
        label,
        isActive:
          Boolean(conversationId) && conversationId === activeConversationId,
      });
    }
    return entries;
  }, [historyItems, historySearchQuery, activeConversationId]);

  const historyEmptyMessage = historySearchQuery.trim()
    ? "无匹配对话"
    : "暂无历史对话";

  const handleSelectHistory = useCallback(
    (conversationId: string) => {
      if (historySwitchDisabled) {
        return;
      }
      void onSelectHistoryConversation(conversationId);
      closeHistoryMenu();
    },
    [closeHistoryMenu, historySwitchDisabled, onSelectHistoryConversation],
  );

  const historyButtonTooltip = composerSending
    ? "发送中，暂无法切换"
    : historyConversationLoading
    ? "正在加载对话"
    : "历史对话";

  const newConversationButtonTooltip = composerSending
    ? "发送中，暂无法新建"
    : historyConversationLoading
    ? "正在加载对话"
    : isNewConversation
    ? "当前已是新对话"
    : "新建对话";

  const handleStartNewConversation = useCallback(() => {
    if (newConversationDisabled) {
      return;
    }
    onStartNewConversation();
  }, [newConversationDisabled, onStartNewConversation]);

  const openDeleteConfirm = useCallback(
    (conversationId: string, label: string) => {
      if (
        historySwitchDisabled ||
        deletingConversationId ||
        deleteConfirmTarget
      ) {
        return;
      }
      const cid = conversationId.trim();
      if (!cid || cid === activeConversationId) {
        return;
      }
      setDeleteConfirmTarget({ conversationId: cid, label });
    },
    [
      activeConversationId,
      deleteConfirmTarget,
      deletingConversationId,
      historySwitchDisabled,
    ],
  );

  const closeDeleteConfirm = useCallback(() => {
    if (deletingConversationId) {
      return;
    }
    setDeleteConfirmTarget(null);
  }, [deletingConversationId]);

  useEffect(() => {
    historyListLoadMoreLockRef.current = historyListLoadingMore;
  }, [historyListLoadingMore]);

  /** 首屏不足一屏高度时继续拉取，直至可滚动或已无更多 */
  useEffect(() => {
    if (
      !historyMenuOpen ||
      !historyListHasMore ||
      historyListLoadingMore ||
      !onLoadMoreHistoryList
    ) {
      return;
    }
    const listEl = historyListRef.current;
    if (!listEl) {
      return;
    }
    if (listEl.scrollHeight <= listEl.clientHeight + 1) {
      void onLoadMoreHistoryList();
    }
  }, [
    historyListEntries.length,
    historyListHasMore,
    historyListLoadingMore,
    historyMenuOpen,
    onLoadMoreHistoryList,
  ]);

  const handleHistoryListScroll = useCallback(() => {
    if (
      !historyListHasMore ||
      historyListLoadingMore ||
      historyListLoadMoreLockRef.current ||
      !onLoadMoreHistoryList ||
      deleteConfirmTarget ||
      deletingConversationId
    ) {
      return;
    }
    const listEl = historyListRef.current;
    if (!listEl) {
      return;
    }
    const remaining =
      listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight;
    if (remaining > HISTORY_LIST_LOAD_MORE_THRESHOLD_PX) {
      return;
    }
    historyListLoadMoreLockRef.current = true;
    void Promise.resolve(onLoadMoreHistoryList()).finally(() => {
      historyListLoadMoreLockRef.current = false;
    });
  }, [
    deleteConfirmTarget,
    deletingConversationId,
    historyListHasMore,
    historyListLoadingMore,
    onLoadMoreHistoryList,
  ]);

  const confirmDeleteHistory = useCallback(() => {
    if (
      historySwitchDisabled ||
      deletingConversationId ||
      !deleteConfirmTarget
    ) {
      return;
    }
    const cid = deleteConfirmTarget.conversationId;
    setDeleteConfirmTarget(null);
    setDeletingConversationId(cid);
    void Promise.resolve(onDeleteHistoryConversation(cid)).finally(() => {
      setDeletingConversationId((current) =>
        current === cid ? null : current,
      );
    });
  }, [
    deleteConfirmTarget,
    deletingConversationId,
    historySwitchDisabled,
    onDeleteHistoryConversation,
  ]);

  return (
    <header className="design-assistant__header">
      <p
        id={titleId}
        className="design-assistant__title"
        title={historyQuestionLabel}
      >
        {historyQuestionLabel}
      </p>
      <div className="design-assistant__header-actions">
        <Tooltip
          label={newConversationButtonTooltip}
          zIndex={HEADER_TOOLTIP_Z_INDEX}
        >
          <button
            type="button"
            className="design-assistant__icon-btn"
            disabled={newConversationDisabled}
            onClick={handleStartNewConversation}
          >
            <PlusIcon />
          </button>
        </Tooltip>
        <div className="design-assistant__history-menu-anchor">
          <Tooltip label={historyButtonTooltip} zIndex={HEADER_TOOLTIP_Z_INDEX}>
            <button
              ref={historyMenuBtnRef}
              type="button"
              className={clsx(
                "design-assistant__icon-btn",
                historyMenuOpen && "design-assistant__icon-btn--active",
              )}
              aria-expanded={historyMenuOpen}
              aria-haspopup="dialog"
              aria-controls={
                historyMenuOpen ? "design-assistant-history-popover" : undefined
              }
              disabled={historySwitchDisabled}
              onClick={() => {
                if (historySwitchDisabled) {
                  return;
                }
                setHistoryMenuOpen((open) => !open);
              }}
            >
              <HistoryIcon />
            </button>
          </Tooltip>
          {historyMenuOpen ? (
            <div
              id="design-assistant-history-popover"
              ref={historyMenuRef}
              className={clsx(
                "design-assistant__history-popover",
                deletingConversationId &&
                  "design-assistant__history-popover--deleting",
                deleteConfirmTarget &&
                  "design-assistant__history-popover--confirm",
              )}
              role="dialog"
              aria-label="历史对话"
            >
              {deleteConfirmTarget && !deletingConversationId ? (
                <div
                  className="design-assistant__history-delete-confirm"
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="design-assistant-history-delete-title"
                  aria-describedby="design-assistant-history-delete-desc"
                >
                  <div className="design-assistant__history-delete-confirm-card">
                    <div className="design-assistant__history-delete-confirm-head">
                      <HistoryDeleteConfirmAlertIcon />
                      <p
                        id="design-assistant-history-delete-title"
                        className="design-assistant__history-delete-confirm-title"
                      >
                        确认删除对话？
                      </p>
                    </div>
                    <p
                      id="design-assistant-history-delete-desc"
                      className="design-assistant__history-delete-confirm-desc"
                    >
                      对话删除后不可恢复，
                      <br />
                      已生成的图片仍保留在画布。
                    </p>
                    <div className="design-assistant__history-delete-confirm-actions">
                      <button
                        type="button"
                        className="design-assistant__history-delete-confirm-btn design-assistant__history-delete-confirm-btn--cancel"
                        onClick={closeDeleteConfirm}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="design-assistant__history-delete-confirm-btn design-assistant__history-delete-confirm-btn--danger"
                        onClick={confirmDeleteHistory}
                      >
                        删除
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
              {deletingConversationId ? (
                <div
                  className="design-assistant__history-popover-delete-loading"
                  role="status"
                  aria-live="polite"
                  aria-label="正在删除对话"
                >
                  <span
                    className="design-assistant__history-loading-spinner"
                    aria-hidden
                  />
                </div>
              ) : null}
              <p className="design-assistant__history-popover-title">
                历史对话
              </p>
              <label className="design-assistant__history-search">
                <input
                  type="search"
                  className="design-assistant__history-search-input"
                  placeholder="请输入搜索关键词"
                  value={historySearchQuery}
                  disabled={
                    Boolean(deletingConversationId) ||
                    Boolean(deleteConfirmTarget)
                  }
                  onChange={(e) => setHistorySearchQuery(e.target.value)}
                />
                <span
                  className="design-assistant__history-search-icon"
                  aria-hidden
                >
                  <HistorySearchIcon />
                </span>
              </label>
              <ul
                ref={historyListRef}
                className="design-assistant__history-list"
                onScroll={handleHistoryListScroll}
              >
                {historyListEntries.length === 0 ? (
                  <li className="design-assistant__history-list-empty">
                    {historyEmptyMessage}
                  </li>
                ) : (
                  historyListEntries.map(
                    ({ key, conversationId, label, isActive }) => (
                      <li
                        key={key}
                        className="design-assistant__history-list-row"
                      >
                        <div
                          className={clsx(
                            "design-assistant__history-item",
                            isActive &&
                              "design-assistant__history-item--active",
                          )}
                        >
                          <button
                            type="button"
                            className="design-assistant__history-item-select"
                            title={label}
                            disabled={
                              !conversationId ||
                              historySwitchDisabled ||
                              Boolean(deletingConversationId) ||
                              Boolean(deleteConfirmTarget)
                            }
                            onClick={() => {
                              if (conversationId) {
                                handleSelectHistory(conversationId);
                              }
                            }}
                          >
                            {label}
                          </button>
                          {!isActive && conversationId ? (
                            <button
                              type="button"
                              className="design-assistant__history-item-delete"
                              aria-label={`删除「${label}」`}
                              disabled={
                                historySwitchDisabled ||
                                Boolean(deletingConversationId) ||
                                Boolean(deleteConfirmTarget)
                              }
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                openDeleteConfirm(conversationId, label);
                              }}
                            >
                              <HistoryDeleteIcon />
                            </button>
                          ) : null}
                        </div>
                      </li>
                    ),
                  )
                )}
                {historyListLoadingMore ? (
                  <li
                    className="design-assistant__history-list-load-more"
                    aria-hidden
                  >
                    <span
                      className="design-assistant__history-loading-spinner"
                      aria-hidden
                    />
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}
        </div>
        <Tooltip label="关闭" zIndex={HEADER_TOOLTIP_Z_INDEX}>
          <button
            type="button"
            className="design-assistant__icon-btn"
            onClick={onClose}
          >
            <CloseXIcon />
          </button>
        </Tooltip>
      </div>
    </header>
  );
};

export const DesignAssistantHeader = memo(DesignAssistantHeaderComponent);
